import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { HARI_INI, HttpError, UUID_RE, body, cariNomorSql, idParam, makeHandle, permit, tanggal, teks } from './umum.js'

/**
 * R5H40: Subbagsumda — Satyalancana Pengabdian. Migrasi 083. EXPRESS SAJA. Dokumen: docs/R5H40-SUMDA-SATYALANCANA.md.
 *
 *   GET    /api/v1/subbagsumda/satyalancana/capabilities
 *   GET    /api/v1/subbagsumda/satyalancana/calon?tahun=&jenis=&kategori=&bagian=&pangkat=&q=&page=&size=   dari Master (K5)
 *   GET    /api/v1/subbagsumda/satyalancana/rekap?tahun=                                                    K13
 *   GET    /api/v1/subbagsumda/satyalancana?tahun=&jenis=&bagian=&q=&page=&size=                            register
 *   POST   /api/v1/subbagsumda/satyalancana              catat penerimaan + sl_N='Ada' di Master (K7)
 *   GET    /api/v1/subbagsumda/satyalancana/:id
 *   PATCH  /api/v1/subbagsumda/satyalancana/:id          koreksi Kep (K12)
 *   DELETE /api/v1/subbagsumda/satyalancana/:id?version= arsip; Master TIDAK dibalik (K12)
 *
 * OTORISASI: bukan Engine A/B — PERMIT_SQL Subbagsumda (umum.js), diputus di SQL SEBELUM body/kueri diurai.
 * sl.read = calon, register, rekap. sl.manage = catat/koreksi/arsip dan mengisi HANYA kolom sl_N jenis itu di Master
 * bila masih kosong (tanpa personel.update, K7). R dan M tidak saling menurunkan.
 * DATA SENSITIF: nomor Kep dan keterangan tidak pernah masuk audit, riwayat, log, atau badan galat.
 * TANGGAL: semua aritmetika tahun di SQL (T9/R2: 29 Feb + N tahun → 28 Feb bila bukan kabisat).
 */

const P = { read: 'subbagsumda.sl.read', manage: 'subbagsumda.sl.manage' }
export const JENIS_SL = Object.freeze([8, 16, 24, 32])
/** Peta konstanta jenis → kolom Master. Kolom TIDAK PERNAH berasal dari masukan (selalu lewat peta ini). */
const KOLOM_SL = Object.freeze({ 8: 'sl_8', 16: 'sl_16', 24: 'sl_24', 32: 'sl_32' })
export const KATEGORI_CALON = Object.freeze(['baru', 'tertunggak'])
const UKURAN_HALAMAN = new Set([10, 25, 50, 100])
const MAKS_RIWAYAT = 200
const TAHUN_MIN = 2000
const TAHUN_MAKS = 2100
/** Review R5H40 S1: tanggal Kep paling jauh hari ini (WIB) + toleransi ini; selebihnya 400 kep_masa_depan. */
const KEP_TOLERANSI_HARI = 30
export const TAHUN_INI_SQL = `extract(year FROM ${HARI_INI})::int`

export const handle = makeHandle({ sdl_sumda_satyalancana_aktif_uq: 'duplicate_sl' })

/** R1: Polri = jenis 'Polri', atau jenis kosong tanpa NIP (fallback sama dengan KGB). */
export const POLRI_SQL = (a) => `coalesce(${a}.jenis, CASE WHEN nullif(btrim(${a}.nip),'') IS NOT NULL THEN 'PNS' ELSE 'Polri' END)='Polri'`
/** K2: dasar hitung = TMT MDS bila terisi, selain itu TMT pangkat pertama (kolom lama tmt_dinas). */
const DASAR_SQL = (a) => `coalesce(${a}.tmt_mds, ${a}.tmt_dinas)`
const SL_JENIS_SQL = (a, j) => `CASE ${j} WHEN 8 THEN ${a}.sl_8 WHEN 16 THEN ${a}.sl_16 WHEN 24 THEN ${a}.sl_24 ELSE ${a}.sl_32 END`
/** R7: jenis yang lebih tinggi sudah terisi di Master (data Master perlu dirapikan). */
const LEBIH_TINGGI_SQL = (a, j) => `CASE ${j} WHEN 8 THEN (${a}.sl_16<>'' OR ${a}.sl_24<>'' OR ${a}.sl_32<>'')
  WHEN 16 THEN (${a}.sl_24<>'' OR ${a}.sl_32<>'') WHEN 24 THEN ${a}.sl_32<>'' ELSE FALSE END`

/* ------------------------------------------------------------------------------------ calon (K5, K6, K10) */

/**
 * SATU-SATUNYA rumus calon: dipakai daftar, rekap, dashboard, dan ekspor `satyalancana-calon`. `t` = ekspresi SQL
 * tahun T (parameter atau TAHUN_INI_SQL). CTE `c0` = personel Polri Aktif belum diarsip; CTE `c` = satu baris per
 * (personel, jenis) yang memenuhi syarat per 1 Juli T, kolom sl_N kosong, dan tanpa catatan register aktif.
 */
export function calonWith(t) {
  return `WITH c0 AS (
    SELECT p.id, p.nrp, p.nip, p.nama, p.pangkat, coalesce(rm.short_name, p.pangkat) AS pangkat_label, p.unit_kerja, p.version,
           p.tanda_kehormatan, p.tanggal_pensiun, p.sl_8, p.sl_16, p.sl_24, p.sl_32, ${DASAR_SQL('p')} AS tanggal_dasar,
           CASE WHEN p.tmt_mds IS NOT NULL THEN 'tmt_mds' ELSE 'tmt_pangkat_pertama' END AS dasar
      FROM sdl_sumda_personel p
      LEFT JOIN sdl_polri_rank_master rm ON rm.code=p.pangkat
     WHERE p.deleted_at IS NULL AND p.status='Aktif' AND ${POLRI_SQL('p')}
  ), c AS (
    SELECT c0.*, s.jenis, (c0.tanggal_dasar + make_interval(years => s.jenis))::date AS tanggal_memenuhi,
           CASE WHEN c0.tanggal_dasar > make_date((${t}) - 1 - s.jenis, 7, 1) THEN 'baru' ELSE 'tertunggak' END AS kategori,
           extract(year FROM age(make_date(${t}, 7, 1), c0.tanggal_dasar))::int AS masa_dinas_tahun,
           ${LEBIH_TINGGI_SQL('c0', 's.jenis')} AS lebih_tinggi_ada,
           (c0.tanggal_pensiun IS NOT NULL AND c0.tanggal_pensiun < make_date(${t}, 7, 1)) AS pensiun_sebelum_patokan
      FROM c0 CROSS JOIN (VALUES (8), (16), (24), (32)) AS s(jenis)
     WHERE c0.tanggal_dasar IS NOT NULL AND c0.tanggal_dasar <= make_date((${t}) - s.jenis, 7, 1)
       AND ${SL_JENIS_SQL('c0', 's.jenis')}=''
       AND NOT EXISTS(SELECT 1 FROM sdl_sumda_satyalancana r WHERE r.personel_id=c0.id AND r.jenis=s.jenis AND r.deleted_at IS NULL)
  )`
}

/** Filter calon (sudah divalidasi) -> WHERE atas CTE `c`. */
export function filterCalon(f, args) {
  const w = ['TRUE']
  const tambah = (v, expr) => { args.push(v); w.push(expr(`$${args.length}`)) }
  if (f.jenis) tambah(f.jenis, (n) => `c.jenis=${n}::int`)
  if (f.kategori) tambah(f.kategori, (n) => `c.kategori=${n}`)
  if (f.bagian) tambah(f.bagian, (n) => `c.unit_kerja=${n}`)
  if (f.pangkat) tambah(f.pangkat, (n) => `c.pangkat=${n}`)
  if (f.q) tambah(`%${f.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`, (n) => `(c.nama ILIKE ${n} OR ${cariNomorSql('c', n)})`)
  return w.join(' AND ')
}

export const URUT_CALON = 'ORDER BY c.jenis, c.tanggal_memenuhi, lower(c.nama), c.id'

const jenisSah = (raw) => {
  const j = typeof raw === 'string' && /^\d{1,2}$/.test(raw) ? Number(raw) : typeof raw === 'number' ? raw : NaN
  if (!JENIS_SL.includes(j)) throw new HttpError(400, 'invalid_input')
  return j
}

const tahunSah = (raw) => {
  const t = typeof raw === 'string' && /^\d{4}$/.test(raw) ? Number(raw) : NaN
  if (!(t >= TAHUN_MIN && t <= TAHUN_MAKS)) throw new HttpError(400, 'invalid_input')
  return t
}

/** Kueri calon -> filter tervalidasi. Kunci lain -> 400. */
export function bacaFilterCalon(query, tambahan = []) {
  const f = {}
  for (const [k, v] of Object.entries(query)) {
    if (!['tahun', 'jenis', 'kategori', 'bagian', 'pangkat', 'q', ...tambahan].includes(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
  }
  if (query.tahun) f.tahun = tahunSah(query.tahun)
  if (query.jenis) f.jenis = jenisSah(query.jenis)
  if (query.kategori) { if (!KATEGORI_CALON.includes(query.kategori)) throw new HttpError(400, 'invalid_input'); f.kategori = query.kategori }
  f.bagian = teks(query.bagian ?? '', 0, 200)
  f.pangkat = teks(query.pangkat ?? '', 0, 200)
  f.q = teks(query.q ?? '', 0, 100)
  return f
}

export const KOLOM_CALON = `c.id::text, c.nrp, c.nip, c.nama, c.pangkat, c.pangkat_label, c.unit_kerja, c.version, c.tanda_kehormatan,
  c.jenis, c.dasar, c.tanggal_dasar::text AS tanggal_dasar, c.tanggal_memenuhi::text AS tanggal_memenuhi, c.kategori,
  c.masa_dinas_tahun, c.lebih_tinggi_ada, c.pensiun_sebelum_patokan, c.tanggal_pensiun::text AS tanggal_pensiun`

function mapCalon(r) {
  return {
    personel: {
      id: r.id, nrp: r.nrp ?? '', nip: r.nip ?? '', nama: r.nama, pangkat: r.pangkat, pangkatLabel: r.pangkat_label ?? '',
      bagian: r.unit_kerja, version: r.version,
    },
    jenis: r.jenis, dasar: r.dasar, tanggalDasar: r.tanggal_dasar, tanggalMemenuhi: r.tanggal_memenuhi, kategori: r.kategori,
    masaDinasTahun: r.masa_dinas_tahun, tandaKehormatan: r.tanda_kehormatan, jenisLebihTinggiAda: r.lebih_tinggi_ada === true,
    pensiunSebelumPatokan: r.pensiun_sebelum_patokan === true, tanggalPensiun: r.tanggal_pensiun ?? '',
  }
}

/** Ringkas calon per jenis × kategori untuk tahun `t` (ekspresi SQL) + jumlah personel Polri Aktif tanpa dasar hitung. */
async function ringkasCalon(c, t, args = []) {
  const rows = (await c.query(`${calonWith(t)} SELECT jenis, kategori, count(*)::int AS n FROM c GROUP BY 1, 2`, args)).rows
  const tanpa = (await c.query(
    `SELECT count(*)::int AS n FROM sdl_sumda_personel p
      WHERE p.deleted_at IS NULL AND p.status='Aktif' AND ${POLRI_SQL('p')} AND ${DASAR_SQL('p')} IS NULL`)).rows[0].n
  const out = Object.fromEntries(JENIS_SL.map((j) => [j, { baru: 0, tertunggak: 0 }]))
  for (const r of rows) out[r.jenis][r.kategori] = r.n
  return { perJenis: out, belumAdaTmt: tanpa }
}

/**
 * R4: angka kartu dashboard = jumlah baris calon (personel × jenis) tahun berjalan (dipakai personel.js).
 * Review R5H40 S4: transaksi READ ONLY dengan statement_timeout, sama dengan jalur baca router.
 */
const JUMLAH_CALON_SQL = `${calonWith(TAHUN_INI_SQL)} SELECT count(*)::int AS n FROM c`
export const jumlahCalonSl = (pool) => bacaSaja(pool, async (c) => (await c.query(JUMLAH_CALON_SQL)).rows[0].n)

/* ------------------------------------------------------------------------------------ register (K7, K11, K12) */

const KOLOM = `r.id::text, r.personel_id::text AS personel_id, r.jenis, r.nama, r.nrp, r.nip, r.pangkat,
  coalesce(rm.short_name, r.pangkat) AS pangkat_label, r.bagian, r.kep_nomor, r.kep_tanggal::text AS kep_tanggal, r.keterangan,
  r.version, r.created_at, r.updated_at, cu.display_name AS created_name, uu.display_name AS updated_name`
const DARI = `FROM sdl_sumda_satyalancana r
  LEFT JOIN sdl_polri_rank_master rm ON rm.code=r.pangkat
  LEFT JOIN sdl_users cu ON cu.id=r.created_by LEFT JOIN sdl_users uu ON uu.id=r.updated_by`

export function mapSl(r) {
  return {
    id: r.id, personelId: r.personel_id, jenis: r.jenis, nama: r.nama, nrp: r.nrp ?? '', nip: r.nip ?? '', pangkat: r.pangkat,
    pangkatLabel: r.pangkat_label ?? '', bagian: r.bagian, kepNomor: r.kep_nomor, kepTanggal: r.kep_tanggal, keterangan: r.keterangan,
    version: r.version, createdAt: r.created_at, createdByName: r.created_name ?? '', updatedAt: r.updated_at,
    updatedByName: r.updated_name ?? '',
  }
}

async function ambil(c, id) {
  const r = await c.query(`SELECT ${KOLOM} ${DARI} WHERE r.id=$1::uuid AND r.deleted_at IS NULL`, [id])
  if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
  return mapSl(r.rows[0])
}

/** Audit tanpa nilai: hanya kunci daftar putih (nomor Kep dan keterangan tidak pernah ikut). */
export async function auditSl(c, actor, event, subject, meta = {}) {
  const out = {}
  for (const k of ['fields', 'version', 'jenis', 'masterDiisi']) if (Object.hasOwn(meta, k)) out[k] = meta[k]
  await c.query('INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
    [actor, event, 'subbagsumda.satyalancana', subject, out])
}

async function riwayat(c, id, peristiwa, fields, masterDiisi, oleh) {
  await c.query('INSERT INTO sdl_sumda_satyalancana_riwayat(sl_id,peristiwa,fields,master_diisi,oleh) VALUES($1::uuid,$2,$3::text[],$4,$5)',
    [id, peristiwa, fields, masterDiisi, oleh])
}

export const FIELD_ISIAN = ['kepNomor', 'kepTanggal', 'keterangan']

function nilaiIsian(b) {
  const v = {
    kepNomor: teks(b.kepNomor, 1, 100),
    kepTanggal: tanggal(b.kepTanggal, 1960, 2100),
    keterangan: teks(b.keterangan, 0, 200),
  }
  if (!v.kepTanggal) throw new HttpError(400, 'invalid_input')
  return v
}

/**
 * K11: penjaga data fiktif — dasar hitung ada dan dasar + N tahun > 1 Juli tahun tanggal Kep → 400 belum_memenuhi.
 * Dihitung di SQL (29 Feb aman). Tanpa dasar hitung → boleh (data lama).
 */
async function cekMemenuhi(c, personelId, jenis, kepTanggal) {
  const r = (await c.query(
    `SELECT (${DASAR_SQL('p')} IS NOT NULL AND ${DASAR_SQL('p')} > make_date(extract(year FROM $2::date)::int - $3::int, 7, 1)) AS belum
       FROM sdl_sumda_personel p WHERE p.id=$1::uuid`, [personelId, kepTanggal, jenis])).rows[0]
  if (r?.belum) throw new HttpError(400, 'belum_memenuhi')
}

/** Review R5H40 S1: Kep bertanggal jauh di masa depan akan mengisi Master tanpa bisa dibalik (K12) → tolak. */
async function cekKepMasaDepan(c, kepTanggal) {
  const r = (await c.query(`SELECT $1::date > ${HARI_INI} + $2::int AS lewat`, [kepTanggal, KEP_TOLERANSI_HARI])).rows[0]
  if (r.lewat) throw new HttpError(400, 'kep_masa_depan')
}

/**
 * Review R5H40 S2: pemegang sl.manage tanpa sl.read tidak menerima data personel/Kep lewat jawaban tulis —
 * hanya id dan version (cukup untuk koreksi/arsip berikutnya) serta keadaan kolom Master.
 */
const jawabTulis = (item, bolehBaca) => (bolehBaca ? item : { id: item.id, version: item.version })

/* ------------------------------------------------------------------------------------ rekap (K13, R9) */

export async function rekapSlData(db, tengah) {
  const tahun = [tengah - 1, tengah, tengah + 1]
  const per = (await db.query(
    `SELECT jenis, extract(year FROM kep_tanggal)::int AS tahun, count(*)::int AS n FROM sdl_sumda_satyalancana
      WHERE deleted_at IS NULL AND kep_tanggal >= make_date($1::int - 1, 1, 1) AND kep_tanggal < make_date($1::int + 2, 1, 1)
      GROUP BY 1, 2`, [tengah])).rows
  const perJenis = JENIS_SL.map((jenis) => {
    const perTahun = tahun.map((t) => per.find((r) => r.jenis === jenis && r.tahun === t)?.n ?? 0)
    return { jenis, perTahun, total: perTahun.reduce((s, v) => s + v, 0) }
  })
  const totPer = tahun.map((_, i) => perJenis.reduce((s, b) => s + b.perTahun[i], 0))
  const calon = await ringkasCalon(db, '$1::int', [tengah])
  // K13: sl_N terisi di Master tanpa catatan register aktif. R9: register aktif yang kolom Master-nya kosong lagi.
  const selisih = (await db.query(
    `SELECT s.jenis,
            (SELECT count(*)::int FROM sdl_sumda_personel p WHERE p.deleted_at IS NULL AND ${SL_JENIS_SQL('p', 's.jenis')}<>''
                AND NOT EXISTS(SELECT 1 FROM sdl_sumda_satyalancana r WHERE r.personel_id=p.id AND r.jenis=s.jenis AND r.deleted_at IS NULL)) AS tanpa_kep,
            (SELECT count(*)::int FROM sdl_sumda_satyalancana r JOIN sdl_sumda_personel p ON p.id=r.personel_id
              WHERE r.deleted_at IS NULL AND r.jenis=s.jenis AND ${SL_JENIS_SQL('p', 's.jenis')}='') AS tanpa_master
       FROM (VALUES (8), (16), (24), (32)) AS s(jenis)`)).rows
  return {
    tahun, perJenis, total: { perTahun: totPer, total: totPer.reduce((s, v) => s + v, 0) },
    calon: calon.perJenis, belumAdaTmt: calon.belumAdaTmt,
    tanpaCatatanKep: Object.fromEntries(selisih.map((r) => [r.jenis, r.tanpa_kep])),
    registerTanpaMaster: Object.fromEntries(selisih.map((r) => [r.jenis, r.tanpa_master])),
  }
}

/* ------------------------------------------------------------------------------------ router */

const halaman = (query) => {
  const page = query.page === undefined ? 1 : parseGoInt(String(query.page))
  const size = query.size === undefined ? 25 : parseGoInt(String(query.size))
  if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size)) throw new HttpError(400, 'invalid_input')
  return { page, size }
}

/** Transaksi baca dengan batas waktu (pola review R5H39 D4). */
const bacaSaja = (pool, fn) => withTransaction(pool, async (c) => {
  await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
  await c.query("SET LOCAL statement_timeout = '5s'")
  return fn(c)
})

export function createSumdaSatyalancanaRouter({ pool }) {
  const router = Router()
  const json = rawBody(BODY_LIMITS.SUMDA)
  const { can, need } = permit(pool)

  router.get('/capabilities', handle(async (req, res) => {
    const [read, manage, ekspor] = await Promise.all([P.read, P.manage, 'subbagsumda.laporan.export'].map((k) => can(req.actor, k)))
    const tahunIni = (await pool.query(`SELECT ${TAHUN_INI_SQL} AS t`)).rows[0].t
    respond(res, 200, {
      canRead: read, canManage: manage, canExport: read && ekspor, jenis: JENIS_SL, patokan: '07-01', tahunIni,
      opsi: { kategori: KATEGORI_CALON },
    })
  }))

  router.get('/calon', handle(async (req, res) => {
    await need(req, P.read)
    const f = bacaFilterCalon(req.query, ['page', 'size'])
    const { page, size } = halaman(req.query)
    const out = await bacaSaja(pool, async (c) => {
      const tahun = f.tahun ?? (await c.query(`SELECT ${TAHUN_INI_SQL} AS t`)).rows[0].t
      const ringkas = await ringkasCalon(c, '$1::int', [tahun])
      const args = [tahun]
      const w = filterCalon(f, args)
      const total = (await c.query(`${calonWith('$1::int')} SELECT count(*)::int AS n FROM c WHERE ${w}`, args)).rows[0].n
      const rows = (await c.query(`${calonWith('$1::int')} SELECT ${KOLOM_CALON} FROM c WHERE ${w} ${URUT_CALON}
        LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
      return { tahun, ringkas, total, rows }
    })
    respond(res, 200, {
      tahun: out.tahun, ringkas: { ...out.ringkas.perJenis, belumAdaTmt: out.ringkas.belumAdaTmt },
      items: out.rows.map(mapCalon), total: out.total, page, size,
    })
  }))

  router.get('/rekap', handle(async (req, res) => {
    await need(req, P.read)
    for (const [k, v] of Object.entries(req.query)) if (k !== 'tahun' || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
    respond(res, 200, await bacaSaja(pool, async (c) => {
      const tengah = req.query.tahun ? tahunSah(req.query.tahun) : (await c.query(`SELECT ${TAHUN_INI_SQL} AS t`)).rows[0].t
      return rekapSlData(c, tengah)
    }))
  }))

  router.get('/', handle(async (req, res) => {
    await need(req, P.read)
    for (const [k, v] of Object.entries(req.query)) {
      if (!['tahun', 'jenis', 'bagian', 'q', 'page', 'size'].includes(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
    }
    const { page, size } = halaman(req.query)
    const args = []
    const w = ['r.deleted_at IS NULL']
    const tambah = (v, expr) => { args.push(v); w.push(expr(`$${args.length}`)) }
    if (req.query.tahun) tambah(tahunSah(req.query.tahun), (n) => `extract(year FROM r.kep_tanggal)=${n}`)
    if (req.query.jenis) tambah(jenisSah(req.query.jenis), (n) => `r.jenis=${n}::int`)
    const bagian = teks(req.query.bagian ?? '', 0, 200)
    if (bagian) tambah(bagian, (n) => `r.bagian=${n}`)
    const q = teks(req.query.q ?? '', 0, 100)
    if (q) tambah(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`, (n) => `(r.nama ILIKE ${n} OR ${cariNomorSql('r', n)} OR r.kep_nomor ILIKE ${n})`)
    const where = w.join(' AND ')
    const { total, rows } = await bacaSaja(pool, async (c) => {
      const total = (await c.query(`SELECT count(*)::int AS n FROM sdl_sumda_satyalancana r WHERE ${where}`, args)).rows[0].n
      const rows = (await c.query(`SELECT ${KOLOM} ${DARI} WHERE ${where}
        ORDER BY r.kep_tanggal DESC, lower(r.nama), r.jenis, r.id LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
      return { total, rows }
    })
    respond(res, 200, { items: rows.map(mapSl), total, page, size })
  }))

  router.post('/', json, handle(async (req, res) => {
    await need(req, P.manage)
    const b = body(req, ['personelId', 'jenis', ...FIELD_ISIAN])
    if (typeof b.personelId !== 'string' || !UUID_RE.test(b.personelId)) throw new HttpError(400, 'invalid_input')
    if (typeof b.jenis !== 'number') throw new HttpError(400, 'invalid_input')
    const jenis = jenisSah(b.jenis)
    const v = nilaiIsian(b)
    const kolom = KOLOM_SL[jenis]
    const out = await withTransaction(pool, async (c) => {
      // Kunci personel lebih dulu (pola R5H39 T14), baru register.
      const p = (await c.query(
        `SELECT id::text, nama, nrp, nip, pangkat, unit_kerja, version, deleted_at, ${POLRI_SQL('sdl_sumda_personel')} AS polri
           FROM sdl_sumda_personel WHERE id=$1::uuid FOR NO KEY UPDATE`, [b.personelId])).rows[0]
      if (!p) throw new HttpError(404, 'not_found')
      if (p.deleted_at) throw new HttpError(409, 'personel_terarsip')
      if (!p.polri) throw new HttpError(400, 'bukan_polri')
      await cekKepMasaDepan(c, v.kepTanggal)
      await cekMemenuhi(c, p.id, jenis, v.kepTanggal)
      const id = (await c.query(
        `INSERT INTO sdl_sumda_satyalancana(personel_id,jenis,nama,nrp,nip,pangkat,bagian,kep_nomor,kep_tanggal,keterangan,created_by,updated_by)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11) RETURNING id::text`,
        [p.id, jenis, p.nama, p.nrp, p.nip, p.pangkat ?? '', p.unit_kerja ?? '', v.kepNomor, v.kepTanggal, v.keterangan, req.actor])).rows[0].id
      // K7/R5: hanya kolom jenis ini, hanya bila masih kosong ('Sudah'/'Ada' tidak ditimpa).
      const isi = await c.query(
        `UPDATE sdl_sumda_personel SET ${kolom}='Ada', updated_by=$2, updated_at=now(), version=version+1
          WHERE id=$1::uuid AND deleted_at IS NULL AND ${kolom}=''`, [p.id, req.actor])
      const masterDiisi = isi.rowCount === 1
      await riwayat(c, id, 'catat', [], masterDiisi, req.actor)
      await auditSl(c, req.actor, 'subbagsumda.satyalancana.create', id, { jenis, masterDiisi })
      let master = null
      if (masterDiisi) {
        // Event personel.update yang sama dengan formulir Master — nama field saja.
        await c.query('INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
          [req.actor, 'subbagsumda.personel.update', 'subbagsumda.personel', p.id, { fields: [`sl${jenis}`], version: p.version + 1 }])
        const r = (await c.query(`SELECT ${kolom} AS sl, version FROM sdl_sumda_personel WHERE id=$1::uuid`, [p.id])).rows[0]
        master = { sl: r.sl, version: r.version }
      }
      return { item: await ambil(c, id), master }
    })
    respond(res, 201, { item: jawabTulis(out.item, await can(req.actor, P.read)), master: out.master })
  }))

  router.get('/:id', handle(async (req, res) => {
    await need(req, P.read)
    const id = idParam(req.params.id)
    const out = await bacaSaja(pool, async (c) => {
      const item = await ambil(c, id)
      const p = (await c.query(`SELECT ${KOLOM_SL[item.jenis]} AS sl, version FROM sdl_sumda_personel WHERE id=$1::uuid`, [item.personelId])).rows[0]
      const hist = (await c.query(
        `SELECT h.peristiwa, h.fields, h.master_diisi, u.display_name, h.pada FROM sdl_sumda_satyalancana_riwayat h
           LEFT JOIN sdl_users u ON u.id=h.oleh WHERE h.sl_id=$1::uuid ORDER BY h.id DESC LIMIT ${MAKS_RIWAYAT + 1}`, [id])).rows
      return { item, p, hist }
    })
    respond(res, 200, {
      item: out.item,
      personel: out.p ? { sl: out.p.sl, version: out.p.version } : null,
      riwayat: out.hist.slice(0, MAKS_RIWAYAT).map((h) => ({ peristiwa: h.peristiwa, fields: h.fields, masterDiisi: h.master_diisi, oleh: h.display_name ?? '', pada: h.pada })),
      riwayatTerpotong: out.hist.length > MAKS_RIWAYAT,
    })
  }))

  router.patch('/:id', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, [...FIELD_ISIAN, 'version'])
    if (!Number.isSafeInteger(b.version) || b.version < 1) throw new HttpError(400, 'invalid_input')
    const v = nilaiIsian(b)
    const item = await withTransaction(pool, async (c) => {
      const cur = (await c.query(
        `SELECT id::text, personel_id::text AS personel_id, jenis, version, kep_nomor AS "kepNomor", kep_tanggal::text AS "kepTanggal", keterangan
           FROM sdl_sumda_satyalancana WHERE id=$1::uuid AND deleted_at IS NULL FOR UPDATE`, [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== b.version) throw new HttpError(409, 'version_conflict')
      const fields = FIELD_ISIAN.filter((f) => cur[f] !== v[f])
      if (v.kepTanggal !== cur.kepTanggal) await cekKepMasaDepan(c, v.kepTanggal)
      // K11 juga saat tahun Kep diubah.
      if (v.kepTanggal.slice(0, 4) !== cur.kepTanggal.slice(0, 4)) await cekMemenuhi(c, cur.personel_id, cur.jenis, v.kepTanggal)
      if (fields.length) {
        await c.query(
          `UPDATE sdl_sumda_satyalancana SET kep_nomor=$2, kep_tanggal=$3, keterangan=$4, updated_by=$5, updated_at=now(), version=version+1
            WHERE id=$1::uuid`, [id, v.kepNomor, v.kepTanggal, v.keterangan, req.actor])
        await riwayat(c, id, 'koreksi', fields, false, req.actor)
        await auditSl(c, req.actor, 'subbagsumda.satyalancana.update', id, { fields, version: b.version + 1 })
      }
      return ambil(c, id)
    })
    respond(res, 200, { item: jawabTulis(item, await can(req.actor, P.read)) })
  }))

  router.delete('/:id', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    for (const k of Object.keys(req.query)) if (k !== 'version') throw new HttpError(400, 'invalid_input')
    const version = typeof req.query.version === 'string' && /^\d{1,9}$/.test(req.query.version) ? Number(req.query.version) : NaN
    if (!(version >= 1)) throw new HttpError(400, 'invalid_input')
    await withTransaction(pool, async (c) => {
      const cur = (await c.query('SELECT version, jenis FROM sdl_sumda_satyalancana WHERE id=$1::uuid AND deleted_at IS NULL FOR UPDATE', [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== version) throw new HttpError(409, 'version_conflict')
      await c.query('UPDATE sdl_sumda_satyalancana SET deleted_at=now(), updated_by=$2, updated_at=now(), version=version+1 WHERE id=$1::uuid', [id, req.actor])
      await riwayat(c, id, 'arsip', [], false, req.actor)
      await auditSl(c, req.actor, 'subbagsumda.satyalancana.archive', id, { jenis: cur.jenis, version: version + 1 })
    })
    res.set('Cache-Control', 'no-store')
    res.status(204).end()
  }))

  return router
}
