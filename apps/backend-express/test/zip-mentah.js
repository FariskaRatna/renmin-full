import { crc32, deflateRawSync } from 'node:zlib'

/** Review R5H52: salinan pembuat zip mentah dari security/xlsx-uji.js — folder security/ tidak ikut image (stage verify). */
export function zip(files) {
  const lokal = []; const pusat = []; let off = 0
  // `usize` = ukuran asli yang DIAKUI header (bom yang berbohong); `flags` 0x1 = terenkripsi.
  for (const { name, text, deflate = false, raw, usize, flags = 0 } of files) {
    const plain = raw ?? Buffer.from(text, 'utf8')
    const data = deflate ? deflateRawSync(plain) : plain
    const nm = Buffer.from(name); const crc = crc32(plain); const aku = usize ?? plain.length
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(flags, 6); h.writeUInt16LE(deflate ? 8 : 0, 8); h.writeUInt32LE(crc, 14)
    h.writeUInt32LE(data.length, 18); h.writeUInt32LE(aku, 22); h.writeUInt16LE(nm.length, 26)
    lokal.push(h, nm, data)
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(flags, 8); c.writeUInt16LE(deflate ? 8 : 0, 10)
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(aku, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42)
    pusat.push(c, nm)
    off += 30 + nm.length + data.length
  }
  const cd = Buffer.concat(pusat)
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10)
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16)
  return Buffer.concat([...lokal, cd, e])
}
