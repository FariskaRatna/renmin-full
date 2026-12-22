import assert from 'node:assert/strict'
import test from 'node:test'

import {
  HIDUP,
  OPSI_DROPDOWN,
  TABEL_PILIHAN,
  gantiNamaSql,
  hitungGantiSql,
  opsiDropdownInUse,
} from '../src/modules/unitwork/opsi-dropdown.js'
import { MAKS_BERANTAI, nameMaxSet } from '../src/modules/unitwork/master-data.js'
import { SET_TAHAP2 } from '../src/modules/subbagsumda/pilihan-master.js'

// R5H57 (docs/R5H57-SUMDA-MASTER-DATA-TAHAP-2.md): penjaga bentuk entri `pakai` dan SQL yang dibangun darinya.
const tahap2 = OPSI_DROPDOWN.filter((o) => o.pakai)

test('R5H57: enam entri pakai = SET_TAHAP2, semuanya Superadmin-saja (bacaUnit false) dan berantai', () => {
  assert.deepEqual(
    tahap2.map((o) => o.set).sort(),
    Object.values(SET_TAHAP2)
      .map((x) => x.key)
      .sort(),
  )
  for (const o of tahap2) {
    assert.equal(o.unit, 'subbagsumda')
    assert.equal(o.bacaUnit, false, o.set)
    assert.equal(o.berantai, true, o.set)
    assert.equal(o.kolom, undefined, `${o.set}: pakai, bukan kolom (T9)`)
    assert.equal(nameMaxSet(o.set), 60)
  }
  assert.equal(tahap2.find((o) => o.set === 'sumda-jenis-kendaraan').huruf, 'besar')
  assert.equal(tahap2.find((o) => o.set === 'sumda-kondisi-aset').pakai.length, 2)
})

test('R5H57 R1: identifier dari daftar putih; SQL hanya parameter $1/$2, tanpa nilai lain', () => {
  for (const o of tahap2) {
    for (const p of o.pakai) {
      assert.ok(TABEL_PILIHAN.includes(p.tabel))
      assert.match(p.kolom, /^[a-z_]+$/)
      assert.ok(Object.hasOwn(HIDUP, p.hidup))
      for (const sql of [gantiNamaSql(p), hitungGantiSql(p)]) {
        assert.deepEqual([...new Set(sql.match(/\$\d+/g))].sort(), ['$1', '$2'])
        assert.ok(!/'/.test(sql), sql)
      }
      assert.equal(gantiNamaSql(p).includes('version=version+1'), p.versi)
      assert.ok(!/updated_by|updated_at/.test(gantiNamaSql(p)), 'K10: updated_by/updated_at tidak disentuh')
    }
    const inUse = opsiDropdownInUse(o)
    assert.deepEqual([...new Set(inUse.match(/\$\d+/g))], ['$1'])
    for (const p of o.pakai) assert.ok(inUse.includes(`FROM ${p.tabel} t WHERE ${HIDUP[p.hidup]}`))
  }
})

test('R5H57 K10: batas ganti nama berantai', () => {
  assert.equal(MAKS_BERANTAI, 10000)
})

test('R5H57 R2: predikat hidup sesuai keputusan', () => {
  const hidup = Object.fromEntries(tahap2.flatMap((o) => o.pakai.map((p) => [`${o.set}:${p.tabel}`, p.hidup])))
  assert.equal(hidup['sumda-jenis-paket:sdl_sumda_pengadaan'], 'semua')
  assert.equal(hidup['sumda-kondisi-aset:sdl_sumda_aset_pemeliharaan'], 'asetBelumDihapus')
  assert.equal(hidup['sumda-jenis-kendaraan:sdl_sumda_kendaraan'], 'belumDihapus')
  assert.equal(hidup['sumda-jenis-diklat:sdl_sumda_diklat'], 'belumTerarsip')
})
