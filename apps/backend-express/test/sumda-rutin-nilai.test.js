import assert from 'node:assert/strict'
import test from 'node:test'

import {
  nilaiBulan,
  nilaiItem,
  rapikanUraian,
  rupiah,
  rupiahSel,
  satuan,
  tafsirVolume,
  tebakKategori,
  volume,
} from '../src/modules/subbagsumda/rutin-nilai.js'

const kodeGalat = (fn) => {
  try {
    fn()
    return null
  } catch (e) {
    return `${e.status} ${e.code}`
  }
}

test('R5H50 tafsirVolume: titik ribuan vs desimal (K11), satuan dari sisa teks', () => {
  const kasus = [
    ['18.540 M2', '18540', 'M2'],
    ['2.191 PUCUK', '2191', 'PUCUK'],
    ['1.0 TAHUN', '1', 'TAHUN'],
    ['1.000 ORG', '1000', 'ORG'],
    ['29.200 OH', '29200', 'OH'],
    ['54.750 OH', '54750', 'OH'],
    ['488.0 UNIT', '488', 'UNIT'],
    ['939.0 UNIT', '939', 'UNIT'],
    ['22.0 UNIT', '22', 'UNIT'],
    ['2,5 OH', '2.5', 'OH'],
    ['12 ORG', '12', 'ORG'],
    ['1.500', '1500', ''],
    ['0.5', '0.5', ''],
    ['1 PAKET', '1', 'PAKET'],
  ]
  for (const [v, vol, sat] of kasus) assert.deepEqual(tafsirVolume({ v, num: false }), { volume: vol, satuan: sat }, v)
  assert.deepEqual(tafsirVolume({ v: '488', num: true }), { volume: '488', satuan: '' })
  assert.deepEqual(tafsirVolume({ v: '', num: false }), { volume: null, satuan: '' })
  assert.deepEqual(tafsirVolume(undefined), { volume: null, satuan: '' })
  for (const v of ['-1', '1e5', '18.54.0', 'SATU TAHUN', '12ORG', '1,2345 M'])
    assert.ok(tafsirVolume({ v, num: false }).galat, v)
  assert.ok(tafsirVolume({ v: '1e12', num: true }).galat)
})

test('R5H50 rupiahSel: numerik bulat, toleransi float, teks bertitik ribuan; selain itu galat', () => {
  assert.equal(rupiahSel({ v: '2000000', num: true }), '2000000')
  assert.equal(rupiahSel({ v: '1999999.9999999', num: true }), '2000000')
  assert.equal(rupiahSel({ v: '150.000.000', num: false }), '150000000')
  assert.equal(rupiahSel({ v: 'Rp 150.000', num: false }), '150000')
  assert.equal(rupiahSel({ v: '0', num: true }), '0')
  for (const v of ['', '-', '–']) assert.equal(rupiahSel({ v, num: false }), null, v)
  assert.equal(rupiahSel(undefined), null)
  for (const s of [
    { v: '1.5', num: true },
    { v: '-5', num: true },
    { v: '1e15', num: true },
    { v: 'abc', num: false },
    { v: '1.50', num: false },
    { v: '', num: false, galat: true },
  ]) {
    if (s.galat) {
      assert.deepEqual(rupiahSel({ v: 'x', num: false, galat: true }), { galat: 'nilai_tidak_sah' })
      continue
    }
    assert.deepEqual(rupiahSel(s), { galat: 'nilai_tidak_sah' }, JSON.stringify(s))
  }
})

test('R5H50 tebakKategori: 17 uraian acuan (K10), TAHANAN sebelum PERAWATAN, tanpa kata kunci -> null', () => {
  const acuan = {
    'PEMELIHARAAN GEDUNG RUTAN': 'PEMELIHARAAN',
    'GEDUNG PERKANTORAN DENSUS 88 AT POLRI CIKEAS': null,
    'PEMELIHARAAN GEDUNG KANTOR DENSUS 88 AT POLRI': 'PEMELIHARAAN',
    'PEMELIHARAAN KENDARAAN RODA 4': 'PEMELIHARAAN',
    'PEMELIHARAAN KENDARAAN RODA 6': 'PEMELIHARAAN',
    'PEMELIHARAAN KENDARAAN RODA 2': 'PEMELIHARAAN',
    'PERAWATAN IT RUTAN': 'PEMELIHARAAN',
    'PERAWATAN PERALATAN DIRECTION FINDER': 'PEMELIHARAAN',
    'PERAWATAN PUSAT DATA ANALISIS DAN MONITORING (PDAM)': 'PEMELIHARAAN',
    'IT FLAT JAGA TINDAK': null,
    'PERAWATAN SENPI GENGGAM': 'PEMELIHARAAN',
    'PERAWATAN SENPI BAHU PANJANG': 'PEMELIHARAAN',
    'SEWA MESIN FOTOCOPY': 'SEWA',
    'ATK PERKANTORAN SEHARI-HARI': 'ATK',
    'PENGADAAN MAKAN JAGA TAHANAN': 'KONSUMSI_TAHANAN',
    'PENGADAAN MAKAN TAHANAN': 'KONSUMSI_TAHANAN',
    'PENGADAAN PERAWATAN TAHANAN': 'KONSUMSI_TAHANAN',
  }
  assert.equal(Object.keys(acuan).length, 17)
  for (const [u, k] of Object.entries(acuan)) assert.equal(tebakKategori(u), k, u)
  assert.equal(tebakKategori('bahan bakar genset'), 'BAHAN')
  assert.equal(tebakKategori('PERSEWAAN'), null) // kata utuh, bukan potongan
})

test('R5H50 rapikanUraian: NBSP/spasi ganda dirapikan; kendali, bidi, terlalu pendek ditolak', () => {
  assert.equal(rapikanUraian('  SEWA  MESIN   FOTOCOPY '), 'SEWA MESIN FOTOCOPY')
  for (const v of ['AB', 'SEWA‮X', 'SEWA\tMESIN', 'SEWA\nMESIN', 5, null, 'x'.repeat(301), '\ud800SEWA']) {
    assert.equal(
      kodeGalat(() => rapikanUraian(v)),
      '400 invalid_input',
      JSON.stringify(v),
    )
  }
})

test('R5H50 validasi isian: rupiah, volume, satuan, bulan', () => {
  assert.equal(rupiah('000150'), '150')
  assert.equal(rupiah(2000000), '2000000')
  for (const v of ['1.5', '-1', '1000000000000000', 1.5, -1, '', null, '1e3'])
    assert.equal(
      kodeGalat(() => rupiah(v)),
      '400 invalid_input',
      String(v),
    )
  assert.equal(volume('18540'), '18540')
  assert.equal(volume('2.125'), '2.125')
  assert.equal(volume(''), null)
  for (const v of ['2.1255', '-1', 'abc', '123456789012'])
    assert.equal(
      kodeGalat(() => volume(v)),
      '400 invalid_input',
      v,
    )
  assert.equal(satuan('m2'), 'M2')
  assert.equal(
    kodeGalat(() => satuan('M2<script>')),
    '400 invalid_input',
  )

  const b12 = Array.from({ length: 12 }, (_, i) => ({ bulan: 12 - i, rencana: String(i), realisasi: '0' }))
  const out = nilaiBulan(b12)
  assert.deepEqual(
    out.map((x) => x.bulan),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  )
  assert.equal(
    kodeGalat(() => nilaiBulan(b12.slice(1))),
    '400 invalid_input',
  )
  assert.equal(
    kodeGalat(() => nilaiBulan([...b12.slice(1), { ...b12[1] }])),
    '400 invalid_input',
  )
  assert.equal(
    kodeGalat(() => nilaiBulan([...b12.slice(1), { bulan: 13, rencana: '0', realisasi: '0' }])),
    '400 invalid_input',
  )
  assert.equal(
    kodeGalat(() => nilaiBulan([...b12.slice(1), { bulan: 12, rencana: '0', realisasi: '0', x: 1 }])),
    '400 invalid_body',
  )

  const v = nilaiItem({
    kategori: 'SEWA',
    uraian: 'SEWA MESIN FOTOCOPY',
    pagu: '2000000',
    volume: '120',
    satuan: 'unit',
  })
  assert.deepEqual(v, {
    kategori: 'SEWA',
    uraian: 'SEWA MESIN FOTOCOPY',
    noKontrak: '',
    volume: '120',
    satuan: 'UNIT',
    pagu: '2000000',
    nilaiKontrak: null,
    catatan: '',
    urut: null,
  })
  assert.equal(
    kodeGalat(() => nilaiItem({ kategori: 'LAINNYA', uraian: 'SEWA X', pagu: '1' })),
    '400 invalid_input',
  )
  assert.equal(
    kodeGalat(() => nilaiItem({ kategori: 'SEWA', uraian: 'SEWA X' })),
    '400 invalid_input',
  )
})
