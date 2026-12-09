/**
 * R5H48 ABK — lapis kedua hak baca (pola binfung-spip-hak.test.js). Router sungguhan + pool tiruan tanpa database:
 * `need` dibuat lolos, lalu query yang dikirim diperiksa memuat hakBaca dengan aktor dan [abk.read]. Juga: impor/hapus
 * tanpa hak -> 403 tanpa query data dan tanpa membaca body.
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import express from 'express'

import { P, createAbkRouter, hakBaca } from '../src/modules/subbagbinfung/abk.js'

const AKTOR = '11111111-1111-4111-8111-111111111111'
const IMP = '22222222-2222-4222-8222-222222222222'

function poolTiruan(tolak = [], baris = () => null) {
  const tercatat = []
  const hakDicek = []
  const pool = {
    async query(sql, params = []) {
      const cekHak = sql.trimStart().startsWith('SELECT EXISTS(') && params.length === 2 && typeof params[1] === 'string'
      if (cekHak) { hakDicek.push(params[1]); return { rowCount: 1, rows: [{ ok: !tolak.includes(params[1]) }] } }
      tercatat.push({ sql, params })
      const x = baris(sql)
      if (x) return { rowCount: 1, rows: [x] }
      if (sql.includes('count(*)::int AS n')) return { rowCount: 1, rows: [{ n: 0 }] }
      return { rowCount: 0, rows: [] }
    },
    async connect() { throw new Error('transaksi tidak boleh dimulai') },
  }
  return { pool, tercatat, hakDicek }
}

async function jalankan(path, { method = 'GET', tolak = [], body, baris, mentah } = {}) {
  const { pool, tercatat, hakDicek } = poolTiruan(tolak, baris)
  const app = express()
  app.use((req, _res, next) => { req.actor = AKTOR; next() })
  app.use('/abk', createAbkRouter({ pool, config: {}, files: {} }))
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  try {
    const headers = mentah ? { 'content-type': 'multipart/form-data; boundary=x' } : body ? { 'content-type': 'application/json' } : {}
    const res = await fetch(`http://127.0.0.1:${server.address().port}/abk${path}`, {
      method, headers, body: mentah ?? (body ? JSON.stringify(body) : undefined),
    })
    return { status: res.status, tercatat, hakDicek }
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

function periksa({ tercatat, hakDicek }, penanda, a, b) {
  assert.ok(hakDicek.length > 0, 'need memeriksa hak')
  for (const k of hakDicek) assert.ok(k.startsWith('subbagbinfung.abk.'), `hanya permission ABK: ${k}`)
  const q = tercatat.filter((t) => t.sql.includes(penanda))
  assert.ok(q.length > 0, `query ${penanda} dijalankan`)
  for (const t of q) {
    assert.ok(t.sql.slice(t.sql.indexOf('WHERE')).includes(hakBaca(`$${a}`, `$${b}`)), `hakBaca($${a},$${b}) di WHERE`)
    assert.equal(t.params[a - 1], AKTOR)
    assert.deepEqual([...t.params[b - 1]], [P.read], 'hanya abk.read')
  }
}

test('daftar snapshot: count + daftar membawa hakBaca($1,$2)', async () => {
  const r = await jalankan('/impor?tahun=2026')
  assert.equal(r.status, 200)
  periksa(r, 'FROM sdl_binfung_abk_impor i', 1, 2)
  assert.equal(r.tercatat.length, 2)
})

test('detail: header lalu baris, keduanya hakBaca($2,$3); tanpa header -> 404 tanpa membaca baris', async () => {
  const r = await jalankan(`/impor/${IMP}`)
  assert.equal(r.status, 404)
  periksa(r, 'FROM sdl_binfung_abk_impor i', 2, 3)
  assert.ok(!r.tercatat.some((t) => t.sql.includes('FROM sdl_binfung_abk_baris b JOIN')), 'baris tidak dibaca')
  const ada = await jalankan(`/impor/${IMP}`, { baris: (sql) => (sql.includes('jumlah_kurang90') ? { id: IMP, ditarik_at: null } : null) })
  assert.equal(ada.status, 200)
  periksa(ada, 'FROM sdl_binfung_abk_baris b JOIN sdl_binfung_abk_impor i', 2, 3)
})

test('unduh Excel asli: baris dicari dengan hakBaca($2,$3), 404 sebelum object storage', async () => {
  const r = await jalankan(`/impor/${IMP}/berkas`)
  assert.equal(r.status, 404)
  periksa(r, 'SELECT i.filename', 2, 3)
})

test('impor (pratinjau/simpan): tanpa abk.read atau tanpa abk.impor -> 403 tanpa query data dan tanpa membaca body', async () => {
  for (const tolak of [[P.read], [P.impor]]) {
    for (const mode of ['pratinjau', `simpan&sidik=${'a'.repeat(64)}&harap=1.1.0.${'b'.repeat(16)}`]) {
      const r = await jalankan(`/impor?mode=${mode}`, { method: 'POST', tolak, mentah: Buffer.alloc(6 << 20, 0x41) })
      assert.equal(r.status, 403, `${tolak} ${mode}`)
      assert.equal(r.tercatat.length, 0, 'tanpa query data')
    }
  }
})

test('hapus snapshot (review D2): tanpa abk.read atau tanpa abk.impor -> 403 tanpa query', async () => {
  for (const tolak of [[P.read], [P.impor]]) {
    const r = await jalankan(`/impor/${IMP}/hapus`, { method: 'POST', tolak, body: { version: 1 } })
    assert.equal(r.status, 403, String(tolak))
    for (const k of r.hakDicek) assert.ok([P.read, P.impor].includes(k))
    assert.equal(r.tercatat.length, 0)
  }
})
