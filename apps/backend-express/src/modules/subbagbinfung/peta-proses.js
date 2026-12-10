import { createHash } from 'node:crypto'

import { Router } from 'express'

import { sealEvidence } from '../../crypto/evidence.js'
import { withTransaction } from '../../db.js'
import { readSingleFile } from '../../http/multipart.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { createFileStore } from '../../storage/files.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { bukaPdfDari, pasangHeaderUnduh, simpanLampiran } from '../subbagsumda/lampiran.js'
import { gambarAman, tipeBerkasDariIsi } from './berkas-aman.js'
import { bacaDihapus, cekQuery } from './peraturan.js'
import { HttpError, body, idParam, makeHandle, permit, permitPredikat, teks } from './umum.js'

/**
 * R5H49: Subbagbinfung — Peta Proses Bisnis (migrasi 092). Satu peta = judul + SATU berkas berversi (PDF/PNG/JPG/WEBP).
 * EXPRESS SAJA. Dokumen: docs/R5H49-BINFUNG-PETA-PROSES-BISNIS.md; kontrak: API-CONTRACT § R5H49.
 * Dipasang di /api/v1/subbagbinfung/peta-proses.
 *
 *   GET  /capabilities                     GET  /?q=&dihapus=1&page=&size=      POST /              (multipart judul + file)
 *   GET  /:id                              PATCH /:id {judul,version}           POST /:id/versi     (multipart file + catatan?)
 *   GET  /:id/versi                        GET  /:id/versi/:n/berkas            GET  /:id/riwayat
 *   POST /:id/hapus {alasan?,version}
 *
 * OTORISASI: PERMIT_SQL Binfung (umum.js), diputus di SQL — bukan Engine A atau B. Baca = read ∨ manage; predikat yang sama
 * DIULANG di WHERE setiap query baca (daftar, detail, versi, unduh, kedua query riwayat). Mutasi = manage, diperiksa SEBELUM
 * body dibaca (403 mendahului 413). Hapus = disembunyikan (soft); versi berkas dan riwayat hanya INSERT.
 * Berkas: tipe diputus dari ISI (tipeBerkasDariIsi; WEBP hanya dikenali di berkas-aman.js, T2) + gambarAman (K10). Unduhan
 * selalu attachment octet-stream + nosniff + CSP sandbox; pratinjau gambar dibuat frontend dari blob (P8).
 */

export const P = Object.freeze({ read: 'subbagbinfung.peta_proses.read', manage: 'subbagbinfung.peta_proses.manage' })
export const SUBJEK = 'subbagbinfung.peta_proses'
export const TABEL_VERSI = 'sdl_binfung_peta_proses_versi'
export const MAKS_BERKAS = 10 << 20
export const MAKS_VERSI = 20
/** Review R5H49 D4: ≤ 1000 peta AKTIF dan ≤ 3000 total termasuk yang dihapus (siklus buat→hapus tidak mengunci menu). */
export const MAKS_PETA = 1000
export const MAKS_PETA_TOTAL = 3000
const KUOTA_SQL = 'SELECT count(*) FILTER (WHERE dihapus_at IS NULL)::int AS aktif, count(*)::int AS semua FROM sdl_binfung_peta_proses'
const penuh = (q) => q.aktif >= MAKS_PETA || q.semua >= MAKS_PETA_TOTAL
export const MAKS_JUDUL = 300
export const MAKS_PIKSEL = 40_000_000
export const MAKS_SISI = 16384
export const TIPE = Object.freeze(['pdf', 'png', 'jpg', 'webp'])
const LABEL_TIPE = { pdf: 'PDF', png: 'PNG', jpg: 'JPG', webp: 'WEBP' }
const NAMA_BERKAS = /^[\p{L}\p{N} ._()\-,]{1,150}\.(pdf|jpe?g|png|webp)$/iu
const UKURAN_HALAMAN = new Set([10, 25, 50, 100])

/** Hak baca diulang di WHERE: `$a` = id aktor (teks), `$b` = text[] [read, manage]. */
export const hakBaca = (a, b) => permitPredikat(a, `ANY(${b}::text[])`)
export const argHak = (actor) => [String(actor), [P.read, P.manage]]

const KOLOM = `p.id::text,p.judul,p.dihapus_at,p.dihapus_alasan,hu.display_name AS dihapus_name,p.version,p.created_at,
    cu.display_name AS created_name,p.updated_at,ubu.display_name AS updated_name,
    v.versi,v.filename,v.tipe,v.size_bytes,v.catatan,v.uploaded_at,vu.display_name AS uploaded_name`
const DARI = `FROM sdl_binfung_peta_proses p
    JOIN LATERAL (SELECT x.versi,x.filename,x.tipe,x.size_bytes,x.catatan,x.uploaded_at,x.uploaded_by
                    FROM sdl_binfung_peta_proses_versi x WHERE x.peta_id=p.id ORDER BY x.versi DESC LIMIT 1) v ON TRUE
    LEFT JOIN sdl_users vu ON vu.id=v.uploaded_by
    LEFT JOIN sdl_users cu ON cu.id=p.created_by
    LEFT JOIN sdl_users ubu ON ubu.id=p.updated_by
    LEFT JOIN sdl_users hu ON hu.id=p.dihapus_by`

const mapPeta = (r) => ({
  id: r.id, judul: r.judul,
  berkas: { versi: r.versi, filename: r.filename, tipe: r.tipe, tipeLabel: LABEL_TIPE[r.tipe] ?? r.tipe, size: r.size_bytes,
    catatan: r.catatan, uploadedAt: r.uploaded_at, uploadedByName: r.uploaded_name ?? '' },
  dihapus: r.dihapus_at !== null, dihapusAt: r.dihapus_at, dihapusByName: r.dihapus_name ?? '', dihapusAlasan: r.dihapus_alasan,
  version: r.version, createdAt: r.created_at, createdByName: r.created_name ?? '', updatedAt: r.updated_at, updatedByName: r.updated_name ?? '',
})

function halaman(query) {
  const page = query.page === undefined ? 1 : parseGoInt(String(query.page))
  const size = query.size === undefined ? 25 : parseGoInt(String(query.size))
  if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size)) throw new HttpError(400, 'invalid_input')
  return { page, size }
}

function versiBody(v) {
  if (!Number.isSafeInteger(v) || v < 1) throw new HttpError(400, 'invalid_input')
  return v
}

export function createPetaProsesRouter({ pool, config, files: store = createFileStore(config) }) {
  const evidenceKey = config?.evidenceKey
  const handle = makeHandle({ sdl_binfung_peta_proses_versi_uq: 'version_conflict' })
  const router = Router()
  const json = rawBody(BODY_LIMITS.SUMDA)
  const { can, need } = permit(pool)

  async function needRead(req) {
    const [r, m] = await Promise.all([can(req.actor, P.read), can(req.actor, P.manage)])
    if (!r && !m) throw new HttpError(403, 'access_denied')
  }

  /** P10: audit tanpa judul, nama berkas, catatan, atau alasan: hanya kunci daftar putih. subject_id huruf kecil. */
  async function audit(c, actor, event, subject, meta = {}) {
    const out = {}
    for (const k of ['versi', 'version', 'tipe']) if (Object.hasOwn(meta, k)) out[k] = meta[k]
    await c.query(
      'INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
      [actor, `${SUBJEK}.${event}`, SUBJEK, String(subject).toLowerCase(), out])
  }

  async function riwayat(c, id, peristiwa, ringkasan, oleh, detail = {}) {
    await c.query(
      'INSERT INTO sdl_binfung_peta_proses_riwayat(peta_id,peristiwa,ringkasan,detail,oleh) VALUES($1::uuid,$2,$3,$4,$5)',
      [id, peristiwa, [...ringkasan].slice(0, 300).join(''), detail, oleh])
  }

  /** Kunci peta. Dihapus -> 409 sudah_dihapus; `version` (opsional) dicocokkan. */
  async function kunciPeta(c, id, { version = null } = {}) {
    const r = await c.query('SELECT id::text,judul,version,dihapus_at FROM sdl_binfung_peta_proses WHERE id=$1::uuid FOR UPDATE', [id])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const p = r.rows[0]
    if (p.dihapus_at !== null) throw new HttpError(409, 'sudah_dihapus')
    if (version !== null && p.version !== version) throw new HttpError(409, 'version_conflict')
    return p
  }

  /** Satu peta + versi terbaru, hak baca diulang di WHERE. Tak ada baris = 404. */
  async function ambilPeta(c, id, actor) {
    const r = await c.query(`SELECT ${KOLOM} ${DARI} WHERE p.id=$1::uuid AND ${hakBaca('$2', '$3')}`, [id, ...argHak(actor)])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    return mapPeta(r.rows[0])
  }

  /**
   * Satu berkas (≤ 10 MB) dari multipart `file`; field selain `boleh` atau field ganda -> 400 invalid_body (R3). Tipe diputus
   * dari isi; gambar juga lewat gambarAman (K10). Kunci evidence tidak sah -> 503 (fail-closed).
   */
  async function bacaBerkas(req, boleh) {
    const up = await readSingleFile(req, { fieldName: 'file', maxBodyBytes: MAKS_BERKAS + 65536, maxFileBytes: MAKS_BERKAS, maxFiles: 2 })
    if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
    if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
    // Review D5: bagian yang dibuang pengurai karena batas (field ke-21 dst.) = bentuk tidak sah.
    if (up.kelebihan) throw new HttpError(400, 'invalid_body')
    for (const [k, n] of up.jumlahField ?? new Map()) if (!boleh.includes(k) || n !== 1) throw new HttpError(400, 'invalid_body')
    const fields = up.fields ?? {}
    const blob = up.file.buffer
    const filename = up.file.filename.trim()
    return { blob, filename, fields: Object.fromEntries(boleh.filter((k) => Object.hasOwn(fields, k)).map((k) => [k, fields[k]])) }
  }

  async function periksaIsi(blob, filename) {
    const m = NAMA_BERKAS.exec(filename)
    if (!m || blob.length === 0) throw new HttpError(400, 'invalid_file_type')
    const tipe = await tipeBerkasDariIsi(blob, m[1].toLowerCase())
    if (!TIPE.includes(tipe)) throw new HttpError(400, 'invalid_file_type')
    if (tipe !== 'pdf' && !(await gambarAman(blob, tipe, { maksPiksel: MAKS_PIKSEL, maksSisi: MAKS_SISI }))) throw new HttpError(400, 'invalid_file_type')
    let sealed
    try { sealed = sealEvidence(evidenceKey, blob) } catch { throw new HttpError(503, 'evidence_encryption_unavailable') }
    return { tipe, sealed, digest: createHash('sha256').update(blob).digest('hex') }
  }

  router.get('/capabilities', handle(async (req, res) => {
    cekQuery(req.query, [])
    const [read, manage] = await Promise.all([P.read, P.manage].map((k) => can(req.actor, k)))
    respond(res, 200, {
      canRead: read || manage, canManage: manage, tipe: TIPE, maksUkuran: MAKS_BERKAS, maksVersi: MAKS_VERSI, maksPeta: MAKS_PETA, maksPetaTotal: MAKS_PETA_TOTAL,
      maksJudul: MAKS_JUDUL, maksPiksel: MAKS_PIKSEL,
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
    if (!semua) where.push('p.dihapus_at IS NULL')
    if (q !== '') { args.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`); where.push(`p.judul ILIKE $${args.length}`) }
    const w = where.join(' AND ')
    const total = (await pool.query(`SELECT count(*)::int AS n FROM sdl_binfung_peta_proses p WHERE ${w}`, args)).rows[0].n
    const rows = (await pool.query(
      `SELECT ${KOLOM} ${DARI} WHERE ${w} ORDER BY p.updated_at DESC, p.id LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
    respond(res, 200, { items: rows.map(mapPeta), total, page, size })
  }))

  router.post('/', handle(async (req, res) => {
    await need(req, P.manage)
    cekQuery(req.query, [])
    // K2: pra-cek sebelum body (409 mendahului 413); diulang di bawah kunci.
    if (penuh((await pool.query(KUOTA_SQL)).rows[0])) throw new HttpError(409, 'batas_peta')
    const { blob, filename, fields } = await bacaBerkas(req, ['judul'])
    const judul = teks(fields.judul, 3, MAKS_JUDUL)
    const { tipe, sealed, digest } = await periksaIsi(blob, filename)
    const item = await simpanLampiran(store, TABEL_VERSI, sealed, (s) => withTransaction(pool, async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(hashtext('sdl_binfung_peta_proses'))")
      if (penuh((await c.query(KUOTA_SQL)).rows[0])) throw new HttpError(409, 'batas_peta')
      const id = (await c.query(
        'INSERT INTO sdl_binfung_peta_proses(judul,created_by,updated_by) VALUES($1,$2,$2) RETURNING id::text', [judul, req.actor])).rows[0].id
      await c.query(
        `INSERT INTO ${TABEL_VERSI}(peta_id,versi,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
         VALUES($1::uuid,1,$2,$3,$4,$5,$6,$7,$8)`, [id, filename, tipe, blob.length, digest, s.body, s.storageKey, req.actor])
      await riwayat(c, id, 'buat', `Peta proses bisnis ditambahkan (v1, ${LABEL_TIPE[tipe]})`, req.actor)
      await audit(c, req.actor, 'create', id, { versi: 1, tipe, version: 1 })
      return ambilPeta(c, id, req.actor)
    }))
    respond(res, 201, { item })
  }))

  router.get('/:id', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id)
    cekQuery(req.query, [])
    respond(res, 200, { item: await ambilPeta(pool, id, req.actor) })
  }))

  router.patch('/:id', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, ['judul', 'version'])
    const version = versiBody(b.version)
    const judul = teks(b.judul, 3, MAKS_JUDUL)
    const item = await withTransaction(pool, async (c) => {
      const p = await kunciPeta(c, id, { version })
      if (p.judul === judul) return ambilPeta(c, id, req.actor)
      await c.query('UPDATE sdl_binfung_peta_proses SET judul=$2,updated_by=$3,updated_at=now(),version=version+1 WHERE id=$1::uuid', [id, judul, req.actor])
      await riwayat(c, id, 'ubah', 'Judul diubah', req.actor, { judul: { lama: p.judul, baru: judul } })
      await audit(c, req.actor, 'update', id, { version: version + 1 })
      return ambilPeta(c, id, req.actor)
    })
    respond(res, 200, { item })
  }))

  /** "Ganti berkas" = versi baru; versi lama tetap utuh dan tetap bisa diunduh. Format boleh berbeda (K6). */
  router.post('/:id/versi', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    cekQuery(req.query, [])
    // Pra-cek sebelum body: ada, tidak dihapus, versi < 20 (409 mendahului 413).
    const pc = await pool.query(
      `SELECT p.dihapus_at,(SELECT coalesce(max(v.versi),0) FROM ${TABEL_VERSI} v WHERE v.peta_id=p.id)::int AS maks
         FROM sdl_binfung_peta_proses p WHERE p.id=$1::uuid`, [id])
    if (pc.rowCount !== 1) throw new HttpError(404, 'not_found')
    if (pc.rows[0].dihapus_at !== null) throw new HttpError(409, 'sudah_dihapus')
    if (pc.rows[0].maks >= MAKS_VERSI) throw new HttpError(409, 'batas_versi')
    const { blob, filename, fields } = await bacaBerkas(req, ['catatan'])
    const catatan = teks(fields.catatan ?? '', 0, 500, { multiline: true })
    const { tipe, sealed, digest } = await periksaIsi(blob, filename)
    const hasil = await simpanLampiran(store, TABEL_VERSI, sealed, (s) => withTransaction(pool, async (c) => {
      await kunciPeta(c, id)
      const lama = (await c.query(
        `SELECT versi,filename FROM ${TABEL_VERSI} WHERE peta_id=$1::uuid ORDER BY versi DESC LIMIT 1`, [id])).rows[0]
      if (lama.versi >= MAKS_VERSI) throw new HttpError(409, 'batas_versi')
      const versi = lama.versi + 1
      await c.query(
        `INSERT INTO ${TABEL_VERSI}(peta_id,versi,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [id, versi, catatan, filename, tipe, blob.length, digest, s.body, s.storageKey, req.actor])
      const v = (await c.query('UPDATE sdl_binfung_peta_proses SET updated_by=$2,updated_at=now(),version=version+1 WHERE id=$1::uuid RETURNING version', [id, req.actor])).rows[0].version
      await riwayat(c, id, 'versi', `Berkas diganti (v${versi}, ${LABEL_TIPE[tipe]})`, req.actor,
        { berkas: { lama: `v${lama.versi} · ${lama.filename}`, baru: `v${versi} · ${filename}` }, ...(catatan ? { catatan: { lama: null, baru: catatan } } : {}) })
      await audit(c, req.actor, 'versi.add', id, { versi, tipe, version: v })
      return { versi, tipe, sha256: digest, item: await ambilPeta(c, id, req.actor) }
    }))
    respond(res, 201, hasil)
  }))

  router.get('/:id/versi', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id)
    cekQuery(req.query, [])
    const r = await pool.query(
      `SELECT v.versi,v.filename,v.tipe,v.size_bytes,v.sha256,v.catatan,v.uploaded_at,u.display_name AS uploaded_name
         FROM ${TABEL_VERSI} v JOIN sdl_binfung_peta_proses p ON p.id=v.peta_id
         LEFT JOIN sdl_users u ON u.id=v.uploaded_by
        WHERE p.id=$1::uuid AND ${hakBaca('$2', '$3')} ORDER BY v.versi DESC`, [id, ...argHak(req.actor)])
    if (r.rowCount === 0) throw new HttpError(404, 'not_found')
    respond(res, 200, {
      items: r.rows.map((v) => ({ versi: v.versi, filename: v.filename, tipe: v.tipe, tipeLabel: LABEL_TIPE[v.tipe] ?? v.tipe, size: v.size_bytes,
        sha256: v.sha256, catatan: v.catatan, uploadedAt: v.uploaded_at, uploadedByName: v.uploaded_name ?? '' })),
    })
  }))

  /** Unduh satu versi. Baris dicari lewat rantai + hak di WHERE SEBELUM object storage disentuh (tak ada baris = 404). */
  router.get('/:id/versi/:versi/berkas', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id)
    cekQuery(req.query, [])
    const raw = req.params.versi
    const terbaru = raw === 'terbaru'
    if (!terbaru && !/^([1-9]|1[0-9]|20)$/.test(raw)) throw new HttpError(404, 'not_found')
    const args = [id, ...argHak(req.actor)]
    if (!terbaru) args.push(Number(raw))
    const r = await pool.query(
      `SELECT v.versi,v.filename,v.sha256,v.body,v.storage_key FROM ${TABEL_VERSI} v JOIN sdl_binfung_peta_proses p ON p.id=v.peta_id
        WHERE p.id=$1::uuid AND ${hakBaca('$2', '$3')} ${terbaru ? '' : 'AND v.versi=$4'} ORDER BY v.versi DESC LIMIT 1`, args)
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const row = r.rows[0]
    const plain = await bukaPdfDari(store, TABEL_VERSI, row, evidenceKey)
    pasangHeaderUnduh(res, row.filename)
    await withTransaction(pool, (c) => audit(c, req.actor, 'berkas.download', id, { versi: row.versi }))
    res.status(200).end(plain)
  }))

  router.get('/:id/riwayat', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id)
    cekQuery(req.query, ['page', 'size'])
    const { page, size } = halaman(req.query)
    await ambilPeta(pool, id, req.actor)
    const args = [id, ...argHak(req.actor)]
    const total = (await pool.query(
      `SELECT count(*)::int AS n FROM sdl_binfung_peta_proses_riwayat h WHERE h.peta_id=$1::uuid AND ${hakBaca('$2', '$3')}`, args)).rows[0].n
    const rows = (await pool.query(
      `SELECT h.peristiwa,h.ringkasan,h.detail,ou.display_name,h.pada FROM sdl_binfung_peta_proses_riwayat h
         LEFT JOIN sdl_users ou ON ou.id=h.oleh
        WHERE h.peta_id=$1::uuid AND ${hakBaca('$2', '$3')} ORDER BY h.id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
    respond(res, 200, {
      items: rows.map((h) => ({ peristiwa: h.peristiwa, ringkasan: h.ringkasan, detail: h.detail, oleh: h.display_name ?? '', pada: h.pada })),
      total, page, size,
    })
  }))

  /** P6: hapus = disembunyikan (soft); berkas dan semua versinya tetap tersimpan; tanpa pulihkan (K13). */
  router.post('/:id/hapus', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, ['alasan', 'version'])
    const version = versiBody(b.version)
    const alasan = teks(b.alasan, 0, 500, { multiline: true })
    await withTransaction(pool, async (c) => {
      await kunciPeta(c, id, { version })
      await c.query(
        `UPDATE sdl_binfung_peta_proses SET dihapus_at=now(),dihapus_by=$2,dihapus_alasan=$3,updated_by=$2,updated_at=now(),version=version+1
          WHERE id=$1::uuid AND dihapus_at IS NULL`, [id, req.actor, alasan])
      await riwayat(c, id, 'hapus', 'Peta proses bisnis dihapus', req.actor, alasan ? { alasan: { lama: null, baru: alasan } } : {})
      await audit(c, req.actor, 'hapus', id, { version: version + 1 })
    })
    respond(res, 200, { ok: true })
  }))

  return router
}

/**
 * R5H49b: Peta Proses Bisnis di BERANDA — baca-saja untuk SEMUA akun operasional BagRenmin (keputusan pemilik B1–B4).
 * Dipasang di /api/v1/beranda/peta-proses di belakang guard operasional. Bukan perluasan hak Subbagbinfung: predikat sendiri
 * (`hakBeranda`) DIULANG di WHERE setiap query — pengguna aktif, tanpa must_change_password, bukan Superadmin, dan memegang minimal
 * satu grant aktif (belum dicabut/kedaluwarsa, role aktif non-superadmin) di unit AKTIF yang ia ikuti (review R5H49b D1). Tidak
 * menuntut permission apa pun (keputusan B1: semua akun operasional; review D3 dicatat). Tanpa permission/migrasi baru.
 * Hanya peta AKTIF dan versi TERBARU; tanpa nama pengunggah, alasan hapus, riwayat, versi lama, atau kunci objek.
 *
 *   GET /?q=&page=&size=      GET /:id/berkas
 */
export const hakBeranda = (a) => `EXISTS(
  SELECT 1 FROM sdl_users u
    JOIN sdl_user_units uu ON uu.user_id=u.id
    JOIN sdl_access_grants g ON g.user_id=u.id AND g.unit_key=uu.unit_key
         AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>now())
    JOIN sdl_org_units ou ON ou.unit_key=g.unit_key AND ou.is_active
    JOIN sdl_roles r ON r.role_key=g.role_key AND r.is_active AND r.role_key<>'superadmin'
   WHERE u.id::text=${a} AND u.is_active AND NOT u.must_change_password
     AND NOT EXISTS(SELECT 1 FROM sdl_user_roles sr WHERE sr.user_id=u.id AND sr.role_key='superadmin'))`

export function createPetaProsesBerandaRouter({ pool, config, files: store = createFileStore(config) }) {
  const evidenceKey = config?.evidenceKey
  const handle = makeHandle({})
  const router = Router()
  // Gerbang awal (403 jelas); predikat yang sama tetap diulang di WHERE setiap query.
  router.use((req, res, next) => handle(async () => {
    if (!(await pool.query(`SELECT ${hakBeranda('$1')} AS ok`, [String(req.actor)])).rows[0].ok) throw new HttpError(403, 'access_denied')
    next()
  })(req, res))

  router.get('/', handle(async (req, res) => {
    cekQuery(req.query, ['q', 'page', 'size'])
    const { page, size } = halaman(req.query)
    const q = teks(req.query.q ?? '', 0, 100)
    const args = [String(req.actor)]
    const where = [hakBeranda('$1'), 'p.dihapus_at IS NULL']
    if (q !== '') { args.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`); where.push(`p.judul ILIKE $${args.length}`) }
    const w = where.join(' AND ')
    const total = (await pool.query(`SELECT count(*)::int AS n FROM sdl_binfung_peta_proses p WHERE ${w}`, args)).rows[0].n
    const rows = (await pool.query(
      `SELECT p.id::text,p.judul,p.updated_at,v.versi,v.filename,v.tipe,v.size_bytes FROM sdl_binfung_peta_proses p
         JOIN LATERAL (SELECT x.versi,x.filename,x.tipe,x.size_bytes FROM ${TABEL_VERSI} x WHERE x.peta_id=p.id ORDER BY x.versi DESC LIMIT 1) v ON TRUE
        WHERE ${w} ORDER BY p.updated_at DESC, p.id LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
    respond(res, 200, {
      items: rows.map((r) => ({ id: r.id, judul: r.judul, updatedAt: r.updated_at,
        berkas: { versi: r.versi, filename: r.filename, tipe: r.tipe, tipeLabel: LABEL_TIPE[r.tipe] ?? r.tipe, size: r.size_bytes } })),
      total, page, size, maksUkuran: MAKS_BERKAS,
    })
  }))

  /** Versi terbaru peta aktif. Hak + dihapus_at di WHERE SEBELUM object storage disentuh (tak ada baris = 404, tanpa audit). */
  router.get('/:id/berkas', handle(async (req, res) => {
    // Review R5H49b D2: Express melayani HEAD lewat GET — tanpa ini HEAD membuka/mendekripsi berkas dan menulis audit "diunduh".
    if (req.method === 'HEAD') { res.set('Allow', 'GET'); throw new HttpError(405, 'method_not_allowed') }
    const id = idParam(req.params.id)
    cekQuery(req.query, [])
    const r = await pool.query(
      `SELECT v.versi,v.filename,v.sha256,v.body,v.storage_key FROM ${TABEL_VERSI} v JOIN sdl_binfung_peta_proses p ON p.id=v.peta_id
        WHERE p.id=$1::uuid AND p.dihapus_at IS NULL AND ${hakBeranda('$2')} ORDER BY v.versi DESC LIMIT 1`, [id, String(req.actor)])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const row = r.rows[0]
    const plain = await bukaPdfDari(store, TABEL_VERSI, row, evidenceKey)
    pasangHeaderUnduh(res, row.filename)
    await withTransaction(pool, (c) => c.query(
      'INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
      [req.actor, `${SUBJEK}.beranda.download`, SUBJEK, id.toLowerCase(), { versi: row.versi }]))
    res.status(200).end(plain)
  }))

  return router
}
