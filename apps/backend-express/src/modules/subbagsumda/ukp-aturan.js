/**
 * Aturan prediksi UKP — MURNI (tanpa DB). K15 (R5H34): aturan di kode, bukan di UI.
 *
 * R5H42 K1 (2026-12-07): acuan = "Pedoman Cek UKP" (Perkap 3/2016; Perpol 11/2018 Pasal 16), BUKAN lagi rumus Excel
 * sheet DATA UKP (R5H34 K2 dicabut; DEVIATIONS C22). Yang dibuang dari R5H34: dua daftar Sespim (K14a), pembulatan
 * "Jan–Feb mundur ke 1 Januari" (K14b), hari MDDP IPDA dari TMT pangkat terakhir (K14c).
 *
 *  MDP  = tmtMds || tmtPangkatPerwira + MDP tahun
 *  MDDP = tmtPangkatTerakhir + MDDP tahun
 *  tmtBerikutnya = periodeBerikut(max(MDP, MDDP))   — periode UKP 1 Jan / 1 Jul PADA ATAU SETELAH syarat (K1b)
 *
 * Aritmetika tanggal tetap MELIMPAH seperti Excel DATE (29 Feb + 1 tahun → 1 Mar), R11; hasil periodenya tidak berubah.
 */

// --- Perwira ------------------------------------------------------------------------------------------------------

export const PANGKAT_UKP = Object.freeze(['IPDA', 'IPTU', 'AKP', 'KOMPOL', 'AKBP'])
/** [asal, tujuan]; kode rank master (021): KOMBES, bukan "KOMBES POL" (T7). */
export const TRANSISI = Object.freeze([['IPDA', 'IPTU'], ['IPTU', 'AKP'], ['AKP', 'KOMPOL'], ['KOMPOL', 'AKBP'], ['AKBP', 'KOMBES']])
export const PANGKAT_DSP = Object.freeze(TRANSISI.map(([, t]) => t))
/** PAMA: butir berkas p12 (uji beladiri) hanya untuk mereka (K5, R14). */
export const PANGKAT_PAMA = Object.freeze(['IPDA', 'IPTU', 'AKP'])

export const STATUS_DIKUM = Object.freeze(['Dinas', 'Non Dinas'])
/** A = Unggul/A, B = Baik Sekali/B, C = Baik/C (K2). */
export const AKREDITASI = Object.freeze(['A', 'B', 'C'])
/**
 * K8 (pemilik 2026-12-08): Perkap 9/2016 Sisbinkar, urut dari tertinggi. M3: tanpa kolom baru — dibaca dari kolom Master
 * `nivelering` (teks bebas, R5H33) lewat normEselon().
 */
export const ESELON = Object.freeze(['I.A', 'I.B', 'II.A', 'II.B.1', 'II.B.2', 'II.B.3', 'III.A.1', 'III.A.2', 'III.B.1', 'III.B.2', 'IV.A', 'IV.B'])
/**
 * Eselon minimal per pangkat TUJUAN (kolom "Jabatan Struk/Fung" pedoman). "III.B" = III.B.1 atau III.B.2.
 * IPDA → IPTU = IV.B mengikuti pedoman, walau Perpol 11/2018 Pasal 16 (1) h menulis IV.A (M2, pemilik 2026-12-08).
 */
export const ESELON_MINIMAL = Object.freeze({ KOMBES: 'II.B.3', AKBP: 'III.A.2', KOMPOL: 'III.B', AKP: 'IV.A', IPTU: 'IV.B' })

/** K1a + R5: satu daftar setara Sespimmen untuk AKBP dan KOMPOL, termasuk yang lebih tinggi. */
const SESPIM = new Set(['SESPIMMEN', 'SESKO TNI', 'SESKO AD', 'SESKO AL', 'SESKO AU', 'PKN TK II', 'DIKLATPIM TK.II',
  'SESPIMTI', 'LEMHANNAS', 'SUB SPESIALIS'])
/** Pedoman "STIK / Sespimma / Spesialis / Pim Tk. III". */
const STIK = new Set(['PTIK', 'S1 STIK PTIK', 'SESPIMMA', 'PKN TK III', 'DIKLATPIM TK.III', 'SPESIALIS'])

/** Huruf besar + spasi tunggal. R6: alias penulisan menunggu hasil kueri produksi R15. */
export function normSyarat(s) {
  return String(s ?? '').toUpperCase().replace(/\s+/g, ' ').trim()
}

/** R7: jenjang dari awal teks dikum (`S2`, `S-2`, `S2 HUKUM`); selainnya null. */
export function jenjangDikum(dikum) {
  const m = /^S[ -]?([123])(?![0-9])/.exec(normSyarat(dikum))
  return m ? Number(m[1]) : null
}

/** Fitur pendidikan yang dipakai predikat cabang (§ 1.1). */
export function fiturPendidikan({ dikbangAkhir, dikum, dikumStatus, dikumAkreditasi }) {
  const kb = normSyarat(dikbangAkhir)
  const jenjang = jenjangDikum(dikum)
  const dinas = dikumStatus === 'Dinas'
  const nonDinasB = (n) => jenjang === n && dikumStatus === 'Non Dinas' && (dikumAkreditasi === 'A' || dikumAkreditasi === 'B')
  const s3Dinas = jenjang === 3 && dinas
  return {
    jenjang,
    sespim: SESPIM.has(kb),
    stik: STIK.has(kb),
    s2Dinas: kb === 'S2 STIK PTIK' || (jenjang === 2 && dinas), // R1
    s3Dinas,
    nonDinasB2: nonDinasB(2),
    nonDinasB3: nonDinasB(3), // R2/R3: setiap Non Dinas menuntut akreditasi A/B
  }
}

const SEMUA = () => true
/** Urutan = dari yang paling menguntungkan; cabang pertama yang cocok menang (§ 1.1). */
export const ATURAN_UKP = Object.freeze([
  { pangkat: 'AKBP', cabang: 'sespim', cocok: (f) => f.sespim || f.s3Dinas, mdp: 21, mddp: 4 }, // R4
  { pangkat: 'AKBP', cabang: 's2_s3', cocok: (f) => f.s2Dinas || f.nonDinasB3, mdp: 27, mddp: 8 },
  { pangkat: 'AKBP', cabang: 'lain', cocok: SEMUA, tidakBisa: true },
  { pangkat: 'KOMPOL', cabang: 'sespim', cocok: (f) => f.sespim || f.s3Dinas, mdp: 17, mddp: 4 },
  { pangkat: 'KOMPOL', cabang: 's2_s3', cocok: (f) => f.s2Dinas, mdp: 19, mddp: 6 },
  { pangkat: 'KOMPOL', cabang: 'ptik', cocok: (f) => f.stik, mdp: 21, mddp: 8 },
  { pangkat: 'KOMPOL', cabang: 's2_non_dinas', cocok: (f) => f.nonDinasB2 || f.nonDinasB3, mdp: 24, mddp: 9 }, // R2
  { pangkat: 'KOMPOL', cabang: 'lain', cocok: SEMUA, mdp: 27, mddp: 10 },
  { pangkat: 'AKP', cabang: 's2_s3', cocok: (f) => f.s2Dinas || f.s3Dinas || f.nonDinasB3 || f.sespim, mdp: 13, mddp: 5 },
  { pangkat: 'AKP', cabang: 'ptik', cocok: (f) => f.stik, mdp: 13, mddp: 5 },
  { pangkat: 'AKP', cabang: 's2_non_dinas', cocok: (f) => f.nonDinasB2, mdp: 15, mddp: 7 },
  { pangkat: 'AKP', cabang: 'lain', cocok: SEMUA, mdp: 17, mddp: 9 },
  { pangkat: 'IPTU', cabang: 'semua', cocok: SEMUA, mdp: 8, mddp: 4 },
  { pangkat: 'IPDA', cabang: 'semua', cocok: SEMUA, mdp: 4, mddp: 4 }, // K1c: tanpa keanehan hari
])

/** Catatan aturan yang ditampilkan di halaman UKP (`aturan[]` pada /ukp/rekap). */
export const CATATAN_ATURAN = Object.freeze([
  { kode: 'p1', teks: 'Aturan mengikuti Pedoman Cek UKP (Perkap 3/2016; Perpol 11/2018 Pasal 16). Tanggal UKP = periode 1 Januari atau 1 Juli pada atau setelah MDP dan MDDP terpenuhi.' },
  { kode: 'p2', teks: 'Setara Sespimmen: SESPIMMEN, SESKO TNI/AD/AL/AU, PKN TK II, DIKLATPIM TK.II, SESPIMTI, LEMHANNAS, SUB SPESIALIS, dan S3 Dinas.' },
  { kode: 'p3', teks: 'S2/S3 dinilai dari status pendidikan (Dinas/Non Dinas) dan akreditasi di Master Personel. Selama kosong, S2/S3 diperlakukan sebagai Non Dikbang dan ditandai "data pendidikan kurang". S2 STIK PTIK otomatis S2 Dinas.' },
  { kode: 'p4', teks: 'Non Dinas hanya dihitung bila akreditasi A (Unggul) atau B (Baik Sekali); S3 Non Dinas untuk AKBP diperlakukan seperti S2 Non Dinas.' },
  { kode: 'p5', teks: '"S2 Dinas yang disetarakan" tidak dapat dibaca dari data Master, sehingga tidak dihitung otomatis.' },
  { kode: 'p6', teks: 'Syarat eselon jabatan diperiksa tetapi tidak menggeser tanggal. Minimal IPDA → IPTU memakai IV.B sesuai pedoman (Perpol 11/2018 Pasal 16 menulis IV.A).' },
  { kode: 'd', teks: 'Animo BRIPKA, AIPDA, dan AIPTU memakai rumus yang berbeda dari BRIGPOL (lihat halaman Animo SIP).' },
  { kode: 'e', teks: 'PENSIUN dihitung setiap tahun dari tanggal lahir + 60 tahun (Excel hanya mengisi tahun genap secara manual).' },
  { kode: 'g', teks: 'Baris rekap memakai RILL dan DSP pangkat tujuan; ± = ± tahun sebelumnya + UKP − PENSIUN (K17, menunggu konfirmasi pengguna).' },
])

// --- Tanggal ------------------------------------------------------------------------------------------------------

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/
function urai(iso) {
  const m = ISO.exec(String(iso ?? ''))
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null
}
const keIso = (t) => new Date(t).toISOString().slice(0, 10)

/** Excel DATE(y, m, d) dengan limpahan (Date.UTC); tanpa Date lokal. */
export function tanggalExcel(y, m, d) {
  return keIso(Date.UTC(y, m - 1, d))
}

/** DATE(YEAR(iso)+n, MONTH(iso), DAY(iso)) — limpahan seperti Excel (T8, K38). */
export function tambahTahunExcel(iso, n) {
  const t = urai(iso)
  return t ? tanggalExcel(t.y + n, t.m, t.d) : null
}

/** DATE(YEAR(iso), MONTH(iso)+n, DAY(iso)) — limpahan yang sama (bintara: MDDP×12 − bulan percepatan). */
export function tambahBulanExcel(iso, n) {
  const t = urai(iso)
  return t ? tanggalExcel(t.y, t.m + n, t.d) : null
}

/** K1b: periode UKP (1 Jan / 1 Jul) pada atau setelah `iso`. */
export function periodeBerikut(iso) {
  const t = urai(iso)
  if (!t) return null
  if (t.m === 1 && t.d === 1) return `${t.y}-01-01`
  if (t.m < 7 || (t.m === 7 && t.d === 1)) return `${t.y}-07-01`
  return `${t.y + 1}-01-01`
}

/** Periode sah: tanggal 1 Januari atau 1 Juli, tahun 2000–2100. */
export function periodeSah(iso) {
  const t = urai(iso)
  return !!t && t.d === 1 && (t.m === 1 || t.m === 7) && t.y >= 2000 && t.y <= 2100 && tanggalExcel(t.y, t.m, t.d) === iso
}

const maks = (a, b) => (a >= b ? a : b) // ISO 'YYYY-MM-DD' terurut secara leksikal

// --- Eselon -------------------------------------------------------------------------------------------------------

/** Peringkat (0 = tertinggi). Minimal tanpa sub-angka ("III.B") = sub-angka TERENDAH-nya. null bila tidak dikenal. */
export function peringkatEselon(e) {
  const i = ESELON.indexOf(e)
  if (i >= 0) return i
  let r = null
  ESELON.forEach((x, j) => { if (x.startsWith(`${e}.`)) r = j })
  return r
}

/**
 * M3: Nivelering teks bebas → kode ESELON ('IIIB2', 'III.B.2', 'III B 2', 'iii-b-2' → 'III.B.2'). Bentuk tanpa sub-angka
 * yang menjadi awalan daftar ('III.B', 'II.B') ikut sah. null bila kosong atau tidak dikenali.
 */
export function normEselon(teks) {
  const t = String(teks ?? '').toUpperCase().replace(/[\s.\-/]+/g, '')
  const m = /^(IV|V|I{1,3})([AB])([1-9])?$/.exec(t)
  if (!m) return null
  const kode = [m[1], m[2], m[3]].filter(Boolean).join('.')
  return ESELON.includes(kode) || (!m[3] && ESELON.some((x) => x.startsWith(`${kode}.`))) ? kode : null
}

/**
 * K3: dari Nivelering → 'memenuhi' | 'belum' | 'kosong' (belum diisi) | 'tidak_dikenal' (teks bukan eselon);
 * null bila tidak ada syarat. Tidak menggeser tanggal.
 */
export function syaratEselon(nivelering, minimal) {
  if (!minimal) return null
  if (String(nivelering ?? '').trim() === '') return 'kosong'
  const e = normEselon(nivelering)
  if (!e) return 'tidak_dikenal'
  const a = peringkatEselon(e); const b = peringkatEselon(minimal)
  return a <= b ? 'memenuhi' : 'belum'
}

// --- Prediksi perwira ---------------------------------------------------------------------------------------------

export function aturanUntuk(pangkat, pendidikan) {
  const f = fiturPendidikan(pendidikan)
  return ATURAN_UKP.find((a) => a.pangkat === pangkat && a.cocok(f)) ?? null
}

/**
 * R8: kekurangan data pendidikan (terpisah dari `kurang[]`, yang tetap berarti "tanggal tidak bisa dihitung").
 * `dikumStatus` bila dikum S2/S3, status kosong, dan cabang terpilih belum cabang terbaik pangkat itu.
 * `dikumAkreditasi` bila S2/S3 Non Dinas dengan akreditasi kosong.
 */
function kurangPendidikanDari(pangkat, aturan, p) {
  const out = []
  const j = jenjangDikum(p.dikum)
  if (j !== 2 && j !== 3) return out
  const terbaik = ATURAN_UKP.find((a) => a.pangkat === pangkat)
  if (!p.dikumStatus && aturan && aturan !== terbaik) out.push('dikumStatus')
  if (p.dikumStatus === 'Non Dinas' && !p.dikumAkreditasi) out.push('dikumAkreditasi')
  return out
}

/**
 * Prediksi satu perwira. Masukan tanggal ISO 'YYYY-MM-DD' atau kosong.
 * → { cabang, dasarMdp, mdp, mddp, tmtBerikutnya, tahunBerikutnya, pangkatTujuan, keterangan, kurang[],
 *     kurangPendidikan[], eselon (hasil normEselon), eselonMinimal, syaratEselon }
 */
export function prediksiUkp({ pangkat, dikbangAkhir, dikum, dikumStatus = '', dikumAkreditasi = '', nivelering = '',
  tmtMds, tmtPangkatPerwira, tmtPangkatTerakhir }) {
  const pangkatTujuan = TRANSISI.find(([a]) => a === pangkat)?.[1] ?? null
  const pendidikan = { dikbangAkhir, dikum, dikumStatus, dikumAkreditasi }
  const aturan = PANGKAT_UKP.includes(pangkat) ? aturanUntuk(pangkat, pendidikan) : null
  const eselonMinimal = ESELON_MINIMAL[pangkatTujuan] ?? null
  const kosong = { cabang: aturan?.cabang ?? null, dasarMdp: null, mdp: null, mddp: null, tmtBerikutnya: null,
    tahunBerikutnya: null, pangkatTujuan, kurang: [], kurangPendidikan: kurangPendidikanDari(pangkat, aturan, pendidikan),
    eselon: normEselon(nivelering), eselonMinimal, syaratEselon: syaratEselon(nivelering, eselonMinimal) }
  if (!aturan || aturan.tidakBisa) return { ...kosong, keterangan: 'tidak_bisa' }

  const mds = urai(tmtMds) ? tmtMds : ''
  const dasarMdp = mds ? 'tmtMds' : urai(tmtPangkatPerwira) ? 'tmtPangkatPerwira' : null
  const kurang = []
  if (!dasarMdp) kurang.push('tmtPangkatPerwira')
  if (!urai(tmtPangkatTerakhir)) kurang.push('tmtPangkatTerakhir')
  if (kurang.length) return { ...kosong, dasarMdp, kurang, keterangan: 'data_kurang' }

  const mdp = tambahTahunExcel(mds || tmtPangkatPerwira, aturan.mdp)
  const mddp = tambahTahunExcel(tmtPangkatTerakhir, aturan.mddp)
  const tmtBerikutnya = periodeBerikut(maks(mdp, mddp))
  return { ...kosong, dasarMdp, mdp, mddp, tmtBerikutnya, tahunBerikutnya: Number(tmtBerikutnya.slice(0, 4)),
    keterangan: 'ok' }
}

/**
 * Rekap kiri REKAP JUMLAH UKP (K17, menunggu konfirmasi pengguna). MURNI.
 * prediksi: [{pangkat, tahunBerikutnya, keterangan}] · rill: {kodeTujuan: n} · dsp: {kodeTujuan: {jumlah, version}}
 * pensiun: {kodeTujuan: {tahun: n}} · tahun: [Y…]
 * Baris asal→tujuan: selisih0 = rill(tujuan) − dsp(tujuan) (null bila DSP belum diisi);
 * selisihY = selisih(Y−1) + ukp(asal, Y) − pensiun(tujuan, Y).
 */
export function rekapUkp({ prediksi, rill, dsp, pensiun, tahun }) {
  return TRANSISI.map(([asal, tujuan]) => {
    const r = rill[tujuan] ?? 0
    const d = dsp[tujuan] ?? null
    let selisih = d ? r - d.jumlah : null
    const perTahun = tahun.map((y) => {
      const ukp = prediksi.filter((p) => p.pangkat === asal && p.keterangan === 'ok' && p.tahunBerikutnya === y).length
      const pen = pensiun[tujuan]?.[y] ?? 0
      selisih = selisih === null ? null : selisih + ukp - pen
      return { tahun: y, ukp, pensiun: pen, selisih }
    })
    return { transisi: `${asal}>${tujuan}`, asal, tujuan, rill: r, dsp: d ? d.jumlah : null, dspVersion: d ? d.version : 0,
      selisih: d ? r - d.jumlah : null, perTahun }
  })
}

// --- Bintara (K4, K6) ---------------------------------------------------------------------------------------------

/** [asal, tujuan, MDDP tahun]; AIPTU → IPDA lewat SIP/Animo (R5H34), bukan UKP reguler. */
export const TRANSISI_BINTARA = Object.freeze([
  ['BRIPDA', 'BRIPTU', 5], ['BRIPTU', 'BRIGPOL', 5], ['BRIGPOL', 'BRIPKA', 6], ['BRIPKA', 'AIPDA', 6], ['AIPDA', 'AIPTU', 5],
])
export const PANGKAT_BINTARA = Object.freeze(TRANSISI_BINTARA.map(([a]) => a))
export const PERCEPATAN_DIKJUR_BULAN = 6
export const PERCEPATAN_IJAZAH_BULAN = 12
export const PERCEPATAN_MAKS_BULAN = 18

export const CATATAN_BINTARA = Object.freeze([
  { kode: 'b1', teks: 'MDDP bintara dihitung dari TMT pangkat terakhir; tanggal UKP = periode 1 Januari atau 1 Juli pada atau setelahnya.' },
  { kode: 'b2', teks: 'Percepatan (Perpol 11/2018 Pasal 16 ayat 3) berlaku sekali dalam golongan bintara dan kumulatif: Dikjur ≥ 1 bulan = 6 bulan; ijazah S1/S2/S3 akreditasi minimal B = 1 tahun; paling banyak 1,5 tahun.' },
  { kode: 'b3', teks: 'Percepatan yang sudah dipakai ditandai di Master Personel dan tidak dihitung lagi.' },
])

/**
 * Prediksi satu bintara (MURNI).
 * → { pangkatTujuan, mddp, tmtReguler, percepatan:{dikjur, ijazah, bulan}, tmtPercepatan, keterangan, kurang[] }
 */
export function prediksiBintara({ pangkat, tmtPangkatTerakhir, dikum, dikumAkreditasi = '', dikjur = '',
  percepatanDikjurDipakai = false, percepatanIjazahDipakai = false }) {
  const t = TRANSISI_BINTARA.find(([a]) => a === pangkat)
  if (!t) return { pangkatTujuan: null, mddp: null, tmtReguler: null, percepatan: { dikjur: false, ijazah: false, bulan: 0 },
    tmtPercepatan: null, keterangan: 'tidak_bisa', kurang: [] }
  const [, pangkatTujuan, mddp] = t
  const j = jenjangDikum(dikum)
  const pDikjur = String(dikjur ?? '').trim() !== '' && !percepatanDikjurDipakai
  const pIjazah = (j === 1 || j === 2 || j === 3) && (dikumAkreditasi === 'A' || dikumAkreditasi === 'B') && !percepatanIjazahDipakai
  const bulan = Math.min(PERCEPATAN_MAKS_BULAN, (pDikjur ? PERCEPATAN_DIKJUR_BULAN : 0) + (pIjazah ? PERCEPATAN_IJAZAH_BULAN : 0))
  const percepatan = { dikjur: pDikjur, ijazah: pIjazah, bulan }
  if (!urai(tmtPangkatTerakhir)) {
    return { pangkatTujuan, mddp: null, tmtReguler: null, percepatan, tmtPercepatan: null, keterangan: 'data_kurang',
      kurang: ['tmtPangkatTerakhir'] }
  }
  const mddpTanggal = tambahTahunExcel(tmtPangkatTerakhir, mddp)
  return {
    pangkatTujuan, mddp: mddpTanggal, tmtReguler: periodeBerikut(mddpTanggal), percepatan,
    tmtPercepatan: bulan > 0 ? periodeBerikut(tambahBulanExcel(tmtPangkatTerakhir, mddp * 12 - bulan)) : null,
    keterangan: 'ok', kurang: [],
  }
}

// --- Daftar periksa berkas (K5, R24: label disalin verbatim dari panduan/) ----------------------------------------

export const BERKAS_PERWIRA = Object.freeze([
  { kode: 'p01', label: 'Riwayat hidup singkat' },
  { kode: 'p02', label: 'SMK dengan kriteria minimal "Baik" selama 1 tahun' },
  { kode: 'p03', label: 'Skep/Kep pengangkatan pertama menjadi anggota Polri' },
  { kode: 'p04', label: 'Skep/Kep pengangkatan pertama sebagai perwira (dari Presiden dan Kapolri)' },
  { kode: 'p05', label: 'Skep/Kep pangkat terakhir' },
  { kode: 'p06', label: 'Skep/Kep penetapan gaji terakhir' },
  { kode: 'p07', label: 'Skep/Kep jabatan terakhir' },
  { kode: 'p08', label: 'Sprinlak jabatan terakhir' },
  { kode: 'p09', label: 'Ijazah Dikpolri terakhir' },
  { kode: 'p10', label: 'Ijazah Dikum terakhir' },
  { kode: 'p11', label: 'SKHP' },
  { kode: 'p12', label: 'Surat keterangan lulus uji beladiri Polri (bagi PAMA)', khususPama: true },
])
export const BERKAS_BINTARA = Object.freeze([
  { kode: 'b01', label: 'Riwayat hidup singkat' },
  { kode: 'b02', label: 'SMK dengan kriteria minimal "Baik" selama 1 tahun' },
  { kode: 'b03', label: 'Skep/Kep pengangkatan pertama menjadi anggota Polri' },
  { kode: 'b04', label: 'Skep/Kep pangkat terakhir' },
  { kode: 'b05', label: 'Skep/Kep kenaikan gaji berkala terakhir' },
  { kode: 'b06', label: 'Ijazah Dikpolri terakhir + transkrip' },
  { kode: 'b07', label: 'Ijazah Dikum terakhir + transkrip (legalisir kampus)' },
  { kode: 'b08', label: 'Akreditasi BAN-PT minimal B (bagi yang menggunakan ijazah S1, S2, S3)' },
  { kode: 'b09', label: 'Ijazah Dikjur (bagi yang dipersyaratkan)' },
  { kode: 'b10', label: 'SKHP/Litpers ke Bidpropam' },
  { kode: 'b11', label: 'Surat keterangan lulus uji beladiri Polri & TKJ' },
])
export const STATUS_BERKAS = Object.freeze(['ada', 'belum', 'tidak_perlu'])

/** Golongan calon UKP menurut pangkat asal; null bila bukan calon (Polri Aktif IPDA–AKBP / BRIPDA–AIPDA). */
export function golonganUkp(pangkat) {
  if (PANGKAT_UKP.includes(pangkat)) return 'perwira'
  if (PANGKAT_BINTARA.includes(pangkat)) return 'bintara'
  return null
}

/** R14: butir p12 untuk PAMEN tampil terkunci "Tidak perlu". → [{kode, label, terkunci}] atau null. */
export function daftarBerkas(pangkat) {
  const g = golonganUkp(pangkat)
  if (!g) return null
  const pamen = g === 'perwira' && !PANGKAT_PAMA.includes(pangkat)
  return (g === 'perwira' ? BERKAS_PERWIRA : BERKAS_BINTARA)
    .map((b) => ({ kode: b.kode, label: b.label, terkunci: !!(b.khususPama && pamen) }))
}
