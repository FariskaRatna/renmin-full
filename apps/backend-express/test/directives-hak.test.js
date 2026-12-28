import assert from 'node:assert/strict'
import { test } from 'node:test'

import { PIMPINAN, UNIT_PENERIMA_SQL } from '../src/modules/directives/hak.js'
import { SECTIONS, urutKhusus } from '../src/modules/directives/sections.js'
import { kilatTanpaTenggat } from '../src/modules/directives/sheet.js'

test('setiap tujuan arahan terpetakan ke unitnya', () => {
  for (const s of SECTIONS) assert.ok(UNIT_PENERIMA_SQL.includes(`WHEN '${s.key}' THEN '${s.unit}'`), s.key)
})

test('pimpinan unit = jabatan yang bisa dituju arahan, satu per unit', () => {
  const jabatan = SECTIONS.filter((s) => s.kind === 'jabatan').map((s) => [s.role, s.unit])
  assert.deepEqual([...PIMPINAN].sort(), jabatan.sort())
  assert.equal(new Set(PIMPINAN.map(([, unit]) => unit)).size, PIMPINAN.length)
})

test('tujuan yang tumpang tindih: jabatan, Paur, lalu bagian', () => {
  assert.deepEqual(urutKhusus(['subbagsumda', 'urmin', 'paur_log', 'kasubbagsumda', 'paur_ada']), [
    'kasubbagsumda',
    'paur_log',
    'paur_ada',
    'subbagsumda',
    'urmin',
  ])
})

test('tenggat wajib hanya untuk disposisi surat berderajat Kilat', () => {
  const kilat = { incomingId: 'x', sheet: { derajat: 'kilat' } }
  assert.equal(kilatTanpaTenggat(kilat), true)
  assert.equal(kilatTanpaTenggat({ ...kilat, dueAt: new Date() }), false)
  assert.equal(kilatTanpaTenggat({ incomingId: 'x', sheet: { derajat: 'biasa' } }), false)
  assert.equal(kilatTanpaTenggat({ sheet: { derajat: 'kilat' } }), false)
  assert.equal(kilatTanpaTenggat({ incomingId: 'x' }), false)
})
