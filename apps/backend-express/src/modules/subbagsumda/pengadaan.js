import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { createFileStore } from '../../storage/files.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { berkasCsv, pasangHeaderCsv } from './csv.js'
import { bacaPdf, bukaPdfDari, MAKS_LAMPIRAN, pasangHeaderUnduh, simpanLampiran } from './lampiran.js'
import { muatKontrak, pasangKontrak } from './pengadaan-kontrak.js'
import { muatPelaksanaan, pasangPelaksanaan } from './pengadaan-pelaksanaan.js'
import { muatPersiapan, pasangPersiapan, progresSql, segarkanProgres } from './pengadaan-persiapan.js'
import {
  SET_TAHAP2,
  cariPilihan,
  daftarPilihan,
  filterPilihan,
  pastikanPilihan,
  pilihDenganLama,
} from './pilihan-master.js'
import { HARI_INI, HttpError, body, idParam, makeHandle, permit, pilihan, tanggal, teks } from './umum.js'

// R5H57: Jenis Paket = daftar `sumda-jenis-paket` dikelola Superadmin (migrasi 106), bukan konstanta.
const SET_JENIS = SET_TAHAP2.jenisPaket.key
export const TAHAP = Object.freeze([
  'Persiapan',
  'Pemilihan / Proses',
  'Kontrak / Pesanan',
  'Pelaksanaan',
  'Serah Terima',
])
export const STATUS_PAKET = Object.freeze(['Persiapan', 'Berjalan', 'Tertunda', 'Selesai', 'Dibatalkan'])
export const JENIS_DOKUMEN = Object.freeze({
  PERSIAPAN: 'Persiapan',
  PEMILIHAN: 'Pemilihan / Proses',
  KONTRAK: 'Kontrak',
  PELAKSANAAN: 'Pelaksanaan',
  SERAH_TERIMA: 'Serah terima',
  LAINNYA: 'Lainnya',
})
export const AMBANG_HARI = 14
const MAKS_DOKUMEN = 50
const MAKS_RIWAYAT = 200
const BATAS_EKSPOR = 20000
const UKURAN_HALAMAN = new Set([10, 25, 50, 100])
const NILAI_RE = /^\d{1,15}$/

const P = { read: 'subbagsumda.pengadaan.read', manage: 'subbagsumda.pengadaan.manage' }

const handle = makeHandle({ sdl_sumda_pengadaan_nomor_uq: 'nomor_ganda', sdl_sumda_pengadaan_urut_uq: 'nomor_ganda' })

/** Satu-satunya rumus "perlu perhatian" (mockup): paket aktif yang Tertunda atau lewat target (WIB). */
export const perhatianSql = (p = 'p') =>
  `(${p}.status NOT IN ('Selesai','Dibatalkan') AND (${p}.status='Tertunda' OR ${p}.target_selesai < ${HARI_INI}))`

const KOLOM = `p.id::text,p.nomor,p.nama,p.jenis,p.referensi_ren,p.nilai::text AS nilai,p.penanggung_jawab,p.penyedia,
  p.tanggal_mulai::text AS mulai,p.target_selesai::text AS target,p.catatan,p.tahap,${progresSql()} AS fisik,p.status,
  p.tanggal_serah_terima::text AS serah_terima,(p.target_selesai - ${HARI_INI}) AS sisa_hari,${perhatianSql()} AS perhatian,
  p.version,p.created_at,p.updated_at,cu.display_name AS created_name,uu.display_name AS updated_name,
  (SELECT count(*)::int FROM sdl_sumda_pengadaan_dokumen d WHERE d.paket_id=p.id) AS jumlah_dokumen,
  EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_dokumen d WHERE d.paket_id=p.id AND d.jenis='SERAH_TERIMA' AND d.sha256 IS NOT NULL) AS ada_bast`
const DARI = `FROM sdl_sumda_pengadaan p
  LEFT JOIN sdl_users cu ON cu.id=p.created_by
  LEFT JOIN sdl_users uu ON uu.id=p.updated_by`

function mapPaket(r) {
  return {
    id: r.id,
    nomor: r.nomor,
    nama: r.nama,
    jenis: r.jenis,
    referensiRen: r.referensi_ren,
    nilai: r.nilai,
    penanggungJawab: r.penanggung_jawab,
    penyedia: r.penyedia,
    tanggalMulai: r.mulai ?? '',
    targetSelesai: r.target,
    catatan: r.catatan,
    tahap: r.tahap,
    tahapLabel: TAHAP[r.tahap],
    fisik: r.fisik,
    status: r.status,
    tanggalSerahTerima: r.serah_terima ?? '',
    sisaHari: r.sisa_hari,
    perhatian: r.perhatian === true,
    jumlahDokumen: r.jumlah_dokumen,
    adaBast: r.ada_bast === true,
    version: r.version,
    createdAt: r.created_at,
    createdByName: r.created_name ?? '',
    updatedAt: r.updated_at,
    updatedByName: r.updated_name ?? '',
  }
}

async function ambil(c, id) {
  const r = await c.query(`SELECT ${KOLOM} ${DARI} WHERE p.id=$1::uuid`, [id])
  if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
  return mapPaket(r.rows[0])
}

/** Audit tanpa nilai rupiah, nama penyedia, atau teks bebas: hanya kunci daftar putih. */
async function audit(c, actor, event, subject, meta = {}) {
  const out = {}
  // Review C2 (2026-12-12): + termin, ganti, lewat — konteks unggah BAST/ganti versi/serah terima; bukan data sensitif.
  for (const k of [
    'status',
    'tahap',
    'fisik',
    'jenis',
    'version',
    'jumlah',
    'butir',
    'versi',
    'termin',
    'ganti',
    'lewat',
  ])
    if (Object.hasOwn(meta, k)) out[k] = meta[k]
  await c.query(
    'INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
    [actor, event, 'subbagsumda.pengadaan', subject, out],
  )
}

async function riwayat(c, id, peristiwa, ringkasan, catatan, oleh) {
  await c.query(
    'INSERT INTO sdl_sumda_pengadaan_riwayat(paket_id,peristiwa,ringkasan,catatan,oleh) VALUES($1::uuid,$2,$3,$4,$5)',
    [id, peristiwa, ringkasan.slice(0, 300), catatan, oleh],
  )
}

function versi(v) {
  if (!Number.isSafeInteger(v) || v < 1) throw new HttpError(400, 'invalid_input')
  return v
}

async function kunci(c, id) {
  const r = await c.query(
    `SELECT id::text,status,tahap,fisik,version,tanggal_mulai::text AS mulai FROM sdl_sumda_pengadaan WHERE id=$1::uuid FOR UPDATE`,
    [id],
  )
  if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
  return r.rows[0]
}

async function naikVersi(c, id, actor) {
  await c.query('UPDATE sdl_sumda_pengadaan SET version=version+1,updated_by=$2,updated_at=now() WHERE id=$1::uuid', [
    id,
    actor,
  ])
}

const hariIni = async (c) => (await c.query(`SELECT (${HARI_INI})::text AS d`)).rows[0].d

/** Nilai rupiah: string digit (atau bilangan bulat aman) 0 ≤ n < 10^15; disimpan dan dikirim sebagai string. */
function nilaiRupiah(v) {
  const s = typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? String(v) : v
  if (typeof s !== 'string' || !NILAI_RE.test(s)) throw new HttpError(400, 'invalid_input')
  return s.replace(/^0+(?=\d)/, '')
}

const FIELD_PAKET = [
  'nama',
  'referensiRen',
  'jenis',
  'nilai',
  'penanggungJawab',
  'penyedia',
  'tanggalMulai',
  'targetSelesai',
  'catatan',
]

/** Teks opsional: '' boleh; bila diisi, minimal `min` karakter (CHECK 094). */
function opsional(v, min, max) {
  const t = teks(v, 0, max)
  if (t && [...t].length < min) throw new HttpError(400, 'invalid_input')
  return t
}

function nilaiPaket(b) {
  const mulai = tanggal(b.tanggalMulai, 2000, 2100)
  const target = tanggal(b.targetSelesai, 2000, 2100)
  if (!target) throw new HttpError(400, 'invalid_input')
  if (mulai && target < mulai) throw new HttpError(400, 'target_sebelum_mulai')
  return {
    nama: teks(b.nama, 3, 200),
    referensiRen: opsional(b.referensiRen, 2, 200),
    jenis: teks(b.jenis, 2, 60) /* R5H57: keanggotaan daftar di transaksi */,
    nilai: nilaiRupiah(b.nilai),
    penanggungJawab: b.penanggungJawab === undefined ? null : opsional(b.penanggungJawab, 2, 200),
    penyedia: b.penyedia === undefined ? null : teks(b.penyedia, 0, 200),
    mulai,
    target,
    catatan: teks(b.catatan, 0, 2000, { multiline: true }),
  }
}

/** Filter daftar (dipakai daftar dan ekspor). Kunci query asing → 400. */
async function filterDaftar(db, query, tambahan = []) {
  for (const k of Object.keys(query)) {
    if (!['q', 'status', 'jenis', 'tahap', 'bulan', 'perhatian', ...tambahan].includes(k))
      throw new HttpError(400, 'invalid_input')
    if (typeof query[k] !== 'string') throw new HttpError(400, 'invalid_input')
  }
  const q = teks(query.q ?? '', 0, 100)
  const status = String(query.status ?? '')
  const jenis = await filterPilihan(db, SET_JENIS, String(query.jenis ?? '')) // R5H57: daftar Superadmin
  const tahap = String(query.tahap ?? '')
  const bulan = String(query.bulan ?? '')
  const perhatian = String(query.perhatian ?? '')
  if (status !== '' && !STATUS_PAKET.includes(status)) throw new HttpError(400, 'invalid_input')
  if (tahap !== '' && !/^[0-4]$/.test(tahap)) throw new HttpError(400, 'invalid_input')
  if (bulan !== '' && !/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.test(bulan)) throw new HttpError(400, 'invalid_input')
  if (perhatian !== '' && perhatian !== '1') throw new HttpError(400, 'invalid_input')
  const where = []
  const args = []
  if (q !== '') {
    args.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`)
    const n = args.length
    where.push(`(p.nomor ILIKE $${n} OR p.nama ILIKE $${n} OR p.referensi_ren ILIKE $${n} OR p.penyedia ILIKE $${n})`)
  }
  if (status !== '') {
    args.push(status)
    where.push(`p.status=$${args.length}`)
  }
  if (jenis !== '') {
    args.push(jenis)
    where.push(`p.jenis=$${args.length}`)
  }
  if (tahap !== '') {
    args.push(Number(tahap))
    where.push(`p.tahap=$${args.length}`)
  }
  if (bulan !== '') {
    args.push(`${bulan}-01`)
    where.push(`date_trunc('month',p.tanggal_mulai)=$${args.length}::date`)
  }
  if (perhatian === '1') where.push(perhatianSql())
  return {
    where: where.length ? where.join(' AND ') : 'TRUE',
    args,
    filter: { q: q !== '', status, jenis, tahap, bulan, perhatian },
  }
}

const URUT = 'ORDER BY p.tahun DESC, p.urut DESC, p.id'

const HEADER_CSV = [
  'Nomor Paket',
  'Nama Paket',
  'Referensi REN',
  'Jenis',
  'Nilai',
  'Penanggung Jawab',
  'Penyedia',
  'Mulai',
  'Target',
  'Tahap',
  'Progres Fisik',
  'Status',
  'Serah Terima',
]

function hitungRingkasan(rows, hari) {
  const aktif = rows.filter((p) => !['Selesai', 'Dibatalkan'].includes(p.status))
  const selesai = rows.filter((p) => p.status === 'Selesai')
  const jumlahNilai = (xs) => xs.reduce((n, p) => n + BigInt(p.nilai), 0n).toString()
  const bulanKunci = (i) => {
    const [y, m] = hari.split('-').map(Number)
    const d = new Date(Date.UTC(y, m - 1 - (5 - i), 1))
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
  }
  const alasan = (p) => (p.status === 'Tertunda' ? 'tertunda' : p.sisa_hari < 0 ? 'lewat_target' : 'mendekati')
  const tindak = aktif
    .filter((p) => p.status === 'Tertunda' || p.sisa_hari <= AMBANG_HARI)
    .sort((a, b) => a.sisa_hari - b.sisa_hari || a.nomor.localeCompare(b.nomor))
  return {
    hariIni: hari,
    total: { paket: rows.length, nilai: jumlahNilai(rows) },
    aktif: aktif.length,
    perluPerhatian: aktif.filter((p) => p.status === 'Tertunda' || p.sisa_hari < 0).length,
    mendekati: aktif.filter((p) => p.status !== 'Tertunda' && p.sisa_hari >= 0 && p.sisa_hari <= AMBANG_HARI).length,
    selesai: { jumlah: selesai.length, persen: rows.length ? Math.round((selesai.length / rows.length) * 100) : 0 },
    perStatus: STATUS_PAKET.map((s) => {
      const xs = rows.filter((p) => p.status === s)
      return { status: s, jumlah: xs.length, nilai: jumlahNilai(xs) }
    }),
    perTahap: TAHAP.map((label, i) => ({ tahap: i, label, jumlah: rows.filter((p) => p.tahap === i).length })),
    tenggat: {
      lewat: aktif.filter((p) => p.sisa_hari < 0).length,
      h7: aktif.filter((p) => p.sisa_hari >= 0 && p.sisa_hari <= 7).length,
      h14: aktif.filter((p) => p.sisa_hari >= 8 && p.sisa_hari <= 14).length,
      lebih: aktif.filter((p) => p.sisa_hari > 14).length,
    },
    ketepatan: {
      tepat: selesai.filter((p) => p.serah_terima <= p.target).length,
      terlambat: selesai.filter((p) => p.serah_terima > p.target).length,
    },
    tren: Array.from({ length: 6 }, (_, i) => {
      const k = bulanKunci(i)
      const xs = rows.filter((p) => (p.mulai ?? '').startsWith(k))
      return { bulan: k, jumlah: xs.length, nilai: jumlahNilai(xs) }
    }),
    tindakLanjut: tindak.slice(0, 10).map((p) => ({
      id: p.id,
      nomor: p.nomor,
      nama: p.nama,
      status: p.status,
      tahap: p.tahap,
      tahapLabel: TAHAP[p.tahap],
      fisik: p.fisik,
      targetSelesai: p.target,
      sisaHari: p.sisa_hari,
      alasan: alasan(p),
    })),
  }
}

export function createSumdaPengadaanRouter({ pool, config, files: store = createFileStore(config) }) {
  const evidenceKey = config?.evidenceKey
  const router = Router()
  const json = rawBody(BODY_LIMITS.SUMDA)
  const { can, need } = permit(pool)

  /** K16: manage juga memberi hak baca. Diputus di SQL sebelum data dibaca. */
  async function needRead(req) {
    const [r, m] = await Promise.all([can(req.actor, P.read), can(req.actor, P.manage)])
    if (!r && !m) throw new HttpError(403, 'access_denied')
  }

  router.get(
    '/capabilities',
    handle(async (req, res) => {
      const [read, manage] = await Promise.all([P.read, P.manage].map((k) => can(req.actor, k)))
      // R5H57 K12/T4: rute ini tanpa need(); daftar Jenis Paket hanya untuk pemegang read/manage.
      const jenisPaket = read || manage ? await daftarPilihan(pool, SET_JENIS) : []
      respond(res, 200, {
        canRead: read || manage,
        canManage: manage,
        canExport: read || manage,
        ambangHari: AMBANG_HARI,
        maksLampiran: MAKS_LAMPIRAN,
        opsi: {
          jenis: jenisPaket,
          status: STATUS_PAKET,
          tahap: TAHAP.map((label, kode) => ({ kode, label })),
          jenisDokumen: Object.entries(JENIS_DOKUMEN).map(([kode, label]) => ({ kode, label })),
        },
      })
    }),
  )

  router.get(
    '/ringkasan',
    handle(async (req, res) => {
      await needRead(req)
      if (Object.keys(req.query).length) throw new HttpError(400, 'invalid_input')
      const { rows, hari } = await withTransaction(pool, async (c) => {
        await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
        await c.query("SET LOCAL statement_timeout = '5s'")
        const h = await hariIni(c)
        const r = (
          await c.query(
            `SELECT p.id::text,p.nomor,p.nama,p.status,p.tahap,${progresSql()} AS fisik,p.nilai::text AS nilai,p.tanggal_mulai::text AS mulai,
                p.target_selesai::text AS target,p.tanggal_serah_terima::text AS serah_terima,(p.target_selesai - ${HARI_INI}) AS sisa_hari
           FROM sdl_sumda_pengadaan p`,
          )
        ).rows
        return { rows: r, hari: h }
      })
      respond(res, 200, hitungRingkasan(rows, hari))
    }),
  )

  router.get(
    '/dokumen',
    handle(async (req, res) => {
      await needRead(req)
      for (const k of Object.keys(req.query)) {
        if (!['q', 'jenis', 'page', 'size'].includes(k) || typeof req.query[k] !== 'string')
          throw new HttpError(400, 'invalid_input')
      }
      const q = teks(req.query.q ?? '', 0, 100)
      const jenis = String(req.query.jenis ?? '')
      if (jenis !== '' && !Object.hasOwn(JENIS_DOKUMEN, jenis)) throw new HttpError(400, 'invalid_input')
      const page = req.query.page === undefined ? 1 : parseGoInt(String(req.query.page))
      const size = req.query.size === undefined ? 25 : parseGoInt(String(req.query.size))
      if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size))
        throw new HttpError(400, 'invalid_input')
      const where = []
      const args = []
      if (q !== '') {
        args.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`)
        where.push(
          `(d.nama ILIKE $${args.length} OR d.nomor ILIKE $${args.length} OR p.nama ILIKE $${args.length} OR p.nomor ILIKE $${args.length})`,
        )
      }
      if (jenis !== '') {
        args.push(jenis)
        where.push(`d.jenis=$${args.length}`)
      }
      const w = where.length ? where.join(' AND ') : 'TRUE'
      const dari = 'FROM sdl_sumda_pengadaan_dokumen d JOIN sdl_sumda_pengadaan p ON p.id=d.paket_id'
      const total = (await pool.query(`SELECT count(*)::int AS n ${dari} WHERE ${w}`, args)).rows[0].n
      const rows = (
        await pool.query(
          `SELECT d.id::text,d.paket_id::text,p.nomor AS paket_nomor,p.nama AS paket_nama,d.nama,d.nomor,d.jenis,d.tanggal::text AS tanggal,
              d.filename,d.size_bytes
         ${dari} WHERE ${w} ORDER BY d.tanggal DESC, d.created_at DESC, d.id LIMIT ${size} OFFSET ${(page - 1) * size}`,
          args,
        )
      ).rows
      respond(res, 200, {
        items: rows.map((d) => ({
          id: d.id,
          paketId: d.paket_id,
          paketNomor: d.paket_nomor,
          paketNama: d.paket_nama,
          nama: d.nama,
          nomor: d.nomor,
          jenis: d.jenis,
          jenisLabel: JENIS_DOKUMEN[d.jenis],
          tanggal: d.tanggal,
          berkas: d.filename ? { filename: d.filename, size: d.size_bytes } : null,
        })),
        total,
        page,
        size,
      })
    }),
  )

  router.get(
    '/ekspor.csv',
    handle(async (req, res) => {
      await needRead(req)
      const { where, args, filter } = await filterDaftar(pool, req.query)
      const rows = await withTransaction(pool, async (c) => {
        await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
        await c.query("SET LOCAL statement_timeout = '10s'")
        return (await c.query(`SELECT ${KOLOM} ${DARI} WHERE ${where} ${URUT} LIMIT ${BATAS_EKSPOR + 1}`, args)).rows
      })
      if (rows.length > BATAS_EKSPOR) throw new HttpError(413, 'terlalu_banyak')
      const buf = berkasCsv(
        HEADER_CSV,
        rows
          .map(mapPaket)
          .map((p) => [
            p.nomor,
            p.nama,
            p.referensiRen,
            p.jenis,
            p.nilai,
            p.penanggungJawab,
            p.penyedia,
            p.tanggalMulai,
            p.targetSelesai,
            p.tahapLabel,
            p.fisik,
            p.status,
            p.tanggalSerahTerima,
          ]),
      )
      const tgl = (await pool.query(`SELECT to_char(${HARI_INI},'YYYYMMDD') AS d`)).rows[0].d
      // Pola R5H32 K43: audit LEBIH DULU; gagal → 503 tanpa data. Nama berkas ASCII tetap + tanggal.
      try {
        await withTransaction(pool, (c) =>
          c.query(
            'INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
            [
              req.actor,
              'subbagsumda.pengadaan.export',
              'subbagsumda.pengadaan',
              'ekspor',
              { jumlah: rows.length, filter },
            ],
          ),
        )
      } catch {
        throw new HttpError(503, 'database_unavailable')
      }
      pasangHeaderCsv(res, `sumda-pengadaan-${tgl}.csv`)
      res.status(200).end(buf)
    }),
  )

  router.get(
    '/',
    handle(async (req, res) => {
      await needRead(req)
      const { where, args } = await filterDaftar(pool, req.query, ['page', 'size'])
      const page = req.query.page === undefined ? 1 : parseGoInt(String(req.query.page))
      const size = req.query.size === undefined ? 10 : parseGoInt(String(req.query.size))
      if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size))
        throw new HttpError(400, 'invalid_input')
      const total = (await pool.query(`SELECT count(*)::int AS n FROM sdl_sumda_pengadaan p WHERE ${where}`, args))
        .rows[0].n
      const rows = (
        await pool.query(
          `SELECT ${KOLOM} ${DARI} WHERE ${where} ${URUT} LIMIT ${size} OFFSET ${(page - 1) * size}`,
          args,
        )
      ).rows
      respond(res, 200, { items: rows.map(mapPaket), total, page, size })
    }),
  )

  router.post(
    '/',
    json,
    handle(async (req, res) => {
      await need(req, P.manage)
      const v = nilaiPaket(body(req, FIELD_PAKET))
      const item = await withTransaction(pool, async (c) => {
        v.jenis = await pastikanPilihan(c, SET_JENIS, v.jenis)
        const tahun = (await c.query(`SELECT extract(year FROM ${HARI_INI})::int AS t`)).rows[0].t
        const urut = (
          await c.query(
            `INSERT INTO sdl_sumda_pengadaan_nomor(tahun) VALUES($1) ON CONFLICT(tahun)
           DO UPDATE SET nomor_terakhir=sdl_sumda_pengadaan_nomor.nomor_terakhir+1, updated_at=now() RETURNING nomor_terakhir`,
            [tahun],
          )
        ).rows[0].nomor_terakhir
        // T6: diformat di JS; urut >= 1000 ditulis apa adanya (lpad di SQL akan memotong).
        const nomor = `ADA-${tahun}-${String(urut).padStart(3, '0')}`
        const id = (
          await c.query(
            `INSERT INTO sdl_sumda_pengadaan(tahun,urut,nomor,nama,jenis,referensi_ren,nilai,penanggung_jawab,penyedia,tanggal_mulai,
                                         target_selesai,catatan,created_by,updated_by)
         VALUES($1,$2,$3,$4,$5,$6,$7::numeric,$8,$9,$10,$11,$12,$13,$13) RETURNING id::text`,
            [
              tahun,
              urut,
              nomor,
              v.nama,
              v.jenis,
              v.referensiRen,
              v.nilai,
              v.penanggungJawab ?? '',
              v.penyedia ?? '',
              v.mulai,
              v.target,
              v.catatan,
              req.actor,
            ],
          )
        ).rows[0].id
        await riwayat(c, id, 'registrasi', 'Paket pengadaan diregistrasikan', '', req.actor)
        await audit(c, req.actor, 'subbagsumda.pengadaan.create', id, { status: 'Persiapan', jenis: v.jenis })
        return ambil(c, id)
      })
      respond(res, 201, { item })
    }),
  )

  router.get(
    '/:id',
    handle(async (req, res) => {
      await needRead(req)
      const id = idParam(req.params.id)
      const item = await ambil(pool, id)
      const dokumen = (
        await pool.query(
          `SELECT d.id::text,d.nama,d.nomor,d.jenis,d.tanggal::text AS tanggal,d.filename,d.size_bytes,d.created_at,
              cu.display_name AS created_name,d.berkas_at,bu.display_name AS berkas_name
         FROM sdl_sumda_pengadaan_dokumen d
         LEFT JOIN sdl_users cu ON cu.id=d.created_by LEFT JOIN sdl_users bu ON bu.id=d.berkas_by
        WHERE d.paket_id=$1::uuid ORDER BY d.tanggal, d.created_at, d.id`,
          [id],
        )
      ).rows
      const hist = (
        await pool.query(
          `SELECT h.peristiwa,h.ringkasan,h.catatan,u.display_name,h.pada FROM sdl_sumda_pengadaan_riwayat h
         LEFT JOIN sdl_users u ON u.id=h.oleh WHERE h.paket_id=$1::uuid ORDER BY h.id DESC LIMIT ${MAKS_RIWAYAT + 1}`,
          [id],
        )
      ).rows
      const kon = await muatKontrak(pool, id, item)
      respond(res, 200, {
        item,
        ...(await muatPersiapan(pool, id, item)),
        ...kon,
        ...(await muatPelaksanaan(pool, id, item, kon.kontrak.termin)),
        dokumen: dokumen.map((d) => ({
          id: d.id,
          nama: d.nama,
          nomor: d.nomor,
          jenis: d.jenis,
          jenisLabel: JENIS_DOKUMEN[d.jenis],
          tanggal: d.tanggal,
          createdAt: d.created_at,
          createdByName: d.created_name ?? '',
          berkas: d.filename
            ? { filename: d.filename, size: d.size_bytes, uploadedAt: d.berkas_at, uploadedByName: d.berkas_name ?? '' }
            : null,
        })),
        riwayat: hist.slice(0, MAKS_RIWAYAT).map((h) => ({
          peristiwa: h.peristiwa,
          ringkasan: h.ringkasan,
          catatan: h.catatan,
          oleh: h.display_name ?? '',
          pada: h.pada,
        })),
        riwayatTerpotong: hist.length > MAKS_RIWAYAT,
      })
    }),
  )

  router.patch(
    '/:id',
    json,
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id)
      const b = body(req, [...FIELD_PAKET, 'version'])
      const version = versi(b.version)
      const v = nilaiPaket(b)
      const item = await withTransaction(pool, async (c) => {
        const kanon = await cariPilihan(c, SET_JENIS, v.jenis) // R5H57 K17: pilihan sebelum baris
        const k = await kunci(c, id)
        if (k.version !== version) throw new HttpError(409, 'version_conflict')
        v.jenis = pilihDenganLama(
          kanon,
          v.jenis,
          (await c.query('SELECT jenis FROM sdl_sumda_pengadaan WHERE id=$1::uuid', [id])).rows[0].jenis,
        )
        if (k.status === 'Dibatalkan' && [...v.catatan].length < 3) throw new HttpError(400, 'alasan_wajib')
        await c.query(
          `UPDATE sdl_sumda_pengadaan SET nama=$2,jenis=$3,referensi_ren=$4,nilai=$5::numeric,penanggung_jawab=coalesce($6,penanggung_jawab),penyedia=coalesce($7,penyedia),
                tanggal_mulai=$8,target_selesai=$9,catatan=$10,updated_by=$11,updated_at=now(),version=version+1 WHERE id=$1::uuid`,
          [
            id,
            v.nama,
            v.jenis,
            v.referensiRen,
            v.nilai,
            v.penanggungJawab,
            v.penyedia,
            v.mulai,
            v.target,
            v.catatan,
            req.actor,
          ],
        )
        await riwayat(c, id, 'ubah', 'Data paket diperbarui', '', req.actor)
        await audit(c, req.actor, 'subbagsumda.pengadaan.update', id, { jenis: v.jenis, version: version + 1 })
        return ambil(c, id)
      })
      respond(res, 200, { item })
    }),
  )

  router.post(
    '/:id/progres',
    json,
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id)
      const b = body(req, ['status', 'catatan', 'version'])
      const version = versi(b.version)
      const status = pilihan(b.status, STATUS_PAKET)
      if (status === 'Selesai') throw new HttpError(400, 'selesai_wajib_serah_terima')
      const catatan = teks(b.catatan, 0, 2000, { multiline: true })
      if (status === 'Dibatalkan' && [...catatan].length < 3) throw new HttpError(400, 'alasan_wajib')
      const item = await withTransaction(pool, async (c) => {
        const k = await kunci(c, id)
        if (k.version !== version) throw new HttpError(409, 'version_conflict')
        await c.query(
          `UPDATE sdl_sumda_pengadaan SET status=$2,catatan=$3,tanggal_serah_terima=NULL,
                updated_by=$4,updated_at=now(),version=version+1 WHERE id=$1::uuid`,
          [id, status, catatan, req.actor],
        )
        await segarkanProgres(c, id)
        const ringkas = `Status ${status}` + (k.status === 'Selesai' ? ' (serah terima dibuka kembali)' : '')
        await riwayat(c, id, 'progres', ringkas, catatan, req.actor)
        await audit(
          c,
          req.actor,
          status === 'Dibatalkan' && k.status !== 'Dibatalkan'
            ? 'subbagsumda.pengadaan.batal'
            : 'subbagsumda.pengadaan.progres',
          id,
          { status, tahap: k.tahap, version: version + 1 },
        )
        return ambil(c, id)
      })
      respond(res, 200, { item })
    }),
  )

  /** Mockup handoverForm: BAST ber-PDF wajib; R5H51 U4: tahap Pelaksanaan sudah ditandai selesai (tahap aktif 4). Hasil: Selesai, 100%. */
  router.post(
    '/:id/serah-terima',
    json,
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id)
      const b = body(req, ['tanggal', 'catatan', 'version'])
      const version = versi(b.version)
      const tgl = tanggal(b.tanggal, 2000, 2100)
      if (!tgl) throw new HttpError(400, 'invalid_input')
      const catatan = teks(b.catatan, 3, 2000, { multiline: true })
      const item = await withTransaction(pool, async (c) => {
        const k = await kunci(c, id)
        if (k.version !== version) throw new HttpError(409, 'version_conflict')
        if (k.status === 'Dibatalkan') throw new HttpError(409, 'status_tidak_sesuai')
        if (tgl > (await hariIni(c))) throw new HttpError(400, 'tanggal_masa_depan')
        if (k.mulai && tgl < k.mulai) throw new HttpError(400, 'invalid_input')
        if (k.tahap !== 4) throw new HttpError(409, 'tahap_belum_selesai')
        // Diperiksa SETELAH kunci paket dipegang: hapus BAST bersamaan juga mengunci paket lebih dulu.
        const bast = (
          await c.query(
            "SELECT EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_dokumen WHERE paket_id=$1::uuid AND jenis='SERAH_TERIMA' AND sha256 IS NOT NULL) AS ok",
            [id],
          )
        ).rows[0].ok
        if (!bast) throw new HttpError(409, 'bast_wajib')
        await c.query(
          `UPDATE sdl_sumda_pengadaan SET tahap=4,fisik=100,status='Selesai',tanggal_serah_terima=$2,catatan=$3,updated_by=$4,updated_at=now(),
                version=version+1 WHERE id=$1::uuid`,
          [id, tgl, catatan, req.actor],
        )
        await riwayat(c, id, 'serah_terima', 'Hasil pengadaan dan serah terima dicatat', catatan, req.actor)
        await audit(c, req.actor, 'subbagsumda.pengadaan.serah_terima', id, {
          status: 'Selesai',
          tahap: 4,
          fisik: 100,
          version: version + 1,
        })
        return ambil(c, id)
      })
      respond(res, 200, { item })
    }),
  )

  router.post(
    '/:id/dokumen',
    json,
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id)
      const b = body(req, ['nama', 'nomor', 'jenis', 'tanggal'])
      const nama = teks(b.nama, 3, 200)
      const nomor = teks(b.nomor, 0, 100)
      if (typeof b.jenis !== 'string' || !Object.hasOwn(JENIS_DOKUMEN, b.jenis))
        throw new HttpError(400, 'invalid_input')
      const tgl = tanggal(b.tanggal, 2000, 2100)
      if (!tgl) throw new HttpError(400, 'invalid_input')
      const dok = await withTransaction(pool, async (c) => {
        await kunci(c, id)
        const n = (
          await c.query('SELECT count(*)::int AS n FROM sdl_sumda_pengadaan_dokumen WHERE paket_id=$1::uuid', [id])
        ).rows[0].n
        if (n >= MAKS_DOKUMEN) throw new HttpError(409, 'batas_dokumen')
        const dokId = (
          await c.query(
            `INSERT INTO sdl_sumda_pengadaan_dokumen(paket_id,nama,nomor,jenis,tanggal,created_by) VALUES($1::uuid,$2,$3,$4,$5,$6) RETURNING id::text`,
            [id, nama, nomor, b.jenis, tgl, req.actor],
          )
        ).rows[0].id
        await naikVersi(c, id, req.actor)
        await riwayat(c, id, 'dokumen_tambah', `Dokumen dicatat: ${nama}`, '', req.actor)
        await audit(c, req.actor, 'subbagsumda.pengadaan.dokumen.add', id, { jenis: b.jenis })
        return { id: dokId }
      })
      respond(res, 201, { item: dok })
    }),
  )

  /** Satu PDF per dokumen. Hak diperiksa SEBELUM body dibaca (403 mendahului 413). */
  router.post(
    '/:id/dokumen/:dokId/berkas',
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id)
      const dokId = idParam(req.params.dokId)
      const cek = await pool.query(
        'SELECT filename FROM sdl_sumda_pengadaan_dokumen WHERE id=$1::uuid AND paket_id=$2::uuid',
        [dokId, id],
      )
      if (cek.rowCount !== 1) throw new HttpError(404, 'not_found')
      if (cek.rows[0].filename) throw new HttpError(409, 'berkas_sudah_ada')
      const { blob, filename, sealed, digest } = await bacaPdf(req, evidenceKey)
      await simpanLampiran(store, 'sdl_sumda_pengadaan_dokumen', sealed, (s) =>
        withTransaction(pool, async (c) => {
          await kunci(c, id)
          const d = await c.query(
            'SELECT nama,filename FROM sdl_sumda_pengadaan_dokumen WHERE id=$1::uuid AND paket_id=$2::uuid FOR UPDATE',
            [dokId, id],
          )
          if (d.rowCount !== 1) throw new HttpError(404, 'not_found')
          if (d.rows[0].filename) throw new HttpError(409, 'berkas_sudah_ada')
          const n = (
            await c.query(
              'SELECT count(*)::int AS n FROM sdl_sumda_pengadaan_dokumen WHERE paket_id=$1::uuid AND sha256 IS NOT NULL',
              [id],
            )
          ).rows[0].n
          if (n >= MAKS_LAMPIRAN) throw new HttpError(409, 'batas_lampiran')
          await c.query(
            `UPDATE sdl_sumda_pengadaan_dokumen SET filename=$3,size_bytes=$4,sha256=$5,body=$6,storage_key=$7,berkas_by=$8,berkas_at=now()
          WHERE id=$1::uuid AND paket_id=$2::uuid`,
            [dokId, id, filename, blob.length, digest, s.body, s.storageKey, req.actor],
          )
          await naikVersi(c, id, req.actor)
          await riwayat(c, id, 'berkas_unggah', `Berkas PDF diunggah: ${d.rows[0].nama}`, '', req.actor)
          await audit(c, req.actor, 'subbagsumda.pengadaan.berkas.add', id)
        }),
      )
      respond(res, 201, { id: dokId, sha256: digest })
    }),
  )

  router.get(
    '/:id/dokumen/:dokId/berkas',
    handle(async (req, res) => {
      await needRead(req)
      const id = idParam(req.params.id)
      const dokId = idParam(req.params.dokId)
      const r = await pool.query(
        'SELECT filename,sha256,body,storage_key FROM sdl_sumda_pengadaan_dokumen WHERE id=$1::uuid AND paket_id=$2::uuid AND sha256 IS NOT NULL',
        [dokId, id],
      )
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      const plain = await bukaPdfDari(store, 'sdl_sumda_pengadaan_dokumen', r.rows[0], evidenceKey)
      pasangHeaderUnduh(res, r.rows[0].filename)
      await withTransaction(pool, (c) => audit(c, req.actor, 'subbagsumda.pengadaan.berkas.download', id))
      res.status(200).end(plain)
    }),
  )

  /** Hapus dokumen (beserta PDF-nya) selama paket belum Selesai — BAST paket Selesai tidak bisa dihapus. */
  router.delete(
    '/:id/dokumen/:dokId',
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id)
      const dokId = idParam(req.params.dokId)
      await withTransaction(pool, async (c) => {
        const k = await kunci(c, id)
        const d = await c.query(
          "DELETE FROM sdl_sumda_pengadaan_dokumen WHERE id=$1::uuid AND paket_id=$2::uuid AND $3::text<>'Selesai' RETURNING nama",
          [dokId, id, k.status],
        )
        if (d.rowCount !== 1) {
          const ada = await c.query(
            'SELECT 1 FROM sdl_sumda_pengadaan_dokumen WHERE id=$1::uuid AND paket_id=$2::uuid',
            [dokId, id],
          )
          throw ada.rowCount ? new HttpError(409, 'status_tidak_sesuai') : new HttpError(404, 'not_found')
        }
        await naikVersi(c, id, req.actor)
        await riwayat(c, id, 'dokumen_hapus', `Dokumen dihapus: ${d.rows[0].nama}`, '', req.actor)
        await audit(c, req.actor, 'subbagsumda.pengadaan.dokumen.delete', id)
      })
      respond(res, 200, { ok: true })
    }),
  )

  pasangPersiapan(router, {
    pool,
    store,
    evidenceKey,
    json,
    handle,
    need,
    needRead,
    kunci,
    naikVersi,
    riwayat,
    audit,
    versi,
    nilaiRupiah,
    ambil,
    TAHAP,
    P,
  })
  pasangKontrak(router, {
    pool,
    json,
    handle,
    need,
    kunci,
    naikVersi,
    riwayat,
    audit,
    versi,
    ambil,
    segarkanProgres,
    P,
  })
  pasangPelaksanaan(router, {
    pool,
    store,
    evidenceKey,
    json,
    handle,
    need,
    kunci,
    naikVersi,
    riwayat,
    audit,
    versi,
    ambil,
    segarkanProgres,
    P,
  })

  return router
}
