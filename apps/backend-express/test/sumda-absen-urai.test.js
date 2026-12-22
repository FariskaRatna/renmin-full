import assert from 'node:assert/strict'
import test from 'node:test'

import { buildXlsx } from '../src/http/xlsx.js'
import { kunciNama, namaSheetDari, namaSheetSah, uraiBerkas } from '../src/modules/subbagsumda/absen-urai.js'

const J = [
  'NAMA',
  'PANGKAT',
  'NRP',
  'JABATAN',
  'NIVELERING',
  'BAGIAN',
  'TANDA POLWAN/PNS WANITA',
  'STATUS',
  'URUTAN PANGKAT',
  'URUTAN BAGIAN',
  'JABATAN LAMA',
]
const sheet = (name, rows, { keadaan = false } = {}) => ({
  name,
  rows: [
    keadaan ? [...J, 'KEADAAN'] : J,
    ...rows.map(([nama, nrp, jab, bag, ub, st, jl, k]) => [
      nama,
      nama ? 'AKBP' : '',
      nrp,
      jab,
      'III',
      bag,
      '',
      st,
      nama ? 29 : 0,
      ub,
      jl,
      ...(keadaan ? [k ?? ''] : []),
    ]),
  ],
})
const urai = (sheets, opsi) => uraiBerkas(buildXlsx(sheets), opsi)
const kode = (h) => [...h.galat, ...h.peringatan].map((x) => x.kode)

test('R5H52 urai: sheet REKAP/KELUAR-MASUK diabaikan, DSP = jumlah baris, terisi = NRP ada', () => {
  const h = urai([
    sheet('PIMPINAN', [
      ['A', '70010001', 'KADEN', 'PIMPINAN', 1, 'NKRI 7', 'LAMA'],
      ['', '', 'WAKADEN', 'PIMPINAN', 1],
    ]),
    sheet('URKEU', [
      ['B', '70010002', 'KAURKEU', 'URKEU', 3],
      ['', '', 'BAMIN', 'URKEU', 3],
      ['', '', 'BAMIN', 'URKEU', 3],
    ]),
    {
      name: 'REKAP PERBAGIAN',
      rows: [
        ['BAGIAN', 'JUMLAH'],
        ['X', 1],
      ],
    },
    { name: 'KELUAR-MASUK', rows: [J, ['Z', '', '1', 'X', '', 'X']] },
    { name: 'Catatan', rows: [['bebas']] },
  ])
  assert.deepEqual(h.hitung, { baris: 5, slot: 5, terisi: 2, lowong: 3 })
  assert.deepEqual(h.sheets.dibaca, ['PIMPINAN', 'URKEU'])
  assert.ok(
    h.sheets.diabaikan.includes('REKAP PERBAGIAN') &&
      h.sheets.diabaikan.includes('KELUAR-MASUK') &&
      h.sheets.diabaikan.includes('Catatan'),
  )
  const urkeu = h.bagian.find((b) => b.nama === 'URKEU')
  assert.equal(urkeu.urutan, 3)
  assert.deepEqual(
    urkeu.jabatan.map((j) => [j.jabatan, j.dsp, j.ke]),
    [
      ['KAURKEU', 1, 1],
      ['BAMIN', 2, 2],
    ],
  )
  assert.deepEqual(
    h.orang.map((o) => [o.nomor, o.isian]),
    [
      ['70010001', { statusPenugasan: 'NKRI 7', jabatanLama: 'LAMA' }],
      ['70010002', {}],
    ],
  )
  assert.equal(h.bagian[0].namaSingkat, null)
})

test('R5H52 urai R3: baris KEADAAN LEBIH/DI LUAR FORMASI tidak menambah DSP; LUAR tidak membuat formasi', () => {
  const h = urai([
    sheet(
      'X',
      [
        ['A', '70010001', 'KADEN', 'BAG X', 1, '', '', 'TERISI'],
        ['B', '70010002', 'KADEN', 'BAG X', 1, '', '', 'LEBIH'],
        ['C', '70010003', 'TIDAK ADA', 'BAG X', 1, '', '', 'DI LUAR FORMASI'],
        ['D', '70010004', 'NOL', 'BAG X', 1, '', '', 'LEBIH'],
        ['', '', 'KADEN', 'BAG X', 1, '', '', 'LOWONG'],
      ],
      { keadaan: true },
    ),
  ])
  const bg = h.bagian[0]
  assert.deepEqual(
    bg.jabatan.map((j) => [j.jabatan, j.dsp]),
    [
      ['KADEN', 2],
      ['NOL', 0],
    ],
  )
  assert.deepEqual(h.hitung, { baris: 5, slot: 2, terisi: 1, lowong: 1 })
  assert.equal(h.orang.length, 4) // isian Master tetap dibaca dari baris lebih/luar
  assert.equal(bg.namaSingkat, 'X')
})

test('R5H52 urai R10: BAGIAN kosong diisi (satu nilai di sheet / tetangga sama), selainnya galat', () => {
  const satu = urai([
    sheet('SI PROVOS', [
      ['A', '70010001', 'KASI', 'SI PROVOS', 5],
      ['', '', 'BAMIN', '', 5],
    ]),
  ])
  assert.deepEqual(kode(satu), ['bagian_diisi'])
  assert.equal(satu.bagian[0].jabatan.length, 2)
  const gab = urai([
    sheet('Gabungan', [
      ['', '', 'J1', 'A1', 1],
      ['', '', 'J2', '', 1],
      ['', '', 'J3', 'A1', 1],
      ['', '', 'J4', '', 2],
      ['', '', 'J5', 'B1', 2],
    ]),
  ])
  assert.deepEqual(
    gab.galat.map((g) => [g.kode, g.baris]),
    [['bagian_kosong', 5]],
  )
  assert.deepEqual(
    gab.peringatan.map((g) => [g.kode, g.baris]),
    [['bagian_diisi', 3]],
  )
})

test('R5H52 urai R11: Gabungan + sheet lain → Gabungan diabaikan; sheet= memaksa', () => {
  const s = [
    sheet('Gabungan', [
      ['', '', 'J1', 'A1', 1],
      ['', '', 'J1', 'A1', 1],
    ]),
    sheet('A1', [['', '', 'J1', 'A1', 1]]),
  ]
  const h = urai(s)
  assert.deepEqual(h.sheets.dibaca, ['A1'])
  assert.ok(kode(h).includes('gabungan_diabaikan'))
  assert.equal(h.bagian[0].jabatan[0].dsp, 1)
  const g = urai(s, { sheet: 'gabungan' })
  assert.deepEqual(g.sheets.dibaca, ['Gabungan'])
  assert.equal(g.bagian[0].jabatan[0].dsp, 2)
  assert.throws(
    () => urai(s, { sheet: 'TIDAK' }),
    (e) => e.code === 'sheet_tidak_ditemukan' && e.status === 400,
  )
})

test('R5H52 urai R9: urutan bagian berbeda → peringatan, nilai pertama dipakai; tanpa nomor = null', () => {
  const h = urai([
    sheet('Gabungan', [
      ['', '', 'J1', 'A1', 4],
      ['', '', 'J2', 'A1', 5],
      ['', '', 'J1', 'B1', ''],
    ]),
  ])
  assert.deepEqual(
    h.bagian.map((b) => [b.nama, b.urutan]),
    [
      ['A1', 4],
      ['B1', null],
    ],
  )
  assert.ok(kode(h).includes('urutan_bagian_beda'))
})

test('R5H52 urai: nivelering berbeda, jabatan kosong, teks tidak sah, nomor kosong, isian terlalu panjang', () => {
  const h = urai([
    {
      name: 'S',
      rows: [
        J,
        ['A', '', '70010001', 'J1', 'III', 'B1', '', '', 29, 1, ''],
        ['B', '', '70010002', 'J1', 'IV', 'B1', '', '', 29, 1, ''],
        ['C', '', '70010003', '', 'IV', 'B1', '', '', 29, 1, ''],
        ['D', '', '70010004', 'J‮X', '', 'B1', '', '', 29, 1, ''],
        ['E', '', '', 'J1', '', 'B1', '', '', 29, 1, ''],
        ['F', '', '70010006', 'J1', '', 'B1', '', 'x'.repeat(31), 29, 1, ''],
      ],
    },
  ])
  assert.deepEqual(
    h.galat.map((g) => g.kode),
    ['jabatan_kosong', 'teks_tidak_sah'],
  )
  assert.deepEqual(h.peringatan.map((g) => g.kode).sort(), [
    'isian_master_tidak_sah',
    'nivelering_beda',
    'nomor_kosong',
  ])
  assert.equal(h.bagian[0].jabatan[0].nivelering, 'III')
  assert.equal(h.orang.find((o) => o.nomor === '70010006').isian, null)
})

test('R5H52 urai: tanpa sheet nominatif / bukan xlsx / judul ganda', () => {
  assert.throws(
    () => urai([{ name: 'X', rows: [['A', 'B']] }]),
    (e) => e.code === 'sheet_nominatif_tidak_ada',
  )
  assert.throws(
    () => uraiBerkas(Buffer.from('bukan zip')),
    (e) => e.code === 'bukan_xlsx' && e.status === 400,
  )
  assert.throws(
    () => urai([{ name: 'X', rows: [[...J, 'NRP']] }]),
    (e) => e.code === 'kolom_ganda',
  )
})

test('R5H52 urai: batas baris total -> 413 terlalu_banyak', () => {
  const rows = Array.from({ length: 10001 }, (_, i) => ['', '', `J${i % 5}`, 'B1', 1])
  assert.throws(
    () => urai([sheet('B1', rows)]),
    (e) => e.code === 'terlalu_banyak' && e.status === 413,
  )
})

test('R5H52 nama sheet: sah, turunan nama, kunci nama', () => {
  assert.ok(namaSheetSah('DKI JAKARTA'))
  for (const s of ['', ' X', 'A:B', "'X", 'Gabungan', 'x'.repeat(32), 'A/B']) assert.ok(!namaSheetSah(s), s)
  assert.equal(namaSheetDari('SATGASWIL A:B'), 'SATGASWIL A B')
  assert.equal(namaSheetDari('gabungan'), 'gabungan (1)')
  assert.equal([...namaSheetDari('x'.repeat(50))].length, 31)
  assert.equal(kunciNama('  Uji  Bagian  A '), 'uji bagian a')
})

/** Review R5H52 W2: sel raksasa ditolak SEBELUM dibersihkan; 2.000 baris × 12 kolom sel 100 ribu karakter (shared string) tetap cepat. */
test('review W2: sel raksasa → teks_terlalu_panjang tanpa memproses isinya; KEADAAN/NRP raksasa aman', async () => {
  const { zip } = await import('./zip-mentah.js')
  const judul = [...J, 'KEADAAN']
  const sst = `<sst>${[...judul, `${'A'.repeat(99990)} B`].map((t) => `<si><t>${t}</t></si>`).join('')}</sst>`
  const kol = (i) => String.fromCharCode(65 + i)
  let rows = `<row r="1">${judul.map((_, i) => `<c r="${kol(i)}1" t="s"><v>${i}</v></c>`).join('')}</row>`
  for (let r = 2; r <= 2001; r++)
    rows += `<row r="${r}">${judul.map((_, i) => `<c r="${kol(i)}${r}" t="s"><v>${judul.length}</v></c>`).join('')}</row>`
  const buf = zip([
    { name: 'xl/workbook.xml', text: '<workbook><sheets><sheet name="SEC" r:id="rId1"/></sheets></workbook>' },
    {
      name: 'xl/_rels/workbook.xml.rels',
      text: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    },
    { name: 'xl/sharedStrings.xml', text: sst, deflate: true },
    { name: 'xl/worksheets/sheet1.xml', text: `<worksheet><sheetData>${rows}</sheetData></worksheet>`, deflate: true },
  ])
  const t0 = Date.now()
  const h = uraiBerkas(buf)
  const ms = Date.now() - t0
  assert.ok(ms < 1500, `diproses ${ms} ms`)
  assert.ok(
    h.galat.length > 0 && h.galat.every((g) => g.kode === 'teks_terlalu_panjang'),
    JSON.stringify(h.galat.slice(0, 2)),
  )
  assert.ok(
    [...h.galat, ...h.peringatan].every((w) => (w.nomor ?? '').length <= 64),
    'nomor tidak sah dipotong 64',
  )
})
