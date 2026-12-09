import { createHash } from 'node:crypto'

import { sealEvidence } from '../../crypto/evidence.js'
import { withTransaction } from '../../db.js'
import { readSingleFile } from '../../http/multipart.js'
import { respond } from '../subbagren/shared.js'
import { bukaPdfDari, pasangHeaderUnduh, simpanLampiran } from '../subbagsumda/lampiran.js'
import { tipeBerkasDariIsi } from './berkas-aman.js'
import {
  MAKS_BERKAS, MAKS_BERKAS_AKTIF, MAKS_BERKAS_TOTAL, MAKS_VERSI, TIPE, argHak, hakBaca,
} from './spip.js'
import { HttpError, body, idParam, teks } from './umum.js'

/**
 * R5H47 S8: berkas data dukung SPIP berversi, dipasang ke router spip.js. Hak, kunci kegiatan, riwayat, dan audit
 * DISUNTIKKAN oleh pemanggil. Kerangka sama dengan peraturan-lampiran.js (R5H41), tidak diperumum karena tipe dan nama
 * kolom berbeda (rencana R5H47 §5).
 *
 *   POST /kegiatan/:id/berkas                           multipart file (+catatan) -> berkas baru, v1
 *   POST /kegiatan/:id/berkas/:bid/versi                multipart file (+catatan) -> versi berikutnya ("Ganti")
 *   GET  /kegiatan/:id/berkas/:bid/versi                daftar versi (tanpa isi berkas)
 *   GET  /kegiatan/:id/berkas/:bid/versi/:n/berkas      unduh (`terbaru` atau 1..20)
 *   POST /kegiatan/:id/berkas/:bid/tarik                berkas ditarik (soft), semua versi tetap
 *
 * Tipe berkas diputus dari ISI (tipeBerkasDariIsi: Office bermakro, PDF terenkripsi/berbahaya ditolak), dicocokkan
 * dengan ekstensi: pdf, jpg, png, docx, xlsx, pptx. Unduhan selalu attachment octet-stream + nosniff + CSP sandbox.
 *
 * Versi lama TIDAK PERNAH ditimpa atau dihapus: kode ini hanya INSERT ke tabel versi.
 * R6C W2: objek disimpan SEBELUM transaksi (simpanLampiran) dan diambil SETELAH baris lolos query ber-rantai dan
 * ber-hak (WHERE); tidak ada I/O object storage di dalam transaksi. Hak diperiksa SEBELUM body dibaca (403 mendahului
 * 413), lalu batas berkas/versi (409 mendahului 413).
 */

const TABEL_VERSI = 'sdl_binfung_spip_berkas_versi'
const NAMA_BERKAS = /^[\p{L}\p{N} ._()\-,]{1,150}\.(pdf|jpe?g|png|docx|xlsx|pptx)$/iu

export function pasangRuteBerkasSpip(router, d) {
  const { pool, store, evidenceKey, need, needRead, json, P, handle, kunciKegiatan, segarkan, riwayat, audit, cekQuery } = d

  /** Satu berkas (≤ 10 MB) dari multipart `file`, diperiksa isinya dan disegel. Kunci tidak sah -> 503 (fail-closed). */
  async function bacaBerkas(req) {
    const up = await readSingleFile(req, { fieldName: 'file', maxBodyBytes: MAKS_BERKAS + 65536, maxFileBytes: MAKS_BERKAS, maxFiles: 2 })
    if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
    if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
    const blob = up.file.buffer
    const filename = up.file.filename.trim()
    const m = NAMA_BERKAS.exec(filename)
    if (!m || blob.length === 0) throw new HttpError(400, 'invalid_file_type')
    const tipe = await tipeBerkasDariIsi(blob, m[1].toLowerCase())
    if (!TIPE.includes(tipe)) throw new HttpError(400, 'invalid_file_type')
    // Field selain `file`: hanya `catatan` (strict).
    const fields = up.fields ?? {}
    for (const k of Object.keys(fields)) if (k !== 'catatan') throw new HttpError(400, 'invalid_body')
    const catatan = teks(fields.catatan ?? '', 0, 500, { multiline: true })
    let sealed
    try { sealed = sealEvidence(evidenceKey, blob) } catch { throw new HttpError(503, 'evidence_encryption_unavailable') }
    return { blob, filename, tipe, catatan, sealed, digest: createHash('sha256').update(blob).digest('hex') }
  }

  /** Pra-cek ringan di luar transaksi (menghindari membaca 10 MB sia-sia); diulang di bawah kunci. */
  async function praCek(id, bid = null) {
    const r = await pool.query(
      `SELECT k.ditarik_at AS keg_ditarik,
              ${bid ? '(SELECT f.ditarik_at FROM sdl_binfung_spip_berkas f WHERE f.id=$2::uuid AND f.kegiatan_id=k.id)' : 'NULL'} AS berkas_ditarik,
              ${bid ? 'EXISTS(SELECT 1 FROM sdl_binfung_spip_berkas f WHERE f.id=$2::uuid AND f.kegiatan_id=k.id)' : 'TRUE'} AS berkas_ada,
              ${bid
    ? `0 AS aktif, 0 AS semua,
              (SELECT COALESCE(max(v.versi),0) FROM ${TABEL_VERSI} v WHERE v.berkas_id=$2::uuid)::int AS versi`
    : `(SELECT count(*) FROM sdl_binfung_spip_berkas f WHERE f.kegiatan_id=k.id AND f.ditarik_at IS NULL)::int AS aktif,
              (SELECT count(*) FROM sdl_binfung_spip_berkas f WHERE f.kegiatan_id=k.id)::int AS semua, 0 AS versi`}
         FROM sdl_binfung_spip_kegiatan k WHERE k.id=$1::uuid`, bid ? [id, bid] : [id])
    if (r.rowCount !== 1 || !r.rows[0].berkas_ada) throw new HttpError(404, 'not_found')
    const x = r.rows[0]
    if (x.keg_ditarik !== null || x.berkas_ditarik !== null) throw new HttpError(409, 'sudah_ditarik')
    if (!bid && (x.aktif >= MAKS_BERKAS_AKTIF || x.semua >= MAKS_BERKAS_TOTAL)) throw new HttpError(409, 'batas_berkas')
    if (bid && x.versi >= MAKS_VERSI) throw new HttpError(409, 'batas_versi')
  }

  /** Kunci berkas dengan rantai kepemilikan (berkas ∈ kegiatan). Dipanggil SESUDAH kunci kegiatan. */
  async function kunciBerkas(c, id, bid) {
    const r = await c.query(
      `SELECT f.id::text,f.ditarik_at,
              (SELECT v.filename FROM ${TABEL_VERSI} v WHERE v.berkas_id=f.id ORDER BY v.versi DESC LIMIT 1) AS filename
         FROM sdl_binfung_spip_berkas f WHERE f.id=$1::uuid AND f.kegiatan_id=$2::uuid FOR UPDATE OF f`, [bid, id])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    return r.rows[0]
  }

  router.post('/kegiatan/:id/berkas', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    await praCek(id)
    const { blob, filename, tipe, catatan, sealed, digest } = await bacaBerkas(req)
    const hasil = await simpanLampiran(store, TABEL_VERSI, sealed, (s) => withTransaction(pool, async (c) => {
      await kunciKegiatan(c, id)
      const n = (await c.query(
        `SELECT count(*) FILTER (WHERE ditarik_at IS NULL)::int AS aktif, count(*)::int AS semua
           FROM sdl_binfung_spip_berkas WHERE kegiatan_id=$1::uuid`, [id])).rows[0]
      // Aktif ≤ 20 DAN total termasuk yang ditarik ≤ 60: berkas tidak pernah dihapus fisik (D2).
      if (n.aktif >= MAKS_BERKAS_AKTIF || n.semua >= MAKS_BERKAS_TOTAL) throw new HttpError(409, 'batas_berkas')
      const bid = (await c.query(
        'INSERT INTO sdl_binfung_spip_berkas(kegiatan_id,created_by) VALUES($1::uuid,$2) RETURNING id::text', [id, req.actor])).rows[0].id
      await c.query(
        `INSERT INTO ${TABEL_VERSI}(berkas_id,versi,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
         VALUES($1::uuid,1,$2,$3,$4,$5,$6,$7,$8,$9)`, [bid, catatan, filename, tipe, blob.length, digest, s.body, s.storageKey, req.actor])
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'berkas_tambah', `Berkas diunggah: ${filename} (v1)`, req.actor, { berkasId: bid })
      await audit(c, req.actor, 'berkas.add', id, { versi: 1, tipe, berkas: bid })
      return { id: bid, versi: 1, tipe, sha256: digest }
    }))
    respond(res, 201, hasil)
  }))

  /** "Ganti" = versi baru; versi lama tetap utuh dan tetap bisa diunduh. */
  router.post('/kegiatan/:id/berkas/:bid/versi', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id); const bid = idParam(req.params.bid)
    await praCek(id, bid)
    const { blob, filename, tipe, catatan, sealed, digest } = await bacaBerkas(req)
    const hasil = await simpanLampiran(store, TABEL_VERSI, sealed, (s) => withTransaction(pool, async (c) => {
      await kunciKegiatan(c, id)
      const f = await kunciBerkas(c, id, bid)
      if (f.ditarik_at !== null) throw new HttpError(409, 'sudah_ditarik')
      const maks = (await c.query(`SELECT coalesce(max(versi),0)::int AS m FROM ${TABEL_VERSI} WHERE berkas_id=$1::uuid`, [bid])).rows[0].m
      if (maks >= MAKS_VERSI) throw new HttpError(409, 'batas_versi')
      const versi = maks + 1
      await c.query(
        `INSERT INTO ${TABEL_VERSI}(berkas_id,versi,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [bid, versi, catatan, filename, tipe, blob.length, digest, s.body, s.storageKey, req.actor])
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'berkas_versi', `Berkas diganti: ${filename} (v${versi})`, req.actor, { berkasId: bid })
      await audit(c, req.actor, 'versi.add', id, { versi, tipe, berkas: bid.toLowerCase() })
      return { versi, tipe, sha256: digest }
    }))
    respond(res, 201, hasil)
  }))

  router.get('/kegiatan/:id/berkas/:bid/versi', handle(async (req, res) => {
    await needRead(req)
    cekQuery(req.query, [])
    const id = idParam(req.params.id); const bid = idParam(req.params.bid)
    const r = await pool.query(
      `SELECT v.versi,v.filename,v.tipe,v.size_bytes,v.sha256,v.catatan,v.uploaded_at,u.display_name AS uploaded_name
         FROM ${TABEL_VERSI} v
         JOIN sdl_binfung_spip_berkas f ON f.id=v.berkas_id
         LEFT JOIN sdl_users u ON u.id=v.uploaded_by
        WHERE f.id=$1::uuid AND f.kegiatan_id=$2::uuid AND ${hakBaca('$3', '$4')} ORDER BY v.versi DESC`, [bid, id, ...argHak(req.actor)])
    if (r.rowCount === 0) throw new HttpError(404, 'not_found')
    respond(res, 200, {
      items: r.rows.map((v) => ({
        versi: v.versi, filename: v.filename, tipe: v.tipe, size: v.size_bytes, sha256: v.sha256, catatan: v.catatan,
        uploadedAt: v.uploaded_at, uploadedByName: v.uploaded_name ?? '',
      })),
    })
  }))

  /** Unduh satu versi. Baris dicari lewat rantai + hak di WHERE SEBELUM object storage disentuh (tak ada baris = 404). */
  router.get('/kegiatan/:id/berkas/:bid/versi/:versi/berkas', handle(async (req, res) => {
    await needRead(req)
    cekQuery(req.query, [])
    const id = idParam(req.params.id); const bid = idParam(req.params.bid)
    const raw = req.params.versi
    const terbaru = raw === 'terbaru'
    if (!terbaru && !/^([1-9]|1[0-9]|20)$/.test(raw)) throw new HttpError(404, 'not_found')
    const args = [bid, id, ...argHak(req.actor)]
    if (!terbaru) args.push(Number(raw))
    const r = await pool.query(
      `SELECT v.versi,v.filename,v.sha256,v.body,v.storage_key
         FROM ${TABEL_VERSI} v
         JOIN sdl_binfung_spip_berkas f ON f.id=v.berkas_id
        WHERE f.id=$1::uuid AND f.kegiatan_id=$2::uuid AND ${hakBaca('$3', '$4')} ${terbaru ? '' : 'AND v.versi=$5'}
        ORDER BY v.versi DESC LIMIT 1`, args)
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const row = r.rows[0]
    // Nama bukaPdfDari warisan Sumda: membuka segel + memeriksa sha256 untuk isi apa pun, bukan hanya PDF.
    const plain = await bukaPdfDari(store, TABEL_VERSI, row, evidenceKey)
    pasangHeaderUnduh(res, row.filename)
    await withTransaction(pool, (c) => audit(c, req.actor, 'berkas.download', id, { versi: row.versi, berkas: bid.toLowerCase() }))
    res.status(200).end(plain)
  }))

  /** Berkas ditarik (soft); semua versinya tetap tersimpan dan bisa diunduh. */
  router.post('/kegiatan/:id/berkas/:bid/tarik', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id); const bid = idParam(req.params.bid)
    const b = body(req, ['alasan'])
    const alasan = teks(b.alasan, 0, 500, { multiline: true })
    await withTransaction(pool, async (c) => {
      await kunciKegiatan(c, id)
      const f = await kunciBerkas(c, id, bid)
      if (f.ditarik_at !== null) throw new HttpError(409, 'sudah_ditarik')
      await c.query(
        'UPDATE sdl_binfung_spip_berkas SET ditarik_at=now(),ditarik_by=$2,ditarik_alasan=$3 WHERE id=$1::uuid', [bid, req.actor, alasan])
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'berkas_tarik', `Berkas dihapus: ${f.filename ?? ''}`, req.actor,
        { berkasId: bid, detail: alasan ? { alasan: { lama: null, baru: alasan } } : {} })
      await audit(c, req.actor, 'berkas.tarik', id, { berkas: bid.toLowerCase() })
    })
    respond(res, 200, { ok: true })
  }))
}
