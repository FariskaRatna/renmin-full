import { inflateRawSync } from 'node:zlib'

import { atribut, elemen, pertama, tanpa } from './xml-pindai.js'

/**
 * R5H33 (K40a): pembaca XLSX umum tanpa dependensi, untuk impor Master Personel.
 * Diturunkan dari pembaca myinterest (modules/subbagren/myinterest-xlsx.js), yang TIDAK diubah, dengan tambahan:
 *  - sheet dipilih berdasarkan NAMA (myinterest hanya membaca sheet pertama, T3);
 *  - shared string `<si/>` kosong tidak menggeser indeks (T4), teks kaya `<r><t>`, fonetik `<rPh>` dibuang;
 *  - tipe sel s / inlineStr / str (nilai cache rumus — rumus TIDAK pernah dievaluasi) / n / b / e (galat Excel);
 *  - workbook `date1904`.
 * Keamanan: tidak ada DTD/entity kustom yang diekspansi (hanya lima entity bawaan + numerik; titik kode tidak sah
 * -> bukan_xlsx), setiap entri setelah inflate <= 16 MB dan total <= 40 MB (anti zip bomb), target relasi sheet
 * dibatasi ke xl/worksheets/*.xml (tidak ada path traversal). Elemen dipindai LINEAR lewat xml-pindai.js (review
 * R5H36 W1): tag yang tidak ditutup tidak lagi membuat waktu proses kuadratik.
 */

const MAX_ENTRY = 16 << 20
const MAX_TOTAL = 40 << 20
/** R5H55: anggaran inflate baru, untuk dibagi beberapa panggilan dalam SATU permintaan (mis. nominatif + sheet KELUAR-MASUK). */
export const anggaranBaru = () => ({ sisa: MAX_TOTAL })

export class BacaError extends Error {
  constructor(code, extra = null) { super(code); this.code = code; this.extra = extra }
}
const fail = (code, extra = null) => { throw new BacaError(code, extra) }

/** Review R5H52 W1: batas jumlah `<sheet>` di workbook, diperiksa SAAT memindai (sebelum pencocokan relasi apa pun). */
export const MAKS_SHEET_WORKBOOK = 255

/** `<sheet>` workbook (maks. MAKS_SHEET_WORKBOOK, lebih → terlalu_banyak) → [{name, rid}]. */
function sheetWorkbook(wb) {
  const out = []
  for (const e of elemen(wb, 'sheet')) {
    if (out.length >= MAKS_SHEET_WORKBOOK) fail('terlalu_banyak')
    out.push({ name: unxml(atribut(e.attrs, 'name') ?? ''), rid: atribut(e.attrs, 'r:id') ?? '' })
  }
  return out
}

/** Review R5H52 W1: relasi workbook → Map(Id → Target), dibangun SEKALI (pencarian per sheet dulu kuadratik). Id ganda: yang pertama. */
function petaRelasi(relsXml) {
  const peta = new Map()
  for (const x of elemen(relsXml, 'Relationship')) {
    const id = atribut(x.attrs, 'Id')
    if (id && !peta.has(id)) peta.set(id, atribut(x.attrs, 'Target') ?? '')
  }
  return peta
}

/** Target relasi → path worksheet yang sah, atau null (tidak ada path traversal). */
function targetSheet(peta, rid) {
  let target = (rid && peta.get(rid)) || ''
  target = target.startsWith('/') ? target.slice(1) : `xl/${target}`
  return /^xl\/worksheets\/[A-Za-z0-9_]+\.xml$/.test(target) ? target : null
}

function eocdOf(buf) {
  if (buf.length < 22 || buf.readUInt32LE(0) !== 0x04034b50) fail('bukan_xlsx')
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) return i
  return fail('bukan_xlsx')
}

/** Isi entri zip yang diminta (nama -> string UTF-8). `budget` dibagi antarpemanggilan (total inflate). */
function readZip(buf, wanted, budget) {
  const eocd = eocdOf(buf)
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  const out = new Map()
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) fail('bukan_xlsx')
    const flags = buf.readUInt16LE(p + 8)
    const method = buf.readUInt16LE(p + 10); const csize = buf.readUInt32LE(p + 20); const usize = buf.readUInt32LE(p + 24)
    const nlen = buf.readUInt16LE(p + 28); const xlen = buf.readUInt16LE(p + 30); const clen = buf.readUInt16LE(p + 32)
    const off = buf.readUInt32LE(p + 42)
    if (p + 46 + nlen > buf.length) fail('bukan_xlsx')
    const name = buf.toString('utf8', p + 46, p + 46 + nlen)
    p += 46 + nlen + xlen + clen
    if (!wanted.has(name)) continue
    if (flags & 0x1) fail('bukan_xlsx') // terenkripsi
    if (usize > MAX_ENTRY || off + 30 > buf.length || buf.readUInt32LE(off) !== 0x04034b50) fail('bukan_xlsx')
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28)
    if (start + csize > buf.length) fail('bukan_xlsx')
    const raw = buf.subarray(start, start + csize)
    let data
    try {
      const sisa = Math.min(MAX_ENTRY, budget.sisa)
      if (sisa <= 0) fail('bukan_xlsx')
      data = method === 0 ? raw : method === 8 ? inflateRawSync(raw, { maxOutputLength: sisa }) : fail('bukan_xlsx')
    } catch (e) { if (e instanceof BacaError) throw e; fail('bukan_xlsx') }
    budget.sisa -= data.length
    out.set(name, data.toString('utf8'))
  }
  return out
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
function unxml(s) {
  try {
    return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) =>
      e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()])
  } catch { return fail('bukan_xlsx') } // titik kode di luar Unicode (&#x110000;)
}
const textOf = (xml) => unxml([...elemen(tanpa(xml, 'rPh'), 't')].map((e) => e.inner ?? '').join(''))

function colIndex(letters) {
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}

/**
 * R5H48 review W1/D1: daftar sheet {name, target} dari workbook.xml + rels SAJA (sharedStrings dan sheet tidak di-inflate).
 * Target dinormalkan ke `xl/worksheets/<nama>.xml`; target lain -> null. `budget` dibagi dengan bacaXlsx berikutnya.
 */
export function daftarSheet(buf, { budget = { sisa: MAX_TOTAL } } = {}) {
  const z = readZip(buf, new Set(['xl/workbook.xml', 'xl/_rels/workbook.xml.rels']), budget)
  const wb = z.get('xl/workbook.xml') ?? fail('bukan_xlsx')
  const daftar = sheetWorkbook(wb)
  const peta = petaRelasi(z.get('xl/_rels/workbook.xml.rels') ?? '')
  return daftar.map((d) => ({ name: d.name, target: targetSheet(peta, d.rid) }))
}

/**
 * Baca satu sheet berdasarkan nama. Hasil: `{sheets, sheet, date1904, rows}` dengan rows = Map(nomorBaris ->
 * Map(nomorKolom -> {v: string, num: boolean, galat: boolean})). Nilai teks di-trim; sel kosong tidak dimasukkan.
 * Sheet tidak ada -> BacaError('sheet_tidak_ditemukan', {sheets}).
 */
export function bacaXlsx(buf, { sheet: namaSheet, maxBaris = Infinity, budget = { sisa: MAX_TOTAL } } = {}) {
  // R5H48 review W1: `budget` boleh dibagi beberapa panggilan dalam SATU permintaan (pembaca beberapa sheet), sehingga
  // total inflate dibatasi per permintaan, bukan per panggilan. Bawaan = perilaku lama (40 MB per panggilan).
  const first = readZip(buf, new Set(['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml']), budget)
  const wb = first.get('xl/workbook.xml') ?? fail('bukan_xlsx')
  const pr = pertama(wb, 'workbookPr')
  const date1904 = ['1', 'true'].includes(String((pr && atribut(pr.attrs, 'date1904')) ?? '').toLowerCase())
  const daftar = sheetWorkbook(wb)
  const sheets = daftar.map((d) => d.name)
  const pilih = daftar.find((d) => d.name.trim().toUpperCase() === String(namaSheet ?? '').trim().toUpperCase())
  if (!pilih) fail('sheet_tidak_ditemukan', { sheets })
  const rels = first.get('xl/_rels/workbook.xml.rels') ?? fail('bukan_xlsx')
  const rel = (pilih.rid && [...elemen(rels, 'Relationship')].find((e) => atribut(e.attrs, 'Id') === pilih.rid)) || fail('bukan_xlsx')
  let target = atribut(rel.attrs, 'Target') || fail('bukan_xlsx')
  target = target.startsWith('/') ? target.slice(1) : `xl/${target}`
  if (!/^xl\/worksheets\/[A-Za-z0-9_]+\.xml$/.test(target)) fail('bukan_xlsx')
  const xml = readZip(buf, new Set([target]), budget).get(target) ?? fail('bukan_xlsx')
  const shared = [...elemen(first.get('xl/sharedStrings.xml') ?? '', 'si')].map((e) => (e.inner ? textOf(e.inner) : ''))

  const rows = barisSheet(xml, shared, maxBaris)
  return { sheets, sheet: pilih.name, date1904, rows }
}

/** Sel sheet -> Map(nomorBaris -> Map(nomorKolom -> {v, num, galat})). `maxBaris` = batas baris BERISI sel (per panggilan). */
function barisSheet(xml, shared, maxBaris, hitung = { n: 0 }) {
  const rows = new Map()
  for (const c of elemen(xml, 'c')) {
    const ref = /^([A-Z]{1,3})(\d+)$/.exec(atribut(c.attrs, 'r') ?? '')
    if (!ref || !c.inner) continue
    const t = atribut(c.attrs, 't')
    const type = t && /^\w+$/.test(t) ? t : 'n'
    const raw = pertama(c.inner, 'v')?.inner ?? undefined
    let v; let galat = false
    if (type === 's') v = shared[Number(raw)] ?? ''
    else if (type === 'inlineStr') v = textOf(c.inner)
    else if (raw === undefined) continue
    else if (type === 'e') { v = ''; galat = true } // #N/A, #VALUE!, dst.
    else v = unxml(raw) // n, b, str (cache hasil rumus)
    const r = Number(ref[2])
    if (!rows.has(r)) {
      if (hitung.n >= maxBaris) fail('terlalu_banyak')
      hitung.n++
      rows.set(r, new Map())
    }
    const s = String(v).trim()
    if (s !== '' || galat) rows.get(r).set(colIndex(ref[1]), { v: s, num: type === 'n', galat })
  }
  return rows
}

/**
 * R5H52 T13 (aditif): baca BANYAK sheet sekaligus. workbook.xml, rels, dan sharedStrings dibaca dan di-inflate SEKALI
 * (bacaXlsx per sheet meng-inflate sharedStrings di setiap panggilan — 50 sheet bisa menghabiskan anggaran 40 MB).
 * `pilih(nama, indeks)` memilih sheet; target sheet harus xl/worksheets/*.xml (lainnya dilewati dan dilaporkan),
 * target yang sama dibaca sekali. `maxBarisTotal` = batas baris berisi untuk SEMUA sheet terpilih bersama.
 * Hasil: `{sheets: [nama…], date1904, dibaca: [{sheet, rows}], ditolak: [nama…]}` menurut urutan workbook.
 */
export function bacaXlsxBanyak(buf, { pilih = () => true, maxSheet = 100, maxBarisTotal = Infinity, budget = { sisa: MAX_TOTAL } } = {}) {
  const first = readZip(buf, new Set(['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml']), budget)
  const wb = first.get('xl/workbook.xml') ?? fail('bukan_xlsx')
  const pr = pertama(wb, 'workbookPr')
  const date1904 = ['1', 'true'].includes(String((pr && atribut(pr.attrs, 'date1904')) ?? '').toLowerCase())
  const daftarWb = sheetWorkbook(wb)
  const peta = petaRelasi(first.get('xl/_rels/workbook.xml.rels') ?? fail('bukan_xlsx'))
  const daftar = daftarWb.map((d) => ({ name: d.name, target: targetSheet(peta, d.rid) }))
  const terpilih = daftar.filter((d, i) => pilih(d.name, i))
  if (terpilih.length > maxSheet) fail('terlalu_banyak')
  const ditolak = terpilih.filter((d) => !d.target).map((d) => d.name)
  const unik = []
  const sudah = new Set()
  for (const d of terpilih) if (d.target && !sudah.has(d.target)) { sudah.add(d.target); unik.push(d) }
  const shared = [...elemen(first.get('xl/sharedStrings.xml') ?? '', 'si')].map((e) => (e.inner ? textOf(e.inner) : ''))
  const hitung = { n: 0 }
  const dibaca = unik.map((d) => {
    const xml = readZip(buf, new Set([d.target]), budget).get(d.target) ?? fail('bukan_xlsx')
    return { sheet: d.name, rows: barisSheet(xml, shared, maxBarisTotal, hitung) }
  })
  return { sheets: daftar.map((d) => d.name), date1904, dibaca, ditolak }
}
