import assert from 'node:assert/strict'
import test from 'node:test'

import {
  MAKS_RUJUKAN,
  MAKS_TEKS_RUJUKAN,
  bacaDaftarRujukan,
  diffRujukan,
  metaAudit,
  ringkasanRujukan,
  teksLama,
} from '../src/modules/subbagbinfung/perkasatfung-rujukan.js'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

function galat(fn, kode) {
  assert.throws(fn, (e) => e.status === 400 && e.code === kode, kode)
}

test('R5H44 validator: bentuk butir yang sah', () => {
  assert.deepEqual(bacaDaftarRujukan([]), [])
  assert.deepEqual(bacaDaftarRujukan([{ teks: '  UU No. 2 Tahun 2002 ' }, { sumber: 'perpol', id: A.toUpperCase() }]), [
    { jenis: 'teks', teks: 'UU No. 2 Tahun 2002' },
    { jenis: 'arsip', sumber: 'perpol', id: A },
  ])
  assert.deepEqual(bacaDaftarRujukan([{ butir: B }], { bolehButir: true }), [{ jenis: 'butir', id: B }])
  assert.equal(bacaDaftarRujukan(Array.from({ length: MAKS_RUJUKAN }, () => ({ teks: 'x' }))).length, 30)
  assert.equal(bacaDaftarRujukan([{ teks: 'é'.repeat(MAKS_TEKS_RUJUKAN) }])[0].teks.length, 500)
})

test('R5H44 validator: bentuk lain → 400 invalid_input', () => {
  for (const v of [
    undefined,
    null,
    'UU No. 2',
    {},
    [null],
    [[]],
    ['teks'],
    [{}],
    Array.from({ length: MAKS_RUJUKAN + 1 }, () => ({ teks: 'x' })),
    [{ teks: '' }],
    [{ teks: '   ' }],
    [{ teks: 'a'.repeat(MAKS_TEKS_RUJUKAN + 1) }],
    [{ teks: 'baris\nkedua' }],
    [{ teks: 'a\u0007' }],
    [{ teks: 5 }],
    [{ teks: 'x', lain: 1 }],
    [{ sumber: 'sop', id: A }],
    [{ sumber: 'perkasatfung', id: A }],
    [{ sumber: 'teks', id: A }],
    [{ sumber: '__proto__', id: A }],
    [{ sumber: 'perpol', id: 'bukan-uuid' }],
    [{ sumber: 'perpol' }],
    [{ id: A }],
    [{ sumber: 'perpol', id: A, judul: 'disuntik' }],
    [{ butir: A }], // tanpa bolehButir (POST)
    [JSON.parse('{"__proto__":{"teks":"x"}}')],
    [JSON.parse('{"teks":"x","__proto__":1}')],
    [Object.create({ teks: 'x' })],
  ])
    galat(() => bacaDaftarRujukan(v), 'invalid_input')
  galat(() => bacaDaftarRujukan([{ butir: 'x' }], { bolehButir: true }), 'invalid_input')
})

test('R5H44 validator: sumber atau butir yang sama dua kali → 400 rujukan_ganda (J11)', () => {
  galat(
    () =>
      bacaDaftarRujukan([
        { sumber: 'perpol', id: A },
        { sumber: 'perpol', id: A.toUpperCase() },
      ]),
    'rujukan_ganda',
  )
  galat(() => bacaDaftarRujukan([{ butir: A }, { butir: A }], { bolehButir: true }), 'rujukan_ganda')
  // Sumber berbeda dengan id sama bukan ganda (tabel lain); teks kembar tidak dicek.
  assert.equal(
    bacaDaftarRujukan([
      { sumber: 'perpol', id: A },
      { sumber: 'dokumen_hukum', id: A },
    ]).length,
    2,
  )
  assert.equal(bacaDaftarRujukan([{ teks: 'x' }, { teks: 'x' }]).length, 2)
})

const t1 = { id: '1', sumber: 'teks', teks: 'UU No. 2 Tahun 2002' }
const t2 = { id: '2', sumber: 'perpol', judul: 'Perpol No. 3 Tahun 2024', tentang: 'Tata Naskah' }
const t3 = { id: '3', sumber: 'teks', teks: 'Perkap No. 14' }

test('R5H44 diff: tambah, hapus, urutan, tanpa perubahan (J9, R3)', () => {
  assert.deepEqual(diffRujukan([t1, t2], [t1, t2]), { dihapus: [], ditambah: [], urutan: false, berubah: false })
  const baru = { sumber: 'teks', teks: 'baru' }
  let d = diffRujukan([t1, t2], [t1, baru])
  assert.deepEqual(d.dihapus, [t2])
  assert.deepEqual(d.ditambah, [baru])
  assert.equal(d.urutan, false)
  assert.equal(d.berubah, true)
  d = diffRujukan([t1, t2, t3], [t3, t1, t2])
  assert.deepEqual([d.dihapus, d.ditambah, d.urutan], [[], [], true])
  // Pilih ulang sumber yang sama = butir lama dihapus + butir baru ditambahkan.
  const pilihUlang = {
    sumber: 'perpol',
    sumberId: 'x',
    judul: 'Perpol No. 3 Tahun 2024 (perbaikan)',
    tentang: 'Tata Naskah',
  }
  d = diffRujukan([t1, t2], [t1, pilihUlang])
  assert.deepEqual([d.dihapus, d.ditambah, d.urutan], [[t2], [pilihUlang], false])
  // Menghapus butir di tengah tidak dianggap mengubah urutan.
  assert.equal(diffRujukan([t1, t2, t3], [t1, t3]).urutan, false)
  assert.equal(diffRujukan([], []).berubah, false)
})

test('R5H44 kolom lama: satu butir per baris, arsip "<judul> tentang <tentang>", dipotong 4000 (J12, R1, R11)', () => {
  assert.equal(teksLama([]), null)
  assert.equal(teksLama([t1, t2]), 'UU No. 2 Tahun 2002\nPerpol No. 3 Tahun 2024 tentang Tata Naskah')
  const panjang = Array.from({ length: 30 }, () => ({ sumber: 'teks', teks: 'é'.repeat(500) }))
  const s = teksLama(panjang)
  assert.equal([...s].length, 4000)
  assert.ok(s.endsWith('…'))
  const pas = [{ sumber: 'teks', teks: 'a'.repeat(4000) }]
  assert.equal(teksLama(pas), 'a'.repeat(4000))
})

test('R5H44 audit: hanya hitungan, tanpa teks', () => {
  assert.deepEqual(metaAudit([t1, t2, t3]), { jumlah: 3, sumber: { teks: 2, perpol: 1, dokumen_hukum: 0, perkap: 0 } })
})

test('R5H44 review D4: satu ringkasan riwayat per simpan, ≤ 300 karakter', () => {
  const d = (dihapus, ditambah, urutan = false) => ({ dihapus, ditambah, urutan })
  assert.equal(ringkasanRujukan(d([], [t1])), 'Rujukan ditambahkan: UU No. 2 Tahun 2002')
  assert.equal(ringkasanRujukan(d([t2], [])), 'Rujukan dihapus: Perpol No. 3 Tahun 2024')
  assert.equal(ringkasanRujukan(d([], [], true)), 'Urutan rujukan diubah')
  assert.equal(
    ringkasanRujukan(d([t3], [t1, t2], true)),
    'Rujukan dihapus: Perkap No. 14 · ditambahkan: UU No. 2 Tahun 2002; Perpol No. 3 Tahun 2024 · urutan diubah',
  )
  const banyak = Array.from({ length: 30 }, (_, i) => ({ sumber: 'teks', teks: `${'😀'.repeat(20)} ${i}` }))
  const s = ringkasanRujukan(d([], banyak))
  assert.equal([...s].length, 300)
  assert.ok(s.endsWith('…'))
  assert.ok(
    [...s].every((ch) => ch.length === 2 || !/[\uD800-\uDFFF]/.test(ch)),
    'tidak memotong pasangan surrogate',
  )
})
