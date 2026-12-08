import { contains, equal, status } from '../assert.js'
import { awalanUji, nipUji, nrpUji } from '../nomor-uji.js'
import { periodeBerikut } from '../../src/modules/subbagsumda/ukp-aturan.js'

/**
 * R5H42 — Subbagsumda UKP lanjutan: UKP bintara, daftar periksa berkas per calon per periode, kolom Master pendidikan
 * (migrasi 085). EXPRESS SAJA: `x21_`.
 *
 * Yang dibuktikan: guard (anonim 401, Superadmin 403 termasuk GET, must_change_password, CSRF/Origin, grant unit lain,
 * tanpa keanggotaan unit) · matriks R/U/E: GET butuh personel.read; PUT berkas butuh personel.update dan diperiksa
 * SEBELUM body dibaca (body 2 MB tanpa U → 403); pemegang U tanpa R hanya menerima {version} (R19); ekspor
 * ukp-bintara/ukp-berkas butuh laporan.export DAN personel.read · pencabutan (grant kedaluwarsa, role nonaktif, grant
 * dicabut) · catatan tidak masuk audit dan galat tanpa detail pg · masukan jahat (kunci asing, __proto__/constructor,
 * kode di luar daftar, zero-width/U+202E/NUL, periode salah, UUID palsu, versi basi) · kolom Master lewat PATCH hanya
 * dengan U; nilai di luar enum → 400; Superadmin → 403.
 */
const UKP = '/api/v1/subbagsumda/ukp'
const PER = '/api/v1/subbagsumda/personel'
const EKSPOR = '/api/v1/subbagsumda/laporan/ekspor'
const PALSU = '00000000-0000-4000-8000-000000000000'
const AWALAN = awalanUji('42')
const N = (label) => nrpUji(AWALAN, label)
const isoTambah = (iso, tahun, bulan = 0, hari = 0) => new Date(Date.UTC(Number(iso.slice(0, 4)) + tahun, Number(iso.slice(5, 7)) - 1 + bulan,
  Number(iso.slice(8, 10)) + hari)).toISOString().slice(0, 10)

export async function verifyR5H42SumdaUkpLanjutan({ env }) {
  const R = 'subbagsumda.personel.read'
  const U = 'subbagsumda.personel.update'
  const E = 'subbagsumda.laporan.export'
  const roles = { br_r5h42_penuh: [R, U, E], br_r5h42_baca: [R], br_r5h42_ubah: [U], br_r5h42_ekspor: [R, E], br_r5h42_e: [E] }
  for (const [role, perms] of Object.entries(roles)) { await env.createRole(role, role); await env.grantPermissions(role, perms) }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const nama = { penuh_r5h42: 'br_r5h42_penuh', baca_r5h42: 'br_r5h42_baca', ubah_r5h42: 'br_r5h42_ubah', ekspor_r5h42: 'br_r5h42_ekspor', e_r5h42: 'br_r5h42_e' }
  const users = {}
  for (const [name, role] of Object.entries(nama)) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagsumda')
    await env.grant(users[name].id, role, 'subbagsumda', 'unit', { reason: 'Isolated R5H42 grant only' })
  }
  const luar = await env.createUser('luar_r5h42')
  await env.attachUnit(luar.id, 'subbagren')
  await env.grant(luar.id, 'br_r5h42_penuh', 'subbagren', 'unit', { reason: 'Isolated R5H42 grant only' })
  const tanpaUnit = await env.createUser('tanpaunit_r5h42')
  await env.attachUnit(tanpaUnit.id, 'subbagren')
  await env.grant(tanpaUnit.id, 'br_r5h42_penuh', 'subbagsumda', 'unit', { reason: 'Isolated R5H42 grant only' })
  const anon = await env.newBrowser()
  const [penuh, baca, ubah, ekspor, eSaja, sLuar, sTanpaUnit] = await Promise.all(
    [...Object.keys(nama), 'luar_r5h42', 'tanpaunit_r5h42'].map((u) => env.newSession(u)))
  const sa = await env.loginSuperadmin()
  const json = (r) => JSON.parse(r.text)

  // Calon periode P (pola verify § 4): D = sehari setelah periode sebelumnya, jadi periodeBerikut(D) = P.
  const P = json(await baca.call('GET', `${UKP}/berkas?size=5`)).periode
  const D = isoTambah(isoTambah(P, 0, -6), 0, 0, 1)
  equal(periodeBerikut(D), P, 'periodeBerikut(D) = periode bawaan')
  const personel = async (label, v) => (await env.pool.query(
    `INSERT INTO sdl_sumda_personel(nrp,nip,nama,jenis,pangkat,status,tanggal_pensiun,unit_kerja,tmt_pangkat_perwira,tmt_pangkat_terakhir,
       created_by,updated_by)
     VALUES($1,$2,$3,$4,$5,'Aktif','2060-01-01','Bagian Uji',$6::date,$7::date,$8,$8) RETURNING id::text, version`,
    [v.nrp === undefined ? N(label) : v.nrp, v.nip ?? null, `Personel Uji UKP ${label}`, v.jenis ?? 'Polri', v.pangkat, v.perwira ?? null,
      v.terakhir ?? null, users.penuh_r5h42.id])).rows[0]
  const pama = await personel('PAMA', { pangkat: 'AKP', perwira: isoTambah(D, -17), terakhir: isoTambah(D, -9) })
  const bripda = await personel('BRIPDA', { pangkat: 'BRIPDA', terakhir: isoTambah(D, -5) })
  const pns = await personel('PNS', { nrp: null, nip: nipUji(AWALAN, 'PNS'), jenis: 'PNS', pangkat: 'III/a' })
  const B = (p, per = P) => `${UKP}/berkas/${p.id}?periode=${per}`
  const put = (s, p, body, csrf = true, options = {}) => s.call('PUT', B(p), body, csrf, options)
  const GET = [`${UKP}/bintara`, `${UKP}/bintara/rekap`, `${UKP}/berkas`, B(pama)]
  const jumlahBerkas = async () => (await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_ukp_berkas')).rows[0].n

  // ---- 1. Guard ----
  for (const p of GET) {
    status(await anon.call('GET', p), 401, `anonim GET ${p}`)
    status(await sa.call('GET', p), 403, `Superadmin GET ${p}`)
    status(await sLuar.call('GET', p), 403, `grant unit lain GET ${p}`)
    status(await sTanpaUnit.call('GET', p), 403, `tanpa keanggotaan unit GET ${p}`)
  }
  const sah = { items: [{ kode: 'p01', status: 'ada', catatan: '' }], version: 0 }
  status(await put(anon, pama, sah), 401, 'anonim PUT berkas')
  status(await put(sa, pama, sah), 403, 'Superadmin PUT berkas')
  status(await put(sLuar, pama, sah), 403, 'grant unit lain PUT berkas')
  status(await put(sTanpaUnit, pama, sah), 403, 'tanpa keanggotaan unit PUT berkas')
  status(await put(penuh, pama, sah, false), 403, 'PUT berkas tanpa CSRF')
  status(await put(penuh, pama, sah, true, { origin: 'https://evil.example' }), 403, 'PUT berkas Origin asing')
  equal(await jumlahBerkas(), 0, 'tidak ada checklist dari percobaan yang ditolak')

  // ---- 2. Matriks R/U/E ----
  for (const p of GET) {
    status(await baca.call('GET', p), 200, `baca saja GET ${p}`)
    status(await ubah.call('GET', p), 403, `ubah saja (tanpa R) GET ${p}`)
    status(await eSaja.call('GET', p), 403, `E saja GET ${p}`)
  }
  status(await put(baca, pama, sah), 403, 'baca saja PUT berkas')
  status(await put(ekspor, pama, sah), 403, 'R+E (tanpa U) PUT berkas')
  // Hak SEBELUM body: 2 MB tanpa U → 403; dengan U → 400 invalid_body (batas SUMDA 32 KiB, perilaku rawBody bersama).
  const besar = Buffer.from(`{"items":[${'1,'.repeat(1 << 20)}1],"version":0}`)
  status(await put(baca, pama, besar), 403, 'PUT berkas tanpa U + body 2 MB → 403 (hak sebelum body)')
  contains(await put(penuh, pama, besar), 'invalid_body', 'PUT berkas berhak + body 2 MB → 400 invalid_body')
  // R19: pemegang U tanpa R hanya menerima {version}, tanpa isi/catatan/nama.
  const u = await put(ubah, bripda, { items: [{ kode: 'b01', status: 'belum', catatan: 'CATATAN-RAHASIA-X21' }], version: 0 })
  status(u, 200, 'ubah saja (U tanpa R) PUT berkas')
  equal(Object.keys(json(u)).join(), 'version', 'U tanpa R: respons hanya {version} (R19)')
  equal(/RAHASIA|Personel Uji|b01/.test(u.text), false, 'U tanpa R: respons tanpa catatan, nama, butir')
  const pp = await put(penuh, pama, { items: [{ kode: 'p01', status: 'belum', catatan: 'CATATAN-RAHASIA-X21' }], version: 0 })
  status(pp, 200, 'penuh PUT berkas')
  equal(json(pp).item?.version, 1, 'penuh: respons {item} versi 1')
  for (const m of ['ukp-bintara', 'ukp-berkas']) {
    status(await ekspor.call('GET', `${EKSPOR}/${m}`), 200, `ekspor (R+E) ${m}`)
    status(await baca.call('GET', `${EKSPOR}/${m}`), 403, `baca saja (tanpa E) ekspor ${m}`)
    status(await eSaja.call('GET', `${EKSPOR}/${m}`), 403, `E tanpa R ekspor ${m}`)
    status(await ubah.call('GET', `${EKSPOR}/${m}`), 403, `U saja ekspor ${m}`)
  }
  equal((await ekspor.call('GET', `${EKSPOR}/ukp-berkas?periode=${P}`)).text.includes('RAHASIA'), false, 'ekspor ukp-berkas tanpa catatan')
  status(await ekspor.call('GET', `${EKSPOR}/ukp-berkas?periode=2027-03-01`), 400, 'ekspor ukp-berkas periode 1 Mar → 400')

  // ---- 3. Catatan tidak bocor ----
  const audit = (await env.pool.query("SELECT metadata::text AS m FROM sdl_audit_events WHERE event_key='subbagsumda.ukp.berkas'")).rows
  equal(audit.length === 2 && audit.every((a) => !/RAHASIA|catatan|Personel Uji/.test(a.m)), true, 'audit berkas tanpa catatan dan nama (K12)')
  const basi = await put(penuh, pama, { items: [{ kode: 'p02', status: 'ada', catatan: 'CATATAN-RAHASIA-BASI' }], version: 0 })
  status(basi, 409, 'versi basi → 409')
  equal(/RAHASIA|duplicate|constraint|violates|sdl_/.test(basi.text), false, '409 tanpa catatan/detail pg')

  // ---- 4. Masukan jahat ----
  const v1 = 1
  for (const [label, body] of [
    ['kunci badan asing', { ...sah, version: v1, pangkat: 'KOMPOL' }],
    ['__proto__', Buffer.from('{"items":[{"kode":"p01","status":"ada"}],"version":1,"__proto__":{"isAdmin":true}}')],
    ['constructor', Buffer.from('{"items":[{"kode":"p01","status":"ada"}],"version":1,"constructor":{"prototype":{"x":1}}}')],
    ['butir __proto__', Buffer.from('{"items":[{"kode":"p01","status":"ada","__proto__":{"x":1}}],"version":1}')],
    ['kode di luar daftar', { items: [{ kode: 'p13', status: 'ada' }], version: v1 }],
    ['kode bintara untuk perwira', { items: [{ kode: 'b01', status: 'ada' }], version: v1 }],
    ['status asing', { items: [{ kode: 'p01', status: 'lengkap' }], version: v1 }],
    ['catatan zero-width', { items: [{ kode: 'p01', status: 'ada', catatan: 'CATATAN-RAHASIA​' }], version: v1 }],
    ['catatan U+202E', { items: [{ kode: 'p01', status: 'ada', catatan: 'CATATAN-RAHASIA‮' }], version: v1 }],
    ['catatan NUL', { items: [{ kode: 'p01', status: 'ada', catatan: 'CATATAN-RAHASIA\u0000' }], version: v1 }],
    ['version string', { items: [{ kode: 'p01', status: 'ada' }], version: '1' }],
  ]) {
    const r = await put(penuh, pama, body)
    status(r, 400, `PUT ${label} → 400`)
    equal(/RAHASIA|sdl_|violates/.test(r.text), false, `PUT ${label}: galat tanpa isi/detail pg`)
  }
  status(await penuh.call('PUT', `${UKP}/berkas/${pama.id}?periode=2027-03-01`, sah, true), 400, 'PUT periode 1 Mar → 400')
  status(await penuh.call('PUT', `${UKP}/berkas/${pama.id}?periode=${P}&x=1`, sah, true), 400, 'PUT kunci kueri asing → 400')
  status(await penuh.call('PUT', `${UKP}/berkas/${pama.id}`, sah, true), 400, 'PUT tanpa periode → 400')
  status(await penuh.call('PUT', `${UKP}/berkas/${PALSU}?periode=${P}`, sah, true), 404, 'PUT UUID palsu → 404')
  status(await penuh.call('GET', `${UKP}/berkas/${PALSU}?periode=${P}`), 404, 'GET UUID palsu → 404')
  contains(await put(penuh, pns, { items: [{ kode: 'b01', status: 'ada' }], version: 0 }), 'bukan_calon_ukp', 'PNS → 400 bukan_calon_ukp')
  status(await penuh.call('GET', `${UKP}/berkas?q=%25`), 200, 'q wildcard aman')
  equal((await env.pool.query('SELECT version FROM sdl_sumda_ukp_berkas WHERE personel_id=$1::uuid', [pama.id])).rows[0].version, 1,
    'checklist PAMA tetap versi 1 setelah semua penolakan')

  // ---- 4b. Perbaikan /review (S1, S2) dan batas tambahan ----
  const catatanPama = async (kode) => (await env.pool.query(
    `SELECT i.catatan FROM sdl_sumda_ukp_berkas_item i JOIN sdl_sumda_ukp_berkas b ON b.id = i.berkas_id
      WHERE b.personel_id = $1::uuid AND i.kode = $2`, [pama.id, kode])).rows[0]?.catatan
  const versiPama = async () => (await env.pool.query('SELECT version FROM sdl_sumda_ukp_berkas WHERE personel_id=$1::uuid', [pama.id])).rows[0].version
  // S1: butir tanpa kunci `catatan` mempertahankan catatan lama — juga oleh pemegang U tanpa R yang tak pernah melihatnya.
  status(await put(ubah, pama, { items: [{ kode: 'p01', status: 'ada' }], version: 1 }), 200, 'S1: U tanpa R PUT tanpa kunci catatan')
  equal(await catatanPama('p01'), 'CATATAN-RAHASIA-X21', 'S1: catatan lama dipertahankan saat kunci catatan absen')
  status(await put(penuh, pama, { items: [{ kode: 'p02', status: 'belum', catatan: 'Menunggu 👍 é' }], version: 2 }), 200, 'catatan ber-emoji/aksen → 200')
  equal(await catatanPama('p02'), 'Menunggu 👍 é', 'catatan ber-emoji tersimpan utuh')
  status(await put(penuh, pama, { items: [{ kode: 'p01', status: 'ada', catatan: '' }], version: 3 }), 200, 'S1: catatan "" eksplisit')
  equal(await catatanPama('p01'), '', 'S1: catatan "" eksplisit mengosongkan')
  // S2 (a): checklist yang sudah dibuka tetap tampil dan tetap boleh diubah walau personel bukan calon lagi, selama belum terarsip.
  await env.pool.query("UPDATE sdl_sumda_personel SET status='Tidak aktif', pangkat='KOMBES' WHERE id=$1::uuid", [pama.id])
  try {
    const d = json(await penuh.call('GET', `${UKP}/berkas?periode=${P}&golongan=perwira&size=100`))
    equal(d.items.some((i) => i.personel.id === pama.id && i.sumber === 'manual'), true, 'S2: checklist personel non-calon tetap di daftar')
    const r = await put(penuh, pama, { items: [{ kode: 'p03', status: 'ada' }], version: 4 })
    status(r, 200, 'S2: PUT checklist yang sudah ada walau personel Tidak aktif + KOMBES')
    equal(json(r).item?.pangkat, 'AKP', 'S2: snapshot pangkat (R16) tetap dipakai')
    await env.pool.query('UPDATE sdl_sumda_personel SET deleted_at=now() WHERE id=$1::uuid', [pama.id])
    status(await put(penuh, pama, { items: [{ kode: 'p03', status: 'belum' }], version: 5 }), 404, 'S2: personel terarsip → 404')
    const t = json(await penuh.call('GET', `${UKP}/berkas?periode=${P}&size=100`))
    equal(t.items.some((i) => i.personel.id === pama.id), false, 'S2: personel terarsip keluar dari daftar')
  } finally {
    await env.pool.query("UPDATE sdl_sumda_personel SET status='Aktif', pangkat='AKP', deleted_at=NULL WHERE id=$1::uuid", [pama.id])
  }
  // Bukan calon dan belum punya checklist → bukan_calon_ukp (pangkat di luar IPDA–AKBP / BRIPDA–AIPDA, Tidak aktif).
  const kombes = await personel('KOMBES', { pangkat: 'KOMBES', perwira: '2000-01-01', terakhir: '2020-01-01' })
  const aiptu = await personel('AIPTU', { pangkat: 'AIPTU', terakhir: '2020-01-01' })
  const nonaktif = await personel('NONAKTIF', { pangkat: 'BRIPTU', terakhir: '2020-01-01' })
  await env.pool.query("UPDATE sdl_sumda_personel SET status='Tidak aktif' WHERE id=$1::uuid", [nonaktif.id])
  for (const [label, p, kode] of [['KOMBES', kombes, 'p01'], ['AIPTU', aiptu, 'b01'], ['Tidak aktif', nonaktif, 'b01']]) {
    contains(await put(penuh, p, { items: [{ kode, status: 'ada' }], version: 0 }), 'bukan_calon_ukp', `${label} tanpa checklist → bukan_calon_ukp`)
    contains(await penuh.call('GET', B(p)), 'bukan_calon_ukp', `${label} GET detail → bukan_calon_ukp`)
  }
  // Dua PUT version 0 serentak: tepat satu yang membuat checklist.
  const serentak = await personel('SERENTAK', { pangkat: 'BRIPTU', terakhir: '2020-01-01' })
  const dua = await Promise.all([0, 1].map(() => put(penuh, serentak, { items: [{ kode: 'b01', status: 'ada' }], version: 0 })))
  equal(dua.map((r) => r.status).sort().join(), '200,409', 'dua PUT version 0 serentak → satu 200, satu 409')
  equal((await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_ukp_berkas WHERE personel_id=$1::uuid', [serentak.id])).rows[0].n, 1,
    'serentak: tepat satu checklist')
  // Batas kueri daftar.
  for (const [label, qs] of [['q 101 karakter', `q=${'a'.repeat(101)}`], ['size 7', 'size=7'], ['size 1000', 'size=1000'], ['page 0', 'page=0'],
    ['golongan asing', 'golongan=pns'], ['kelengkapan asing', 'kelengkapan=x'], ['q ganda', 'q=a&q=b']]) {
    status(await penuh.call('GET', `${UKP}/berkas?${qs}`), 400, `GET berkas ${label} → 400`)
  }
  const vPama = await versiPama()
  equal(vPama, 5, 'checklist PAMA versi 5 setelah uji 4b')

  // ---- 5. Kolom Master lewat PATCH ----
  const form = await personel('FORM', { pangkat: 'BRIPTU', terakhir: '2020-01-01' })
  const dasar = { nrp: N('FORM'), nama: 'Personel Uji UKP FORM', jenis: 'Polri', pangkat: 'BRIPTU', status: 'Aktif', tanggalPensiun: '2060-01-01',
    jabatan: '', bagian: 'Bagian Uji' }
  const kolom = async () => (await env.pool.query(
    'SELECT dikum_status, dikum_akreditasi, dikjur, percepatan_ijazah_dipakai AS pi, version FROM sdl_sumda_personel WHERE id=$1::uuid', [form.id])).rows[0]
  const isi = { ...dasar, dikumStatus: 'Non Dinas', dikumAkreditasi: 'A', dikjur: 'DIKJUR UJI', percepatanIjazahDipakai: true, version: form.version }
  status(await baca.call('PATCH', `${PER}/${form.id}`, isi, true), 403, 'baca saja PATCH kolom Master')
  status(await sa.call('PATCH', `${PER}/${form.id}`, isi, true), 403, 'Superadmin PATCH kolom Master')
  status(await penuh.call('PATCH', `${PER}/${form.id}`, isi, false), 403, 'PATCH kolom Master tanpa CSRF')
  for (const [label, x] of [['status dikum asing', { dikumStatus: 'Kedinasan' }], ['akreditasi D', { dikumAkreditasi: 'D' }],
    ['penanda string', { percepatanIjazahDipakai: 'true' }], ['dikjur U+202E', { dikjur: 'DIK‮JUR' }], ['kunci eselon', { eselon: 'IV.A' }]]) {
    status(await penuh.call('PATCH', `${PER}/${form.id}`, { ...isi, ...x }, true), 400, `PATCH ${label} → 400`)
  }
  equal((await kolom()).version, form.version, 'kolom Master tidak berubah oleh PATCH yang ditolak')
  status(await penuh.call('PATCH', `${PER}/${form.id}`, isi, true), 200, 'penuh PATCH kolom Master sah')
  const k = await kolom()
  equal(k.dikum_status === 'Non Dinas' && k.dikum_akreditasi === 'A' && k.dikjur === 'DIKJUR UJI' && k.pi === true, true, 'kolom Master tersimpan')

  // ---- 6. Pencabutan ----
  const id = users.penuh_r5h42.id
  const lagi = () => put(penuh, pama, { items: [{ kode: 'p03', status: 'ada' }], version: vPama })
  await env.pool.query("UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1", [id])
  try { status(await lagi(), 403, 'grant kedaluwarsa PUT berkas') } finally { await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [id]) }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='br_r5h42_penuh'")
  try { status(await penuh.call('GET', `${UKP}/berkas`), 403, 'role nonaktif GET berkas') } finally { await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='br_r5h42_penuh'") }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [id])
  try {
    status(await penuh.call('GET', `${UKP}/bintara`), 403, 'must_change_password GET bintara')
    status(await lagi(), 403, 'must_change_password PUT berkas')
  } finally { await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [id]) }
  status(await penuh.call('GET', `${UKP}/berkas`), 200, 'akun pulih')
  await env.revokeGrants(id, 'br_r5h42_penuh')
  status(await lagi(), 403, 'grant dicabut: PUT berkas')
  status(await penuh.call('GET', B(pama)), 403, 'grant dicabut: GET detail')
  status(await penuh.call('GET', `${EKSPOR}/ukp-berkas`), 403, 'grant dicabut: ekspor')
  equal(await versiPama(), vPama, 'checklist tidak berubah setelah percobaan yang ditolak')
}
