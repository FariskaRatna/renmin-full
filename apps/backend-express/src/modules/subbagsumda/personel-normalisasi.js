import { normalKgb } from './kgb-aturan.js'
import { GOLONGAN_PNS, HttpError, NIP_RE, NRP_BARU_RE, teks } from './umum.js'

/**
 * R5H33: normalisasi baris Excel "DATA KGB DAN SL" menjadi isian Master Personel. Fungsi MURNI (tanpa DB):
 * daftar kode pangkat Polri yang aktif dikirim pemanggil. Tidak pernah menebak: nilai yang tidak dikenali menjadi
 * galat baris (K18, K33, K34, K35). Dipakai personel-impor.js dan diuji langsung oleh verify r5h33.
 */

/** Judul kolom -> isian. Judul dinormalkan dengan `normJudul`. */
export const KOLOM_IMPOR = Object.freeze({
  NAMA: 'nama', PANGKAT: 'pangkat', NRP: 'nrp', 'NRP/NIP': 'nomor', NIP: 'nip', JABATAN: 'jabatan', NIVELERING: 'nivelering',
  BAGIAN: 'bagian', 'TANDA POLWAN/PNS WANITA': 'tanda', TANDA: 'tanda', AGAMA: 'agama', 'TMT PKT TERAKHIR': 'tmtPangkatTerakhir',
  'PANGKAT PERTAMA': 'pangkatPertama', 'TMT PKT PERTAMA': 'tmtPangkatPertama', 'TMT MDS': 'tmtMds', 'TMT PKT PERWIRA': 'tmtPangkatPerwira',
  'DIKPOL PERTAMA': 'dikpolPertama', 'DIKBANG AKHIR': 'dikbangAkhir', DIKUM: 'dikum', 'TMT KGB': 'tmtKgb', KGB: 'kgb',
  'TANDA KEHORMATAN': 'tandaKehormatan', 'SL 8': 'sl8', 'SL 16': 'sl16', 'SL 24': 'sl24', 'SL 25': 'sl25', 'SL 32': 'sl32',
  STATUS: 'statusPernikahan', 'TANGGAL LAHIR': 'tanggalLahir', 'TGL LAHIR': 'tanggalLahir',
  // R5H42 K10 (opsional). Eselon = NIVELERING yang sudah ada (M3); judul ESELON diterima sebagai alias.
  'STATUS DIKUM': 'dikumStatus', 'STATUS PENDIDIKAN': 'dikumStatus', AKREDITASI: 'dikumAkreditasi', 'AKREDITASI DIKUM': 'dikumAkreditasi',
  DIKJUR: 'dikjur', ESELON: 'nivelering',
})
/** Dihitung sistem (tidak diimpor) — K4. */
export const JUDUL_DIABAIKAN = new Set(['NO', 'TAHUN DIKPOL', 'LAMA DINAS'])
/** R5H37 (T5): elemen array = cukup salah satu. Nomor: kolom NRP, NIP, atau NRP/NIP (campur). */
export const ISIAN_NOMOR = Object.freeze(['nrp', 'nip', 'nomor'])
export const ISIAN_WAJIB = ['nama', ISIAN_NOMOR, 'pangkat']
const ISIAN_TANGGAL = new Set(['tmtPangkatTerakhir', 'tmtPangkatPertama', 'tmtMds', 'tmtPangkatPerwira', 'tmtKgb', 'tanggalLahir'])
const BATAS_TEKS = { jabatan: 120, bagian: 120, nivelering: 100, dikpolPertama: 100, dikbangAkhir: 100, dikum: 60, kgb: 20, tandaKehormatan: 300, dikjur: 100 }

export const normJudul = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, ' ').replace(/\s*\/\s*/g, '/').replace(/\.+$/, '').trim()

/**
 * K36: baris judul dicari di 10 baris pertama (harus memuat NAMA, PANGKAT, dan NRP/NIP — R5H37 K6). Mengembalikan
 * {barisJudul, peta: Map(kolom -> isian), dikenali, diabaikan, opsionalHilang}. Judul ganda -> kolom_ganda.
 * R5H34 K27: berparameter (Animo SIP memakai peta judulnya sendiri); nilai bawaan = perilaku R5H33 persis.
 * `kolomMaks`: judul di kanan kolom itu tidak dibaca (tabel ringkasan AA–AJ berkas Animo, T1).
 */
export function cariJudul(rows, { kolom = KOLOM_IMPOR, wajib = ISIAN_WAJIB, diabaikan: judulDiabaikan = JUDUL_DIABAIKAN, kolomMaks = Infinity } = {}) {
  const urut = [...rows.keys()].sort((a, b) => a - b).slice(0, 10)
  for (const r of urut) {
    const sel = rows.get(r)
    const judul = new Map([...sel.entries()].filter(([c]) => c <= kolomMaks).map(([c, x]) => [c, normJudul(x.v)]))
    const isian = new Map()
    for (const [c, j] of judul) if (Object.hasOwn(kolom, j)) isian.set(c, kolom[j])
    const ada = new Set(isian.values())
    if (!wajib.every((k) => (Array.isArray(k) ? k.some((x) => ada.has(x)) : ada.has(k)))) continue
    if (ada.size !== isian.size) throw new HttpError(400, 'kolom_ganda')
    const dikenali = [...judul.entries()].filter(([c]) => isian.has(c)).map(([, j]) => j)
    const diabaikan = [...judul.values()].filter((j) => j !== '' && !Object.hasOwn(kolom, j))
    const opsionalHilang = [...new Set(Object.values(kolom))].filter((k) => !ada.has(k))
    return { barisJudul: r, peta: isian, dikenali, diabaikan: diabaikan.filter((j) => !judulDiabaikan.has(j)).concat(diabaikan.filter((j) => judulDiabaikan.has(j))), opsionalHilang }
  }
  throw new HttpError(400, 'kolom_wajib_hilang')
}

export class GalatBaris extends Error {
  constructor(kode, kolom = null) { super(kode); this.kode = kode; this.kolom = kolom }
}

const BULAN = { JANUARI: 1, FEBRUARI: 2, PEBRUARI: 2, MARET: 3, APRIL: 4, MEI: 5, JUNI: 6, JULI: 7, AGUSTUS: 8, AGUSTUSTUS: 8,
  SEPTEMBER: 9, OKTOBER: 10, NOVEMBER: 11, NOPEMBER: 11, DESEMBER: 12 }

function tglSah(y, m, d) {
  if (y < 1940 || y > 2100) return null
  const t = new Date(Date.UTC(y, m - 1, d))
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null
  return t.toISOString().slice(0, 10)
}

/** K18/K37: sel tanggal -> 'YYYY-MM-DD' | null (kosong); tidak sah -> GalatBaris. */
export function tanggalSel(sel, date1904, kolom) {
  if (!sel || sel.v === '') return null
  let hasil = null
  const s = sel.v
  if (sel.num && /^\d+(\.\d+)?$/.test(s)) {
    const serial = Math.floor(Number(s))
    const dasar = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)
    const t = new Date(dasar + serial * 86400000)
    hasil = tglSah(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
  } else {
    let m
    if ((m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/))) hasil = tglSah(Number(m[3]), Number(m[2]), Number(m[1]))
    else if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T].*)?$/))) hasil = tglSah(Number(m[1]), Number(m[2]), Number(m[3]))
    else if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/)) && BULAN[m[2].toUpperCase()]) hasil = tglSah(Number(m[3]), BULAN[m[2].toUpperCase()], Number(m[1]))
  }
  if (!hasil) throw new GalatBaris('tanggal_tidak_sah', kolom)
  return hasil
}

/** K8/K33: NRP/NIP sebagai teks. Sel angka: bilangan bulat <= 15 digit; < 8 digit tidak ditebak (nol depan hilang). */
export function nrpSel(sel) {
  if (!sel || sel.v === '') throw new GalatBaris('nrp_tidak_sah', 'NRP')
  let s = sel.v
  if (sel.num) {
    const n = Number(s)
    if (!Number.isSafeInteger(n) || n < 0 || String(n).length > 15) throw new GalatBaris('nrp_tidak_sah', 'NRP')
    s = String(n)
    if (s.length < 8) throw new GalatBaris('nrp_tidak_sah', 'NRP')
  }
  if (!/^[A-Za-z0-9 ._/()[\]-]{2,64}$/.test(s)) throw new GalatBaris('nrp_tidak_sah', 'NRP')
  return s
}

/**
 * R5H37 K6: cara membaca nomor dari peta kolom. `campur` = satu kolom (`NRP/NIP`, atau `NRP` tanpa `NIP`) yang dipilah
 * menurut jenis: PNS -> NIP, selainnya -> NRP. `pisah` = kolom `NIP` ada (dengan/tanpa `NRP`): nomor diambil apa adanya.
 * `NRP/NIP` bersama `NRP` atau `NIP` -> 400 kolom_ganda.
 */
export function modeNomor(peta) {
  const ada = new Set(peta.values())
  if (ada.has('nomor') && (ada.has('nrp') || ada.has('nip'))) throw new HttpError(400, 'kolom_ganda')
  return ada.has('nip') ? 'pisah' : 'campur'
}

/**
 * R5H37: sel nomor -> string, atau null bila kosong. Sel ANGKA: bilangan bulat <= 15 digit dan >= 8 digit (T4: NIP 18
 * digit di sel angka sudah kehilangan presisi; nol depan hilang di bawah 8 digit) — tidak ditebak, galat `kode`.
 * Sel teks: ASCII sempit seperti R5H33 (nomor lama tersimpan bisa tidak standar); format BARU diperiksa terpisah.
 */
export function nomorSel(sel, kode, kolom) {
  if (!sel || sel.v === '') return null
  let s = sel.v
  if (sel.num) {
    const n = Number(s)
    if (!Number.isSafeInteger(n) || n < 0 || String(n).length > 15) throw new GalatBaris(kode, kolom)
    s = String(n)
    if (s.length < 8) throw new GalatBaris(kode, kolom)
  }
  if (!/^[A-Za-z0-9 ._/()[\]-]{2,64}$/.test(s)) throw new GalatBaris(kode, kolom)
  return s
}

/** R5H37 K4: apakah nomor memenuhi format BARU. Nomor lama yang tidak standar hanya boleh bila sudah ada di DB. */
export const nomorStandar = (nilai) => (nilai.nip ? NIP_RE.test(nilai.nip) : NRP_BARU_RE.test(nilai.nrp))

const ALIAS_POLRI = { ABRIPPOL: 'ABRIP', BRIGADIR: 'BRIGPOL', 'JENDERAL POLISI': 'JENDERAL', JENDRAL: 'JENDERAL' }
/** Kode pangkat Polri dari teks Excel, atau null bila bukan pangkat Polri. `kodePolri` = Set kode aktif. */
export function pangkatPolri(raw, kodePolri) {
  let t = String(raw).split('/')[0].toUpperCase().replace(/\./g, '').replace(/\s+/g, ' ').trim()
  t = ALIAS_POLRI[t] ?? t
  t = t.replace(/ (POL|POLISI)$/, '')
  t = ALIAS_POLRI[t] ?? t
  return kodePolri.has(t) ? t : null
}

const NAMA_PNS = {
  'JURU MUDA': 'I/a', 'JURU MUDA TK I': 'I/b', JURU: 'I/c', 'JURU TK I': 'I/d',
  'PENGATUR MUDA': 'II/a', 'PENGATUR MUDA TK I': 'II/b', PENGATUR: 'II/c', 'PENGATUR TK I': 'II/d',
  'PENATA MUDA': 'III/a', 'PENATA MUDA TK I': 'III/b', 'PENDA TK I': 'III/b', PENDA: 'III/a', PENATA: 'III/c', 'PENATA TK I': 'III/d',
  PEMBINA: 'IV/a', 'PEMBINA TK I': 'IV/b', 'PEMBINA UTAMA MUDA': 'IV/c', 'PEMBINA UTAMA MADYA': 'IV/d', 'PEMBINA UTAMA': 'IV/e',
}
/** Golongan PNS ('III/c') dari teks Excel, atau null. Nama dan golongan yang bertentangan -> GalatBaris. */
export function pangkatPns(raw, kolom) {
  const t = String(raw).toUpperCase().replace(/\./g, '').replace(/\s+/g, ' ').trim()
  const g = t.match(/(?:^|[^A-Z])(IV|III|II|I)\s*[/ ]?\s*([A-E])(?![A-Z])/)
  const gol = g ? `${g[1]}/${g[2].toLowerCase()}` : null
  const nama = t.split('/')[0].trim()
  const dariNama = NAMA_PNS[nama] ?? null
  if (gol && !GOLONGAN_PNS.includes(gol)) throw new GalatBaris('pangkat_tidak_dikenal', kolom)
  if (gol && dariNama && gol !== dariNama) throw new GalatBaris('pangkat_tidak_dikenal', kolom)
  return gol ?? dariNama
}

function enumSel(sel, peta, kolom) {
  if (!sel || sel.v === '') return ''
  const k = sel.v.toUpperCase().replace(/\s+/g, ' ').trim()
  if (Object.hasOwn(peta, k)) return peta[k]
  throw new GalatBaris('nilai_tidak_dikenal', kolom)
}
const AGAMA = { ISLAM: 'Islam', KRISTEN: 'Kristen', PROTESTAN: 'Kristen', 'KRISTEN PROTESTAN': 'Kristen', KATOLIK: 'Katolik', KATHOLIK: 'Katolik',
  'KRISTEN KATOLIK': 'Katolik', HINDU: 'Hindu', BUDHA: 'Buddha', BUDDHA: 'Buddha', KONGHUCU: 'Konghucu', KHONGHUCU: 'Konghucu' }
const TANDA = { POLKI: 'Polki', POLWAN: 'Polwan', 'PNS WANITA': 'PNS Wanita' }
const SL = { ADA: 'Ada', SUDAH: 'Sudah' }
const NIKAH = { MENIKAH: 'Menikah', KAWIN: 'Menikah', 'BELUM MENIKAH': 'Belum menikah', 'BELUM KAWIN': 'Belum menikah' }
// R5H42 K10: alias terbatas; nilai lain -> nilai_tidak_dikenal.
const STATUS_DIKUM = { DINAS: 'Dinas', 'NON DINAS': 'Non Dinas', 'NON-DINAS': 'Non Dinas', NONDINAS: 'Non Dinas' }
const AKREDITASI = { A: 'A', B: 'B', C: 'C', UNGGUL: 'A', 'BAIK SEKALI': 'B', BAIK: 'C' }

/** R5H56: sel mentah dirapatkan (spasi tunggal) tanpa validasi — hanya dipakai untuk dicocokkan dengan daftar. */
const rapatSel = (v) => String(v ?? '').split(/\s+/).filter(Boolean).join(' ')

export function teksSel(sel, maks, kolom, min = 0) {
  // Baris baru/tab di dalam sel Excel (Alt+Enter) adalah spasi, bukan isi: dirapatkan sebelum divalidasi.
  const v = (sel?.v ?? '').replace(/[\r\n\t]+/g, ' ')
  try { return teks(v, min, maks) } catch { throw new GalatBaris(kolom === 'NAMA' ? 'nama_tidak_sah' : 'teks_terlalu_panjang', kolom) }
}

/**
 * Satu baris -> `{nilai, ada, standar}` (ada = isian yang kolomnya ADA di berkas, untuk K30; standar = nomor memenuhi
 * format baru, R5H37) atau `{galat:{kode,kolom}}`. `nilai.nrp`/`nilai.nip`: tepat satu string, yang lain null.
 * `ctx` = {peta, judulKolom: Map(kolom -> judul), kodePolri:Set, date1904, modeNomor ('campur' bawaan)}.
 */
export function normalisasiBaris(sel, ctx) {
  const ambil = (isian) => {
    for (const [c, f] of ctx.peta) if (f === isian) return sel.get(c) ?? null
    return null
  }
  const ada = new Set(ctx.peta.values())
  const judulDari = (isian) => {
    for (const [c, f] of ctx.peta) if (f === isian) return ctx.judulKolom.get(c)
    return isian
  }
  try {
    const nilai = {}
    const mentah = {} // R5H56 K9: nilai Agama/Pangkat pertama yang belum dikenali (dicocokkan dengan daftar di personel-impor)
    nilai.nama = teksSel(ambil('nama'), 200, 'NAMA', 3)
    // R5H37 K6. Campur: nomor dipilah setelah jenis diketahui (di bawah). Pisah: NRP/NIP apa adanya, tepat satu.
    const mode = ctx.modeNomor ?? 'campur'
    let nomor = null
    if (mode === 'campur') {
      const f = ada.has('nomor') ? 'nomor' : 'nrp'
      nomor = nomorSel(ambil(f), 'nrp_tidak_sah', judulDari(f))
      if (nomor === null) throw new GalatBaris('nomor_kosong', judulDari(f))
    } else {
      const nrp = ada.has('nrp') ? nomorSel(ambil('nrp'), 'nrp_tidak_sah', judulDari('nrp')) : null
      const nip = nomorSel(ambil('nip'), 'nip_tidak_sah', judulDari('nip'))
      if (nrp !== null && nip !== null) throw new GalatBaris('nomor_ganda', judulDari('nip'))
      if (nrp === null && nip === null) throw new GalatBaris('nomor_kosong', judulDari('nip'))
      nilai.nrp = nrp; nilai.nip = nip
    }
    const pangkatRaw = ambil('pangkat')?.v ?? ''
    if (pangkatRaw === '') throw new GalatBaris('pangkat_tidak_dikenal', 'PANGKAT')
    const polri = pangkatPolri(pangkatRaw, ctx.kodePolri)
    const tandaV = enumSel(ambil('tanda'), TANDA, judulDari('tanda'))
    if (polri) {
      nilai.jenis = 'Polri'; nilai.pangkat = polri
    } else {
      const gol = pangkatPns(pangkatRaw, 'PANGKAT')
      if (!gol) throw new GalatBaris('pangkat_tidak_dikenal', 'PANGKAT')
      nilai.jenis = 'PNS'; nilai.pangkat = gol
    }
    if (mode === 'campur') {
      // K8/K34 (dipertahankan R5H37 K6): di kolom campur, nomor 18 digit hanya untuk PNS; tidak menebak.
      const f = ada.has('nomor') ? 'nomor' : 'nrp'
      if (/^\d{18}$/.test(nomor) && nilai.jenis !== 'PNS') throw new GalatBaris('jenis_tidak_konsisten', judulDari(f))
      nilai.nrp = nilai.jenis === 'PNS' ? null : nomor
      nilai.nip = nilai.jenis === 'PNS' ? nomor : null
    }
    // Kolom pisah (R6, ikut K3): jenis tidak memeriksa nomor.
    if (tandaV === 'PNS Wanita' && nilai.jenis !== 'PNS') throw new GalatBaris('jenis_tidak_konsisten', judulDari('tanda'))
    if (ada.has('tanda')) nilai.tanda = tandaV
    if (ada.has('pangkatPertama')) {
      const r = ambil('pangkatPertama')?.v ?? ''
      if (r === '') nilai.pangkatPertama = ''
      else {
        const p = nilai.jenis === 'Polri' ? pangkatPolri(r, ctx.kodePolri) : pangkatPns(r, judulDari('pangkatPertama'))
        // R5H56 K9: tidak dikenal = bukan galat. Nilai mentah dicocokkan personel-impor dengan daftar Superadmin
        // (`sumda-pangkat-pertama`, khusus PNS); tidak cocok -> peringatan, kolom tidak ditulis.
        if (p) nilai.pangkatPertama = p
        else mentah.pangkatPertama = rapatSel(r)
      }
    }
    for (const [f, maks] of Object.entries(BATAS_TEKS)) if (ada.has(f)) nilai[f] = teksSel(ambil(f), maks, judulDari(f)).split(/\s+/).filter(Boolean).join(' ')
    // R5H39 R6: kgb dinormalkan (8 / "8 TAHUN" -> '8'; varian SUDAH MAKSIMAL -> kanonik). Nilai lain ditandai
    // `kgbTidakSah`; personel-impor menjadikannya galat `kgb_tidak_sah` KECUALI sama dengan nilai tersimpan.
    let kgbTidakSah = false
    if (ada.has('kgb') && nilai.kgb !== '') {
      const k = normalKgb(nilai.kgb, { longgar: true })
      if (k === null) kgbTidakSah = true
      else nilai.kgb = k
    }
    for (const f of ISIAN_TANGGAL) if (ada.has(f)) nilai[f] = tanggalSel(ambil(f), ctx.date1904, judulDari(f))
    if (ada.has('agama')) {
      // R5H56 K9: alias lama -> nama kanonik; selainnya nilai mentah (dicocokkan dengan daftar `sumda-agama`), tidak galat.
      const raw = ambil('agama')?.v ?? ''
      const k = raw.toUpperCase().replace(/\s+/g, ' ').trim()
      if (k === '') nilai.agama = ''
      else if (Object.hasOwn(AGAMA, k)) nilai.agama = AGAMA[k]
      else mentah.agama = rapatSel(raw)
    }
    for (const f of ['sl8', 'sl16', 'sl24', 'sl25', 'sl32']) if (ada.has(f)) nilai[f] = enumSel(ambil(f), SL, judulDari(f))
    if (ada.has('statusPernikahan')) nilai.statusPernikahan = enumSel(ambil('statusPernikahan'), NIKAH, judulDari('statusPernikahan'))
    if (ada.has('dikumStatus')) nilai.dikumStatus = enumSel(ambil('dikumStatus'), STATUS_DIKUM, judulDari('dikumStatus'))
    if (ada.has('dikumAkreditasi')) nilai.dikumAkreditasi = enumSel(ambil('dikumAkreditasi'), AKREDITASI, judulDari('dikumAkreditasi'))
    // Sel galat Excel (#N/A) pada kolom yang dipakai -> galat baris, tidak diam-diam kosong.
    for (const [c, f] of ctx.peta) if (sel.get(c)?.galat) throw new GalatBaris('nilai_tidak_dikenal', judulDari(f))
    return { nilai, ada, standar: nomorStandar(nilai), kgbTidakSah, mentah }
  } catch (e) {
    if (e instanceof GalatBaris) return { galat: { kode: e.kode, kolom: e.kolom } }
    throw e
  }
}
