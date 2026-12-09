import { createHash } from 'node:crypto'

import { sealEvidence } from '../../crypto/evidence.js'
import { withTransaction } from '../../db.js'
import { readSingleFile } from '../../http/multipart.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { respond } from '../subbagren/shared.js'
import { bukaPdfDari, pasangHeaderUnduh, simpanLampiran } from '../subbagsumda/lampiran.js'
import { tipeBerkasDariIsi } from './berkas-aman.js'
import { HttpError, body, idParam, permitPredikat, teks } from './umum.js'
// Impor melingkar yang disengaja: binding di bawah hanya dipakai DI DALAM handler (saat request), tidak saat modul
// dievaluasi, jadi aman di ESM.
import {
  JENIS_LAMPIRAN, JENIS_TAHAPAN, MAKS_BERKAS, MAKS_LAMPIRAN_AKTIF, MAKS_LAMPIRAN_TOTAL, MAKS_VERSI, TIPE_PER_JENIS,
  handle, kunciTahap, riwayat,
} from './perkasatfung.js'

/**
 * R5H38 K12 + K15–K20: lampiran berversi per tahapan Perkasatfung. Dipasang ke router perkasatfung.js.
 *
 *   POST /:id/tahapan/:tahapId/lampiran                              multipart file (+jenis, +catatan) -> lampiran baru, v1
 *   POST /:id/tahapan/:tahapId/lampiran/:lampId/versi                multipart file (+catatan) -> versi berikutnya
 *   GET  /:id/tahapan/:tahapId/lampiran/:lampId/versi                daftar versi (tanpa isi berkas)
 *   GET  /:id/tahapan/:tahapId/lampiran/:lampId/versi/:versi/berkas  unduh (`terbaru` atau 1..20)
 *   POST /:id/tahapan/:tahapId/lampiran/:lampId/tarik                lampiran ditarik (soft), semua versi tetap
 *
 * K15: lampiran Rapat Pembahasan wajib ber-`jenis` (sprin, undangan, materi, absen, foto, notulen, rujukan); lampiran
 * Penyusunan Naskah tanpa jenis ('umum'). Jenis melekat pada lampiran: versi baru tidak boleh mengubahnya.
 * K18: tipe berkas diputus dari ISI (magic bytes PDF/JPG/PNG; ZIP + berkas inti untuk DOCX/XLSX/PPTX; Office bermakro
 * ditolak), dicocokkan dengan ekstensi nama, lalu dibatasi daftar tipe milik jenisnya. Unduhan selalu attachment
 * octet-stream + nosniff + CSP sandbox, apa pun tipenya.
 *
 * Versi lama TIDAK PERNAH ditimpa atau dihapus: kode ini hanya INSERT ke tabel versi.
 * R5H45: dipasang per menu (`dok` = alatDokumen(M)). Setiap query yang memakai id dari URL ikut menyaring
 * `hierarki` menu dokumen induk; daftar versi dan unduh juga mengulang hak baca menu di WHERE (R5), sehingga berkas
 * dokumen jenis lain → 404 sebelum object storage disentuh dan sebelum audit unduh.
 * R6C W2: objek disimpan SEBELUM transaksi (simpanLampiran) dan diambil SETELAH baris lolos query ber-rantai;
 * tidak ada I/O object storage di dalam transaksi. Hak diperiksa SEBELUM body dibaca (403 mendahului 413).
 */

const TABEL_VERSI = 'sdl_binfung_perkasatfung_lampiran_versi'
const hakBaca = (a, b) => permitPredikat(a, `ANY(${b}::text[])`)
const NAMA_BERKAS = /^[\p{L}\p{N} ._()\-,]{1,150}\.(pdf|jpe?g|png|docx|xlsx|pptx)$/iu
/** Satu berkas (≤ 10 MB) dari multipart `file`, diperiksa isinya dan disegel. Kunci tidak sah -> 503 (fail-closed). */
async function bacaBerkas(req, evidenceKey) {
  // MAKS_BERKAS dibaca saat request (impor melingkar: tidak boleh dipakai di tingkat modul).
  const up = await readSingleFile(req, { fieldName: 'file', maxBodyBytes: MAKS_BERKAS + 65536, maxFileBytes: MAKS_BERKAS, maxFiles: 2 })
  if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
  if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
  const blob = up.file.buffer
  const filename = up.file.filename.trim()
  const m = NAMA_BERKAS.exec(filename)
  if (!m || blob.length === 0) throw new HttpError(400, 'invalid_file_type')
  const tipe = await tipeBerkasDariIsi(blob, m[1].toLowerCase())
  if (!tipe) throw new HttpError(400, 'invalid_file_type')
  let sealed
  try { sealed = sealEvidence(evidenceKey, blob) } catch { throw new HttpError(503, 'evidence_encryption_unavailable') }
  return { blob, filename, tipe, sealed, digest: createHash('sha256').update(blob).digest('hex'), fields: up.fields ?? {} }
}

/** Field multipart selain `file`. Kunci di luar `boleh` -> 400 (strict, T4). */
function fieldDari(fields, boleh) {
  for (const k of Object.keys(fields)) if (!boleh.includes(k)) throw new HttpError(400, 'invalid_body')
  return { catatan: teks(fields.catatan ?? '', 0, 500, { multiline: true }), jenis: fields.jenis }
}

/** K15/K19: jenis lampiran baru menurut jenis tahapan. Rapat wajib salah satu JENIS_LAMPIRAN; naskah tanpa jenis. */
function jenisLampiranBaru(jenisTahap, jenis) {
  if (jenisTahap === 'rapat') {
    if (typeof jenis !== 'string' || !Object.hasOwn(JENIS_LAMPIRAN, jenis)) throw new HttpError(400, 'jenis_lampiran_wajib')
    return jenis
  }
  if (jenis !== undefined) throw new HttpError(400, 'invalid_body')
  return 'umum'
}

/** K18: tipe berkas harus termasuk daftar milik jenis lampiran. */
function cekTipe(jenis, tipe) {
  if (!TIPE_PER_JENIS[jenis].includes(tipe)) throw new HttpError(400, 'tipe_tidak_sesuai_jenis')
}

const labelJenis = (jenis) => (jenis === 'umum' ? '' : ` ${JENIS_LAMPIRAN[jenis]}`)

/** Pra-cek ringan di luar transaksi (menghindari membaca 10 MB sia-sia); diulang di bawah kunci. */
async function praCek(pool, M, id, tahapId, lampId = null) {
  const r = await pool.query(
    `SELECT p.status, t.jenis AS tahap_jenis, t.ditarik_at AS tahap_ditarik,
            ${lampId ? '(SELECT l.ditarik_at FROM sdl_binfung_perkasatfung_lampiran l WHERE l.id=$3::uuid AND l.tahap_id=t.id)' : 'NULL'} AS lamp_ditarik,
            ${lampId ? '(SELECT l.jenis FROM sdl_binfung_perkasatfung_lampiran l WHERE l.id=$3::uuid AND l.tahap_id=t.id)' : 'NULL'} AS lamp_jenis,
            ${lampId ? 'EXISTS(SELECT 1 FROM sdl_binfung_perkasatfung_lampiran l WHERE l.id=$3::uuid AND l.tahap_id=t.id)' : 'TRUE'} AS lamp_ada,
            ${lampId
    ? `0 AS aktif, 0 AS semua,
            (SELECT COALESCE(max(v.versi),0) FROM sdl_binfung_perkasatfung_lampiran_versi v WHERE v.lampiran_id=$3::uuid)::int AS versi`
    : `(SELECT count(*) FROM sdl_binfung_perkasatfung_lampiran l WHERE l.tahap_id=t.id AND l.ditarik_at IS NULL)::int AS aktif,
            (SELECT count(*) FROM sdl_binfung_perkasatfung_lampiran l WHERE l.tahap_id=t.id)::int AS semua, 0 AS versi`}
       FROM sdl_binfung_perkasatfung p JOIN sdl_binfung_perkasatfung_tahap t ON t.perkasatfung_id=p.id
      WHERE p.id=$1::uuid AND t.id=$2::uuid AND p.hierarki=${lampId ? '$4' : '$3'}`,
    lampId ? [id, tahapId, lampId, M.hierarki] : [id, tahapId, M.hierarki])
  if (r.rowCount !== 1 || !r.rows[0].lamp_ada) throw new HttpError(404, 'not_found')
  const x = r.rows[0]
  if (x.status === 'sah') throw new HttpError(409, 'perkasatfung_sah')
  if (x.tahap_ditarik !== null || x.lamp_ditarik !== null) throw new HttpError(409, 'sudah_ditarik')
  // Review K15–K20 S3: batas ditolak sebelum body dibaca dan objek disimpan (diulang di bawah kunci).
  if (!lampId && (x.aktif >= MAKS_LAMPIRAN_AKTIF || x.semua >= MAKS_LAMPIRAN_TOTAL)) throw new HttpError(409, 'batas_lampiran')
  if (lampId && x.versi >= MAKS_VERSI) throw new HttpError(409, 'batas_versi')
  return x
}

async function kunciLampiran(c, id, tahapId, lampId) {
  const r = await c.query(
    `SELECT l.id::text,l.jenis,l.ditarik_at FROM sdl_binfung_perkasatfung_lampiran l
       JOIN sdl_binfung_perkasatfung_tahap t ON t.id=l.tahap_id
      WHERE l.id=$1::uuid AND l.tahap_id=$2::uuid AND t.perkasatfung_id=$3::uuid FOR UPDATE OF l`, [lampId, tahapId, id])
  if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
  return r.rows[0]
}

export function pasangRuteLampiran(router, { pool, store, evidenceKey, need, needRead, dok }) {
  const { M, audit, kunciDok, segarkan } = dok
  const P = M.P
  router.post('/:id/tahapan/:tahapId/lampiran', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id); const tahapId = idParam(req.params.tahapId)
    const pra = await praCek(pool, M, id, tahapId)
    const { blob, filename, tipe, sealed, digest, fields } = await bacaBerkas(req, evidenceKey)
    const f = fieldDari(fields, ['catatan', 'jenis'])
    // Jenis dan tipe ditolak SEBELUM objek disimpan; diulang di bawah kunci.
    cekTipe(jenisLampiranBaru(pra.tahap_jenis, f.jenis), tipe)
    const hasil = await simpanLampiran(store, TABEL_VERSI, sealed, (s) => withTransaction(pool, async (c) => {
      await kunciDok(c, id)
      const t = await kunciTahap(c, id, tahapId)
      if (t.ditarik_at !== null) throw new HttpError(409, 'sudah_ditarik')
      // Jenis tahapan tidak bisa diubah (PATCH menolak `jenis`), jadi nilai di bawah kunci ini final.
      const jenis = jenisLampiranBaru(t.jenis, f.jenis)
      cekTipe(jenis, tipe)
      const n = (await c.query(
        `SELECT count(*) FILTER (WHERE ditarik_at IS NULL)::int AS aktif, count(*)::int AS semua
           FROM sdl_binfung_perkasatfung_lampiran WHERE tahap_id=$1::uuid`, [tahapId])).rows[0]
      // Aktif ≤ 50 DAN total termasuk yang ditarik ≤ 100 (K20): lampiran tidak pernah dihapus (K11), jadi tanpa
      // batas total siklus unggah-tarik menumbuhkan disk tanpa batas (review R5H38 D1).
      if (n.aktif >= MAKS_LAMPIRAN_AKTIF || n.semua >= MAKS_LAMPIRAN_TOTAL) throw new HttpError(409, 'batas_lampiran')
      const lampId = (await c.query(
        'INSERT INTO sdl_binfung_perkasatfung_lampiran(tahap_id,jenis,created_by) VALUES($1::uuid,$2,$3) RETURNING id::text',
        [tahapId, jenis, req.actor])).rows[0].id
      await c.query(
        `INSERT INTO ${TABEL_VERSI}(lampiran_id,versi,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
         VALUES($1::uuid,1,$2,$3,$4,$5,$6,$7,$8,$9)`, [lampId, f.catatan, filename, tipe, blob.length, digest, s.body, s.storageKey, req.actor])
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'lamp_tambah', `Lampiran${labelJenis(jenis)} diunggah pada ${JENIS_TAHAPAN[t.jenis]} "${t.nama}": ${filename} (v1)`,
        req.actor, { tahapId, lampiranId: lampId })
      await audit(c, req.actor, 'lampiran.add', id, { versi: 1, jenis })
      return { id: lampId, jenis, versi: 1, tipe, sha256: digest }
    }))
    respond(res, 201, hasil)
  }))

  /** K12: "Ganti berkas" = versi baru; versi lama tetap utuh dan tetap bisa diunduh. Jenis lampiran tetap (K15). */
  router.post('/:id/tahapan/:tahapId/lampiran/:lampId/versi', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id); const tahapId = idParam(req.params.tahapId); const lampId = idParam(req.params.lampId)
    const pra = await praCek(pool, M, id, tahapId, lampId)
    const { blob, filename, tipe, sealed, digest, fields } = await bacaBerkas(req, evidenceKey)
    const f = fieldDari(fields, ['catatan'])
    cekTipe(pra.lamp_jenis, tipe)
    const hasil = await simpanLampiran(store, TABEL_VERSI, sealed, (s) => withTransaction(pool, async (c) => {
      await kunciDok(c, id)
      const t = await kunciTahap(c, id, tahapId)
      if (t.ditarik_at !== null) throw new HttpError(409, 'sudah_ditarik')
      const l = await kunciLampiran(c, id, tahapId, lampId)
      if (l.ditarik_at !== null) throw new HttpError(409, 'sudah_ditarik')
      cekTipe(l.jenis, tipe)
      const maks = (await c.query(`SELECT coalesce(max(versi),0)::int AS m FROM ${TABEL_VERSI} WHERE lampiran_id=$1::uuid`, [lampId])).rows[0].m
      if (maks >= MAKS_VERSI) throw new HttpError(409, 'batas_versi')
      const versi = maks + 1
      await c.query(
        `INSERT INTO ${TABEL_VERSI}(lampiran_id,versi,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [lampId, versi, f.catatan, filename, tipe, blob.length, digest, s.body, s.storageKey, req.actor])
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'lamp_versi', `Berkas${labelJenis(l.jenis)} diganti pada ${JENIS_TAHAPAN[t.jenis]} "${t.nama}": ${filename} (v${versi})`,
        req.actor, { tahapId, lampiranId: lampId })
      await audit(c, req.actor, 'versi.add', id, { versi, jenis: l.jenis })
      return { versi, tipe, sha256: digest }
    }))
    respond(res, 201, hasil)
  }))

  router.get('/:id/tahapan/:tahapId/lampiran/:lampId/versi', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id); const tahapId = idParam(req.params.tahapId); const lampId = idParam(req.params.lampId)
    const r = await pool.query(
      `SELECT v.versi,v.filename,v.tipe,v.size_bytes,v.sha256,v.catatan,v.uploaded_at,u.display_name AS uploaded_name
         FROM sdl_binfung_perkasatfung_lampiran_versi v
         JOIN sdl_binfung_perkasatfung_lampiran l ON l.id=v.lampiran_id
         JOIN sdl_binfung_perkasatfung_tahap t ON t.id=l.tahap_id
         JOIN sdl_binfung_perkasatfung p ON p.id=t.perkasatfung_id AND p.hierarki=$4
         LEFT JOIN sdl_users u ON u.id=v.uploaded_by
        WHERE l.id=$1::uuid AND l.tahap_id=$2::uuid AND t.perkasatfung_id=$3::uuid AND ${hakBaca('$5', '$6')}
        ORDER BY v.versi DESC`, [lampId, tahapId, id, M.hierarki, ...M.argHak(req.actor)])
    if (r.rowCount === 0) throw new HttpError(404, 'not_found')
    respond(res, 200, {
      items: r.rows.map((v) => ({
        versi: v.versi, filename: v.filename, tipe: v.tipe, size: v.size_bytes, sha256: v.sha256, catatan: v.catatan,
        uploadedAt: v.uploaded_at, uploadedByName: v.uploaded_name ?? '',
      })),
    })
  }))

  /** Unduh satu versi. Baris dicari lewat rantai lengkap SEBELUM object storage disentuh (tak ada baris = 404). */
  router.get('/:id/tahapan/:tahapId/lampiran/:lampId/versi/:versi/berkas', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id); const tahapId = idParam(req.params.tahapId); const lampId = idParam(req.params.lampId)
    const raw = req.params.versi
    const terbaru = raw === 'terbaru'
    if (!terbaru && !/^([1-9]|1[0-9]|20)$/.test(raw)) throw new HttpError(404, 'not_found')
    const r = await pool.query(
      `SELECT v.versi,v.filename,v.sha256,v.body,v.storage_key
         FROM sdl_binfung_perkasatfung_lampiran_versi v
         JOIN sdl_binfung_perkasatfung_lampiran l ON l.id=v.lampiran_id
         JOIN sdl_binfung_perkasatfung_tahap t ON t.id=l.tahap_id
         JOIN sdl_binfung_perkasatfung p ON p.id=t.perkasatfung_id AND p.hierarki=$4
        WHERE l.id=$1::uuid AND l.tahap_id=$2::uuid AND t.perkasatfung_id=$3::uuid AND ${hakBaca('$5', '$6')}
              ${terbaru ? '' : 'AND v.versi=$7'}
        ORDER BY v.versi DESC LIMIT 1`, [lampId, tahapId, id, M.hierarki, ...M.argHak(req.actor), ...(terbaru ? [] : [Number(raw)])])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const row = r.rows[0]
    // Nama bukaPdfDari warisan Sumda: membuka segel + memeriksa sha256 untuk isi apa pun, bukan hanya PDF.
    const plain = await bukaPdfDari(store, TABEL_VERSI, row, evidenceKey)
    pasangHeaderUnduh(res, row.filename)
    await withTransaction(pool, (c) => audit(c, req.actor, 'berkas.download', id, { versi: row.versi }))
    res.status(200).end(plain)
  }))

  /** K11: lampiran ditarik (soft); semua versinya tetap tersimpan dan bisa diunduh. */
  router.post('/:id/tahapan/:tahapId/lampiran/:lampId/tarik', rawBody(BODY_LIMITS.SUMDA), handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id); const tahapId = idParam(req.params.tahapId); const lampId = idParam(req.params.lampId)
    const b = body(req, ['alasan'])
    const alasan = teks(b.alasan, 0, 500, { multiline: true })
    await withTransaction(pool, async (c) => {
      await kunciDok(c, id)
      const t = await kunciTahap(c, id, tahapId)
      const l = await kunciLampiran(c, id, tahapId, lampId)
      if (l.ditarik_at !== null || t.ditarik_at !== null) throw new HttpError(409, 'sudah_ditarik')
      await c.query(
        `UPDATE sdl_binfung_perkasatfung_lampiran SET ditarik_at=now(),ditarik_by=$2,ditarik_alasan=$3 WHERE id=$1::uuid`, [lampId, req.actor, alasan])
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'lamp_tarik', `Lampiran${labelJenis(l.jenis)} ditarik dari ${JENIS_TAHAPAN[t.jenis]} "${t.nama}"`, req.actor,
        { tahapId, lampiranId: lampId, detail: alasan ? { alasan: { lama: null, baru: alasan } } : {} })
      await audit(c, req.actor, 'lampiran.tarik', id, { jenis: l.jenis })
    })
    respond(res, 200, { ok: true })
  }))
}
