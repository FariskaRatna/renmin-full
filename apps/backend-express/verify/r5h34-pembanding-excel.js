/**
 * R5H34 K37: pembanding aturan sistem ↔ nilai cache rumus Excel. MURNI (tanpa DB/API).
 *
 *   node verify/r5h34-pembanding-excel.js "../../panduan/DATABASE KGB, SL, UKP - DUMMY.xlsx"
 *   docker compose … run --rm -v "$PWD/panduan:/panduan:ro" --entrypoint node harness \
 *     verify/r5h34-pembanding-excel.js "/panduan/DATABASE KGB, SL, UKP - DUMMY.xlsx"
 *
 * - DATA UKP: masukan (C, H, I, K, L, M) dibaca dari sheet itu sendiri → prediksiUkp → dibandingkan dengan cache
 *   N (MDP), O (MDDP), P (TMT pangkat berikutnya). Target beda = 0. Baris yang sistem nilai `data_kurang` (Excel
 *   menghasilkan tanggal 190x/#VALUE! dari sel kosong/teks, T16) dilaporkan terpisah.
 * - ANIMO SIP: dibaca dengan pembaca impor Animo → rekapAnimo(…, 2027) → dibandingkan dengan cache AB3:AI6 dan
 *   tabel kanan REKAP JUMLAH UKP (S3:Z6). BRIGPOL wajib 63/62/92/127/66/29/59/3.
 * - REKAP kiri, kolom UKP 2027–2030 (E/G/J/L baris 4–8) ↔ jumlah prediksi per pangkat asal per tahun.
 * Exit 1 bila ada beda.
 */
import { readFileSync } from 'node:fs'

import { bacaXlsx } from '../src/http/xlsx-baca.js'
import { bacaAnimo } from '../src/modules/subbagsumda/animo-impor.js'
import { rekapAnimo } from '../src/modules/subbagsumda/animo-aturan.js'
import { TRANSISI, prediksiUkp } from '../src/modules/subbagsumda/ukp-aturan.js'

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
const kat = { sama: 0, beda: [], dataKurang: 0 }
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
  const sama = p.keterangan === 'tidak_bisa'
    ? xN === 'TIDAK BISA'
    : p.mdp === xN && p.mddp === xO && p.tmtBerikutnya === xP
  if (sama) kat.sama++
  else kat.beda.push(`baris ${n}: sistem ${p.keterangan} ${p.mdp}/${p.mddp}/${p.tmtBerikutnya} · Excel ${xN}/${xO}/${xP}`)
}
console.log(`  ${prediksi.length} baris · sama ${kat.sama} · data_kurang (T16) ${kat.dataKurang} · beda ${kat.beda.length}`)
for (const b of kat.beda.slice(0, 20)) console.log(`    ${b}`)
cek(kat.beda.length === 0, 'DATA UKP: MDP/MDDP/TMT berikutnya sama dengan Excel', `${kat.beda.length} beda`)

// ---- REKAP kiri: kolom UKP ----
console.log('REKAP JUMLAH UKP (kiri, kolom UKP)')
const rekap = bacaXlsx(buf, { sheet: 'REKAP JUMLAH UKP' })
for (const [i, [asal]] of TRANSISI.entries()) {
  const row = rekap.rows.get(4 + i)
  for (const [kol, y] of [[5, 2027], [7, 2028], [10, 2029], [12, 2030]]) {
    const sistem = prediksi.filter((p) => p.pangkat === asal && p.keterangan === 'ok' && p.tahunBerikutnya === y).length
    const excel = angka(row?.get(kol))
    cek(sistem === excel, `UKP ${asal} ${y}`, `sistem ${sistem} · Excel ${excel}`)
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

console.log(gagal ? `\nPEMBANDING GAGAL — ${gagal} beda.` : '\nPEMBANDING LULUS — sistem sama dengan rumus Excel.')
process.exit(gagal ? 1 : 0)
