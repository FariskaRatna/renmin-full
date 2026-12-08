/**
 * R5H44 — hak baca menu sumber di WHERE untuk rujukan Perkasatfung (J6, J10; rencana § 5).
 *
 * Tiga query membaca Perpol/Dokumen Hukum: cari, penyalinan saat simpan, dan detail. Ketiganya HARUS memuat predikat
 * `hakBaca` dengan permission baca/kelola menu sumber itu sendiri; lapis pertama (`perkasatfung.manage`/`.read`) tidak
 * cukup, karena pemegang Perkasatfung belum tentu boleh membaca Perpol. Router sungguhan dijalankan dengan pool tiruan
 * (tanpa database). Kalau predikat atau argumennya hilang, test ini merah.
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import express from 'express'

import * as dokumenHukum from '../src/modules/subbagbinfung/dokumen-hukum.js'
import { hakBaca } from '../src/modules/subbagbinfung/peraturan.js'
import { createPerkasatfungRouter } from '../src/modules/subbagbinfung/perkasatfung.js'
import { MENU as MENU_DOK } from '../src/modules/subbagbinfung/perkasatfung-menu.js'
import * as perpol from '../src/modules/subbagbinfung/perpol.js'

const AKTOR = '11111111-1111-4111-8111-111111111111'
const DOK = '22222222-2222-4222-8222-222222222222'
const SUMBER = '33333333-3333-4333-8333-333333333333'
// R5H45: Perkap Sah menjadi sumber ketiga (tabel Perkasatfung, hierarki perkap, status sah, hak perkap.*).
const AKTIF_PERATURAN = 'd.dihapus_at IS NULL'
const MENU = {
  perpol: { T: 'sdl_binfung_perpol', P: perpol.P, aktif: AKTIF_PERATURAN, kolom: 'perpol_id', cocok: 'TRUE' },
  dokumen_hukum: { T: 'sdl_binfung_dokumen_hukum', P: dokumenHukum.P, aktif: AKTIF_PERATURAN, kolom: 'dokumen_hukum_id', cocok: 'TRUE' },
  perkap: {
    T: 'sdl_binfung_perkasatfung', P: MENU_DOK.perkap.P, aktif: "d.hierarki='perkap' AND d.status='sah'", kolom: 'perkap_id',
    cocok: "s2.hierarki='perkap' AND s2.status='sah'",
  },
}
const izin = (P) => [P.manage, P.read].sort()

/** Pool tiruan: cek hak `permit` lolos; kunci dokumen mengembalikan Konsep v1; query lain direkam, nol baris. */
function poolTiruan() {
  const tercatat = []
  const hakDicek = []
  const jawab = async (sql, params = []) => {
    const cekHak = sql.trimStart().startsWith('SELECT EXISTS(') && params.length === 2 && typeof params[1] === 'string'
    if (cekHak) { hakDicek.push(params[1]); return { rowCount: 1, rows: [{ ok: true }] } }
    if (/^(BEGIN|COMMIT|ROLLBACK)/.test(sql.trim())) return { rowCount: 0, rows: [] }
    tercatat.push({ sql, params })
    if (sql.includes('FROM sdl_binfung_perkasatfung WHERE id=$1::uuid AND hierarki=$2 FOR UPDATE')) {
      return { rowCount: 1, rows: [{ id: DOK, status: 'konsep', version: 1, nomor: null, tahun: null }] }
    }
    return { rowCount: 0, rows: [] }
  }
  const pool = { query: jawab, async connect() { return { query: jawab, release() {} } } }
  return { pool, tercatat, hakDicek }
}

async function jalankan(method, path, body) {
  const { pool, tercatat, hakDicek } = poolTiruan()
  const app = express()
  app.use((req, _res, next) => { req.actor = AKTOR; next() })
  app.use('/p', createPerkasatfungRouter({ pool, config: {}, files: {} }))
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/p${path}`, {
      method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined,
    })
    return { status: res.status, json: await res.json().catch(() => null), tercatat, hakDicek }
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

test('R5H44 cari: tiap sumber memakai hak baca menu itu sendiri di WHERE', async () => {
  const { status, tercatat, hakDicek } = await jalankan('GET', '/rujukan/cari?q=uu%202%202002')
  assert.equal(status, 200)
  assert.deepEqual(hakDicek, ['subbagbinfung.perkasatfung.manage'])
  assert.equal(tercatat.length, 1)
  const { sql, params } = tercatat[0]
  assert.equal(params[0], AKTOR)
  const bagian = sql.split(' UNION ALL ')
  assert.equal(bagian.length, 3)
  for (const [kode, m] of Object.entries(MENU)) {
    const b = bagian.find((x) => x.includes(`FROM ${m.T} d`))
    assert.ok(b, `bagian ${kode}`)
    const n = params.findIndex((p) => Array.isArray(p) && p.includes(m.P.read))
    assert.ok(n > 0, `argumen hak ${kode}`)
    assert.deepEqual([...params[n]].sort(), izin(m.P))
    assert.ok(b.includes(hakBaca('$1', `$${n + 1}`)), `hakBaca di WHERE ${kode}`)
    assert.ok(b.includes(`WHERE ${m.aktif} AND`), `syarat aktif ${kode}`)
  }
  // Tiga kata → tiga pola ILIKE per sumber.
  assert.equal(params.filter((p) => typeof p === 'string' && p.startsWith('%')).length, 3)
})

for (const [kode, m] of Object.entries(MENU)) {
  test(`R5H44 simpan (PUT) dari ${kode}: salinan hanya dari sumber yang boleh dibaca (di SQL)`, async () => {
    const { status, json, tercatat } = await jalankan('PUT', `/${DOK}/rujukan`, { rujukan: [{ sumber: kode, id: SUMBER }], version: 1 })
    assert.equal(status, 400)
    assert.equal(json.error, 'rujukan_tidak_ditemukan')
    const q = tercatat.find((t) => t.sql.includes(`FROM ${m.T} d`))
    assert.ok(q, 'query sumber dijalankan')
    assert.ok(q.sql.includes(hakBaca('$2', '$3')), 'hakBaca($2,$3) di WHERE')
    assert.ok(q.sql.includes(`AND ${m.aktif} AND`) && q.sql.includes('FOR SHARE OF d'))
    assert.deepEqual(q.params[0], [SUMBER])
    assert.equal(q.params[1], AKTOR)
    assert.deepEqual([...q.params[2]].sort(), izin(m.P))
    // R5H45 L8: dokumen yang diedit tidak bisa menjadi sumbernya sendiri.
    assert.ok(q.sql.includes('AND d.id <> $4::uuid') && q.params[3] === DOK, 'predikat diri')
    // Tidak ada tulisan setelah penolakan.
    assert.ok(!tercatat.some((t) => /^\s*(INSERT|DELETE|UPDATE)/.test(t.sql)))
  })

  test(`R5H44 buat (POST) dengan sumber ${kode}: hak baca sumber di SQL sebelum dokumen dibuat`, async () => {
    const { status, json, tercatat } = await jalankan('POST', '/', { tentang: 'Uji hak', rujukan: [{ sumber: kode, id: SUMBER }] })
    assert.equal(status, 400)
    assert.equal(json.error, 'rujukan_tidak_ditemukan')
    const q = tercatat.find((t) => t.sql.includes(`FROM ${m.T} d`))
    assert.ok(q && q.sql.includes(hakBaca('$2', '$3')))
    assert.deepEqual([...q.params[2]].sort(), izin(m.P))
    assert.ok(!tercatat.some((t) => t.sql.includes('INSERT INTO sdl_binfung_perkasatfung')))
  })
}

test('R5H44 detail: JOIN ke sumber hanya lewat hak baca menu sumber (CTE hak)', async () => {
  const { pool, tercatat } = poolTiruan()
  const { muatRujukan } = await import('../src/modules/subbagbinfung/perkasatfung-rujukan.js')
  await muatRujukan(pool, DOK, AKTOR)
  const { sql, params } = tercatat[0]
  assert.ok(sql.includes(`WITH hak AS (SELECT ${hakBaca('$2', '$3')} AS h0, ${hakBaca('$2', '$4')} AS h1, ${hakBaca('$2', '$5')} AS h2)`))
  for (const [i, m] of Object.values(MENU).entries()) {
    const cocok = i === 2 ? m.cocok : 'TRUE'
    assert.ok(sql.includes(`LEFT JOIN ${m.T} s${i} ON hak.h${i} AND s${i}.id=b.${m.kolom} AND ${cocok}`), m.kolom)
    assert.deepEqual([...params[i + 2]].sort(), izin(m.P))
  }
  assert.equal(params[0], DOK)
  assert.equal(params[1], AKTOR)
})

test('R5H44 PATCH identitas tidak menerima rujukan lagi', async () => {
  const { status, json } = await jalankan('PATCH', `/${DOK}`, { rujukan: 'UU', version: 1 })
  assert.equal(status, 400)
  assert.equal(json.error, 'invalid_body')
})
