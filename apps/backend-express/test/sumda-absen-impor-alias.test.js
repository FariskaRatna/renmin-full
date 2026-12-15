/**
 * R5H54 D3 (review R5H53): impor Absen menjaga invarian alias R2.
 * - Bagian BARU dari berkas yang namanya sama dengan alias bagian lain → peringatan `nama_bagian_alias`; impor TETAP bisa disimpan
 *   (tanpa galat) dan bagian tetap dibuat (pemilik 2026-12-15).
 * - Nama singkat (nama sheet) yang sama dengan alias bagian lain → tidak dipakai, peringatan `nama_singkat_alias`.
 * - Alias milik bagian itu sendiri tidak dianggap bentrok; perbandingan memakai kunciNama (huruf/spasi tidak peka).
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import { klasifikasi } from '../src/modules/subbagsumda/absen-impor.js'
import { kunciNama } from '../src/modules/subbagsumda/absen-urai.js'

const PIMPINAN = { id: '11111111-1111-4111-8111-111111111111', nama: 'PIMPINAN', nama_singkat: '', urutan: 1, version: 1, alias: ['SPRI', 'Staf  Pribadi'] }

function dbTiruan(bagian) {
  return {
    async query(sql) {
      if (sql.includes('FROM sdl_sumda_absen_bagian')) return { rows: bagian }
      return { rows: [] } // formasi, kecocokan Master, personel
    },
  }
}

const urai = (bagian) => ({
  bagian: bagian.map(([nama, namaSingkat = null]) => ({
    kunci: kunciNama(nama), nama, namaSingkat, urutan: null, sheets: [namaSingkat ?? nama],
    jabatan: [{ kunci: 'kasubbag', jabatan: 'KASUBBAG', nivelering: '', dsp: 1, ke: 1 }],
  })),
  orang: [], galat: [], peringatan: [], hitung: { baris: 1, slot: 1, terisi: 0, lowong: 1 },
})

test('R5H54 D3: bagian baru bernama sama dengan alias bagian lain → peringatan nama_bagian_alias, impor tetap masuk', async () => {
  for (const nama of ['SPRI', 'spri', 'STAF PRIBADI', ' staf   pribadi ']) {
    const k = await klasifikasi(dbTiruan([PIMPINAN]), urai([[nama]]))
    assert.deepEqual(k.galat, [], nama)
    assert.equal(k.ringkasan.galat, 0, nama)
    const w = k.peringatan.filter((p) => p.kode === 'nama_bagian_alias')
    assert.equal(w.length, 1, nama)
    assert.equal(w[0].kolom, 'BAGIAN')
    assert.equal(k.bagian[0].status, 'baru', `${nama}: bagian tetap dibuat`)
  }
})

test('R5H54 D3: nama singkat sama dengan alias bagian lain → tidak dipakai + peringatan nama_singkat_alias', async () => {
  const k = await klasifikasi(dbTiruan([PIMPINAN]), urai([['BAGOPS', 'Spri']]))
  assert.deepEqual(k.galat, [])
  assert.equal(k.peringatan.filter((p) => p.kode === 'nama_singkat_alias').length, 1)
  assert.equal(k.bagian[0].namaSingkat, '')
})

test('R5H54 D3: alias milik bagian itu sendiri bukan bentrok; tanpa alias perilaku lama utuh', async () => {
  const sendiri = await klasifikasi(dbTiruan([PIMPINAN]), urai([['PIMPINAN', 'SPRI']]))
  assert.deepEqual(sendiri.galat, [])
  assert.equal(sendiri.peringatan.some((p) => p.kode === 'nama_singkat_alias'), false)
  assert.equal(sendiri.bagian[0].namaSingkat, 'SPRI')
  const tanpaAlias = await klasifikasi(dbTiruan([{ ...PIMPINAN, alias: [] }]), urai([['SPRI', 'SPRI2']]))
  assert.deepEqual(tanpaAlias.galat, [])
  assert.equal(tanpaAlias.bagian[0].status, 'baru')
  assert.equal(tanpaAlias.bagian[0].namaSingkat, 'SPRI2')
})
