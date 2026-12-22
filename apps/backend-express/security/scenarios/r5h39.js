import { createServer } from 'node:http'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { buildXlsx } from '../../src/http/xlsx.js'
import { contains, equal, status } from '../assert.js'
import { Browser } from '../browser.js'
import { awalanUji, nipUji, nrpUji } from '../nomor-uji.js'
import { wb, zip } from '../xlsx-uji.js'

const KGB = '/api/v1/subbagsumda/kgb'
const IMPOR = `${KGB}/impor`
const KARIER = '/api/v1/subbagsumda/karier'
const EKSPOR = '/api/v1/subbagsumda/laporan/ekspor'
const PALSU = '00000000-0000-4000-8000-000000000000'
const raw = (s) => Buffer.from(s, 'utf8')
const AWALAN = awalanUji('39')
const N = (label) => nrpUji(AWALAN, label)
const JUDUL = [
  'NO',
  'NAMA',
  'PANGKAT',
  'NRP',
  'GAJI POKOK',
  'GAJI TERBARU',
  'KGB',
  'TMT',
  'KGB BERIKUTNYA',
  'NO KEP GAJI',
  'KET',
]
const berkas = (rows) =>
  buildXlsx([
    {
      name: '2025-2026',
      rows: [['RAKAP DAFTAR KGB YANG SUDAH SELESAI'], JUDUL.map((v) => ({ v, bold: true })), ...rows],
    },
  ])
const sheetXml = (nama) =>
  '<worksheet><sheetData><row r="1">' +
  ['NAMA', 'PANGKAT', 'NRP', 'GAJI POKOK', 'GAJI TERBARU', 'KGB', 'TMT', 'KGB BERIKUTNYA']
    .map((j, i) => `<c r="${'ABCDEFGH'[i]}1" t="inlineStr"><is><t>${j}</t></is></c>`)
    .join('') +
  '</row>' +
  `<row r="2"><c r="A2" t="inlineStr"><is><t>${nama}</t></is></c><c r="B2" t="inlineStr"><is><t>BRIPKA</t></is></c>` +
  '<c r="C2" t="inlineStr"><is><t>99273900000001</t></is></c><c r="D2"><v>3000000</v></c><c r="E2"><v>3100000</v></c><c r="F2"><v>8</v></c>' +
  '<c r="G2" t="inlineStr"><is><t>01-03-2026</t></is></c><c r="H2" t="inlineStr"><is><t>01-03-2028</t></is></c></row></sheetData></worksheet>'
const wbKgb = (target) => wb(target, '2025-2026')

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

export async function verifyR5H39SumdaKgb({ env }) {
  const R = 'subbagsumda.kgb.read'
  const M = 'subbagsumda.kgb.manage'
  const I = 'subbagsumda.kgb.impor'
  const E = 'subbagsumda.laporan.export'
  const roles = {
    br_r5h39_penuh: [R, M, I],
    br_r5h39_baca: [R],
    br_r5h39_kelola: [M],
    br_r5h39_impor: [I],
    br_r5h39_ekspor: [R, E],
    br_r5h39_karier: ['subbagsumda.personel.read', 'subbagsumda.karier.manage'],
  }
  for (const [role, perms] of Object.entries(roles)) {
    await env.createRole(role, role)
    await env.grantPermissions(role, perms)
  }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const nama = {
    penuh_r5h39: 'br_r5h39_penuh',
    baca_r5h39: 'br_r5h39_baca',
    kelola_r5h39: 'br_r5h39_kelola',
    impor_r5h39: 'br_r5h39_impor',
    ekspor_r5h39: 'br_r5h39_ekspor',
    karier_r5h39: 'br_r5h39_karier',
  }
  const users = {}
  for (const [name, role] of Object.entries(nama)) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagsumda')
    await env.grant(users[name].id, role, 'subbagsumda', 'unit', { reason: 'Isolated R5H39 grant only' })
  }
  const luar = await env.createUser('luar_r5h39')
  await env.attachUnit(luar.id, 'subbagren')
  await env.grant(luar.id, 'br_r5h39_penuh', 'subbagren', 'unit', { reason: 'Isolated R5H39 grant only' })
  const tanpaUnit = await env.createUser('tanpaunit_r5h39')
  await env.attachUnit(tanpaUnit.id, 'subbagren')
  await env.grant(tanpaUnit.id, 'br_r5h39_penuh', 'subbagsumda', 'unit', { reason: 'Isolated R5H39 grant only' })
  const anon = await env.newBrowser()
  const [penuh, baca, kelola, impor, ekspor, karier, sLuar, sTanpaUnit] = await Promise.all(
    [...Object.keys(nama), 'luar_r5h39', 'tanpaunit_r5h39'].map((u) => env.newSession(u)),
  )
  const sa = await env.loginSuperadmin()
  const json = (r) => JSON.parse(r.text)
  const item = (r) => {
    const j = JSON.parse(r.text)
    if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 160)}`)
    return j.item
  }
  const pratinjau = (s, data, csrf = true) =>
    s.upload(`${IMPOR}?mode=pratinjau`, { filename: 'rakap.xlsx', data, csrf })

  const personel = async (label, extra = {}) => {
    const v = { nrp: N(label), nip: null, jenis: 'Polri', pangkat: 'BRIPKA', tmt: '2026-03-01', kgb: '8', ...extra }
    return (
      await env.pool.query(
        `INSERT INTO sdl_sumda_personel(nrp,nip,nama,jenis,pangkat,status,tanggal_pensiun,tmt_kgb,kgb,unit_kerja,created_by,updated_by)
       VALUES($1,$2,$3,$4,$5,'Aktif','2045-01-01',$6::date,$7,'Bagian Uji',$8,$8) RETURNING id::text, version`,
        [v.nrp, v.nip, `Personel Uji KGB ${label}`, v.jenis, v.pangkat, v.tmt, v.kgb, users.penuh_r5h39.id],
      )
    ).rows[0]
  }
  const pA = await personel('A')
  const pB = await personel('B')
  const pC = await personel('C')
  await personel('PNS', { nrp: null, nip: nipUji(AWALAN, 'PNS'), jenis: 'PNS', pangkat: 'III/a' })
  const isi = (p, extra = {}) => ({
    personelId: p.id,
    pangkatGolongan: 'BRIPKA',
    bagian: '',
    tmt: '2026-03-01',
    mkg: 8,
    gajiLama: 3123400,
    gajiBaru: 3223400,
    kepDari: 'KAPOLDA',
    kepNomor: 'KEP/77/III/2026',
    kepTanggal: '2026-02-10',
    kepTmt: '2026-03-01',
    kepMkg: '8 TAHUN',
    berikutnya: '2028-03-01',
    skGajiNomor: 'SKG/RAHASIA/123',
    skGajiTanggal: '2026-02-15',
    keterangan: 'Catatan rahasia',
    ...extra,
  })
  const GET = [`${KGB}/jadwal`, KGB, `${KGB}/rekap`, `${KGB}/${PALSU}`]
  const sah = berkas([
    [
      1,
      'Personel Uji KGB B',
      'BRIPKA',
      N('B'),
      'Rp 3.123.400',
      3223400,
      '8 TAHUN',
      '01-03-2026',
      '01-03-2028',
      'SKG/IMPOR/9',
      'Ket impor',
    ],
  ])

  for (const p of [...GET, `${KGB}/capabilities`, `${IMPOR}/contoh`])
    status(await anon.call('GET', p), 401, `anonim GET ${p}`)
  status(await anon.call('POST', KGB, isi(pA), true), 401, 'anonim POST')
  status(await anon.upload(`${IMPOR}?mode=pratinjau`, { filename: 'rakap.xlsx', data: sah }), 401, 'anonim impor')
  for (const p of [...GET, `${IMPOR}/contoh`]) status(await sa.call('GET', p), 403, `Superadmin GET ${p}`)
  status(await sa.call('POST', KGB, isi(pA), true), 403, 'Superadmin POST')
  status(await sa.call('PATCH', `${KGB}/${PALSU}`, { version: 1 }, true), 403, 'Superadmin PATCH')
  status(await sa.call('DELETE', `${KGB}/${PALSU}?version=1`, null, true), 403, 'Superadmin DELETE')
  status(await sa.upload(`${IMPOR}?mode=pratinjau`, { filename: 'rakap.xlsx', data: sah }), 403, 'Superadmin impor')
  const demo = await appLain(env, { demoSuperadminWorkspace: true })
  try {
    const b = await new Browser(demo.base).bootstrap()
    const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
    status(
      await b.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true),
      200,
      'login Superadmin di app demo',
    )
    status(await b.call('GET', `${KGB}/jadwal`), 403, 'Superadmin demo GET jadwal')
    status(await b.call('POST', KGB, isi(pA), true), 403, 'Superadmin demo POST')
    contains(
      await b.call('GET', `${KGB}/capabilities`),
      '"canRead":false,"canManage":false,"canImport":false,"canExport":false',
      'Superadmin demo capabilities kosong',
    )
  } finally {
    await demo.close()
  }
  for (const [s, label] of [
    [sLuar, 'grant unit lain'],
    [sTanpaUnit, 'grant tanpa keanggotaan unit'],
  ]) {
    contains(
      await s.call('GET', `${KGB}/capabilities`),
      '"canRead":false,"canManage":false,"canImport":false,"canExport":false',
      `${label}: capabilities kosong`,
    )
    status(await s.call('GET', `${KGB}/jadwal`), 403, `${label}: GET jadwal`)
    status(await s.call('POST', KGB, isi(pA), true), 403, `${label}: POST`)
    status(await s.upload(`${IMPOR}?mode=pratinjau`, { filename: 'rakap.xlsx', data: sah }), 403, `${label}: impor`)
  }
  status(await penuh.call('POST', KGB, isi(pA), false), 403, 'POST tanpa CSRF')
  status(await penuh.call('POST', KGB, isi(pA), true, { origin: 'https://evil.example' }), 403, 'POST Origin asing')
  status(
    await penuh.upload(`${IMPOR}?mode=pratinjau`, { filename: 'rakap.xlsx', data: sah, csrf: false }),
    403,
    'impor tanpa CSRF',
  )

  contains(
    await penuh.call('GET', `${KGB}/capabilities`),
    '"canRead":true,"canManage":true,"canImport":true,"canExport":false',
    'capabilities penuh',
  )
  contains(
    await impor.call('GET', `${KGB}/capabilities`),
    '"canRead":false,"canManage":false,"canImport":false',
    'impor tanpa read: canImport false',
  )
  for (const p of [`${KGB}/jadwal`, KGB, `${KGB}/rekap`]) status(await baca.call('GET', p), 200, `baca GET ${p}`)
  status(await baca.call('POST', KGB, isi(pA), true), 403, 'baca POST')
  status(await baca.call('PATCH', `${KGB}/${PALSU}`, { version: 1 }, true), 403, 'baca PATCH')
  status(await baca.call('DELETE', `${KGB}/${PALSU}?version=1`, null, true), 403, 'baca DELETE')
  status(await pratinjau(baca, sah), 403, 'baca impor')
  status(await baca.call('GET', `${IMPOR}/contoh`), 403, 'baca contoh impor')
  for (const p of [`${KGB}/jadwal`, KGB, `${KGB}/rekap`])
    status(await kelola.call('GET', p), 403, `kelola tanpa read GET ${p}`)
  status(await pratinjau(kelola, sah), 403, 'kelola impor')
  // Impor tanpa read → 403 SEBELUM berkas dibaca: berkas > 5 MB dan multipart rusak tetap 403 (bukan 413/400).
  status(await pratinjau(impor, sah), 403, 'impor tanpa read: pratinjau')
  status(await pratinjau(impor, Buffer.alloc(6 << 20, 0x41)), 403, 'impor tanpa read: berkas 6 MB tetap 403')
  status(
    await impor.call('POST', `${IMPOR}?mode=pratinjau`, raw('--rusak\r\nbukan multipart'), true, {
      contentType: 'multipart/form-data; boundary=rusak',
    }),
    403,
    'impor tanpa read: multipart rusak tetap 403',
  )
  status(await impor.call('GET', `${IMPOR}/contoh`), 200, 'impor: berkas contoh')
  status(await ekspor.call('GET', `${EKSPOR}/kgb`), 200, 'ekspor (read + export) CSV kgb')
  status(await baca.call('GET', `${EKSPOR}/kgb`), 403, 'baca tanpa laporan.export → 403')

  // K5: manage memajukan HANYA tmt_kgb/kgb Master, tanpa personel.update.
  const pv = (await env.pool.query('SELECT nama, status, version FROM sdl_sumda_personel WHERE id=$1::uuid', [pC.id]))
    .rows[0]
  for (const [label, m] of [
    ['nama', { nama: 'Diganti' }],
    ['status', { status: 'Tidak aktif' }],
    ['tanggalPensiun', { tanggalPensiun: '2030-01-01' }],
  ])
    status(
      await kelola.call(
        'POST',
        KGB,
        isi(pC, { perbaruiMaster: { tmtKgb: '2028-03-01', kgb: '10', personelVersion: pv.version, ...m } }),
        true,
      ),
      400,
      `perbaruiMaster kunci ${label}`,
    )
  status(
    await kelola.call(
      'POST',
      KGB,
      raw(
        JSON.stringify(isi(pC)).replace(
          /}$/,
          `,"perbaruiMaster":{"__proto__":{"x":1},"tmtKgb":"2028-03-01","kgb":"10","personelVersion":${pv.version}}}`,
        ),
      ),
      true,
    ),
    400,
    'perbaruiMaster __proto__',
  )
  // R3: versi personel basi -> 409 personel_berubah, register TIDAK tersimpan, Master tetap.
  const basi = await kelola.call(
    'POST',
    KGB,
    isi(pC, { perbaruiMaster: { tmtKgb: '2028-03-01', kgb: '10', personelVersion: pv.version + 7 } }),
    true,
  )
  status(basi, 409, 'perbaruiMaster versi basi')
  contains(basi, 'personel_berubah', 'kode personel_berubah')
  equal(
    (await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_kgb WHERE personel_id=$1::uuid', [pC.id])).rows[0]
      .n,
    0,
    'versi basi: register tidak tersimpan',
  )
  equal(
    (await env.pool.query('SELECT version FROM sdl_sumda_personel WHERE id=$1::uuid', [pC.id])).rows[0].version,
    pv.version,
    'versi basi: Master tetap',
  )
  const kC = await kelola.call(
    'POST',
    KGB,
    isi(pC, { perbaruiMaster: { tmtKgb: '2028-03-01', kgb: '10', personelVersion: pv.version } }),
    true,
  )
  status(kC, 201, 'kelola tanpa personel.update memajukan Master')
  const pc2 = (
    await env.pool.query(
      'SELECT nama, status, version, tmt_kgb::text AS t, kgb FROM sdl_sumda_personel WHERE id=$1::uuid',
      [pC.id],
    )
  ).rows[0]
  equal(
    `${pc2.nama}|${pc2.status}|${pc2.t}|${pc2.kgb}|${pc2.version}`,
    `${pv.nama}|${pv.status}|2028-03-01|10|${pv.version + 1}`,
    'hanya tmt_kgb/kgb Master berubah',
  )
  status(await kelola.call('GET', `${KGB}/${item(kC).id}`), 403, 'kelola tanpa read GET detail')
  // Review D1: batas perbaruiMaster — KGB fiktif TMT 1970 + SUDAH MAKSIMAL tidak bisa menghapus personel dari Jadwal.
  const pD = await personel('D')
  const fiktif = await kelola.call(
    'POST',
    KGB,
    isi(pD, {
      tmt: '1970-01-01',
      mkg: 30,
      sudahMaksimal: true,
      berikutnya: '',
      perbaruiMaster: { kgb: 'SUDAH MAKSIMAL', personelVersion: pD.version },
    }),
    true,
  )
  status(fiktif, 409, 'perbaruiMaster TMT lebih tua dari Master')
  contains(fiktif, 'tmt_lebih_tua_dari_master', 'kode tmt_lebih_tua_dari_master')
  contains(
    await kelola.call(
      'POST',
      KGB,
      isi(pD, {
        sudahMaksimal: true,
        berikutnya: '',
        perbaruiMaster: { kgb: 'SUDAH MAKSIMAL', personelVersion: pD.version },
      }),
      true,
    ),
    'maksimal_terlalu_dini',
    'SUDAH MAKSIMAL MKG 8 → 400',
  )
  contains(
    await kelola.call(
      'POST',
      KGB,
      isi(pD, {
        berikutnya: '2100-03-01',
        perbaruiMaster: { tmtKgb: '2100-03-01', kgb: '10', personelVersion: pD.version },
      }),
      true,
    ),
    'master_terlalu_jauh',
    'TMT KGB 2100 → 400',
  )
  const pd2 = (
    await env.pool.query('SELECT version, tmt_kgb::text AS t, kgb FROM sdl_sumda_personel WHERE id=$1::uuid', [pD.id])
  ).rows[0]
  equal(
    `${pd2.t}|${pd2.kgb}|${pd2.version}`,
    `2026-03-01|8|${pD.version}`,
    'Master pD tidak berubah oleh percobaan yang ditolak',
  )

  const a = item(await penuh.call('POST', KGB, isi(pA), true))
  const a2 = item(
    await penuh.call(
      'PATCH',
      `${KGB}/${a.id}`,
      { ...isi(pA, { gajiBaru: 3323400, keterangan: 'Koreksi rahasia' }), personelId: undefined, version: a.version },
      true,
    ),
  )
  equal(a2.gajiBaru, 3323400, 'koreksi tersimpan')
  status(
    await penuh.call('PATCH', `${KGB}/${a.id}`, { ...isi(pA), personelId: undefined, version: a.version }, true),
    409,
    'koreksi version basi',
  )
  status(
    await penuh.call('PATCH', `${KGB}/${a.id}`, { ...isi(pA), personelId: undefined, version: a2.version }),
    403,
    'PATCH tanpa CSRF',
  )
  status(await penuh.call('DELETE', `${KGB}/${a.id}?version=${a2.version}`), 403, 'DELETE tanpa CSRF')
  const p1 = json(await pratinjau(penuh, sah))
  status(
    await penuh.upload(`${IMPOR}?mode=simpan&sidik=${p1.sidik}&harap=${p1.harap}`, {
      filename: 'rakap.xlsx',
      data: sah,
    }),
    200,
    'impor simpan',
  )
  const galatGaji = await pratinjau(
    penuh,
    berkas([[1, 'Personel Uji KGB A', 'BRIPKA', N('A'), 2987600, 2876500, 8, '01-03-2030', '01-03-2032', '', '']]),
  )
  status(galatGaji, 200, 'pratinjau baris gaji_turun')
  contains(galatGaji, 'gaji_turun', 'galat gaji_turun dilaporkan')
  equal(/2987600|2876500|2\.987\.600/.test(galatGaji.text), false, 'badan galat impor tanpa nilai gaji')
  status(await penuh.call('DELETE', `${KGB}/${a.id}?version=${a2.version}`, null, true), 204, 'arsip')
  const ids = (await env.pool.query('SELECT id::text FROM sdl_sumda_kgb')).rows.map((r) => r.id)
  const audit =
    (
      await env.pool.query(
        "SELECT string_agg(metadata::text, ' ') AS t FROM sdl_audit_events WHERE subject_type='subbagsumda.kgb' OR (subject_type='subbagsumda.personel' AND subject_id = ANY($1::text[]))",
        [[pA.id, pB.id, pC.id]],
      )
    ).rows[0].t ?? ''
  const riwayat =
    (
      await env.pool.query(
        "SELECT string_agg(array_to_string(fields, ','), ' ') AS t FROM sdl_sumda_kgb_riwayat WHERE kgb_id = ANY($1::uuid[])",
        [ids],
      )
    ).rows[0].t ?? ''
  for (const [label, isiTeks] of [
    ['audit', audit],
    ['riwayat', riwayat],
  ]) {
    equal(
      /3123400|3223400|3323400|SKG\/|KEP\/77|rahasia|Ket impor|Bagian Uji|Personel Uji/i.test(isiTeks),
      false,
      `${label} tanpa gaji, nomor SK, keterangan, nama`,
    )
  }
  contains({ text: audit }, '"fields"', 'audit koreksi memuat nama field')

  const id = users.penuh_r5h39.id
  await env.pool.query(
    "UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1",
    [id],
  )
  try {
    status(await penuh.call('GET', `${KGB}/jadwal`), 403, 'grant kedaluwarsa')
  } finally {
    await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [id])
  }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='br_r5h39_penuh'")
  try {
    status(await penuh.call('GET', `${KGB}/jadwal`), 403, 'role nonaktif')
  } finally {
    await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='br_r5h39_penuh'")
  }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [id])
  try {
    status(await penuh.call('GET', `${KGB}/jadwal`), 403, 'must_change_password GET')
    status(await pratinjau(penuh, sah), 403, 'must_change_password impor')
  } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [id])
  }
  status(await penuh.call('GET', `${KGB}/jadwal`), 200, 'akun pulih')

  await env.pool.query(
    "UPDATE sdl_sumda_kgb SET sk_gaji_nomor='=HYPERLINK(\"http://contoh.invalid\")', keterangan='@SUM(1+1)' WHERE personel_id=$1::uuid",
    [pB.id],
  )
  const csv = await ekspor.call('GET', `${EKSPOR}/kgb`)
  contains(csv, `"'=HYPERLINK(""http://contoh.invalid"")"`, 'CSV menetralkan formula nomor SK')
  contains(csv, `"'@SUM(1+1)"`, 'CSV menetralkan formula keterangan')
  for (const [label, v] of [
    ['zero-width', 'Ket​erangan'],
    ['U+202E', 'Ket‮erangan'],
    ['NUL', 'Ket\u0000'],
  ]) {
    status(
      await penuh.call('POST', KGB, isi(pB, { tmt: '2030-03-01', berikutnya: '2032-03-01', keterangan: v }), true),
      400,
      `keterangan ${label}`,
    )
  }
  status(await penuh.call('POST', KGB, { ...isi(pB), x: 1 }, true), 400, 'field asing')
  status(
    await penuh.call('POST', KGB, raw(`{"__proto__":{"polluted":1},"personelId":"${pB.id}"}`), true),
    400,
    'kunci __proto__',
  )
  status(await penuh.call('GET', `${KGB}/${PALSU}`), 404, 'UUID palsu')
  status(await penuh.call('GET', `${KGB}/bukan-uuid`), 404, 'id bukan UUID (idParam Sumda: 404)')
  status(await penuh.call('GET', `${KGB}/jadwal?x=1`), 400, 'kunci query asing')
  for (const q of ['%', '_', '%25'])
    equal(
      json(await penuh.call('GET', `${KGB}/jadwal?q=${encodeURIComponent(q)}`)).total,
      0,
      `q ${q} tidak membuka seluruh daftar`,
    )
  contains(await pratinjau(penuh, Buffer.from('bukan zip sama sekali')), 'bukan_xlsx', 'bukan zip → 400')
  const lembar = sheetXml('Uji Zip Kgb')
  const utuh = zip([...wbKgb(), { name: 'xl/worksheets/sheet1.xml', text: lembar }])
  status(await pratinjau(penuh, utuh), 200, 'zip mentah sah terbaca (kontrol)')
  contains(await pratinjau(penuh, utuh.subarray(0, utuh.length - 40)), 'bukan_xlsx', 'zip terpotong → 400')
  const isiBom = Buffer.alloc(200 << 20, 0x20)
  for (const [label, usize] of [
    ['header jujur', undefined],
    ['header berbohong', 100],
  ]) {
    const bom = zip([...wbKgb(), { name: 'xl/worksheets/sheet1.xml', raw: isiBom, deflate: true, usize }])
    const t0 = Date.now()
    contains(await pratinjau(penuh, bom), 'bukan_xlsx', `zip bom ${label} → 400`)
    equal(Date.now() - t0 < 3000, true, `zip bom ${label} ditolak < 3 dtk`)
  }
  const entity = zip([
    {
      name: 'xl/workbook.xml',
      text: '<?xml version="1.0"?><!DOCTYPE w [<!ENTITY a "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA">]><workbook><sheets><sheet name="2025-2026" sheetId="1" r:id="rId1"/></sheets></workbook>',
    },
    wbKgb()[1],
    { name: 'xl/worksheets/sheet1.xml', text: sheetXml('Uji &a;&a;&a; Entitas') },
  ])
  equal(/AAAAAAAAAAAAAAAAAAAA/.test((await pratinjau(penuh, entity)).text), false, 'entity XML kustom tidak diekspansi')
  const banyak = berkas(
    Array.from({ length: 5100 }, (_, i) => [
      i + 1,
      `Personel Banyak ${i}`,
      'BRIPKA',
      N(`BANYAK${i}`),
      3000000,
      3100000,
      8,
      '01-03-2026',
      '01-03-2028',
      '',
      '',
    ]),
  )
  status(await pratinjau(penuh, banyak), 413, 'lebih dari 5000 baris → 413')
  status(
    await penuh.upload(`${IMPOR}?mode=pratinjau&x=1`, { filename: 'rakap.xlsx', data: sah }),
    400,
    'impor kunci query asing',
  )
  status(
    await penuh.upload(`${IMPOR}?mode=pratinjau`, { filename: 'rakap.exe', data: sah }),
    400,
    'impor nama berkas bukan .xlsx',
  )

  // Review W1: PANGKAT impor lewat teks() — format tak terlihat dan NUL jadi galat baris, bukan tersimpan / 503 saat simpan.
  const barisPangkat = (p) =>
    berkas([[1, 'Personel Uji KGB A', p, N('A'), 3000000, 3100000, 8, '01-03-2034', '01-03-2036', '', '']])
  for (const [label, data] of [
    ['U+202E', barisPangkat('BRIPKA/\u202EX')],
    ['zero-width', barisPangkat('BRIP\u200BKA')],
    [
      'NUL &#0;',
      zip([
        ...wbKgb(),
        {
          name: 'xl/worksheets/sheet1.xml',
          text: sheetXml('Personel Uji KGB A')
            .replace('<t>BRIPKA</t>', '<t>BRIPKA/&#0;</t>')
            .replace('99273900000001', N('A')),
        },
      ]),
    ],
  ]) {
    const r = json(await pratinjau(penuh, data))
    equal(`${r.ringkasan?.baru}|${r.ringkasan?.galat}`, '0|1', `PANGKAT ${label} → galat baris`)
  }
  equal(
    (
      await env.pool.query(
        "SELECT count(*)::int AS n FROM sdl_sumda_kgb WHERE pangkat_golongan ~ '[\\u200B-\\u200F\\u202A-\\u202E\\u2066-\\u2069\\uFEFF]'",
      )
    ).rows[0].n,
    0,
    'pangkat_golongan tanpa format tak terlihat',
  )
  // Review D2: nomor yang dipakai dua personel aktif (NRP X = NIP Y) → nomor_ambigu, tidak menebak pemilik.
  const ambigu = N('AMB')
  await personel('AMB1', { nrp: ambigu })
  await personel('AMB2', { nrp: null, nip: ambigu })
  const ra = json(
    await pratinjau(
      penuh,
      berkas([[1, 'Personel Uji KGB AMB', 'BRIPKA', ambigu, 3000000, 3100000, 8, '01-03-2026', '01-03-2028', '', '']]),
    ),
  )
  equal(`${ra.galat?.[0]?.kode}|${ra.ringkasan?.baru}`, 'nomor_ambigu|0', 'nomor dipakai dua personel → nomor_ambigu')

  for (const [s, label] of [
    [karier, 'karier.manage'],
    [penuh, 'kgb penuh tanpa karier.manage'],
  ]) {
    const r = await s.call(
      'POST',
      KARIER,
      {
        personelId: pA.id,
        jenis: 'KGB',
        nomorReferensi: '',
        tanggalUsulan: '2026-11-01',
        tanggalEfektif: '',
        usulan: {},
        catatan: '',
      },
      true,
    )
    if (label === 'karier.manage') {
      status(r, 400, `Karier POST KGB (${label})`)
      contains(r, 'jenis_ditutup', 'kode jenis_ditutup')
    } else status(r, 403, `Karier POST KGB (${label})`)
  }

  // Pencabutan terakhir: grant dicabut.
  await env.revokeGrants(id, 'br_r5h39_penuh')
  status(await penuh.call('GET', `${KGB}/jadwal`), 403, 'grant dicabut')
  status(
    await penuh.call('POST', KGB, isi(pB, { tmt: '2030-03-01', berikutnya: '2032-03-01' }), true),
    403,
    'grant dicabut: POST',
  )
}
