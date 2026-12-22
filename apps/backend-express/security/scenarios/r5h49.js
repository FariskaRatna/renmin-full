import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'

import sharp from 'sharp'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { createS3Client } from '../../src/storage/s3.js'
import { sapuSekali } from '../../src/storage/pembersih.js'
import { contains, equal, status, truthy } from '../assert.js'
import { Browser } from '../browser.js'
import { appS3, buatBucket, s3Cfg, sesiDi } from './r6c.js'
import { zip } from '../xlsx-uji.js'

const raw = (s) => Buffer.from(s, 'utf8')
const PALSU = '00000000-0000-4000-8000-000000000000'
const B = '/api/v1/subbagbinfung/peta-proses'
const P = { read: 'subbagbinfung.peta_proses.read', manage: 'subbagbinfung.peta_proses.manage' }
const pdf = (tag) =>
  Buffer.from(
    '%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
      `3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\n% ${tag}\ntrailer <</Root 1 0 R>>\n%%EOF\n`,
    'latin1',
  )
const gambar = (fmt, o = {}) =>
  sharp({ create: { width: o.w ?? 60, height: o.h ?? 40, channels: 3, background: { r: 20, g: 60, b: 120 } } })
    [fmt](o.opsi ?? {})
    .toBuffer()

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

async function hitung(env) {
  const out = {}
  for (const t of ['sdl_binfung_peta_proses', 'sdl_binfung_peta_proses_versi', 'sdl_binfung_peta_proses_riwayat'])
    out[t] = (await env.pool.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n
  out.audit = (
    await env.pool.query(
      "SELECT count(*)::int AS n FROM sdl_audit_events WHERE subject_type='subbagbinfung.peta_proses'",
    )
  ).rows[0].n
  out.version = (
    await env.pool.query('SELECT coalesce(sum(version),0)::int AS n FROM sdl_binfung_peta_proses')
  ).rows[0].n
  return JSON.stringify(out)
}

export async function verifyR5H49BinfungPetaProses({ env }) {
  const roles = {
    br_r5h49_kelola: [P.manage],
    br_r5h49_baca: [P.read],
    br_r5h49_penuh: [P.read, P.manage],
    br_r5h49_lain: ['subbagbinfung.spip.read', 'subbagbinfung.abk.read'],
  }
  for (const [role, perms] of Object.entries(roles)) {
    await env.createRole(role, role)
    await env.grantPermissions(role, perms)
  }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role, anggota, unitGrant] of [
    ['kelola_r5h49', 'br_r5h49_kelola', 'subbagbinfung', 'subbagbinfung'],
    ['baca_r5h49', 'br_r5h49_baca', 'subbagbinfung', 'subbagbinfung'],
    ['luar_r5h49', 'br_r5h49_penuh', 'subbagsumda', 'subbagsumda'],
    ['tanpaunit_r5h49', 'br_r5h49_penuh', 'subbagsumda', 'subbagbinfung'],
    ['lain_r5h49', 'br_r5h49_lain', 'subbagbinfung', 'subbagbinfung'],
  ]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, anggota)
    await env.grant(users[name].id, role, unitGrant, 'unit', { reason: 'Isolated R5H49 grant only' })
  }
  const anon = await env.newBrowser()
  const [kelola, baca, sLuar, sTanpaUnit, sLain] = await Promise.all(
    ['kelola_r5h49', 'baca_r5h49', 'luar_r5h49', 'tanpaunit_r5h49', 'lain_r5h49'].map((u) => env.newSession(u)),
  )
  const sa = await env.loginSuperadmin()
  const json = (r) => {
    try {
      return JSON.parse(r.text)
    } catch {
      throw new Error(`bukan JSON: HTTP ${r.status} ${r.text.slice(0, 200)}`)
    }
  }
  const item = (r) => {
    const j = json(r)
    if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 200)}`)
    return j.item
  }
  const kosong = '"canRead":false,"canManage":false'
  const tambah = (s, data, o = {}) =>
    s.upload(`${B}/`, {
      filename: o.filename ?? 'peta.png',
      data,
      fields: o.fields ?? { judul: o.judul ?? 'Peta proses pengadaan' },
      fieldsFirst: true,
      ...(o.csrf === false ? { csrf: false } : {}),
    })
  const ganti = (s, id, data, o = {}) =>
    s.upload(`${B}/${id}/versi`, {
      filename: o.filename ?? 'peta.pdf',
      data,
      ...(o.fields ? { fields: o.fields } : {}),
    })

  const PNG = await gambar('png')
  const JPG = await gambar('jpeg')
  const WEBP = await gambar('webp')
  const WEBPL = await gambar('webp', { opsi: { lossless: true } })
  const p0 = item(await tambah(kelola, PNG))
  equal(p0.berkas.tipe, 'png', 'peta PNG v1')
  const P0 = `${B}/${p0.id}`

  const semua = () => [
    ['R', 'GET', `${B}/`],
    ['R', 'GET', P0],
    ['R', 'GET', `${P0}/versi`],
    ['R', 'GET', `${P0}/versi/1/berkas`],
    ['R', 'GET', `${P0}/riwayat`],
    ['M', 'UPLOAD', `${B}/`],
    ['M', 'UPLOADV', `${P0}/versi`],
    ['M', 'PATCH', P0, { judul: 'Bajak judul', version: 1 }],
    ['M', 'POST', `${P0}/hapus`, { version: 1 }],
  ]
  const jalankan = (s, [, m, path, b]) =>
    m === 'UPLOAD'
      ? tambah(s, PNG)
      : m === 'UPLOADV'
        ? ganti(s, p0.id, pdf('x'))
        : s.call(m, path, b ?? null, m !== 'GET')
  const singkat = (p) => p.slice(B.length).replace(/[0-9a-f-]{36}/g, ':id') || '/'

  const g0 = await hitung(env)
  for (const e of semua().filter((x) => x[1] === 'GET')) status(await jalankan(anon, e), 401, `anonim ${singkat(e[2])}`)
  for (const e of semua()) status(await jalankan(sa, e), 403, `Superadmin ${e[1]} ${singkat(e[2])}`)
  const demo = await appLain(env, { demoSuperadminWorkspace: true })
  try {
    const b = await new Browser(demo.base).bootstrap()
    const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
    status(await b.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true), 200, 'login Superadmin demo')
    status(await b.call('GET', `${B}/`), 403, 'Superadmin demo daftar')
    contains(await b.call('GET', `${B}/capabilities`), kosong, 'Superadmin demo capabilities kosong')
  } finally {
    await demo.close()
  }
  for (const [s, label] of [
    [sLuar, 'grant unit lain'],
    [sTanpaUnit, 'tanpa keanggotaan unit'],
    [sLain, 'permission Binfung lain'],
  ]) {
    contains(await s.call('GET', `${B}/capabilities`), kosong, `${label}: capabilities kosong`)
    for (const e of semua()) status(await jalankan(s, e), 403, `${label}: ${e[1]} ${singkat(e[2])}`)
  }
  equal(await hitung(env), g0, 'penolakan guard tanpa jejak')

  contains(await baca.call('GET', `${B}/capabilities`), '"canRead":true,"canManage":false', 'capabilities baca')
  contains(
    await kelola.call('GET', `${B}/capabilities`),
    '"canRead":true,"canManage":true',
    'capabilities kelola (manage memberi baca)',
  )
  for (const e of semua())
    status(await jalankan(baca, e), e[0] === 'R' ? 200 : 403, `baca saja ${e[1]} ${singkat(e[2])}`)
  const m0 = await hitung(env)
  status(await tambah(baca, Buffer.alloc(11 << 20, 0x41)), 403, 'baca saja tambah 11 MB → 403 dahulu')
  status(await ganti(baca, p0.id, Buffer.alloc(11 << 20, 0x41)), 403, 'baca saja ganti 11 MB → 403 dahulu')
  equal(await hitung(env), m0, 'penolakan matriks tanpa jejak')

  for (const [label, data, filename] of [
    ['JPG', JPG, 'a.jpg'],
    ['JPEG', JPG, 'a.jpeg'],
    ['WEBP lossy', WEBP, 'a.webp'],
    ['WEBP lossless', WEBPL, 'a.webp'],
    ['PDF', pdf('p'), 'a.pdf'],
  ]) {
    const r = await tambah(kelola, data, { filename, judul: `Peta ${label}` })
    status(r, 201, `format sah ${label}`)
  }
  const b0 = await hitung(env)
  status(await tambah(kelola, PNG, { csrf: false }), 403, 'tambah tanpa CSRF')
  status(
    await kelola.call('PATCH', P0, { judul: 'Origin asing', version: 1 }, true, { origin: 'https://evil.example' }),
    403,
    'Origin asing',
  )
  status(await tambah(kelola, PNG, { fields: { judul: 'Peta', catatan: 'x' } }), 400, 'field multipart asing')
  status(await tambah(kelola, PNG, { fields: {} }), 400, 'judul kosong')
  status(await tambah(kelola, PNG, { fields: { judul: 'ab' } }), 400, 'judul < 3')
  status(await tambah(kelola, PNG, { fields: { judul: 'Peta ‮' } }), 400, 'judul bidi')
  status(await tambah(kelola, PNG, { fields: { constructor: 'x', judul: 'Peta' } }), 400, 'field bernama constructor')
  status(await kelola.call('PATCH', P0, { judul: 'Peta', version: 1, x: 1 }, true), 400, 'PATCH field asing')
  status(
    await kelola.call('PATCH', P0, raw('{"__proto__":{"a":1},"judul":"Peta x","version":1}'), true),
    400,
    '__proto__',
  )
  for (const qs of ['size=7', 'dihapus=ya', 'x=1'])
    status(await baca.call('GET', `${B}/?${qs}`), 400, `query daftar ${qs}`)
  status(await baca.call('GET', `${P0}?dihapus=1`), 400, 'query detail asing (T10)')
  status(await tambah(kelola, Buffer.alloc(11 << 20, 0x41)), 413, 'kelola 11 MB → 413')
  const webpPalsu = (() => {
    const x = Buffer.from(WEBP)
    x.write('WAVE', 8, 'latin1')
    return x
  })()
  const webpAnim = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#123' } })
    .webp()
    .toBuffer()
    .then((w) => {
      const vp8 = w.subarray(12)
      const x = Buffer.alloc(18)
      x.write('VP8X', 0, 'latin1')
      x.writeUInt32LE(10, 4)
      x[8] = 0x02
      x.writeUIntLE(19, 12, 3)
      x.writeUIntLE(19, 15, 3)
      const isi = Buffer.concat([x, vp8])
      const h = Buffer.alloc(12)
      h.write('RIFF', 0, 'latin1')
      h.writeUInt32LE(4 + isi.length, 4)
      h.write('WEBP', 8, 'latin1')
      return Buffer.concat([h, isi])
    })
  for (const [label, data, filename] of [
    ['SVG', raw('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'), 'a.svg'],
    ['HTML', raw('<script>alert(1)</script>'), 'a.html'],
    ['PNG bernama .webp', PNG, 'a.webp'],
    ['WEBP bernama .png', WEBP, 'a.png'],
    ['RIFF/WAVE bernama .webp', webpPalsu, 'a.webp'],
    ['WEBP animasi', webpAnim, 'a.webp'],
    ['WEBP + ZIP tempelan', Buffer.concat([WEBP, zip([{ name: 'a.txt', text: 'x' }])]), 'a.webp'],
    [
      'PNG + ZIP tempelan',
      Buffer.concat([PNG, zip([{ name: 'index.html', text: '<script>alert(1)</script>' }])]),
      'a.png',
    ],
    ['PDF palsu', raw('bukan pdf'), 'a.pdf'],
    ['polyglot PDF/ZIP', Buffer.concat([raw('%PDF-1.4\n%%EOF\n'), zip([{ name: 'a.txt', text: 'x' }])]), 'a.pdf'],
    ['GIF', raw('GIF89a\x01\x00\x01\x00\x00\x00\x00;'), 'a.gif'],
    ['nama bidi', PNG, 'a‮gnp.exe.png'],
    ['nama CRLF', PNG, 'a\r\nX: 1.png'],
  ]) {
    const r = await tambah(kelola, data, { filename })
    status(r, 400, `berkas: ${label}`)
    // CRLF di nama memutus header bagian multipart: ditolak lebih awal oleh pengurai (one_file_required).
    contains(r, label === 'nama CRLF' ? 'one_file_required' : 'invalid_file_type', `berkas: ${label} kode`)
  }
  // Review R5H49 D1–D3/D5/D7: multipart mentah (field ganda, berkas di field lain, > 20 field), dimensi, WEBP rusak, polyglot ekor/metadata.
  const BATAS = 'sdlR5h49Batas'
  const mentah = (s, path, bagian) =>
    s.call(
      'POST',
      path,
      Buffer.concat([
        ...bagian.map(([nama, isi, fn]) =>
          Buffer.concat([
            Buffer.from(
              `--${BATAS}\r\nContent-Disposition: form-data; name="${nama}"${fn ? `; filename="${fn}"` : ''}\r\n${fn ? 'Content-Type: application/octet-stream\r\n' : ''}\r\n`,
            ),
            Buffer.isBuffer(isi) ? isi : Buffer.from(isi),
            Buffer.from('\r\n'),
          ]),
        ),
        Buffer.from(`--${BATAS}--\r\n`),
      ]),
      true,
      { contentType: `multipart/form-data; boundary=${BATAS}` },
    )
  for (const [label, bagian, path] of [
    [
      'judul ganda',
      [
        ['judul', 'Peta satu'],
        ['judul', 'Peta dua'],
        ['file', PNG, 'a.png'],
      ],
      `${B}/`,
    ],
    [
      'catatan ganda',
      [
        ['catatan', 'a'],
        ['catatan', 'b'],
        ['file', pdf('c'), 'a.pdf'],
      ],
      `${P0}/versi`,
    ],
    [
      'berkas di field lain',
      [
        ['judul', 'Peta lain'],
        ['lampiran', PNG, 'b.png'],
        ['file', PNG, 'a.png'],
      ],
      `${B}/`,
    ],
    ['21 field', [...Array.from({ length: 21 }, () => ['judul', 'Peta']), ['file', PNG, 'a.png']], `${B}/`],
  ]) {
    const r = await mentah(kelola, path, bagian)
    status(r, 400, `multipart: ${label}`)
    contains(r, 'invalid_body', `multipart: ${label} kode`)
  }
  const crcT = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (b) => {
    let x = 0xffffffff
    for (const v of b) x = crcT[(x ^ v) & 0xff] ^ (x >>> 8)
    return (x ^ 0xffffffff) >>> 0
  }
  const chunkPng = (t, d) => {
    const l = Buffer.alloc(4)
    l.writeUInt32BE(d.length)
    const td = Buffer.concat([Buffer.from(t, 'latin1'), d])
    const c = Buffer.alloc(4)
    c.writeUInt32BE(crc(td))
    return Buffer.concat([l, td, c])
  }
  const sisip = (b, i, x) => Buffer.concat([b.subarray(0, i), x, b.subarray(i)])
  const acTL = Buffer.alloc(8)
  acTL.writeUInt32BE(2, 0)
  const zipKecil = zip([{ name: 'a.txt', text: 'x' }])
  const sisiBesar = await sharp({ create: { width: 16385, height: 1, channels: 3, background: '#fff' } })
    .png()
    .toBuffer()
  const pikselBesar = await sharp({ create: { width: 6400, height: 6400, channels: 3, background: '#fff' } })
    .png({ compressionLevel: 9 })
    .toBuffer()
  const webpChunkRaksasa = (() => {
    const x = Buffer.from(WEBP)
    x.writeUInt32LE(0xffffffff, 16)
    return x
  })()
  for (const [label, data, filename] of [
    ['PNG + ZIP + 1 byte', Buffer.concat([PNG, zipKecil, raw('x')]), 'a.png'],
    ['JPG + ZIP + 1 byte', Buffer.concat([JPG, zipKecil, raw('x')]), 'a.jpg'],
    ['PNG + HTML di ekor', Buffer.concat([PNG, raw('<html><script>alert(1)</script>')]), 'a.png'],
    ['APNG', sisip(PNG, PNG.indexOf(Buffer.from('IDAT')) - 4, chunkPng('acTL', acTL)), 'a.png'],
    ['PNG tEXt %PDF', sisip(PNG, 33, chunkPng('tEXt', Buffer.from('a\0%PDF-1.4 %%EOF', 'latin1'))), 'a.png'],
    ['PNG sisi 16385', sisiBesar, 'a.png'],
    ['PNG > 40 MP', pikselBesar, 'a.png'],
    ['WEBP chunk 0xFFFFFFFF', webpChunkRaksasa, 'a.webp'],
  ]) {
    const r = await tambah(kelola, data, { filename })
    status(r, 400, `berkas: ${label}`)
    contains(r, 'invalid_file_type', `berkas: ${label} kode`)
  }
  equal(await hitung(env), b0, 'penolakan bentuk/berkas tanpa jejak')

  const gv = json(await ganti(kelola, p0.id, pdf('v2'), { fields: { catatan: 'Revisi alur' } }))
  equal(gv.versi, 2, 'ganti berkas → v2')
  equal(gv.item.berkas.tipe, 'pdf', 'format boleh berbeda (K6)')
  truthy((await baca.call('GET', `${P0}/versi/1/berkas`)).body.equals(PNG), 'v1 byte-identik')
  truthy((await baca.call('GET', `${P0}/versi/terbaru/berkas`)).body.equals(pdf('v2')), 'terbaru = v2')
  const p1 = item(await tambah(kelola, JPG, { filename: 'b.jpg', judul: 'Peta kedua' }))
  const aud = async () =>
    (
      await env.pool.query(
        "SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='subbagbinfung.peta_proses.berkas.download'",
      )
    ).rows[0].n
  const a0 = await aud()
  for (const path of [
    `${B}/${p1.id}/versi/2/berkas`,
    `${P0}/versi/21/berkas`,
    `${P0}/versi/0/berkas`,
    `${P0}/versi/01/berkas`,
    `${P0}/versi/1e0/berkas`,
    `${B}/${PALSU}`,
    `${B}/${PALSU}/versi/1/berkas`,
    `${B}/${PALSU}/riwayat`,
    `${B}/bukan-uuid`,
  ])
    status(await baca.call('GET', path), 404, `IDOR/versi tak sah ${singkat(path)}`)
  equal(await aud(), a0, '404 tanpa audit unduh')
  const u = await baca.call('GET', `${P0}/versi/1/berkas`)
  equal(u.headers.get('content-type'), 'application/octet-stream', 'unduhan octet-stream')
  equal(u.headers.get('x-content-type-options'), 'nosniff', 'nosniff')
  equal(u.headers.get('content-security-policy'), 'sandbox', 'CSP sandbox')
  truthy(/^attachment/.test(u.headers.get('content-disposition') ?? ''), 'attachment')
  equal(/storage_key|"body"|sha256/.test((await baca.call('GET', P0)).text), false, 'detail tanpa kunci objek/isi')

  await env.pool.query(
    `INSERT INTO sdl_binfung_peta_proses_versi(peta_id,versi,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
    SELECT peta_id,g,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by FROM sdl_binfung_peta_proses_versi, generate_series(2,19) g
     WHERE peta_id=$1::uuid AND versi=1`,
    [p1.id],
  )
  const rV = await Promise.all([1, 2].map((i) => ganti(kelola, p1.id, pdf(`v20-${i}`))))
  equal(
    rV
      .map((r) => r.status)
      .sort()
      .join(','),
    '201,409',
    'balapan versi ke-20: satu 201, satu 409',
  )
  contains(
    await ganti(kelola, p1.id, Buffer.alloc(11 << 20, 0x41)),
    'batas_versi',
    'versi ke-21 berukuran 11 MB → 409 sebelum body',
  )
  const nP = (await env.pool.query('SELECT count(*)::int AS n FROM sdl_binfung_peta_proses')).rows[0].n
  await env.pool.query(
    `INSERT INTO sdl_binfung_peta_proses(judul,created_by,updated_by) SELECT 'Isi batas '||g,$2::uuid,$2::uuid FROM generate_series(1,$1::int) g`,
    [999 - nP, users.kelola_r5h49.id],
  )
  const rP = await Promise.all([1, 2].map((i) => tambah(kelola, PNG, { judul: `Peta ke-1000 ${i}` })))
  equal(
    rP
      .map((r) => r.status)
      .sort()
      .join(','),
    '201,409',
    'balapan peta ke-1000: satu 201, satu 409',
  )
  contains(
    await tambah(kelola, Buffer.alloc(11 << 20, 0x41)),
    'batas_peta',
    'peta ke-1001 berukuran 11 MB → 409 sebelum body',
  )
  // Isi batas dibuang lagi (baris sintetis tanpa versi) agar bagian berikutnya bisa menambah peta.
  await env.pool.query("DELETE FROM sdl_binfung_peta_proses WHERE judul LIKE 'Isi batas %'")

  let d0 = item(await baca.call('GET', P0))
  status(await kelola.call('POST', `${P0}/hapus`, { alasan: 'Uji', version: d0.version }, true), 200, 'hapus peta')
  d0 = item(await baca.call('GET', P0))
  equal(d0.dihapus, true, 'peta dihapus (soft)')
  const h0 = await hitung(env)
  for (const [label, r] of [
    ['ubah', await kelola.call('PATCH', P0, { judul: 'Setelah hapus', version: d0.version }, true)],
    ['hapus ulang', await kelola.call('POST', `${P0}/hapus`, { version: d0.version }, true)],
    ['ganti berkas', await ganti(kelola, p0.id, pdf('x'))],
    ['ganti 11 MB (sebelum body)', await ganti(kelola, p0.id, Buffer.alloc(11 << 20, 0x41))],
  ]) {
    status(r, 409, `peta dihapus: ${label}`)
    contains(r, 'sudah_dihapus', label)
  }
  equal(await hitung(env), h0, 'mutasi peta dihapus tanpa jejak')
  status(await baca.call('GET', `${P0}/versi/2/berkas`), 200, 'berkas peta dihapus tetap terunduh')

  const c = await env.pool.connect()
  try {
    for (const [label, q, args] of [
      [
        'tipe svg',
        `INSERT INTO sdl_binfung_peta_proses_versi(peta_id,versi,filename,tipe,size_bytes,sha256,storage_key,uploaded_by) VALUES($1,21,'a.svg','svg',1,repeat('a',64),'bf-pb/x',$2)`,
        [p1.id, users.kelola_r5h49.id],
      ],
      [
        'versi 21',
        `INSERT INTO sdl_binfung_peta_proses_versi(peta_id,versi,filename,tipe,size_bytes,sha256,storage_key,uploaded_by) VALUES($1,21,'a.png','png',1,repeat('a',64),'bf-pb/x',$2)`,
        [p1.id, users.kelola_r5h49.id],
      ],
      [
        'payload kosong',
        `INSERT INTO sdl_binfung_peta_proses_versi(peta_id,versi,filename,tipe,size_bytes,sha256,uploaded_by) VALUES($1,1,'a.png','png',1,repeat('a',64),$2)`,
        [PALSU, users.kelola_r5h49.id],
      ],
      [
        'ukuran 0',
        `INSERT INTO sdl_binfung_peta_proses(judul,created_by,updated_by) VALUES('ab',$1,$1)`,
        [users.kelola_r5h49.id],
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
      truthy(['23514', '23503'].includes(kode), `CHECK DB: ${label} (${kode})`)
    }
  } finally {
    c.release()
  }

  const tk = await appLain(env, { evidenceKey: null })
  try {
    const b = await new Browser(tk.base).bootstrap()
    await b.login('kelola_r5h49', 200)
    const r = await b.upload(`${B}/`, {
      filename: 'k.png',
      data: PNG,
      fields: { judul: 'Tanpa kunci' },
      fieldsFirst: true,
    })
    status(r, 503, 'tambah tanpa kunci evidence')
    contains(r, 'evidence_encryption_unavailable', 'kode')
    status(await b.call('GET', `${B}/${p1.id}/versi/1/berkas`), 503, 'unduh tanpa kunci evidence')
  } finally {
    await tk.close()
  }

  const s3 = s3Cfg({ bucket: 'sdl-sec-r5h49' })
  await buatBucket(s3)
  const appS = await appS3(env, s3, randomBytes(32))
  try {
    const kS = await sesiDi(appS.base, 'kelola_r5h49')
    const bS = await sesiDi(appS.base, 'baca_r5h49')
    const rS = await kS.upload(`${B}/`, {
      filename: 's3.webp',
      data: WEBP,
      fields: { judul: 'Peta mode s3' },
      fieldsFirst: true,
    })
    status(rS, 201, 's3: tambah WEBP')
    const idS = JSON.parse(rS.text).item.id
    const k = (
      await env.pool.query(
        'SELECT storage_key, body IS NULL AS tanpa_body FROM sdl_binfung_peta_proses_versi WHERE peta_id=$1',
        [idS],
      )
    ).rows[0]
    truthy(/^bf-pb\/[0-9a-f-]{36}$/.test(k.storage_key ?? '') && k.tanpa_body, `s3: kunci bf-pb (${k.storage_key})`)
    truthy(!(await bS.call('GET', `${B}/${idS}`)).text.includes('bf-pb/'), 's3: tanpa bocor')
    await sapuSekali({ pool: env.pool, client: createS3Client(s3), now: () => Date.now() + 25 * 3600_000 })
    truthy((await bS.call('GET', `${B}/${idS}/versi/1/berkas`)).body.equals(WEBP), 's3: selamat dari pembersih')
  } finally {
    await appS.close()
  }

  const { tipeBerkasDariIsi } = await import('../../src/modules/subbagbinfung/berkas-aman.js')
  const { detectFileType } = await import('../../src/http/multipart.js')
  equal(detectFileType(WEBP), '', '/unit-work (detectFileType) tidak mengenali WEBP')
  equal(await tipeBerkasDariIsi(WEBP, 'png'), '', 'WEBP tidak lolos sebagai PNG di menu lain')

  const BR = '/api/v1/beranda/peta-proses'
  await env.createRole('br_r5h49_urmin', 'br_r5h49_urmin')
  const uUr = await env.createUser('urmin_r5h49')
  await env.attachUnit(uUr.id, 'urmin')
  await env.grant(uUr.id, 'br_r5h49_urmin', 'urmin', 'unit', { reason: 'Isolated R5H49b grant only' })
  const uTg = await env.createUser('tanpagrant_r5h49')
  await env.attachUnit(uTg.id, 'urmin')
  const [sUr, sTg] = await Promise.all([env.newSession('urmin_r5h49'), env.newSession('tanpagrant_r5h49')])
  const auditBeranda = async () =>
    (
      await env.pool.query(
        "SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='subbagbinfung.peta_proses.beranda.download'",
      )
    ).rows[0].n
  const dB = await sUr.call('GET', `${BR}/?size=100`)
  status(dB, 200, 'beranda: akun Urmin tanpa hak peta melihat daftar')
  const jB = json(dB)
  truthy(
    jB.items.some((x) => x.id === p1.id),
    'beranda: peta aktif tampil',
  )
  truthy(!jB.items.some((x) => x.id === p0.id), 'beranda: peta dihapus tidak tampil')
  for (const k of [
    'uploadedByName',
    'createdByName',
    'dihapus',
    'dihapusAlasan',
    'catatan',
    'storage_key',
    'bf-pb/',
    'sha256',
  ])
    truthy(!dB.text.includes(k), `beranda: respons tanpa ${k}`)
  const aB0 = await auditBeranda()
  const uB = await sUr.call('GET', `${BR}/${p1.id}/berkas`)
  status(uB, 200, 'beranda: unduh versi terbaru')
  equal(uB.headers.get('content-type'), 'application/octet-stream', 'beranda: octet-stream')
  truthy(/^attachment/.test(uB.headers.get('content-disposition') ?? ''), 'beranda: attachment')
  equal(uB.headers.get('x-content-type-options'), 'nosniff', 'beranda: nosniff')
  truthy(/sandbox/.test(uB.headers.get('content-security-policy') ?? ''), 'beranda: CSP sandbox')
  truthy(/no-store/.test(uB.headers.get('cache-control') ?? ''), 'beranda: no-store')
  equal(await auditBeranda(), aB0 + 1, 'beranda: unduhan tercatat di audit')
  for (const [label, path] of [
    ['peta dihapus', `${BR}/${p0.id}/berkas`],
    ['id tak dikenal', `${BR}/${PALSU}/berkas`],
    ['versi lama', `${BR}/${p1.id}/versi/1/berkas`],
  ]) {
    status(await sUr.call('GET', path), 404, `beranda: ${label} → 404`)
  }
  equal(await auditBeranda(), aB0 + 1, 'beranda: 404 tanpa audit')
  status(await sUr.call('GET', `${B}/`), 403, 'beranda tidak membuka menu Subbagbinfung')
  status(
    await sUr.call('GET', `${B}/${p1.id}/versi/1/berkas`),
    403,
    'beranda tidak membuka versi lama lewat menu Subbagbinfung',
  )
  status(await sUr.call('GET', `${BR}/?dihapus=1`), 400, 'beranda: query asing')
  const hB = await hitung(env)
  for (const [m, path] of [
    ['POST', `${BR}/`],
    ['PATCH', `${BR}/${p1.id}`],
    ['POST', `${BR}/${p1.id}/hapus`],
    ['PUT', `${BR}/`],
    ['DELETE', `${BR}/`],
    ['PUT', `${BR}/${p1.id}/berkas`],
    ['DELETE', `${BR}/${p1.id}/berkas`],
    ['POST', `${BR}/${p1.id}/berkas`],
  ]) {
    status(
      await sUr.call(m, path, { judul: 'Bajak', version: 1 }, true),
      404,
      `beranda baca-saja: ${m} ${path.slice(BR.length) || '/'} tanpa rute`,
    )
  }
  equal(await hitung(env), hB, 'beranda: mutasi tanpa jejak')
  status(await anon.call('GET', `${BR}/`), 401, 'beranda: anonim')
  status(await sa.call('GET', `${BR}/`), 403, 'beranda: Superadmin')
  status(await sTg.call('GET', `${BR}/`), 403, 'beranda: anggota unit tanpa grant')
  status(await sTanpaUnit.call('GET', `${BR}/`), 403, 'beranda: grant di unit yang tidak diikuti')
  status(await sTg.call('GET', `${BR}/${p1.id}/berkas`), 403, 'beranda: unduh tanpa grant')
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [uUr.id])
  try {
    status(await sUr.call('GET', `${BR}/`), 403, 'beranda: must_change_password')
  } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [uUr.id])
  }
  await env.pool.query('UPDATE sdl_roles SET is_active=FALSE WHERE role_key=$1', ['br_r5h49_urmin'])
  try {
    status(await sUr.call('GET', `${BR}/`), 403, 'beranda: role nonaktif')
  } finally {
    await env.pool.query('UPDATE sdl_roles SET is_active=TRUE WHERE role_key=$1', ['br_r5h49_urmin'])
  }
  const aH = await auditBeranda()
  const hd = await sUr.call('HEAD', `${BR}/${p1.id}/berkas`, null, true)
  status(hd, 405, 'beranda: HEAD unduh → 405')
  equal(await auditBeranda(), aH, 'beranda: HEAD tanpa audit')
  for (const [label, qs] of [
    ['%', 'q=%25'],
    ['_', 'q=_'],
  ]) {
    const r = await sUr.call('GET', `${BR}/?${qs}`)
    status(r, 200, `beranda: cari ${label}`)
    equal(json(r).total, 0, `beranda: cari ${label} bukan wildcard`)
  }
  for (const [label, qs] of [
    ['q 101 karakter', `q=${'a'.repeat(101)}`],
    ['q ganda', 'q=a&q=b'],
    ['page 0', 'page=0'],
    ['page 100001', 'page=100001'],
    ['size 7', 'size=7'],
  ]) {
    const r = await sUr.call('GET', `${BR}/?${qs}`)
    status(r, 400, `beranda: ${label}`)
    contains(r, 'invalid_input', `beranda: ${label} kode`)
  }
  const p2 = item(await tambah(kelola, PNG, { judul: 'Peta beranda versi' }))
  status(await ganti(kelola, p2.id, JPG, { filename: 'v2.jpg' }), 201, 'peta beranda: versi 2')
  const d2 = json(await sUr.call('GET', `${BR}/?q=${encodeURIComponent('Peta beranda versi')}`)).items.find(
    (x) => x.id === p2.id,
  )
  equal(d2?.berkas.versi, 2, 'beranda: daftar menunjukkan versi terbaru')
  equal(d2?.berkas.tipe, 'jpg', 'beranda: tipe versi terbaru')
  const u2 = await sUr.call('GET', `${BR}/${p2.id}/berkas`)
  truthy(u2.status === 200 && u2.body.equals(JPG), 'beranda: unduh = byte versi 2')
  equal(
    (
      await env.pool.query(
        "SELECT metadata->>'versi' AS v FROM sdl_audit_events WHERE event_key='subbagbinfung.peta_proses.beranda.download' AND subject_id=$1 ORDER BY created_at DESC LIMIT 1",
        [p2.id],
      )
    ).rows[0]?.v,
    '2',
    'beranda: audit {versi:2}',
  )
  const { hakBeranda } = await import('../../src/modules/subbagbinfung/peta-proses.js')
  const hak = async (uid) => (await env.pool.query(`SELECT ${hakBeranda('$1')} AS ok`, [String(uid)])).rows[0].ok
  equal(await hak(uUr.id), true, 'predikat beranda: akun Urmin')
  const saId = env.users.get('sa_r2d5').id
  await env.pool.query("INSERT INTO sdl_user_units(user_id,unit_key) VALUES($1,'urmin') ON CONFLICT DO NOTHING", [saId])
  await env.grant(saId, 'br_r5h49_urmin', 'urmin', 'unit', { reason: 'Isolated R5H49b superadmin probe' })
  try {
    equal(await hak(saId), false, 'predikat beranda: Superadmin ber-grant tetap ditolak')
    const demoB = await appLain(env, { demoSuperadminWorkspace: true })
    try {
      const b = await new Browser(demoB.base).bootstrap()
      const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
      status(
        await b.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true),
        200,
        'login Superadmin demo (beranda)',
      )
      status(await b.call('GET', `${BR}/`), 403, 'beranda: Superadmin demo ber-grant daftar')
      status(await b.call('GET', `${BR}/${p1.id}/berkas`), 403, 'beranda: Superadmin demo ber-grant unduh')
    } finally {
      await demoB.close()
    }
  } finally {
    await env.revokeGrants(saId, 'br_r5h49_urmin')
    await env.pool.query("DELETE FROM sdl_user_units WHERE user_id=$1 AND unit_key='urmin'", [saId])
  }
  let grantSa = true
  try {
    await env.grant(uTg.id, 'superadmin', 'urmin', 'unit', { reason: 'Isolated R5H49b superadmin-role probe' })
  } catch {
    grantSa = false
  }
  if (grantSa) {
    try {
      status(await sTg.call('GET', `${BR}/`), 403, 'beranda: grant ber-role superadmin tidak dihitung')
    } finally {
      await env.revokeGrants(uTg.id, 'superadmin')
    }
  } else truthy(true, 'beranda: grant ber-role superadmin ditolak DB')
  await env.pool.query(
    "UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1",
    [uUr.id],
  )
  try {
    status(await sUr.call('GET', `${BR}/`), 403, 'beranda: grant kedaluwarsa')
  } finally {
    await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [uUr.id])
  }
  await env.pool.query("UPDATE sdl_org_units SET is_active=FALSE WHERE unit_key='urmin'")
  try {
    status(await sUr.call('GET', `${BR}/`), 403, 'beranda: unit nonaktif')
    equal(await hak(uUr.id), false, 'predikat beranda: unit nonaktif')
  } finally {
    await env.pool.query("UPDATE sdl_org_units SET is_active=TRUE WHERE unit_key='urmin'")
  }
  status(await sUr.call('GET', `${BR}/`), 200, 'beranda: akun pulih')
  await env.pool.query('UPDATE sdl_users SET is_active=FALSE WHERE id=$1', [uUr.id])
  try {
    status(await sUr.call('GET', `${BR}/`), 401, 'beranda: akun nonaktif daftar (sesi ditolak)')
    status(await sUr.call('GET', `${BR}/${p1.id}/berkas`), 401, 'beranda: akun nonaktif unduh (sesi ditolak)')
  } finally {
    await env.pool.query('UPDATE sdl_users SET is_active=TRUE WHERE id=$1', [uUr.id])
  }
  await env.revokeGrants(uUr.id, 'br_r5h49_urmin')
  status(await sUr.call('GET', `${BR}/`), 403, 'beranda: grant dicabut')

  const id = users.kelola_r5h49.id
  await env.pool.query(
    "UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1",
    [id],
  )
  try {
    status(await kelola.call('GET', `${B}/`), 403, 'grant kedaluwarsa')
  } finally {
    await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [id])
  }
  await env.pool.query('UPDATE sdl_roles SET is_active=FALSE WHERE role_key=$1', ['br_r5h49_kelola'])
  try {
    status(await kelola.call('GET', `${B}/`), 403, 'role nonaktif')
  } finally {
    await env.pool.query('UPDATE sdl_roles SET is_active=TRUE WHERE role_key=$1', ['br_r5h49_kelola'])
  }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [id])
  try {
    status(await kelola.call('GET', `${B}/`), 403, 'must_change_password')
  } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [id])
  }
  status(await kelola.call('GET', `${B}/`), 200, 'akun pulih')
  await env.revokeGrants(id, 'br_r5h49_kelola')
  status(await kelola.call('GET', `${B}/`), 403, 'grant dicabut')
  status(await tambah(kelola, PNG), 403, 'grant dicabut: tambah')
  status(await kelola.call('GET', `${B}/${p1.id}/versi/1/berkas`), 403, 'grant dicabut: unduh')
}
