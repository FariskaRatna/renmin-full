import { inflateRawSync } from 'node:zlib'

/**
 * R5H33 (K40a): pembaca XLSX umum tanpa dependensi, untuk impor Master Personel.
 * Diturunkan dari pembaca myinterest (modules/subbagren/myinterest-xlsx.js), yang TIDAK diubah, dengan tambahan:
 *  - sheet dipilih berdasarkan NAMA (myinterest hanya membaca sheet pertama, T3);
 *  - shared string `<si/>` kosong tidak menggeser indeks (T4), teks kaya `<r><t>`, fonetik `<rPh>` dibuang;
 *  - tipe sel s / inlineStr / str (nilai cache rumus — rumus TIDAK pernah dievaluasi) / n / b / e (galat Excel);
 *  - workbook `date1904`.
 * Keamanan: tidak ada DTD/entity kustom yang diekspansi (hanya lima entity bawaan + numerik; titik kode tidak sah
 * -> bukan_xlsx), setiap entri setelah inflate <= 16 MB dan total <= 40 MB (anti zip bomb), target relasi sheet
 * dibatasi ke xl/worksheets/*.xml (tidak ada path traversal).
 */

const MAX_ENTRY = 16 << 20
const MAX_TOTAL = 40 << 20

export class BacaError extends Error {
  constructor(code, extra = null) { super(code); this.code = code; this.extra = extra }
}
const fail = (code, extra = null) => { throw new BacaError(code, extra) }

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
const textOf = (xml) => unxml([...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''))

function colIndex(letters) {
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}

/**
 * Baca satu sheet berdasarkan nama. Hasil: `{sheets, sheet, date1904, rows}` dengan rows = Map(nomorBaris ->
 * Map(nomorKolom -> {v: string, num: boolean, galat: boolean})). Nilai teks di-trim; sel kosong tidak dimasukkan.
 * Sheet tidak ada -> BacaError('sheet_tidak_ditemukan', {sheets}).
 */
export function bacaXlsx(buf, { sheet: namaSheet, maxBaris = Infinity } = {}) {
  const budget = { sisa: MAX_TOTAL }
  const first = readZip(buf, new Set(['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml']), budget)
  const wb = first.get('xl/workbook.xml') ?? fail('bukan_xlsx')
  const date1904 = /<workbookPr\b[^>]*\bdate1904="(1|true)"/i.test(wb)
  const daftar = [...wb.matchAll(/<sheet\b([^>]*?)\/?>/g)].map((m) => ({
    name: unxml(m[1].match(/\bname="([^"]*)"/)?.[1] ?? ''),
    rid: m[1].match(/\br:id="([^"]+)"/)?.[1] ?? '',
  }))
  const sheets = daftar.map((d) => d.name)
  const pilih = daftar.find((d) => d.name.trim().toUpperCase() === String(namaSheet ?? '').trim().toUpperCase())
  if (!pilih) fail('sheet_tidak_ditemukan', { sheets })
  const rels = first.get('xl/_rels/workbook.xml.rels') ?? fail('bukan_xlsx')
  const rel = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${pilih.rid}"`)) ?? fail('bukan_xlsx')
  let target = rel.match(/Target="([^"]+)"/)?.[1] ?? fail('bukan_xlsx')
  target = target.startsWith('/') ? target.slice(1) : `xl/${target}`
  if (!/^xl\/worksheets\/[A-Za-z0-9_]+\.xml$/.test(target)) fail('bukan_xlsx')
  const xml = readZip(buf, new Set([target]), budget).get(target) ?? fail('bukan_xlsx')
  const shared = [...(first.get('xl/sharedStrings.xml') ?? '').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => (m[1] ? textOf(m[1]) : ''))

  const rows = new Map()
  for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const ref = m[1].match(/\br="([A-Z]{1,3})(\d+)"/)
    if (!ref || !m[2]) continue
    const type = m[1].match(/\bt="(\w+)"/)?.[1] ?? 'n'
    const raw = m[2].match(/<v>([\s\S]*?)<\/v>/)?.[1]
    let v; let galat = false
    if (type === 's') v = shared[Number(raw)] ?? ''
    else if (type === 'inlineStr') v = textOf(m[2])
    else if (raw === undefined) continue
    else if (type === 'e') { v = ''; galat = true } // #N/A, #VALUE!, dst.
    else v = unxml(raw) // n, b, str (cache hasil rumus)
    const r = Number(ref[2])
    if (!rows.has(r)) {
      if (rows.size >= maxBaris) fail('terlalu_banyak')
      rows.set(r, new Map())
    }
    const s = String(v).trim()
    if (s !== '' || galat) rows.get(r).set(colIndex(ref[1]), { v: s, num: type === 'n', galat })
  }
  return { sheets, sheet: pilih.name, date1904, rows }
}
