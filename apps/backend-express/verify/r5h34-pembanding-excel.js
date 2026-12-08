/**
 * R5H34 K37: pembanding aturan sistem ↔ nilai cache rumus Excel. MURNI (tanpa DB/API).
 *
 *   node verify/r5h34-pembanding-excel.js "../../panduan/DATABASE KGB, SL, UKP - DUMMY.xlsx"
 *   docker compose … run --rm -v "$PWD/panduan:/panduan:ro" --entrypoint node harness \
 *     verify/r5h34-pembanding-excel.js "/panduan/DATABASE KGB, SL, UKP - DUMMY.xlsx"
 *
 * - DATA UKP (R5H42, DEVIATIONS C22): sistem kini mengikuti Pedoman Cek UKP, bukan rumus Excel. Pembanding menjadi
 *   dua lapis: (1) `excelLama` = salinan rumus R5H34 harus tetap sama persis dengan cache N/O/P (bukti bahwa rujukan
 *   pembanding benar); (2) setiap selisih sistem ↔ Excel dikelompokkan ke satu sebab yang dikenal (`sebabBeda`).
 *   GAGAL hanya bila ada selisih tanpa sebab. Hitungan per sebab = bahan C22/K1d. Baris `data_kurang` (T16) terpisah.
 * - ANIMO SIP: dibaca dengan pembaca impor Animo → rekapAnimo(…, 2027) → dibandingkan dengan cache AB3:AI6 dan
 *   tabel kanan REKAP JUMLAH UKP (S3:Z6). BRIGPOL wajib 63/62/92/127/66/29/59/3.
 * - REKAP kiri, kolom UKP 2027–2030 (E/G/J/L baris 4–8): sejak R5H42 hanya DILAPORKAN (angkanya bergeser menurut K1).
 * Exit 1 bila ada beda pada Animo, pada `excelLama`, atau selisih UKP tanpa sebab.
 */
import { readFileSync } from 'node:fs'

import { bacaXlsx } from '../src/http/xlsx-baca.js'
import { bacaAnimo } from '../src/modules/subbagsumda/animo-impor.js'
import { rekapAnimo } from '../src/modules/subbagsumda/animo-aturan.js'
import { TRANSISI, fiturPendidikan, normSyarat, prediksiUkp, tambahTahunExcel } from '../src/modules/subbagsumda/ukp-aturan.js'

/**
 * Rumus Excel DATA UKP apa adanya (R5H34 K2/K14a–c), dipertahankan HANYA di pembanding ini sebagai rujukan selisih.
 * Bukan kode aplikasi lagi (R5H42 K1).
 */
const L_SESPIM_AKBP = ['SESPIMMEN', 'PKN TK II', 'DIKLATPIM TK.II', 'SESKO AD']
const L_SESPIM_KOMPOL = ['SESPIMMEN', 'PKN TK II', 'DIKLATPIM TK.II', 'SESKO TNI']
const L_PTIK = ['PTIK', 'S1 STIK PTIK', 'SESPIMMA', 'PKN TK III', 'DIKLATPIM TK.III']
const L_S2 = { dikbang: ['S2 STIK PTIK'], dikum: ['S3'] }
const L_ATURAN = [
  { pangkat: 'AKBP', cabang: 'sespim', dikbang: L_SESPIM_AKBP, mdp: 21, mddp: 4 },
  { pangkat: 'AKBP', cabang: 's2_s3', ...L_S2, mdp: 27, mddp: 8 },
  { pangkat: 'AKBP', cabang: 'lain', tidakBisa: true },
  { pangkat: 'KOMPOL', cabang: 'sespim', dikbang: L_SESPIM_KOMPOL, mdp: 17, mddp: 4 },
  { pangkat: 'KOMPOL', cabang: 's2_s3', ...L_S2, mdp: 19, mddp: 6 },
  { pangkat: 'KOMPOL', cabang: 'ptik', dikbang: L_PTIK, mdp: 21, mddp: 8 },
  { pangkat: 'KOMPOL', cabang: 'lain', mdp: 27, mddp: 10 },
  { pangkat: 'AKP', cabang: 's2_s3', ...L_S2, mdp: 13, mddp: 5 },
  { pangkat: 'AKP', cabang: 'ptik', dikbang: L_PTIK, mdp: 13, mddp: 5 },
  { pangkat: 'AKP', cabang: 'dikum_s2', dikum: ['S2'], mdp: 15, mddp: 7 },
  { pangkat: 'AKP', cabang: 'lain', mdp: 17, mddp: 9 },
  { pangkat: 'IPTU', cabang: 'semua', mdp: 8, mddp: 4 },
  { pangkat: 'IPDA', cabang: 'semua', mdp: 4, mddp: 4, mddpIpda: true },
]
const hariDari = (iso) => Number(iso.slice(8, 10))
function excelLama({ pangkat, dikbangAkhir, dikum, tmtMds, tmtPangkatPerwira, tmtPangkatTerakhir }) {
  const kb = normSyarat(dikbangAkhir); const km = normSyarat(dikum)
  const a = L_ATURAN.find((x) => x.pangkat === pangkat && ((!x.dikbang && !x.dikum) || x.dikbang?.includes(kb) || x.dikum?.includes(km)))
  if (!a || a.tidakBisa) return { cabang: a?.cabang ?? null, keterangan: 'tidak_bisa' }
  const mdp = tambahTahunExcel(tmtMds || tmtPangkatPerwira, a.mdp)
  const mddp = a.mddpIpda && tmtMds
    ? (() => { const d = new Date(Date.UTC(Number(tmtMds.slice(0, 4)) + a.mddp, Number(tmtMds.slice(5, 7)) - 1, hariDari(tmtPangkatTerakhir))); return d.toISOString().slice(0, 10) })()
    : tambahTahunExcel(tmtPangkatTerakhir, a.mddp)
  const [ya, ma] = [Number(mdp.slice(0, 4)), Number(mdp.slice(5, 7))]; const [yb, mb] = [Number(mddp.slice(0, 4)), Number(mddp.slice(5, 7))]
  const pilih = ya !== yb ? (ya > yb ? mdp : mddp) : (ma > mb ? mdp : mddp)
  const y = Number(pilih.slice(0, 4)); const m = Number(pilih.slice(5, 7))
  const tmt = m < 3 ? `${y}-01-01` : m < 9 ? `${y}-07-01` : `${y + 1}-01-01`
  return { cabang: a.cabang, keterangan: 'ok', mdp, mddp, tmtBerikutnya: tmt }
}

/** R5H42 § 7.3: satu sebab per selisih, urut dari yang paling menentukan. null = tanpa sebab (GAGAL). */
function sebabBeda(masuk, lama, baru) {
  if (lama.cabang !== baru.cabang || lama.keterangan !== baru.keterangan) {
    const f = fiturPendidikan(masuk)
    // K1a: satu daftar setara Sespimmen (juga baris 1 AKP → KOMPOL), ditambah SPESIALIS/SUB SPESIALIS (R5).
    if (f.sespim || (f.stik && baru.cabang === 'ptik')) return 'K1a_sespim'
    if (baru.cabang === 's2_non_dinas') return 's2_non_dinas'
    if (['s2_s3', 'dikum_s2'].includes(lama.cabang)) return 'pendidikan_kurang'
    return null
  }
  if (lama.keterangan !== 'ok') return null
  if (lama.mddp !== baru.mddp) return masuk.pangkat === 'IPDA' && masuk.tmtMds ? 'K14c_ipda' : null
  if (lama.tmtBerikutnya !== baru.tmtBerikutnya) {
    const syarat = baru.mdp > baru.mddp ? baru.mdp : baru.mddp
    const bulan = Number(syarat.slice(5, 7))
    if (bulan <= 2) return 'periode_jan_feb'
    if (bulan === 7 || bulan === 8) return 'periode_jul_agu'
    return null
  }
  return null
}

const path = process.argv[2]
if (!path) { console.error('pakai: node verify/r5h34-pembanding-excel.js <berkas.xlsx>'); process.exit(2) }
const buf = readFileSync(path)
let gagal = 0
const cek = (ok, label, detail = '') => { if (!ok) gagal++; console.log(`  ${ok ? 'OK   ' : 'BEDA '} ${label}${detail ? ` — ${detail}` : ''}`) }

const serialKeIso = (n) => new Date(Math.round((Number(n) - 25569) * 86400000)).toISOString().slice(0, 10)
function tanggal(c) {
  if (!c || c.v === '') return ''
  if (c.num) return serialKeIso(c.v)
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(c.v)
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : `TEKS:${c.v}`
}
const nilai = (c) => (!c ? '' : c.galat ? '#ERR' : c.num ? serialKeIso(c.v) : c.v)
const angka = (c) => (c && c.num ? Number(c.v) : c?.v === '-' ? 0 : NaN)

// ---- DATA UKP ----
console.log('DATA UKP (prediksi perwira)')
const ukp = bacaXlsx(buf, { sheet: 'DATA UKP' })
const kat = { sama: 0, beda: [], dataKurang: 0, lamaBeda: [], sebab: {} }
const prediksi = []
for (const [n, row] of ukp.rows) {
  if (n === 1) continue
  const g = (k) => row.get(k)
  const pangkat = g(3)?.v ?? ''
  if (!pangkat) continue
  const masuk = { pangkat, tmtPangkatTerakhir: tanggal(g(8)), tmtPangkatPerwira: tanggal(g(9)), dikbangAkhir: g(11)?.v ?? '',
    tmtMds: tanggal(g(12)), dikum: g(13)?.v ?? '' }
  const p = prediksiUkp(masuk)
  prediksi.push({ pangkat, ...p })
  const [xN, xO, xP] = [nilai(g(14)), nilai(g(15)), nilai(g(16))]
  if (p.keterangan === 'data_kurang') { kat.dataKurang++; continue }
  const samaDgn = (h) => (h.keterangan === 'tidak_bisa' ? xN === 'TIDAK BISA' : h.mdp === xN && h.mddp === xO && h.tmtBerikutnya === xP)
  const lama = excelLama(masuk)
  if (!samaDgn(lama)) kat.lamaBeda.push(`baris ${n}: rujukan ${lama.keterangan} ${lama.mdp}/${lama.mddp}/${lama.tmtBerikutnya} · Excel ${xN}/${xO}/${xP}`)
  if (samaDgn(p)) { kat.sama++; continue }
  const sebab = sebabBeda(masuk, lama, p)
  kat.sebab[sebab ?? 'TANPA_SEBAB'] = (kat.sebab[sebab ?? 'TANPA_SEBAB'] ?? 0) + 1
  if (!sebab) kat.beda.push(`baris ${n}: sistem ${p.keterangan} ${p.cabang} ${p.mdp}/${p.mddp}/${p.tmtBerikutnya} · Excel ${xN}/${xO}/${xP}`)
}
console.log(`  ${prediksi.length} baris · sama ${kat.sama} · data_kurang (T16) ${kat.dataKurang} · selisih per sebab ${JSON.stringify(kat.sebab)}`)
for (const b of kat.lamaBeda.slice(0, 10)) console.log(`    ${b}`)
cek(kat.lamaBeda.length === 0, 'DATA UKP: rujukan excelLama sama persis dengan cache Excel', `${kat.lamaBeda.length} beda`)
for (const b of kat.beda.slice(0, 20)) console.log(`    ${b}`)
cek(kat.beda.length === 0, 'DATA UKP: setiap selisih sistem (pedoman) ↔ Excel punya sebab yang dikenal (C22)', `${kat.beda.length} tanpa sebab`)

// ---- REKAP kiri: kolom UKP ----
console.log('REKAP JUMLAH UKP (kiri, kolom UKP) — hanya dilaporkan sejak R5H42 (K1d)')
const rekap = bacaXlsx(buf, { sheet: 'REKAP JUMLAH UKP' })
for (const [i, [asal]] of TRANSISI.entries()) {
  const row = rekap.rows.get(4 + i)
  for (const [kol, y] of [[5, 2027], [7, 2028], [10, 2029], [12, 2030]]) {
    const sistem = prediksi.filter((p) => p.pangkat === asal && p.keterangan === 'ok' && p.tahunBerikutnya === y).length
    const excel = angka(row?.get(kol))
    console.log(`  ${sistem === excel ? 'sama ' : 'geser'} UKP ${asal} ${y} — sistem ${sistem} · Excel ${excel}`)
  }
}

// ---- ANIMO SIP ----
console.log('ANIMO SIP (rekap animo)')
const animo = bacaAnimo(buf, { sheet: 'ANIMO SIP' })
const sah = animo.hasil.filter((h) => !h.galat).map((h) => h.isi)
console.log(`  ${animo.hasil.length} baris data · ${sah.length} sah · ${animo.hasil.length - sah.length} galat`)
const ra = rekapAnimo(sah, 2027)
const sheetAnimo = bacaXlsx(buf, { sheet: 'ANIMO SIP' })
for (const [i, b] of ra.baris.entries()) {
  const excelAnimo = Array.from({ length: 8 }, (_, k) => angka(sheetAnimo.rows.get(3 + i)?.get(28 + k)))
  const excelRekap = Array.from({ length: 8 }, (_, k) => angka(rekap.rows.get(3 + i)?.get(19 + k)))
  cek(JSON.stringify(b.perTahun) === JSON.stringify(excelAnimo), `animo ${b.pangkat} vs ANIMO SIP!AB:AI`, `sistem ${b.perTahun} · Excel ${excelAnimo}`)
  cek(JSON.stringify(b.perTahun) === JSON.stringify(excelRekap), `animo ${b.pangkat} vs REKAP!S:Z`, `Excel ${excelRekap}`)
}
cek(ra.baris[0].perTahun.join('/') === '63/62/92/127/66/29/59/3', 'BRIGPOL 63/62/92/127/66/29/59/3', ra.baris[0].perTahun.join('/'))
console.log(`  di luar rekap: ${JSON.stringify(ra.diLuar)}`)

console.log(gagal ? `\nPEMBANDING GAGAL — ${gagal} beda.` : '\nPEMBANDING LULUS — Animo sama dengan Excel; selisih UKP seluruhnya ber-sebab (C22).')
process.exit(gagal ? 1 : 0)
