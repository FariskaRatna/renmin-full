/**
 * R5H52 Absen — urutan hak di router sungguhan dengan pool tiruan (pola sumda-rutin-hak.test.js):
 * hak diputus lewat PERMIT_SQL SEBELUM query data atau body dibaca; impor simpan menuntut personel.update (R5) sebelum
 * body multipart dibaca; HEAD /unduh -> 405 tanpa query; path tak dikenal berhenti di notFound router Absen.
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import express from 'express'

import { P, createSumdaAbsenRouter } from '../src/modules/subbagsumda/absen.js'

const AKTOR = '11111111-1111-4111-8111-111111111111'
const ID = '22222222-2222-4222-8222-222222222222'
const SIDIK = 'a'.repeat(64)
const HARAP = '0.0.0.0.0.0.0.0.0'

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
    return { rowCount: 0, rows: [{ n: 0 }] }
  }
  const pool = { query, async connect() { return { query, release() {} } } }
  return { pool, data, hakDicek }
}

async function jalankan(path, { method = 'GET', tolak = [], body, mentah } = {}) {
  const { pool, data, hakDicek } = poolTiruan(tolak)
  const app = express()
  app.use((req, _res, next) => { req.actor = AKTOR; next() })
  app.use('/ab', createSumdaAbsenRouter({ pool }))
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  try {
    const headers = mentah ? { 'content-type': 'multipart/form-data; boundary=x' } : body ? { 'content-type': 'application/json' } : {}
    const res = await fetch(`http://127.0.0.1:${server.address().port}/ab${path}`, { method, headers, body: mentah ?? (body ? JSON.stringify(body) : undefined) })
    return { status: res.status, teks: method === 'HEAD' ? '' : await res.text(), data, hakDicek }
  } finally { await new Promise((resolve) => server.close(resolve)) }
}

test('R5H52 baca tanpa absen.read -> 403 sebelum query data apa pun', async () => {
  for (const path of ['/', '/?bagian=tanpa-formasi', '/bagian', '/unduh', `/unduh?bagian=${ID}`, '/formasi', `/formasi?bagian=${ID}`]) {
    const r = await jalankan(path, { tolak: [P.read] })
    assert.equal(r.status, 403, path)
    assert.deepEqual(r.data, [], path)
    assert.deepEqual(r.hakDicek, [P.read], path)
  }
})

test('R5H52 absen.manage TIDAK menggantikan absen.read (K4)', async () => {
  const r = await jalankan('/formasi', { tolak: [P.read] })
  assert.equal(r.status, 403)
})

test('R5H52 mutasi formasi tanpa absen.manage -> 403 sebelum body dibaca dan tanpa query data', async () => {
  const kasus = [
    ['POST', '/formasi/bagian', { nama: 'X' }], ['PATCH', `/formasi/bagian/${ID}`, { nama: 'X' }], ['DELETE', `/formasi/bagian/${ID}?version=1`],
    ['POST', '/formasi/jabatan', { jabatan: 'X' }], ['PATCH', `/formasi/jabatan/${ID}`, { jabatan: 'X' }], ['DELETE', `/formasi/jabatan/${ID}?version=1`],
    ['POST', '/formasi/urutan', { ids: [ID] }],
  ]
  for (const [method, path, body] of kasus) {
    const r = await jalankan(path, { method, tolak: [P.manage], body })
    assert.equal(r.status, 403, `${method} ${path}`)
    assert.deepEqual(r.data, [], `${method} ${path}`)
    assert.deepEqual(r.hakDicek, [P.manage], `${method} ${path}`)
  }
})

test('R5H52 impor: R dan M diperiksa sebelum body multipart dibaca', async () => {
  for (const tolak of [[P.read], [P.manage]]) {
    const r = await jalankan('/impor?mode=pratinjau', { method: 'POST', tolak, mentah: 'bukan multipart' })
    assert.equal(r.status, 403, tolak.join())
    assert.deepEqual(r.data, [])
  }
})

test('R5H52 R5: impor simpan tanpa personel.update -> 403 sebelum body dibaca, juga untuk body raksasa', async () => {
  const besar = Buffer.alloc(11 * 1024 * 1024, 0x61)
  for (const mentah of ['bukan multipart', besar]) {
    const r = await jalankan(`/impor?mode=simpan&sidik=${SIDIK}&harap=${HARAP}`, { method: 'POST', tolak: [P.personelUpdate], mentah })
    assert.equal(r.status, 403)
    assert.deepEqual(r.data, [])
    assert.deepEqual(r.hakDicek, [P.read, P.manage, P.personelUpdate])
  }
  // Pratinjau tidak menuntut personel.update.
  const p = await jalankan('/impor?mode=pratinjau', { method: 'POST', tolak: [P.personelUpdate], mentah: 'bukan multipart' })
  assert.notEqual(p.status, 403)
  assert.ok(!p.hakDicek.includes(P.personelUpdate))
})

test('R5H52 impor: kueri asing atau mode tidak sah -> 400 sesudah hak, tanpa query data', async () => {
  for (const path of ['/impor?mode=pratinjau&x=1', '/impor?mode=hapus', '/impor?mode=simpan&sidik=zz&harap=1']) {
    const r = await jalankan(path, { method: 'POST', mentah: 'x' })
    assert.equal(r.status, 400, path)
    assert.deepEqual(r.data, [], path)
  }
})

test('R5H52 T34: HEAD /unduh -> 405 tanpa query dan tanpa audit', async () => {
  const r = await jalankan('/unduh', { method: 'HEAD' })
  assert.equal(r.status, 405)
  assert.deepEqual(r.data, [])
  assert.deepEqual(r.hakDicek, [])
})

test('R5H52 kueri daftar asing -> 400 tanpa query data selain hak', async () => {
  for (const path of ['/?x=1', '/?keadaan=hapus', '/?status=x', '/?size=7', '/?bagian=bukan-uuid', '/?tanda=X', '/bagian?x=1', '/unduh?x=1', '/formasi?x=1']) {
    const r = await jalankan(path)
    assert.equal(r.status, 400, path)
    assert.ok(r.data.every((s) => !s.includes('sdl_sumda_personel')), path)
  }
})

test('R5H52 capabilities: canImport = R ∧ M ∧ U', async () => {
  const semua = JSON.parse((await jalankan('/capabilities')).teks)
  assert.deepEqual(semua, { canRead: true, canManage: true, canImport: true })
  const tanpaU = JSON.parse((await jalankan('/capabilities', { tolak: [P.personelUpdate] })).teks)
  assert.deepEqual(tanpaU, { canRead: true, canManage: true, canImport: false })
})

test('R5H52 path tak dikenal berhenti di notFound router Absen', async () => {
  const r = await jalankan('/tidak-ada')
  assert.equal(r.status, 404)
  assert.deepEqual(r.hakDicek, [])
})

/* ------------------------------------------------------------ R5H53 (absen-arsip.js) */

test('R5H53 rute baca rekap/DSP/tutup buku tanpa absen.read -> 403 sebelum query data', async () => {
  for (const path of ['/rekap?jenis=perbagian', '/rekap?jenis=detail&periode=2026-11', '/rekap/unduh', '/rekap/unduh?periode=2026-11',
    '/dsp-golongan', '/tutup-buku', '/tutup-buku/2026-11', '/tutup-buku/2026-11?versi=1&bagian=tanpa-formasi']) {
    const r = await jalankan(path, { tolak: [P.read] })
    assert.equal(r.status, 403, path)
    assert.deepEqual(r.data, [], path)
    assert.deepEqual(r.hakDicek, [P.read], path)
  }
})

test('R5H53 PUT /dsp-golongan dan POST /tutup-buku tanpa absen.manage -> 403 SEBELUM body dibaca (body raksasa tetap 403)', async () => {
  const besar = Buffer.alloc(2 * 1024 * 1024, 0x61).toString()
  for (const [method, path] of [['PUT', '/dsp-golongan'], ['POST', '/tutup-buku']]) {
    for (const body of [{ periode: '2026-12', versi: 0 }, { x: besar }]) {
      const r = await jalankan(path, { method, tolak: [P.manage], body })
      assert.equal(r.status, 403, `${method} ${path}`)
      assert.deepEqual(r.data, [], `${method} ${path}`)
      assert.deepEqual(r.hakDicek, [P.manage], `${method} ${path}`)
    }
  }
})

test('R5H53 HEAD /rekap/unduh -> 405 tanpa hak/query; rute ubah arsip tidak ada', async () => {
  const h = await jalankan('/rekap/unduh', { method: 'HEAD' })
  assert.equal(h.status, 405)
  assert.deepEqual([h.data, h.hakDicek], [[], []])
  for (const [method, path] of [['PATCH', '/tutup-buku/2026-11'], ['DELETE', '/tutup-buku/2026-11'], ['PUT', '/tutup-buku'], ['DELETE', '/tutup-buku'],
    ['POST', '/tutup-buku/2026-11'], ['DELETE', '/dsp-golongan'], ['POST', '/rekap']]) {
    const r = await jalankan(path, { method, body: {} })
    assert.equal(r.status, 404, `${method} ${path}`)
    assert.deepEqual(r.data, [], `${method} ${path}`)
  }
})

test('R5H53 hak M diputus SEBELUM body dibaca (arsip + formasi): 403 tiba walau body belum selesai dikirim', async () => {
  const { request } = await import('node:http')
  // D1 review R5H53: lima rute mutasi formasi ber-body ikut diputus sebelum body (sebelumnya json dulu, baru need).
  for (const [method, path] of [['PUT', '/dsp-golongan'], ['POST', '/tutup-buku'], ['POST', '/formasi/bagian'], ['PATCH', `/formasi/bagian/${ID}`],
    ['POST', '/formasi/jabatan'], ['PATCH', `/formasi/jabatan/${ID}`], ['POST', '/formasi/urutan']]) {
    const { pool, data } = poolTiruan([P.manage])
    const app = express()
    app.use((req, _res, next) => { req.actor = AKTOR; next() })
    app.use('/ab', createSumdaAbsenRouter({ pool }))
    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
    try {
      const status = await new Promise((resolve) => {
        const req = request({ host: '127.0.0.1', port: server.address().port, path: `/ab${path}`, method,
          headers: { 'content-type': 'application/json', 'content-length': 30000 } }, (res) => { resolve(res.statusCode); res.resume(); req.destroy() })
        req.on('error', () => {})
        req.write('{"periode":"2026-12",') // body sengaja tidak pernah selesai
        setTimeout(() => { resolve('timeout'); req.destroy() }, 1500)
      })
      assert.equal(status, 403, `${method} ${path}`)
      assert.deepEqual(data, [], `${method} ${path}`)
    } finally { server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve)) }
  }
})
