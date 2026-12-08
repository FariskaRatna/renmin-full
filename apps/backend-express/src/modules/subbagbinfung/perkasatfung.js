import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { createFileStore } from '../../storage/files.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { pasangRuteLampiran } from './perkasatfung-lampiran.js'
import { HIERARKI, MENU, cekMenu } from './perkasatfung-menu.js'
import {
  MAKS_RUJUKAN, MAKS_TEKS_RUJUKAN, bacaDaftarRujukan, catatRiwayatRujukan, diffRujukan, metaAudit, muatRujukan, pasangRuteRujukan,
  siapkanDaftar, teksLama, tulisDaftar,
} from './perkasatfung-rujukan.js'
import { HttpError, body, idParam, makeHandle, permit, permitPredikat, tanggal, teks } from './umum.js'

export { HIERARKI }

/**
 * R5H38: Subbagbinfung — Perkasatfung (Peraturan Satuan Fungsi), lingkup Densus (hierarki Perkadensus).
 * Migrasi 080. EXPRESS SAJA. Dokumen: docs/R5H38-BINFUNG-PERKASATFUNG.md.
 *
 *   GET    /api/v1/subbagbinfung/perkasatfung/capabilities
 *   GET    /api/v1/subbagbinfung/perkasatfung?q=&status=&tahun=&page=&size=
 *   POST   /api/v1/subbagbinfung/perkasatfung
 *   GET    /api/v1/subbagbinfung/perkasatfung/:id?ditarik=1
 *   GET    /api/v1/subbagbinfung/perkasatfung/:id/riwayat?page=&size=
 *   PATCH  /api/v1/subbagbinfung/perkasatfung/:id
 *   DELETE /api/v1/subbagbinfung/perkasatfung/:id?version=
 *   POST   /api/v1/subbagbinfung/perkasatfung/:id/sahkan
 *   POST   /api/v1/subbagbinfung/perkasatfung/:id/tahapan
 *   PATCH  /api/v1/subbagbinfung/perkasatfung/:id/tahapan/:tahapId
 *   POST   /api/v1/subbagbinfung/perkasatfung/:id/tahapan/:tahapId/tarik
 *   (lampiran berversi: perkasatfung-lampiran.js; rujukan multi-entri R5H44: perkasatfung-rujukan.js)
 *
 * R5H45: SATU CETAKAN, TIGA MENU (perkasatfung-menu.js): Perkap `/perkap` (hierarki perkap), Perkasatfung
 * `/perkasatfung` (perkadensus), SOP `/sop` (sop). Tabel sama; setiap query menyaring `hierarki` menu itu sebagai
 * parameter bind (L5), jadi id dokumen jenis lain → 404 di setiap rute. Permission dan subjek audit per menu (L6, L11).
 *
 * OTORISASI: PERMIT_SQL Binfung (umum.js), diputus di SQL. Baca = read ATAU manage menu itu; predikat yang sama diulang
 * di WHERE query baca (R5H45 R5). Sahkan = permission `…sahkan` menu itu (D2, hanya Kasubbagbinfung), diulang sebagai
 * EXISTS di WHERE UPDATE.
 *
 * KUNCI: selalu dokumen (FOR UPDATE) lebih dulu, lalu tahap, lalu lampiran; rujukan (R5H44): dokumen, lalu sumber arsip
 * (FOR SHARE). Status 'sah' diperiksa di bawah kunci
 * itu pada SETIAP mutasi, sehingga mutasi yang berpacu dengan sahkan terserialisasi (K6). Anak selalu dicari
 * dengan rantai kepemilikan di WHERE (tahap ∈ dokumen); rantai tak cocok = 404.
 *
 * TIDAK ADA YANG HILANG (K11): tahapan dan lampiran hanya ditarik; satu-satunya DELETE adalah dokumen Konsep
 * yang belum pernah punya tahapan (beserta butir rujukannya), dan daftar rujukan yang ditulis ulang setiap simpan
 * (isi lama tersimpan di riwayat, R5H44 J9).
 */

/** Permission Perkasatfung (tetap diekspor untuk modul/test lama); menu lain: MENU.perkap.P, MENU.sop.P. */
export const P = MENU.perkasatfung.P
export const JENIS_TAHAPAN = Object.freeze({ rapat: 'Rapat Pembahasan', naskah: 'Penyusunan Naskah' })
export const STATUS = Object.freeze({ konsep: 'Konsep', proses: 'Dalam Proses', sah: 'Sah' })
export const MAKS_TAHAPAN = 200
/** K15: jenis lampiran Rapat Pembahasan. Lampiran Penyusunan Naskah (dan baris sebelum 082) berjenis 'umum'. */
export const JENIS_LAMPIRAN = Object.freeze({
  sprin: 'Sprin', undangan: 'Undangan', materi: 'Materi', absen: 'Absen', foto: 'Foto dokumentasi', notulen: 'Notulen', rujukan: 'Rujukan',
})
/** K18 (+ arahan pemilik: naskah boleh Word): tipe berkas yang diterima per jenis lampiran, diputus dari isi berkas. */
const DOKUMEN = Object.freeze(['pdf', 'jpg', 'png'])
const BEBAS = Object.freeze(['pdf', 'jpg', 'png', 'docx', 'xlsx', 'pptx'])
export const TIPE_PER_JENIS = Object.freeze({
  sprin: DOKUMEN, undangan: DOKUMEN, absen: DOKUMEN, notulen: DOKUMEN, foto: DOKUMEN, materi: BEBAS, rujukan: BEBAS,
  umum: Object.freeze(['pdf', 'docx']),
})
/** K20: 10 MB per berkas; per tahapan 10 aktif dan 30 TERMASUK yang ditarik (review D1: siklus unggah-tarik; S4: pemilik
 * memilih tetap 10 lampiran aktif agar tidak terlalu banyak). */
export const MAKS_BERKAS = 10 << 20
export const MAKS_LAMPIRAN_AKTIF = 10
export const MAKS_LAMPIRAN_TOTAL = 30
export const MAKS_VERSI = 20
const UKURAN_HALAMAN = new Set([10, 25, 50, 100])
/** Hak baca menu di WHERE (R5H45 R5): `$a` = id aktor (teks), `$b` = text[] [read, manage]. Sama dengan peraturan.hakBaca. */
const hakBaca = (a, b) => permitPredikat(a, `ANY(${b}::text[])`)

export const handle = makeHandle({
  sdl_binfung_perkasatfung_nomor_uq: 'nomor_sudah_dipakai',
  sdl_binfung_perkasatfung_lampiran_versi_uq: 'version_conflict',
  sdl_binfung_perkasatfung_rujukan_perpol_uq: 'rujukan_ganda',
  sdl_binfung_perkasatfung_rujukan_dokumen_hukum_uq: 'rujukan_ganda',
  sdl_binfung_perkasatfung_rujukan_perkap_uq: 'rujukan_ganda',
})

/* -------------------------------------------------------------------------------- bantuan */

const KOLOM = `p.id::text,p.hierarki,p.nomor,p.tahun,p.tentang,p.status,p.disahkan_at,du.display_name AS disahkan_name,
  p.version,p.created_at,cu.display_name AS created_name,p.updated_at,uu.display_name AS updated_name,
  (SELECT count(*)::int FROM sdl_binfung_perkasatfung_tahap t WHERE t.perkasatfung_id=p.id AND t.ditarik_at IS NULL) AS jumlah_tahapan,
  (SELECT count(*)::int FROM sdl_binfung_perkasatfung_rujukan b WHERE b.perkasatfung_id=p.id) AS jumlah_rujukan`
const DARI = `FROM sdl_binfung_perkasatfung p
  LEFT JOIN sdl_users cu ON cu.id=p.created_by
  LEFT JOIN sdl_users uu ON uu.id=p.updated_by
  LEFT JOIN sdl_users du ON du.id=p.disahkan_by`

function mapDok(r) {
  return {
    id: r.id, hierarki: r.hierarki, hierarkiLabel: HIERARKI[r.hierarki], nomor: r.nomor ?? '', tahun: r.tahun ?? null,
    tentang: r.tentang, jumlahRujukan: r.jumlah_rujukan, status: r.status, statusLabel: STATUS[r.status],
    disahkanAt: r.disahkan_at, disahkanByName: r.disahkan_name ?? '', jumlahTahapan: r.jumlah_tahapan,
    version: r.version, createdAt: r.created_at, createdByName: r.created_name ?? '', updatedAt: r.updated_at, updatedByName: r.updated_name ?? '',
  }
}

/**
 * R5H45: alat dokumen yang terikat satu menu. Setiap query ke tabel induk memuat `hierarki=<menu>` (parameter bind),
 * sehingga id dokumen jenis lain tidak pernah ditemukan (404) dan tidak pernah dikunci, diubah, atau dihapus.
 */
export function alatDokumen(M) {
  cekMenu(M)
  /**
   * Satu dokumen menu ini. `actor` wajib; `rujukan` ikut dimuat (R5H44) dengan tautan sesuai hak baca aktor. `hak`:
   * hak baca menu diulang di WHERE (rute baca, R5H45 R5); rute tulis sudah lolos `need(manage|sahkan)`.
   */
  async function ambilDok(c, id, actor, { rujukan = true, hak = false } = {}) {
    const args = [id, M.hierarki]
    let w = 'p.id=$1::uuid AND p.hierarki=$2'
    if (hak) { args.push(...M.argHak(actor)); w += ` AND ${hakBaca('$3', '$4')}` }
    const r = await c.query(`SELECT ${KOLOM} ${DARI} WHERE ${w}`, args)
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const item = mapDok(r.rows[0])
    if (rujukan) item.rujukan = await muatRujukan(c, id, actor)
    return item
  }

  /** Audit tanpa teks bebas (tentang, nomor, rujukan, catatan): hanya kunci daftar putih. subject_id dinormalkan huruf
   * kecil: idParam menerima UUID huruf besar dari URL, penelusuran forensik mencari bentuk kanonik (review R5H38 D2). */
  async function audit(c, actor, event, subject, meta = {}) {
    const out = {}
    for (const k of ['status', 'jenis', 'versi', 'version', 'jumlah', 'sumber']) if (Object.hasOwn(meta, k)) out[k] = meta[k]
    await c.query(
      'INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
      [actor, `${M.SUBJEK}.${event}`, M.SUBJEK, String(subject).toLowerCase(), out])
  }

  /** Kunci dokumen menu ini. Sah -> 409 (K6) kecuali `bolehSah`. `version` (opsional) dicocokkan. */
  async function kunciDok(c, id, { version = null, bolehSah = false } = {}) {
    const r = await c.query(
      'SELECT id::text,status,version,nomor,tahun FROM sdl_binfung_perkasatfung WHERE id=$1::uuid AND hierarki=$2 FOR UPDATE', [id, M.hierarki])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const d = r.rows[0]
    if (d.status === 'sah' && !bolehSah) throw new HttpError(409, 'perkasatfung_sah')
    if (version !== null && d.version !== version) throw new HttpError(409, 'version_conflict')
    return d
  }

  /**
   * K5 + D4: status turunan (Konsep/Dalam Proses) dihitung ulang dari tahapan aktif, dan `version` dokumen naik
   * pada setiap mutasi isi. Tidak pernah menyentuh dokumen Sah.
   */
  async function segarkan(c, id, actor) {
    await c.query(
      `UPDATE sdl_binfung_perkasatfung
          SET status=CASE WHEN EXISTS(SELECT 1 FROM sdl_binfung_perkasatfung_tahap t WHERE t.perkasatfung_id=$1::uuid AND t.ditarik_at IS NULL)
                          THEN 'proses' ELSE 'konsep' END,
              version=version+1,updated_by=$2,updated_at=now()
        WHERE id=$1::uuid AND hierarki=$3 AND status<>'sah'`, [id, actor, M.hierarki])
  }

  return Object.freeze({ M, ambilDok, audit, kunciDok, segarkan })
}

/** K14: riwayat dokumen, hanya INSERT. Ringkasan disusun server. */
export async function riwayat(c, id, peristiwa, ringkasan, oleh, { tahapId = null, lampiranId = null, detail = {} } = {}) {
  await c.query(
    `INSERT INTO sdl_binfung_perkasatfung_riwayat(perkasatfung_id,tahap_id,lampiran_id,peristiwa,ringkasan,detail,oleh)
     VALUES($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7)`,
    [id, tahapId, lampiranId, peristiwa, ringkasan.slice(0, 300), detail, oleh])
}

export function versiBody(v) {
  if (!Number.isSafeInteger(v) || v < 1) throw new HttpError(400, 'invalid_input')
  return v
}

/** Kunci tahap dengan rantai kepemilikan (tahap ∈ dokumen). */
export async function kunciTahap(c, id, tahapId) {
  const r = await c.query(
    `SELECT id::text,jenis,nama,tanggal::text AS tanggal,catatan,ditarik_at,version FROM sdl_binfung_perkasatfung_tahap
      WHERE id=$1::uuid AND perkasatfung_id=$2::uuid FOR UPDATE`, [tahapId, id])
  if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
  return r.rows[0]
}

function halaman(query) {
  const page = query.page === undefined ? 1 : parseGoInt(String(query.page))
  const size = query.size === undefined ? 25 : parseGoInt(String(query.size))
  if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size)) throw new HttpError(400, 'invalid_input')
  return { page, size }
}

function cekQuery(query, boleh) {
  for (const k of Object.keys(query)) {
    if (!boleh.includes(k) || typeof query[k] !== 'string') throw new HttpError(400, 'invalid_input')
  }
}

/** Nomor: teks bebas (K4), spasi berlebih dirapikan; kosong = null. */
function nomorDari(v) {
  const t = teks(v, 0, 100)
  return t === '' ? null : t.replace(/\s+/g, ' ')
}

function tahunDari(v) {
  if (v === undefined || v === null || v === '') return null
  if (!Number.isSafeInteger(v) || v < 2000 || v > 2100) throw new HttpError(400, 'invalid_input')
  return v
}

/** R5H44: rujukan hanya lewat POST (array butir) dan PUT /:id/rujukan; PATCH tidak menerimanya lagi. */
const FIELD_POST = ['tentang', 'nomor', 'tahun', 'rujukan']
const FIELD_PATCH = ['tentang', 'nomor', 'tahun']
/** `rujukan` tetap untuk menampilkan riwayat ubah identitas sebelum R5H44. */
const LABEL_FIELD = { tentang: 'Tentang', nomor: 'Nomor', tahun: 'Tahun', rujukan: 'Rujukan' }

/* ------------------------------------------------------------------------------------ router */

/** R5H45: router satu menu (Perkap, Perkasatfung, atau SOP). `M` wajib salah satu objek MENU. */
export function createDokumenRouter(M, { pool, config, files: store = createFileStore(config) }) {
  const dok = alatDokumen(M)
  const { ambilDok, audit, kunciDok, segarkan } = dok
  const P = M.P
  const evidenceKey = config?.evidenceKey
  const router = Router()
  const json = rawBody(BODY_LIMITS.SUMDA)
  // R5H44 R7: daftar rujukan (30 × 500 karakter UTF-8) melebihi 32 KB.
  const jsonRujukan = rawBody(BODY_LIMITS.BINFUNG_DOKUMEN)
  const { can, need } = permit(pool)

  /** manage juga memberi hak baca. Diputus di SQL sebelum data dibaca. */
  async function needRead(req) {
    const [r, m] = await Promise.all([can(req.actor, P.read), can(req.actor, P.manage)])
    if (!r && !m) throw new HttpError(403, 'access_denied')
  }

  router.get('/capabilities', handle(async (req, res) => {
    const [read, manage, sahkan] = await Promise.all([P.read, P.manage, P.sahkan].map((k) => can(req.actor, k)))
    const opsi = (o) => Object.entries(o).map(([kode, label]) => ({ kode, label }))
    respond(res, 200, {
      canRead: read || manage, canManage: manage, canSahkan: sahkan,
      maksLampiran: MAKS_LAMPIRAN_AKTIF, maksLampiranTotal: MAKS_LAMPIRAN_TOTAL, maksVersi: MAKS_VERSI, maksTahapan: MAKS_TAHAPAN,
      maksUkuran: MAKS_BERKAS, tipePerJenis: TIPE_PER_JENIS, maksRujukan: MAKS_RUJUKAN, maksTeksRujukan: MAKS_TEKS_RUJUKAN,
      opsi: { hierarki: [{ kode: M.hierarki, label: M.hierarkiLabel }], jenisTahapan: opsi(JENIS_TAHAPAN), status: opsi(STATUS), jenisLampiran: opsi(JENIS_LAMPIRAN) },
    })
  }))

  pasangRuteRujukan(router, { pool, need, json: jsonRujukan, dok })

  router.get('/', handle(async (req, res) => {
    await needRead(req)
    cekQuery(req.query, ['q', 'status', 'tahun', 'page', 'size'])
    const { page, size } = halaman(req.query)
    const q = teks(req.query.q ?? '', 0, 100)
    const status = String(req.query.status ?? '')
    const tahun = String(req.query.tahun ?? '')
    if (status !== '' && !Object.hasOwn(STATUS, status)) throw new HttpError(400, 'invalid_input')
    if (tahun !== '' && (!/^\d{4}$/.test(tahun) || Number(tahun) < 2000 || Number(tahun) > 2100)) throw new HttpError(400, 'invalid_input')
    // L5 + R5: hierarki menu dan hak baca menu diulang di WHERE (bukan disaring di JS).
    const args = [M.hierarki, ...M.argHak(req.actor)]
    const where = ['p.hierarki=$1', hakBaca('$2', '$3')]
    if (q !== '') {
      args.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`)
      where.push(`(p.tentang ILIKE $${args.length} OR p.nomor ILIKE $${args.length})`)
    }
    if (status !== '') { args.push(status); where.push(`p.status=$${args.length}`) }
    if (tahun !== '') { args.push(Number(tahun)); where.push(`p.tahun=$${args.length}`) }
    const w = where.join(' AND ')
    const total = (await pool.query(`SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung p WHERE ${w}`, args)).rows[0].n
    const rows = (await pool.query(
      `SELECT ${KOLOM} ${DARI} WHERE ${w} ORDER BY p.created_at DESC, p.id LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
    respond(res, 200, { items: rows.map(mapDok), total, page, size })
  }))

  router.post('/', jsonRujukan, handle(async (req, res) => {
    await need(req, P.manage)
    const b = body(req, FIELD_POST)
    const v = { tentang: teks(b.tentang, 3, 300), nomor: nomorDari(b.nomor), tahun: tahunDari(b.tahun) }
    const daftar = Object.hasOwn(b, 'rujukan') ? bacaDaftarRujukan(b.rujukan) : []
    const item = await withTransaction(pool, async (c) => {
      // R5H44: sumber arsip disalin (FOR SHARE, hak baca di SQL) sebelum dokumen dibuat.
      const rujukan = await siapkanDaftar(c, req.actor, daftar)
      const id = (await c.query(
        `INSERT INTO sdl_binfung_perkasatfung(hierarki,tentang,nomor,tahun,rujukan,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$6) RETURNING id::text`,
        [M.hierarki, v.tentang, v.nomor, v.tahun, teksLama(rujukan), req.actor])).rows[0].id
      await riwayat(c, id, 'buat', M.teksBuat, req.actor)
      if (rujukan.length > 0) {
        await tulisDaftar(c, id, rujukan, req.actor)
        await catatRiwayatRujukan(c, id, [], rujukan, diffRujukan([], rujukan), req.actor)
      }
      await audit(c, req.actor, 'create', id, { status: 'konsep', ...(rujukan.length > 0 ? metaAudit(rujukan) : {}) })
      return ambilDok(c, id, req.actor)
    })
    respond(res, 201, { item })
  }))

  router.get('/:id', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id)
    cekQuery(req.query, ['ditarik'])
    const ditarik = String(req.query.ditarik ?? '')
    if (ditarik !== '' && ditarik !== '1') throw new HttpError(400, 'invalid_input')
    const semua = ditarik === '1'
    const item = await ambilDok(pool, id, req.actor, { hak: true })
    const tahap = (await pool.query(
      `SELECT t.id::text,t.jenis,t.nama,t.tanggal::text AS tanggal,t.catatan,t.isian,t.ditarik_at,t.ditarik_alasan,
              du.display_name AS ditarik_name,t.version,t.created_at,cu.display_name AS created_name
         FROM sdl_binfung_perkasatfung_tahap t
         LEFT JOIN sdl_users cu ON cu.id=t.created_by LEFT JOIN sdl_users du ON du.id=t.ditarik_by
        WHERE t.perkasatfung_id=$1::uuid ${semua ? '' : 'AND t.ditarik_at IS NULL'}
        ORDER BY t.tanggal, t.created_at, t.id`, [id])).rows
    const lamp = (await pool.query(
      `SELECT l.id::text,l.tahap_id::text,l.jenis,l.ditarik_at,l.ditarik_alasan,l.created_at,
              v.versi,v.filename,v.tipe,v.size_bytes,v.catatan,v.uploaded_at,vu.display_name AS uploaded_name,
              (SELECT count(*)::int FROM sdl_binfung_perkasatfung_lampiran_versi x WHERE x.lampiran_id=l.id) AS jumlah_versi
         FROM sdl_binfung_perkasatfung_lampiran l
         JOIN sdl_binfung_perkasatfung_tahap t ON t.id=l.tahap_id
         JOIN LATERAL (SELECT * FROM sdl_binfung_perkasatfung_lampiran_versi v WHERE v.lampiran_id=l.id ORDER BY v.versi DESC LIMIT 1) v ON TRUE
         LEFT JOIN sdl_users vu ON vu.id=v.uploaded_by
        WHERE t.perkasatfung_id=$1::uuid ${semua ? '' : 'AND l.ditarik_at IS NULL'}
        ORDER BY l.created_at, l.id`, [id])).rows
    const perTahap = new Map()
    for (const l of lamp) {
      if (!perTahap.has(l.tahap_id)) perTahap.set(l.tahap_id, [])
      perTahap.get(l.tahap_id).push({
        id: l.id, jenis: l.jenis, jenisLabel: JENIS_LAMPIRAN[l.jenis] ?? '', ditarik: l.ditarik_at !== null, ditarikAt: l.ditarik_at, ditarikAlasan: l.ditarik_alasan, jumlahVersi: l.jumlah_versi,
        versiTerbaru: { versi: l.versi, filename: l.filename, tipe: l.tipe, size: l.size_bytes, catatan: l.catatan, uploadedAt: l.uploaded_at, uploadedByName: l.uploaded_name ?? '' },
      })
    }
    respond(res, 200, {
      item,
      tahapan: tahap.map((t) => ({
        id: t.id, jenis: t.jenis, jenisLabel: JENIS_TAHAPAN[t.jenis], nama: t.nama, tanggal: t.tanggal, catatan: t.catatan, isian: t.isian,
        ditarik: t.ditarik_at !== null, ditarikAt: t.ditarik_at, ditarikAlasan: t.ditarik_alasan, ditarikByName: t.ditarik_name ?? '',
        version: t.version, createdAt: t.created_at, createdByName: t.created_name ?? '',
        lampiran: perTahap.get(t.id) ?? [],
      })),
    })
  }))

  router.get('/:id/riwayat', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id)
    cekQuery(req.query, ['page', 'size'])
    const { page, size } = halaman(req.query)
    await ambilDok(pool, id, req.actor, { rujukan: false, hak: true })
    const total = (await pool.query('SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung_riwayat WHERE perkasatfung_id=$1::uuid', [id])).rows[0].n
    const rows = (await pool.query(
      `SELECT h.id,h.peristiwa,h.ringkasan,h.detail,h.tahap_id::text,h.lampiran_id::text,u.display_name,h.pada
         FROM sdl_binfung_perkasatfung_riwayat h LEFT JOIN sdl_users u ON u.id=h.oleh
        WHERE h.perkasatfung_id=$1::uuid ORDER BY h.id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, [id])).rows
    respond(res, 200, {
      items: rows.map((h) => ({
        peristiwa: h.peristiwa, ringkasan: h.ringkasan, detail: h.detail, tahapId: h.tahap_id, lampiranId: h.lampiran_id,
        oleh: h.display_name ?? '', pada: h.pada,
      })),
      total, page, size,
    })
  }))

  /** Ubah identitas (parsial): kunci absen = tetap; null/'' mengosongkan nomor, tahun. Rujukan: PUT /:id/rujukan. */
  router.patch('/:id', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, [...FIELD_PATCH, 'version'])
    const version = versiBody(b.version)
    const baru = {}
    if (Object.hasOwn(b, 'tentang')) baru.tentang = teks(b.tentang, 3, 300)
    if (Object.hasOwn(b, 'nomor')) baru.nomor = nomorDari(b.nomor)
    if (Object.hasOwn(b, 'tahun')) baru.tahun = tahunDari(b.tahun)
    const item = await withTransaction(pool, async (c) => {
      await kunciDok(c, id, { version })
      const lama = (await c.query('SELECT tentang,nomor,tahun FROM sdl_binfung_perkasatfung WHERE id=$1::uuid', [id])).rows[0]
      const detail = {}
      for (const [k, v] of Object.entries(baru)) if ((lama[k] ?? null) !== v) detail[k] = { lama: lama[k] ?? null, baru: v }
      if (Object.keys(detail).length === 0) return ambilDok(c, id, req.actor)
      const n = { ...lama, ...baru }
      const u = await c.query(
        `UPDATE sdl_binfung_perkasatfung SET tentang=$2,nomor=$3,tahun=$4,updated_by=$5,updated_at=now(),version=version+1
          WHERE id=$1::uuid AND hierarki=$6 AND status<>'sah'`, [id, n.tentang, n.nomor, n.tahun, req.actor, M.hierarki])
      // Lapisan kedua (uji mutasi d): tanpa baris yang berubah, tidak ada riwayat/audit.
      if (u.rowCount !== 1) throw new HttpError(409, 'perkasatfung_sah')
      await riwayat(c, id, 'ubah', `Identitas diubah: ${Object.keys(detail).map((k) => LABEL_FIELD[k]).join(', ')}`, req.actor, { detail })
      await audit(c, req.actor, 'update', id, { version: version + 1 })
      return ambilDok(c, id, req.actor)
    })
    respond(res, 200, { item })
  }))

  /** K11/D1: hapus fisik HANYA Konsep yang belum pernah punya tahapan (riwayat dan butir rujukannya ikut, audit tetap). */
  router.delete('/:id', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    cekQuery(req.query, ['version'])
    const version = parseGoInt(String(req.query.version ?? ''))
    if (version === undefined || version < 1) throw new HttpError(400, 'invalid_input')
    await withTransaction(pool, async (c) => {
      await kunciDok(c, id, { version })
      const pernah = (await c.query('SELECT EXISTS(SELECT 1 FROM sdl_binfung_perkasatfung_tahap WHERE perkasatfung_id=$1::uuid) AS ada', [id])).rows[0].ada
      if (pernah) throw new HttpError(409, 'pernah_ada_tahapan')
      // R5H44: FK butir rujukan RESTRICT; dihapus lebih dulu di transaksi yang sama.
      await c.query('DELETE FROM sdl_binfung_perkasatfung_rujukan WHERE perkasatfung_id=$1::uuid', [id])
      const d = await c.query(
        `DELETE FROM sdl_binfung_perkasatfung WHERE id=$1::uuid AND hierarki=$3 AND version=$2 AND status='konsep'
            AND NOT EXISTS(SELECT 1 FROM sdl_binfung_perkasatfung_tahap WHERE perkasatfung_id=$1::uuid)`, [id, version, M.hierarki])
      if (d.rowCount !== 1) throw new HttpError(409, 'version_conflict')
      await audit(c, req.actor, 'delete', id, { status: 'konsep' })
    })
    respond(res, 200, { ok: true })
  }))

  /** K6/K7: Sah final. Hanya pemegang `…sahkan` (D2), dengan nomor + tahun + ≥ 1 tahapan aktif. */
  router.post('/:id/sahkan', json, handle(async (req, res) => {
    await need(req, P.sahkan)
    const id = idParam(req.params.id)
    const b = body(req, ['version'])
    const version = versiBody(b.version)
    const item = await withTransaction(pool, async (c) => {
      const d = await kunciDok(c, id, { version })
      if (d.nomor === null || d.tahun === null) throw new HttpError(409, 'nomor_tahun_wajib')
      const ada = (await c.query(
        'SELECT EXISTS(SELECT 1 FROM sdl_binfung_perkasatfung_tahap WHERE perkasatfung_id=$1::uuid AND ditarik_at IS NULL) AS ok', [id])).rows[0].ok
      if (!ada) throw new HttpError(409, 'tahapan_wajib')
      const u = await c.query(
        `UPDATE sdl_binfung_perkasatfung SET status='sah',disahkan_at=now(),disahkan_by=$2,updated_by=$2,updated_at=now(),version=version+1
          WHERE id=$1::uuid AND hierarki=$5 AND status<>'sah' AND nomor IS NOT NULL AND tahun IS NOT NULL
            AND EXISTS(SELECT 1 FROM sdl_binfung_perkasatfung_tahap t WHERE t.perkasatfung_id=$1::uuid AND t.ditarik_at IS NULL)
            AND ${permitPredikat('$4', '$3')}`, [id, req.actor, P.sahkan, String(req.actor), M.hierarki])
      if (u.rowCount !== 1) throw new HttpError(403, 'access_denied')
      await riwayat(c, id, 'sahkan', `${M.label} disahkan (Nomor ${d.nomor} Tahun ${d.tahun})`, req.actor)
      await audit(c, req.actor, 'sahkan', id, { status: 'sah', version: version + 1 })
      return ambilDok(c, id, req.actor)
    })
    respond(res, 200, { item })
  }))

  /* ------------------------------------------------------------------------------- tahapan */

  router.post('/:id/tahapan', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, ['jenis', 'nama', 'tanggal', 'catatan'])
    if (typeof b.jenis !== 'string' || !Object.hasOwn(JENIS_TAHAPAN, b.jenis)) throw new HttpError(400, 'invalid_input')
    const nama = teks(b.nama, 3, 200)
    const tgl = tanggal(b.tanggal, 2000, 2100)
    if (!tgl) throw new HttpError(400, 'invalid_input')
    const catatan = teks(b.catatan, 0, 4000, { multiline: true })
    const item = await withTransaction(pool, async (c) => {
      await kunciDok(c, id)
      const n = (await c.query('SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung_tahap WHERE perkasatfung_id=$1::uuid', [id])).rows[0].n
      if (n >= MAKS_TAHAPAN) throw new HttpError(409, 'batas_tahapan')
      const tahapId = (await c.query(
        `INSERT INTO sdl_binfung_perkasatfung_tahap(perkasatfung_id,jenis,nama,tanggal,catatan,created_by,updated_by)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$6) RETURNING id::text`, [id, b.jenis, nama, tgl, catatan, req.actor])).rows[0].id
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'tahap_tambah', `${JENIS_TAHAPAN[b.jenis]} ditambahkan: ${nama}`, req.actor, { tahapId })
      await audit(c, req.actor, 'tahap.add', id, { jenis: b.jenis })
      return { id: tahapId }
    })
    respond(res, 201, { item })
  }))

  router.patch('/:id/tahapan/:tahapId', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id); const tahapId = idParam(req.params.tahapId)
    const b = body(req, ['nama', 'tanggal', 'catatan', 'version'])
    const version = versiBody(b.version)
    const baru = {}
    if (Object.hasOwn(b, 'nama')) baru.nama = teks(b.nama, 3, 200)
    if (Object.hasOwn(b, 'tanggal')) {
      baru.tanggal = tanggal(b.tanggal, 2000, 2100)
      if (!baru.tanggal) throw new HttpError(400, 'invalid_input')
    }
    if (Object.hasOwn(b, 'catatan')) baru.catatan = teks(b.catatan, 0, 4000, { multiline: true })
    const item = await withTransaction(pool, async (c) => {
      await kunciDok(c, id)
      const t = await kunciTahap(c, id, tahapId)
      if (t.ditarik_at !== null) throw new HttpError(409, 'sudah_ditarik')
      if (t.version !== version) throw new HttpError(409, 'version_conflict')
      const detail = {}
      for (const [k, v] of Object.entries(baru)) if (t[k] !== v) detail[k] = { lama: t[k], baru: v }
      if (Object.keys(detail).length === 0) return { id: tahapId, version: t.version }
      const n = { ...t, ...baru }
      await c.query(
        `UPDATE sdl_binfung_perkasatfung_tahap SET nama=$3,tanggal=$4,catatan=$5,updated_by=$6,updated_at=now(),version=version+1
          WHERE id=$1::uuid AND perkasatfung_id=$2::uuid`, [tahapId, id, n.nama, n.tanggal, n.catatan, req.actor])
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'tahap_ubah', `${JENIS_TAHAPAN[t.jenis]} diubah: ${n.nama}`, req.actor, { tahapId, detail })
      await audit(c, req.actor, 'tahap.update', id, { jenis: t.jenis })
      return { id: tahapId, version: t.version + 1 }
    })
    respond(res, 200, { item })
  }))

  /** K11: tahapan ditarik (soft); lampiran dan semua versinya tetap tersimpan. */
  router.post('/:id/tahapan/:tahapId/tarik', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id); const tahapId = idParam(req.params.tahapId)
    const b = body(req, ['alasan', 'version'])
    const version = versiBody(b.version)
    const alasan = teks(b.alasan, 0, 500, { multiline: true })
    await withTransaction(pool, async (c) => {
      await kunciDok(c, id)
      const t = await kunciTahap(c, id, tahapId)
      if (t.ditarik_at !== null) throw new HttpError(409, 'sudah_ditarik')
      if (t.version !== version) throw new HttpError(409, 'version_conflict')
      await c.query(
        `UPDATE sdl_binfung_perkasatfung_tahap SET ditarik_at=now(),ditarik_by=$3,ditarik_alasan=$4,updated_by=$3,updated_at=now(),version=version+1
          WHERE id=$1::uuid AND perkasatfung_id=$2::uuid`, [tahapId, id, req.actor, alasan])
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'tahap_tarik', `${JENIS_TAHAPAN[t.jenis]} ditarik: ${t.nama}`, req.actor,
        { tahapId, detail: alasan ? { alasan: { lama: null, baru: alasan } } : {} })
      await audit(c, req.actor, 'tahap.tarik', id, { jenis: t.jenis })
    })
    respond(res, 200, { ok: true })
  }))

  pasangRuteLampiran(router, { pool, store, evidenceKey, need, needRead, dok })

  return router
}

export const createPerkasatfungRouter = (deps) => createDokumenRouter(MENU.perkasatfung, deps)
export const createPerkapRouter = (deps) => createDokumenRouter(MENU.perkap, deps)
export const createSopRouter = (deps) => createDokumenRouter(MENU.sop, deps)
