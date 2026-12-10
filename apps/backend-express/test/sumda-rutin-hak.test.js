/**
 * R5H50 Belanja Rutin — urutan hak di router sungguhan dengan pool tiruan (pola binfung-peta-proses-hak.test.js):
 * hak diputus lewat PERMIT_SQL SEBELUM query data atau body dibaca; unduh kontrak 404 tanpa menyentuh object storage;
 * HEAD -> 405 tanpa query; path tak dikenal berhenti di notFound router rutin.
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import express from 'express'

import { createSumdaRutinRouter } from '../src/modules/subbagsumda/pengadaan-rutin.js'
import { P } from '../src/modules/subbagsumda/rutin-nilai.js'

const AKTOR = '11111111-1111-4111-8111-111111111111'
const ITEM = '22222222-2222-4222-8222-222222222222'

function poolTiruan(tolak) {
  const data = []; const hakDicek = []
  const query = async (sql, params = []) => {
    const s = sql.trimStart()
    if (s.startsWith('SELECT EXISTS(') && params.length === 2 && typeof params[1] === 'string' && params[1].startsWith('subbagsumda.')) {
      hakDicek.push(params[1])
      return { rowCount: 1, rows: [{ ok: !tolak.includes(params[1]) }] }
    }
    if (/^(BEGIN|COMMIT|ROLLBACK|SET )/.test(s)) return { rowCount: 0, rows: [] }
    data.push(sql)
    if (sql.includes('AS berjalan')) return { rowCount: 1, rows: [{ berjalan: 2026, ada: [2027] }] }
    return { rowCount: 0, rows: [] }
  }
  const pool = { query, async connect() { return { query, release() {} } } }
  return { pool, data, hakDicek }
}

async function jalankan(path, { method = 'GET', tolak = [], body, mentah } = {}) {
  const { pool, data, hakDicek } = poolTiruan(tolak)
  const store = { async ambil() { throw new Error('object storage tidak boleh disentuh') }, async simpan() { throw new Error('tidak boleh') } }
  const app = express()
  app.use((req, _res, next) => { req.actor = AKTOR; next() })
  app.use('/rt', createSumdaRutinRouter({ pool, config: {}, files: store }))
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  try {
    const headers = mentah ? { 'content-type': 'multipart/form-data; boundary=x' } : body ? { 'content-type': 'application/json' } : {}
    const res = await fetch(`http://127.0.0.1:${server.address().port}/rt${path}`, { method, headers, body: mentah ?? (body ? JSON.stringify(body) : undefined) })
    return { status: res.status, teks: method === 'HEAD' ? '' : await res.text(), data, hakDicek }
  } finally { await new Promise((resolve) => server.close(resolve)) }
}

test('R5H50 baca tanpa read dan manage -> 403 sebelum query data apa pun', async () => {
  for (const path of ['/', '/?tahun=2027', '/ringkasan', '/ekspor.csv', `/${ITEM}`, `/${ITEM}/kontrak`]) {
    const r = await jalankan(path, { tolak: [P.read, P.manage] })
    assert.equal(r.status, 403, path)
    assert.deepEqual(r.data, [], path)
    assert.deepEqual([...r.hakDicek].sort(), [P.manage, P.read].sort(), path)
  }
})

test('R5H50 manage tanpa read boleh membaca (K16 R5H36)', async () => {
  const r = await jalankan(`/${ITEM}`, { tolak: [P.read] })
  assert.equal(r.status, 404) // lolos hak, item tidak ada
  assert.ok(r.data.length > 0)
})

test('R5H50 mutasi tanpa manage -> 403, hanya manage dicek, tanpa query data dan tanpa membaca body (403 mendahului 413)', async () => {
  const besar = Buffer.alloc(7 << 20, 0x41)
  const kasus = [
    ['POST', '/', { body: { tahun: 2027, kategori: 'ATK', uraian: 'ATK KANTOR', pagu: '1' } }],
    ['PATCH', `/${ITEM}`, { body: { version: 1 } }],
    ['PUT', `/${ITEM}/bulan`, { body: { version: 1, bulan: [] } }],
    ['DELETE', `/${ITEM}?version=1`, {}],
    ['POST', `/${ITEM}/kontrak`, { mentah: besar }],
    ['DELETE', `/${ITEM}/kontrak`, {}],
    ['POST', '/impor/pratinjau', { mentah: besar }],
    ['POST', `/impor/terapkan?sidik=${'a'.repeat(64)}&harap=1.0.0.0.${'b'.repeat(16)}`, { mentah: besar }],
  ]
  for (const [method, path, opsi] of kasus) {
    const r = await jalankan(path, { method, tolak: [P.manage], ...opsi })
    assert.equal(r.status, 403, `${method} ${path}`)
    assert.deepEqual(r.hakDicek, [P.manage], `${method} ${path}`)
    assert.deepEqual(r.data, [], `${method} ${path}`)
  }
})

test('R5H50 unduh kontrak: item tanpa kontrak -> 404 tanpa menyentuh object storage; id bukan UUID -> 404', async () => {
  const r = await jalankan(`/${ITEM}/kontrak`)
  assert.equal(r.status, 404)
  assert.ok(r.data.some((s) => s.includes('sha256 IS NOT NULL')))
  assert.equal((await jalankan('/bukan-uuid/kontrak')).status, 404)
})

test('R5H50 HEAD kontrak -> 405 tanpa cek hak, tanpa query, tanpa audit', async () => {
  const r = await jalankan(`/${ITEM}/kontrak`, { method: 'HEAD' })
  assert.equal(r.status, 405)
  assert.deepEqual(r.data, [])
  assert.deepEqual(r.hakDicek, [])
})

test('R5H50 rute: path tak dikenal dan metode tak dipasang berhenti di notFound router rutin', async () => {
  for (const [method, path] of [['GET', '/x/y/z'], ['PATCH', '/'], ['PUT', '/opsi'], ['GET', `/${ITEM}/bulan`]]) {
    const r = await jalankan(path, { method })
    assert.equal(r.status, 404, `${method} ${path}`)
    assert.equal(r.teks, '404 page not found\n', `${method} ${path}`)
    assert.deepEqual(r.data, [], `${method} ${path}`)
  }
})

test('R5H50 opsi: tanpa hak baca daftar tahun kosong (tahun = data)', async () => {
  const tanpa = await jalankan('/opsi', { tolak: [P.read, P.manage] })
  assert.equal(tanpa.status, 200)
  const j = JSON.parse(tanpa.teks)
  assert.deepEqual(j.tahun, [])
  assert.equal(j.canRead, false)
  const dengan = JSON.parse((await jalankan('/opsi')).teks)
  assert.deepEqual(dengan.tahun, [2027])
  assert.equal(dengan.tahunBawaan, 2027) // K-R2: tahun berjalan 2026 tanpa data -> tahun terbaru yang punya data
  assert.equal(dengan.kategori.length, 5)
})
