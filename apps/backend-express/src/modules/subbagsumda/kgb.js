import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import {
  AMBANG_HARI, BULAN_PENSIUN, KGB_MAKS, MKG_MAKS, SIKLUS_TAHUN, STATUS_JADWAL, TANDA_JADWAL, URUTAN_KELOMPOK,
  kelompokPangkat, kgbMaksSql, normalKgb, tambahTahun,
} from './kgb-aturan.js'
import { pasangImporKgb } from './kgb-impor.js'
import { GalatBaris, pangkatPns, pangkatPolri } from './personel-normalisasi.js'
import { HARI_INI, HttpError, UUID_RE, body, cariNomorSql, idParam, makeHandle, permit, tanggal, teks } from './umum.js'

/**
 * R5H39: Subbagsumda — KGB (kenaikan gaji berkala). Migrasi 081. EXPRESS SAJA. Dokumen: docs/R5H39-SUMDA-KGB.md.
 *
 *   GET    /api/v1/subbagsumda/kgb/capabilities
 *   GET    /api/v1/subbagsumda/kgb/jadwal?status=&bagian=&pangkat=&bulan=YYYY-MM&tanda=&q=&page=&size=   dari Master (K7)
 *   GET    /api/v1/subbagsumda/kgb/rekap?tahun=                                                            K12
 *   GET    /api/v1/subbagsumda/kgb/impor/contoh · POST /kgb/impor?mode=pratinjau|simpan                     K13 (kgb-impor.js)
 *   GET    /api/v1/subbagsumda/kgb?tahun=&bagian=&pangkat=&q=&page=&size=                                  register
 *   POST   /api/v1/subbagsumda/kgb                     catat KGB selesai (+ perbaruiMaster, K2)
 *   GET    /api/v1/subbagsumda/kgb/:id
 *   PATCH  /api/v1/subbagsumda/kgb/:id                 koreksi (Master tidak disentuh, K11)
 *   DELETE /api/v1/subbagsumda/kgb/:id?version=        arsip
 *
 * OTORISASI: bukan Engine A/B — PERMIT_SQL Subbagsumda (umum.js), diputus di SQL SEBELUM body/kueri diurai.
 * kgb.read = jadwal, register, rekap (termasuk nominal gaji, K5). kgb.manage = catat/koreksi/arsip dan memajukan
 * HANYA kolom tmt_kgb/kgb Master (tanpa personel.update, K2/K5). kgb.impor (+ read) = impor RAKAP.
 * DATA SENSITIF: gaji, nomor SK, dan keterangan tidak pernah masuk audit, riwayat, log, atau badan galat.
 * KUNCI: personel lebih dulu (FOR NO KEY UPDATE bila Master maju, FOR SHARE bila tidak), baru register.
 */

const P = { read: 'subbagsumda.kgb.read', manage: 'subbagsumda.kgb.manage', impor: 'subbagsumda.kgb.impor' }
const UKURAN_HALAMAN = new Set([10, 25, 50, 100])
const MAKS_RIWAYAT = 200
const BULAN_RE = /^\d{4}-(0[1-9]|1[0-2])$/
/**
 * Review D1 (pemilik 2026-12-06): batas `perbaruiMaster`, karena memajukan Master tanpa personel.update bisa menghapus
 * personel dari Jadwal. (1) TMT yang dicatat tidak lebih tua dari TMT KGB Master; (2) TMT KGB baru paling jauh
 * TMT + 3 tahun (siklus 2 tahun + 1 tahun penundaan); (3) SUDAH MAKSIMAL hanya bila MKG >= 26 (gaji pokok mentok di
 * MKG 27 PNS I, 32 Polri dan PNS III/IV, 33 PNS II). Hanya berlaku saat Master ikut maju.
 */
export const MAJU_MAKS_TAHUN = 3
export const MKG_MIN_MAKSIMAL = 26

export const handle = makeHandle({ sdl_sumda_kgb_aktif_uq: 'duplicate_kgb' })

/* ------------------------------------------------------------------------------------ jadwal (K7, R1, R2) */

/**
 * SATU-SATUNYA rumus jadwal: dipakai daftar, dashboard, dan ekspor `kgb-jadwal`. Menghasilkan CTE `j` berisi personel
 * Aktif (bukan SUDAH MAKSIMAL) + `status` + tanda notulen-17. `hari` = ekspresi tanggal WIB (verify menggantinya).
 */
export function jadwalWith(hari = HARI_INI) {
  return `WITH j0 AS (
    SELECT p.id, p.nrp, p.nip, p.nama, p.jenis, p.pangkat, coalesce(rm.short_name,p.pangkat) AS pangkat_label, p.unit_kerja,
           p.tmt_kgb, p.kgb, p.tanggal_pensiun, p.version, (p.tmt_kgb - ${hari}) AS sisa_hari,
           EXISTS(SELECT 1 FROM sdl_sumda_kgb k WHERE k.personel_id=p.id AND k.tmt=p.tmt_kgb AND k.deleted_at IS NULL) AS tercatat,
           (p.tmt_kgb IS NOT NULL AND p.tanggal_pensiun IS NOT NULL AND p.tmt_kgb <= p.tanggal_pensiun
              AND p.tmt_kgb >= (p.tanggal_pensiun - interval '${BULAN_PENSIUN} months')::date) AS menjelang_pensiun,
           (p.tmt_kgb IS NOT NULL AND p.tanggal_pensiun IS NOT NULL AND p.tmt_kgb > p.tanggal_pensiun) AS setelah_pensiun
      FROM sdl_sumda_personel p
      LEFT JOIN sdl_polri_rank_master rm ON p.jenis IS DISTINCT FROM 'PNS' AND rm.code=p.pangkat
     WHERE p.deleted_at IS NULL AND p.status='Aktif' AND NOT ${kgbMaksSql('p')}
  ), j AS (
    SELECT j0.*, CASE WHEN j0.tmt_kgb IS NULL THEN 'belum_ada_tmt' WHEN j0.tercatat THEN 'tercatat'
                      WHEN j0.sisa_hari < 0 THEN 'terlewat' WHEN j0.sisa_hari <= ${AMBANG_HARI} THEN 'jatuh_tempo'
                      ELSE 'akan_datang' END AS status
      FROM j0
  )`
}

/** Filter jadwal (sudah divalidasi) -> WHERE atas CTE `j`. */
export function filterJadwal(f, args) {
  const w = ['TRUE']
  const tambah = (v, expr) => { args.push(v); w.push(expr(`$${args.length}`)) }
  if (f.status) tambah(f.status, (n) => `j.status=${n}`)
  if (f.bagian) tambah(f.bagian, (n) => `j.unit_kerja=${n}`)
  if (f.pangkat) tambah(f.pangkat, (n) => `j.pangkat=${n}`)
  if (f.bulan) tambah(f.bulan, (n) => `to_char(j.tmt_kgb,'YYYY-MM')=${n}`)
  if (f.tanda === 'menjelang_pensiun') w.push('j.menjelang_pensiun')
  if (f.tanda === 'setelah_pensiun') w.push('j.setelah_pensiun')
  if (f.q) tambah(`%${f.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`, (n) => `(j.nama ILIKE ${n} OR ${cariNomorSql('j', n)})`)
  return w.join(' AND ')
}

/** Kueri jadwal -> filter tervalidasi. Kunci lain -> 400 (K7). */
export function bacaFilterJadwal(query, tambahan = []) {
  const f = {}
  for (const [k, v] of Object.entries(query)) {
    if (!['status', 'bagian', 'pangkat', 'bulan', 'tanda', 'q', ...tambahan].includes(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
  }
  if (query.status) { if (!STATUS_JADWAL.includes(query.status)) throw new HttpError(400, 'invalid_input'); f.status = query.status }
  if (query.tanda) { if (!TANDA_JADWAL.includes(query.tanda)) throw new HttpError(400, 'invalid_input'); f.tanda = query.tanda }
  if (query.bulan) { if (!BULAN_RE.test(query.bulan)) throw new HttpError(400, 'invalid_input'); f.bulan = query.bulan }
  f.bagian = teks(query.bagian ?? '', 0, 120)
  f.pangkat = teks(query.pangkat ?? '', 0, 40)
  f.q = teks(query.q ?? '', 0, 100)
  return f
}

const mkgAngka = (kgb) => (/^\d{1,2}$/.test(kgb ?? '') ? Number(kgb) : null)

function mapJadwal(r) {
  const tmt = r.tmt_kgb ?? ''
  const mkg = mkgAngka(r.kgb)
  return {
    personel: {
      id: r.id, nrp: r.nrp ?? '', nip: r.nip ?? '', nama: r.nama, jenis: r.jenis ?? '', pangkat: r.pangkat,
      pangkatLabel: r.pangkat_label ?? '', bagian: r.unit_kerja, version: r.version,
    },
    tmtKgb: tmt, mkg, kgb: r.kgb, sisaHari: r.sisa_hari ?? null, status: r.status, sudahTercatat: r.tercatat === true,
    menjelangPensiun: r.menjelang_pensiun === true, setelahPensiun: r.setelah_pensiun === true, tanggalPensiun: r.tanggal_pensiun ?? '',
    // K9: register memakai TMT/MKG Master (KGB yang sedang dicatat); usulan Master = + 2 tahun.
    usulan: tmt ? {
      tmt, mkg, berikutnya: tambahTahun(tmt, SIKLUS_TAHUN), mkgBerikutnya: mkg === null ? null : Math.min(mkg + SIKLUS_TAHUN, MKG_MAKS),
    } : null,
  }
}

const KOLOM_JADWAL = `j.id::text, j.nrp, j.nip, j.nama, j.jenis, j.pangkat, j.pangkat_label, j.unit_kerja, j.tmt_kgb::text AS tmt_kgb,
  j.kgb, j.tanggal_pensiun::text AS tanggal_pensiun, j.version, j.sisa_hari, j.tercatat, j.menjelang_pensiun, j.setelah_pensiun, j.status`
export const URUT_JADWAL = `ORDER BY (j.status='tercatat'), j.tmt_kgb NULLS LAST, lower(j.nama), j.id`

/** R5H39 K14: angka kartu dashboard (dipakai personel.js). */
export const RINGKAS_JADWAL_SQL = `${jadwalWith()} SELECT
  count(*) FILTER (WHERE status='jatuh_tempo')::int AS jatuh_tempo, count(*) FILTER (WHERE status='terlewat')::int AS terlewat FROM j`

/* ------------------------------------------------------------------------------------ register (K8–K11) */

const KOLOM = `k.id::text, k.personel_id::text AS personel_id, k.nama, k.nrp, k.nip, k.jenis, k.pangkat_kode,
  coalesce(rm.short_name, k.pangkat_kode) AS pangkat_label, k.pangkat_golongan, k.bagian, k.tmt::text AS tmt, k.mkg_tahun,
  k.gaji_lama, k.gaji_baru, k.kep_dari, k.kep_nomor, k.kep_tanggal::text AS kep_tanggal, k.kep_tmt::text AS kep_tmt, k.kep_mkg,
  k.berikutnya::text AS berikutnya, k.sudah_maksimal, k.sk_gaji_nomor, k.sk_gaji_tanggal::text AS sk_gaji_tanggal, k.keterangan,
  k.sumber, k.version, k.created_at, k.updated_at, cu.display_name AS created_name, uu.display_name AS updated_name`
const DARI = `FROM sdl_sumda_kgb k
  LEFT JOIN sdl_polri_rank_master rm ON k.jenis='Polri' AND rm.code=k.pangkat_kode
  LEFT JOIN sdl_users cu ON cu.id=k.created_by LEFT JOIN sdl_users uu ON uu.id=k.updated_by`

export function mapKgb(r) {
  return {
    id: r.id, personelId: r.personel_id, nama: r.nama, nrp: r.nrp ?? '', nip: r.nip ?? '', jenis: r.jenis,
    pangkatKode: r.pangkat_kode, pangkatLabel: r.pangkat_label, pangkatGolongan: r.pangkat_golongan, bagian: r.bagian,
    tmt: r.tmt, mkg: r.mkg_tahun, gajiLama: Number(r.gaji_lama), gajiBaru: Number(r.gaji_baru),
    kepDari: r.kep_dari, kepNomor: r.kep_nomor, kepTanggal: r.kep_tanggal ?? '', kepTmt: r.kep_tmt ?? '', kepMkg: r.kep_mkg,
    berikutnya: r.berikutnya ?? '', sudahMaksimal: r.sudah_maksimal === true, skGajiNomor: r.sk_gaji_nomor,
    skGajiTanggal: r.sk_gaji_tanggal ?? '', keterangan: r.keterangan, sumber: r.sumber, version: r.version,
    createdAt: r.created_at, createdByName: r.created_name ?? '', updatedAt: r.updated_at, updatedByName: r.updated_name ?? '',
  }
}

async function ambil(c, id) {
  const r = await c.query(`SELECT ${KOLOM} ${DARI} WHERE k.id=$1::uuid AND k.deleted_at IS NULL`, [id])
  if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
  return mapKgb(r.rows[0])
}

/** Audit tanpa nilai: hanya kunci daftar putih (K5). */
export async function auditKgb(c, actor, event, subject, meta = {}) {
  const out = {}
  for (const k of ['fields', 'version', 'sumber', 'masterMaju', 'baru', 'berubah', 'sama', 'galat', 'baris']) if (Object.hasOwn(meta, k)) out[k] = meta[k]
  await c.query('INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
    [actor, event, 'subbagsumda.kgb', subject, out])
}

async function riwayat(c, id, peristiwa, fields, masterMaju, oleh) {
  await c.query('INSERT INTO sdl_sumda_kgb_riwayat(kgb_id,peristiwa,fields,master_maju,oleh) VALUES($1::uuid,$2,$3::text[],$4,$5)',
    [id, peristiwa, fields, masterMaju, oleh])
}

/** Gaji: bilangan bulat aman (atau string digit) 1–1.000.000.000 (K3). */
function gaji(v) {
  const n = typeof v === 'string' && /^\d{1,10}$/.test(v) ? Number(v) : v
  if (!Number.isSafeInteger(n) || n < 1 || n > 1_000_000_000) throw new HttpError(400, 'invalid_input')
  return n
}

function mkgSah(v) {
  if (!Number.isSafeInteger(v) || v < 0 || v > MKG_MAKS) throw new HttpError(400, 'invalid_input')
  return v
}

/** Tanggal yang wajib tanggal 1 (TMT KGB). */
function tanggalSatu(v, wajib = true) {
  const t = tanggal(v, 1970, 2100)
  if (!t) { if (wajib) throw new HttpError(400, 'invalid_input'); return null }
  if (!t.endsWith('-01')) throw new HttpError(400, 'invalid_input')
  return t
}

export const FIELD_ISIAN = ['pangkatGolongan', 'bagian', 'tmt', 'mkg', 'gajiLama', 'gajiBaru', 'kepDari', 'kepNomor', 'kepTanggal',
  'kepTmt', 'kepMkg', 'berikutnya', 'sudahMaksimal', 'skGajiNomor', 'skGajiTanggal', 'keterangan']
/** Isian -> kolom DB (untuk diff koreksi; nama field = kunci API). */
const KOLOM_ISIAN = {
  pangkatGolongan: 'pangkat_golongan', bagian: 'bagian', tmt: 'tmt', mkg: 'mkg_tahun', gajiLama: 'gaji_lama', gajiBaru: 'gaji_baru',
  kepDari: 'kep_dari', kepNomor: 'kep_nomor', kepTanggal: 'kep_tanggal', kepTmt: 'kep_tmt', kepMkg: 'kep_mkg',
  berikutnya: 'berikutnya', sudahMaksimal: 'sudah_maksimal', skGajiNomor: 'sk_gaji_nomor', skGajiTanggal: 'sk_gaji_tanggal',
  keterangan: 'keterangan',
}

/** Isian register (K8/K9): validasi tanpa DB. */
function nilaiIsian(b) {
  const v = {
    pangkatGolongan: teks(b.pangkatGolongan, 2, 40),
    bagian: teks(b.bagian, 0, 200),
    tmt: tanggalSatu(b.tmt),
    mkg: mkgSah(b.mkg),
    gajiLama: gaji(b.gajiLama),
    gajiBaru: gaji(b.gajiBaru),
    kepDari: teks(b.kepDari, 0, 100),
    kepNomor: teks(b.kepNomor, 0, 100),
    kepTanggal: tanggal(b.kepTanggal, 1960, 2100),
    kepTmt: tanggal(b.kepTmt, 1960, 2100),
    kepMkg: teks(b.kepMkg, 0, 40),
    sudahMaksimal: b.sudahMaksimal === undefined ? false : b.sudahMaksimal,
    skGajiNomor: teks(b.skGajiNomor, 0, 100),
    skGajiTanggal: tanggal(b.skGajiTanggal, 1970, 2100),
    keterangan: teks(b.keterangan, 0, 100),
  }
  if (typeof v.sudahMaksimal !== 'boolean') throw new HttpError(400, 'invalid_input')
  if (v.gajiBaru < v.gajiLama) throw new HttpError(400, 'invalid_input')
  v.berikutnya = v.sudahMaksimal ? null : tanggalSatu(b.berikutnya)
  if (v.sudahMaksimal && b.berikutnya !== undefined && b.berikutnya !== null && b.berikutnya !== '') throw new HttpError(400, 'invalid_input')
  if (v.berikutnya && v.berikutnya <= v.tmt) throw new HttpError(400, 'invalid_input')
  return v
}

/** K2/R5: perbaruiMaster = {tmtKgb, kgb, personelVersion}, kunci lain -> 400. */
function nilaiMaster(m, isian) {
  if (m === undefined || m === null) return null
  if (typeof m !== 'object' || Array.isArray(m)) throw new HttpError(400, 'invalid_input')
  for (const k of Object.keys(m)) if (!['tmtKgb', 'kgb', 'personelVersion'].includes(k)) throw new HttpError(400, 'invalid_input')
  if (!Number.isSafeInteger(m.personelVersion) || m.personelVersion < 1) throw new HttpError(400, 'invalid_input')
  const kgb = normalKgb(typeof m.kgb === 'number' ? String(m.kgb) : m.kgb)
  if (kgb === null || kgb === '') throw new HttpError(400, 'invalid_input')
  if (isian.sudahMaksimal) {
    // R5: tmt_kgb Master tidak disentuh; kgb = SUDAH MAKSIMAL.
    if (kgb !== KGB_MAKS || (m.tmtKgb !== undefined && m.tmtKgb !== '' && m.tmtKgb !== null)) throw new HttpError(400, 'invalid_input')
    if (isian.mkg < MKG_MIN_MAKSIMAL) throw new HttpError(400, 'maksimal_terlalu_dini') // D1 (3)
    return { tmtKgb: null, kgb, personelVersion: m.personelVersion }
  }
  if (kgb === KGB_MAKS) throw new HttpError(400, 'invalid_input')
  const tmtKgb = tanggalSatu(m.tmtKgb)
  if (tmtKgb <= isian.tmt) throw new HttpError(400, 'invalid_input')
  if (tmtKgb > tambahTahun(isian.tmt, MAJU_MAKS_TAHUN)) throw new HttpError(400, 'master_terlalu_jauh') // D1 (2)
  return { tmtKgb, kgb, personelVersion: m.personelVersion }
}

/** Pangkat + golongan teks SK -> kode (Polri: rank master; PNS: golongan). Tidak cocok -> 400 invalid_rank. */
async function kodePangkat(c, jenis, teksPangkat) {
  if (jenis === 'PNS') {
    let g = null
    try { g = pangkatPns(teksPangkat, 'PANGKAT') } catch (e) { if (!(e instanceof GalatBaris)) throw e }
    if (!g) throw new HttpError(400, 'invalid_rank')
    return g
  }
  const kode = new Set((await c.query('SELECT code FROM sdl_polri_rank_master WHERE is_active')).rows.map((r) => r.code))
  const p = pangkatPolri(teksPangkat, kode)
  if (!p) throw new HttpError(400, 'invalid_rank')
  return p
}

/* ------------------------------------------------------------------------------------ rekap (K12, R8) */

export async function rekapKgbData(db, tengah) {
  const rows = (await db.query(
    `SELECT k.jenis, k.pangkat_kode, coalesce(rm.short_name, k.pangkat_kode) AS label, rm.sort_order, rm.rank_group,
            extract(year FROM coalesce(k.sk_gaji_tanggal, k.tmt))::int AS tahun, count(*)::int AS n,
            count(*) FILTER (WHERE k.sk_gaji_tanggal IS NULL)::int AS tanpa_sk
       FROM sdl_sumda_kgb k LEFT JOIN sdl_polri_rank_master rm ON k.jenis='Polri' AND rm.code=k.pangkat_kode
      WHERE k.deleted_at IS NULL AND coalesce(k.sk_gaji_tanggal, k.tmt) >= make_date($1::int - 1, 1, 1)
        AND coalesce(k.sk_gaji_tanggal, k.tmt) < make_date($1::int + 2, 1, 1)
      GROUP BY 1,2,3,4,5,6`, [tengah])).rows
  const tahun = [tengah - 1, tengah, tengah + 1]
  const kel = new Map()
  let tanpaSk = 0
  for (const r of rows) {
    tanpaSk += r.tanpa_sk
    const kode = kelompokPangkat(r.jenis, r.pangkat_kode, r.rank_group)
    if (!kel.has(kode)) kel.set(kode, new Map())
    const m = kel.get(kode)
    const kunci = `${r.jenis}:${r.pangkat_kode}`
    if (!m.has(kunci)) m.set(kunci, { pangkatKode: r.pangkat_kode, label: r.label, jenis: r.jenis, urut: r.sort_order ?? 0, perTahun: [0, 0, 0] })
    m.get(kunci).perTahun[tahun.indexOf(r.tahun)] += r.n
  }
  const jumlah = (xs) => xs.reduce((s, x) => s.map((v, i) => v + x.perTahun[i]), [0, 0, 0])
  const kelompok = URUTAN_KELOMPOK.filter((k) => kel.has(k)).map((kode) => {
    const baris = [...kel.get(kode).values()]
      .sort((a, b) => (a.jenis === 'Polri' ? b.urut - a.urut : b.pangkatKode.localeCompare(a.pangkatKode)))
      .map(({ urut: _u, jenis: _j, ...x }) => ({ ...x, total: x.perTahun.reduce((s, v) => s + v, 0) }))
    const sub = jumlah(baris)
    return { kode, baris, subtotal: { perTahun: sub, total: sub.reduce((s, v) => s + v, 0) } }
  })
  const tot = jumlah(kelompok.map((k) => k.subtotal))
  return { tahun, kelompok, total: { perTahun: tot, total: tot.reduce((s, v) => s + v, 0) }, tanpaSkGaji: tanpaSk }
}

/* ------------------------------------------------------------------------------------ router */

export function createSumdaKgbRouter({ pool }) {
  const router = Router()
  const json = rawBody(BODY_LIMITS.SUMDA)
  const { can, need } = permit(pool)

  router.get('/capabilities', handle(async (req, res) => {
    const [read, manage, impor, ekspor] = await Promise.all([P.read, P.manage, P.impor, 'subbagsumda.laporan.export'].map((k) => can(req.actor, k)))
    respond(res, 200, {
      canRead: read, canManage: manage, canImport: read && impor, canExport: read && ekspor,
      ambangHari: AMBANG_HARI, bulanPensiun: BULAN_PENSIUN, siklusTahun: SIKLUS_TAHUN, kgbMaksimal: KGB_MAKS,
      opsi: { status: STATUS_JADWAL, tanda: TANDA_JADWAL },
    })
  }))

  router.get('/jadwal', handle(async (req, res) => {
    await need(req, P.read)
    const f = bacaFilterJadwal(req.query, ['page', 'size'])
    const page = req.query.page === undefined ? 1 : parseGoInt(String(req.query.page))
    const size = req.query.size === undefined ? 25 : parseGoInt(String(req.query.size))
    if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size)) throw new HttpError(400, 'invalid_input')
    const out = await withTransaction(pool, async (c) => {
      await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
      await c.query("SET LOCAL statement_timeout = '5s'")
      const ringkas = (await c.query(`${jadwalWith()} SELECT status, count(*)::int AS n FROM j GROUP BY status`)).rows
      const args = []
      const w = filterJadwal(f, args)
      const total = (await c.query(`${jadwalWith()} SELECT count(*)::int AS n FROM j WHERE ${w}`, args)).rows[0].n
      const rows = (await c.query(`${jadwalWith()} SELECT ${KOLOM_JADWAL} FROM j WHERE ${w} ${URUT_JADWAL}
        LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
      return { ringkas, total, rows }
    })
    respond(res, 200, {
      ringkas: Object.fromEntries(STATUS_JADWAL.map((s) => [s, out.ringkas.find((r) => r.status === s)?.n ?? 0])),
      items: out.rows.map(mapJadwal), total: out.total, page, size,
    })
  }))

  router.get('/rekap', handle(async (req, res) => {
    await need(req, P.read)
    for (const k of Object.keys(req.query)) if (k !== 'tahun') throw new HttpError(400, 'invalid_input')
    let tengah
    if (req.query.tahun === undefined) tengah = (await pool.query(`SELECT extract(year FROM ${HARI_INI})::int AS t`)).rows[0].t
    else {
      tengah = typeof req.query.tahun === 'string' && /^\d{4}$/.test(req.query.tahun) ? Number(req.query.tahun) : NaN
      if (!(tengah >= 1950 && tengah <= 2100)) throw new HttpError(400, 'invalid_input')
    }
    // Review D4: baca-saja dengan batas waktu seperti Jadwal.
    respond(res, 200, await withTransaction(pool, async (c) => {
      await c.query('SET TRANSACTION READ ONLY')
      await c.query("SET LOCAL statement_timeout = '5s'")
      return rekapKgbData(c, tengah)
    }))
  }))

  pasangImporKgb(router, { pool, need, P })

  router.get('/', handle(async (req, res) => {
    await need(req, P.read)
    for (const [k, v] of Object.entries(req.query)) {
      if (!['tahun', 'bagian', 'pangkat', 'q', 'page', 'size'].includes(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
    }
    const page = req.query.page === undefined ? 1 : parseGoInt(String(req.query.page))
    const size = req.query.size === undefined ? 25 : parseGoInt(String(req.query.size))
    if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size)) throw new HttpError(400, 'invalid_input')
    const args = []
    const w = ['k.deleted_at IS NULL']
    const tambah = (v, expr) => { args.push(v); w.push(expr(`$${args.length}`)) }
    if (req.query.tahun) {
      const t = /^\d{4}$/.test(req.query.tahun) ? Number(req.query.tahun) : NaN
      if (!(t >= 1950 && t <= 2100)) throw new HttpError(400, 'invalid_input')
      tambah(t, (n) => `extract(year FROM coalesce(k.sk_gaji_tanggal, k.tmt))=${n}`)
    }
    const bagian = teks(req.query.bagian ?? '', 0, 200)
    if (bagian) tambah(bagian, (n) => `k.bagian=${n}`)
    const pangkat = teks(req.query.pangkat ?? '', 0, 16)
    if (pangkat) tambah(pangkat, (n) => `k.pangkat_kode=${n}`)
    const q = teks(req.query.q ?? '', 0, 100)
    if (q) tambah(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`, (n) => `(k.nama ILIKE ${n} OR ${cariNomorSql('k', n)} OR k.sk_gaji_nomor ILIKE ${n})`)
    const where = w.join(' AND ')
    // Review D4: baca-saja dengan batas waktu seperti Jadwal.
    const { total, rows } = await withTransaction(pool, async (c) => {
      await c.query('SET TRANSACTION READ ONLY')
      await c.query("SET LOCAL statement_timeout = '5s'")
      const total = (await c.query(`SELECT count(*)::int AS n FROM sdl_sumda_kgb k WHERE ${where}`, args)).rows[0].n
      const rows = (await c.query(`SELECT ${KOLOM} ${DARI} WHERE ${where}
      ORDER BY coalesce(k.sk_gaji_tanggal, k.tmt) DESC, lower(k.nama), k.id LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
      return { total, rows }
    })
    respond(res, 200, { items: rows.map(mapKgb), total, page, size })
  }))

  router.post('/', json, handle(async (req, res) => {
    await need(req, P.manage)
    const b = body(req, ['personelId', ...FIELD_ISIAN, 'perbaruiMaster'])
    if (typeof b.personelId !== 'string' || !UUID_RE.test(b.personelId)) throw new HttpError(400, 'invalid_input')
    const v = nilaiIsian(b)
    const m = nilaiMaster(b.perbaruiMaster, v)
    const out = await withTransaction(pool, async (c) => {
      const p = (await c.query(
        `SELECT id::text, nama, nrp, nip, jenis, pangkat, unit_kerja, tmt_kgb::text AS tmt_kgb, kgb, version, deleted_at
           FROM sdl_sumda_personel WHERE id=$1::uuid ${m ? 'FOR NO KEY UPDATE' : 'FOR SHARE'}`, [b.personelId])).rows[0]
      if (!p) throw new HttpError(404, 'not_found')
      if (p.deleted_at) throw new HttpError(409, 'personel_terarsip')
      const jenis = p.jenis ?? (p.nip ? 'PNS' : 'Polri')
      const kode = await kodePangkat(c, jenis, v.pangkatGolongan)
      let masterMaju = false
      let dikoreksi = false
      if (m) {
        if (m.tmtKgb && p.tmt_kgb && p.tmt_kgb >= m.tmtKgb) throw new HttpError(409, 'master_lebih_baru') // R4
        if (p.tmt_kgb && v.tmt < p.tmt_kgb) throw new HttpError(409, 'tmt_lebih_tua_dari_master') // D1 (1)
        // R3: `AND version=$2` adalah SATU-SATUNYA penjaga versi (uji mutasi x18); 0 baris -> transaksi batal, register tidak tersimpan.
        const maju = await c.query(
          `UPDATE sdl_sumda_personel SET tmt_kgb=coalesce($3::date, tmt_kgb), kgb=$4, updated_by=$5, updated_at=now(), version=version+1
            WHERE id=$1::uuid AND version=$2 AND deleted_at IS NULL`,
          [p.id, m.personelVersion, m.tmtKgb, m.kgb, req.actor])
        if (maju.rowCount !== 1) throw new HttpError(409, 'personel_berubah')
        masterMaju = true
        dikoreksi = m.tmtKgb !== null && (m.tmtKgb !== tambahTahun(v.tmt, SIKLUS_TAHUN) || m.kgb !== String(Math.min(v.mkg + SIKLUS_TAHUN, MKG_MAKS)))
      }
      const id = (await c.query(
        `INSERT INTO sdl_sumda_kgb(personel_id,nama,nrp,nip,jenis,pangkat_kode,pangkat_golongan,bagian,tmt,mkg_tahun,gaji_lama,gaji_baru,
           kep_dari,kep_nomor,kep_tanggal,kep_tmt,kep_mkg,berikutnya,sudah_maksimal,sk_gaji_nomor,sk_gaji_tanggal,keterangan,sumber,created_by,updated_by)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,'manual',$23,$23) RETURNING id::text`,
        [p.id, p.nama, p.nrp, p.nip, jenis, kode, v.pangkatGolongan, v.bagian || p.unit_kerja || '', v.tmt, v.mkg, v.gajiLama, v.gajiBaru,
          v.kepDari, v.kepNomor, v.kepTanggal, v.kepTmt, v.kepMkg, v.berikutnya, v.sudahMaksimal, v.skGajiNomor, v.skGajiTanggal,
          v.keterangan, req.actor])).rows[0].id
      await riwayat(c, id, 'catat', dikoreksi ? ['masterDikoreksi'] : [], masterMaju, req.actor)
      await auditKgb(c, req.actor, 'subbagsumda.kgb.create', id, { sumber: 'manual', masterMaju })
      let master = null
      if (masterMaju) {
        // T13: event personel.update yang sama dengan formulir/Karier — nama field saja, tampil di Aktivitas dashboard.
        await c.query('INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
          [req.actor, 'subbagsumda.personel.update', 'subbagsumda.personel', p.id, { fields: m.tmtKgb ? ['tmtKgb', 'kgb'] : ['kgb'], version: p.version + 1 }])
        const r = (await c.query('SELECT tmt_kgb::text AS t, kgb, version FROM sdl_sumda_personel WHERE id=$1::uuid', [p.id])).rows[0]
        master = { tmtKgb: r.t ?? '', kgb: r.kgb, version: r.version }
      }
      return { item: await ambil(c, id), master }
    })
    respond(res, 201, out)
  }))

  router.get('/:id', handle(async (req, res) => {
    await need(req, P.read)
    const id = idParam(req.params.id)
    const item = await ambil(pool, id)
    const p = (await pool.query('SELECT tmt_kgb::text AS t, kgb, version FROM sdl_sumda_personel WHERE id=$1::uuid', [item.personelId])).rows[0]
    const hist = (await pool.query(
      `SELECT h.peristiwa, h.fields, h.master_maju, u.display_name, h.pada FROM sdl_sumda_kgb_riwayat h
         LEFT JOIN sdl_users u ON u.id=h.oleh WHERE h.kgb_id=$1::uuid ORDER BY h.id DESC LIMIT ${MAKS_RIWAYAT + 1}`, [id])).rows
    respond(res, 200, {
      item,
      personel: p ? { tmtKgb: p.t ?? '', kgb: p.kgb, version: p.version } : null,
      riwayat: hist.slice(0, MAKS_RIWAYAT).map((h) => ({ peristiwa: h.peristiwa, fields: h.fields, masterMaju: h.master_maju, oleh: h.display_name ?? '', pada: h.pada })),
      riwayatTerpotong: hist.length > MAKS_RIWAYAT,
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
        `SELECT id::text, jenis, version, ${Object.entries(KOLOM_ISIAN).map(([f, kol]) => `${kol}${['tmt', 'kep_tanggal', 'kep_tmt', 'berikutnya', 'sk_gaji_tanggal'].includes(kol) ? '::text' : ''} AS "${f}"`).join(',')}
           FROM sdl_sumda_kgb WHERE id=$1::uuid AND deleted_at IS NULL FOR UPDATE`, [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== b.version) throw new HttpError(409, 'version_conflict')
      const kode = await kodePangkat(c, cur.jenis, v.pangkatGolongan)
      const banding = (f, x) => (['gajiLama', 'gajiBaru'].includes(f) ? Number(x) : x ?? null)
      const fields = FIELD_ISIAN.filter((f) => banding(f, cur[f]) !== banding(f, v[f]))
      if (fields.length) {
        await c.query(
          `UPDATE sdl_sumda_kgb SET pangkat_kode=$2, pangkat_golongan=$3, bagian=$4, tmt=$5, mkg_tahun=$6, gaji_lama=$7, gaji_baru=$8,
                  kep_dari=$9, kep_nomor=$10, kep_tanggal=$11, kep_tmt=$12, kep_mkg=$13, berikutnya=$14, sudah_maksimal=$15,
                  sk_gaji_nomor=$16, sk_gaji_tanggal=$17, keterangan=$18, updated_by=$19, updated_at=now(), version=version+1
            WHERE id=$1::uuid`,
          [id, kode, v.pangkatGolongan, v.bagian, v.tmt, v.mkg, v.gajiLama, v.gajiBaru, v.kepDari, v.kepNomor, v.kepTanggal, v.kepTmt,
            v.kepMkg, v.berikutnya, v.sudahMaksimal, v.skGajiNomor, v.skGajiTanggal, v.keterangan, req.actor])
        await riwayat(c, id, 'koreksi', fields, false, req.actor)
        await auditKgb(c, req.actor, 'subbagsumda.kgb.update', id, { fields, version: b.version + 1 })
      }
      return ambil(c, id)
    })
    respond(res, 200, { item })
  }))

  router.delete('/:id', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    for (const k of Object.keys(req.query)) if (k !== 'version') throw new HttpError(400, 'invalid_input')
    const version = typeof req.query.version === 'string' && /^\d{1,9}$/.test(req.query.version) ? Number(req.query.version) : NaN
    if (!(version >= 1)) throw new HttpError(400, 'invalid_input')
    await withTransaction(pool, async (c) => {
      const cur = (await c.query('SELECT version FROM sdl_sumda_kgb WHERE id=$1::uuid AND deleted_at IS NULL FOR UPDATE', [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== version) throw new HttpError(409, 'version_conflict')
      await c.query('UPDATE sdl_sumda_kgb SET deleted_at=now(), updated_by=$2, updated_at=now(), version=version+1 WHERE id=$1::uuid', [id, req.actor])
      await riwayat(c, id, 'arsip', [], false, req.actor)
      await auditKgb(c, req.actor, 'subbagsumda.kgb.archive', id, { version: version + 1 })
    })
    res.set('Cache-Control', 'no-store')
    res.status(204).end()
  }))

  return router
}
