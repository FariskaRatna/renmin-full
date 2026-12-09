/**
 * R5H45 — pemisahan menu Perkap / Perkasatfung / SOP di SQL (L5, L6; rencana § 4, § 7).
 *
 * Ketiga menu berbagi tabel Perkasatfung. Router sungguhan dijalankan dengan pool tiruan: dokumen uji ber-hierarki
 * `perkap`. Query yang membawa parameter hierarki lain tidak menemukan apa pun; query TANPA parameter hierarki
 * "menemukan" baris generik. Jadi rute yang lupa menyaring hierarki akan maju dan menulis/mengunduh — test ini merah.
 * Kontrol positif: rute yang sama lewat menu Perkap tidak 404.
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import express from 'express'

import { createDokumenRouter } from '../src/modules/subbagbinfung/perkasatfung.js'
import { MENU, cekMenu } from '../src/modules/subbagbinfung/perkasatfung-menu.js'

const AKTOR = '11111111-1111-4111-8111-111111111111'
const DOK = '22222222-2222-4222-8222-222222222222'
const TAHAP = '33333333-3333-4333-8333-333333333333'
const LAMP = '44444444-4444-4444-8444-444444444444'
const HIERARKI = new Set(['perkadensus', 'perkap', 'sop'])
const ASLI = 'perkap'

const BARIS = {
  id: DOK, hierarki: ASLI, status: 'konsep', version: 1, nomor: null, tahun: null, tentang: 'Uji', jumlah_tahapan: 0, jumlah_rujukan: 0,
  jenis: 'rapat', nama: 'Rapat uji', tanggal: '2026-03-01', catatan: '', isian: {}, ditarik_at: null, lamp_ada: true, lamp_ditarik: null,
  lamp_jenis: 'materi', tahap_jenis: 'rapat', tahap_ditarik: null, aktif: 0, semua: 0, versi: 1, m: 0, n: 0, ada: false, ok: true,
  filename: 'a.pdf', sha256: '', body: null, storage_key: null, peristiwa: 'buat', ringkasan: 'x', detail: {},
}

function poolTiruan(asli = ASLI) {
  const tercatat = []
  const hakDicek = []
  const jawab = async (sql, params = []) => {
    if (sql.trimStart().startsWith('SELECT EXISTS(') && params.length === 2 && typeof params[1] === 'string') {
      hakDicek.push(params[1]); return { rowCount: 1, rows: [{ ok: true }] }
    }
    if (/^(BEGIN|COMMIT|ROLLBACK)/.test(sql.trim())) return { rowCount: 0, rows: [] }
    tercatat.push({ sql, params })
    // Parameter hierarki dihitung HANYA bila SQL memakainya dalam predikat `hierarki=$n`: parameter yang ikut dikirim
    // tetapi tidak dipakai tidak menyaring apa pun (uji mutasi).
    const dipakai = (i) => sql.split(`hierarki=$${i + 1}`).slice(1).some((sisa) => !/^\d/.test(sisa))
    const h = params.filter((p, i) => typeof p === 'string' && HIERARKI.has(p) && dipakai(i))
    if (h.length > 0 && !h.every((x) => x === asli)) return { rowCount: 0, rows: [] }
    return { rowCount: 1, rows: [{ ...BARIS, hierarki: asli }] }
  }
  const pool = { query: jawab, async connect() { return { query: jawab, release() {} } } }
  return { pool, tercatat, hakDicek }
}

async function jalankan(M, method, path, { json, multipart, asli } = {}) {
  const { pool, tercatat, hakDicek } = poolTiruan(asli)
  const app = express()
  app.use((req, _res, next) => { req.actor = AKTOR; next() })
  const files = { async simpan() { return { body: null, storageKey: 'x' } }, async ambil() { throw new Error('tidak boleh diambil') } }
  app.use('/m', createDokumenRouter(M, { pool, config: { evidenceKey: Buffer.alloc(32, 1) }, files }))
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  try {
    let body; const headers = {}
    if (json) { body = JSON.stringify(json); headers['content-type'] = 'application/json' }
    if (multipart) {
      const fd = new FormData()
      fd.append('file', new Blob([Buffer.from('%PDF-1.4\n%%EOF\n')], { type: 'application/pdf' }), 'a.pdf')
      body = fd
    }
    const res = await fetch(`http://127.0.0.1:${server.address().port}/m${path}`, { method, headers, body })
    return { status: res.status, text: await res.text(), tercatat, hakDicek }
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

const L = `/${DOK}/tahapan/${TAHAP}/lampiran/${LAMP}`
const RUTE = [
  ['GET', `/${DOK}`], ['GET', `/${DOK}/riwayat`],
  ['PATCH', `/${DOK}`, { json: { tentang: 'Tentang baru', version: 1 } }],
  ['DELETE', `/${DOK}?version=1`],
  ['POST', `/${DOK}/sahkan`, { json: { version: 1 } }],
  ['POST', `/${DOK}/tahapan`, { json: { jenis: 'naskah', nama: 'Naskah uji', tanggal: '2026-03-01' } }],
  ['PATCH', `/${DOK}/tahapan/${TAHAP}`, { json: { nama: 'Nama baru', version: 1 } }],
  ['POST', `/${DOK}/tahapan/${TAHAP}/tarik`, { json: { version: 1 } }],
  ['POST', `/${DOK}/tahapan/${TAHAP}/lampiran`, { multipart: true }],
  ['POST', `${L}/versi`, { multipart: true }],
  ['GET', `${L}/versi`], ['GET', `${L}/versi/1/berkas`], ['GET', `${L}/versi/terbaru/berkas`],
  ['POST', `${L}/tarik`, { json: {} }],
  ['PUT', `/${DOK}/rujukan`, { json: { rujukan: [], version: 1 } }],
]
const TULIS = /^\s*(INSERT|UPDATE|DELETE)/

for (const lain of [MENU.perkasatfung, MENU.sop]) {
  for (const [method, path, opsi] of RUTE) {
    test(`R5H45 dokumen Perkap lewat menu ${lain.label}: ${method} ${path.replaceAll(DOK, ':id')} → 404 tanpa tulisan`, async () => {
      const r = await jalankan(lain, method, path, opsi)
      assert.equal(r.status, 404, r.text)
      assert.ok(!r.tercatat.some((t) => TULIS.test(t.sql)), 'tidak ada INSERT/UPDATE/DELETE (termasuk audit unduh)')
      assert.ok(r.hakDicek.every((k) => k.startsWith(`subbagbinfung.${lain.kunci}.`)), `hanya hak menu ${lain.kunci}: ${r.hakDicek}`)
    })
  }
}

for (const [method, path, opsi] of RUTE) {
  test(`R5H45 kontrol positif menu Perkap: ${method} ${path.replaceAll(DOK, ':id')} tidak 404`, async () => {
    const r = await jalankan(MENU.perkap, method, path, opsi)
    assert.notEqual(r.status, 404, r.text)
    assert.ok(r.hakDicek.every((k) => k.startsWith('subbagbinfung.perkap.')), `${r.hakDicek}`)
  })
}

for (const M of Object.values(MENU)) {
  test(`R5H45 daftar ${M.label}: hierarki dan hak baca menu di WHERE`, async () => {
    const r = await jalankan(M, 'GET', '/?q=uji', { asli: M.hierarki })
    assert.equal(r.status, 200, r.text)
    assert.equal(r.tercatat.length, 2)
    for (const { sql, params } of r.tercatat) {
      assert.ok(sql.includes('p.hierarki=$1') && params[0] === M.hierarki, sql)
      assert.ok(sql.includes('ANY($3::text[])') && params[1] === AKTOR && [...params[2]].sort().join() === [M.P.manage, M.P.read].sort().join())
    }
  })

  test(`R5H45 buat ${M.label}: hierarki dari menu, teks riwayat dan subjek audit menu`, async () => {
    const r = await jalankan(M, 'POST', '/', { json: { tentang: 'Dokumen uji' }, asli: M.hierarki })
    const ins = r.tercatat.find((t) => t.sql.includes('INSERT INTO sdl_binfung_perkasatfung('))
    assert.ok(ins && ins.params[0] === M.hierarki, 'INSERT hierarki')
    assert.ok(r.tercatat.some((t) => t.sql.includes('_riwayat') && t.params.includes(M.teksBuat)))
    assert.ok(r.tercatat.some((t) => t.sql.includes('sdl_audit_events') && t.params[2] === M.SUBJEK && t.params[1] === `${M.SUBJEK}.create`))
    assert.deepEqual(r.hakDicek, [M.P.manage])
  })

  test(`R5H45 capabilities ${M.label}: satu hierarki, hak menu sendiri`, async () => {
    const r = await jalankan(M, 'GET', '/capabilities')
    const j = JSON.parse(r.text)
    assert.deepEqual(j.opsi.hierarki, [{ kode: M.hierarki, label: M.hierarkiLabel }])
    assert.deepEqual([...r.hakDicek].sort(), [M.P.manage, M.P.read, M.P.sahkan].sort())
  })

  test(`R5H45 kunci body hierarki ditolak di ${M.label}`, async () => {
    const r = await jalankan(M, 'POST', '/', { json: { tentang: 'Dokumen uji', hierarki: 'perkadensus' } })
    assert.equal(r.status, 400)
    assert.ok(!r.tercatat.some((t) => TULIS.test(t.sql)))
  })
}

test('R5H45 cekMenu menolak objek menu buatan (fail-closed)', () => {
  assert.throws(() => cekMenu({ ...MENU.perkap }))
  assert.throws(() => createDokumenRouter({ ...MENU.sop, hierarki: 'perkap' }, { pool: {}, config: {}, files: {} }))
  assert.equal(cekMenu(MENU.sop), MENU.sop)
  assert.deepEqual(Object.values(MENU).map((m) => m.hierarki), ['perkap', 'perkadensus', 'sop'])
})
