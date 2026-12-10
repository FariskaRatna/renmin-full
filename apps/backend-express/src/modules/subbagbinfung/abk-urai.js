import { BacaError, bacaXlsx, daftarSheet } from '../../http/xlsx-baca.js'
import { cariJudul, normJudul } from '../subbagsumda/personel-normalisasi.js'
import { HttpError } from './umum.js'

/**
 * R5H48: pengurai Excel "Rekapitulasi SI ABK" (ekspor SI ABK Presisi). Fungsi MURNI — tanpa DB dan tanpa request —
 * diuji langsung oleh test/binfung-abk-urai.test.js. Tidak pernah menebak: nilai yang tidak bisa dibaca menjadi galat
 * (impor ditolak), ketidakcocokan hitungan menjadi peringatan (A6, K2). Rumus Excel tidak pernah dievaluasi; yang dibaca
 * hanya nilai cache-nya (xlsx-baca.js).
 *
 * Bentuk yang dikenali (sheet "Table 1" contoh DUMMY): judul di atas baris header; header NO · (nomor dalam kelompok,
 * tanpa judul) · TANGGAL · KESATUAN · JUMLAH BEBAN KERJA · JUMLAH WAKTU · JUMLAH PENGINPUTAN PERSONIL · DSP · PERSENTASE;
 * baris total "DENSUS 88 AT POLRI"; baris judul kelompok (satu teks, tanpa angka) lalu baris kesatuan.
 * Sheet dipilih berdasarkan header (A4): xlsx-baca hanya memilih menurut nama (T1), jadi tiap sheet dicoba bergiliran.
 */

export const AMBANG = 0.9
export const TOL_PERSEN = 0.005
export const TOL_DESIMAL = 0.01
export const MAKS_BERKAS = 5 << 20
export const MAKS_KESATUAN = 300
export const MAKS_BARIS_XLSX = 1000
export const MAKS_SHEET = 10
export const MAKS_KELOMPOK = 20
export const MAKS_DAFTAR = 200
/** Review W1: total inflate per permintaan impor (workbook + rels + sharedStrings + sheet yang dicoba). */
export const MAKS_INFLATE = 16 << 20

export const KOLOM_ABK = Object.freeze({
  NO: 'no', TANGGAL: 'tanggal', PERIODE: 'tanggal', KESATUAN: 'kesatuan', 'JUMLAH BEBAN KERJA': 'bebanKerja',
  'JUMLAH WAKTU': 'jumlahWaktu', 'JUMLAH PENGINPUTAN PERSONIL': 'jumlahInput', DSP: 'dsp', PERSENTASE: 'persentase',
})
const WAJIB = ['tanggal', 'kesatuan', 'bebanKerja', 'jumlahWaktu', 'jumlahInput', 'dsp', 'persentase']
const ANGKA = ['bebanKerja', 'jumlahWaktu', 'jumlahInput', 'dsp']
const BULAT = new Set(['jumlahInput', 'dsp'])
const TOTAL_RE = /^DENSUS\s*88(\s+AT\s+POLRI)?$/i
// eslint-disable-next-line no-control-regex
const KENDALI = /[\u0000-\u001F\u007F\p{Cf}]/gu
const spasi = (s) => String(s ?? '').replace(KENDALI, ' ').replace(/\s+/g, ' ').trim()
const kunciKesatuan = (s) => spasi(s).toLowerCase()

/* ------------------------------------------------------------------------------- buku */

/**
 * Pilih sheet dan baca barisnya. `sheet` (opsional) memaksa satu sheet. Mengembalikan {sheets, sheet, rows, judul}
 * dengan `judul` = hasil cariJudul. Galat baca -> HttpError 400 kode pembaca; terlalu banyak baris -> 413.
 */
export function bacaBukuAbk(buf, { sheet = '' } = {}) {
  // Review W1: satu anggaran inflate untuk SELURUH permintaan (bukan per sheet yang dicoba), target sheet ganda dibuang,
  // dan daftar sheet dibaca dari workbook.xml saja. Berkas SI ABK asli ± 20 KB; 16 MB jauh di atas kebutuhan.
  const budget = { sisa: MAKS_INFLATE }
  const salah = (e) => {
    if (e instanceof BacaError) {
      if (e.code === 'terlalu_banyak') throw new HttpError(413, 'terlalu_banyak')
      throw new HttpError(400, e.code === 'sheet_tidak_ditemukan' ? e.code : 'bukan_xlsx', e.code === 'sheet_tidak_ditemukan' ? { sheets: e.extra?.sheets ?? [] } : null)
    }
    throw e
  }
  let daftar
  try { daftar = daftarSheet(buf, { budget }) } catch (e) { salah(e) }
  // Review D1: nama sheet yang tidak mungkin dibuat Excel (kendali, > 31, kosong) -> 400, bukan 503 di INSERT.
  if (daftar.length === 0 || daftar.some((d) => !d.name.trim() || [...d.name].length > 31 || /[\u0000-\u001F\u007F]/.test(d.name))) {
    throw new HttpError(400, 'sheet_tidak_sah')
  }
  const sheets = daftar.map((d) => d.name)
  let coba
  if (sheet) {
    const d = daftar.find((x) => x.name.trim().toUpperCase() === sheet.trim().toUpperCase())
    if (!d) throw new HttpError(400, 'sheet_tidak_ditemukan', { sheets })
    coba = [d]
  } else {
    const lihat = new Set()
    coba = daftar.filter((d) => d.target && !lihat.has(d.target) && lihat.add(d.target)).slice(0, MAKS_SHEET)
  }
  for (const d of coba) {
    let x
    try { x = bacaXlsx(buf, { sheet: d.name, maxBaris: MAKS_BARIS_XLSX, budget }) } catch (e) { salah(e) }
    let judul
    try { judul = cariJudul(x.rows, { kolom: KOLOM_ABK, wajib: WAJIB, diabaikan: new Set() }) } catch (e) {
      if (e instanceof HttpError && e.code === 'kolom_wajib_hilang' && !sheet) continue
      throw e
    }
    return { sheets, sheet: x.sheet, rows: x.rows, judul }
  }
  throw new HttpError(400, 'kolom_wajib_hilang')
}

/* ------------------------------------------------------------------------------- angka */

/**
 * Sel angka -> {nilai: Number, teks: string kanonik untuk ::numeric} atau {galat: kode}. Sel angka Excel diterima apa
 * adanya (termasuk eksponen); teks hanya `123`, `123.45`, `123,45`; pola ribuan (1.234.567) ambigu -> galat.
 */
export function angkaDari(sel, { bulat = false, persen = false } = {}) {
  if (!sel || (sel.v === '' && !sel.galat)) return { galat: 'sel_kosong' }
  if (sel.galat) return { galat: 'sel_galat_excel' }
  let s = sel.v.trim()
  let bagi = 1
  if (sel.num) {
    if (!/^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(s)) return { galat: 'angka_tidak_sah' }
  } else {
    if (persen && s.endsWith('%')) { s = s.slice(0, -1).trim(); bagi = 100 }
    if (/^-?\d{1,3}([.,]\d{3}){2,}$/.test(s) || /^-?\d{1,3}\.\d{3}$/.test(s) && !persen && bulat) return { galat: 'angka_ambigu' }
    if (!/^-?\d+([.,]\d+)?$/.test(s)) return { galat: 'angka_tidak_sah' }
    s = s.replace(',', '.')
  }
  let n = Number(s)
  if (!Number.isFinite(n)) return { galat: 'angka_tidak_sah' }
  if (n < 0) return { galat: 'angka_negatif' }
  if (bagi !== 1) { n /= bagi; s = String(n) }
  if (bulat && !Number.isInteger(n)) return { galat: 'bukan_bulat' }
  if (bulat && n > 10000000) return { galat: 'angka_tidak_sah' }
  if (!bulat && n >= 1e16) return { galat: 'angka_tidak_sah' }
  return { nilai: n, teks: s }
}

/* ------------------------------------------------------------------------------- periode */

const akhirBulan = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const tgl = (y, m, d) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

/** `YYYY/M[/D] - YYYY/M[/D]` -> {teks, awal, akhir, tahun} atau null. */
export function periodeDari(teks) {
  const t = spasi(teks)
  const m = /^(\d{4})\/(\d{1,2})(?:\/(\d{1,2}))?\s*-\s*(\d{4})\/(\d{1,2})(?:\/(\d{1,2}))?$/.exec(t)
  if (!m) return null
  const [y1, m1, y2, m2] = [Number(m[1]), Number(m[2]), Number(m[4]), Number(m[5])]
  if (m1 < 1 || m1 > 12 || m2 < 1 || m2 > 12 || y1 < 2000 || y2 > 2100) return null
  const d1 = m[3] ? Number(m[3]) : 1
  const d2 = m[6] ? Number(m[6]) : akhirBulan(y2, m2)
  if (d1 < 1 || d1 > akhirBulan(y1, m1) || d2 < 1 || d2 > akhirBulan(y2, m2)) return null
  const awal = tgl(y1, m1, d1); const akhir = tgl(y2, m2, d2)
  if (awal > akhir) return null
  return { teks: t.replace(/\s*-\s*/, ' - '), awal, akhir, tahun: y2 }
}

/* ------------------------------------------------------------------------------- urai */

/**
 * Urai baris sheet terpilih. `rows` = Map(baris -> Map(kolom -> {v, num, galat})) (bentuk xlsx-baca), `judul` = hasil
 * cariJudul ({barisJudul, peta}). Mengembalikan {judul, periode, total, kelompok, baris, galat, peringatan}.
 */
export function uraiAbk(rows, judul) {
  const galat = []
  const peringatan = []
  const kolomDari = new Map([...judul.peta].map(([c, f]) => [f, c]))
  const kolomNo = kolomDari.get('no')
  const judulBaris = rows.get(judul.barisJudul) ?? new Map()
  // Kolom tanpa judul tepat di kanan NO = nomor dalam kelompok (opsional).
  const kolomNomor = kolomNo !== undefined && !judulBaris.has(kolomNo + 1) && !judul.peta.has(kolomNo + 1) ? kolomNo + 1 : undefined

  // Judul laporan: sel teks pertama di atas baris header.
  let teksJudul = ''
  for (const r of [...rows.keys()].filter((n) => n < judul.barisJudul).sort((a, b) => a - b)) {
    const sel = [...rows.get(r).values()].find((x) => !x.num && x.v)
    if (sel) { teksJudul = spasi(sel.v).slice(0, 200); break }
  }

  const kelompok = []
  const baris = []
  let total = null
  let kini = null
  const periodeTeks = new Map()

  const ambilAngka = (sel, r, f) => {
    const h = angkaDari(sel, { bulat: BULAT.has(f) })
    if (h.galat) galat.push({ baris: r, kolom: f, kode: h.galat, ...(sel?.v ? { nilai: sel.v.slice(0, 50) } : {}) })
    return h
  }

  for (const r of [...rows.keys()].filter((n) => n > judul.barisJudul).sort((a, b) => a - b)) {
    const sel = rows.get(r)
    const isi = [...sel.values()]
    const kesatuanSel = sel.get(kolomDari.get('kesatuan'))
    const kesatuan = spasi(kesatuanSel?.v)
    const adaAngka = isi.some((x) => x.num && x.v !== '')
    const teks = isi.filter((x) => !x.num && x.v !== '')

    if (!kesatuan) {
      // Judul kelompok: tanpa angka, tepat satu teks.
      if (!adaAngka && teks.length === 1) {
        const nama = spasi(teks[0].v)
        if (/^[=+@]/.test(nama)) { galat.push({ baris: r, kolom: 'kelompok', kode: 'teks_tidak_sah' }); continue }
        if ([...nama].length > 100) { galat.push({ baris: r, kolom: 'kelompok', kode: 'teks_terlalu_panjang' }); continue }
        kini = { urut: kelompok.length + 1, nama, baris: r, jumlah: 0 }
        kelompok.push(kini)
      }
      continue
    }
    if (/^[=+@]/.test(kesatuan)) { galat.push({ baris: r, kolom: 'kesatuan', kode: 'teks_tidak_sah' }); continue }
    if ([...kesatuan].length > 150) { galat.push({ baris: r, kolom: 'kesatuan', kode: 'teks_terlalu_panjang' }); continue }

    const nilai = {}
    let rusak = false
    for (const f of ANGKA) {
      const h = ambilAngka(sel.get(kolomDari.get(f)), r, f)
      if (h.galat) rusak = true
      else nilai[f] = h
    }
    // Persentase: #DIV/0! atau kosong pada DSP 0 diterima (K6).
    const pSel = sel.get(kolomDari.get('persentase'))
    let persen = null
    const dspNol = nilai.dsp && nilai.dsp.nilai === 0
    if (dspNol) {
      persen = null
    } else if (!pSel || (pSel.v === '' && !pSel.galat)) {
      persen = 'kosong'
    } else {
      const h = angkaDari(pSel, { persen: true })
      if (h.galat) { galat.push({ baris: r, kolom: 'persentase', kode: h.galat, ...(pSel.v ? { nilai: pSel.v.slice(0, 50) } : {}) }); rusak = true } else persen = h
    }
    const tSel = sel.get(kolomDari.get('tanggal'))
    if (tSel?.v) periodeTeks.set(r, spasi(tSel.v))

    const item = { barisExcel: r, kesatuan, rusak, nilai, persen, dspNol }
    if (TOTAL_RE.test(kesatuan)) {
      if (total) galat.push({ baris: r, kolom: 'kesatuan', kode: 'total_ganda' })
      else total = item
      continue
    }
    if (!kini) {
      kini = { urut: 0, nama: '', baris: r, jumlah: 0 }
      kelompok.push(kini)
      peringatan.push({ baris: r, kode: 'tanpa_kelompok' })
    }
    kini.jumlah++
    const noSel = kolomNomor !== undefined ? sel.get(kolomNomor) : undefined
    const nomor = noSel && /^\d{1,3}$/.test(noSel.v) && Number(noSel.v) >= 1 ? Number(noSel.v) : null
    baris.push({ ...item, kelompok: kini.nama, kelompokUrut: kini.urut, nomor })
    if (baris.length > MAKS_KESATUAN) throw new HttpError(413, 'terlalu_banyak')
  }

  // Kelompok tanpa baris (mis. teks kaki) dibuang (K13).
  const kelompokIsi = kelompok.filter((k) => {
    if (k.jumlah > 0) return true
    peringatan.push({ baris: k.baris, kode: 'kelompok_kosong', kelompok: k.nama })
    return false
  })
  if (kelompokIsi.length > MAKS_KELOMPOK) galat.push({ kode: 'terlalu_banyak_kelompok' })
  if (baris.length === 0) galat.push({ kode: 'tidak_ada_baris' })
  if (!total) galat.push({ kode: 'total_tidak_ada' })

  // Kesatuan ganda (huruf besar/spasi diabaikan).
  const lihat = new Map()
  for (const b of baris) {
    const k = kunciKesatuan(b.kesatuan)
    if (lihat.has(k)) galat.push({ baris: b.barisExcel, kolom: 'kesatuan', kode: 'kesatuan_ganda', nilai: b.kesatuan.slice(0, 50), barisPertama: lihat.get(k) })
    else lihat.set(k, b.barisExcel)
  }

  // Periode: satu nilai untuk seluruh baris (A5).
  const ragam = [...new Set(periodeTeks.values())]
  let periode = null
  if (ragam.length === 0) galat.push({ kode: 'periode_kosong' })
  else if (ragam.length > 1) {
    for (const [r, t] of periodeTeks) if (t !== ragam[0]) { galat.push({ baris: r, kolom: 'tanggal', kode: 'periode_berbeda', nilai: t.slice(0, 50) }); break }
  } else {
    periode = periodeDari(ragam[0])
    if (!periode) galat.push({ kolom: 'tanggal', kode: 'periode_tidak_sah', nilai: ragam[0].slice(0, 50) })
    else {
      if (periode.awal.slice(0, 4) !== periode.akhir.slice(0, 4)) peringatan.push({ kode: 'periode_lintas_tahun' })
      const th = /\b(20\d{2})\b/.exec(teksJudul)
      if (th && Number(th[1]) !== periode.tahun) peringatan.push({ kode: 'tahun_judul_berbeda', judul: Number(th[1]), periode: periode.tahun })
    }
  }

  // Persentase: skala 0–100 tidak ditebak (K3); kosong dihitung; cocokkan dengan input ÷ DSP (K2).
  const hitung = (x) => (x.nilai.dsp && x.nilai.dsp.nilai > 0 && x.nilai.jumlahInput ? x.nilai.jumlahInput.nilai / x.nilai.dsp.nilai : null)
  const sah = [...baris, ...(total ? [total] : [])].filter((x) => !x.rusak)
  // Diperiksa atas baris kesatuan saja (baris total bisa ditulis dengan skala lain).
  const berpersen = sah.filter((x) => x !== total && x.persen && x.persen !== 'kosong' && hitung(x) !== null)
  if (berpersen.length > 0 && berpersen.every((x) => Math.abs(x.persen.nilai - 100 * hitung(x)) <= 0.5 && Math.abs(x.persen.nilai - hitung(x)) > TOL_PERSEN)) {
    galat.push({ kolom: 'persentase', kode: 'skala_persentase' })
  }
  for (const x of sah) {
    const h = hitung(x)
    if (x.dspNol) { x.persentase = null; x.persentaseHitung = null; peringatan.push({ baris: x.barisExcel, kode: 'dsp_nol', kesatuan: x.kesatuan }); continue }
    x.persentaseHitung = h
    if (x.persen === 'kosong') {
      x.persentase = h
      x.persenTeks = h === null ? null : String(h)
      peringatan.push({ baris: x.barisExcel, kode: 'persentase_kosong', kesatuan: x.kesatuan })
      continue
    }
    x.persentase = x.persen.nilai
    x.persenTeks = x.persen.teks
    if (x.persentase > 100) { galat.push({ baris: x.barisExcel, kolom: 'persentase', kode: 'angka_tidak_sah' }); x.rusak = true; continue }
    if (h !== null && Math.abs(x.persentase - h) > TOL_PERSEN) {
      peringatan.push({ baris: x.barisExcel, kode: 'persentase_tidak_cocok', kesatuan: x.kesatuan, persentase: x.persentase, hitung: Number(h.toFixed(6)) })
    }
  }

  const keluar = (x) => ({
    barisExcel: x.barisExcel, kesatuan: x.kesatuan,
    bebanKerja: x.nilai.bebanKerja?.nilai ?? null, jumlahWaktu: x.nilai.jumlahWaktu?.nilai ?? null,
    jumlahInput: x.nilai.jumlahInput?.nilai ?? null, dsp: x.nilai.dsp?.nilai ?? null,
    persentase: x.persentase ?? null, persentaseHitung: x.persentaseHitung ?? null,
    teks: x.rusak ? null : {
      bebanKerja: x.nilai.bebanKerja.teks, jumlahWaktu: x.nilai.jumlahWaktu.teks, jumlahInput: x.nilai.jumlahInput.teks,
      dsp: x.nilai.dsp.teks, persentase: x.persenTeks ?? null,
    },
  })
  const barisOut = baris.map((b, i) => ({ urut: i + 1, kelompok: b.kelompok, kelompokUrut: b.kelompokUrut, nomor: b.nomor, ...keluar(b) }))
  const totalOut = total ? keluar(total) : null

  // Total vs jumlah baris (K2): kolom bulat persis, desimal ±0,01, persentase ±0,005.
  if (totalOut && !total.rusak && barisOut.every((b) => b.teks)) {
    const j = subtotal(barisOut)
    for (const [f, tol] of [['bebanKerja', TOL_DESIMAL], ['jumlahWaktu', TOL_DESIMAL], ['jumlahInput', 0], ['dsp', 0]]) {
      if (Math.abs(totalOut[f] - j[f]) > tol + 1e-9) peringatan.push({ kode: 'total_tidak_cocok', kolom: f, total: totalOut[f], jumlah: Number(j[f].toFixed(4)) })
    }
    if (totalOut.persentase !== null && j.persentase !== null && Math.abs(totalOut.persentase - j.persentase) > TOL_PERSEN) {
      peringatan.push({ kode: 'total_tidak_cocok', kolom: 'persentase', total: totalOut.persentase, jumlah: Number(j.persentase.toFixed(6)) })
    }
  }

  return {
    judul: teksJudul, periode, total: totalOut,
    kelompok: kelompokIsi.map((k, i) => {
      const isi = barisOut.filter((b) => b.kelompokUrut === k.urut)
      for (const b of isi) b.kelompokUrut = k.urut === 0 ? 0 : i + 1
      return { urut: k.urut === 0 ? 0 : i + 1, nama: k.nama, jumlah: isi.length, subtotal: isi.every((b) => b.teks) ? subtotal(isi) : null }
    }),
    baris: barisOut, galat, peringatan,
  }
}

/** Jumlah per kolom; persentase = Σinput ÷ Σdsp (null bila Σdsp = 0). */
export function subtotal(baris) {
  const j = { bebanKerja: 0, jumlahWaktu: 0, jumlahInput: 0, dsp: 0 }
  for (const b of baris) for (const f of Object.keys(j)) j[f] += Number(b[f] ?? 0)
  j.bebanKerja = Number(j.bebanKerja.toFixed(4)); j.jumlahWaktu = Number(j.jumlahWaktu.toFixed(4))
  return { ...j, persentase: j.dsp > 0 ? j.jumlahInput / j.dsp : null }
}

/** A7: kesatuan dengan persentase < ambang (DSP 0/null dikecualikan), terendah dulu lalu nama. */
export function daftarKurang90(baris, ambang = AMBANG) {
  return baris.filter((b) => b.persentase !== null && b.persentase !== undefined && Number(b.persentase) < ambang)
    .map((b) => ({ kesatuan: b.kesatuan, kelompok: b.kelompok, persentase: Number(b.persentase), jumlahInput: b.jumlahInput, dsp: b.dsp }))
    .sort((a, b) => a.persentase - b.persentase || a.kesatuan.localeCompare(b.kesatuan, 'id'))
}

/** Satu pintu: buku -> hasil urai + metadata sheet. */
export function uraiBukuAbk(buf, opsi = {}) {
  const b = bacaBukuAbk(buf, opsi)
  return { sheet: b.sheet, sheets: b.sheets, ...uraiAbk(b.rows, b.judul) }
}

export { normJudul }
