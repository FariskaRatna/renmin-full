import { createHash } from 'node:crypto'

import { withTransaction } from '../../db.js'
import { respond } from '../subbagren/shared.js'
import { AKREDITASI, ESELON, STATUS_DIKUM } from './ukp-aturan.js'
import { HttpError, body, makeHandle, pilihan, teks } from './umum.js'

/**
 * R5H33 K11/K26/K27: pilihan Jabatan dan Bagian Master Personel (set `sumda-jabatan`/`sumda-bagian` di
 * sdl_opsi_dropdown, migrasi 075). Yang tersimpan di data personel adalah NAMA (pola 047): mengganti nama di sini
 * tidak mengubah data personel (nilai lama tetap boleh dipertahankan, K28).
 *
 *   GET    /api/v1/subbagsumda/personel/opsi                  R  -> {jabatan, bagian, filter, usiaPensiun}
 *   POST   /api/v1/subbagsumda/personel/opsi/:set             U  {name} -> 201
 *   PATCH  /api/v1/subbagsumda/personel/opsi/:set/:code       U  {name}
 *   DELETE /api/v1/subbagsumda/personel/opsi/:set/:code       U  (409 code_in_use bila dipakai personel belum terarsip)
 *
 * `set` = 'jabatan' | 'bagian'. Superadmin mengelola set yang sama lewat Master Data (/admin/master, opsi-dropdown.js).
 * Didaftarkan di router personel SEBELUM `/:id`.
 */

export const SET_OPSI = Object.freeze({
  jabatan: { key: 'sumda-jabatan', prefix: 'JB', kolom: 'jabatan' },
  bagian: { key: 'sumda-bagian', prefix: 'BG', kolom: 'unit_kerja' },
})

/**
 * R5H56: lima daftar Master Personel yang HANYA dikelola Superadmin (Master Data). Sengaja TIDAK di SET_OPSI, jadi
 * `/personel/opsi/:set` menolaknya (400). `maks` = lebar kolom = `nameMax` di opsi-dropdown.js (diuji).
 * `isian` = nama isian di formulir/impor.
 */
export const SET_PILIHAN = Object.freeze({
  pangkatPertamaTambahan: { key: 'sumda-pangkat-pertama', prefix: 'PP', kolom: 'pangkat_pertama', isian: 'pangkatPertama', maks: 40 },
  agama: { key: 'sumda-agama', prefix: 'AG', kolom: 'agama', isian: 'agama', maks: 40 },
  dikpol: { key: 'sumda-dikpol', prefix: 'DP', kolom: 'dikpol_pertama', isian: 'dikpolPertama', maks: 100 },
  dikbang: { key: 'sumda-dikbang', prefix: 'DB', kolom: 'dikbang_akhir', isian: 'dikbangAkhir', maks: 100 },
  dikum: { key: 'sumda-dikum', prefix: 'DK', kolom: 'dikum', isian: 'dikum', maks: 60 },
})
/** Agama dan Pangkat pertama tambahan diurutkan `seq` (urutan Superadmin); Dik* menurut abjad. */
const URUT_SEQ = new Set(['sumda-agama', 'sumda-pangkat-pertama'])

/** Kode deterministik dari nama (sama dengan isi awal 075): prefix + 12 hex md5(lower(nama)). */
export const kodeOpsi = (prefix, nama) => `${prefix}${createHash('md5').update(nama.toLowerCase()).digest('hex').slice(0, 12).toUpperCase()}`
export const namaRapat = (s) => s.split(/\s+/).filter(Boolean).join(' ')

const handle = makeHandle({ sdl_opsi_dropdown_name_idx: 'duplicate', sdl_opsi_dropdown_pkey: 'duplicate' })
const CODE_RE = /^[A-Z][A-Z0-9_]{1,23}$/

async function audit(c, actor, event, subject, set) {
  await c.query('INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
    [actor, event, 'subbagsumda.personel', subject, { set }])
}

export function pasangOpsiPersonel(router, { pool, need, json, P, TANDA, USIA_PENSIUN }) {
  router.get('/opsi', handle(async (req, res) => {
    await need(req, P.read)
    const rows = (await pool.query(
      "SELECT set_key,code,name FROM sdl_opsi_dropdown WHERE set_key IN ('sumda-jabatan','sumda-bagian') ORDER BY set_key, lower(name), code")).rows
    // R5H56 (aditif): lima daftar Superadmin.
    const pil = (await pool.query(
      'SELECT set_key,code,name,seq FROM sdl_opsi_dropdown WHERE set_key = ANY($1) ORDER BY set_key, lower(name), code',
      [Object.values(SET_PILIHAN).map((x) => x.key)])).rows
    const daftar = (key) => {
      const xs = pil.filter((r) => r.set_key === key)
      if (URUT_SEQ.has(key)) xs.sort((a, b) => Number(a.seq) - Number(b.seq))
      return xs.map((r) => ({ code: r.code, name: r.name }))
    }
    // K17: pilihan filter dari nilai yang benar-benar ada (personel belum terarsip).
    const nilai = async (kol) => (await pool.query(
      `SELECT DISTINCT ${kol} AS v FROM sdl_sumda_personel WHERE deleted_at IS NULL AND ${kol}<>'' ORDER BY 1 LIMIT 500`)).rows.map((r) => r.v)
    respond(res, 200, {
      jabatan: rows.filter((r) => r.set_key === 'sumda-jabatan').map((r) => ({ code: r.code, name: r.name })),
      bagian: rows.filter((r) => r.set_key === 'sumda-bagian').map((r) => ({ code: r.code, name: r.name })),
      filter: {
        nivelering: await nilai('nivelering'), dikum: await nilai('dikum'), dikbang: await nilai('dikbang_akhir'),
        agama: daftar('sumda-agama').map((x) => x.name), tanda: TANDA.filter(Boolean),
      },
      ...Object.fromEntries(Object.entries(SET_PILIHAN).map(([k, x]) => [k, daftar(x.key)])),
      usiaPensiun: USIA_PENSIUN,
      // R5H42 (aditif): pilihan isian UKP. `eselon` hanya saran untuk Nivelering (teks bebas, M3).
      ukp: { statusDikum: STATUS_DIKUM, akreditasi: AKREDITASI, eselon: ESELON },
    })
  }))

  router.post('/opsi/:set', json, handle(async (req, res) => {
    await need(req, P.update)
    const s = SET_OPSI[pilihan(req.params.set, Object.keys(SET_OPSI))]
    const name = namaRapat(teks(body(req, ['name']).name, 2, 120))
    const code = kodeOpsi(s.prefix, name)
    const item = await withTransaction(pool, async (c) => {
      await c.query('INSERT INTO sdl_opsi_dropdown(set_key,code,name) VALUES($1,$2,$3)', [s.key, code, name])
      await audit(c, req.actor, 'subbagsumda.personel.opsi.create', code, req.params.set)
      return { code, name }
    })
    respond(res, 201, { item })
  }))

  router.patch('/opsi/:set/:code', json, handle(async (req, res) => {
    await need(req, P.update)
    const s = SET_OPSI[pilihan(req.params.set, Object.keys(SET_OPSI))]
    if (!CODE_RE.test(req.params.code)) throw new HttpError(404, 'not_found')
    const name = namaRapat(teks(body(req, ['name']).name, 2, 120))
    await withTransaction(pool, async (c) => {
      const r = await c.query('UPDATE sdl_opsi_dropdown SET name=$3, updated_at=now() WHERE set_key=$1 AND code=$2', [s.key, req.params.code, name])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      await audit(c, req.actor, 'subbagsumda.personel.opsi.update', req.params.code, req.params.set)
    })
    respond(res, 200, { item: { code: req.params.code, name } })
  }))

  router.delete('/opsi/:set/:code', handle(async (req, res) => {
    await need(req, P.update)
    const s = SET_OPSI[pilihan(req.params.set, Object.keys(SET_OPSI))]
    if (!CODE_RE.test(req.params.code)) throw new HttpError(404, 'not_found')
    await withTransaction(pool, async (c) => {
      const x = (await c.query('SELECT name FROM sdl_opsi_dropdown WHERE set_key=$1 AND code=$2 FOR UPDATE', [s.key, req.params.code])).rows[0]
      if (!x) throw new HttpError(404, 'not_found')
      const dipakai = (await c.query(
        `SELECT EXISTS(SELECT 1 FROM sdl_sumda_personel WHERE deleted_at IS NULL AND lower(${s.kolom})=lower($1)) AS ok`, [x.name])).rows[0].ok
      if (dipakai) throw new HttpError(409, 'code_in_use')
      await c.query('DELETE FROM sdl_opsi_dropdown WHERE set_key=$1 AND code=$2', [s.key, req.params.code])
      await audit(c, req.actor, 'subbagsumda.personel.opsi.delete', req.params.code, req.params.set)
    })
    respond(res, 200, { ok: true })
  }))
}
