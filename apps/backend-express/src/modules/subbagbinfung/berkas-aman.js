import { inflateSync } from 'node:zlib'

import { PDFDocument } from 'pdf-lib'
import sharp from 'sharp'

import { detectFileType } from '../../http/multipart.js'
import { readZip, zipNames } from '../subbagren/myinterest-xlsx.js'

/**
 * R5H38 review K15–K20 (S1, S2): pemeriksaan isi berkas yang TIDAK boleh diserahkan ke pustaka tanpa batas.
 *
 * S1 — PDF: `PDFDocument.load()` (pdf-lib) langsung mendekode setiap stream `/Type/ObjStm` dan `/Type/XRef` dengan semua
 * filternya, tanpa batas keluaran. Satu PDF 1,5 MB berisi ObjStm Flate menaikkan RSS proses ke ±2,5 GB (diukur
 * 2026-12-06); 10 MB cukup untuk OOM dan mematikan seluruh /api/*. Batas memori worker_threads tidak menolong (hasil
 * dekode berupa ArrayBuffer di luar old generation). Maka SEBELUM pdf-lib: setiap objek `N G obj` diurai kamusnya
 * (string, string hex, nama ber-escape `#xx`, array, komentar dipahami, sehingga teks di dalam string tidak bisa
 * mengelabui), dan stream yang `/Type`-nya ObjStm/XRef atau referensi tak langsung hanya boleh tanpa filter atau
 * tepat satu FlateDecode, didekompresi di sini dengan `maxOutputLength`. Stream lain (isi halaman, gambar) tidak
 * didekode pdf-lib saat load, jadi tidak disentuh.
 *
 * S2 — Office (DOCX/XLSX/PPTX): selain nama `vbaProject.bin`, tolak konten aktif lewat nama entri (VBA, ActiveX,
 * lembar makro, tautan eksternal, objek tertanam selain dokumen OOXML/gambar biasa), `[Content_Types].xml` bermakro,
 * dan relasi `TargetMode="External"` selain hyperlink (template jarak jauh, OLE eksternal, gambar tertaut).
 */

const PER_STREAM = 32 << 20
const TOTAL = 64 << 20
const MAKS_OBJEK = 200000
const MAKS_KEDALAMAN = 64

const SPASI = new Set([0, 9, 10, 12, 13, 32])
const PEMBATAS = new Set([...'()<>[]{}/%'].map((c) => c.charCodeAt(0)))
const urai = (s) => s.replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))

class Gagal extends Error {}

/** Pengurai objek PDF minimal: cukup untuk membaca kamus tingkat atas sebuah objek stream. */
function pengurai(b) {
  let i = 0
  const lewati = () => {
    for (;;) {
      while (i < b.length && SPASI.has(b[i])) i++
      if (b[i] !== 0x25) return
      while (i < b.length && b[i] !== 10 && b[i] !== 13) i++
    }
  }
  const token = () => { const a = i; while (i < b.length && !SPASI.has(b[i]) && !PEMBATAS.has(b[i])) i++; return b.toString('latin1', a, i) }
  function nilai(dalam) {
    if (dalam > MAKS_KEDALAMAN) throw new Gagal()
    lewati()
    if (i >= b.length) throw new Gagal()
    const c = b[i]
    if (c === 0x3c && b[i + 1] === 0x3c) return kamus(dalam + 1)
    if (c === 0x3c) { const j = b.indexOf(0x3e, i); if (j < 0) throw new Gagal(); i = j + 1; return '<hex>' }
    if (c === 0x28) {
      let n = 0
      for (; i < b.length; i++) {
        if (b[i] === 0x5c) { i++; continue }
        if (b[i] === 0x28) n++
        else if (b[i] === 0x29 && --n === 0) { i++; return '(str)' }
      }
      throw new Gagal()
    }
    if (c === 0x5b) {
      i++; const isi = []
      for (;;) { lewati(); if (b[i] === 0x5d) { i++; return `[${isi.join(' ')}]` } isi.push(nilai(dalam + 1)) }
    }
    if (c === 0x2f) { i++; return `/${urai(token())}` }
    const t = token()
    if (t === '') throw new Gagal()
    return t
  }
  function kamus(dalam) {
    i += 2
    const isi = new Map(); let kunci = null; let terakhir = null
    for (;;) {
      lewati()
      if (i >= b.length) throw new Gagal()
      if (b[i] === 0x3e && b[i + 1] === 0x3e) { i += 2; return isi }
      const v = nilai(dalam)
      if (kunci !== null) { isi.set(kunci, v); terakhir = kunci; kunci = null; continue }
      if (v.startsWith('/')) { kunci = v.slice(1); continue }
      // Bukan nama di posisi kunci: lanjutan nilai sebelumnya (referensi tak langsung "5 0 R").
      if (terakhir === null) throw new Gagal()
      isi.set(terakhir, `${isi.get(terakhir)} ${v}`)
    }
  }
  return {
    /** Kamus tingkat atas di posisi `pos` (setelah `N G obj`) dan posisi awal data stream, atau null. */
    objek(pos) {
      i = pos; lewati()
      if (b[i] !== 0x3c || b[i + 1] !== 0x3c) return null
      const k = kamus(0)
      lewati()
      if (b.toString('latin1', i, i + 6) !== 'stream') return { kamus: k, data: -1 }
      i += 6
      if (b[i] === 13) i++
      if (b[i] === 10) i++
      return { kamus: k, data: i }
    },
  }
}

/** true bila setiap ObjStm/XRef aman untuk dimuat pdf-lib (dekompresi dibatasi). */
export function pdfAmanDimuat(buf) {
  const s = buf.toString('latin1')
  const p = pengurai(buf)
  const re = /(\d+)\s+(\d+)\s+obj\b/g
  let m; let n = 0; let total = 0
  try {
    while ((m = re.exec(s)) !== null) {
      if (++n > MAKS_OBJEK) return false
      let o
      try { o = p.objek(m.index + m[0].length) } catch (e) { if (e instanceof Gagal) continue; throw e }
      if (!o || o.data < 0) continue
      const tipe = (o.kamus.get('Type') ?? '').trim()
      const takLangsung = /\bR$/.test(tipe)
      if (!takLangsung && tipe !== '/ObjStm' && tipe !== '/XRef') continue
      const filter = (o.kamus.get('Filter') ?? '').replace(/[[\]\s]/g, '')
      if (filter === '') continue
      if (filter !== '/FlateDecode') return false
      const akhir = s.indexOf('endstream', o.data)
      const data = buf.subarray(o.data, akhir < 0 ? buf.length : akhir)
      const keluar = inflateSync(data, { maxOutputLength: Math.min(PER_STREAM, TOTAL - total) })
      total += keluar.length
      if (total >= TOTAL) return false
    }
  } catch { return false }
  return true
}

const NAMA_TERLARANG = /(^|\/)(vbaProject|vbaData)[^/]*$|(^|\/)(activeX|externalLinks|macrosheets|customUI)\/|oleObject[^/]*$|\.(bin|exe|dll|js|vbs|hta|scr|bat|cmd|ps1|lnk|xlsm|docm|pptm|xlam|dotm)$/i
const EMBED_BOLEH = /\/embeddings\/[^/]+\.(xlsx|docx|pptx|png|jpe?g|emf|wmf)$/i
/**
 * R5H48 (pemilik 2026-12-09): pengaturan printer bawaan Office (DEVMODE biner, bukan kode) — ada di ekspor Excel asli bila
 * sheet pernah disetel untuk dicetak. Hanya jalur persis ini yang dikecualikan dari larangan `.bin`; .bin lain tetap ditolak.
 */
const PRINTER_SETTINGS = /^(xl|word|ppt)\/printerSettings\/printerSettings\d{1,3}\.bin$/
/** Review R5H48 D5: DEVMODE asli < 64 KB; relasi yang menunjuk ke printerSettings wajib bertipe …/printerSettings. */
const MAKS_PRINTER_SETTINGS = 64 << 10
const TARGET_PRINTER = /(^|\/)printerSettings\d{1,3}\.bin$/i

/** Ukuran tak terkompresi per entri dari central directory zip (null bila struktur rusak). */
function ukuranEntri(buf) {
  try {
    let eocd = -1
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
    if (eocd < 0) return null
    const count = buf.readUInt16LE(eocd + 10)
    let p = buf.readUInt32LE(eocd + 16)
    const out = new Map()
    for (let n = 0; n < count; n++) {
      if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) return null
      const usize = buf.readUInt32LE(p + 24)
      const nlen = buf.readUInt16LE(p + 28); const xlen = buf.readUInt16LE(p + 30); const clen = buf.readUInt16LE(p + 32)
      out.set(buf.toString('utf8', p + 46, p + 46 + nlen), usize)
      p += 46 + nlen + xlen + clen
    }
    return out
  } catch { return null }
}
const MAKS_RELS = 300

/** true bila paket OOXML tidak memuat konten aktif atau tautan eksternal selain hyperlink. */
export function officeAman(buf) {
  const names = zipNames(buf)
  if (!names) return false
  const ukuran = [...names].some((n) => PRINTER_SETTINGS.test(n)) ? ukuranEntri(buf) : null
  for (const n of names) {
    if (PRINTER_SETTINGS.test(n) && !(ukuran && ukuran.get(n) <= MAKS_PRINTER_SETTINGS)) return false
    if (NAMA_TERLARANG.test(n) && !PRINTER_SETTINGS.test(n)) return false
    if (/(^|\/)embeddings\//i.test(n) && !EMBED_BOLEH.test(n)) return false
  }
  const rels = [...names].filter((n) => /\.rels$/i.test(n))
  if (rels.length > MAKS_RELS) return false
  let isi
  try { isi = readZip(buf, new Set(['[Content_Types].xml', ...rels])) } catch { return false }
  const ct = isi.get('[Content_Types].xml') ?? ''
  if (/macroEnabled|vbaProject|vbaData|activeX|oleObject/i.test(ct)) return false
  for (const r of rels) {
    for (const rel of (isi.get(r) ?? '').match(/<Relationship\b[^>]*>/gi) ?? []) {
      const tipe = /\bType\s*=\s*["']([^"']*)["']/i.exec(rel)?.[1] ?? ''
      if (/vbaProject|activeX|\/control$|oleObject|attachedTemplate/i.test(tipe)) return false
      const target = /\bTarget\s*=\s*["']([^"']*)["']/i.exec(rel)?.[1] ?? ''
      if (TARGET_PRINTER.test(target) && !/\/printerSettings$/.test(tipe)) return false
      if (/TargetMode\s*=\s*["']External["']/i.test(rel) && !/\/hyperlink$/i.test(tipe)) return false
    }
  }
  return true
}

const INTI_OFFICE = { docx: 'word/document.xml', xlsx: 'xl/workbook.xml', pptx: 'ppt/presentation.xml' }

/**
 * Tipe dari isi berkas, atau '' bila isi tidak cocok dengan ekstensinya. Dipakai Perkasatfung (R5H38) dan Dokumen Hukum
 * (R5H41) — satu sumber, dipindah murni dari perkasatfung-lampiran.js (R5H41 R1). Pemanggil tetap membatasi ekstensi
 * lewat pola nama berkasnya sendiri.
 */
export async function tipeBerkasDariIsi(blob, ext) {
  const tipe = ext === 'jpeg' ? 'jpg' : ext
  if (tipe === 'pdf') {
    const tail = blob.subarray(Math.max(0, blob.length - 2048))
    if (detectFileType(blob) !== 'application/pdf' || blob.subarray(0, 5).toString('latin1') !== '%PDF-' || !tail.includes('%%EOF')) return ''
    // Review K15–K20 S1: ObjStm/XRef yang mengembang tanpa batas ditolak SEBELUM pdf-lib (berkas-aman.js).
    if (!pdfAmanDimuat(blob)) return ''
    // Pola review R5H29 S2: PDF terenkripsi atau tanpa halaman terbaca ditolak.
    try {
      const doc = await PDFDocument.load(blob, { ignoreEncryption: true, updateMetadata: false })
      if (doc.isEncrypted || doc.getPageCount() < 1) return ''
    } catch { return '' }
    return 'pdf'
  }
  if (tipe === 'jpg') return detectFileType(blob) === 'image/jpeg' ? 'jpg' : ''
  if (tipe === 'png') return detectFileType(blob) === 'image/png' ? 'png' : ''
  // R5H49: WEBP hanya dikenali di sini (bukan di detectFileType, T2 — /unit-work menerima tipe apa pun dari sana).
  if (tipe === 'webp') return webpSah(blob) && !zipNames(blob) && !ekorZip(blob) ? 'webp' : ''
  // R5H49 T3: ekstensi tak dikenal tidak lagi jatuh ke cabang Office (perilaku sama: '').
  if (!Object.hasOwn(INTI_OFFICE, tipe)) return ''
  // ZIP utuh, [Content_Types].xml + berkas inti, lalu review K15–K20 S2: tanpa konten aktif/tautan eksternal.
  const names = zipNames(blob)
  const ok = Boolean(names) && names.has('[Content_Types].xml') && names.has(INTI_OFFICE[tipe]) && officeAman(blob)
  return ok ? tipe : ''
}

/**
 * R5H49: pengenal WEBP ketat tanpa pustaka. Mengembalikan {lebar, tinggi} atau null. Syarat: RIFF/WEBP, panjang RIFF tepat
 * = ukuran − 8 (tanpa byte buntut: tidak ada polyglot tempelan), chunk ditelusuri sampai TEPAT di ujung (≤ 16 chunk), chunk
 * pertama VP8/VP8L/VP8X yang valid, animasi (flag VP8X atau ANIM/ANMF) dan chunk tak dikenal ditolak.
 */
export function webpSah(buf) {
  const len = buf.length
  if (len < 30 || len % 2 !== 0) return null
  if (buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WEBP') return null
  if (buf.readUInt32LE(4) !== len - 8) return null
  const chunk = []
  let p = 12
  while (p < len) {
    if (chunk.length >= 16 || p + 8 > len) return null
    const fourcc = buf.toString('latin1', p, p + 4)
    const size = buf.readUInt32LE(p + 4)
    const akhir = p + 8 + size + (size % 2)
    if (akhir > len) return null
    chunk.push({ fourcc, data: buf.subarray(p + 8, p + 8 + size) })
    p = akhir
  }
  if (p !== len || chunk.length === 0) return null
  const vp8 = (d) => {
    if (d.length < 10 || (d[0] & 1) !== 0 || d[3] !== 0x9d || d[4] !== 0x01 || d[5] !== 0x2a) return null
    const w = d.readUInt16LE(6) & 0x3fff; const h = d.readUInt16LE(8) & 0x3fff
    return w > 0 && h > 0 ? { lebar: w, tinggi: h } : null
  }
  const vp8l = (d) => {
    if (d.length < 5 || d[0] !== 0x2f) return null
    const bits = d.readUInt32LE(1)
    if ((bits >>> 29) !== 0) return null
    return { lebar: (bits & 0x3fff) + 1, tinggi: ((bits >>> 14) & 0x3fff) + 1 }
  }
  const gambar = (c) => (c.fourcc === 'VP8 ' ? vp8(c.data) : c.fourcc === 'VP8L' ? vp8l(c.data) : null)
  const [c0, ...sisa] = chunk
  if (c0.fourcc === 'VP8 ' || c0.fourcc === 'VP8L') return sisa.length === 0 ? gambar(c0) : null
  if (c0.fourcc !== 'VP8X' || c0.data.length !== 10) return null
  const flag = c0.data[0]
  if ((flag & 0xc1) !== 0 || c0.data[1] !== 0 || c0.data[2] !== 0 || c0.data[3] !== 0) return null
  if (flag & 0x02) return null // animasi
  const lebar = c0.data.readUIntLE(4, 3) + 1; const tinggi = c0.data.readUIntLE(7, 3) + 1
  let i = 0
  const meta = []
  if (sisa[i]?.fourcc === 'ICCP') { meta.push(sisa[i].data); i++ }
  // Review R5H49 D3: flag VP8X harus cocok dengan chunk yang ada; ALPH hanya bersama VP8 (lossy).
  if (Boolean(flag & 0x20) !== (i === 1)) return null
  let alph = false
  if (sisa[i]?.fourcc === 'ALPH') { alph = true; i++ }
  if (alph && (!(flag & 0x10) || sisa[i]?.fourcc !== 'VP8 ')) return null
  const g = sisa[i] ? gambar(sisa[i]) : null
  if (!g || g.lebar !== lebar || g.tinggi !== tinggi) return null
  i++
  const lihat = new Set()
  for (; i < sisa.length; i++) {
    const f = sisa[i].fourcc
    if ((f !== 'EXIF' && f !== 'XMP ') || lihat.has(f)) return null
    lihat.add(f); meta.push(sisa[i].data)
  }
  if (Boolean(flag & 0x08) !== lihat.has('EXIF') || Boolean(flag & 0x04) !== lihat.has('XMP ')) return null
  return Object.defineProperty({ lebar, tinggi }, 'meta', { value: meta, enumerable: false })
}

/**
 * R5H49 (K10): gambar peta proses — `sharp` membaca header saja: format cocok, satu halaman/bingkai, sisi ≤ maksSisi, piksel ≤
 * maksPiksel, dan bukan polyglot ZIP. Hanya dipakai menu Peta Proses Bisnis (menu lain tidak berubah).
 */
export async function gambarAman(blob, tipe, { maksPiksel = 40_000_000, maksSisi = 16384 } = {}) {
  const format = { png: 'png', jpg: 'jpeg', webp: 'webp' }[tipe]
  if (!format || zipNames(blob) || ekorZip(blob)) return false
  // Review R5H49 D1–D3: struktur ditelusuri sampai TEPAT di ujung (tanpa tempelan apa pun), animasi PNG ditolak, dan metadata +
  // 4 KB pertama tidak boleh memuat penanda berkas lain (PDF/HTML/SVG/ZIP/skrip).
  const struktur = tipe === 'png' ? pngStruktur(blob) : tipe === 'jpg' ? jpgStruktur(blob) : webpSah(blob)
  if (!struktur || muatanAsing([blob.subarray(0, 4096), ...(struktur.meta ?? [])])) return false
  try {
    const m = await sharp(blob, { limitInputPixels: maksPiksel }).metadata()
    if (m.format !== format || (m.pages ?? 1) > 1) return false
    if (!(m.width > 0 && m.height > 0) || m.width > maksSisi || m.height > maksSisi) return false
    return m.width * m.height <= maksPiksel
  } catch { return false }
}

/**
 * R5H49: polyglot gambar + ZIP tempelan — ZIP dibaca dari EKOR (End Of Central Directory), jadi `zipNames` (yang menuntut
 * header ZIP di awal) tidak menangkapnya. EOCD dianggap ada bila tanda 0x06054b50 di 64 KB terakhir berakhir TEPAT di ujung
 * berkas (22 byte + panjang komentar) — pola acak di data terkompresi hampir mustahil memenuhi itu.
 */
export function ekorZip(buf) {
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50 && i + 22 + buf.readUInt16LE(i + 20) === buf.length) return true
  }
  return false
}

const SIG_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const PNG_TEKS = new Set(['tEXt', 'iTXt', 'zTXt', 'eXIf', 'iCCP'])
const PNG_ANIMASI = new Set(['acTL', 'fcTL', 'fdAT'])

/**
 * Review R5H49 D1/D2: PNG ditelusuri chunk demi chunk (panjang + tipe + CRC), IHDR pertama, IEND harus berakhir TEPAT di ujung
 * berkas (tanpa byte tempelan), chunk animasi (APNG) ditolak, ≤ 100000 chunk. Mengembalikan {meta: [isi chunk teks/ICC]} atau null.
 */
export function pngStruktur(buf) {
  if (buf.length < 8 + 25 + 12 || !buf.subarray(0, 8).equals(SIG_PNG)) return null
  const meta = []
  let p = 8; let n = 0
  while (p + 12 <= buf.length) {
    if (++n > 100000) return null
    const len = buf.readUInt32BE(p)
    const tipe = buf.toString('latin1', p + 4, p + 8)
    if (!/^[A-Za-z]{4}$/.test(tipe) || len > buf.length - p - 12) return null
    if (n === 1 && tipe !== 'IHDR') return null
    if (PNG_ANIMASI.has(tipe)) return null
    if (PNG_TEKS.has(tipe)) meta.push(buf.subarray(p + 8, p + 8 + len))
    p += 12 + len
    if (tipe === 'IEND') return p === buf.length ? Object.defineProperty({}, 'meta', { value: meta, enumerable: false }) : null
  }
  return null
}

/**
 * Review R5H49 D1: JPEG ditelusuri segmen demi segmen: SOI, segmen bermarker panjang, data entropi sesudah SOS (FF00 / RST
 * dilewati), dan EOI harus berakhir TEPAT di ujung berkas. Mengembalikan {meta: [isi COM/APPn]} atau null.
 */
export function jpgStruktur(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null
  const meta = []
  let p = 2; let n = 0
  while (p < buf.length) {
    if (++n > 100000 || buf[p] !== 0xff) return null
    while (buf[p] === 0xff && p < buf.length) p++ // pengisi FF
    if (p >= buf.length) return null
    const m = buf[p++]
    if (m === 0xd9) return p === buf.length ? Object.defineProperty({}, 'meta', { value: meta, enumerable: false }) : null
    if ((m >= 0xd0 && m <= 0xd7) || m === 0x01) continue
    if (p + 2 > buf.length) return null
    const len = buf.readUInt16BE(p)
    if (len < 2 || p + len > buf.length) return null
    if (m === 0xfe || (m >= 0xe0 && m <= 0xef)) meta.push(buf.subarray(p + 2, p + len))
    p += len
    if (m === 0xda) {
      // Data entropi: berhenti di FF yang diikuti marker sungguhan (bukan 00, bukan RST D0–D7).
      while (p + 1 < buf.length && !(buf[p] === 0xff && buf[p + 1] !== 0x00 && !(buf[p + 1] >= 0xd0 && buf[p + 1] <= 0xd7))) p++
      if (p + 1 >= buf.length) return null
    }
  }
  return null
}

const PENANDA_ASING = [/%PDF-/, /<\s*html/i, /<\s*script/i, /<\s*svg/i, /<\s*iframe/i, /<\?php/i, /PK\x03\x04/, /PK\x05\x06/]
/** Review R5H49 D3: penanda berkas/markup lain di potongan metadata (latin1 agar byte apa pun terbaca). */
export function muatanAsing(potongan) {
  return potongan.some((b) => { const t = b.toString('latin1'); return PENANDA_ASING.some((re) => re.test(t)) })
}

