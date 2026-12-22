import { createServer } from 'node:http'
import { inflateRawSync } from 'node:zlib'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { buildXlsx } from '../../src/http/xlsx.js'
import { contains, equal, status } from '../assert.js'
import { Browser } from '../browser.js'
import { wb, zip } from '../xlsx-uji.js'

const V = '/api/v1/subbagsumda/absen'
const PER = '/api/v1/subbagsumda/personel'
const raw = (s) => Buffer.from(s, 'utf8')
const PROTO_ASLI = new Set(Object.getOwnPropertyNames(Object.prototype))
const PALSU = '00000000-0000-4000-8000-000000000000'
const J = [
  'NAMA',
  'PANGKAT',
  'NRP',
  'JABATAN',
  'NIVELERING',
  'BAGIAN',
  'TANDA POLWAN/PNS WANITA',
  'STATUS',
  'URUTAN PANGKAT',
  'URUTAN BAGIAN',
  'JABATAN LAMA',
]
const NRP_A = '99275299000001'
const NRP_B = '99275299000002'

const lembarXml = (isi = 'X') =>
  `<worksheet><sheetData><row r="1">${J.map((j, i) => `<c r="${String.fromCharCode(65 + i)}1" t="inlineStr"><is><t>${j}</t></is></c>`).join('')}</row>` +
  `<row r="2"><c r="D2" t="inlineStr"><is><t>${isi}</t></is></c><c r="F2" t="inlineStr"><is><t>SEC BAGIAN</t></is></c></row></sheetData></worksheet>`

function berkas(rows, { judul = J, name = 'SEC' } = {}) {
  return buildXlsx([{ name, rows: [judul, ...rows] }])
}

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

export async function verifyR5H52SumdaAbsen({ env }) {
  const R = 'subbagsumda.absen.read'
  const M = 'subbagsumda.absen.manage'
  const U = 'subbagsumda.personel.update'
  const roles = {
    br_r5h52_penuh: [R, M, U, 'subbagsumda.personel.read'],
    br_r5h52_kelola: [R, M],
    br_r5h52_baca: [R],
    br_r5h52_m: [M],
  }
  for (const [role, perms] of Object.entries(roles)) {
    await env.createRole(role, role)
    await env.grantPermissions(role, perms)
  }
  // Batas CAPTCHA 60/menit per IP dihitung lintas skenario: baris skenario sebelumnya dimundurkan (pola r5h31.js).
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role] of [
    ['penuh_r5h52', 'br_r5h52_penuh'],
    ['kelola_r5h52', 'br_r5h52_kelola'],
    ['baca_r5h52', 'br_r5h52_baca'],
    ['m_r5h52', 'br_r5h52_m'],
  ]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagsumda')
    await env.grant(users[name].id, role, 'subbagsumda', 'unit', { reason: 'Isolated R5H52 grant only' })
  }
  const luar = await env.createUser('luar_r5h52')
  await env.attachUnit(luar.id, 'subbagren')
  await env.grant(luar.id, 'br_r5h52_penuh', 'subbagren', 'unit', { reason: 'Isolated R5H52 grant only' })
  const tanpaUnit = await env.createUser('tanpaunit_r5h52')
  await env.attachUnit(tanpaUnit.id, 'subbagren')
  await env.grant(tanpaUnit.id, 'br_r5h52_penuh', 'subbagsumda', 'unit', { reason: 'Isolated R5H52 grant only' })

  const anon = await env.newBrowser()
  const [penuh, kelola, baca, mSaja, sLuar, sTanpaUnit] = await Promise.all(
    ['penuh_r5h52', 'kelola_r5h52', 'baca_r5h52', 'm_r5h52', 'luar_r5h52', 'tanpaunit_r5h52'].map((u) =>
      env.newSession(u),
    ),
  )
  const sa = await env.loginSuperadmin()
  const item = (r) => {
    const j = JSON.parse(r.text)
    if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 160)}`)
    return j.item
  }
  const jejak = async () =>
    (
      await env.pool.query(`SELECT (SELECT count(*) FROM sdl_sumda_absen_bagian)::int AS b,
      (SELECT count(*) FROM sdl_sumda_absen_formasi)::int AS f,
      (SELECT coalesce(sum(version),0) FROM sdl_sumda_personel)::int AS v,
      (SELECT count(*) FROM sdl_audit_events WHERE subject_type IN ('subbagsumda.absen','subbagsumda.personel')
        AND event_key<>'subbagsumda.absen.export')::int AS a`)
    ).rows[0]
  const ekspor = async () =>
    (await env.pool.query("SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='subbagsumda.absen.export'"))
      .rows[0].n
  const impor = (s, data, q = 'mode=pratinjau', opsi = {}) =>
    s.upload(`${V}/impor?${q}`, { filename: 'absen.xlsx', data, ...opsi })

  const bg = item(await penuh.call('POST', `${V}/formasi/bagian`, { nama: 'SEC BAGIAN', urutan: 1 }, true))
  const fj = item(await penuh.call('POST', `${V}/formasi/jabatan`, { bagianId: bg.id, jabatan: 'KADEN', dsp: 2 }, true))
  const pid = []
  for (const [nrp, nama] of [
    [NRP_A, '=HYPERLINK("http://contoh.invalid") Sec A'],
    [NRP_B, 'Personel Sec B'],
  ]) {
    pid.push(
      (
        await env.pool.query(
          `INSERT INTO sdl_sumda_personel(nrp,nama,jenis,pangkat,status,tanggal_pensiun,unit_kerja,jabatan,status_penugasan,jabatan_lama,created_by,updated_by)
      VALUES($1,$2,'Polri','AKBP','Aktif','2060-01-01','SEC BAGIAN','KADEN','NKRI RAHASIA','JABATAN LAMA RAHASIA',$3,$3) RETURNING id::text`,
          [nrp, nama, users.penuh_r5h52.id],
        )
      ).rows[0].id,
    )
  }
  const sah = berkas([['A', 'AKBP', NRP_A, 'KADEN', '', 'SEC BAGIAN', '', 'NKRI 7', 29, 1, 'LAMA BARU']])
  const awal = await jejak()

  const rute = [
    ['GET', `${V}/bagian`],
    ['GET', V],
    ['GET', `${V}?bagian=${bg.id}`],
    ['GET', `${V}/unduh`],
    ['GET', `${V}/formasi`],
    ['POST', `${V}/formasi/bagian`, { nama: 'SEC PENYUSUP' }],
    ['PATCH', `${V}/formasi/bagian/${bg.id}`, { nama: 'X1', namaSingkat: '', urutan: 1, version: 1 }],
    ['DELETE', `${V}/formasi/bagian/${bg.id}?version=1`],
    ['POST', `${V}/formasi/jabatan`, { bagianId: bg.id, jabatan: 'X', dsp: 1 }],
    ['PATCH', `${V}/formasi/jabatan/${fj.id}`, { jabatan: 'X', nivelering: '', dsp: 9, urutan: 1, version: 1 }],
    ['DELETE', `${V}/formasi/jabatan/${fj.id}?version=1`],
    ['POST', `${V}/formasi/urutan`, { bagianId: bg.id, ids: [fj.id] }],
  ]
  status(await anon.call('GET', `${V}/capabilities`), 401, 'anonim capabilities')
  for (const [m, path, b] of rute)
    status(await anon.call(m, path, b ?? null, m !== 'GET'), 401, `anonim ${m} ${path.replace(V, '')}`)
  status(await impor(anon, sah), 401, 'anonim impor')
  status(await sa.call('GET', `${V}/capabilities`), 403, 'Superadmin capabilities')
  for (const [m, path, b] of rute)
    status(await sa.call(m, path, b ?? null, m !== 'GET'), 403, `Superadmin ${m} ${path.replace(V, '')}`)
  status(await impor(sa, sah), 403, 'Superadmin impor')
  const demo = await appLain(env, { demoSuperadminWorkspace: true })
  try {
    const b = await new Browser(demo.base).bootstrap()
    const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
    status(
      await b.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true),
      200,
      'login Superadmin di app demo',
    )
    status(await b.call('GET', V), 403, 'Superadmin demo GET nominatif')
    status(await b.call('GET', `${V}/unduh`), 403, 'Superadmin demo unduh')
    status(await b.call('POST', `${V}/formasi/bagian`, { nama: 'SEC DEMO' }, true), 403, 'Superadmin demo POST bagian')
  } finally {
    await demo.close()
  }
  for (const [s, label] of [
    [sLuar, 'grant unit lain'],
    [sTanpaUnit, 'grant tanpa keanggotaan unit'],
  ]) {
    contains(
      await s.call('GET', `${V}/capabilities`),
      '"canRead":false,"canManage":false,"canImport":false',
      `${label}: capabilities kosong`,
    )
    for (const [m, path, b] of rute)
      status(await s.call(m, path, b ?? null, m !== 'GET'), 403, `${label}: ${m} ${path.replace(V, '')}`)
    status(await impor(s, sah), 403, `${label}: impor`)
  }
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'penolakan guard tidak meninggalkan jejak')

  contains(
    await baca.call('GET', `${V}/capabilities`),
    '"canRead":true,"canManage":false,"canImport":false',
    'R saja: capabilities',
  )
  for (const [m, path, b] of rute.slice(5))
    status(await baca.call(m, path, b ?? null, true), 403, `R saja ${m} ${path.replace(V, '')}`)
  status(await impor(baca, sah), 403, 'R saja: impor')
  status(await baca.call('GET', `${V}/unduh?bagian=${bg.id}`), 200, 'R saja: unduh')
  contains(
    await mSaja.call('GET', `${V}/capabilities`),
    '"canRead":false,"canManage":true,"canImport":false',
    'M saja: capabilities',
  )
  for (const [m, path, b] of rute.slice(0, 5))
    status(await mSaja.call(m, path, b ?? null, false), 403, `M saja ${m} ${path.replace(V, '')}`)
  status(await impor(mSaja, sah), 403, 'M saja: impor pratinjau')
  contains(
    await kelola.call('GET', `${V}/capabilities`),
    '"canRead":true,"canManage":true,"canImport":false',
    'R+M: capabilities tanpa impor',
  )
  const pk = await impor(kelola, sah)
  status(pk, 200, 'R+M: pratinjau boleh')
  const p = JSON.parse(pk.text)
  // R5: hak simpan diputus SEBELUM body dibaca — body di atas batas tetap 403, bukan 413.
  status(await impor(kelola, sah, `mode=simpan&sidik=${p.sidik}&harap=${p.harap}`), 403, 'R+M tanpa U: simpan 403')
  status(
    await impor(kelola, Buffer.alloc(11 << 20, 0x41), `mode=simpan&sidik=${p.sidik}&harap=${p.harap}`),
    403,
    'R+M tanpa U: simpan 11 MB → 403 dahulu',
  )
  status(await impor(baca, Buffer.alloc(11 << 20, 0x41)), 403, 'R saja: impor 11 MB → 403 dahulu')
  status(
    await mSaja.call(
      'PATCH',
      `${PER}/${pid[0]}`,
      { nama: 'X', jenis: 'Polri', pangkat: 'AKBP', status: 'Aktif', statusPenugasan: 'NKRI 1', version: 1 },
      true,
    ),
    403,
    'absen.manage tidak membuka PATCH Master',
  )
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'penolakan matriks tidak meninggalkan jejak')

  status(await penuh.call('POST', `${V}/formasi/bagian`, { nama: 'SEC CSRF' }, false), 403, 'POST tanpa CSRF')
  status(
    await penuh.call('POST', `${V}/formasi/bagian`, { nama: 'SEC ORIGIN' }, true, { origin: 'https://evil.example' }),
    403,
    'POST Origin asing',
  )
  status(
    await penuh.call(
      'PATCH',
      `${V}/formasi/jabatan/${fj.id}`,
      { jabatan: 'KADEN', dsp: 9, urutan: 10, version: fj.version },
      false,
    ),
    403,
    'PATCH tanpa CSRF',
  )
  status(
    await penuh.call('DELETE', `${V}/formasi/jabatan/${fj.id}?version=${fj.version}`, null, false),
    403,
    'DELETE tanpa CSRF',
  )
  status(
    await penuh.call('POST', `${V}/formasi/urutan`, { bagianId: bg.id, ids: [fj.id] }, false),
    403,
    'urutan tanpa CSRF',
  )
  status(await impor(penuh, sah, 'mode=pratinjau', { csrf: false }), 403, 'impor tanpa CSRF')
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'penolakan CSRF tidak meninggalkan jejak')

  status(await penuh.call('POST', `${V}/formasi/bagian`, { nama: 'SEC ASING', x: 1 }, true), 400, 'field asing')
  status(
    await penuh.call('POST', `${V}/formasi/bagian`, raw('{"__proto__":{"polluted":1},"nama":"SEC PROTO"}'), true),
    400,
    'kunci __proto__',
  )
  status(
    await penuh.call(
      'POST',
      `${V}/formasi/bagian`,
      raw('{"constructor":{"prototype":{"x":1}},"nama":"SEC KONS"}'),
      true,
    ),
    400,
    'kunci constructor',
  )
  for (const n of ['SEC ‮BAGIAN', 'SEC\u0000BAGIAN', 'SEC ​BAGIAN', 'S'])
    status(await penuh.call('POST', `${V}/formasi/bagian`, { nama: n }, true), 400, `nama bagian ${JSON.stringify(n)}`)
  for (const j of ['KA‮DEN', 'KA​DEN', ''])
    status(
      await penuh.call('POST', `${V}/formasi/jabatan`, { bagianId: bg.id, jabatan: j, dsp: 1 }, true),
      400,
      `jabatan ${JSON.stringify(j)}`,
    )
  for (const d of [-1, 1000, '2', null, 1e309])
    status(
      await penuh.call('POST', `${V}/formasi/jabatan`, { bagianId: bg.id, jabatan: 'SEC DSP', dsp: d }, true),
      400,
      `dsp ${String(d)}`,
    )
  status(
    await penuh.call('POST', `${V}/formasi/jabatan`, { bagianId: 'x', jabatan: 'SEC', dsp: 1 }, true),
    400,
    'bagianId bukan UUID',
  )
  status(
    await penuh.call('PATCH', `${V}/formasi/jabatan/${PALSU}`, { jabatan: 'X', dsp: 1, urutan: 1, version: 1 }, true),
    404,
    'jabatan palsu → 404',
  )
  status(
    await penuh.call('PATCH', `${V}/formasi/jabatan/bukan-uuid`, { jabatan: 'X', dsp: 1, urutan: 1, version: 1 }, true),
    404,
    'id bukan UUID → 404',
  )
  const basi = await penuh.call(
    'PATCH',
    `${V}/formasi/jabatan/${fj.id}`,
    { jabatan: 'KADEN', dsp: 3, urutan: 10, version: 99 },
    true,
  )
  status(basi, 409, 'versi basi → 409')
  equal(/sdl_|constraint|duplicate key|violates/i.test(basi.text), false, 'galat tanpa detail Postgres')
  const ganda = await penuh.call('POST', `${V}/formasi/bagian`, { nama: ' sec   bagian ' }, true)
  status(ganda, 409, 'bagian ganda')
  equal(ganda.text.trim(), '{"error":"bagian_ganda"}', 'kode bagian_ganda tanpa detail')
  for (const s of ['NKRI‮7', 'A\u0000', 'A​B', 'x'.repeat(31)]) {
    status(
      await penuh.call(
        'PATCH',
        `${PER}/${pid[1]}`,
        {
          nrp: NRP_B,
          nama: 'Personel Sec B',
          jenis: 'Polri',
          pangkat: 'AKBP',
          status: 'Aktif',
          tanggalPensiun: '2060-01-01',
          statusPenugasan: s,
          version: 1,
        },
        true,
      ),
      400,
      `status penugasan ${JSON.stringify(s.slice(0, 6))}`,
    )
  }
  for (const qs of ['keadaan=hapus', 'status=semua', 'x=1', 'size=7', 'page=0', 'bagian=abc', 'q=a&q=b'])
    status(await penuh.call('GET', `${V}?${qs}`), 400, `query ${qs}`)
  const wild = JSON.parse((await penuh.call('GET', `${V}?q=${encodeURIComponent('%_')}`)).text)
  equal(wild.total, 0, 'q wildcard di-escape')
  for (const qs of [
    'mode=pratinjau&x=1',
    'mode=hapus',
    'mode=simpan&sidik=zz&harap=1',
    'mode=pratinjau&sheet=a&sheet=b',
  ])
    status(await impor(penuh, sah, qs), 400, `kueri impor ${qs}`)
  equal(
    Object.getOwnPropertyNames(Object.prototype)
      .filter((x) => !PROTO_ASLI.has(x))
      .join(','),
    '',
    'prototipe Object tidak tercemar',
  )
  for (const path of [V, `${V}/bagian`, `${V}/formasi`, `${V}/capabilities`])
    equal(
      (await baca.call('GET', path)).headers.get('cache-control'),
      'no-store',
      `no-store ${path.replace(V, '') || '/'}`,
    )
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'masukan jahat tidak meninggalkan jejak')

  const imporIsi = (data) => impor(penuh, data)
  contains(await imporIsi(Buffer.from('bukan zip sama sekali')), 'bukan_xlsx', 'bukan zip → 400')
  const utuh = zip([...wb('worksheets/sheet1.xml', 'SEC'), { name: 'xl/worksheets/sheet1.xml', text: lembarXml() }])
  status(await imporIsi(utuh), 200, 'berkas mentah sah → 200 (kontrol)')
  contains(await imporIsi(utuh.subarray(0, utuh.length - 40)), 'bukan_xlsx', 'zip terpotong → 400')
  contains(
    await imporIsi(
      zip([...wb('worksheets/sheet1.xml', 'SEC'), { name: 'xl/worksheets/sheet1.xml', text: lembarXml(), flags: 1 }]),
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
      ...wb('worksheets/sheet1.xml', 'SEC'),
      { name: 'xl/worksheets/sheet1.xml', raw: isiBom, deflate: true, usize },
    ])
    const t0 = Date.now()
    contains(await imporIsi(bom), 'bukan_xlsx', `zip bom ${label} → 400`)
    equal(Date.now() - t0 < 3000, true, `zip bom ${label} ditolak < 3 dtk`)
  }
  contains(
    await imporIsi(
      zip([
        ...wb('worksheets/sheet1.xml', 'SEC'),
        { name: 'xl/worksheets/sheet1.xml', text: lembarXml('Uji &#x110000;') },
      ]),
    ),
    'bukan_xlsx',
    'titik kode di luar Unicode → 400',
  )
  status(
    await imporIsi(zip([...wb('../../../etc/passwd', 'SEC'), { name: 'xl/worksheets/sheet1.xml', text: lembarXml() }])),
    400,
    'relasi sheet keluar folder → 400',
  )
  const ent = await imporIsi(
    zip([
      {
        name: 'xl/workbook.xml',
        text: '<?xml version="1.0"?><!DOCTYPE w [<!ENTITY a "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA">]><workbook><sheets><sheet name="SEC" sheetId="1" r:id="rId1"/></sheets></workbook>',
      },
      wb()[1],
      { name: 'xl/worksheets/sheet1.xml', text: lembarXml('KADEN &a;&a;') },
    ]),
  )
  equal(/AAAAAAAAAAAAAAAAAAAA/.test(ent.text), false, 'entity XML kustom tidak diekspansi')
  status(
    await imporIsi(
      berkas(Array.from({ length: 10001 }, (_, i) => ['', '', '', `J${i % 3}`, '', 'SEC BAGIAN', '', '', 0, 1, ''])),
    ),
    413,
    '10.001 baris → 413 terlalu_banyak',
  )
  status(
    await imporIsi(berkas([], { judul: [...J, ...Array.from({ length: 60 }, (_, i) => `X${i}`)] })),
    400,
    'judul > 64 kolom → 400',
  )
  status(await impor(penuh, sah, 'mode=pratinjau', { filename: 'absen.xlsm' }), 400, 'berkas bermakro (.xlsm) → 400')
  status(await impor(penuh, sah, 'mode=pratinjau', { fields: { x: '1' } }), 400, 'field multipart asing → 400')
  status(
    await penuh.upload(`${V}/impor?mode=pratinjau`, { filename: 'absen.xlsx', data: sah, fileField: 'berkas' }),
    400,
    'nama field berkas salah → 400',
  )
  // Review W1: workbook 20.000 <sheet> + relasi yang tidak pernah cocok (5 KB) — dulu kuadratik (22 dtk, event loop beku).
  const bomSheet = zip([
    {
      name: 'xl/workbook.xml',
      text: `<workbook><sheets>${'<sheet name="REKAP" r:id="z"/>'.repeat(20000)}</sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      text: `<Relationships>${'<Relationship Id="q" Target="worksheets/sheet1.xml"/>'.repeat(20000)}</Relationships>`,
    },
  ])
  let t0 = Date.now()
  const [rBom, rStatus] = await Promise.all([
    imporIsi(bomSheet),
    (async () => {
      await new Promise((ok) => setTimeout(ok, 50))
      const t = Date.now()
      await anon.call('GET', '/api/v1/system/status')
      return Date.now() - t
    })(),
  ])
  status(rBom, 413, 'W1: 20.000 sheet → 413 terlalu_banyak')
  equal(Date.now() - t0 < 2000, true, `W1: ditolak < 2 dtk (${Date.now() - t0} ms)`)
  equal(rStatus < 1000, true, `W1: /system/status tetap menjawab selama impor (${rStatus} ms)`)
  // Review W2: satu shared string 100 ribu karakter dirujuk 12 kolom × 2.000 baris — dulu diproses penuh per sel.
  const raksasa = `${'A'.repeat(99990)} B`
  const judulR = [...J, 'KEADAAN']
  const kolR = (i) => String.fromCharCode(65 + i)
  let barisR = `<row r="1">${judulR.map((_, i) => `<c r="${kolR(i)}1" t="s"><v>${i}</v></c>`).join('')}</row>`
  for (let n = 2; n <= 2001; n++)
    barisR += `<row r="${n}">${judulR.map((_, i) => `<c r="${kolR(i)}${n}" t="s"><v>${judulR.length}</v></c>`).join('')}</row>`
  const selRaksasa = zip([
    ...wb('worksheets/sheet1.xml', 'SEC'),
    {
      name: 'xl/sharedStrings.xml',
      text: `<sst>${[...judulR, raksasa].map((x) => `<si><t>${x}</t></si>`).join('')}</sst>`,
      deflate: true,
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      text: `<worksheet><sheetData>${barisR}</sheetData></worksheet>`,
      deflate: true,
    },
  ])
  t0 = Date.now()
  const rRaksasa = await imporIsi(selRaksasa)
  status(rRaksasa, 200, 'W2: sel raksasa → pratinjau bergalat (200)')
  contains(rRaksasa, 'teks_terlalu_panjang', 'W2: galat teks_terlalu_panjang')
  equal(Date.now() - t0 < 3000, true, `W2: diproses < 3 dtk (${Date.now() - t0} ms)`)
  equal(rRaksasa.text.length < 2_000_000, true, 'W2: respons tidak membawa isi sel raksasa')
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'berkas berbahaya tidak meninggalkan jejak')

  const eksporAwal = await ekspor()
  const hd = await baca.call('HEAD', `${V}/unduh`, null, true)
  status(hd, 405, 'HEAD /unduh → 405')
  equal(hd.headers.get('allow'), 'GET', 'Allow: GET')
  equal(await ekspor(), eksporAwal, 'HEAD tanpa audit export')
  const ud = await baca.call('GET', `${V}/unduh`)
  status(ud, 200, 'unduh semua')
  for (const [h, want] of [
    ['x-content-type-options', 'nosniff'],
    ['cache-control', 'no-store'],
  ])
    equal(ud.headers.get(h), want, `header ${h}`)
  equal(
    /^attachment; filename="?absen-nominatif\.xlsx"?$/.test(ud.headers.get('content-disposition') ?? ''),
    true,
    'Content-Disposition attachment aman',
  )
  const buf = ud.body
  const lembarZip = []
  for (let q = 0; q + 30 < buf.length && buf.readUInt32LE(q) === 0x04034b50;) {
    const cs = buf.readUInt32LE(q + 18)
    const nl = buf.readUInt16LE(q + 26)
    const xl = buf.readUInt16LE(q + 28)
    const nm = buf.toString('utf8', q + 30, q + 30 + nl)
    const st = q + 30 + nl + xl
    if (nm.startsWith('xl/worksheets/')) lembarZip.push(inflateRawSync(buf.subarray(st, st + cs)).toString('utf8'))
    q = st + cs
  }
  equal(lembarZip.length >= 2 && lembarZip.every((x) => !/<f[ >]/.test(x)), true, 'sheet unduhan tanpa elemen <f>')
  equal(
    lembarZip.some((x) => x.includes('=HYPERLINK(&quot;http://contoh.invalid&quot;) Sec A')),
    true,
    'nama berawalan = ditulis sebagai teks inlineStr',
  )
  equal(await ekspor(), eksporAwal + 1, 'audit export tercatat per unduhan GET (bukan HEAD)')

  const pp = JSON.parse((await impor(penuh, sah)).text)
  status(await impor(penuh, sah, `mode=simpan&sidik=${pp.sidik}&harap=${pp.harap}`), 200, 'simpan sah (R+M+U)')
  const m = (
    await env.pool.query(
      'SELECT status_penugasan, jabatan_lama, jabatan, unit_kerja FROM sdl_sumda_personel WHERE id=$1::uuid',
      [pid[0]],
    )
  ).rows[0]
  equal(
    `${m.status_penugasan}|${m.jabatan_lama}|${m.jabatan}|${m.unit_kerja}`,
    'NKRI 7|LAMA BARU|KADEN|SEC BAGIAN',
    'simpan hanya mengubah dua kolom Absen',
  )
  const audit = (
    await env.pool.query(
      "SELECT metadata::text AS m FROM sdl_audit_events WHERE subject_type IN ('subbagsumda.absen','subbagsumda.personel')",
    )
  ).rows
    .map((r) => r.m)
    .join('\n')
  equal(
    /NKRI|RAHASIA|LAMA BARU|HYPERLINK|Personel Sec|9927529900|SEC BAGIAN|KADEN/i.test(audit),
    false,
    'audit tanpa nama/NRP/status/jabatan/bagian',
  )

  const NRP_C = '99275299000003'
  const NRP_TAK = '99275299000999'
  await env.pool.query(
    `INSERT INTO sdl_sumda_personel(nrp,nama,jenis,pangkat,status,tanggal_pensiun,unit_kerja,jabatan,nivelering,created_by,updated_by)
    VALUES($1,'Personel Pensiun Sec','Polri','AKBP','Tidak aktif','2020-01-01','BAGIAN RAHASIA PENSIUN','JABATAN RAHASIA PENSIUN','NIV RAHASIA',$2,$2)`,
    [NRP_C, users.penuh_r5h52.id],
  )
  const rD2 = await impor(
    kelola,
    berkas([
      ['C', 'AKBP', NRP_C, 'KADEN', '', 'SEC BAGIAN', '', 'NKRI 1', 29, 1, ''],
      ['D', 'AKBP', NRP_TAK, 'KADEN', '', 'SEC BAGIAN', '', 'NKRI 1', 29, 1, ''],
    ]),
  )
  status(rD2, 200, 'D2: pratinjau oleh R+M (tanpa personel.read)')
  equal(/RAHASIA/.test(rD2.text), false, 'D2: tanpa bagian/jabatan/nivelering Master personel non-Aktif')
  const kodeD2 = (n) =>
    JSON.parse(rD2.text)
      .peringatan.filter((x) => x.nomor === n)
      .map((x) => x.kode)
      .join()
  equal(kodeD2(NRP_C), kodeD2(NRP_TAK), 'D2: NRP non-Aktif dijawab sama dengan NRP tak dikenal')
  equal(kodeD2(NRP_C), 'nomor_tidak_dikenal', 'D2: kode nomor_tidak_dikenal')

  const bgBesar = item(await penuh.call('POST', `${V}/formasi/bagian`, { nama: 'SEC BESAR' }, true))
  let ditolak = null
  for (let i = 0; i < 25 && !ditolak; i++) {
    const r = await penuh.call(
      'POST',
      `${V}/formasi/jabatan`,
      { bagianId: bgBesar.id, jabatan: `SEC J${i}`, dsp: 999 },
      true,
    )
    if (r.status !== 201) ditolak = r
  }
  status(ditolak, 409, 'D1: tambah jabatan melewati 20.000 slot → 409')
  equal(ditolak.text.trim(), '{"error":"batas_formasi"}', 'D1: kode batas_formasi')
  const slot = (await env.pool.query('SELECT coalesce(sum(dsp),0)::int AS n FROM sdl_sumda_absen_formasi')).rows[0].n
  equal(slot <= 20000, true, `D1: total slot tetap ≤ 20.000 (${slot})`)
  const fjNaik = (await env.pool.query("SELECT id::text, version FROM sdl_sumda_absen_formasi WHERE jabatan='KADEN'"))
    .rows[0]
  status(
    await penuh.call(
      'PATCH',
      `${V}/formasi/jabatan/${fjNaik.id}`,
      { jabatan: 'KADEN', nivelering: '', dsp: 999, urutan: 10, version: fjNaik.version },
      true,
    ),
    409,
    'D1: PATCH DSP melewati batas → 409',
  )
  const besar = berkas(
    Array.from({ length: 30 }, () => ['', '', '', 'SEC JABATAN IMPOR', '', 'SEC IMPOR BESAR', '', '', 0, 2, '']),
  )
  const pB = JSON.parse((await impor(penuh, besar)).text)
  const sebelumD1 = (await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_absen_bagian')).rows[0].n
  status(
    await impor(penuh, besar, `mode=simpan&sidik=${pB.sidik}&harap=${pB.harap}`),
    409,
    'D1: impor simpan melewati batas → 409, batal seluruhnya',
  )
  equal(
    (await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_absen_bagian')).rows[0].n,
    sebelumD1,
    'D1: impor yang ditolak tidak meninggalkan bagian',
  )

  const opId = users.penuh_r5h52.id
  await env.pool.query(
    "UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1",
    [opId],
  )
  try {
    status(await penuh.call('GET', V), 403, 'grant kedaluwarsa')
  } finally {
    await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [opId])
  }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='br_r5h52_penuh'")
  try {
    status(await penuh.call('GET', V), 403, 'role nonaktif')
  } finally {
    await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='br_r5h52_penuh'")
  }
  await env.pool.query("DELETE FROM sdl_role_permissions WHERE role_key='br_r5h52_penuh' AND permission_key=$1", [U])
  try {
    contains(
      await penuh.call('GET', `${V}/capabilities`),
      '"canImport":false',
      'personel.update dicabut → canImport false',
    )
    status(
      await impor(penuh, sah, `mode=simpan&sidik=${pp.sidik}&harap=${pp.harap}`),
      403,
      'personel.update dicabut → simpan 403',
    )
  } finally {
    await env.grantPermissions('br_r5h52_penuh', [U])
  }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [opId])
  try {
    status(await penuh.call('GET', V), 403, 'must_change_password GET')
    status(await penuh.call('POST', `${V}/formasi/bagian`, { nama: 'SEC MCP' }, true), 403, 'must_change_password POST')
  } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [opId])
  }
  status(await penuh.call('GET', V), 200, 'akun pulih')
  await env.revokeGrants(opId, 'br_r5h52_penuh')
  status(await penuh.call('GET', V), 403, 'grant dicabut')
}
