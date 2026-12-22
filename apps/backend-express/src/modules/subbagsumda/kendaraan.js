import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { contentDisposition } from '../../http/multipart.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { buildXlsx } from '../../http/xlsx.js'
import { createFileStore } from '../../storage/files.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { bacaPdf, bukaPdfDari, pasangHeaderUnduh, simpanLampiran } from './lampiran.js'
import { pasangImporKendaraan, sheetDaftar } from './kendaraan-impor.js'
import {
  FIELD_KENDARAAN,
  FIELD_PEMEGANG,
  GOLONGAN,
  JENIS_SERVIS,
  KONDISI_KENDARAAN,
  P,
  STATUS_KENDARAAN,
  SUBJEK,
  cekPemegang,
  nilaiKendaraan,
  nilaiPemegang,
  normBesar,
  sisaPajakSql,
  sisaServisSql,
  sisaStnkSql,
  subsatker as nilaiSubsatker,
  tahapPajakSql,
  tahapServisSql,
  tahapStnkSql,
} from './kendaraan-nilai.js'
import { SET_TAHAP2, cariPilihan, daftarPilihan, pastikanPilihan, pilihDenganLama } from './pilihan-master.js'
import {
  HARI_INI,
  HttpError,
  UUID_RE,
  body,
  idParam,
  makeHandle,
  permit,
  pernahMengubahSql,
  pilihan,
  tanggal,
  teks,
} from './umum.js'

const UKURAN_HALAMAN = new Set([5, 10, 50, 100])
const MAKS_JADWAL = 500
const MAKS_ENTRI = 200
const MAKS_OPSI = 200
const SET_JENIS = SET_TAHAP2.jenisKendaraan.key // R5H57 (migrasi 106)
// T19/R7: batas lampiran kendaraan (BA serah terima tidak dihitung). MAKS_LAMPIRAN bersama Sumda (10) tidak diubah.
const MAKS_LAMPIRAN_KENDARAAN = 20
const MAKS_DATA_SERAH = 8192
const BOLEH_UBAH = ['Aktif', 'Perbaikan'] // R6: Usulan Penghapusan beku, Dihapus hanya-baca
const LAMPIRAN_BEBAS = ['STNK', 'BPKB', 'LAINNYA'] // boleh dihapus; BA/SK tetap (R8, R20)

const handle = makeHandle({
  sdl_sumda_kendaraan_rangka_uq: 'nomor_rangka_ganda',
  sdl_sumda_kendaraan_nopol_uq: 'nopol_ganda',
  sdl_sumda_kendaraan_kode_nup_uq: 'kode_nup_ganda',
})

export const KOLOM_KENDARAAN = `k.id::text,k.golongan,k.jenis,k.merek_tipe,k.nopol_dinas,k.nomor_mesin,k.nomor_rangka,k.tahun,k.cc,k.kondisi,k.bbm,
  k.kode_barang,k.nup,k.subsatker,k.luar_satker,k.pemegang_personel_id::text,k.pemegang_teks,k.pemegang_jabatan,
  p.nama AS p_nama,coalesce(rm.short_name,p.pangkat) AS p_pangkat,p.nrp AS p_nrp,p.nip AS p_nip,p.deleted_at IS NOT NULL AS p_terarsip,
  k.tanggal_pajak::text AS tanggal_pajak,${sisaPajakSql()} AS sisa_pajak,${tahapPajakSql()} AS tahap_pajak,
  k.tanggal_stnk::text AS tanggal_stnk,${sisaStnkSql()} AS sisa_stnk,${tahapStnkSql()} AS tahap_stnk,
  k.jadwal_servis::text AS jadwal_servis,${sisaServisSql()} AS sisa_servis,${tahapServisSql()} AS tahap_servis,
  k.catatan,k.status,k.status_sebelum,k.usulan_alasan,uu.display_name AS usulan_name,k.usulan_by::text,k.usulan_at,
  du.display_name AS decided_name,k.decided_at,k.version,k.created_at,k.updated_at,k.updated_by::text`
const GABUNG = `LEFT JOIN sdl_sumda_personel p ON p.id=k.pemegang_personel_id
  LEFT JOIN sdl_polri_rank_master rm ON p.jenis IS DISTINCT FROM 'PNS' AND rm.code=p.pangkat
  LEFT JOIN sdl_users uu ON uu.id=k.usulan_by
  LEFT JOIN sdl_users du ON du.id=k.decided_by`
const DARI = `FROM sdl_sumda_kendaraan k ${GABUNG}`

export function mapKendaraan(r) {
  const pemegang = r.pemegang_personel_id
    ? {
        personelId: r.pemegang_personel_id,
        nama: r.p_nama,
        pangkatLabel: r.p_pangkat ?? '',
        nrp: r.p_nrp ?? '',
        nip: r.p_nip ?? '',
        terarsip: r.p_terarsip,
        teks: '',
        jabatan: r.pemegang_jabatan,
      }
    : r.pemegang_teks
      ? {
          personelId: null,
          nama: null,
          pangkatLabel: '',
          nrp: '',
          nip: '',
          terarsip: false,
          teks: r.pemegang_teks,
          jabatan: r.pemegang_jabatan,
        }
      : null
  return {
    id: r.id,
    golongan: r.golongan,
    jenis: r.jenis,
    merekTipe: r.merek_tipe,
    nopolDinas: r.nopol_dinas ?? '',
    nomorMesin: r.nomor_mesin,
    nomorRangka: r.nomor_rangka,
    tahun: r.tahun ?? null,
    cc: r.cc ?? null,
    kondisi: r.kondisi,
    bbm: r.bbm ?? '',
    kodeBarang: r.kode_barang ?? '',
    nup: r.nup ?? null,
    tanpaNup: r.kode_barang === null,
    subsatker: r.subsatker,
    luarSatker: r.luar_satker,
    pemegang,
    tanggalPajak: r.tanggal_pajak ?? '',
    sisaHariPajak: r.sisa_pajak ?? null,
    tahapPajak: r.tahap_pajak ?? null,
    tanggalStnk: r.tanggal_stnk ?? '',
    sisaHariStnk: r.sisa_stnk ?? null,
    tahapStnk: r.tahap_stnk ?? null,
    jadwalServis: r.jadwal_servis ?? '',
    sisaHariServis: r.sisa_servis ?? null,
    tahapServis: r.tahap_servis ?? null,
    catatan: r.catatan,
    status: r.status,
    statusSebelum: r.status_sebelum ?? null,
    usulan: r.usulan_at
      ? { alasan: r.usulan_alasan, oleh: r.usulan_by, olehNama: r.usulan_name ?? '', pada: r.usulan_at }
      : null,
    decidedByName: r.decided_name ?? null,
    decidedAt: r.decided_at ?? null,
    version: r.version,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    updatedBy: r.updated_by,
  }
}

async function ambil(c, id) {
  const r = await c.query(`SELECT ${KOLOM_KENDARAAN} ${DARI} WHERE k.id=$1::uuid`, [id])
  if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
  return mapKendaraan(r.rows[0])
}

/** K22: audit tanpa data pribadi/identitas kendaraan — hanya kunci daftar putih. */
export async function auditKendaraan(c, actor, event, subject, meta = {}) {
  const out = {}
  for (const k of ['status', 'fields', 'version', 'golongan', 'jenis', 'jumlah'])
    if (Object.hasOwn(meta, k)) out[k] = meta[k]
  await c.query(
    'INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
    [actor, `${SUBJEK}.${event}`, SUBJEK, subject, out],
  )
}

async function riwayat(c, id, dari, ke, catatan, oleh) {
  await c.query('INSERT INTO sdl_sumda_kendaraan_riwayat(kendaraan_id,dari,ke,catatan,oleh) VALUES($1,$2,$3,$4,$5)', [
    id,
    dari,
    ke,
    catatan,
    oleh,
  ])
}

function versi(v) {
  if (!Number.isSafeInteger(v) || v < 1) throw new HttpError(400, 'invalid_input')
  return v
}

async function kunci(c, id) {
  const r = await c.query(
    `SELECT id::text,status,status_sebelum,version,usulan_by::text,usulan_at,pemegang_personel_id::text,pemegang_teks,pemegang_jabatan,
            subsatker,luar_satker
       FROM sdl_sumda_kendaraan WHERE id=$1::uuid FOR UPDATE`,
    [id],
  )
  if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
  return r.rows[0]
}

async function naikVersi(c, id, actor) {
  await c.query('UPDATE sdl_sumda_kendaraan SET version=version+1,updated_by=$2,updated_at=now() WHERE id=$1::uuid', [
    id,
    actor,
  ])
}

async function hariIni(c) {
  return (await c.query(`SELECT (${HARI_INI})::text AS d`)).rows[0].d
}

const like = (q) => `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`

export function createSumdaKendaraanRouter({ pool, config, files: store = createFileStore(config) }) {
  const evidenceKey = config?.evidenceKey
  const router = Router()
  const json = rawBody(BODY_LIMITS.SUMDA)
  const { can, need } = permit(pool)

  router.get(
    '/capabilities',
    handle(async (req, res) => {
      const [read, manage, approve] = await Promise.all([P.read, P.manage, P.approve].map((k) => can(req.actor, k)))
      respond(res, 200, { canRead: read, canManage: manage, canApprove: approve })
    }),
  )

  router.get(
    '/opsi',
    handle(async (req, res) => {
      await need(req, P.read)
      const [jenis, lama, sub] = await Promise.all([
        daftarPilihan(pool, SET_JENIS, 'nama'),
        pool.query(
          `SELECT DISTINCT k.jenis AS v FROM sdl_sumda_kendaraan k WHERE k.status<>'Dihapus' AND NOT EXISTS(
         SELECT 1 FROM sdl_opsi_dropdown x WHERE x.set_key=$1 AND lower(x.name)=lower(k.jenis)) ORDER BY 1 LIMIT ${MAKS_OPSI}`,
          [SET_JENIS],
        ),
        pool.query(
          `SELECT DISTINCT subsatker AS v FROM sdl_sumda_kendaraan WHERE status<>'Dihapus' AND subsatker<>'' ORDER BY 1 LIMIT ${MAKS_OPSI}`,
        ),
      ])
      respond(res, 200, { jenis, jenisLama: lama.rows.map((r) => r.v), subsatker: sub.rows.map((r) => r.v) })
    }),
  )

  router.get(
    '/jadwal',
    handle(async (req, res) => {
      await need(req, P.read)
      const sumber = `SELECT k.id, 'pajak' AS jj, k.tanggal_pajak AS tgl, ${tahapPajakSql()} AS tahap FROM sdl_sumda_kendaraan k WHERE ${tahapPajakSql()} IS NOT NULL
      UNION ALL SELECT k.id, 'stnk', k.tanggal_stnk, ${tahapStnkSql()} FROM sdl_sumda_kendaraan k WHERE ${tahapStnkSql()} IS NOT NULL
      UNION ALL SELECT k.id, 'servis', k.jadwal_servis, ${tahapServisSql()} FROM sdl_sumda_kendaraan k WHERE ${tahapServisSql()} IS NOT NULL`
      const hitung = (await pool.query(`SELECT j.jj, j.tahap, count(*)::int AS n FROM (${sumber}) j GROUP BY 1, 2`))
        .rows
      const rows = (
        await pool.query(
          `SELECT j.jj, j.tgl::text AS j_tgl, (j.tgl - ${HARI_INI}) AS j_sisa, j.tahap AS j_tahap, ${KOLOM_KENDARAAN}
         FROM (${sumber}) j JOIN sdl_sumda_kendaraan k ON k.id=j.id ${GABUNG}
        ORDER BY j.tgl, j.jj, k.id LIMIT ${MAKS_JADWAL}`,
        )
      ).rows
      const n = (jj, t) => hitung.find((h) => h.jj === jj && h.tahap === t)?.n ?? 0
      respond(res, 200, {
        ringkas: {
          pajak: { 'H-30': n('pajak', 'H-30'), JATUH_TEMPO: n('pajak', 'JATUH_TEMPO') },
          stnk: { 'H-30': n('stnk', 'H-30'), JATUH_TEMPO: n('stnk', 'JATUH_TEMPO') },
          servis: { 'H-14': n('servis', 'H-14'), JATUH_TEMPO: n('servis', 'JATUH_TEMPO') },
        },
        items: rows.map((r) => ({
          jenisJadwal: r.jj,
          tanggal: r.j_tgl,
          sisaHari: r.j_sisa,
          tahap: r.j_tahap,
          kendaraan: mapKendaraan(r),
        })),
      })
    }),
  )

  async function dataRekap(db) {
    const [sub, jenis, kondisi, ringkas] = await Promise.all([
      db.query(
        `SELECT subsatker, golongan, count(*)::int AS n FROM sdl_sumda_kendaraan WHERE status<>'Dihapus' GROUP BY 1, 2 ORDER BY 1, 2`,
      ),
      db.query(
        `SELECT golongan, jenis, count(*)::int AS n FROM sdl_sumda_kendaraan WHERE status<>'Dihapus' GROUP BY 1, 2 ORDER BY 1, 2`,
      ),
      db.query(`SELECT kondisi, count(*)::int AS n FROM sdl_sumda_kendaraan WHERE status<>'Dihapus' GROUP BY 1`),
      db.query(`SELECT count(*)::int AS total,
                       count(*) FILTER (WHERE golongan='R2')::int AS r2, count(*) FILTER (WHERE golongan='R4')::int AS r4,
                       count(*) FILTER (WHERE luar_satker)::int AS luar, count(*) FILTER (WHERE kode_barang IS NULL)::int AS tanpa_nup
                  FROM sdl_sumda_kendaraan WHERE status<>'Dihapus'`),
    ])
    const perSub = new Map()
    for (const r of sub.rows) {
      const e = perSub.get(r.subsatker) ?? { subsatker: r.subsatker, R2: 0, R4: 0, total: 0 }
      e[r.golongan] = r.n
      e.total += r.n
      perSub.set(r.subsatker, e)
    }
    const g = ringkas.rows[0]
    return {
      total: g.total,
      perGolongan: { R2: g.r2, R4: g.r4 },
      luarSatker: g.luar,
      tanpaNup: g.tanpa_nup,
      perSubsatker: [...perSub.values()],
      perJenis: jenis.rows.map((r) => ({ golongan: r.golongan, jenis: r.jenis, jumlah: r.n })),
      perKondisi: KONDISI_KENDARAAN.map((k) => ({
        kondisi: k,
        jumlah: kondisi.rows.find((r) => r.kondisi === k)?.n ?? 0,
      })),
    }
  }

  router.get(
    '/rekap',
    handle(async (req, res) => {
      await need(req, P.read)
      for (const [k, v] of Object.entries(req.query))
        if (k !== 'format' || v !== 'xlsx') throw new HttpError(400, 'invalid_input')
      const d = await dataRekap(pool)
      if (req.query.format !== 'xlsx') {
        respond(res, 200, d)
        return
      }
      // R11: sheet Daftar berformat DATA R4 (bisa diimpor ulang, sheet "Daftar R4"/"Daftar R2" + golongan yang sama).
      const rows = (
        await pool.query(
          `SELECT ${KOLOM_KENDARAAN},(SELECT e.pemegang_teks FROM sdl_sumda_kendaraan_pemegang e
                                    WHERE e.kendaraan_id=k.id ORDER BY e.urutan DESC OFFSET 1 LIMIT 1) AS pemegang_lama_teks,
              (SELECT coalesce(pl.nama, '') FROM sdl_sumda_kendaraan_pemegang e LEFT JOIN sdl_sumda_personel pl ON pl.id=e.pemegang_personel_id
                WHERE e.kendaraan_id=k.id ORDER BY e.urutan DESC OFFSET 1 LIMIT 1) AS pemegang_lama_nama
         ${DARI} WHERE k.status<>'Dihapus' ORDER BY k.golongan, lower(k.jenis), k.nopol_dinas NULLS LAST, k.id`,
        )
      ).rows
      const daftar = rows.map((r) => ({
        ...mapKendaraan(r),
        pemegangLama: r.pemegang_lama_nama || r.pemegang_lama_teks || '',
      }))
      const rekap = [
        [{ v: 'REKAP KENDARAAN DINAS', bold: true }],
        [],
        [{ v: 'Total', bold: true }, d.total],
        ['R2', d.perGolongan.R2],
        ['R4', d.perGolongan.R4],
        ['Luar Satker', d.luarSatker],
        ['Belum ber-NUP', d.tanpaNup],
        [],
        [
          { v: 'Subsatker', bold: true },
          { v: 'R2', bold: true },
          { v: 'R4', bold: true },
          { v: 'Jumlah', bold: true },
        ],
        ...d.perSubsatker.map((s) => [s.subsatker || '(tanpa subsatker)', s.R2, s.R4, s.total]),
        [],
        [
          { v: 'Golongan', bold: true },
          { v: 'Jenis', bold: true },
          { v: 'Jumlah', bold: true },
        ],
        ...d.perJenis.map((j) => [j.golongan, j.jenis, j.jumlah]),
        [],
        [
          { v: 'Kondisi', bold: true },
          { v: 'Jumlah', bold: true },
        ],
        ...d.perKondisi.map((k) => [k.kondisi, k.jumlah]),
      ]
      const xlsx = buildXlsx([
        { name: 'Rekap', widths: [36, 12, 12, 12], rows: rekap },
        ...GOLONGAN.slice()
          .reverse()
          .map((g) =>
            sheetDaftar(
              `Daftar ${g}`,
              daftar.filter((k) => k.golongan === g),
            ),
          ),
      ])
      // Pola laporan.js: audit ekspor ditulis SEBELUM berkas dikirim; gagal -> 503 (handle).
      await withTransaction(pool, (c) => auditKendaraan(c, req.actor, 'export', 'rekap', { jumlah: daftar.length }))
      res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.set('Content-Disposition', contentDisposition('attachment', 'rekap-kendaraan-dinas.xlsx'))
      res.set('X-Content-Type-Options', 'nosniff')
      res.set('Cache-Control', 'no-store')
      res.status(200).end(xlsx)
    }),
  )

  pasangImporKendaraan(router, { pool, need, handle })

  router.get(
    '/',
    handle(async (req, res) => {
      await need(req, P.read)
      const q = teks(req.query.q ?? '', 0, 100)
      const s = (k) => String(req.query[k] ?? '')
      const golongan = s('golongan')
      const kondisi = s('kondisi')
      const status = s('status')
      const jenis = normBesar(teks(req.query.jenis ?? '', 0, 120))
      const sub = nilaiSubsatker(req.query.subsatker ?? '')
      const luar = s('luarSatker')
      const tanpaNup = s('tanpaNup')
      const jadwal = s('jadwal')
      const tahap = s('tahap')
      if (golongan !== '' && !GOLONGAN.includes(golongan)) throw new HttpError(400, 'invalid_input')
      if (kondisi !== '' && !KONDISI_KENDARAAN.includes(kondisi)) throw new HttpError(400, 'invalid_input')
      if (status !== '' && !STATUS_KENDARAAN.includes(status)) throw new HttpError(400, 'invalid_input')
      if (!['', '0', '1'].includes(luar) || !['', '1'].includes(tanpaNup)) throw new HttpError(400, 'invalid_input')
      // Tahap H-30 hanya untuk pajak/STNK, H-14 hanya untuk servis; tahap tanpa jadwal tidak bermakna.
      const tahapSah = {
        pajak: ['H-30', 'JATUH_TEMPO'],
        stnk: ['H-30', 'JATUH_TEMPO'],
        servis: ['H-14', 'JATUH_TEMPO'],
      }
      if (jadwal !== '' && !tahapSah[jadwal]) throw new HttpError(400, 'invalid_input')
      if (tahap !== '' && (jadwal === '' || !tahapSah[jadwal].includes(tahap)))
        throw new HttpError(400, 'invalid_input')
      const page = req.query.page === undefined ? 1 : parseGoInt(String(req.query.page))
      const size = req.query.size === undefined ? 10 : parseGoInt(String(req.query.size))
      if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size))
        throw new HttpError(400, 'invalid_input')

      const where = []
      const args = []
      const tambah = (v, f) => {
        args.push(v)
        where.push(f(`$${args.length}`))
      }
      if (q !== '') {
        tambah(
          like(q),
          (
            n,
          ) => `(k.nopol_dinas ILIKE ${n} OR k.nomor_rangka ILIKE ${n} OR k.nomor_mesin ILIKE ${n} OR k.merek_tipe ILIKE ${n}
        OR k.jenis ILIKE ${n} OR k.pemegang_teks ILIKE ${n} OR p.nama ILIKE ${n})`,
        )
      }
      if (golongan !== '') tambah(golongan, (n) => `k.golongan=${n}`)
      if (jenis !== '') tambah(jenis, (n) => `k.jenis=${n}`)
      if (kondisi !== '') tambah(kondisi, (n) => `k.kondisi=${n}`)
      if (sub !== '') tambah(sub, (n) => `k.subsatker=${n}`)
      if (luar !== '') where.push(luar === '1' ? 'k.luar_satker' : 'NOT k.luar_satker')
      if (tanpaNup === '1') where.push('k.kode_barang IS NULL')
      if (status !== '') tambah(status, (n) => `k.status=${n}`)
      else where.push("k.status<>'Dihapus'")
      if (jadwal !== '') {
        const t = { pajak: tahapPajakSql(), stnk: tahapStnkSql(), servis: tahapServisSql() }[jadwal]
        if (tahap !== '') tambah(tahap, (n) => `(${t})=${n}`)
        else where.push(`(${t}) IS NOT NULL`)
      }
      const w = where.join(' AND ')
      const total = Number((await pool.query(`SELECT count(*) ${DARI} WHERE ${w}`, args)).rows[0].count)
      const rows = (
        await pool.query(
          `SELECT ${KOLOM_KENDARAAN} ${DARI} WHERE ${w}
        ORDER BY k.golongan, lower(k.jenis), k.nopol_dinas NULLS LAST, k.id LIMIT ${size} OFFSET ${(page - 1) * size}`,
          args,
        )
      ).rows
      respond(res, 200, { items: rows.map(mapKendaraan), total, page, size })
    }),
  )

  router.post(
    '/',
    json,
    handle(async (req, res) => {
      await need(req, P.manage)
      const b = body(req, [...FIELD_KENDARAAN, ...FIELD_PEMEGANG])
      const v = nilaiKendaraan(b)
      const pg = nilaiPemegang(b)
      const item = await withTransaction(pool, async (c) => {
        v.jenis = await pastikanPilihan(c, SET_JENIS, v.jenis) // R5H57 K2: Jenis dari daftar Superadmin
        await cekPemegang(c, pg.personelId)
        const id = (
          await c.query(
            `INSERT INTO sdl_sumda_kendaraan(golongan,jenis,merek_tipe,nopol_dinas,nomor_mesin,nomor_rangka,tahun,cc,kondisi,bbm,kode_barang,nup,
                                         subsatker,luar_satker,pemegang_personel_id,pemegang_teks,pemegang_jabatan,tanggal_pajak,tanggal_stnk,
                                         jadwal_servis,catatan,created_by,updated_by)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::uuid,$16,$17,$18,$19,$20,$21,$22,$22) RETURNING id::text`,
            [
              v.golongan,
              v.jenis,
              v.merekTipe,
              v.nopolDinas,
              v.nomorMesin,
              v.nomorRangka,
              v.tahun,
              v.cc,
              v.kondisi,
              v.bbm,
              v.kodeBarang,
              v.nup,
              v.subsatker,
              v.luarSatker,
              pg.personelId,
              pg.teks,
              pg.jabatan,
              v.tanggalPajak,
              v.tanggalStnk,
              v.jadwalServis,
              v.catatan,
              req.actor,
            ],
          )
        ).rows[0].id
        if (pg.personelId || pg.teks) {
          await c.query(
            `INSERT INTO sdl_sumda_kendaraan_pemegang(kendaraan_id,asal,pemegang_personel_id,pemegang_teks,pemegang_jabatan,subsatker,luar_satker,created_by)
           VALUES($1::uuid,'awal',$2::uuid,$3,$4,$5,$6,$7)`,
            [id, pg.personelId, pg.teks, pg.jabatan, v.subsatker, v.luarSatker, req.actor],
          )
        }
        await riwayat(c, id, null, 'Aktif', '', req.actor)
        await auditKendaraan(c, req.actor, 'create', id, { status: 'Aktif', golongan: v.golongan, jenis: v.jenis })
        return ambil(c, id)
      })
      respond(res, 201, { item })
    }),
  )

  router.get(
    '/:id',
    handle(async (req, res) => {
      await need(req, P.read)
      const id = idParam(req.params.id)
      const item = await ambil(pool, id)
      const [pemegang, servis, lampiran, hist] = await Promise.all([
        pool.query(
          `SELECT e.id::text,e.urutan,e.asal,e.tanggal::text AS tanggal,e.pemegang_personel_id::text,e.pemegang_teks,e.pemegang_jabatan,
                p.nama AS p_nama,coalesce(rm.short_name,p.pangkat) AS p_pangkat,p.nrp AS p_nrp,p.nip AS p_nip,
                e.subsatker,e.luar_satker,e.catatan,e.lampiran_id::text,e.koreksi_dari::text,u.display_name,e.created_at
           FROM sdl_sumda_kendaraan_pemegang e
           LEFT JOIN sdl_sumda_personel p ON p.id=e.pemegang_personel_id
           LEFT JOIN sdl_polri_rank_master rm ON p.jenis IS DISTINCT FROM 'PNS' AND rm.code=p.pangkat
           LEFT JOIN sdl_users u ON u.id=e.created_by
          WHERE e.kendaraan_id=$1::uuid ORDER BY e.urutan`,
          [id],
        ),
        pool.query(
          `SELECT e.id::text,e.tanggal::text AS tanggal,e.jenis,e.uraian,e.pelaksana,e.km,e.kondisi,e.jadwal_berikutnya::text AS jadwal_berikutnya,
                e.koreksi_dari::text,u.display_name,e.created_at
           FROM sdl_sumda_kendaraan_servis e LEFT JOIN sdl_users u ON u.id=e.created_by
          WHERE e.kendaraan_id=$1::uuid ORDER BY e.tanggal DESC, e.created_at DESC LIMIT ${MAKS_ENTRI + 1}`,
          [id],
        ),
        pool.query(
          `SELECT l.id::text,l.jenis,l.filename,l.size_bytes,l.uploaded_by::text,u.display_name,l.uploaded_at
           FROM sdl_sumda_kendaraan_lampiran l LEFT JOIN sdl_users u ON u.id=l.uploaded_by
          WHERE l.kendaraan_id=$1::uuid ORDER BY l.uploaded_at, l.id`,
          [id],
        ),
        pool.query(
          `SELECT h.dari,h.ke,h.catatan,u.display_name,h.pada FROM sdl_sumda_kendaraan_riwayat h
           LEFT JOIN sdl_users u ON u.id=h.oleh WHERE h.kendaraan_id=$1::uuid ORDER BY h.id`,
          [id],
        ),
      ])
      respond(res, 200, {
        item,
        pemegang: pemegang.rows.map((e) => ({
          id: e.id,
          urutan: Number(e.urutan),
          asal: e.asal,
          tanggal: e.tanggal ?? '',
          personelId: e.pemegang_personel_id ?? null,
          nama: e.p_nama ?? null,
          pangkatLabel: e.p_pangkat ?? '',
          nrp: e.p_nrp ?? '',
          nip: e.p_nip ?? '',
          teks: e.pemegang_teks,
          jabatan: e.pemegang_jabatan,
          subsatker: e.subsatker,
          luarSatker: e.luar_satker,
          catatan: e.catatan,
          lampiranId: e.lampiran_id ?? null,
          koreksiDari: e.koreksi_dari ?? null,
          olehNama: e.display_name ?? '',
          pada: e.created_at,
        })),
        servis: servis.rows.slice(0, MAKS_ENTRI).map((e) => ({
          id: e.id,
          tanggal: e.tanggal,
          jenis: e.jenis,
          uraian: e.uraian,
          pelaksana: e.pelaksana,
          km: e.km ?? null,
          kondisi: e.kondisi,
          jadwalBerikutnya: e.jadwal_berikutnya ?? '',
          koreksiDari: e.koreksi_dari ?? null,
          olehNama: e.display_name ?? '',
          pada: e.created_at,
        })),
        servisTerpotong: servis.rows.length > MAKS_ENTRI,
        lampiran: lampiran.rows.map((l) => ({
          id: l.id,
          jenis: l.jenis,
          filename: l.filename,
          size: l.size_bytes,
          uploadedBy: l.uploaded_by,
          uploadedByName: l.display_name ?? '',
          uploadedAt: l.uploaded_at,
        })),
        riwayat: hist.rows.map((h) => ({
          dari: h.dari,
          ke: h.ke,
          catatan: h.catatan,
          oleh: h.display_name ?? '',
          pada: h.pada,
        })),
      })
    }),
  )

  router.patch(
    '/:id',
    json,
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id).toLowerCase()
      const b = body(req, [...FIELD_KENDARAAN, ...FIELD_PEMEGANG, 'version'])
      const version = versi(b.version)
      const v = nilaiKendaraan(b)
      const kirimPemegang = FIELD_PEMEGANG.some((f) => Object.hasOwn(b, f))
      const pg = kirimPemegang ? nilaiPemegang(b) : null
      const item = await withTransaction(pool, async (c) => {
        const kanon = await cariPilihan(c, SET_JENIS, v.jenis) // R5H57 K17: pilihan sebelum baris
        const k = await kunci(c, id)
        if (k.version !== version) throw new HttpError(409, 'version_conflict')
        if (!BOLEH_UBAH.includes(k.status)) throw new HttpError(409, 'status_tidak_sesuai') // R6
        v.jenis = pilihDenganLama(
          kanon,
          v.jenis,
          (await c.query('SELECT jenis FROM sdl_sumda_kendaraan WHERE id=$1::uuid', [id])).rows[0].jenis,
        )
        // K11: pemegang hanya berpindah lewat serah terima (BA wajib). Nilai yang SAMA boleh ikut dikirim.
        if (
          pg &&
          (pg.personelId !== (k.pemegang_personel_id ?? null) ||
            pg.teks !== k.pemegang_teks ||
            pg.jabatan !== k.pemegang_jabatan)
        ) {
          throw new HttpError(409, 'pakai_serah_terima')
        }
        const lama = (
          await c.query(
            `SELECT golongan,jenis,merek_tipe,nopol_dinas,nomor_mesin,nomor_rangka,tahun,cc,kondisi,bbm,kode_barang,nup,subsatker,luar_satker,
                tanggal_pajak::text,tanggal_stnk::text,jadwal_servis::text,catatan FROM sdl_sumda_kendaraan WHERE id=$1::uuid`,
            [id],
          )
        ).rows[0]
        const baru = {
          golongan: v.golongan,
          jenis: v.jenis,
          merek_tipe: v.merekTipe,
          nopol_dinas: v.nopolDinas,
          nomor_mesin: v.nomorMesin,
          nomor_rangka: v.nomorRangka,
          tahun: v.tahun,
          cc: v.cc,
          kondisi: v.kondisi,
          bbm: v.bbm,
          kode_barang: v.kodeBarang,
          nup: v.nup,
          subsatker: v.subsatker,
          luar_satker: v.luarSatker,
          tanggal_pajak: v.tanggalPajak,
          tanggal_stnk: v.tanggalStnk,
          jadwal_servis: v.jadwalServis,
          catatan: v.catatan,
        }
        const fields = Object.keys(baru).filter((f) => (lama[f] ?? null) !== (baru[f] ?? null))
        await c.query(
          `UPDATE sdl_sumda_kendaraan SET golongan=$2,jenis=$3,merek_tipe=$4,nopol_dinas=$5,nomor_mesin=$6,nomor_rangka=$7,tahun=$8,cc=$9,kondisi=$10,
                bbm=$11,kode_barang=$12,nup=$13,subsatker=$14,luar_satker=$15,tanggal_pajak=$16,tanggal_stnk=$17,jadwal_servis=$18,catatan=$19,
                updated_by=$20,updated_at=now(),version=version+1 WHERE id=$1::uuid`,
          [
            id,
            v.golongan,
            v.jenis,
            v.merekTipe,
            v.nopolDinas,
            v.nomorMesin,
            v.nomorRangka,
            v.tahun,
            v.cc,
            v.kondisi,
            v.bbm,
            v.kodeBarang,
            v.nup,
            v.subsatker,
            v.luarSatker,
            v.tanggalPajak,
            v.tanggalStnk,
            v.jadwalServis,
            v.catatan,
            req.actor,
          ],
        )
        await auditKendaraan(c, req.actor, 'update', id, { fields, version: version + 1 })
        return ambil(c, id)
      })
      respond(res, 200, { item })
    }),
  )

  router.post(
    '/:id/aksi',
    json,
    handle(async (req, res) => {
      const id = idParam(req.params.id).toLowerCase()
      const b = body(req, ['aksi', 'catatan', 'version'])
      const aksi = pilihan(b.aksi, ['perbaikan', 'aktifkan', 'usulkan_hapus', 'setujui_hapus', 'tolak_hapus'])
      if (aksi === 'setujui_hapus' || aksi === 'tolak_hapus') await need(req, P.approve)
      else await need(req, P.manage)
      const version = versi(b.version)
      const catatan = teks(b.catatan, 0, 1000, { multiline: true })
      if (['usulkan_hapus', 'tolak_hapus'].includes(aksi) && [...catatan].length < 8)
        throw new HttpError(400, 'invalid_input')

      const item = await withTransaction(pool, async (c) => {
        const k = await kunci(c, id)
        if (k.version !== version) throw new HttpError(409, 'version_conflict')
        const dari = k.status
        const syarat = {
          perbaikan: ['Aktif'],
          aktifkan: ['Perbaikan'],
          usulkan_hapus: ['Aktif', 'Perbaikan'],
          setujui_hapus: ['Usulan Penghapusan'],
          tolak_hapus: ['Usulan Penghapusan'],
        }[aksi]
        if (!syarat.includes(dari)) throw new HttpError(409, 'status_tidak_sesuai')

        if (aksi === 'perbaikan' || aksi === 'aktifkan') {
          const ke = aksi === 'perbaikan' ? 'Perbaikan' : 'Aktif'
          await c.query(
            'UPDATE sdl_sumda_kendaraan SET status=$2,updated_by=$3,updated_at=now(),version=version+1 WHERE id=$1::uuid',
            [id, ke, req.actor],
          )
          await riwayat(c, id, dari, ke, catatan, req.actor)
          await auditKendaraan(c, req.actor, aksi === 'perbaikan' ? 'perbaikan_status' : 'aktifkan', id, { status: ke })
        } else if (aksi === 'usulkan_hapus') {
          await c.query(
            `UPDATE sdl_sumda_kendaraan SET status='Usulan Penghapusan',status_sebelum=$2,usulan_alasan=$3,usulan_by=$4::uuid,usulan_at=now(),
                  updated_by=$4::uuid,updated_at=now(),version=version+1 WHERE id=$1::uuid`,
            [id, dari, catatan, req.actor],
          )
          await riwayat(c, id, dari, 'Usulan Penghapusan', catatan, req.actor)
          await auditKendaraan(c, req.actor, 'usulkan_hapus', id, { status: 'Usulan Penghapusan' })
        } else {
          if (aksi === 'setujui_hapus') {
            // K2/K15: wajib SK/BA penghapusan yang diunggah SEJAK usulan.
            const ada = (
              await c.query(
                `SELECT EXISTS(SELECT 1 FROM sdl_sumda_kendaraan_lampiran WHERE kendaraan_id=$1::uuid AND jenis='SK_PENGHAPUSAN'
                             AND uploaded_at >= $2::timestamptz) AS ok`,
                [id, k.usulan_at],
              )
            ).rows[0].ok
            if (!ada) throw new HttpError(409, 'lampiran_wajib')
          }
          const ke = aksi === 'setujui_hapus' ? 'Dihapus' : k.status_sebelum
          // R1 (T22): pemutus bukan pengusul dan TIDAK mengubah kendaraan SEJAK usulan (pola aset K39), diputus di WHERE + CHECK DB.
          const set =
            aksi === 'setujui_hapus'
              ? `status='Dihapus',decided_by=$2::uuid,decided_at=now()`
              : `status=status_sebelum,status_sebelum=NULL,usulan_alasan='',usulan_by=NULL,usulan_at=NULL`
          const r = await c.query(
            `UPDATE sdl_sumda_kendaraan SET ${set},updated_at=now(),version=version+1
            WHERE id=$1::uuid AND status='Usulan Penghapusan' AND version=$3 AND usulan_by<>$2::uuid
              AND NOT ${pernahMengubahSql(SUBJEK, '$4', '$2', { tambahan: ['serah_terima', 'servis.add'], sejak: '$5' })}`,
            [id, req.actor, version, id, k.usulan_at],
          )
          if (r.rowCount !== 1) throw new HttpError(403, 'self_review_forbidden')
          await riwayat(c, id, dari, ke, catatan, req.actor)
          await auditKendaraan(c, req.actor, aksi, id, { status: ke })
        }
        return ambil(c, id)
      })
      respond(res, 200, { item })
    }),
  )

  router.post(
    '/:id/servis',
    json,
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id).toLowerCase()
      const b = body(req, [
        'tanggal',
        'jenis',
        'uraian',
        'pelaksana',
        'km',
        'kondisi',
        'jadwalBerikutnya',
        'koreksiDari',
        'version',
      ])
      const version = versi(b.version)
      const tgl = tanggal(b.tanggal, 2000, 2100)
      if (!tgl) throw new HttpError(400, 'invalid_input')
      const jenis = pilihan(b.jenis, JENIS_SERVIS)
      const uraian = teks(b.uraian, 3, 1000, { multiline: true })
      const pelaksana = teks(b.pelaksana, 0, 200)
      let km = null
      if (b.km !== undefined && b.km !== null && b.km !== '') {
        if (!Number.isSafeInteger(b.km) || b.km < 0 || b.km > 9999999) throw new HttpError(400, 'invalid_input')
        km = b.km
      }
      const kondisi = pilihan(b.kondisi, KONDISI_KENDARAAN)
      const jadwal = tanggal(b.jadwalBerikutnya, 2000, 2100)
      if (jenis === 'RUTIN' && !jadwal) throw new HttpError(400, 'invalid_input')
      if (jadwal && jadwal <= tgl) throw new HttpError(400, 'invalid_input')
      let koreksi = null
      if (b.koreksiDari !== undefined && b.koreksiDari !== null && b.koreksiDari !== '') {
        if (typeof b.koreksiDari !== 'string' || !UUID_RE.test(b.koreksiDari)) throw new HttpError(400, 'invalid_input')
        koreksi = b.koreksiDari
      }
      const item = await withTransaction(pool, async (c) => {
        const k = await kunci(c, id)
        if (k.version !== version) throw new HttpError(409, 'version_conflict')
        if (!BOLEH_UBAH.includes(k.status)) throw new HttpError(409, 'status_tidak_sesuai') // R6
        if (tgl > (await hariIni(c))) throw new HttpError(400, 'invalid_input') // tidak di masa depan (WIB)
        // FK komposit (koreksi_dari, kendaraan_id): entri kendaraan lain -> 23503 -> 400.
        await c.query(
          `INSERT INTO sdl_sumda_kendaraan_servis(kendaraan_id,tanggal,jenis,uraian,pelaksana,km,kondisi,jadwal_berikutnya,koreksi_dari,created_by)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9::uuid,$10)`,
          [id, tgl, jenis, uraian, pelaksana, km, kondisi, jadwal, koreksi, req.actor],
        )
        await c.query(
          `UPDATE sdl_sumda_kendaraan SET kondisi=$2,jadwal_servis=coalesce($3::date,jadwal_servis),updated_by=$4,updated_at=now(),
                version=version+1 WHERE id=$1::uuid`,
          [id, kondisi, jadwal, req.actor],
        )
        await auditKendaraan(c, req.actor, 'servis.add', id, { version: version + 1 })
        return ambil(c, id)
      })
      respond(res, 201, { item })
    }),
  )

  const KUNCI_SERAH = [
    'tanggal',
    'pemegangPersonelId',
    'pemegangTeks',
    'pemegangJabatan',
    'subsatker',
    'luarSatker',
    'catatan',
    'koreksiDari',
    'version',
  ]

  function dataSerah(fields) {
    const kunciField = Object.keys(fields)
    if (
      kunciField.length !== 1 ||
      kunciField[0] !== 'data' ||
      typeof fields.data !== 'string' ||
      fields.data.length > MAKS_DATA_SERAH
    ) {
      throw new HttpError(400, 'invalid_body')
    }
    let d
    try {
      d = JSON.parse(fields.data)
    } catch {
      throw new HttpError(400, 'invalid_body')
    }
    if (!d || typeof d !== 'object' || Array.isArray(d) || Object.keys(d).some((k) => !KUNCI_SERAH.includes(k)))
      throw new HttpError(400, 'invalid_body')
    const tgl = tanggal(d.tanggal, 2000, 2100)
    if (!tgl) throw new HttpError(400, 'invalid_input')
    const pg = nilaiPemegang(d)
    if (!pg.personelId && !pg.teks) throw new HttpError(400, 'invalid_input') // serah terima selalu ke pemegang baru (R4)
    let koreksi = null
    if (d.koreksiDari !== undefined && d.koreksiDari !== null && d.koreksiDari !== '') {
      if (typeof d.koreksiDari !== 'string' || !UUID_RE.test(d.koreksiDari)) throw new HttpError(400, 'invalid_input')
      koreksi = d.koreksiDari.toLowerCase()
    }
    if (d.luarSatker !== undefined && d.luarSatker !== null && typeof d.luarSatker !== 'boolean')
      throw new HttpError(400, 'invalid_input')
    return {
      tgl,
      pg,
      koreksi,
      version: versi(d.version),
      catatan: teks(d.catatan, 0, 1000, { multiline: true }),
      subsatker: Object.hasOwn(d, 'subsatker') ? nilaiSubsatker(d.subsatker) : undefined,
      luarSatker: d.luarSatker === undefined || d.luarSatker === null ? undefined : d.luarSatker,
    }
  }

  async function cekStatus(c, id, boleh, lock) {
    const r = await c.query(`SELECT status FROM sdl_sumda_kendaraan WHERE id=$1::uuid${lock ? ' FOR UPDATE' : ''}`, [
      id,
    ])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    if (!boleh.includes(r.rows[0].status)) throw new HttpError(409, 'status_tidak_sesuai')
    return r.rows[0].status
  }

  router.post(
    '/:id/serah-terima',
    handle(async (req, res) => {
      await need(req, P.manage) // hak SEBELUM body multipart dibaca
      const id = idParam(req.params.id).toLowerCase()
      await cekStatus(pool, id, BOLEH_UBAH, false)
      const { blob, filename, sealed, digest, fields } = await bacaPdf(req, evidenceKey)
      const d = dataSerah(fields)
      const item = await simpanLampiran(store, 'sdl_sumda_kendaraan_lampiran', sealed, (s) =>
        withTransaction(pool, async (c) => {
          const k = await kunci(c, id)
          if (k.version !== d.version) throw new HttpError(409, 'version_conflict')
          if (!BOLEH_UBAH.includes(k.status)) throw new HttpError(409, 'status_tidak_sesuai') // R6
          await cekPemegang(c, d.pg.personelId)
          if (d.tgl > (await hariIni(c))) throw new HttpError(400, 'invalid_input')
          if (d.koreksi) {
            // R5: koreksi hanya untuk entri terakhir yang berlaku (yang menentukan pemegang sekarang).
            const e = await c.query(
              'SELECT 1 FROM sdl_sumda_kendaraan_pemegang WHERE id=$1::uuid AND kendaraan_id=$2::uuid',
              [d.koreksi, id],
            )
            if (e.rowCount !== 1) throw new HttpError(400, 'invalid_input')
            const akhir = (
              await c.query(
                'SELECT id::text FROM sdl_sumda_kendaraan_pemegang WHERE kendaraan_id=$1::uuid ORDER BY urutan DESC LIMIT 1',
                [id],
              )
            ).rows[0]
            if (akhir.id !== d.koreksi) throw new HttpError(409, 'bukan_entri_terakhir')
          }
          const sub = d.subsatker ?? k.subsatker
          const luar = d.luarSatker ?? k.luar_satker
          const lid = (
            await c.query(
              `INSERT INTO sdl_sumda_kendaraan_lampiran(kendaraan_id,jenis,filename,size_bytes,sha256,body,storage_key,uploaded_by)
         VALUES($1::uuid,'BA_SERAH_TERIMA',$2,$3,$4,$5,$6,$7) RETURNING id::text`,
              [id, filename, blob.length, digest, s.body, s.storageKey, req.actor],
            )
          ).rows[0].id
          await c.query(
            `INSERT INTO sdl_sumda_kendaraan_pemegang(kendaraan_id,asal,tanggal,pemegang_personel_id,pemegang_teks,pemegang_jabatan,subsatker,luar_satker,
                                                  catatan,lampiran_id,koreksi_dari,created_by)
         VALUES($1::uuid,$2,$3,$4::uuid,$5,$6,$7,$8,$9,$10::uuid,$11::uuid,$12)`,
            [
              id,
              d.koreksi ? 'koreksi' : 'serah_terima',
              d.tgl,
              d.pg.personelId,
              d.pg.teks,
              d.pg.jabatan,
              sub,
              luar,
              d.catatan,
              lid,
              d.koreksi,
              req.actor,
            ],
          )
          // Invarian: pemegang di tabel kendaraan = entri pemegang dengan urutan terbesar.
          await c.query(
            `UPDATE sdl_sumda_kendaraan SET pemegang_personel_id=$2::uuid,pemegang_teks=$3,pemegang_jabatan=$4,subsatker=$5,luar_satker=$6,
                updated_by=$7,updated_at=now(),version=version+1 WHERE id=$1::uuid`,
            [id, d.pg.personelId, d.pg.teks, d.pg.jabatan, sub, luar, req.actor],
          )
          await auditKendaraan(c, req.actor, 'serah_terima', id, { version: d.version + 1 })
          return ambil(c, id)
        }),
      )
      respond(res, 201, { item })
    }),
  )

  const BOLEH_UNGGAH = ['Aktif', 'Perbaikan', 'Usulan Penghapusan']

  router.post(
    '/:id/lampiran',
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id).toLowerCase()
      await cekStatus(pool, id, BOLEH_UNGGAH, false)
      const { blob, filename, sealed, digest, fields } = await bacaPdf(req, evidenceKey)
      const kunciField = Object.keys(fields)
      if (kunciField.length !== 1 || kunciField[0] !== 'jenis') throw new HttpError(400, 'invalid_body')
      // R8: BA hanya lewat /serah-terima; SK hanya saat Usulan Penghapusan.
      const jenis = pilihan(fields.jenis, ['SK_PENGHAPUSAN', ...LAMPIRAN_BEBAS])
      const row = await simpanLampiran(store, 'sdl_sumda_kendaraan_lampiran', sealed, (s) =>
        withTransaction(pool, async (c) => {
          const status = await cekStatus(c, id, BOLEH_UNGGAH, true)
          if (jenis === 'SK_PENGHAPUSAN' && status !== 'Usulan Penghapusan')
            throw new HttpError(409, 'status_tidak_sesuai')
          const n = (
            await c.query(
              "SELECT count(*)::int AS n FROM sdl_sumda_kendaraan_lampiran WHERE kendaraan_id=$1::uuid AND jenis<>'BA_SERAH_TERIMA'",
              [id],
            )
          ).rows[0].n
          if (n >= MAKS_LAMPIRAN_KENDARAAN) throw new HttpError(409, 'batas_lampiran') // R7
          const r = (
            await c.query(
              `INSERT INTO sdl_sumda_kendaraan_lampiran(kendaraan_id,jenis,filename,size_bytes,sha256,body,storage_key,uploaded_by)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8) RETURNING id::text`,
              [id, jenis, filename, blob.length, digest, s.body, s.storageKey, req.actor],
            )
          ).rows[0]
          await naikVersi(c, id, req.actor)
          await auditKendaraan(c, req.actor, 'lampiran.add', id)
          return r
        }),
      )
      respond(res, 201, { id: row.id, sha256: digest })
    }),
  )

  router.delete(
    '/:id/lampiran/:lid',
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id).toLowerCase()
      const lid = idParam(req.params.lid)
      const isApprover = await can(req.actor, P.approve)
      await withTransaction(pool, async (c) => {
        await cekStatus(c, id, BOLEH_UNGGAH, true)
        const l = await c.query(
          'SELECT jenis FROM sdl_sumda_kendaraan_lampiran WHERE id=$1::uuid AND kendaraan_id=$2::uuid',
          [lid, id],
        )
        if (l.rowCount !== 1) throw new HttpError(404, 'not_found')
        if (!LAMPIRAN_BEBAS.includes(l.rows[0].jenis)) throw new HttpError(409, 'lampiran_tetap') // R20: BA/SK tidak bisa dihapus
        const r = await c.query(
          `DELETE FROM sdl_sumda_kendaraan_lampiran WHERE id=$1::uuid AND kendaraan_id=$2::uuid AND jenis IN ('STNK','BPKB','LAINNYA')
            AND (uploaded_by=$3::uuid OR $4::boolean)`,
          [lid, id, req.actor, isApprover],
        )
        if (r.rowCount !== 1) throw new HttpError(403, 'access_denied')
        await naikVersi(c, id, req.actor)
        await auditKendaraan(c, req.actor, 'lampiran.delete', id)
      })
      respond(res, 200, { ok: true })
    }),
  )

  router.get(
    '/:id/lampiran/:lid',
    handle(async (req, res) => {
      await need(req, P.read)
      const id = idParam(req.params.id)
      const lid = idParam(req.params.lid)
      const r = await pool.query(
        'SELECT filename,sha256,body,storage_key FROM sdl_sumda_kendaraan_lampiran WHERE id=$1::uuid AND kendaraan_id=$2::uuid',
        [lid, id],
      )
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      // Objek diambil SETELAH baris lolos SQL (R6C K15).
      const plain = await bukaPdfDari(store, 'sdl_sumda_kendaraan_lampiran', r.rows[0], evidenceKey)
      pasangHeaderUnduh(res, r.rows[0].filename)
      await withTransaction(pool, (c) => auditKendaraan(c, req.actor, 'lampiran.download', id.toLowerCase()))
      res.status(200).end(plain)
    }),
  )

  return router
}
