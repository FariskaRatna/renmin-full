/**
 * R5H34: aturan prediksi UKP perwira — MURNI (tanpa DB), disalin dari rumus Excel sheet DATA UKP kolom N/O/P
 * (`panduan/DATABASE KGB, SL, UKP - DUMMY.xlsx`, teks <f> diekstrak 2026-12-04). K2: persis Excel; keanehan
 * dipertahankan dan ditanyakan ke user (K14 a–f, DEVIATIONS C16). K15: aturan di kode, bukan di UI.
 *
 * Ringkasan rumus Excel:
 *  N (MDP)  = DATE(YEAR(tgl)+a, MONTH(tgl), DAY(tgl)), tgl = IF(TMT MDS="", TMT perwira, TMT MDS)
 *  O (MDDP) = DATE(YEAR(H)+b, MONTH(H), DAY(H)), H = TMT pangkat terakhir;
 *             IPDA dengan TMT MDS terisi: DATE(YEAR(L)+4, MONTH(L), DAY(H))                         (K14c)
 *  P        = bandingkan N dan O per TAHUN lalu BULAN (hari diabaikan; bulan sama → O), lalu bulatkan:
 *             bulan < 3 → 1 Jan tahun itu · 3–8 → 1 Jul · 9–12 → 1 Jan tahun berikutnya                (K14b)
 * DATE Excel MELIMPAH (29 Feb + 1 tahun → 1 Mar; hari 31 di bulan 30 hari → tanggal 1 bulan berikutnya),
 * berbeda dengan pensiunDariLahir (jepit, R5H33 K32) — T8/K38.
 */

export const PANGKAT_UKP = Object.freeze(['IPDA', 'IPTU', 'AKP', 'KOMPOL', 'AKBP'])
/** [asal, tujuan]; kode rank master (021): KOMBES, bukan "KOMBES POL" (T7). */
export const TRANSISI = Object.freeze([['IPDA', 'IPTU'], ['IPTU', 'AKP'], ['AKP', 'KOMPOL'], ['KOMPOL', 'AKBP'], ['AKBP', 'KOMBES']])
export const PANGKAT_DSP = Object.freeze(TRANSISI.map(([, t]) => t))

const SESPIM_AKBP = ['SESPIMMEN', 'PKN TK II', 'DIKLATPIM TK.II', 'SESKO AD'] //    K14a: AD
const SESPIM_KOMPOL = ['SESPIMMEN', 'PKN TK II', 'DIKLATPIM TK.II', 'SESKO TNI'] // K14a: TNI
const PTIK = ['PTIK', 'S1 STIK PTIK', 'SESPIMMA', 'PKN TK III', 'DIKLATPIM TK.III']
const S2 = { dikbang: ['S2 STIK PTIK'], dikum: ['S3'] }

/** Urutan = urutan IF bertingkat Excel; cabang pertama yang cocok menang. */
export const ATURAN_UKP = Object.freeze([
  { pangkat: 'AKBP', cabang: 'sespim', dikbang: SESPIM_AKBP, mdp: 21, mddp: 4 },
  { pangkat: 'AKBP', cabang: 's2_s3', ...S2, mdp: 27, mddp: 8 },
  { pangkat: 'AKBP', cabang: 'lain', tidakBisa: true },
  { pangkat: 'KOMPOL', cabang: 'sespim', dikbang: SESPIM_KOMPOL, mdp: 17, mddp: 4 },
  { pangkat: 'KOMPOL', cabang: 's2_s3', ...S2, mdp: 19, mddp: 6 },
  { pangkat: 'KOMPOL', cabang: 'ptik', dikbang: PTIK, mdp: 21, mddp: 8 },
  { pangkat: 'KOMPOL', cabang: 'lain', mdp: 27, mddp: 10 },
  { pangkat: 'AKP', cabang: 's2_s3', ...S2, mdp: 13, mddp: 5 },
  { pangkat: 'AKP', cabang: 'ptik', dikbang: PTIK, mdp: 13, mddp: 5 }, // K14f: sama dengan s2_s3
  { pangkat: 'AKP', cabang: 'dikum_s2', dikum: ['S2'], mdp: 15, mddp: 7 },
  { pangkat: 'AKP', cabang: 'lain', mdp: 17, mddp: 9 },
  { pangkat: 'IPTU', cabang: 'semua', mdp: 8, mddp: 4 },
  { pangkat: 'IPDA', cabang: 'semua', mdp: 4, mddp: 4, mddpIpda: true },
])

/** Catatan keanehan rumus yang dipertahankan (K14), ditampilkan di halaman rekap. */
export const CATATAN_ATURAN = Object.freeze([
  { kode: 'a', teks: 'Syarat SESPIM AKBP memakai "SESKO AD", sedangkan KOMPOL memakai "SESKO TNI" (rumus Excel).' },
  { kode: 'b', teks: 'Pembulatan: bulan Jan–Feb → 1 Januari tahun yang sama (bisa lebih awal dari syarat); Mar–Agu → 1 Juli; Sep–Des → 1 Januari tahun berikutnya.' },
  { kode: 'c', teks: 'MDDP IPDA dengan TMT MDS: tahun dan bulan dari TMT MDS, tetapi hari dari TMT pangkat terakhir.' },
  { kode: 'd', teks: 'Animo BRIPKA, AIPDA, dan AIPTU memakai rumus yang berbeda dari BRIGPOL (lihat halaman Animo SIP).' },
  { kode: 'e', teks: 'PENSIUN dihitung setiap tahun dari tanggal lahir + 60 tahun (Excel hanya mengisi tahun genap secara manual).' },
  { kode: 'f', teks: 'AKP dengan S2 STIK PTIK/S3 dan AKP dengan PTIK/S1 STIK/SESPIMMA/… sama-sama 13/5 tahun.' },
  { kode: 'g', teks: 'Baris rekap memakai RILL dan DSP pangkat tujuan; ± = ± tahun sebelumnya + UKP − PENSIUN (K17, menunggu konfirmasi pengguna).' },
])

/** K16: huruf besar + spasi tunggal; TANPA alias (varian tulisan jatuh ke cabang "selain itu", seperti Excel). */
export function normSyarat(s) {
  return String(s ?? '').toUpperCase().replace(/\s+/g, ' ').trim()
}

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

/** DATE(YEAR(iso)+n, MONTH(iso), hari ?? DAY(iso)) — limpahan seperti Excel (T8, K38). */
export function tambahTahunExcel(iso, n, hari = null) {
  const t = urai(iso)
  if (!t) return null
  return tanggalExcel(t.y + n, t.m, hari ?? t.d)
}

/** Pembulatan kolom P (K14b). */
export function bulatkanTmt(iso) {
  const t = urai(iso)
  if (!t) return null
  if (t.m < 3) return `${t.y}-01-01`
  if (t.m < 9) return `${t.y}-07-01`
  return `${t.y + 1}-01-01`
}

/** Pilihan kolom P: tahun lebih besar menang; tahun sama → bulan MDP > bulan MDDP ? MDP : MDDP (hari diabaikan). */
export function pilihTmt(mdp, mddp) {
  const a = urai(mdp); const b = urai(mddp)
  if (a.y !== b.y) return a.y > b.y ? mdp : mddp
  return a.m > b.m ? mdp : mddp
}

export function aturanUntuk(pangkat, dikbangAkhir, dikum) {
  const kb = normSyarat(dikbangAkhir); const km = normSyarat(dikum)
  return ATURAN_UKP.find((a) => a.pangkat === pangkat &&
    ((!a.dikbang && !a.dikum) || a.dikbang?.includes(kb) || a.dikum?.includes(km))) ?? null
}

/**
 * Prediksi satu perwira. Masukan tanggal ISO 'YYYY-MM-DD' atau kosong.
 * → { cabang, dasarMdp, mdp, mddp, tmtBerikutnya, tahunBerikutnya, pangkatTujuan, keterangan, kurang[] }
 */
export function prediksiUkp({ pangkat, dikbangAkhir, dikum, tmtMds, tmtPangkatPerwira, tmtPangkatTerakhir }) {
  const pangkatTujuan = TRANSISI.find(([a]) => a === pangkat)?.[1] ?? null
  const kosong = { cabang: null, dasarMdp: null, mdp: null, mddp: null, tmtBerikutnya: null, tahunBerikutnya: null, pangkatTujuan, kurang: [] }
  const aturan = PANGKAT_UKP.includes(pangkat) ? aturanUntuk(pangkat, dikbangAkhir, dikum) : null
  if (!aturan || aturan.tidakBisa) return { ...kosong, cabang: aturan?.cabang ?? null, keterangan: 'tidak_bisa' }

  const mds = urai(tmtMds) ? tmtMds : ''
  const dasarMdp = mds ? 'tmtMds' : urai(tmtPangkatPerwira) ? 'tmtPangkatPerwira' : null
  const kurang = []
  if (!dasarMdp) kurang.push('tmtPangkatPerwira')
  if (!urai(tmtPangkatTerakhir)) kurang.push('tmtPangkatTerakhir')
  if (kurang.length) return { ...kosong, cabang: aturan.cabang, dasarMdp, kurang, keterangan: 'data_kurang' }

  const mdp = tambahTahunExcel(mds || tmtPangkatPerwira, aturan.mdp)
  const mddp = aturan.mddpIpda && mds
    ? tambahTahunExcel(mds, aturan.mddp, urai(tmtPangkatTerakhir).d)
    : tambahTahunExcel(tmtPangkatTerakhir, aturan.mddp)
  const tmtBerikutnya = bulatkanTmt(pilihTmt(mdp, mddp))
  return { cabang: aturan.cabang, dasarMdp, mdp, mddp, tmtBerikutnya, tahunBerikutnya: Number(tmtBerikutnya.slice(0, 4)),
    pangkatTujuan, keterangan: 'ok', kurang: [] }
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
