import { withTransaction } from '../../db.js'
import { contentDisposition } from '../../http/multipart.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { buildXlsx } from '../../http/xlsx.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { UKURAN_HALAMAN, audit, jatahUnduh, like } from './absen-baca.js'
import { KUNCI_FORMASI } from './absen-impor.js'
import { periodeSah } from './absen-rekap.js'
import { BATAS_KM, JENIS_KM, MAKS_KM_UNDUH, kunciKejadian } from './absen-tahap3.js'
import { namaRapat } from './personel-opsi.js'
import { bacaTerkunci } from './ukp.js'
import { HARI_INI, HttpError, body, idParam, makeHandle, pilihan, tanggal, teks } from './umum.js'

/**
 * R5H55 K1, K2: register Keluar-Masuk (kejadian MASUK/KELUAR/PENSIUN/MENINGGAL/PTDH per bulan menurut TMT). Migrasi 104.
 * EXPRESS SAJA. Dokumen: docs/R5H55-SUMDA-ABSEN-KELUAR-MASUK.md § Rencana Implementasi (R1, R2, R6, R7, R16, R19).
 *
 *   GET    /api/v1/subbagsumda/absen/keluar-masuk?bulan=&jenis=&q=&page=&size=     R
 *   GET    /api/v1/subbagsumda/absen/keluar-masuk/tindak-lanjut?alasan=&page=&size= R  lintas bulan
 *   POST   /api/v1/subbagsumda/absen/keluar-masuk                                  M  (hak sebelum body)
 *   PATCH  /api/v1/subbagsumda/absen/keluar-masuk/:id                              M  (hak sebelum body)
 *   DELETE /api/v1/subbagsumda/absen/keluar-masuk/:id?version=                     M  hapus lunak
 *   HEAD   /api/v1/subbagsumda/absen/keluar-masuk/unduh                            405 tanpa query/audit
 *   GET    /api/v1/subbagsumda/absen/keluar-masuk/unduh?bulan=                     R  .xlsx (jatah unduhan R5H54)
 *
 * Master TIDAK pernah diubah (K1). Kecocokan Master dihitung saat dibaca (R6): hanya personel Aktif yang belum diarsipkan;
 * personel Tidak aktif dijawab `tidak_ada` (T19, review D2 R5H52). "Perlu tindak lanjut" = kejadian TERAKHIR per nomor (R7).
 *
 * OTORISASI: bukan Engine A dan bukan Engine B. Guard operasional + PERMIT_SQL Sumda (umum.js), diputus sebelum data atau
 * body dibaca. Tanpa predikat visibilitas per baris (K4). Saringan, hitungan, dan paginasi di SQL.
 * Audit: id, nama field, versi, angka — TANPA nama, nomor, keterangan, no. TR, jabatan (K4).
 */

const handle = makeHandle({ sdl_sumda_absen_mutasi_kunci_uq: 'kejadian_ganda' })

/** Pencocokan Master satu kejadian (alias `m`): jumlah personel Aktif bernomor sama + id-nya (bila tepat satu). */
export const COCOK_SQL = (m) => `LEFT JOIN LATERAL (
   SELECT count(*)::int AS n, min(p.id::text) AS pid FROM sdl_sumda_personel p
    WHERE ${m}.nomor <> '' AND p.deleted_at IS NULL AND p.status = 'Aktif'
      AND (lower(btrim(p.nrp)) = lower(${m}.nomor) OR lower(btrim(p.nip)) = lower(${m}.nomor))) c ON TRUE`
export const COCOK_KOLOM = `CASE WHEN m.nomor = '' THEN 'tanpa_nomor' WHEN c.n = 0 THEN 'tidak_ada' WHEN c.n > 1 THEN 'ambigu' ELSE 'aktif' END`

/** CTE `km`: kejadian belum dihapus + cocok + alasan tindak lanjut (hanya kejadian terakhir per nomor, R7). */
export const KM_CTE = `WITH
 akhir AS (
  SELECT DISTINCT ON (lower(nomor)) id FROM sdl_sumda_absen_mutasi WHERE dihapus_at IS NULL AND nomor <> ''
   ORDER BY lower(nomor), tmt DESC, created_at DESC, id DESC),
 km0 AS (
  SELECT m.*, CASE WHEN c.n = 1 THEN c.pid END AS pid, ${COCOK_KOLOM} AS cocok, (a.id IS NOT NULL) AS terakhir
    FROM sdl_sumda_absen_mutasi m LEFT JOIN akhir a ON a.id = m.id ${COCOK_SQL('m')}
   WHERE m.dihapus_at IS NULL),
 km AS (
  SELECT km0.*, CASE WHEN terakhir AND jenis <> 'MASUK' AND cocok = 'aktif' THEN 'masih_aktif'
                     WHEN terakhir AND jenis = 'MASUK' AND cocok = 'tidak_ada' THEN 'belum_aktif' END AS alasan
    FROM km0)`
const KOLOM_KM = `id::text, jenis, tmt::text, nama, pangkat, nomor, jabatan, keterangan, no_tr, sumber, version, cocok, pid, alasan`
const RINGKAS_JENIS = JENIS_KM.map((j) => `count(*) FILTER (WHERE jenis='${j}')::int AS "${j}"`).join(', ')
const URUT_KM = 'ORDER BY tmt, created_at, id'

export function mapKejadian(r) {
  return {
    id: r.id, jenis: r.jenis, tmt: r.tmt, nama: r.nama, pangkat: r.pangkat, nomor: r.nomor, jabatan: r.jabatan, keterangan: r.keterangan,
    noTr: r.no_tr, sumber: r.sumber, version: r.version, master: { cocok: r.cocok, personelId: r.pid ?? null }, tindakLanjut: r.alasan != null,
  }
}
export const ringkasJenis = (r) => ({ ...Object.fromEntries(JENIS_KM.map((j) => [j, r?.[j] ?? 0])), jumlah: JENIS_KM.reduce((n, j) => n + (r?.[j] ?? 0), 0) })

function kueriKetat(req, izin) {
  for (const [k, v] of Object.entries(req.query)) if (!izin.includes(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
  return (k) => req.query[k] ?? ''
}
function halaman(s) {
  const page = s('page') === '' ? 1 : parseGoInt(s('page'))
  const size = s('size') === '' ? 10 : parseGoInt(s('size'))
  if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size)) throw new HttpError(400, 'invalid_input')
  return { page, size }
}
const versiKueri = (req) => {
  const v = parseGoInt(String(req.query.version ?? ''))
  if (v === undefined || v < 1) throw new HttpError(400, 'invalid_input')
  return v
}

const rapat = (v, max) => namaRapat(teks(v, 0, max))
const NOMOR_RE = /^[A-Za-z0-9 ._/()[\]-]{2,64}$/

/** Isian kejadian dari body (POST/PATCH, penggantian penuh). */
function isiKejadian(b) {
  const tmt = tanggal(b.tmt, 1940, 2100)
  if (!tmt) throw new HttpError(400, 'invalid_input')
  const nomor = rapat(b.nomor, BATAS_KM.nomor)
  if (nomor !== '' && !NOMOR_RE.test(nomor)) throw new HttpError(400, 'invalid_input')
  const v = {
    jenis: pilihan(b.jenis, JENIS_KM), tmt, nama: rapat(b.nama, BATAS_KM.nama), pangkat: rapat(b.pangkat, BATAS_KM.pangkat), nomor,
    jabatan: rapat(b.jabatan, BATAS_KM.jabatan), keterangan: rapat(b.keterangan, BATAS_KM.keterangan), noTr: rapat(b.noTr, BATAS_KM.noTr),
  }
  if (v.nama === '' && v.nomor === '') throw new HttpError(400, 'invalid_input')
  return v
}
const KUNCI_BODY = ['jenis', 'tmt', 'nama', 'pangkat', 'nomor', 'jabatan', 'keterangan', 'noTr']
const KOLOM_DB = { jenis: 'jenis', tmt: 'tmt', nama: 'nama', pangkat: 'pangkat', nomor: 'nomor', jabatan: 'jabatan', keterangan: 'keterangan', noTr: 'no_tr' }

const JUDUL_KM_XLSX = ['NO', 'NAMA', 'PANGKAT', 'NRP', 'JABATAN', 'STATUS', 'TMT', 'KETERANGAN', 'NO TR']
const LEBAR_KM_XLSX = [6, 34, 14, 20, 50, 12, 12, 50, 28]
const tglXlsx = (t) => `${t.slice(8, 10)}-${t.slice(5, 7)}-${t.slice(0, 4)}`

export function pasangKeluarMasukAbsen(router, { pool, need, P }) {
  const json = rawBody(BODY_LIMITS.SUMDA)
  // Hak M diperiksa SEBELUM body dibaca (pola R5H53 D1). need() di handler tetap ada.
  const hakKelola = (req, res, next) => {
    need(req, P.manage).then(() => next(), (e) => handle(async () => { throw e })(req, res))
  }
  /** R16: mutasi di bawah kunci formasi yang sama dengan impor dan tutup buku. */
  const mutasi = (fn) => withTransaction(pool, async (c) => { await c.query(KUNCI_FORMASI); return fn(c) })
  const ambil = async (c, id) => {
    const r = (await c.query(`${KM_CTE} SELECT ${KOLOM_KM} FROM km WHERE id = $1::uuid`, [id])).rows[0]
    return mapKejadian(r)
  }

  router.get('/keluar-masuk', handle(async (req, res) => {
    await need(req, P.read)
    const s = kueriKetat(req, ['bulan', 'jenis', 'q', 'page', 'size'])
    const bulanQ = s('bulan')
    if (bulanQ !== '' && !periodeSah(bulanQ)) throw new HttpError(400, 'invalid_input')
    const jenis = s('jenis')
    if (jenis !== '' && !JENIS_KM.includes(jenis)) throw new HttpError(400, 'invalid_input')
    const q = teks(s('q'), 0, 100)
    const { page, size } = halaman(s)
    const out = await bacaTerkunci(pool, async (c) => {
      const bulan = bulanQ || (await c.query(`SELECT to_char(${HARI_INI}, 'YYYY-MM') AS b`)).rows[0].b
      const args = [`${bulan}-01`]
      const lingkup = "tmt >= $1::date AND tmt < ($1::date + interval '1 month')"
      const where = [lingkup]
      if (jenis) { args.push(jenis); where.push(`jenis = $${args.length}`) }
      if (q) { args.push(like(q)); where.push(`(nama ILIKE $${args.length} OR nomor ILIKE $${args.length} OR no_tr ILIKE $${args.length})`) }
      const w = where.join(' AND ')
      const total = (await c.query(`${KM_CTE} SELECT count(*)::int AS n FROM km WHERE ${w}`, args)).rows[0].n
      const rows = (await c.query(`${KM_CTE} SELECT ${KOLOM_KM} FROM km WHERE ${w} ${URUT_KM} LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
      const ringkasan = (await c.query(`SELECT ${RINGKAS_JENIS} FROM sdl_sumda_absen_mutasi WHERE dihapus_at IS NULL AND ${lingkup}`, [args[0]])).rows[0]
      const tl = (await c.query(`${KM_CTE} SELECT count(*)::int AS n FROM km WHERE alasan IS NOT NULL`)).rows[0].n
      const ditutup = (await c.query('SELECT versi FROM sdl_sumda_absen_arsip WHERE aktif AND periode = $1::date', [args[0]])).rows[0]
      return { bulan, items: rows.map(mapKejadian), total, page, size, ringkasan: ringkasJenis(ringkasan), tindakLanjut: tl,
        bulanDitutup: ditutup ? { versi: ditutup.versi } : null }
    })
    respond(res, 200, out)
  }))

  router.get('/keluar-masuk/tindak-lanjut', handle(async (req, res) => {
    await need(req, P.read)
    const s = kueriKetat(req, ['alasan', 'page', 'size'])
    const alasan = s('alasan')
    if (alasan !== '' && !['masih_aktif', 'belum_aktif'].includes(alasan)) throw new HttpError(400, 'invalid_input')
    const { page, size } = halaman(s)
    const out = await bacaTerkunci(pool, async (c) => {
      const args = alasan ? [alasan] : []
      const w = alasan ? 'alasan = $1' : 'alasan IS NOT NULL'
      const total = (await c.query(`${KM_CTE} SELECT count(*)::int AS n FROM km WHERE ${w}`, args)).rows[0].n
      const rows = (await c.query(
        `${KM_CTE} SELECT ${KOLOM_KM} FROM km WHERE ${w} ORDER BY tmt DESC, created_at DESC, id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
      const j = (await c.query(`${KM_CTE} SELECT count(*) FILTER (WHERE alasan='masih_aktif')::int AS a, count(*) FILTER (WHERE alasan='belum_aktif')::int AS b FROM km`)).rows[0]
      return { items: rows.map((r) => ({ ...mapKejadian(r), alasan: r.alasan })), total, page, size, jumlah: { masihAktif: j.a, belumAktif: j.b } }
    })
    respond(res, 200, out)
  }))

  // HEAD tidak boleh menulis audit unduhan tanpa isi terkirim. Dipasang SEBELUM GET (Express memetakan HEAD ke GET).
  router.head('/keluar-masuk/unduh', handle(async (req, res) => {
    res.set('Allow', 'GET')
    throw new HttpError(405, 'method_not_allowed')
  }))

  router.get('/keluar-masuk/unduh', handle(async (req, res) => {
    await need(req, P.read)
    const s = kueriKetat(req, ['bulan'])
    const bulan = s('bulan')
    if (!periodeSah(bulan)) throw new HttpError(400, 'invalid_input')
    await jatahUnduh(req, res, async () => {
      const rows = await bacaTerkunci(pool, async (c) => (await c.query(
        `SELECT jenis, tmt::text, nama, pangkat, nomor, jabatan, keterangan, no_tr FROM sdl_sumda_absen_mutasi
          WHERE dihapus_at IS NULL AND tmt >= $1::date AND tmt < ($1::date + interval '1 month') ${URUT_KM} LIMIT ${MAKS_KM_UNDUH + 1}`,
        [`${bulan}-01`])).rows)
      if (rows.length > MAKS_KM_UNDUH) throw new HttpError(409, 'terlalu_banyak')
      // Sel teks ditulis inlineStr tanpa <f> (buildXlsx): nama berawalan '=' tidak pernah dijalankan.
      const xlsx = buildXlsx([{
        name: 'KELUAR-MASUK', widths: LEBAR_KM_XLSX,
        rows: [JUDUL_KM_XLSX.map((v) => ({ v, bold: true })),
          ...rows.map((r, i) => [i + 1, r.nama, r.pangkat, r.nomor, r.jabatan, r.jenis, tglXlsx(r.tmt), r.keterangan, r.no_tr])],
      }])
      // Audit ekspor SEBELUM berkas dikirim (pola laporan.js); tanpa isi.
      await withTransaction(pool, (c) => audit(c, req.actor, 'keluar_masuk.export', bulan, { bulan, jumlah: rows.length }))
      res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.set('Content-Disposition', contentDisposition('attachment', `absen-keluar-masuk-${bulan}.xlsx`))
      res.set('X-Content-Type-Options', 'nosniff')
      res.set('Cache-Control', 'no-store')
      res.status(200).end(xlsx)
    })
  }))

  router.post('/keluar-masuk', hakKelola, json, handle(async (req, res) => {
    await need(req, P.manage)
    const v = isiKejadian(body(req, KUNCI_BODY))
    const kunci = kunciKejadian(v)
    const item = await mutasi(async (c) => {
      if ((await c.query('SELECT 1 FROM sdl_sumda_absen_mutasi WHERE kunci = $1 AND dihapus_at IS NULL', [kunci])).rowCount) {
        throw new HttpError(409, 'kejadian_ganda')
      }
      const id = (await c.query(
        `INSERT INTO sdl_sumda_absen_mutasi(jenis,tmt,nama,pangkat,nomor,jabatan,keterangan,no_tr,kunci,sumber,created_by,updated_by)
         VALUES($1,$2::date,$3,$4,$5,$6,$7,$8,$9,'manual',$10,$10) RETURNING id::text`,
        [v.jenis, v.tmt, v.nama, v.pangkat, v.nomor, v.jabatan, v.keterangan, v.noTr, kunci, req.actor])).rows[0].id
      await audit(c, req.actor, 'keluar_masuk.create', id, { version: 1 })
      return ambil(c, id)
    })
    respond(res, 201, { item })
  }))

  router.patch('/keluar-masuk/:id', hakKelola, json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, [...KUNCI_BODY, 'version'])
    if (!Number.isSafeInteger(b.version) || b.version < 1 || b.version > 2147483647) throw new HttpError(400, 'invalid_input')
    const v = isiKejadian(b)
    const item = await mutasi(async (c) => {
      const cur = (await c.query(
        `SELECT jenis, tmt::text, nama, pangkat, nomor, jabatan, keterangan, no_tr, version FROM sdl_sumda_absen_mutasi
          WHERE id = $1::uuid AND dihapus_at IS NULL FOR UPDATE`, [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== b.version) throw new HttpError(409, 'version_conflict')
      const fields = KUNCI_BODY.filter((k) => cur[KOLOM_DB[k]] !== v[k])
      // R19: `kunci` TIDAK dihitung ulang (sidik isi asal) — kejadian impor yang dikoreksi tidak diimpor ulang bulan depan.
      await c.query(
        `UPDATE sdl_sumda_absen_mutasi SET jenis=$2, tmt=$3::date, nama=$4, pangkat=$5, nomor=$6, jabatan=$7, keterangan=$8, no_tr=$9,
                version=version+1, updated_by=$10, updated_at=now() WHERE id=$1::uuid`,
        [id, v.jenis, v.tmt, v.nama, v.pangkat, v.nomor, v.jabatan, v.keterangan, v.noTr, req.actor])
      await audit(c, req.actor, 'keluar_masuk.update', id, { fields, version: b.version + 1 })
      return ambil(c, id)
    })
    respond(res, 200, { item })
  }))

  router.delete('/keluar-masuk/:id', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    for (const k of Object.keys(req.query)) if (k !== 'version') throw new HttpError(400, 'invalid_input')
    const version = versiKueri(req)
    await mutasi(async (c) => {
      const cur = (await c.query('SELECT version FROM sdl_sumda_absen_mutasi WHERE id=$1::uuid AND dihapus_at IS NULL FOR UPDATE', [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== version) throw new HttpError(409, 'version_conflict')
      // R2: hapus lunak; impor tidak membangkitkan kunci yang pernah dihapus.
      await c.query('UPDATE sdl_sumda_absen_mutasi SET dihapus_at=now(), dihapus_by=$2, version=version+1, updated_by=$2, updated_at=now() WHERE id=$1::uuid',
        [id, req.actor])
      await audit(c, req.actor, 'keluar_masuk.delete', id, { version })
    })
    res.set('Cache-Control', 'no-store')
    res.status(204).end()
  }))
}
