/**
 * R5H47 SPIP — lapis kedua hak baca (pola binfung-peraturan-hak.test.js, temuan uji mutasi M1 R5H41).
 *
 * Setiap rute baca memeriksa hak dua kali: `needRead` di awal, lalu `hakBaca` di WHERE query yang mengambil baris.
 * x26 tidak bisa menangkap hilangnya lapis kedua karena `needRead` selalu menolak lebih dulu. Test ini menjalankan
 * router sungguhan dengan pool tiruan (tanpa database): `needRead` dibuat lolos, lalu query yang dikirim diperiksa.
 * Kalau predikat hak atau argumennya hilang dari WHERE, test ini merah. Juga: rute master hanya lolos dengan
 * `spip.master`, dan rute kegiatan/berkas hanya dengan `spip.manage` — tanpa query data apa pun sebelum 403.
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import express from 'express'

import { P, createSpipRouter, hakBaca } from '../src/modules/subbagbinfung/spip.js'

const AKTOR = '11111111-1111-4111-8111-111111111111'
const KEG = '22222222-2222-4222-8222-222222222222'
const BRK = '33333333-3333-4333-8333-333333333333'
const ORG = '44444444-4444-4444-8444-444444444444'

/** Pool tiruan: cek hak `permit` lolos kecuali yang ditolak; query lain direkam dan mengembalikan nol baris. */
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

async function jalankan(path, { method = 'GET', tolak = [], body, baris } = {}) {
  const { pool, tercatat, hakDicek } = poolTiruan(tolak, baris)
  const app = express()
  app.use((req, _res, next) => { req.actor = AKTOR; next() })
  app.use('/spip', createSpipRouter({ pool, config: {}, files: {} }))
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/spip${path}`, {
      method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined,
    })
    return { status: res.status, tercatat, hakDicek }
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

/** Query pertama yang memuat `penanda` wajib membawa hakBaca($a,$b) dengan aktor dan daftar permission yang tepat. */
function periksaHakDiWhere({ tercatat, hakDicek }, penanda, a, b, harap = [P.read, P.manage]) {
  assert.ok(hakDicek.length > 0, 'needRead memeriksa hak')
  for (const k of hakDicek) assert.ok(k.startsWith('subbagbinfung.spip.'), `hanya permission SPIP yang dicek: ${k}`)
  const q = tercatat.find((t) => t.sql.includes(penanda))
  assert.ok(q, `query ${penanda} harus dijalankan`)
  const where = q.sql.slice(q.sql.indexOf('WHERE'))
  assert.ok(where.includes(hakBaca(`$${a}`, `$${b}`)), `predikat hakBaca($${a},$${b}) harus ada di WHERE`)
  assert.equal(q.params[a - 1], AKTOR, `$${a} = aktor`)
  assert.deepEqual([...q.params[b - 1]].sort(), [...harap].sort(), `$${b} = permission baca SPIP`)
}

const VERSI = 'FROM sdl_binfung_spip_berkas_versi v'

test('unduh versi tertentu: hak baca diulang di WHERE, 404 sebelum object storage', async () => {
  const r = await jalankan(`/kegiatan/${KEG}/berkas/${BRK}/versi/1/berkas`)
  assert.equal(r.status, 404)
  periksaHakDiWhere(r, VERSI, 3, 4)
})

test('unduh versi terbaru: hak baca diulang di WHERE', async () => {
  const r = await jalankan(`/kegiatan/${KEG}/berkas/${BRK}/versi/terbaru/berkas`)
  assert.equal(r.status, 404)
  periksaHakDiWhere(r, VERSI, 3, 4)
})

test('daftar versi berkas: hak baca diulang di WHERE', async () => {
  const r = await jalankan(`/kegiatan/${KEG}/berkas/${BRK}/versi`)
  assert.equal(r.status, 404)
  periksaHakDiWhere(r, VERSI, 3, 4)
})

test('detail dan riwayat kegiatan: hak baca diulang di WHERE (ambilKegiatan)', async () => {
  for (const path of [`/kegiatan/${KEG}`, `/kegiatan/${KEG}/riwayat`]) {
    const r = await jalankan(path)
    assert.equal(r.status, 404, path)
    periksaHakDiWhere(r, 'FROM sdl_binfung_spip_kegiatan k', 2, 3)
    assert.ok(!r.tercatat.some((t) => t.sql.includes('sdl_binfung_spip_riwayat')), 'riwayat tidak dibaca sebelum hak lolos')
  }
})

test('daftar kegiatan dan tahun: hak baca diulang di WHERE', async () => {
  const r = await jalankan('/kegiatan?tahun=2026')
  assert.equal(r.status, 200)
  for (const t of r.tercatat) {
    assert.ok(t.sql.includes(hakBaca('$1', '$2')), 'setiap query daftar membawa hakBaca($1,$2)')
    assert.equal(t.params[0], AKTOR)
  }
  periksaHakDiWhere(r, 'FROM sdl_binfung_spip_kegiatan k', 1, 2)
  const t = await jalankan('/tahun')
  periksaHakDiWhere(t, 'FROM sdl_binfung_spip_kegiatan k', 1, 2)
})

test('ringkasan: organisasi dicari dengan hak di WHERE (404 sebelum pohon dibaca)', async () => {
  const r = await jalankan(`/ringkasan?tahun=2026&organisasi=${ORG}`)
  assert.equal(r.status, 404)
  periksaHakDiWhere(r, 'FROM sdl_binfung_spip_organisasi o', 1, 2)
  assert.ok(!r.tercatat.some((t) => t.sql.includes('sdl_binfung_spip_uraian')), 'pohon tidak dibaca')
})

test('daftar master (organisasi, uraian): hak baca read/manage/master di WHERE', async () => {
  const semua = [P.read, P.manage, P.master]
  periksaHakDiWhere(await jalankan('/organisasi'), 'FROM sdl_binfung_spip_organisasi o', 1, 2, semua)
  periksaHakDiWhere(await jalankan('/uraian'), 'FROM sdl_binfung_spip_uraian u', 1, 2, semua)
})

test('rute master: tanpa spip.master -> 403 tanpa query data', async () => {
  const rute = [
    ['POST', '/organisasi', { nama: 'Bag X', jenis: 'bag' }], ['PATCH', `/organisasi/${ORG}`, { nama: 'Bag Y', version: 1 }],
    ['DELETE', `/organisasi/${ORG}?version=1`], ['POST', '/uraian', { kode: '1.1', judul: 'Uraian' }],
    ['PATCH', `/uraian/${ORG}`, { judul: 'Uraian', version: 1 }], ['DELETE', `/uraian/${ORG}?version=1`],
    ['POST', `/uraian/${ORG}/butir`, { nomor: 1, teks: 'Butir' }], ['PATCH', `/butir/${ORG}`, { teks: 'Butir', version: 1 }],
    ['DELETE', `/butir/${ORG}?version=1`],
  ]
  for (const [method, path, body] of rute) {
    const r = await jalankan(path, { method, body, tolak: [P.master] })
    assert.equal(r.status, 403, `${method} ${path}`)
    assert.deepEqual(r.hakDicek, [P.master], `${method} ${path} hanya memeriksa spip.master`)
    assert.equal(r.tercatat.length, 0, `${method} ${path} tanpa query data`)
  }
})

test('rute kegiatan dan berkas: tanpa spip.manage -> 403 tanpa query data', async () => {
  const rute = [
    ['POST', '/kegiatan', { tahun: 2026, organisasiId: ORG, butirId: ORG, nama: 'Rapat', klasifikasi: 'undangan' }],
    ['PATCH', `/kegiatan/${KEG}`, { nama: 'Rapat 2', version: 1 }], ['POST', `/kegiatan/${KEG}/tarik`, { version: 1 }],
    ['POST', `/kegiatan/${KEG}/berkas`], ['POST', `/kegiatan/${KEG}/berkas/${BRK}/versi`], ['POST', `/kegiatan/${KEG}/berkas/${BRK}/tarik`, {}],
  ]
  for (const [method, path, body] of rute) {
    const r = await jalankan(path, { method, body, tolak: [P.manage] })
    assert.equal(r.status, 403, `${method} ${path}`)
    assert.deepEqual(r.hakDicek, [P.manage], `${method} ${path} hanya memeriksa spip.manage`)
    assert.equal(r.tercatat.length, 0, `${method} ${path} tanpa query data`)
  }
})

test('review D1: riwayat — kedua query riwayat mengulang hak baca di WHERE (bukan hanya ambilKegiatan)', async () => {
  // Kegiatan "ada" agar rute sampai ke query riwayat.
  const r = await jalankan(`/kegiatan/${KEG}/riwayat`, { baris: (sql) => (sql.includes('FROM sdl_binfung_spip_kegiatan k') ? { id: KEG, ditarik_at: null } : null) })
  assert.equal(r.status, 200)
  const q = r.tercatat.filter((t) => t.sql.includes('sdl_binfung_spip_riwayat'))
  assert.equal(q.length, 2, 'count + daftar riwayat')
  for (const t of q) {
    assert.ok(t.sql.slice(t.sql.indexOf('WHERE')).includes(hakBaca('$2', '$3')), 'hakBaca($2,$3) di WHERE riwayat')
    assert.equal(t.params[1], AKTOR)
    assert.deepEqual([...t.params[2]].sort(), [P.manage, P.read].sort())
  }
})

test('review D2: jumlah kegiatan per organisasi hanya untuk pemegang read/manage (diputus di SQL)', async () => {
  const r = await jalankan('/organisasi?tahun=2026')
  assert.equal(r.status, 200)
  const q = r.tercatat.find((t) => t.sql.includes('jumlah_kegiatan'))
  assert.ok(q.sql.includes(`CASE WHEN ${hakBaca('$1', '$4')} THEN`), 'jumlah dibungkus CASE hak read/manage')
  assert.deepEqual([...q.params[3]].sort(), [P.manage, P.read].sort(), '$4 = read/manage, bukan master')
})
