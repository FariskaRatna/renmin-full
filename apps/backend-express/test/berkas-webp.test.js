/**
 * R5H49 — pengenal WEBP (`webpSah`, cabang webp `tipeBerkasDariIsi`) dan `gambarAman`. WEBP dibuat sharp (lossy, lossless,
 * dengan alpha) lalu dirusak per byte. Regresi T2: `detectFileType` (dipakai /unit-work) TIDAK mengenali WEBP.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { crc32 } from 'node:zlib'

import sharp from 'sharp'

import { detectFileType } from '../src/http/multipart.js'
import { gambarAman, tipeBerkasDariIsi, webpSah } from '../src/modules/subbagbinfung/berkas-aman.js'

const warna = (w, h, alpha = false) => sharp({ create: { width: w, height: h, channels: alpha ? 4 : 3, background: alpha ? { r: 10, g: 80, b: 160, alpha: 0.5 } : { r: 10, g: 80, b: 160 } } })
const lossy = () => warna(40, 30).webp({ quality: 80 }).toBuffer()
const lossless = () => warna(40, 30).webp({ lossless: true }).toBuffer()
const alpha = () => warna(40, 30, true).webp({ quality: 80 }).toBuffer()
const png = () => warna(40, 30).png().toBuffer()
const jpg = () => warna(40, 30).jpeg().toBuffer()

function zip() {
  const data = Buffer.from('x'); const nm = Buffer.from('a.txt'); const crc = crc32(data)
  const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(crc, 14)
  h.writeUInt32LE(1, 18); h.writeUInt32LE(1, 22); h.writeUInt16LE(nm.length, 26)
  const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6)
  c.writeUInt32LE(crc, 16); c.writeUInt32LE(1, 20); c.writeUInt32LE(1, 24); c.writeUInt16LE(nm.length, 28)
  const cd = Buffer.concat([c, nm])
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 8); e.writeUInt16LE(1, 10)
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(31 + nm.length, 16)
  return Buffer.concat([h, nm, data, cd, e])
}
/** RIFF dengan chunk-chunk tertentu (ukuran RIFF dihitung benar). */
const riff = (jenis, chunks) => {
  const isi = Buffer.concat(chunks.map(([f, d]) => {
    const h = Buffer.alloc(8); h.write(f, 0, 'latin1'); h.writeUInt32LE(d.length, 4)
    return Buffer.concat([h, d, d.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)])
  }))
  const h = Buffer.alloc(12); h.write('RIFF', 0, 'latin1'); h.writeUInt32LE(4 + isi.length, 4); h.write(jenis, 8, 'latin1')
  return Buffer.concat([h, isi])
}
const chunkPertama = (b) => b.subarray(12, 20 + b.readUInt32LE(16))
const potongChunk = (b) => { const size = b.readUInt32LE(16); return [b.toString('latin1', 12, 16), b.subarray(20, 20 + size)] }

test('WEBP sah diterima: lossy (VP8), lossless (VP8L), dengan alpha (VP8X + ALPH); dimensi terbaca', async () => {
  for (const [nama, buat] of [['lossy', lossy], ['lossless', lossless], ['alpha', alpha]]) {
    const b = await buat()
    assert.deepEqual(webpSah(b), { lebar: 40, tinggi: 30 }, nama)
    assert.equal(await tipeBerkasDariIsi(b, 'webp'), 'webp', nama)
    assert.equal(await gambarAman(b, 'webp'), true, nama)
  }
})

test('WEBP ditolak: bukan WEBP, panjang RIFF palsu, byte buntut/ZIP, chunk asing/terpotong/animasi, VP8 rusak', async () => {
  const b = await lossy()
  const [f0, d0] = potongChunk(b)
  const kasus = {
    'RIFF/WAVE': riff('WAVE', [[f0, d0]]),
    'panjang RIFF + 2': (() => { const x = Buffer.from(b); x.writeUInt32LE(x.readUInt32LE(4) + 2, 4); return x })(),
    'buntut ZIP': Buffer.concat([b, zip()]),
    'buntut 2 byte': (() => { const x = Buffer.concat([b, Buffer.alloc(2)]); x.writeUInt32LE(x.length - 8, 4); return x })(),
    'chunk melewati ujung': (() => { const x = Buffer.from(b); x.writeUInt32LE(x.readUInt32LE(16) + 100, 16); return x })(),
    'chunk pertama asing': riff('WEBP', [['ABCD', d0]]),
    'VP8 + chunk kedua': riff('WEBP', [[f0, d0], ['EXIF', Buffer.alloc(4)]]),
    'start code VP8 salah': (() => { const d = Buffer.from(d0); d[3] = 0; return riff('WEBP', [[f0, d]]) })(),
    'VP8X animasi': riff('WEBP', [['VP8X', (() => { const x = Buffer.alloc(10); x[0] = 0x02; x.writeUIntLE(39, 4, 3); x.writeUIntLE(29, 7, 3); return x })()], [f0, d0]]),
    'VP8X bit cadangan': riff('WEBP', [['VP8X', (() => { const x = Buffer.alloc(10); x[0] = 0x01; x.writeUIntLE(39, 4, 3); x.writeUIntLE(29, 7, 3); return x })()], [f0, d0]]),
    'VP8X chunk ANIM': riff('WEBP', [['VP8X', (() => { const x = Buffer.alloc(10); x.writeUIntLE(39, 4, 3); x.writeUIntLE(29, 7, 3); return x })()], [f0, d0], ['ANIM', Buffer.alloc(6)]]),
    'VP8X dimensi tidak cocok': riff('WEBP', [['VP8X', (() => { const x = Buffer.alloc(10); x.writeUIntLE(99, 4, 3); x.writeUIntLE(29, 7, 3); return x })()], [f0, d0]]),
    '17 chunk': riff('WEBP', Array.from({ length: 17 }, () => ['EXIF', Buffer.alloc(2)])),
    'terlalu pendek': b.subarray(0, 20),
  }
  for (const [nama, x] of Object.entries(kasus)) {
    assert.equal(webpSah(x), null, nama)
    assert.equal(await tipeBerkasDariIsi(x, 'webp'), '', nama)
  }
  assert.ok(chunkPertama(b).length > 0)
})

test('ekstensi dan isi harus cocok; T3 tipe tak dikenal → ""; regresi T2 detectFileType tidak mengenali WEBP', async () => {
  const w = await lossy(); const p = await png()
  for (const t of ['png', 'jpg', 'pdf', 'docx', 'xlsx', 'svg', 'gif', 'exe']) assert.equal(await tipeBerkasDariIsi(w, t), '', t)
  assert.equal(await tipeBerkasDariIsi(p, 'webp'), '')
  assert.equal(detectFileType(w), '', '/unit-work tetap tidak menerima WEBP')
})

test('gambarAman: format cocok, batas piksel/sisi, bukan polyglot ZIP', async () => {
  assert.equal(await gambarAman(await png(), 'png'), true)
  assert.equal(await gambarAman(await jpg(), 'jpg'), true)
  assert.equal(await gambarAman(await png(), 'jpg'), false, 'format tidak cocok')
  assert.equal(await gambarAman(await png(), 'pdf'), false)
  assert.equal(await gambarAman(await png(), 'png', { maksPiksel: 1000 }), false, 'piksel di atas batas')
  assert.equal(await gambarAman(await png(), 'png', { maksSisi: 39 }), false, 'sisi di atas batas')
  assert.equal(await gambarAman(Buffer.concat([await png(), zip()]), 'png'), false, 'PNG + ZIP')
})
