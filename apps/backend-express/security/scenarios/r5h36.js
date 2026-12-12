import { createServer } from 'node:http'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { contains, equal, status } from '../assert.js'
import { Browser } from '../browser.js'

/**
 * R5H36 — Subbagsumda Pengadaan barang/jasa (migrasi 076). EXPRESS SAJA: `x15_`, setelah x13.
 *
 * Yang dibuktikan: guard (anonim 401, Superadmin 403 termasuk workspace demo) · grant unit lain / tanpa keanggotaan unit
 * → capabilities kosong + 403 · matriks read/manage (manage saja cukup untuk membaca, K16) · 403 dijawab SEBELUM body
 * unggahan dibaca (berkas > 5 MB dari akun baca tetap 403, bukan 413) · CSRF/Origin JSON + multipart · bentuk strict
 * (field asing, __proto__, query asing) · IDOR dokumen antar-paket (unduh/hapus/unggah → 404) · serah terima hanya
 * dengan BAST ber-PDF · bukan PDF ditolak · CSV menetralkan formula · no-store · kunci evidence kosong fail-closed ·
 * pencabutan (grant kedaluwarsa, role nonaktif, must_change_password, grant dicabut).
 */
const P = '/api/v1/subbagsumda/pengadaan'
const raw = (s) => Buffer.from(s, 'utf8')
const PROTO_ASLI = new Set(Object.getOwnPropertyNames(Object.prototype))
const PDF = Buffer.from('%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
  '3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n', 'latin1')
const PALSU = '00000000-0000-4000-8000-000000000000'

async function appLain(env, configLain) {
  const server = createServer(createApp({
    pool: env.pool,
    config: { ...env.config, ...configLain },
    mailer: new Mailer({ host: '', port: 587, username: '', password: '', from: '' }),
  }))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) }
}

export async function verifyR5H36SumdaPengadaan({ env }) {
  const R = 'subbagsumda.pengadaan.read'
  const M = 'subbagsumda.pengadaan.manage'
  const roles = { br_r5h36_penuh: [R, M], br_r5h36_kelola: [M], br_r5h36_baca: [R] }
  for (const [role, perms] of Object.entries(roles)) { await env.createRole(role, role); await env.grantPermissions(role, perms) }
  // Batas CAPTCHA 60/menit per IP lintas skenario (pola x6/x7/x13).
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role] of [['penuh_r5h36', 'br_r5h36_penuh'], ['kelola_r5h36', 'br_r5h36_kelola'], ['baca_r5h36', 'br_r5h36_baca']]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagsumda')
    await env.grant(users[name].id, role, 'subbagsumda', 'unit', { reason: 'Isolated R5H36 grant only' })
  }
  const luar = await env.createUser('luar_r5h36')
  await env.attachUnit(luar.id, 'subbagren')
  await env.grant(luar.id, 'br_r5h36_penuh', 'subbagren', 'unit', { reason: 'Isolated R5H36 grant only' })
  // Grant berskop subbagsumda tetapi bukan anggota unit itu.
  const tanpaUnit = await env.createUser('tanpaunit_r5h36')
  await env.attachUnit(tanpaUnit.id, 'subbagren')
  await env.grant(tanpaUnit.id, 'br_r5h36_penuh', 'subbagsumda', 'unit', { reason: 'Isolated R5H36 grant only' })

  const anon = await env.newBrowser()
  const [penuh, kelola, baca, sLuar, sTanpaUnit] = await Promise.all(
    ['penuh_r5h36', 'kelola_r5h36', 'baca_r5h36', 'luar_r5h36', 'tanpaunit_r5h36'].map((u) => env.newSession(u)))
  const sa = await env.loginSuperadmin()
  const json = (r) => JSON.parse(r.text)
  const item = (r) => { const j = JSON.parse(r.text); if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 160)}`); return j.item }
  const isi = (extra = {}) => ({ nama: 'Paket Uji Keamanan', referensiRen: 'REN-SEC-001', jenis: 'Barang', nilai: '1000000', penanggungJawab: 'Staf ADA',
    penyedia: '', tanggalMulai: '2026-01-05', targetSelesai: '2027-12-31', catatan: '', ...extra })
  const dok = (extra = {}) => ({ nama: 'Berita Acara Serah Terima', nomor: 'BAST-SEC-1', jenis: 'SERAH_TERIMA', tanggal: '2026-02-01', ...extra })

  // ---- 1. Guard ----
  for (const path of [`${P}/capabilities`, `${P}/ringkasan`, P, `${P}/dokumen`, `${P}/ekspor.csv`, `${P}/${PALSU}`]) status(await anon.call('GET', path), 401, `anonim GET ${path}`)
  status(await anon.call('POST', P, isi(), true), 401, 'anonim POST paket')
  for (const [m, path, b] of [['GET', P], ['GET', `${P}/ringkasan`], ['GET', `${P}/ekspor.csv`], ['POST', P, isi()],
    ['POST', `${P}/${PALSU}/progres`, { status: 'Berjalan', catatan: '', version: 1 }]]) {
    status(await sa.call(m, path, b ?? null, m !== 'GET'), 403, `Superadmin ${m} ${path}`)
  }
  const demo = await appLain(env, { demoSuperadminWorkspace: true })
  try {
    const b = await new Browser(demo.base).bootstrap()
    const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
    status(await b.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true), 200, 'login Superadmin di app demo')
    status(await b.call('GET', P), 403, 'Superadmin demo GET pengadaan')
    status(await b.call('POST', P, isi(), true), 403, 'Superadmin demo POST pengadaan')
    contains(await b.call('GET', `${P}/capabilities`), '"canRead":false,"canManage":false,"canExport":false', 'Superadmin demo capabilities kosong')
  } finally { await demo.close() }
  for (const [s, label] of [[sLuar, 'grant unit lain'], [sTanpaUnit, 'grant tanpa keanggotaan unit']]) {
    contains(await s.call('GET', `${P}/capabilities`), '"canRead":false,"canManage":false,"canExport":false', `${label}: capabilities kosong`)
    status(await s.call('GET', P), 403, `${label}: GET daftar`)
    status(await s.call('GET', `${P}/ekspor.csv`), 403, `${label}: ekspor`)
    status(await s.call('POST', P, isi(), true), 403, `${label}: registrasi`)
  }

  // ---- 2. Matriks ----
  let a = item(await penuh.call('POST', P, isi({ nama: '=HYPERLINK("http://contoh.invalid")' }), true))
  const b2 = item(await penuh.call('POST', P, isi({ nama: 'Paket Uji Kedua' }), true))
  status(await baca.call('POST', P, isi(), true), 403, 'baca saja registrasi')
  status(await baca.call('PATCH', `${P}/${a.id}`, { ...isi(), version: a.version }, true), 403, 'baca saja ubah')
  status(await baca.call('POST', `${P}/${a.id}/progres`, { status: 'Berjalan', catatan: '', version: a.version }, true), 403, 'baca saja progres')
  status(await baca.call('POST', `${P}/${a.id}/serah-terima`, { tanggal: '2026-02-01', catatan: 'Hasil', version: a.version }, true), 403, 'baca saja serah terima')
  status(await baca.call('POST', `${P}/${a.id}/dokumen`, dok(), true), 403, 'baca saja catat dokumen')
  status(await baca.call('GET', `${P}/${a.id}`), 200, 'baca saja detail')
  status(await baca.call('GET', `${P}/ekspor.csv`), 200, 'baca saja ekspor')
  contains(await baca.call('GET', `${P}/capabilities`), '"canRead":true,"canManage":false,"canExport":true', 'capabilities baca')
  status(await kelola.call('GET', P), 200, 'kelola saja boleh membaca (K16)')
  contains(await kelola.call('GET', `${P}/capabilities`), '"canRead":true,"canManage":true', 'capabilities kelola')

  // ---- 3. Dokumen, unggah, IDOR ----
  const d1 = item(await kelola.call('POST', `${P}/${a.id}/dokumen`, dok(), true))
  const dLain = item(await kelola.call('POST', `${P}/${b2.id}/dokumen`, dok({ nama: 'Dokumen paket lain', jenis: 'KONTRAK' }), true))
  // Hak diperiksa sebelum body dibaca: berkas di atas batas dari akun baca → 403, bukan 413.
  status(await baca.upload(`${P}/${a.id}/dokumen/${d1.id}/berkas`, { filename: 'besar.pdf', data: Buffer.alloc(6 * 1024 * 1024, 0x41) }), 403, 'baca saja unggah > 5 MB → 403 dahulu')
  status(await kelola.upload(`${P}/${a.id}/dokumen/${d1.id}/berkas`, { filename: 'a.pdf', data: PDF, csrf: false }), 403, 'unggah tanpa CSRF')
  status(await kelola.upload(`${P}/${a.id}/dokumen/${d1.id}/berkas`, { filename: 'a.pdf', data: raw('bukan pdf sama sekali') }), 400, 'bukan PDF ditolak')
  status(await kelola.upload(`${P}/${a.id}/dokumen/${d1.id}/berkas`, { filename: 'a.pdf', data: Buffer.alloc(6 * 1024 * 1024, 0x41) }), 413, 'kelola unggah > 5 MB → 413')
  status(await kelola.upload(`${P}/${a.id}/dokumen/${dLain.id}/berkas`, { filename: 'x.pdf', data: PDF }), 404, 'unggah ke dokumen paket lain')
  status(await kelola.upload(`${P}/${a.id}/dokumen/${d1.id}/berkas`, { filename: 'bast.pdf', data: PDF }), 201, 'unggah BAST sah')
  status(await kelola.upload(`${P}/${a.id}/dokumen/${d1.id}/berkas`, { filename: 'bast2.pdf', data: PDF }), 409, 'satu berkas per dokumen')
  status(await baca.call('GET', `${P}/${a.id}/dokumen/${d1.id}/berkas`), 200, 'baca saja unduh')
  status(await baca.call('GET', `${P}/${b2.id}/dokumen/${d1.id}/berkas`), 404, 'unduh dokumen lewat paket lain (IDOR)')
  status(await kelola.call('DELETE', `${P}/${b2.id}/dokumen/${d1.id}`, null, true), 404, 'hapus dokumen lewat paket lain (IDOR)')
  status(await baca.call('DELETE', `${P}/${b2.id}/dokumen/${dLain.id}`, null, true), 403, 'baca saja hapus dokumen')
  status(await sLuar.call('GET', `${P}/${a.id}/dokumen/${d1.id}/berkas`), 403, 'grant unit lain unduh')
  status(await sa.call('GET', `${P}/${a.id}/dokumen/${d1.id}/berkas`), 403, 'Superadmin unduh')

  // ---- 4. Serah terima hanya dengan BAST ber-PDF ----
  let bb = item(await kelola.call('GET', `${P}/${b2.id}`))
  // R5H51: tahap Serah Terima disiapkan langsung di DB (alur tahap-selesai dibuktikan di x30).
  await env.pool.query("UPDATE sdl_sumda_pengadaan SET tahap=4,fisik=80,status='Berjalan',version=version+1 WHERE id=$1::uuid", [b2.id])
  bb = item(await kelola.call('POST', `${P}/${b2.id}/progres`, { status: 'Berjalan', catatan: '', version: bb.version + 1 }, true))
  const up = await kelola.upload(`${P}/${b2.id}/dokumen/${dLain.id}/berkas`, { filename: 'kontrak.pdf', data: PDF })
  status(up, 201, 'unggah kontrak')
  bb = item(await kelola.call('GET', `${P}/${b2.id}`))
  contains(await kelola.call('POST', `${P}/${b2.id}/serah-terima`, { tanggal: '2026-02-01', catatan: 'Hasil diterima', version: bb.version }, true), 'bast_wajib', 'PDF bukan BAST tidak cukup')
  status(await kelola.call('POST', `${P}/${b2.id}/progres`, { status: 'Selesai', catatan: '', version: bb.version }, true), 400, 'Selesai lewat progres ditolak')
  status(await kelola.call('POST', `${P}/${b2.id}/progres`, { tahap: 4, fisik: 100, status: 'Berjalan', catatan: '', version: bb.version }, true), 400, 'R5H51: tahap/fisik lewat progres ditolak')
  a = item(await kelola.call('GET', `${P}/${a.id}`))
  contains(await kelola.call('POST', `${P}/${a.id}/serah-terima`, { tanggal: '2026-02-01', catatan: 'Hasil diterima', version: a.version }, true), 'tahap_belum_selesai', 'R5H51: tahap Serah Terima belum aktif ditolak')

  // ---- 5. CSRF / Origin / bentuk ----
  status(await penuh.call('POST', P, isi(), false), 403, 'registrasi tanpa CSRF')
  status(await penuh.call('POST', P, isi(), true, { origin: 'https://evil.example' }), 403, 'registrasi Origin asing')
  status(await penuh.call('DELETE', `${P}/${b2.id}/dokumen/${dLain.id}`, null, false), 403, 'hapus dokumen tanpa CSRF')
  status(await penuh.call('POST', P, { ...isi(), x: 1 }, true), 400, 'field asing')
  status(await penuh.call('POST', P, raw('{"__proto__":{"polluted":1},"nama":"Paket"}'), true), 400, 'kunci __proto__')
  status(await penuh.call('POST', P, isi({ nilai: 1.5 }), true), 400, 'nilai pecahan')
  status(await penuh.call('POST', P, isi({ referensiRen: 'X' }), true), 400, 'referensi REN 1 karakter (R5H51: kosong boleh)')
  status(await penuh.call('POST', P, isi({ catatan: 'x'.repeat(33000) }), true), 400, 'body JSON > 32 KB')
  for (const qs of ['size=7', 'page=0', 'status=Aktif', 'tahap=9', 'bulan=2026-13', 'perhatian=true', 'x=1', 'q=a&q=b']) status(await penuh.call('GET', `${P}?${qs}`), 400, `query daftar ${qs}`)
  status(await penuh.call('GET', `${P}/ringkasan?x=1`), 400, 'query ringkasan')
  equal(Object.getOwnPropertyNames(Object.prototype).filter((x) => !PROTO_ASLI.has(x)).join(','), '', 'prototipe Object tidak tercemar')
  for (const path of [P, `${P}/${a.id}`, `${P}/ringkasan`, `${P}/ekspor.csv`]) equal((await baca.call('GET', path)).headers.get('cache-control'), 'no-store', `no-store ${path}`)
  contains(await baca.call('GET', `${P}/ekspor.csv`), `"'=HYPERLINK(""http://contoh.invalid"")"`, 'ekspor CSV menetralkan formula')
  equal(/storage_key|"body"|sha256/.test((await baca.call('GET', `${P}/${a.id}`)).text), false, 'detail tanpa kunci objek/isi berkas')

  // ---- 6. Kunci evidence kosong: fail-closed ----
  const tanpaKunci = await appLain(env, { evidenceKey: null })
  try {
    const b = await new Browser(tanpaKunci.base).bootstrap()
    await b.login('kelola_r5h36', 200)
    const d2 = item(await b.call('POST', `${P}/${b2.id}/dokumen`, dok({ nama: 'Dokumen tanpa kunci' }), true))
    const r = await b.upload(`${P}/${b2.id}/dokumen/${d2.id}/berkas`, { filename: 'c.pdf', data: PDF })
    status(r, 503, 'unggah tanpa kunci evidence'); contains(r, 'evidence_encryption_unavailable', 'kode enkripsi tidak tersedia')
    status(await b.call('GET', `${P}/${a.id}/dokumen/${d1.id}/berkas`), 503, 'unduh tanpa kunci evidence (fail-closed)')
  } finally { await tanpaKunci.close() }

  // ---- 7. Pencabutan ----
  const id = users.penuh_r5h36.id
  await env.pool.query("UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1", [id])
  try { status(await penuh.call('GET', P), 403, 'grant kedaluwarsa') } finally { await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [id]) }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='br_r5h36_penuh'")
  try { status(await penuh.call('GET', P), 403, 'role nonaktif') } finally { await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='br_r5h36_penuh'") }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [id])
  try { status(await penuh.call('GET', P), 403, 'must_change_password') } finally { await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [id]) }
  status(await penuh.call('GET', P), 200, 'akun pulih')
  await env.revokeGrants(id, 'br_r5h36_penuh')
  status(await penuh.call('GET', P), 403, 'grant dicabut')
  status(await penuh.upload(`${P}/${a.id}/dokumen/${d1.id}/berkas`, { filename: 'z.pdf', data: PDF }), 403, 'grant dicabut: unggah')
}
