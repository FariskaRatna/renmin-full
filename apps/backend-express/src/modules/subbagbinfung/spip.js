import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { createFileStore } from '../../storage/files.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { cekQuery } from './peraturan.js'
import { pasangRuteBerkasSpip } from './spip-berkas.js'
import { HttpError, body, idParam, makeHandle, permit, permitPredikat, teks } from './umum.js'

/**
 * R5H47: Subbagbinfung — SPIP (migrasi 090). Data dukung per Tahun → Organisasi → Uraian → Butir → Kegiatan → Berkas.
 * EXPRESS SAJA. Dokumen: docs/R5H47-BINFUNG-SPIP.md; kontrak: API-CONTRACT § R5H47. Dipasang di /api/v1/subbagbinfung/spip.
 *
 *   GET    /capabilities
 *   GET    /tahun
 *   GET    /organisasi?nonaktif=1&tahun=          POST /organisasi        PATCH|DELETE /organisasi/:id
 *   GET    /uraian?nonaktif=1                     POST /uraian            PATCH|DELETE /uraian/:id
 *   POST   /uraian/:id/butir                                              PATCH|DELETE /butir/:id
 *   GET    /ringkasan?tahun=&organisasi=
 *   GET    /kegiatan?tahun=&organisasi=&butir=&q=&ditarik=1&page=&size=
 *   POST   /kegiatan          GET|PATCH /kegiatan/:id          POST /kegiatan/:id/tarik          GET /kegiatan/:id/riwayat
 *   (berkas berversi: spip-berkas.js)
 *
 * OTORISASI: PERMIT_SQL Binfung (umum.js), diputus di SQL — bukan Engine A atau B. Baca = read ATAU manage (daftar
 * master juga master); predikat yang sama DIULANG di WHERE setiap query baca (daftar, ringkasan, detail, riwayat,
 * versi, unduh), tanpa penyaringan hak di JS. Tidak ada scope per organisasi: organisasi adalah data, bukan akun.
 * Master (organisasi/uraian/butir) hanya `spip.master`; kegiatan dan berkas hanya `spip.manage` (S10).
 *
 * TANPA ALUR (S9). Kegiatan dan berkas hanya DITARIK (soft); versi berkas dan riwayat hanya INSERT. Master boleh dihapus
 * fisik hanya bila belum pernah dipakai (D1), diperiksa di bawah kunci; FK RESTRICT jaring terakhir. Master yang
 * dinonaktifkan tidak bisa dipilih untuk kegiatan baru (409 master_nonaktif), datanya tetap tampil (S5).
 */

export const P = Object.freeze({
  read: 'subbagbinfung.spip.read', manage: 'subbagbinfung.spip.manage', master: 'subbagbinfung.spip.master',
})
export const SUBJEK = 'subbagbinfung.spip'

/** S7: klasifikasi tetap (urutan = urutan tampil). */
export const KLASIFIKASI = Object.freeze([
  { kode: 'undangan', label: 'Undangan' }, { kode: 'sprin', label: 'Sprin' }, { kode: 'notulen', label: 'Notulen' },
  { kode: 'absen', label: 'Absen' }, { kode: 'foto', label: 'Foto dokumentasi' }, { kode: 'laporan', label: 'Laporan' },
  { kode: 'lainnya', label: 'Lainnya' },
])
const LABEL_KLASIFIKASI = Object.fromEntries(KLASIFIKASI.map((k) => [k.kode, k.label]))
export const JENIS_ORGANISASI = Object.freeze([
  { kode: 'bag', label: 'Bag' }, { kode: 'dit', label: 'Dit' }, { kode: 'profos', label: 'Profos' },
])
const LABEL_JENIS = Object.fromEntries(JENIS_ORGANISASI.map((k) => [k.kode, k.label]))

/** D2 */
export const MAKS_BERKAS = 10 << 20
export const MAKS_BERKAS_AKTIF = 20
export const MAKS_BERKAS_TOTAL = 60
export const MAKS_VERSI = 20
export const MAKS_KEGIATAN = 200
export const MAKS_ORGANISASI = 200
export const MAKS_URAIAN = 500
export const MAKS_BUTIR = 100
export const TIPE = Object.freeze(['pdf', 'jpg', 'png', 'docx', 'xlsx', 'pptx'])
export const TAHUN_MIN = 2000
export const TAHUN_MAX = 2100
const UKURAN_HALAMAN = new Set([10, 25, 50, 100])

/** Hak baca diulang di WHERE: `$a` = id aktor (teks), `$b` = text[] daftar permission. */
export const hakBaca = (a, b) => permitPredikat(a, `ANY(${b}::text[])`)
export const argHak = (actor) => [String(actor), [P.read, P.manage]]
const argHakMaster = (actor) => [String(actor), [P.read, P.manage, P.master]]

/** Kode uraian berangka (1.2, 1.10) diurutkan per angka; kode lain sesudahnya. Panjang tiap bagian dibatasi (int). */
const URUT_URAIAN = `u.urutan, CASE WHEN u.kode ~ '^[0-9]{1,6}([.][0-9]{1,6})*$' THEN string_to_array(u.kode,'.')::int[] END NULLS LAST, u.kode`

/** Tahun berjalan menurut WIB (UTC+7, tanpa DST). */
export const tahunBerjalan = (now = Date.now()) => new Date(now + 7 * 3600e3).getUTCFullYear()

/* -------------------------------------------------------------------------------- validasi */

/** Tahun: di body JSON wajib angka; di query wajib teks 4 digit (`dariQuery`). */
function tahunDari(v, { wajib = true, dariQuery = false } = {}) {
  if (v === undefined || v === null || v === '') {
    if (wajib) throw new HttpError(400, 'invalid_input')
    return null
  }
  const n = dariQuery ? (typeof v === 'string' && /^\d{4}$/.test(v) ? Number(v) : NaN) : v
  if (!Number.isSafeInteger(n) || n < TAHUN_MIN || n > TAHUN_MAX) throw new HttpError(400, 'invalid_input')
  return n
}

/** Filter id di query: kosong = tanpa filter; bukan UUID -> 400. */
function uuidQuery(v) {
  if (v === undefined || v === '') return null
  return idBody(v)
}

function versiDari(v) {
  const n = typeof v === 'string' ? (/^\d{1,9}$/.test(v) ? Number(v) : NaN) : v
  if (!Number.isSafeInteger(n) || n < 1) throw new HttpError(400, 'invalid_input')
  return n
}

function urutanDari(v) {
  if (!Number.isSafeInteger(v) || v < 0 || v > 9999) throw new HttpError(400, 'invalid_input')
  return v
}

function boolDari(v) {
  if (typeof v !== 'boolean') throw new HttpError(400, 'invalid_input')
  return v
}

function pilih(v, daftar) {
  if (typeof v !== 'string' || !daftar.some((x) => x.kode === v)) throw new HttpError(400, 'invalid_input')
  return v
}

/** Kode uraian: angka dan titik (1.1) atau teks pendek; tanpa spasi di dalam. */
function kodeDari(v) {
  const k = teks(v, 1, 20)
  if (!/^[\p{L}\p{N}.\-/]+$/u.test(k)) throw new HttpError(400, 'invalid_input')
  return k
}

function halaman(query) {
  const page = query.page === undefined ? 1 : parseGoInt(String(query.page))
  const size = query.size === undefined ? 25 : parseGoInt(String(query.size))
  if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size)) throw new HttpError(400, 'invalid_input')
  return { page, size }
}

function bendera(query, nama) {
  const v = String(query[nama] ?? '')
  if (v !== '' && v !== '1') throw new HttpError(400, 'invalid_input')
  return v === '1'
}

/* ------------------------------------------------------------------------------------ peta */

const mapOrganisasi = (r) => ({
  id: r.id, nama: r.nama, jenis: r.jenis, jenisLabel: LABEL_JENIS[r.jenis] ?? r.jenis, urutan: r.urutan, aktif: r.aktif,
  version: r.version, ...(r.jumlah_kegiatan == null ? {} : { jumlahKegiatan: r.jumlah_kegiatan }),
})

const mapButir = (r) => ({ id: r.id, nomor: r.nomor, teks: r.teks, aktif: r.aktif, version: r.version })

function mapKegiatan(r) {
  return {
    id: r.id, tahun: r.tahun, organisasiId: r.organisasi_id, organisasiNama: r.organisasi_nama, butirId: r.butir_id,
    butirNomor: r.butir_nomor, uraianId: r.uraian_id, uraianKode: r.uraian_kode, nama: r.nama, klasifikasi: r.klasifikasi,
    klasifikasiLabel: LABEL_KLASIFIKASI[r.klasifikasi] ?? r.klasifikasi, jumlahBerkas: r.jumlah_berkas,
    ditarik: r.ditarik_at !== null, ditarikAt: r.ditarik_at, ditarikAlasan: r.ditarik_alasan, ditarikByName: r.ditarik_name ?? '',
    version: r.version, createdAt: r.created_at, createdByName: r.created_name ?? '', updatedAt: r.updated_at, updatedByName: r.updated_name ?? '',
  }
}

const KOLOM_KEG = `k.id::text,k.tahun,k.organisasi_id::text,o.nama AS organisasi_nama,k.butir_id::text,b.nomor AS butir_nomor,
    b.uraian_id::text,u.kode AS uraian_kode,k.nama,k.klasifikasi,k.ditarik_at,k.ditarik_alasan,tu.display_name AS ditarik_name,
    k.version,k.created_at,cu.display_name AS created_name,k.updated_at,ubu.display_name AS updated_name,
    (SELECT count(*)::int FROM sdl_binfung_spip_berkas f WHERE f.kegiatan_id=k.id AND f.ditarik_at IS NULL) AS jumlah_berkas`
const DARI_KEG = `FROM sdl_binfung_spip_kegiatan k
    JOIN sdl_binfung_spip_organisasi o ON o.id=k.organisasi_id
    JOIN sdl_binfung_spip_butir b ON b.id=k.butir_id
    JOIN sdl_binfung_spip_uraian u ON u.id=b.uraian_id
    LEFT JOIN sdl_users cu ON cu.id=k.created_by
    LEFT JOIN sdl_users ubu ON ubu.id=k.updated_by
    LEFT JOIN sdl_users tu ON tu.id=k.ditarik_by`

/* ------------------------------------------------------------------------------------ router */

export function createSpipRouter({ pool, config, files: store = createFileStore(config) }) {
  const evidenceKey = config?.evidenceKey
  const handle = makeHandle({
    sdl_binfung_spip_organisasi_nama_uq: 'nama_sudah_dipakai',
    sdl_binfung_spip_uraian_kode_uq: 'kode_sudah_dipakai',
    sdl_binfung_spip_butir_nomor_uq: 'nomor_sudah_dipakai',
    sdl_binfung_spip_berkas_versi_uq: 'version_conflict',
  })
  const router = Router()
  const json = rawBody(BODY_LIMITS.SUMDA)
  const { can, need } = permit(pool)

  /** manage juga memberi hak baca; daftar master juga untuk pemegang master. Diulang di WHERE query baca. */
  async function needRead(req, { master = false } = {}) {
    const keys = master ? [P.read, P.manage, P.master] : [P.read, P.manage]
    const hasil = await Promise.all(keys.map((k) => can(req.actor, k)))
    if (!hasil.some(Boolean)) throw new HttpError(403, 'access_denied')
  }

  /** S11: audit tanpa teks bebas (nama, judul, teks, catatan, alasan): hanya kunci daftar putih. subject_id huruf kecil. */
  async function audit(c, actor, event, subject, meta = {}) {
    const out = {}
    for (const k of ['tahun', 'klasifikasi', 'jenis', 'aktif', 'versi', 'version', 'tipe', 'berkas']) if (Object.hasOwn(meta, k)) out[k] = meta[k]
    await c.query(
      'INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
      [actor, `${SUBJEK}.${event}`, SUBJEK, String(subject).toLowerCase(), out])
  }

  /** Riwayat kegiatan, hanya INSERT. Ringkasan disusun server. */
  async function riwayat(c, id, peristiwa, ringkasan, oleh, { berkasId = null, detail = {} } = {}) {
    await c.query(
      `INSERT INTO sdl_binfung_spip_riwayat(kegiatan_id,berkas_id,peristiwa,ringkasan,detail,oleh)
       VALUES($1::uuid,$2::uuid,$3,$4,$5,$6)`,
      [id, berkasId, peristiwa, ringkasan.slice(0, 300), detail, oleh])
  }

  /** Kunci kegiatan (selalu lebih dulu dari berkas). Ditarik -> 409 sudah_ditarik; `version` (opsional) dicocokkan. */
  async function kunciKegiatan(c, id, { version = null } = {}) {
    const r = await c.query(
      'SELECT id::text,tahun,organisasi_id::text,butir_id::text,nama,klasifikasi,version,ditarik_at FROM sdl_binfung_spip_kegiatan WHERE id=$1::uuid FOR UPDATE', [id])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const k = r.rows[0]
    if (k.ditarik_at !== null) throw new HttpError(409, 'sudah_ditarik')
    if (version !== null && k.version !== version) throw new HttpError(409, 'version_conflict')
    return k
  }

  /** Setiap mutasi berkas menaikkan version dan Diubah kegiatan. Dipanggil di bawah kunci kegiatan. */
  async function segarkan(c, id, actor) {
    await c.query(
      'UPDATE sdl_binfung_spip_kegiatan SET version=version+1,updated_by=$2,updated_at=now() WHERE id=$1::uuid AND ditarik_at IS NULL', [id, actor])
  }

  /** Satu kegiatan, hak baca diulang di WHERE. Tak ada baris = 404. */
  async function ambilKegiatan(c, id, actor) {
    const r = await c.query(`SELECT ${KOLOM_KEG} ${DARI_KEG} WHERE k.id=$1::uuid AND ${hakBaca('$2', '$3')}`, [id, ...argHak(actor)])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    return mapKegiatan(r.rows[0])
  }

  /** Penulisan master diserialkan (batas jumlah tidak terlewati balapan). */
  const kunciMaster = (c) => c.query("SELECT pg_advisory_xact_lock(hashtext('sdl_binfung_spip_master'))")

  /**
   * Organisasi + butir (beserta uraiannya) untuk kegiatan baru/dipindah, dikunci FOR SHARE agar tidak dinonaktifkan
   * atau dihapus selama transaksi. Tidak ada -> 400; nonaktif -> 409 master_nonaktif.
   */
  async function masterAktif(c, organisasiId, butirId) {
    const o = await c.query('SELECT nama,aktif FROM sdl_binfung_spip_organisasi WHERE id=$1::uuid FOR SHARE', [organisasiId])
    const b = await c.query(
      `SELECT b.nomor,b.aktif AS b_aktif,u.kode,u.aktif AS u_aktif
         FROM sdl_binfung_spip_butir b JOIN sdl_binfung_spip_uraian u ON u.id=b.uraian_id
        WHERE b.id=$1::uuid FOR SHARE OF b, u`, [butirId])
    if (o.rowCount !== 1 || b.rowCount !== 1) throw new HttpError(400, 'invalid_input')
    if (!o.rows[0].aktif || !b.rows[0].b_aktif || !b.rows[0].u_aktif) throw new HttpError(409, 'master_nonaktif')
    return { organisasiNama: o.rows[0].nama, butirLabel: `${b.rows[0].kode} butir ${b.rows[0].nomor}` }
  }

  /** D2: ≤ MAKS_KEGIATAN kegiatan (termasuk yang ditarik) per tahun+organisasi+butir, diserialkan per kombinasi. */
  async function cekBatasKegiatan(c, tahun, organisasiId, butirId) {
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`sdl_binfung_spip_kegiatan:${tahun}:${organisasiId}:${butirId}`])
    const n = (await c.query(
      'SELECT count(*)::int AS n FROM sdl_binfung_spip_kegiatan WHERE tahun=$1 AND organisasi_id=$2::uuid AND butir_id=$3::uuid',
      [tahun, organisasiId, butirId])).rows[0].n
    if (n >= MAKS_KEGIATAN) throw new HttpError(409, 'batas_kegiatan')
  }

  /* ---------------------------------------------------------------------------- umum */

  router.get('/capabilities', handle(async (req, res) => {
    cekQuery(req.query, [])
    const [read, manage, master] = await Promise.all([P.read, P.manage, P.master].map((k) => can(req.actor, k)))
    respond(res, 200, {
      canRead: read || manage, canManage: manage, canMaster: master,
      klasifikasi: KLASIFIKASI, jenisOrganisasi: JENIS_ORGANISASI, tipe: TIPE, maksUkuran: MAKS_BERKAS,
      maksBerkas: MAKS_BERKAS_AKTIF, maksBerkasTotal: MAKS_BERKAS_TOTAL, maksVersi: MAKS_VERSI, maksKegiatan: MAKS_KEGIATAN,
      tahunMin: TAHUN_MIN, tahunMax: TAHUN_MAX, tahunBerjalan: tahunBerjalan(),
    })
  }))

  router.get('/tahun', handle(async (req, res) => {
    await needRead(req)
    cekQuery(req.query, [])
    const r = await pool.query(
      `SELECT DISTINCT k.tahun FROM sdl_binfung_spip_kegiatan k WHERE k.ditarik_at IS NULL AND ${hakBaca('$1', '$2')} ORDER BY k.tahun DESC`,
      argHak(req.actor))
    respond(res, 200, { items: r.rows.map((x) => x.tahun) })
  }))

  /* ---------------------------------------------------------------------------- master: organisasi */

  router.get('/organisasi', handle(async (req, res) => {
    await needRead(req, { master: true })
    cekQuery(req.query, ['nonaktif', 'tahun'])
    const semua = bendera(req.query, 'nonaktif')
    const tahun = tahunDari(req.query.tahun, { wajib: false, dariQuery: true })
    const args = argHakMaster(req.actor)
    let jumlah = ''
    if (tahun !== null) {
      // Review D2: jumlah kegiatan = data dukung, jadi hanya untuk pemegang read/manage (bukan master saja), diputus di SQL.
      args.push(tahun, [P.read, P.manage])
      jumlah = `,CASE WHEN ${hakBaca('$1', '$4')} THEN (SELECT count(*)::int FROM sdl_binfung_spip_kegiatan k
        WHERE k.organisasi_id=o.id AND k.tahun=$3 AND k.ditarik_at IS NULL) END AS jumlah_kegiatan`
    }
    const r = await pool.query(
      `SELECT o.id::text,o.nama,o.jenis,o.urutan,o.aktif,o.version${jumlah}
         FROM sdl_binfung_spip_organisasi o
        WHERE ${hakBaca('$1', '$2')} ${semua ? '' : 'AND o.aktif'}
        ORDER BY o.urutan, o.nama, o.id`, args)
    respond(res, 200, { items: r.rows.map(mapOrganisasi) })
  }))

  async function ambilOrganisasi(c, id) {
    const r = await c.query('SELECT id::text,nama,jenis,urutan,aktif,version FROM sdl_binfung_spip_organisasi WHERE id=$1::uuid', [id])
    return mapOrganisasi(r.rows[0])
  }

  router.post('/organisasi', json, handle(async (req, res) => {
    await need(req, P.master)
    const b = body(req, ['nama', 'jenis', 'urutan'])
    const v = { nama: teks(b.nama, 2, 150), jenis: pilih(b.jenis, JENIS_ORGANISASI), urutan: b.urutan === undefined ? 0 : urutanDari(b.urutan) }
    const item = await withTransaction(pool, async (c) => {
      await kunciMaster(c)
      const n = (await c.query('SELECT count(*)::int AS n FROM sdl_binfung_spip_organisasi')).rows[0].n
      if (n >= MAKS_ORGANISASI) throw new HttpError(409, 'batas_master')
      const id = (await c.query(
        `INSERT INTO sdl_binfung_spip_organisasi(nama,jenis,urutan,created_by,updated_by) VALUES($1,$2,$3,$4,$4) RETURNING id::text`,
        [v.nama, v.jenis, v.urutan, req.actor])).rows[0].id
      await audit(c, req.actor, 'organisasi.create', id, { jenis: v.jenis, aktif: true, version: 1 })
      return ambilOrganisasi(c, id)
    })
    respond(res, 201, { item })
  }))

  router.patch('/organisasi/:id', json, handle(async (req, res) => {
    await need(req, P.master)
    const id = idParam(req.params.id)
    const b = body(req, ['nama', 'jenis', 'urutan', 'aktif', 'version'])
    const version = versiDari(b.version)
    const baru = {}
    if (Object.hasOwn(b, 'nama')) baru.nama = teks(b.nama, 2, 150)
    if (Object.hasOwn(b, 'jenis')) baru.jenis = pilih(b.jenis, JENIS_ORGANISASI)
    if (Object.hasOwn(b, 'urutan')) baru.urutan = urutanDari(b.urutan)
    if (Object.hasOwn(b, 'aktif')) baru.aktif = boolDari(b.aktif)
    const item = await withTransaction(pool, async (c) => {
      const r = await c.query('SELECT nama,jenis,urutan,aktif,version FROM sdl_binfung_spip_organisasi WHERE id=$1::uuid FOR UPDATE', [id])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      const lama = r.rows[0]
      if (lama.version !== version) throw new HttpError(409, 'version_conflict')
      const n = { ...lama, ...baru }
      if (Object.keys(baru).every((k) => lama[k] === baru[k])) return ambilOrganisasi(c, id)
      await c.query(
        `UPDATE sdl_binfung_spip_organisasi SET nama=$2,jenis=$3,urutan=$4,aktif=$5,updated_by=$6,updated_at=now(),version=version+1
          WHERE id=$1::uuid`, [id, n.nama, n.jenis, n.urutan, n.aktif, req.actor])
      await audit(c, req.actor, 'organisasi.update', id, { jenis: n.jenis, aktif: n.aktif, version: version + 1 })
      return ambilOrganisasi(c, id)
    })
    respond(res, 200, { item })
  }))

  router.delete('/organisasi/:id', handle(async (req, res) => {
    await need(req, P.master)
    const id = idParam(req.params.id)
    cekQuery(req.query, ['version'])
    const version = versiDari(req.query.version)
    await withTransaction(pool, async (c) => {
      const r = await c.query('SELECT version FROM sdl_binfung_spip_organisasi WHERE id=$1::uuid FOR UPDATE', [id])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      if (r.rows[0].version !== version) throw new HttpError(409, 'version_conflict')
      // D1: hanya yang belum pernah dipakai (termasuk kegiatan yang ditarik).
      const pakai = (await c.query('SELECT EXISTS(SELECT 1 FROM sdl_binfung_spip_kegiatan WHERE organisasi_id=$1::uuid) AS ada', [id])).rows[0].ada
      if (pakai) throw new HttpError(409, 'master_terpakai')
      await c.query('DELETE FROM sdl_binfung_spip_organisasi WHERE id=$1::uuid', [id])
      await audit(c, req.actor, 'organisasi.delete', id, { version })
    })
    respond(res, 200, { ok: true })
  }))

  /* ---------------------------------------------------------------------------- master: uraian & butir */

  router.get('/uraian', handle(async (req, res) => {
    await needRead(req, { master: true })
    cekQuery(req.query, ['nonaktif'])
    const semua = bendera(req.query, 'nonaktif')
    const r = await pool.query(
      `SELECT u.id::text AS uid,u.kode,u.judul,u.urutan,u.aktif AS u_aktif,u.version AS u_version,
              b.id::text AS bid,b.nomor,b.teks,b.aktif AS b_aktif,b.version AS b_version
         FROM sdl_binfung_spip_uraian u
         LEFT JOIN sdl_binfung_spip_butir b ON b.uraian_id=u.id ${semua ? '' : 'AND b.aktif'}
        WHERE ${hakBaca('$1', '$2')} ${semua ? '' : 'AND u.aktif'}
        ORDER BY ${URUT_URAIAN}, b.nomor`, argHakMaster(req.actor))
    const items = []
    for (const x of r.rows) {
      let u = items.at(-1)
      if (!u || u.id !== x.uid) {
        u = { id: x.uid, kode: x.kode, judul: x.judul, urutan: x.urutan, aktif: x.u_aktif, version: x.u_version, butir: [] }
        items.push(u)
      }
      if (x.bid) u.butir.push(mapButir({ id: x.bid, nomor: x.nomor, teks: x.teks, aktif: x.b_aktif, version: x.b_version }))
    }
    respond(res, 200, { items })
  }))

  async function ambilUraian(c, id) {
    const r = await c.query('SELECT id::text,kode,judul,urutan,aktif,version FROM sdl_binfung_spip_uraian WHERE id=$1::uuid', [id])
    return r.rows[0]
  }

  router.post('/uraian', json, handle(async (req, res) => {
    await need(req, P.master)
    const b = body(req, ['kode', 'judul', 'urutan'])
    const v = { kode: kodeDari(b.kode), judul: teks(b.judul, 3, 500), urutan: b.urutan === undefined ? 0 : urutanDari(b.urutan) }
    const item = await withTransaction(pool, async (c) => {
      await kunciMaster(c)
      const n = (await c.query('SELECT count(*)::int AS n FROM sdl_binfung_spip_uraian')).rows[0].n
      if (n >= MAKS_URAIAN) throw new HttpError(409, 'batas_master')
      const id = (await c.query(
        'INSERT INTO sdl_binfung_spip_uraian(kode,judul,urutan,created_by,updated_by) VALUES($1,$2,$3,$4,$4) RETURNING id::text',
        [v.kode, v.judul, v.urutan, req.actor])).rows[0].id
      await audit(c, req.actor, 'uraian.create', id, { aktif: true, version: 1 })
      return ambilUraian(c, id)
    })
    respond(res, 201, { item })
  }))

  router.patch('/uraian/:id', json, handle(async (req, res) => {
    await need(req, P.master)
    const id = idParam(req.params.id)
    const b = body(req, ['kode', 'judul', 'urutan', 'aktif', 'version'])
    const version = versiDari(b.version)
    const baru = {}
    if (Object.hasOwn(b, 'kode')) baru.kode = kodeDari(b.kode)
    if (Object.hasOwn(b, 'judul')) baru.judul = teks(b.judul, 3, 500)
    if (Object.hasOwn(b, 'urutan')) baru.urutan = urutanDari(b.urutan)
    if (Object.hasOwn(b, 'aktif')) baru.aktif = boolDari(b.aktif)
    const item = await withTransaction(pool, async (c) => {
      const r = await c.query('SELECT kode,judul,urutan,aktif,version FROM sdl_binfung_spip_uraian WHERE id=$1::uuid FOR UPDATE', [id])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      const lama = r.rows[0]
      if (lama.version !== version) throw new HttpError(409, 'version_conflict')
      if (Object.keys(baru).every((k) => lama[k] === baru[k])) return ambilUraian(c, id)
      const n = { ...lama, ...baru }
      await c.query(
        `UPDATE sdl_binfung_spip_uraian SET kode=$2,judul=$3,urutan=$4,aktif=$5,updated_by=$6,updated_at=now(),version=version+1
          WHERE id=$1::uuid`, [id, n.kode, n.judul, n.urutan, n.aktif, req.actor])
      await audit(c, req.actor, 'uraian.update', id, { aktif: n.aktif, version: version + 1 })
      return ambilUraian(c, id)
    })
    respond(res, 200, { item })
  }))

  router.delete('/uraian/:id', handle(async (req, res) => {
    await need(req, P.master)
    const id = idParam(req.params.id)
    cekQuery(req.query, ['version'])
    const version = versiDari(req.query.version)
    await withTransaction(pool, async (c) => {
      const r = await c.query('SELECT version FROM sdl_binfung_spip_uraian WHERE id=$1::uuid FOR UPDATE', [id])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      if (r.rows[0].version !== version) throw new HttpError(409, 'version_conflict')
      // D1: uraian yang masih punya butir (aktif atau tidak) hanya bisa dinonaktifkan.
      const pakai = (await c.query('SELECT EXISTS(SELECT 1 FROM sdl_binfung_spip_butir WHERE uraian_id=$1::uuid) AS ada', [id])).rows[0].ada
      if (pakai) throw new HttpError(409, 'master_terpakai')
      await c.query('DELETE FROM sdl_binfung_spip_uraian WHERE id=$1::uuid', [id])
      await audit(c, req.actor, 'uraian.delete', id, { version })
    })
    respond(res, 200, { ok: true })
  }))

  async function ambilButir(c, id) {
    const r = await c.query('SELECT id::text,uraian_id::text,nomor,teks,aktif,version FROM sdl_binfung_spip_butir WHERE id=$1::uuid', [id])
    const x = r.rows[0]
    return { ...mapButir(x), uraianId: x.uraian_id }
  }

  router.post('/uraian/:id/butir', json, handle(async (req, res) => {
    await need(req, P.master)
    const uraianId = idParam(req.params.id)
    const b = body(req, ['nomor', 'teks'])
    if (!Number.isSafeInteger(b.nomor) || b.nomor < 1 || b.nomor > 999) throw new HttpError(400, 'invalid_input')
    const v = { nomor: b.nomor, teks: teks(b.teks, 3, 1000, { multiline: true }) }
    const item = await withTransaction(pool, async (c) => {
      await kunciMaster(c)
      const u = await c.query('SELECT aktif FROM sdl_binfung_spip_uraian WHERE id=$1::uuid FOR UPDATE', [uraianId])
      if (u.rowCount !== 1) throw new HttpError(404, 'not_found')
      if (!u.rows[0].aktif) throw new HttpError(409, 'master_nonaktif')
      const n = (await c.query('SELECT count(*)::int AS n FROM sdl_binfung_spip_butir WHERE uraian_id=$1::uuid', [uraianId])).rows[0].n
      if (n >= MAKS_BUTIR) throw new HttpError(409, 'batas_master')
      const id = (await c.query(
        'INSERT INTO sdl_binfung_spip_butir(uraian_id,nomor,teks,created_by,updated_by) VALUES($1::uuid,$2,$3,$4,$4) RETURNING id::text',
        [uraianId, v.nomor, v.teks, req.actor])).rows[0].id
      await audit(c, req.actor, 'butir.create', id, { aktif: true, version: 1 })
      return ambilButir(c, id)
    })
    respond(res, 201, { item })
  }))

  router.patch('/butir/:id', json, handle(async (req, res) => {
    await need(req, P.master)
    const id = idParam(req.params.id)
    const b = body(req, ['nomor', 'teks', 'aktif', 'version'])
    const version = versiDari(b.version)
    const baru = {}
    if (Object.hasOwn(b, 'nomor')) {
      if (!Number.isSafeInteger(b.nomor) || b.nomor < 1 || b.nomor > 999) throw new HttpError(400, 'invalid_input')
      baru.nomor = b.nomor
    }
    if (Object.hasOwn(b, 'teks')) baru.teks = teks(b.teks, 3, 1000, { multiline: true })
    if (Object.hasOwn(b, 'aktif')) baru.aktif = boolDari(b.aktif)
    const item = await withTransaction(pool, async (c) => {
      const r = await c.query('SELECT nomor,teks,aktif,version FROM sdl_binfung_spip_butir WHERE id=$1::uuid FOR UPDATE', [id])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      const lama = r.rows[0]
      if (lama.version !== version) throw new HttpError(409, 'version_conflict')
      if (Object.keys(baru).every((k) => lama[k] === baru[k])) return ambilButir(c, id)
      const n = { ...lama, ...baru }
      await c.query(
        `UPDATE sdl_binfung_spip_butir SET nomor=$2,teks=$3,aktif=$4,updated_by=$5,updated_at=now(),version=version+1 WHERE id=$1::uuid`,
        [id, n.nomor, n.teks, n.aktif, req.actor])
      await audit(c, req.actor, 'butir.update', id, { aktif: n.aktif, version: version + 1 })
      return ambilButir(c, id)
    })
    respond(res, 200, { item })
  }))

  router.delete('/butir/:id', handle(async (req, res) => {
    await need(req, P.master)
    const id = idParam(req.params.id)
    cekQuery(req.query, ['version'])
    const version = versiDari(req.query.version)
    await withTransaction(pool, async (c) => {
      const r = await c.query('SELECT version FROM sdl_binfung_spip_butir WHERE id=$1::uuid FOR UPDATE', [id])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      if (r.rows[0].version !== version) throw new HttpError(409, 'version_conflict')
      const pakai = (await c.query('SELECT EXISTS(SELECT 1 FROM sdl_binfung_spip_kegiatan WHERE butir_id=$1::uuid) AS ada', [id])).rows[0].ada
      if (pakai) throw new HttpError(409, 'master_terpakai')
      await c.query('DELETE FROM sdl_binfung_spip_butir WHERE id=$1::uuid', [id])
      await audit(c, req.actor, 'butir.delete', id, { version })
    })
    respond(res, 200, { ok: true })
  }))

  /* ---------------------------------------------------------------------------- ringkasan */

  /**
   * Pohon uraian → butir untuk satu tahun + organisasi, dengan jumlah kegiatan dan berkas aktif (D4: tanpa yang
   * ditarik). Master nonaktif ikut hanya bila masih punya kegiatan di tahun+organisasi itu (S5: data lama tetap tampil).
   */
  router.get('/ringkasan', handle(async (req, res) => {
    await needRead(req)
    cekQuery(req.query, ['tahun', 'organisasi'])
    const tahun = tahunDari(req.query.tahun, { dariQuery: true })
    const organisasiId = uuidQuery(req.query.organisasi)
    if (!organisasiId) throw new HttpError(400, 'invalid_input')
    const args = [...argHak(req.actor), tahun, organisasiId]
    const o = await pool.query(
      `SELECT o.id::text,o.nama,o.jenis,o.aktif FROM sdl_binfung_spip_organisasi o WHERE o.id=$3::uuid AND ${hakBaca('$1', '$2')}`,
      [...argHak(req.actor), organisasiId])
    if (o.rowCount !== 1) throw new HttpError(404, 'not_found')
    const r = await pool.query(
      `WITH h AS (
         SELECT k.butir_id, count(*)::int AS jk,
                sum((SELECT count(*) FROM sdl_binfung_spip_berkas f WHERE f.kegiatan_id=k.id AND f.ditarik_at IS NULL))::int AS jb
           FROM sdl_binfung_spip_kegiatan k
          WHERE k.tahun=$3 AND k.organisasi_id=$4::uuid AND k.ditarik_at IS NULL
          GROUP BY k.butir_id)
       SELECT u.id::text AS uid,u.kode,u.judul,u.aktif AS u_aktif,
              b.id::text AS bid,b.nomor,b.teks,b.aktif AS b_aktif,h.jk,h.jb
         FROM sdl_binfung_spip_uraian u
         LEFT JOIN sdl_binfung_spip_butir b ON b.uraian_id=u.id
         LEFT JOIN h ON h.butir_id=b.id
        WHERE ${hakBaca('$1', '$2')}
          AND (h.jk IS NOT NULL OR (u.aktif AND (b.id IS NULL OR b.aktif)))
        ORDER BY ${URUT_URAIAN}, b.nomor`, args)
    const uraian = []
    for (const x of r.rows) {
      let u = uraian.at(-1)
      if (!u || u.id !== x.uid) {
        u = { id: x.uid, kode: x.kode, judul: x.judul, aktif: x.u_aktif, butir: [] }
        uraian.push(u)
      }
      if (x.bid) u.butir.push({ id: x.bid, nomor: x.nomor, teks: x.teks, aktif: x.b_aktif, jumlahKegiatan: x.jk ?? 0, jumlahBerkas: x.jb ?? 0 })
    }
    const org = o.rows[0]
    respond(res, 200, { tahun, organisasi: { id: org.id, nama: org.nama, jenis: org.jenis, jenisLabel: LABEL_JENIS[org.jenis], aktif: org.aktif }, uraian })
  }))

  /* ---------------------------------------------------------------------------- kegiatan */

  router.get('/kegiatan', handle(async (req, res) => {
    await needRead(req)
    cekQuery(req.query, ['tahun', 'organisasi', 'butir', 'q', 'ditarik', 'page', 'size'])
    const { page, size } = halaman(req.query)
    const tahun = tahunDari(req.query.tahun, { dariQuery: true })
    const organisasiId = uuidQuery(req.query.organisasi)
    const butirId = uuidQuery(req.query.butir)
    const q = teks(req.query.q ?? '', 0, 100)
    const semua = bendera(req.query, 'ditarik')
    const args = [...argHak(req.actor), tahun]
    const where = [hakBaca('$1', '$2'), 'k.tahun=$3']
    if (!semua) where.push('k.ditarik_at IS NULL')
    if (organisasiId) { args.push(organisasiId); where.push(`k.organisasi_id=$${args.length}::uuid`) }
    if (butirId) { args.push(butirId); where.push(`k.butir_id=$${args.length}::uuid`) }
    if (q !== '') { args.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`); where.push(`k.nama ILIKE $${args.length}`) }
    const w = where.join(' AND ')
    const total = (await pool.query(`SELECT count(*)::int AS n FROM sdl_binfung_spip_kegiatan k WHERE ${w}`, args)).rows[0].n
    const rows = (await pool.query(
      `SELECT ${KOLOM_KEG} ${DARI_KEG} WHERE ${w} ORDER BY k.created_at DESC, k.id LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
    respond(res, 200, { items: rows.map(mapKegiatan), total, page, size })
  }))

  router.post('/kegiatan', json, handle(async (req, res) => {
    await need(req, P.manage)
    const b = body(req, ['tahun', 'organisasiId', 'butirId', 'nama', 'klasifikasi'])
    const tahun = tahunDari(b.tahun)
    const v = {
      organisasiId: idBody(b.organisasiId), butirId: idBody(b.butirId),
      nama: teks(b.nama, 3, 300), klasifikasi: pilih(b.klasifikasi, KLASIFIKASI),
    }
    const item = await withTransaction(pool, async (c) => {
      await masterAktif(c, v.organisasiId, v.butirId)
      await cekBatasKegiatan(c, tahun, v.organisasiId, v.butirId)
      const id = (await c.query(
        `INSERT INTO sdl_binfung_spip_kegiatan(tahun,organisasi_id,butir_id,nama,klasifikasi,created_by,updated_by)
         VALUES($1,$2::uuid,$3::uuid,$4,$5,$6,$6) RETURNING id::text`,
        [tahun, v.organisasiId, v.butirId, v.nama, v.klasifikasi, req.actor])).rows[0].id
      await riwayat(c, id, 'buat', 'Kegiatan dicatat', req.actor)
      await audit(c, req.actor, 'kegiatan.create', id, { tahun, klasifikasi: v.klasifikasi, version: 1 })
      return ambilKegiatan(c, id, req.actor)
    })
    respond(res, 201, { item })
  }))

  router.get('/kegiatan/:id', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id)
    cekQuery(req.query, ['ditarik'])
    const semua = bendera(req.query, 'ditarik')
    // Kegiatan yang ditarik tetap 200 (ditarik:true); berkas yang ditarik hanya dengan ditarik=1 (di WHERE).
    const item = await ambilKegiatan(pool, id, req.actor)
    const berkas = (await pool.query(
      `SELECT f.id::text,f.ditarik_at,f.ditarik_alasan,tu.display_name AS ditarik_name,f.created_at,
              v.versi,v.filename,v.tipe,v.size_bytes,v.catatan,v.uploaded_at,vu.display_name AS uploaded_name,
              (SELECT count(*)::int FROM sdl_binfung_spip_berkas_versi x WHERE x.berkas_id=f.id) AS jumlah_versi
         FROM sdl_binfung_spip_berkas f
         JOIN LATERAL (SELECT * FROM sdl_binfung_spip_berkas_versi v WHERE v.berkas_id=f.id ORDER BY v.versi DESC LIMIT 1) v ON TRUE
         LEFT JOIN sdl_users vu ON vu.id=v.uploaded_by
         LEFT JOIN sdl_users tu ON tu.id=f.ditarik_by
        WHERE f.kegiatan_id=$1::uuid ${semua ? '' : 'AND f.ditarik_at IS NULL'} AND ${hakBaca('$2', '$3')}
        ORDER BY f.created_at, f.id`, [id, ...argHak(req.actor)])).rows
    respond(res, 200, {
      item,
      berkas: berkas.map((f) => ({
        id: f.id, ditarik: f.ditarik_at !== null, ditarikAt: f.ditarik_at, ditarikAlasan: f.ditarik_alasan, ditarikByName: f.ditarik_name ?? '',
        createdAt: f.created_at, jumlahVersi: f.jumlah_versi,
        versiTerbaru: { versi: f.versi, filename: f.filename, tipe: f.tipe, size: f.size_bytes, catatan: f.catatan, uploadedAt: f.uploaded_at, uploadedByName: f.uploaded_name ?? '' },
      })),
    })
  }))

  router.get('/kegiatan/:id/riwayat', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id)
    cekQuery(req.query, ['page', 'size'])
    const { page, size } = halaman(req.query)
    await ambilKegiatan(pool, id, req.actor)
    // Review D1: hak baca juga diulang di WHERE kedua query riwayat (bukan hanya lewat ambilKegiatan).
    const args = [id, ...argHak(req.actor)]
    const total = (await pool.query(
      `SELECT count(*)::int AS n FROM sdl_binfung_spip_riwayat h WHERE h.kegiatan_id=$1::uuid AND ${hakBaca('$2', '$3')}`, args)).rows[0].n
    const rows = (await pool.query(
      `SELECT h.peristiwa,h.ringkasan,h.detail,h.berkas_id::text,ou.display_name,h.pada
         FROM sdl_binfung_spip_riwayat h LEFT JOIN sdl_users ou ON ou.id=h.oleh
        WHERE h.kegiatan_id=$1::uuid AND ${hakBaca('$2', '$3')} ORDER BY h.id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
    respond(res, 200, {
      items: rows.map((h) => ({ peristiwa: h.peristiwa, ringkasan: h.ringkasan, detail: h.detail, berkasId: h.berkas_id, oleh: h.display_name ?? '', pada: h.pada })),
      total, page, size,
    })
  }))

  /**
   * Ubah parsial (D3): nama, klasifikasi, dan pemindahan ke butir/organisasi/tahun lain (hanya ke master aktif, berkas
   * ikut). Riwayat menyimpan lama -> baru. Tanpa perubahan -> 200 tanpa riwayat.
   */
  router.patch('/kegiatan/:id', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, ['nama', 'klasifikasi', 'butirId', 'organisasiId', 'tahun', 'version'])
    const version = versiDari(b.version)
    const baru = {}
    if (Object.hasOwn(b, 'nama')) baru.nama = teks(b.nama, 3, 300)
    if (Object.hasOwn(b, 'klasifikasi')) baru.klasifikasi = pilih(b.klasifikasi, KLASIFIKASI)
    if (Object.hasOwn(b, 'butirId')) baru.butir_id = idBody(b.butirId)
    if (Object.hasOwn(b, 'organisasiId')) baru.organisasi_id = idBody(b.organisasiId)
    if (Object.hasOwn(b, 'tahun')) baru.tahun = tahunDari(b.tahun)
    const item = await withTransaction(pool, async (c) => {
      const lama = await kunciKegiatan(c, id, { version })
      const berubah = Object.keys(baru).filter((k) => lama[k] !== baru[k])
      if (berubah.length === 0) return ambilKegiatan(c, id, req.actor)
      const n = { ...lama, ...baru }
      const detail = {}
      if (berubah.includes('nama')) detail.nama = { lama: lama.nama, baru: n.nama }
      if (berubah.includes('klasifikasi')) detail.klasifikasi = { lama: LABEL_KLASIFIKASI[lama.klasifikasi], baru: LABEL_KLASIFIKASI[n.klasifikasi] }
      const pindah = ['butir_id', 'organisasi_id', 'tahun'].some((k) => berubah.includes(k))
      if (pindah) {
        const asal = await labelPosisi(c, lama.organisasi_id, lama.butir_id)
        const tujuan = await masterAktif(c, n.organisasi_id, n.butir_id)
        await cekBatasKegiatan(c, n.tahun, n.organisasi_id, n.butir_id)
        if (berubah.includes('tahun')) detail.tahun = { lama: lama.tahun, baru: n.tahun }
        if (berubah.includes('organisasi_id')) detail.organisasi = { lama: asal.organisasiNama, baru: tujuan.organisasiNama }
        if (berubah.includes('butir_id')) detail.butir = { lama: asal.butirLabel, baru: tujuan.butirLabel }
      }
      const u = await c.query(
        `UPDATE sdl_binfung_spip_kegiatan SET nama=$2,klasifikasi=$3,butir_id=$4::uuid,organisasi_id=$5::uuid,tahun=$6,
                updated_by=$7,updated_at=now(),version=version+1
          WHERE id=$1::uuid AND ditarik_at IS NULL AND version=$8`,
        [id, n.nama, n.klasifikasi, n.butir_id, n.organisasi_id, n.tahun, req.actor, version])
      if (u.rowCount !== 1) throw new HttpError(409, 'version_conflict')
      const label = { nama: 'Nama', klasifikasi: 'Klasifikasi', tahun: 'Tahun', organisasi: 'Organisasi', butir: 'Butir' }
      await riwayat(c, id, 'ubah', `Diubah: ${Object.keys(detail).map((k) => label[k]).join(', ')}`, req.actor, { detail })
      await audit(c, req.actor, 'kegiatan.update', id, { tahun: n.tahun, klasifikasi: n.klasifikasi, version: version + 1 })
      return ambilKegiatan(c, id, req.actor)
    })
    respond(res, 200, { item })
  }))

  async function labelPosisi(c, organisasiId, butirId) {
    const r = await c.query(
      `SELECT o.nama, u.kode, b.nomor FROM sdl_binfung_spip_organisasi o, sdl_binfung_spip_butir b
         JOIN sdl_binfung_spip_uraian u ON u.id=b.uraian_id WHERE o.id=$1::uuid AND b.id=$2::uuid`, [organisasiId, butirId])
    const x = r.rows[0]
    return { organisasiNama: x.nama, butirLabel: `${x.kode} butir ${x.nomor}` }
  }

  /** Tarik (hapus lunak) kegiatan; berkas dan versinya tetap tersimpan. Tidak ada pulihkan di rilis ini. */
  router.post('/kegiatan/:id/tarik', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, ['alasan', 'version'])
    const version = versiDari(b.version)
    const alasan = teks(b.alasan, 0, 500, { multiline: true })
    await withTransaction(pool, async (c) => {
      await kunciKegiatan(c, id, { version })
      const u = await c.query(
        `UPDATE sdl_binfung_spip_kegiatan SET ditarik_at=now(),ditarik_by=$2,ditarik_alasan=$3,updated_by=$2,updated_at=now(),version=version+1
          WHERE id=$1::uuid AND version=$4 AND ditarik_at IS NULL`, [id, req.actor, alasan, version])
      if (u.rowCount !== 1) throw new HttpError(409, 'version_conflict')
      await riwayat(c, id, 'tarik', 'Kegiatan dihapus', req.actor, { detail: alasan ? { alasan: { lama: null, baru: alasan } } : {} })
      await audit(c, req.actor, 'kegiatan.tarik', id, { version: version + 1 })
    })
    respond(res, 200, { ok: true })
  }))

  pasangRuteBerkasSpip(router, {
    pool, store, evidenceKey, need, needRead, json, P, handle, kunciKegiatan, segarkan, riwayat, audit, cekQuery,
  })

  return router
}

/** Id di body: bukan string UUID -> 400 (bukan 404 seperti id di URL). */
function idBody(v) {
  if (typeof v !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) throw new HttpError(400, 'invalid_input')
  return v.toLowerCase()
}
