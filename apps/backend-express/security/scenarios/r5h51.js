import { createServer } from 'node:http'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { contains, equal, status } from '../assert.js'
import { Browser } from '../browser.js'

/**
 * R5H51 bagian B — isian tahap Persiapan Paket Almatsus (migrasi 095). EXPRESS SAJA: `x30_`, setelah x29.
 *
 * Yang dibuktikan: guard tanpa jejak di semua rute baru (anonim 401, Superadmin 403, grant unit lain / tanpa keanggotaan
 * unit / dicabut → 403; jumlah SPH, berkas, isian, tahap selesai, dan audit tidak berubah) · matriks read/manage · 403
 * dijawab SEBELUM body unggahan dibaca · CSRF/Origin JSON + multipart · bentuk strict (field asing, __proto__, field
 * multipart asing) · IDOR SPH dan berkas antar-paket → 404 · bukan PDF ditolak · tahap-selesai: belum lengkap 409, balapan
 * ganda menghasilkan tepat satu baris · Pemilihan (bagian C): dokumen sebelum tahapnya 409 tanpa jejak, belum lengkap 409, hapus dokumen (guard/CSRF/IDOR/terkunci) tanpa jejak, ganti PDF + ubah keterangan (guard/CSRF/IDOR) tanpa jejak · Serah Terima (bagian F): guard unggah BAST + tandai selesai tanpa jejak, belum lengkap 409 · Pelaksanaan (bagian E): guard 6 rute tanpa jejak, IDOR rapat/berkas antar-paket 404, tipe dari isi, belum lengkap 409, terkunci 409 · Kontrak (bagian D): guard 8 rute (termasuk 3 rute hapus) tanpa jejak, IDOR addendum, tahap, syarat lengkap, terkunci · kunci evidence kosong fail-closed · detail tanpa isi/kunci objek berkas.
 */
const P = '/api/v1/subbagsumda/pengadaan'
const raw = (s) => Buffer.from(s, 'utf8')
const PROTO_ASLI = new Set(Object.getOwnPropertyNames(Object.prototype))
const PDF = Buffer.from('%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
  '3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n', 'latin1')

async function appLain(env, configLain) {
  const server = createServer(createApp({
    pool: env.pool,
    config: { ...env.config, ...configLain },
    mailer: new Mailer({ host: '', port: 587, username: '', password: '', from: '' }),
  }))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) }
}

export async function verifyR5H51SumdaAlmatsusPersiapan({ env }) {
  const R = 'subbagsumda.pengadaan.read'
  const M = 'subbagsumda.pengadaan.manage'
  const roles = { br_r5h51_penuh: [R, M], br_r5h51_baca: [R] }
  for (const [role, perms] of Object.entries(roles)) { await env.createRole(role, role); await env.grantPermissions(role, perms) }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role] of [['penuh_r5h51', 'br_r5h51_penuh'], ['kedua_r5h51', 'br_r5h51_penuh'], ['baca_r5h51', 'br_r5h51_baca']]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagsumda')
    await env.grant(users[name].id, role, 'subbagsumda', 'unit', { reason: 'Isolated R5H51 grant only' })
  }
  const luar = await env.createUser('luar_r5h51')
  await env.attachUnit(luar.id, 'subbagren')
  await env.grant(luar.id, 'br_r5h51_penuh', 'subbagren', 'unit', { reason: 'Isolated R5H51 grant only' })
  const tanpaUnit = await env.createUser('tanpaunit_r5h51')
  await env.attachUnit(tanpaUnit.id, 'subbagren')
  await env.grant(tanpaUnit.id, 'br_r5h51_penuh', 'subbagsumda', 'unit', { reason: 'Isolated R5H51 grant only' })

  const anon = await env.newBrowser()
  const [penuh, kedua, baca, sLuar, sTanpaUnit] = await Promise.all(
    ['penuh_r5h51', 'kedua_r5h51', 'baca_r5h51', 'luar_r5h51', 'tanpaunit_r5h51'].map((u) => env.newSession(u)))
  const sa = await env.loginSuperadmin()
  const item = (r) => { const j = JSON.parse(r.text); if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 160)}`); return j.item }
  const isi = (extra = {}) => ({ nama: 'Paket Persiapan Keamanan', jenis: 'Barang', nilai: '1000000', targetSelesai: '2027-12-31', ...extra })
  const sphIsi = (extra = {}) => ({ penyedia: 'CV Uji', nomor: '', tanggal: '2026-02-01', nilai: '1000', ...extra })
  const butir = (s, id, b, opsi = {}) => s.upload(`${P}/${id}/berkas`, { filename: opsi.filename ?? 'b.pdf', data: opsi.data ?? PDF, csrf: opsi.csrf ?? true,
    fields: { butir: b, ...(opsi.sphId ? { sphId: opsi.sphId } : {}), ...(opsi.fields ?? {}) } })
  const jejak = async () => (await env.pool.query(`SELECT (SELECT count(*) FROM sdl_sumda_pengadaan_sph WHERE dihapus_at IS NULL)::int AS s,
      (SELECT count(*) FROM sdl_sumda_pengadaan_berkas)::int AS b,
      (SELECT count(*) FROM sdl_sumda_pengadaan_berkas WHERE dihapus_at IS NOT NULL)::int AS h, (SELECT count(*) FROM sdl_sumda_pengadaan_persiapan)::int AS i,
      (SELECT count(*) FROM sdl_sumda_pengadaan_tahap_selesai)::int AS t,
      (SELECT count(*) FROM sdl_sumda_pengadaan_kontrak)::int AS k, (SELECT count(*) FROM sdl_sumda_pengadaan_termin)::int AS tm,
      (SELECT count(*) FROM sdl_sumda_pengadaan_adendum WHERE dihapus_at IS NULL)::int AS ad,
      (SELECT count(*) FROM sdl_sumda_pengadaan_rapat WHERE dihapus_at IS NULL)::int AS rp,
      (SELECT count(*) FROM sdl_audit_events WHERE subject_type='subbagsumda.pengadaan')::int AS a`)).rows[0]

  // Data sah milik akun penuh (target serangan).
  let a = item(await penuh.call('POST', P, isi(), true))
  const lain = item(await penuh.call('POST', P, isi({ nama: 'Paket Lain' }), true))
  const s1 = JSON.parse((await penuh.call('POST', `${P}/${a.id}/sph`, sphIsi(), true)).text).id
  const sLain = JSON.parse((await penuh.call('POST', `${P}/${lain.id}/sph`, sphIsi(), true)).text).id
  const bA = await butir(penuh, a.id, 'sph', { sphId: s1 })
  status(bA, 201, 'unggah PDF SPH sah')
  const berkasA = JSON.parse(bA.text).id
  a = item(await penuh.call('GET', `${P}/${a.id}`))
  const awal = await jejak()

  // ---- 1. Guard tanpa jejak ----
  const mutasi = (pk, v) => [
    ['POST', `${P}/${pk}/sph`, sphIsi()], ['PATCH', `${P}/${pk}/sph/${s1}`, { ...sphIsi(), version: v }], ['DELETE', `${P}/${pk}/sph/${s1}`],
    ['PUT', `${P}/${pk}/hps`, { nilai: '5', version: v }], ['PUT', `${P}/${pk}/durasi`, { mulai: '2026-02-01', selesai: '2026-03-01', version: v }],
    ['POST', `${P}/${pk}/tahap-selesai`, { tahap: 0, version: v }], ['DELETE', `${P}/${pk}/spektek`], ['DELETE', `${P}/${pk}/hps/dokumen`]]
  for (const [m, path, b] of mutasi(a.id, a.version)) status(await anon.call(m, path, b ?? null, true), 401, `anonim ${m} ${path}`)
  status(await anon.call('GET', `${P}/${a.id}/berkas/${berkasA}`), 401, 'anonim unduh berkas')
  for (const [s, label] of [[sa, 'Superadmin'], [sLuar, 'grant unit lain'], [sTanpaUnit, 'grant tanpa keanggotaan unit'], [baca, 'baca saja']]) {
    for (const [m, path, b] of mutasi(a.id, a.version)) status(await s.call(m, path, b ?? null, true), 403, `${label} ${m} ${path}`)
    // 403 dijawab sebelum body dibaca: berkas > 5 MB tetap 403, bukan 413.
    status(await butir(s, a.id, 'spektek', { data: Buffer.alloc(6 * 1024 * 1024, 0x41) }), 403, `${label} unggah > 5 MB → 403 dahulu`)
  }
  for (const [s, label] of [[sa, 'Superadmin'], [sLuar, 'grant unit lain'], [sTanpaUnit, 'grant tanpa keanggotaan unit']]) {
    status(await s.call('GET', `${P}/${a.id}/berkas/${berkasA}`), 403, `${label} unduh berkas`)
    status(await s.call('GET', `${P}/${a.id}`), 403, `${label} detail`)
  }
  status(await baca.call('GET', `${P}/${a.id}/berkas/${berkasA}`), 200, 'baca saja unduh berkas')
  const sesudahBaca = await jejak()
  equal(JSON.stringify({ ...sesudahBaca, a: 0 }), JSON.stringify({ ...awal, a: 0 }), 'penolakan tidak mengubah SPH/berkas/isian/tahap')
  equal(sesudahBaca.a, awal.a + 1, 'penolakan tidak menulis audit (hanya unduhan sah yang tercatat)')

  // ---- 2. CSRF / Origin / bentuk ----
  status(await penuh.call('POST', `${P}/${a.id}/sph`, sphIsi(), false), 403, 'SPH tanpa CSRF')
  status(await penuh.call('POST', `${P}/${a.id}/sph`, sphIsi(), true, { origin: 'https://evil.example' }), 403, 'SPH Origin asing')
  status(await butir(penuh, a.id, 'spektek', { csrf: false }), 403, 'unggah tanpa CSRF')
  status(await penuh.call('PUT', `${P}/${a.id}/hps`, { nilai: '5', version: a.version }, false), 403, 'HPS tanpa CSRF')
  status(await penuh.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 0, version: a.version }, false), 403, 'tahap-selesai tanpa CSRF')
  status(await penuh.call('POST', `${P}/${a.id}/sph`, { ...sphIsi(), pemenang: true }, true), 400, 'SPH field asing')
  status(await penuh.call('POST', `${P}/${a.id}/sph`, raw('{"__proto__":{"polluted":1},"penyedia":"CV X"}'), true), 400, 'SPH kunci __proto__')
  status(await penuh.call('PUT', `${P}/${a.id}/hps`, { nilai: 5.5, version: a.version }, true), 400, 'HPS pecahan')
  status(await penuh.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 0, version: a.version, paksa: true }, true), 400, 'tahap-selesai field asing')
  status(await butir(penuh, a.id, 'spektek', { fields: { storage_key: 'sd-pb/x' } }), 400, 'field multipart asing')
  status(await butir(penuh, a.id, '../spektek'), 400, 'butir asing')
  status(await butir(penuh, a.id, 'spektek', { data: raw('<html>bukan pdf</html>') }), 400, 'bukan PDF')
  status(await butir(penuh, a.id, 'spektek', { data: Buffer.alloc(6 * 1024 * 1024, 0x41) }), 413, 'penuh unggah > 5 MB → 413')
  status(await penuh.call('GET', `${P}/${a.id}/berkas/${berkasA}?versi=1`), 400, 'query unduh asing')
  equal(Object.getOwnPropertyNames(Object.prototype).filter((x) => !PROTO_ASLI.has(x)).join(','), '', 'prototipe Object tidak tercemar')

  // ---- 3. IDOR ----
  status(await penuh.call('GET', `${P}/${lain.id}/berkas/${berkasA}`), 404, 'unduh berkas paket A lewat paket B')
  status(await penuh.call('PATCH', `${P}/${a.id}/sph/${sLain}`, { ...sphIsi(), version: a.version }, true), 404, 'ubah SPH paket B lewat paket A')
  status(await penuh.call('DELETE', `${P}/${a.id}/sph/${sLain}`, null, true), 404, 'hapus SPH paket B lewat paket A')
  status(await butir(penuh, a.id, 'sph', { sphId: sLain }), 404, 'unggah PDF ke SPH paket B lewat paket A')
  equal((await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_pengadaan_berkas WHERE sph_id=$1::uuid', [sLain])).rows[0].n, 0, 'SPH paket B tetap tanpa berkas')
  const det = await baca.call('GET', `${P}/${a.id}`)
  equal(/storage_key|"body"|sha256/.test(det.text), false, 'detail tanpa kunci objek/isi berkas')
  equal(det.headers.get('cache-control'), 'no-store', 'detail no-store')

  // ---- 4. Tahap-selesai: belum lengkap, lalu balapan ganda ----
  a = item(await penuh.call('GET', `${P}/${a.id}`))
  contains(await penuh.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 0, version: a.version }, true), 'persiapan_belum_lengkap', 'Persiapan belum lengkap ditolak')
  for (let i = 0; i < 2; i++) {
    const id = JSON.parse((await penuh.call('POST', `${P}/${a.id}/sph`, sphIsi({ penyedia: `CV Uji ${i}` }), true)).text).id
    status(await butir(penuh, a.id, 'sph', { sphId: id }), 201, `PDF SPH ${i + 2}`)
  }
  status(await butir(penuh, a.id, 'spektek'), 201, 'PDF spektek'); status(await butir(penuh, a.id, 'hps'), 201, 'PDF HPS')
  a = item(await penuh.call('GET', `${P}/${a.id}`))
  a = item(await penuh.call('PUT', `${P}/${a.id}/hps`, { nilai: '900', version: a.version }, true))
  a = item(await penuh.call('PUT', `${P}/${a.id}/durasi`, { mulai: '2026-02-01', selesai: '2026-03-01', version: a.version }, true))
  equal(a.fisik, 20, 'Persiapan lengkap = 20%')
  const hasil = await Promise.all([penuh, kedua].map((s) => s.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 0, version: a.version }, true)))
  equal(hasil.map((r) => r.status).sort().join(','), '200,409', 'balapan tahap-selesai: tepat satu menang')
  equal((await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_pengadaan_tahap_selesai WHERE paket_id=$1::uuid', [a.id])).rows[0].n, 1, 'tepat satu baris tahap selesai')
  a = item(await penuh.call('GET', `${P}/${a.id}`))
  equal(a.tahap, 1, 'tahap maju satu langkah')
  const jT = await jejak()
  for (const r of ['spektek', 'hps/dokumen']) {
    status(await penuh.call('DELETE', `${P}/${a.id}/${r}`, null, false), 403, `hapus ${r} tanpa CSRF`)
    contains(await penuh.call('DELETE', `${P}/${a.id}/${r}`, null, true), 'persiapan_terkunci', `hapus ${r} setelah Persiapan selesai`)
  }
  equal(JSON.stringify(await jejak()), JSON.stringify(jT), 'hapus PDF Persiapan yang ditolak tanpa jejak')

  // ---- 4b. Pemilihan (bagian C): dokumen tidak boleh mendahului tahap, baca saja ditolak tanpa jejak, syarat lengkap ----
  const dini = item(await penuh.call('POST', P, isi({ nama: 'Paket Pemilihan Dini' }), true))
  const j0 = await jejak()
  contains(await butir(penuh, dini.id, 'kualif'), 'tahap_belum_dimulai', 'dokumen kualifikasi sebelum Persiapan selesai')
  status(await butir(baca, a.id, 'tawar'), 403, 'baca saja unggah dokumen penawaran')
  status(await butir(sLuar, a.id, 'tawar'), 403, 'grant unit lain unggah dokumen penawaran')
  status(await butir(penuh, a.id, 'tawar', { sphId: s1 }), 400, 'dokumen penawaran dengan sphId')
  equal(JSON.stringify(await jejak()), JSON.stringify(j0), 'penolakan dokumen Pemilihan tanpa jejak')
  contains(await penuh.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 1, version: a.version }, true), 'pemilihan_belum_lengkap', 'Pemilihan belum lengkap ditolak')
  status(await butir(penuh, a.id, 'kualif', { fields: { keterangan: 'CV Uji' } }), 201, 'PDF kualifikasi + keterangan')
  const tw = await butir(penuh, a.id, 'tawar'); status(tw, 201, 'PDF penawaran')
  const tawar1 = JSON.parse(tw.text).id
  status(await butir(penuh, a.id, 'tawar', { fields: { keterangan: 'a\u0000b' } }), 400, 'keterangan berkarakter kendali')
  status(await butir(penuh, a.id, 'hps', { fields: { keterangan: 'x' } }), 400, 'keterangan pada butir Persiapan')
  // C2: hapus dokumen — guard tanpa jejak, IDOR antar-paket, butir Persiapan tidak bisa dihapus.
  const j1 = await jejak()
  status(await anon.call('DELETE', `${P}/${a.id}/berkas/${tawar1}`, null, true), 401, 'anonim hapus dokumen')
  for (const [s, label] of [[sa, 'Superadmin'], [sLuar, 'grant unit lain'], [sTanpaUnit, 'grant tanpa keanggotaan unit'], [baca, 'baca saja']]) {
    status(await s.call('DELETE', `${P}/${a.id}/berkas/${tawar1}`, null, true), 403, `${label} hapus dokumen`)
  }
  status(await penuh.call('DELETE', `${P}/${a.id}/berkas/${tawar1}`, null, false), 403, 'hapus dokumen tanpa CSRF')
  status(await penuh.call('DELETE', `${P}/${dini.id}/berkas/${tawar1}`, null, true), 404, 'hapus dokumen paket A lewat paket lain')
  contains(await penuh.call('DELETE', `${P}/${a.id}/berkas/${berkasA}`, null, true), 'status_tidak_sesuai', 'PDF SPH tidak bisa dihapus lewat rute dokumen')
  equal(JSON.stringify(await jejak()), JSON.stringify(j1), 'penolakan hapus dokumen tanpa jejak')
  // C3 (mig 099): ganti PDF (gantiId) dan ubah keterangan — guard, IDOR antar-paket, tanpa jejak.
  const ketTawar = async () => (await env.pool.query('SELECT keterangan FROM sdl_sumda_pengadaan_berkas WHERE id=$1::uuid', [tawar1])).rows[0].keterangan
  const ket0 = await ketTawar()
  const ubahKet = (s, pk, csrf = true) => s.call('PATCH', `${P}/${pk}/berkas/${tawar1}`, { keterangan: 'disusupi', version: a.version }, csrf)
  status(await ubahKet(anon, a.id), 401, 'anonim ubah keterangan')
  for (const [s, label] of [[sa, 'Superadmin'], [sLuar, 'grant unit lain'], [sTanpaUnit, 'grant tanpa keanggotaan unit'], [baca, 'baca saja']]) {
    status(await ubahKet(s, a.id), 403, `${label} ubah keterangan`)
    status(await butir(s, a.id, 'tawar', { fields: { gantiId: tawar1 } }), 403, `${label} ganti PDF dokumen`)
  }
  status(await ubahKet(penuh, a.id, false), 403, 'ubah keterangan tanpa CSRF')
  status(await butir(penuh, a.id, 'tawar', { csrf: false, fields: { gantiId: tawar1 } }), 403, 'ganti PDF tanpa CSRF')
  await env.pool.query('UPDATE sdl_sumda_pengadaan SET tahap=1 WHERE id=$1::uuid', [dini.id])
  const diniV = item(await penuh.call('GET', `${P}/${dini.id}`)).version
  status(await penuh.call('PATCH', `${P}/${dini.id}/berkas/${tawar1}`, { keterangan: 'x', version: diniV }, true), 404, 'ubah keterangan dokumen A lewat paket lain')
  status(await butir(penuh, dini.id, 'tawar', { fields: { gantiId: tawar1 } }), 404, 'ganti PDF dokumen A lewat paket lain')
  status(await butir(penuh, a.id, 'kualif', { fields: { gantiId: tawar1 } }), 400, 'ganti PDF dengan jenis berbeda')
  a = item(await penuh.call('GET', `${P}/${a.id}`))
  contains(await penuh.call('PATCH', `${P}/${a.id}/berkas/${berkasA}`, { keterangan: 'x', version: a.version }, true), 'status_tidak_sesuai', 'keterangan PDF SPH tidak bisa diubah')
  await env.pool.query('UPDATE sdl_sumda_pengadaan SET tahap=0 WHERE id=$1::uuid', [dini.id])
  equal(await ketTawar(), ket0, 'keterangan tidak berubah oleh penolakan')
  const j1b = await jejak()
  equal(JSON.stringify({ ...j1b, a: 0 }), JSON.stringify({ ...j1, a: 0 }), 'penolakan ganti PDF / ubah keterangan tanpa jejak berkas')
  // Ganti PDF sah: dokumen tetap satu, versi bertambah; hapus menghapus semua versinya.
  const gt = await butir(penuh, a.id, 'tawar', { fields: { gantiId: tawar1 } }); status(gt, 201, 'ganti PDF dokumen penawaran sah')
  contains(await penuh.call('DELETE', `${P}/${a.id}/berkas/${JSON.parse(gt.text).id}`, null, true), 'status_tidak_sesuai', 'hapus lewat id versi pengganti')
  // Bagian G: spektek berupa daftar — ganti/hapus dokumen paket A lewat paket lain → 404; hapus satu-satunya spektek setelah Persiapan selesai → 409.
  const spA = JSON.parse((await penuh.call('GET', `${P}/${a.id}`)).text).persiapan.spektek.dokumen[0].id
  const jg = await jejak()
  status(await butir(penuh, dini.id, 'spektek', { fields: { gantiId: spA } }), 404, 'ganti spektek A lewat paket lain')
  status(await penuh.call('DELETE', `${P}/${dini.id}/berkas/${spA}`, null, true), 404, 'hapus spektek A lewat paket lain')
  for (const [ss, label] of [[sa, 'Superadmin'], [sLuar, 'grant unit lain'], [baca, 'baca saja']]) {
    status(await ss.call('DELETE', `${P}/${a.id}/berkas/${spA}`, null, true), 403, `${label} hapus dokumen spektek`)
  }
  // Review D2: kunci dokumen terakhir lewat DELETE /:id/berkas/:id (Persiapan sudah ditandai selesai) — 409, transaksi dibatalkan.
  const prsA = JSON.parse((await penuh.call('GET', `${P}/${a.id}`)).text).persiapan
  equal(prsA.spektek.dokumen.length, 1, 'paket A punya satu dokumen spektek')
  contains(await penuh.call('DELETE', `${P}/${a.id}/berkas/${spA}`, null, true), 'persiapan_terkunci', 'hapus satu-satunya spektek setelah Persiapan selesai')
  if (prsA.hps.dokumen.length === 1) contains(await penuh.call('DELETE', `${P}/${a.id}/berkas/${prsA.hps.dokumen[0].id}`, null, true), 'persiapan_terkunci', 'hapus satu-satunya PDF HPS setelah Persiapan selesai')
  equal(JSON.stringify(await jejak()), JSON.stringify(jg), 'penolakan ganti/hapus spektek tanpa jejak')
  a = item(await penuh.call('GET', `${P}/${a.id}`))
  equal(a.fisik, 40, 'Pemilihan lengkap = 40%')
  status(await penuh.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 1, version: a.version }, true), 200, 'Pemilihan ditandai selesai')
  contains(await penuh.call('DELETE', `${P}/${a.id}/berkas/${tawar1}`, null, true), 'pemilihan_terkunci', 'hapus satu-satunya dokumen penawaran setelah selesai')
  equal((await jejak()).h, j1.h, 'penolakan terkunci tidak menandai dokumen terhapus')
  a = item(await penuh.call('GET', `${P}/${a.id}`))

  // ---- 4c. Kontrak (bagian D): guard tanpa jejak, IDOR addendum antar-paket, tahap, syarat lengkap, kunci setelah selesai ----
  equal(a.tahap, 2, 'paket A di tahap Kontrak')
  const kAdd = await penuh.call('POST', `${P}/${a.id}/adendum`, { nomor: 'A1', tanggal: '2026-06-01' }, true)
  status(kAdd, 201, 'addendum sah')
  const ad1 = JSON.parse(kAdd.text).id
  a = item(await penuh.call('GET', `${P}/${a.id}`))
  const lainK = item(await penuh.call('POST', P, isi({ nama: 'Paket Kontrak Lain' }), true))
  await env.pool.query('UPDATE sdl_sumda_pengadaan SET tahap=2 WHERE id=$1::uuid', [lainK.id])
  const lainKi = item(await penuh.call('GET', `${P}/${lainK.id}`))
  const mutasiK = (pk, v) => [
    ['PUT', `${P}/${pk}/kontrak`, { nomor: '', tanggal: '2026-05-01', nilai: '10', version: v }],
    ['PUT', `${P}/${pk}/termin`, { termin: [{ persen: 100, tanggal: '2026-06-01' }], version: v }],
    ['POST', `${P}/${pk}/adendum`, { tanggal: '2026-06-02' }],
    ['PATCH', `${P}/${pk}/adendum/${ad1}`, { tanggal: '2026-06-02', version: v }], ['DELETE', `${P}/${pk}/adendum/${ad1}`],
    ['DELETE', `${P}/${pk}/kontrak`], ['DELETE', `${P}/${pk}/kontrak/dokumen`], ['DELETE', `${P}/${pk}/termin`]]
  const jk = await jejak()
  for (const [m, path, b] of mutasiK(a.id, a.version)) status(await anon.call(m, path, b ?? null, true), 401, `anonim ${m} ${path}`)
  for (const [ss, label] of [[sa, 'Superadmin'], [sLuar, 'grant unit lain'], [sTanpaUnit, 'grant tanpa keanggotaan unit'], [baca, 'baca saja']]) {
    for (const [m, path, b] of mutasiK(a.id, a.version)) status(await ss.call(m, path, b ?? null, true), 403, `${label} ${m} ${path}`)
    status(await butir(ss, a.id, 'kontrak'), 403, `${label} unggah PDF kontrak`)
  }
  for (const [m, path, b] of mutasiK(a.id, a.version)) status(await penuh.call(m, path, b ?? null, false), 403, `tanpa CSRF ${m} ${path}`)
  // IDOR: addendum paket A lewat paket lain → 404; PDF ke addendum paket A lewat paket lain → 404.
  status(await penuh.call('PATCH', `${P}/${lainK.id}/adendum/${ad1}`, { tanggal: '2026-06-02', version: lainKi.version }, true), 404, 'ubah addendum A lewat paket lain')
  status(await penuh.call('DELETE', `${P}/${lainK.id}/adendum/${ad1}`, null, true), 404, 'hapus addendum A lewat paket lain')
  status(await butir(penuh, lainK.id, 'adendum', { fields: { adendumId: ad1 } }), 404, 'PDF ke addendum A lewat paket lain')
  status(await butir(penuh, a.id, 'adendum'), 400, 'PDF addendum tanpa adendumId')
  status(await penuh.call('PUT', `${P}/${a.id}/termin`, { termin: [{ persen: 70 }, { persen: 40 }], version: a.version }, true), 400, 'termin > 100%')
  status(await penuh.call('PUT', `${P}/${a.id}/termin`, { termin: [{ persen: 50, jumlah: '1' }], version: a.version }, true), 400, 'kunci asing di termin')
  contains(await penuh.call('PUT', `${P}/${dini.id}/kontrak`, { nomor: '', tanggal: null, nilai: null, version: dini.version }, true), 'tahap_belum_dimulai', 'kontrak sebelum tahapnya')
  contains(await butir(penuh, dini.id, 'kontrak'), 'tahap_belum_dimulai', 'PDF kontrak sebelum tahapnya')
  contains(await penuh.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 2, version: a.version }, true), 'kontrak_belum_lengkap', 'Kontrak belum lengkap ditolak')
  equal(JSON.stringify(await jejak()), JSON.stringify(jk), 'penolakan Kontrak tanpa jejak')
  // Lengkapi lalu selesai; sesudahnya tidak boleh jadi tidak lengkap.
  status(await butir(penuh, a.id, 'kontrak'), 201, 'PDF kontrak')
  a = item(await penuh.call('GET', `${P}/${a.id}`))
  a = item(await penuh.call('PUT', `${P}/${a.id}/kontrak`, { nomor: 'K1', tanggal: '2026-05-01', nilai: '1000', version: a.version }, true))
  a = item(await penuh.call('PUT', `${P}/${a.id}/termin`, { termin: [{ persen: 100, tanggal: '2026-06-01' }], version: a.version }, true))
  equal(a.fisik, 60, 'Kontrak lengkap = 60%')
  a = item(await penuh.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 2, version: a.version }, true))
  equal(a.tahap, 3, 'Kontrak ditandai selesai')
  const jk2 = await jejak()
  contains(await penuh.call('PUT', `${P}/${a.id}/termin`, { termin: [{ persen: 40, tanggal: '2026-06-01' }], version: a.version }, true), 'kontrak_terkunci', 'termin < 100% setelah selesai')
  contains(await penuh.call('PUT', `${P}/${a.id}/kontrak`, { nomor: '', tanggal: null, nilai: '1000', version: a.version }, true), 'kontrak_terkunci', 'tanggal dikosongkan setelah selesai')
  for (const r of ['kontrak', 'kontrak/dokumen', 'termin']) contains(await penuh.call('DELETE', `${P}/${a.id}/${r}`, null, true), 'kontrak_terkunci', `hapus ${r} setelah selesai`)
  // Review D2: dokumen kontrak terakhir lewat rute hapus per dokumen (bagian G).
  const dkA = JSON.parse((await penuh.call('GET', `${P}/${a.id}`)).text).kontrak.daftarDokumen
  equal(dkA.length, 1, 'paket A punya satu dokumen kontrak')
  contains(await penuh.call('DELETE', `${P}/${a.id}/berkas/${dkA[0].id}`, null, true), 'kontrak_terkunci', 'hapus satu-satunya dokumen kontrak per dokumen setelah selesai')
  equal(JSON.stringify(await jejak()), JSON.stringify(jk2), 'penolakan terkunci tanpa jejak')

  // ---- 4d. Pelaksanaan (bagian E): guard 6 rute tanpa jejak, IDOR rapat/berkas antar-paket, tipe dari isi, kunci setelah selesai ----
  const pel = (s, id, fields, opsi = {}) => s.upload(`${P}/${id}/pelaksanaan/berkas`, { filename: opsi.filename ?? 'b.pdf', data: opsi.data ?? PDF,
    csrf: opsi.csrf ?? true, fields })
  a = item(await penuh.call('GET', `${P}/${a.id}`))
  equal(a.tahap, 3, 'paket A di tahap Pelaksanaan')
  contains(await penuh.call('POST', `${P}/${lainK.id}/rapat`, { jenis: 'kickoff', tanggal: '2026-07-01', uraian: '' }, true), 'tahap_belum_dimulai', 'rapat sebelum tahapnya')
  const rk = await penuh.call('POST', `${P}/${a.id}/rapat`, { jenis: 'kickoff', tanggal: '2026-07-01', uraian: '' }, true)
  status(rk, 201, 'kick off sah'); const rid1 = JSON.parse(rk.text).id
  const pp = await pel(penuh, a.id, { butir: 'paparan', rapatId: rid1 }); status(pp, 201, 'paparan sah'); const pid1 = JSON.parse(pp.text).id
  a = item(await penuh.call('GET', `${P}/${a.id}`))
  const mutasiE = (pk, v) => [
    ['POST', `${P}/${pk}/rapat`, { jenis: 'pengendalian', tanggal: '2026-07-02', uraian: '' }],
    ['PATCH', `${P}/${pk}/rapat/${rid1}`, { tanggal: '2026-07-03', uraian: 'x', version: v }], ['DELETE', `${P}/${pk}/rapat/${rid1}`],
    ['DELETE', `${P}/${pk}/pelaksanaan/berkas/${pid1}`], ['DELETE', `${P}/${pk}/pelaksanaan/bast/1`]]
  const je = await jejak()
  for (const [m, path, b] of mutasiE(a.id, a.version)) status(await anon.call(m, path, b ?? null, true), 401, `anonim ${m} ${path}`)
  status(await pel(anon, a.id, { butir: 'bast', terminKe: '1' }), 401, 'anonim unggah BAST')
  for (const [ss, label] of [[sa, 'Superadmin'], [sLuar, 'grant unit lain'], [sTanpaUnit, 'grant tanpa keanggotaan unit'], [baca, 'baca saja']]) {
    for (const [m, path, b] of mutasiE(a.id, a.version)) status(await ss.call(m, path, b ?? null, true), 403, `${label} ${m} ${path}`)
    status(await pel(ss, a.id, { butir: 'bast', terminKe: '1' }, { data: Buffer.alloc(11 * 1024 * 1024, 0x41) }), 403, `${label} unggah > 10 MB → 403 dahulu`)
  }
  for (const [m, path, b] of mutasiE(a.id, a.version)) status(await penuh.call(m, path, b ?? null, false), 403, `tanpa CSRF ${m} ${path}`)
  status(await pel(penuh, a.id, { butir: 'bast', terminKe: '1' }, { csrf: false }), 403, 'unggah BAST tanpa CSRF')
  // IDOR: rapat/berkas paket A lewat paket lain yang juga di tahap Pelaksanaan → 404.
  await env.pool.query('UPDATE sdl_sumda_pengadaan SET tahap=3 WHERE id=$1::uuid', [lainK.id])
  const lainE = item(await penuh.call('GET', `${P}/${lainK.id}`))
  const rLain = JSON.parse((await penuh.call('POST', `${P}/${lainK.id}/rapat`, { jenis: 'kickoff', tanggal: '2026-07-01', uraian: '' }, true)).text).id
  const je2 = await jejak()
  status(await penuh.call('PATCH', `${P}/${lainK.id}/rapat/${rid1}`, { tanggal: '2026-07-03', uraian: 'x', version: lainE.version + 1 }, true), 404, 'ubah rapat A lewat paket lain')
  status(await penuh.call('DELETE', `${P}/${lainK.id}/rapat/${rid1}`, null, true), 404, 'hapus rapat A lewat paket lain')
  status(await penuh.call('DELETE', `${P}/${lainK.id}/pelaksanaan/berkas/${pid1}`, null, true), 404, 'hapus paparan A lewat paket lain')
  status(await pel(penuh, lainK.id, { butir: 'paparan', rapatId: rid1 }), 404, 'unggah ke rapat A lewat paket lain')
  status(await pel(penuh, lainK.id, { butir: 'paparan', rapatId: rLain, gantiId: pid1 }), 404, 'ganti paparan A dari rapat paket lain')
  status(await pel(penuh, lainK.id, { butir: 'bast', terminKe: '2' }), 404, 'BAST termin yang tidak ada')
  contains(await pel(penuh, a.id, { butir: 'dokumentasi', rapatId: rid1 }, { filename: 'foto.png' }), 'invalid_file_type', 'isi PDF bernama .png')
  contains(await pel(penuh, a.id, { butir: 'dokumentasi', rapatId: rid1 }, { filename: 'x.html', data: Buffer.from('<html><script>alert(1)</script></html>') }), 'invalid_file_type', 'HTML ditolak')
  contains(await penuh.call('DELETE', `${P}/${a.id}/berkas/${pid1}`, null, true), 'status_tidak_sesuai', 'paparan tidak bisa dihapus lewat rute dokumen Pemilihan')
  equal(JSON.stringify(await jejak()), JSON.stringify(je2), 'penolakan Pelaksanaan (IDOR/tipe) tanpa jejak')
  equal(JSON.stringify({ ...je2, rp: je.rp, a: 0 }), JSON.stringify({ ...je, a: 0 }), 'penolakan guard Pelaksanaan tanpa jejak (selain rapat sah paket lain)')
  contains(await penuh.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 3, version: a.version }, true), 'pelaksanaan_belum_lengkap', 'Pelaksanaan belum lengkap ditolak')
  // Lengkapi lalu selesai; sesudahnya tidak boleh jadi tidak lengkap.
  status(await pel(penuh, a.id, { butir: 'dokumentasi', rapatId: rid1 }), 201, 'dokumentasi kick off')
  const rp = JSON.parse((await penuh.call('POST', `${P}/${a.id}/rapat`, { jenis: 'pengendalian', tanggal: '2026-07-05', uraian: '' }, true)).text).id
  status(await pel(penuh, a.id, { butir: 'paparan', rapatId: rp }), 201, 'paparan pengendalian')
  status(await pel(penuh, a.id, { butir: 'dokumentasi', rapatId: rp }), 201, 'dokumentasi pengendalian')
  status(await pel(penuh, a.id, { butir: 'bast', terminKe: '1' }), 201, 'BAST termin 1')
  a = item(await penuh.call('GET', `${P}/${a.id}`))
  equal(a.fisik, 80, 'Pelaksanaan lengkap = 80%')
  a = item(await penuh.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 3, version: a.version }, true))
  equal(a.tahap, 4, 'Pelaksanaan ditandai selesai')
  const je3 = await jejak()
  contains(await penuh.call('DELETE', `${P}/${a.id}/pelaksanaan/bast/1`, null, true), 'pelaksanaan_terkunci', 'hapus BAST setelah selesai')
  contains(await penuh.call('DELETE', `${P}/${a.id}/rapat/${rp}`, null, true), 'pelaksanaan_terkunci', 'hapus satu-satunya rapat pengendalian setelah selesai')
  contains(await penuh.call('DELETE', `${P}/${a.id}/pelaksanaan/berkas/${pid1}`, null, true), 'pelaksanaan_terkunci', 'hapus paparan kick off setelah selesai')
  equal(JSON.stringify(await jejak()), JSON.stringify(je3), 'penolakan Pelaksanaan terkunci tanpa jejak')

  // ---- 4e. Serah Terima (bagian F): BAST saja lalu selesai; guard rute unggah + tahap-selesai 4 tanpa jejak ----
  const st = (ss, id, opsi = {}) => ss.upload(`${P}/${id}/serah-terima/berkas`, { filename: opsi.filename ?? 'bast.pdf', data: opsi.data ?? PDF,
    csrf: opsi.csrf ?? true, fields: opsi.fields ?? {} })
  a = item(await penuh.call('GET', `${P}/${a.id}`))
  const je4 = await jejak()
  status(await st(anon, a.id), 401, 'anonim unggah BAST serah terima')
  for (const [ss, label] of [[sa, 'Superadmin'], [sLuar, 'grant unit lain'], [sTanpaUnit, 'grant tanpa keanggotaan unit'], [baca, 'baca saja']]) {
    status(await st(ss, a.id), 403, `${label} unggah BAST serah terima`)
    status(await st(ss, a.id, { data: Buffer.alloc(11 * 1024 * 1024, 0x41) }), 403, `${label} BAST serah terima > 10 MB → 403 dahulu`)
    status(await ss.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 4, version: a.version }, true), 403, `${label} tandai Serah Terima`)
  }
  status(await st(penuh, a.id, { csrf: false }), 403, 'unggah BAST serah terima tanpa CSRF')
  status(await penuh.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 4, version: a.version }, false), 403, 'tandai Serah Terima tanpa CSRF')
  contains(await st(penuh, lainK.id), 'tahap_belum_dimulai', 'BAST serah terima sebelum tahapnya')
  contains(await st(penuh, a.id, { fields: { terminKe: '1' } }), 'invalid_input', 'field asing pada BAST serah terima')
  contains(await st(penuh, a.id, { filename: 'x.html', data: Buffer.from('<html><script>alert(1)</script></html>') }), 'invalid_file_type', 'HTML ditolak')
  contains(await penuh.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 4, version: a.version }, true), 'serah_terima_belum_lengkap', 'Serah Terima tanpa BAST')
  equal(JSON.stringify(await jejak()), JSON.stringify(je4), 'penolakan Serah Terima tanpa jejak')
  status(await st(penuh, a.id), 201, 'BAST serah terima sah')
  a = item(await penuh.call('GET', `${P}/${a.id}`))
  equal(a.fisik, 90, 'BAST serah terima ada = 90%')
  a = item(await penuh.call('POST', `${P}/${a.id}/tahap-selesai`, { tahap: 4, version: a.version }, true))
  equal(`${a.status}/${a.fisik}`, 'Selesai/100', 'Serah Terima selesai menutup paket')

  // ---- 5. Kunci evidence kosong: fail-closed ----
  const tanpaKunci = await appLain(env, { evidenceKey: null })
  try {
    const b = await new Browser(tanpaKunci.base).bootstrap()
    await b.login('penuh_r5h51', 200)
    const r = await butir(b, a.id, 'spektek')
    status(r, 503, 'unggah tanpa kunci evidence'); contains(r, 'evidence_encryption_unavailable', 'kode enkripsi tidak tersedia')
    status(await b.call('GET', `${P}/${a.id}/berkas/${berkasA}`), 503, 'unduh tanpa kunci evidence (fail-closed)')
  } finally { await tanpaKunci.close() }

  // ---- 6. Pencabutan ----
  const sebelum = await jejak()
  await env.revokeGrants(users.penuh_r5h51.id, 'br_r5h51_penuh')
  status(await penuh.call('POST', `${P}/${a.id}/sph`, sphIsi(), true), 403, 'grant dicabut: SPH')
  status(await butir(penuh, a.id, 'spektek'), 403, 'grant dicabut: unggah')
  status(await penuh.call('GET', `${P}/${a.id}/berkas/${berkasA}`), 403, 'grant dicabut: unduh')
  equal(JSON.stringify(await jejak()), JSON.stringify(sebelum), 'grant dicabut: tanpa jejak')
}
