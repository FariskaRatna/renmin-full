import { createHash } from 'node:crypto'

import { GalatBaris, cariJudul, nomorSel, normJudul, tanggalSel } from './personel-normalisasi.js'
import { HttpError } from './umum.js'
import { kunciNama, teksSel } from './absen-urai.js'

/**
 * R5H55: Absen tahap 3 — bagian MURNI (tanpa DB) untuk register Keluar-Masuk (K1, K2) dan riwayat Sprin Luar Struktur (K3).
 * Diuji langsung (test/sumda-absen-tahap3.test.js). Dokumen: docs/R5H55-SUMDA-ABSEN-KELUAR-MASUK.md § Rencana Implementasi.
 *
 * Masalah data dari berkas TIDAK PERNAH menjadi galat (R5H54 K1: impor bulanan tidak boleh terblokir): baris bermasalah
 * dilewati dengan peringatan. Kunci kejadian/Sprin = sidik isi asal (R1, R19), dihitung sekali saat dibuat.
 */

/** Jenis kejadian (= CHECK migrasi 104, dijaga test/migrations.test.js). */
export const JENIS_KM = Object.freeze(['MASUK', 'KELUAR', 'PENSIUN', 'MENINGGAL', 'PTDH'])
/** R5: ambang "segera berakhir" (hari), tetap. */
export const AMBANG_SPRIN_HARI = 60
/** R11: batas. Baris sheet KM termasuk baris judul (dibaca bacaXlsxBanyak). */
export const MAKS_KM_BARIS = 5001
export const MAKS_SPRIN_BERKAS = 5000
export const MAKS_SPRIN_PERSONEL = 50
export const MAKS_KM_ARSIP = 5000
export const MAKS_KM_UNDUH = 5000
export const MAKS_KELOMPOK_SPRIN = 10
export const BATAS_KM = Object.freeze({ nama: 200, pangkat: 60, nomor: 64, jabatan: 200, keterangan: 1000, noTr: 100 })
export const BATAS_SPRIN = Object.freeze({ nomor: 100, instansi: 100 })

/** Nama sheet Keluar-Masuk (T15): `KELUAR-MASUK`, `KELUAR MASUK`, `KELUARMASUK`, tanpa peka huruf. */
export const sheetKeluarMasuk = (nama) => /^KELUAR\s*-?\s*MASUK$/i.test(String(nama).trim())

const sidik = (bagian) => createHash('sha256').update(bagian.join('\u0000')).digest('hex')

/**
 * R1: satu kejadian = jenis + TMT + nomor + no. TR (dinormalkan); nomor kosong → nama + pangkat. Jabatan dan keterangan TIDAK
 * masuk kunci (koreksi teks di sheet kumulatif bukan kejadian baru).
 */
export function kunciKejadian({ jenis, tmt, nomor = '', noTr = '', nama = '', pangkat = '' }) {
  const orang = nomor ? `n:${kunciNama(nomor)}` : `a:${kunciNama(nama)}|${kunciNama(pangkat)}`
  return sidik(['km1', jenis, tmt, orang, kunciNama(noTr)])
}

/** Sprin: personel + nomor Sprin; tanpa nomor → personel + TMT mulai. Nomor Sprin yang sama berlaku untuk banyak personel. */
export function kunciSprin({ personelId, nomor = '', tmtMulai = null }) {
  return sidik(['sp1', String(personelId).toLowerCase(), nomor ? `n:${kunciNama(nomor)}` : `m:${tmtMulai ?? ''}`])
}

/**
 * R9: instansi penugasan dari jabatan Master: `… (PENUGASAN PD BNPT)` → `BNPT`, `PADA SKK MIGAS` → `SKK MIGAS`.
 * Berbatas kata (`SPDAM` tidak cocok); tanpa pola → ''.
 */
export function instansiDariJabatan(jabatan) {
  const t = kunciNama(jabatan).toUpperCase()
  const m = /(?:^|[\s(])(?:PENUGASAN\s+)?(?:PD|PADA)\.?\s+([^()]+?)\s*(?:\)|$)/.exec(t)
  if (!m) return ''
  return [...m[1].trim()].slice(0, BATAS_SPRIN.instansi).join('')
}

const hari = (s) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))) / 86400000

/**
 * Status Sprin (padanan uji untuk STATUS_SPRIN_SQL di absen-sprin.js): `periksa` (berakhir < mulai), `belum_mulai`,
 * `berlaku` (berakhir kosong atau > ambang), `segera_berakhir` (0–60 hari lagi), `berakhir` (sebelum hari ini).
 */
export function statusSprin({ tmtMulai = null, tmtBerakhir = null }, hariIni) {
  if (tmtMulai && tmtBerakhir && tmtBerakhir < tmtMulai) return 'periksa'
  if (tmtMulai && tmtMulai > hariIni) return 'belum_mulai'
  if (!tmtBerakhir) return 'berlaku'
  if (tmtBerakhir < hariIni) return 'berakhir'
  return hari(tmtBerakhir) - hari(hariIni) <= AMBANG_SPRIN_HARI ? 'segera_berakhir' : 'berlaku'
}
export const STATUS_SPRIN = Object.freeze(['berlaku', 'segera_berakhir', 'berakhir', 'belum_mulai', 'periksa', 'tanpa_sprin'])

/* ------------------------------------------------------------ Sheet KELUAR-MASUK */

export const KOLOM_KM_XLSX = Object.freeze({
  NAMA: 'nama', PANGKAT: 'pangkat', NRP: 'nomor', NIP: 'nomor', 'NRP/NIP': 'nomor', JABATAN: 'jabatan',
  STATUS: 'jenis', JENIS: 'jenis', TMT: 'tmt', KETERANGAN: 'keterangan', 'NO TR': 'noTr', 'NO. TR': 'noTr', 'NOMOR TR': 'noTr',
})
const WAJIB_KM = ['jenis', 'tmt', 'nama']
const kosong = (s) => s === '' || s === '-' || s === '–'

/**
 * Urai sheet KM hasil bacaXlsxBanyak (`x.dibaca` = sheet KM saja). Keluaran: kejadian unik per kunci (baris pertama
 * dipakai), peringatan, hitung {baris, dilewati, gandaDiBerkas}. Judul tidak dikenali → peringatan, sheet dilewati.
 */
export function uraiKeluarMasuk(x) {
  const kejadian = new Map()
  const peringatan = []
  const hitung = { baris: 0, dilewati: 0, gandaDiBerkas: 0 }
  const sheets = []
  for (const d of x.dibaca) {
    let j
    try {
      j = cariJudul(d.rows, { kolom: KOLOM_KM_XLSX, wajib: WAJIB_KM, diabaikan: new Set(['NO']) })
    } catch (e) {
      if (e instanceof HttpError && (e.code === 'kolom_wajib_hilang' || e.code === 'kolom_ganda')) {
        peringatan.push({ kode: 'km_kolom_tidak_dikenali', sheet: d.sheet })
        continue
      }
      throw e
    }
    sheets.push(d.sheet)
    const kol = new Map([...j.peta.entries()].map(([c, f]) => [f, c]))
    const ambil = (sel, f) => (kol.has(f) ? sel.get(kol.get(f)) : undefined)
    const isiCols = ['nama', 'nomor', 'jenis', 'tmt'].filter((f) => kol.has(f)).map((f) => kol.get(f))
    for (const r of [...d.rows.keys()].filter((n) => n > j.barisJudul).sort((a, b) => a - b)) {
      const sel = d.rows.get(r)
      if (!isiCols.some((c) => sel.has(c) && !kosong(sel.get(c).v))) continue
      hitung.baris++
      const w = (kode, kolom) => { peringatan.push({ kode, sheet: d.sheet, baris: r, kolom }); hitung.dilewati++ }
      const jRaw = String(ambil(sel, 'jenis')?.v ?? '')
      const jenis = jRaw.length > 20 ? '' : jRaw.trim().toUpperCase()
      if (!JENIS_KM.includes(jenis)) { w('km_jenis_tidak_dikenal', 'STATUS'); continue }
      let tmt = null
      try { tmt = tanggalSel(ambil(sel, 'tmt'), x.date1904, 'TMT') } catch (e) { if (!(e instanceof GalatBaris)) throw e }
      if (!tmt) { w('km_tmt_tidak_sah', 'TMT'); continue }
      const v = {}
      let gagal = null
      for (const [f, kolom] of [['nama', 'NAMA'], ['pangkat', 'PANGKAT'], ['jabatan', 'JABATAN'], ['keterangan', 'KETERANGAN'], ['noTr', 'NO TR']]) {
        const t = teksSel(ambil(sel, f)?.v, BATAS_KM[f])
        if (t === null || t === false) { gagal = kolom; break }
        v[f] = kosong(t) ? '' : t
      }
      if (gagal) { w('km_teks_tidak_sah', gagal); continue }
      let nomor = ''
      try { nomor = nomorSel(ambil(sel, 'nomor'), 'nomor_tidak_sah', 'NRP') ?? '' } catch (e) {
        if (!(e instanceof GalatBaris)) throw e
        w('km_nomor_tidak_sah', 'NRP')
        continue
      }
      if (v.nama === '' && nomor === '') { w('km_identitas_kosong', 'NAMA'); continue }
      const isi = { jenis, tmt, nama: v.nama, pangkat: v.pangkat, nomor: nomor.trim(), jabatan: v.jabatan, keterangan: v.keterangan, noTr: v.noTr }
      const kunci = kunciKejadian(isi)
      const lama = kejadian.get(kunci)
      if (lama) {
        hitung.gandaDiBerkas++
        const sama = ['nama', 'pangkat', 'jabatan', 'keterangan'].every((f) => lama[f] === isi[f])
        peringatan.push({ kode: sama ? 'kejadian_ganda_di_berkas' : 'kejadian_ganda_beda_isi', sheet: d.sheet, baris: r })
        continue
      }
      kejadian.set(kunci, { ...isi, kunci, sheet: d.sheet, baris: r })
    }
  }
  return { sheets, kejadian: [...kejadian.values()], peringatan, hitung }
}

/** Ringkasan pratinjau: jumlah per jenis + per bulan TMT (≤ 36 bulan terbaru). */
export function ringkasKejadian(kejadian) {
  const perJenis = Object.fromEntries(JENIS_KM.map((j) => [j, 0]))
  const bulan = new Map()
  for (const k of kejadian) {
    perJenis[k.jenis]++
    const b = k.tmt.slice(0, 7)
    bulan.set(b, (bulan.get(b) ?? 0) + 1)
  }
  const perBulan = [...bulan.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 36).map(([b, jumlah]) => ({ bulan: b, jumlah }))
  return { perJenis, perBulan }
}

/* ------------------------------------------------------------ Kolom Sprin di sheet nominatif */

const RE_NO = /^(?:NO|NOMOR) (?:SURAT|SPRIN)(?: \d{4})?$/
const RE_MULAI = /^TMT MULAI(?: \d{4})?$/
const RE_AKHIR = /^TMT BERAKHIR(?: \d{4})?$/
export const judulSprin = (j) => RE_NO.test(j) || RE_MULAI.test(j) || RE_AKHIR.test(j)

/**
 * Kelompok kolom Sprin dari baris judul (T7): setiap `NO SURAT [yyyy]` membuka kelompok; `TMT MULAI`/`TMT BERAKHIR` sesudahnya
 * (sebelum `NO SURAT` berikutnya) masuk kelompok itu — dipasangkan menurut urutan kolom, karena tahun mulai/berakhir berbeda.
 * Kelompok tanpa NO SURAT (TMT MULAI di depan) juga diterima. Keluaran: [{nomor, mulai, berakhir}] (indeks kolom atau null).
 */
export function kelompokSprin(judul) {
  const kelompok = []
  let cur = null
  for (const c of [...judul.keys()].sort((a, b) => a - b)) {
    const j = normJudul(judul.get(c)?.v)
    if (RE_NO.test(j)) { cur = { nomor: c, mulai: null, berakhir: null }; kelompok.push(cur) } else if (RE_MULAI.test(j)) {
      if (!cur || cur.mulai !== null) { cur = { nomor: null, mulai: null, berakhir: null }; kelompok.push(cur) }
      cur.mulai = c
    } else if (RE_AKHIR.test(j)) {
      if (!cur || cur.berakhir !== null) { cur = { nomor: null, mulai: null, berakhir: null }; kelompok.push(cur) }
      cur.berakhir = c
    }
  }
  if (kelompok.length > MAKS_KELOMPOK_SPRIN) throw new HttpError(400, 'kolom_terlalu_banyak')
  return kelompok
}

/**
 * Sprin satu baris nominatif. Keluaran {sprin: [{nomor, tmtMulai, tmtBerakhir, tanggalTerbalik}], peringatan: [kode…]}.
 * Kelompok kosong dilewati diam-diam; tanpa nomor dan tanpa TMT mulai → `sprin_tidak_lengkap`; tanggal tidak terbaca →
 * `sprin_tanggal_tidak_sah`; berakhir < mulai → disimpan dengan tanda (R3) + `sprin_tanggal_terbalik`.
 */
export function sprinBaris(sel, kelompok, date1904) {
  const sprin = []
  const peringatan = []
  for (const k of kelompok) {
    const cel = (c) => (c === null ? undefined : sel.get(c))
    const isi = [k.nomor, k.mulai, k.berakhir].some((c) => c !== null && sel.has(c) && !kosong(sel.get(c).v))
    if (!isi) continue
    const nomorT = teksSel(cel(k.nomor)?.v, BATAS_SPRIN.nomor)
    if (nomorT === null || nomorT === false) { peringatan.push('sprin_teks_tidak_sah'); continue }
    let tmtMulai = null
    let tmtBerakhir = null
    try {
      tmtMulai = tanggalSel(cel(k.mulai), date1904, 'TMT MULAI')
      tmtBerakhir = tanggalSel(cel(k.berakhir), date1904, 'TMT BERAKHIR')
    } catch (e) {
      if (!(e instanceof GalatBaris)) throw e
      peringatan.push('sprin_tanggal_tidak_sah')
      continue
    }
    const nomor = kosong(nomorT) ? '' : nomorT
    if (nomor === '' && !tmtMulai) { peringatan.push('sprin_tidak_lengkap'); continue }
    if (nomor === '') peringatan.push('sprin_tanpa_nomor')
    const tanggalTerbalik = !!(tmtMulai && tmtBerakhir && tmtBerakhir < tmtMulai)
    if (tanggalTerbalik) peringatan.push('sprin_tanggal_terbalik')
    sprin.push({ nomor, tmtMulai, tmtBerakhir, tanggalTerbalik })
  }
  return { sprin, peringatan }
}
