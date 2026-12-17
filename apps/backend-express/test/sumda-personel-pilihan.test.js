/**
 * R5H56: daftar pilihan Master Personel dikelola Superadmin — bagian murni (tanpa DB).
 * Jalankan: npm test   (dari apps/backend-express)
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import { namaTerlarang, nameMaxSet } from '../src/modules/unitwork/master-data.js'
import { OPSI_DROPDOWN } from '../src/modules/unitwork/opsi-dropdown.js'
import { SET_OPSI, SET_PILIHAN } from '../src/modules/subbagsumda/personel-opsi.js'
import { KOLOM_IMPOR, normalisasiBaris } from '../src/modules/subbagsumda/personel-normalisasi.js'

test('SET_PILIHAN selaras OPSI_DROPDOWN: kolom, nameMax = maks, dan tidak bisa ditulis operator (bukan SET_OPSI)', () => {
  for (const x of Object.values(SET_PILIHAN)) {
    const o = OPSI_DROPDOWN.find((d) => d.set === x.key)
    assert.ok(o, x.key)
    assert.equal(o.unit, 'subbagsumda')
    assert.equal(o.kolom, x.kolom)
    assert.equal(o.nameMax, x.maks)
    assert.equal(nameMaxSet(x.key), x.maks)
    assert.ok(!Object.values(SET_OPSI).some((s) => s.key === x.key), `${x.key} tidak boleh di SET_OPSI`)
  }
  // Lebar kolom personel (075 + 105): pangkat_pertama 40, agama 40, dikpol 100, dikbang 100, dikum 60.
  assert.deepEqual(Object.fromEntries(Object.values(SET_PILIHAN).map((x) => [x.kolom, x.maks])),
    { pangkat_pertama: 40, agama: 40, dikpol_pertama: 100, dikbang_akhir: 100, dikum: 60 })
  assert.equal(nameMaxSet('sumda-jabatan'), 120)
  assert.equal(nameMaxSet('jenis-surat'), 120)
})

test('K11: nama Master Data berkarakter kendali/format tak terlihat/surrogate tunggal ditolak; nama biasa diterima', () => {
  for (const ok of ['Islam', 'PKN TK II', 'Kepercayaan terhadap Tuhan YME', 'S1 Hukum', 'Nota Dinas', 'Ğüçlü']) assert.equal(namaTerlarang(ok), false, ok)
  for (const bad of ['Isl\u0007am', 'Islam\u202E', 'Isl\u200Bam', '\uFEFFIslam', 'Is\u00ADlam', 'Islam\u0085', 'Islam\uD800', 'Islam\u2066'])
    assert.equal(namaTerlarang(bad), true, JSON.stringify(bad))
})

const JUDUL = ['NAMA', 'PANGKAT', 'NRP', 'AGAMA', 'PANGKAT PERTAMA', 'DIKBANG AKHIR']
const ctx = {
  peta: new Map(JUDUL.map((j, i) => [i + 1, KOLOM_IMPOR[j]])),
  judulKolom: new Map(JUDUL.map((j, i) => [i + 1, j])),
  kodePolri: new Set(['BRIPTU', 'KOMBES']), date1904: false, modeNomor: 'campur',
}
const baris = (v) => new Map(v.map((x, i) => [i + 1, { v: x }]).filter(([, s]) => s.v !== ''))

test('K9: agama alias -> kanonik; agama/pangkat pertama tak dikenal -> `mentah`, bukan galat', () => {
  let h = normalisasiBaris(baris(['UJI SATU', 'BRIPTU', '61000001', 'protestan', 'BRIPTU', 'PKN  TK II']), ctx)
  assert.equal(h.galat, undefined)
  assert.equal(h.nilai.agama, 'Kristen')
  assert.equal(h.nilai.pangkatPertama, 'BRIPTU')
  assert.equal(h.nilai.dikbangAkhir, 'PKN TK II')
  assert.deepEqual(h.mentah, {})
  h = normalisasiBaris(baris(['UJI DUA', 'PENATA', '199001012020121001', 'ISLM', 'CAPEG', '']), ctx)
  assert.equal(h.galat, undefined)
  assert.equal(h.nilai.jenis, 'PNS')
  assert.equal(h.nilai.agama, undefined)
  assert.equal(h.nilai.pangkatPertama, undefined)
  assert.deepEqual(h.mentah, { agama: 'ISLM', pangkatPertama: 'CAPEG' })
  // Konflik nama<->golongan PNS tetap galat (R1).
  h = normalisasiBaris(baris(['UJI TIGA', 'PENATA', '199001012020121002', '', 'PENATA/III/a', '']), ctx)
  assert.equal(h.galat.kode, 'pangkat_tidak_dikenal')
  // Agama kosong tetap '' (kolom ada).
  h = normalisasiBaris(baris(['UJI EMPAT', 'BRIPTU', '61000004', '', '', '']), ctx)
  assert.equal(h.nilai.agama, '')
})
