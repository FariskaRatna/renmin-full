import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { createS3Client } from '../../src/storage/s3.js'
import { sapuSekali } from '../../src/storage/pembersih.js'
import { bukuAbk, dataAbk } from '../../src/modules/subbagbinfung/abk-buku-contoh.js'
import { contains, equal, status, truthy } from '../assert.js'
import { Browser } from '../browser.js'
import { appS3, buatBucket, s3Cfg, sesiDi } from './r6c.js'
import { zip } from '../xlsx-uji.js'

const raw = (s) => Buffer.from(s, 'utf8')
const PALSU = '00000000-0000-4000-8000-000000000000'
const B = '/api/v1/subbagbinfung/abk'
const P = { read: 'subbagbinfung.abk.read', impor: 'subbagbinfung.abk.impor' }
const CT = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'
const office = (...lain) =>
  zip([
    { name: '[Content_Types].xml', text: CT },
    { name: 'xl/workbook.xml', text: '<x/>' },
    ...lain.map((name) => ({ name, text: 'x' })),
  ])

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
  for (const t of ['sdl_binfung_abk_impor', 'sdl_binfung_abk_baris'])
    out[t] = (await env.pool.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n
  out.audit = (
    await env.pool.query("SELECT count(*)::int AS n FROM sdl_audit_events WHERE subject_type='subbagbinfung.abk'")
  ).rows[0].n
  out.version = (await env.pool.query('SELECT coalesce(sum(version),0)::int AS n FROM sdl_binfung_abk_impor')).rows[0].n
  return JSON.stringify(out)
}

export async function verifyR5H48BinfungAbk({ env }) {
  const roles = {
    br_r5h48_penuh: [P.read, P.impor],
    br_r5h48_baca: [P.read],
    br_r5h48_imporsaja: [P.impor],
    br_r5h48_lain: ['subbagbinfung.spip.read', 'subbagbinfung.spip.manage', 'subbagbinfung.perkasatfung.read'],
  }
  for (const [role, perms] of Object.entries(roles)) {
    await env.createRole(role, role)
    await env.grantPermissions(role, perms)
  }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role, anggota, unitGrant] of [
    ['penuh_r5h48', 'br_r5h48_penuh', 'subbagbinfung', 'subbagbinfung'],
    ['baca_r5h48', 'br_r5h48_baca', 'subbagbinfung', 'subbagbinfung'],
    ['imporsaja_r5h48', 'br_r5h48_imporsaja', 'subbagbinfung', 'subbagbinfung'],
    ['luar_r5h48', 'br_r5h48_penuh', 'subbagsumda', 'subbagsumda'],
    ['tanpaunit_r5h48', 'br_r5h48_penuh', 'subbagsumda', 'subbagbinfung'],
    ['lain_r5h48', 'br_r5h48_lain', 'subbagbinfung', 'subbagbinfung'],
  ]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, anggota)
    await env.grant(users[name].id, role, unitGrant, 'unit', { reason: 'Isolated R5H48 grant only' })
  }
  const anon = await env.newBrowser()
  const [penuh, baca, imporSaja, sLuar, sTanpaUnit, sLain] = await Promise.all(
    ['penuh_r5h48', 'baca_r5h48', 'imporsaja_r5h48', 'luar_r5h48', 'tanpaunit_r5h48', 'lain_r5h48'].map((u) =>
      env.newSession(u),
    ),
  )
  const sa = await env.loginSuperadmin()
  const json = (r) => {
    try {
      return JSON.parse(r.text)
    } catch {
      throw new Error(`bukan JSON: HTTP ${r.status} ${r.text.slice(0, 200)}`)
    }
  }
  const kosong = '"canRead":false,"canImpor":false'

  const pratinjau = (s, buf, o = {}) =>
    s.upload(`${B}/impor?mode=pratinjau`, {
      filename: o.filename ?? 'Rekap ABK.xlsx',
      data: buf,
      ...(o.fields ? { fields: o.fields } : {}),
      ...(o.csrf === false ? { csrf: false } : {}),
    })
  const simpan = (s, buf, p, o = {}) =>
    s.upload(`${B}/impor?mode=simpan&sidik=${p.sidik}&harap=${encodeURIComponent(p.harap)}`, {
      filename: o.filename ?? 'Rekap ABK.xlsx',
      data: buf,
    })
  const imporPenuh = async (s, buf) => {
    const p = json(await pratinjau(s, buf))
    const r = await simpan(s, buf, p)
    status(r, 201, `simpan snapshot (${p.periode?.teks})`)
    return json(r).item
  }

  const buf0 = bukuAbk()
  const s0 = await imporPenuh(penuh, buf0)
  equal(s0.jumlahBaris, 46, '46 kesatuan tersimpan')
  equal(s0.jumlahKelompok, 4, '4 kelompok tersimpan')
  const I0 = `${B}/impor/${s0.id}`

  const semua = () => [
    ['R', 'GET', `${B}/impor`],
    ['R', 'GET', I0],
    ['R', 'GET', `${I0}/berkas`],
    ['I', 'UPLOAD', `${B}/impor?mode=pratinjau`],
    ['I', 'UPLOAD', `${B}/impor?mode=simpan&sidik=${'a'.repeat(64)}&harap=1.1.0.${'b'.repeat(16)}`],
    ['I', 'POST', `${I0}/hapus`, { version: 1 }],
  ]
  const jalankan = (s, [, m, path, b]) =>
    m === 'UPLOAD' ? s.upload(path, { filename: 'x.xlsx', data: buf0 }) : s.call(m, path, b ?? null, m !== 'GET')
  const singkat = (p) =>
    p
      .slice(B.length)
      .replace(/[0-9a-f-]{36}/g, ':id')
      .replace(/sidik=[^&]+&harap=.+$/, 'sidik&harap')

  const g0 = await hitung(env)
  for (const e of semua().filter((x) => x[1] === 'GET')) status(await jalankan(anon, e), 401, `anonim ${singkat(e[2])}`)
  status(await anon.call('GET', `${B}/capabilities`), 401, 'anonim capabilities')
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
    status(await b.call('GET', `${B}/impor`), 403, 'Superadmin demo daftar')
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
  equal(await hitung(env), g0, 'penolakan guard tanpa jejak')

  contains(await baca.call('GET', `${B}/capabilities`), '"canRead":true,"canImpor":false', 'capabilities baca')
  contains(
    await imporSaja.call('GET', `${B}/capabilities`),
    '"canRead":false,"canImpor":false',
    'impor tanpa read: tidak bisa apa-apa',
  )
  contains(await penuh.call('GET', `${B}/capabilities`), '"canRead":true,"canImpor":true', 'capabilities penuh')
  for (const e of semua())
    status(await jalankan(baca, e), e[0] === 'R' ? 200 : 403, `baca saja ${e[1]} ${singkat(e[2])}`)
  const m0 = await hitung(env)
  for (const e of semua()) status(await jalankan(imporSaja, e), 403, `impor tanpa read ${e[1]} ${singkat(e[2])}`)
  for (const s of [baca, imporSaja])
    status(
      await s.upload(`${B}/impor?mode=pratinjau`, { filename: 'besar.xlsx', data: Buffer.alloc(6 << 20, 0x41) }),
      403,
      'tanpa hak lengkap + 6 MB → 403 dahulu',
    )
  equal(await hitung(env), m0, 'penolakan matriks tanpa jejak')

  const p1 = await hitung(env)
  const buf1 = bukuAbk({ periode: '2026/1 - 2026/12', judul: 'SI ABK Presisi - Laporan | Rekap ABK 2026 Des' })
  const pr = json(await pratinjau(penuh, buf1))
  truthy(pr.bisaDisimpan && pr.baris.length === 46 && pr.galat.length === 0, 'pratinjau berkas sah')
  truthy(
    pr.baris.every((b) => !Object.hasOwn(b, 'teks')) &&
      !Object.hasOwn(pr.total, 'teks') &&
      !/storage_key|"body"/.test(JSON.stringify(pr)),
    'pratinjau tanpa kolom internal',
  )
  equal(pr.pembanding?.id, s0.id, 'pembanding = snapshot aktif terbaru')
  equal(await hitung(env), p1, 'pratinjau tanpa jejak (DB, audit)')
  contains(await pratinjau(penuh, buf0), '"duplikat":{', 'berkas identik ditandai duplikat')
  contains(
    await simpan(penuh, buf0, json(await pratinjau(penuh, buf0))),
    'sudah_diimpor',
    'simpan berkas identik → 409',
  )
  status(
    await simpan(penuh, buf1, { sidik: pr.sidik.replace(/^./, (c) => (c === 'a' ? 'b' : 'a')), harap: pr.harap }),
    409,
    'sidik tidak cocok → 409 berkas_berubah',
  )
  contains(
    await simpan(penuh, buf1, { sidik: pr.sidik, harap: pr.harap.replace(/.$/, (c) => (c === '0' ? '1' : '0')) }),
    'pratinjau_kedaluwarsa',
    'harap usang → 409',
  )
  equal(await hitung(env), p1, 'simpan yang ditolak tanpa jejak')
  status(await penuh.upload(`${B}/impor?mode=pratinjau&x=1`, { filename: 'a.xlsx', data: buf1 }), 400, 'query asing')
  status(await penuh.upload(`${B}/impor?mode=hapus`, { filename: 'a.xlsx', data: buf1 }), 400, 'mode tak dikenal')
  status(
    await penuh.upload(`${B}/impor?mode=simpan&sidik=xyz&harap=1`, { filename: 'a.xlsx', data: buf1 }),
    400,
    'sidik/harap tidak sah',
  )
  status(await pratinjau(penuh, buf1, { fields: { catatan: 'x' } }), 400, 'field multipart asing')
  status(await pratinjau(penuh, buf1, { csrf: false }), 403, 'pratinjau tanpa CSRF')
  status(
    await penuh.call('POST', `${I0}/hapus`, { version: 1 }, true, { origin: 'https://evil.example' }),
    403,
    'hapus Origin asing',
  )
  status(await pratinjau(penuh, Buffer.alloc(6 << 20, 0x41)), 413, 'berkas > 5 MB → 413')
  for (const qs of ['size=7', 'ditarik=ya', 'tahun=26', 'x=1'])
    status(await baca.call('GET', `${B}/impor?${qs}`), 400, `query daftar ${qs}`)
  status(await baca.call('GET', `${I0}?x=1`), 400, 'query detail asing')
  status(await penuh.call('POST', `${I0}/hapus`, { version: 1, x: 1 }, true), 400, 'body hapus asing')
  status(await penuh.call('POST', `${I0}/hapus`, raw('{"__proto__":{"a":1},"version":1}'), true), 400, '__proto__')
  status(await penuh.call('POST', `${I0}/hapus`, { version: 1 }, false), 403, 'hapus tanpa CSRF')

  const b4 = await hitung(env)
  for (const [label, o, harapKode] of [
    ['bukan xlsx', { data: raw('bukan zip') }, 'invalid_file_type'],
    ['polyglot PDF+zip', { data: Buffer.concat([raw('%PDF-1.4\n%%EOF\n'), buf1]) }, 'invalid_file_type'],
    ['xlsx bermakro', { data: office('xl/vbaProject.bin') }, 'invalid_file_type'],
    ['externalLinks', { data: office('xl/externalLinks/externalLink1.xml') }, 'invalid_file_type'],
    ['ekstensi .xlsm', { data: buf1, filename: 'a.xlsm' }, 'invalid_file_type'],
    ['nama berkas berbahaya', { data: buf1, filename: 'a‮xslx.exe.xlsx' }, 'invalid_file_type'],
    [
      'workbook tanpa sheet',
      {
        data: zip([
          { name: '[Content_Types].xml', text: CT },
          { name: 'xl/workbook.xml', text: '<workbook><sheets/></workbook>' },
        ]),
      },
      'sheet_tidak_sah',
    ],
  ]) {
    const r = await pratinjau(penuh, o.data, { filename: o.filename })
    status(r, 400, `berkas: ${label}`)
    if (harapKode) contains(r, harapKode, `berkas: ${label} kode`)
  }
  const dtd = zip([
    { name: '[Content_Types].xml', text: CT },
    {
      name: 'xl/workbook.xml',
      text: '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;">]><workbook><sheets><sheet name="A" r:id="rId1"/></sheets></workbook>',
    },
  ])
  status(await pratinjau(penuh, dtd), 400, 'entitas/DTD tidak diekspansi')
  const ps = await pratinjau(penuh, office('xl/printerSettings/printerSettings1.bin'))
  truthy(
    ps.status === 400 && !ps.text.includes('invalid_file_type'),
    `printerSettings bawaan tidak ditolak sebagai berkas berbahaya (${ps.text.slice(0, 80)})`,
  )
  contains(
    await pratinjau(penuh, office('xl/printerSettings/evil.bin')),
    'invalid_file_type',
    '.bin lain di printerSettings tetap ditolak',
  )
  // Review D5: printerSettings disalahgunakan — relasi bukan printerSettings atau > 64 KB tetap invalid_file_type.
  const relPs = (tipe) =>
    zip([
      { name: '[Content_Types].xml', text: CT },
      { name: 'xl/workbook.xml', text: '<x/>' },
      { name: 'xl/printerSettings/printerSettings1.bin', text: 'D' },
      {
        name: 'xl/worksheets/_rels/sheet1.xml.rels',
        text: `<Relationships><Relationship Id="r1" Type="${tipe}" Target="../printerSettings/printerSettings1.bin"/></Relationships>`,
      },
    ])
  for (const t of [
    'http://schemas.openxmlformats.org/officeDocument/2006/relationships/oleObject',
    'http://schemas.openxmlformats.org/officeDocument/2006/relationships/package',
  ]) {
    contains(await pratinjau(penuh, relPs(t)), 'invalid_file_type', `printerSettings sebagai ${t.split('/').pop()}`)
  }
  contains(
    await pratinjau(
      penuh,
      zip([
        { name: '[Content_Types].xml', text: CT },
        { name: 'xl/workbook.xml', text: '<x/>' },
        { name: 'xl/printerSettings/printerSettings1.bin', text: 'x'.repeat((64 << 10) + 1) },
      ]),
    ),
    'invalid_file_type',
    'printerSettings > 64 KB',
  )
  // Review D1: nama sheet yang tidak mungkin dibuat Excel → 400 sheet_tidak_sah (bukan 503).
  const namaSheet = (n) =>
    zip([
      { name: '[Content_Types].xml', text: CT },
      {
        name: 'xl/workbook.xml',
        text: `<workbook><sheets><sheet name="${n}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        text: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      },
      { name: 'xl/worksheets/sheet1.xml', text: '<worksheet><sheetData/></worksheet>' },
    ])
  for (const n of ['&#0;', 'X'.repeat(40), `Table 1${' '.repeat(40)}`])
    contains(await pratinjau(penuh, namaSheet(n)), 'sheet_tidak_sah', `nama sheet ${JSON.stringify(n.slice(0, 12))}`)
  // Review W1: banyak sheet ke target sama + sharedStrings besar — dibatasi satu anggaran per permintaan, cepat, server tetap menjawab.
  const siBesar = '<si><t>a</t></si>'.repeat(250000) // tanpa kompresi: < 5 MB agar sampai ke pengurai
  const bom = zip([
    { name: '[Content_Types].xml', text: CT },
    {
      name: 'xl/workbook.xml',
      text: `<workbook><sheets>${Array.from({ length: 10 }, (_, i) => `<sheet name="S${i}" sheetId="${i + 1}" r:id="rId1"/>`).join('')}</sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      text: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    },
    { name: 'xl/sharedStrings.xml', text: `<sst>${siBesar}</sst>` },
    {
      name: 'xl/worksheets/sheet1.xml',
      text: `<worksheet><sheetData>${'<row r="1"><c r="A1" t="s"><v>0</v></c></row>'.repeat(1)}</sheetData></worksheet>`,
    },
  ])
  const t0 = Date.now()
  const [rBom, status0] = await Promise.all([
    pratinjau(penuh, bom),
    (async () => {
      await new Promise((r) => setTimeout(r, 50))
      const a = Date.now()
      const x = await anon.call('GET', '/api/v1/system/status')
      return { s: x.status, ms: Date.now() - a }
    })(),
  ])
  truthy(
    rBom.status === 400 && Date.now() - t0 < 5000,
    `multi-sheet + sharedStrings besar ditolak cepat (${rBom.status}, ${Date.now() - t0} ms)`,
  )
  truthy(status0.s === 200 && status0.ms < 3000, `server tetap menjawab selama impor berat (${status0.ms} ms)`)
  equal(await hitung(env), b4, 'berkas berbahaya tanpa jejak')
  // Bergalat: pratinjau 200 + galat, simpan 400 tanpa jejak.
  const rusak = bukuAbk({
    periode: '2025/1 - 2025/12',
    ubahBaris: (r, c) => (c.no === 3 ? [...r.slice(0, 6), 'dua puluh', ...r.slice(7)] : r),
  })
  const prR = json(await pratinjau(penuh, rusak))
  truthy(
    !prR.bisaDisimpan && prR.galat.some((g) => g.kode === 'angka_tidak_sah'),
    'berkas bergalat: pratinjau menandai galat',
  )
  contains(await simpan(penuh, rusak, prR), 'berkas_bergalat', 'berkas bergalat: simpan 400')
  // Teks <script> dan rumus: <script> disimpan sebagai teks (respons JSON), rumus ditolak.
  const skrip = bukuAbk({ periode: '2024/1 - 2024/12', kelompok: dataAbk({ awalan: '<script>alert(1)</script> ' }) })
  const sk = await imporPenuh(penuh, skrip)
  const dSk = await baca.call('GET', `${B}/impor/${sk.id}`)
  truthy(
    (dSk.headers.get('content-type') ?? '').startsWith('application/json') &&
      dSk.text.includes('<script>alert(1)</script> SI PROVOS'),
    'teks <script> disimpan apa adanya sebagai data JSON',
  )
  const rumus = bukuAbk({
    periode: '2023/1 - 2023/12',
    ubahBaris: (r, c) => (c.no === 2 ? [r[0], r[1], r[2], '=HYPERLINK("http://x","URKEU")', ...r.slice(4)] : r),
  })
  contains(await pratinjau(penuh, rumus), 'teks_tidak_sah', 'teks berawalan = ditolak')

  const det = json(await baca.call('GET', I0))
  equal(det.kelompok.length, 4, 'detail: 4 kelompok')
  truthy(
    det.kurang90.every((x, i, a) => i === 0 || a[i - 1].persentase <= x.persentase) &&
      det.kurang90.every((x) => x.persentase < 0.9),
    'detail: < 90% terurut',
  )
  const audit0 = (
    await env.pool.query(
      "SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='subbagbinfung.abk.berkas.download'",
    )
  ).rows[0].n
  for (const path of [`${B}/impor/${PALSU}`, `${B}/impor/${PALSU}/berkas`, `${B}/impor/bukan-uuid`])
    status(await baca.call('GET', path), 404, `id tak ada ${singkat(path)}`)
  status(await penuh.call('POST', `${B}/impor/${PALSU}/hapus`, { version: 1 }, true), 404, 'hapus id tak ada')
  equal(
    (
      await env.pool.query(
        "SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='subbagbinfung.abk.berkas.download'",
      )
    ).rows[0].n,
    audit0,
    '404 tanpa audit unduh',
  )
  const u = await baca.call('GET', `${I0}/berkas`)
  truthy(u.body.equals(buf0), 'unduh Excel asli byte-identik')
  equal(u.headers.get('content-type'), 'application/octet-stream', 'unduhan octet-stream')
  equal(u.headers.get('x-content-type-options'), 'nosniff', 'unduhan nosniff')
  equal(u.headers.get('content-security-policy'), 'sandbox', 'unduhan CSP sandbox')
  equal((await baca.call('GET', `${B}/impor`)).headers.get('cache-control'), 'no-store', 'daftar no-store')

  const v = json(await baca.call('GET', I0)).item.version
  status(await penuh.call('POST', `${I0}/hapus`, { version: v + 5 }, true), 409, 'hapus versi salah')
  status(await penuh.call('POST', `${I0}/hapus`, { alasan: 'Salah periode', version: v }, true), 200, 'hapus snapshot')
  contains(await penuh.call('POST', `${I0}/hapus`, { version: v + 1 }, true), 'sudah_ditarik', 'hapus kedua → 409')
  truthy(
    !json(await baca.call('GET', `${B}/impor`)).items.some((x) => x.id === s0.id) &&
      json(await baca.call('GET', `${B}/impor?ditarik=1`)).items.some((x) => x.id === s0.id),
    'snapshot dihapus hanya tampil dengan ditarik=1',
  )
  truthy((await baca.call('GET', `${I0}/berkas`)).body.equals(buf0), 'berkas snapshot dihapus tetap terunduh')
  const pb = json(await pratinjau(penuh, buf0))
  const rB = await Promise.all([1, 2].map(() => simpan(penuh, buf0, pb)))
  equal(
    rB
      .map((r) => r.status)
      .sort()
      .join(','),
    '201,409',
    'balapan dua simpan berkas sama: satu 201, satu 409',
  )

  const c = await env.pool.connect()
  try {
    const imp = rB.find((r) => r.status === 201)
    const impId = json(imp).item.id
    for (const [label, q, args] of [
      [
        'persentase tanpa DSP',
        `INSERT INTO sdl_binfung_abk_baris(impor_id,urut,baris_excel,kelompok_urut,kesatuan,beban_kerja,jumlah_waktu,jumlah_input,dsp,persentase)
        VALUES($1,999,1,0,'Uji DB',0,0,0,0,0.5)`,
        [impId],
      ],
      [
        'persentase kosong padahal DSP > 0',
        `INSERT INTO sdl_binfung_abk_baris(impor_id,urut,baris_excel,kelompok_urut,kesatuan,beban_kerja,jumlah_waktu,jumlah_input,dsp,persentase)
        VALUES($1,999,1,0,'Uji DB',0,0,5,10,NULL)`,
        [impId],
      ],
      [
        'angka negatif',
        `INSERT INTO sdl_binfung_abk_baris(impor_id,urut,baris_excel,kelompok_urut,kesatuan,beban_kerja,jumlah_waktu,jumlah_input,dsp,persentase)
        VALUES($1,999,1,0,'Uji DB',-1,0,5,10,0.5)`,
        [impId],
      ],
      [
        'payload kosong',
        `INSERT INTO sdl_binfung_abk_impor(sheet,periode_teks,periode_awal,periode_akhir,tahun,total_kesatuan,total_beban_kerja,total_jumlah_waktu,
        total_jumlah_input,total_dsp,total_persentase,jumlah_baris,jumlah_kelompok,filename,size_bytes,sha256,created_by)
        VALUES('A','x','2026-01-01','2026-02-01',2026,'D',0,0,0,1,0,1,0,'a.xlsx',1,repeat('c',64),$1)`,
        [users.penuh_r5h48.id],
      ],
      [
        'tahun ≠ tahun akhir periode',
        `INSERT INTO sdl_binfung_abk_impor(sheet,periode_teks,periode_awal,periode_akhir,tahun,total_kesatuan,total_beban_kerja,total_jumlah_waktu,
        total_jumlah_input,total_dsp,total_persentase,jumlah_baris,jumlah_kelompok,filename,size_bytes,sha256,storage_key,created_by)
        VALUES('A','x','2026-01-01','2026-02-01',2025,'D',0,0,0,1,0,1,0,'a.xlsx',1,repeat('c',64),'bf-ab/x',$1)`,
        [users.penuh_r5h48.id],
      ],
      [
        'sha256 bukan hex',
        `INSERT INTO sdl_binfung_abk_impor(sheet,periode_teks,periode_awal,periode_akhir,tahun,total_kesatuan,total_beban_kerja,total_jumlah_waktu,
        total_jumlah_input,total_dsp,total_persentase,jumlah_baris,jumlah_kelompok,filename,size_bytes,sha256,storage_key,created_by)
        VALUES('A','x','2026-01-01','2026-02-01',2026,'D',0,0,0,1,0,1,0,'a.xlsx',1,repeat('Z',64),'bf-ab/y',$1)`,
        [users.penuh_r5h48.id],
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
  } finally {
    c.release()
  }

  const tanpaKunci = await appLain(env, { evidenceKey: null })
  try {
    const b = await new Browser(tanpaKunci.base).bootstrap()
    await b.login('penuh_r5h48', 200)
    const buf8 = bukuAbk({ periode: '2022/1 - 2022/12' })
    const p8 = JSON.parse((await b.upload(`${B}/impor?mode=pratinjau`, { filename: 'a.xlsx', data: buf8 })).text)
    const r = await b.upload(`${B}/impor?mode=simpan&sidik=${p8.sidik}&harap=${encodeURIComponent(p8.harap)}`, {
      filename: 'a.xlsx',
      data: buf8,
    })
    status(r, 503, 'simpan tanpa kunci evidence')
    contains(r, 'evidence_encryption_unavailable', 'kode enkripsi tidak tersedia')
    status(await b.call('GET', `${I0}/berkas`), 503, 'unduh tanpa kunci evidence (fail-closed)')
  } finally {
    await tanpaKunci.close()
  }

  const s3 = s3Cfg({ bucket: 'sdl-sec-r5h48' })
  await buatBucket(s3)
  const appS = await appS3(env, s3, randomBytes(32))
  try {
    const kS = await sesiDi(appS.base, 'penuh_r5h48')
    const bS = await sesiDi(appS.base, 'baca_r5h48')
    const bufS = bukuAbk({ periode: '2021/1 - 2021/12' })
    const pS = JSON.parse((await kS.upload(`${B}/impor?mode=pratinjau`, { filename: 's3.xlsx', data: bufS })).text)
    const rS = await kS.upload(`${B}/impor?mode=simpan&sidik=${pS.sidik}&harap=${encodeURIComponent(pS.harap)}`, {
      filename: 's3.xlsx',
      data: bufS,
    })
    status(rS, 201, 's3: simpan')
    const idS = JSON.parse(rS.text).item.id
    const k = (
      await env.pool.query('SELECT storage_key, body IS NULL AS tanpa_body FROM sdl_binfung_abk_impor WHERE id=$1', [
        idS,
      ])
    ).rows[0]
    truthy(
      /^bf-ab\/[0-9a-f-]{36}$/.test(k.storage_key ?? '') && k.tanpa_body,
      `s3: kunci objek bf-ab tanpa body (${k.storage_key})`,
    )
    for (const path of [`${B}/impor/${idS}`, `${B}/impor`]) {
      const t = (await bS.call('GET', path)).text
      truthy(!t.includes('bf-ab/') && !t.includes(s3.bucket), `s3: tanpa bocor ${singkat(path)}`)
    }
    status(await kS.call('POST', `${B}/impor/${idS}/hapus`, { version: 1 }, true), 200, 's3: hapus snapshot')
    await sapuSekali({ pool: env.pool, client: createS3Client(s3), now: () => Date.now() + 25 * 3600_000 })
    truthy(
      (await bS.call('GET', `${B}/impor/${idS}/berkas`)).body.equals(bufS),
      's3: Excel asli selamat dari pembersih',
    )
    const sLuarS = await sesiDi(appS.base, 'luar_r5h48')
    status(await sLuarS.call('GET', `${B}/impor/${idS}/berkas`), 403, 's3: grant unit lain unduh')
  } finally {
    await appS.close()
  }

  const id = users.penuh_r5h48.id
  await env.pool.query(
    "UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1",
    [id],
  )
  try {
    status(await penuh.call('GET', `${B}/impor`), 403, 'grant kedaluwarsa')
  } finally {
    await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [id])
  }
  await env.pool.query('UPDATE sdl_roles SET is_active=FALSE WHERE role_key=$1', ['br_r5h48_penuh'])
  try {
    status(await penuh.call('GET', `${B}/impor`), 403, 'role nonaktif')
  } finally {
    await env.pool.query('UPDATE sdl_roles SET is_active=TRUE WHERE role_key=$1', ['br_r5h48_penuh'])
  }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [id])
  try {
    status(await penuh.call('GET', `${B}/impor`), 403, 'must_change_password')
  } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [id])
  }
  status(await penuh.call('GET', `${B}/impor`), 200, 'akun pulih')
  await env.revokeGrants(id, 'br_r5h48_penuh')
  status(await penuh.call('GET', `${B}/impor`), 403, 'grant dicabut')
  status(
    await penuh.upload(`${B}/impor?mode=pratinjau`, { filename: 'z.xlsx', data: buf0 }),
    403,
    'grant dicabut: impor',
  )
  status(await penuh.call('GET', `${I0}/berkas`), 403, 'grant dicabut: unduh')
}
