import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { dariSah, tahunIniDari } from './animo.js'
import { POLRI_SQL } from './satyalancana.js'
import {
  CATATAN_ATURAN, CATATAN_BINTARA, PANGKAT_BINTARA, PANGKAT_DSP, PANGKAT_UKP, TRANSISI, TRANSISI_BINTARA, prediksiBintara, prediksiUkp,
  rekapUkp,
} from './ukp-aturan.js'
import { pasangBerkasUkp } from './ukp-berkas.js'
import { HARI_INI, HttpError, USIA_PENSIUN, body, cariNomorSql, makeHandle, permit, teks } from './umum.js'

/**
 * R5H34: Prediksi dan Rekap UKP perwira, dihitung saat dibaca dari Master Personel (K12). Tidak ada tabel prediksi.
 *
 *   GET /api/v1/subbagsumda/ukp?tahun=&pangkat=&bagian=&keterangan=&page=&size=   R
 *   GET /api/v1/subbagsumda/ukp/rekap?dari=                                       R
 *   GET /api/v1/subbagsumda/ukp/bintara?tahun=&pangkat=&bagian=&keterangan=&page=&size=  R   (R5H42 K4)
 *   GET /api/v1/subbagsumda/ukp/bintara/rekap?dari=                               R   (R5H42 K4)
 *   GET|PUT /api/v1/subbagsumda/ukp/berkas…                                      lihat ukp-berkas.js (R5H42 K5)
 *   PUT /api/v1/subbagsumda/ukp/dsp   {items:[{pangkat,jumlah,version}]}           C+U (sebelum body dibaca)
 *
 * OTORISASI: pola R5H27 (permit → PERMIT_SQL, keputusan di SQL, SEBELUM data dibaca). Master Personel tidak punya
 * visibilitas per baris: setiap pemegang personel.read berhak atas SEMUA baris (R5H27 K2). Prediksi dihitung di JS
 * setelah SELECT dan filter `tahun`/`keterangan` hanya filter TAMPILAN; filter yang bisa dinyatakan di SQL (pangkat,
 * bagian) ada di WHERE. BILA KELAK ada visibilitas per baris, predikatnya WAJIB masuk WHERE SELECT sumber.
 * Data pribadi (K40 R5H33): tanggal lahir/agama/status pernikahan tidak dipilih; PENSIUN rekap agregat di SQL.
 *
 * R5H42: aturan mengikuti Pedoman Cek UKP (ukp-aturan.js, DEVIATIONS C22). R23: personel ber-`jenis` NULL dianggap PNS
 * bila ber-NIP (POLRI_SQL, sama dengan R5H40 R1), untuk perwira dan bintara.
 */

const P = Object.freeze({ read: 'subbagsumda.personel.read', create: 'subbagsumda.personel.create', update: 'subbagsumda.personel.update' })
export const KETERANGAN_UKP = Object.freeze(['ok', 'tidak_bisa', 'data_kurang'])
export const KETERANGAN_BINTARA = Object.freeze(['ok', 'data_kurang'])
const UKURAN = new Set([5, 10, 50, 100]) // sama dengan Pager bersama (PaginationR5H5)
const KUERI_DAFTAR = new Set(['tahun', 'pangkat', 'bagian', 'keterangan', 'page', 'size'])
const LEBAR_REKAP_UKP = 4
const PERWIRA_AKTIF = `p.deleted_at IS NULL AND p.status='Aktif' AND ${POLRI_SQL('p')}`
/** R5H42: Polri Aktif tidak terarsip — dipakai perwira dan bintara (nama lama dipertahankan untuk rekap R5H34). */
export const POLRI_AKTIF = PERWIRA_AKTIF
const LAHIR_60 = `(p.tanggal_lahir + interval '${USIA_PENSIUN} years')::date`

const handle = makeHandle({ sdl_sumda_dsp_pkey: 'version_conflict' })

/** Perwira Aktif (Polri) berpangkat IPDA–AKBP. f = {pangkat?, bagian?, q?} yang sudah divalidasi (q: R5H42 berkas). */
export async function bacaPerwira(db, f = {}) {
  const args = [f.pangkat ? [f.pangkat] : [...PANGKAT_UKP]]
  const where = [PERWIRA_AKTIF, 'p.pangkat = ANY($1)']
  if (f.bagian) { args.push(f.bagian); where.push(`p.unit_kerja=$${args.length}`) }
  if (f.q) {
    args.push(`%${f.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`)
    where.push(`(p.nama ILIKE $${args.length} OR ${cariNomorSql('p', `$${args.length}`)})`)
  }
  return (await db.query(
    `SELECT p.id::text, p.nrp, p.nip, p.nama, p.pangkat, coalesce(rm.short_name, p.pangkat) AS pangkat_label, p.unit_kerja,
            p.dikbang_akhir, p.dikum, p.tmt_mds::text AS tmt_mds, p.tmt_pangkat_perwira::text AS tmt_perwira,
            p.tmt_pangkat_terakhir::text AS tmt_terakhir, p.dikum_status, p.dikum_akreditasi, p.nivelering
       FROM sdl_sumda_personel p LEFT JOIN sdl_polri_rank_master rm ON rm.code=p.pangkat
      WHERE ${where.join(' AND ')} ORDER BY lower(p.nama), p.id`, args)).rows
}

/** Daftar prediksi (tanpa filter tampilan). */
export async function prediksiDaftar(db, f = {}) {
  const rows = await bacaPerwira(db, f)
  return rows.map((r) => {
    const h = prediksiUkp({ pangkat: r.pangkat, dikbangAkhir: r.dikbang_akhir, dikum: r.dikum, dikumStatus: r.dikum_status,
      dikumAkreditasi: r.dikum_akreditasi, nivelering: r.nivelering, tmtMds: r.tmt_mds ?? '',
      tmtPangkatPerwira: r.tmt_perwira ?? '', tmtPangkatTerakhir: r.tmt_terakhir ?? '' })
    return { id: r.id, nrp: r.nrp ?? '', nip: r.nip ?? '', nama: r.nama, pangkat: r.pangkat, pangkatLabel: r.pangkat_label, bagian: r.unit_kerja,
      dikbangAkhir: r.dikbang_akhir, dikum: r.dikum, dikumStatus: r.dikum_status, dikumAkreditasi: r.dikum_akreditasi,
      nivelering: r.nivelering, ...h }
  })
}

/**
 * Rekap kiri REKAP JUMLAH UKP (K17, menunggu konfirmasi pengguna). Pemanggil menjalankan di transaksi
 * REPEATABLE READ READ ONLY supaya keempat query melihat potret yang sama.
 */
export async function rekapUkpData(c, dari) {
  const tahun = Array.from({ length: LEBAR_REKAP_UKP }, (_, i) => dari + i)
  const prediksi = await prediksiDaftar(c)
  const rill = Object.fromEntries((await c.query(
    `SELECT p.pangkat, count(*)::int AS n FROM sdl_sumda_personel p WHERE ${PERWIRA_AKTIF} AND p.pangkat = ANY($1) GROUP BY p.pangkat`,
    [PANGKAT_DSP])).rows.map((r) => [r.pangkat, r.n]))
  const pensiun = {}
  for (const r of (await c.query(
    `SELECT p.pangkat, extract(year FROM ${LAHIR_60})::int AS th, count(*)::int AS n
       FROM sdl_sumda_personel p
      WHERE ${PERWIRA_AKTIF} AND p.pangkat = ANY($1) AND p.tanggal_lahir IS NOT NULL
        AND extract(year FROM ${LAHIR_60}) BETWEEN $2 AND $3
      GROUP BY 1, 2`, [PANGKAT_DSP, tahun[0], tahun.at(-1)])).rows) {
    pensiun[r.pangkat] = { ...(pensiun[r.pangkat] ?? {}), [r.th]: r.n }
  }
  const cat = (await c.query(
    `SELECT count(*) FILTER (WHERE p.tanggal_lahir IS NULL)::int AS tanpa_lahir,
            count(*) FILTER (WHERE ${LAHIR_60} < ${HARI_INI})::int AS lewat,
            count(*) FILTER (WHERE p.tanggal_lahir IS NOT NULL AND p.tanggal_pensiun IS DISTINCT FROM ${LAHIR_60})::int AS beda
       FROM sdl_sumda_personel p WHERE ${PERWIRA_AKTIF} AND p.pangkat = ANY($1)`, [PANGKAT_DSP])).rows[0]
  const dsp = Object.fromEntries((await c.query('SELECT pangkat, jumlah, version FROM sdl_sumda_dsp')).rows
    .map((r) => [r.pangkat, { jumlah: r.jumlah, version: r.version }]))
  const label = new Map((await c.query('SELECT code, short_name FROM sdl_polri_rank_master WHERE code = ANY($1)', [PANGKAT_DSP])).rows
    .map((r) => [r.code, r.short_name]))
  const baris = rekapUkp({ prediksi, rill, dsp, pensiun, tahun }).map((b) => ({ ...b, tujuanLabel: label.get(b.tujuan) ?? b.tujuan }))
  return {
    dari, tahun, baris,
    catatan: {
      tanpaTanggalLahir: cat.tanpa_lahir, lewatUsiaPensiun: cat.lewat, pensiunBedaKoreksi: cat.beda,
      dataKurangUkp: prediksi.filter((p) => p.keterangan === 'data_kurang').length,
      tidakBisaUkp: prediksi.filter((p) => p.keterangan === 'tidak_bisa').length,
    },
    aturan: CATATAN_ATURAN,
  }
}

/** R5H42 K4: bintara Polri Aktif BRIPDA–AIPDA. f = {pangkat?, bagian?, q?} yang sudah divalidasi. */
export async function bacaBintara(db, f = {}) {
  const args = [f.pangkat ? [f.pangkat] : [...PANGKAT_BINTARA]]
  const where = [POLRI_AKTIF, 'p.pangkat = ANY($1)']
  if (f.bagian) { args.push(f.bagian); where.push(`p.unit_kerja=$${args.length}`) }
  if (f.q) {
    args.push(`%${f.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`)
    where.push(`(p.nama ILIKE $${args.length} OR ${cariNomorSql('p', `$${args.length}`)})`)
  }
  return (await db.query(
    `SELECT p.id::text, p.nrp, p.nip, p.nama, p.pangkat, coalesce(rm.short_name, p.pangkat) AS pangkat_label, p.unit_kerja,
            p.dikum, p.dikum_akreditasi, p.dikjur, p.percepatan_dikjur_dipakai, p.percepatan_ijazah_dipakai,
            p.tmt_pangkat_terakhir::text AS tmt_terakhir
       FROM sdl_sumda_personel p LEFT JOIN sdl_polri_rank_master rm ON rm.code=p.pangkat
      WHERE ${where.join(' AND ')} ORDER BY lower(p.nama), p.id`, args)).rows
}

/** Daftar prediksi bintara (tanpa filter tampilan). `tahunPercepatan` = tahun tanggal dengan percepatan (atau reguler). */
export async function prediksiBintaraDaftar(db, f = {}) {
  return (await bacaBintara(db, f)).map((r) => {
    const h = prediksiBintara({ pangkat: r.pangkat, tmtPangkatTerakhir: r.tmt_terakhir ?? '', dikum: r.dikum, dikumAkreditasi: r.dikum_akreditasi,
      dikjur: r.dikjur, percepatanDikjurDipakai: r.percepatan_dikjur_dipakai, percepatanIjazahDipakai: r.percepatan_ijazah_dipakai })
    return { id: r.id, nrp: r.nrp ?? '', nip: r.nip ?? '', nama: r.nama, pangkat: r.pangkat, pangkatLabel: r.pangkat_label, bagian: r.unit_kerja,
      dikum: r.dikum, dikumAkreditasi: r.dikum_akreditasi, dikjur: r.dikjur, ...h,
      tahunReguler: h.tmtReguler ? Number(h.tmtReguler.slice(0, 4)) : null,
      tahunPercepatan: h.tmtPercepatan ? Number(h.tmtPercepatan.slice(0, 4)) : h.tmtReguler ? Number(h.tmtReguler.slice(0, 4)) : null }
  })
}

/** R5H42 K4: jumlah UKP bintara per transisi × 4 tahun, reguler dan dengan percepatan. Tanpa RILL/DSP. */
export async function rekapBintaraData(c, dari) {
  const tahun = Array.from({ length: LEBAR_REKAP_UKP }, (_, i) => dari + i)
  const daftar = await prediksiBintaraDaftar(c)
  const label = new Map((await c.query('SELECT code, short_name FROM sdl_polri_rank_master WHERE code = ANY($1)',
    [TRANSISI_BINTARA.flatMap(([a, t]) => [a, t])])).rows.map((r) => [r.code, r.short_name]))
  const baris = TRANSISI_BINTARA.map(([asal, tujuan]) => {
    const ok = daftar.filter((p) => p.pangkat === asal && p.keterangan === 'ok')
    return { transisi: `${asal}>${tujuan}`, asal, tujuan, asalLabel: label.get(asal) ?? asal, tujuanLabel: label.get(tujuan) ?? tujuan,
      perTahun: tahun.map((y) => ({ tahun: y, reguler: ok.filter((p) => p.tahunReguler === y).length,
        percepatan: ok.filter((p) => p.tahunPercepatan === y).length })) }
  })
  return { dari, tahun, baris, catatan: { dataKurang: daftar.filter((p) => p.keterangan === 'data_kurang').length }, aturan: CATATAN_BINTARA }
}

/** Kueri daftar bersama /ukp dan /ukp/bintara. */
function kueriDaftar(req, pangkatSah, keteranganSah) {
  for (const k of Object.keys(req.query)) if (!KUERI_DAFTAR.has(k) || typeof req.query[k] !== 'string') throw new HttpError(400, 'invalid_input')
  const f = {}
  const pangkat = req.query.pangkat ?? ''
  if (pangkat !== '' && !pangkatSah.includes(pangkat)) throw new HttpError(400, 'invalid_input')
  if (pangkat) f.pangkat = pangkat
  const bagian = teks(req.query.bagian ?? '', 0, 200)
  if (bagian) f.bagian = bagian
  const keterangan = req.query.keterangan ?? ''
  if (keterangan !== '' && !keteranganSah.includes(keterangan)) throw new HttpError(400, 'invalid_input')
  let tahun = null
  if ((req.query.tahun ?? '') !== '') {
    tahun = parseGoInt(String(req.query.tahun))
    if (tahun === undefined || tahun < 1950 || tahun > 2200) throw new HttpError(400, 'invalid_input')
  }
  const page = req.query.page === undefined ? 1 : parseGoInt(String(req.query.page))
  const size = req.query.size === undefined ? 10 : parseGoInt(String(req.query.size))
  if (page === undefined || page < 1 || page > 100000 || !UKURAN.has(size)) throw new HttpError(400, 'invalid_input')
  return { f, keterangan, tahun, page, size }
}

export async function bacaTerkunci(pool, fn) {
  return withTransaction(pool, async (c) => {
    await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
    await c.query("SET LOCAL statement_timeout = '5s'")
    return fn(c)
  })
}

const isiDsp = async (db) => (await db.query(
  'SELECT pangkat, jumlah, version, updated_at FROM sdl_sumda_dsp ORDER BY array_position($1::text[], pangkat::text)', [PANGKAT_DSP])).rows
  .map((r) => ({ pangkat: r.pangkat, jumlah: r.jumlah, version: r.version, updatedAt: r.updated_at }))

export function createSumdaUkpRouter({ pool }) {
  const router = Router()
  const json = rawBody(BODY_LIMITS.SUMDA)
  const { can, need } = permit(pool)
  // Hak C dan U diperiksa SEBELUM body dibaca (pola R5H33 K1).
  const hakUbah = (req, res, next) => {
    Promise.all([need(req, P.create), need(req, P.update)]).then(() => next(), (e) => handle(async () => { throw e })(req, res))
  }

  router.get('/', handle(async (req, res) => {
    await need(req, P.read)
    const { f, keterangan, tahun, page, size } = kueriDaftar(req, PANGKAT_UKP, KETERANGAN_UKP)
    // Review S4: daftar dan tahunIni dari satu snapshot READ ONLY bertimeout (kontrak § R5H42).
    const { semua, tahunIni } = await bacaTerkunci(pool, async (c) => ({ semua: await prediksiDaftar(c, f), tahunIni: await tahunIniDari(c) }))
    const ringkasan = {
      ok: semua.filter((p) => p.keterangan === 'ok').length,
      tidakBisa: semua.filter((p) => p.keterangan === 'tidak_bisa').length,
      dataKurang: semua.filter((p) => p.keterangan === 'data_kurang').length,
      pendidikanKurang: semua.filter((p) => p.kurangPendidikan.length > 0).length, // R5H42 R9 (aditif)
    }
    // Filter tampilan atas baris yang memang boleh dilihat (lihat komentar berkas).
    let items = semua
    if (keterangan) items = items.filter((p) => p.keterangan === keterangan)
    if (tahun !== null) items = items.filter((p) => p.tahunBerikutnya === tahun)
    respond(res, 200, { items: items.slice((page - 1) * size, page * size), total: items.length, page, size, ringkasan, tahunIni })
  }))

  router.get('/rekap', handle(async (req, res) => {
    await need(req, P.read)
    for (const k of Object.keys(req.query)) if (k !== 'dari' || typeof req.query[k] !== 'string') throw new HttpError(400, 'invalid_input')
    const tahunIni = await tahunIniDari(pool)
    const dari = dariSah(req.query.dari, tahunIni)
    respond(res, 200, { ...(await bacaTerkunci(pool, (c) => rekapUkpData(c, dari))), tahunIni })
  }))

  // R5H42 K4: UKP bintara. `tahun` cocok dengan tahun reguler ATAU tahun dengan percepatan (filter tampilan).
  router.get('/bintara', handle(async (req, res) => {
    await need(req, P.read)
    const { f, keterangan, tahun, page, size } = kueriDaftar(req, PANGKAT_BINTARA, KETERANGAN_BINTARA)
    const { semua, tahunIni } = await bacaTerkunci(pool, async (c) => ({ semua: await prediksiBintaraDaftar(c, f), tahunIni: await tahunIniDari(c) }))
    const ringkasan = {
      ok: semua.filter((p) => p.keterangan === 'ok').length,
      dataKurang: semua.filter((p) => p.keterangan === 'data_kurang').length,
      berhakPercepatan: semua.filter((p) => p.percepatan.bulan > 0).length,
    }
    let items = semua
    if (keterangan) items = items.filter((p) => p.keterangan === keterangan)
    if (tahun !== null) items = items.filter((p) => p.tahunReguler === tahun || p.tahunPercepatan === tahun)
    respond(res, 200, { items: items.slice((page - 1) * size, page * size), total: items.length, page, size, ringkasan, tahunIni })
  }))

  router.get('/bintara/rekap', handle(async (req, res) => {
    await need(req, P.read)
    for (const k of Object.keys(req.query)) if (k !== 'dari' || typeof req.query[k] !== 'string') throw new HttpError(400, 'invalid_input')
    const tahunIni = await tahunIniDari(pool)
    const dari = dariSah(req.query.dari, tahunIni)
    respond(res, 200, { ...(await bacaTerkunci(pool, (c) => rekapBintaraData(c, dari))), tahunIni })
  }))

  // R5H42 K5: daftar periksa berkas (GET /berkas, GET/PUT /berkas/:personelId).
  pasangBerkasUkp(router, { pool, need, can, json, handle })

  router.put('/dsp', hakUbah, json, handle(async (req, res) => {
    const b = body(req, ['items'])
    if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > PANGKAT_DSP.length) throw new HttpError(400, 'invalid_input')
    const items = b.items.map((it) => {
      if (it === null || typeof it !== 'object' || Array.isArray(it)) throw new HttpError(400, 'invalid_input')
      for (const k of Object.keys(it)) if (!['pangkat', 'jumlah', 'version'].includes(k)) throw new HttpError(400, 'invalid_input')
      if (!PANGKAT_DSP.includes(it.pangkat)) throw new HttpError(400, 'invalid_input')
      if (!Number.isSafeInteger(it.jumlah) || it.jumlah < 0 || it.jumlah > 100000) throw new HttpError(400, 'invalid_input')
      if (!Number.isSafeInteger(it.version) || it.version < 0) throw new HttpError(400, 'invalid_input')
      return { pangkat: it.pangkat, jumlah: it.jumlah, version: it.version }
    })
    if (new Set(items.map((i) => i.pangkat)).size !== items.length) throw new HttpError(400, 'invalid_input')

    const dsp = await withTransaction(pool, async (c) => {
      const cur = new Map((await c.query('SELECT pangkat, jumlah, version FROM sdl_sumda_dsp WHERE pangkat = ANY($1) ORDER BY pangkat FOR UPDATE',
        [items.map((i) => i.pangkat)])).rows.map((r) => [r.pangkat, r]))
      // Satu saja yang usang → 409, semuanya batal (K35).
      for (const it of items) if ((cur.get(it.pangkat)?.version ?? 0) !== it.version) throw new HttpError(409, 'version_conflict')
      for (const it of items) {
        const lama = cur.get(it.pangkat)
        if (lama && lama.jumlah === it.jumlah) continue
        let version
        if (!lama) {
          // Insert serentak oleh pemakai lain → 23505 pada PK → 409 version_conflict (makeHandle).
          await c.query('INSERT INTO sdl_sumda_dsp(pangkat, jumlah, updated_by) VALUES($1,$2,$3)', [it.pangkat, it.jumlah, req.actor])
          version = 1
        } else {
          const r = await c.query(
            'UPDATE sdl_sumda_dsp SET jumlah=$2, version=version+1, updated_by=$3, updated_at=now() WHERE pangkat=$1 AND version=$4 RETURNING version',
            [it.pangkat, it.jumlah, req.actor, it.version])
          if (r.rowCount !== 1) throw new HttpError(409, 'version_conflict')
          version = r.rows[0].version
        }
        await c.query('INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
          [req.actor, 'subbagsumda.ukp.dsp', 'subbagsumda.ukp', it.pangkat, { pangkat: it.pangkat, lama: lama?.jumlah ?? null, baru: it.jumlah, version }])
      }
      return isiDsp(c)
    })
    respond(res, 200, { dsp })
  }))

  return router
}

