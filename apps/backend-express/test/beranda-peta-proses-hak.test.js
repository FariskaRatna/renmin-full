/**
 * R5H49b Peta Proses Bisnis di beranda — gerbang hakBeranda + predikat yang sama DIULANG di WHERE setiap query; hanya peta aktif;
 * tanpa hak = 403 tanpa query data; respons tanpa nama pengunggah/alasan hapus. Router sungguhan + pool tiruan.
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import express from 'express'

import { createPetaProsesBerandaRouter, hakBeranda } from '../src/modules/subbagbinfung/peta-proses.js'

const AKTOR = '11111111-1111-4111-8111-111111111111'
const PETA = '22222222-2222-4222-8222-222222222222'
const GERBANG = `SELECT ${hakBeranda('$1')} AS ok`

async function jalankan(path, { boleh = true, baris = [], method = 'GET' } = {}) {
  const tercatat = []
  const pool = {
    async query(sql, params = []) {
      if (sql === GERBANG) { assert.deepEqual(params, [AKTOR]); return { rowCount: 1, rows: [{ ok: boleh }] } }
      tercatat.push({ sql, params })
      if (sql.includes('count(*)::int AS n')) return { rowCount: 1, rows: [{ n: baris.length }] }
      return { rowCount: baris.length, rows: baris }
    },
    async connect() { throw new Error('transaksi tidak boleh dimulai') },
  }
  const app = express()
  app.use((req, _res, next) => { req.actor = AKTOR; next() })
  app.use('/b', createPetaProsesBerandaRouter({ pool, config: {}, files: {} }))
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/b${path}`, { method })
    return { status: res.status, json: method === 'HEAD' ? null : await res.json().catch(() => null), tercatat, allow: res.headers.get('allow') }
  } finally { await new Promise((resolve) => server.close(resolve)) }
}

test('predikat beranda: grant aktif di unit yang diikuti, role aktif non-superadmin, akun aktif tanpa must_change_password', () => {
  const p = hakBeranda('$1')
  for (const f of ['g.revoked_at IS NULL', 'g.expires_at>now()', 'r.is_active', "r.role_key<>'superadmin'", 'u.is_active',
    'NOT u.must_change_password', "sr.role_key='superadmin'", 'g.unit_key=uu.unit_key', 'u.id::text=$1', 'ou.is_active']) assert.ok(p.includes(f), f)
})

test('tanpa hak: 403 di daftar dan unduh, tanpa query data', async () => {
  for (const path of ['/', `/${PETA}/berkas`]) {
    const r = await jalankan(path, { boleh: false })
    assert.equal(r.status, 403, path); assert.equal(r.json?.error, 'access_denied'); assert.equal(r.tercatat.length, 0, path)
  }
})

test('daftar: hakBeranda($1) + hanya aktif di WHERE count dan daftar; respons tanpa nama/alasan', async () => {
  const r = await jalankan('/?q=alur', { baris: [{ id: PETA, judul: 'Alur', updated_at: '2026-12-10T00:00:00Z', versi: 2, filename: 'a.png', tipe: 'png', size_bytes: 10 }] })
  assert.equal(r.status, 200)
  assert.equal(r.tercatat.length, 2)
  for (const t of r.tercatat) {
    const w = t.sql.slice(t.sql.lastIndexOf('WHERE'))
    assert.ok(t.sql.includes(hakBeranda('$1')) && w.includes('p.dihapus_at IS NULL') && w.includes('ILIKE $2'))
    assert.equal(t.params[0], AKTOR)
  }
  assert.deepEqual(Object.keys(r.json.items[0]).sort(), ['berkas', 'id', 'judul', 'updatedAt'])
  assert.deepEqual(Object.keys(r.json.items[0].berkas).sort(), ['filename', 'size', 'tipe', 'tipeLabel', 'versi'])
})

test('daftar: query asing / ukuran halaman tidak sah → 400 tanpa query data', async () => {
  for (const path of ['/?dihapus=1', '/?size=7']) {
    const r = await jalankan(path); assert.equal(r.status, 400, path); assert.equal(r.tercatat.length, 0, path)
  }
})

test('unduh: hakBeranda($2) + aktif di WHERE; tak ada baris = 404 tanpa storage/audit; id tidak sah = 404', async () => {
  const r = await jalankan(`/${PETA}/berkas`)
  assert.equal(r.status, 404)
  assert.equal(r.tercatat.length, 1)
  const t = r.tercatat[0]
  assert.ok(t.sql.includes(hakBeranda('$2')) && t.sql.includes('p.dihapus_at IS NULL'))
  assert.deepEqual(t.params, [PETA, AKTOR])
  const x = await jalankan('/bukan-uuid/berkas'); assert.equal(x.status, 404); assert.equal(x.tercatat.length, 0)
  const v = await jalankan(`/${PETA}/versi/1/berkas`); assert.equal(v.status, 404, 'versi lama tidak terjangkau'); assert.equal(v.tercatat.length, 0)
})

test('review D2: HEAD unduh → 405 tanpa query data (tidak membuka berkas, tidak menulis audit)', async () => {
  const r = await jalankan(`/${PETA}/berkas`, { method: 'HEAD', baris: [{ versi: 1, filename: 'a.png', sha256: 'x', body: null, storage_key: 'bf-pb/x' }] })
  assert.equal(r.status, 405); assert.equal(r.allow, 'GET'); assert.equal(r.tercatat.length, 0)
})

