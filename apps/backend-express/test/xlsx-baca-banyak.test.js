/** R5H52 T13: bacaXlsxBanyak — banyak sheet sekali baca, anggaran baris bersama, sheet terpilih saja. */
import assert from 'node:assert/strict'
import test from 'node:test'

import { buildXlsx } from '../src/http/xlsx.js'
import { BacaError, bacaXlsx, bacaXlsxBanyak } from '../src/http/xlsx-baca.js'

const wb = buildXlsx([
  {
    name: 'A',
    rows: [
      ['x', 1],
      ['y', 2],
    ],
  },
  { name: 'REKAP', rows: [['r']] },
  { name: 'B', rows: [['z']] },
])

test('bacaXlsxBanyak: memilih sheet, urutan workbook, isi sama dengan bacaXlsx', () => {
  const h = bacaXlsxBanyak(wb, { pilih: (n) => n !== 'REKAP' })
  assert.deepEqual(h.sheets, ['A', 'REKAP', 'B'])
  assert.deepEqual(
    h.dibaca.map((d) => d.sheet),
    ['A', 'B'],
  )
  assert.deepEqual(h.ditolak, [])
  assert.deepEqual(h.dibaca[0].rows, bacaXlsx(wb, { sheet: 'A' }).rows)
})

test('bacaXlsxBanyak: batas baris berlaku untuk semua sheet bersama', () => {
  assert.equal(bacaXlsxBanyak(wb, { maxBarisTotal: 4 }).dibaca.length, 3)
  assert.throws(
    () => bacaXlsxBanyak(wb, { maxBarisTotal: 3 }),
    (e) => e instanceof BacaError && e.code === 'terlalu_banyak',
  )
})

test('bacaXlsxBanyak: jumlah sheet terpilih dibatasi; anggaran inflate dibagi', () => {
  assert.throws(
    () => bacaXlsxBanyak(wb, { maxSheet: 2 }),
    (e) => e.code === 'terlalu_banyak',
  )
  assert.throws(
    () => bacaXlsxBanyak(wb, { budget: { sisa: 50 } }),
    (e) => e.code === 'bukan_xlsx',
  )
})

test('bacaXlsx tidak berubah: batas baris per panggilan', () => {
  assert.throws(
    () => bacaXlsx(wb, { sheet: 'A', maxBaris: 1 }),
    (e) => e.code === 'terlalu_banyak',
  )
  assert.equal(bacaXlsx(wb, { sheet: 'A', maxBaris: 2 }).rows.size, 2)
})

/** Review R5H52 W1: workbook raksasa (banyak <sheet>, relasi tidak cocok) ditolak cepat, linear, di ketiga pembaca. */
test('review W1: > MAKS_SHEET_WORKBOOK sheet → terlalu_banyak, cepat; 255 sheet tetap terbaca', async () => {
  const { zip } = await import('./zip-mentah.js')
  const { MAKS_SHEET_WORKBOOK, daftarSheet } = await import('../src/http/xlsx-baca.js')
  assert.equal(MAKS_SHEET_WORKBOOK, 255)
  const bom = (n, id = 'z') =>
    zip([
      {
        name: 'xl/workbook.xml',
        text: `<workbook><sheets>${`<sheet name="REKAP" r:id="${id}"/>`.repeat(n)}</sheets></workbook>`,
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        text: `<Relationships>${'<Relationship Id="q" Target="worksheets/sheet1.xml"/>'.repeat(n)}</Relationships>`,
      },
    ])
  const besar = bom(20000)
  const t0 = Date.now()
  for (const baca of [() => bacaXlsxBanyak(besar), () => daftarSheet(besar), () => bacaXlsx(besar, { sheet: 'X' })]) {
    assert.throws(baca, (e) => e instanceof BacaError && e.code === 'terlalu_banyak')
  }
  assert.ok(Date.now() - t0 < 1000, `ditolak dalam ${Date.now() - t0} ms`)
  assert.equal(daftarSheet(bom(255, 'q')).length, 255)
  assert.throws(
    () => daftarSheet(bom(256, 'q')),
    (e) => e.code === 'terlalu_banyak',
  )
})
