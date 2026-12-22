import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { deflateSync } from 'node:zlib'

import { PDFDocument } from 'pdf-lib'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { createS3Client } from '../../src/storage/s3.js'
import { sapuSekali } from '../../src/storage/pembersih.js'
import { contains, equal, status, truthy } from '../assert.js'
import { Browser } from '../browser.js'
import { appS3, buatBucket, s3Cfg, sesiDi } from './r6c.js'
import { zip } from '../xlsx-uji.js'

const P = '/api/v1/subbagbinfung/perkasatfung'
const raw = (s) => Buffer.from(s, 'utf8')
const PROTO_ASLI = new Set(Object.getOwnPropertyNames(Object.prototype))
const pdf = (tag) =>
  Buffer.from(
    '%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
      `3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\n% ${tag}\ntrailer <</Root 1 0 R>>\n%%EOF\n`,
    'latin1',
  )
const PALSU = '00000000-0000-4000-8000-000000000000'
// K18: berkas uji minimal per tipe (isi yang diperiksa server: magic bytes / berkas inti ZIP).
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)])
const PNG = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(64, 1)])
const CT = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'
const office = (inti, ...lain) =>
  zip([
    { name: '[Content_Types].xml', text: CT },
    { name: inti, text: '<x/>' },
    ...lain.map((name) => ({ name, text: 'x' })),
  ])
const DOCX = office('word/document.xml')
const PPTX = office('ppt/presentation.xml')
const DOCX_MAKRO = office('word/document.xml', 'word/vbaProject.bin')
// Review K15–K20 S2: paket OOXML dengan isi entri tertentu.
const paket = (ct, inti, ...entri) =>
  zip([{ name: '[Content_Types].xml', text: ct }, { name: inti, text: '<x/>' }, ...entri])
const rels = (...r) => ({ name: 'word/_rels/document.xml.rels', text: `<Relationships>${r.join('')}</Relationships>` })
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
// Review K15–K20 S1: PDF kecil (±80 KB) yang ObjStm-nya mengembang ke 80 MB saat dimuat pdf-lib.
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
const TABEL = [
  'sdl_binfung_perkasatfung',
  'sdl_binfung_perkasatfung_tahap',
  'sdl_binfung_perkasatfung_lampiran',
  'sdl_binfung_perkasatfung_lampiran_versi',
  'sdl_binfung_perkasatfung_riwayat',
  'sdl_binfung_perkasatfung_rujukan',
]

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
  for (const t of TABEL) out[t] = (await env.pool.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n
  out.audit = (
    await env.pool.query(
      "SELECT count(*)::int AS n FROM sdl_audit_events WHERE subject_type='subbagbinfung.perkasatfung'",
    )
  ).rows[0].n
  return JSON.stringify(out)
}

export async function verifyR5H38BinfungPerkasatfung({ env }) {
  const R = 'subbagbinfung.perkasatfung.read'
  const M = 'subbagbinfung.perkasatfung.manage'
  const S = 'subbagbinfung.perkasatfung.sahkan'
  const roles = { br_r5h38_pengesah: [R, M, S], br_r5h38_kelola: [M], br_r5h38_baca: [R] }
  for (const [role, perms] of Object.entries(roles)) {
    await env.createRole(role, role)
    await env.grantPermissions(role, perms)
  }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role] of [
    ['pengesah_r5h38', 'br_r5h38_pengesah'],
    ['kelola_r5h38', 'br_r5h38_kelola'],
    ['baca_r5h38', 'br_r5h38_baca'],
  ]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagbinfung')
    await env.grant(users[name].id, role, 'subbagbinfung', 'unit', { reason: 'Isolated R5H38 grant only' })
  }
  // Pemegang semua permission, tetapi grant-nya di unit lain.
  const luar = await env.createUser('luar_r5h38')
  await env.attachUnit(luar.id, 'subbagsumda')
  await env.grant(luar.id, 'br_r5h38_pengesah', 'subbagsumda', 'unit', { reason: 'Isolated R5H38 grant only' })
  // Grant berskop subbagbinfung tetapi bukan anggota unit itu.
  const tanpaUnit = await env.createUser('tanpaunit_r5h38')
  await env.attachUnit(tanpaUnit.id, 'subbagsumda')
  await env.grant(tanpaUnit.id, 'br_r5h38_pengesah', 'subbagbinfung', 'unit', { reason: 'Isolated R5H38 grant only' })
  // Anggota Binfung pemegang manage, dengan `…sahkan` hanya lewat grant unit lain.
  const campur = await env.createUser('campur_r5h38')
  await env.attachUnit(campur.id, 'subbagbinfung')
  await env.grant(campur.id, 'br_r5h38_kelola', 'subbagbinfung', 'unit', { reason: 'Isolated R5H38 grant only' })
  await env.grant(campur.id, 'br_r5h38_pengesah', 'subbagsumda', 'unit', { reason: 'Isolated R5H38 grant only' })

  const anon = await env.newBrowser()
  const [pengesah, kelola, baca, sLuar, sTanpaUnit, sCampur] = await Promise.all(
    ['pengesah_r5h38', 'kelola_r5h38', 'baca_r5h38', 'luar_r5h38', 'tanpaunit_r5h38', 'campur_r5h38'].map((u) =>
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
  const dok = (id) => kelola.call('GET', `${P}/${id}`).then(json)
  const kosong = '"canRead":false,"canManage":false,"canSahkan":false'

  for (const path of [`${P}/capabilities`, P, `${P}/${PALSU}`, `${P}/${PALSU}/riwayat`])
    status(await anon.call('GET', path), 401, `anonim GET ${path}`)
  status(await anon.call('POST', P, { tentang: 'Uji' }, true), 401, 'anonim POST')
  for (const [m, path, b] of [
    ['GET', P],
    ['POST', P, { tentang: 'Perkasatfung Superadmin' }],
    ['POST', `${P}/${PALSU}/sahkan`, { version: 1 }],
  ]) {
    status(await sa.call(m, path, b ?? null, m !== 'GET'), 403, `Superadmin ${m} ${path}`)
  }
  const demo = await appLain(env, { demoSuperadminWorkspace: true })
  try {
    const b = await new Browser(demo.base).bootstrap()
    const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
    status(
      await b.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true),
      200,
      'login Superadmin di app demo',
    )
    status(await b.call('GET', P), 403, 'Superadmin demo GET')
    status(await b.call('POST', P, { tentang: 'Perkasatfung demo' }, true), 403, 'Superadmin demo POST')
    contains(await b.call('GET', `${P}/capabilities`), kosong, 'Superadmin demo capabilities kosong')
  } finally {
    await demo.close()
  }
  for (const [s, label] of [
    [sLuar, 'grant unit lain'],
    [sTanpaUnit, 'grant tanpa keanggotaan unit'],
  ]) {
    contains(await s.call('GET', `${P}/capabilities`), kosong, `${label}: capabilities kosong`)
    status(await s.call('GET', P), 403, `${label}: GET daftar`)
    status(await s.call('POST', P, { tentang: 'Perkasatfung luar' }, true), 403, `${label}: buat`)
  }

  let a = item(
    await kelola.call(
      'POST',
      P,
      {
        tentang: 'Tata Cara Uji Keamanan A',
        rujukan: [{ teks: 'UU No. 2 Tahun 2002' }, { teks: 'Perpol No. 7 Tahun 2023' }],
      },
      true,
    ),
  )
  const bDok = item(await kelola.call('POST', P, { tentang: 'Tata Cara Uji Keamanan B' }, true))
  equal(a.hierarki, 'perkadensus', 'hierarki diisi server')
  status(
    await kelola.call('POST', P, { tentang: 'Hierarki dari klien', hierarki: 'perpol' }, true),
    400,
    'hierarki dari klien ditolak',
  )
  status(await baca.call('POST', P, { tentang: 'Baca saja membuat' }, true), 403, 'baca saja buat')
  status(
    await baca.call('PATCH', `${P}/${a.id}`, { tentang: 'Diubah baca', version: a.version }, true),
    403,
    'baca saja ubah',
  )
  status(
    await baca.call(
      'POST',
      `${P}/${a.id}/tahapan`,
      { jenis: 'rapat', nama: 'Rapat baca', tanggal: '2026-03-01' },
      true,
    ),
    403,
    'baca saja tahapan',
  )
  status(await baca.call('DELETE', `${P}/${bDok.id}?version=${bDok.version}`, null, true), 403, 'baca saja hapus')
  status(await baca.call('GET', `${P}/${a.id}`), 200, 'baca saja detail')
  status(await baca.call('GET', `${P}/${a.id}/riwayat`), 200, 'baca saja riwayat')
  contains(
    await baca.call('GET', `${P}/capabilities`),
    '"canRead":true,"canManage":false,"canSahkan":false',
    'capabilities baca',
  )
  status(await kelola.call('GET', P), 200, 'kelola saja boleh membaca')
  contains(
    await kelola.call('GET', `${P}/capabilities`),
    '"canRead":true,"canManage":true,"canSahkan":false',
    'capabilities kelola',
  )
  contains(
    await pengesah.call('GET', `${P}/capabilities`),
    '"canRead":true,"canManage":true,"canSahkan":true',
    'capabilities pengesah',
  )
  contains(
    await sCampur.call('GET', `${P}/capabilities`),
    '"canRead":true,"canManage":true,"canSahkan":false',
    'sahkan dari grant unit lain tidak dihitung',
  )

  const t1 = item(
    await kelola.call(
      'POST',
      `${P}/${a.id}/tahapan`,
      { jenis: 'rapat', nama: 'Rapat pembahasan awal', tanggal: '2026-03-01' },
      true,
    ),
  )
  const tB = item(
    await kelola.call(
      'POST',
      `${P}/${bDok.id}/tahapan`,
      { jenis: 'naskah', nama: 'Penyusunan naskah B', tanggal: '2026-03-02' },
      true,
    ),
  )
  status(
    await baca.upload(`${P}/${a.id}/tahapan/${t1.id}/lampiran`, {
      filename: 'besar.pdf',
      data: Buffer.alloc(11 * 1024 * 1024, 0x41),
    }),
    403,
    'baca saja unggah > 10 MB → 403 dahulu',
  )
  status(
    await kelola.upload(`${P}/${a.id}/tahapan/${t1.id}/lampiran`, { filename: 'a.pdf', data: pdf('a'), csrf: false }),
    403,
    'unggah tanpa CSRF',
  )
  status(
    await kelola.upload(`${P}/${a.id}/tahapan/${t1.id}/lampiran`, {
      filename: 'a.pdf',
      data: raw('bukan pdf sama sekali'),
    }),
    400,
    'bukan PDF',
  )
  status(
    await kelola.upload(`${P}/${a.id}/tahapan/${t1.id}/lampiran`, {
      filename: 'a.pdf',
      data: raw('%PDF-1.4\n<script>alert(1)</script>'),
    }),
    400,
    'PDF tanpa %%EOF / tanpa halaman',
  )
  status(
    await kelola.upload(`${P}/${a.id}/tahapan/${t1.id}/lampiran`, {
      filename: 'a.pdf',
      data: Buffer.alloc(11 * 1024 * 1024, 0x41),
      fields: { jenis: 'notulen' },
    }),
    413,
    'kelola unggah > 10 MB → 413',
  )
  const jalur = json(
    await kelola.upload(`${P}/${a.id}/tahapan/${t1.id}/lampiran`, {
      filename: '../../etc/a.pdf',
      data: pdf('jalur'),
      fields: { jenis: 'notulen' },
    }),
  )
  equal(
    (
      await env.pool.query('SELECT filename FROM sdl_binfung_perkasatfung_lampiran_versi WHERE lampiran_id=$1', [
        jalur.id,
      ])
    ).rows[0].filename,
    'a.pdf',
    'path di nama berkas dibuang',
  )
  for (const nama of ['a".pdf', 'a‮fdp.exe.pdf', 'a.pdf.exe', 'a\r\nX-Evil: 1.pdf']) {
    status(
      await kelola.upload(`${P}/${a.id}/tahapan/${t1.id}/lampiran`, { filename: nama, data: pdf('n') }),
      400,
      `nama berkas berbahaya ${JSON.stringify(nama)}`,
    )
  }
  status(
    await kelola.upload(`${P}/${a.id}/tahapan/${t1.id}/lampiran`, {
      filename: 'a.pdf',
      data: pdf('a'),
      fields: { asing: 'x' },
    }),
    400,
    'field multipart asing',
  )
  status(
    await kelola.upload(`${P}/${a.id}/tahapan/${tB.id}/lampiran`, { filename: 'x.pdf', data: pdf('x') }),
    404,
    'unggah ke tahap dokumen lain (IDOR)',
  )
  const l1 = json(
    await kelola.upload(`${P}/${a.id}/tahapan/${t1.id}/lampiran`, {
      filename: 'Notulen Rapat.pdf',
      data: pdf('v1'),
      fields: { jenis: 'notulen', catatan: 'Versi awal' },
    }),
  )
  equal(l1.versi, 1, 'lampiran baru = versi 1')
  const lB = json(
    await kelola.upload(`${P}/${bDok.id}/tahapan/${tB.id}/lampiran`, { filename: 'b.pdf', data: pdf('b') }),
  )
  // Review D1: batas total lampiran per tahapan termasuk yang ditarik (siklus unggah-tarik tidak menumbuhkan disk tanpa batas).
  const tC = item(
    await kelola.call(
      'POST',
      `${P}/${bDok.id}/tahapan`,
      { jenis: 'naskah', nama: 'Uji batas lampiran', tanggal: '2026-03-03' },
      true,
    ),
  )
  await env.pool.query(
    `INSERT INTO sdl_binfung_perkasatfung_lampiran(tahap_id,created_by,ditarik_at,ditarik_by)
    SELECT $1::uuid,$2::uuid,now(),$2::uuid FROM generate_series(1,30)`,
    [tC.id, users.kelola_r5h38.id],
  )
  contains(
    await kelola.upload(`${P}/${bDok.id}/tahapan/${tC.id}/lampiran`, { filename: 'c.pdf', data: pdf('c') }),
    'batas_lampiran',
    '30 lampiran ditarik → unggah baru 409 batas_lampiran',
  )
  // Review K15–K20 S3: batas diputus SEBELUM body dibaca (11 MB → 409, bukan 413) dan tanpa objek tersimpan.
  contains(
    await kelola.upload(`${P}/${bDok.id}/tahapan/${tC.id}/lampiran`, {
      filename: 'c.pdf',
      data: Buffer.alloc(11 << 20, 0x41),
    }),
    'batas_lampiran',
    'S3: batas lampiran sebelum body dibaca',
  )
  status(
    await kelola.upload(`${P}/${a.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi`, {
      filename: 'Notulen Rapat.pdf',
      data: pdf('v2'),
      fields: { catatan: 'Setelah koreksi' },
    }),
    201,
    'ganti berkas → v2',
  )
  status(
    await kelola.upload(`${P}/${a.id}/tahapan/${t1.id}/lampiran/${lB.id}/versi`, { filename: 'x.pdf', data: pdf('x') }),
    404,
    'versi ke lampiran dokumen lain (IDOR)',
  )
  {
    // S3: lampiran dengan 20 versi → versi ke-21 ditolak sebelum body dibaca.
    const lV = json(
      await kelola.upload(`${P}/${bDok.id}/tahapan/${tB.id}/lampiran`, { filename: 'v.pdf', data: pdf('v') }),
    )
    await env.pool.query(
      `INSERT INTO sdl_binfung_perkasatfung_lampiran_versi(lampiran_id,versi,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
      SELECT lampiran_id,g,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by FROM sdl_binfung_perkasatfung_lampiran_versi, generate_series(2,20) g
       WHERE lampiran_id=$1::uuid AND versi=1`,
      [lV.id],
    )
    contains(
      await kelola.upload(`${P}/${bDok.id}/tahapan/${tB.id}/lampiran/${lV.id}/versi`, {
        filename: 'v.pdf',
        data: Buffer.alloc(11 << 20, 0x41),
      }),
      'batas_versi',
      'S3: batas versi sebelum body dibaca',
    )
  }
  // K15–K19: jenis lampiran dan tipe berkas. Penolakan terjadi sebelum objek/baris tersimpan (tanpa jejak).
  const LR = `${P}/${a.id}/tahapan/${t1.id}/lampiran`
  const LN = `${P}/${bDok.id}/tahapan/${tB.id}/lampiran`
  const sebelumJenis = await hitung(env)
  for (const [label, jalan, kode] of [
    ['rapat tanpa jenis', LR, { filename: 'a.pdf', data: pdf('j') }, 'jenis_lampiran_wajib'],
    ['jenis asing', LR, { filename: 'a.pdf', data: pdf('j'), fields: { jenis: 'umum' } }, 'jenis_lampiran_wajib'],
    [
      'jenis __proto__',
      LR,
      { filename: 'a.pdf', data: pdf('j'), fields: { jenis: 'toString' } },
      'jenis_lampiran_wajib',
    ],
    ['naskah dengan jenis', LN, { filename: 'a.pdf', data: pdf('j'), fields: { jenis: 'notulen' } }, 'invalid_body'],
    [
      'sprin berupa DOCX',
      LR,
      { filename: 'sprin.docx', data: DOCX, fields: { jenis: 'sprin' } },
      'tipe_tidak_sesuai_jenis',
    ],
    ['naskah berupa PNG', LN, { filename: 'naskah.png', data: PNG, fields: {} }, 'tipe_tidak_sesuai_jenis'],
    [
      'DOCX bermakro',
      LR,
      { filename: 'materi.docx', data: DOCX_MAKRO, fields: { jenis: 'materi' } },
      'invalid_file_type',
    ],
    ['PNG bernama .jpg', LR, { filename: 'foto.jpg', data: PNG, fields: { jenis: 'foto' } }, 'invalid_file_type'],
    [
      'PDF bernama .docx',
      LR,
      { filename: 'materi.docx', data: pdf('j'), fields: { jenis: 'materi' } },
      'invalid_file_type',
    ],
    ['ekstensi .docm', LR, { filename: 'materi.docm', data: DOCX, fields: { jenis: 'materi' } }, 'invalid_file_type'],
    [
      'ekstensi .html',
      LR,
      { filename: 'rujukan.html', data: raw('<script>alert(1)</script>'), fields: { jenis: 'rujukan' } },
      'invalid_file_type',
    ],
    [
      'ZIP biasa',
      LR,
      { filename: 'rujukan.docx', data: zip([{ name: 'a.txt', text: 'x' }]), fields: { jenis: 'rujukan' } },
      'invalid_file_type',
    ],
    // Review K15–K20 S1: bom dekompresi ObjStm (80 MB) ditolak sebelum pdf-lib; proses tetap hidup (uji berikutnya jalan).
    ['PDF bom ObjStm', LR, { filename: 'bom.pdf', data: pdfBom(), fields: { jenis: 'notulen' } }, 'invalid_file_type'],
    // Review K15–K20 S2: konten aktif Office selain nama vbaProject.bin.
    [
      'DOCX VBA berganti nama',
      LR,
      { filename: 'materi.docx', data: office('word/document.xml', 'word/x.bin'), fields: { jenis: 'materi' } },
      'invalid_file_type',
    ],
    [
      'DOCX Content_Types macroEnabled',
      LR,
      {
        filename: 'materi.docx',
        data: paket(
          '<Types><Override ContentType="application/vnd.ms-word.document.macroEnabled.main+xml"/></Types>',
          'word/document.xml',
        ),
        fields: { jenis: 'materi' },
      },
      'invalid_file_type',
    ],
    [
      'DOCX template jarak jauh',
      LR,
      {
        filename: 'materi.docx',
        data: paket(CT, 'word/document.xml', {
          name: 'word/_rels/settings.xml.rels',
          text: `<Relationships><Relationship Id="r1" Type="${REL}/attachedTemplate" Target="http://x/t.dotm" TargetMode="External"/></Relationships>`,
        }),
        fields: { jenis: 'materi' },
      },
      'invalid_file_type',
    ],
    [
      'DOCX gambar tertaut eksternal',
      LR,
      {
        filename: 'materi.docx',
        data: paket(
          CT,
          'word/document.xml',
          rels(`<Relationship Id="r1" Type="${REL}/image" Target="file:///x/a.png" TargetMode="External"/>`),
        ),
        fields: { jenis: 'materi' },
      },
      'invalid_file_type',
    ],
    [
      'PPTX objek OLE',
      LR,
      {
        filename: 'materi.pptx',
        data: office('ppt/presentation.xml', 'ppt/embeddings/oleObject1.bin'),
        fields: { jenis: 'materi' },
      },
      'invalid_file_type',
    ],
    [
      'XLSX tautan eksternal',
      LR,
      {
        filename: 'materi.xlsx',
        data: office('xl/workbook.xml', 'xl/externalLinks/externalLink1.xml'),
        fields: { jenis: 'materi' },
      },
      'invalid_file_type',
    ],
  ].map(([l, j, o, k]) => [l, () => kelola.upload(j, o), k])) {
    const r = await jalan()
    status(r, 400, `K18: ${label}`)
    contains(r, kode, `K18: ${label} kode`)
  }
  equal(await hitung(env), sebelumJenis, 'K18: penolakan jenis/tipe tanpa jejak')
  const foto = json(await kelola.upload(LR, { filename: 'Foto Rapat.jpg', data: JPG, fields: { jenis: 'foto' } }))
  equal(`${foto.jenis}/${foto.tipe}`, 'foto/jpg', 'K18: foto JPG diterima')
  equal(
    json(await kelola.upload(LR, { filename: 'Materi.pptx', data: PPTX, fields: { jenis: 'materi' } })).tipe,
    'pptx',
    'K18: materi PPTX diterima',
  )
  equal(
    json(await kelola.upload(LN, { filename: 'Naskah.docx', data: DOCX })).tipe,
    'docx',
    'K19: naskah Word diterima',
  )
  // S1/S2 tanpa salah tolak: PDF ber-ObjStm/XRef biasa, DOCX dengan hyperlink eksternal dan lembar Excel tertanam.
  const dObj = await PDFDocument.create()
  for (let k = 0; k < 3; k++) dObj.addPage().drawText(`Halaman ${k}`)
  equal(
    json(
      await kelola.upload(LR, {
        filename: 'Notulen ObjStm.pdf',
        data: Buffer.from(await dObj.save({ useObjectStreams: true })),
        fields: { jenis: 'notulen' },
      }),
    ).tipe,
    'pdf',
    'S1: PDF ber-ObjStm biasa diterima',
  )
  const docxSah = paket(
    CT,
    'word/document.xml',
    rels(`<Relationship Id="r1" Type="${REL}/hyperlink" Target="https://polri.go.id" TargetMode="External"/>`),
    { name: 'word/embeddings/Microsoft_Excel_Worksheet.xlsx', text: 'x' },
  )
  equal(
    json(await kelola.upload(LR, { filename: 'Materi Tautan.docx', data: docxSah, fields: { jenis: 'materi' } })).tipe,
    'docx',
    'S2: DOCX hyperlink + lembar tertanam diterima',
  )
  status(
    await kelola.upload(`${LR}/${foto.id}/versi`, { filename: 'f.png', data: PNG, fields: { jenis: 'materi' } }),
    400,
    'K15: versi tidak menerima jenis',
  )
  contains(
    await kelola.upload(`${LR}/${foto.id}/versi`, { filename: 'f.docx', data: DOCX }),
    'tipe_tidak_sesuai_jenis',
    'K15: versi foto tetap tipe foto',
  )
  status(await kelola.upload(`${LR}/${foto.id}/versi`, { filename: 'f.png', data: PNG }), 201, 'K15: versi foto PNG')
  const fotoUnduh = await baca.call('GET', `${LR}/${foto.id}/versi/1/berkas`)
  truthy(fotoUnduh.body.equals(JPG), 'K18: foto v1 byte-identik')
  equal(
    fotoUnduh.headers.get('content-type'),
    'application/octet-stream',
    'K18: gambar tetap diunduh sebagai octet-stream',
  )
  truthy(/^attachment/.test(fotoUnduh.headers.get('content-disposition') ?? ''), 'K18: gambar tetap attachment')
  const v1 = await baca.call('GET', `${P}/${a.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi/1/berkas`)
  status(v1, 200, 'versi lama tetap terunduh')
  truthy(v1.body.equals(pdf('v1')), 'v1 byte-identik')
  truthy(
    (await baca.call('GET', `${P}/${a.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi/terbaru/berkas`)).body.equals(
      pdf('v2'),
    ),
    'terbaru = v2',
  )
  for (const path of [
    `${P}/${bDok.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi/1/berkas`,
    `${P}/${a.id}/tahapan/${tB.id}/lampiran/${l1.id}/versi/1/berkas`,
    `${P}/${a.id}/tahapan/${t1.id}/lampiran/${lB.id}/versi/1/berkas`,
    `${P}/${bDok.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi`,
    `${P}/${a.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi/0/berkas`,
    `${P}/${a.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi/21/berkas`,
    `${P}/${a.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi/1e0/berkas`,
  ])
    status(await baca.call('GET', path), 404, `IDOR/versi tak sah ${path.slice(P.length)}`)
  status(
    await kelola.call('PATCH', `${P}/${bDok.id}/tahapan/${t1.id}`, { nama: 'Bajak', version: 1 }, true),
    404,
    'ubah tahap lewat dokumen lain (IDOR)',
  )
  status(
    await kelola.call('POST', `${P}/${bDok.id}/tahapan/${t1.id}/tarik`, { version: 1 }, true),
    404,
    'tarik tahap lewat dokumen lain (IDOR)',
  )
  status(
    await kelola.call('POST', `${P}/${bDok.id}/tahapan/${tB.id}/lampiran/${l1.id}/tarik`, {}, true),
    404,
    'tarik lampiran lewat tahap lain (IDOR)',
  )
  status(
    await sLuar.call('GET', `${P}/${a.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi/1/berkas`),
    403,
    'grant unit lain unduh',
  )
  status(
    await sa.call('GET', `${P}/${a.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi/1/berkas`),
    403,
    'Superadmin unduh',
  )
  const unduh = await baca.call('GET', `${P}/${a.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi/1/berkas`)
  equal(unduh.headers.get('content-security-policy'), 'sandbox', 'unduhan CSP sandbox')
  equal(unduh.headers.get('x-content-type-options'), 'nosniff', 'unduhan nosniff')
  truthy(!/[\r\n]/.test(unduh.headers.get('content-disposition') ?? ''), 'Content-Disposition tanpa CRLF')

  a = (await dok(a.id)).item
  status(
    await kelola.call('POST', `${P}/${a.id}/sahkan`, { version: a.version }, true),
    403,
    'manage tanpa sahkan → 403',
  )
  status(
    await sCampur.call('POST', `${P}/${a.id}/sahkan`, { version: a.version }, true),
    403,
    'sahkan dari grant unit lain → 403',
  )
  contains(
    await pengesah.call('POST', `${P}/${a.id}/sahkan`, { version: a.version }, true),
    'nomor_tahun_wajib',
    'sahkan tanpa nomor/tahun',
  )
  // Review D2: UUID huruf besar di URL tetap tercatat huruf kecil di audit.
  a = item(
    await kelola.call(
      'PATCH',
      `${P}/${a.id.toUpperCase()}`,
      { nomor: 'Perkadensus/01/2026', tahun: 2026, version: a.version },
      true,
    ),
  )
  equal(
    (
      await env.pool.query(
        "SELECT count(*)::int AS n FROM sdl_audit_events WHERE subject_type='subbagbinfung.perkasatfung' AND subject_id<>lower(subject_id)",
      )
    ).rows[0].n,
    0,
    'audit subject_id selalu huruf kecil',
  )
  status(
    await pengesah.call('POST', `${P}/${a.id}/sahkan`, { version: a.version - 1 }, true),
    409,
    'sahkan dengan version usang',
  )
  a = item(await pengesah.call('POST', `${P}/${a.id}/sahkan`, { version: a.version }, true))
  equal(a.status, 'sah', 'dokumen sah')

  const sebelum = await hitung(env)
  for (const [label, r] of [
    [
      'ubah identitas',
      await kelola.call('PATCH', `${P}/${a.id}`, { tentang: 'Diubah setelah sah', version: a.version }, true),
    ],
    ['hapus', await kelola.call('DELETE', `${P}/${a.id}?version=${a.version}`, null, true)],
    ['sahkan ulang', await pengesah.call('POST', `${P}/${a.id}/sahkan`, { version: a.version }, true)],
    [
      'ubah rujukan (R5H44)',
      await kelola.call(
        'PUT',
        `${P}/${a.id}/rujukan`,
        { rujukan: [{ teks: 'Setelah sah' }], version: a.version },
        true,
      ),
    ],
    [
      'tambah tahapan',
      await kelola.call(
        'POST',
        `${P}/${a.id}/tahapan`,
        { jenis: 'naskah', nama: 'Tahap setelah sah', tanggal: '2026-04-01' },
        true,
      ),
    ],
    [
      'ubah tahapan',
      await kelola.call('PATCH', `${P}/${a.id}/tahapan/${t1.id}`, { nama: 'Ubah setelah sah', version: 1 }, true),
    ],
    ['tarik tahapan', await kelola.call('POST', `${P}/${a.id}/tahapan/${t1.id}/tarik`, { version: 1 }, true)],
    [
      'lampiran baru',
      await kelola.upload(`${P}/${a.id}/tahapan/${t1.id}/lampiran`, { filename: 'c.pdf', data: pdf('c') }),
    ],
    [
      'versi baru',
      await kelola.upload(`${P}/${a.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi`, {
        filename: 'c.pdf',
        data: pdf('c'),
      }),
    ],
    ['tarik lampiran', await kelola.call('POST', `${P}/${a.id}/tahapan/${t1.id}/lampiran/${l1.id}/tarik`, {}, true)],
  ]) {
    status(r, 409, `setelah Sah: ${label}`)
    contains(r, 'perkasatfung_sah', `setelah Sah: ${label} kode`)
  }
  equal(await hitung(env), sebelum, 'percobaan mutasi setelah Sah tanpa jejak')
  status(
    await baca.call('GET', `${P}/${a.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi/1/berkas`),
    200,
    'unduh setelah Sah tetap boleh',
  )

  const sebelumBentuk = await hitung(env)
  status(await kelola.call('POST', P, { tentang: 'Tanpa CSRF' }, false), 403, 'buat tanpa CSRF')
  status(
    await kelola.call('POST', P, { tentang: 'Origin asing' }, true, { origin: 'https://evil.example' }),
    403,
    'buat Origin asing',
  )
  status(
    await kelola.call('POST', `${P}/${bDok.id}/tahapan/${tB.id}/tarik`, { version: 1 }, false),
    403,
    'tarik tanpa CSRF',
  )
  status(await kelola.call('POST', P, { tentang: 'Field asing', x: 1 }, true), 400, 'field asing')
  status(
    await kelola.call('POST', P, raw('{"__proto__":{"polluted":1},"tentang":"Proto"}'), true),
    400,
    'kunci __proto__',
  )
  status(
    await kelola.call('POST', P, { tentang: 'Rujukan panjang', rujukan: [{ teks: 'x'.repeat(501) }] }, true),
    400,
    'rujukan teks > 500 (R5H44)',
  )
  status(
    await kelola.call('POST', P, { tentang: 'Rujukan string', rujukan: 'UU No. 2' }, true),
    400,
    'rujukan bentuk lama (string)',
  )
  status(await kelola.call('POST', P, { tentang: 'Pembalik arah ‮' }, true), 400, 'karakter format tak terlihat')
  status(await kelola.call('POST', P, { tentang: 'Tahun salah', tahun: 1999 }, true), 400, 'tahun di luar rentang')
  // Review R5H44 D2: tiap butir sah (≤ 500 karakter), hanya ukuran body yang melanggar → harus invalid_body, bukan invalid_input.
  const besar = await kelola.call(
    'POST',
    P,
    { tentang: 'Body besar', rujukan: Array.from({ length: 300 }, () => ({ teks: 'x'.repeat(500) })) },
    true,
  )
  status(besar, 400, 'body JSON > 128 KB (R5H44 R7)')
  contains(besar, 'invalid_body', 'body JSON > 128 KB kode invalid_body')
  status(
    await kelola.call(
      'POST',
      `${P}/${bDok.id}/tahapan`,
      { jenis: 'naskah', nama: 'Body besar', tanggal: '2026-03-01', catatan: 'x'.repeat(33000) },
      true,
    ),
    400,
    'body tahapan > 32 KB',
  )
  status(
    await kelola.call(
      'POST',
      `${P}/${bDok.id}/tahapan`,
      { jenis: 'lain', nama: 'Jenis lain', tanggal: '2026-03-01' },
      true,
    ),
    400,
    'jenis tahapan lain',
  )
  status(
    await kelola.call('PATCH', `${P}/${bDok.id}/tahapan/${tB.id}`, { jenis: 'rapat', version: 1 }, true),
    400,
    'jenis tahapan tidak bisa diubah',
  )
  for (const qs of ['size=7', 'page=0', 'status=draft', 'tahun=99', 'x=1', 'q=a&q=b'])
    status(await kelola.call('GET', `${P}?${qs}`), 400, `query daftar ${qs}`)
  status(await kelola.call('GET', `${P}/${bDok.id}?ditarik=ya`), 400, 'query detail')
  equal(await hitung(env), sebelumBentuk, 'percobaan yang ditolak tanpa jejak')
  equal(
    Object.getOwnPropertyNames(Object.prototype)
      .filter((x) => !PROTO_ASLI.has(x))
      .join(','),
    '',
    'prototipe Object tidak tercemar',
  )
  for (const path of [P, `${P}/${a.id}`, `${P}/${a.id}/riwayat`, `${P}/capabilities`])
    equal((await baca.call('GET', path)).headers.get('cache-control'), 'no-store', `no-store ${path}`)
  equal(
    /storage_key|"body"|sha256/.test((await baca.call('GET', `${P}/${a.id}`)).text),
    false,
    'detail tanpa kunci objek/isi berkas',
  )

  const tanpaKunci = await appLain(env, { evidenceKey: null })
  try {
    const b = await new Browser(tanpaKunci.base).bootstrap()
    await b.login('kelola_r5h38', 200)
    const r = await b.upload(`${P}/${bDok.id}/tahapan/${tB.id}/lampiran`, { filename: 'k.pdf', data: pdf('k') })
    status(r, 503, 'unggah tanpa kunci evidence')
    contains(r, 'evidence_encryption_unavailable', 'kode enkripsi tidak tersedia')
    status(
      await b.call('GET', `${P}/${a.id}/tahapan/${t1.id}/lampiran/${l1.id}/versi/1/berkas`),
      503,
      'unduh tanpa kunci evidence (fail-closed)',
    )
  } finally {
    await tanpaKunci.close()
  }

  const s3 = s3Cfg({ bucket: 'sdl-sec-r5h38' })
  await buatBucket(s3)
  const appS = await appS3(env, s3, randomBytes(32))
  try {
    const kS = await sesiDi(appS.base, 'kelola_r5h38')
    const bS = await sesiDi(appS.base, 'baca_r5h38')
    const dS = json(await kS.call('POST', P, { tentang: 'Perkasatfung mode s3' }, true)).item
    const tS = json(
      await kS.call(
        'POST',
        `${P}/${dS.id}/tahapan`,
        { jenis: 'naskah', nama: 'Naskah mode s3', tanggal: '2026-05-01' },
        true,
      ),
    ).item
    const lS = json(
      await kS.upload(`${P}/${dS.id}/tahapan/${tS.id}/lampiran`, { filename: 's3.pdf', data: pdf('s3-v1') }),
    )
    status(
      await kS.upload(`${P}/${dS.id}/tahapan/${tS.id}/lampiran/${lS.id}/versi`, {
        filename: 's3.pdf',
        data: pdf('s3-v2'),
      }),
      201,
      's3: versi 2',
    )
    const kunci = (
      await env.pool.query(
        'SELECT storage_key FROM sdl_binfung_perkasatfung_lampiran_versi WHERE lampiran_id=$1 ORDER BY versi',
        [lS.id],
      )
    ).rows.map((r) => r.storage_key)
    equal(kunci.length, 2, 's3: dua versi')
    for (const k of kunci) truthy(/^bf-ps\/[0-9a-f-]{36}$/.test(k ?? ''), `s3: kunci objek bf-ps (${k})`)
    for (const path of [
      `${P}/${dS.id}`,
      `${P}/${dS.id}/riwayat`,
      `${P}/${dS.id}/tahapan/${tS.id}/lampiran/${lS.id}/versi`,
    ]) {
      const t = (await bS.call('GET', path)).text
      truthy(
        !t.includes('bf-ps/') && !t.includes(s3.bucket) && !t.includes(new URL(s3.endpoint).host),
        `s3: tanpa bocor ${path.slice(P.length)}`,
      )
    }
    status(
      await kS.call(
        'POST',
        `${P}/${dS.id}/tahapan/${tS.id}/lampiran/${lS.id}/tarik`,
        { alasan: 'Uji pembersih' },
        true,
      ),
      200,
      's3: tarik lampiran',
    )
    await sapuSekali({ pool: env.pool, client: createS3Client(s3), now: () => Date.now() + 25 * 3600_000 })
    truthy(
      (await bS.call('GET', `${P}/${dS.id}/tahapan/${tS.id}/lampiran/${lS.id}/versi/1/berkas`)).body.equals(
        pdf('s3-v1'),
      ),
      's3: v1 lampiran ditarik selamat dari pembersih',
    )
    truthy(
      (await bS.call('GET', `${P}/${dS.id}/tahapan/${tS.id}/lampiran/${lS.id}/versi/2/berkas`)).body.equals(
        pdf('s3-v2'),
      ),
      's3: v2 selamat dari pembersih',
    )
    const sLuarS = await sesiDi(appS.base, 'luar_r5h38')
    status(
      await sLuarS.call('GET', `${P}/${dS.id}/tahapan/${tS.id}/lampiran/${lS.id}/versi/1/berkas`),
      403,
      's3: grant unit lain unduh',
    )
  } finally {
    await appS.close()
  }

  const id = users.kelola_r5h38.id
  await env.pool.query(
    "UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1",
    [id],
  )
  try {
    status(await kelola.call('GET', P), 403, 'grant kedaluwarsa')
  } finally {
    await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [id])
  }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='br_r5h38_kelola'")
  try {
    status(await kelola.call('GET', P), 403, 'role nonaktif')
  } finally {
    await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='br_r5h38_kelola'")
  }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [id])
  try {
    status(await kelola.call('GET', P), 403, 'must_change_password')
  } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [id])
  }
  status(await kelola.call('GET', P), 200, 'akun pulih')
  const ps = users.pengesah_r5h38.id
  await env.revokeGrants(ps, 'br_r5h38_pengesah')
  const bBaru = (await dok(bDok.id)).item
  status(
    await pengesah.call('POST', `${P}/${bDok.id}/sahkan`, { version: bBaru.version }, true),
    403,
    'grant pengesah dicabut: sahkan',
  )
  await env.revokeGrants(id, 'br_r5h38_kelola')
  status(await kelola.call('GET', P), 403, 'grant dicabut')
  status(
    await kelola.upload(`${P}/${bDok.id}/tahapan/${tB.id}/lampiran`, { filename: 'z.pdf', data: pdf('z') }),
    403,
    'grant dicabut: unggah',
  )
}
