/**
 * R5H41 — lapis kedua hak baca berkas Dokumen Hukum (temuan uji mutasi M1, /verifikasi 2026-12-08).
 *
 * Rute versi dan unduh berkas memeriksa hak dua kali: `needRead` di awal, lalu `hakBaca` di WHERE query yang
 * mengambil baris berkas. x20 tidak bisa menangkap hilangnya lapis kedua karena `needRead` selalu menolak lebih
 * dulu. Test ini menjalankan router sungguhan dengan pool tiruan (tanpa database): `needRead` dibuat lolos, lalu
 * query berkas yang dikirim diperiksa. Kalau predikat hak atau argumennya hilang dari WHERE, test ini merah.
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import express from 'express'

import * as dokumenHukum from '../src/modules/subbagbinfung/dokumen-hukum.js'
import { hakBaca } from '../src/modules/subbagbinfung/peraturan.js'
import * as perpol from '../src/modules/subbagbinfung/perpol.js'

/** R5H43: cetakan yang sama dipakai dua menu; tiap menu diuji dengan tabel dan permission-nya sendiri. */
const MENU = [
  { nama: 'R5H41 Dokumen Hukum', buat: dokumenHukum.createDokumenHukumRouter, P: dokumenHukum.P, tabel: 'sdl_binfung_dokumen_hukum_lampiran_versi' },
  { nama: 'R5H43 Perpol', buat: perpol.createPerpolRouter, P: perpol.P, tabel: 'sdl_binfung_perpol_lampiran_versi' },
]

const AKTOR = '11111111-1111-4111-8111-111111111111'
const DOK = '22222222-2222-4222-8222-222222222222'
const LAMP = '33333333-3333-4333-8333-333333333333'

/** Pool tiruan: semua cek hak `permit` lolos; query lain direkam dan mengembalikan nol baris (→ 404). */
function poolTiruan() {
  const tercatat = []
  const hakDicek = []
  const pool = {
    async query(sql, params = []) {
      // Cek hak `permit` (umum.js, PERMIT_SQL tidak diekspor): SELECT EXISTS(...) dengan [aktor, permission].
      const cekHak = sql.trimStart().startsWith('SELECT EXISTS(') && params.length === 2 && typeof params[1] === 'string'
      if (cekHak) { hakDicek.push(params[1]); return { rowCount: 1, rows: [{ ok: true }] } }
      tercatat.push({ sql, params })
      return { rowCount: 0, rows: [] }
    },
  }
  return { pool, tercatat, hakDicek }
}

async function jalankan(menu, path) {
  const { pool, tercatat, hakDicek } = poolTiruan()
  const app = express()
  app.use((req, _res, next) => { req.actor = AKTOR; next() })
  app.use('/dh', menu.buat({ pool, config: {}, files: {} }))
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/dh${path}`)
    return { status: res.status, tercatat, hakDicek }
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

function periksaHakDiWhere(menu, tercatat, hakDicek) {
  // Review R5H43 S2: lapis pertama (needRead) juga harus memeriksa permission menu itu sendiri, bukan menu lain.
  assert.ok(hakDicek.length > 0, 'needRead memeriksa hak')
  for (const k of hakDicek) assert.ok([menu.P.read, menu.P.manage].includes(k), `permission yang dicek milik menu ini: ${k}`)
  const q = tercatat.find((t) => t.sql.includes(menu.tabel))
  assert.ok(q, 'query berkas harus dijalankan')
  const where = q.sql.slice(q.sql.indexOf('WHERE'))
  assert.ok(where.includes(hakBaca('$3', '$4')), 'predikat hakBaca($3,$4) harus ada di WHERE query berkas')
  assert.equal(q.params[2], AKTOR, '$3 = aktor')
  assert.deepEqual([...q.params[3]].sort(), [menu.P.manage, menu.P.read].sort(), '$4 = permission baca/kelola menu itu sendiri')
  assert.ok(!tercatat.some((t) => MENU.some((m) => m !== menu && t.sql.includes(m.tabel))), 'tidak menyentuh tabel menu lain')
}

for (const menu of MENU) {
  test(`${menu.nama} unduh versi tertentu: hak baca diulang di WHERE (M1)`, async () => {
    const { status, tercatat, hakDicek } = await jalankan(menu, `/${DOK}/lampiran/${LAMP}/versi/1/berkas`)
    assert.equal(status, 404)
    periksaHakDiWhere(menu, tercatat, hakDicek)
  })

  test(`${menu.nama} unduh versi terbaru: hak baca diulang di WHERE (M1)`, async () => {
    const { status, tercatat, hakDicek } = await jalankan(menu, `/${DOK}/lampiran/${LAMP}/versi/terbaru/berkas`)
    assert.equal(status, 404)
    periksaHakDiWhere(menu, tercatat, hakDicek)
  })

  test(`${menu.nama} daftar versi berkas: hak baca diulang di WHERE`, async () => {
    const { status, tercatat, hakDicek } = await jalankan(menu, `/${DOK}/lampiran/${LAMP}/versi`)
    assert.equal(status, 404)
    periksaHakDiWhere(menu, tercatat, hakDicek)
  })
}
