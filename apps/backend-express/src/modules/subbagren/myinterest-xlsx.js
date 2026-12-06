import { inflateRawSync } from 'node:zlib'

import { atribut, elemen, pertama } from '../../http/xml-pindai.js'

/**
 * R5H20: pembaca "Realisasi Belanja per Jenis Kegiatan" (unduhan Excel myinterest).
 * Tanpa dependensi: zip dibaca langsung (central directory + inflate), XML lembar
 * pertama dibaca dengan pemindai linear (http/xml-pindai.js; review R5H36 W1 — regex lama
 * kuadratik pada tag yang tidak ditutup). Semua ukuran dibatasi (anti zip bomb), dan
 * angka diperiksa silang dengan kolom Total dan baris GRAND TOTAL file itu sendiri.
 */

export const MAX_FILE = 2 << 20
const MAX_ENTRY = 16 << 20
const MAX_KEGIATAN = 500

export class FormatError extends Error {
  constructor(code) { super(code); this.code = code }
}
const fail = (code) => { throw new FormatError(code) }

/** Isi beberapa entri zip (nama -> teks UTF-8). Entri yang tidak ada dilewati. Diekspor untuk R5H38 (berkas-aman.js). */
export function readZip(buf, wanted) {
  if (buf.length < 22 || buf.readUInt32LE(0) !== 0x04034b50) fail('bukan_xlsx')
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) fail('bukan_xlsx')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  const out = new Map()
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) fail('bukan_xlsx')
    const method = buf.readUInt16LE(p + 10); const csize = buf.readUInt32LE(p + 20); const usize = buf.readUInt32LE(p + 24)
    const nlen = buf.readUInt16LE(p + 28); const xlen = buf.readUInt16LE(p + 30); const clen = buf.readUInt16LE(p + 32)
    const off = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nlen)
    p += 46 + nlen + xlen + clen
    if (!wanted.has(name)) continue
    if (usize > MAX_ENTRY || off + 30 > buf.length || buf.readUInt32LE(off) !== 0x04034b50) fail('bukan_xlsx')
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28)
    if (start + csize > buf.length) fail('bukan_xlsx')
    const raw = buf.subarray(start, start + csize)
    let data
    try {
      data = method === 0 ? raw : method === 8 ? inflateRawSync(raw, { maxOutputLength: MAX_ENTRY }) : fail('bukan_xlsx')
    } catch (e) { if (e instanceof FormatError) throw e; fail('bukan_xlsx') }
    out.set(name, data.toString('utf8'))
  }
  return out
}

/**
 * Nama entri zip dari central directory (tanpa membuka isinya), atau null bila
 * bukan zip yang utuh. Dipakai memeriksa lampiran .xlsx/.docx dokumen.
 */
export function zipNames(buf) {
  try {
    if (buf.length < 22 || buf.readUInt32LE(0) !== 0x04034b50) return null
    let eocd = -1
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
    if (eocd < 0) return null
    const count = buf.readUInt16LE(eocd + 10)
    let p = buf.readUInt32LE(eocd + 16)
    const names = new Set()
    for (let n = 0; n < count; n++) {
      if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) return null
      const nlen = buf.readUInt16LE(p + 28); const xlen = buf.readUInt16LE(p + 30); const clen = buf.readUInt16LE(p + 32)
      if (p + 46 + nlen > buf.length) return null
      names.add(buf.toString('utf8', p + 46, p + 46 + nlen))
      p += 46 + nlen + xlen + clen
    }
    return names
  } catch { return null }
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const unxml = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()])
const textOf = (xml) => unxml([...elemen(xml, 't')].map((e) => e.inner ?? '').join(''))

function colIndex(ref) {
  const letters = ref.match(/^[A-Z]+/)[0]
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}

/** Lembar pertama sebagai Map(baris -> Map(kolom -> {v, num})) . */
function readSheet(buf) {
  const first = readZip(buf, new Set(['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml']))
  const wb = first.get('xl/workbook.xml') ?? fail('bukan_xlsx')
  const sh = pertama(wb, 'sheet') ?? fail('bukan_xlsx')
  const rid = atribut(sh.attrs, 'r:id') || fail('bukan_xlsx')
  const rels = first.get('xl/_rels/workbook.xml.rels') ?? fail('bukan_xlsx')
  const rel = [...elemen(rels, 'Relationship')].find((e) => atribut(e.attrs, 'Id') === rid) ?? fail('bukan_xlsx')
  let target = atribut(rel.attrs, 'Target') || fail('bukan_xlsx')
  target = target.startsWith('/') ? target.slice(1) : `xl/${target}`
  if (!/^xl\/worksheets\/[A-Za-z0-9_]+\.xml$/.test(target)) fail('bukan_xlsx')
  const sheet = readZip(buf, new Set([target])).get(target) ?? fail('bukan_xlsx')
  const shared = [...elemen(first.get('xl/sharedStrings.xml') ?? '', 'si')].map((e) => textOf(e.inner ?? ''))
  const rows = new Map()
  for (const c of elemen(sheet, 'c')) {
    const ref = /^([A-Z]+)(\d+)$/.exec(atribut(c.attrs, 'r') ?? '')
    if (!ref || !c.inner) continue
    const t = atribut(c.attrs, 't')
    const type = t && /^\w+$/.test(t) ? t : 'n'
    const raw = pertama(c.inner, 'v')?.inner ?? undefined
    let v
    if (type === 's') v = shared[Number(raw)] ?? ''
    else if (type === 'inlineStr') v = textOf(c.inner)
    else if (raw === undefined) continue
    else v = unxml(raw)
    const r = Number(ref[2])
    if (!rows.has(r)) rows.set(r, new Map())
    rows.get(r).set(colIndex(ref[1]), { v: String(v).trim(), num: type === 'n' })
  }
  return rows
}

const JENIS = { pegawai: 'pegawai', barang: 'barang', modal: 'modal', 'beban bunga': 'bunga', bunga: 'bunga', subsidi: 'subsidi', hibah: 'hibah', bansos: 'bansos', 'lain-lain': 'lain', lainnya: 'lain', transfer: 'transfer' }

/** "220.556.769.000" / 220556769000 / "1.234,56" -> BigInt rupiah bulat. */
function rupiah(cell) {
  if (!cell || cell.v === '') return 0n
  let s = cell.v.replace(/\s/g, '')
  if (cell.num) {
    if (!/^-?\d+(\.\d+)?(E[+-]?\d+)?$/i.test(s)) fail('nilai_tidak_valid')
    const n = Math.round(Number(s))
    if (!Number.isSafeInteger(n)) fail('nilai_tidak_valid')
    s = String(n)
  } else {
    if (!/^-?[\d.]+(,\d+)?$/.test(s)) fail('nilai_tidak_valid')
    s = s.split(',')[0].replace(/\./g, '')
  }
  const b = BigInt(s)
  if (b < 0n || b >= 10n ** 18n) fail('nilai_tidak_valid')
  return b
}

/**
 * Hasil: { tanggalAwal, tanggalAkhir, waktuUnduh, kegiatan:[{kode,nama,jenis:{key:{pagu,realisasi}}}],
 *          totalPagu, totalRealisasi } dengan angka BigInt.
 */
export function parseMyinterest(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0 || buf.length > MAX_FILE) fail('bukan_xlsx')
  const rows = readSheet(buf)
  const nums = [...rows.keys()].sort((a, b) => a - b)
  const all = (r) => [...(rows.get(r)?.values() ?? [])].map((c) => c.v)
  if (!nums.some((r) => all(r).some((v) => /realisasi belanja per jenis kegiatan/i.test(v)))) fail('format_tidak_dikenali')
  let tanggalAwal = null; let tanggalAkhir = null; let waktuUnduh = ''
  for (const r of nums) for (const v of all(r)) {
    const t = v.match(/(\d{4}-\d{2}-\d{2})\s*s\.?\s*d\.?\s*(\d{4}-\d{2}-\d{2})/i)
    if (t && !tanggalAwal) { tanggalAwal = t[1]; tanggalAkhir = t[2] }
    const w = v.match(/^waktu unduh[^:]*:\s*(.+)$/i)
    if (w && !waktuUnduh) waktuUnduh = w[1].slice(0, 80)
  }
  if (!tanggalAwal) fail('tanggal_tidak_ditemukan')
  // Header: baris dengan "Keterangan" dan baris berikutnya berisi nama jenis belanja.
  const hdr = nums.find((r) => all(r).some((v) => /^keterangan$/i.test(v)))
  if (!hdr) fail('format_tidak_dikenali')
  const head = rows.get(hdr); const sub = rows.get(hdr + 1) ?? new Map()
  const colOf = (re, map) => [...map.entries()].find(([, c]) => re.test(c.v))?.[0]
  const ketCol = colOf(/^keterangan$/i, head)
  const kodeCol = colOf(/kode/i, head)
  const totalCol = colOf(/^total$/i, head) ?? colOf(/^total$/i, sub)
  const jenisCols = [...sub.entries()].map(([col, c]) => [col, JENIS[c.v.toLowerCase()]]).filter(([, k]) => k)
  if (!ketCol || !kodeCol || !totalCol || !jenisCols.length) fail('format_tidak_dikenali')

  const kegiatan = []; let grand = null; let cur = null
  for (const r of nums.filter((x) => x > hdr + 1)) {
    const row = rows.get(r)
    const ket = (row.get(ketCol)?.v ?? '').toUpperCase()
    if (ket !== 'PAGU' && ket !== 'REALISASI') continue
    const vals = Object.fromEntries(jenisCols.map(([col, k]) => [k, rupiah(row.get(col))]))
    const total = rupiah(row.get(totalCol))
    const sum = Object.values(vals).reduce((a, b) => a + b, 0n)
    if (sum !== total) fail('total_tidak_cocok')
    if (ket === 'PAGU') {
      const label = [...row.entries()].filter(([col]) => col < ketCol).map(([, c]) => c.v).join(' | ')
      if (/grand\s*total/i.test(label)) { grand = { pagu: total }; cur = grand; continue }
      const kn = (row.get(kodeCol)?.v ?? '').split('|')
      const kode = kn[0].trim(); const nama = kn.slice(1).join('|').trim()
      if (!/^[0-9A-Za-z.]{1,20}$/.test(kode) || !nama || nama.length > 300) fail('kegiatan_tidak_valid')
      if (kegiatan.some((k) => k.kode === kode)) fail('kegiatan_ganda')
      cur = { kode, nama, pagu: vals, realisasi: null }
      kegiatan.push(cur)
      if (kegiatan.length > MAX_KEGIATAN) fail('format_tidak_dikenali')
    } else {
      if (!cur || cur.realisasi !== null && cur !== grand) fail('format_tidak_dikenali')
      if (cur === grand) grand.realisasi = total; else cur.realisasi = vals
    }
  }
  if (!kegiatan.length || kegiatan.some((k) => !k.realisasi)) fail('format_tidak_dikenali')
  const totalPagu = kegiatan.reduce((n, k) => n + Object.values(k.pagu).reduce((a, b) => a + b, 0n), 0n)
  const totalRealisasi = kegiatan.reduce((n, k) => n + Object.values(k.realisasi).reduce((a, b) => a + b, 0n), 0n)
  if (grand && (grand.pagu !== totalPagu || grand.realisasi !== totalRealisasi)) fail('total_tidak_cocok')
  return {
    tanggalAwal, tanggalAkhir, waktuUnduh, totalPagu, totalRealisasi,
    kegiatan: kegiatan.map((k) => ({
      kode: k.kode, nama: k.nama,
      jenis: Object.fromEntries(jenisCols.map(([, j]) => [j, { pagu: k.pagu[j], realisasi: k.realisasi[j] }])),
    })),
  }
}
