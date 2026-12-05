/**
 * R5H34: aturan animo Dik SIP bintara — MURNI (tanpa DB), disalin dari rumus Excel sheet ANIMO SIP kolom AB–AI
 * (teks <f> diekstrak 2026-12-04). Kolom tahun Y (Y = dari … dari+7):
 *   BRIGPOL: COUNTIFS(pangkat, TMT pangkat ≤ 1/1/(Y−n), dikum akhir) — kolom pertama kumulatif (≤),
 *            kolom berikutnya hanya angkatan baru (> 1/1/(Y−1−n) dan ≤ 1/1/(Y−n)); n: SMA 7 · D3 6 · S1 5 · S2 4.
 *   BRIPKA:  SMA n = 1; D3/S1/S2 n = 0 (kolom 2027 "≤ 1/1/2027"). Excel hanya mengisi 2027–2028 (sisanya "-");
 *            sistem memakai skema yang sama untuk semua tahun, sehingga 2029+ = hasil hitung (K32, K14d).
 *   AIPDA, AIPTU: COUNTIF semua orang → seluruhnya di kolom pertama ("langsung", K14d).
 * Satu orang memenuhi syarat pada tahun Y terkecil dengan TMT ≤ (Y−n)-01-01, yaitu tahun(TMT)+n bila TMT tepat
 * 1 Januari, selain itu tahun(TMT)+n+1.
 */

export const PANGKAT_BINTARA = Object.freeze(['BRIPDA', 'BRIPTU', 'BRIGPOL', 'BRIPKA', 'AIPDA', 'AIPTU'])
/** Baris rekap kanan REKAP JUMLAH UKP (BRIPDA/BRIPTU tidak punya baris: tanpa_aturan, K31). */
export const PANGKAT_REKAP_ANIMO = Object.freeze(['BRIGPOL', 'BRIPKA', 'AIPDA', 'AIPTU'])
export const JENJANG_DIKUM = Object.freeze(['SD', 'SMP', 'SMA', 'D1', 'D2', 'D3', 'D4', 'S1', 'S2', 'S3'])
/** K10: padanan dikum akhir (nilai unik berkas dummy: S1, SMA, S2, D3; riwayat memuat MI, MTS, MA, SMK/STM). */
export const PADANAN_DIKUM = Object.freeze({
  MI: 'SD', SLTP: 'SMP', MTS: 'SMP', MA: 'SMA', SMK: 'SMA', STM: 'SMA', 'SMK/STM': 'SMA', SMEA: 'SMA', SLTA: 'SMA', SMU: 'SMA',
  'D-1': 'D1', 'D-2': 'D2', 'D-3': 'D3', 'D-4': 'D4', 'S-1': 'S1', 'S-2': 'S2', 'S-3': 'S3',
})
export const ATURAN_ANIMO = Object.freeze({
  BRIGPOL: Object.freeze({ SMA: 7, D3: 6, S1: 5, S2: 4 }),
  BRIPKA: Object.freeze({ SMA: 1, D3: 0, S1: 0, S2: 0 }),
  AIPDA: 'semua',
  AIPTU: 'semua',
})
export const LEBAR_REKAP_ANIMO = 8

/** → kode JENJANG_DIKUM · '' (kosong) · null (tak dikenal). */
export function normDikum(raw) {
  const s = String(raw ?? '').toUpperCase().replace(/\s+/g, ' ').trim()
  if (s === '') return ''
  if (JENJANG_DIKUM.includes(s)) return s
  return PADANAN_DIKUM[s] ?? null
}

/** → { tahun:number|null, keterangan:'ok'|'langsung'|'tanpa_aturan'|'data_kurang' } */
export function tahunMemenuhi({ pangkat, tmtPangkat, dikumAkhir }) {
  const aturan = ATURAN_ANIMO[pangkat]
  if (!aturan) return { tahun: null, keterangan: 'tanpa_aturan' }
  if (aturan === 'semua') return { tahun: null, keterangan: 'langsung' }
  if (!dikumAkhir) return { tahun: null, keterangan: 'data_kurang' }
  const n = aturan[dikumAkhir]
  if (n === undefined) return { tahun: null, keterangan: 'tanpa_aturan' }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(tmtPangkat ?? ''))
  if (!m) return { tahun: null, keterangan: 'data_kurang' }
  const y = Number(m[1])
  return { tahun: m[2] === '01' && m[3] === '01' ? y + n : y + n + 1, keterangan: 'ok' }
}

/** Kolom rekap tempat seseorang dihitung (kolom pertama kumulatif, K32); null = di luar rentang / tidak dihitung. */
export function tahunAnimo(hasil, dari, lebar = LEBAR_REKAP_ANIMO) {
  if (hasil.keterangan === 'langsung') return dari
  if (hasil.keterangan !== 'ok') return null
  const t = Math.max(hasil.tahun, dari)
  return t <= dari + lebar - 1 ? t : null
}

/** items: [{pangkat, tmtPangkat, dikumAkhir}] → tabel pangkat × tahun (K13: 8 tahun). */
export function rekapAnimo(items, dari, lebar = LEBAR_REKAP_ANIMO) {
  const tahun = Array.from({ length: lebar }, (_, i) => dari + i)
  const baris = PANGKAT_REKAP_ANIMO.map((pangkat) => ({ pangkat, perTahun: tahun.map(() => 0), total: 0 }))
  const diLuar = { tanpaAturan: 0, dataKurang: 0, setelahRentang: 0 }
  for (const it of items) {
    const h = tahunMemenuhi(it)
    if (h.keterangan === 'tanpa_aturan') { diLuar.tanpaAturan++; continue }
    if (h.keterangan === 'data_kurang') { diLuar.dataKurang++; continue }
    const t = tahunAnimo(h, dari, lebar)
    if (t === null) { diLuar.setelahRentang++; continue }
    const b = baris.find((x) => x.pangkat === it.pangkat)
    b.perTahun[t - dari]++
    b.total++
  }
  const total = { perTahun: tahun.map((_, i) => baris.reduce((s, b) => s + b.perTahun[i], 0)), total: baris.reduce((s, b) => s + b.total, 0) }
  return { dari, tahun, baris, total, diLuar }
}
