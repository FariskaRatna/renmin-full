import { createServer } from 'node:http'
import { inflateRawSync } from 'node:zlib'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { contains, equal, status } from '../assert.js'
import { Browser } from '../browser.js'

const V = '/api/v1/subbagsumda/absen'
const raw = (s) => Buffer.from(s, 'utf8')
const PROTO_ASLI = new Set(Object.getOwnPropertyNames(Object.prototype))
const PENANDA = 'PENANDA-RAHASIA-KM-55'
const ACAK = '7b0c8f0e-5d9a-4c61-9a3e-0f2b6c1d4e55'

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

function lembarXlsx(buf) {
  const out = []
  for (let q = 0; q + 30 < buf.length && buf.readUInt32LE(q) === 0x04034b50;) {
    const cs = buf.readUInt32LE(q + 18)
    const nl = buf.readUInt16LE(q + 26)
    const xl = buf.readUInt16LE(q + 28)
    const nm = buf.toString('utf8', q + 30, q + 30 + nl)
    const st = q + 30 + nl + xl
    if (nm.startsWith('xl/worksheets/')) out.push(inflateRawSync(buf.subarray(st, st + cs)).toString('utf8'))
    q = st + cs
  }
  return out
}

export async function verifyR5H55SumdaAbsenKeluarMasuk({ env }) {
  const R = 'subbagsumda.absen.read'
  const M = 'subbagsumda.absen.manage'
  const roles = { br_r5h55_kelola: [R, M], br_r5h55_baca: [R], br_r5h55_m: [M] }
  for (const [role, perms] of Object.entries(roles)) {
    await env.createRole(role, role)
    await env.grantPermissions(role, perms)
  }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role] of [
    ['kelola_r5h55', 'br_r5h55_kelola'],
    ['baca_r5h55', 'br_r5h55_baca'],
    ['m_r5h55', 'br_r5h55_m'],
  ]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagsumda')
    await env.grant(users[name].id, role, 'subbagsumda', 'unit', { reason: 'Isolated R5H55 grant only' })
  }
  const luar = await env.createUser('luar_r5h55')
  await env.attachUnit(luar.id, 'subbagren')
  await env.grant(luar.id, 'br_r5h55_kelola', 'subbagren', 'unit', { reason: 'Isolated R5H55 grant only' })
  const tanpaUnit = await env.createUser('tanpaunit_r5h55')
  await env.attachUnit(tanpaUnit.id, 'subbagren')
  await env.grant(tanpaUnit.id, 'br_r5h55_kelola', 'subbagsumda', 'unit', { reason: 'Isolated R5H55 grant only' })

  const anon = await env.newBrowser()
  const [kelola, baca, mSaja, sLuar, sTanpaUnit] = await Promise.all(
    ['kelola_r5h55', 'baca_r5h55', 'm_r5h55', 'luar_r5h55', 'tanpaunit_r5h55'].map((u) => env.newSession(u)),
  )
  const sa = await env.loginSuperadmin()
  const item = (r) => {
    const j = JSON.parse(r.text)
    if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 160)}`)
    return j.item
  }
  const opId = users.kelola_r5h55.id

  // Data awal: bagian Luar Struktur + dua personel (Aktif dan Tidak aktif) dibuat langsung (Master di luar cakupan skenario).
  item(
    await kelola.call(
      'POST',
      `${V}/formasi/bagian`,
      { nama: 'SEC55 LUAR STRUKTUR', urutan: 55, kelompok: 'Luar Struktur' },
      true,
    ),
  )
  const orang = async (nrp, st) =>
    (
      await env.pool.query(
        `INSERT INTO sdl_sumda_personel(nrp,nama,jenis,pangkat,status,tanggal_pensiun,unit_kerja,jabatan,nivelering,tanda,status_penugasan,jabatan_lama,created_by,updated_by)
     VALUES($1,'Sec Lima Lima','Polri','AKBP',$2,'2060-01-01','SEC55 LUAR STRUKTUR','PAMEN (PENUGASAN PD BNPT)','','','','',$3,$3) RETURNING id::text`,
        [nrp, st, opId],
      )
    ).rows[0].id
  const pAktif = await orang('99275500000001', 'Aktif')
  const pMati = await orang('99275500000002', 'Tidak aktif')
  const tb0 = JSON.parse((await kelola.call('GET', `${V}/tutup-buku`)).text)
  const bulanIni = tb0.bulanIni
  const hariIni = `${bulanIni}-01`
  const isiKm = (x = {}) => ({
    jenis: 'KELUAR',
    tmt: hariIni,
    nama: 'Sec Lima Lima',
    pangkat: 'AKBP',
    nomor: '99275500000001',
    jabatan: 'PAMEN',
    keterangan: `Ket ${PENANDA}`,
    noTr: `ST/${PENANDA}/1`,
    ...x,
  })
  const km0 = item(await kelola.call('POST', `${V}/keluar-masuk`, isiKm(), true))
  const sp0 = item(
    await kelola.call(
      'POST',
      `${V}/luar-struktur/sprin`,
      { personelId: pAktif, nomor: `SPRIN/${PENANDA}`, tmtMulai: hariIni },
      true,
    ),
  )

  const jejak = async () =>
    (
      await env.pool.query(`SELECT
      (SELECT count(*) FROM sdl_sumda_absen_mutasi)::int AS km, (SELECT coalesce(sum(version),0) FROM sdl_sumda_absen_mutasi)::int AS kmv,
      (SELECT count(*) FROM sdl_sumda_absen_sprin)::int AS sp, (SELECT coalesce(sum(version),0) FROM sdl_sumda_absen_sprin)::int AS spv,
      (SELECT count(*) FROM sdl_sumda_absen_arsip_mutasi)::int AS am,
      (SELECT count(*) FROM sdl_audit_events WHERE subject_type='subbagsumda.absen' AND event_key NOT LIKE '%export')::int AS a`)
    ).rows[0]
  const ekspor = async () =>
    (
      await env.pool.query(
        "SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='subbagsumda.absen.keluar_masuk.export'",
      )
    ).rows[0].n
  const awal = await jejak()

  const rute = [
    ['GET', `${V}/keluar-masuk`],
    ['GET', `${V}/keluar-masuk/tindak-lanjut`],
    ['GET', `${V}/keluar-masuk/unduh?bulan=${bulanIni}`],
    ['GET', `${V}/luar-struktur`],
    ['GET', `${V}/luar-struktur/${pAktif}/sprin`],
    ['GET', `${V}/tutup-buku/${bulanIni}/keluar-masuk`],
    ['POST', `${V}/keluar-masuk`, isiKm({ noTr: 'ST/LAIN' })],
    ['PATCH', `${V}/keluar-masuk/${km0.id}`, { ...isiKm({ jabatan: 'X' }), version: km0.version }],
    ['DELETE', `${V}/keluar-masuk/${km0.id}?version=${km0.version}`],
    ['POST', `${V}/luar-struktur/sprin`, { personelId: pAktif, nomor: 'SPRIN/LAIN' }],
    ['PATCH', `${V}/luar-struktur/sprin/${sp0.id}`, { nomor: 'SPRIN/X', version: sp0.version }],
    ['DELETE', `${V}/luar-struktur/sprin/${sp0.id}?version=${sp0.version}`],
  ]
  const MUT = 6
  for (const [m, path, b] of rute)
    status(await anon.call(m, path, b ?? null, m !== 'GET'), 401, `anonim ${m} ${path.replace(V, '')}`)
  for (const [m, path, b] of rute)
    status(await sa.call(m, path, b ?? null, m !== 'GET'), 403, `Superadmin ${m} ${path.replace(V, '')}`)
  const demo = await appLain(env, { demoSuperadminWorkspace: true })
  try {
    const b = await new Browser(demo.base).bootstrap()
    const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
    status(
      await b.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true),
      200,
      'login Superadmin di app demo',
    )
    status(await b.call('GET', `${V}/keluar-masuk`), 403, 'Superadmin demo GET keluar-masuk')
    status(await b.call('GET', `${V}/luar-struktur`), 403, 'Superadmin demo GET luar-struktur')
    status(
      await b.call('POST', `${V}/keluar-masuk`, isiKm({ noTr: 'ST/DEMO' }), true),
      403,
      'Superadmin demo POST keluar-masuk',
    )
  } finally {
    await demo.close()
  }
  for (const [s, label] of [
    [sLuar, 'grant unit lain'],
    [sTanpaUnit, 'grant tanpa keanggotaan unit'],
  ]) {
    for (const [m, path, b] of rute)
      status(await s.call(m, path, b ?? null, m !== 'GET'), 403, `${label}: ${m} ${path.replace(V, '')}`)
  }
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'penolakan guard tidak meninggalkan jejak')

  for (const [m, path, b] of rute.slice(MUT))
    status(await baca.call(m, path, b ?? null, true), 403, `R saja ${m} ${path.replace(V, '')}`)
  for (const [m, path] of rute.slice(0, MUT))
    status(await mSaja.call(m, path, null, false), 403, `M saja ${m} ${path.replace(V, '')}`)
  for (const [m, path] of [
    ['POST', `${V}/keluar-masuk`],
    ['PATCH', `${V}/keluar-masuk/${km0.id}`],
    ['POST', `${V}/luar-struktur/sprin`],
    ['PATCH', `${V}/luar-struktur/sprin/${sp0.id}`],
  ]) {
    status(
      await baca.call(m, path, Buffer.alloc(1 << 20, 0x41), true),
      403,
      `R saja: ${m} ${path.replace(V, '')} 1 MB → 403 dahulu`,
    )
  }
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'penolakan matriks tidak meninggalkan jejak')

  for (const [m, path, b] of rute.slice(MUT)) {
    status(await kelola.call(m, path, b ?? null, false), 403, `${m} ${path.replace(V, '')} tanpa CSRF`)
    status(
      await kelola.call(m, path, b ?? null, true, { origin: 'https://evil.example' }),
      403,
      `${m} ${path.replace(V, '')} Origin asing`,
    )
  }
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'penolakan CSRF tidak meninggalkan jejak')

  const postKm = (b) => kelola.call('POST', `${V}/keluar-masuk`, b, true)
  const postSp = (b) => kelola.call('POST', `${V}/luar-struktur/sprin`, b, true)
  status(await postKm(isiKm({ x: 1 })), 400, 'KM field asing')
  status(
    await postKm(raw(`{"__proto__":{"polluted":1},"jenis":"MASUK","tmt":"${hariIni}","nama":"A"}`)),
    400,
    'KM __proto__',
  )
  status(
    await postKm(raw(`{"constructor":{"prototype":{"x":1}},"jenis":"MASUK","tmt":"${hariIni}","nama":"A"}`)),
    400,
    'KM constructor',
  )
  status(await postSp(raw(`{"__proto__":{"polluted":1},"personelId":"${pAktif}","nomor":"S"}`)), 400, 'Sprin __proto__')
  for (const x of [
    { jenis: 'MUTASI' },
    { jenis: 'masuk' },
    { jenis: ['MASUK'] },
    { tmt: '2026-02-30' },
    { tmt: '1939-12-31' },
    { tmt: '2026-1-1' },
    { tmt: 46352 },
    { nama: '', nomor: '' },
    { nama: 'A‮B' },
    { nama: 'A​B' },
    { keterangan: `A\u0000${PENANDA}` },
    { noTr: `A‮${PENANDA}` },
    { nomor: '1;DROP' },
    { keterangan: 'x'.repeat(1001) },
    { nama: 1 },
  ]) {
    const r = await postKm(isiKm(x))
    status(r, 400, `KM ${JSON.stringify(x).slice(0, 30)}`)
    equal(r.text.includes(PENANDA), false, 'isian tidak dipantulkan di badan galat')
  }
  for (const x of [
    { personelId: 'x' },
    { personelId: pAktif, nomor: '', tmtMulai: null },
    { personelId: pAktif, nomor: 'S', tmtMulai: '2026-02-30' },
    { personelId: pAktif, nomor: 'S', tmtMulai: '2026-03-01', tmtBerakhir: '2026-02-01' },
    { personelId: pAktif, nomor: `S‮${PENANDA}` },
    { personelId: pAktif, nomor: 'S', instansi: 'x'.repeat(201) },
    { personelId: pAktif, nomor: 'S', y: 1 },
  ]) {
    const r = await postSp(x)
    status(r, 400, `Sprin ${JSON.stringify(x).slice(0, 40)}`)
    equal(r.text.includes(PENANDA), false, 'nomor Sprin tidak dipantulkan')
  }
  for (const qs of [
    'bulan=2026-13',
    'bulan=../x',
    'bulan=2026-12&bulan=2026-11',
    'size=7',
    'jenis=__proto__',
    'x=1',
    'page=0',
  ]) {
    status(await kelola.call('GET', `${V}/keluar-masuk?${qs}`), 400, `keluar-masuk ?${qs}`)
  }
  for (const qs of ['status=x', 'x=1', 'size=7'])
    status(await kelola.call('GET', `${V}/luar-struktur?${qs}`), 400, `luar-struktur ?${qs}`)
  status(await kelola.call('GET', `${V}/keluar-masuk/unduh?bulan=..%2Fx`), 400, 'unduh bulan traversal')
  status(
    await kelola.call('PATCH', `${V}/keluar-masuk/${km0.id}`, { ...isiKm(), version: String(km0.version) }, true),
    400,
    'version string',
  )
  status(await kelola.call('DELETE', `${V}/keluar-masuk/${km0.id}?version=abc`, null, true), 400, 'DELETE version abc')
  const ganda = await postKm(isiKm({ jabatan: 'BEDA', keterangan: 'beda' }))
  status(ganda, 409, 'kejadian kembar → 409')
  contains(ganda, 'kejadian_ganda', 'kode kejadian_ganda')
  equal(/sdl_|constraint|duplicate key|violates|PENANDA/i.test(ganda.text), false, '409 tanpa detail Postgres / isian')
  const gandaSp = await postSp({ personelId: pAktif, nomor: `sprin/${PENANDA.toLowerCase()} ` })
  status(gandaSp, 409, 'Sprin kembar (beda huruf) → 409')
  equal(/sdl_|constraint|PENANDA/i.test(gandaSp.text), false, '409 Sprin tanpa detail')
  equal(
    Object.getOwnPropertyNames(Object.prototype)
      .filter((x) => !PROTO_ASLI.has(x))
      .join(','),
    '',
    'prototipe Object tidak tercemar',
  )
  for (const path of [`${V}/keluar-masuk`, `${V}/luar-struktur`, `${V}/luar-struktur/${pAktif}/sprin`]) {
    equal((await baca.call('GET', path)).headers.get('cache-control'), 'no-store', `no-store ${path.replace(V, '')}`)
  }
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'masukan jahat tidak meninggalkan jejak')

  const respon404 = []
  for (const [m, path, b] of [
    ['PATCH', `${V}/keluar-masuk/${ACAK}`, { ...isiKm(), version: 1 }],
    ['DELETE', `${V}/keluar-masuk/${ACAK}?version=1`],
    ['PATCH', `${V}/luar-struktur/sprin/${ACAK}`, { nomor: 'X', version: 1 }],
    ['DELETE', `${V}/luar-struktur/sprin/${ACAK}?version=1`],
    ['PATCH', `${V}/keluar-masuk/${sp0.id}`, { ...isiKm(), version: 1 }],
    ['PATCH', `${V}/luar-struktur/sprin/${km0.id}`, { nomor: 'X', version: 1 }],
  ]) {
    const r = await kelola.call(m, path, b ?? null, true)
    status(r, 404, `IDOR ${m} ${path.replace(V, '')}`)
    respon404.push(r.text)
  }
  for (const pid of [ACAK, pMati]) {
    const g = await kelola.call('GET', `${V}/luar-struktur/${pid}/sprin`)
    status(g, 404, `riwayat Sprin personel ${pid === ACAK ? 'acak' : 'Tidak aktif'}`)
    respon404.push(g.text)
    const p = await postSp({ personelId: pid, nomor: 'SPRIN/IDOR' })
    status(p, 400, `POST Sprin personel ${pid === ACAK ? 'acak' : 'Tidak aktif'}`)
    contains(p, 'personel_tidak_aktif', 'kode sama untuk acak dan Tidak aktif')
    equal(/Tidak aktif|Sec Lima|99275500/.test(p.text), false, 'tidak membocorkan status/nama personel')
  }
  equal(new Set(respon404.map((t) => JSON.parse(t).error)).size, 1, 'semua 404 IDOR berkode sama')
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'IDOR tidak meninggalkan jejak')

  const km1 = item(
    await kelola.call(
      'PATCH',
      `${V}/keluar-masuk/${km0.id}`,
      { ...isiKm({ jabatan: 'PAMEN 2' }), version: km0.version },
      true,
    ),
  )
  item(
    await kelola.call(
      'PATCH',
      `${V}/luar-struktur/sprin/${sp0.id}`,
      { nomor: `SPRIN/${PENANDA}`, instansi: `BNPT ${PENANDA}`, tmtMulai: hariIni, version: sp0.version },
      true,
    ),
  )
  const tb = JSON.parse((await kelola.call('GET', `${V}/tutup-buku`)).text)
  const versiKini = tb.items.find((x) => x.periode === bulanIni && x.aktif)?.versi ?? 0
  const tutup = await kelola.call(
    'POST',
    `${V}/tutup-buku`,
    versiKini
      ? { periode: bulanIni, versi: versiKini, alasan: 'Tutup ulang uji R5H55' }
      : { periode: bulanIni, versi: 0 },
    true,
  )
  status(tutup, 201, 'tutup buku membekukan kejadian')
  const sidikArsip = async () =>
    (
      await env.pool.query(
        "SELECT md5(coalesce(string_agg(m::text, '|' ORDER BY m.arsip_id, m.urut), '')) AS h, count(*)::int AS n FROM sdl_sumda_absen_arsip_mutasi m",
      )
    ).rows[0]
  const s0 = await sidikArsip()
  equal(s0.n >= 1, true, 'arsip kejadian terisi')
  const ak = JSON.parse((await baca.call('GET', `${V}/tutup-buku/${bulanIni}/keluar-masuk`)).text)
  equal(ak.tersedia === true && ak.items.some((x) => x.id === km1.id), true, 'arsip KM terbaca bagi R')
  for (const m of ['PATCH', 'DELETE', 'PUT', 'POST']) {
    const r = await kelola.call(m, `${V}/tutup-buku/${bulanIni}/keluar-masuk`, {}, true)
    equal([404, 405].includes(r.status), true, `${m} arsip KM → 404/405 (${r.status})`)
  }
  status(
    await kelola.call('DELETE', `${V}/keluar-masuk/${km1.id}?version=${km1.version}`, null, true),
    204,
    'hapus kejadian hidup sesudah tutup',
  )
  equal(
    JSON.stringify(await sidikArsip()),
    JSON.stringify(s0),
    'arsip kejadian tidak berubah sesudah kejadian hidup dihapus',
  )
  const auditTeks = (
    await env.pool.query("SELECT metadata::text AS m FROM sdl_audit_events WHERE subject_type='subbagsumda.absen'")
  ).rows
    .map((r) => r.m)
    .join('\n')
  equal(
    auditTeks.includes(PENANDA) || /Sec Lima|99275500|BNPT|PAMEN/.test(auditTeks),
    false,
    'audit tanpa keterangan/no. TR/no. Sprin/instansi/nama/NRP/jabatan',
  )
  contains(await baca.call('GET', `${V}/luar-struktur/${pAktif}/sprin`), PENANDA, 'nomor Sprin tampil bagi R')

  item(
    await kelola.call(
      'POST',
      `${V}/keluar-masuk`,
      isiKm({ nama: '=HYPERLINK("http://evil.example","x") SEC55', nomor: '', noTr: 'ST/RUMUS' }),
      true,
    ),
  )
  const eAwal = await ekspor()
  const hd = await baca.call('HEAD', `${V}/keluar-masuk/unduh?bulan=${bulanIni}`, null, true)
  status(hd, 405, 'HEAD unduh → 405')
  equal(hd.headers.get('allow'), 'GET', 'Allow: GET')
  equal(await ekspor(), eAwal, 'HEAD tanpa audit export')
  const ud = await baca.call('GET', `${V}/keluar-masuk/unduh?bulan=${bulanIni}`)
  status(ud, 200, 'unduh (R)')
  for (const [h, want] of [
    ['x-content-type-options', 'nosniff'],
    ['cache-control', 'no-store'],
  ])
    equal(ud.headers.get(h), want, `header ${h}`)
  equal(
    new RegExp(`^attachment; filename="?absen-keluar-masuk-${bulanIni}\\.xlsx"?$`).test(
      ud.headers.get('content-disposition') ?? '',
    ),
    true,
    'Content-Disposition aman',
  )
  const ls = lembarXlsx(ud.body)
  equal(ls.length === 1 && ls.every((x) => !/<f[ >]/.test(x)), true, 'satu sheet tanpa <f>')
  equal(ls[0].includes('t="inlineStr"') && ls[0].includes('=HYPERLINK('), true, 'nama berawalan = tetap teks')
  equal(await ekspor(), eAwal + 1, 'audit export tercatat')

  const coba = () => postKm(isiKm({ noTr: 'ST/CABUT' }))
  await env.pool.query(
    "UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1",
    [opId],
  )
  try {
    status(await kelola.call('GET', `${V}/keluar-masuk`), 403, 'grant kedaluwarsa GET')
    status(await coba(), 403, 'grant kedaluwarsa POST')
  } finally {
    await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [opId])
  }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='br_r5h55_kelola'")
  try {
    status(await coba(), 403, 'role nonaktif POST')
  } finally {
    await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='br_r5h55_kelola'")
  }
  await env.pool.query("DELETE FROM sdl_role_permissions WHERE role_key='br_r5h55_kelola' AND permission_key=$1", [M])
  try {
    status(await coba(), 403, 'absen.manage dicabut → POST 403')
  } finally {
    await env.grantPermissions('br_r5h55_kelola', [M])
  }
  await env.pool.query("DELETE FROM sdl_role_permissions WHERE role_key='br_r5h55_kelola' AND permission_key=$1", [R])
  try {
    status(await kelola.call('GET', `${V}/luar-struktur`), 403, 'absen.read dicabut → GET 403')
  } finally {
    await env.grantPermissions('br_r5h55_kelola', [R])
  }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [opId])
  try {
    status(await kelola.call('GET', `${V}/keluar-masuk`), 403, 'must_change_password GET')
    status(await coba(), 403, 'must_change_password POST')
  } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [opId])
  }
  equal(
    (await env.pool.query("SELECT count(*)::int AS n FROM sdl_sumda_absen_mutasi WHERE no_tr='ST/CABUT'")).rows[0].n,
    0,
    'penolakan pencabutan tanpa kejadian baru',
  )
  status(await kelola.call('GET', `${V}/keluar-masuk`), 200, 'akun pulih')
  await env.revokeGrants(opId, 'br_r5h55_kelola')
  status(await kelola.call('GET', `${V}/keluar-masuk`), 403, 'grant dicabut')
  equal(JSON.stringify(await sidikArsip()), JSON.stringify(s0), 'arsip kejadian kekal sampai akhir skenario')
}
