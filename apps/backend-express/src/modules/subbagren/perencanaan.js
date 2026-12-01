import { createHash } from 'node:crypto'

import { Router } from 'express'

import { openEvidence, sealEvidence } from '../../crypto/evidence.js'
import { createFileStore, fileErrorResponse } from '../../storage/files.js'
import { withTransaction } from '../../db.js'
import { contentDisposition, detectFileType, readSingleFile } from '../../http/multipart.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { buildXlsx } from '../../http/xlsx.js'
import { HttpError, PERMIT_SQL, audit, body, handle, id, text, version } from './progar.js'
import { parseDateOnly, parseGoInt, respond } from './shared.js'
import { JENIS_LABEL, JENIS_TAHAP, PEKERJAAN, TANPA_SAH, bisaSumber, cleanIsian, cleanPeriode, katalog, slotOf } from './tahap-katalog.js'
import { tahapNonaktif, tolakNonaktif } from './master-tahap.js'
import { zipNames } from './myinterest-xlsx.js'
import { MAX_BUTIR_REVISI, REVISI_JENIS, RINGKASAN_JENIS, cekTotalRpd, cleanRpd, hitungRingkasan, lockPosAktif, rpdMap, terapkanRevisi, verifiedSum } from './dalgar.js'

/**
 * R5H13: Dokumen Perencanaan + Monitoring Kinerja & LKIP (migrasi 051).
 * EXPRESS SAJA. Hak akses memakai permission yang sama dengan Program Anggaran:
 *   subbagren.progar.read     baca semuanya, unduh berkas dan Excel LKIP
 *   subbagren.progar.manage   unggah dokumen, kelola indikator, isi capaian
 *   subbagren.dokumen.sahkan  sahkan/tolak dokumen yang diunggah ORANG LAIN
 *
 * Dokumen:
 *   GET    /dokumen?tahun=             daftar + info berkas + status revisi; tahun=semua -> semua tahun
 *   POST   /dokumen                    {tahun,jenis,judul,nomor,tanggal,programId,kegiatanId,keterangan,penggantiDari}
 *   PUT    /dokumen/:id                sama tanpa tahun/penggantiDari, + version (draft)
 *   POST   /dokumen/:id/berkas         multipart `file` PDF <= 20 MB (draft)
 *   GET    /dokumen/:id/berkas         unduh
 *   POST   /dokumen/:id/review         {keputusan:"disahkan"|"ditolak",catatan,version}
 * Tahap Pekerjaan (R5H16, migrasi 053):
 *   GET    /tahap-katalog                          jenis -> daftar pekerjaan, field & slot berkas;
 *          R5H25: + `nonaktif: {jenis:[tahap]}` dari Master Data Superadmin (master-tahap.js)
 *   POST   /dokumen/:id/tahap                      {pekerjaan,isian}; R5H25: tahap nonaktif -> 409 tahap_nonaktif
 *   PUT    /dokumen/:id/tahap/:tid                 {isian,version}
 *   DELETE /dokumen/:id/tahap/:tid
 *   POST   /dokumen/:id/tahap/:tid/lampiran/:slot  multipart `file` PDF <= 20 MB, MENAMBAH (maks 10 per slot; migrasi 055)
 *   GET    /dokumen/:id/tahap/:tid/lampiran/:lid   unduh satu lampiran
 *          Slot berjenis 'office' menerima PDF/.xlsx/.docx (tanpa impor), mis. hasil unduhan myinterest LRA.
 *   DELETE /dokumen/:id/tahap/:tid/lampiran/:lid   hapus satu lampiran (selama tahap masih terbuka)
 *   R5H22 (migrasi 065): POST/PUT tahap menerima `sumber: {jenis:"disposisi"|"surat_masuk", id} | null` untuk
 *          tahap "menerima surat/undangan" -- HANYA tautan (PDF tidak disalin). Disposisi harus berinduk surat
 *          masuk dan salah satu penerimanya anggota Subbagren; Surat Masuk harus sudah dikirim ke Subbagren.
 *   POST   /dokumen/:id/lampiran            multipart `file` PDF/.xlsx/.docx <= 20 MB: lampiran DOKUMEN di luar
 *          tahap (migrasi 063; maks 30). GET/DELETE /dokumen/:id/lampiran/:lid. Ubah hanya selama
 *          dokumen belum final (draft, atau sah belum final & belum digantikan); terkunci setelah Final.
 *   POST   /dokumen/:id/tahap/:tid/cek             {keputusan:"diterima"|"dikembalikan",catatan,version} (Kasubbagren; migrasi 056)
 *   Setiap tahap diperiksa Kasubbagren sebelum operator bisa menambah tahap berikutnya.
 *   Tahap dokumen PROGAR langsung berlaku: tidak ada antrean cek, tidak mengunci hapus,
 *   tidak menghalangi Final/Selesai, dan /cek menolaknya (409 tahap_tanpa_cek).
 *   Tahap DITERIMA tetap bisa diubah/ditambah lampirannya selama dokumen belum final;
 *   setiap perubahan mengembalikannya ke MENUNGGU dicek (keputusan 2026-11-17).
 *   Yang dikunci: menghapus tahap yang sudah diterima, dan menghapus PDF bertanda tangan
 *   terakhir dari dokumen yang sudah sah (pdf_sah_wajib_ada).
 *   PUT    /dokumen/:id/anggaran                   {anggaran:"digit"|"",catatan,version} estimasi (migrasi 057);
 *          boleh selama belum final/selesai dan belum digantikan revisi.
 *   Jenis RKKS/pagu (TANPA_SAH) tidak disahkan: /final dari draft = SELESAI (min. 1 tahap).
 * DALGAR tersambung ke anggaran (R5H19, migrasi 060):
 *   PUT    /dokumen/:id/anggaran juga menerima {hibah:true|false} (pos dana hibah).
 *   GET    /dokumen/:id/ringkasan        LRA/Penggunaan Anggaran/EKA PN/Hibah: realisasi per pos;
 *          dihitung langsung selama Dalam proses, potret tetap setelah Selesai.
 *   GET    /dokumen/:id/revisi-item      butir Revisi POK (anggaran baru) / Revisi RPD (12 bulan)
 *   PUT    /dokumen/:id/revisi-item      {items:[{dokumenId,anggaran|rpd}],version} ganti seluruh daftar (belum Selesai)
 *   Revisi diterapkan ke pos saat ditandai Selesai; revisi yang sudah diterapkan tidak bisa dibuka kembali.
 *   PUT    /dokumen/:id/dipa             {dipaId:""|uuid,version} Revisi RPD -> dokumen DIPA/Revisi DIPA setahun (migrasi 061).
 *          Revisi RPD Selesai hanya bila tahap "DIPA baru terbit" diterima dengan PDF DIPA dan DIPA sudah ditautkan.
 *   DALGAR: tandai Selesai hanya bila semua tahap diterima. Dokumen berjenis tahap disahkan
 *   dengan PDF bertanda tangan dari tahap pengesahan (slot dokumen_sah) sebagai PDF utama.
 *   Tahap boleh diubah selama dokumen DRAFT, atau SAH tetapi belum FINAL dan
 *   belum digantikan revisi. Setiap perubahan menaikkan version dokumen supaya
 *   pengesahan atas keadaan lama ditolak.
 * Final (migrasi 054):
 *   POST   /dokumen/:id/final                     {final:true|false,version}
 *   Sah != final: dokumen sah tetap di "Dokumen Perancangan" sampai ditandai
 *   final (hanya dokumen sah yang belum digantikan). final:false mengembalikannya.
 * Kinerja:
 *   GET    /kinerja?tahun=             kegiatan + indikator + capaian TW I-IV + pagu/realisasi
 *   POST   /kinerja/indikator          {kegiatanId,nama,satuan,target:[tw1,tw2,tw3,tw4]}
 *   PUT    /kinerja/indikator/:id      {nama,satuan,target,version}
 *   DELETE /kinerja/indikator/:id      hanya bila belum ada capaian
 *   PUT    /kinerja/indikator/:id/capaian/:tw   {nilai,catatan}
 *   GET    /kinerja/lkip.xlsx?tahun=   rekap LKIP (Excel)
 *
 * Target dan capaian KUMULATIF s.d. akhir triwulan; TW IV = setahun. Angka
 * dikirim sebagai string desimal ("12.5"), dua angka di belakang koma.
 */

// JENIS_LABEL dipindah ke tahap-katalog.js (R5H25: dipakai juga Master Data Superadmin).
const JENIS = Object.keys(JENIS_LABEL)
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DEC_RE = /^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$/
const MAX_DOC = 20 << 20
const MAX_LAMPIRAN_PER_SLOT = 10
const MAX_LAMPIRAN_DOKUMEN = 30
const SAFE_LAMPIRAN_NAME = /^[\p{L}\p{N} ._()\-,]{1,150}\.(pdf|xlsx|docx)$/iu
const SAFE_PDF_NAME = /^[\p{L}\p{N} ._()\-,]{1,150}\.pdf$/iu

function tahunParam(req) {
  const raw = String(req.query.tahun ?? '')
  const t = raw === '' ? new Date().getFullYear() : parseGoInt(raw)
  if (t === undefined || t < 2000 || t > 2100) throw new HttpError(400, 'invalid_year')
  return t
}
/** Daftar dokumen: `tahun=semua` memuat semua tahun (null); selain itu seperti tahunParam. */
function tahunOrSemua(req) {
  return String(req.query.tahun ?? '') === 'semua' ? null : tahunParam(req)
}
function dec(v) {
  if (typeof v !== 'string' || !DEC_RE.test(v)) throw new HttpError(400, 'invalid_input')
  return v
}
function optUuid(v) {
  if (v === undefined || v === null || v === '') return null
  if (typeof v !== 'string' || !UUID_RE.test(v)) throw new HttpError(400, 'invalid_input')
  return v
}
function optDate(v) {
  if (v === undefined || v === null || v === '') return null
  if (typeof v !== 'string' || !parseDateOnly(v)) throw new HttpError(400, 'invalid_input')
  return v
}

export function createPerencanaanRouter({ pool, config, files: store = createFileStore(config) }) {
  const evidenceKey = config?.evidenceKey

  // ---- R6C: lapisan penyimpanan (K8/K12). Galat dipetakan ke HttpError modul ini. ----
  const petakan = (error) => {
    const mapped = fileErrorResponse(error, 'evidence_integrity_failure')
    return mapped ? new HttpError(mapped.status, mapped.code) : error
  }
  /** Isi tersegel (kolom body atau objek); dipanggil SETELAH baris lolos penyaringan SQL (K15). */
  const isiTersegel = async (table, row) => {
    try { return await store.ambil(table, row.storage_key, row.body) } catch (error) { throw petakan(error) }
  }
  /**
   * R6C review W2: isi di RustFS diambil SEBELUM transaksi (null bila isinya di kolom lama), supaya I/O object
   * storage tidak menahan koneksi pool dan kunci baris. Dipanggil setelah need() (hak sudah diperiksa).
   */
  const praAmbil = async (table, sql, params) => {
    const key = (await pool.query(sql, params)).rows[0]?.storage_key
    return key ? { storage_key: key, data: await isiTersegel(table, { storage_key: key, body: null }) } : null
  }
  /** W2: di dalam transaksi pakai hasil praAmbil tanpa I/O; isi yang berganti di sela itu -> 409 version_conflict. */
  const isiDariPra = (pra, row) => {
    if (!row.storage_key) return row.body
    if (pra?.storage_key === row.storage_key) return pra.data
    throw new HttpError(409, 'version_conflict')
  }
  /** Simpan amplop SDL1 SEBELUM transaksi; objek dibatalkan bila transaksi melempar (semua non-sukses = HttpError). */
  async function denganBatal(table, sealed, fn) {
    let s
    try { s = await store.simpan(table, sealed) } catch (error) { throw petakan(error) }
    try {
      return await fn(s)
    } catch (error) {
      await s.batalkan(error)
      throw error
    }
  }
  const router = Router()
  const json = rawBody(BODY_LIMITS.USULAN)
  // Butir Revisi RPD: hingga 40 pos x 12 bulan.
  const jsonBesar = rawBody(BODY_LIMITS.UNIT_WORK)
  const can = async (actor, p) => (await pool.query(PERMIT_SQL, [actor, p])).rows[0].ok === true
  const need = async (req, p) => { if (!(await can(req.actor, p))) throw new HttpError(403, 'access_denied') }

  router.get('/capabilities', handle(async (req, res) => {
    const [read, manage, sahkan] = await Promise.all([
      can(req.actor, 'subbagren.progar.read'), can(req.actor, 'subbagren.progar.manage'), can(req.actor, 'subbagren.dokumen.sahkan'),
    ])
    respond(res, 200, { canRead: read, canManage: manage, canSahkan: sahkan })
  }))

  router.get('/tahap-katalog', handle(async (req, res) => {
    await need(req, 'subbagren.progar.read')
    respond(res, 200, katalog(await tahapNonaktif(pool)))
  }))

  // ================= Dokumen Perencanaan =================
  router.get('/dokumen', handle(async (req, res) => {
    await need(req, 'subbagren.progar.read')
    const tahun = tahunOrSemua(req)
    const rows = (await pool.query(
      `SELECT d.id::text,d.tahun,d.jenis,d.judul,d.nomor,d.tanggal::text,d.keterangan,d.status,d.version,d.periode,
              d.pengganti_dari::text,d.created_by::text,cu.display_name AS created_name,d.created_at,
              ru.display_name AS reviewed_name,d.reviewed_at,d.review_note,
              p.id::text AS program_id,p.kode AS program_kode,k.id::text AS kegiatan_id,k.kode AS kegiatan_kode,k.nama AS kegiatan_nama,
              b.filename,b.size_bytes,d.final_at,fu.display_name AS final_name,
              d.anggaran::text AS anggaran,d.anggaran_note,d.anggaran_at,au.display_name AS anggaran_name,d.hibah,d.dipa_id::text AS dipa_id,
              EXISTS(SELECT 1 FROM sdl_ren_dokumen x WHERE x.pengganti_dari=d.id AND x.status='disahkan') AS digantikan
         FROM sdl_ren_dokumen d
         JOIN sdl_users cu ON cu.id=d.created_by
         LEFT JOIN sdl_users ru ON ru.id=d.reviewed_by
         LEFT JOIN sdl_users fu ON fu.id=d.final_by
         LEFT JOIN sdl_users au ON au.id=d.anggaran_by
         LEFT JOIN sdl_ren_program p ON p.id=d.program_id
         LEFT JOIN sdl_ren_kegiatan k ON k.id=d.kegiatan_id
         LEFT JOIN sdl_ren_dokumen_berkas b ON b.dokumen_id=d.id
        WHERE ($1::int IS NULL OR d.tahun=$1::int) ORDER BY d.jenis,d.tahun DESC,d.created_at DESC`, [tahun])).rows
    const tahapRows = (await pool.query(
      `SELECT t.id::text,t.dokumen_id::text,t.pekerjaan,t.isian,t.version,t.created_at,u.display_name AS updated_name,t.updated_at,
              t.created_by::text,t.updated_by::text,t.cek_status,t.cek_note,t.cek_at,ck.display_name AS cek_name,
              t.sumber_jenis,t.sumber_id::text AS sumber_id,
              CASE t.sumber_jenis
                WHEN 'surat_masuk' THEN (SELECT concat_ws(' · ',NULLIF(sa.nomor,''),sa.perihal) FROM sdl_surat_antar sa WHERE sa.id=t.sumber_id)
                WHEN 'disposisi' THEN (SELECT concat_ws(' · ',NULLIF(ld.sheet->>'letterNumber',''),COALESCE(NULLIF(ld.sheet->>'subject',''),ld.title)) FROM sdl_leadership_directives ld WHERE ld.id=t.sumber_id)
              END AS sumber_label,
              COALESCE((SELECT jsonb_agg(jsonb_build_object('id',b.id::text,'slot',b.slot,'filename',b.filename,'size',b.size_bytes) ORDER BY b.slot,b.uploaded_at,b.id)
                          FROM sdl_ren_dokumen_tahap_lampiran b WHERE b.tahap_id=t.id),'[]'::jsonb) AS berkas
         FROM sdl_ren_dokumen_tahap t JOIN sdl_ren_dokumen d ON d.id=t.dokumen_id AND ($1::int IS NULL OR d.tahun=$1::int)
         JOIN sdl_users u ON u.id=t.updated_by
         LEFT JOIN sdl_users ck ON ck.id=t.cek_by
        ORDER BY t.created_at,t.id`, [tahun])).rows
    const lampRows = (await pool.query(
      `SELECT l.id::text,l.dokumen_id::text,l.jenis,l.filename,l.size_bytes,l.uploaded_at,u.display_name AS uploaded_name
         FROM sdl_ren_dokumen_lampiran l JOIN sdl_ren_dokumen d ON d.id=l.dokumen_id AND ($1::int IS NULL OR d.tahun=$1::int)
         JOIN sdl_users u ON u.id=l.uploaded_by
        ORDER BY l.uploaded_at,l.id`, [tahun])).rows
    const lampBy = new Map()
    for (const l of lampRows) {
      if (!lampBy.has(l.dokumen_id)) lampBy.set(l.dokumen_id, [])
      lampBy.get(l.dokumen_id).push({ id: l.id, jenis: l.jenis, filename: l.filename, size: l.size_bytes, uploadedAt: l.uploaded_at, uploadedByName: l.uploaded_name })
    }
    const tahapBy = new Map()
    for (const t of tahapRows) {
      if (!tahapBy.has(t.dokumen_id)) tahapBy.set(t.dokumen_id, [])
      tahapBy.get(t.dokumen_id).push({
        id: t.id, pekerjaan: t.pekerjaan, pekerjaanLabel: PEKERJAAN[t.pekerjaan]?.label ?? t.pekerjaan, isian: t.isian,
        version: t.version, createdAt: t.created_at, updatedAt: t.updated_at, updatedByName: t.updated_name, berkas: t.berkas,
        createdBy: t.created_by, updatedBy: t.updated_by, cekStatus: t.cek_status, cekNote: t.cek_note, cekAt: t.cek_at ?? null, cekByName: t.cek_name ?? null,
        sumber: t.sumber_jenis ? { jenis: t.sumber_jenis, id: t.sumber_id, label: t.sumber_label ?? '(sumber tidak ditemukan)' } : null,
      })
    }
    respond(res, 200, {
      tahun,
      items: rows.map((r) => ({
        id: r.id, tahun: r.tahun, jenis: r.jenis, jenisLabel: JENIS_LABEL[r.jenis], periode: r.periode, judul: r.judul, nomor: r.nomor,
        tanggal: r.tanggal, keterangan: r.keterangan, status: r.status, version: r.version, penggantiDari: r.pengganti_dari,
        digantikan: r.digantikan, createdBy: r.created_by, createdByName: r.created_name, createdAt: r.created_at,
        reviewedByName: r.reviewed_name ?? null, reviewedAt: r.reviewed_at ?? null, reviewNote: r.review_note,
        program: r.program_id ? { id: r.program_id, kode: r.program_kode } : null,
        kegiatan: r.kegiatan_id ? { id: r.kegiatan_id, kode: r.kegiatan_kode, nama: r.kegiatan_nama } : null,
        berkas: r.filename ? { filename: r.filename, size: r.size_bytes } : null,
        tahap: tahapBy.get(r.id) ?? [],
        lampiran: lampBy.get(r.id) ?? [],
        final: r.final_at !== null && r.final_at !== undefined, finalAt: r.final_at ?? null, finalByName: r.final_name ?? null,
        anggaran: r.anggaran ?? null, anggaranNote: r.anggaran_note ?? '', anggaranAt: r.anggaran_at ?? null, anggaranByName: r.anggaran_name ?? null, hibah: r.hibah, dipaId: r.dipa_id ?? null,
      })),
    })
  }))

  /** Program/kegiatan opsional harus ada dan setahun dengan dokumennya. */
  async function checkLinks(c, tahun, programId, kegiatanId) {
    if (programId) {
      const p = await c.query('SELECT tahun FROM sdl_ren_program WHERE id=$1::uuid AND deleted_at IS NULL', [programId])
      if (p.rowCount !== 1 || p.rows[0].tahun !== tahun) throw new HttpError(400, 'invalid_link')
    }
    if (kegiatanId) {
      const k = await c.query(
        `SELECT pr.tahun,k.program_id::text FROM sdl_ren_kegiatan k JOIN sdl_ren_program pr ON pr.id=k.program_id
          WHERE k.id=$1::uuid AND k.deleted_at IS NULL AND pr.deleted_at IS NULL`, [kegiatanId])
      if (k.rowCount !== 1 || k.rows[0].tahun !== tahun || (programId && k.rows[0].program_id !== programId)) throw new HttpError(400, 'invalid_link')
    }
  }
  function dokInput(v) {
    if (!JENIS.includes(v.jenis)) throw new HttpError(400, 'invalid_input')
    const periode = cleanPeriode(v.jenis, v.periode)
    if (periode === null) throw new HttpError(400, 'periode_tidak_sesuai')
    return {
      jenis: v.jenis, periode, judul: text(v.judul, 3, 240), nomor: text(v.nomor, 0, 120), tanggal: optDate(v.tanggal),
      programId: optUuid(v.programId), kegiatanId: optUuid(v.kegiatanId), keterangan: text(v.keterangan, 0, 1000),
    }
  }

  router.post('/dokumen', json, handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const v = body(req, ['tahun', 'jenis', 'periode', 'judul', 'nomor', 'tanggal', 'programId', 'kegiatanId', 'keterangan', 'penggantiDari'])
    if (!Number.isSafeInteger(v.tahun) || v.tahun < 2000 || v.tahun > 2100) throw new HttpError(400, 'invalid_input')
    const d = dokInput(v)
    const pengganti = optUuid(v.penggantiDari)
    const row = await withTransaction(pool, async (c) => {
      await checkLinks(c, v.tahun, d.programId, d.kegiatanId)
      if (pengganti) {
        const o = await c.query('SELECT tahun,jenis,status FROM sdl_ren_dokumen WHERE id=$1::uuid FOR SHARE', [pengganti])
        if (o.rowCount !== 1) throw new HttpError(404, 'not_found')
        if (o.rows[0].status !== 'disahkan') throw new HttpError(409, 'revisi_hanya_dari_dokumen_sah')
        if (o.rows[0].tahun !== v.tahun || o.rows[0].jenis !== d.jenis) throw new HttpError(400, 'invalid_link')
      }
      let r
      try {
        r = (await c.query(
          `INSERT INTO sdl_ren_dokumen(tahun,jenis,judul,nomor,tanggal,program_id,kegiatan_id,keterangan,pengganti_dari,created_by,periode)
           VALUES($1,$2,$3,$4,$5::date,$6::uuid,$7::uuid,$8,$9::uuid,$10,$11) RETURNING id::text`,
          [v.tahun, d.jenis, d.judul, d.nomor, d.tanggal, d.programId, d.kegiatanId, d.keterangan, pengganti, req.actor, d.periode])).rows[0]
      } catch (error) {
        if (error?.code === '23505') throw new HttpError(409, 'revisi_sudah_ada')
        throw error
      }
      await audit(c, req.actor, 'dokumen.create', 'dokumen', r.id)
      return r
    })
    respond(res, 201, { id: row.id })
  }))

  router.put('/dokumen/:id', json, handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const did = id(req.params.id)
    const v = body(req, ['jenis', 'periode', 'judul', 'nomor', 'tanggal', 'programId', 'kegiatanId', 'keterangan', 'version'])
    const d = dokInput(v); const ver = version(v.version)
    await withTransaction(pool, async (c) => {
      const cur = await c.query('SELECT status,version,tahun,jenis,pengganti_dari,final_at FROM sdl_ren_dokumen WHERE id=$1::uuid FOR UPDATE', [did])
      if (cur.rowCount !== 1) throw new HttpError(404, 'not_found')
      const o = cur.rows[0]
      if (o.status !== 'draft') throw new HttpError(409, 'dokumen_not_draft')
      if (o.final_at !== null) throw new HttpError(409, 'dokumen_terkunci')
      // Jenis tanpa pengesahan tidak bisa ditukar dengan jenis yang disahkan (dan sebaliknya)
      // setelah dibuat: alur penyelesaiannya berbeda.
      if (TANPA_SAH.has(d.jenis) !== TANPA_SAH.has(o.jenis)) throw new HttpError(409, 'jenis_beda_alur')
      if (o.version !== ver) throw new HttpError(409, 'version_conflict')
      // Revisi harus tetap berjenis sama dengan dokumen yang digantikannya.
      if (o.pengganti_dari && d.jenis !== o.jenis) throw new HttpError(400, 'invalid_link')
      // Tahap yang sudah dicatat mengikuti daftar pekerjaan jenisnya.
      if (d.jenis !== o.jenis && (await c.query('SELECT 1 FROM sdl_ren_dokumen_tahap WHERE dokumen_id=$1::uuid LIMIT 1', [did])).rowCount) {
        throw new HttpError(409, 'jenis_terkunci_tahap')
      }
      await checkLinks(c, o.tahun, d.programId, d.kegiatanId)
      await c.query(
        `UPDATE sdl_ren_dokumen SET jenis=$2,judul=$3,nomor=$4,tanggal=$5::date,program_id=$6::uuid,kegiatan_id=$7::uuid,
                keterangan=$8,periode=$9,version=version+1,updated_at=now() WHERE id=$1::uuid`,
        [did, d.jenis, d.judul, d.nomor, d.tanggal, d.programId, d.kegiatanId, d.keterangan, d.periode])
      await audit(c, req.actor, 'dokumen.update', 'dokumen', did)
    })
    respond(res, 200, { ok: true })
  }))

  // Estimasi anggaran (keputusan 2026-11-17): satu angka rupiah bulat + catatan.
  // Boleh diubah selama dokumen belum final/selesai dan belum digantikan revisi.
  router.put('/dokumen/:id/anggaran', json, handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const did = id(req.params.id)
    const v = body(req, ['anggaran', 'catatan', 'version', 'hibah'])
    if (v.hibah !== undefined && typeof v.hibah !== 'boolean') throw new HttpError(400, 'invalid_input')
    if (typeof v.anggaran !== 'string' || !/^(|0|[1-9][0-9]{0,15})$/.test(v.anggaran)) throw new HttpError(400, 'invalid_input')
    const nilai = v.anggaran === '' ? null : v.anggaran
    const catatan = text(v.catatan, 0, 500)
    const ver = version(v.version)
    await withTransaction(pool, async (c) => {
      const r = await c.query(
        `SELECT d.version,d.final_at,EXISTS(SELECT 1 FROM sdl_ren_dokumen x WHERE x.pengganti_dari=d.id AND x.status='disahkan') AS digantikan
           FROM sdl_ren_dokumen d WHERE d.id=$1::uuid FOR UPDATE`, [did])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      const o = r.rows[0]
      if (o.version !== ver) throw new HttpError(409, 'version_conflict')
      if (o.final_at !== null || o.digantikan) throw new HttpError(409, 'dokumen_terkunci')
      // R5H18: anggaran adalah pos realisasi; tidak boleh turun di bawah yang sudah terverifikasi.
      const terpakai = BigInt((await c.query(
        `SELECT COALESCE(sum(jumlah),0)::text AS s FROM sdl_ren_realisasi_dok WHERE dokumen_id=$1::uuid AND status='terverifikasi'`, [did])).rows[0].s)
      if (terpakai > 0n && (nilai === null || BigInt(nilai) < terpakai)) throw new HttpError(409, 'anggaran_di_bawah_realisasi')
      await c.query(
        `UPDATE sdl_ren_dokumen SET anggaran=$2::bigint,anggaran_note=$3,anggaran_by=$4,anggaran_at=now(),
                hibah=COALESCE($5::boolean,hibah),version=version+1,updated_at=now()
          WHERE id=$1::uuid`, [did, nilai, nilai === null ? '' : catatan, req.actor, v.hibah ?? null])
      await audit(c, req.actor, 'dokumen.anggaran.update', 'dokumen', did)
    })
    respond(res, 200, { ok: true })
  }))

  /** Satu PDF (<= 20 MB) dari multipart `file`, sudah diperiksa dan disegel. */
  async function readPdf(req) {
    const up = await readSingleFile(req, { fieldName: 'file', maxBodyBytes: MAX_DOC + 65536, maxFileBytes: MAX_DOC, maxFiles: 2 })
    if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
    if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
    const blob = up.file.buffer
    const filename = up.file.filename.trim()
    const tail = blob.subarray(Math.max(0, blob.length - 2048))
    const isPdf = SAFE_PDF_NAME.test(filename) && blob.length > 0 && detectFileType(blob) === 'application/pdf' &&
      blob.subarray(0, 5).toString('latin1') === '%PDF-' && tail.includes('%%EOF')
    if (!isPdf) throw new HttpError(400, 'invalid_file_type')
    let sealed
    try { sealed = sealEvidence(evidenceKey, blob) } catch { throw new HttpError(503, 'evidence_encryption_unavailable') }
    return { blob, filename, sealed, digest: createHash('sha256').update(blob).digest('hex') }
  }

  router.post('/dokumen/:id/berkas', handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const did = id(req.params.id)
    const cur = await pool.query('SELECT status FROM sdl_ren_dokumen WHERE id=$1::uuid', [did])
    if (cur.rowCount !== 1) throw new HttpError(404, 'not_found')
    if (cur.rows[0].status !== 'draft') throw new HttpError(409, 'dokumen_not_draft')
    const { blob, filename, sealed, digest } = await readPdf(req)
    await denganBatal('sdl_ren_dokumen_berkas', sealed, (s) => withTransaction(pool, async (c) => {
      const lock = await c.query('SELECT status,final_at FROM sdl_ren_dokumen WHERE id=$1::uuid FOR UPDATE', [did])
      if (lock.rows[0]?.status !== 'draft') throw new HttpError(409, 'dokumen_not_draft')
      if (lock.rows[0].final_at !== null) throw new HttpError(409, 'dokumen_terkunci')
      await c.query(
        `INSERT INTO sdl_ren_dokumen_berkas(dokumen_id,filename,size_bytes,sha256,body,uploaded_by,storage_key) VALUES($1::uuid,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (dokumen_id) DO UPDATE SET filename=EXCLUDED.filename,size_bytes=EXCLUDED.size_bytes,
           sha256=EXCLUDED.sha256,body=EXCLUDED.body,storage_key=EXCLUDED.storage_key,uploaded_by=EXCLUDED.uploaded_by,uploaded_at=now()`,
        [did, filename, blob.length, digest, s.body, req.actor, s.storageKey])
      // Versi naik supaya pengesahan atas berkas lama ditolak (version_conflict).
      await c.query('UPDATE sdl_ren_dokumen SET version=version+1,updated_at=now() WHERE id=$1::uuid', [did])
      await audit(c, req.actor, 'dokumen.berkas.upload', 'dokumen', did)
    }))
    respond(res, 201, { ok: true, sha256: digest })
  }))

  /** `pra` (dari praAmbil) diberikan saat dipanggil DI DALAM transaksi: tidak ada I/O object storage (W2). */
  async function openBerkas(runner, did, pra) {
    const r = await runner.query('SELECT filename,sha256,body,storage_key FROM sdl_ren_dokumen_berkas WHERE dokumen_id=$1::uuid', [did])
    if (r.rowCount !== 1) return null
    let plain
    const tersegel = pra === undefined ? await isiTersegel('sdl_ren_dokumen_berkas', r.rows[0]) : isiDariPra(pra, r.rows[0])
    try { plain = openEvidence(evidenceKey, tersegel) } catch { throw new HttpError(503, 'evidence_integrity_failure') }
    if (createHash('sha256').update(plain).digest('hex') !== r.rows[0].sha256) throw new HttpError(503, 'evidence_integrity_failure')
    return { filename: r.rows[0].filename, plain }
  }

  /**
   * Dokumen berjenis tahap: PDF utama = lampiran "Dokumen yang sudah
   * ditandatangani" (slot dokumen_sah) pada tahap pengesahan (keputusan 2026-11-17).
   */
  async function signedFromTahap(c, did, jenis) {
    if (!JENIS_TAHAP[jenis]) return false
    const r = await c.query(
      `SELECT 1 FROM sdl_ren_dokumen_tahap_lampiran l JOIN sdl_ren_dokumen_tahap t ON t.id=l.tahap_id
        WHERE t.dokumen_id=$1::uuid AND l.slot='dokumen_sah' LIMIT 1`, [did])
    return r.rowCount > 0
  }

  /** Dokumen sah berjenis tahap harus tetap punya PDF bertanda tangan setelah penghapusan. */
  async function keepSignedPdf(c, did) {
    const d = (await c.query('SELECT status,jenis FROM sdl_ren_dokumen WHERE id=$1::uuid', [did])).rows[0]
    if (d.status !== 'disahkan' || !JENIS_TAHAP[d.jenis]) return
    if ((await c.query('SELECT 1 FROM sdl_ren_dokumen_berkas WHERE dokumen_id=$1::uuid', [did])).rowCount) return
    if (await signedFromTahap(c, did, d.jenis)) return
    throw new HttpError(409, 'pdf_sah_wajib_ada')
  }

  router.get('/dokumen/:id/berkas', handle(async (req, res) => {
    await need(req, 'subbagren.progar.read')
    const did = id(req.params.id)
    const f = await openBerkas(pool, did)
    if (!f) throw new HttpError(404, 'not_found')
    await withTransaction(pool, (c) => audit(c, req.actor, 'dokumen.berkas.download', 'dokumen', did))
    res.set('Content-Type', 'application/octet-stream')
    res.set('Content-Disposition', contentDisposition('attachment', f.filename))
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Content-Security-Policy', 'sandbox')
    res.set('Cache-Control', 'no-store')
    res.status(200).end(f.plain)
  }))

  router.post('/dokumen/:id/review', json, handle(async (req, res) => {
    await need(req, 'subbagren.dokumen.sahkan')
    const did = id(req.params.id)
    const v = body(req, ['keputusan', 'catatan', 'version'])
    if (v.keputusan !== 'disahkan' && v.keputusan !== 'ditolak') throw new HttpError(400, 'invalid_input')
    const catatan = text(v.catatan, v.keputusan === 'ditolak' ? 8 : 0, 500)
    const ver = version(v.version)
    const pra = v.keputusan === 'disahkan'
      ? await praAmbil('sdl_ren_dokumen_berkas', 'SELECT storage_key FROM sdl_ren_dokumen_berkas WHERE dokumen_id=$1::uuid', [did])
      : null
    await withTransaction(pool, async (c) => {
      const cur = await c.query('SELECT status,version,created_by::text,jenis FROM sdl_ren_dokumen WHERE id=$1::uuid FOR UPDATE', [did])
      if (cur.rowCount !== 1) throw new HttpError(404, 'not_found')
      const o = cur.rows[0]
      if (TANPA_SAH.has(o.jenis)) throw new HttpError(409, 'jenis_tanpa_pengesahan')
      if (o.status !== 'draft') throw new HttpError(409, 'dokumen_not_draft')
      if (o.version !== ver) throw new HttpError(409, 'version_conflict')
      if (o.created_by === req.actor) throw new HttpError(403, 'self_review_forbidden')
      if (v.keputusan === 'disahkan' && !(await openBerkas(c, did, pra)) && !(await signedFromTahap(c, did, o.jenis))) throw new HttpError(409, 'berkas_required')
      await c.query(
        `UPDATE sdl_ren_dokumen SET status=$2,review_note=$3,reviewed_by=$4,reviewed_at=now(),version=version+1,updated_at=now()
          WHERE id=$1::uuid`, [did, v.keputusan, catatan, req.actor])
      await audit(c, req.actor, v.keputusan === 'disahkan' ? 'dokumen.sahkan' : 'dokumen.tolak', 'dokumen', did)
    })
    respond(res, 200, { ok: true, status: v.keputusan })
  }))

  // ================= Tahap Pekerjaan (R5H16) =================
  /**
   * Kunci dokumen (FOR UPDATE) dan pastikan tahap `pekerjaan` boleh dicatat
   * atau diubah: dokumen draft, atau dokumen sah yang belum final dan belum
   * digantikan revisi.
   */
  async function lockForTahap(c, did, pekerjaan) {
    const r = await c.query(
      `SELECT d.jenis,d.status,d.final_at,EXISTS(SELECT 1 FROM sdl_ren_dokumen x WHERE x.pengganti_dari=d.id AND x.status='disahkan') AS digantikan
         FROM sdl_ren_dokumen d WHERE d.id=$1::uuid FOR UPDATE`, [did])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const d = r.rows[0]
    if (!(JENIS_TAHAP[d.jenis] ?? []).includes(pekerjaan)) throw new HttpError(400, 'pekerjaan_tidak_sesuai')
    if (d.final_at !== null || !(d.status === 'draft' || (d.status === 'disahkan' && !d.digantikan))) throw new HttpError(409, 'dokumen_terkunci')
    return d
  }
  async function bumpDokumen(c, did) {
    await c.query('UPDATE sdl_ren_dokumen SET version=version+1,updated_at=now() WHERE id=$1::uuid', [did])
  }
  /** Tahap milik dokumen ini (404 bila milik dokumen lain: cegah IDOR). */
  async function tahapOf(c, did, tid, lock = false) {
    const r = await c.query(
      `SELECT t.pekerjaan,t.version,t.cek_status,t.updated_by::text,d.jenis FROM sdl_ren_dokumen_tahap t JOIN sdl_ren_dokumen d ON d.id=t.dokumen_id
        WHERE t.id=$1::uuid AND t.dokumen_id=$2::uuid${lock ? ' FOR UPDATE OF t' : ''}`, [tid, did])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    return r.rows[0]
  }
  /** Tahap yang sudah diterima tidak boleh DIHAPUS (bukti yang sudah diperiksa); mengubahnya boleh. */
  function notAccepted(t) { if (t.cek_status === 'diterima') throw new HttpError(409, 'tahap_sudah_diterima') }

  router.post('/dokumen/:id/final', json, handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const did = id(req.params.id)
    const v = body(req, ['final', 'version'])
    if (typeof v.final !== 'boolean') throw new HttpError(400, 'invalid_input')
    const ver = version(v.version)
    await withTransaction(pool, async (c) => {
      const r = await c.query(
        `SELECT d.id::text,d.tahun,d.judul,d.periode,d.jenis,d.status,d.version,d.final_at,d.dipa_id::text AS dipa_id,EXISTS(SELECT 1 FROM sdl_ren_dokumen x WHERE x.pengganti_dari=d.id AND x.status='disahkan') AS digantikan
           FROM sdl_ren_dokumen d WHERE d.id=$1::uuid FOR UPDATE`, [did])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      const o = r.rows[0]
      if (o.version !== ver) throw new HttpError(409, 'version_conflict')
      // Jenis tanpa pengesahan: final = SELESAI, langsung dari draft.
      const tanpaSah = TANPA_SAH.has(o.jenis)
      if (tanpaSah ? o.status !== 'draft' : (o.status !== 'disahkan' || o.digantikan)) throw new HttpError(409, 'final_hanya_dokumen_sah')
      if (tanpaSah && v.final && !(await c.query('SELECT 1 FROM sdl_ren_dokumen_tahap WHERE dokumen_id=$1::uuid LIMIT 1', [did])).rowCount) {
        throw new HttpError(409, 'tahap_kosong')
      }
      if (v.final === (o.final_at !== null)) throw new HttpError(409, v.final ? 'sudah_final' : 'belum_final')
      if (v.final && await adaTahapBelumDiterima(c, did)) {
        throw new HttpError(409, 'tahap_belum_diterima')
      }
      // R5H19: revisi yang sudah mengubah anggaran/RPD tidak bisa dibuka kembali;
      // koreksinya lewat revisi baru supaya jejak perubahan tetap utuh.
      if (!v.final && REVISI_JENIS[o.jenis] &&
          (await c.query('SELECT 1 FROM sdl_ren_revisi_item WHERE revisi_id=$1::uuid AND diterapkan_at IS NOT NULL LIMIT 1', [did])).rowCount) {
        throw new HttpError(409, 'revisi_sudah_diterapkan')
      }
      // Revisi RPD (keputusan 2026-11-18): baru Selesai setelah DIPA revisinya terbit
      // (tahap "DIPA baru terbit" diterima + PDF DIPA) dan dokumen DIPA ditautkan.
      if (v.final && o.jenis === 'revisi_rpd') {
        const terbit = await c.query(
          `SELECT 1 FROM sdl_ren_dokumen_tahap t JOIN sdl_ren_dokumen_tahap_lampiran l ON l.tahap_id=t.id AND l.slot='dipa'
            WHERE t.dokumen_id=$1::uuid AND t.pekerjaan='dipa_baru' AND t.cek_status='diterima' LIMIT 1`, [did])
        if (!terbit.rowCount) throw new HttpError(409, 'dipa_baru_belum')
        if (!o.dipa_id) throw new HttpError(409, 'dipa_belum_ditautkan')
        await dipaTarget(c, o.dipa_id, o.tahun)
      }
      if (v.final && REVISI_JENIS[o.jenis]) await terapkanRevisi(c, o, req.actor)
      // Laporan beranggaran: potret ringkasan saat Selesai, dihapus saat dibuka kembali.
      const ringkasan = v.final && RINGKASAN_JENIS.has(o.jenis) ? await hitungRingkasan(c, o) : null
      await c.query(
        `UPDATE sdl_ren_dokumen SET final_at=CASE WHEN $2 THEN now() END,final_by=CASE WHEN $2 THEN $3::uuid END,
                ringkasan=$4::jsonb,version=version+1,updated_at=now() WHERE id=$1::uuid`, [did, v.final, req.actor, ringkasan === null ? null : JSON.stringify(ringkasan)])
      await audit(c, req.actor, v.final ? 'dokumen.final' : 'dokumen.final.batal', 'dokumen', did)
    })
    respond(res, 200, { ok: true, final: v.final })
  }))

  // ================= DALGAR tersambung (R5H19) =================
  router.get('/dokumen/:id/ringkasan', handle(async (req, res) => {
    await need(req, 'subbagren.progar.read')
    const did = id(req.params.id)
    const r = await pool.query('SELECT tahun,jenis,periode,final_at,ringkasan FROM sdl_ren_dokumen WHERE id=$1::uuid', [did])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const d = r.rows[0]
    if (!RINGKASAN_JENIS.has(d.jenis)) throw new HttpError(409, 'tanpa_ringkasan')
    if (d.final_at !== null && d.ringkasan) { respond(res, 200, { beku: true, ...d.ringkasan }); return }
    respond(res, 200, { beku: false, ...(await hitungRingkasan(pool, d)) })
  }))

  /** DIPA tujuan tautan: jenis DIPA/Revisi DIPA, setahun, tidak ditolak, belum digantikan. */
  async function dipaTarget(c, dipaId, tahun) {
    const r = await c.query(
      `SELECT d.jenis,d.tahun,d.status,EXISTS(SELECT 1 FROM sdl_ren_dokumen x WHERE x.pengganti_dari=d.id AND x.status='disahkan') AS digantikan
         FROM sdl_ren_dokumen d WHERE d.id=$1::uuid FOR SHARE OF d`, [dipaId])
    const d = r.rows[0]
    if (!d || !['dipa', 'revisi_dipa'].includes(d.jenis) || d.tahun !== tahun || d.status === 'ditolak' || d.digantikan) throw new HttpError(409, 'dipa_tidak_sesuai')
  }

  // Revisi RPD -> dokumen DIPA yang sudah ada (keputusan 2026-11-18). dipaId "" = lepas tautan.
  router.put('/dokumen/:id/dipa', json, handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const did = id(req.params.id)
    const v = body(req, ['dipaId', 'version'])
    const dipaId = optUuid(v.dipaId)
    const ver = version(v.version)
    await withTransaction(pool, async (c) => {
      const r = await c.query('SELECT tahun,jenis,version,final_at FROM sdl_ren_dokumen WHERE id=$1::uuid FOR UPDATE', [did])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      const o = r.rows[0]
      if (o.jenis !== 'revisi_rpd') throw new HttpError(409, 'bukan_revisi_anggaran')
      if (o.version !== ver) throw new HttpError(409, 'version_conflict')
      if (o.final_at !== null) throw new HttpError(409, 'dokumen_terkunci')
      if (dipaId) await dipaTarget(c, dipaId, o.tahun)
      await c.query('UPDATE sdl_ren_dokumen SET dipa_id=$2::uuid,version=version+1,updated_at=now() WHERE id=$1::uuid', [did, dipaId])
      await audit(c, req.actor, 'dokumen.dipa.link', 'dokumen', did)
    })
    respond(res, 200, { ok: true })
  }))

  router.get('/dokumen/:id/revisi-item', handle(async (req, res) => {
    await need(req, 'subbagren.progar.read')
    const did = id(req.params.id)
    const d = await pool.query('SELECT jenis FROM sdl_ren_dokumen WHERE id=$1::uuid', [did])
    if (d.rowCount !== 1) throw new HttpError(404, 'not_found')
    if (!REVISI_JENIS[d.rows[0].jenis]) throw new HttpError(409, 'bukan_revisi_anggaran')
    const rows = (await pool.query(
      `SELECT i.dokumen_id::text,i.anggaran_baru::text,i.rpd_baru::text[] AS rpd_baru,i.anggaran_lama::text,i.rpd_lama::text[] AS rpd_lama,i.diterapkan_at,
              p.jenis,p.judul,p.nomor,p.anggaran::text AS anggaran,
              (SELECT COALESCE(sum(jumlah),0)::text FROM sdl_ren_realisasi_dok r WHERE r.dokumen_id=p.id AND r.status='terverifikasi') AS terverifikasi
         FROM sdl_ren_revisi_item i JOIN sdl_ren_dokumen p ON p.id=i.dokumen_id
        WHERE i.revisi_id=$1::uuid ORDER BY p.jenis,lower(p.judul),p.id`, [did])).rows
    const rpd = await rpdMap(pool, rows.map((x) => x.dokumen_id))
    respond(res, 200, {
      mode: REVISI_JENIS[d.rows[0].jenis],
      items: rows.map((x) => ({
        dokumenId: x.dokumen_id, jenis: x.jenis, jenisLabel: JENIS_LABEL[x.jenis] ?? x.jenis, judul: x.judul, nomor: x.nomor,
        anggaranSekarang: x.anggaran, terverifikasi: x.terverifikasi, rpdSekarang: rpd.get(x.dokumen_id) ?? null,
        anggaranBaru: x.anggaran_baru, rpdBaru: x.rpd_baru, anggaranLama: x.anggaran_lama, rpdLama: x.rpd_lama, diterapkanAt: x.diterapkan_at ?? null,
      })),
    })
  }))

  router.put('/dokumen/:id/revisi-item', jsonBesar, handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const did = id(req.params.id)
    const v = body(req, ['items', 'version'])
    const ver = version(v.version)
    if (!Array.isArray(v.items) || v.items.length > MAX_BUTIR_REVISI) throw new HttpError(400, 'invalid_input')
    await withTransaction(pool, async (c) => {
      const r = await c.query('SELECT tahun,jenis,status,version,final_at FROM sdl_ren_dokumen WHERE id=$1::uuid FOR UPDATE', [did])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      const o = r.rows[0]
      const mode = REVISI_JENIS[o.jenis]
      if (!mode) throw new HttpError(409, 'bukan_revisi_anggaran')
      if (o.version !== ver) throw new HttpError(409, 'version_conflict')
      if (o.final_at !== null || o.status !== 'draft') throw new HttpError(409, 'dokumen_terkunci')
      const allowed = ['dokumenId', mode === 'anggaran' ? 'anggaran' : 'rpd']
      const seen = new Set(); const clean = []
      for (const it of v.items) {
        if (it === null || typeof it !== 'object' || Array.isArray(it)) throw new HttpError(400, 'invalid_input')
        if (Object.keys(it).some((k) => !allowed.includes(k))) throw new HttpError(400, 'invalid_input')
        if (typeof it.dokumenId !== 'string' || !UUID_RE.test(it.dokumenId) || seen.has(it.dokumenId.toLowerCase())) throw new HttpError(400, 'invalid_input')
        seen.add(it.dokumenId.toLowerCase())
        clean.push(it)
      }
      // Urut id: pos dikunci dalam urutan yang sama dengan penerapan (cegah deadlock).
      clean.sort((a, b) => a.dokumenId.toLowerCase().localeCompare(b.dokumenId.toLowerCase()))
      await c.query('DELETE FROM sdl_ren_revisi_item WHERE revisi_id=$1::uuid', [did])
      for (const it of clean) {
        const pos = await lockPosAktif(c, it.dokumenId, o.tahun)
        if (mode === 'anggaran') {
          if (typeof it.anggaran !== 'string' || !/^(0|[1-9][0-9]{0,15})$/.test(it.anggaran)) throw new HttpError(400, 'invalid_input')
          if (BigInt(it.anggaran) < await verifiedSum(c, it.dokumenId)) throw new HttpError(409, 'anggaran_di_bawah_realisasi')
          await c.query('INSERT INTO sdl_ren_revisi_item(revisi_id,dokumen_id,anggaran_baru,created_by) VALUES($1::uuid,$2::uuid,$3::bigint,$4)',
            [did, it.dokumenId, it.anggaran, req.actor])
        } else {
          const rpd = cleanRpd(it.rpd)
          cekTotalRpd(rpd, pos.anggaran)
          await c.query('INSERT INTO sdl_ren_revisi_item(revisi_id,dokumen_id,rpd_baru,created_by) VALUES($1::uuid,$2::uuid,$3::bigint[],$4)',
            [did, it.dokumenId, rpd, req.actor])
        }
      }
      await c.query('UPDATE sdl_ren_dokumen SET version=version+1,updated_at=now() WHERE id=$1::uuid', [did])
      await audit(c, req.actor, 'dokumen.revisi_item.update', 'dokumen', did)
    })
    respond(res, 200, { ok: true })
  }))

  // ================= Lampiran dokumen (migrasi 063) =================
  /** PDF, .xlsx, atau .docx (<= 20 MB) dari multipart `file`; isi diperiksa, lalu disegel. */
  async function readLampiranDokumen(req) {
    const up = await readSingleFile(req, { fieldName: 'file', maxBodyBytes: MAX_DOC + 65536, maxFileBytes: MAX_DOC, maxFiles: 2 })
    if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
    if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
    const blob = up.file.buffer
    const filename = up.file.filename.trim()
    const m = SAFE_LAMPIRAN_NAME.exec(filename)
    if (!m || blob.length === 0) throw new HttpError(400, 'invalid_file_type')
    const jenis = m[1].toLowerCase()
    let ok
    if (jenis === 'pdf') {
      const tail = blob.subarray(Math.max(0, blob.length - 2048))
      ok = detectFileType(blob) === 'application/pdf' && blob.subarray(0, 5).toString('latin1') === '%PDF-' && tail.includes('%%EOF')
    } else {
      // Office Open XML: zip utuh dengan bagian inti sesuai jenisnya; berkas bermakro ditolak.
      const names = zipNames(blob)
      ok = Boolean(names) && names.has('[Content_Types].xml') && names.has(jenis === 'xlsx' ? 'xl/workbook.xml' : 'word/document.xml') &&
        ![...names].some((n) => /vbaProject\.bin$/i.test(n))
    }
    if (!ok) throw new HttpError(400, 'invalid_file_type')
    let sealed
    try { sealed = sealEvidence(evidenceKey, blob) } catch { throw new HttpError(503, 'evidence_encryption_unavailable') }
    return { blob, filename, jenis, sealed, digest: createHash('sha256').update(blob).digest('hex') }
  }
  /** Lampiran dokumen hanya bisa diubah selama dokumen belum final (keputusan 2026-11-18: terkunci setelah Final). */
  async function lockLampiranDokumen(c, did) {
    const r = await c.query(
      `SELECT d.status,d.final_at,EXISTS(SELECT 1 FROM sdl_ren_dokumen x WHERE x.pengganti_dari=d.id AND x.status='disahkan') AS digantikan
         FROM sdl_ren_dokumen d WHERE d.id=$1::uuid FOR UPDATE`, [did])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const d = r.rows[0]
    if (d.final_at !== null || !(d.status === 'draft' || (d.status === 'disahkan' && !d.digantikan))) throw new HttpError(409, 'dokumen_terkunci')
  }

  router.post('/dokumen/:id/lampiran', handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const did = id(req.params.id)
    // Periksa keberadaan dan kunci SEBELUM membaca berkas besar.
    await withTransaction(pool, (c) => lockLampiranDokumen(c, did))
    const { blob, filename, jenis, sealed, digest } = await readLampiranDokumen(req)
    const row = await denganBatal('sdl_ren_dokumen_lampiran', sealed, (s) => withTransaction(pool, async (c) => {
      await lockLampiranDokumen(c, did)
      const n = await c.query('SELECT count(*)::int AS n FROM sdl_ren_dokumen_lampiran WHERE dokumen_id=$1::uuid', [did])
      if (n.rows[0].n >= MAX_LAMPIRAN_DOKUMEN) throw new HttpError(409, 'batas_lampiran')
      const r = (await c.query(
        `INSERT INTO sdl_ren_dokumen_lampiran(dokumen_id,jenis,filename,size_bytes,sha256,body,uploaded_by,storage_key)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8) RETURNING id::text`, [did, jenis, filename, blob.length, digest, s.body, req.actor, s.storageKey])).rows[0]
      await bumpDokumen(c, did)
      await audit(c, req.actor, 'dokumen.lampiran.upload', 'dokumen', did)
      return r
    }))
    respond(res, 201, { id: row.id, sha256: digest })
  }))

  router.delete('/dokumen/:id/lampiran/:lid', handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const did = id(req.params.id); const lid = id(req.params.lid)
    await withTransaction(pool, async (c) => {
      await lockLampiranDokumen(c, did)
      const r = await c.query('DELETE FROM sdl_ren_dokumen_lampiran WHERE id=$1::uuid AND dokumen_id=$2::uuid', [lid, did])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      await bumpDokumen(c, did)
      await audit(c, req.actor, 'dokumen.lampiran.delete', 'dokumen', did)
    })
    respond(res, 200, { ok: true })
  }))

  // Lampiran selalu dicari bersama dokumen_id-nya (id milik dokumen lain -> 404, cegah IDOR).
  router.get('/dokumen/:id/lampiran/:lid', handle(async (req, res) => {
    await need(req, 'subbagren.progar.read')
    const did = id(req.params.id); const lid = id(req.params.lid)
    const r = await pool.query('SELECT filename,sha256,body,storage_key FROM sdl_ren_dokumen_lampiran WHERE id=$1::uuid AND dokumen_id=$2::uuid', [lid, did])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    let plain
    const tersegel = await isiTersegel('sdl_ren_dokumen_lampiran', r.rows[0])
    try { plain = openEvidence(evidenceKey, tersegel) } catch { throw new HttpError(503, 'evidence_integrity_failure') }
    if (createHash('sha256').update(plain).digest('hex') !== r.rows[0].sha256) throw new HttpError(503, 'evidence_integrity_failure')
    await withTransaction(pool, (c) => audit(c, req.actor, 'dokumen.lampiran.download', 'dokumen', did))
    res.set('Content-Type', 'application/octet-stream')
    res.set('Content-Disposition', contentDisposition('attachment', r.rows[0].filename))
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Content-Security-Policy', 'sandbox')
    res.set('Cache-Control', 'no-store')
    res.status(200).end(plain)
  }))

  router.post('/dokumen/:id/tahap/:tid/cek', json, handle(async (req, res) => {
    await need(req, 'subbagren.dokumen.sahkan')
    const did = id(req.params.id); const tid = id(req.params.tid)
    const v = body(req, ['keputusan', 'catatan', 'version'])
    if (v.keputusan !== 'diterima' && v.keputusan !== 'dikembalikan') throw new HttpError(400, 'invalid_input')
    const catatan = text(v.catatan, v.keputusan === 'dikembalikan' ? 8 : 0, 500)
    const ver = version(v.version)
    await withTransaction(pool, async (c) => {
      await c.query('SELECT 1 FROM sdl_ren_dokumen WHERE id=$1::uuid FOR UPDATE', [did])
      const t = await tahapOf(c, did, tid, true)
      await lockForTahap(c, did, t.pekerjaan)
      if (t.version !== ver) throw new HttpError(409, 'version_conflict')
      if (t.cek_status !== 'menunggu') throw new HttpError(409, 'tahap_bukan_menunggu')
      // Pengubah terakhir tidak boleh mengecek entrinya sendiri (maker-checker).
      if (t.updated_by === req.actor) throw new HttpError(403, 'self_review_forbidden')
      await c.query(
        `UPDATE sdl_ren_dokumen_tahap SET cek_status=$2,cek_note=$3,cek_by=$4,cek_at=now(),version=version+1 WHERE id=$1::uuid`,
        [tid, v.keputusan, catatan, req.actor])
      await bumpDokumen(c, did)
      await audit(c, req.actor, v.keputusan === 'diterima' ? 'dokumen.tahap.terima' : 'dokumen.tahap.kembalikan', 'dokumen', did)
    })
    respond(res, 200, { ok: true, cekStatus: v.keputusan })
  }))

  /**
   * R5H22: sumber surat tahap. undefined = tidak diubah; null = manual. Sumber harus
   * dapat dibaca Subbagren: Surat Masuk yang sudah dikirim ke Subbagren, atau disposisi
   * (berinduk surat masuk Urmin) yang salah satu penerimanya anggota Subbagren.
   */
  async function cekSumber(c, pekerjaan, raw) {
    if (raw === undefined || raw === null) return raw
    if (typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some((k) => k !== 'jenis' && k !== 'id')) throw new HttpError(400, 'invalid_input')
    if (!bisaSumber(pekerjaan)) throw new HttpError(400, 'sumber_tidak_berlaku')
    const { jenis } = raw
    if (jenis !== 'disposisi' && jenis !== 'surat_masuk') throw new HttpError(400, 'invalid_input')
    if (typeof raw.id !== 'string' || !UUID_RE.test(raw.id)) throw new HttpError(400, 'invalid_input')
    const ok = jenis === 'surat_masuk'
      ? (await c.query(`SELECT 1 FROM sdl_surat_antar s JOIN sdl_surat_antar_tujuan t ON t.surat_id=s.id AND t.unit_key='subbagren'
                         WHERE s.id=$1::uuid AND s.status='dikirim'`, [raw.id])).rowCount
      : (await c.query(`SELECT 1 FROM sdl_leadership_directives d WHERE d.id=$1::uuid AND d.incoming_id IS NOT NULL
                          AND EXISTS(SELECT 1 FROM sdl_leadership_directive_recipients r JOIN sdl_user_units uu ON uu.user_id=r.recipient_id AND uu.unit_key='subbagren'
                                      WHERE r.directive_id=d.id)`, [raw.id])).rowCount
    if (!ok) throw new HttpError(400, 'sumber_tidak_ditemukan')
    return { jenis, id: raw.id }
  }

  async function adaTahapBelumDiterima(c, did) {
    const r = await c.query("SELECT 1 FROM sdl_ren_dokumen_tahap WHERE dokumen_id=$1::uuid AND cek_status<>'diterima' LIMIT 1", [did])
    return r.rowCount > 0
  }

  router.post('/dokumen/:id/tahap', json, handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const did = id(req.params.id)
    const v = body(req, ['pekerjaan', 'isian', 'sumber'])
    if (typeof v.pekerjaan !== 'string' || !Object.hasOwn(PEKERJAAN, v.pekerjaan)) throw new HttpError(400, 'invalid_input')
    const isian = cleanIsian(v.pekerjaan, v.isian)
    if (!isian) throw new HttpError(400, 'invalid_input')
    const row = await withTransaction(pool, async (c) => {
      const d = await lockForTahap(c, did, v.pekerjaan)
      // R5H25: tahap yang dinonaktifkan Superadmin tidak bisa DITAMBAHKAN; tahap lama
      // tetap bisa diubah/dihapus/dilampiri (pemeriksaan sengaja di luar lockForTahap).
      await tolakNonaktif(c, d.jenis, v.pekerjaan)
      if (await adaTahapBelumDiterima(c, did)) throw new HttpError(409, 'tahap_belum_diterima')
      const sumber = await cekSumber(c, v.pekerjaan, v.sumber)
      const n = await c.query('SELECT count(*)::int AS n FROM sdl_ren_dokumen_tahap WHERE dokumen_id=$1::uuid', [did])
      if (n.rows[0].n >= 50) throw new HttpError(409, 'batas_tahap')
      const r = (await c.query(
        `INSERT INTO sdl_ren_dokumen_tahap(dokumen_id,pekerjaan,isian,created_by,updated_by,sumber_jenis,sumber_id) VALUES($1::uuid,$2,$3::jsonb,$4,$4,$5,$6::uuid) RETURNING id::text`,
        [did, v.pekerjaan, JSON.stringify(isian), req.actor, sumber?.jenis ?? null, sumber?.id ?? null])).rows[0]
      await bumpDokumen(c, did)
      await audit(c, req.actor, 'dokumen.tahap.create', 'dokumen', did)
      return r
    })
    respond(res, 201, { id: row.id })
  }))

  router.put('/dokumen/:id/tahap/:tid', json, handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const did = id(req.params.id); const tid = id(req.params.tid)
    const v = body(req, ['isian', 'version', 'sumber'])
    const ver = version(v.version)
    await withTransaction(pool, async (c) => {
      await c.query('SELECT 1 FROM sdl_ren_dokumen WHERE id=$1::uuid FOR UPDATE', [did])
      const t = await tahapOf(c, did, tid, true)
      await lockForTahap(c, did, t.pekerjaan)
      if (t.version !== ver) throw new HttpError(409, 'version_conflict')
      const isian = cleanIsian(t.pekerjaan, v.isian)
      if (!isian) throw new HttpError(400, 'invalid_input')
      // sumber undefined = tidak diubah; null = kembali manual.
      const sumber = await cekSumber(c, t.pekerjaan, v.sumber)
      await c.query(
        `UPDATE sdl_ren_dokumen_tahap SET isian=$2::jsonb,cek_status='menunggu',cek_by=NULL,cek_at=NULL,version=version+1,updated_by=$3,updated_at=now(),
                sumber_jenis=CASE WHEN $4 THEN $5 ELSE sumber_jenis END,sumber_id=CASE WHEN $4 THEN $6::uuid ELSE sumber_id END WHERE id=$1::uuid`,
        [tid, JSON.stringify(isian), req.actor, sumber !== undefined, sumber?.jenis ?? null, sumber?.id ?? null])
      await bumpDokumen(c, did)
      await audit(c, req.actor, 'dokumen.tahap.update', 'dokumen', did)
    })
    respond(res, 200, { ok: true })
  }))

  router.delete('/dokumen/:id/tahap/:tid', handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const did = id(req.params.id); const tid = id(req.params.tid)
    await withTransaction(pool, async (c) => {
      await c.query('SELECT 1 FROM sdl_ren_dokumen WHERE id=$1::uuid FOR UPDATE', [did])
      const t = await tahapOf(c, did, tid, true)
      await lockForTahap(c, did, t.pekerjaan)
      notAccepted(t)
      await c.query('DELETE FROM sdl_ren_dokumen_tahap WHERE id=$1::uuid', [tid])
      await keepSignedPdf(c, did)
      await bumpDokumen(c, did)
      await audit(c, req.actor, 'dokumen.tahap.delete', 'dokumen', did)
    })
    respond(res, 200, { ok: true })
  }))

  router.post('/dokumen/:id/tahap/:tid/lampiran/:slot', handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const did = id(req.params.id); const tid = id(req.params.tid); const slot = String(req.params.slot)
    // Periksa kepemilikan dan slot SEBELUM membaca berkas besar.
    const t0 = await tahapOf(pool, did, tid)
    const s0 = slotOf(t0.pekerjaan, slot)
    if (!s0) throw new HttpError(400, 'invalid_input')
    // Slot berjenis 'office' (mis. hasil unduhan myinterest): PDF, .xlsx, atau .docx sebagai lampiran biasa.
    const { blob, filename, sealed, digest } = s0.jenis === 'office' ? await readLampiranDokumen(req) : await readPdf(req)
    const row = await denganBatal('sdl_ren_dokumen_tahap_lampiran', sealed, (s) => withTransaction(pool, async (c) => {
      await c.query('SELECT 1 FROM sdl_ren_dokumen WHERE id=$1::uuid FOR UPDATE', [did])
      const t = await tahapOf(c, did, tid, true)
      await lockForTahap(c, did, t.pekerjaan)
      const n = await c.query('SELECT count(*)::int AS n FROM sdl_ren_dokumen_tahap_lampiran WHERE tahap_id=$1::uuid AND slot=$2', [tid, slot])
      if (n.rows[0].n >= MAX_LAMPIRAN_PER_SLOT) throw new HttpError(409, 'batas_lampiran')
      const r = (await c.query(
        `INSERT INTO sdl_ren_dokumen_tahap_lampiran(tahap_id,slot,filename,size_bytes,sha256,body,uploaded_by,storage_key)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8) RETURNING id::text`,
        [tid, slot, filename, blob.length, digest, s.body, req.actor, s.storageKey])).rows[0]
      await c.query(`UPDATE sdl_ren_dokumen_tahap SET cek_status='menunggu',cek_by=NULL,cek_at=NULL,version=version+1,updated_by=$2,updated_at=now() WHERE id=$1::uuid`, [tid, req.actor])
      await bumpDokumen(c, did)
      await audit(c, req.actor, 'dokumen.tahap.lampiran.upload', 'dokumen', did)
      return r
    }))
    respond(res, 201, { id: row.id, sha256: digest })
  }))

  // Lampiran selalu dicari bersama tahap_id-nya, dan tahap bersama dokumen_id-nya
  // (tahapOf): id lampiran milik dokumen lain menghasilkan 404 (cegah IDOR).
  router.delete('/dokumen/:id/tahap/:tid/lampiran/:lid', handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const did = id(req.params.id); const tid = id(req.params.tid); const lid = id(req.params.lid)
    await withTransaction(pool, async (c) => {
      await c.query('SELECT 1 FROM sdl_ren_dokumen WHERE id=$1::uuid FOR UPDATE', [did])
      const t = await tahapOf(c, did, tid, true)
      await lockForTahap(c, did, t.pekerjaan)
      const r = await c.query('DELETE FROM sdl_ren_dokumen_tahap_lampiran WHERE id=$1::uuid AND tahap_id=$2::uuid', [lid, tid])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      await keepSignedPdf(c, did)
      await c.query(`UPDATE sdl_ren_dokumen_tahap SET cek_status='menunggu',cek_by=NULL,cek_at=NULL,version=version+1,updated_by=$2,updated_at=now() WHERE id=$1::uuid`, [tid, req.actor])
      await bumpDokumen(c, did)
      await audit(c, req.actor, 'dokumen.tahap.lampiran.delete', 'dokumen', did)
    })
    respond(res, 200, { ok: true })
  }))

  router.get('/dokumen/:id/tahap/:tid/lampiran/:lid', handle(async (req, res) => {
    await need(req, 'subbagren.progar.read')
    const did = id(req.params.id); const tid = id(req.params.tid); const lid = id(req.params.lid)
    await tahapOf(pool, did, tid)
    const r = await pool.query('SELECT filename,sha256,body,storage_key FROM sdl_ren_dokumen_tahap_lampiran WHERE id=$1::uuid AND tahap_id=$2::uuid', [lid, tid])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    let plain
    const tersegel = await isiTersegel('sdl_ren_dokumen_tahap_lampiran', r.rows[0])
    try { plain = openEvidence(evidenceKey, tersegel) } catch { throw new HttpError(503, 'evidence_integrity_failure') }
    if (createHash('sha256').update(plain).digest('hex') !== r.rows[0].sha256) throw new HttpError(503, 'evidence_integrity_failure')
    await withTransaction(pool, (c) => audit(c, req.actor, 'dokumen.tahap.lampiran.download', 'dokumen', did))
    res.set('Content-Type', 'application/octet-stream')
    res.set('Content-Disposition', contentDisposition('attachment', r.rows[0].filename))
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Content-Security-Policy', 'sandbox')
    res.set('Cache-Control', 'no-store')
    res.status(200).end(plain)
  }))

  // ================= Monitoring Kinerja & LKIP =================
  async function kinerja(tahun) {
    const keg = (await pool.query(
      `SELECT k.id::text,k.kode,k.nama,pr.kode AS program_kode,pr.nama AS program_nama,
              (SELECT g.jumlah::text FROM sdl_ren_pagu g WHERE g.kegiatan_id=k.id AND g.status='disetujui') AS pagu,
              (SELECT COALESCE(sum(r.jumlah),0)::text FROM sdl_ren_realisasi r JOIN sdl_ren_pagu g ON g.id=r.pagu_id
                WHERE g.kegiatan_id=k.id AND g.status='disetujui' AND r.status='terverifikasi') AS realisasi
         FROM sdl_ren_kegiatan k JOIN sdl_ren_program pr ON pr.id=k.program_id AND pr.deleted_at IS NULL AND pr.tahun=$1
        WHERE k.deleted_at IS NULL ORDER BY lower(pr.kode),lower(k.kode)`, [tahun])).rows
    const ind = (await pool.query(
      `SELECT i.id::text,i.kegiatan_id::text,i.nama,i.satuan,i.target_tw1::text,i.target_tw2::text,i.target_tw3::text,i.target_tw4::text,i.version
         FROM sdl_ren_indikator i WHERE i.deleted_at IS NULL AND i.kegiatan_id=ANY($1::uuid[]) ORDER BY i.created_at,i.id`,
      [keg.map((k) => k.id)])).rows
    const cap = (await pool.query(
      `SELECT c.indikator_id::text,c.triwulan,c.nilai::text,c.catatan,c.updated_at,u.display_name
         FROM sdl_ren_capaian c JOIN sdl_users u ON u.id=c.updated_by WHERE c.indikator_id=ANY($1::uuid[])`,
      [ind.map((i) => i.id)])).rows
    const capBy = new Map()
    for (const c of cap) {
      if (!capBy.has(c.indikator_id)) capBy.set(c.indikator_id, [null, null, null, null])
      capBy.get(c.indikator_id)[c.triwulan - 1] = { nilai: c.nilai, catatan: c.catatan, updatedAt: c.updated_at, updatedByName: c.display_name }
    }
    const indBy = new Map(keg.map((k) => [k.id, []]))
    for (const i of ind) {
      indBy.get(i.kegiatan_id)?.push({
        id: i.id, nama: i.nama, satuan: i.satuan, version: i.version,
        target: [i.target_tw1, i.target_tw2, i.target_tw3, i.target_tw4],
        capaian: capBy.get(i.id) ?? [null, null, null, null],
      })
    }
    return keg.map((k) => ({
      id: k.id, kode: k.kode, nama: k.nama, program: { kode: k.program_kode, nama: k.program_nama },
      pagu: k.pagu, realisasi: k.realisasi, indikator: indBy.get(k.id),
    }))
  }

  router.get('/kinerja', handle(async (req, res) => {
    await need(req, 'subbagren.progar.read')
    const tahun = tahunParam(req)
    respond(res, 200, { tahun, kegiatan: await kinerja(tahun) })
  }))

  function targetInput(v) {
    if (!Array.isArray(v) || v.length !== 4) throw new HttpError(400, 'invalid_input')
    const t = v.map(dec)
    if (Number(t[3]) <= 0) throw new HttpError(400, 'target_tahunan_wajib')
    // Kumulatif: target tidak boleh turun dari triwulan ke triwulan.
    for (let i = 1; i < 4; i++) if (Number(t[i]) < Number(t[i - 1])) throw new HttpError(400, 'target_tidak_kumulatif')
    return t
  }

  router.post('/kinerja/indikator', json, handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const v = body(req, ['kegiatanId', 'nama', 'satuan', 'target'])
    if (typeof v.kegiatanId !== 'string' || !UUID_RE.test(v.kegiatanId)) throw new HttpError(400, 'invalid_input')
    const nama = text(v.nama, 3, 240); const satuan = text(v.satuan, 1, 40); const t = targetInput(v.target)
    const row = await withTransaction(pool, async (c) => {
      const k = await c.query(
        `SELECT 1 FROM sdl_ren_kegiatan k JOIN sdl_ren_program p ON p.id=k.program_id AND p.deleted_at IS NULL
          WHERE k.id=$1::uuid AND k.deleted_at IS NULL FOR SHARE OF k`, [v.kegiatanId])
      if (k.rowCount !== 1) throw new HttpError(404, 'not_found')
      const r = (await c.query(
        `INSERT INTO sdl_ren_indikator(kegiatan_id,nama,satuan,target_tw1,target_tw2,target_tw3,target_tw4,created_by)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8) RETURNING id::text`, [v.kegiatanId, nama, satuan, ...t, req.actor])).rows[0]
      await audit(c, req.actor, 'indikator.create', 'indikator', r.id)
      return r
    })
    respond(res, 201, { id: row.id })
  }))

  router.put('/kinerja/indikator/:id', json, handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const iid = id(req.params.id)
    const v = body(req, ['nama', 'satuan', 'target', 'version'])
    const args = [iid, text(v.nama, 3, 240), text(v.satuan, 1, 40), ...targetInput(v.target), version(v.version)]
    await withTransaction(pool, async (c) => {
      const r = await c.query(
        `UPDATE sdl_ren_indikator SET nama=$2,satuan=$3,target_tw1=$4,target_tw2=$5,target_tw3=$6,target_tw4=$7,
                version=version+1,updated_at=now() WHERE id=$1::uuid AND deleted_at IS NULL AND version=$8`, args)
      if (r.rowCount !== 1) {
        const e = await c.query('SELECT 1 FROM sdl_ren_indikator WHERE id=$1::uuid AND deleted_at IS NULL', [iid])
        throw e.rowCount ? new HttpError(409, 'version_conflict') : new HttpError(404, 'not_found')
      }
      await audit(c, req.actor, 'indikator.update', 'indikator', iid)
    })
    respond(res, 200, { ok: true })
  }))

  router.delete('/kinerja/indikator/:id', handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const iid = id(req.params.id)
    await withTransaction(pool, async (c) => {
      const f = await c.query('SELECT 1 FROM sdl_ren_indikator WHERE id=$1::uuid AND deleted_at IS NULL FOR UPDATE', [iid])
      if (f.rowCount !== 1) throw new HttpError(404, 'not_found')
      const used = await c.query('SELECT 1 FROM sdl_ren_capaian WHERE indikator_id=$1::uuid LIMIT 1', [iid])
      if (used.rowCount) throw new HttpError(409, 'indikator_has_capaian')
      await c.query('UPDATE sdl_ren_indikator SET deleted_at=now(),updated_at=now() WHERE id=$1::uuid', [iid])
      await audit(c, req.actor, 'indikator.delete', 'indikator', iid)
    })
    respond(res, 200, { ok: true })
  }))

  router.put('/kinerja/indikator/:id/capaian/:tw', json, handle(async (req, res) => {
    await need(req, 'subbagren.progar.manage')
    const iid = id(req.params.id)
    const tw = Number(req.params.tw)
    if (![1, 2, 3, 4].includes(tw)) throw new HttpError(404, 'not_found')
    const v = body(req, ['nilai', 'catatan'])
    const nilai = dec(v.nilai); const catatan = text(v.catatan, 0, 1000)
    await withTransaction(pool, async (c) => {
      const f = await c.query('SELECT 1 FROM sdl_ren_indikator WHERE id=$1::uuid AND deleted_at IS NULL FOR SHARE', [iid])
      if (f.rowCount !== 1) throw new HttpError(404, 'not_found')
      await c.query(
        `INSERT INTO sdl_ren_capaian(indikator_id,triwulan,nilai,catatan,updated_by) VALUES($1::uuid,$2,$3,$4,$5)
         ON CONFLICT (indikator_id,triwulan) DO UPDATE SET nilai=EXCLUDED.nilai,catatan=EXCLUDED.catatan,
           updated_by=EXCLUDED.updated_by,updated_at=now()`, [iid, tw, nilai, catatan, req.actor])
      await audit(c, req.actor, `capaian.tw${tw}`, 'indikator', iid)
    })
    respond(res, 200, { ok: true })
  }))

  router.get('/kinerja/lkip.xlsx', handle(async (req, res) => {
    await need(req, 'subbagren.progar.read')
    const tahun = tahunParam(req)
    const data = await kinerja(tahun)
    const n = (s) => (s === null || s === undefined ? null : Number(s))
    const pct = (a, b) => (a !== null && b ? a / b : null)
    const head = ['No', 'Kode Program', 'Kode Kegiatan', 'Kegiatan', 'Indikator Kinerja', 'Satuan',
      'Target TW I', 'Target TW II', 'Target TW III', 'Target Tahunan',
      'Capaian TW I', 'Capaian TW II', 'Capaian TW III', 'Capaian TW IV',
      '% Capaian Tahunan', 'Pagu (Rp)', 'Realisasi (Rp)', '% Serapan']
    const rows = [[{ v: `Rekap Capaian Kinerja dan Serapan Anggaran Subbagren — Tahun ${tahun}`, bold: true }], [], head.map((h) => ({ v: h, bold: true }))]
    let no = 0
    for (const k of data) {
      const pagu = n(k.pagu); const real = n(k.realisasi)
      const list = k.indikator.length ? k.indikator : [null]
      list.forEach((i, idx) => {
        const cap = i ? i.capaian.map((c) => n(c?.nilai)) : []
        // Capaian tahunan = capaian triwulan terakhir yang sudah diisi (kumulatif).
        const last = [...cap].reverse().find((x) => x !== null) ?? null
        rows.push([
          idx === 0 ? ++no : null, idx === 0 ? k.program.kode : null, idx === 0 ? k.kode : null, idx === 0 ? k.nama : null,
          i ? i.nama : '(belum ada indikator)', i?.satuan ?? null,
          ...(i ? i.target.map((t) => n(t)) : [null, null, null, null]),
          ...(i ? cap : [null, null, null, null]),
          i && pct(last, n(i.target[3])) !== null ? { v: pct(last, n(i.target[3])), pct: true } : null,
          idx === 0 && pagu !== null ? { v: pagu, money: true } : null,
          idx === 0 && pagu !== null ? { v: real, money: true } : null,
          idx === 0 && pagu ? { v: real / pagu, pct: true } : null,
        ])
      })
    }
    const dok = (await pool.query(
      `SELECT jenis,judul,nomor,tanggal::text FROM sdl_ren_dokumen WHERE tahun=$1 AND status='disahkan'
          AND NOT EXISTS(SELECT 1 FROM sdl_ren_dokumen x WHERE x.pengganti_dari=sdl_ren_dokumen.id AND x.status='disahkan')
        ORDER BY jenis,judul`, [tahun])).rows
    const xlsx = buildXlsx([
      { name: 'Capaian Kinerja', widths: [5, 14, 12, 34, 40, 12, 11, 11, 11, 13, 11, 11, 11, 12, 14, 18, 18, 11], rows },
      { name: 'Dokumen Sah', widths: [14, 50, 30, 14], rows: [['Jenis', 'Judul', 'Nomor', 'Tanggal'].map((h) => ({ v: h, bold: true })), ...dok.map((d) => [JENIS_LABEL[d.jenis], d.judul, d.nomor, d.tanggal ?? ''])] },
    ])
    await withTransaction(pool, (c) => audit(c, req.actor, 'lkip.export', 'lkip', String(tahun)))
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.set('Content-Disposition', contentDisposition('attachment', `LKIP-Subbagren-${tahun}.xlsx`))
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Cache-Control', 'no-store')
    res.status(200).end(xlsx)
  }))

  return router
}
