import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { deleteDraftFile, getDirectiveFile, listDraftFiles, listSentFiles, uploadDraftFile } from './attachments.js'
import { deleteDraft, getDraft, putDraft } from './draft.js'
import { aksesArahan, UNIT_PENERIMA_SQL } from './hak.js'
import { LAPORAN_BERISI_SQL, registerPemantauan } from './pemantauan.js'
import { registerTindakLanjut } from './tindak-lanjut.js'
import {
  handOverLetter,
  HandOverRefused,
  LINKABLE_LETTERS_SQL,
  mapLinkableLetter,
  readSections,
  resolveSections,
  SectionVacant,
  uniqueSections,
} from './sections.js'
import {
  appendIncomingId,
  decodeTyped,
  deny,
  isKabag,
  LETTER_LINK_SQL,
  LIST_SQL,
  mapRecipient,
  mapSummary,
  respond,
  uniqueRecipients,
  UUID_RE,
  validKind,
  validPriority,
  validText,
} from './shared.js'
import {
  appendSheet,
  DISPOSITION_OPTIONS_SQL,
  kilatTanpaTenggat,
  normalizeSheet,
  sheetAllowed,
  sheetArg,
  validSheet,
} from './sheet.js'

const CREATE_SCHEMA = {
  title: 'string',
  body: 'string',
  kind: 'string',
  priority: 'string',
  dueAt: 'time?',
  recipients: 'string[]',
  sections: 'string[]',
  draftRevision: 'int?',
  incomingId: 'string?',
  // R5H2: lembar disposisi, opsional. Lihat sheet.js.
  sheet: 'sheet',
}

function validTargets(p) {
  const sections = p.sections ?? []
  if (sections.length > 0) {
    return (p.recipients ?? []).length === 0 && uniqueSections(sections)
  }
  return uniqueRecipients(p.recipients ?? [])
}

/** Padanan validate (api.go:101). */
function validCreate(p, now) {
  if (!validText(p.title, 3, 160)) return false
  if (!validText(p.body, 8, 4000)) return false
  if (!validTargets(p)) return false
  if (!validKind(p.kind) || !validPriority(p.priority)) return false
  if (p.dueAt !== undefined && p.dueAt.getTime() < now.getTime()) return false
  if (p.incomingId !== undefined && !UUID_RE.test(p.incomingId)) return false
  return validSheet(p.sheet)
}

const CANDIDATES_SQL = `SELECT DISTINCT u.id::text AS id,u.display_name AS name,
  COALESCE((SELECT uu.unit_key FROM sdl_user_units uu WHERE uu.user_id=u.id
             ORDER BY uu.is_primary DESC,uu.unit_key LIMIT 1),'') AS unit
 FROM sdl_users u
   JOIN sdl_user_units un ON un.user_id=u.id
   JOIN sdl_org_units ou ON ou.unit_key=un.unit_key AND ou.is_active
   JOIN sdl_access_grants g ON g.user_id=u.id AND g.unit_key=un.unit_key
     AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>NOW())
   JOIN sdl_roles ro ON ro.role_key=g.role_key AND ro.is_active
 WHERE u.is_active AND NOT u.must_change_password AND u.id<>$1::uuid
   AND NOT EXISTS(SELECT 1 FROM sdl_user_roles sr WHERE sr.user_id=u.id AND sr.role_key='superadmin')
   AND NOT EXISTS(SELECT 1 FROM sdl_access_grants leader WHERE leader.user_id=u.id
                   AND leader.role_key='br_kabagrenmin' AND leader.revoked_at IS NULL
                   AND (leader.expires_at IS NULL OR leader.expires_at>NOW()))
 ORDER BY u.display_name LIMIT 300`

/** Penerima yang sah untuk create, diperiksa ulang satu per satu di transaksi. */
const RECIPIENT_VALID_SQL = `SELECT EXISTS(SELECT 1 FROM sdl_users u
   JOIN sdl_user_units uu ON uu.user_id=u.id
   JOIN sdl_org_units ou ON ou.unit_key=uu.unit_key AND ou.is_active
   JOIN sdl_access_grants g ON g.user_id=u.id AND g.unit_key=uu.unit_key
     AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>NOW())
   JOIN sdl_roles ro ON ro.role_key=g.role_key AND ro.is_active
  WHERE u.id=$1::uuid AND u.id<>$2::uuid AND u.is_active AND NOT u.must_change_password
    AND NOT EXISTS(SELECT 1 FROM sdl_user_roles sr WHERE sr.user_id=u.id AND sr.role_key='superadmin')
    AND NOT EXISTS(SELECT 1 FROM sdl_access_grants gr WHERE gr.user_id=u.id
                    AND gr.role_key='br_kabagrenmin' AND gr.revoked_at IS NULL
                    AND (gr.expires_at IS NULL OR gr.expires_at>NOW()))) AS ok`

export function createDirectivesRouter({ pool, config, files }) {
  const router = Router()
  const json = rawBody(BODY_LIMITS.DIRECTIVE_CREATE)
  const smallJson = rawBody(BODY_LIMITS.DIRECTIVE_DRAFT_SMALL)
  const fileBody = rawBody(BODY_LIMITS.DIRECTIVE_FILE)

  const handle = (fn) => async (req, res, next) => {
    try {
      await fn(req, res)
    } catch (error) {
      next(error)
    }
  }

  /** isKabag dengan pemetaan 503 seragam; false kalau respons sudah ditulis. */
  const kabagOrFail = async (res, actor) => {
    try {
      return { ok: true, kabag: await isKabag(pool, actor) }
    } catch {
      deny(res, 503)
      return { ok: false }
    }
  }

  router.get(
    '/meta',
    handle(async (req, res) => {
      const check = await kabagOrFail(res, req.actor)
      if (!check.ok) return
      respond(res, 200, { canIssue: check.kabag })
    }),
  )

  router.get(
    '/candidates',
    handle(async (req, res) => {
      const check = await kabagOrFail(res, req.actor)
      if (!check.ok) return
      if (!check.kabag) {
        deny(res, 403)
        return
      }
      let rows
      try {
        ;({ rows } = await pool.query(CANDIDATES_SQL, [req.actor]))
      } catch {
        deny(res, 503)
        return
      }
      respond(res, 200, { items: rows.map(mapRecipient) })
    }),
  )

  router.get(
    '/sections',
    handle(async (req, res) => {
      const check = await kabagOrFail(res, req.actor)
      if (!check.ok) return
      if (!check.kabag) {
        deny(res, 403)
        return
      }
      let items
      try {
        items = await readSections(pool, req.actor)
      } catch {
        deny(res, 503)
        return
      }
      respond(res, 200, { items })
    }),
  )

  router.get(
    '/letters',
    handle(async (req, res) => {
      const check = await kabagOrFail(res, req.actor)
      if (!check.ok) return
      if (!check.kabag) {
        deny(res, 403)
        return
      }
      let rows
      try {
        ;({ rows } = await pool.query(LINKABLE_LETTERS_SQL, [req.actor]))
      } catch {
        deny(res, 503)
        return
      }
      respond(res, 200, { items: rows.map(mapLinkableLetter) })
    }),
  )

  router.get(
    '/disposition-options',
    handle(async (req, res) => {
      let rows
      try {
        ;({ rows } = await pool.query(DISPOSITION_OPTIONS_SQL))
      } catch {
        deny(res, 503)
        return
      }
      respond(res, 200, { items: rows.map((row) => ({ code: row.code, name: row.name })) })
    }),
  )

  router.get('/draft/attachments', handle(listDraftFiles({ pool, config })))
  router.post('/draft/attachments', fileBody, handle(uploadDraftFile({ pool, config, files })))
  router.delete('/draft/attachments/:fileID', handle(deleteDraftFile({ pool, config })))
  router.get('/attachments/:fileID/download', handle(getDirectiveFile({ pool, config, files })))
  router.get('/draft', handle(getDraft({ pool, config })))
  router.put('/draft', json, handle(putDraft({ pool, config })))
  router.delete('/draft', smallJson, handle(deleteDraft({ pool, config })))

  router.get(
    '/inbox',
    handle(async (req, res) => {
      let items
      try {
        const { rows } = await pool.query(
          `${LIST_SQL} WHERE EXISTS(SELECT 1 FROM sdl_leadership_directive_recipients rr
            WHERE rr.directive_id=d.id AND rr.recipient_id=$1::uuid)
          ORDER BY d.created_at DESC LIMIT 150`,
          [req.actor],
        )
        items = rows.map(mapSummary)

        const mine = await pool.query(
          `SELECT directive_id::text AS id,read_at,acknowledged_at
           FROM sdl_leadership_directive_recipients WHERE recipient_id=$1::uuid ORDER BY directive_id`,
          [req.actor],
        )
        const byId = new Map(mine.rows.map((row) => [row.id, row]))
        for (const item of items) {
          const row = byId.get(item.id)
          if (!row) continue
          // omitempty: field hanya muncul kalau stempelnya benar-benar ada.
          if (row.read_at !== null) item.myReadAt = row.read_at
          if (row.acknowledged_at !== null) item.myAcknowledgedAt = row.acknowledged_at
        }
        items.forEach((item, index) => appendSheet(appendIncomingId(item, rows[index]), rows[index]))
      } catch {
        deny(res, 503)
        return
      }
      respond(res, 200, { items })
    }),
  )

  router.get(
    '/sent',
    handle(async (req, res) => {
      const check = await kabagOrFail(res, req.actor)
      if (!check.ok) return
      if (!check.kabag) {
        deny(res, 403)
        return
      }
      let rows
      try {
        ;({ rows } = await pool.query(`${LIST_SQL} WHERE d.issuer_id=$1::uuid ORDER BY d.created_at DESC LIMIT 150`, [
          req.actor,
        ]))
      } catch {
        deny(res, 503)
        return
      }
      let items
      try {
        items = rows.map((row) => appendSheet(appendIncomingId(mapSummary(row), row), row))
      } catch {
        // Lembar rusak di database: Go gagal di scan() dan menjawab 503.
        deny(res, 503)
        return
      }
      respond(res, 200, { items })
    }),
  )

  router.get(
    '/notifications',
    handle(async (req, res) => {
      let unread
      try {
        const { rows } = await pool.query(
          `SELECT COUNT(*)::int AS n FROM sdl_leadership_directive_recipients
          WHERE recipient_id=$1::uuid AND read_at IS NULL`,
          [req.actor],
        )
        unread = rows[0].n
      } catch {
        deny(res, 503)
        return
      }

      const check = await kabagOrFail(res, req.actor)
      if (!check.ok) return

      let ackUnseen = 0
      if (check.kabag) {
        try {
          const { rows } = await pool.query(
            `SELECT COUNT(*)::int AS n FROM sdl_leadership_directive_recipients rr
             JOIN sdl_leadership_directives d ON d.id=rr.directive_id
            WHERE d.issuer_id=$1::uuid AND rr.acknowledged_at IS NOT NULL AND rr.issuer_seen_at IS NULL`,
            [req.actor],
          )
          ackUnseen = rows[0].n
        } catch {
          deny(res, 503)
          return
        }
      }

      respond(res, 200, {
        unread,
        newAcknowledgements: ackUnseen,
        total: unread + ackUnseen,
        canIssue: check.kabag,
      })
    }),
  )

  router.post(
    '/',
    json,
    handle(async (req, res) => {
      const check = await kabagOrFail(res, req.actor)
      if (!check.ok) return
      if (!check.kabag) {
        deny(res, 403)
        return
      }

      const decoded = decodeTyped(req, CREATE_SCHEMA)
      if (!decoded.ok || !validCreate(decoded.value, new Date())) {
        deny(res, 400)
        return
      }
      const p = decoded.value
      if (p.draftRevision !== undefined && p.draftRevision < 1) {
        deny(res, 400)
        return
      }
      if (kilatTanpaTenggat(p)) {
        respond(res, 400, { error: 'tenggat_wajib' })
        return
      }

      let outcome
      try {
        outcome = await withTransaction(pool, async (client) => {
          if (p.draftRevision !== undefined) {
            const draft = await client.query(
              'SELECT revision FROM sdl_leadership_directive_drafts WHERE issuer_id=$1::uuid FOR UPDATE',
              [req.actor],
            )
            if (draft.rows.length === 0 || Number(draft.rows[0].revision) !== p.draftRevision) {
              return { kind: 'draft_conflict' }
            }
          }

          let targets
          if ((p.sections ?? []).length > 0) {
            try {
              targets = await resolveSections(client, p.sections, req.actor)
            } catch (error) {
              if (error instanceof SectionVacant) return { kind: 'invalid' }
              throw error
            }
          } else {
            targets = (p.recipients ?? []).map((id) => ({ userId: id, section: null, unit: null }))
          }

          for (const target of targets) {
            const valid = await client.query(RECIPIENT_VALID_SQL, [target.userId, req.actor])
            if (valid.rows[0].ok !== true) return { kind: 'invalid' }
          }

          if (p.incomingId !== undefined) {
            const linkable = await client.query(LETTER_LINK_SQL, [p.incomingId, req.actor])
            if (linkable.rows[0].ok !== true) return { kind: 'invalid' }
          }

          const sheet = normalizeSheet(p.sheet)
          if (!(await sheetAllowed(client, sheet, p.incomingId, targets))) return { kind: 'invalid' }

          const created = await client.query(
            `INSERT INTO sdl_leadership_directives(issuer_id,title,body,kind,priority,due_at,incoming_id,sheet)
           VALUES($1::uuid,$2,$3,$4,$5,$6,$7::uuid,$8::jsonb) RETURNING id::text AS id`,
            [
              req.actor,
              p.title.trim(),
              p.body.trim(),
              p.kind,
              p.priority,
              p.dueAt ?? null,
              p.incomingId ?? null,
              sheetArg(sheet),
            ],
          )
          const id = created.rows[0].id

          for (const target of targets) {
            await client.query(
              `INSERT INTO sdl_leadership_directive_recipients(directive_id,recipient_id,section_key)
             VALUES($1::uuid,$2::uuid,$3)`,
              [id, target.userId, target.section ?? null],
            )
          }
          await client.query(
            `INSERT INTO sdl_leadership_directive_events(directive_id,actor_id,event_key)
           VALUES($1::uuid,$2::uuid,'sent')`,
            [id, req.actor],
          )

          if (p.incomingId !== undefined && (p.sections ?? []).length > 0) {
            try {
              await handOverLetter(client, {
                incoming: p.incomingId,
                actor: req.actor,
                title: p.title.trim(),
                targets,
              })
            } catch (error) {
              if (error instanceof HandOverRefused) return { kind: 'invalid' }
              throw error
            }
          }

          if (p.draftRevision !== undefined) {
            await client.query(
              `UPDATE sdl_leadership_directive_files SET directive_id=$1::uuid
              WHERE issuer_id=$2::uuid AND directive_id IS NULL`,
              [id, req.actor],
            )
            await client.query('DELETE FROM sdl_leadership_directive_drafts WHERE issuer_id=$1::uuid AND revision=$2', [
              req.actor,
              p.draftRevision,
            ])
          }
          return { kind: 'created', id }
        })
      } catch {
        deny(res, 503)
        return
      }

      if (outcome.kind === 'draft_conflict') {
        respond(res, 409, { error: 'draft_conflict' })
        return
      }
      if (outcome.kind === 'invalid') {
        deny(res, 400)
        return
      }
      respond(res, 201, { id: outcome.id })
    }),
  )

  // R5H58 (Express saja): rute statis, wajib sebelum '/:id'.
  registerPemantauan(router, { pool })

  router.get('/:id/attachments', handle(listSentFiles({ pool, config })))

  const AGENDA_SURAT_SQL = `SELECT r.fields->>'nomorSurat' AS nomor,w.classification='biasa' AS biasa
    FROM sdl_urmin_registry r JOIN sdl_unit_work_records w ON w.id=r.work_record_id
   WHERE r.kind='surat_keluar' AND r.deleted_at IS NULL
     AND r.fields->>'rujukanArahanId'=$1 AND COALESCE(r.fields->>'nomorSurat','')<>''
   ORDER BY r.created_at,r.id LIMIT 1`

  router.get(
    '/:id',
    handle(async (req, res) => {
      const id = req.params.id
      if (!UUID_RE.test(id)) {
        deny(res, 404)
        return
      }
      const check = await kabagOrFail(res, req.actor)
      if (!check.ok) return

      let item
      try {
        const akses = await aksesArahan(pool, req.actor, id)
        const { rows } = akses ? await pool.query(`${LIST_SQL} WHERE d.id=$1::uuid`, [id]) : { rows: [] }
        if (rows.length === 0) {
          deny(res, 404)
          return
        }
        item = mapSummary(rows[0])

        const mine = await pool.query(
          `SELECT read_at,acknowledged_at FROM sdl_leadership_directive_recipients
          WHERE directive_id=$1::uuid AND recipient_id=$2::uuid`,
          [id, req.actor],
        )
        if (mine.rows.length > 0) {
          if (mine.rows[0].read_at !== null) item.myReadAt = mine.rows[0].read_at
          if (mine.rows[0].acknowledged_at !== null) item.myAcknowledgedAt = mine.rows[0].acknowledged_at
        }

        // Daftar penerima beserta statusnya hanya untuk penerbitnya sendiri.
        if (check.kabag && item.issuerId === req.actor) {
          const recipients = await pool.query(
            `SELECT rr.recipient_id::text AS id,u.display_name AS name,
             COALESCE((SELECT uu.unit_key FROM sdl_user_units uu WHERE uu.user_id=u.id
                        ORDER BY uu.is_primary DESC,uu.unit_key LIMIT 1),'') AS unit,
             rr.section_key,rr.read_at,rr.acknowledged_at
             FROM sdl_leadership_directive_recipients rr
             JOIN sdl_users u ON u.id=rr.recipient_id
            WHERE rr.directive_id=$1::uuid ORDER BY u.display_name`,
            [id],
          )
          // omitempty pada slice: daftar kosong HILANG dari respons, bukan [].
          if (recipients.rows.length > 0) {
            item.recipients = recipients.rows.map(mapRecipient)
          }
        } else if (!akses.semua) {
          // R5H58: pimpinan unit / Kaurmin. Angka global milik arahan akan membocorkan unit lain, jadi dihitung ulang.
          const { rows: orang } = await pool.query(
            `SELECT r.recipient_id::text AS id,u.display_name AS name,${UNIT_PENERIMA_SQL} AS unit,
               r.section_key,r.read_at,r.acknowledged_at,${LAPORAN_BERISI_SQL} AS lapor
               FROM sdl_leadership_directive_recipients r JOIN sdl_users u ON u.id=r.recipient_id
              WHERE r.directive_id=$1::uuid AND ($2::boolean OR ${UNIT_PENERIMA_SQL}=ANY($3::text[]))
              ORDER BY u.display_name`,
            [id, akses.lembar, akses.units],
          )
          item.akses = akses.lembar ? 'lembar' : 'unit'
          // K10: hak lembar tidak mencakup isi arahan.
          if (akses.lembar) delete item.body
          item.total = orang.length
          item.read = orang.filter((x) => x.read_at !== null).length
          item.acknowledged = orang.filter((x) => x.acknowledged_at !== null).length
          item.recipients = orang.map((x) => ({ ...mapRecipient(x), tindakLanjut: x.lapor }))
        }
        // Paling akhir, sesudah my* DAN recipients.
        appendIncomingId(item, rows[0])
        appendSheet(item, rows[0])
        const agenda = await pool.query(AGENDA_SURAT_SQL, [id])
        // Nomor surat balasan Rahasia hanya untuk penerbit dan penerima.
        if (agenda.rows.length > 0 && (akses.semua || agenda.rows[0].biasa)) item.agendaSurat = agenda.rows[0].nomor
      } catch {
        deny(res, 503)
        return
      }
      respond(res, 200, item)
    }),
  )

  const event = (kind) =>
    handle(async (req, res) => {
      const id = req.params.id
      if (!UUID_RE.test(id)) {
        deny(res, 404)
        return
      }

      let outcome
      try {
        outcome = await withTransaction(pool, async (client) => {
          const found = await client.query(
            `SELECT EXISTS(SELECT 1 FROM sdl_leadership_directive_recipients
             WHERE directive_id=$1::uuid AND recipient_id=$2::uuid) AS ok`,
            [id, req.actor],
          )
          if (found.rows[0].ok !== true) return { status: 404 }

          const sql =
            kind === 'read'
              ? `WITH changed AS (UPDATE sdl_leadership_directive_recipients SET read_at=NOW()
               WHERE directive_id=$1::uuid AND recipient_id=$2::uuid AND read_at IS NULL RETURNING 1)
             SELECT EXISTS(SELECT 1 FROM changed) AS changed`
              : `WITH changed AS (UPDATE sdl_leadership_directive_recipients
               SET read_at=COALESCE(read_at,NOW()),acknowledged_at=NOW()
               WHERE directive_id=$1::uuid AND recipient_id=$2::uuid AND acknowledged_at IS NULL RETURNING 1)
             SELECT EXISTS(SELECT 1 FROM changed) AS changed`
          const updated = await client.query(sql, [id, req.actor])
          const changed = updated.rows[0].changed === true

          if (changed) {
            await client.query(
              `INSERT INTO sdl_leadership_directive_events(directive_id,actor_id,recipient_id,event_key)
             VALUES($1::uuid,$2::uuid,$2::uuid,$3)`,
              [id, req.actor, kind],
            )
          }
          return { status: 200, changed }
        })
      } catch {
        deny(res, 503)
        return
      }

      if (outcome.status !== 200) {
        deny(res, outcome.status)
        return
      }
      respond(res, 200, { updated: outcome.changed })
    })

  router.post('/:id/read', handle(event('read')))

  router.post('/:id/acknowledge', handle(event('acknowledged')))

  router.post(
    '/:id/ack-seen',
    handle(async (req, res) => {
      const id = req.params.id
      if (!UUID_RE.test(id)) {
        deny(res, 404)
        return
      }
      const check = await kabagOrFail(res, req.actor)
      if (!check.ok) return
      if (!check.kabag) {
        deny(res, 403)
        return
      }

      let changed
      try {
        changed = await withTransaction(pool, async (client) => {
          const seen = await client.query(
            `UPDATE sdl_leadership_directive_recipients rr SET issuer_seen_at=NOW()
             FROM sdl_leadership_directives d
            WHERE rr.directive_id=d.id AND d.id=$1::uuid AND d.issuer_id=$2::uuid
              AND rr.acknowledged_at IS NOT NULL AND rr.issuer_seen_at IS NULL`,
            [id, req.actor],
          )
          const any = seen.rowCount > 0
          if (any) {
            await client.query(
              `INSERT INTO sdl_leadership_directive_events(directive_id,actor_id,event_key)
             VALUES($1::uuid,$2::uuid,'ack_seen')`,
              [id, req.actor],
            )
          }
          return any
        })
      } catch {
        deny(res, 503)
        return
      }
      respond(res, 200, { updated: changed })
    }),
  )

  // R5H23 (migrasi 066, Express saja): tindak lanjut penerima arahan.
  registerTindakLanjut(router, { pool, config, files })

  return router
}
