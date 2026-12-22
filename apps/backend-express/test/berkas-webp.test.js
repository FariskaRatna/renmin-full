import assert from 'node:assert/strict'
import test from 'node:test'
import { crc32 } from 'node:zlib'

import sharp from 'sharp'

import { detectFileType } from '../src/http/multipart.js'
import {
  gambarAman,
  jpgStruktur,
  pngStruktur,
  tipeBerkasDariIsi,
  webpSah,
} from '../src/modules/subbagbinfung/berkas-aman.js'

const warna = (w, h, alpha = false) =>
  sharp({
    create: {
      width: w,
      height: h,
      channels: alpha ? 4 : 3,
      background: alpha ? { r: 10, g: 80, b: 160, alpha: 0.5 } : { r: 10, g: 80, b: 160 },
    },
  })
const lossy = () => warna(40, 30).webp({ quality: 80 }).toBuffer()
const lossless = () => warna(40, 30).webp({ lossless: true }).toBuffer()
const alpha = () => warna(40, 30, true).webp({ quality: 80 }).toBuffer()
const png = () => warna(40, 30).png().toBuffer()
const jpg = () => warna(40, 30).jpeg().toBuffer()

function zip() {
  const data = Buffer.from('x')
  const nm = Buffer.from('a.txt')
  const crc = crc32(data)
  const h = Buffer.alloc(30)
  h.writeUInt32LE(0x04034b50, 0)
  h.writeUInt16LE(20, 4)
  h.writeUInt32LE(crc, 14)
  h.writeUInt32LE(1, 18)
  h.writeUInt32LE(1, 22)
  h.writeUInt16LE(nm.length, 26)
  const c = Buffer.alloc(46)
  c.writeUInt32LE(0x02014b50, 0)
  c.writeUInt16LE(20, 4)
  c.writeUInt16LE(20, 6)
  c.writeUInt32LE(crc, 16)
  c.writeUInt32LE(1, 20)
  c.writeUInt32LE(1, 24)
  c.writeUInt16LE(nm.length, 28)
  const cd = Buffer.concat([c, nm])
  const e = Buffer.alloc(22)
  e.writeUInt32LE(0x06054b50, 0)
  e.writeUInt16LE(1, 8)
  e.writeUInt16LE(1, 10)
  e.writeUInt32LE(cd.length, 12)
  e.writeUInt32LE(31 + nm.length, 16)
  return Buffer.concat([h, nm, data, cd, e])
}
const riff = (jenis, chunks) => {
  const isi = Buffer.concat(
    chunks.map(([f, d]) => {
      const h = Buffer.alloc(8)
      h.write(f, 0, 'latin1')
      h.writeUInt32LE(d.length, 4)
      return Buffer.concat([h, d, d.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)])
    }),
  )
  const h = Buffer.alloc(12)
  h.write('RIFF', 0, 'latin1')
  h.writeUInt32LE(4 + isi.length, 4)
  h.write(jenis, 8, 'latin1')
  return Buffer.concat([h, isi])
}
const chunkPertama = (b) => b.subarray(12, 20 + b.readUInt32LE(16))
const potongChunk = (b) => {
  const size = b.readUInt32LE(16)
  return [b.toString('latin1', 12, 16), b.subarray(20, 20 + size)]
}

test('WEBP sah diterima: lossy (VP8), lossless (VP8L), dengan alpha (VP8X + ALPH); dimensi terbaca', async () => {
  for (const [nama, buat] of [
    ['lossy', lossy],
    ['lossless', lossless],
    ['alpha', alpha],
  ]) {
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
    'panjang RIFF + 2': (() => {
      const x = Buffer.from(b)
      x.writeUInt32LE(x.readUInt32LE(4) + 2, 4)
      return x
    })(),
    'buntut ZIP': Buffer.concat([b, zip()]),
    'buntut 2 byte': (() => {
      const x = Buffer.concat([b, Buffer.alloc(2)])
      x.writeUInt32LE(x.length - 8, 4)
      return x
    })(),
    'chunk melewati ujung': (() => {
      const x = Buffer.from(b)
      x.writeUInt32LE(x.readUInt32LE(16) + 100, 16)
      return x
    })(),
    'chunk pertama asing': riff('WEBP', [['ABCD', d0]]),
    'VP8 + chunk kedua': riff('WEBP', [
      [f0, d0],
      ['EXIF', Buffer.alloc(4)],
    ]),
    'start code VP8 salah': (() => {
      const d = Buffer.from(d0)
      d[3] = 0
      return riff('WEBP', [[f0, d]])
    })(),
    'VP8X animasi': riff('WEBP', [
      [
        'VP8X',
        (() => {
          const x = Buffer.alloc(10)
          x[0] = 0x02
          x.writeUIntLE(39, 4, 3)
          x.writeUIntLE(29, 7, 3)
          return x
        })(),
      ],
      [f0, d0],
    ]),
    'VP8X bit cadangan': riff('WEBP', [
      [
        'VP8X',
        (() => {
          const x = Buffer.alloc(10)
          x[0] = 0x01
          x.writeUIntLE(39, 4, 3)
          x.writeUIntLE(29, 7, 3)
          return x
        })(),
      ],
      [f0, d0],
    ]),
    'VP8X chunk ANIM': riff('WEBP', [
      [
        'VP8X',
        (() => {
          const x = Buffer.alloc(10)
          x.writeUIntLE(39, 4, 3)
          x.writeUIntLE(29, 7, 3)
          return x
        })(),
      ],
      [f0, d0],
      ['ANIM', Buffer.alloc(6)],
    ]),
    'VP8X dimensi tidak cocok': riff('WEBP', [
      [
        'VP8X',
        (() => {
          const x = Buffer.alloc(10)
          x.writeUIntLE(99, 4, 3)
          x.writeUIntLE(29, 7, 3)
          return x
        })(),
      ],
      [f0, d0],
    ]),
    '17 chunk': riff(
      'WEBP',
      Array.from({ length: 17 }, () => ['EXIF', Buffer.alloc(2)]),
    ),
    'terlalu pendek': b.subarray(0, 20),
  }
  for (const [nama, x] of Object.entries(kasus)) {
    assert.equal(webpSah(x), null, nama)
    assert.equal(await tipeBerkasDariIsi(x, 'webp'), '', nama)
  }
  assert.ok(chunkPertama(b).length > 0)
})

test('ekstensi dan isi harus cocok; T3 tipe tak dikenal → ""; regresi T2 detectFileType tidak mengenali WEBP', async () => {
  const w = await lossy()
  const p = await png()
  for (const t of ['png', 'jpg', 'pdf', 'docx', 'xlsx', 'svg', 'gif', 'exe'])
    assert.equal(await tipeBerkasDariIsi(w, t), '', t)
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

const crcT = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (b) => {
  let x = 0xffffffff
  for (const v of b) x = crcT[(x ^ v) & 0xff] ^ (x >>> 8)
  return (x ^ 0xffffffff) >>> 0
}
const chunkPng = (t, d) => {
  const l = Buffer.alloc(4)
  l.writeUInt32BE(d.length)
  const td = Buffer.concat([Buffer.from(t, 'latin1'), d])
  const c = Buffer.alloc(4)
  c.writeUInt32BE(crc(td))
  return Buffer.concat([l, td, c])
}
const sisip = (b, posisi, x) => Buffer.concat([b.subarray(0, posisi), x, b.subarray(posisi)])

test('review D1–D3: struktur sampai ujung, APNG ditolak, metadata tanpa penanda berkas lain; berkas sah tetap lolos', async () => {
  const p = await png()
  const j = await jpg()
  const jExif = await warna(40, 30)
    .jpeg()
    .withMetadata({ exif: { IFD0: { Copyright: 'Densus 88' } } })
    .toBuffer()
  assert.ok(pngStruktur(p) && jpgStruktur(j) && jpgStruktur(jExif), 'PNG/JPG sharp sah')
  assert.equal(await gambarAman(jExif, 'jpg'), true, 'JPG ber-EXIF sah')
  const ac = Buffer.alloc(8)
  ac.writeUInt32BE(2, 0)
  const idat = p.indexOf(Buffer.from('IDAT')) - 4
  const kasus = {
    'PNG + ZIP + 1 byte': [Buffer.concat([p, zip(), Buffer.from('x')]), 'png'],
    'JPG + ZIP + 1 byte': [Buffer.concat([j, zip(), Buffer.from('x')]), 'jpg'],
    'PNG + HTML di ekor': [Buffer.concat([p, Buffer.from('<html><script>alert(1)</script>')]), 'png'],
    'JPG + FFD9 tempelan sesudah ZIP': [Buffer.concat([j, zip(), Buffer.from([0xff, 0xd9])]), 'jpg'],
    'APNG (acTL)': [sisip(p, idat, chunkPng('acTL', ac)), 'png'],
    'PNG tEXt berisi %PDF': [sisip(p, 33, chunkPng('tEXt', Buffer.from('a\0%PDF-1.4 %%EOF', 'latin1'))), 'png'],
    'PNG tEXt berisi <svg': [sisip(p, 33, chunkPng('tEXt', Buffer.from('a\0<svg onload=x>', 'latin1'))), 'png'],
    'JPG COM berisi <script': [
      sisip(j, 2, Buffer.concat([Buffer.from([0xff, 0xfe, 0x00, 0x12]), Buffer.from('<script>x</script')])),
      'jpg',
    ],
    'PNG terpotong (tanpa IEND)': [p.subarray(0, p.length - 12), 'png'],
  }
  for (const [nama, [b, t]] of Object.entries(kasus)) assert.equal(await gambarAman(b, t), false, nama)
  // WEBP: flag VP8X harus cocok dengan chunk yang ada.
  const w = await alpha()
  const flagSalah = Buffer.from(w)
  flagSalah[20] |= 0x08 // klaim EXIF tanpa chunk EXIF
  assert.equal(webpSah(flagSalah), null, 'flag EXIF tanpa chunk')
})
