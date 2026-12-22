import assert from 'node:assert/strict'
import { crc32, deflateRawSync } from 'node:zlib'
import { test } from 'node:test'

import { atribut, elemen, pertama, tanpa } from '../src/http/xml-pindai.js'
import { bacaXlsx } from '../src/http/xlsx-baca.js'
import { buildXlsx } from '../src/http/xlsx.js'
import { parseMyinterest } from '../src/modules/subbagren/myinterest-xlsx.js'

/** Zip deflate minimal (pola security/scenarios/r5h33.js). */
function zip(files) {
  const lokal = []
  const pusat = []
  let off = 0
  for (const [name, text] of files) {
    const plain = Buffer.from(text, 'utf8')
    const data = deflateRawSync(plain)
    const nm = Buffer.from(name)
    const crc = crc32(plain)
    const h = Buffer.alloc(30)
    h.writeUInt32LE(0x04034b50, 0)
    h.writeUInt16LE(20, 4)
    h.writeUInt16LE(8, 8)
    h.writeUInt32LE(crc, 14)
    h.writeUInt32LE(data.length, 18)
    h.writeUInt32LE(plain.length, 22)
    h.writeUInt16LE(nm.length, 26)
    lokal.push(h, nm, data)
    const c = Buffer.alloc(46)
    c.writeUInt32LE(0x02014b50, 0)
    c.writeUInt16LE(20, 4)
    c.writeUInt16LE(20, 6)
    c.writeUInt16LE(8, 10)
    c.writeUInt32LE(crc, 16)
    c.writeUInt32LE(data.length, 20)
    c.writeUInt32LE(plain.length, 24)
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
const WB = '<workbook><sheets><sheet name="DATA KGB DAN SL" sheetId="1" r:id="rId1"/></sheets></workbook>'
const RELS = '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'
const SHEET = '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row></sheetData></worksheet>'
const berkas = ({ wb = WB, rels = RELS, sheet = SHEET, shared = '<sst><si><t>NAMA</t></si></sst>' } = {}) =>
  zip([
    ['xl/workbook.xml', wb],
    ['xl/_rels/workbook.xml.rels', rels],
    ['xl/worksheets/sheet1.xml', sheet],
    ['xl/sharedStrings.xml', shared],
  ])

test('xml-pindai: elemen, kosong, atribut, tanpa, batas nama tag', () => {
  const xml = '<sheets><sheet name="A &amp; B" r:id="rId1"/><sheet  name="C" r:id="rId2"></sheet></sheets>'
  assert.deepEqual(
    [...elemen(xml, 'sheet')].map((e) => [atribut(e.attrs, 'name'), atribut(e.attrs, 'r:id'), e.inner]),
    [
      ['A &amp; B', 'rId1', null],
      ['C', 'rId2', ''],
    ],
  )
  assert.equal(pertama('<si><r><t xml:space="preserve"> a </t></r><t>b</t></si>', 't').inner, ' a ')
  assert.equal(tanpa('<t>x</t><rPh sb="0"><t>fonetik</t></rPh><t>y</t>', 'rPh'), '<t>x</t><t>y</t>')
  assert.equal(atribut(' xr:id="x" id="y"', 'id'), 'y', 'atribut berawalan nama lain tidak tertukar')
  assert.equal(atribut(' r="A1"', 't'), undefined)
  assert.equal([...elemen('<si>a</si><si>b', 'si')].length, 1, 'tag tanpa penutup menghentikan pemindaian')
})

test('review W1: XML jahat (tag tidak ditutup) diproses linear, bukan kuadratik', () => {
  const N = 1 << 20
  for (const [label, opsi] of [
    ['sharedStrings <si> tanpa penutup', { shared: '<sst>' + '<si>'.repeat(N) }],
    ['<si><t> tanpa penutup', { shared: '<sst><si>' + '<t>'.repeat(N) + '</si>' }],
    ['<si><rPh> tanpa penutup', { shared: '<sst><si>' + '<rPh>'.repeat(N) + '</si>' }],
    ['sel <c> tanpa penutup', { sheet: '<worksheet><sheetData>' + '<c r="A1">'.repeat(N) }],
    ['sel <v> tanpa penutup', { sheet: '<worksheet><sheetData><c r="A1">' + '<v>'.repeat(N) + '</c>' }],
    ['<sheet tanpa >', { wb: '<workbook>' + '<sheet'.repeat(N) }],
    ['<Relationship tanpa >', { rels: '<Relationships>' + '<Relationship '.repeat(N) }],
  ]) {
    const t = performance.now()
    try {
      bacaXlsx(berkas(opsi), { sheet: 'DATA KGB DAN SL' })
    } catch {}
    try {
      parseMyinterest(berkas(opsi))
    } catch {}
    const ms = performance.now() - t
    assert.ok(ms < 3000, `${label}: ${Math.round(ms)} ms`)
  }
})

test('bacaXlsx tetap membaca berkas sah (shared, inline, kosong, fonetik, date1904)', () => {
  const buf = buildXlsx([
    {
      name: 'DATA KGB DAN SL',
      rows: [
        [{ v: 'NAMA', bold: true }, 'NRP'],
        ['Budi', 12345678],
      ],
    },
  ])
  const r = bacaXlsx(buf, { sheet: 'data kgb dan sl' })
  assert.equal(r.sheet, 'DATA KGB DAN SL')
  assert.equal(r.rows.get(1).get(1).v, 'NAMA')
  assert.equal(r.rows.get(2).get(1).v, 'Budi')
  assert.equal(r.rows.get(2).get(2).v, '12345678')
  const r2 = bacaXlsx(
    berkas({
      wb: '<workbook><workbookPr date1904="true"/><sheets><sheet name="DATA KGB DAN SL" sheetId="1" r:id="rId1"/></sheets></workbook>',
      shared: '<sst><si/><si><r><t>A</t></r><rPh><t>x</t></rPh><r><t xml:space="preserve">B</t></r></si></sst>',
      sheet:
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>1</v></c><c r="B1" t="inlineStr"><is><t>i</t></is></c><c r="C1"/><c r="D1" t="e"><v>#N/A</v></c></row></sheetData></worksheet>',
    }),
    { sheet: 'DATA KGB DAN SL' },
  )
  assert.equal(r2.date1904, true)
  assert.equal(r2.rows.get(1).get(1).v, 'AB', 'shared indeks 1 (si kosong tidak menggeser), rPh dibuang')
  assert.equal(r2.rows.get(1).get(2).v, 'i')
  assert.equal(r2.rows.get(1).has(3), false)
  assert.equal(r2.rows.get(1).get(4).galat, true)
})
