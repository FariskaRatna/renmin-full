import { createServer } from 'node:http'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { contains, equal, status } from '../assert.js'
import { Browser } from '../browser.js'
import { awalanUji, nipUji, nrpUji } from '../nomor-uji.js'

/**
 * R5H40 — Subbagsumda Satyalancana: calon dari Master, register penerimaan, rekap (migrasi 083). EXPRESS SAJA: `x19_`.
 *
 * Yang dibuktikan: guard (anonim 401, Superadmin 403 termasuk workspace demo, must_change_password, CSRF/Origin) ·
 * grant unit lain / tanpa keanggotaan unit → capabilities kosong + 403 · matriks read/manage: R dan M tidak saling
 * menurunkan; ekspor butuh read DAN laporan.export · manage tanpa personel.update mengisi HANYA kolom sl_N jenis itu
 * (kolom Master lain tetap; kunci body asing → 400) · pencabutan (grant kedaluwarsa, role nonaktif, grant dicabut) ·
 * nomor Kep dan keterangan TIDAK masuk audit/riwayat · masukan jahat (formula CSV dinetralkan, zero-width, U+202E, NUL,
 * `q` wildcard, UUID palsu, versi basi) · K11 penjaga data fiktif · review R5H40: Kep masa depan (S1), jawaban tulis
 * pemegang manage tanpa read hanya {id, version} (S2), personel terarsip/PNS/'Sudah', catat serentak, slCalon dashboard.
 * Tanggal Kep uji 2024-07-01 (selalu lampau): dengan TMT 2010-01-01 memenuhi SL 8, personel BARU (TMT 2026) belum.
 */
const SL = '/api/v1/subbagsumda/satyalancana'
const EKSPOR = '/api/v1/subbagsumda/laporan/ekspor'
const PALSU = '00000000-0000-4000-8000-000000000000'
const raw = (s) => Buffer.from(s, 'utf8')
const AWALAN = awalanUji('40')
const N = (label) => nrpUji(AWALAN, label)

async function appLain(env, configLain) {
  const server = createServer(createApp({
    pool: env.pool,
    config: { ...env.config, ...configLain },
    mailer: new Mailer({ host: '', port: 587, username: '', password: '', from: '' }),
  }))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) }
}

export async function verifyR5H40SumdaSatyalancana({ env }) {
  const R = 'subbagsumda.sl.read'
  const M = 'subbagsumda.sl.manage'
  const E = 'subbagsumda.laporan.export'
  const roles = { br_r5h40_penuh: [R, M], br_r5h40_baca: [R], br_r5h40_kelola: [M], br_r5h40_ekspor: [R, E], br_r5h40_eksportanpa: [E], br_r5h40_personel: ['subbagsumda.personel.read'] }
  for (const [role, perms] of Object.entries(roles)) { await env.createRole(role, role); await env.grantPermissions(role, perms) }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const nama = { penuh_r5h40: 'br_r5h40_penuh', baca_r5h40: 'br_r5h40_baca', kelola_r5h40: 'br_r5h40_kelola', ekspor_r5h40: 'br_r5h40_ekspor',
    eksportanpa_r5h40: 'br_r5h40_eksportanpa', personel_r5h40: 'br_r5h40_personel' }
  const users = {}
  for (const [name, role] of Object.entries(nama)) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagsumda')
    await env.grant(users[name].id, role, 'subbagsumda', 'unit', { reason: 'Isolated R5H40 grant only' })
  }
  const luar = await env.createUser('luar_r5h40')
  await env.attachUnit(luar.id, 'subbagren')
  await env.grant(luar.id, 'br_r5h40_penuh', 'subbagren', 'unit', { reason: 'Isolated R5H40 grant only' })
  const tanpaUnit = await env.createUser('tanpaunit_r5h40')
  await env.attachUnit(tanpaUnit.id, 'subbagren')
  await env.grant(tanpaUnit.id, 'br_r5h40_penuh', 'subbagsumda', 'unit', { reason: 'Isolated R5H40 grant only' })
  const anon = await env.newBrowser()
  const [penuh, baca, kelola, ekspor, eksporTanpa, sPersonel, sLuar, sTanpaUnit] = await Promise.all(
    [...Object.keys(nama), 'luar_r5h40', 'tanpaunit_r5h40'].map((u) => env.newSession(u)))
  const sa = await env.loginSuperadmin()
  const json = (r) => JSON.parse(r.text)
  const item = (r) => { const j = JSON.parse(r.text); if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 160)}`); return j.item }

  // Personel uji lewat SQL (DB sekali pakai): Polri, TMT pangkat pertama 2010 (memenuhi SL 8 per Kep 2024).
  const personel = async (label, extra = {}) => {
    const v = { nrp: N(label), nip: null, jenis: 'Polri', dinas: '2010-01-01', ...extra }
    return (await env.pool.query(
      `INSERT INTO sdl_sumda_personel(nrp,nip,nama,jenis,pangkat,status,tanggal_pensiun,tmt_dinas,unit_kerja,created_by,updated_by)
       VALUES($1,$2,$3,$4,'BRIPKA','Aktif','2045-01-01',$5::date,'Bagian Uji',$6,$6) RETURNING id::text, version`,
      [v.nrp, v.nip, `Personel Uji SL ${label}`, v.jenis, v.dinas, users.penuh_r5h40.id])).rows[0]
  }
  const pA = await personel('A')
  const pB = await personel('B')
  const pC = await personel('C')
  const pBaru = await personel('BARU', { dinas: '2026-01-01' })
  const pPns = await personel('PNS', { nrp: null, nip: nipUji(AWALAN, 'PNS'), jenis: 'PNS' })
  const KEP = '2024-07-01'
  const isi = (p, extra = {}) => ({ personelId: p.id, jenis: 8, kepNomor: 'KEP/RAHASIA/77', kepTanggal: KEP, keterangan: 'Catatan rahasia', ...extra })
  const GET = [`${SL}/calon`, SL, `${SL}/rekap`, `${SL}/${PALSU}`]
  const KOSONG = '"canRead":false,"canManage":false,"canExport":false'

  // ---- 1. Guard ----
  for (const p of [...GET, `${SL}/capabilities`]) status(await anon.call('GET', p), 401, `anonim GET ${p}`)
  status(await anon.call('POST', SL, isi(pA), true), 401, 'anonim POST')
  for (const p of GET) status(await sa.call('GET', p), 403, `Superadmin GET ${p}`)
  status(await sa.call('POST', SL, isi(pA), true), 403, 'Superadmin POST')
  status(await sa.call('PATCH', `${SL}/${PALSU}`, { version: 1 }, true), 403, 'Superadmin PATCH')
  status(await sa.call('DELETE', `${SL}/${PALSU}?version=1`, null, true), 403, 'Superadmin DELETE')
  status(await sa.call('GET', `${EKSPOR}/satyalancana`), 403, 'Superadmin ekspor')
  const demo = await appLain(env, { demoSuperadminWorkspace: true })
  try {
    const b = await new Browser(demo.base).bootstrap()
    const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
    status(await b.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true), 200, 'login Superadmin di app demo')
    status(await b.call('GET', `${SL}/calon`), 403, 'Superadmin demo GET calon')
    status(await b.call('POST', SL, isi(pA), true), 403, 'Superadmin demo POST')
    contains(await b.call('GET', `${SL}/capabilities`), KOSONG, 'Superadmin demo capabilities kosong')
  } finally { await demo.close() }
  for (const [s, label] of [[sLuar, 'grant unit lain'], [sTanpaUnit, 'grant tanpa keanggotaan unit']]) {
    contains(await s.call('GET', `${SL}/capabilities`), KOSONG, `${label}: capabilities kosong`)
    status(await s.call('GET', `${SL}/calon`), 403, `${label}: GET calon`)
    status(await s.call('POST', SL, isi(pA), true), 403, `${label}: POST`)
  }
  status(await penuh.call('POST', SL, isi(pA), false), 403, 'POST tanpa CSRF')
  status(await penuh.call('POST', SL, isi(pA), true, { origin: 'https://evil.example' }), 403, 'POST Origin asing')
  equal((await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_satyalancana')).rows[0].n, 0, 'guard: tidak ada register tertulis')

  // ---- 2. Matriks ----
  contains(await penuh.call('GET', `${SL}/capabilities`), '"canRead":true,"canManage":true,"canExport":false', 'capabilities penuh')
  contains(await kelola.call('GET', `${SL}/capabilities`), '"canRead":false,"canManage":true', 'capabilities kelola')
  contains(await ekspor.call('GET', `${SL}/capabilities`), '"canRead":true,"canManage":false,"canExport":true', 'capabilities ekspor')
  contains(await eksporTanpa.call('GET', `${SL}/capabilities`), KOSONG, 'export tanpa read: canExport false')
  for (const p of [`${SL}/calon?tahun=2030`, SL, `${SL}/rekap`]) status(await baca.call('GET', p), 200, `baca GET ${p}`)
  status(await baca.call('POST', SL, isi(pA), true), 403, 'baca POST')
  status(await baca.call('PATCH', `${SL}/${PALSU}`, { version: 1 }, true), 403, 'baca PATCH')
  status(await baca.call('DELETE', `${SL}/${PALSU}?version=1`, null, true), 403, 'baca DELETE')
  for (const p of [`${SL}/calon`, SL, `${SL}/rekap`, `${SL}/${PALSU}`]) status(await kelola.call('GET', p), 403, `kelola tanpa read GET ${p}`)
  status(await ekspor.call('GET', `${EKSPOR}/satyalancana`), 200, 'ekspor (read + export) CSV satyalancana')
  status(await ekspor.call('GET', `${EKSPOR}/satyalancana-calon`), 200, 'ekspor (read + export) CSV satyalancana-calon')
  status(await baca.call('GET', `${EKSPOR}/satyalancana`), 403, 'baca tanpa laporan.export → 403')
  status(await eksporTanpa.call('GET', `${EKSPOR}/satyalancana-calon`), 403, 'laporan.export tanpa sl.read → 403')
  // Kunci body asing di cek SETELAH hak: tanpa hak tetap 403 (bukan 400).
  status(await baca.call('POST', SL, { x: 1 }, true), 403, 'baca POST body asing tetap 403')

  // ---- 3. manage tanpa personel.update mengisi HANYA sl_N jenis itu ----
  const sebelum = (await env.pool.query('SELECT nama, status, sl_16, sl_24, sl_32, tmt_dinas::text AS d, version FROM sdl_sumda_personel WHERE id=$1::uuid', [pC.id])).rows[0]
  for (const [label, extra] of [['nama', { nama: 'Diganti' }], ['status', { status: 'Tidak aktif' }], ['sl16', { sl16: 'Ada' }], ['tmtDinas', { tmtDinas: '2000-01-01' }]]) {
    status(await kelola.call('POST', SL, isi(pC, extra), true), 400, `kunci body ${label}`)
  }
  status(await kelola.call('POST', SL, raw(`{"__proto__":{"polluted":1},"personelId":"${pC.id}","jenis":8,"kepNomor":"K","kepTanggal":"${KEP}"}`), true), 400, 'kunci __proto__')
  const kC = await kelola.call('POST', SL, isi(pC), true)
  status(kC, 201, 'kelola tanpa personel.update mencatat dan mengisi Master')
  const sesudah = (await env.pool.query('SELECT nama, status, sl_8, sl_16, sl_24, sl_32, tmt_dinas::text AS d, version FROM sdl_sumda_personel WHERE id=$1::uuid', [pC.id])).rows[0]
  equal(`${sesudah.nama}|${sesudah.status}|${sesudah.sl_8}|${sesudah.sl_16}|${sesudah.sl_24}|${sesudah.sl_32}|${sesudah.d}|${sesudah.version}`,
    `${sebelum.nama}|${sebelum.status}|Ada|${sebelum.sl_16}|${sebelum.sl_24}|${sebelum.sl_32}|${sebelum.d}|${sebelum.version + 1}`, 'hanya sl_8 Master berubah')
  status(await kelola.call('GET', `${SL}/${item(kC).id}`), 403, 'kelola tanpa read GET detail')
  // Review R5H40 S2: kelola tanpa read hanya menerima {id, version} + keadaan Master, tanpa nama/NRP/nomor Kep.
  equal(Object.keys(item(kC)).sort().join(), 'id,version', 'S2: jawaban POST kelola-saja hanya id dan version')
  equal(new RegExp(`RAHASIA|Personel Uji|Bagian Uji|${N('C')}`).test(kC.text), false, 'S2: jawaban POST kelola-saja tanpa data personel/Kep')
  const kC2 = await kelola.call('PATCH', `${SL}/${item(kC).id}`, { kepNomor: 'KEP/RAHASIA/79', kepTanggal: KEP, keterangan: 'rahasia', version: item(kC).version }, true)
  status(kC2, 200, 'S2: kelola-saja boleh koreksi')
  equal(`${Object.keys(item(kC2)).sort().join()}|${/RAHASIA|rahasia|Personel Uji/.test(kC2.text)}`, 'id,version|false', 'S2: jawaban PATCH kelola-saja hanya id dan version')
  // K11: penjaga data fiktif — personel yang baru masuk 2026 tidak bisa dicatat menerima SL 8 per Kep 2024.
  const fiktif = await kelola.call('POST', SL, isi(pBaru), true)
  status(fiktif, 400, 'K11 SL 8 fiktif'); contains(fiktif, 'belum_memenuhi', 'kode belum_memenuhi')
  equal((await env.pool.query('SELECT sl_8 FROM sdl_sumda_personel WHERE id=$1::uuid', [pBaru.id])).rows[0].sl_8, '', 'K11: Master tidak terisi')
  contains(await kelola.call('POST', SL, isi(pA, { jenis: 25 }), true), 'invalid_input', 'jenis 25 → 400')
  // Kolom Master tidak pernah dari masukan: jenis string/ekspresi ditolak sebelum menyentuh SQL.
  for (const j of ['8', 'sl_8', "8; DROP TABLE x", null]) status(await kelola.call('POST', SL, isi(pA, { jenis: j }), true), 400, `jenis ${JSON.stringify(j)}`)

  // ---- 4. Data sensitif + koreksi + arsip ----
  const a = item(await penuh.call('POST', SL, isi(pA), true))
  const a2 = item(await penuh.call('PATCH', `${SL}/${a.id}`, { kepNomor: 'KEP/RAHASIA/78', kepTanggal: KEP, keterangan: 'Koreksi rahasia', version: a.version }, true))
  equal(a2.kepNomor, 'KEP/RAHASIA/78', 'koreksi tersimpan')
  status(await penuh.call('PATCH', `${SL}/${a.id}`, { kepNomor: 'X', kepTanggal: KEP, keterangan: '', version: a.version }, true), 409, 'koreksi version basi')
  status(await penuh.call('PATCH', `${SL}/${a.id}`, { kepNomor: 'X', kepTanggal: KEP, keterangan: '', version: a2.version }), 403, 'PATCH tanpa CSRF')
  status(await penuh.call('DELETE', `${SL}/${a.id}?version=${a2.version}`), 403, 'DELETE tanpa CSRF')
  status(await penuh.call('DELETE', `${SL}/${a.id}?version=${a2.version}`, null, true), 204, 'arsip')
  equal((await env.pool.query('SELECT sl_8 FROM sdl_sumda_personel WHERE id=$1::uuid', [pA.id])).rows[0].sl_8, 'Ada', 'arsip tidak membalik Master')
  const ids = (await env.pool.query('SELECT id::text FROM sdl_sumda_satyalancana')).rows.map((r) => r.id)
  const audit = (await env.pool.query(
    "SELECT string_agg(metadata::text, ' ') AS t FROM sdl_audit_events WHERE subject_type='subbagsumda.satyalancana' OR (subject_type='subbagsumda.personel' AND subject_id = ANY($1::text[]))",
    [[pA.id, pB.id, pC.id]])).rows[0].t ?? ''
  const riwayat = (await env.pool.query("SELECT string_agg(array_to_string(fields, ','), ' ') AS t FROM sdl_sumda_satyalancana_riwayat WHERE sl_id = ANY($1::uuid[])", [ids])).rows[0].t ?? ''
  for (const [label, isiTeks] of [['audit', audit], ['riwayat', riwayat]]) {
    equal(/KEP\/|RAHASIA|rahasia|Bagian Uji|Personel Uji/i.test(isiTeks), false, `${label} tanpa nomor Kep, keterangan, nama`)
  }
  contains({ text: audit }, '"fields"', 'audit koreksi memuat nama field')
  const galat = await penuh.call('POST', SL, isi(pC), true)
  status(galat, 409, 'duplikat'); equal(/RAHASIA|rahasia|sdl_|constraint|duplicate key/i.test(galat.text), false, 'badan galat 409 tanpa nilai/detail pg')

  // ---- 4b. Review R5H40: Kep masa depan, personel terarsip/PNS/'Sudah', catat serentak, dashboard ----
  const slMaster = async (pid) => (await env.pool.query('SELECT sl_8, version FROM sdl_sumda_personel WHERE id=$1::uuid', [pid])).rows[0]
  const baris = async (pid) => (await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_satyalancana WHERE personel_id=$1::uuid', [pid])).rows[0].n
  const pF = await personel('F')
  const tgl31 = (await env.pool.query("SELECT ((now() AT TIME ZONE 'Asia/Jakarta')::date + 31)::text AS d")).rows[0].d
  for (const [label, t] of [['hari ini + 31 hari', tgl31], ['2099-07-01', '2099-07-01']]) {
    const r = await penuh.call('POST', SL, isi(pF, { kepTanggal: t }), true)
    status(r, 400, `S1: Kep ${label}`); contains(r, 'kep_masa_depan', `S1: kode kep_masa_depan (${label})`)
  }
  equal(`${(await slMaster(pF.id)).sl_8}|${await baris(pF.id)}`, '|0', 'S1: Kep masa depan tanpa sisa (Master kosong, tanpa register)')
  const pArs = await personel('ARS')
  await env.pool.query('UPDATE sdl_sumda_personel SET deleted_at=now() WHERE id=$1::uuid', [pArs.id])
  const ars = await penuh.call('POST', SL, isi(pArs), true)
  status(ars, 409, 'personel terarsip → 409'); contains(ars, 'personel_terarsip', 'kode personel_terarsip')
  equal(`${(await slMaster(pArs.id)).sl_8}|${await baris(pArs.id)}`, '|0', 'terarsip: Master dan register tidak tersentuh')
  const pns = await penuh.call('POST', SL, isi(pPns), true)
  status(pns, 400, 'PNS → 400'); contains(pns, 'bukan_polri', 'kode bukan_polri')
  equal(`${(await slMaster(pPns.id)).sl_8}|${await baris(pPns.id)}`, '|0', 'PNS: Master dan register tidak tersentuh')
  const pSudah = await personel('SUDAH')
  await env.pool.query("UPDATE sdl_sumda_personel SET sl_8='Sudah' WHERE id=$1::uuid", [pSudah.id])
  const vSudah = (await slMaster(pSudah.id)).version
  const sudah = await penuh.call('POST', SL, isi(pSudah), true)
  status(sudah, 201, "sl_8 'Sudah' → 201"); equal(json(sudah).master, null, "sl_8 'Sudah': master null")
  equal(`${(await slMaster(pSudah.id)).sl_8}|${(await slMaster(pSudah.id)).version}`, `Sudah|${vSudah}`, "sl_8 'Sudah' tidak ditimpa, version Master tetap")
  const pD = await personel('D')
  const vD = (await slMaster(pD.id)).version
  const serentak = await Promise.all([penuh.call('POST', SL, isi(pD), true), penuh.call('POST', SL, isi(pD), true)])
  equal(serentak.map((r) => r.status).sort().join(), '201,409', 'catat serentak: tepat satu 201 dan satu 409')
  contains(serentak.find((r) => r.status === 409), 'duplicate_sl', 'catat serentak: 409 duplicate_sl')
  equal(`${await baris(pD.id)}|${(await slMaster(pD.id)).version}`, `1|${vD + 1}`, 'catat serentak: satu baris, version Master hanya +1')
  const dash = '/api/v1/subbagsumda/dashboard'
  const dp = await sPersonel.call('GET', dash)
  status(dp, 200, 'dashboard personel.read tanpa sl.read'); contains(dp, '"slCalon":null', 'dashboard tanpa sl.read: slCalon null')
  status(await penuh.call('GET', dash), 403, 'dashboard sl.read tanpa personel.read → 403')
  status(await sa.call('GET', dash), 403, 'dashboard Superadmin → 403')

  // ---- 5. Pencabutan ----
  const id = users.penuh_r5h40.id
  await env.pool.query("UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1", [id])
  try { status(await penuh.call('GET', `${SL}/calon`), 403, 'grant kedaluwarsa') } finally { await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [id]) }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='br_r5h40_penuh'")
  try { status(await penuh.call('GET', `${SL}/calon`), 403, 'role nonaktif') } finally { await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='br_r5h40_penuh'") }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [id])
  try {
    status(await penuh.call('GET', `${SL}/calon`), 403, 'must_change_password GET')
    status(await penuh.call('POST', SL, isi(pB), true), 403, 'must_change_password POST')
  } finally { await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [id]) }
  status(await penuh.call('GET', `${SL}/calon`), 200, 'akun pulih')

  // ---- 6. Masukan jahat ----
  const b1 = item(await penuh.call('POST', SL, isi(pB), true))
  await env.pool.query("UPDATE sdl_sumda_satyalancana SET kep_nomor='=HYPERLINK(\"http://contoh.invalid\")', keterangan='@SUM(1+1)' WHERE id=$1::uuid", [b1.id])
  const csv = await ekspor.call('GET', `${EKSPOR}/satyalancana`)
  contains(csv, `"'=HYPERLINK(""http://contoh.invalid"")"`, 'CSV menetralkan formula nomor Kep')
  contains(csv, `"'@SUM(1+1)"`, 'CSV menetralkan formula keterangan')
  for (const [label, v] of [['zero-width', 'KEP​1'], ['U+202E', 'KEP‮1'], ['NUL', 'KEP\u00001']]) {
    status(await penuh.call('POST', SL, isi(pB, { jenis: 16, kepNomor: v }), true), 400, `kepNomor ${label}`)
    status(await penuh.call('POST', SL, isi(pB, { jenis: 16, keterangan: v }), true), 400, `keterangan ${label}`)
  }
  status(await penuh.call('GET', `${SL}/${PALSU}`), 404, 'UUID palsu')
  status(await penuh.call('GET', `${SL}/bukan-uuid`), 404, 'id bukan UUID (idParam Sumda: 404)')
  status(await penuh.call('PATCH', `${SL}/${PALSU}`, { kepNomor: 'X', kepTanggal: KEP, keterangan: '', version: 1 }, true), 404, 'PATCH UUID palsu')
  status(await penuh.call('GET', `${SL}/calon?x=1`), 400, 'kunci query asing')
  status(await penuh.call('GET', `${SL}/calon?tahun=2030&jenis=8%20OR%201=1`), 400, 'jenis query bukan angka sah')
  for (const q of ['%', '_', '%25']) equal(json(await penuh.call('GET', `${SL}/calon?tahun=2030&q=${encodeURIComponent(q)}`)).total, 0, `q ${q} tidak membuka seluruh daftar`)
  for (const q of ['%', '_']) equal(json(await penuh.call('GET', `${SL}?q=${encodeURIComponent(q)}`)).total, 0, `register q ${q} tidak membuka seluruh daftar`)

  // Pencabutan terakhir: grant dicabut.
  await env.revokeGrants(id, 'br_r5h40_penuh')
  status(await penuh.call('GET', `${SL}/calon`), 403, 'grant dicabut')
  status(await penuh.call('POST', SL, isi(pB, { jenis: 16 }), true), 403, 'grant dicabut: POST')
}
