import assert from 'node:assert/strict'
import test from 'node:test'
import { crc32 } from 'node:zlib'

import { officeAman, tipeBerkasDariIsi } from '../src/modules/subbagbinfung/berkas-aman.js'

/** Zip tanpa kompresi (cukup untuk pemeriksa paket). */
function zip(files) {
  const lokal = []
  const pusat = []
  let off = 0
  for (const { name, text } of files) {
    const data = Buffer.from(text, 'utf8')
    const nm = Buffer.from(name)
    const crc = crc32(data)
    const h = Buffer.alloc(30)
    h.writeUInt32LE(0x04034b50, 0)
    h.writeUInt16LE(20, 4)
    h.writeUInt32LE(crc, 14)
    h.writeUInt32LE(data.length, 18)
    h.writeUInt32LE(data.length, 22)
    h.writeUInt16LE(nm.length, 26)
    lokal.push(h, nm, data)
    const c = Buffer.alloc(46)
    c.writeUInt32LE(0x02014b50, 0)
    c.writeUInt16LE(20, 4)
    c.writeUInt16LE(20, 6)
    c.writeUInt32LE(crc, 16)
    c.writeUInt32LE(data.length, 20)
    c.writeUInt32LE(data.length, 24)
    c.writeUInt16LE(nm.length, 28)
    c.writeUInt32LE(off, 42)
    pusat.push(c, nm)
    off += 30 + nm.length + data.length
  }
  const cd = Buffer.concat(pusat)
  const e = Buffer.alloc(22)
  e.writeUInt32LE(0x06054b50, 0)
  e.writeUInt16LE(files.length, 8)
  e.writeUInt16LE(files.length, 10)
  e.writeUInt32LE(cd.length, 12)
  e.writeUInt32LE(off, 16)
  return Buffer.concat([...lokal, cd, e])
}
const CT = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'
const xlsx = (...lain) =>
  zip([
    { name: '[Content_Types].xml', text: CT },
    { name: 'xl/workbook.xml', text: '<x/>' },
    ...lain.map((name) => ({ name, text: 'x' })),
  ])
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

test('printerSettings bawaan Office diterima (xl, word, ppt), termasuk relasinya dari sheet', async () => {
  const buf = zip([
    { name: '[Content_Types].xml', text: CT },
    { name: 'xl/workbook.xml', text: '<x/>' },
    { name: 'xl/printerSettings/printerSettings1.bin', text: 'DEVMODE' },
    {
      name: 'xl/worksheets/_rels/sheet2.xml.rels',
      text: `<Relationships><Relationship Id="rId1" Type="${REL}/printerSettings" Target="../printerSettings/printerSettings1.bin"/></Relationships>`,
    },
  ])
  assert.equal(officeAman(buf), true)
  assert.equal(await tipeBerkasDariIsi(buf, 'xlsx'), 'xlsx')
  assert.equal(officeAman(xlsx('xl/printerSettings/printerSettings12.bin')), true)
  assert.equal(
    officeAman(
      zip([
        { name: '[Content_Types].xml', text: CT },
        { name: 'word/document.xml', text: '<x/>' },
        { name: 'word/printerSettings/printerSettings1.bin', text: 'x' },
      ]),
    ),
    true,
  )
})

test('larangan lain tetap: .bin di luar jalur printerSettings persis, makro, ActiveX, OLE', () => {
  for (const n of [
    'xl/printerSettings/evil.bin',
    'xl/printerSettings/printerSettings1.bin.exe',
    'printerSettings/printerSettings1.bin',
    'xl/media/printerSettings1.bin',
    'xl/printerSettings/sub/printerSettings1.bin',
    'xl/vbaProject.bin',
    'xl/activeX/activeX1.xml',
    'xl/embeddings/oleObject1.bin',
    'xl/externalLinks/externalLink1.xml',
    'xl/printerSettings/printerSettings1.exe',
  ]) {
    assert.equal(officeAman(xlsx(n)), false, n)
  }
})

test('review D5: printerSettings dipersempit — relasi wajib bertipe printerSettings, ukuran ≤ 64 KB', () => {
  const dengan = (tipe) =>
    zip([
      { name: '[Content_Types].xml', text: CT },
      { name: 'xl/workbook.xml', text: '<x/>' },
      { name: 'xl/printerSettings/printerSettings1.bin', text: 'DEVMODE' },
      {
        name: 'xl/worksheets/_rels/sheet1.xml.rels',
        text: `<Relationships><Relationship Id="rId1" Type="${tipe}" Target="../printerSettings/printerSettings1.bin"/></Relationships>`,
      },
    ])
  assert.equal(officeAman(dengan(`${REL}/printerSettings`)), true)
  for (const t of [
    `${REL}/oleObject`,
    `${REL}/package`,
    `${REL}/image`,
    'http://schemas.microsoft.com/office/2006/relationships/vbaProject',
  ]) {
    assert.equal(officeAman(dengan(t)), false, t)
  }
  const besar = zip([
    { name: '[Content_Types].xml', text: CT },
    { name: 'xl/workbook.xml', text: '<x/>' },
    { name: 'xl/printerSettings/printerSettings1.bin', text: 'x'.repeat((64 << 10) + 1) },
  ])
  assert.equal(officeAman(besar), false, '> 64 KB ditolak')
  assert.equal(officeAman(xlsx('XL/printerSettings/printerSettings1.bin')), false, 'huruf besar bukan jalur persis')
})
