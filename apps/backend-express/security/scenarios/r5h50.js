import { createServer } from 'node:http'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { buildXlsx } from '../../src/http/xlsx.js'
import { contains, equal, status } from '../assert.js'
import { Browser } from '../browser.js'
import { wb, zip } from '../xlsx-uji.js'

const P = '/api/v1/subbagsumda/pengadaan/rutin'
const PAKET = '/api/v1/subbagsumda/pengadaan'
const raw = (s) => Buffer.from(s, 'utf8')
const PROTO_ASLI = new Set(Object.getOwnPropertyNames(Object.prototype))
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
    '3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n',
  'latin1',
)
const PALSU = '00000000-0000-4000-8000-000000000000'
const TAHUN = 2097
const KOLOM = [
  'NO',
  'URAIAN PENGADAAN / BELANJA RUTIN',
  'NO KONTRAK',
  'VOLUME / SATUAN',
  'PAGU RKAKL',
  'NILAI KONTRAK',
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MEI',
  'JUN',
  'JUL',
  'AGS',
  'SEP',
  'OKT',
  'NOV',
  'DES',
  'TOTAL RPD',
  'SISA PAGU',
]

function rpd(items, { tambahBaris = 0 } = {}) {
  const rows = [[`RPD PENGADAAN T.A. ${TAHUN}`], [], ['I. BELANJA RUTIN PENGADAAN'], KOLOM]
  items.forEach((it, i) =>
    rows.push([
      i + 1,
      it.uraian,
      null,
      it.vol ?? '1 UNIT',
      it.pagu ?? 1000,
      null,
      ...(it.bulan ?? Array(12).fill(null)),
    ]),
  )
  for (let i = 0; i < tambahBaris; i++) rows.push([i + 100, `BARIS ${i}`, null, '1 UNIT', 1])
  rows.push(['SUBTOTAL'])
  return buildXlsx([{ name: 'RPD PENGADAAN', rows }])
}
const lembar = (judul) =>
  `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>${judul}</t></is></c></row></sheetData></worksheet>`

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

export async function verifyR5H50SumdaBelanjaRutin({ env }) {
  const R = 'subbagsumda.pengadaan.read'
  const M = 'subbagsumda.pengadaan.manage'
  const roles = { br_r5h50_penuh: [R, M], br_r5h50_kelola: [M], br_r5h50_baca: [R] }
  for (const [role, perms] of Object.entries(roles)) {
    await env.createRole(role, role)
    await env.grantPermissions(role, perms)
  }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role] of [
    ['penuh_r5h50', 'br_r5h50_penuh'],
    ['kelola_r5h50', 'br_r5h50_kelola'],
    ['baca_r5h50', 'br_r5h50_baca'],
  ]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagsumda')
    await env.grant(users[name].id, role, 'subbagsumda', 'unit', { reason: 'Isolated R5H50 grant only' })
  }
  const luar = await env.createUser('luar_r5h50')
  await env.attachUnit(luar.id, 'subbagren')
  await env.grant(luar.id, 'br_r5h50_penuh', 'subbagren', 'unit', { reason: 'Isolated R5H50 grant only' })
  const tanpaUnit = await env.createUser('tanpaunit_r5h50')
  await env.attachUnit(tanpaUnit.id, 'subbagren')
  await env.grant(tanpaUnit.id, 'br_r5h50_penuh', 'subbagsumda', 'unit', { reason: 'Isolated R5H50 grant only' })

  const anon = await env.newBrowser()
  const [penuh, kelola, baca, sLuar, sTanpaUnit] = await Promise.all(
    ['penuh_r5h50', 'kelola_r5h50', 'baca_r5h50', 'luar_r5h50', 'tanpaunit_r5h50'].map((u) => env.newSession(u)),
  )
  const sa = await env.loginSuperadmin()
  const item = (r) => {
    const j = JSON.parse(r.text)
    if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 160)}`)
    return j.item
  }
  const isi = (extra = {}) => ({ tahun: TAHUN, kategori: 'ATK', uraian: 'ATK UJI KEAMANAN', pagu: '1000000', ...extra })
  const b12 = (r = {}, z = {}) =>
    Array.from({ length: 12 }, (_, i) => ({
      bulan: i + 1,
      rencana: String(r[i + 1] ?? 0),
      realisasi: String(z[i + 1] ?? 0),
    }))
  const jejak = async () =>
    (
      await env.pool
        .query(`SELECT (SELECT count(*) FROM sdl_sumda_rutin_item)::int AS i, (SELECT count(*) FROM sdl_sumda_rutin_bulan)::int AS b,
      (SELECT count(*) FROM sdl_audit_events WHERE subject_type='subbagsumda.pengadaan.rutin')::int AS a`)
    ).rows[0]
  const pratinjau = (s, data, csrf = true, q = `tahun=${TAHUN}`) =>
    s.upload(`${P}/impor/pratinjau?${q}`, { filename: 'rpd.xlsx', data, csrf })

  const a = item(await penuh.call('POST', P, isi({ uraian: '=HYPERLINK("http://contoh.invalid")' }), true))
  const awal = await jejak()

  const rute = [
    ['GET', `${P}/opsi`],
    ['GET', P],
    ['GET', `${P}/ringkasan`],
    ['GET', `${P}/ekspor.csv`],
    ['GET', `${P}/${a.id}`],
    ['GET', `${P}/${a.id}/kontrak`],
    ['POST', P, isi({ uraian: 'ATK PENYUSUP' })],
    ['PATCH', `${P}/${a.id}`, { ...isi(), version: 1 }],
    ['PUT', `${P}/${a.id}/bulan`, { version: 1, bulan: b12({ 1: 5 }) }],
    ['DELETE', `${P}/${a.id}?version=1`],
    ['DELETE', `${P}/${a.id}/kontrak`],
  ]
  for (const [m, path, b] of rute)
    status(await anon.call(m, path, b ?? null, m !== 'GET'), 401, `anonim ${m} ${path.replace(P, '')}`)
  status(
    await anon.upload(`${P}/impor/pratinjau`, { filename: 'rpd.xlsx', data: rpd([{ uraian: 'ATK X' }]) }),
    401,
    'anonim impor',
  )
  for (const [m, path, b] of rute.slice(1)) {
    status(await sa.call(m, path, b ?? null, m !== 'GET'), 403, `Superadmin ${m} ${path.replace(P, '')}`)
  }
  status(
    await sa.upload(`${P}/impor/pratinjau`, { filename: 'rpd.xlsx', data: rpd([{ uraian: 'ATK X' }]) }),
    403,
    'Superadmin impor',
  )
  const demo = await appLain(env, { demoSuperadminWorkspace: true })
  try {
    const b = await new Browser(demo.base).bootstrap()
    const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
    status(
      await b.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true),
      200,
      'login Superadmin di app demo',
    )
    status(await b.call('GET', P), 403, 'Superadmin demo GET rutin')
    status(await b.call('POST', P, isi({ uraian: 'ATK DEMO' }), true), 403, 'Superadmin demo POST rutin')
    contains(
      await b.call('GET', `${P}/opsi`),
      '"canRead":false,"canManage":false,"canExport":false',
      'Superadmin demo opsi kosong',
    )
    contains(await b.call('GET', `${P}/opsi`), '"tahun":[]', 'Superadmin demo tanpa daftar tahun')
  } finally {
    await demo.close()
  }
  for (const [s, label] of [
    [sLuar, 'grant unit lain'],
    [sTanpaUnit, 'grant tanpa keanggotaan unit'],
  ]) {
    contains(
      await s.call('GET', `${P}/opsi`),
      '"canRead":false,"canManage":false,"canExport":false',
      `${label}: opsi kosong`,
    )
    for (const [m, path, b] of rute.slice(1))
      status(await s.call(m, path, b ?? null, m !== 'GET'), 403, `${label}: ${m} ${path.replace(P, '')}`)
    status(await pratinjau(s, rpd([{ uraian: 'ATK X' }])), 403, `${label}: impor`)
  }
  equal(
    JSON.stringify(await jejak()),
    JSON.stringify(awal),
    'penolakan guard tidak meninggalkan jejak (item, bulan, audit)',
  )

  for (const [m, path, b] of rute.slice(6))
    status(await baca.call(m, path, b ?? null, true), 403, `baca saja ${m} ${path.replace(P, '')}`)
  // Hak diperiksa sebelum body dibaca: berkas di atas batas dari akun baca → 403, bukan 413.
  status(
    await baca.upload(`${P}/${a.id}/kontrak`, { filename: 'besar.pdf', data: Buffer.alloc(6 << 20, 0x41) }),
    403,
    'baca saja unggah kontrak > 5 MB → 403 dahulu',
  )
  status(await pratinjau(baca, Buffer.alloc(6 << 20, 0x41)), 403, 'baca saja impor > 5 MB → 403 dahulu')
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'penolakan matriks tidak meninggalkan jejak')
  status(await baca.call('GET', `${P}/${a.id}`), 200, 'baca saja detail')
  status(await baca.call('GET', `${P}/ekspor.csv?tahun=${TAHUN}`), 200, 'baca saja ekspor')
  contains(await baca.call('GET', `${P}/opsi`), '"canRead":true,"canManage":false,"canExport":true', 'opsi baca')
  status(await kelola.call('GET', `${P}?tahun=${TAHUN}`), 200, 'kelola saja boleh membaca (K16)')

  contains(await baca.call('GET', P), '"items"', 'GET /pengadaan/rutin = daftar rutin')
  status(
    await penuh.call('PATCH', P, { nama: 'x' }, true),
    404,
    'PATCH /pengadaan/rutin → 404 (bukan PATCH /:id paket)',
  )
  status(await baca.call('GET', `${P}/a/b/c`), 404, 'path rutin tak dikenal → 404')
  contains(await baca.call('GET', `${PAKET}/capabilities`), '"jenisDokumen"', 'capabilities paket tetap')

  status(await penuh.call('POST', P, isi({ uraian: 'ATK CSRF' }), false), 403, 'tambah tanpa CSRF')
  status(
    await penuh.call('POST', P, isi({ uraian: 'ATK ORIGIN' }), true, { origin: 'https://evil.example' }),
    403,
    'tambah Origin asing',
  )
  status(
    await penuh.call('PUT', `${P}/${a.id}/bulan`, { version: a.version, bulan: b12() }, false),
    403,
    'bulan tanpa CSRF',
  )
  status(await penuh.call('DELETE', `${P}/${a.id}?version=${a.version}`, null, false), 403, 'hapus tanpa CSRF')
  status(
    await penuh.upload(`${P}/${a.id}/kontrak`, { filename: 'a.pdf', data: PDF, csrf: false }),
    403,
    'unggah kontrak tanpa CSRF',
  )
  status(await pratinjau(penuh, rpd([{ uraian: 'ATK X' }]), false), 403, 'pratinjau tanpa CSRF')
  status(await penuh.call('POST', P, { ...isi({ uraian: 'ATK ASING' }), x: 1 }, true), 400, 'field asing')
  status(
    await penuh.call(
      'POST',
      P,
      raw(`{"__proto__":{"polluted":1},"tahun":${TAHUN},"kategori":"ATK","uraian":"ATK PROTO","pagu":"1"}`),
      true,
    ),
    400,
    'kunci __proto__',
  )
  for (const u of ['ATK ‮UJI', 'ATK\u0000UJI', 'ATK ​UJI', 'AB'])
    status(await penuh.call('POST', P, isi({ uraian: u }), true), 400, `uraian berbahaya ${JSON.stringify(u)}`)
  status(
    await penuh.call(
      'PUT',
      `${P}/${a.id}/bulan`,
      raw(
        `{"version":${a.version},"bulan":${JSON.stringify(b12().slice(1)).slice(0, -1)},{"bulan":1,"rencana":"0","realisasi":"0","__proto__":{"x":1}}]}`,
      ),
      true,
    ),
    400,
    'bulan dengan kunci __proto__',
  )
  for (const qs of ['tahun=1999', 'kategori=LAIN', 'x=1', 'q=a&q=b', 'page=1'])
    status(await penuh.call('GET', `${P}?${qs}`), 400, `query daftar ${qs}`)
  status(await penuh.call('DELETE', `${P}/${a.id}?version=1&x=1`, null, true), 400, 'query hapus asing')
  equal(
    Object.getOwnPropertyNames(Object.prototype)
      .filter((x) => !PROTO_ASLI.has(x))
      .join(','),
    '',
    'prototipe Object tidak tercemar',
  )
  for (const path of [P, `${P}/${a.id}`, `${P}/ringkasan`, `${P}/ekspor.csv`, `${P}/opsi`])
    equal(
      (await baca.call('GET', path)).headers.get('cache-control'),
      'no-store',
      `no-store ${path.replace(P, '') || '/'}`,
    )
  contains(
    await baca.call('GET', `${P}/ekspor.csv?tahun=${TAHUN}`),
    `"'=HYPERLINK(""http://contoh.invalid"")"`,
    'ekspor CSV menetralkan formula',
  )

  const sebelumImpor = await jejak()
  contains(await pratinjau(penuh, Buffer.from('bukan zip sama sekali')), 'bukan_xlsx', 'bukan zip → 400')
  const utuh = zip([
    ...wb('worksheets/sheet1.xml', 'RPD'),
    { name: 'xl/worksheets/sheet1.xml', text: lembar('I. BELANJA RUTIN') },
  ])
  contains(await pratinjau(penuh, utuh.subarray(0, utuh.length - 40)), 'bukan_xlsx', 'zip terpotong → 400')
  contains(
    await pratinjau(
      penuh,
      zip([...wb('worksheets/sheet1.xml', 'RPD'), { name: 'xl/worksheets/sheet1.xml', text: lembar('X'), flags: 1 }]),
    ),
    'bukan_xlsx',
    'entri terenkripsi → 400',
  )
  const isiBom = Buffer.alloc(200 << 20, 0x20)
  for (const [label, usize] of [
    ['header jujur', undefined],
    ['header berbohong', 100],
  ]) {
    const bom = zip([
      ...wb('worksheets/sheet1.xml', 'RPD'),
      { name: 'xl/worksheets/sheet1.xml', raw: isiBom, deflate: true, usize },
    ])
    const t0 = Date.now()
    contains(await pratinjau(penuh, bom), 'bukan_xlsx', `zip bom ${label} → 400`)
    equal(Date.now() - t0 < 3000, true, `zip bom ${label} ditolak < 3 dtk`)
  }
  contains(
    await pratinjau(
      penuh,
      zip([
        ...wb('worksheets/sheet1.xml', 'RPD'),
        { name: 'xl/worksheets/sheet1.xml', text: lembar('Uji &#x110000;') },
      ]),
    ),
    'bukan_xlsx',
    'titik kode di luar Unicode → 400',
  )
  contains(
    await pratinjau(
      penuh,
      zip([...wb('../../../etc/passwd', 'RPD'), { name: 'xl/worksheets/sheet1.xml', text: lembar('X') }]),
    ),
    'bukan_xlsx',
    'relasi sheet keluar folder → 400',
  )
  const ent = await pratinjau(
    penuh,
    zip([
      {
        name: 'xl/workbook.xml',
        text: '<?xml version="1.0"?><!DOCTYPE w [<!ENTITY a "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA">]><workbook><sheets><sheet name="RPD" sheetId="1" r:id="rId1"/></sheets></workbook>',
      },
      wb()[1],
      { name: 'xl/worksheets/sheet1.xml', text: lembar('I. BELANJA RUTIN &a;&a;') },
    ]),
  )
  equal(/AAAAAAAAAAAAAAAAAAAA/.test(ent.text), false, 'entity XML kustom tidak diekspansi')
  status(await pratinjau(penuh, rpd([], { tambahBaris: 700 })), 413, '700 baris data → 413 terlalu_banyak')
  status(
    await pratinjau(
      penuh,
      buildXlsx([
        { name: 'RPD', rows: [['I. BELANJA RUTIN'], [...KOLOM, ...Array.from({ length: 60 }, (_, i) => `X${i}`)]] },
      ]),
    ),
    400,
    'judul > 64 kolom → 400',
  )
  status(
    await penuh.upload(`${P}/impor/pratinjau?tahun=${TAHUN}`, {
      filename: 'rpd.xlsm',
      data: rpd([{ uraian: 'ATK X' }]),
    }),
    400,
    'berkas bermakro (.xlsm) → 400',
  )
  status(
    await penuh.upload(`${P}/impor/pratinjau?tahun=${TAHUN}`, {
      filename: 'rpd.xlsx',
      data: rpd([{ uraian: 'ATK X' }]),
      fields: { koreksi: '{}' },
    }),
    400,
    'pratinjau dengan field → 400',
  )
  status(
    await pratinjau(penuh, rpd([{ uraian: 'ATK X' }]), true, `tahun=${TAHUN}&mode=simpan`),
    400,
    'kueri impor asing → 400',
  )
  equal(JSON.stringify(await jejak()), JSON.stringify(sebelumImpor), 'impor berbahaya tidak meninggalkan jejak')

  const berkas = rpd([
    { uraian: 'ATK IMPOR SATU', pagu: 5000 },
    { uraian: 'SEWA IMPOR DUA', pagu: 7000 },
  ])
  const pv = JSON.parse((await pratinjau(penuh, berkas)).text)
  const terapkan = (s, p, fields = {}) =>
    s.upload(`${P}/impor/terapkan?tahun=${TAHUN}&sidik=${p.sidik}&harap=${encodeURIComponent(p.harap)}`, {
      filename: 'rpd.xlsx',
      data: berkas,
      fields,
    })
  status(
    await baca.upload(`${P}/impor/terapkan?tahun=${TAHUN}&sidik=${pv.sidik}&harap=${encodeURIComponent(pv.harap)}`, {
      filename: 'rpd.xlsx',
      data: berkas,
    }),
    403,
    'baca saja terapkan',
  )
  status(await terapkan(penuh, pv, { koreksi: '{"__proto__":"ATK"}' }), 400, 'koreksi __proto__ → 400')
  status(await terapkan(penuh, pv, { koreksi: '{"5":"LAIN"}' }), 400, 'koreksi kategori asing → 400')
  status(await terapkan(penuh, pv), 200, 'terapkan sah')
  status(await terapkan(penuh, pv), 409, 'terapkan ulang dengan harap usang → 409')
  const imp = (
    await env.pool.query(
      "SELECT id::text, version FROM sdl_sumda_rutin_item WHERE tahun=$1 AND uraian='ATK IMPOR SATU'",
      [TAHUN],
    )
  ).rows[0]
  item(await penuh.call('PUT', `${P}/${imp.id}/bulan`, { version: imp.version, bulan: b12({}, { 1: 777 }) }, true))
  const berkas2 = rpd([{ uraian: 'ATK IMPOR SATU', pagu: 6000, bulan: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }])
  const pv2 = JSON.parse((await pratinjau(penuh, berkas2)).text)
  status(
    await penuh.upload(`${P}/impor/terapkan?tahun=${TAHUN}&sidik=${pv2.sidik}&harap=${encodeURIComponent(pv2.harap)}`, {
      filename: 'rpd.xlsx',
      data: berkas2,
    }),
    200,
    'impor ulang sah',
  )
  const rz = (
    await env.pool.query('SELECT realisasi::text FROM sdl_sumda_rutin_bulan WHERE item_id=$1 ORDER BY bulan', [imp.id])
  ).rows.map((r) => r.realisasi)
  equal(rz.join(','), '777,0,0,0,0,0,0,0,0,0,0,0', 'impor ulang tidak menimpa realisasi (K9)')

  for (let i = 0; i < 20; i++) {
    const x = item(await penuh.call('POST', P, isi({ uraian: `ATK BALAPAN ${i}` }), true))
    await Promise.all([
      penuh.call('PUT', `${P}/${x.id}/bulan`, { version: x.version, bulan: b12({}, { 2: 1 }) }, true),
      penuh.call('DELETE', `${P}/${x.id}?version=${x.version}`, null, true),
    ])
  }
  const yatim = (
    await env.pool.query(`SELECT count(*)::int AS n FROM sdl_sumda_rutin_item i WHERE i.uraian LIKE 'ATK BALAPAN %'
     AND NOT EXISTS(SELECT 1 FROM sdl_sumda_rutin_bulan b WHERE b.item_id=i.id)`)
  ).rows[0].n
  equal(yatim, 0, 'balapan PUT ‖ DELETE: tidak ada item tanpa 12 bulan')
  const terhapusBerealisasi = (
    await env.pool
      .query(`SELECT count(*)::int AS n FROM sdl_audit_events e WHERE e.event_key='subbagsumda.pengadaan.rutin.delete'
     AND EXISTS(SELECT 1 FROM sdl_audit_events f WHERE f.event_key='subbagsumda.pengadaan.rutin.bulan' AND f.subject_id=e.subject_id)`)
  ).rows[0].n
  equal(terhapusBerealisasi, 0, 'balapan PUT ‖ DELETE: item yang sempat berealisasi tidak pernah terhapus (K13)')
  const ber = (await env.pool.query('SELECT i.id::text, i.version FROM sdl_sumda_rutin_item i WHERE i.id=$1', [imp.id]))
    .rows[0]
  contains(
    await penuh.call('DELETE', `${P}/${ber.id}?version=${ber.version}`, null, true),
    'ada_realisasi',
    'hapus item berealisasi → 409',
  )

  status(
    await kelola.upload(`${P}/${a.id}/kontrak`, { filename: 'a.pdf', data: raw('bukan pdf sama sekali') }),
    400,
    'bukan PDF',
  )
  status(
    await kelola.upload(`${P}/${a.id}/kontrak`, { filename: 'a.pdf', data: Buffer.concat([raw('MZ'), PDF]) }),
    400,
    'polyglot berawalan MZ',
  )
  for (const nama of ['a"b.pdf', 'a\r\nb.pdf', 'a‮fdp.exe.pdf', 'a.exe']) {
    status(
      await kelola.upload(`${P}/${a.id}/kontrak`, { filename: nama, data: PDF }),
      400,
      `nama berkas jahat ${JSON.stringify(nama)}`,
    )
  }
  status(
    await kelola.upload(`${P}/${a.id}/kontrak`, { filename: 'a.pdf', data: Buffer.alloc(6 << 20, 0x41) }),
    413,
    'kelola unggah > 5 MB → 413',
  )
  status(
    await kelola.upload(`${P}/${PALSU}/kontrak`, { filename: 'a.pdf', data: PDF }),
    404,
    'unggah ke item tidak dikenal',
  )
  status(await baca.call('GET', `${P}/${a.id}/kontrak`), 404, 'unduh item tanpa kontrak → 404')
  status(
    await kelola.upload(`${P}/${a.id}/kontrak`, { filename: 'Kontrak Sewa (1).pdf', data: PDF }),
    201,
    'unggah kontrak sah',
  )
  const dl = await baca.call('GET', `${P}/${a.id}/kontrak`)
  status(dl, 200, 'baca saja unduh kontrak')
  equal(
    dl.headers.get('content-disposition'),
    'attachment; filename="Kontrak Sewa (1).pdf"',
    'Content-Disposition attachment tanpa CRLF',
  )
  equal(dl.headers.get('content-security-policy'), 'sandbox', 'unduhan CSP sandbox')
  // busboy membuang komponen path dari nama berkas (preservePath=false): yang tersimpan hanya nama dasarnya.
  equal(
    item(await kelola.upload(`${P}/${a.id}/kontrak`, { filename: '../../b.pdf', data: PDF })).kontrak.filename,
    'b.pdf',
    'nama berkas ber-path disimpan tanpa path',
  )
  const nAudit = async () =>
    (
      await env.pool.query(
        "SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='subbagsumda.pengadaan.rutin.kontrak.download'",
      )
    ).rows[0].n
  const n0 = await nAudit()
  status(await baca.call('HEAD', `${P}/${a.id}/kontrak`, null, true), 405, 'HEAD kontrak → 405')
  equal(await nAudit(), n0, 'HEAD tidak menulis audit unduhan')
  status(await sLuar.call('GET', `${P}/${a.id}/kontrak`), 403, 'grant unit lain unduh')
  status(await sa.call('GET', `${P}/${a.id}/kontrak`), 403, 'Superadmin unduh')
  equal(
    /storage_key|"body"|sha256/.test((await baca.call('GET', `${P}/${a.id}`)).text),
    false,
    'detail tanpa kunci objek/isi berkas',
  )

  const tanpaKunci = await appLain(env, { evidenceKey: null })
  try {
    const b = await new Browser(tanpaKunci.base).bootstrap()
    await b.login('kelola_r5h50', 200)
    const r = await b.upload(`${P}/${a.id}/kontrak`, { filename: 'c.pdf', data: PDF })
    status(r, 503, 'unggah tanpa kunci evidence')
    contains(r, 'evidence_encryption_unavailable', 'kode enkripsi tidak tersedia')
    status(await b.call('GET', `${P}/${a.id}/kontrak`), 503, 'unduh tanpa kunci evidence (fail-closed)')
  } finally {
    await tanpaKunci.close()
  }

  const id = users.penuh_r5h50.id
  await env.pool.query(
    "UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1",
    [id],
  )
  try {
    status(await penuh.call('GET', P), 403, 'grant kedaluwarsa')
  } finally {
    await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [id])
  }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='br_r5h50_penuh'")
  try {
    status(await penuh.call('GET', P), 403, 'role nonaktif')
  } finally {
    await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='br_r5h50_penuh'")
  }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [id])
  try {
    status(await penuh.call('GET', P), 403, 'must_change_password')
  } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [id])
  }
  status(await penuh.call('GET', P), 200, 'akun pulih')
  await env.revokeGrants(id, 'br_r5h50_penuh')
  status(await penuh.call('GET', P), 403, 'grant dicabut')
  status(await pratinjau(penuh, rpd([{ uraian: 'ATK X' }])), 403, 'grant dicabut: impor')
}
