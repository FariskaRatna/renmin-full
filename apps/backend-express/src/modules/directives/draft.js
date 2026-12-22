import { withTransaction } from '../../db.js'
import {
  decodeTyped,
  deny,
  draftConflict,
  draftPermission,
  respond,
  uniqueDraftRecipients,
  UUID_RE,
  validKind,
  validPriority,
} from './shared.js'
import { uniqueDraftSections } from './sections.js'
import { decodeSheet, normalizeSheet, sheetArg, validSheet } from './sheet.js'

const DRAFT_SCHEMA = {
  title: 'string',
  body: 'string',
  kind: 'string',
  priority: 'string',
  dueAt: 'string',
  recipients: 'string[]',
  sections: 'string[]',
  revision: 'int',
  incomingId: 'string?',
  // R5H2. Bentuk saja; master disposisi baru diperiksa saat kirim.
  sheet: 'sheet',
}

const DELETE_SCHEMA = { revision: 'int' }

const LOCAL_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

function validLocalDateTime(value) {
  if (!LOCAL_DATETIME_RE.test(value)) return false
  const year = Number(value.slice(0, 4))
  const month = Number(value.slice(5, 7))
  const day = Number(value.slice(8, 10))
  const hour = Number(value.slice(11, 13))
  const minute = Number(value.slice(14, 16))
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59) return false
  const probe = new Date(Date.UTC(year, month - 1, day))
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day
}

/** Padanan validDraft (draft.go:35). Judul dan isi TIDAK punya batas bawah. */
function validDraft(d) {
  if ([...d.title].length > 160) return false
  if ([...d.body].length > 4000) return false
  if (!validKind(d.kind) || !validPriority(d.priority)) return false
  if (!uniqueDraftRecipients(d.recipients ?? [])) return false
  if (!uniqueDraftSections(d.sections ?? [])) return false
  if (d.dueAt !== '' && !validLocalDateTime(d.dueAt)) return false
  if (d.incomingId !== undefined && !UUID_RE.test(d.incomingId)) return false
  return validSheet(d.sheet)
}

export function getDraft({ pool }) {
  return async (req, res) => {
    if (!(await draftPermission(res, pool, req.actor))) return

    let rows
    try {
      ;({ rows } = await pool.query(
        `SELECT title,body,kind,priority,due_at_local,recipient_ids,section_keys,
           incoming_id::text AS incoming_id,sheet,revision,updated_at
           FROM sdl_leadership_directive_drafts WHERE issuer_id=$1::uuid`,
        [req.actor],
      ))
    } catch {
      deny(res, 503)
      return
    }

    // Tidak ada draf bukan kesalahan: 200 dengan draft:null, bukan 404.
    if (rows.length === 0) {
      respond(res, 200, { draft: null })
      return
    }

    const row = rows[0]
    const recipients = Array.isArray(row.recipient_ids) ? row.recipient_ids : undefined
    const sectionKeys = Array.isArray(row.section_keys) ? row.section_keys : undefined
    if (!recipients || !sectionKeys) {
      deny(res, 503)
      return
    }
    // R5H2: lembar yang tidak bisa di-unmarshal adalah baris rusak -> 503.
    let sheet
    try {
      sheet = decodeSheet(row.sheet)
    } catch {
      deny(res, 503)
      return
    }

    const draft = {
      title: row.title,
      body: row.body,
      kind: row.kind,
      priority: row.priority,
      dueAt: row.due_at_local,
      recipients,
      sections: sectionKeys,
      incomingId: row.incoming_id ?? null,
    }
    if (sheet !== undefined) draft.sheet = sheet

    respond(res, 200, {
      draft,
      revision: Number(row.revision),
      updatedAt: row.updated_at,
    })
  }
}

export function putDraft({ pool }) {
  return async (req, res) => {
    if (!(await draftPermission(res, pool, req.actor))) return

    const decoded = decodeTyped(req, DRAFT_SCHEMA)
    if (!decoded.ok || decoded.value.revision < 0 || !validDraft(decoded.value)) {
      deny(res, 400)
      return
    }
    const d = decoded.value
    const recipients = JSON.stringify(d.recipients ?? [])
    const sectionKeys = JSON.stringify(d.sections ?? [])
    const sheet = sheetArg(normalizeSheet(d.sheet))

    let rows
    try {
      ;({ rows } = await pool.query(
        `INSERT INTO sdl_leadership_directive_drafts AS d(issuer_id,title,body,kind,priority,due_at_local,recipient_ids,section_keys,incoming_id,sheet,revision,updated_at)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::uuid,$11::jsonb,1,NOW())
         ON CONFLICT(issuer_id) DO UPDATE SET title=EXCLUDED.title,body=EXCLUDED.body,kind=EXCLUDED.kind,
           priority=EXCLUDED.priority,due_at_local=EXCLUDED.due_at_local,recipient_ids=EXCLUDED.recipient_ids,
           section_keys=EXCLUDED.section_keys,incoming_id=EXCLUDED.incoming_id,sheet=EXCLUDED.sheet,
           revision=d.revision+1,updated_at=NOW()
         WHERE d.revision=$10 RETURNING revision,updated_at`,
        [
          req.actor,
          d.title,
          d.body,
          d.kind,
          d.priority,
          d.dueAt,
          recipients,
          sectionKeys,
          d.incomingId ?? null,
          d.revision,
          sheet,
        ],
      ))
    } catch {
      deny(res, 503)
      return
    }

    if (rows.length === 0) {
      draftConflict(res)
      return
    }

    respond(res, 200, {
      revision: Number(rows[0].revision),
      updatedAt: rows[0].updated_at,
    })
  }
}

export function deleteDraft({ pool }) {
  return async (req, res) => {
    if (!(await draftPermission(res, pool, req.actor))) return

    const decoded = decodeTyped(req, DELETE_SCHEMA)
    if (!decoded.ok || decoded.value.revision < 0) {
      deny(res, 400)
      return
    }
    const revision = decoded.value.revision

    let outcome
    try {
      outcome = await withTransaction(pool, async (client) => {
        let currentRevision
        try {
          const current = await client.query(
            'SELECT revision FROM sdl_leadership_directive_drafts WHERE issuer_id=$1::uuid FOR UPDATE',
            [req.actor],
          )
          if (current.rows.length === 0) return 'conflict'
          currentRevision = Number(current.rows[0].revision)
        } catch {
          if (revision !== 0) return 'conflict'
          throw new Error('draft lookup failed')
        }
        if (currentRevision !== revision) return 'conflict'
        await client.query(
          'DELETE FROM sdl_leadership_directive_files WHERE issuer_id=$1::uuid AND directive_id IS NULL',
          [req.actor],
        )
        const removed = await client.query(
          'DELETE FROM sdl_leadership_directive_drafts WHERE issuer_id=$1::uuid AND revision=$2',
          [req.actor, revision],
        )
        if (removed.rowCount !== 1) throw new DraftVanished()
        return 'deleted'
      })
    } catch (error) {
      if (error instanceof DraftVanished) {
        draftConflict(res)
        return
      }
      deny(res, 503)
      return
    }

    if (outcome === 'conflict') {
      draftConflict(res)
      return
    }
    respond(res, 200, { deleted: true })
  }
}

class DraftVanished extends Error {}
