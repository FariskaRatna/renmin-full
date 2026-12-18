import { createHash } from 'node:crypto'

import { withTransaction } from '../../db.js'
import { contentDisposition, readSingleFile } from '../../http/multipart.js'
import { BODY_LIMITS } from '../../http/payload.js'
import { buildXlsx } from '../../http/xlsx.js'
import { BacaError, bacaXlsx } from '../../http/xlsx-baca.js'
import { respond } from '../subbagren/shared.js'
import { GOLONGAN, P, SUBJEK, kunciIdentitas, normBesar, normNomor, normNopol } from './kendaraan-nilai.js'
import { MAKS_PILIHAN_BARU } from './personel-impor.js'
import { MAKS_DAFTAR_IMPOR, SET_TAHAP2, kodeBebas } from './pilihan-master.js'
import { HttpError, teks } from './umum.js'

/**
 * R5H46 K14: impor Excel format "DATA R4" ke Kendaraan Dinas (pola R5H33 personel-impor.js).
 *
 *   GET  /api/v1/subbagsumda/kendaraan/impor/contoh                                       Mv -> .xlsx judul DATA R4 + petunjuk
 *   POST /api/v1/subbagsumda/kendaraan/impor?mode=pratinjau&golongan=R2|R4[&sheet=]       Rv+Mv multipart `file` (TIDAK menulis DB)
 *   POST /api/v1/subbagsumda/kendaraan/impor?mode=simpan&golongan=&sidik=&harap=[&sheet=] Rv+Mv berkas yang sama, satu transaksi
 *
 * - Judul DUA baris dengan sel gabungan (T21): judul induk diisi-maju HANYA ke kolom yang punya sub-judul
 *   ("GOLONGAN KENDARAAN" → JENIS/MERK, "KEADAAN" → BB/RR/RB, "RANJEN" → PERTAMAX/SOLAR, "NO. POL." → DINAS).
 * - Golongan dipilih sekali per berkas (tidak ada kolomnya di DATA R4). Kunci cocok = nomor rangka ternormal.
 * - R9: kendaraan yang sudah ada diperbarui field datanya (sel kosong tidak menghapus); pemegang, subsatker, dan
 *   Luar Satker TIDAK PERNAH diubah impor (beda -> peringatan "catat lewat serah terima").
 * - R10: kendaraan baru -> PEMEGANG LAMA lalu PEMEGANG SEKARANG menjadi dua entri riwayat `impor` (tanpa BA). Kolom
 *   opsional NRP/NIP PEMEGANG menautkan personel hanya bila cocok TEPAT satu personel Aktif yang belum terarsip.
 * - R15: KEADAAN dua tanda -> galat; nol tanda pada kendaraan baru -> galat. RANJEN dua tanda -> galat, nol -> kosong.
 */

export const SHEET_BAWAAN = 'Sheet1'
const MAKS_BERKAS = 5 << 20
const MAKS_BARIS = 2000
const MAKS_GALAT = 1000
const MAKS_PERINGATAN = 1000
const MAKS_PERUBAHAN = 50
const SET_JENIS = SET_TAHAP2.jenisKendaraan.key // R5H57 K2 (migrasi 106)
const MAKS_KOLOM_JUDUL = 64
const SAFE_NAME = /^[\p{L}\p{N} ._()\-,]{1,150}\.xlsx$/iu
const KUERI = new Set(['mode', 'golongan', 'sheet', 'sidik', 'harap'])

const normJudul = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')

/** Kunci judul ternormal (induk + sub-judul) -> isian. */
const KOLOM = Object.freeze({
  GOLONGANKENDARAANJENIS: 'jenis', JENIS: 'jenis', JENISKENDARAAN: 'jenis',
  GOLONGANKENDARAANMERK: 'merek', MERK: 'merek', MEREK: 'merek', MERKTYPE: 'merek', MERKTIPE: 'merek', MEREKTIPE: 'merek',
  NOPOLDINAS: 'nopol', NOPOL: 'nopol',
  NOMORMESIN: 'mesin', NOMORRANGKA: 'rangka', THN: 'tahun', TAHUN: 'tahun', CC: 'cc',
  KEADAANBB: 'kBaik', KEADAANB: 'kBaik', KEADAANRR: 'kRusak Ringan', KEADAANRB: 'kRusak Berat',
  RANJENPERTAMAX: 'bPERTAMAX', RANJENSOLAR: 'bSOLAR', BBMPERTAMAX: 'bPERTAMAX', BBMSOLAR: 'bSOLAR',
  PEMEGANGLAMA: 'lama', PEMEGANGSEKARANG: 'sekarang', SUBSATKER: 'subsatker',
  KODEBARANG: 'kode', NUP: 'nup', NRPPEMEGANG: 'nrp', NIPPEMEGANG: 'nrp', NRPNIPPEMEGANG: 'nrp',
})
const WAJIB = ['rangka', 'jenis']
const tanda = (v) => /^(x|√|✓|✔)$/iu.test(v)
const kosong = (v) => v === undefined || v === '' || v === '-' || v === '–'

/** T21: cari baris judul (memuat NOMOR RANGKA) di 10 baris pertama + sub-judul di baris berikutnya. */
function cariJudulDuaBaris(rows) {
  const urut = [...rows.keys()].sort((a, b) => a - b)
  const hr = urut.slice(0, 10).find((r) => [...rows.get(r).values()].some((s) => normJudul(s.v) === 'NOMORRANGKA'))
  if (hr === undefined) throw new HttpError(400, 'kolom_wajib_hilang')
  const judul = rows.get(hr)
  const kolRangka = [...judul].find(([, s]) => normJudul(s.v) === 'NOMORRANGKA')[0]
  // Baris berikutnya adalah sub-judul hanya bila kolom NOMOR RANGKA-nya kosong (kalau terisi, itu baris data).
  const kandidat = rows.get(hr + 1)
  const sub = kandidat && !kandidat.has(kolRangka) ? kandidat : null
  const kolom = [...new Set([...judul.keys(), ...(sub ? sub.keys() : [])])].sort((a, b) => a - b)
  // Review R5H46 D1: judul DATA R4 ±20 kolom; batas ini mencegah berkas berjudul ribuan kolom menahan event loop.
  if (kolom.length > MAKS_KOLOM_JUDUL) throw new HttpError(400, 'kolom_terlalu_banyak')
  const peta = new Map()
  const dikenali = []
  const diabaikan = []
  let indukTerakhir // judul terdekat di kiri, dijaga sekali jalan (kolom terurut)
  for (const c of kolom) {
    let induk = judul.get(c)?.v
    if (induk !== undefined) indukTerakhir = induk
    const anak = sub?.get(c)?.v
    // Sel gabungan: induk = judul terdekat di kiri.
    if (induk === undefined && anak !== undefined) induk = indukTerakhir
    const kunci = normJudul(induk) + normJudul(anak)
    const f = KOLOM[kunci]
    const label = [induk, anak].filter(Boolean).join(' / ')
    if (!f) { if (kunci && kunci !== 'NO') diabaikan.push(label); continue }
    if ([...peta.values()].includes(f)) throw new HttpError(400, 'kolom_ganda')
    peta.set(c, f)
    dikenali.push(label)
  }
  if (WAJIB.some((f) => ![...peta.values()].includes(f))) throw new HttpError(400, 'kolom_wajib_hilang')
  return { peta, dikenali, diabaikan, mulai: hr + (sub ? 2 : 1) }
}

/** Satu baris -> {nilai} atau {galat:{kode,kolom}}. */
function normalisasiBaris(sel, peta) {
  const v = {}
  for (const [c, f] of peta) v[f] = sel.get(c)?.v
  const g = (kode, kolom) => ({ galat: { kode, kolom } })
  const aman = (x, max) => {
    try { return teks(kosong(x) ? '' : x, 0, max) } catch { return null }
  }
  const rangka = aman(v.rangka, 80)
  if (rangka === null) return g('teks_tidak_sah', 'NOMOR RANGKA')
  const nr = normNomor(rangka)
  if (nr === '') return g('nomor_rangka_kosong', 'NOMOR RANGKA')
  if ([...nr].length < 3 || [...nr].length > 40) return g('nomor_rangka_tidak_sah', 'NOMOR RANGKA')
  const jenisT = aman(v.jenis, 120)
  if (jenisT === null) return g('teks_tidak_sah', 'JENIS')
  const jenis = normBesar(jenisT)
  if (jenis !== '' && ([...jenis].length < 2 || [...jenis].length > 60)) return g('jenis_tidak_sah', 'JENIS')
  const merek = aman(v.merek, 120)
  if (merek === null) return g('teks_tidak_sah', 'MERK')
  const nopolT = aman(v.nopol, 40)
  if (nopolT === null) return g('teks_tidak_sah', 'NO. POL.')
  const nopol = normNopol(nopolT)
  if ([...nopol].length > 20) return g('nopol_tidak_sah', 'NO. POL.')
  const mesinT = aman(v.mesin, 80)
  if (mesinT === null) return g('teks_tidak_sah', 'NOMOR MESIN')
  const mesin = normNomor(mesinT)
  if ([...mesin].length > 40) return g('nomor_mesin_tidak_sah', 'NOMOR MESIN')
  let tahun = null
  if (!kosong(v.tahun)) {
    if (!/^\d{4}$/.test(v.tahun) || Number(v.tahun) < 1950 || Number(v.tahun) > 2100) return g('tahun_tidak_sah', 'THN')
    tahun = Number(v.tahun)
  }
  let cc = null
  if (!kosong(v.cc)) {
    const s = String(v.cc).replace(/[.,\s]/g, '')
    if (!/^\d{1,5}$/.test(s) || Number(s) < 1 || Number(s) > 20000) return g('cc_tidak_sah', 'CC')
    cc = Number(s)
  }
  const kondisiTanda = ['Baik', 'Rusak Ringan', 'Rusak Berat'].filter((k) => tanda(v[`k${k}`] ?? ''))
  if (kondisiTanda.length > 1) return g('kondisi_ganda', 'KEADAAN')
  const bbmTanda = ['PERTAMAX', 'SOLAR'].filter((b) => tanda(v[`b${b}`] ?? ''))
  if (bbmTanda.length > 1) return g('bbm_ganda', 'RANJEN')
  const lama = aman(v.lama, 200)
  const sekarang = aman(v.sekarang, 200)
  if (lama === null) return g('teks_tidak_sah', 'PEMEGANG LAMA')
  if (sekarang === null) return g('teks_tidak_sah', 'PEMEGANG SEKARANG')
  // T5/K9: "LUAR SATKER" di SUBSATKER -> penanda terpisah; sisanya (tanpa '/') menjadi subsatker.
  let subsatker = null
  let luarSatker = null
  if ([...peta.values()].includes('subsatker')) {
    const s = aman(v.subsatker, 240)
    if (s === null) return g('teks_tidak_sah', 'SUBSATKER')
    luarSatker = /LUAR\s*SATKER/iu.test(s)
    subsatker = normBesar(s.replace(/LUAR\s*SATKER/giu, ' ').replace(/\s*\/\s*/g, ' / ').replace(/^[\s/]+|[\s/]+$/g, ''))
    if ([...subsatker].length > 120) return g('subsatker_tidak_sah', 'SUBSATKER')
  }
  let kodeNup
  const adaKode = [...peta.values()].includes('kode') || [...peta.values()].includes('nup')
  if (adaKode) {
    const kode = kosong(v.kode) ? '' : String(v.kode).trim()
    const nup = kosong(v.nup) ? '' : String(v.nup).trim()
    if ((kode === '') !== (nup === '')) return g('kode_nup_tidak_lengkap', 'KODE BARANG / NUP')
    if (kode !== '') {
      if (!/^[0-9]{10}$/.test(kode) || !/^[0-9]{1,6}$/.test(nup) || Number(nup) < 1) return g('kode_nup_tidak_sah', 'KODE BARANG / NUP')
      kodeNup = { kodeBarang: kode, nup: Number(nup) }
    }
  }
  const nrp = kosong(v.nrp) ? '' : String(v.nrp).trim()
  if (nrp !== '' && !/^[0-9]{8,18}$/.test(nrp)) return g('nrp_tidak_sah', 'NRP PEMEGANG')
  return {
    nilai: {
      nomorRangka: nr, jenis, merekTipe: merek, nopolDinas: nopol || null, nomorMesin: mesin, tahun, cc,
      kondisi: kondisiTanda[0] ?? null, bbm: bbmTanda[0] ?? null, lama, sekarang, subsatker, luarSatker, kodeNup, nrp,
    },
  }
}

/** Berkas -> {sheet, sheets, kolom, baris[], galat[], jumlahBaris}. Tanpa menulis DB. */
function urai(buf, namaSheet) {
  let x
  try {
    x = bacaXlsx(buf, { sheet: namaSheet, maxBaris: MAKS_BARIS + 12 })
  } catch (e) {
    if (e instanceof BacaError) {
      if (e.code === 'terlalu_banyak') throw new HttpError(413, 'terlalu_banyak')
      throw new HttpError(400, e.code, e.extra)
    }
    throw new HttpError(400, 'bukan_xlsx')
  }
  const judul = cariJudulDuaBaris(x.rows)
  const kolomDipakai = [...judul.peta.keys()]
  const baris = []
  const galat = []
  let pertama = true
  let diproses = 0
  for (const r of [...x.rows.keys()].filter((n) => n >= judul.mulai).sort((a, b) => a - b)) {
    const sel = x.rows.get(r)
    if (!kolomDipakai.some((c) => sel.has(c) && !kosong(sel.get(c).v))) continue
    // Baris penomoran kolom (1, 2, 3, …) tepat di bawah judul dilewati.
    if (pertama) {
      pertama = false
      const isi = [...sel.values()].map((s) => s.v)
      if (isi.length >= 3 && isi.every((s) => /^\d{1,2}$/.test(s))) continue
    }
    if (diproses >= MAKS_BARIS) throw new HttpError(413, 'terlalu_banyak')
    diproses++
    const h = normalisasiBaris(sel, judul.peta)
    const rangkaMentah = sel.get([...judul.peta].find(([, f]) => f === 'rangka')[0])?.v
    if (h.galat) galat.push({ baris: r, nomorRangka: rangkaMentah || undefined, ...h.galat })
    else baris.push({ baris: r, nilai: h.nilai })
  }
  // Identitas ganda di dalam berkas -> semua barisnya galat.
  const sah = []
  const kelompok = (kunciDari, kode, kolom, daftar) => {
    const m = new Map()
    for (const b of daftar) { const k = kunciDari(b.nilai); if (k) m.set(k, [...(m.get(k) ?? []), b]) }
    const ganda = new Set()
    for (const g of m.values()) if (g.length > 1) for (const b of g) { ganda.add(b); galat.push({ baris: b.baris, nomorRangka: b.nilai.nomorRangka, kode, kolom }) }
    return daftar.filter((b) => !ganda.has(b))
  }
  let sisa = kelompok((n) => kunciIdentitas(n.nomorRangka), 'nomor_rangka_ganda', 'NOMOR RANGKA', baris)
  sisa = kelompok((n) => (n.nopolDinas ? kunciIdentitas(n.nopolDinas) : ''), 'nopol_ganda', 'NO. POL.', sisa)
  sisa = kelompok((n) => (n.kodeNup ? `${n.kodeNup.kodeBarang}/${n.kodeNup.nup}` : ''), 'kode_nup_ganda', 'KODE BARANG / NUP', sisa)
  sah.push(...sisa)
  galat.sort((a, b) => a.baris - b.baris)
  return {
    sheet: x.sheet, sheets: x.sheets, baris: sah, galat,
    kolom: { dikenali: judul.dikenali, diabaikan: judul.diabaikan },
    jumlahBaris: diproses,
  }
}

/** Klasifikasi baru/berubah/sama/galat/peringatan. `lock` = di dalam transaksi simpan (FOR UPDATE). */
async function klasifikasi(db, hasil, golongan, { lock = false } = {}) {
  // R5H57 K2/K13: Jenis dikanonikkan ke daftar `sumda-jenis-kendaraan`; jenis baru masuk daftar saat simpan (maks. 100 per impor,
  // daftar maks. MAKS_DAFTAR_IMPOR). Review D1 (K17): saat simpan, daftar dikunci FOR SHARE PALING AWAL — sebelum baris
  // kendaraan/personel — searah dengan ganti nama Master Data (pilihan FOR UPDATE -> UPDATE kendaraan), jadi tidak deadlock.
  const daftarJenis = new Map((await db.query(
    `SELECT name FROM sdl_opsi_dropdown WHERE set_key=$1 ORDER BY code${lock ? ' FOR SHARE' : ''}`, [SET_JENIS])).rows
    .map((r) => [r.name.toLowerCase(), r.name]))
  const sisaDaftar = Math.max(0, MAKS_DAFTAR_IMPOR - daftarJenis.size)
  const kunciRangka = [...new Set(hasil.baris.map((b) => kunciIdentitas(b.nilai.nomorRangka)))]
  const ada = (await db.query(
    `SELECT k.id::text, k.version, k.status, k.golongan, k.jenis, k.merek_tipe, k.nopol_dinas, k.nomor_mesin, k.tahun, k.cc, k.kondisi, k.bbm,
            k.kode_barang, k.nup, k.subsatker, k.luar_satker, k.pemegang_teks, p.nama AS p_nama,
            lower(regexp_replace(k.nomor_rangka, '\\s', '', 'g')) AS kunci
       FROM sdl_sumda_kendaraan k LEFT JOIN sdl_sumda_personel p ON p.id=k.pemegang_personel_id
      WHERE lower(regexp_replace(k.nomor_rangka, '\\s', '', 'g')) = ANY($1)
      ORDER BY k.id${lock ? ' FOR UPDATE OF k' : ''}`, [kunciRangka])).rows
  const aktif = new Map(ada.filter((r) => r.status !== 'Dihapus').map((r) => [r.kunci, r]))
  const pernahDihapus = new Set(ada.filter((r) => r.status === 'Dihapus').map((r) => r.kunci))
  const nopolKunci = [...new Set(hasil.baris.map((b) => b.nilai.nopolDinas).filter(Boolean).map(kunciIdentitas))]
  const nopolAda = new Map((await db.query(
    `SELECT id::text, lower(regexp_replace(nopol_dinas, '\\s', '', 'g')) AS kunci FROM sdl_sumda_kendaraan
      WHERE status<>'Dihapus' AND nopol_dinas IS NOT NULL AND lower(regexp_replace(nopol_dinas, '\\s', '', 'g')) = ANY($1)`, [nopolKunci])).rows
    .map((r) => [r.kunci, r.id]))
  const kn = hasil.baris.filter((b) => b.nilai.kodeNup)
  const kodeAda = new Map((await db.query(
    `SELECT k.id::text, k.kode_barang || '/' || k.nup AS kunci FROM sdl_sumda_kendaraan k
       JOIN unnest($1::text[], $2::int[]) AS x(kode, nup) ON x.kode=k.kode_barang AND x.nup=k.nup
      WHERE k.status<>'Dihapus'`, [kn.map((b) => b.nilai.kodeNup.kodeBarang), kn.map((b) => b.nilai.kodeNup.nup)])).rows
    .map((r) => [r.kunci, r.id]))
  const nomor = [...new Set(hasil.baris.map((b) => b.nilai.nrp).filter(Boolean))]
  const personel = new Map()
  for (const r of (await db.query(
    `SELECT id::text, btrim(nrp) AS nrp, btrim(nip) AS nip FROM sdl_sumda_personel
      WHERE status='Aktif' AND deleted_at IS NULL AND (btrim(nrp) = ANY($1) OR btrim(nip) = ANY($1))
      ORDER BY id${lock ? ' FOR SHARE' : ''}`, [nomor])).rows) {
    // Review R5H46 C2: saat simpan, personel yang ditautkan dikunci FOR SHARE (sesudah kendaraan, urutan T24 seperti cekPemegang)
    // supaya tidak terarsip/nonaktif di tengah transaksi.
    for (const n of [r.nrp, r.nip]) if (n && nomor.includes(n)) personel.set(n, [...(personel.get(n) ?? []), r.id])
  }

  const out = { baru: [], berubah: [], sama: 0, galat: [...hasil.galat], peringatan: [], masterBaru: new Map() }
  for (const b of hasil.baris) {
    const n = b.nilai
    const k = kunciIdentitas(n.nomorRangka)
    const cur = aktif.get(k)
    const galat = (kode, kolom) => out.galat.push({ baris: b.baris, nomorRangka: n.nomorRangka, kode, kolom })
    const peringatan = (kode) => out.peringatan.push({ baris: b.baris, nomorRangka: n.nomorRangka, kode })
    let jenisBaru = null
    if (n.jenis) {
      const kanon = daftarJenis.get(n.jenis.toLowerCase())
      if (kanon) n.jenis = kanon
      else if (cur && n.jenis === cur.jenis) { /* nilai lama di luar daftar: tidak berubah, tidak ditambahkan */ }
      else if (!/[\p{L}\p{N}]/u.test(n.jenis)) {
        if (!cur) { galat('jenis_tidak_sah', 'JENIS'); continue }
        peringatan('pilihan_tidak_sah'); n.jenis = ''
      } else if (!out.masterBaru.has(n.jenis.toLowerCase()) && out.masterBaru.size >= Math.min(MAKS_PILIHAN_BARU, sisaDaftar)) {
        // K13 + review D4: batas per impor (100) atau daftar sudah penuh (MAKS_DAFTAR_IMPOR).
        const kode = out.masterBaru.size >= sisaDaftar ? 'daftar_penuh' : 'pilihan_baru_terlalu_banyak'
        if (!cur) { galat(kode, 'JENIS'); continue }
        peringatan(kode); n.jenis = ''
      } else {
        n.jenis = out.masterBaru.get(n.jenis.toLowerCase()) ?? n.jenis
        jenisBaru = n.jenis
      }
    }
    const daftarkan = () => { if (jenisBaru) out.masterBaru.set(jenisBaru.toLowerCase(), jenisBaru) }
    const nopolLain = n.nopolDinas && nopolAda.get(kunciIdentitas(n.nopolDinas))
    const kodeLain = n.kodeNup && kodeAda.get(`${n.kodeNup.kodeBarang}/${n.kodeNup.nup}`)
    if (cur) {
      if (cur.golongan !== golongan) { galat('golongan_beda', 'GOLONGAN'); continue }
      if (nopolLain && nopolLain !== cur.id) { galat('nopol_ganda', 'NO. POL.'); continue }
      if (kodeLain && kodeLain !== cur.id) { galat('kode_nup_ganda', 'KODE BARANG / NUP'); continue }
      // K30-pola R5H33: sel kosong tidak menghapus nilai tersimpan.
      const usul = {
        jenis: n.jenis || undefined, merek_tipe: n.merekTipe || undefined, nopol_dinas: n.nopolDinas ?? undefined,
        nomor_mesin: n.nomorMesin || undefined, tahun: n.tahun ?? undefined, cc: n.cc ?? undefined, kondisi: n.kondisi ?? undefined,
        bbm: n.bbm ?? undefined, kode_barang: n.kodeNup?.kodeBarang, nup: n.kodeNup?.nup,
      }
      const fields = []
      const gabung = {}
      for (const f of ['jenis', 'merek_tipe', 'nopol_dinas', 'nomor_mesin', 'tahun', 'cc', 'kondisi', 'bbm', 'kode_barang', 'nup']) {
        gabung[f] = cur[f]
        if (usul[f] !== undefined && usul[f] !== (cur[f] ?? null)) { fields.push({ kolom: f, lama: cur[f] ?? '', baru: usul[f] }); gabung[f] = usul[f] }
      }
      // R6 + R11 (keputusan pemilik /verifikasi 2026-12-08): kendaraan Usulan Penghapusan beku. Baris tanpa perubahan = "sama"
      // (unduhan rekap tetap bisa diimpor ulang); baris yang akan mengubah data -> galat.
      if (cur.status === 'Usulan Penghapusan') {
        if (fields.length) galat('status_tidak_sesuai', 'NOMOR RANGKA')
        else out.sama++
        continue
      }
      // R9: pemegang/subsatker/Luar Satker tidak diubah impor.
      const pemegangSimpan = normBesar(cur.pemegang_teks || cur.p_nama || '')
      if (n.sekarang && normBesar(n.sekarang) !== pemegangSimpan) peringatan('pemegang_beda')
      if (n.subsatker !== null && (n.subsatker !== cur.subsatker || n.luarSatker !== cur.luar_satker) && (n.subsatker !== '' || n.luarSatker)) peringatan('subsatker_beda')
      if (fields.length) {
        out.berubah.push({ baris: b.baris, id: cur.id, version: cur.version, nomorRangka: n.nomorRangka, gabung, fields })
        if (fields.some((f) => f.kolom === 'jenis')) daftarkan()
      } else out.sama++
      continue
    }
    if (!n.jenis) { galat('jenis_kosong', 'JENIS'); continue }
    if (!n.kondisi) { galat('kondisi_kosong', 'KEADAAN'); continue }
    if (nopolLain) { galat('nopol_ganda', 'NO. POL.'); continue }
    if (kodeLain) { galat('kode_nup_ganda', 'KODE BARANG / NUP'); continue }
    if (pernahDihapus.has(k)) peringatan('rangka_pernah_dihapus')
    let personelId = null
    if (n.nrp) {
      const cocok = personel.get(n.nrp) ?? []
      if (cocok.length === 1) personelId = cocok[0]
      else peringatan('nrp_tidak_cocok')
    }
    const teksPemegang = personelId ? '' : n.sekarang
    if (n.lama && !personelId && !teksPemegang) peringatan('pemegang_lama_diabaikan')
    out.baru.push({ baris: b.baris, nilai: n, personelId, teksPemegang })
    daftarkan()
  }
  out.galat.sort((a, b) => a.baris - b.baris)
  out.peringatan.sort((a, b) => a.baris - b.baris)
  return out
}

const ringkasan = (k, jumlahBaris) => ({
  baris: jumlahBaris, baru: k.baru.length, berubah: k.berubah.length, sama: k.sama, galat: k.galat.length, peringatan: k.peringatan.length,
})
const harapDari = (r) => `${r.baru}.${r.berubah}.${r.sama}.${r.galat}.${r.peringatan}`

async function simpan(c, k, golongan, actor) {
  // R5H57 K2: jenis baru masuk daftar lebih dulu (kode turunan bila bentrok dengan pilihan yang diganti nama, pola R5H56 S1).
  const names = [...k.masterBaru.values()]
  if (names.length) {
    await c.query(
      `INSERT INTO sdl_opsi_dropdown(set_key,code,name) SELECT $1, x.code, x.name FROM unnest($2::text[], $3::text[]) AS x(code,name)
       ON CONFLICT DO NOTHING`, [SET_JENIS, await kodeBebas(c, SET_JENIS, 'JK', names), names])
    // Review R5H57 D2: ON CONFLICT bisa melewati baris (Superadmin menambah nama/kode yang sama di sela impor). Baca balik
    // dengan FOR SHARE: semua nama harus ada (dan terkunci sampai commit, jadi tidak bisa dihapus); nama kanonik dipakai.
    const ada = new Map((await c.query(
      `SELECT name FROM sdl_opsi_dropdown WHERE set_key=$1 AND lower(name) = ANY($2::text[]) ORDER BY code FOR SHARE`,
      [SET_JENIS, names.map((x) => x.toLowerCase())])).rows.map((r) => [r.name.toLowerCase(), r.name]))
    if (ada.size !== names.length) throw new HttpError(409, 'master_bentrok')
    for (const b of k.baru) if (b.nilai.jenis && ada.has(b.nilai.jenis.toLowerCase())) b.nilai.jenis = ada.get(b.nilai.jenis.toLowerCase())
    for (const b of k.berubah) if (b.gabung.jenis && ada.has(b.gabung.jenis.toLowerCase())) b.gabung.jenis = ada.get(b.gabung.jenis.toLowerCase())
  }
  const audit = []
  for (const b of k.baru) {
    const n = b.nilai
    const adaPemegang = Boolean(b.personelId || b.teksPemegang)
    const id = (await c.query(
      `INSERT INTO sdl_sumda_kendaraan(golongan,jenis,merek_tipe,nopol_dinas,nomor_mesin,nomor_rangka,tahun,cc,kondisi,bbm,kode_barang,nup,
                                       subsatker,luar_satker,pemegang_personel_id,pemegang_teks,created_by,updated_by)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::uuid,$16,$17,$17) RETURNING id::text`,
      [golongan, n.jenis, n.merekTipe, n.nopolDinas, n.nomorMesin, n.nomorRangka, n.tahun, n.cc, n.kondisi, n.bbm,
        n.kodeNup?.kodeBarang ?? null, n.kodeNup?.nup ?? null, n.subsatker ?? '', n.luarSatker ?? false, b.personelId, b.teksPemegang, actor])).rows[0].id
    await c.query("INSERT INTO sdl_sumda_kendaraan_riwayat(kendaraan_id,dari,ke,catatan,oleh) VALUES($1,NULL,'Aktif','',$2)", [id, actor])
    if (adaPemegang) {
      const entri = 'INSERT INTO sdl_sumda_kendaraan_pemegang(kendaraan_id,asal,pemegang_personel_id,pemegang_teks,subsatker,luar_satker,created_by) VALUES($1::uuid,\'impor\',$2::uuid,$3,$4,$5,$6)'
      if (n.lama) await c.query(entri, [id, null, n.lama, n.subsatker ?? '', n.luarSatker ?? false, actor])
      await c.query(entri, [id, b.personelId, b.teksPemegang, n.subsatker ?? '', n.luarSatker ?? false, actor])
    }
    audit.push(['impor_create', id, { status: 'Aktif', golongan, jenis: n.jenis }])
  }
  for (const b of k.berubah) {
    const g = b.gabung
    const r = await c.query(
      `UPDATE sdl_sumda_kendaraan SET jenis=$3,merek_tipe=$4,nopol_dinas=$5,nomor_mesin=$6,tahun=$7,cc=$8,kondisi=$9,bbm=$10,kode_barang=$11,nup=$12,
              version=version+1,updated_by=$13,updated_at=now()
        WHERE id=$1::uuid AND version=$2 AND status IN ('Aktif','Perbaikan')`,
      [b.id, b.version, g.jenis, g.merek_tipe, g.nopol_dinas, g.nomor_mesin, g.tahun, g.cc, g.kondisi, g.bbm, g.kode_barang, g.nup, actor])
    if (r.rowCount !== 1) throw new HttpError(409, 'pratinjau_kedaluwarsa')
    audit.push(['impor_update', b.id, { fields: b.fields.map((f) => f.kolom), version: b.version + 1 }])
  }
  if (audit.length) {
    // Pola R5H33 K39: event per baris memakai kunci impor_* supaya tidak membanjiri aktivitas.
    await c.query(
      `INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata)
       SELECT $1, x.e, $5, x.id, x.m::jsonb FROM unnest($2::text[], $3::text[], $4::text[]) AS x(e,id,m)`,
      [actor, audit.map((a) => `${SUBJEK}.${a[0]}`), audit.map((a) => a[1]), audit.map((a) => JSON.stringify(a[2])), SUBJEK])
  }
}

/* ------------------------------------------------------------ Format DATA R4 (contoh, rekap) */

const JUDUL_1 = ['NO', 'GOLONGAN KENDARAAN', '', 'NO. POL.', 'NOMOR MESIN', 'NOMOR RANGKA', 'THN', 'CC', 'KEADAAN', '', '', 'RANJEN', '',
  'PEMEGANG LAMA', 'PEMEGANG SEKARANG', 'SUBSATKER', 'KODE BARANG', 'NUP', 'PAJAK', 'STNK']
const JUDUL_2 = ['', 'JENIS', 'MERK', 'DINAS', '', '', '', '', 'BB', 'RR', 'RB', 'PERTAMAX', 'SOLAR', '', '', '', '', '', '', '']
const LEBAR = [5, 18, 26, 12, 18, 22, 7, 8, 5, 5, 5, 10, 8, 30, 30, 30, 13, 8, 12, 12]

/**
 * R11: sheet berformat DATA R4 (judul dua baris + tanda X) yang bisa diimpor ulang dengan golongan yang sama.
 * `items` = objek mapKendaraan + `pemegangLama`. Tanpa NRP (R12).
 */
export function sheetDaftar(name, items) {
  const x = (b) => (b ? 'X' : '')
  const rows = [JUDUL_1.map((v) => ({ v, bold: true })), JUDUL_2.map((v) => ({ v, bold: true }))]
  items.forEach((k, i) => {
    const pemegang = k.pemegang ? (k.pemegang.nama ?? k.pemegang.teks) : ''
    const sub = k.luarSatker ? [k.subsatker, 'LUAR SATKER'].filter(Boolean).join(' / ') : k.subsatker
    rows.push([i + 1, k.jenis, k.merekTipe, k.nopolDinas, k.nomorMesin, k.nomorRangka, k.tahun ?? '', k.cc ?? '',
      x(k.kondisi === 'Baik'), x(k.kondisi === 'Rusak Ringan'), x(k.kondisi === 'Rusak Berat'), x(k.bbm === 'PERTAMAX'), x(k.bbm === 'SOLAR'),
      k.pemegangLama ?? '', pemegang, sub, k.kodeBarang, k.nup ?? '', k.tanggalPajak, k.tanggalStnk])
  })
  return { name, widths: LEBAR, rows }
}

export function pasangImporKendaraan(router, { pool, need, handle }) {
  router.get('/impor/contoh', handle(async (req, res) => {
    await need(req, P.manage)
    const xlsx = buildXlsx([
      sheetDaftar(SHEET_BAWAAN, []),
      { name: 'Petunjuk', widths: [28, 100], rows: [
        [{ v: 'Kolom', bold: true }, { v: 'Isian', bold: true }],
        ['Judul', 'Dua baris seperti DATA R4: GOLONGAN KENDARAAN (JENIS, MERK), NO. POL. (DINAS), KEADAAN (BB, RR, RB), RANJEN (PERTAMAX, SOLAR).'],
        ['Golongan', 'Dipilih saat mengimpor (R2 atau R4), berlaku untuk satu berkas.'],
        ['JENIS', 'Wajib untuk kendaraan baru; disimpan HURUF BESAR. Dicocokkan ke daftar Jenis Kendaraan (Master Data Superadmin) tanpa beda huruf; jenis baru otomatis masuk daftar, paling banyak 100 per impor dan selama daftar belum berisi 500 jenis.'],
        ['NOMOR RANGKA', 'Wajib dan unik; kunci pencocokan dengan kendaraan yang sudah tercatat. Spasi diabaikan.'],
        ['KEADAAN', 'Tanda X tepat di satu kolom BB (Baik), RR (Rusak Ringan), atau RB (Rusak Berat). Wajib untuk kendaraan baru.'],
        ['RANJEN', 'Tanda X di PERTAMAX atau SOLAR (Jenis BBM); boleh kosong.'],
        ['SUBSATKER', 'Teks; "LUAR SATKER" ditandai sebagai Luar Satker.'],
        ['PEMEGANG LAMA / SEKARANG', 'Teks. Hanya dipakai untuk kendaraan BARU (dua entri riwayat). Pemegang kendaraan yang sudah ada tidak diubah impor: catat lewat Serah Terima.'],
        ['KODE BARANG, NUP', 'Opsional; diisi berpasangan (Kode Barang 10 digit SIMAN).'],
        ['NRP PEMEGANG', 'Opsional; menautkan pemegang ke Master Personel bila cocok tepat satu personel aktif.'],
        ['PAJAK, STNK', 'Diabaikan saat impor (diisi lewat formulir kendaraan).'],
        ['Sel kosong / -', 'Tidak menghapus data yang sudah tersimpan.'],
      ] },
    ])
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.set('Content-Disposition', contentDisposition('attachment', 'contoh-impor-kendaraan.xlsx'))
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Cache-Control', 'no-store')
    res.status(200).end(xlsx)
  }))

  router.post('/impor', handle(async (req, res) => {
    // Hak dulu, sebelum body multipart dibaca. Pratinjau memperlihatkan data tersimpan, jadi butuh Rv juga.
    await need(req, P.read)
    await need(req, P.manage)
    for (const [k, v] of Object.entries(req.query)) if (!KUERI.has(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
    const mode = req.query.mode
    if (mode !== 'pratinjau' && mode !== 'simpan') throw new HttpError(400, 'invalid_input')
    const golongan = req.query.golongan
    if (!GOLONGAN.includes(golongan)) throw new HttpError(400, 'invalid_input')
    const sheet = teks(req.query.sheet ?? '', 0, 31) || SHEET_BAWAAN
    if (mode === 'simpan' && (!/^[0-9a-f]{64}$/.test(req.query.sidik ?? '') || !/^\d{1,5}(\.\d{1,5}){4}$/.test(req.query.harap ?? ''))) {
      throw new HttpError(400, 'invalid_input')
    }
    const up = await readSingleFile(req, { fieldName: 'file', maxBodyBytes: BODY_LIMITS.SUMDA_IMPOR, maxFileBytes: MAKS_BERKAS, maxFiles: 2 })
    if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
    if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
    if (!SAFE_NAME.test(up.file.filename.trim())) throw new HttpError(400, 'invalid_file_type')
    const buf = up.file.buffer
    const sidik = createHash('sha256').update(buf).digest('hex')
    if (mode === 'simpan' && sidik !== req.query.sidik) throw new HttpError(409, 'berkas_berubah')
    const hasil = urai(buf, sheet)

    if (mode === 'pratinjau') {
      const k = await klasifikasi(pool, hasil, golongan)
      const r = ringkasan(k, hasil.jumlahBaris)
      respond(res, 200, {
        sidik, harap: harapDari(r), golongan, sheet: hasil.sheet, sheets: hasil.sheets, kolom: hasil.kolom, ringkasan: r,
        galat: k.galat.slice(0, MAKS_GALAT), galatTerpotong: k.galat.length > MAKS_GALAT,
        peringatan: k.peringatan.slice(0, MAKS_PERINGATAN), peringatanTerpotong: k.peringatan.length > MAKS_PERINGATAN,
        perubahan: k.berubah.slice(0, MAKS_PERUBAHAN).map((b) => ({ baris: b.baris, nomorRangka: b.nomorRangka, kolom: b.fields })),
        masterBaru: { jenis: [...k.masterBaru.values()] }, // R5H57 K2 (≤ 100)
      })
      return
    }

    const out = await withTransaction(pool, async (c) => {
      await c.query("SET LOCAL statement_timeout = '10s'")
      await c.query("SELECT pg_advisory_xact_lock(hashtext('sdl_sumda_kendaraan_impor'))") // satu impor pada satu waktu
      const k = await klasifikasi(c, hasil, golongan, { lock: true })
      const r = ringkasan(k, hasil.jumlahBaris)
      if (harapDari(r) !== req.query.harap) throw new HttpError(409, 'pratinjau_kedaluwarsa')
      await simpan(c, k, golongan, req.actor)
      await c.query('INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
        [req.actor, `${SUBJEK}.impor`, SUBJEK, sidik, { baru: r.baru, berubah: r.berubah, sama: r.sama, galat: r.galat, peringatan: r.peringatan, golongan }])
      return { ...r, masterBaru: { jenis: k.masterBaru.size } } // R5H57 K2
    })
    respond(res, 200, out)
  }))
}
