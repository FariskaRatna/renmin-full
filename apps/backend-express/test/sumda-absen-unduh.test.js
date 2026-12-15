/**
 * R5H54 D4 (review R5H53): jatah unduhan xlsx Absen — satu unduhan per aktor, paling banyak MAKS_UNDUH serentak per proses.
 * Sibuk → 429 `try_later` + Retry-After TANPA query data; jatah dilepas sesudah selesai (juga saat gagal). Hak dan validasi
 * kueri tetap diperiksa lebih dulu (400/403 tidak berubah menjadi 429).
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import express from 'express'

import { MAKS_UNDUH } from '../src/modules/subbagsumda/absen-baca.js'
import { P, createSumdaAbsenRouter } from '../src/modules/subbagsumda/absen.js'

const AKTOR = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333']

function poolTertahan() {
  let lepas
  const gerbang = new Promise((r) => { lepas = r })
  const data = []
  const query = async (sql, params = []) => {
    const s = sql.trimStart()
    if (s.startsWith('SELECT EXISTS(') && typeof params[1] === 'string' && params[1].startsWith('subbagsumda.')) return { rowCount: 1, rows: [{ ok: true }] }
    if (/^(BEGIN|COMMIT|ROLLBACK|SET )/.test(s)) return { rowCount: 0, rows: [] }
    data.push(sql)
    await gerbang
    throw new Error('query tiruan selesai') // → 503; yang diuji hanya jatah dan pelepasannya
  }
  return { pool: { query, async connect() { return { query, release() {} } } }, data, lepas: () => lepas() }
}

async function server(pool) {
  const app = express()
  app.use((req, _res, next) => { req.actor = req.get('x-aktor'); next() })
  app.use('/ab', createSumdaAbsenRouter({ pool }))
  const s = await new Promise((resolve) => { const x = app.listen(0, '127.0.0.1', () => resolve(x)) })
  const get = (path, aktor) => fetch(`http://127.0.0.1:${s.address().port}/ab${path}`, { headers: { 'x-aktor': aktor } })
  return { get, close: () => { s.closeAllConnections?.(); return new Promise((r) => s.close(r)) } }
}

const tunggu = (ms) => new Promise((r) => setTimeout(r, ms))

test('R5H54 D4: unduhan kedua aktor yang sama dan unduhan di atas MAKS_UNDUH → 429 try_later tanpa query; jatah dilepas', async () => {
  assert.equal(MAKS_UNDUH, 2)
  for (const path of ['/unduh', '/rekap/unduh', '/rekap/unduh?periode=2026-11']) {
    const { pool, data, lepas } = poolTertahan()
    const sv = await server(pool)
    try {
      const pertama = sv.get(path, AKTOR[0])
      await tunggu(80)
      const nData = data.length
      assert.ok(nData > 0, `${path}: unduhan pertama sudah sampai query data`)

      const kedua = await sv.get(path, AKTOR[0])
      assert.equal(kedua.status, 429, `${path}: aktor sama`)
      assert.equal(kedua.headers.get('retry-after'), '5')
      assert.deepEqual(await kedua.json(), { error: 'try_later' })

      const lain = sv.get(path, AKTOR[1]) // jatah ke-2 masih ada
      await tunggu(80)
      const ketiga = await sv.get(path, AKTOR[2])
      assert.equal(ketiga.status, 429, `${path}: di atas MAKS_UNDUH`)
      const nSebelumLepas = data.length

      // Galat validasi tetap 400 walau jatah penuh (diperiksa sebelum jatah).
      assert.equal((await sv.get(`${path.split('?')[0]}?x=1`, AKTOR[2])).status, 400)
      assert.equal(data.length, nSebelumLepas, `${path}: 429/400 tanpa query data`)

      lepas()
      assert.equal((await pertama).status, 503)
      assert.equal((await lain).status, 503)
      // Sesudah selesai (walau gagal), jatah aktor pertama kembali: tidak lagi 429.
      assert.notEqual((await sv.get(path, AKTOR[0])).status, 429, `${path}: jatah dilepas`)
    } finally { lepas(); await sv.close() }
  }
})

test('R5H54 D4: tanpa absen.read tetap 403 (hak sebelum jatah)', async () => {
  const query = async (sql, params = []) => {
    if (sql.trimStart().startsWith('SELECT EXISTS(')) return { rowCount: 1, rows: [{ ok: params[1] !== P.read }] }
    return { rowCount: 0, rows: [] }
  }
  const sv = await server({ query, async connect() { return { query, release() {} } } })
  try {
    for (const path of ['/unduh', '/rekap/unduh']) assert.equal((await sv.get(path, AKTOR[0])).status, 403, path)
  } finally { await sv.close() }
})
