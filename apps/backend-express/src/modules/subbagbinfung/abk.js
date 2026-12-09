import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { createFileStore } from '../../storage/files.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { bukaPdfDari, pasangHeaderUnduh } from '../subbagsumda/lampiran.js'
import { AMBANG, MAKS_BERKAS, MAKS_KESATUAN, TOL_PERSEN, daftarKurang90, subtotal } from './abk-urai.js'
import { pasangImporAbk } from './abk-impor.js'
import { cekQuery } from './peraturan.js'
import { HttpError, body, idParam, makeHandle, permit, permitPredikat, teks } from './umum.js'

/**
 * R5H48: Subbagbinfung — ABK (migrasi 091). Snapshot impor "Rekapitulasi SI ABK" per kesatuan. EXPRESS SAJA.
 * Dokumen: docs/R5H48-BINFUNG-ABK.md; kontrak: API-CONTRACT § R5H48. Dipasang di /api/v1/subbagbinfung/abk.
 *
 *   GET  /capabilities
 *   GET  /impor?tahun=&ditarik=1&page=&size=
 *   POST /impor?mode=pratinjau|simpan …        (abk-impor.js)
 *   GET  /impor/:id
 *   GET  /impor/:id/berkas
 *   POST /impor/:id/hapus
 *
 * OTORISASI: PERMIT_SQL Binfung (umum.js), diputus di SQL — bukan Engine A atau B. Baca = `abk.read`; predikat yang sama
 * DIULANG di WHERE setiap query baca (daftar, detail header + baris, unduh), tanpa penyaringan hak di JS. Impor dan hapus
 * = `abk.impor` (impor juga butuh read). Register lama kind=abk (Engine B, /subbagbinfung/registry) tidak disentuh (A10).
 * Snapshot tidak pernah diubah isinya; hapus = ditarik (soft), baris dan Excel asli tetap (A2, K10).
 */

export const P = Object.freeze({ read: 'subbagbinfung.abk.read', impor: 'subbagbinfung.abk.impor' })
export const SUBJEK = 'subbagbinfung.abk'
export const TABEL_BERKAS = 'sdl_binfung_abk_impor'
/** K11 + review D3: ≤ 300 snapshot AKTIF, dan ≤ 1000 total termasuk yang dihapus (batas disk; siklus impor→hapus tidak lagi
 * mengunci fitur setelah 300). */
export const MAKS_SNAPSHOT = 300
export const MAKS_SNAPSHOT_TOTAL = 1000

/** Hak baca diulang di WHERE: `$a` = id aktor (teks), `$b` = text[] [abk.read]. */
export const hakBaca = (a, b) => permitPredikat(a, `ANY(${b}::text[])`)
export const argHak = (actor) => [String(actor), [P.read]]

const UKURAN_HALAMAN = new Set([10, 25, 50, 100])
const num = (v) => (v === null || v === undefined ? null : Number(v))

export const KOLOM_IMPOR = `i.id::text,i.judul,i.sheet,i.periode_teks,i.periode_awal::text,i.periode_akhir::text,i.tahun,i.total_kesatuan,
    i.total_beban_kerja,i.total_jumlah_waktu,i.total_jumlah_input,i.total_dsp,i.total_persentase,i.jumlah_baris,i.jumlah_kelompok,
    i.jumlah_peringatan,i.filename,i.size_bytes,i.created_at,cu.display_name AS created_name,i.ditarik_at,i.ditarik_alasan,
    tu.display_name AS ditarik_name,i.version,
    (SELECT count(*)::int FROM sdl_binfung_abk_baris b WHERE b.impor_id=i.id AND b.persentase < ${AMBANG}) AS jumlah_kurang90`
export const DARI_IMPOR = `FROM sdl_binfung_abk_impor i
    LEFT JOIN sdl_users cu ON cu.id=i.created_by
    LEFT JOIN sdl_users tu ON tu.id=i.ditarik_by`

export function mapImpor(r) {
  return {
    id: r.id, judul: r.judul, sheet: r.sheet, periodeTeks: r.periode_teks, periodeAwal: r.periode_awal, periodeAkhir: r.periode_akhir,
    tahun: r.tahun, jumlahBaris: r.jumlah_baris, jumlahKelompok: r.jumlah_kelompok, jumlahPeringatan: r.jumlah_peringatan,
    jumlahKurang90: r.jumlah_kurang90,
    total: {
      kesatuan: r.total_kesatuan, bebanKerja: num(r.total_beban_kerja), jumlahWaktu: num(r.total_jumlah_waktu),
      jumlahInput: r.total_jumlah_input, dsp: r.total_dsp, persentase: num(r.total_persentase),
    },
    filename: r.filename, size: r.size_bytes, createdAt: r.created_at, createdByName: r.created_name ?? '',
    ditarik: r.ditarik_at !== null, ditarikAt: r.ditarik_at, ditarikByName: r.ditarik_name ?? '', ditarikAlasan: r.ditarik_alasan,
    version: r.version,
  }
}

/** Satu snapshot, hak baca diulang di WHERE. Tak ada baris = 404. */
export async function ambilImpor(c, id, actor) {
  const r = await c.query(`SELECT ${KOLOM_IMPOR} ${DARI_IMPOR} WHERE i.id=$1::uuid AND ${hakBaca('$2', '$3')}`, [id, ...argHak(actor)])
  if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
  return mapImpor(r.rows[0])
}

export function createAbkRouter({ pool, config, files: store = createFileStore(config) }) {
  const evidenceKey = config?.evidenceKey
  const handle = makeHandle({ sdl_binfung_abk_impor_sha256_aktif_uq: 'sudah_diimpor', sdl_binfung_abk_baris_kesatuan_uq: 'kesatuan_ganda' })
  const router = Router()
  const json = rawBody(BODY_LIMITS.SUMDA)
  const { can, need } = permit(pool)
  const needRead = (req) => need(req, P.read)

  /** A12: audit tanpa angka, nama kesatuan, nama berkas, atau alasan: hanya kunci daftar putih. subject_id huruf kecil. */
  async function audit(c, actor, event, subject, meta = {}) {
    const out = {}
    for (const k of ['tahun', 'jumlah', 'version']) if (Object.hasOwn(meta, k)) out[k] = meta[k]
    await c.query(
      'INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
      [actor, `${SUBJEK}.${event}`, SUBJEK, String(subject).toLowerCase(), out])
  }

  router.get('/capabilities', handle(async (req, res) => {
    cekQuery(req.query, [])
    const [read, impor] = await Promise.all([P.read, P.impor].map((k) => can(req.actor, k)))
    respond(res, 200, {
      canRead: read, canImpor: read && impor, maksUkuran: MAKS_BERKAS, maksKesatuan: MAKS_KESATUAN, ambang: AMBANG,
      toleransiPersentase: TOL_PERSEN, tipe: ['xlsx'],
    })
  }))

  router.get('/impor', handle(async (req, res) => {
    await needRead(req)
    cekQuery(req.query, ['tahun', 'ditarik', 'page', 'size'])
    const page = req.query.page === undefined ? 1 : parseGoInt(String(req.query.page))
    const size = req.query.size === undefined ? 25 : parseGoInt(String(req.query.size))
    if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size)) throw new HttpError(400, 'invalid_input')
    const d = String(req.query.ditarik ?? '')
    if (d !== '' && d !== '1') throw new HttpError(400, 'invalid_input')
    const args = argHak(req.actor)
    const where = [hakBaca('$1', '$2')]
    if (d !== '1') where.push('i.ditarik_at IS NULL')
    if (req.query.tahun !== undefined && req.query.tahun !== '') {
      if (!/^\d{4}$/.test(req.query.tahun) || Number(req.query.tahun) < 2000 || Number(req.query.tahun) > 2100) throw new HttpError(400, 'invalid_input')
      args.push(Number(req.query.tahun)); where.push(`i.tahun=$${args.length}`)
    }
    const w = where.join(' AND ')
    const total = (await pool.query(`SELECT count(*)::int AS n FROM sdl_binfung_abk_impor i WHERE ${w}`, args)).rows[0].n
    const rows = (await pool.query(
      `SELECT ${KOLOM_IMPOR} ${DARI_IMPOR} WHERE ${w} ORDER BY i.periode_akhir DESC, i.created_at DESC, i.id
        LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
    respond(res, 200, { items: rows.map(mapImpor), total, page, size })
  }))

  router.get('/impor/:id', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id)
    cekQuery(req.query, [])
    // Snapshot yang ditarik tetap 200 (ditarik:true).
    const item = await ambilImpor(pool, id, req.actor)
    const rows = (await pool.query(
      `SELECT b.urut,b.kelompok,b.kelompok_urut,b.nomor,b.kesatuan,b.beban_kerja,b.jumlah_waktu,b.jumlah_input,b.dsp,b.persentase
         FROM sdl_binfung_abk_baris b JOIN sdl_binfung_abk_impor i ON i.id=b.impor_id
        WHERE b.impor_id=$1::uuid AND ${hakBaca('$2', '$3')} ORDER BY b.kelompok_urut, b.urut`, [id, ...argHak(req.actor)])).rows
    const baris = rows.map((b) => ({
      urut: b.urut, kelompok: b.kelompok, kelompokUrut: b.kelompok_urut, nomor: b.nomor, kesatuan: b.kesatuan,
      bebanKerja: num(b.beban_kerja), jumlahWaktu: num(b.jumlah_waktu), jumlahInput: b.jumlah_input, dsp: b.dsp, persentase: num(b.persentase),
    }))
    const kelompok = []
    for (const b of baris) {
      let k = kelompok.at(-1)
      if (!k || k.urut !== b.kelompokUrut) { k = { urut: b.kelompokUrut, nama: b.kelompok, baris: [] }; kelompok.push(k) }
      k.baris.push({ urut: b.urut, nomor: b.nomor, kesatuan: b.kesatuan, bebanKerja: b.bebanKerja, jumlahWaktu: b.jumlahWaktu,
        jumlahInput: b.jumlahInput, dsp: b.dsp, persentase: b.persentase, kurang90: b.persentase !== null && b.persentase < AMBANG })
    }
    respond(res, 200, {
      item, ambang: AMBANG,
      kelompok: kelompok.map((k) => ({ ...k, subtotal: subtotal(k.baris) })),
      kurang90: daftarKurang90(baris),
    })
  }))

  /** Unduh Excel asli. Baris dicari dengan hak di WHERE SEBELUM object storage disentuh (tak ada baris = 404). */
  router.get('/impor/:id/berkas', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id)
    cekQuery(req.query, [])
    const r = await pool.query(
      `SELECT i.filename,i.sha256,i.body,i.storage_key,i.tahun FROM sdl_binfung_abk_impor i WHERE i.id=$1::uuid AND ${hakBaca('$2', '$3')}`,
      [id, ...argHak(req.actor)])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const row = r.rows[0]
    // Nama bukaPdfDari warisan Sumda: membuka segel + memeriksa sha256 untuk isi apa pun, bukan hanya PDF.
    const plain = await bukaPdfDari(store, TABEL_BERKAS, row, evidenceKey)
    pasangHeaderUnduh(res, row.filename)
    await withTransaction(pool, (c) => audit(c, req.actor, 'berkas.download', id, { tahun: row.tahun }))
    res.status(200).end(plain)
  }))

  /** K10: hapus = ditarik (soft); baris dan Excel asli tetap; tanpa pulihkan. */
  router.post('/impor/:id/hapus', json, handle(async (req, res) => {
    // Review D2: sama dengan tombol di UI (canImpor = read ∧ impor).
    await need(req, P.read)
    await need(req, P.impor)
    const id = idParam(req.params.id)
    const b = body(req, ['alasan', 'version'])
    if (!Number.isSafeInteger(b.version) || b.version < 1) throw new HttpError(400, 'invalid_input')
    const alasan = teks(b.alasan, 0, 500, { multiline: true })
    await withTransaction(pool, async (c) => {
      const r = await c.query('SELECT version,ditarik_at,tahun FROM sdl_binfung_abk_impor WHERE id=$1::uuid FOR UPDATE', [id])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      if (r.rows[0].ditarik_at !== null) throw new HttpError(409, 'sudah_ditarik')
      if (r.rows[0].version !== b.version) throw new HttpError(409, 'version_conflict')
      await c.query(
        'UPDATE sdl_binfung_abk_impor SET ditarik_at=now(),ditarik_by=$2,ditarik_alasan=$3,version=version+1 WHERE id=$1::uuid AND ditarik_at IS NULL',
        [id, req.actor, alasan])
      await audit(c, req.actor, 'hapus', id, { tahun: r.rows[0].tahun, version: b.version + 1 })
    })
    respond(res, 200, { ok: true })
  }))

  pasangImporAbk(router, { pool, store, evidenceKey, need, P, handle, audit, hakBaca, argHak, MAKS_SNAPSHOT, MAKS_SNAPSHOT_TOTAL, ambilImpor })

  return router
}
