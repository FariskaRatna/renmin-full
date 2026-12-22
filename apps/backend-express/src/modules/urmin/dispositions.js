import { Router } from 'express'

import { createHash } from 'node:crypto'

import { isDemoSuperadmin } from '../../access/devdemo.js'
import { withTransaction } from '../../db.js'
import { createFileStore, fileErrorResponse } from '../../storage/files.js'
import { contentDisposition, readSingleFile } from '../../http/multipart.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { goTime } from '../../time.js'
import { permit } from '../unitwork/permit.js'
import {
  audit,
  AuthzUnavailable,
  createDecision,
  decodeTyped,
  enqueueUrminEmail,
  fail,
  loadIncoming,
  mapRecipient,
  MAX_ATTACHMENT_SIZE,
  respond,
  Unavailable,
  UUID_RE,
  validDate,
  validateFile,
  validReason,
  validText,
} from './shared.js'

/** Padanan maxDispositionFiles (r5g6.go). */
const MAX_DISPOSITION_FILES = 10
import {
  ChainInactive,
  dispositionEligible,
  dispositionReviewEligible,
  finalState,
  forwardingAllowed,
  dispositionPathUsers,
  leadershipAllowed,
  loadTask,
  mapTask,
  markSimpleDispositionComplete,
  notSubmitted,
  TASK_SELECT,
  taskChainValid,
  taskParty,
  taskProgress,
  validDispositionDue,
} from './tasks.js'

const REASON_SCHEMA = { reason: 'string', version: 'int' }

const REVIEW_SCHEMA = { decision: 'string', reason: 'string', version: 'int' }

const FORWARD_SCHEMA = {
  assigneeId: 'string',
  instruction: 'string',
  dueDate: 'string',
  version: 'int',
}

const LEADERSHIP_UNITS = ['urmin', 'subbagren', 'subbagsumda', 'subbagbinfung']

async function authz(fn) {
  try {
    return await fn()
  } catch (error) {
    if (error instanceof ChainInactive) throw error
    throw new AuthzUnavailable()
  }
}

/** Idem untuk query biasa: kegagalannya 503 `unavailable`. */
async function data(fn) {
  try {
    return await fn()
  } catch {
    throw new Unavailable()
  }
}

export function dispositionWindow(req) {
  const from = (req.query.from ?? '').toString().trim()
  const to = (req.query.to ?? '').toString().trim()
  if (from !== '' || to !== '') {
    if (!validDate(from) || !validDate(to) || from > to) return undefined
    return { clause: ' AND i.letter_date BETWEEN $2::date AND $3::date', args: [from, to] }
  }
  switch ((req.query.window ?? '').toString()) {
    case '':
    case 'active':
      return {
        clause:
          ' AND i.letter_date BETWEEN CURRENT_DATE - 15 AND CURRENT_DATE + 15' +
          " AND COALESCE(rev.decision,'')<>'approved'",
        args: [],
      }
    case 'archive':
      return { clause: " AND COALESCE(rev.decision,'')='approved'", args: [] }
    case 'all':
      return { clause: '', args: [] }
    default:
      return undefined
  }
}

const ARCHIVE_CODE_UNSAFE = /[^A-Za-z0-9]+/g

export function archiveRefCode(letterNumber, taskId) {
  let number = letterNumber.replace(ARCHIVE_CODE_UNSAFE, '-').replace(/^-+|-+$/g, '')
  const suffix = taskId.replace(/-/g, '')
  const prefix = 'ARS-DISP-'
  const room = Math.max(0, 64 - prefix.length - suffix.length - 1)
  if (number.length > room) number = number.slice(0, room).replace(/^-+|-+$/g, '')
  if (number === '') number = 'TANPA-NOMOR'
  return `${prefix}${number}-${suffix}`.toUpperCase()
}

export async function archiveRegisterAllowed(pool, userId, classification) {
  if (await isDemoSuperadmin(pool, userId)) return false
  const { rows } = await pool.query(
    `SELECT EXISTS(
       SELECT 1 FROM sdl_access_grants g
         JOIN sdl_roles r ON r.role_key=g.role_key AND r.is_active
         JOIN sdl_user_units uu ON uu.user_id=g.user_id AND uu.unit_key=g.unit_key
         JOIN sdl_users u ON u.id=g.user_id AND u.is_active AND NOT u.must_change_password
        WHERE g.user_id=$1::uuid AND g.unit_key='urmin' AND g.revoked_at IS NULL
          AND (g.expires_at IS NULL OR g.expires_at>now())
          AND (g.scope='own' OR g.scope='unit')
          AND ($2='biasa' OR g.classification_limit='penting')
          AND NOT EXISTS(SELECT 1 FROM sdl_user_roles ur WHERE ur.user_id=u.id AND ur.role_key='superadmin')) AS ok`,
    [userId, classification],
  )
  return rows[0].ok === true
}

const ARCHIVE_DISABLED = true

export async function writeDispositionArchive(client, actor, task) {
  const refCode = archiveRefCode(task.letterNumber, task.id)
  const taken = await client.query(
    `SELECT EXISTS(SELECT 1 FROM sdl_urmin_registry
       WHERE kind='arsip' AND lower(ref_code)=lower($1) AND deleted_at IS NULL) AS ok`,
    [refCode],
  )
  if (taken.rows[0].ok === true) return { existed: true, refCode }

  const letter = await client.query(
    'SELECT i.letter_date::text AS letter_date FROM sdl_urmin_incoming i WHERE i.id=$1',
    [task.incomingId],
  )

  let title =
    task.subject === ''
      ? `Arsip disposisi ${task.letterNumber}`
      : `Arsip disposisi ${task.letterNumber} - ${task.subject}`
  if ([...title].length > 200) title = [...title].slice(0, 200).join('')
  const fields = JSON.stringify({
    sumber: 'disposisi',
    dispositionId: task.id,
    incomingId: task.incomingId,
    letterNumber: task.letterNumber,
    letterDate: letter.rows[0].letter_date,
    unit: task.unit,
  })

  const work = await client.query(
    `INSERT INTO sdl_unit_work_records(unit_key,category,title,description,classification,created_by,updated_by)
     VALUES('urmin','Register Urmin arsip',$1,'',$2,$3::uuid,$3::uuid) RETURNING id::text AS id`,
    [title, task.classification, actor],
  )
  const workId = work.rows[0].id
  const registry = await client.query(
    `INSERT INTO sdl_urmin_registry(kind,ref_code,title,fields,work_record_id,created_by,updated_by)
     VALUES('arsip',$1,$2,$3::jsonb,$4::uuid,$5::uuid,$5::uuid) RETURNING id::text AS id`,
    [refCode, title, fields, workId, actor],
  )
  await audit(client, actor, 'urmin.disposisi.archived', task.id)
  return { existed: false, id: registry.rows[0].id, workId, refCode }
}

/** R6C: tabel isi berkas disposisi (registri src/storage/tabel.js). */
const FILE_TABLE = 'sdl_urmin_disposition_files'

export function createDispositionsRouter({ pool, config, files: store = createFileStore(config) }) {
  const router = Router()
  const json = rawBody(BODY_LIMITS.URMIN_INCOMING)
  const decision = createDecision(pool)

  const handle = (fn) => async (req, res, next) => {
    try {
      await fn(req, res)
    } catch (error) {
      if (error instanceof AuthzUnavailable) {
        fail(res, 503, 'authorization_unavailable')
        return
      }
      if (error instanceof Unavailable) {
        fail(res, 503, 'unavailable')
        return
      }
      next(error)
    }
  }

  async function rootForFinal(req, res) {
    const id = req.params.taskId
    if (!UUID_RE.test(id)) {
      fail(res, 404, 'not_found')
      return undefined
    }
    const task = await data(() => loadTask(pool, id))
    if (!task) {
      fail(res, 404, 'not_found')
      return undefined
    }
    if (task.parentTaskId !== null || task.depth !== 0) {
      fail(res, 404, 'not_found')
      return undefined
    }
    return task
  }

  router.get(
    '/leadership',
    handle(async (req, res) => {
      const roots = await data(async () => {
        const { rows } = await pool.query(
          `${TASK_SELECT} WHERE t.parent_task_id IS NULL ORDER BY t.created_at DESC,t.id DESC LIMIT 151`,
        )
        return rows.map((row) => mapTask(row))
      })

      const items = []
      for (const task of roots) {
        const allowed = await authz(() =>
          leadershipAllowed(pool, req.actor, task.unit, task.classification, 'urmin.disposisi.final.monitor'),
        )
        if (!allowed) continue

        const state = (await data(() => finalState(pool, task.id))) ?? notSubmitted()

        let progress
        try {
          progress = await authz(() => taskProgress(pool, task, state.status))
        } catch (error) {
          if (error instanceof ChainInactive) continue
          throw error
        }
        await authz(() => markSimpleDispositionComplete(pool, task, state, progress))

        items.push({
          rootTaskId: task.id,
          letterNumber: task.letterNumber,
          subject: task.subject,
          unit: task.unit,
          classification: task.classification,
          issuerName: task.issuerName,
          assigneeName: task.assigneeName,
          dueDate: task.dueDate,
          slaStatus: task.slaStatus,
          approvalStatus: state.status,
          progress,
          version: state.version,
        })
      }

      let eligible = false
      for (const unit of LEADERSHIP_UNITS) {
        for (const classification of ['biasa', 'penting']) {
          if (
            await authz(() => leadershipAllowed(pool, req.actor, unit, classification, 'urmin.disposisi.final.monitor'))
          ) {
            eligible = true
          }
        }
      }
      if (!eligible) {
        fail(res, 403, 'access_denied')
        return
      }

      let pending = 0
      let late = 0
      let approved = 0
      for (const item of items) {
        if (item.approvalStatus === 'pending') pending += 1
        if (item.approvalStatus === 'approved') approved += 1
        if (item.slaStatus === 'overdue') late += 1
      }

      respond(res, 200, {
        items,
        pendingApproval: pending,
        overdue: late,
        approved,
        limited: roots.length === 151,
        updatedAt: goTime(),
      })
    }),
  )

  router.get(
    '/',
    handle(async (req, res) => {
      const window = dispositionWindow(req)
      if (window === undefined) {
        fail(res, 400, 'invalid_input')
        return
      }

      const tasks = await data(async () => {
        const { rows } = await pool.query(
          `${TASK_SELECT} WHERE (t.issued_by=$1 OR t.assigned_to=$1)${window.clause}` +
            ' ORDER BY t.created_at DESC,t.id DESC LIMIT 200',
          [req.actor, ...window.args],
        )
        return rows.map((row) => mapTask(row))
      })

      const today = new Date().toISOString().slice(0, 10)
      const items = []
      let pending = 0
      let overdue = 0
      for (const task of tasks) {
        if (!(await authz(() => taskParty(pool, req.actor, task)))) continue
        items.push(task)
        if (task.assigneeId === req.actor && task.status !== 'completed') {
          pending += 1
          if (task.dueDate < today) overdue += 1
        }
      }

      respond(res, 200, { items, pending, overdue, limited: tasks.length === 200 })
    }),
  )

  router.get(
    '/:taskId/history',
    handle(async (req, res) => {
      const id = req.params.taskId
      if (!UUID_RE.test(id)) {
        fail(res, 404, 'not_found')
        return
      }
      const task = await data(() => loadTask(pool, id))
      if (!task) {
        fail(res, 404, 'not_found')
        return
      }
      if (!(await authz(() => taskParty(pool, req.actor, task)))) {
        fail(res, 404, 'not_found')
        return
      }

      const events = await data(async () => {
        const { rows } = await pool.query(
          `SELECT e.event_key,u.display_name,e.reason,e.created_at
           FROM sdl_urmin_disposition_events e JOIN sdl_users u ON u.id=e.actor_id
          WHERE e.disposition_id=$1 ORDER BY e.created_at,e.id LIMIT 100`,
          [id],
        )
        return rows.map((row) => ({
          action: row.event_key,
          actor: row.display_name,
          reason: row.reason,
          at: row.created_at,
        }))
      })

      if (task.reviewedAt !== null && task.reviewReason !== null && task.reviewerName !== null) {
        events.push({
          action: task.reviewStatus,
          actor: task.reviewerName,
          reason: task.reviewReason,
          at: task.reviewedAt,
        })
      }

      respond(res, 200, { item: task, events })
    }),
  )

  /** Padanan changeDisposition (r3c.go:456): menerima dan menyelesaikan. */
  const changeDisposition = (complete) =>
    handle(async (req, res) => {
      const id = req.params.taskId
      if (!UUID_RE.test(id)) {
        fail(res, 404, 'not_found')
        return
      }
      const decoded = decodeTyped(req, REASON_SCHEMA)
      if (!decoded.ok) {
        fail(res, 400, 'invalid_body')
        return
      }
      const p = decoded.value
      if (!validText(p.reason, 8, 1000) || p.version < 1) {
        fail(res, 400, 'invalid_input')
        return
      }

      const [action, from, to] = complete
        ? ['completed', 'in_progress', 'completed']
        : ['accepted', 'pending', 'in_progress']

      const outcome = await withTransaction(pool, async (client) => {
        const { rows } = await data(() => client.query(`${TASK_SELECT} WHERE t.id=$1 FOR UPDATE OF t`, [id]))
        if (rows.length === 0) return { status: 404, code: 'not_found' }
        const task = mapTask(rows[0])

        if (req.actor !== task.assigneeId) return { status: 404, code: 'not_found' }
        if (!(await authz(() => taskParty(pool, req.actor, task)))) {
          return { status: 403, code: 'access_denied' }
        }
        if (task.version !== p.version) return { status: 409, code: 'version_conflict' }
        if (task.status !== from) return { status: 409, code: 'invalid_workflow_transition' }

        if (complete) {
          const { rows: dependents } = await data(() =>
            client.query(
              `SELECT EXISTS(SELECT 1 FROM sdl_urmin_disposition_tasks child
               LEFT JOIN sdl_urmin_disposition_reviews rev ON rev.disposition_id=child.id
              WHERE child.parent_task_id=$1 AND (child.status<>'completed' OR rev.id IS NULL)) AS ok`,
              [id],
            ),
          )
          if (dependents[0].ok === true) return { status: 409, code: 'child_tasks_unreviewed' }

          await data(() =>
            client.query(
              `UPDATE sdl_urmin_disposition_tasks
                SET status='completed',completion_note=$1,completed_at=now(),updated_at=now(),version=version+1
              WHERE id=$2`,
              [p.reason.trim(), id],
            ),
          )
        } else {
          await data(() =>
            client.query(
              `UPDATE sdl_urmin_disposition_tasks
                SET status='in_progress',accepted_at=now(),updated_at=now(),version=version+1 WHERE id=$1`,
              [id],
            ),
          )
        }

        await data(() =>
          client.query(
            `INSERT INTO sdl_urmin_disposition_events(disposition_id,actor_id,event_key,reason)
           VALUES($1,$2,$3,$4)`,
            [id, req.actor, action, p.reason.trim()],
          ),
        )
        await data(() => audit(client, req.actor, `urmin.disposisi.${action}`, id))
        if (complete) {
          await data(() => enqueueUrminEmail(client, id, task.issuerId, 'completed'))
        }
        return { status: 200, version: task.version + 1 }
      })

      if (outcome.status !== 200) {
        fail(res, outcome.status, outcome.code)
        return
      }
      respond(res, 200, { id, status: to, version: outcome.version })
    })

  router.post('/:taskId/accept', json, changeDisposition(false))

  router.post('/:taskId/complete', json, changeDisposition(true))

  router.post(
    '/:taskId/review',
    json,
    handle(async (req, res) => {
      const id = req.params.taskId
      if (!UUID_RE.test(id)) {
        fail(res, 404, 'not_found')
        return
      }
      const decoded = decodeTyped(req, REVIEW_SCHEMA)
      if (!decoded.ok) {
        fail(res, 400, 'invalid_body')
        return
      }
      const p = decoded.value
      if (
        (p.decision !== 'approved' && p.decision !== 'revision_requested') ||
        !validText(p.reason, 8, 1000) ||
        p.version < 1
      ) {
        fail(res, 400, 'invalid_input')
        return
      }

      const outcome = await withTransaction(pool, async (client) => {
        const { rows } = await data(() => client.query(`${TASK_SELECT} WHERE t.id=$1 FOR UPDATE OF t`, [id]))
        if (rows.length === 0) return { status: 404, code: 'not_found' }
        const task = mapTask(rows[0])

        if (task.issuerId !== req.actor) return { status: 404, code: 'not_found' }
        if (!(await authz(() => taskChainValid(pool, task)))) {
          return { status: 403, code: 'access_denied' }
        }
        const permitted = await authz(() =>
          dispositionEligible(pool, req.actor, task.unit, task.classification, 'urmin.disposisi.review'),
        )
        if (!permitted) return { status: 403, code: 'access_denied' }

        if (task.version !== p.version || !dispositionReviewEligible(task, req.actor)) {
          return { status: 409, code: 'review_state_conflict' }
        }

        const inserted = await data(() =>
          client.query(
            `INSERT INTO sdl_urmin_disposition_reviews(disposition_id,reviewed_by,decision,reason)
           VALUES($1,$2,$3,$4) ON CONFLICT (disposition_id) DO NOTHING`,
            [id, req.actor, p.decision, p.reason.trim()],
          ),
        )
        if ((inserted.rowCount ?? 0) !== 1) return { status: 409, code: 'review_already_exists' }

        await data(() => audit(client, req.actor, `urmin.disposisi.review.${p.decision}`, id))
        const event = p.decision === 'revision_requested' ? 'review_revision' : 'review_approved'
        await data(() => enqueueUrminEmail(client, id, task.assigneeId, event))
        return { status: 200 }
      })

      if (outcome.status !== 200) {
        fail(res, outcome.status, outcome.code)
        return
      }
      respond(res, 200, { id, reviewStatus: p.decision })
    }),
  )

  router.get(
    '/:taskId/forward-candidates',
    handle(async (req, res) => {
      const id = req.params.taskId
      if (!UUID_RE.test(id)) {
        fail(res, 404, 'not_found')
        return
      }
      const parent = await data(() => loadTask(pool, id))
      if (!parent) {
        fail(res, 404, 'not_found')
        return
      }
      if (parent.assigneeId !== req.actor) {
        fail(res, 404, 'not_found')
        return
      }
      if (!(await authz(() => forwardingAllowed(pool, req.actor, parent)))) {
        fail(res, 403, 'access_denied')
        return
      }

      const blocked = await data(() => dispositionPathUsers(pool, parent))

      const candidates = await data(async () => {
        const { rows } = await pool.query(
          `SELECT DISTINCT u.id::text AS id,u.display_name AS name FROM sdl_users u
         JOIN sdl_user_units uu ON uu.user_id=u.id AND uu.unit_key=$1
         WHERE u.is_active AND NOT u.must_change_password
           AND NOT EXISTS(SELECT 1 FROM sdl_user_roles ur WHERE ur.user_id=u.id AND ur.role_key='superadmin')
         ORDER BY u.display_name LIMIT 150`,
          [parent.unit],
        )
        return rows
      })

      const items = []
      for (const row of candidates) {
        if (blocked.has(row.id)) continue
        const permitted = await authz(() =>
          dispositionEligible(pool, row.id, parent.unit, parent.classification, 'urmin.disposisi.execute'),
        )
        if (permitted) items.push(mapRecipient(row, parent.unit))
      }

      respond(res, 200, {
        items,
        parentTaskId: parent.id,
        nextDepth: parent.depth + 1,
        latestDueDate: parent.dueDate,
      })
    }),
  )

  router.post(
    '/:taskId/forward',
    json,
    handle(async (req, res) => {
      const id = req.params.taskId
      if (!UUID_RE.test(id)) {
        fail(res, 404, 'not_found')
        return
      }
      const decoded = decodeTyped(req, FORWARD_SCHEMA)
      if (!decoded.ok) {
        fail(res, 400, 'invalid_body')
        return
      }
      const p = decoded.value
      if (
        !UUID_RE.test(p.assigneeId) ||
        !validText(p.instruction, 8, 1000) ||
        !validDispositionDue(p.dueDate) ||
        p.version < 1 ||
        p.assigneeId === req.actor
      ) {
        fail(res, 400, 'invalid_input')
        return
      }

      const outcome = await withTransaction(pool, async (client) => {
        const { rows } = await data(() => client.query(`${TASK_SELECT} WHERE t.id=$1 FOR UPDATE OF t`, [id]))
        if (rows.length === 0) return { status: 404, code: 'not_found' }
        const parent = mapTask(rows[0])

        if (parent.assigneeId !== req.actor) return { status: 404, code: 'not_found' }
        if (!(await authz(() => forwardingAllowed(pool, req.actor, parent)))) {
          return { status: 403, code: 'access_denied' }
        }
        if (parent.version !== p.version) return { status: 409, code: 'version_conflict' }
        if (p.dueDate > parent.dueDate) return { status: 409, code: 'child_due_after_parent' }

        const blocked = await data(() => dispositionPathUsers(pool, parent))
        if (blocked.has(p.assigneeId)) return { status: 403, code: 'route_loop_denied' }

        const eligible = await authz(() =>
          dispositionEligible(pool, p.assigneeId, parent.unit, parent.classification, 'urmin.disposisi.execute'),
        )
        if (!eligible) return { status: 403, code: 'assignee_not_eligible' }

        const { rows: duplicate } = await data(() =>
          client.query(
            `SELECT EXISTS(SELECT 1 FROM sdl_urmin_disposition_tasks
             WHERE parent_task_id=$1 AND assigned_to=$2 AND status IN ('pending','in_progress')) AS ok`,
            [id, p.assigneeId],
          ),
        )
        if (duplicate[0].ok === true) return { status: 409, code: 'open_task_exists' }

        let childId
        try {
          const inserted = await client.query(
            `INSERT INTO sdl_urmin_disposition_tasks(parent_task_id,depth,distribution_id,incoming_id,unit_key,issued_by,assigned_to,instruction,due_date)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::date) RETURNING id::text AS id`,
            [
              id,
              parent.depth + 1,
              parent.distributionId,
              parent.incomingId,
              parent.unit,
              req.actor,
              p.assigneeId,
              p.instruction.trim(),
              p.dueDate,
            ],
          )
          childId = inserted.rows[0].id
        } catch {
          return { status: 409, code: 'disposition_conflict' }
        }

        await data(() =>
          client.query(
            `INSERT INTO sdl_urmin_disposition_events(disposition_id,actor_id,event_key,reason)
           VALUES($1,$2,'issued',$3)`,
            [childId, req.actor, p.instruction.trim()],
          ),
        )
        await data(() =>
          client.query('UPDATE sdl_urmin_disposition_tasks SET version=version+1,updated_at=now() WHERE id=$1', [id]),
        )
        await data(() => audit(client, req.actor, 'urmin.disposisi.forwarded', childId))
        await data(() => enqueueUrminEmail(client, childId, p.assigneeId, 'forwarded'))
        return { status: 201, id: childId, depth: parent.depth + 1 }
      })

      if (outcome.status !== 201) {
        fail(res, outcome.status, outcome.code)
        return
      }
      respond(res, 201, {
        id: outcome.id,
        parentTaskId: id,
        depth: outcome.depth,
        status: 'pending',
      })
    }),
  )

  router.post(
    '/:taskId/archive',
    handle(async (req, res) => {
      const id = req.params.taskId
      if (!UUID_RE.test(id)) {
        fail(res, 404, 'not_found')
        return
      }
      const task = await data(() => loadTask(pool, id))
      if (!task) {
        fail(res, 404, 'not_found')
        return
      }
      const doc = await data(() => loadIncoming(pool, task.incomingId))
      if (!doc) {
        fail(res, 404, 'not_found')
        return
      }
      if (!(await decision(req.actor, 'urmin.surat_masuk.read', doc))) {
        fail(res, 404, 'not_found')
        return
      }
      if (!(await authz(() => archiveRegisterAllowed(pool, req.actor, task.classification)))) {
        fail(res, 403, 'access_denied')
        return
      }

      if (task.reviewStatus !== 'approved') {
        fail(res, 409, 'not_approved')
        return
      }

      if (ARCHIVE_DISABLED) {
        fail(res, 409, 'disposition_archive_disabled')
        return
      }

      const outcome = await withTransaction(pool, async (client) => {
        const written = await writeDispositionArchive(client, req.actor, task)
        if (written.existed) return { status: 409, code: 'already_archived' }
        return { status: 201, id: written.id, workId: written.workId, refCode: written.refCode }
      })

      if (outcome.status !== 201) {
        fail(res, outcome.status, outcome.code)
        return
      }
      respond(res, 201, { id: outcome.id, refCode: outcome.refCode, workRecordId: outcome.workId })
    }),
  )

  async function archiveReader(actorId, taskId) {
    const { rows } = await pool.query(
      `SELECT w.classification,w.created_by::text AS owner,w.id::text AS record_id
         FROM sdl_urmin_registry s JOIN sdl_unit_work_records w ON w.id=s.work_record_id
        WHERE s.kind='arsip' AND s.deleted_at IS NULL AND w.deleted_at IS NULL AND w.unit_key='urmin'
          AND s.fields->>'sumber'='disposisi' AND s.fields->>'dispositionId'=$1
          AND EXISTS(SELECT 1 FROM sdl_urmin_disposition_reviews rv WHERE rv.disposition_id::text=$1 AND rv.decision='approved')`,
      [taskId],
    )
    for (const row of rows) {
      const ok = await permit(pool, actorId, {
        unit: 'urmin',
        classification: row.classification,
        owner: row.owner,
        recordId: row.record_id,
        action: 'read',
      })
      if (ok) return true
    }
    return false
  }

  /** readOnly=true juga menerima pembaca arsip (R5H5); unggah tidak. */
  async function fileParty(req, res, readOnly = false) {
    const id = req.params.taskId
    if (!UUID_RE.test(id)) {
      fail(res, 404, 'not_found')
      return undefined
    }
    const task = await data(() => loadTask(pool, id))
    if (!task) {
      fail(res, 404, 'not_found')
      return undefined
    }
    let party = await authz(() => taskParty(pool, req.actor, task))
    if (!party && readOnly) party = await authz(() => archiveReader(req.actor, task.id))
    if (!party) {
      fail(res, 404, 'not_found')
      return undefined
    }
    return task
  }

  router.post(
    '/:taskId/attachments',
    handle(async (req, res) => {
      const task = await fileParty(req, res)
      if (!task) return
      if (req.actor !== task.assigneeId) {
        fail(res, 403, 'access_denied')
        return
      }
      if (task.status === 'completed') {
        fail(res, 409, 'already_completed')
        return
      }

      const form = await readSingleFile(req, {
        fieldName: 'file',
        maxBodyBytes: MAX_ATTACHMENT_SIZE + 65536,
        maxFileBytes: MAX_ATTACHMENT_SIZE,
      })
      if (form.unparsable || form.bodyExceeded) {
        fail(res, 413, 'invalid_attachment')
        return
      }
      if (form.error === 'missing') {
        fail(res, 400, 'file_required')
        return
      }
      if (form.error === 'too_large') {
        fail(res, 413, 'file_too_large')
        return
      }
      const media = await validateFile(form.file.filename, form.file.buffer)
      if (!media) {
        fail(res, 400, 'invalid_file_type')
        return
      }
      const reason = (form.fields.reason ?? '').trim()
      if (!validReason(reason)) {
        fail(res, 400, 'invalid_reason')
        return
      }

      // R6C K8: isi disimpan SEBELUM transaksi; objek dibatalkan bila transaksi gagal/non-sukses.
      let stored
      try {
        stored = await store.simpan(FILE_TABLE, form.file.buffer)
      } catch (error) {
        const mapped = fileErrorResponse(error, 'attachment_integrity_failure')
        if (!mapped) throw error
        fail(res, mapped.status, mapped.code)
        return
      }
      let outcome
      try {
        outcome = await withTransaction(pool, async (client) => {
          const locked = await data(() =>
            client.query(
              'SELECT status,assigned_to::text AS assigned_to FROM sdl_urmin_disposition_tasks WHERE id=$1 FOR UPDATE',
              [task.id],
            ),
          )
          if (locked.rows.length === 0) return { status: 503, code: 'unavailable' }
          if (locked.rows[0].assigned_to !== req.actor) return { status: 403, code: 'access_denied' }
          if (locked.rows[0].status === 'completed') return { status: 409, code: 'already_completed' }

          const counted = await data(() =>
            client.query('SELECT count(*)::int AS n FROM sdl_urmin_disposition_files WHERE disposition_id=$1', [
              task.id,
            ]),
          )
          if (counted.rows[0].n >= MAX_DISPOSITION_FILES) return { status: 409, code: 'attachment_limit' }

          const digest = createHash('sha256').update(form.file.buffer).digest('hex')
          const { rows } = await data(() =>
            client.query(
              `INSERT INTO sdl_urmin_disposition_files(disposition_id,uploaded_by,filename,mime_type,size_bytes,sha256,body,storage_key)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id::text AS id`,
              [
                task.id,
                req.actor,
                form.file.filename,
                media,
                form.file.buffer.length,
                digest,
                stored.body,
                stored.storageKey,
              ],
            ),
          )
          const id = rows[0].id
          await data(() =>
            client.query(
              `INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata)
           VALUES($1,'urmin.disposisi.file_uploaded','urmin.disposisi.file',$2,
                  jsonb_build_object('disposition_id',$3::text,'reason',$4::text))`,
              [req.actor, id, task.id, reason],
            ),
          )
          return { status: 201, id }
        })
      } catch (error) {
        await stored.batalkan(error)
        throw error
      }
      if (outcome.status !== 201) await stored.batalkan()

      if (outcome.status !== 201) {
        fail(res, outcome.status, outcome.code)
        return
      }
      respond(res, 201, { id: outcome.id })
    }),
  )

  router.get(
    '/:taskId/attachments',
    handle(async (req, res) => {
      const task = await fileParty(req, res, true)
      if (!task) return

      const { rows } = await data(() =>
        pool.query(
          `SELECT f.id::text AS id,f.filename,f.mime_type,f.size_bytes,f.sha256,
           u.display_name,f.created_at
           FROM sdl_urmin_disposition_files f JOIN sdl_users u ON u.id=f.uploaded_by
          WHERE f.disposition_id=$1 ORDER BY f.created_at,f.id LIMIT 50`,
          [task.id],
        ),
      )
      respond(res, 200, {
        items: rows.map((row) => ({
          id: row.id,
          filename: row.filename,
          mimeType: row.mime_type,
          sizeBytes: row.size_bytes,
          sha256: row.sha256,
          uploadedBy: row.display_name,
          createdAt: row.created_at,
        })),
        canUpload: req.actor === task.assigneeId && task.status !== 'completed',
      })
    }),
  )

  router.get(
    '/:taskId/attachments/:fileId/download',
    handle(async (req, res) => {
      const task = await fileParty(req, res, true)
      if (!task) return
      const fileId = req.params.fileId
      if (!UUID_RE.test(fileId)) {
        fail(res, 404, 'not_found')
        return
      }

      const { rows } = await data(() =>
        pool.query(
          'SELECT filename,mime_type,body,sha256,storage_key FROM sdl_urmin_disposition_files WHERE id=$1 AND disposition_id=$2',
          [fileId, task.id],
        ),
      )
      const row = rows[0]
      if (!row) {
        fail(res, 404, 'not_found')
        return
      }
      // R6C: isi diambil SETELAH baris lolos penyaringan pihak tugas di atas (K15).
      let body
      try {
        body = await store.ambil(FILE_TABLE, row.storage_key, row.body)
      } catch (error) {
        const mapped = fileErrorResponse(error, 'attachment_integrity_failure')
        if (!mapped) throw error
        fail(res, mapped.status, mapped.code)
        return
      }
      // Integritas diperiksa sebelum satu byte pun dikirim.
      const digest = createHash('sha256').update(body).digest('hex')
      if (digest !== row.sha256) {
        fail(res, 503, 'attachment_integrity_failure')
        return
      }
      await data(() =>
        pool.query(
          `INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata)
         VALUES($1,'urmin.disposisi.file_downloaded','urmin.disposisi.file',$2,
                jsonb_build_object('disposition_id',$3::text))`,
          [req.actor, fileId, task.id],
        ),
      )

      res.set('Content-Type', 'application/octet-stream')
      res.set('Content-Disposition', contentDisposition('attachment', row.filename))
      res.set('Content-Security-Policy', 'sandbox')
      res.set('X-Content-Type-Options', 'nosniff')
      res.set('Cache-Control', 'no-store')
      res.set('Content-Length', String(body.length))
      res.end(body)
    }),
  )

  router.get(
    '/:taskId/final-status',
    handle(async (req, res) => {
      const task = await rootForFinal(req, res)
      if (!task) return

      if (!(await authz(() => taskChainValid(pool, task)))) {
        fail(res, 403, 'access_denied')
        return
      }

      const lead = await authz(() =>
        leadershipAllowed(pool, req.actor, task.unit, task.classification, 'urmin.disposisi.final.monitor'),
      )
      const party = await authz(() => taskParty(pool, req.actor, task))
      if (!lead && !(party && req.actor === task.issuerId)) {
        fail(res, 404, 'not_found')
        return
      }

      const state = (await data(() => finalState(pool, task.id))) ?? notSubmitted()
      const progress = await authz(() => taskProgress(pool, task, state.status))
      await authz(() => markSimpleDispositionComplete(pool, task, state, progress))

      respond(res, 200, { rootTaskId: task.id, approval: state, progress })
    }),
  )

  router.post(
    '/:taskId/submit-final',
    json,
    handle(async (req, res) => {
      const task = await rootForFinal(req, res)
      if (!task) return

      const decoded = decodeTyped(req, REASON_SCHEMA)
      if (!decoded.ok) {
        fail(res, 400, 'invalid_body')
        return
      }
      const p = decoded.value
      if (!validText(p.reason, 8, 1000) || p.version < 1) {
        fail(res, 400, 'invalid_input')
        return
      }

      if (req.actor !== task.issuerId) {
        fail(res, 404, 'not_found')
        return
      }
      if (!(await authz(() => taskParty(pool, req.actor, task)))) {
        fail(res, 403, 'access_denied')
        return
      }
      for (const permission of ['urmin.disposisi.review', 'urmin.disposisi.final.submit']) {
        const allowed = await authz(() =>
          dispositionEligible(pool, req.actor, task.unit, task.classification, permission),
        )
        if (!allowed) {
          fail(res, 403, 'access_denied')
          return
        }
      }

      const outcome = await withTransaction(pool, async (client) => {
        const { rows } = await data(() => client.query(`${TASK_SELECT} WHERE t.id=$1 FOR UPDATE OF t`, [task.id]))
        if (rows.length === 0) return { status: 503, code: 'unavailable' }
        const locked = mapTask(rows[0])

        if (locked.version !== p.version) return { status: 409, code: 'version_conflict' }

        const progress = await authz(() => taskProgress(pool, locked, ''))
        if (!progress.readyForSubmission) {
          return { status: 409, code: 'disposition_chain_incomplete' }
        }

        const state = { status: 'not_submitted', version: 0 }
        await authz(() => markSimpleDispositionComplete(pool, locked, state, progress))
        if (progress.autoClosed === true) return { status: 409, code: 'already_completed' }

        try {
          await client.query(
            `INSERT INTO sdl_urmin_final_approvals(root_task_id,submitted_by,submission_reason)
           VALUES($1,$2,$3)`,
            [task.id, req.actor, p.reason.trim()],
          )
        } catch {
          return { status: 409, code: 'already_submitted' }
        }
        await data(() => audit(client, req.actor, 'urmin.disposisi.final.submitted', task.id))
        return { status: 201 }
      })

      if (outcome.status !== 201) {
        fail(res, outcome.status, outcome.code)
        return
      }
      respond(res, 201, { rootTaskId: task.id, approvalStatus: 'pending', progressPercent: 90 })
    }),
  )

  router.post(
    '/:taskId/decide-final',
    json,
    handle(async (req, res) => {
      const task = await rootForFinal(req, res)
      if (!task) return

      const decoded = decodeTyped(req, REVIEW_SCHEMA)
      if (!decoded.ok) {
        fail(res, 400, 'invalid_body')
        return
      }
      const p = decoded.value
      if (
        (p.decision !== 'approved' && p.decision !== 'revision_requested') ||
        !validText(p.reason, 8, 1000) ||
        p.version < 1
      ) {
        fail(res, 400, 'invalid_input')
        return
      }

      const allowed = await authz(() =>
        leadershipAllowed(pool, req.actor, task.unit, task.classification, 'urmin.disposisi.final.approve'),
      )
      if (!allowed) {
        fail(res, 403, 'access_denied')
        return
      }

      const outcome = await withTransaction(pool, async (client) => {
        const { rows } = await data(() => client.query(`${TASK_SELECT} WHERE t.id=$1 FOR UPDATE OF t`, [task.id]))
        if (rows.length === 0) return { status: 503, code: 'unavailable' }
        const locked = mapTask(rows[0])

        const progress = await authz(() => taskProgress(pool, locked, ''))
        if (!progress.readyForSubmission) {
          return { status: 409, code: 'disposition_chain_incomplete' }
        }

        const { rows: conflicts } = await data(() =>
          client.query(
            `WITH RECURSIVE chain AS (
             SELECT id,issued_by,assigned_to FROM sdl_urmin_disposition_tasks WHERE id=$1
             UNION ALL
             SELECT c.id,c.issued_by,c.assigned_to FROM sdl_urmin_disposition_tasks c
               JOIN chain p ON c.parent_task_id=p.id
           ) SELECT EXISTS(SELECT 1 FROM chain WHERE issued_by=$2 OR assigned_to=$2) AS ok`,
            [task.id, req.actor],
          ),
        )
        if (conflicts[0].ok === true) return { status: 403, code: 'self_approval_denied' }

        const { rows: approval } = await data(() =>
          client.query(
            `SELECT status,submitted_by::text AS submitted_by,version
             FROM sdl_urmin_final_approvals WHERE root_task_id=$1 FOR UPDATE`,
            [task.id],
          ),
        )
        if (approval.length === 0) return { status: 409, code: 'not_submitted' }
        const current = approval[0]

        if (current.status !== 'pending' || Number(current.version) !== p.version) {
          return { status: 409, code: 'approval_state_conflict' }
        }
        if (current.submitted_by === req.actor) return { status: 403, code: 'self_approval_denied' }

        await data(() =>
          client.query(
            `UPDATE sdl_urmin_final_approvals
              SET status=$1,decided_by=$2,decision_reason=$3,decided_at=now(),version=version+1
            WHERE root_task_id=$4`,
            [p.decision, req.actor, p.reason.trim(), task.id],
          ),
        )
        await data(() => audit(client, req.actor, `urmin.disposisi.final.${p.decision}`, task.id))
        return { status: 200 }
      })

      if (outcome.status !== 200) {
        fail(res, outcome.status, outcome.code)
        return
      }
      respond(res, 200, {
        rootTaskId: task.id,
        approvalStatus: p.decision,
        progressPercent: p.decision === 'approved' ? 100 : 90,
      })
    }),
  )

  return router
}
