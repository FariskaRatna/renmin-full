/**
 * R5H39: aturan murni KGB (tanpa DB), dipakai bersama oleh kgb.js, personel.js (K6), personel-normalisasi.js (R6),
 * kgb-normalisasi.js, dan ekspor.js. Berkas ini tidak mengimpor modul Sumda lain supaya tidak ada impor melingkar.
 */

/** K6: nilai kanonik "batas MKG tercapai" di kolom `kgb` Master dan di register. */
export const KGB_MAKS = 'SUDAH MAKSIMAL'
/** K7: jadwal "Jatuh tempo" = TMT KGB berikutnya dalam 90 hari. */
export const AMBANG_HARI = 90
/** R1 (notulen baris 17): KGB yang jatuh dalam 6 bulan terakhir sebelum tanggal pensiun ditandai. */
export const BULAN_PENSIUN = 6
/** K9: siklus KGB 2 tahun (data RAKAP: 2.824 dari 2.857 baris). */
export const SIKLUS_TAHUN = 2
export const MKG_MAKS = 40
export const STATUS_JADWAL = Object.freeze(['terlewat', 'jatuh_tempo', 'akan_datang', 'tercatat', 'belum_ada_tmt'])
export const TANDA_JADWAL = Object.freeze(['menjelang_pensiun', 'setelah_pensiun'])

const MKG_RE = /^(?:[0-9]|[1-3][0-9]|40)$/
const MKG_LONGGAR_RE = /^([0-9]{1,2})\s*(?:TAHUN|THN|TH)?\.?$/

/**
 * K6: `kgb` Master -> nilai kanonik, atau null bila tidak sah. Ketat (formulir): '' , angka 0–40, atau SUDAH MAKSIMAL
 * (beda huruf/spasi diterima). Longgar (impor Excel, R6): juga "8 TAHUN" / "8 TH" / "8 THN".
 */
export function normalKgb(v, { longgar = false } = {}) {
  if (v === undefined || v === null) return ''
  const t = String(v).trim().replace(/\s+/g, ' ').toUpperCase()
  if (t === '') return ''
  if (t === KGB_MAKS) return KGB_MAKS
  if (MKG_RE.test(t)) return String(Number(t))
  if (longgar) {
    const m = MKG_LONGGAR_RE.exec(t)
    if (m && Number(m[1]) <= MKG_MAKS) return String(Number(m[1]))
  }
  return null
}

/** Ekspresi SQL: `kgb` Master bernilai SUDAH MAKSIMAL (varian huruf/spasi lama ikut). */
export const kgbMaksSql = (a = 'p') => `upper(regexp_replace(btrim(${a}.kgb),'\\s+',' ','g'))='${KGB_MAKS}'`

/** 'YYYY-MM-DD' + n tahun (tanggal 1 tetap tanggal 1). */
export function tambahTahun(tgl, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tgl ?? '')
  if (!m) return ''
  return `${Number(m[1]) + n}-${m[2]}-${m[3]}`
}

/** Selisih bulan kalender b - a untuk tanggal 'YYYY-MM-DD' (dipakai peringatan impor T3). */
export function selisihBulan(a, b) {
  const [ya, ma] = a.split('-').map(Number)
  const [yb, mb] = b.split('-').map(Number)
  return (yb - ya) * 12 + (mb - ma)
}

/** Kelompok rekap K12/R8: Polri dari rank_group, PNS dari golongan romawi. */
export function kelompokPangkat(jenis, pangkatKode, rankGroup) {
  if (jenis === 'PNS') {
    const g = String(pangkatKode).split('/')[0]
    return g === 'IV' ? 'PEMBINA' : g === 'III' ? 'PENATA' : g === 'II' ? 'PENGATUR' : 'JURU'
  }
  return rankGroup === 'Perwira Tinggi' ? 'PATI' : rankGroup === 'Perwira Menengah' ? 'PAMEN'
    : rankGroup === 'Perwira Pertama' ? 'PAMA' : rankGroup === 'Bintara' ? 'BINTARA' : 'TAMTAMA'
}
export const URUTAN_KELOMPOK = Object.freeze(['PATI', 'PAMEN', 'PAMA', 'BINTARA', 'TAMTAMA', 'PEMBINA', 'PENATA', 'PENGATUR', 'JURU'])
