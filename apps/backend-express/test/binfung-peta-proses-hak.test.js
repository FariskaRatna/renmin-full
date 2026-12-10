/**
 * R5H49 Peta Proses Bisnis — lapis kedua hak baca (pola binfung-spip-hak.test.js). Router sungguhan + pool tiruan: `need`
 * lolos, lalu query yang dikirim diperiksa memuat hakBaca dengan aktor dan [read, manage]. Mutasi tanpa manage -> 403 tanpa
 * query data dan tanpa membaca body.
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import express from 'express'

import { P, createPetaProsesRouter, hakBaca } from '../src/modules/subbagbinfung/peta-proses.js'

const AKTOR = '11111111-1111-4111-8111-111111111111'
const PETA = '22222222-2222-4222-8222-222222222222'

function poolTiruan(tolak = [], baris = () => null) {
  const tercatat = []; const hakDicek = []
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
  app.use('/pp', createPetaProsesRouter({ pool, config: {}, files: {} }))
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  try {
    const headers = mentah ? { 'content-type': 'multipart/form-data; boundary=x' } : body ? { 'content-type': 'application/json' } : {}
    const res = await fetch(`http://127.0.0.1:${server.address().port}/pp${path}`, { method, headers, body: mentah ?? (body ? JSON.stringify(body) : undefined) })
    return { status: res.status, tercatat, hakDicek }
  } finally { await new Promise((resolve) => server.close(resolve)) }
}

function periksa({ tercatat, hakDicek }, penanda, a, b) {
  assert.ok(hakDicek.length > 0)
  for (const k of hakDicek) assert.ok(k.startsWith('subbagbinfung.peta_proses.'), k)
  const q = tercatat.filter((t) => t.sql.includes(penanda))
  assert.ok(q.length > 0, `query ${penanda}`)
  for (const t of q) {
    assert.ok(t.sql.slice(t.sql.indexOf('WHERE')).includes(hakBaca(`$${a}`, `$${b}`)), `hakBaca($${a},$${b}) di WHERE`)
    assert.equal(t.params[a - 1], AKTOR)
    assert.deepEqual([...t.params[b - 1]].sort(), [P.manage, P.read].sort())
  }
}

test('daftar: count + daftar membawa hakBaca($1,$2)', async () => {
  const r = await jalankan('/?q=alur')
  assert.equal(r.status, 200)
  periksa(r, 'FROM sdl_binfung_peta_proses p', 1, 2)
  assert.equal(r.tercatat.length, 2)
})

test('detail, daftar versi, unduh (versi & terbaru): hakBaca($2,$3), 404 sebelum object storage', async () => {
  periksa(await jalankan(`/${PETA}`), 'FROM sdl_binfung_peta_proses p', 2, 3)
  periksa(await jalankan(`/${PETA}/versi`), 'FROM sdl_binfung_peta_proses_versi v', 2, 3)
  for (const n of ['1', 'terbaru']) {
    const r = await jalankan(`/${PETA}/versi/${n}/berkas`)
    assert.equal(r.status, 404)
    periksa(r, 'SELECT v.versi,v.filename,v.sha256,v.body', 2, 3)
  }
})

test('riwayat: detail lalu KEDUA query riwayat membawa hakBaca($2,$3)', async () => {
  const r = await jalankan(`/${PETA}/riwayat`, { baris: (sql) => (sql.includes('JOIN LATERAL') ? { id: PETA, dihapus_at: null } : null) })
  assert.equal(r.status, 200)
  periksa(r, 'sdl_binfung_peta_proses_riwayat h', 2, 3)
  assert.equal(r.tercatat.filter((t) => t.sql.includes('sdl_binfung_peta_proses_riwayat h')).length, 2)
})

test('mutasi tanpa manage -> 403, hanya manage yang dicek, tanpa query data dan tanpa membaca body', async () => {
  const besar = Buffer.alloc(11 << 20, 0x41)
  for (const [method, path, opsi] of [['POST', '/', { mentah: besar }], ['POST', `/${PETA}/versi`, { mentah: besar }],
    ['PATCH', `/${PETA}`, { body: { judul: 'Peta baru', version: 1 } }], ['POST', `/${PETA}/hapus`, { body: { version: 1 } }]]) {
    const r = await jalankan(path, { method, tolak: [P.manage], ...opsi })
    assert.equal(r.status, 403, `${method} ${path}`)
    assert.deepEqual(r.hakDicek, [P.manage])
    assert.equal(r.tercatat.length, 0)
  }
})
