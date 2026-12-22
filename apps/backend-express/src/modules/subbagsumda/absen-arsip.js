import { withTransaction } from '../../db.js'
import { contentDisposition } from '../../http/multipart.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { buildXlsx } from '../../http/xlsx.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import {
  JUDUL_XLSX,
  LEBAR_XLSX,
  RINGKAS_SQL,
  audit,
  barisXlsx,
  jatahUnduh,
  kueriNominatif,
  penamaSheet,
  ringkas,
} from './absen-baca.js'
import { KUNCI_FORMASI } from './absen-impor.js'
import {
  GOLONGAN_DSP,
  JENIS_REKAP,
  NAMA_SHEET_REKAP,
  RUMUS_VERSI,
  hitungRekap,
  kelompokEfektif,
  lembarRekap,
  periodeSah,
  putusanTutup,
} from './absen-rekap.js'
import { PENEMPATAN_CTE, URUT_SQL, mapBaris } from './absen-tempat.js'
import { COCOK_KOLOM, COCOK_SQL, ringkasJenis } from './absen-km.js'
import { JENIS_KM, MAKS_KM_ARSIP } from './absen-tahap3.js'
import { GABUNGAN, namaSheetDari } from './absen-urai.js'
import { bacaTerkunci } from './ukp.js'
import { HARI_INI, HttpError, body, makeHandle, teks } from './umum.js'

const handle = makeHandle({
  sdl_sumda_absen_arsip_aktif_uq: 'version_conflict',
  sdl_sumda_absen_arsip_versi_uq: 'version_conflict',
})

const MAKS_ARSIP_BARIS = 40000
const POTONGAN = 5000
const BULAN = [
  'JANUARI',
  'FEBRUARI',
  'MARET',
  'APRIL',
  'MEI',
  'JUNI',
  'JULI',
  'AGUSTUS',
  'SEPTEMBER',
  'OKTOBER',
  'NOVEMBER',
  'DESEMBER',
]
const labelPeriode = (p) => `${BULAN[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`
const KODE_GOLONGAN = GOLONGAN_DSP.map((g) => g[0])
const LABEL_GOLONGAN = new Map(GOLONGAN_DSP.map((g) => [g[0], g[1]]))

/** Kolom baris arsip = kolom CTE `baris` (T22). Urutan = urutan larik unnest di INSERT. */
const KOLOM_ARSIP = [
  ['keadaan', 'text'],
  ['slot', 'int'],
  ['grup', 'smallint'],
  ['b_id', 'uuid'],
  ['b_nama', 'text'],
  ['b_singkat', 'text'],
  ['b_urut', 'int'],
  ['f_id', 'uuid'],
  ['f_urut', 'int'],
  ['jabatan', 'text'],
  ['nivelering', 'text'],
  ['p_id', 'uuid'],
  ['nama', 'text'],
  ['jenis', 'text'],
  ['pangkat', 'text'],
  ['pangkat_label', 'text'],
  ['nrp', 'text'],
  ['nip', 'text'],
  ['tanda', 'text'],
  ['status_penugasan', 'text'],
  ['jabatan_lama', 'text'],
  ['unit_master', 'text'],
  ['kel', 'smallint'],
  ['nil', 'smallint'],
]
const TAK_NULL = new Set(['b_nama', 'b_singkat', 'b_urut', 'jabatan', 'nivelering'])
const SQL_SISIP_BARIS = `INSERT INTO sdl_sumda_absen_arsip_baris(arsip_id, urut, ${KOLOM_ARSIP.map((k) => k[0]).join(', ')})
  SELECT $1::uuid, u.urut, ${KOLOM_ARSIP.map(([k]) => (TAK_NULL.has(k) ? `coalesce(u.${k}, ${k === 'b_urut' ? '0' : "''"})` : `u.${k}`)).join(', ')}
    FROM unnest($2::int[], ${KOLOM_ARSIP.map(([, t], i) => `$${i + 3}::${t}[]`).join(', ')})
      AS u(urut, ${KOLOM_ARSIP.map((k) => k[0]).join(', ')})`

/** Kolom baris yang dibutuhkan hitungRekap (dan tidak lebih — K5: status_penugasan tidak dibaca rekap). */
const KOLOM_REKAP_SQL =
  'keadaan, grup, b_id::text, f_id::text, jabatan, nivelering, p_id::text, jenis, pangkat, tanda, kel'

const bagianDari = (r) => ({
  id: r.id,
  nama: r.nama,
  namaSingkat: r.nama_singkat,
  urutan: r.urutan,
  dspResmi: r.dsp_resmi ?? null,
  kelompok: r.kelompok ?? null,
  alias: r.alias ?? [],
})
async function bacaParameter(c) {
  const bagian = (
    await c.query(
      `SELECT id::text, nama, nama_singkat, urutan, dsp_resmi, kelompok, alias FROM sdl_sumda_absen_bagian
      ORDER BY (urutan=0), urutan, lower(nama), id`,
    )
  ).rows.map(bagianDari)
  const dspGolongan = Object.fromEntries(
    (await c.query('SELECT golongan, dsp FROM sdl_sumda_absen_dsp_golongan ORDER BY urutan')).rows.map((r) => [
      r.golongan,
      r.dsp,
    ]),
  )
  return { bagian, dspGolongan }
}
/** `parameter` arsip / respons: bagian dengan kelompok efektif + penanda otomatis (K9). */
const parameterTampil = ({ bagian, dspGolongan }) => ({
  dspGolongan,
  bagian: bagian.map((b) => ({
    id: b.id,
    nama: b.nama,
    namaSingkat: b.namaSingkat,
    kelompok: kelompokEfektif(b),
    kelompokOtomatis: b.kelompok === null,
    dspResmi: b.dspResmi,
    alias: b.alias,
  })),
})

function kueriKetat(req, izin) {
  for (const [k, v] of Object.entries(req.query))
    if (!izin.includes(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
  return (k) => req.query[k] ?? ''
}
/** `versi` kueri: kosong = aktif; selain itu 1–20. */
function versiKueri(s) {
  if (s === '') return null
  const v = parseGoInt(s)
  if (v === undefined || v < 1 || v > 20) throw new HttpError(400, 'invalid_input')
  return v
}

const KOLOM_ARSIP_KEPALA = `a.id::text, to_char(a.periode, 'YYYY-MM') AS periode, a.versi, a.aktif, a.alasan, a.jumlah_baris, a.rumus_versi,
  a.ditutup_at, a.ditutup_by::text, du.display_name AS ditutup_nama, a.diganti_at, a.diganti_by::text, gu.display_name AS diganti_nama,
  a.rekap->'keluarMasuk' AS keluar_masuk`
const JOIN_PENGGUNA = 'LEFT JOIN sdl_users du ON du.id = a.ditutup_by LEFT JOIN sdl_users gu ON gu.id = a.diganti_by'
const mapArsip = (r) => ({
  periode: r.periode,
  versi: r.versi,
  aktif: r.aktif,
  ditutupAt: r.ditutup_at,
  ditutupOleh: { id: r.ditutup_by, nama: r.ditutup_nama ?? '' },
  diganti: r.diganti_at ? { at: r.diganti_at, oleh: { id: r.diganti_by, nama: r.diganti_nama ?? '' } } : null,
  baris: r.jumlah_baris,
  alasan: r.alasan,
  // R5H55 R10 (aditif): ringkasan kejadian beku; null = arsip sebelum 104 (tidak tersedia).
  keluarMasuk: r.keluar_masuk ?? null,
})

/** R5H55 K2: kejadian Keluar-Masuk ber-TMT dalam periode, dengan kecocokan Master saat ditutup (tanpa FK, pola 103). */
const SQL_KM_PERIODE = `SELECT m.id::text, m.jenis, m.tmt::text, m.nama, m.pangkat, m.nomor, m.jabatan, m.keterangan, m.no_tr,
    ${COCOK_KOLOM} AS cocok, CASE WHEN c.n = 1 THEN c.pid END AS pid
   FROM sdl_sumda_absen_mutasi m ${COCOK_SQL('m')}
  WHERE m.dihapus_at IS NULL AND m.tmt >= ($1 || '-01')::date AND m.tmt < (($1 || '-01')::date + interval '1 month')
  ORDER BY m.tmt, m.created_at, m.id LIMIT ${MAKS_KM_ARSIP + 1}`
const SQL_SISIP_KM = `INSERT INTO sdl_sumda_absen_arsip_mutasi(arsip_id, urut, mutasi_id, jenis, tmt, nama, pangkat, nomor, jabatan, keterangan, no_tr, cocok, p_id)
  SELECT $1::uuid, u.urut, u.mid, u.j, u.t, u.n, u.p, u.o, u.b, u.k, u.r, u.c, u.pid
    FROM unnest($2::int[], $3::uuid[], $4::text[], $5::date[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::text[], $13::uuid[])
      AS u(urut, mid, j, t, n, p, o, b, k, r, c, pid)`

/** Arsip `periode` (aktif, atau versi tertentu) → kepala, atau 404 arsip_tidak_ada. */
async function cariArsip(c, periode, versi, { denganIsi = false } = {}) {
  const r = (
    await c.query(
      `SELECT ${KOLOM_ARSIP_KEPALA}${denganIsi ? ', a.parameter, a.rekap' : ''} FROM sdl_sumda_absen_arsip a ${JOIN_PENGGUNA}
      WHERE a.periode = ($1 || '-01')::date AND ${versi === null ? 'a.aktif' : 'a.versi = $2'}`,
      versi === null ? [periode] : [periode, versi],
    )
  ).rows[0]
  if (!r) throw new HttpError(404, 'arsip_tidak_ada')
  return r
}

async function kirimXlsx(res, sheets, nama) {
  const xlsx = buildXlsx(sheets)
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.set('Content-Disposition', contentDisposition('attachment', nama))
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('Cache-Control', 'no-store')
  res.status(200).end(xlsx)
}

export function pasangArsipAbsen(router, { pool, need, P }) {
  const json = rawBody(BODY_LIMITS.SUMDA)
  // Hak M diperiksa SEBELUM body dibaca (pola ukp.js hakUbah).
  const hakKelola = (req, res, next) => {
    need(req, P.manage).then(
      () => next(),
      (e) =>
        handle(async () => {
          throw e
        })(req, res),
    )
  }

  router.get(
    '/rekap',
    handle(async (req, res) => {
      await need(req, P.read)
      const s = kueriKetat(req, ['jenis', 'periode', 'versi'])
      const jenis = s('jenis')
      if (!JENIS_REKAP.includes(jenis)) throw new HttpError(400, 'invalid_input')
      const periode = s('periode')
      if (periode !== '' && !periodeSah(periode)) throw new HttpError(400, 'invalid_input')
      const versi = versiKueri(s('versi'))
      if (versi !== null && periode === '') throw new HttpError(400, 'invalid_input')
      const out = await bacaTerkunci(pool, async (c) => {
        if (periode !== '') {
          const a = await cariArsip(c, periode, versi, { denganIsi: true })
          return {
            jenis,
            sumber: 'arsip',
            periode: a.periode,
            versi: a.versi,
            aktif: a.aktif,
            dihitungAt: a.ditutup_at,
            rumusVersi: a.rumus_versi,
            parameter: a.parameter,
            data: a.rekap[jenis],
          }
        }
        const prm = await bacaParameter(c)
        const baris = (await c.query(`${PENEMPATAN_CTE} SELECT ${KOLOM_REKAP_SQL} FROM baris ${URUT_SQL}`)).rows
        const waktu = (await c.query('SELECT now() AS t')).rows[0].t
        return {
          jenis,
          sumber: 'hari_ini',
          periode: null,
          versi: null,
          aktif: null,
          dihitungAt: waktu,
          rumusVersi: RUMUS_VERSI,
          parameter: parameterTampil(prm),
          data: hitungRekap(baris, prm)[jenis],
        }
      })
      respond(res, 200, out)
    }),
  )

  // T28: HEAD tidak boleh menulis audit unduhan tanpa isi terkirim. Dipasang SEBELUM GET (Express memetakan HEAD ke GET).
  router.head(
    '/rekap/unduh',
    handle(async (req, res) => {
      res.set('Allow', 'GET')
      throw new HttpError(405, 'method_not_allowed')
    }),
  )

  router.get(
    '/rekap/unduh',
    handle(async (req, res) => {
      await need(req, P.read)
      const s = kueriKetat(req, ['periode', 'versi'])
      const periode = s('periode')
      if (periode !== '' && !periodeSah(periode)) throw new HttpError(400, 'invalid_input')
      const versi = versiKueri(s('versi'))
      if (versi !== null && periode === '') throw new HttpError(400, 'invalid_input')
      return jatahUnduh(req, res, () => unduhRekap(req, res, periode, versi))
    }),
  )

  const unduhRekap = async (req, res, periode, versi) => {
    if (periode === '') {
      const { rekap, jumlah } = await bacaTerkunci(pool, async (c) => {
        const prm = await bacaParameter(c)
        const baris = (await c.query(`${PENEMPATAN_CTE} SELECT ${KOLOM_REKAP_SQL} FROM baris ${URUT_SQL}`)).rows
        return { rekap: hitungRekap(baris, prm), jumlah: baris.length }
      })
      const sheets = lembarRekap(rekap)
      // Pola laporan.js: audit ekspor ditulis SEBELUM berkas dikirim; gagal -> 503 (handle).
      await withTransaction(pool, (c) => audit(c, req.actor, 'rekap.export', 'hari_ini', { jumlah }))
      return kirimXlsx(res, sheets, 'absen-rekap.xlsx')
    }

    const { a, rows } = await bacaTerkunci(pool, async (c) => {
      const kepala = await cariArsip(c, periode, versi, { denganIsi: true })
      const r = (
        await c.query(
          `SELECT *, b_id::text AS bid FROM sdl_sumda_absen_arsip_baris WHERE arsip_id=$1::uuid ORDER BY urut`,
          [kepala.id],
        )
      ).rows
      return { a: kepala, rows: r }
    })
    const lembar = (name, isi) => ({
      name,
      widths: LEBAR_XLSX,
      rows: [JUDUL_XLSX.map((v) => ({ v, bold: true })), ...isi.map(barisXlsx)],
    })
    const sheets = lembarRekap(a.rekap, { periodeLabel: labelPeriode(a.periode) })
    sheets.push(lembar(GABUNGAN, rows))
    const unik = penamaSheet([GABUNGAN, ...NAMA_SHEET_REKAP])
    const bagian = new Map()
    for (const r of rows)
      if (r.bid && !bagian.has(r.bid)) bagian.set(r.bid, { nama: r.b_nama, singkat: r.b_singkat, isi: [] })
    for (const r of rows) if (r.bid) bagian.get(r.bid).isi.push(r)
    for (const b of bagian.values()) sheets.push(lembar(unik(b.singkat || namaSheetDari(b.nama)), b.isi))
    const tanpa = rows.filter((r) => r.grup === 2)
    if (tanpa.length) sheets.push(lembar(unik('Tanpa formasi'), tanpa))
    await withTransaction(pool, (c) =>
      audit(c, req.actor, 'arsip.export', a.id, { periode: a.periode, versi: a.versi, jumlah: rows.length }),
    )
    return kirimXlsx(res, sheets, `absen-arsip-${a.periode}.xlsx`)
  }

  const isiDspGolongan = async (c) =>
    (
      await c.query('SELECT golongan, dsp, version, updated_at FROM sdl_sumda_absen_dsp_golongan ORDER BY urutan')
    ).rows.map((r) => ({
      golongan: r.golongan,
      label: LABEL_GOLONGAN.get(r.golongan) ?? r.golongan,
      dsp: r.dsp,
      version: r.version,
      updatedAt: r.updated_at,
    }))

  router.get(
    '/dsp-golongan',
    handle(async (req, res) => {
      await need(req, P.read)
      kueriKetat(req, [])
      respond(res, 200, { items: await bacaTerkunci(pool, isiDspGolongan) })
    }),
  )

  router.put(
    '/dsp-golongan',
    hakKelola,
    json,
    handle(async (req, res) => {
      const b = body(req, ['items'])
      if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > KODE_GOLONGAN.length)
        throw new HttpError(400, 'invalid_input')
      const items = b.items.map((it) => {
        if (it === null || typeof it !== 'object' || Array.isArray(it)) throw new HttpError(400, 'invalid_input')
        for (const k of Object.keys(it))
          if (!['golongan', 'dsp', 'version'].includes(k)) throw new HttpError(400, 'invalid_input')
        if (!KODE_GOLONGAN.includes(it.golongan)) throw new HttpError(400, 'invalid_input')
        if (it.dsp !== null && (!Number.isSafeInteger(it.dsp) || it.dsp < 0 || it.dsp > 99999))
          throw new HttpError(400, 'invalid_input')
        if (!Number.isSafeInteger(it.version) || it.version < 1 || it.version > 2147483647)
          throw new HttpError(400, 'invalid_input')
        return { golongan: it.golongan, dsp: it.dsp, version: it.version }
      })
      if (new Set(items.map((i) => i.golongan)).size !== items.length) throw new HttpError(400, 'invalid_input')
      const out = await withTransaction(pool, async (c) => {
        // R21: kunci formasi yang sama dengan tutup buku, supaya parameter yang dibekukan konsisten.
        await c.query(KUNCI_FORMASI)
        const cur = new Map(
          (
            await c.query(
              'SELECT golongan, dsp, version FROM sdl_sumda_absen_dsp_golongan WHERE golongan = ANY($1) ORDER BY golongan FOR UPDATE',
              [items.map((i) => i.golongan)],
            )
          ).rows.map((r) => [r.golongan, r]),
        )
        // Satu saja yang usang → 409, seluruh PUT batal (pola UKP K35).
        for (const it of items)
          if (cur.get(it.golongan)?.version !== it.version) throw new HttpError(409, 'version_conflict')
        const berubah = items.filter((it) => cur.get(it.golongan).dsp !== it.dsp)
        for (const it of berubah) {
          await c.query(
            'UPDATE sdl_sumda_absen_dsp_golongan SET dsp=$2, version=version+1, updated_by=$3, updated_at=now() WHERE golongan=$1',
            [it.golongan, it.dsp, req.actor],
          )
        }
        // R22: tanpa angka lama/baru (K12 R5H52: metadata daftar putih).
        if (berubah.length)
          await audit(c, req.actor, 'dsp_golongan.update', 'dsp_golongan', {
            golongan: berubah.map((i) => i.golongan),
            jumlah: berubah.length,
          })
        return isiDspGolongan(c)
      })
      respond(res, 200, { items: out })
    }),
  )

  const bulanDari = async (c) =>
    (
      await c.query(
        `SELECT to_char(${HARI_INI}, 'YYYY-MM') AS ini, to_char(${HARI_INI} - interval '1 month', 'YYYY-MM') AS lalu`,
      )
    ).rows[0]

  router.get(
    '/tutup-buku',
    handle(async (req, res) => {
      await need(req, P.read)
      kueriKetat(req, [])
      const out = await bacaTerkunci(pool, async (c) => {
        const items = (
          await c.query(
            `SELECT ${KOLOM_ARSIP_KEPALA} FROM sdl_sumda_absen_arsip a ${JOIN_PENGGUNA} ORDER BY a.periode DESC, a.versi DESC LIMIT 4800`,
          )
        ).rows.map(mapArsip)
        const b = await bulanDari(c)
        const t = items.find((x) => x.aktif)
        return {
          items,
          bulanIni: b.ini,
          bulanLalu: b.lalu,
          terakhir: t ? { periode: t.periode, versi: t.versi } : null,
        }
      })
      respond(res, 200, out)
    }),
  )

  router.post(
    '/tutup-buku',
    hakKelola,
    json,
    handle(async (req, res) => {
      const b = body(req, ['periode', 'versi', 'alasan'])
      if (typeof b.periode !== 'string') throw new HttpError(400, 'invalid_input')
      if (!Number.isSafeInteger(b.versi) || b.versi < 0 || b.versi > 20) throw new HttpError(400, 'invalid_input')
      // Panjang 10–500 diputus putusanTutup (alasan_wajib / invalid_input); di sini hanya bentuk teks + batas kasar.
      const alasan = teks(b.alasan ?? '', 0, 5000, { multiline: true })
      const item = await withTransaction(pool, async (c) => {
        // T18: READ COMMITTED (bawaan) — kunci dulu, baru baca. Jangan ganti ke bacaTerkunci/REPEATABLE READ.
        await c.query("SET LOCAL statement_timeout = '10s'")
        await c.query(KUNCI_FORMASI)
        const bln = await bulanDari(c)
        const t = (
          await c.query(
            `SELECT id::text, to_char(periode, 'YYYY-MM') AS periode, versi FROM sdl_sumda_absen_arsip WHERE aktif ORDER BY periode DESC LIMIT 1 FOR UPDATE`,
          )
        ).rows[0]
        const ak = periodeSah(b.periode)
          ? (
              await c.query(
                `SELECT id::text, versi FROM sdl_sumda_absen_arsip WHERE aktif AND periode = ($1 || '-01')::date FOR UPDATE`,
                [b.periode],
              )
            ).rows[0]
          : null
        const putusan = putusanTutup({
          periode: b.periode,
          bulanIni: bln.ini,
          bulanLalu: bln.lalu,
          terakhir: t ?? null,
          aktifPeriode: ak?.versi ?? null,
          versiKlien: b.versi,
          alasan,
        })
        const prm = await bacaParameter(c)
        if ((await c.query('SELECT 1 FROM sdl_sumda_absen_formasi LIMIT 1')).rowCount === 0)
          throw new HttpError(409, 'formasi_kosong')
        // Satu pernyataan sesudah kunci (T18).
        const rows = (await c.query(`${PENEMPATAN_CTE} SELECT * FROM baris ${URUT_SQL}`)).rows
        if (rows.length > MAKS_ARSIP_BARIS) throw new HttpError(409, 'arsip_terlalu_besar')
        const rekap = hitungRekap(rows, prm)
        // R5H55 K2/R10: kejadian Keluar-Masuk bulan itu ikut dibekukan (satu pernyataan sesudah kunci, T18).
        const km = (await c.query(SQL_KM_PERIODE, [b.periode])).rows
        if (km.length > MAKS_KM_ARSIP) throw new HttpError(409, 'arsip_terlalu_besar')
        const perJenis = Object.fromEntries(JENIS_KM.map((j) => [j, km.filter((x) => x.jenis === j).length]))
        rekap.keluarMasuk = { jumlah: km.length, perJenis }
        if (putusan.mode === 'ulang') {
          await c.query(
            'UPDATE sdl_sumda_absen_arsip SET aktif=false, diganti_by=$2, diganti_at=now() WHERE id=$1::uuid AND aktif',
            [ak.id, req.actor],
          )
        }
        const id = (
          await c.query(
            `INSERT INTO sdl_sumda_absen_arsip(periode, versi, alasan, jumlah_baris, rumus_versi, parameter, rekap, ditutup_by)
         VALUES(($1 || '-01')::date, $2, $3, $4, $5, $6, $7, $8) RETURNING id::text`,
            [b.periode, putusan.versi, alasan, rows.length, RUMUS_VERSI, parameterTampil(prm), rekap, req.actor],
          )
        ).rows[0].id
        for (let i = 0; i < rows.length; i += POTONGAN) {
          const pot = rows.slice(i, i + POTONGAN)
          await c.query(SQL_SISIP_BARIS, [
            id,
            pot.map((_, j) => i + j + 1),
            ...KOLOM_ARSIP.map(([k]) => pot.map((r) => r[k] ?? null)),
          ])
        }
        if (km.length) {
          await c.query(SQL_SISIP_KM, [
            id,
            km.map((_, i) => i + 1),
            km.map((x) => x.id),
            km.map((x) => x.jenis),
            km.map((x) => x.tmt),
            km.map((x) => x.nama),
            km.map((x) => x.pangkat),
            km.map((x) => x.nomor),
            km.map((x) => x.jabatan),
            km.map((x) => x.keterangan),
            km.map((x) => x.no_tr),
            km.map((x) => x.cocok),
            km.map((x) => x.pid ?? null),
          ])
        }
        // Audit tanpa isi alasan (K10).
        await audit(
          c,
          req.actor,
          putusan.mode === 'ulang' ? 'tutup_ulang' : 'tutup_buku',
          id,
          putusan.mode === 'ulang'
            ? {
                periode: b.periode,
                versi: putusan.versi,
                baris: rows.length,
                keluarMasuk: km.length,
                panjangAlasan: [...alasan].length,
              }
            : { periode: b.periode, versi: putusan.versi, baris: rows.length, keluarMasuk: km.length },
        )
        return mapArsip(
          (
            await c.query(
              `SELECT ${KOLOM_ARSIP_KEPALA} FROM sdl_sumda_absen_arsip a ${JOIN_PENGGUNA} WHERE a.id=$1::uuid`,
              [id],
            )
          ).rows[0],
        )
      })
      respond(res, 201, { item })
    }),
  )

  router.get(
    '/tutup-buku/:periode',
    handle(async (req, res) => {
      await need(req, P.read)
      const periode = req.params.periode
      if (!periodeSah(periode)) throw new HttpError(404, 'not_found')
      const { versi: v, ...sisa } = req.query
      if (v !== undefined && typeof v !== 'string') throw new HttpError(400, 'invalid_input')
      const versi = versiKueri(v ?? '')
      const out = await bacaTerkunci(pool, async (c) => {
        const a = await cariArsip(c, periode, versi)
        const cekBagian = async (db, id) =>
          (
            await db.query(
              'SELECT 1 FROM sdl_sumda_absen_arsip_baris WHERE arsip_id=$1::uuid AND b_id=$2::uuid LIMIT 1',
              [a.id, id],
            )
          ).rowCount > 0
        const k = await kueriNominatif(c, sisa, { cekBagian })
        // CTE `baris` = baris arsip ini; saringan kueriNominatif merujuk kolom bernama sama (T22).
        const dari = (n) => `WITH baris AS (SELECT * FROM sdl_sumda_absen_arsip_baris WHERE arsip_id=$${n}::uuid)`
        const total = (
          await c.query(`${dari(k.args.length + 1)} SELECT count(*)::int AS n FROM baris WHERE ${k.where}`, [
            ...k.args,
            a.id,
          ])
        ).rows[0].n
        const rows = (
          await c.query(
            `${dari(k.args.length + 1)} SELECT * FROM baris WHERE ${k.where}
          ORDER BY urut LIMIT ${k.size} OFFSET ${(k.page - 1) * k.size}`,
            [...k.args, a.id],
          )
        ).rows
        const r = (
          await c.query(`${dari(k.argsLingkup.length + 1)} SELECT ${RINGKAS_SQL} FROM baris WHERE ${k.lingkup}`, [
            ...k.argsLingkup,
            a.id,
          ])
        ).rows[0]
        const m = mapArsip(a)
        return {
          arsip: {
            periode: m.periode,
            versi: m.versi,
            aktif: m.aktif,
            ditutupAt: m.ditutupAt,
            ditutupOleh: m.ditutupOleh,
          },
          items: rows.map(mapBaris),
          total,
          page: k.page,
          size: k.size,
          ringkasan: ringkas(r),
        }
      })
      respond(res, 200, out)
    }),
  )

  // R5H55 K2: kejadian Keluar-Masuk beku. Arsip sebelum 104 → tersedia:false (rekap tanpa kunci keluarMasuk).
  router.get(
    '/tutup-buku/:periode/keluar-masuk',
    handle(async (req, res) => {
      await need(req, P.read)
      const periode = req.params.periode
      if (!periodeSah(periode)) throw new HttpError(404, 'not_found')
      const s = kueriKetat(req, ['versi', 'jenis', 'page', 'size'])
      const versi = versiKueri(s('versi'))
      const jenis = s('jenis')
      if (jenis !== '' && !JENIS_KM.includes(jenis)) throw new HttpError(400, 'invalid_input')
      const page = s('page') === '' ? 1 : parseGoInt(s('page'))
      const size = s('size') === '' ? 10 : parseGoInt(s('size'))
      if (page === undefined || page < 1 || page > 100000 || ![5, 10, 50, 100].includes(size))
        throw new HttpError(400, 'invalid_input')
      const out = await bacaTerkunci(pool, async (c) => {
        const a = await cariArsip(c, periode, versi)
        const m = mapArsip(a)
        const arsip = { periode: m.periode, versi: m.versi, aktif: m.aktif }
        if (!m.keluarMasuk)
          return { arsip, tersedia: false, items: [], total: 0, page, size, ringkasan: ringkasJenis(null) }
        const args = jenis ? [a.id, jenis] : [a.id]
        const w = `arsip_id = $1::uuid${jenis ? ' AND jenis = $2' : ''}`
        const total = (await c.query(`SELECT count(*)::int AS n FROM sdl_sumda_absen_arsip_mutasi WHERE ${w}`, args))
          .rows[0].n
        const rows = (
          await c.query(
            `SELECT mutasi_id::text AS id, jenis, tmt::text, nama, pangkat, nomor, jabatan, keterangan, no_tr, cocok, p_id::text AS pid
           FROM sdl_sumda_absen_arsip_mutasi WHERE ${w} ORDER BY urut LIMIT ${size} OFFSET ${(page - 1) * size}`,
            args,
          )
        ).rows
        return {
          arsip,
          tersedia: true,
          total,
          page,
          size,
          ringkasan: { ...m.keluarMasuk.perJenis, jumlah: m.keluarMasuk.jumlah },
          items: rows.map((r) => ({
            id: r.id,
            jenis: r.jenis,
            tmt: r.tmt,
            nama: r.nama,
            pangkat: r.pangkat,
            nomor: r.nomor,
            jabatan: r.jabatan,
            keterangan: r.keterangan,
            noTr: r.no_tr,
            master: { cocok: r.cocok, personelId: r.pid ?? null },
          })),
        }
      })
      respond(res, 200, out)
    }),
  )
}

export const __uji = { SQL_SISIP_BARIS, KOLOM_ARSIP, labelPeriode }
