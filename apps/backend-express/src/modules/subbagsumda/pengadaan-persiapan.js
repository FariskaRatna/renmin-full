import { withTransaction } from '../../db.js'
import { respond } from '../subbagren/shared.js'
import { bacaPdf, bukaPdfDari, pasangHeaderUnduh, simpanLampiran } from './lampiran.js'
import { lengkapKontrakSql } from './pengadaan-kontrak.js'
import { lengkapPelaksanaanSql, serahTerimaAdaSql } from './pengadaan-pelaksanaan.js'
import { HttpError, body, idParam, kelompokDokumen, tanggal, teks } from './umum.js'

/**
 * R5H51 bagian B: isian tahap Persiapan Paket Almatsus (migrasi 095). EXPRESS SAJA.
 * Dokumen: docs/R5H51-SUMDA-ALMATSUS-PERSIAPAN.md (K-P1–K-P11, U1–U5). Dipasang di router paket (pengadaan.js),
 * otorisasi sama: manage untuk mutasi, read/manage untuk baca, diputus di SQL (PERMIT_SQL) sebelum data dibaca.
 *
 *   POST   /:id/sph                     tambah SPH {penyedia, nomor, tanggal, nilai}
 *   PATCH  /:id/sph/:sphId              ubah SPH (+ version paket)
 *   DELETE /:id/sph/:sphId              hapus lunak; U1: ditolak bila Persiapan sudah selesai dan SPH jadi tidak lengkap
 *   POST   /:id/berkas                  multipart PDF + field butir (sph|spektek|hps|kualif|tawar) [+ sphId] → versi baru (K-P6)
 *                                        Bagian C: kualif/tawar (tahap Pemilihan) hanya setelah Persiapan selesai; tiap unggahan
 *                                        = dokumen tersendiri (C2) dengan field `keterangan` opsional.
 *                                        C3 (mig 099): field `gantiId` = id dokumen Pemilihan → PDF versi baru dokumen itu (induk_id).
 *   PATCH  /:id/berkas/:berkasId        C3: {keterangan, version} ubah keterangan dokumen Pemilihan
 *   DELETE /:id/berkas/:berkasId        C2: hapus lunak dokumen Pemilihan (semua versinya); ditolak bila Pemilihan sudah selesai dan jenisnya jadi kosong
 *   GET    /:id/berkas/:berkasId        unduh satu versi
 *   DELETE /:id/spektek                 (2026-12-12) hapus lunak PDF spesifikasi teknis (semua versi); PDF tetap tersimpan
 *   DELETE /:id/hps/dokumen             (2026-12-12) hapus lunak PDF HPS (semua versi); nilai HPS tidak tersentuh
 *   PUT    /:id/hps                     {nilai, version}
 *   PUT    /:id/durasi                  {mulai, selesai, version}
 *   POST   /:id/tahap-selesai           {tahap, version}: tahap = tahap aktif (0–3); Persiapan (4 butir), Pemilihan (2 jenis), Kontrak (4 butir),
 *                                        Pelaksanaan (kick off, rapat pengendalian, BAST semua termin) wajib lengkap
 *   Bagian D: butir berkas kontrak (berversi) dan adendum (+ adendumId) hanya saat tahap ≥ 2; rute Kontrak di pengadaan-kontrak.js.
 *
 * KUNCI: baris paket (FOR UPDATE) selalu lebih dulu. Objek berkas disimpan SEBELUM transaksi (R6C).
 */

export const MIN_SPH = 3
const MAKS_SPH = 50
const MAKS_BERKAS = 200
const BUTIR = Object.freeze(['sph', 'spektek', 'hps', 'kualif', 'tawar', 'kontrak', 'adendum'])
/** Bagian D: butir berkas tahap Kontrak (tahap 2); `adendum` wajib adendumId. */
const BUTIR_KONTRAK = Object.freeze(['kontrak', 'adendum'])
/** Bagian C: butir berkas tahap Pemilihan (tahap 1). */
const BUTIR_PEMILIHAN = Object.freeze(['kualif', 'tawar'])
/**
 * Bagian G (pemilik 2026-12-12: "dokumen-dokumen lainnya itu bisa lebih dari satu"): butir yang berupa DAFTAR dokumen — unggah tanpa
 * gantiId = dokumen baru, dengan gantiId = versi baru dokumen itu (induk_id, 099). Dihapus per dokumen lewat DELETE /:id/berkas/:id.
 */
const BUTIR_DAFTAR = Object.freeze(['spektek', 'hps', 'kontrak', 'kualif', 'tawar'])
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const LABEL_BUTIR = Object.freeze({ sph: 'SPH', spektek: 'spesifikasi teknis', hps: 'HPS', durasi: 'durasi pengadaan', kualif: 'dokumen kualifikasi', tawar: 'dokumen penawaran',
  kontrak: 'dokumen kontrak', adendum: 'addendum kontrak' })

/** Kelengkapan butir Persiapan dalam SQL (dipakai rumus progres dan tahap-selesai). `p` = alias paket. */
export function lengkapSql(p = 'p') {
  return {
    sph: `((SELECT count(*) FROM sdl_sumda_pengadaan_sph s WHERE s.paket_id=${p}.id AND s.dihapus_at IS NULL
             AND EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_berkas b WHERE b.sph_id=s.id)) >= ${MIN_SPH})`,
    spektek: `EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_berkas b WHERE b.paket_id=${p}.id AND b.butir='spektek' AND b.dihapus_at IS NULL)`,
    hps: `(EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_persiapan x WHERE x.paket_id=${p}.id AND x.hps_nilai IS NOT NULL)
             AND EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_berkas b WHERE b.paket_id=${p}.id AND b.butir='hps' AND b.dihapus_at IS NULL))`,
    durasi: `EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_persiapan x WHERE x.paket_id=${p}.id AND x.durasi_mulai IS NOT NULL)`,
  }
}

/** Bagian C: kelengkapan tahap Pemilihan = satu PDF per dokumen. */
export function lengkapPemilihanSql(p = 'p') {
  const ada = (b) => `EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_berkas b WHERE b.paket_id=${p}.id AND b.butir='${b}' AND b.dihapus_at IS NULL)`
  return { kualif: ada('kualif'), tawar: ada('tawar') }
}

/**
 * K-P7 + U2: progres paket dihitung, bukan diisi. Selesai = 100; tahap aktif t > 0 = t × 20 (tahap sebelumnya selesai);
 * tahap 0 = 5% per butir Persiapan yang lengkap. Satu rumus untuk paket lama dan baru (tanpa migrasi data).
 */
export function progresSql(p = 'p') {
  const l = lengkapSql(p)
  const m = lengkapPemilihanSql(p)
  // Bagian C: tahap Pemilihan aktif = 20 + 10 per dokumen (kualifikasi, penawaran).
  const k = lengkapKontrakSql(p)
  // Bagian D: tahap Kontrak aktif = 40 + 5 per butir (dokumen, tanggal, nilai, termin).
  const e = lengkapPelaksanaanSql(p)
  // Bagian E: tahap Pelaksanaan aktif = 60 + 5 kick off + 5 rapat pengendalian + 0–10 sebanding termin yang sudah ber-BAST.
  return `(CASE WHEN ${p}.status='Selesai' THEN 100 WHEN ${p}.tahap=1 THEN 20+10*((${m.kualif})::int+(${m.tawar})::int)
    WHEN ${p}.tahap=2 THEN 40+5*((${k.dokumen})::int+(${k.tanggal})::int+(${k.nilai})::int+(${k.termin})::int)
    WHEN ${p}.tahap=3 THEN 60+5*((${e.kickoff})::int+(${e.pengendalian})::int)+(${e.bastPoin})
    WHEN ${p}.tahap=4 THEN 80+10*(${serahTerimaAdaSql(p)})::int
    WHEN ${p}.tahap>1 THEN ${p}.tahap*20
    ELSE 5*((${l.sph})::int+(${l.spektek})::int+(${l.hps})::int+(${l.durasi})::int) END)`
}

/** Tulis ulang kolom fisik = rumus progres (kolom tetap terisi untuk konsumen lama). Dipanggil di dalam transaksi. */
export async function segarkanProgres(c, id) {
  await c.query(`UPDATE sdl_sumda_pengadaan p SET fisik=${progresSql('p')} WHERE p.id=$1::uuid`, [id])
}

const petaBerkas = (b) => ({
  id: b.id, versi: b.versi, filename: b.filename, size: b.size_bytes, uploadedAt: b.created_at, uploadedByName: b.display_name ?? '',
})

/** Isian Persiapan + status tahap untuk detail paket. `item` = paket hasil mapPaket. */
export async function muatPersiapan(q, id, item) {
  const sph = (await q.query(
    `SELECT id::text,penyedia,nomor,tanggal::text AS tanggal,nilai::text AS nilai FROM sdl_sumda_pengadaan_sph
      WHERE paket_id=$1::uuid AND dihapus_at IS NULL ORDER BY created_at,id`, [id])).rows
  const berkas = (await q.query(
    `SELECT b.id::text,b.butir,b.sph_id::text AS sph_id,b.induk_id::text AS induk_id,b.versi,b.filename,b.size_bytes,b.created_at,b.keterangan,u.display_name
       FROM sdl_sumda_pengadaan_berkas b LEFT JOIN sdl_users u ON u.id=b.created_by
      WHERE b.paket_id=$1::uuid AND b.dihapus_at IS NULL ORDER BY b.versi DESC, b.created_at DESC`, [id])).rows
  // Urutan unggah ditetapkan di SQL (created_at bisa berupa string dari driver; jangan dibandingkan di JS).
  const urutUnggah = new Map((await q.query(
    `SELECT id::text FROM sdl_sumda_pengadaan_berkas WHERE paket_id=$1::uuid AND dihapus_at IS NULL ORDER BY created_at, id`, [id])).rows.map((r, i) => [r.id, i]))
  const prs = (await q.query(
    `SELECT hps_nilai::text AS hps,durasi_mulai::text AS mulai,durasi_selesai::text AS selesai
       FROM sdl_sumda_pengadaan_persiapan WHERE paket_id=$1::uuid`, [id])).rows[0]
  const ts = (await q.query(
    `SELECT t.tahap,t.selesai_at,u.display_name FROM sdl_sumda_pengadaan_tahap_selesai t
       LEFT JOIN sdl_users u ON u.id=t.selesai_by WHERE t.paket_id=$1::uuid`, [id])).rows
  const versiDari = (pred) => berkas.filter(pred).map(petaBerkas)
  const daftarSph = sph.map((s) => ({ ...s, versi: versiDari((b) => b.sph_id === s.id) }))
  // Versi PDF spektek/HPS dinomori ulang dari yang aktif (sama dengan PDF kontrak; setelah dihapus lalu diunggah, mulai v1 lagi).
  const urutUlang = (v) => v.map((x, j) => ({ ...x, versi: v.length - j }))
  const spektek = urutUlang(versiDari((b) => b.butir === 'spektek'))
  const hpsVersi = urutUlang(versiDari((b) => b.butir === 'hps'))
  const daftarDari = (butir) => kelompokDokumen(berkas.filter((b) => b.butir === butir), urutUnggah, petaBerkas)
  const lengkap = {
    sph: daftarSph.filter((s) => s.versi.length > 0).length >= MIN_SPH,
    spektek: spektek.length > 0,
    hps: prs?.hps != null && hpsVersi.length > 0,
    durasi: prs?.mulai != null,
  }
  const jumlahLengkap = Object.values(lengkap).filter(Boolean).length
  // C2: dokumen Pemilihan = daftar (terlama dulu). C3: tiap dokumen punya versi PDF (baris induk + pengganti, terbaru dulu, dinomori ulang).
  const dokumen = berkas.filter((b) => BUTIR_PEMILIHAN.includes(b.butir) && b.induk_id === null)
    .sort((x, y) => urutUnggah.get(x.id) - urutUnggah.get(y.id))
    .map((b) => ({ id: b.id, jenis: b.butir, keterangan: b.keterangan ?? '',
      versi: urutUlang(versiDari((v) => v.id === b.id || v.induk_id === b.id)) }))
  const lengkapPemilihan = { kualif: dokumen.some((x) => x.jenis === 'kualif'), tawar: dokumen.some((x) => x.jenis === 'tawar') }
  const jumlahPemilihan = Object.values(lengkapPemilihan).filter(Boolean).length
  return {
    pemilihan: {
      dokumen, lengkap: lengkapPemilihan, jumlahLengkap: jumlahPemilihan, jumlahButir: 2,
      bisaSelesai: item.tahap === 1 && jumlahPemilihan === 2 && !['Selesai', 'Dibatalkan'].includes(item.status),
    },
    persiapan: {
      minSph: MIN_SPH, sph: daftarSph, spektek: { versi: spektek, dokumen: daftarDari('spektek') },
      hps: { nilai: prs?.hps ?? null, versi: hpsVersi, dokumen: daftarDari('hps') },
      durasi: prs?.mulai ? { mulai: prs.mulai, selesai: prs.selesai } : null,
      lengkap, jumlahLengkap, jumlahButir: 4,
      bisaSelesai: item.tahap === 0 && jumlahLengkap === 4 && !['Selesai', 'Dibatalkan'].includes(item.status),
    },
    tahapSelesai: [0, 1, 2, 3].map((t) => {
      const r = ts.find((x) => x.tahap === t)
      const selesai = t < item.tahap
      return { tahap: t, selesai, pada: selesai && r ? r.selesai_at : null, oleh: selesai && r ? (r.display_name ?? '') : '', dataLama: selesai && !r }
    }),
  }
}

/** Pasang rute Persiapan pada router paket. `d` = alat bersama milik pengadaan.js. */
export function pasangPersiapan(router, d) {
  const { pool, store, evidenceKey, json, handle, need, needRead, kunci, naikVersi, riwayat, audit, versi, nilaiRupiah, ambil, TAHAP } = d

  /** Kunci paket + tolak paket Dibatalkan; versi paket dicocokkan bila diberikan. */
  async function kunciAktif(c, id, version = null) {
    const k = await kunci(c, id)
    if (version !== null && k.version !== version) throw new HttpError(409, 'version_conflict')
    if (k.status === 'Dibatalkan') throw new HttpError(409, 'status_tidak_sesuai')
    return k
  }

  function isiSph(b) {
    const tgl = tanggal(b.tanggal, 2000, 2100)
    if (!tgl) throw new HttpError(400, 'invalid_input')
    return { penyedia: teks(b.penyedia, 2, 200), nomor: teks(b.nomor, 0, 100), tanggal: tgl, nilai: nilaiRupiah(b.nilai) }
  }

  async function sphAktif(c, id, sphId, lock = false) {
    const r = await c.query(
      `SELECT penyedia FROM sdl_sumda_pengadaan_sph WHERE id=$1::uuid AND paket_id=$2::uuid AND dihapus_at IS NULL${lock ? ' FOR UPDATE' : ''}`, [sphId, id])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    return r.rows[0]
  }

  router.post('/:id/sph', json, handle(async (req, res) => {
    await need(req, d.P.manage)
    const id = idParam(req.params.id)
    const v = isiSph(body(req, ['penyedia', 'nomor', 'tanggal', 'nilai']))
    const out = await withTransaction(pool, async (c) => {
      await kunciAktif(c, id)
      const n = (await c.query('SELECT count(*)::int AS n FROM sdl_sumda_pengadaan_sph WHERE paket_id=$1::uuid AND dihapus_at IS NULL', [id])).rows[0].n
      if (n >= MAKS_SPH) throw new HttpError(409, 'batas_sph')
      const sphId = (await c.query(
        `INSERT INTO sdl_sumda_pengadaan_sph(paket_id,penyedia,nomor,tanggal,nilai,created_by,updated_by)
         VALUES($1::uuid,$2,$3,$4,$5::numeric,$6,$6) RETURNING id::text`, [id, v.penyedia, v.nomor, v.tanggal, v.nilai, req.actor])).rows[0].id
      await naikVersi(c, id, req.actor)
      await riwayat(c, id, 'ubah', `SPH ditambahkan: ${v.penyedia}`, '', req.actor)
      await audit(c, req.actor, 'subbagsumda.pengadaan.persiapan.sph.add', id, { jumlah: n + 1 })
      return { id: sphId, item: await ambil(c, id) }
    })
    respond(res, 201, out)
  }))

  router.patch('/:id/sph/:sphId', json, handle(async (req, res) => {
    await need(req, d.P.manage)
    const id = idParam(req.params.id); const sphId = idParam(req.params.sphId)
    const b = body(req, ['penyedia', 'nomor', 'tanggal', 'nilai', 'version'])
    const version = versi(b.version)
    const v = isiSph(b)
    const item = await withTransaction(pool, async (c) => {
      await kunciAktif(c, id, version)
      await sphAktif(c, id, sphId, true)
      await c.query(
        `UPDATE sdl_sumda_pengadaan_sph SET penyedia=$3,nomor=$4,tanggal=$5,nilai=$6::numeric,updated_by=$7,updated_at=now()
          WHERE id=$1::uuid AND paket_id=$2::uuid`, [sphId, id, v.penyedia, v.nomor, v.tanggal, v.nilai, req.actor])
      await naikVersi(c, id, req.actor)
      await riwayat(c, id, 'ubah', `SPH diperbarui: ${v.penyedia}`, '', req.actor)
      await audit(c, req.actor, 'subbagsumda.pengadaan.persiapan.sph.update', id, { version: version + 1 })
      return ambil(c, id)
    })
    respond(res, 200, { item })
  }))

  router.delete('/:id/sph/:sphId', handle(async (req, res) => {
    await need(req, d.P.manage)
    const id = idParam(req.params.id); const sphId = idParam(req.params.sphId)
    const item = await withTransaction(pool, async (c) => {
      const k = await kunciAktif(c, id)
      const s = await sphAktif(c, id, sphId, true)
      await c.query('UPDATE sdl_sumda_pengadaan_sph SET dihapus_at=now(),dihapus_by=$3 WHERE id=$1::uuid AND paket_id=$2::uuid', [sphId, id, req.actor])
      if (k.tahap > 0) {
        // U1: Persiapan yang sudah ditandai selesai tidak boleh menjadi tidak lengkap (transaksi dibatalkan).
        const ok = (await c.query(`SELECT ${lengkapSql('p').sph} AS ok FROM sdl_sumda_pengadaan p WHERE p.id=$1::uuid`, [id])).rows[0].ok
        if (!ok) throw new HttpError(409, 'persiapan_terkunci')
      }
      await naikVersi(c, id, req.actor)
      await segarkanProgres(c, id)
      await riwayat(c, id, 'ubah', `SPH dihapus: ${s.penyedia}`, '', req.actor)
      await audit(c, req.actor, 'subbagsumda.pengadaan.persiapan.sph.delete', id)
      return ambil(c, id)
    })
    respond(res, 200, { item })
  }))

  /** Hak diperiksa SEBELUM body dibaca (403 mendahului 413); paket harus ada sebelum unggahan dibaca. */
  router.post('/:id/berkas', handle(async (req, res) => {
    await need(req, d.P.manage)
    const id = idParam(req.params.id)
    if ((await pool.query('SELECT 1 FROM sdl_sumda_pengadaan WHERE id=$1::uuid', [id])).rowCount !== 1) throw new HttpError(404, 'not_found')
    const { blob, filename, sealed, digest, fields } = await bacaPdf(req, evidenceKey)
    for (const k of Object.keys(fields)) if (!['butir', 'sphId', 'keterangan', 'adendumId', 'gantiId'].includes(k)) throw new HttpError(400, 'invalid_input')
    const butir = fields.butir
    if (typeof butir !== 'string' || !BUTIR.includes(butir)) throw new HttpError(400, 'invalid_input')
    // sphId adalah isian body, bukan path: bentuk salah = 400 (bukan 404 seperti idParam).
    if (butir === 'sph' && (typeof fields.sphId !== 'string' || !UUID_RE.test(fields.sphId))) throw new HttpError(400, 'invalid_input')
    const sphId = butir === 'sph' ? fields.sphId : null
    if (butir !== 'sph' && fields.sphId !== undefined) throw new HttpError(400, 'invalid_input')
    // Bagian D: adendumId wajib untuk butir adendum, dilarang untuk butir lain (format salah = 400).
    if (butir === 'adendum' && (typeof fields.adendumId !== 'string' || !UUID_RE.test(fields.adendumId))) throw new HttpError(400, 'invalid_input')
    if (butir !== 'adendum' && fields.adendumId !== undefined) throw new HttpError(400, 'invalid_input')
    const adendumId = butir === 'adendum' ? fields.adendumId : null
    // C2: keterangan hanya untuk dokumen Pemilihan.
    if (fields.keterangan !== undefined && !BUTIR_PEMILIHAN.includes(butir)) throw new HttpError(400, 'invalid_input')
    // C3 + G: gantiId (butir daftar) = PDF versi baru untuk dokumen yang sudah ada; keterangan tetap milik dokumen (ubah lewat PATCH).
    if (fields.gantiId !== undefined && (!BUTIR_DAFTAR.includes(butir) || typeof fields.gantiId !== 'string' || !UUID_RE.test(fields.gantiId) ||
      fields.keterangan !== undefined)) throw new HttpError(400, 'invalid_input')
    const gantiId = fields.gantiId ?? null
    const keterangan = BUTIR_PEMILIHAN.includes(butir) && !gantiId ? teks(fields.keterangan, 0, 200) : null
    const out = await simpanLampiran(store, 'sdl_sumda_pengadaan_berkas', sealed, (s) => withTransaction(pool, async (c) => {
      const k = await kunciAktif(c, id)
      // Bagian C: dokumen Pemilihan baru boleh setelah Persiapan ditandai selesai (tahap berikut tidak mulai sebelum itu).
      if (BUTIR_PEMILIHAN.includes(butir) && k.tahap < 1) throw new HttpError(409, 'tahap_belum_dimulai')
      if (BUTIR_KONTRAK.includes(butir) && k.tahap < 2) throw new HttpError(409, 'tahap_belum_dimulai')
      const adendum = adendumId ? (await c.query(
        'SELECT nomor FROM sdl_sumda_pengadaan_adendum WHERE id=$1::uuid AND paket_id=$2::uuid AND dihapus_at IS NULL', [adendumId, id])).rows[0] : null
      if (adendumId && !adendum) throw new HttpError(404, 'not_found')
      const sph = sphId ? await sphAktif(c, id, sphId) : null
      const induk = gantiId ? (await c.query(
        `SELECT butir FROM sdl_sumda_pengadaan_berkas WHERE id=$1::uuid AND paket_id=$2::uuid AND induk_id IS NULL AND dihapus_at IS NULL
            AND butir=ANY($3::text[]) FOR UPDATE`, [gantiId, id, BUTIR_DAFTAR])).rows[0] : null
      if (gantiId && !induk) throw new HttpError(404, 'not_found')
      if (induk && induk.butir !== butir) throw new HttpError(400, 'invalid_input')
      // Bagian E: berkas Pelaksanaan punya batas sendiri (per rapat / per termin), tidak ikut menghabiskan batas ini.
      const n = (await c.query(
        "SELECT count(*)::int AS n FROM sdl_sumda_pengadaan_berkas WHERE paket_id=$1::uuid AND butir NOT IN ('paparan','dokumentasi','bast')", [id])).rows[0].n
      if (n >= MAKS_BERKAS) throw new HttpError(409, 'batas_berkas')
      const ke = (await c.query(
        `SELECT coalesce(max(versi),0)+1 AS v FROM sdl_sumda_pengadaan_berkas WHERE paket_id=$1::uuid AND butir=$2
            AND sph_id IS NOT DISTINCT FROM $3::uuid`, [id, butir, sphId])).rows[0].v
      const berkasId = (await c.query(
        `INSERT INTO sdl_sumda_pengadaan_berkas(paket_id,butir,sph_id,versi,filename,size_bytes,sha256,body,storage_key,created_by,keterangan,adendum_id,induk_id)
         VALUES($1::uuid,$2,$3::uuid,$4,$5,$6,$7,$8,$9,$10,$11,$12::uuid,$13::uuid) RETURNING id::text`,
        [id, butir, sphId, ke, filename, blob.length, digest, s.body, s.storageKey, req.actor, keterangan, adendumId, gantiId])).rows[0].id
      await naikVersi(c, id, req.actor)
      await segarkanProgres(c, id)
      const Label = `${LABEL_BUTIR[butir][0].toUpperCase()}${LABEL_BUTIR[butir].slice(1)}`
      await riwayat(c, id, 'berkas_unggah', gantiId ? `${Label} diganti (PDF baru): ${filename}`
        : BUTIR_DAFTAR.includes(butir) ? `${Label} ditambahkan: ${filename}`
        : `PDF ${sph ? `SPH ${sph.penyedia}` : adendum ? `addendum${adendum.nomor ? ` ${adendum.nomor}` : ''}` : LABEL_BUTIR[butir]} versi ${ke}`, keterangan ?? '', req.actor)
      await audit(c, req.actor, 'subbagsumda.pengadaan.persiapan.berkas.add', id, { butir, versi: ke, ...(gantiId ? { ganti: true } : {}) })
      return { id: berkasId, versi: ke, sha256: digest, item: await ambil(c, id) }
    }))
    respond(res, 201, out)
  }))

  router.get('/:id/berkas/:berkasId', handle(async (req, res) => {
    await needRead(req)
    const id = idParam(req.params.id); const berkasId = idParam(req.params.berkasId)
    if (Object.keys(req.query).length) throw new HttpError(400, 'invalid_input')
    const r = await pool.query(
      'SELECT butir,versi,filename,sha256,body,storage_key FROM sdl_sumda_pengadaan_berkas WHERE id=$1::uuid AND paket_id=$2::uuid', [berkasId, id])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    const plain = await bukaPdfDari(store, 'sdl_sumda_pengadaan_berkas', r.rows[0], evidenceKey)
    pasangHeaderUnduh(res, r.rows[0].filename)
    await withTransaction(pool, (c) => audit(c, req.actor, 'subbagsumda.pengadaan.persiapan.berkas.download', id, { butir: r.rows[0].butir, versi: r.rows[0].versi }))
    res.status(200).end(plain)
  }))

  /** C3: ubah keterangan dokumen Pemilihan (id dokumen = baris induk). */
  router.patch('/:id/berkas/:berkasId', json, handle(async (req, res) => {
    await need(req, d.P.manage)
    const id = idParam(req.params.id); const berkasId = idParam(req.params.berkasId)
    const b = body(req, ['keterangan', 'version'])
    const version = versi(b.version)
    const keterangan = teks(b.keterangan, 0, 200)
    const item = await withTransaction(pool, async (c) => {
      await kunciAktif(c, id, version)
      const r = await c.query(
        `SELECT butir,induk_id FROM sdl_sumda_pengadaan_berkas WHERE id=$1::uuid AND paket_id=$2::uuid AND dihapus_at IS NULL FOR UPDATE`, [berkasId, id])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      const { butir } = r.rows[0]
      if (!BUTIR_PEMILIHAN.includes(butir) || r.rows[0].induk_id !== null) throw new HttpError(409, 'status_tidak_sesuai')
      await c.query('UPDATE sdl_sumda_pengadaan_berkas SET keterangan=$3 WHERE id=$1::uuid AND paket_id=$2::uuid', [berkasId, id, keterangan || null])
      await naikVersi(c, id, req.actor)
      await riwayat(c, id, 'ubah', `Keterangan ${LABEL_BUTIR[butir]} diperbarui`, keterangan, req.actor)
      await audit(c, req.actor, 'subbagsumda.pengadaan.persiapan.berkas.update', id, { butir, version: version + 1 })
      return ambil(c, id)
    })
    respond(res, 200, { item })
  }))

  /** C2: hapus lunak satu dokumen Pemilihan. PDF tetap tersimpan (riwayat/audit); butir Persiapan tidak bisa dihapus (versi). */
  router.delete('/:id/berkas/:berkasId', handle(async (req, res) => {
    await need(req, d.P.manage)
    const id = idParam(req.params.id); const berkasId = idParam(req.params.berkasId)
    if (Object.keys(req.query).length) throw new HttpError(400, 'invalid_input')
    const item = await withTransaction(pool, async (c) => {
      const k = await kunciAktif(c, id)
      const r = await c.query(
        `SELECT butir,filename,induk_id FROM sdl_sumda_pengadaan_berkas WHERE id=$1::uuid AND paket_id=$2::uuid AND dihapus_at IS NULL FOR UPDATE`, [berkasId, id])
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      const { butir, filename } = r.rows[0]
      // Hanya butir daftar (G), dan lewat id dokumennya (baris induk), bukan id salah satu versi pengganti.
      if (!BUTIR_DAFTAR.includes(butir) || r.rows[0].induk_id !== null) throw new HttpError(409, 'status_tidak_sesuai')
      if (butir === 'kontrak' && k.tahap < 2) throw new HttpError(409, 'tahap_belum_dimulai')
      await c.query(`UPDATE sdl_sumda_pengadaan_berkas SET dihapus_at=now(),dihapus_by=$3
                      WHERE paket_id=$2::uuid AND (id=$1::uuid OR induk_id=$1::uuid) AND dihapus_at IS NULL`, [berkasId, id, req.actor])
      // Seperti U1/K-D7: tahap yang sudah ditandai selesai tidak boleh kehilangan satu-satunya dokumen butir itu (transaksi dibatalkan).
      const kunciButir = BUTIR_PEMILIHAN.includes(butir) ? { lewat: k.tahap > 1, sql: lengkapPemilihanSql('p')[butir], galat: 'pemilihan_terkunci' }
        : butir === 'kontrak' ? { lewat: k.tahap > 2 || k.status === 'Selesai', sql: lengkapKontrakSql('p').dokumen, galat: 'kontrak_terkunci' }
          : { lewat: k.tahap > 0, sql: lengkapSql('p')[butir], galat: 'persiapan_terkunci' }
      if (kunciButir.lewat) {
        const ok = (await c.query(`SELECT ${kunciButir.sql} AS ok FROM sdl_sumda_pengadaan p WHERE p.id=$1::uuid`, [id])).rows[0].ok
        if (!ok) throw new HttpError(409, kunciButir.galat)
      }
      await naikVersi(c, id, req.actor)
      await segarkanProgres(c, id)
      await riwayat(c, id, 'ubah', `${LABEL_BUTIR[butir][0].toUpperCase()}${LABEL_BUTIR[butir].slice(1)} dihapus: ${filename}`, '', req.actor)
      await audit(c, req.actor, 'subbagsumda.pengadaan.persiapan.berkas.delete', id, { butir })
      return ambil(c, id)
    })
    respond(res, 200, { item })
  }))

  /** Upsert satu kolom isian Persiapan (HPS / durasi). */
  async function simpanIsian(req, res, kolom, nilai, ringkas, event) {
    const item = await withTransaction(pool, async (c) => {
      await kunciAktif(c, req.params.id, nilai.version)
      const set = Object.keys(kolom)
      const args = Object.values(kolom)
      await c.query(
        `INSERT INTO sdl_sumda_pengadaan_persiapan(paket_id,${set.join(',')},updated_by) VALUES($1::uuid,${set.map((_, i) => `$${i + 3}`).join(',')},$2)
         ON CONFLICT(paket_id) DO UPDATE SET ${set.map((k) => `${k}=EXCLUDED.${k}`).join(',')},updated_by=EXCLUDED.updated_by,updated_at=now()`,
        [req.params.id, req.actor, ...args])
      await naikVersi(c, req.params.id, req.actor)
      await segarkanProgres(c, req.params.id)
      await riwayat(c, req.params.id, 'ubah', ringkas, '', req.actor)
      await audit(c, req.actor, event, req.params.id, { version: nilai.version + 1 })
      return ambil(c, req.params.id)
    })
    respond(res, 200, { item })
  }

  router.put('/:id/hps', json, handle(async (req, res) => {
    await need(req, d.P.manage)
    req.params.id = idParam(req.params.id)
    const b = body(req, ['nilai', 'version'])
    const version = versi(b.version)
    const nilai = nilaiRupiah(b.nilai)
    await simpanIsian(req, res, { hps_nilai: nilai }, { version }, 'Nilai HPS diperbarui', 'subbagsumda.pengadaan.persiapan.hps')
  }))

  /** Pemilik 2026-12-12: hapus PDF spektek/HPS. Semua versi aktif dihapus lunak (riwayat & audit tetap); U1 berlaku setelah Persiapan selesai. */
  function ruteHapusPdf(path, butir) {
    router.delete(path, handle(async (req, res) => {
      await need(req, d.P.manage)
      const id = idParam(req.params.id)
      if (Object.keys(req.query).length) throw new HttpError(400, 'invalid_input')
      const item = await withTransaction(pool, async (c) => {
        const k = await kunciAktif(c, id)
        const r = await c.query(
          `UPDATE sdl_sumda_pengadaan_berkas SET dihapus_at=now(),dihapus_by=$3
            WHERE paket_id=$1::uuid AND butir=$2 AND dihapus_at IS NULL RETURNING filename,versi`, [id, butir, req.actor])
        if (r.rowCount === 0) throw new HttpError(404, 'not_found')
        if (k.tahap > 0) {
          const ok = (await c.query(`SELECT ${lengkapSql('p')[butir]} AS ok FROM sdl_sumda_pengadaan p WHERE p.id=$1::uuid`, [id])).rows[0].ok
          if (!ok) throw new HttpError(409, 'persiapan_terkunci')
        }
        const baru = r.rows.reduce((a, x) => (x.versi > a.versi ? x : a))
        await naikVersi(c, id, req.actor)
        await segarkanProgres(c, id)
        await riwayat(c, id, 'ubah', `PDF ${LABEL_BUTIR[butir]} dihapus: ${baru.filename}`, '', req.actor)
        await audit(c, req.actor, 'subbagsumda.pengadaan.persiapan.berkas.delete', id, { butir, jumlah: r.rowCount })
        return ambil(c, id)
      })
      respond(res, 200, { item })
    }))
  }
  ruteHapusPdf('/:id/spektek', 'spektek')
  ruteHapusPdf('/:id/hps/dokumen', 'hps')

  router.put('/:id/durasi', json, handle(async (req, res) => {
    await need(req, d.P.manage)
    req.params.id = idParam(req.params.id)
    const b = body(req, ['mulai', 'selesai', 'version'])
    const version = versi(b.version)
    const mulai = tanggal(b.mulai, 2000, 2100)
    const selesai = tanggal(b.selesai, 2000, 2100)
    if (!mulai || !selesai) throw new HttpError(400, 'invalid_input')
    if (selesai < mulai) throw new HttpError(400, 'durasi_terbalik')
    await simpanIsian(req, res, { durasi_mulai: mulai, durasi_selesai: selesai }, { version },
      `Durasi pengadaan ${mulai} s.d. ${selesai}`, 'subbagsumda.pengadaan.persiapan.durasi')
  }))

  /** K-P8/K-P10/K-P11: satu-satunya jalan maju tahap. Tahap 0 wajib 4 butir lengkap; tahap tidak bisa dibuka kembali. */
  router.post('/:id/tahap-selesai', json, handle(async (req, res) => {
    await need(req, d.P.manage)
    const id = idParam(req.params.id)
    const b = body(req, ['tahap', 'version'])
    const version = versi(b.version)
    if (!Number.isSafeInteger(b.tahap) || b.tahap < 0 || b.tahap > 4) throw new HttpError(400, 'invalid_input')
    const item = await withTransaction(pool, async (c) => {
      const k = await kunciAktif(c, id, version)
      if (k.status === 'Selesai') throw new HttpError(409, 'status_tidak_sesuai')
      if (k.tahap !== b.tahap) throw new HttpError(409, 'tahap_tidak_sesuai')
      if (b.tahap === 0) {
        const l = lengkapSql('p')
        const r = (await c.query(
          `SELECT ${l.sph} AS sph,${l.spektek} AS spektek,${l.hps} AS hps,${l.durasi} AS durasi FROM sdl_sumda_pengadaan p WHERE p.id=$1::uuid`, [id])).rows[0]
        const kurang = Object.keys(r).filter((x) => r[x] !== true)
        if (kurang.length) throw new HttpError(409, 'persiapan_belum_lengkap', { kurang })
      }
      if (b.tahap === 1) {
        const m = lengkapPemilihanSql('p')
        const r = (await c.query(`SELECT ${m.kualif} AS kualif,${m.tawar} AS tawar FROM sdl_sumda_pengadaan p WHERE p.id=$1::uuid`, [id])).rows[0]
        const kurang = Object.keys(r).filter((x) => r[x] !== true)
        if (kurang.length) throw new HttpError(409, 'pemilihan_belum_lengkap', { kurang })
      }
      if (b.tahap === 2) {
        const l = lengkapKontrakSql('p')
        const r = (await c.query(
          `SELECT ${l.dokumen} AS dokumen,${l.tanggal} AS tanggal,${l.nilai} AS nilai,${l.termin} AS termin FROM sdl_sumda_pengadaan p WHERE p.id=$1::uuid`, [id])).rows[0]
        const kurang = Object.keys(r).filter((x) => r[x] !== true)
        if (kurang.length) throw new HttpError(409, 'kontrak_belum_lengkap', { kurang })
      }
      // Bagian F: Serah Terima cukup BAST; menandainya selesai menutup paket (Selesai, 100%, tanggal serah terima = hari ini WIB).
      if (b.tahap === 4) {
        const ok = (await c.query(`SELECT ${serahTerimaAdaSql('p')} AS ok FROM sdl_sumda_pengadaan p WHERE p.id=$1::uuid`, [id])).rows[0].ok
        if (!ok) throw new HttpError(409, 'serah_terima_belum_lengkap', { kurang: ['bast'] })
        await c.query(
          `UPDATE sdl_sumda_pengadaan SET status='Selesai',fisik=100,tanggal_serah_terima=(now() AT TIME ZONE 'Asia/Jakarta')::date,
                  updated_by=$2,updated_at=now(),version=version+1 WHERE id=$1::uuid`, [id, req.actor])
        await riwayat(c, id, 'serah_terima', 'Tahap Serah Terima ditandai selesai: paket selesai', '', req.actor)
        await audit(c, req.actor, 'subbagsumda.pengadaan.serah_terima', id, { status: 'Selesai', tahap: 4, fisik: 100, version: version + 1, lewat: 'tahap' })
        return ambil(c, id)
      }
      if (b.tahap === 3) {
        const l = lengkapPelaksanaanSql('p')
        const r = (await c.query(
          `SELECT ${l.kickoff} AS kickoff,${l.pengendalian} AS pengendalian,${l.bast} AS bast FROM sdl_sumda_pengadaan p WHERE p.id=$1::uuid`, [id])).rows[0]
        const kurang = Object.keys(r).filter((x) => r[x] !== true)
        if (kurang.length) throw new HttpError(409, 'pelaksanaan_belum_lengkap', { kurang })
      }
      await c.query(
        `UPDATE sdl_sumda_pengadaan SET tahap=tahap+1,status=CASE WHEN status='Persiapan' THEN 'Berjalan' ELSE status END,
                updated_by=$2,updated_at=now(),version=version+1 WHERE id=$1::uuid`, [id, req.actor])
      await c.query('INSERT INTO sdl_sumda_pengadaan_tahap_selesai(paket_id,tahap,selesai_by) VALUES($1::uuid,$2,$3)', [id, b.tahap, req.actor])
      await segarkanProgres(c, id)
      await riwayat(c, id, 'progres', `Tahap ${TAHAP[b.tahap]} ditandai selesai`, '', req.actor)
      await audit(c, req.actor, 'subbagsumda.pengadaan.tahap_selesai', id, { tahap: b.tahap, version: version + 1 })
      return ambil(c, id)
    })
    respond(res, 200, { item })
  }))
}
