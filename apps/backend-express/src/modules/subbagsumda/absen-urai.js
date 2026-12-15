import { BacaError, anggaranBaru, bacaXlsxBanyak } from '../../http/xlsx-baca.js'
import { MAKS_KM_BARIS, MAKS_SPRIN_BERKAS, judulSprin, kelompokSprin, sheetKeluarMasuk, sprinBaris, uraiKeluarMasuk } from './absen-tahap3.js'
import { GalatBaris, cariJudul, nomorSel } from './personel-normalisasi.js'
import { namaRapat } from './personel-opsi.js'
import { HttpError, teks } from './umum.js'

/**
 * R5H52 K5–K9: pengurai berkas Excel nominatif Absen. MURNI (tanpa DB) — diuji langsung (test/sumda-absen-urai.test.js).
 * Dokumen: docs/R5H52-SUMDA-ABSEN.md § 1.3 (R2, R3, R9, R10, R11, R16).
 *
 * Masukan: format berkas "DESEMBER" (satu sheet per bagian, 11 kolom) atau sheet `Gabungan`. Keluaran: formasi menurut
 * berkas (bagian → jabatan → DSP), baris personel (nomor + STATUS + JABATAN LAMA), galat, dan peringatan.
 * Tidak ada yang ditulis ke Master selain dua kolom Absen; bagian/jabatan/nivelering berkas hanya dibandingkan (K2).
 */

export const MAKS_BERKAS = 10 << 20
export const MAKS_SHEET = 100
export const MAKS_BARIS_TOTAL = 10000
export const MAKS_KOLOM_JUDUL = 64
export const MAKS_BAGIAN = 200
export const MAKS_FORMASI = 5000
export const MAKS_DSP = 999
/** Review R5H52 D1: batas TOTAL tersimpan (layar + impor): jumlah slot (Σ DSP) seluruh formasi. Contoh DESEMBER = 4.394. */
export const MAKS_SLOT = 20000
export const GABUNGAN = 'Gabungan'
export const NAMA_CADANGAN = Object.freeze(['gabungan', 'history'])

/** Judul (ternormal oleh normJudul) → isian. */
export const KOLOM_ABSEN_XLSX = Object.freeze({
  NAMA: 'nama', PANGKAT: 'pangkat', NRP: 'nomor', 'NRP/NIP': 'nomor', NIP: 'nomor',
  JABATAN: 'jabatan', NIVELERING: 'nivelering', BAGIAN: 'bagian',
  'TANDA POLWAN/PNS WANITA': 'tanda', TANDA: 'tanda', STATUS: 'statusPenugasan',
  'URUTAN PANGKAT': 'urutanPangkat', 'URUTAN BAGIAN': 'urutanBagian', 'JABATAN LAMA': 'jabatanLama', KEADAAN: 'keadaan',
})
const WAJIB = ['nama', 'nomor', 'jabatan', 'bagian', 'urutanPangkat', 'urutanBagian']
/** Kolom yang menandai baris "berisi" (urutan, tanda, keadaan sengaja tidak — bisa berupa rumus yang diseret ke bawah). */
const KOLOM_ISI = ['nama', 'nomor', 'jabatan', 'bagian', 'nivelering', 'pangkat', 'statusPenugasan', 'jabatanLama']

/** KEADAAN (kolom ke-12 unduhan, R3). Baris LEBIH/DI LUAR FORMASI tidak menambah DSP. */
export const KEADAAN_XLSX = Object.freeze({ terisi: 'TERISI', lowong: 'LOWONG', lebih: 'LEBIH', luar: 'DI LUAR FORMASI' })
const KEADAAN_DARI = new Map(Object.entries(KEADAAN_XLSX).map(([k, v]) => [v, k]))

export const BATAS = Object.freeze({ bagian: 200, jabatan: 200, nivelering: 100, statusPenugasan: 30, jabatanLama: 200 })

/** Kunci cocok nama (sama dengan kunciNamaSql di sisi SQL untuk teks wajar): rapat + huruf kecil. */
export const kunciNama = (s) => namaRapat(String(s ?? '').replace(/ /g, ' ')).toLowerCase()

/** Sheet yang tidak pernah dibaca sebagai nominatif (rekap, keluar-masuk). R5H55 (T15): nama KM dikenali longgar. */
export const sheetRekap = (nama) => /^REKAP/i.test(nama.trim()) || sheetKeluarMasuk(nama)

/** Nama sheet sah untuk nama singkat (sama dengan CHECK 102 + batas Excel). */
export function namaSheetSah(s) {
  return typeof s === 'string' && s.length >= 1 && [...s].length <= 31 && s === s.trim() && !/[[\]:*?/\\]/.test(s)
    && !s.startsWith("'") && !s.endsWith("'") && !NAMA_CADANGAN.includes(s.toLowerCase())
}

/** Nama sheet bawaan dari nama bagian (dipakai unduhan; impor tidak menjadikannya nama singkat). */
export function namaSheetDari(nama) {
  let s = [...String(nama).replace(/[[\]:*?/\\]/g, ' ')].slice(0, 31).join('').trim().replace(/^'+|'+$/g, '').trim()
  if (s === '' || NAMA_CADANGAN.includes(s.toLowerCase())) s = `${s || 'Bagian'} (1)`.slice(0, 31)
  return s
}

/** Teks sel → string rapat, atau `null` bila tidak sah (kendali/Cf/bidi), atau `false` bila terlalu panjang. */
export function teksSel(v, maks) {
  const mentah = String(v ?? '')
  // Review R5H52 W2: sel raksasa ditolak SEBELUM dibersihkan (dulu 100 ribu karakter × 5 kolom × 10.000 baris diproses penuh).
  // Kelonggaran 4× untuk spasi/baris baru yang nanti dirapatkan; tetap linear dan kecil.
  if (mentah.length > maks * 4) return false
  const s = mentah.replace(/[\r\n\t]+/g, ' ')
  let t
  try { t = namaRapat(teks(s, 0, 100000)) } catch { return null }
  return [...t].length > maks ? false : t
}

const kosong = (s) => s === '' || s === '-' || s === '–'

/** Satu angka bulat 0–9999 dari sel URUTAN BAGIAN; null = tanpa nomor; undefined = tidak sah. */
function urutanSel(sel) {
  if (!sel || kosong(sel.v)) return null
  const n = Number(sel.v)
  if (!Number.isInteger(n) || n < 0 || n > 9999) return undefined
  return n === 0 ? null : n
}

/**
 * Pilih sheet nominatif. `sheet` (kueri) memaksa satu sheet. Tanpa itu: semua sheet kecuali rekap/keluar-masuk;
 * yang judulnya tidak lolos dilaporkan sebagai diabaikan. `Gabungan` + sheet lain → Gabungan diabaikan (R11).
 */
export function uraiBerkas(buf, { sheet = '' } = {}) {
  const diminta = sheet.trim().toUpperCase()
  const budget = anggaranBaru()
  const baca = (opsi) => {
    try {
      return bacaXlsxBanyak(buf, { ...opsi, budget })
    } catch (e) {
      if (e instanceof BacaError) {
        if (e.code === 'terlalu_banyak') throw new HttpError(413, 'terlalu_banyak')
        throw new HttpError(400, e.code, e.extra)
      }
      throw new HttpError(400, 'bukan_xlsx')
    }
  }
  const x = baca({ pilih: (nama) => (diminta ? nama.trim().toUpperCase() === diminta : !sheetRekap(nama)), maxSheet: MAKS_SHEET, maxBarisTotal: MAKS_BARIS_TOTAL })
  if (diminta && x.dibaca.length === 0) throw new HttpError(400, 'sheet_tidak_ditemukan', { sheets: x.sheets.slice(0, MAKS_SHEET) })
  const hasil = uraiSheet(x, { paksa: diminta !== '' })
  // R5H55 R12 (T16): sheet KELUAR-MASUK kumulatif dibaca lewat panggilan KEDUA dengan batas barisnya sendiri (anggaran inflate tetap
  // satu), sehingga batas 10.000 baris nominatif tidak tergerus. Dengan `sheet=` (satu sheet nominatif) tahap 3 tidak dibaca.
  let km = { sheets: [], kejadian: [], peringatan: [], hitung: { baris: 0, dilewati: 0, gandaDiBerkas: 0 } }
  if (!diminta && x.sheets.some(sheetKeluarMasuk)) {
    km = uraiKeluarMasuk(baca({ pilih: sheetKeluarMasuk, maxSheet: 5, maxBarisTotal: MAKS_KM_BARIS }))
  }
  return { ...hasil, sheets: { ...hasil.sheets, keluarMasuk: km.sheets[0] ?? null }, keluarMasuk: km }
}

/** Inti pengurai atas hasil bacaXlsxBanyak (dipisah supaya bisa diuji dengan rows buatan). */
export function uraiSheet(x, { paksa = false } = {}) {
  const galat = []
  const peringatan = []
  const diabaikan = [...x.sheets.filter((s) => !x.dibaca.some((d) => d.sheet === s) && !x.ditolak.includes(s)), ...x.ditolak]
  const kolomDikenali = new Set()
  const kolomDiabaikan = new Set()
  let nominatif = []
  for (const d of x.dibaca) {
    let j
    try {
      j = cariJudul(d.rows, { kolom: KOLOM_ABSEN_XLSX, wajib: WAJIB, diabaikan: new Set() })
    } catch (e) {
      if (e instanceof HttpError && e.code === 'kolom_wajib_hilang') {
        if (paksa) throw e
        diabaikan.push(d.sheet)
        continue
      }
      throw e
    }
    if (d.rows.get(j.barisJudul).size > MAKS_KOLOM_JUDUL) throw new HttpError(400, 'kolom_terlalu_banyak')
    // R5H55 (K3, T7): kolom Sprin (`NO SURAT yyyy`, `TMT MULAI yyyy`, `TMT BERAKHIR yyyy`) kini dikenali.
    const sprin = kelompokSprin(d.rows.get(j.barisJudul))
    j.dikenali.forEach((k) => kolomDikenali.add(k))
    j.diabaikan.forEach((k) => (judulSprin(k) ? kolomDikenali : kolomDiabaikan).add(k))
    nominatif.push({ ...d, judul: j, sprin })
  }
  if (nominatif.length === 0) throw new HttpError(400, 'sheet_nominatif_tidak_ada')
  const adaGabungan = nominatif.some((d) => d.sheet.trim().toLowerCase() === GABUNGAN.toLowerCase())
  if (!paksa && adaGabungan && nominatif.length > 1) {
    nominatif = nominatif.filter((d) => d.sheet.trim().toLowerCase() !== GABUNGAN.toLowerCase())
    diabaikan.push(GABUNGAN)
    peringatan.push({ kode: 'gabungan_diabaikan' })
  }

  /** bagian: Map(kunci → {nama, namaSingkat, urutan, urutanBeda, jabatan: Map(kunci → {...}), sheet:Set}) */
  const bagian = new Map()
  const orang = []
  const sprin = []
  const hitung = { baris: 0, slot: 0, terisi: 0, lowong: 0 }

  for (const d of nominatif) {
    const gabungan = d.sheet.trim().toLowerCase() === GABUNGAN.toLowerCase()
    const kol = new Map([...d.judul.peta.entries()].map(([c, f]) => [f, c]))
    const ambil = (sel, f) => (kol.has(f) ? sel.get(kol.get(f)) : undefined)
    const isiCols = KOLOM_ISI.filter((f) => kol.has(f)).map((f) => kol.get(f))
    const baris = []
    for (const r of [...d.rows.keys()].filter((n) => n > d.judul.barisJudul).sort((a, b) => a - b)) {
      const sel = d.rows.get(r)
      if (!isiCols.some((c) => sel.has(c) && !kosong(sel.get(c).v))) continue
      hitung.baris++
      const g = (kode, kolom) => galat.push({ sheet: d.sheet, baris: r, kode, kolom })
      const w = (kode, kolom, extra = {}) => peringatan.push({ sheet: d.sheet, baris: r, kode, kolom, ...extra })
      const kSel = String(ambil(sel, 'keadaan')?.v ?? '')
      const kRaw = kSel.length > 40 ? '?' : kSel.trim().toUpperCase() // W2: tidak meng-uppercase sel raksasa
      let keadaan = KEADAAN_DARI.get(kRaw) ?? ''
      if (kRaw !== '' && !keadaan) { w('keadaan_tidak_dikenal', 'KEADAAN'); keadaan = '' }
      const luar = keadaan === 'luar'
      const lebih = keadaan === 'lebih'
      const t = (f, kolom) => {
        const v = teksSel(ambil(sel, f)?.v, BATAS[f])
        if (v === null) { g('teks_tidak_sah', kolom); return undefined }
        if (v === false) { g('teks_terlalu_panjang', kolom); return undefined }
        return kosong(v) ? '' : v
      }
      const b = t('bagian', 'BAGIAN')
      const jab = t('jabatan', 'JABATAN')
      const niv = t('nivelering', 'NIVELERING')
      if (b === undefined || jab === undefined || niv === undefined) continue
      if (!luar && jab === '') { g('jabatan_kosong', 'JABATAN'); continue }
      if (b !== '' && [...b].length < 2) { g('bagian_tidak_sah', 'BAGIAN'); continue }
      const u = urutanSel(ambil(sel, 'urutanBagian'))
      if (u === undefined) w('urutan_bagian_tidak_sah', 'URUTAN BAGIAN')
      // Nomor + dua isian Master.
      let nomor = null
      let nomorSah = true
      try { nomor = nomorSel(ambil(sel, 'nomor'), 'nomor_tidak_sah', 'NRP') } catch (e) {
        if (!(e instanceof GalatBaris)) throw e
        nomor = String(ambil(sel, 'nomor')?.v ?? '').slice(0, 64) // W2: nomor tidak sah tidak dibawa utuh ke respons
        nomorSah = false
        w('nomor_tidak_sah', 'NRP')
      }
      const namaAda = !kosong(String(ambil(sel, 'nama')?.v ?? ''))
      if (!nomor && namaAda) w('nomor_kosong', 'NRP')
      const isian = {}
      let isianSah = true
      for (const [f, kolom] of [['statusPenugasan', 'STATUS'], ['jabatanLama', 'JABATAN LAMA']]) {
        if (!kol.has(f)) continue
        const v = teksSel(ambil(sel, f)?.v, BATAS[f])
        if (v === null || v === false) { isianSah = false; w('isian_master_tidak_sah', kolom) } else if (!kosong(v)) isian[f] = v
      }
      // R5H55: Sprin baris ini (hanya sheet berkolom Sprin). Peringatannya dicatat di sini; pencocokan personel di klasifikasi.
      if (d.sprin.length) {
        const s = sprinBaris(sel, d.sprin, x.date1904)
        for (const kode of s.peringatan) w(kode, 'NO SURAT')
        if (s.sprin.length) {
          if (!nomor || !nomorSah) w('sprin_nomor_tidak_dikenal', 'NRP')
          else for (const sp of s.sprin) sprin.push({ ...sp, sheet: d.sheet, baris: r, nomorPersonel: nomor, kunciNomor: nomor.trim().toLowerCase() }) // sp.nomor = nomor Sprin
          if (sprin.length > MAKS_SPRIN_BERKAS) throw new HttpError(413, 'terlalu_banyak')
        }
      }
      baris.push({ r, b, jab, niv, u, luar, lebih, nomor: nomor || null, nomorSah, isian: isianSah ? isian : null })
    }

    // R10: BAGIAN kosong di baris formasi diisi — satu nilai di sheet (bukan Gabungan), atau tetangga atas = bawah.
    const sumber = baris.filter((x) => !x.luar)
    const nilaiSheet = new Set(sumber.filter((x) => x.b !== '').map((x) => kunciNama(x.b)))
    sumber.forEach((x, i) => {
      if (x.b !== '') return
      let isi = null
      if (!gabungan && nilaiSheet.size === 1) isi = sumber.find((y) => y.b !== '').b
      else {
        const atas = sumber.slice(0, i).reverse().find((y) => y.b !== '')
        const bawah = sumber.slice(i + 1).find((y) => y.b !== '')
        if (atas && bawah && kunciNama(atas.b) === kunciNama(bawah.b)) isi = atas.b
      }
      if (isi === null) { galat.push({ sheet: d.sheet, baris: x.r, kode: 'bagian_kosong', kolom: 'BAGIAN' }); x.gagal = true; return }
      x.b = isi
      peringatan.push({ sheet: d.sheet, baris: x.r, kode: 'bagian_diisi', kolom: 'BAGIAN' })
    })

    const bagianSheet = new Set()
    for (const x of baris) {
      if (x.gagal) continue
      if (!x.luar) {
        const kb = kunciNama(x.b)
        bagianSheet.add(kb)
        if (!bagian.has(kb)) {
          if (bagian.size >= MAKS_BAGIAN) throw new HttpError(413, 'terlalu_banyak')
          bagian.set(kb, { kunci: kb, nama: x.b, namaSingkat: null, urutan: null, jabatan: new Map(), sheets: new Set() })
        }
        const bg = bagian.get(kb)
        bg.sheets.add(d.sheet)
        if (x.u) {
          if (bg.urutan === null) bg.urutan = x.u
          else if (bg.urutan !== x.u && !bg.urutanBeda) { bg.urutanBeda = true; peringatan.push({ sheet: d.sheet, baris: x.r, kode: 'urutan_bagian_beda', kolom: 'URUTAN BAGIAN' }) }
        }
        const kj = kunciNama(x.jab)
        if (!bg.jabatan.has(kj)) {
          bg.formasiKe = (bg.formasiKe ?? 0) + 1
          if ([...bagian.values()].reduce((n, v) => n + v.jabatan.size, 0) >= MAKS_FORMASI) throw new HttpError(413, 'terlalu_banyak')
          bg.jabatan.set(kj, { kunci: kj, jabatan: x.jab, nivelering: '', dsp: 0, ke: bg.formasiKe })
        }
        const fj = bg.jabatan.get(kj)
        if (x.niv !== '') {
          if (fj.nivelering === '') fj.nivelering = x.niv
          else if (kunciNama(fj.nivelering) !== kunciNama(x.niv) && !fj.nivBeda) { fj.nivBeda = true; peringatan.push({ sheet: d.sheet, baris: x.r, kode: 'nivelering_beda', kolom: 'NIVELERING' }) }
        }
        if (!x.lebih) {
          fj.dsp++
          hitung.slot++
          if (x.nomor) hitung.terisi++
          else hitung.lowong++
          if (fj.dsp === MAKS_DSP + 1) galat.push({ sheet: d.sheet, baris: x.r, kode: 'dsp_terlalu_besar', kolom: 'JABATAN' })
        }
      }
      if (x.nomor && x.nomorSah) {
        orang.push({ sheet: d.sheet, baris: x.r, nomor: x.nomor, kunci: x.nomor.trim().toLowerCase(), isian: x.isian, bagian: x.b, jabatan: x.jab, nivelering: x.niv })
      }
    }
    // Nama singkat = nama sheet, hanya bila sheet (bukan Gabungan) memuat tepat satu bagian dan namanya bukan turunan nama bagian.
    if (!gabungan && bagianSheet.size === 1) {
      const bg = bagian.get([...bagianSheet][0])
      const nm = d.sheet.trim()
      if (bg.namaSingkat === null && namaSheetSah(nm) && nm.toLowerCase() !== namaSheetDari(bg.nama).toLowerCase()) bg.namaSingkat = nm
    }
  }

  return {
    sheets: { dibaca: nominatif.map((d) => d.sheet), diabaikan },
    kolom: { dikenali: [...kolomDikenali], diabaikan: [...kolomDiabaikan] },
    bagian: [...bagian.values()].map((b) => ({ ...b, jabatan: [...b.jabatan.values()], sheets: [...b.sheets] })),
    orang, sprin, galat, peringatan, hitung,
  }
}
