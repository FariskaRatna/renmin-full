import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { deflateSync } from 'node:zlib'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { createS3Client } from '../../src/storage/s3.js'
import { sapuSekali } from '../../src/storage/pembersih.js'
import { contains, equal, status, truthy } from '../assert.js'
import { Browser } from '../browser.js'
import { appS3, buatBucket, s3Cfg, sesiDi } from './r6c.js'
import { zip } from '../xlsx-uji.js'

/**
 * R5H41 — Subbagbinfung Dokumen Hukum (migrasi 084). EXPRESS SAJA: `x20_`, sesudah x19.
 *
 * DB uji tidak punya role br_*, jadi role diuji dibuat di sini. Yang dibuktikan: guard (anonim 401, Superadmin 403
 * termasuk workspace demo) · grant unit lain / tanpa keanggotaan unit → capabilities kosong + 403 di SEMUA endpoint ·
 * matriks read/manage · 403 dijawab SEBELUM body unggahan dibaca, 409 batas sebelum 413 · CSRF/Origin JSON + multipart
 * · bentuk strict (field asing JSON dan multipart, __proto__, query asing) · IDOR lampiran/versi lintas dokumen → 404 ·
 * berkas berbahaya (polyglot, bom ObjStm, Office bermakro/OLE/tautan eksternal/template jarak jauh, JPG) ditolak tanpa
 * jejak · nama berkas berbahaya · dokumen dihapus mengunci semua jalur mutasi tanpa jejak · kunci evidence kosong
 * fail-closed · mode s3: kunci objek bf-dh, tanpa kebocoran, tanpa GET objek untuk yang tak berhak, versi berkas yang
 * dihapus selamat dari pembersih objek yatim · pencabutan grant/role/password.
 *
 * R5H43 — Perpol memakai cetakan yang sama (peraturan.js), jadi seluruh skenario di atas dijalankan ulang untuk Perpol
 * sebagai `x22_` (ujiPeraturan), ditambah PEMISAHAN HAK: permission Dokumen Hukum tidak membuka Perpol dan sebaliknya,
 * dan id dokumen satu menu tidak terbaca lewat jalur menu lain (tabel terpisah).
 */
const raw = (s) => Buffer.from(s, 'utf8')
const PROTO_ASLI = new Set(Object.getOwnPropertyNames(Object.prototype))
const pdf = (tag) => Buffer.from('%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
  `3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\n% ${tag}\ntrailer <</Root 1 0 R>>\n%%EOF\n`, 'latin1')
const PALSU = '00000000-0000-4000-8000-000000000000'
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)])
const CT = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'
const office = (inti, ...lain) => zip([{ name: '[Content_Types].xml', text: CT }, { name: inti, text: '<x/>' }, ...lain.map((name) => ({ name, text: 'x' }))])
const DOCX = office('word/document.xml')
const paket = (ct, inti, ...entri) => zip([{ name: '[Content_Types].xml', text: ct }, { name: inti, text: '<x/>' }, ...entri])
const rels = (...r) => ({ name: 'word/_rels/document.xml.rels', text: `<Relationships>${r.join('')}</Relationships>` })
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
/** PDF kecil yang ObjStm-nya mengembang ke 80 MB saat dimuat pdf-lib (review R5H38 K15–K20 S1). */
function pdfBom() {
  const isi = deflateSync(Buffer.alloc(80 << 20, 0x20), { level: 9 })
  return Buffer.concat([Buffer.from('%PDF-1.5\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
    `3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 10 10]>> endobj\n4 0 obj <</Type/ObjStm/N 1/First 4/Filter/FlateDecode/Length ${isi.length}>> stream\n`, 'latin1'),
  isi, Buffer.from('\nendstream endobj\ntrailer <</Size 5/Root 1 0 R>>\n%%EOF\n', 'latin1')])
}
/** PDF yang sekaligus ZIP (polyglot): awalan %PDF tanpa struktur halaman, ekor arsip ZIP berisi HTML. */
const polyglot = () => Buffer.concat([raw('%PDF-1.4\n%%EOF\n'), zip([{ name: 'index.html', text: '<script>alert(1)</script>' }])])

async function appLain(env, configLain) {
  const server = createServer(createApp({
    pool: env.pool,
    config: { ...env.config, ...configLain },
    mailer: new Mailer({ host: '', port: 587, username: '', password: '', from: '' }),
  }))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) }
}

async function hitung(env, { T, kunci }) {
  const out = {}
  for (const t of [T, `${T}_lampiran`, `${T}_lampiran_versi`, `${T}_riwayat`]) out[t] = (await env.pool.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n
  out.audit = (await env.pool.query('SELECT count(*)::int AS n FROM sdl_audit_events WHERE subject_type=$1', [`subbagbinfung.${kunci}`])).rows[0].n
  out.dok = (await env.pool.query(`SELECT coalesce(sum(version),0)::int AS n FROM ${T}`)).rows[0].n
  return JSON.stringify(out)
}

async function ujiPeraturan(env, menu) {
  const { kode, P, T, kunci, prefix } = menu
  const suf = kode.toLowerCase()
  const R = `subbagbinfung.${kunci}.read`
  const M = `subbagbinfung.${kunci}.manage`
  const roles = { [`br_${suf}_kelola`]: [M], [`br_${suf}_baca`]: [R], [`br_${suf}_penuh`]: [R, M] }
  for (const [role, perms] of Object.entries(roles)) { await env.createRole(role, role); await env.grantPermissions(role, perms) }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role] of [[`kelola_${suf}`, `br_${suf}_kelola`], [`baca_${suf}`, `br_${suf}_baca`]]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagbinfung')
    await env.grant(users[name].id, role, 'subbagbinfung', 'unit', { reason: `Isolated ${kode} grant only` })
  }
  // Pemegang semua permission, tetapi grant-nya di unit lain.
  const luar = await env.createUser(`luar_${suf}`)
  await env.attachUnit(luar.id, 'subbagsumda')
  await env.grant(luar.id, `br_${suf}_penuh`, 'subbagsumda', 'unit', { reason: `Isolated ${kode} grant only` })
  // Grant berskop subbagbinfung tetapi bukan anggota unit itu.
  const tanpaUnit = await env.createUser(`tanpaunit_${suf}`)
  await env.attachUnit(tanpaUnit.id, 'subbagsumda')
  await env.grant(tanpaUnit.id, `br_${suf}_penuh`, 'subbagbinfung', 'unit', { reason: `Isolated ${kode} grant only` })
  // Anggota Binfung pemegang permission Perkasatfung saja (permission modul lain tidak memberi hak di sini).
  const lain = await env.createUser(`lain_${suf}`)
  await env.createRole(`br_${suf}_perkasatfung`, `br_${suf}_perkasatfung`)
  await env.grantPermissions(`br_${suf}_perkasatfung`, ['subbagbinfung.perkasatfung.read', 'subbagbinfung.perkasatfung.manage'])
  await env.attachUnit(lain.id, 'subbagbinfung')
  await env.grant(lain.id, `br_${suf}_perkasatfung`, 'subbagbinfung', 'unit', { reason: `Isolated ${kode} grant only` })

  const anon = await env.newBrowser()
  const [kelola, baca, sLuar, sTanpaUnit, sLain] = await Promise.all(
    [`kelola_${suf}`, `baca_${suf}`, `luar_${suf}`, `tanpaunit_${suf}`, `lain_${suf}`].map((u) => env.newSession(u)))
  const sa = await env.loginSuperadmin()
  const json = (r) => { try { return JSON.parse(r.text) } catch { throw new Error(`bukan JSON: HTTP ${r.status} ${r.text.slice(0, 160)}`) } }
  const item = (r) => { const j = json(r); if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 160)}`); return j.item }
  const dok = (id) => kelola.call('GET', `${P}/${id}?dihapus=1`).then(json)
  const kosong = '"canRead":false,"canManage":false'

  // Dokumen dan berkas nyata dulu, agar penolakan di bawah menguji id yang ADA (bukan sekadar 404).
  const a0 = item(await kelola.call('POST', P, { judul: 'Undang-Undang Nomor 2 Tahun 2002', tentang: 'Kepolisian Negara Republik Indonesia', materiPokok: 'Pasal 13\nPasal 14' }, true))
  const lA = json(await kelola.upload(`${P}/${a0.id}/lampiran`, { filename: 'UU 2 2002.pdf', data: pdf('a-v1'), fields: { catatan: 'Salinan' } }))
  equal(lA.versi, 1, 'berkas baru = versi 1')

  /** 12 endpoint, dengan id nyata. */
  const semua = (id, lampId) => [
    ['GET', `${P}`], ['POST', P, { judul: 'Peraturan luar', tentang: 'Uji' }], ['GET', `${P}/${id}`], ['GET', `${P}/${id}/riwayat`],
    ['PATCH', `${P}/${id}`, { judul: 'Bajak judul', version: 1 }], ['POST', `${P}/${id}/hapus`, { version: 1 }],
    ['UPLOAD', `${P}/${id}/lampiran`], ['UPLOAD', `${P}/${id}/lampiran/${lampId}/versi`],
    ['GET', `${P}/${id}/lampiran/${lampId}/versi`], ['GET', `${P}/${id}/lampiran/${lampId}/versi/1/berkas`],
    ['POST', `${P}/${id}/lampiran/${lampId}/hapus`, {}],
  ]
  const jalankan = (s, [m, path, b]) => (m === 'UPLOAD' ? s.upload(path, { filename: 'x.pdf', data: pdf('x') }) : s.call(m, path, b ?? null, m !== 'GET'))

  // ---- 1. Guard ----
  const sebelumGuard = await hitung(env, menu)
  for (const path of [`${P}/capabilities`, P, `${P}/${a0.id}`, `${P}/${a0.id}/riwayat`, `${P}/${a0.id}/lampiran/${lA.id}/versi/1/berkas`]) {
    status(await anon.call('GET', path), 401, `anonim GET ${path.slice(P.length) || '/'}`)
  }
  status(await anon.call('POST', P, { judul: 'Uji anonim', tentang: 'Uji' }, true), 401, 'anonim POST')
  for (const e of semua(a0.id, lA.id)) status(await jalankan(sa, e), 403, `Superadmin ${e[0]} ${e[1].slice(P.length) || '/'}`)
  const demo = await appLain(env, { demoSuperadminWorkspace: true })
  try {
    const b = await new Browser(demo.base).bootstrap()
    const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
    status(await b.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true), 200, 'login Superadmin di app demo')
    status(await b.call('GET', P), 403, 'Superadmin demo GET')
    status(await b.call('POST', P, { judul: 'Peraturan demo', tentang: 'Uji' }, true), 403, 'Superadmin demo POST')
    contains(await b.call('GET', `${P}/capabilities`), kosong, 'Superadmin demo capabilities kosong')
  } finally { await demo.close() }
  for (const [s, label] of [[sLuar, 'grant unit lain'], [sTanpaUnit, 'grant tanpa keanggotaan unit'], [sLain, 'permission Perkasatfung saja']]) {
    contains(await s.call('GET', `${P}/capabilities`), kosong, `${label}: capabilities kosong`)
    for (const e of semua(a0.id, lA.id)) status(await jalankan(s, e), 403, `${label}: ${e[0]} ${e[1].slice(P.length) || '/'}`)
  }
  equal(await hitung(env, menu), sebelumGuard, 'penolakan guard tanpa jejak')

  // ---- 2. Matriks read/manage ----
  contains(await baca.call('GET', `${P}/capabilities`), '"canRead":true,"canManage":false', 'capabilities baca')
  contains(await kelola.call('GET', `${P}/capabilities`), '"canRead":true,"canManage":true', 'capabilities kelola (manage memberi baca)')
  for (const e of semua(a0.id, lA.id)) {
    const r = await jalankan(baca, e)
    status(r, e[0] === 'GET' ? 200 : 403, `baca saja ${e[0]} ${e[1].slice(P.length) || '/'}`)
  }
  status(await kelola.call('GET', P), 200, 'kelola saja boleh membaca')
  status(await kelola.call('GET', `${P}/${a0.id}/lampiran/${lA.id}/versi/1/berkas`), 200, 'kelola saja boleh mengunduh')
  status(await baca.upload(`${P}/${a0.id}/lampiran`, { filename: 'besar.pdf', data: Buffer.alloc(11 << 20, 0x41) }), 403, 'baca saja unggah > 10 MB → 403 dahulu')

  // ---- 3. Berkas: tipe, nama, batas, IDOR ----
  const bDok = item(await kelola.call('POST', P, { judul: 'Peraturan Kepolisian Nomor 7 Tahun 2023', tentang: 'Uji keamanan B' }, true))
  const lB = json(await kelola.upload(`${P}/${bDok.id}/lampiran`, { filename: 'b.pdf', data: pdf('b') }))
  const LA = `${P}/${a0.id}/lampiran`
  status(await kelola.upload(LA, { filename: 'a.pdf', data: pdf('a'), csrf: false }), 403, 'unggah tanpa CSRF')
  status(await kelola.upload(LA, { filename: 'a.pdf', data: Buffer.alloc(11 << 20, 0x41) }), 413, 'kelola unggah > 10 MB → 413')
  const sebelumTipe = await hitung(env, menu)
  for (const [label, o] of [
    ['bukan PDF', { filename: 'a.pdf', data: raw('bukan pdf sama sekali') }],
    ['PDF tanpa halaman', { filename: 'a.pdf', data: raw('%PDF-1.4\n<script>alert(1)</script>\n%%EOF\n') }],
    ['polyglot PDF/ZIP', { filename: 'a.pdf', data: polyglot() }],
    ['PDF bom ObjStm', { filename: 'bom.pdf', data: pdfBom() }],
    ['JPG', { filename: 'foto.jpg', data: JPG }],
    ['JPG bernama .pdf', { filename: 'foto.pdf', data: JPG }],
    ['DOCX bermakro', { filename: 'm.docx', data: office('word/document.xml', 'word/vbaProject.bin') }],
    ['DOCX VBA berganti nama', { filename: 'm.docx', data: office('word/document.xml', 'word/x.bin') }],
    ['DOCX Content_Types macroEnabled', { filename: 'm.docx', data: paket('<Types><Override ContentType="application/vnd.ms-word.document.macroEnabled.main+xml"/></Types>', 'word/document.xml') }],
    ['DOCX objek OLE', { filename: 'm.docx', data: office('word/document.xml', 'word/embeddings/oleObject1.bin') }],
    ['DOCX template jarak jauh', { filename: 'm.docx', data: paket(CT, 'word/document.xml', { name: 'word/_rels/settings.xml.rels', text: `<Relationships><Relationship Id="r1" Type="${REL}/attachedTemplate" Target="http://x/t.dotm" TargetMode="External"/></Relationships>` }) }],
    ['DOCX gambar tertaut eksternal', { filename: 'm.docx', data: paket(CT, 'word/document.xml', rels(`<Relationship Id="r1" Type="${REL}/image" Target="file:///x/a.png" TargetMode="External"/>`)) }],
    ['PDF bernama .docx', { filename: 'm.docx', data: pdf('x') }],
    ['XLSX', { filename: 'm.xlsx', data: office('xl/workbook.xml') }],
    ['PPTX', { filename: 'm.pptx', data: office('ppt/presentation.xml') }],
    ['ZIP biasa bernama .docx', { filename: 'm.docx', data: zip([{ name: 'a.txt', text: 'x' }]) }],
    ['ekstensi .docm', { filename: 'm.docm', data: DOCX }],
    ['ekstensi .html', { filename: 'a.html', data: raw('<script>alert(1)</script>') }],
  ]) { const r = await kelola.upload(LA, o); status(r, 400, `tipe: ${label}`); contains(r, 'invalid_file_type', `tipe: ${label} kode`) }
  for (const nama of ['a".pdf', 'a\u202Efdp.exe.pdf', 'a.pdf.exe', 'a\r\nX-Evil: 1.pdf', '<img src=x>.pdf']) {
    status(await kelola.upload(LA, { filename: nama, data: pdf('n') }), 400, `nama berkas berbahaya ${JSON.stringify(nama)}`)
  }
  status(await kelola.upload(LA, { filename: 'a.pdf', data: pdf('a'), fields: { asing: 'x' } }), 400, 'field multipart asing')
  status(await kelola.upload(LA, { filename: 'a.pdf', data: pdf('a'), fields: { jenis: 'notulen' } }), 400, 'field jenis (milik Perkasatfung) ditolak')
  equal(await hitung(env, menu), sebelumTipe, 'penolakan tipe/nama tanpa jejak')
  // Path di nama berkas dibuang pengurai multipart (busboy preservePath=false).
  const jalur = json(await kelola.upload(LA, { filename: '../../etc/a.pdf', data: pdf('jalur') }))
  equal((await env.pool.query(`SELECT filename FROM ${T}_lampiran_versi WHERE lampiran_id=$1`, [jalur.id])).rows[0].filename, 'a.pdf', 'path di nama berkas dibuang')
  equal(json(await kelola.upload(LA, { filename: 'Naskah.docx', data: paket(CT, 'word/document.xml',
    rels(`<Relationship Id="r1" Type="${REL}/hyperlink" Target="https://polri.go.id" TargetMode="External"/>`)) })).tipe, 'docx', 'DOCX dengan hyperlink diterima')
  status(await kelola.upload(`${LA}/${lA.id}/versi`, { filename: 'UU 2 2002.pdf', data: pdf('a-v2'), fields: { catatan: 'Revisi' } }), 201, 'ganti berkas → v2')
  truthy((await baca.call('GET', `${LA}/${lA.id}/versi/1/berkas`)).body.equals(pdf('a-v1')), 'v1 tetap byte-identik')
  truthy((await baca.call('GET', `${LA}/${lA.id}/versi/terbaru/berkas`)).body.equals(pdf('a-v2')), 'terbaru = v2')
  // Batas: 30 berkas total (termasuk dihapus) dan 20 versi, diputus sebelum body (11 MB → 409, bukan 413).
  const cDok = item(await kelola.call('POST', P, { judul: 'Dokumen batas', tentang: 'Uji batas' }, true))
  await env.pool.query(`INSERT INTO ${T}_lampiran(dokumen_id,created_by,dihapus_at,dihapus_by)
    SELECT $1::uuid,$2::uuid,now(),$2::uuid FROM generate_series(1,30)`, [cDok.id, users[`kelola_${suf}`].id])
  contains(await kelola.upload(`${P}/${cDok.id}/lampiran`, { filename: 'c.pdf', data: Buffer.alloc(11 << 20, 0x41) }), 'batas_lampiran', 'batas total sebelum body dibaca')
  await env.pool.query(`INSERT INTO ${T}_lampiran_versi(lampiran_id,versi,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
    SELECT lampiran_id,g,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by FROM ${T}_lampiran_versi, generate_series(2,20) g
     WHERE lampiran_id=$1::uuid AND versi=1`, [lB.id])
  contains(await kelola.upload(`${P}/${bDok.id}/lampiran/${lB.id}/versi`, { filename: 'b.pdf', data: Buffer.alloc(11 << 20, 0x41) }), 'batas_versi', 'batas versi sebelum body dibaca')
  for (const path of [
    `${P}/${bDok.id}/lampiran/${lA.id}/versi/1/berkas`, `${P}/${a0.id}/lampiran/${lB.id}/versi/1/berkas`,
    `${P}/${bDok.id}/lampiran/${lA.id}/versi`, `${P}/${bDok.id}/lampiran/${lA.id}/versi/terbaru/berkas`,
    `${LA}/${lA.id}/versi/0/berkas`, `${LA}/${lA.id}/versi/21/berkas`, `${LA}/${lA.id}/versi/1e0/berkas`, `${LA}/${lA.id}/versi/01/berkas`,
    `${P}/${PALSU}`, `${P}/${PALSU}/lampiran/${lA.id}/versi`, `${P}/bukan-uuid`,
  ]) status(await baca.call('GET', path), 404, `IDOR/versi tak sah ${path.slice(P.length)}`)
  const sebelumIdor = await hitung(env, menu)
  status(await kelola.upload(`${P}/${bDok.id}/lampiran/${lA.id}/versi`, { filename: 'x.pdf', data: pdf('x') }), 404, 'versi ke berkas dokumen lain (IDOR)')
  status(await kelola.call('POST', `${P}/${bDok.id}/lampiran/${lA.id}/hapus`, {}, true), 404, 'hapus berkas lewat dokumen lain (IDOR)')
  equal(await hitung(env, menu), sebelumIdor, 'IDOR tanpa jejak')
  const unduh = await baca.call('GET', `${LA}/${lA.id}/versi/1/berkas`)
  equal(unduh.headers.get('content-type'), 'application/octet-stream', 'unduhan octet-stream')
  equal(unduh.headers.get('content-security-policy'), 'sandbox', 'unduhan CSP sandbox')
  equal(unduh.headers.get('x-content-type-options'), 'nosniff', 'unduhan nosniff')
  truthy(/^attachment/.test(unduh.headers.get('content-disposition') ?? ''), 'unduhan attachment')
  truthy(!/[\r\n]/.test(unduh.headers.get('content-disposition') ?? ''), 'Content-Disposition tanpa CRLF')

  // ---- 4. Dokumen dihapus mengunci semua jalur, tanpa jejak ----
  let dB = (await dok(bDok.id)).item
  status(await kelola.call('POST', `${P}/${bDok.id}/hapus`, { alasan: 'Uji', version: dB.version }, true), 200, 'hapus dokumen')
  dB = (await dok(bDok.id)).item
  equal(dB.dihapus, true, 'dokumen dihapus (soft)')
  const sebelumHapus = await hitung(env, menu)
  for (const [label, r] of [
    ['ubah', await kelola.call('PATCH', `${P}/${bDok.id}`, { judul: 'Ubah setelah hapus', version: dB.version }, true)],
    ['hapus ulang', await kelola.call('POST', `${P}/${bDok.id}/hapus`, { version: dB.version }, true)],
    ['berkas baru', await kelola.upload(`${P}/${bDok.id}/lampiran`, { filename: 'c.pdf', data: pdf('c') })],
    ['berkas baru 11 MB (sebelum body)', await kelola.upload(`${P}/${bDok.id}/lampiran`, { filename: 'c.pdf', data: Buffer.alloc(11 << 20, 0x41) })],
    ['hapus berkas', await kelola.call('POST', `${P}/${bDok.id}/lampiran/${lB.id}/hapus`, {}, true)],
  ]) { status(r, 409, `dokumen dihapus: ${label}`); contains(r, 'sudah_dihapus', `dokumen dihapus: ${label} kode`) }
  equal(await hitung(env, menu), sebelumHapus, 'mutasi atas dokumen dihapus tanpa jejak')
  status(await baca.call('GET', `${P}/${bDok.id}/lampiran/${lB.id}/versi/1/berkas`), 200, 'berkas dokumen dihapus tetap terunduh')

  // ---- 5. CSRF / Origin / bentuk ----
  const sebelumBentuk = await hitung(env, menu)
  status(await kelola.call('POST', P, { judul: 'Tanpa CSRF', tentang: 'Uji' }, false), 403, 'buat tanpa CSRF')
  status(await kelola.call('POST', P, { judul: 'Origin asing', tentang: 'Uji' }, true, { origin: 'https://evil.example' }), 403, 'buat Origin asing')
  status(await kelola.call('PATCH', `${P}/${a0.id}`, { judul: 'Tanpa CSRF', version: 1 }, false), 403, 'ubah tanpa CSRF')
  status(await kelola.call('POST', `${LA}/${lA.id}/hapus`, {}, false), 403, 'hapus berkas tanpa CSRF')
  status(await kelola.call('POST', P, { judul: 'Field asing', tentang: 'Uji', x: 1 }, true), 400, 'field asing')
  status(await kelola.call('POST', P, raw('{"__proto__":{"polluted":1},"judul":"Proto","tentang":"Uji"}'), true), 400, 'kunci __proto__')
  status(await kelola.call('POST', P, { judul: 'Pembalik arah \u202E', tentang: 'Uji' }, true), 400, 'karakter format tak terlihat')
  status(await kelola.call('POST', P, { judul: 'Materi panjang', tentang: 'Uji', materiPokok: 'm'.repeat(20001) }, true), 400, 'materi > 20.000')
  status(await kelola.call('POST', P, { judul: 'Body besar', tentang: 'Uji', materiPokok: 'm'.repeat(140000) }, true), 400, 'body JSON > 128 KB')
  status(await kelola.call('POST', `${P}/${a0.id}/hapus`, { version: 'satu' }, true), 400, 'version bukan angka')
  for (const qs of ['size=7', 'page=0', 'dihapus=ya', 'x=1', 'q=a&q=b']) status(await kelola.call('GET', `${P}?${qs}`), 400, `query daftar ${qs}`)
  status(await kelola.call('GET', `${P}/${a0.id}?ditarik=1`), 400, 'query detail asing')
  // Review D4: query asing juga ditolak di capabilities, daftar versi, dan unduh.
  for (const path of [`${P}/capabilities`, `${LA}/${lA.id}/versi`, `${LA}/${lA.id}/versi/1/berkas`, `${LA}/${lA.id}/versi/terbaru/berkas`]) {
    status(await kelola.call('GET', `${path}?x=1`), 400, `query asing ${path.slice(P.length)}`)
  }
  equal(await hitung(env, menu), sebelumBentuk, 'percobaan yang ditolak tanpa jejak')
  equal(Object.getOwnPropertyNames(Object.prototype).filter((x) => !PROTO_ASLI.has(x)).join(','), '', 'prototipe Object tidak tercemar')
  for (const path of [P, `${P}/${a0.id}`, `${P}/${a0.id}/riwayat`, `${P}/capabilities`, `${LA}/${lA.id}/versi`]) {
    equal((await baca.call('GET', path)).headers.get('cache-control'), 'no-store', `no-store ${path.slice(P.length) || '/'}`)
  }
  equal(/storage_key|"body"|sha256/.test((await baca.call('GET', `${P}/${a0.id}`)).text), false, 'detail tanpa kunci objek/isi berkas')

  // ---- 6. Kunci evidence kosong: fail-closed ----
  const tanpaKunci = await appLain(env, { evidenceKey: null })
  try {
    const b = await new Browser(tanpaKunci.base).bootstrap()
    await b.login(`kelola_${suf}`, 200)
    const r = await b.upload(LA, { filename: 'k.pdf', data: pdf('k') })
    status(r, 503, 'unggah tanpa kunci evidence'); contains(r, 'evidence_encryption_unavailable', 'kode enkripsi tidak tersedia')
    status(await b.call('GET', `${LA}/${lA.id}/versi/1/berkas`), 503, 'unduh tanpa kunci evidence (fail-closed)')
  } finally { await tanpaKunci.close() }

  // ---- 7. Mode s3: prefix objek menu (bf-dh/bf-pp), tanpa bocor, berkas yang dihapus selamat dari pembersih ----
  const s3 = s3Cfg({ bucket: `sdl-sec-${suf}` })
  await buatBucket(s3)
  const appS = await appS3(env, s3, randomBytes(32))
  try {
    const kS = await sesiDi(appS.base, `kelola_${suf}`)
    const bS = await sesiDi(appS.base, `baca_${suf}`)
    const dS = json(await kS.call('POST', P, { judul: 'Dokumen hukum mode s3', tentang: 'Uji s3' }, true)).item
    const lS = json(await kS.upload(`${P}/${dS.id}/lampiran`, { filename: 's3.pdf', data: pdf('s3-v1') }))
    status(await kS.upload(`${P}/${dS.id}/lampiran/${lS.id}/versi`, { filename: 's3.docx', data: DOCX }), 201, 's3: versi 2 (DOCX)')
    const kunci = (await env.pool.query(
      `SELECT storage_key, body IS NULL AS tanpa_body FROM ${T}_lampiran_versi WHERE lampiran_id=$1 ORDER BY versi`, [lS.id])).rows
    equal(kunci.length, 2, 's3: dua versi')
    for (const k of kunci) truthy(new RegExp(`^${prefix}/[0-9a-f-]{36}$`).test(k.storage_key ?? '') && k.tanpa_body, `s3: kunci objek ${prefix} tanpa body (${k.storage_key})`)
    for (const path of [`${P}/${dS.id}`, `${P}/${dS.id}/riwayat`, `${P}/${dS.id}/lampiran/${lS.id}/versi`, P]) {
      const t = (await bS.call('GET', path)).text
      truthy(!t.includes(`${prefix}/`) && !t.includes(s3.bucket) && !t.includes(new URL(s3.endpoint).host), `s3: tanpa bocor ${path.slice(P.length) || '/'}`)
    }
    status(await kS.call('POST', `${P}/${dS.id}/lampiran/${lS.id}/hapus`, { alasan: 'Uji pembersih' }, true), 200, 's3: hapus berkas')
    const vS = json(await kS.call('GET', `${P}/${dS.id}?dihapus=1`)).item.version
    status(await kS.call('POST', `${P}/${dS.id}/hapus`, { version: vS }, true), 200, 's3: hapus dokumen')
    await sapuSekali({ pool: env.pool, client: createS3Client(s3), now: () => Date.now() + 25 * 3600_000 })
    truthy((await bS.call('GET', `${P}/${dS.id}/lampiran/${lS.id}/versi/1/berkas`)).body.equals(pdf('s3-v1')), 's3: v1 berkas dihapus selamat dari pembersih')
    truthy((await bS.call('GET', `${P}/${dS.id}/lampiran/${lS.id}/versi/2/berkas`)).body.equals(DOCX), 's3: v2 selamat dari pembersih')
    // Tak berhak → 403 di hak, dan rantai salah → 404 dari query: keduanya tanpa GET objek (baris tidak pernah keluar).
    const sLuarS = await sesiDi(appS.base, `luar_${suf}`)
    status(await sLuarS.call('GET', `${P}/${dS.id}/lampiran/${lS.id}/versi/1/berkas`), 403, 's3: grant unit lain unduh')
    status(await bS.call('GET', `${P}/${a0.id}/lampiran/${lS.id}/versi/1/berkas`), 404, 's3: rantai salah unduh')
  } finally { await appS.close() }

  // ---- 8. Pencabutan ----
  const id = users[`kelola_${suf}`].id
  await env.pool.query("UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1", [id])
  try { status(await kelola.call('GET', P), 403, 'grant kedaluwarsa') } finally { await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [id]) }
  await env.pool.query('UPDATE sdl_roles SET is_active=FALSE WHERE role_key=$1', [`br_${suf}_kelola`])
  try { status(await kelola.call('GET', P), 403, 'role nonaktif') } finally { await env.pool.query('UPDATE sdl_roles SET is_active=TRUE WHERE role_key=$1', [`br_${suf}_kelola`]) }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [id])
  try { status(await kelola.call('GET', P), 403, 'must_change_password') } finally { await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [id]) }
  status(await kelola.call('GET', P), 200, 'akun pulih')
  await env.revokeGrants(id, `br_${suf}_kelola`)
  status(await kelola.call('GET', P), 403, 'grant dicabut')
  status(await kelola.upload(LA, { filename: 'z.pdf', data: pdf('z') }), 403, 'grant dicabut: unggah')
  status(await kelola.call('GET', `${LA}/${lA.id}/versi/1/berkas`), 403, 'grant dicabut: unduh')
}

const DOKUMEN_HUKUM = { kode: 'R5H41', P: '/api/v1/subbagbinfung/dokumen-hukum', T: 'sdl_binfung_dokumen_hukum', kunci: 'dokumen_hukum', prefix: 'bf-dh' }
const PERPOL = { kode: 'R5H43', P: '/api/v1/subbagbinfung/perpol', T: 'sdl_binfung_perpol', kunci: 'perpol', prefix: 'bf-pp' }

export async function verifyR5H41BinfungDokumenHukum({ env }) {
  await ujiPeraturan(env, DOKUMEN_HUKUM)
}

export async function verifyR5H43BinfungPerpol({ env }) {
  await ujiPeraturan(env, PERPOL)

  // ---- 9. Pemisahan hak Dokumen Hukum ↔ Perpol (R5H43 P2) ----
  const pasang = [
    ['dhsaja_r5h43', 'br_r5h43_dhsaja', DOKUMEN_HUKUM],
    ['ppsaja_r5h43', 'br_r5h43_ppsaja', PERPOL],
  ]
  for (const [user, role, m] of pasang) {
    await env.createRole(role, role)
    await env.grantPermissions(role, [`subbagbinfung.${m.kunci}.read`, `subbagbinfung.${m.kunci}.manage`])
    const u = await env.createUser(user)
    await env.attachUnit(u.id, 'subbagbinfung')
    await env.grant(u.id, role, 'subbagbinfung', 'unit', { reason: 'Isolated R5H43 grant only' })
  }
  const [dh, pp] = await Promise.all(['dhsaja_r5h43', 'ppsaja_r5h43'].map((u) => env.newSession(u)))
  const item = (r) => JSON.parse(r.text).item
  const dDh = item(await dh.call('POST', DOKUMEN_HUKUM.P, { judul: 'Undang-Undang Nomor 2 Tahun 2002', tentang: 'Pemisahan hak' }, true))
  const dPp = item(await pp.call('POST', PERPOL.P, { judul: 'Peraturan Kepolisian Nomor 7 Tahun 2022', tentang: 'Pemisahan hak' }, true))
  for (const [sesi, nama, milik, bukan, idBukan] of [[dh, 'hak Dokumen Hukum', DOKUMEN_HUKUM, PERPOL, dPp.id], [pp, 'hak Perpol', PERPOL, DOKUMEN_HUKUM, dDh.id]]) {
    status(await sesi.call('GET', milik.P), 200, `${nama}: daftar menunya sendiri`)
    contains(await sesi.call('GET', `${bukan.P}/capabilities`), '"canRead":false,"canManage":false', `${nama}: capabilities menu lain kosong`)
    status(await sesi.call('GET', bukan.P), 403, `${nama}: daftar menu lain`)
    status(await sesi.call('GET', `${bukan.P}/${idBukan}`), 403, `${nama}: detail menu lain`)
    status(await sesi.call('POST', bukan.P, { judul: 'Menyusup ke menu lain', tentang: 'Uji' }, true), 403, `${nama}: tambah di menu lain`)
    status(await sesi.upload(`${bukan.P}/${idBukan}/lampiran`, { filename: 'x.pdf', data: pdf('x') }), 403, `${nama}: unggah di menu lain`)
  }
  // Tabel terpisah (review R5H43 S1): id dan berkas menu lain tidak ditemukan di SEMUA jalur, walau pemanggil berhak penuh
  // di jalur itu — termasuk mutasi. Kedua menu tidak berubah sedikit pun (baris, version, audit).
  const lDh = JSON.parse((await dh.upload(`${DOKUMEN_HUKUM.P}/${dDh.id}/lampiran`, { filename: 'dh.pdf', data: pdf('dh') })).text)
  const lPp = JSON.parse((await pp.upload(`${PERPOL.P}/${dPp.id}/lampiran`, { filename: 'pp.pdf', data: pdf('pp') })).text)
  const vDh = item(await dh.call('GET', `${DOKUMEN_HUKUM.P}/${dDh.id}`)).version
  const vPp = item(await pp.call('GET', `${PERPOL.P}/${dPp.id}`)).version
  const sebelumSilang = (await hitung(env, DOKUMEN_HUKUM)) + (await hitung(env, PERPOL))
  const silang = (sesi, m, idAsing, lampAsing, idSendiri, versi) => [
    ['GET', `${m.P}/${idAsing}`], ['GET', `${m.P}/${idAsing}/riwayat`],
    ['PATCH', `${m.P}/${idAsing}`, { judul: 'Bajak menu lain', version: versi }], ['POST', `${m.P}/${idAsing}/hapus`, { version: versi }],
    ['UPLOAD', `${m.P}/${idAsing}/lampiran`], ['UPLOAD', `${m.P}/${idAsing}/lampiran/${lampAsing}/versi`],
    ['GET', `${m.P}/${idAsing}/lampiran/${lampAsing}/versi`], ['GET', `${m.P}/${idAsing}/lampiran/${lampAsing}/versi/1/berkas`],
    ['GET', `${m.P}/${idAsing}/lampiran/${lampAsing}/versi/terbaru/berkas`], ['POST', `${m.P}/${idAsing}/lampiran/${lampAsing}/hapus`, {}],
    // Berkas menu lain di bawah dokumen sendiri (rantai lintas tabel).
    ['UPLOAD', `${m.P}/${idSendiri}/lampiran/${lampAsing}/versi`], ['GET', `${m.P}/${idSendiri}/lampiran/${lampAsing}/versi`],
    ['GET', `${m.P}/${idSendiri}/lampiran/${lampAsing}/versi/1/berkas`], ['POST', `${m.P}/${idSendiri}/lampiran/${lampAsing}/hapus`, {}],
  ].map(([method, path, body]) => [sesi, method, path, body])
  for (const [sesi, method, path, body] of [
    ...silang(pp, PERPOL, dDh.id, lDh.id, dPp.id, vDh),
    ...silang(dh, DOKUMEN_HUKUM, dPp.id, lPp.id, dDh.id, vPp),
  ]) {
    const r = method === 'UPLOAD' ? await sesi.upload(path, { filename: 's.pdf', data: pdf('s') }) : await sesi.call(method, path, body, method !== 'GET')
    status(r, 404, `id/berkas menu lain: ${method} ${path.split('/').slice(4).map((x) => (/^[0-9a-f-]{36}$/.test(x) ? ':id' : x)).join('/')}`)
  }
  equal((await hitung(env, DOKUMEN_HUKUM)) + (await hitung(env, PERPOL)), sebelumSilang, 'percobaan lintas menu tanpa jejak di kedua menu')
  for (const [sesi, m, d, v] of [[dh, DOKUMEN_HUKUM, dDh, vDh], [pp, PERPOL, dPp, vPp]]) {
    const x = item(await sesi.call('GET', `${m.P}/${d.id}`))
    truthy(x.version === v && !x.dihapus && x.judul === d.judul, `${m.kode}: dokumen tetap utuh sesudah percobaan lintas menu`)
  }
  for (const [kunci, id] of [['perpol', dDh.id], ['dokumen_hukum', dPp.id]]) {
    equal((await env.pool.query('SELECT count(*)::int AS n FROM sdl_audit_events WHERE subject_type=$1 AND subject_id=$2', [`subbagbinfung.${kunci}`, id])).rows[0].n, 0,
      `audit ${kunci} tidak memuat dokumen menu lain`)
  }
}
