import { createHash } from 'node:crypto'

import { sealEvidence } from '../../crypto/evidence.js'
import { withTransaction } from '../../db.js'
import { readSingleFile } from '../../http/multipart.js'
import { respond } from '../subbagren/shared.js'
import { bukaPdfDari, pasangHeaderUnduh, simpanLampiran } from '../subbagsumda/lampiran.js'
import { tipeBerkasDariIsi } from './berkas-aman.js'
import { HttpError, body, idParam, teks } from './umum.js'

/**
 * R5H41 K4: lampiran berversi Dokumen Hukum. Dipasang ke router dokumen-hukum.js; semua yang dibagi (hak, kunci
 * dokumen, riwayat, audit, batas) DISUNTIKKAN oleh pemanggil, jadi tidak ada impor melingkar.
 *
 *   POST /:id/lampiran                              multipart file (+catatan) -> lampiran baru, v1
 *   POST /:id/lampiran/:lampId/versi                multipart file (+catatan) -> versi berikutnya ("Ganti")
 *   GET  /:id/lampiran/:lampId/versi                daftar versi (tanpa isi berkas)
 *   GET  /:id/lampiran/:lampId/versi/:versi/berkas  unduh (`terbaru` atau 1..20)
 *   POST /:id/lampiran/:lampId/hapus                berkas dihapus (soft), semua versi tetap
 *
 * Tipe berkas diputus dari ISI (tipeBerkasDariIsi, satu sumber dengan Perkasatfung): hanya PDF dan DOCX. Unduhan
 * selalu attachment octet-stream + nosniff + CSP sandbox.
 *
 * Versi lama TIDAK PERNAH ditimpa atau dihapus: kode ini hanya INSERT ke tabel versi.
 * R6C W2: objek disimpan SEBELUM transaksi (simpanLampiran) dan diambil SETELAH baris lolos query ber-rantai dan
 * ber-hak (WHERE); tidak ada I/O object storage di dalam transaksi. Hak diperiksa SEBELUM body dibaca (403 mendahului
 * 413), lalu batas berkas/versi (409 mendahului 413).
 */

const TABEL_VERSI = 'sdl_binfung_dokumen_hukum_lampiran_versi'
const NAMA_BERKAS = /^[\p{L}\p{N} ._()\-,]{1,150}\.(pdf|docx)$/iu

export function pasangRuteLampiranDokumenHukum(router, d) {
  const { pool, store, evidenceKey, need, needRead, json, P, handle, kunciDok, segarkan, riwayat, audit, hakBaca, argHak, cekQuery } = d

  /** Satu berkas (≤ 10 MB) dari multipart `file`, diperiksa isinya dan disegel. Kunci tidak sah -> 503 (fail-closed). */
  async function bacaBerkas(req) {
    const up = await readSingleFile(req, { fieldName: 'file', maxBodyBytes: d.MAKS_BERKAS + 65536, maxFileBytes: d.MAKS_BERKAS, maxFiles: 2 })
    if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
    if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
    const blob = up.file.buffer
    const filename = up.file.filename.trim()
    const m = NAMA_BERKAS.exec(filename)
    if (!m || blob.length === 0) throw new HttpError(400, 'invalid_file_type')
    const tipe = await tipeBerkasDariIsi(blob, m[1].toLowerCase())
    if (tipe !== 'pdf' && tipe !== 'docx') throw new HttpError(400, 'invalid_file_type')
    // Field selain `file`: hanya `catatan` (strict).
    const fields = up.fields ?? {}
    for (const k of Object.keys(fields)) if (k !== 'catatan') throw new HttpError(400, 'invalid_body')
    const catatan = teks(fields.catatan ?? '', 0, 500, { multiline: true })
    let sealed
    try { sealed = sealEvidence(evidenceKey, blob) } catch { throw new HttpError(503, 'evidence_encryption_unavailable') }
    return { blob, filename, tipe, catatan, sealed, digest: createHash('sha256').update(blob).digest('hex') }
  }

  /** Pra-cek ringan di luar transaksi (menghindari membaca 10 MB sia-sia); diulang di bawah kunci. */
  async function praCek(id, lampId = null) {
    const r = await pool.query(
      `SELECT d.dihapus_at AS dok_dihapus,
              ${lampId ? '(SELECT l.dihapus_at FROM sdl_binfung_dokumen_hukum_lampiran l WHERE l.id=$2::uuid AND l.dokumen_id=d.id)' : 'NULL'} AS lamp_dihapus,
              ${lampId ? 'EXISTS(SELECT 1 FROM sdl_binfung_dokumen_hukum_lampiran l WHERE l.id=$2::uuid AND l.dokumen_id=d.id)' : 'TRUE'} AS lamp_ada,
              ${lampId
    ? `0 AS aktif, 0 AS semua,
              (SELECT COALESCE(max(v.versi),0) FROM ${TABEL_VERSI} v WHERE v.lampiran_id=$2::uuid)::int AS versi`
    : `(SELECT count(*) FROM sdl_binfung_dokumen_hukum_lampiran l WHERE l.dokumen_id=d.id AND l.dihapus_at IS NULL)::int AS aktif,
              (SELECT count(*) FROM sdl_binfung_dokumen_hukum_lampiran l WHERE l.dokumen_id=d.id)::int AS semua, 0 AS versi`}
         FROM sdl_binfung_dokumen_hukum d WHERE d.id=$1::uuid`, lampId ? [id, lampId] : [id])
    if (r.rowCount !== 1 || !r.rows[0].lamp_ada) throw new HttpError(404, 'not_found')
    const x = r.rows[0]
    if (x.dok_dihapus !== null || x.lamp_dihapus !== null) throw new HttpError(409, 'sudah_dihapus')
    if (!lampId && (x.aktif >= d.MAKS_LAMPIRAN_AKTIF || x.semua >= d.MAKS_LAMPIRAN_TOTAL)) throw new HttpError(409, 'batas_lampiran')
    if (lampId && x.versi >= d.MAKS_VERSI) throw new HttpError(409, 'batas_versi')
  }

  /** Kunci lampiran dengan rantai kepemilikan (lampiran ∈ dokumen). Dipanggil SESUDAH kunci dokumen. */
  async function kunciLampiran(c, id, lampId) {
    const r = await c.query(
      `SELECT l.id::text,l.dihapus_at,
              (SELECT v.filename FROM ${TABEL_VERSI} v WHERE v.lampiran_id=l.id ORDER BY v.versi DESC LIMIT 1) AS filename
         FROM sdl_binfung_dokumen_hukum_lampiran l WHERE l.id=$1::uuid AND l.dokumen_id=$2::uuid FOR UPDATE OF l`, [lampId, id])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    return r.rows[0]
  }

  router.post('/:id/lampiran', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    await praCek(id)
    const { blob, filename, tipe, catatan, sealed, digest } = await bacaBerkas(req)
    const hasil = await simpanLampiran(store, TABEL_VERSI, sealed, (s) => withTransaction(pool, async (c) => {
      await kunciDok(c, id)
      const n = (await c.query(
        `SELECT count(*) FILTER (WHERE dihapus_at IS NULL)::int AS aktif, count(*)::int AS semua
           FROM sdl_binfung_dokumen_hukum_lampiran WHERE dokumen_id=$1::uuid`, [id])).rows[0]
      // Aktif ≤ 10 DAN total termasuk yang dihapus ≤ 30: berkas tidak pernah dihapus fisik, jadi tanpa batas total
      // siklus unggah-hapus menumbuhkan disk tanpa batas (pola review R5H38 D1).
      if (n.aktif >= d.MAKS_LAMPIRAN_AKTIF || n.semua >= d.MAKS_LAMPIRAN_TOTAL) throw new HttpError(409, 'batas_lampiran')
      const lampId = (await c.query(
        'INSERT INTO sdl_binfung_dokumen_hukum_lampiran(dokumen_id,created_by) VALUES($1::uuid,$2) RETURNING id::text', [id, req.actor])).rows[0].id
      await c.query(
        `INSERT INTO ${TABEL_VERSI}(lampiran_id,versi,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
         VALUES($1::uuid,1,$2,$3,$4,$5,$6,$7,$8,$9)`, [lampId, catatan, filename, tipe, blob.length, digest, s.body, s.storageKey, req.actor])
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'lamp_tambah', `Berkas diunggah: ${filename} (v1)`, req.actor, { lampiranId: lampId })
      await audit(c, req.actor, 'lampiran.add', id, { versi: 1, tipe })
      return { id: lampId, versi: 1, tipe, sha256: digest }
    }))
    respond(res, 201, hasil)
  }))

  /** "Ganti" = versi baru; versi lama tetap utuh dan tetap bisa diunduh. */
  router.post('/:id/lampiran/:lampId/versi', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id); const lampId = idParam(req.params.lampId)
    await praCek(id, lampId)
    const { blob, filename, tipe, catatan, sealed, digest } = await bacaBerkas(req)
    const hasil = await simpanLampiran(store, TABEL_VERSI, sealed, (s) => withTransaction(pool, async (c) => {
      await kunciDok(c, id)
      const l = await kunciLampiran(c, id, lampId)
      if (l.dihapus_at !== null) throw new HttpError(409, 'sudah_dihapus')
      const maks = (await c.query(`SELECT coalesce(max(versi),0)::int AS m FROM ${TABEL_VERSI} WHERE lampiran_id=$1::uuid`, [lampId])).rows[0].m
      if (maks >= d.MAKS_VERSI) throw new HttpError(409, 'batas_versi')
      const versi = maks + 1
      await c.query(
        `INSERT INTO ${TABEL_VERSI}(lampiran_id,versi,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [lampId, versi, catatan, filename, tipe, blob.length, digest, s.body, s.storageKey, req.actor])
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'lamp_versi', `Berkas diganti: ${filename} (v${versi})`, req.actor, { lampiranId: lampId })
      await audit(c, req.actor, 'versi.add', id, { versi, tipe })
      return { versi, tipe, sha256: digest }
    }))
    respond(res, 201, hasil)
  }))

  router.get('/:id/lampiran/:lampId/versi', handle(async (req, res) => {
    await needRead(req)
    cekQuery(req.query, [])
    const id = idParam(req.params.id); const lampId = idParam(req.params.lampId)
    const r = await pool.query(
      `SELECT v.versi,v.filename,v.tipe,v.size_bytes,v.sha256,v.catatan,v.uploaded_at,u.display_name AS uploaded_name
         FROM ${TABEL_VERSI} v
         JOIN sdl_binfung_dokumen_hukum_lampiran l ON l.id=v.lampiran_id
         LEFT JOIN sdl_users u ON u.id=v.uploaded_by
        WHERE l.id=$1::uuid AND l.dokumen_id=$2::uuid AND ${hakBaca('$3', '$4')} ORDER BY v.versi DESC`, [lampId, id, ...argHak(req.actor)])
    if (r.rowCount === 0) throw new HttpError(404, 'not_found')
    respond(res, 200, {
      items: r.rows.map((v) => ({
        versi: v.versi, filename: v.filename, tipe: v.tipe, size: v.size_bytes, sha256: v.sha256, catatan: v.catatan,
        uploadedAt: v.uploaded_at, uploadedByName: v.uploaded_name ?? '',
      })),
    })
  }))

  /** Unduh satu versi. Baris dicari lewat rantai + hak di WHERE SEBELUM object storage disentuh (tak ada baris = 404). */
  router.get('/:id/lampiran/:lampId/versi/:versi/berkas', handle(async (req, res) => {
    await needRead(req)
    cekQuery(req.query, [])
    const id = idParam(req.params.id); const lampId = idParam(req.params.lampId)
    const raw = req.params.versi
    const terbaru = raw === 'terbaru'
    if (!terbaru && !/^([1-9]|1[0-9]|20)$/.test(raw)) throw new HttpError(404, 'not_found')
    const args = [lampId, id, ...argHak(req.actor)]
    if (!terbaru) args.push(Number(raw))
    const r = await pool.query(
      `SELECT v.versi,v.filename,v.sha256,v.body,v.storage_key
         FROM ${TABEL_VERSI} v
         JOIN sdl_binfung_dokumen_hukum_lampiran l ON l.id=v.lampiran_id
        WHERE l.id=$1::uuid AND l.dokumen_id=$2::uuid AND ${hakBaca('$3', '$4')} ${terbaru ? '' : 'AND v.versi=$5'}
        ORDER BY v.versi DESC LIMIT 1`, args)
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const row = r.rows[0]
    // Nama bukaPdfDari warisan Sumda: membuka segel + memeriksa sha256 untuk isi apa pun, bukan hanya PDF.
    const plain = await bukaPdfDari(store, TABEL_VERSI, row, evidenceKey)
    pasangHeaderUnduh(res, row.filename)
    await withTransaction(pool, (c) => audit(c, req.actor, 'berkas.download', id, { versi: row.versi }))
    res.status(200).end(plain)
  }))

  /** K6: berkas dihapus (soft); semua versinya tetap tersimpan dan bisa diunduh. */
  router.post('/:id/lampiran/:lampId/hapus', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id); const lampId = idParam(req.params.lampId)
    const b = body(req, ['alasan'])
    const alasan = teks(b.alasan, 0, 500, { multiline: true })
    await withTransaction(pool, async (c) => {
      await kunciDok(c, id)
      const l = await kunciLampiran(c, id, lampId)
      if (l.dihapus_at !== null) throw new HttpError(409, 'sudah_dihapus')
      await c.query(
        'UPDATE sdl_binfung_dokumen_hukum_lampiran SET dihapus_at=now(),dihapus_by=$2,dihapus_alasan=$3 WHERE id=$1::uuid', [lampId, req.actor, alasan])
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'lamp_hapus', `Berkas dihapus: ${l.filename ?? ''}`, req.actor,
        { lampiranId: lampId, detail: alasan ? { alasan: { lama: null, baru: alasan } } : {} })
      await audit(c, req.actor, 'lampiran.hapus', id, {})
    })
    respond(res, 200, { ok: true })
  }))
}
