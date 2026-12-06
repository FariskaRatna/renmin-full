import { withTransaction } from '../../db.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { respond } from '../subbagren/shared.js'
import { bacaPdf, bukaPdfDari, MAKS_LAMPIRAN, pasangHeaderUnduh, simpanLampiran } from '../subbagsumda/lampiran.js'
import { HttpError, body, idParam, teks } from './umum.js'
// Impor melingkar yang disengaja: binding di bawah hanya dipakai DI DALAM handler (saat request), tidak saat modul
// dievaluasi, jadi aman di ESM.
import { JENIS_TAHAPAN, MAKS_LAMPIRAN_TOTAL, MAKS_VERSI, P, audit, handle, kunciDok, kunciTahap, riwayat, segarkan } from './perkasatfung.js'

/**
 * R5H38 K12: lampiran PDF berversi per tahapan Perkasatfung. Dipasang ke router perkasatfung.js.
 *
 *   POST /:id/tahapan/:tahapId/lampiran                              multipart file (+catatan) -> lampiran baru, versi 1
 *   POST /:id/tahapan/:tahapId/lampiran/:lampId/versi                multipart file (+catatan) -> versi berikutnya
 *   GET  /:id/tahapan/:tahapId/lampiran/:lampId/versi                daftar versi (tanpa isi berkas)
 *   GET  /:id/tahapan/:tahapId/lampiran/:lampId/versi/:versi/berkas  unduh (`terbaru` atau 1..20)
 *   POST /:id/tahapan/:tahapId/lampiran/:lampId/tarik                lampiran ditarik (soft), semua versi tetap
 *
 * Versi lama TIDAK PERNAH ditimpa atau dihapus: kode ini hanya INSERT ke tabel versi.
 * R6C W2: objek disimpan SEBELUM transaksi (simpanLampiran) dan diambil SETELAH baris lolos query ber-rantai;
 * tidak ada I/O object storage di dalam transaksi. Hak diperiksa SEBELUM body dibaca (403 mendahului 413).
 */

const TABEL_VERSI = 'sdl_binfung_perkasatfung_lampiran_versi'
const FIELD_MULTIPART = ['catatan']

/** Field multipart selain `file`: hanya `catatan` (≤ 500). Kunci lain -> 400 (strict, T4). */
function catatanDari(fields) {
  for (const k of Object.keys(fields)) if (!FIELD_MULTIPART.includes(k)) throw new HttpError(400, 'invalid_body')
  return teks(fields.catatan ?? '', 0, 500, { multiline: true })
}

/** Pra-cek ringan di luar transaksi (menghindari membaca 5 MB sia-sia); diulang di bawah kunci. */
async function praCek(pool, id, tahapId, lampId = null) {
  const r = await pool.query(
    `SELECT p.status, t.ditarik_at AS tahap_ditarik,
            ${lampId ? '(SELECT l.ditarik_at FROM sdl_binfung_perkasatfung_lampiran l WHERE l.id=$3::uuid AND l.tahap_id=t.id)' : 'NULL'} AS lamp_ditarik,
            ${lampId ? 'EXISTS(SELECT 1 FROM sdl_binfung_perkasatfung_lampiran l WHERE l.id=$3::uuid AND l.tahap_id=t.id)' : 'TRUE'} AS lamp_ada
       FROM sdl_binfung_perkasatfung p JOIN sdl_binfung_perkasatfung_tahap t ON t.perkasatfung_id=p.id
      WHERE p.id=$1::uuid AND t.id=$2::uuid`, lampId ? [id, tahapId, lampId] : [id, tahapId])
  if (r.rowCount !== 1 || !r.rows[0].lamp_ada) throw new HttpError(404, 'not_found')
  const x = r.rows[0]
  if (x.status === 'sah') throw new HttpError(409, 'perkasatfung_sah')
  if (x.tahap_ditarik !== null || x.lamp_ditarik !== null) throw new HttpError(409, 'sudah_ditarik')
}

async function kunciLampiran(c, id, tahapId, lampId) {
  const r = await c.query(
    `SELECT l.id::text,l.ditarik_at FROM sdl_binfung_perkasatfung_lampiran l
       JOIN sdl_binfung_perkasatfung_tahap t ON t.id=l.tahap_id
      WHERE l.id=$1::uuid AND l.tahap_id=$2::uuid AND t.perkasatfung_id=$3::uuid FOR UPDATE OF l`, [lampId, tahapId, id])
  if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
  return r.rows[0]
}

export function pasangRuteLampiran(router, { pool, store, evidenceKey, need, needRead }) {
  router.post('/:id/tahapan/:tahapId/lampiran', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id); const tahapId = idParam(req.params.tahapId)
    await praCek(pool, id, tahapId)
    const { blob, filename, sealed, digest, fields } = await bacaPdf(req, evidenceKey)
    const catatan = catatanDari(fields)
    const hasil = await simpanLampiran(store, TABEL_VERSI, sealed, (s) => withTransaction(pool, async (c) => {
      await kunciDok(c, id)
      const t = await kunciTahap(c, id, tahapId)
      if (t.ditarik_at !== null) throw new HttpError(409, 'sudah_ditarik')
      const n = (await c.query(
        `SELECT count(*) FILTER (WHERE ditarik_at IS NULL)::int AS aktif, count(*)::int AS semua
           FROM sdl_binfung_perkasatfung_lampiran WHERE tahap_id=$1::uuid`, [tahapId])).rows[0]
      // Aktif ≤ 10 DAN total termasuk yang ditarik ≤ 30: lampiran tidak pernah dihapus (K11), jadi tanpa batas total
      // siklus unggah-tarik menumbuhkan disk tanpa batas (review R5H38 D1).
      if (n.aktif >= MAKS_LAMPIRAN || n.semua >= MAKS_LAMPIRAN_TOTAL) throw new HttpError(409, 'batas_lampiran')
      const lampId = (await c.query(
        'INSERT INTO sdl_binfung_perkasatfung_lampiran(tahap_id,created_by) VALUES($1::uuid,$2) RETURNING id::text', [tahapId, req.actor])).rows[0].id
      await c.query(
        `INSERT INTO ${TABEL_VERSI}(lampiran_id,versi,catatan,filename,size_bytes,sha256,body,storage_key,uploaded_by)
         VALUES($1::uuid,1,$2,$3,$4,$5,$6,$7,$8)`, [lampId, catatan, filename, blob.length, digest, s.body, s.storageKey, req.actor])
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'lamp_tambah', `Lampiran diunggah pada ${JENIS_TAHAPAN[t.jenis]} "${t.nama}": ${filename} (v1)`, req.actor,
        { tahapId, lampiranId: lampId })
      await audit(c, req.actor, 'lampiran.add', id, { versi: 1 })
      return { id: lampId, versi: 1, sha256: digest }
    }))
    respond(res, 201, hasil)
  }))

  /** K12: "Ganti berkas" = versi baru; versi lama tetap utuh dan tetap bisa diunduh. */
  router.post('/:id/tahapan/:tahapId/lampiran/:lampId/versi', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id); const tahapId = idParam(req.params.tahapId); const lampId = idParam(req.params.lampId)
    await praCek(pool, id, tahapId, lampId)
    const { blob, filename, sealed, digest, fields } = await bacaPdf(req, evidenceKey)
    const catatan = catatanDari(fields)
    const hasil = await simpanLampiran(store, TABEL_VERSI, sealed, (s) => withTransaction(pool, async (c) => {
      await kunciDok(c, id)
      const t = await kunciTahap(c, id, tahapId)
      if (t.ditarik_at !== null) throw new HttpError(409, 'sudah_ditarik')
      const l = await kunciLampiran(c, id, tahapId, lampId)
      if (l.ditarik_at !== null) throw new HttpError(409, 'sudah_ditarik')
      const maks = (await c.query(`SELECT coalesce(max(versi),0)::int AS m FROM ${TABEL_VERSI} WHERE lampiran_id=$1::uuid`, [lampId])).rows[0].m
      if (maks >= MAKS_VERSI) throw new HttpError(409, 'batas_versi')
      const versi = maks + 1
      await c.query(
        `INSERT INTO ${TABEL_VERSI}(lampiran_id,versi,catatan,filename,size_bytes,sha256,body,storage_key,uploaded_by)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9)`, [lampId, versi, catatan, filename, blob.length, digest, s.body, s.storageKey, req.actor])
      await segarkan(c, id, req.actor)
      await riwayat(c, id, 'lamp_versi', `Berkas diganti pada ${JENIS_TAHAPAN[t.jenis]} "${t.nama}": ${filename} (v${versi})`, req.actor,
        { tahapId, lampiranId: lampId })
      await audit(c, req.actor, 'versi.add', id, { versi })
      return { versi, sha256: digest }
    }))
    respond(res, 201, hasil)
  }))

  router.get('/:id/tahapan/:tahapId/lampiran/:lampId/versi', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id); const tahapId = idParam(req.params.tahapId); const lampId = idParam(req.params.lampId)
    const r = await pool.query(
      `SELECT v.versi,v.filename,v.size_bytes,v.sha256,v.catatan,v.uploaded_at,u.display_name AS uploaded_name
         FROM sdl_binfung_perkasatfung_lampiran_versi v
         JOIN sdl_binfung_perkasatfung_lampiran l ON l.id=v.lampiran_id
         JOIN sdl_binfung_perkasatfung_tahap t ON t.id=l.tahap_id
         LEFT JOIN sdl_users u ON u.id=v.uploaded_by
        WHERE l.id=$1::uuid AND l.tahap_id=$2::uuid AND t.perkasatfung_id=$3::uuid ORDER BY v.versi DESC`, [lampId, tahapId, id])
    if (r.rowCount === 0) throw new HttpError(404, 'not_found')
    respond(res, 200, {
      items: r.rows.map((v) => ({
        versi: v.versi, filename: v.filename, size: v.size_bytes, sha256: v.sha256, catatan: v.catatan,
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
        WHERE l.id=$1::uuid AND l.tahap_id=$2::uuid AND t.perkasatfung_id=$3::uuid ${terbaru ? '' : 'AND v.versi=$4'}
        ORDER BY v.versi DESC LIMIT 1`, terbaru ? [lampId, tahapId, id] : [lampId, tahapId, id, Number(raw)])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const row = r.rows[0]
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
      await riwayat(c, id, 'lamp_tarik', `Lampiran ditarik dari ${JENIS_TAHAPAN[t.jenis]} "${t.nama}"`, req.actor,
        { tahapId, lampiranId: lampId, detail: alasan ? { alasan: { lama: null, baru: alasan } } : {} })
      await audit(c, req.actor, 'lampiran.tarik', id)
    })
    respond(res, 200, { ok: true })
  }))
}
