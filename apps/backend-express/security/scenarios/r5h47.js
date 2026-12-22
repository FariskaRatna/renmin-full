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

const raw = (s) => Buffer.from(s, 'utf8')
const PROTO_ASLI = new Set(Object.getOwnPropertyNames(Object.prototype))
const pdf = (tag) =>
  Buffer.from(
    '%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
      `3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\n% ${tag}\ntrailer <</Root 1 0 R>>\n%%EOF\n`,
    'latin1',
  )
const PALSU = '00000000-0000-4000-8000-000000000000'
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)])
const CT = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'
const office = (inti, ...lain) =>
  zip([
    { name: '[Content_Types].xml', text: CT },
    { name: inti, text: '<x/>' },
    ...lain.map((name) => ({ name, text: 'x' })),
  ])
const XLSX = office('xl/workbook.xml')
const BESAR = () => Buffer.alloc(11 << 20, 0x41)
function pdfBom() {
  const isi = deflateSync(Buffer.alloc(80 << 20, 0x20), { level: 9 })
  return Buffer.concat([
    Buffer.from(
      '%PDF-1.5\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
        `3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 10 10]>> endobj\n4 0 obj <</Type/ObjStm/N 1/First 4/Filter/FlateDecode/Length ${isi.length}>> stream\n`,
      'latin1',
    ),
    isi,
    Buffer.from('\nendstream endobj\ntrailer <</Size 5/Root 1 0 R>>\n%%EOF\n', 'latin1'),
  ])
}
const polyglot = () =>
  Buffer.concat([raw('%PDF-1.4\n%%EOF\n'), zip([{ name: 'index.html', text: '<script>alert(1)</script>' }])])

const B = '/api/v1/subbagbinfung/spip'
const P = { read: 'subbagbinfung.spip.read', manage: 'subbagbinfung.spip.manage', master: 'subbagbinfung.spip.master' }
const TABEL = ['organisasi', 'uraian', 'butir', 'kegiatan', 'berkas', 'berkas_versi', 'riwayat'].map(
  (t) => `sdl_binfung_spip_${t}`,
)

async function appLain(env, configLain) {
  const server = createServer(
    createApp({
      pool: env.pool,
      config: { ...env.config, ...configLain },
      mailer: new Mailer({ host: '', port: 587, username: '', password: '', from: '' }),
    }),
  )
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) }
}

/** Jejak: jumlah baris ketujuh tabel, audit SPIP, dan jumlah version semua baris ber-version. */
async function hitung(env) {
  const out = {}
  for (const t of TABEL) out[t] = (await env.pool.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n
  out.audit = (
    await env.pool.query("SELECT count(*)::int AS n FROM sdl_audit_events WHERE subject_type='subbagbinfung.spip'")
  ).rows[0].n
  for (const t of TABEL.slice(0, 4))
    out[`${t}.version`] = (await env.pool.query(`SELECT coalesce(sum(version),0)::int AS n FROM ${t}`)).rows[0].n
  out.ditarik = (
    await env.pool.query('SELECT count(*)::int AS n FROM sdl_binfung_spip_berkas WHERE ditarik_at IS NOT NULL')
  ).rows[0].n
  return JSON.stringify(out)
}

export async function verifyR5H47BinfungSpip({ env }) {
  const roles = {
    br_r5h47_kelola: [P.manage],
    br_r5h47_baca: [P.read],
    br_r5h47_master: [P.master],
    br_r5h47_penuh: [P.read, P.manage, P.master],
    br_r5h47_lain: [
      'subbagbinfung.perkasatfung.read',
      'subbagbinfung.perkasatfung.manage',
      'subbagbinfung.dokumen_hukum.manage',
    ],
  }
  for (const [role, perms] of Object.entries(roles)) {
    await env.createRole(role, role)
    await env.grantPermissions(role, perms)
  }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role, unitAnggota, unitGrant] of [
    ['kelola_r5h47', 'br_r5h47_kelola', 'subbagbinfung', 'subbagbinfung'],
    ['baca_r5h47', 'br_r5h47_baca', 'subbagbinfung', 'subbagbinfung'],
    ['master_r5h47', 'br_r5h47_master', 'subbagbinfung', 'subbagbinfung'],
    ['luar_r5h47', 'br_r5h47_penuh', 'subbagsumda', 'subbagsumda'],
    ['tanpaunit_r5h47', 'br_r5h47_penuh', 'subbagsumda', 'subbagbinfung'],
    ['lain_r5h47', 'br_r5h47_lain', 'subbagbinfung', 'subbagbinfung'],
  ]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, unitAnggota)
    await env.grant(users[name].id, role, unitGrant, 'unit', { reason: 'Isolated R5H47 grant only' })
  }
  const anon = await env.newBrowser()
  const [kelola, baca, master, sLuar, sTanpaUnit, sLain] = await Promise.all(
    ['kelola_r5h47', 'baca_r5h47', 'master_r5h47', 'luar_r5h47', 'tanpaunit_r5h47', 'lain_r5h47'].map((u) =>
      env.newSession(u),
    ),
  )
  const sa = await env.loginSuperadmin()
  const json = (r) => {
    try {
      return JSON.parse(r.text)
    } catch {
      throw new Error(`bukan JSON: HTTP ${r.status} ${r.text.slice(0, 160)}`)
    }
  }
  const item = (r) => {
    const j = json(r)
    if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 160)}`)
    return j.item
  }
  const kosong = '"canRead":false,"canManage":false,"canMaster":false'

  // Data nyata dulu, agar penolakan di bawah menguji id yang ADA (bukan sekadar 404).
  const org = item(await master.call('POST', `${B}/organisasi`, { nama: 'Bagian Renmin', jenis: 'bag' }, true))
  const ur = item(await master.call('POST', `${B}/uraian`, { kode: '1.1', judul: 'Lingkungan pengendalian' }, true))
  const bt = item(
    await master.call('POST', `${B}/uraian/${ur.id}/butir`, { nomor: 1, teks: 'Penegakan integritas' }, true),
  )
  const buatKeg = (s, nama) =>
    s.call(
      'POST',
      `${B}/kegiatan`,
      { tahun: 2026, organisasiId: org.id, butirId: bt.id, nama, klasifikasi: 'undangan' },
      true,
    )
  const k0 = item(await buatKeg(kelola, 'Rapat koordinasi SPIP'))
  const f0 = json(
    await kelola.upload(`${B}/kegiatan/${k0.id}/berkas`, {
      filename: 'undangan.pdf',
      data: pdf('k0-v1'),
      fields: { catatan: 'Undangan' },
    }),
  )
  equal(f0.versi, 1, 'berkas baru = versi 1')
  const K0 = `${B}/kegiatan/${k0.id}`
  const F0 = `${K0}/berkas/${f0.id}`

  const semua = () => [
    ['R', 'GET', `${B}/tahun`],
    ['R', 'GET', `${B}/organisasi`],
    ['R', 'GET', `${B}/uraian`],
    ['R', 'GET', `${B}/ringkasan?tahun=2026&organisasi=${org.id}`],
    ['R', 'GET', `${B}/kegiatan?tahun=2026`],
    ['R', 'GET', K0],
    ['R', 'GET', `${K0}/riwayat`],
    ['R', 'GET', `${F0}/versi`],
    ['R', 'GET', `${F0}/versi/1/berkas`],
    [
      'M',
      'POST',
      `${B}/kegiatan`,
      { tahun: 2026, organisasiId: org.id, butirId: bt.id, nama: 'Kegiatan susupan', klasifikasi: 'sprin' },
    ],
    ['M', 'PATCH', K0, { nama: 'Bajak nama', version: 1 }],
    ['M', 'POST', `${K0}/tarik`, { version: 1 }],
    ['M', 'UPLOAD', `${K0}/berkas`],
    ['M', 'UPLOAD', `${F0}/versi`],
    ['M', 'POST', `${F0}/tarik`, {}],
    ['K', 'POST', `${B}/organisasi`, { nama: 'Organisasi susupan', jenis: 'dit' }],
    ['K', 'PATCH', `${B}/organisasi/${org.id}`, { aktif: false, version: 1 }],
    ['K', 'DELETE', `${B}/organisasi/${org.id}?version=1`],
    ['K', 'POST', `${B}/uraian`, { kode: '9.9', judul: 'Uraian susupan' }],
    ['K', 'PATCH', `${B}/uraian/${ur.id}`, { aktif: false, version: 1 }],
    ['K', 'DELETE', `${B}/uraian/${ur.id}?version=1`],
    ['K', 'POST', `${B}/uraian/${ur.id}/butir`, { nomor: 9, teks: 'Butir susupan' }],
    ['K', 'PATCH', `${B}/butir/${bt.id}`, { aktif: false, version: 1 }],
    ['K', 'DELETE', `${B}/butir/${bt.id}?version=1`],
  ]
  const jalankan = (s, [, m, path, b]) =>
    m === 'UPLOAD' ? s.upload(path, { filename: 'x.pdf', data: pdf('x') }) : s.call(m, path, b ?? null, m !== 'GET')
  const singkat = (path) => path.slice(B.length).replace(/[0-9a-f-]{36}/g, ':id') || '/'

  const sebelumGuard = await hitung(env)
  for (const e of semua().filter((x) => x[1] === 'GET'))
    status(await jalankan(anon, e), 401, `anonim GET ${singkat(e[2])}`)
  status(await anon.call('GET', `${B}/capabilities`), 401, 'anonim capabilities')
  status(await anon.call('POST', `${B}/kegiatan`, { tahun: 2026 }, true), 401, 'anonim POST')
  for (const e of semua()) status(await jalankan(sa, e), 403, `Superadmin ${e[1]} ${singkat(e[2])}`)
  const demo = await appLain(env, { demoSuperadminWorkspace: true })
  try {
    const b = await new Browser(demo.base).bootstrap()
    const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
    status(
      await b.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true),
      200,
      'login Superadmin di app demo',
    )
    status(await b.call('GET', `${B}/kegiatan?tahun=2026`), 403, 'Superadmin demo GET')
    status(
      await b.call('POST', `${B}/organisasi`, { nama: 'Demo', jenis: 'bag' }, true),
      403,
      'Superadmin demo POST master',
    )
    contains(await b.call('GET', `${B}/capabilities`), kosong, 'Superadmin demo capabilities kosong')
  } finally {
    await demo.close()
  }
  for (const [s, label] of [
    [sLuar, 'grant unit lain'],
    [sTanpaUnit, 'grant tanpa keanggotaan unit'],
    [sLain, 'permission Binfung lain saja'],
  ]) {
    contains(await s.call('GET', `${B}/capabilities`), kosong, `${label}: capabilities kosong`)
    for (const e of semua()) status(await jalankan(s, e), 403, `${label}: ${e[1]} ${singkat(e[2])}`)
  }
  equal(await hitung(env), sebelumGuard, 'penolakan guard tanpa jejak')

  contains(
    await baca.call('GET', `${B}/capabilities`),
    '"canRead":true,"canManage":false,"canMaster":false',
    'capabilities baca',
  )
  contains(
    await kelola.call('GET', `${B}/capabilities`),
    '"canRead":true,"canManage":true,"canMaster":false',
    'capabilities kelola (manage memberi baca)',
  )
  contains(
    await master.call('GET', `${B}/capabilities`),
    '"canRead":false,"canManage":false,"canMaster":true',
    'capabilities master',
  )
  // Baca saja: unduh menulis audit berkas.download, jadi jejak diukur sesudahnya.
  for (const e of semua())
    status(await jalankan(baca, e), e[0] === 'R' ? 200 : 403, `baca saja ${e[1]} ${singkat(e[2])}`)
  const sebelumMatriks = await hitung(env)
  for (const e of semua().filter((x) => x[0] === 'K'))
    status(await jalankan(kelola, e), 403, `manage tanpa master: ${e[1]} ${singkat(e[2])}`)
  for (const e of semua().filter((x) => x[0] === 'M'))
    status(await jalankan(master, e), 403, `master tanpa manage: ${e[1]} ${singkat(e[2])}`)
  // Master hanya membaca daftar master (untuk mengelolanya), bukan data dukung.
  status(await master.call('GET', `${B}/organisasi`), 200, 'master membaca daftar organisasi')
  status(await master.call('GET', `${B}/uraian`), 200, 'master membaca daftar uraian')
  for (const e of semua().filter((x) => x[0] === 'R' && !/\/(organisasi|uraian)$/.test(x[2]))) {
    status(await jalankan(master, e), 403, `master tanpa read: ${e[1]} ${singkat(e[2])}`)
  }
  equal(await hitung(env), sebelumMatriks, 'penolakan matriks tanpa jejak')
  status(
    await baca.upload(`${K0}/berkas`, { filename: 'besar.pdf', data: BESAR() }),
    403,
    'baca saja unggah > 10 MB → 403 dahulu',
  )
  status(
    await master.upload(`${K0}/berkas`, { filename: 'besar.pdf', data: BESAR() }),
    403,
    'master saja unggah > 10 MB → 403 dahulu',
  )

  status(
    await kelola.upload(`${K0}/berkas`, { filename: 'a.pdf', data: pdf('a'), csrf: false }),
    403,
    'unggah tanpa CSRF',
  )
  status(await kelola.upload(`${K0}/berkas`, { filename: 'a.pdf', data: BESAR() }), 413, 'kelola unggah > 10 MB → 413')
  const sebelumTipe = await hitung(env)
  for (const [label, o] of [
    ['bukan PDF', { filename: 'a.pdf', data: raw('bukan pdf sama sekali') }],
    ['PDF tanpa halaman', { filename: 'a.pdf', data: raw('%PDF-1.4\n<script>alert(1)</script>\n%%EOF\n') }],
    ['polyglot PDF/ZIP', { filename: 'a.pdf', data: polyglot() }],
    ['PDF bom ObjStm', { filename: 'bom.pdf', data: pdfBom() }],
    ['JPG bernama .pdf', { filename: 'foto.pdf', data: JPG }],
    ['JPG bernama .png', { filename: 'foto.png', data: JPG }],
    ['DOCX bermakro', { filename: 'm.docx', data: office('word/document.xml', 'word/vbaProject.bin') }],
    ['XLSX bermakro', { filename: 'm.xlsx', data: office('xl/workbook.xml', 'xl/vbaProject.bin') }],
    ['PPTX bermakro', { filename: 'm.pptx', data: office('ppt/presentation.xml', 'ppt/vbaProject.bin') }],
    ['DOCX objek OLE', { filename: 'm.docx', data: office('word/document.xml', 'word/embeddings/oleObject1.bin') }],
    ['XLSX bernama .docx', { filename: 'm.docx', data: XLSX }],
    ['ZIP biasa bernama .xlsx', { filename: 'm.xlsx', data: zip([{ name: 'a.txt', text: 'x' }]) }],
    ['ekstensi .xlsm', { filename: 'm.xlsm', data: XLSX }],
    ['ekstensi .docm', { filename: 'm.docm', data: office('word/document.xml') }],
    ['ekstensi .html', { filename: 'a.html', data: raw('<script>alert(1)</script>') }],
    ['ekstensi .svg', { filename: 'a.svg', data: raw('<svg onload="alert(1)"/>') }],
  ]) {
    const r = await kelola.upload(`${K0}/berkas`, o)
    status(r, 400, `tipe: ${label}`)
    contains(r, 'invalid_file_type', `tipe: ${label} kode`)
  }
  for (const nama of ['a".pdf', 'a‮fdp.exe.pdf', 'a.pdf.exe', 'a\r\nX-Evil: 1.pdf', '<img src=x>.pdf']) {
    status(
      await kelola.upload(`${K0}/berkas`, { filename: nama, data: pdf('n') }),
      400,
      `nama berkas berbahaya ${JSON.stringify(nama)}`,
    )
  }
  status(
    await kelola.upload(`${K0}/berkas`, { filename: 'a.pdf', data: pdf('a'), fields: { jenis: 'notulen' } }),
    400,
    'field multipart asing',
  )
  equal(await hitung(env), sebelumTipe, 'penolakan tipe/nama tanpa jejak')
  // Batas: 60 berkas total (termasuk ditarik) dan 20 versi, diputus sebelum body (11 MB → 409, bukan 413).
  const kB = item(await buatKeg(kelola, 'Kegiatan batas'))
  await env.pool.query(
    `INSERT INTO sdl_binfung_spip_berkas(kegiatan_id,created_by,ditarik_at,ditarik_by)
    SELECT $1::uuid,$2::uuid,now(),$2::uuid FROM generate_series(1,60)`,
    [kB.id, users.kelola_r5h47.id],
  )
  contains(
    await kelola.upload(`${B}/kegiatan/${kB.id}/berkas`, { filename: 'c.pdf', data: BESAR() }),
    'batas_berkas',
    'batas total sebelum body dibaca',
  )
  await env.pool.query(
    `INSERT INTO sdl_binfung_spip_berkas_versi(berkas_id,versi,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
    SELECT berkas_id,g,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by FROM sdl_binfung_spip_berkas_versi, generate_series(2,20) g
     WHERE berkas_id=$1::uuid AND versi=1`,
    [f0.id],
  )
  contains(
    await kelola.upload(`${F0}/versi`, { filename: 'b.pdf', data: BESAR() }),
    'batas_versi',
    'batas versi sebelum body dibaca',
  )
  truthy((await baca.call('GET', `${F0}/versi/1/berkas`)).body.equals(pdf('k0-v1')), 'v1 byte-identik')

  const k1 = item(await buatKeg(kelola, 'Kegiatan kedua'))
  const f1 = json(await kelola.upload(`${B}/kegiatan/${k1.id}/berkas`, { filename: 'k1.pdf', data: pdf('k1') }))
  const K1 = `${B}/kegiatan/${k1.id}`
  const unduhAudit = async () =>
    (
      await env.pool.query(
        "SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='subbagbinfung.spip.berkas.download'",
      )
    ).rows[0].n
  const auditSebelum = await unduhAudit()
  for (const path of [
    `${K1}/berkas/${f0.id}/versi/1/berkas`,
    `${K0}/berkas/${f1.id}/versi/terbaru/berkas`,
    `${K1}/berkas/${f0.id}/versi`,
    `${F0}/versi/0/berkas`,
    `${F0}/versi/21/berkas`,
    `${F0}/versi/1e0/berkas`,
    `${F0}/versi/01/berkas`,
    `${B}/kegiatan/${PALSU}`,
    `${B}/kegiatan/${PALSU}/riwayat`,
    `${B}/kegiatan/${PALSU}/berkas/${f0.id}/versi`,
    `${B}/kegiatan/bukan-uuid`,
  ])
    status(await baca.call('GET', path), 404, `IDOR/versi tak sah ${singkat(path)}`)
  equal(await unduhAudit(), auditSebelum, 'IDOR tanpa audit unduh')
  const sebelumIdor = await hitung(env)
  status(
    await kelola.upload(`${K1}/berkas/${f0.id}/versi`, { filename: 'x.pdf', data: pdf('x') }),
    404,
    'versi ke berkas kegiatan lain (IDOR)',
  )
  status(
    await kelola.call('POST', `${K1}/berkas/${f0.id}/tarik`, {}, true),
    404,
    'tarik berkas lewat kegiatan lain (IDOR)',
  )
  equal(await hitung(env), sebelumIdor, 'IDOR tanpa jejak')
  const unduh = await baca.call('GET', `${F0}/versi/1/berkas`)
  equal(unduh.headers.get('content-type'), 'application/octet-stream', 'unduhan octet-stream')
  equal(unduh.headers.get('content-security-policy'), 'sandbox', 'unduhan CSP sandbox')
  equal(unduh.headers.get('x-content-type-options'), 'nosniff', 'unduhan nosniff')
  truthy(/^attachment/.test(unduh.headers.get('content-disposition') ?? ''), 'unduhan attachment')

  let x1 = item(await kelola.call('GET', K1))
  status(await kelola.call('POST', `${K1}/tarik`, { alasan: 'Uji', version: x1.version }, true), 200, 'tarik kegiatan')
  x1 = item(await kelola.call('GET', K1))
  equal(x1.ditarik, true, 'kegiatan ditarik (soft)')
  const sebelumTarik = await hitung(env)
  for (const [label, r] of [
    ['ubah', await kelola.call('PATCH', K1, { nama: 'Ubah setelah tarik', version: x1.version }, true)],
    ['tarik ulang', await kelola.call('POST', `${K1}/tarik`, { version: x1.version }, true)],
    ['berkas baru', await kelola.upload(`${K1}/berkas`, { filename: 'c.pdf', data: pdf('c') })],
    ['berkas baru 11 MB (sebelum body)', await kelola.upload(`${K1}/berkas`, { filename: 'c.pdf', data: BESAR() })],
    ['versi baru', await kelola.upload(`${K1}/berkas/${f1.id}/versi`, { filename: 'c.pdf', data: pdf('c') })],
    ['tarik berkas', await kelola.call('POST', `${K1}/berkas/${f1.id}/tarik`, {}, true)],
  ]) {
    status(r, 409, `kegiatan ditarik: ${label}`)
    contains(r, 'sudah_ditarik', `kegiatan ditarik: ${label} kode`)
  }
  equal(await hitung(env), sebelumTarik, 'mutasi atas kegiatan ditarik tanpa jejak')
  status(await baca.call('GET', `${K1}/berkas/${f1.id}/versi/1/berkas`), 200, 'berkas kegiatan ditarik tetap terunduh')

  const sebelumBentuk = await hitung(env)
  status(
    await kelola.call(
      'POST',
      `${B}/kegiatan`,
      { tahun: 2026, organisasiId: org.id, butirId: bt.id, nama: 'Tanpa CSRF', klasifikasi: 'sprin' },
      false,
    ),
    403,
    'buat tanpa CSRF',
  )
  status(
    await kelola.call(
      'POST',
      `${B}/kegiatan`,
      { tahun: 2026, organisasiId: org.id, butirId: bt.id, nama: 'Origin asing', klasifikasi: 'sprin' },
      true,
      { origin: 'https://evil.example' },
    ),
    403,
    'buat Origin asing',
  )
  status(
    await master.call('POST', `${B}/organisasi`, { nama: 'Tanpa CSRF', jenis: 'bag' }, false),
    403,
    'master tanpa CSRF',
  )
  status(await master.call('DELETE', `${B}/butir/${bt.id}?version=1`, null, false), 403, 'hapus master tanpa CSRF')
  status(await kelola.call('POST', `${F0}/tarik`, {}, false), 403, 'tarik berkas tanpa CSRF')
  status(
    await kelola.call(
      'POST',
      `${B}/kegiatan`,
      { tahun: 2026, organisasiId: org.id, butirId: bt.id, nama: 'Field asing', klasifikasi: 'sprin', x: 1 },
      true,
    ),
    400,
    'field asing',
  )
  status(
    await kelola.call(
      'POST',
      `${B}/kegiatan`,
      raw(
        `{"__proto__":{"polluted":1},"tahun":2026,"organisasiId":"${org.id}","butirId":"${bt.id}","nama":"Proto","klasifikasi":"sprin"}`,
      ),
      true,
    ),
    400,
    'kunci __proto__',
  )
  status(
    await kelola.call(
      'POST',
      `${B}/kegiatan`,
      { tahun: '2026', organisasiId: org.id, butirId: bt.id, nama: 'Tahun teks', klasifikasi: 'sprin' },
      true,
    ),
    400,
    'tahun berupa teks',
  )
  status(
    await kelola.call(
      'POST',
      `${B}/kegiatan`,
      { tahun: 2026, organisasiId: org.id, butirId: bt.id, nama: 'Pembalik ‮', klasifikasi: 'sprin' },
      true,
    ),
    400,
    'karakter format tak terlihat',
  )
  status(
    await master.call('POST', `${B}/organisasi`, { nama: 'Body besar', jenis: 'bag', x: 'm'.repeat(40000) }, true),
    400,
    'body JSON > 32 KB',
  )
  status(
    await master.call('POST', `${B}/uraian/${ur.id}/butir`, { nomor: '1', teks: 'Nomor teks' }, true),
    400,
    'nomor butir berupa teks',
  )
  for (const qs of ['size=7', 'page=0', 'ditarik=ya', 'x=1', 'tahun=2026&tahun=2025', 'tahun=26', 'organisasi=abc']) {
    status(
      await kelola.call('GET', `${B}/kegiatan?tahun=2026&${qs}`.replace('tahun=2026&tahun=26', 'tahun=26')),
      400,
      `query daftar ${qs}`,
    )
  }
  for (const path of [
    `${B}/capabilities`,
    `${B}/tahun`,
    `${B}/uraian`,
    K0,
    `${F0}/versi`,
    `${F0}/versi/1/berkas`,
    `${B}/ringkasan?tahun=2026&organisasi=${org.id}`,
  ]) {
    status(await kelola.call('GET', `${path}${path.includes('?') ? '&' : '?'}x=1`), 400, `query asing ${singkat(path)}`)
  }
  status(
    await master.call('DELETE', `${B}/butir/${bt.id}?version=1&x=1`, null, true),
    400,
    'query asing di DELETE master',
  )
  equal(await hitung(env), sebelumBentuk, 'percobaan yang ditolak tanpa jejak')
  equal(
    Object.getOwnPropertyNames(Object.prototype)
      .filter((x) => !PROTO_ASLI.has(x))
      .join(','),
    '',
    'prototipe Object tidak tercemar',
  )
  for (const path of [
    `${B}/kegiatan?tahun=2026`,
    K0,
    `${K0}/riwayat`,
    `${B}/capabilities`,
    `${F0}/versi`,
    `${B}/ringkasan?tahun=2026&organisasi=${org.id}`,
  ]) {
    equal((await baca.call('GET', path)).headers.get('cache-control'), 'no-store', `no-store ${singkat(path)}`)
  }
  equal(
    /storage_key|"body"|sha256/.test((await baca.call('GET', K0)).text),
    false,
    'detail tanpa kunci objek/isi berkas',
  )

  const c = await env.pool.connect()
  try {
    for (const [label, q, args] of [
      [
        'klasifikasi tak dikenal',
        `INSERT INTO sdl_binfung_spip_kegiatan(tahun,organisasi_id,butir_id,nama,klasifikasi,created_by,updated_by)
        VALUES(2026,$1,$2,'Uji DB','memo',$3,$3)`,
        [org.id, bt.id, users.kelola_r5h47.id],
      ],
      [
        'tahun di luar rentang',
        `INSERT INTO sdl_binfung_spip_kegiatan(tahun,organisasi_id,butir_id,nama,klasifikasi,created_by,updated_by)
        VALUES(1999,$1,$2,'Uji DB','sprin',$3,$3)`,
        [org.id, bt.id, users.kelola_r5h47.id],
      ],
      [
        'jenis organisasi tak dikenal',
        `INSERT INTO sdl_binfung_spip_organisasi(nama,jenis,created_by,updated_by) VALUES('Polres X','polres',$1,$1)`,
        [users.master_r5h47.id],
      ],
      [
        'payload kosong',
        `INSERT INTO sdl_binfung_spip_berkas_versi(berkas_id,versi,filename,tipe,size_bytes,sha256,uploaded_by)
        VALUES($1,2,'a.pdf','pdf',1,repeat('0',64),$2)`,
        [f1.id, users.kelola_r5h47.id],
      ],
      [
        'body tanpa envelope SDL1',
        `INSERT INTO sdl_binfung_spip_berkas_versi(berkas_id,versi,filename,tipe,size_bytes,sha256,body,uploaded_by)
        VALUES($1,2,'a.pdf','pdf',1,repeat('0',64),'\\x25504446'::bytea,$2)`,
        [f1.id, users.kelola_r5h47.id],
      ],
      [
        'tipe .exe',
        `INSERT INTO sdl_binfung_spip_berkas_versi(berkas_id,versi,filename,tipe,size_bytes,sha256,storage_key,uploaded_by)
        VALUES($1,2,'a.exe','exe',1,repeat('0',64),'bf-sp/x',$2)`,
        [f1.id, users.kelola_r5h47.id],
      ],
    ]) {
      await c.query('BEGIN')
      let kode = ''
      try {
        await c.query(q, args)
      } catch (e) {
        kode = e.code
      }
      await c.query('ROLLBACK')
      equal(kode, '23514', `CHECK DB: ${label}`)
    }
    await c.query('BEGIN')
    let kode = ''
    try {
      await c.query('DELETE FROM sdl_binfung_spip_organisasi WHERE id=$1', [org.id])
    } catch (e) {
      kode = e.code
    }
    await c.query('ROLLBACK')
    truthy(['23001', '23503'].includes(kode), `FK RESTRICT: organisasi terpakai tidak bisa dihapus (${kode})`)
  } finally {
    c.release()
  }

  const tanpaKunci = await appLain(env, { evidenceKey: null })
  try {
    const b = await new Browser(tanpaKunci.base).bootstrap()
    await b.login('kelola_r5h47', 200)
    const r = await b.upload(`${K0}/berkas`, { filename: 'k.pdf', data: pdf('k') })
    status(r, 503, 'unggah tanpa kunci evidence')
    contains(r, 'evidence_encryption_unavailable', 'kode enkripsi tidak tersedia')
    status(await b.call('GET', `${F0}/versi/1/berkas`), 503, 'unduh tanpa kunci evidence (fail-closed)')
  } finally {
    await tanpaKunci.close()
  }

  const s3 = s3Cfg({ bucket: 'sdl-sec-r5h47' })
  await buatBucket(s3)
  const appS = await appS3(env, s3, randomBytes(32))
  try {
    const kS = await sesiDi(appS.base, 'kelola_r5h47')
    const bS = await sesiDi(appS.base, 'baca_r5h47')
    const dS = json(
      await kS.call(
        'POST',
        `${B}/kegiatan`,
        { tahun: 2026, organisasiId: org.id, butirId: bt.id, nama: 'Kegiatan mode s3', klasifikasi: 'foto' },
        true,
      ),
    ).item
    const lS = json(await kS.upload(`${B}/kegiatan/${dS.id}/berkas`, { filename: 's3.pdf', data: pdf('s3-v1') }))
    status(
      await kS.upload(`${B}/kegiatan/${dS.id}/berkas/${lS.id}/versi`, { filename: 's3.xlsx', data: XLSX }),
      201,
      's3: versi 2 (XLSX)',
    )
    const kunci = (
      await env.pool.query(
        'SELECT storage_key, body IS NULL AS tanpa_body FROM sdl_binfung_spip_berkas_versi WHERE berkas_id=$1 ORDER BY versi',
        [lS.id],
      )
    ).rows
    equal(kunci.length, 2, 's3: dua versi')
    for (const k of kunci)
      truthy(
        /^bf-sp\/[0-9a-f-]{36}$/.test(k.storage_key ?? '') && k.tanpa_body,
        `s3: kunci objek bf-sp tanpa body (${k.storage_key})`,
      )
    for (const path of [
      `${B}/kegiatan/${dS.id}`,
      `${B}/kegiatan/${dS.id}/riwayat`,
      `${B}/kegiatan/${dS.id}/berkas/${lS.id}/versi`,
      `${B}/kegiatan?tahun=2026`,
    ]) {
      const t = (await bS.call('GET', path)).text
      truthy(
        !t.includes('bf-sp/') && !t.includes(s3.bucket) && !t.includes(new URL(s3.endpoint).host),
        `s3: tanpa bocor ${singkat(path)}`,
      )
    }
    status(
      await kS.call('POST', `${B}/kegiatan/${dS.id}/berkas/${lS.id}/tarik`, { alasan: 'Uji pembersih' }, true),
      200,
      's3: tarik berkas',
    )
    const vS = json(await kS.call('GET', `${B}/kegiatan/${dS.id}`)).item.version
    status(await kS.call('POST', `${B}/kegiatan/${dS.id}/tarik`, { version: vS }, true), 200, 's3: tarik kegiatan')
    await sapuSekali({ pool: env.pool, client: createS3Client(s3), now: () => Date.now() + 25 * 3600_000 })
    truthy(
      (await bS.call('GET', `${B}/kegiatan/${dS.id}/berkas/${lS.id}/versi/1/berkas`)).body.equals(pdf('s3-v1')),
      's3: v1 berkas ditarik selamat dari pembersih',
    )
    truthy(
      (await bS.call('GET', `${B}/kegiatan/${dS.id}/berkas/${lS.id}/versi/2/berkas`)).body.equals(XLSX),
      's3: v2 selamat dari pembersih',
    )
    const sLuarS = await sesiDi(appS.base, 'luar_r5h47')
    status(
      await sLuarS.call('GET', `${B}/kegiatan/${dS.id}/berkas/${lS.id}/versi/1/berkas`),
      403,
      's3: grant unit lain unduh',
    )
    status(await bS.call('GET', `${K0}/berkas/${lS.id}/versi/1/berkas`), 404, 's3: rantai salah unduh')
  } finally {
    await appS.close()
  }

  const urut = (rs) =>
    rs
      .map((r) => r.status)
      .sort((a, b) => a - b)
      .join(',')
  const oleh = users.kelola_r5h47.id
  // Batas berkas aktif: 19 aktif + dua unggahan paralel → tepat satu 201.
  const kR = item(await buatKeg(kelola, 'Kegiatan balapan berkas'))
  await env.pool.query(
    'INSERT INTO sdl_binfung_spip_berkas(kegiatan_id,created_by) SELECT $1::uuid,$2::uuid FROM generate_series(1,19)',
    [kR.id, oleh],
  )
  const rB = await Promise.all(
    [1, 2].map((i) => kelola.upload(`${B}/kegiatan/${kR.id}/berkas`, { filename: `r${i}.pdf`, data: pdf(`r${i}`) })),
  )
  equal(urut(rB), '201,409', 'balapan batas berkas: satu 201, satu 409')
  equal(
    (
      await env.pool.query(
        'SELECT count(*)::int AS n FROM sdl_binfung_spip_berkas WHERE kegiatan_id=$1 AND ditarik_at IS NULL',
        [kR.id],
      )
    ).rows[0].n,
    20,
    'balapan batas berkas: tepat 20 aktif',
  )
  // Batas versi: berkas v1..v19 + dua versi paralel → tepat satu 201, tanpa 500 dari unique versi.
  const fR = json(await kelola.upload(`${B}/kegiatan/${k0.id}/berkas`, { filename: 'versi.pdf', data: pdf('v1') }))
  await env.pool.query(
    `INSERT INTO sdl_binfung_spip_berkas_versi(berkas_id,versi,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
    SELECT berkas_id,g,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by FROM sdl_binfung_spip_berkas_versi, generate_series(2,19) g
     WHERE berkas_id=$1::uuid AND versi=1`,
    [fR.id],
  )
  const rV = await Promise.all(
    [1, 2].map((i) => kelola.upload(`${K0}/berkas/${fR.id}/versi`, { filename: 'versi.pdf', data: pdf(`v20-${i}`) })),
  )
  equal(urut(rV), '201,409', 'balapan batas versi: satu 201, satu 409')
  // Batas kegiatan per tahun+organisasi+butir: 199 + dua POST paralel.
  await env.pool.query(
    `INSERT INTO sdl_binfung_spip_kegiatan(tahun,organisasi_id,butir_id,nama,klasifikasi,created_by,updated_by)
    SELECT 2030,$1::uuid,$2::uuid,'Isi batas '||g,'sprin',$3::uuid,$3::uuid FROM generate_series(1,199) g`,
    [org.id, bt.id, oleh],
  )
  const rK = await Promise.all(
    [1, 2].map((i) =>
      kelola.call(
        'POST',
        `${B}/kegiatan`,
        { tahun: 2030, organisasiId: org.id, butirId: bt.id, nama: `Balapan ${i}`, klasifikasi: 'sprin' },
        true,
      ),
    ),
  )
  equal(urut(rK), '201,409', 'balapan batas kegiatan: satu 201, satu 409')
  // Hapus organisasi ‖ kegiatan baru ke organisasi itu: (200 + 400) atau (409 master_terpakai + 201); tidak pernah 500 atau yatim.
  for (let i = 0; i < 3; i++) {
    const oR = item(
      await master.call('POST', `${B}/organisasi`, { nama: `Organisasi balapan ${i}`, jenis: 'dit' }, true),
    )
    const [hapus, baru] = await Promise.all([
      master.call('DELETE', `${B}/organisasi/${oR.id}?version=1`, null, true),
      kelola.call(
        'POST',
        `${B}/kegiatan`,
        { tahun: 2026, organisasiId: oR.id, butirId: bt.id, nama: `Balapan hapus ${i}`, klasifikasi: 'sprin' },
        true,
      ),
    ])
    truthy(
      (hapus.status === 200 && baru.status === 400) ||
        (hapus.status === 409 && hapus.text.includes('master_terpakai') && baru.status === 201),
      `balapan hapus organisasi ‖ kegiatan baru (${hapus.status} + ${baru.status})`,
    )
  }
  // Nonaktifkan butir ‖ kegiatan baru: tanpa 500; bila kegiatan 201 maka ia dibuat sebelum butir nonaktif.
  const bR = item(await master.call('POST', `${B}/uraian/${ur.id}/butir`, { nomor: 50, teks: 'Butir balapan' }, true))
  const [nonaktif, kBaru] = await Promise.all([
    master.call('PATCH', `${B}/butir/${bR.id}`, { aktif: false, version: 1 }, true),
    kelola.call(
      'POST',
      `${B}/kegiatan`,
      { tahun: 2026, organisasiId: org.id, butirId: bR.id, nama: 'Balapan nonaktif', klasifikasi: 'sprin' },
      true,
    ),
  ])
  truthy(
    nonaktif.status === 200 && [201, 409].includes(kBaru.status),
    `balapan nonaktifkan butir ‖ kegiatan baru (${nonaktif.status} + ${kBaru.status})`,
  )
  // Batas master: isi organisasi sampai 199, dua POST paralel.
  const nOrg = (await env.pool.query('SELECT count(*)::int AS n FROM sdl_binfung_spip_organisasi')).rows[0].n
  await env.pool.query(
    `INSERT INTO sdl_binfung_spip_organisasi(nama,jenis,created_by,updated_by)
    SELECT 'Isi batas organisasi '||g,'bag',$2::uuid,$2::uuid FROM generate_series(1,$1::int) g`,
    [199 - nOrg, users.master_r5h47.id],
  )
  const rM = await Promise.all(
    [1, 2].map((i) => master.call('POST', `${B}/organisasi`, { nama: `Organisasi ke-200 ${i}`, jenis: 'bag' }, true)),
  )
  equal(urut(rM), '201,409', 'balapan batas organisasi: satu 201, satu 409')
  contains(
    rM.find((r) => r.status === 409),
    'batas_master',
    'balapan batas organisasi: kode batas_master',
  )
  // D2: pemegang master saja tidak menerima jumlah kegiatan; kelola menerimanya.
  equal(
    json(await master.call('GET', `${B}/organisasi?tahun=2026`)).items.some((o) => Object.hasOwn(o, 'jumlahKegiatan')),
    false,
    'master saja: tanpa jumlahKegiatan',
  )
  truthy(
    json(await kelola.call('GET', `${B}/organisasi?tahun=2026`)).items.every((o) => Number.isInteger(o.jumlahKegiatan)),
    'kelola: jumlahKegiatan ada',
  )
  // D3: audit unduh mencatat id berkas.
  status(await baca.call('GET', `${K0}/berkas/${fR.id}/versi/1/berkas`), 200, 'unduh berkas kedua')
  status(await baca.call('GET', `${F0}/versi/1/berkas`), 200, 'unduh berkas pertama')
  const auBerkas = (
    await env.pool.query(
      `SELECT DISTINCT metadata->>'berkas' AS b FROM sdl_audit_events
    WHERE event_key='subbagbinfung.spip.berkas.download' AND subject_id=$1`,
      [k0.id.toLowerCase()],
    )
  ).rows.map((r) => r.b)
  truthy(
    auBerkas.includes(f0.id.toLowerCase()) && auBerkas.includes(fR.id.toLowerCase()),
    'audit unduh membawa id berkas yang berbeda',
  )
  // Pindah kegiatan: organisasi tidak ada → 400 tanpa jejak; butir aktif di bawah uraian nonaktif → 409.
  const kP = item(await buatKeg(kelola, 'Kegiatan dipindah'))
  const sebelumPindah = await hitung(env)
  status(
    await kelola.call('PATCH', `${B}/kegiatan/${kP.id}`, { organisasiId: PALSU, version: kP.version }, true),
    400,
    'pindah ke organisasi tidak ada',
  )
  equal(await hitung(env), sebelumPindah, 'pindah gagal tanpa jejak')
  const urN = item(await master.call('POST', `${B}/uraian`, { kode: '7.7', judul: 'Uraian akan nonaktif' }, true))
  const btN = item(
    await master.call(
      'POST',
      `${B}/uraian/${urN.id}/butir`,
      { nomor: 1, teks: 'Butir aktif di uraian nonaktif' },
      true,
    ),
  )
  status(
    await master.call('PATCH', `${B}/uraian/${urN.id}`, { aktif: false, version: 1 }, true),
    200,
    'nonaktifkan uraian',
  )
  contains(
    await kelola.call('PATCH', `${B}/kegiatan/${kP.id}`, { butirId: btN.id, version: kP.version }, true),
    'master_nonaktif',
    'pindah ke butir di uraian nonaktif → 409',
  )

  for (const [nama, sesi, role, path] of [
    ['kelola_r5h47', kelola, 'br_r5h47_kelola', `${B}/kegiatan?tahun=2026`],
    ['master_r5h47', master, 'br_r5h47_master', `${B}/organisasi`],
  ]) {
    const id = users[nama].id
    await env.pool.query(
      "UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1",
      [id],
    )
    try {
      status(await sesi.call('GET', path), 403, `${nama}: grant kedaluwarsa`)
    } finally {
      await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [id])
    }
    await env.pool.query('UPDATE sdl_roles SET is_active=FALSE WHERE role_key=$1', [role])
    try {
      status(await sesi.call('GET', path), 403, `${nama}: role nonaktif`)
    } finally {
      await env.pool.query('UPDATE sdl_roles SET is_active=TRUE WHERE role_key=$1', [role])
    }
    await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [id])
    try {
      status(await sesi.call('GET', path), 403, `${nama}: must_change_password`)
    } finally {
      await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [id])
    }
    status(await sesi.call('GET', path), 200, `${nama}: akun pulih`)
    await env.revokeGrants(id, role)
    status(await sesi.call('GET', path), 403, `${nama}: grant dicabut`)
  }
  status(await kelola.upload(`${K0}/berkas`, { filename: 'z.pdf', data: pdf('z') }), 403, 'grant dicabut: unggah')
  status(await kelola.call('GET', `${F0}/versi/1/berkas`), 403, 'grant dicabut: unduh')
  status(
    await master.call('POST', `${B}/organisasi`, { nama: 'Setelah dicabut', jenis: 'bag' }, true),
    403,
    'grant dicabut: master',
  )
}
