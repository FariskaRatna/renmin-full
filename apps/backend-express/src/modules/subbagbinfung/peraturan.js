import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { createFileStore } from '../../storage/files.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { pasangRuteLampiranPeraturan } from './peraturan-lampiran.js'
import { HttpError, body, idParam, makeHandle, permit, permitPredikat, teks } from './umum.js'

/**
 * Cetakan menu peraturan Subbagbinfung: R5H41 Dokumen Hukum (migrasi 084) dan R5H43 Perpol (migrasi 086).
 * Satu kode, dua "jenis" (R5H43 P5): tiap jenis punya tabel, permission, subjek audit, dan label sendiri; tabel berbentuk
 * identik (`<T>`, `<T>_lampiran`, `<T>_lampiran_versi`, `<T>_riwayat`). Nama tabel hanya berasal dari konstanta
 * jenisPeraturan(), tidak pernah dari masukan pengguna. EXPRESS SAJA. Dokumen: docs/R5H41-*.md, docs/R5H43-*.md.
 *
 *   GET   <dasar>/capabilities
 *   GET   <dasar>?q=&dihapus=1&page=&size=
 *   POST  <dasar>
 *   GET   <dasar>/:id?dihapus=1
 *   GET   <dasar>/:id/riwayat?page=&size=
 *   PATCH <dasar>/:id
 *   POST  <dasar>/:id/hapus
 *   (lampiran berversi: peraturan-lampiran.js)
 *
 * OTORISASI: PERMIT_SQL Binfung (umum.js), diputus di SQL — bukan Engine A atau B. Baca = read ATAU manage milik jenis
 * itu sendiri (hak Dokumen Hukum tidak membuka Perpol, R5H43 P2); predikat yang sama DIULANG di WHERE setiap query baca
 * (daftar, detail, versi, unduh; R9), tanpa penyaringan di JS.
 *
 * TANPA ALUR (K5) dan TANPA HAPUS FISIK (K6): hapus = `dihapus_at` (soft) untuk dokumen dan berkas; versi berkas dan
 * riwayat hanya INSERT. Dokumen yang dihapus menolak semua mutasi (409 sudah_dihapus), diperiksa di bawah kunci.
 *
 * KUNCI (K8): selalu dokumen (FOR UPDATE) lebih dulu, lalu lampiran. Setiap mutasi — termasuk berkas — menaikkan
 * `version` dan `updated_at/by` dokumen (R3).
 */

/** Satu jenis menu peraturan. `kunci` = bagian nama tabel dan permission; `label` = awal kalimat riwayat. */
export function jenisPeraturan({ kunci, label }) {
  if (!/^[a-z_]+$/.test(kunci)) throw new Error('kunci jenis peraturan tidak sah')
  const T = `sdl_binfung_${kunci}`
  const P = Object.freeze({ read: `subbagbinfung.${kunci}.read`, manage: `subbagbinfung.${kunci}.manage` })
  return Object.freeze({
    T, P, label, SUBJEK: `subbagbinfung.${kunci}`,
    argHak: (actor) => [String(actor), [P.read, P.manage]],
    handle: makeHandle({ [`${T}_lampiran_versi_uq`]: 'version_conflict' }),
  })
}

/** K3 */
export const MAKS_JUDUL = 300
export const MAKS_TENTANG = 500
export const MAKS_MATERI = 20000
/** K4 */
export const MAKS_BERKAS = 10 << 20
export const MAKS_LAMPIRAN_AKTIF = 10
export const MAKS_LAMPIRAN_TOTAL = 30
export const MAKS_VERSI = 20
export const TIPE = Object.freeze(['pdf', 'docx'])
const UKURAN_HALAMAN = new Set([10, 25, 50, 100])

/** Hak baca diulang di WHERE: `$a` = id aktor (teks), `$b` = text[] [read, manage]. */
export const hakBaca = (a, b) => permitPredikat(a, `ANY(${b}::text[])`)

/* -------------------------------------------------------------------------------- bantuan */

function mapDok(r) {
  const out = {
    id: r.id, judul: r.judul, tentang: r.tentang, jumlahLampiran: r.jumlah_lampiran,
    dihapus: r.dihapus_at !== null, dihapusAt: r.dihapus_at, dihapusByName: r.dihapus_name ?? '', dihapusAlasan: r.dihapus_alasan,
    version: r.version, createdAt: r.created_at, createdByName: r.created_name ?? '', updatedAt: r.updated_at, updatedByName: r.updated_name ?? '',
  }
  if (Object.hasOwn(r, 'materi_pokok')) out.materiPokok = r.materi_pokok ?? ''
  return out
}

function versiBody(v) {
  if (!Number.isSafeInteger(v) || v < 1) throw new HttpError(400, 'invalid_input')
  return v
}

function halaman(query) {
  const page = query.page === undefined ? 1 : parseGoInt(String(query.page))
  const size = query.size === undefined ? 25 : parseGoInt(String(query.size))
  if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size)) throw new HttpError(400, 'invalid_input')
  return { page, size }
}

export function cekQuery(query, boleh) {
  for (const k of Object.keys(query)) {
    if (!boleh.includes(k) || typeof query[k] !== 'string') throw new HttpError(400, 'invalid_input')
  }
}

/** `dihapus=1` menampilkan juga yang dihapus; nilai lain -> 400. */
export function bacaDihapus(query) {
  const v = String(query.dihapus ?? '')
  if (v !== '' && v !== '1') throw new HttpError(400, 'invalid_input')
  return v === '1'
}

/** Materi pokok: teks bebas multi-baris (K3); kosong = null. */
function materiDari(v) {
  const t = teks(v, 0, MAKS_MATERI, { multiline: true })
  return t === '' ? null : t
}

const LABEL_FIELD = { judul: 'Judul', tentang: 'Tentang', materi_pokok: 'Materi pokok' }

/* ------------------------------------------------------------------------------------ router */

export function createPeraturanRouter(J, { pool, config, files: store = createFileStore(config) }) {
  const { T, P, handle, argHak } = J
  const evidenceKey = config?.evidenceKey

  const KOLOM = `d.id::text,d.judul,d.tentang,d.dihapus_at,d.dihapus_alasan,hu.display_name AS dihapus_name,d.version,
    d.created_at,cu.display_name AS created_name,d.updated_at,ubu.display_name AS updated_name,
    (SELECT count(*)::int FROM ${T}_lampiran l WHERE l.dokumen_id=d.id AND l.dihapus_at IS NULL) AS jumlah_lampiran`
  const DARI = `FROM ${T} d
    LEFT JOIN sdl_users cu ON cu.id=d.created_by
    LEFT JOIN sdl_users ubu ON ubu.id=d.updated_by
    LEFT JOIN sdl_users hu ON hu.id=d.dihapus_by`

  /** Satu dokumen beserta materi pokok, hak baca diulang di WHERE. Tak ada baris = 404. */
  async function ambilDok(c, id, actor) {
    const r = await c.query(`SELECT ${KOLOM},d.materi_pokok ${DARI} WHERE d.id=$1::uuid AND ${hakBaca('$2', '$3')}`, [id, ...J.argHak(actor)])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    return mapDok(r.rows[0])
  }

  /** Audit tanpa teks bebas (judul, tentang, materi, catatan, alasan): hanya kunci daftar putih. subject_id huruf kecil. */
  async function audit(c, actor, event, subject, meta = {}) {
    const out = {}
    for (const k of ['versi', 'version', 'tipe']) if (Object.hasOwn(meta, k)) out[k] = meta[k]
    await c.query(
      'INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
      [actor, `${J.SUBJEK}.${event}`, J.SUBJEK, String(subject).toLowerCase(), out])
  }

  /** K7: riwayat dokumen, hanya INSERT. Ringkasan disusun server. */
  async function riwayat(c, id, peristiwa, ringkasan, oleh, { lampiranId = null, detail = {} } = {}) {
    await c.query(
      `INSERT INTO ${T}_riwayat(dokumen_id,lampiran_id,peristiwa,ringkasan,detail,oleh)
       VALUES($1::uuid,$2::uuid,$3,$4,$5,$6)`,
      [id, lampiranId, peristiwa, ringkasan.slice(0, 300), detail, oleh])
  }

  /** Kunci dokumen (K8). Dihapus -> 409 sudah_dihapus; `version` (opsional) dicocokkan. */
  async function kunciDok(c, id, { version = null } = {}) {
    const r = await c.query(`SELECT id::text,judul,version,dihapus_at FROM ${T} WHERE id=$1::uuid FOR UPDATE`, [id])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const d = r.rows[0]
    if (d.dihapus_at !== null) throw new HttpError(409, 'sudah_dihapus')
    if (version !== null && d.version !== version) throw new HttpError(409, 'version_conflict')
    return d
  }

  /** R3: setiap mutasi berkas menaikkan version dan Diubah dokumen. Dipanggil di bawah kunci dokumen. */
  async function segarkan(c, id, actor) {
    await c.query(
      `UPDATE ${T} SET version=version+1,updated_by=$2,updated_at=now() WHERE id=$1::uuid AND dihapus_at IS NULL`, [id, actor])
  }

  const router = Router()
  const json = rawBody(BODY_LIMITS.BINFUNG_DOKUMEN)
  const { can, need } = permit(pool)

  /** manage juga memberi hak baca. Diputus di SQL sebelum data dibaca (dan diulang di WHERE query baca). */
  async function needRead(req) {
    const [r, m] = await Promise.all([can(req.actor, P.read), can(req.actor, P.manage)])
    if (!r && !m) throw new HttpError(403, 'access_denied')
  }

  router.get('/capabilities', handle(async (req, res) => {
    cekQuery(req.query, [])
    const [read, manage] = await Promise.all([P.read, P.manage].map((k) => can(req.actor, k)))
    respond(res, 200, {
      canRead: read || manage, canManage: manage,
      maksLampiran: MAKS_LAMPIRAN_AKTIF, maksLampiranTotal: MAKS_LAMPIRAN_TOTAL, maksVersi: MAKS_VERSI, maksUkuran: MAKS_BERKAS,
      tipe: TIPE, maksJudul: MAKS_JUDUL, maksTentang: MAKS_TENTANG, maksMateri: MAKS_MATERI,
    })
  }))

  router.get('/', handle(async (req, res) => {
    await needRead(req)
    cekQuery(req.query, ['q', 'dihapus', 'page', 'size'])
    const { page, size } = halaman(req.query)
    const q = teks(req.query.q ?? '', 0, 100)
    const semua = bacaDihapus(req.query)
    const args = argHak(req.actor)
    const where = [hakBaca('$1', '$2')]
    if (!semua) where.push('d.dihapus_at IS NULL')
    if (q !== '') {
      args.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`)
      const n = args.length
      where.push(`(d.judul ILIKE $${n} OR d.tentang ILIKE $${n} OR d.materi_pokok ILIKE $${n})`)
    }
    const w = where.join(' AND ')
    const total = (await pool.query(`SELECT count(*)::int AS n FROM ${T} d WHERE ${w}`, args)).rows[0].n
    const rows = (await pool.query(
      `SELECT ${KOLOM} ${DARI} WHERE ${w} ORDER BY d.updated_at DESC, d.id LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
    respond(res, 200, { items: rows.map(mapDok), total, page, size })
  }))

  router.post('/', json, handle(async (req, res) => {
    await need(req, P.manage)
    const b = body(req, ['judul', 'tentang', 'materiPokok'])
    const v = { judul: teks(b.judul, 3, MAKS_JUDUL), tentang: teks(b.tentang, 3, MAKS_TENTANG), materi: materiDari(b.materiPokok) }
    const item = await withTransaction(pool, async (c) => {
      const id = (await c.query(
        `INSERT INTO ${T}(judul,tentang,materi_pokok,created_by,updated_by) VALUES($1,$2,$3,$4,$4) RETURNING id::text`,
        [v.judul, v.tentang, v.materi, req.actor])).rows[0].id
      await riwayat(c, id, 'buat', `${J.label} ditambahkan`, req.actor)
      await audit(c, req.actor, 'create', id, { version: 1 })
      return ambilDok(c, id, req.actor)
    })
    respond(res, 201, { item })
  }))

  router.get('/:id', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id)
    cekQuery(req.query, ['dihapus'])
    const semua = bacaDihapus(req.query)
    // R8: dokumen yang dihapus tetap 200 (dihapus:true); berkas yang dihapus hanya dengan dihapus=1 (di WHERE).
    const item = await ambilDok(pool, id, req.actor)
    const lamp = (await pool.query(
      `SELECT l.id::text,l.dihapus_at,l.dihapus_alasan,hu.display_name AS dihapus_name,l.created_at,
              v.versi,v.filename,v.tipe,v.size_bytes,v.catatan,v.uploaded_at,vu.display_name AS uploaded_name,
              (SELECT count(*)::int FROM ${T}_lampiran_versi x WHERE x.lampiran_id=l.id) AS jumlah_versi
         FROM ${T}_lampiran l
         JOIN LATERAL (SELECT * FROM ${T}_lampiran_versi v WHERE v.lampiran_id=l.id ORDER BY v.versi DESC LIMIT 1) v ON TRUE
         LEFT JOIN sdl_users vu ON vu.id=v.uploaded_by
         LEFT JOIN sdl_users hu ON hu.id=l.dihapus_by
        WHERE l.dokumen_id=$1::uuid ${semua ? '' : 'AND l.dihapus_at IS NULL'} AND ${hakBaca('$2', '$3')}
        ORDER BY l.created_at, l.id`, [id, ...argHak(req.actor)])).rows
    respond(res, 200, {
      item,
      lampiran: lamp.map((l) => ({
        id: l.id, dihapus: l.dihapus_at !== null, dihapusAt: l.dihapus_at, dihapusAlasan: l.dihapus_alasan, dihapusByName: l.dihapus_name ?? '',
        createdAt: l.created_at, jumlahVersi: l.jumlah_versi,
        versiTerbaru: { versi: l.versi, filename: l.filename, tipe: l.tipe, size: l.size_bytes, catatan: l.catatan, uploadedAt: l.uploaded_at, uploadedByName: l.uploaded_name ?? '' },
      })),
    })
  }))

  router.get('/:id/riwayat', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id)
    cekQuery(req.query, ['page', 'size'])
    const { page, size } = halaman(req.query)
    await ambilDok(pool, id, req.actor)
    const total = (await pool.query(`SELECT count(*)::int AS n FROM ${T}_riwayat WHERE dokumen_id=$1::uuid`, [id])).rows[0].n
    const rows = (await pool.query(
      `SELECT h.id,h.peristiwa,h.ringkasan,h.detail,h.lampiran_id::text,u.display_name,h.pada
         FROM ${T}_riwayat h LEFT JOIN sdl_users u ON u.id=h.oleh
        WHERE h.dokumen_id=$1::uuid ORDER BY h.id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, [id])).rows
    respond(res, 200, {
      items: rows.map((h) => ({
        peristiwa: h.peristiwa, ringkasan: h.ringkasan, detail: h.detail, lampiranId: h.lampiran_id, oleh: h.display_name ?? '', pada: h.pada,
      })),
      total, page, size,
    })
  }))

  /** Ubah parsial: kunci absen = tetap; materiPokok null/'' mengosongkan. Tanpa perubahan -> 200 tanpa riwayat. */
  router.patch('/:id', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, ['judul', 'tentang', 'materiPokok', 'version'])
    const version = versiBody(b.version)
    const baru = {}
    if (Object.hasOwn(b, 'judul')) baru.judul = teks(b.judul, 3, MAKS_JUDUL)
    if (Object.hasOwn(b, 'tentang')) baru.tentang = teks(b.tentang, 3, MAKS_TENTANG)
    if (Object.hasOwn(b, 'materiPokok')) baru.materi_pokok = materiDari(b.materiPokok)
    const item = await withTransaction(pool, async (c) => {
      await kunciDok(c, id, { version })
      const lama = (await c.query(`SELECT judul,tentang,materi_pokok FROM ${T} WHERE id=$1::uuid`, [id])).rows[0]
      const detail = {}
      for (const [k, v] of Object.entries(baru)) if ((lama[k] ?? null) !== v) detail[k] = { lama: lama[k] ?? null, baru: v }
      if (Object.keys(detail).length === 0) return ambilDok(c, id, req.actor)
      const n = { ...lama, ...baru }
      const u = await c.query(
        `UPDATE ${T} SET judul=$2,tentang=$3,materi_pokok=$4,updated_by=$5,updated_at=now(),version=version+1
          WHERE id=$1::uuid AND dihapus_at IS NULL AND version=$6`, [id, n.judul, n.tentang, n.materi_pokok, req.actor, version])
      // Lapisan kedua: tanpa baris yang berubah, tidak ada riwayat/audit.
      if (u.rowCount !== 1) throw new HttpError(409, 'version_conflict')
      // R6: detail menyimpan nilai lama -> baru utuh (materi pokok juga); kunci kolom DB dipetakan ke nama API.
      const det = Object.fromEntries(Object.entries(detail).map(([k, x]) => [k === 'materi_pokok' ? 'materiPokok' : k, x]))
      await riwayat(c, id, 'ubah', `Diubah: ${Object.keys(detail).map((k) => LABEL_FIELD[k]).join(', ')}`, req.actor, { detail: det })
      await audit(c, req.actor, 'update', id, { version: version + 1 })
      return ambilDok(c, id, req.actor)
    })
    respond(res, 200, { item })
  }))

  /** K6: hapus = disembunyikan (soft). Berkas dan semua versinya tetap tersimpan; tidak ada pulihkan di rilis ini. */
  router.post('/:id/hapus', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, ['alasan', 'version'])
    const version = versiBody(b.version)
    const alasan = teks(b.alasan, 0, 500, { multiline: true })
    await withTransaction(pool, async (c) => {
      await kunciDok(c, id, { version })
      const u = await c.query(
        `UPDATE ${T} SET dihapus_at=now(),dihapus_by=$2,dihapus_alasan=$3,updated_by=$2,updated_at=now(),version=version+1
          WHERE id=$1::uuid AND version=$4 AND dihapus_at IS NULL`, [id, req.actor, alasan, version])
      if (u.rowCount !== 1) throw new HttpError(409, 'version_conflict')
      await riwayat(c, id, 'hapus', `${J.label} dihapus`, req.actor, { detail: alasan ? { alasan: { lama: null, baru: alasan } } : {} })
      await audit(c, req.actor, 'hapus', id, { version: version + 1 })
    })
    respond(res, 200, { ok: true })
  }))

  pasangRuteLampiranPeraturan(router, {
    T, pool, store, evidenceKey, need, needRead, json,
    P, MAKS_BERKAS, MAKS_LAMPIRAN_AKTIF, MAKS_LAMPIRAN_TOTAL, MAKS_VERSI,
    handle, kunciDok, segarkan, riwayat, audit, hakBaca, argHak, cekQuery,
  })

  return router
}
