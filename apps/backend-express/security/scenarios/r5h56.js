import { buildXlsx } from '../../src/http/xlsx.js'
import { contains, equal, status } from '../assert.js'
import { awalanUji, nrpUji } from '../nomor-uji.js'

/**
 * R5H56 — daftar pilihan Master Personel dikelola Superadmin (migrasi 105). EXPRESS SAJA: `x34_`, setelah x33.
 *
 * Yang dibuktikan, karena harness golden tidak bisa melihatnya:
 *   - lima set baru di /admin/master hanya lewat AuthorizeRoleEditor: anonim 401, akun Subbagsumda yang SAH (ber-U,
 *     bisa menambah Jabatan) 403, pemegang grant unit lain 403; Superadmin tanpa CSRF/Origin, must_change_password,
 *     role nonaktif, atau tanpa identity.roles.manage 403;
 *   - operator tidak bisa menulis lima set lewat jalur Jabatan/Bagian (`/personel/opsi/:set` → 400, tanpa baris);
 *   - validasi nama: karakter kendali, bidi, zero-width, surrogate tunggal, di atas batas kolom, kode tidak sah → 400;
 *   - hapus pilihan yang dipakai → 409; formulir menolak nilai di luar daftar;
 *   - impor tanpa hak lengkap 403 SEBELUM body dibaca; peringatan impor tanpa nilai sel;
 *   - audit master_data.* hanya {set, code}.
 */
const M = '/api/v1/admin/master'
const PER = '/api/v1/subbagsumda/personel'
const LIMA = ['sumda-pangkat-pertama', 'sumda-agama', 'sumda-dikpol', 'sumda-dikbang', 'sumda-dikum']
const N = (label) => nrpUji(awalanUji('98'), label)
const raw = (s) => Buffer.from(s, 'utf8')

export async function verifyR5H56SumdaMasterDataPersonel({ env }) {
  const R = 'subbagsumda.personel.read'
  const C = 'subbagsumda.personel.create'
  const U = 'subbagsumda.personel.update'
  await env.createRole('br_r5h56_penuh', 'br_r5h56_penuh'); await env.grantPermissions('br_r5h56_penuh', [R, C, U])
  await env.createRole('br_r5h56_baca', 'br_r5h56_baca'); await env.grantPermissions('br_r5h56_baca', [R])
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  for (const [name, role, unit] of [['penuh_r5h56', 'br_r5h56_penuh', 'subbagsumda'], ['baca_r5h56', 'br_r5h56_baca', 'subbagsumda'], ['luar_r5h56', 'br_r5h56_penuh', 'subbagren']]) {
    const u = await env.createUser(name)
    await env.attachUnit(u.id, unit)
    await env.grant(u.id, role, unit, 'unit', { reason: 'Isolated R5H56 grant only' })
  }
  const anon = await env.newBrowser()
  const [op, baca, luar] = await Promise.all(['penuh_r5h56', 'baca_r5h56', 'luar_r5h56'].map((u) => env.newSession(u)))
  const sa = await env.loginSuperadmin()
  const saId = env.users.get('sa_r2d5').id
  const json = (r) => JSON.parse(r.text)
  const tulis = (s, set, code, name, mutation = true, options = {}) => s.call('POST', `${M}/${set}`, { code, name }, mutation, options)
  const jumlah = async (q, p = []) => Number((await env.pool.query(q, p)).rows[0].n)

  // ---- 1. Guard lima set ----
  // Operator ini SAH di Master Personel (boleh menambah Jabatan): 403 di bawah murni dari guard admin.
  status(await op.call('POST', `${PER}/opsi/jabatan`, { name: 'Jabatan R5H56 Sah' }, true), 201, 'operator ber-U tambah Jabatan (jalur sah)')
  for (const set of LIMA) {
    status(await anon.call('GET', `${M}/${set}`), 401, `anonim baca ${set}`)
    status(await tulis(anon, set, 'R56A', 'Nama Uji'), 401, `anonim tulis ${set}`)
    status(await anon.call('PATCH', `${M}/${set}/R56A`, { code: 'R56A', name: 'Nama Uji' }, true), 401, `anonim ubah ${set}`)
    status(await anon.call('DELETE', `${M}/${set}/R56A`, undefined, true), 401, `anonim hapus ${set}`)
    for (const [s, label] of [[op, 'operator ber-U'], [baca, 'operator baca'], [luar, 'grant unit lain']]) {
      status(await s.call('GET', `${M}/${set}`), 403, `${label} baca ${set}`)
      status(await tulis(s, set, 'R56A', 'Nama Uji'), 403, `${label} tulis ${set}`)
      status(await s.call('PATCH', `${M}/${set}/R56A`, { code: 'R56A', name: 'Nama Uji' }, true), 403, `${label} ubah ${set}`)
      status(await s.call('DELETE', `${M}/${set}/R56A`, undefined, true), 403, `${label} hapus ${set}`)
    }
    status(await sa.call('GET', `${M}/${set}`), 200, `Superadmin baca ${set}`)
  }
  status(await tulis(sa, 'sumda-agama', 'R56CSRF', 'Agama Uji', false), 403, 'Superadmin tulis tanpa CSRF')
  status(await tulis(sa, 'sumda-agama', 'R56ORIG', 'Agama Uji', true, { origin: 'https://evil.example' }), 403, 'Superadmin tulis dengan Origin asing')
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [saId])
  try { status(await tulis(sa, 'sumda-agama', 'R56MCP', 'Agama Uji'), 403, 'Superadmin must_change_password') } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [saId])
  }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='superadmin'")
  try { status(await tulis(sa, 'sumda-agama', 'R56ROLE', 'Agama Uji'), 403, 'role superadmin nonaktif') } finally {
    await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='superadmin'")
  }
  await env.pool.query("DELETE FROM sdl_role_permissions WHERE role_key='superadmin' AND permission_key='identity.roles.manage'")
  try { status(await tulis(sa, 'sumda-agama', 'R56PERM', 'Agama Uji'), 403, 'tanpa identity.roles.manage') } finally {
    await env.pool.query("INSERT INTO sdl_role_permissions(role_key,permission_key) VALUES('superadmin','identity.roles.manage') ON CONFLICT DO NOTHING")
  }
  equal(await jumlah("SELECT count(*) AS n FROM sdl_opsi_dropdown WHERE code LIKE 'R56%'"), 0, 'tidak ada pilihan tertulis oleh permintaan yang ditolak')
  status(await sa.call('GET', `${PER}/opsi`), 403, 'Superadmin tetap ditolak di /personel/opsi')

  // ---- 2. Operator tidak bisa menulis lima set lewat jalur Jabatan/Bagian ----
  for (const s of ['agama', 'dikbang', 'dikpol', 'dikum', 'pangkat-pertama', 'pangkatPertamaTambahan', 'sumda-agama', '__proto__']) {
    status(await op.call('POST', `${PER}/opsi/${s}`, { name: 'Pilihan Operator' }, true), 400, `operator POST /personel/opsi/${s}`)
  }
  equal(await jumlah("SELECT count(*) AS n FROM sdl_opsi_dropdown WHERE name='Pilihan Operator'"), 0, 'jalur operator tidak menulis baris')
  // Review R5H56: PATCH/DELETE operator ke baris isian awal 105 juga 400, baris tidak berubah.
  const islam = (await env.pool.query("SELECT code FROM sdl_opsi_dropdown WHERE set_key='sumda-agama' AND name='Islam'")).rows[0].code
  const capeg = (await env.pool.query("SELECT code FROM sdl_opsi_dropdown WHERE set_key='sumda-pangkat-pertama' AND name='CAPEG'")).rows[0].code
  for (const [s, code] of [['agama', islam], ['sumda-agama', islam], ['pangkat-pertama', capeg], ['dikum', islam], ['__proto__', islam]]) {
    status(await op.call('PATCH', `${PER}/opsi/${s}/${code}`, { name: 'Ubah Operator' }, true), 400, `operator PATCH /personel/opsi/${s}`)
    status(await op.call('DELETE', `${PER}/opsi/${s}/${code}`, undefined, true), 400, `operator DELETE /personel/opsi/${s}`)
  }
  equal(await jumlah("SELECT count(*) AS n FROM sdl_opsi_dropdown WHERE (set_key='sumda-agama' AND code=$1 AND name='Islam') OR (set_key='sumda-pangkat-pertama' AND code=$2 AND name='CAPEG')", [islam, capeg]), 2, 'baris isian awal tidak berubah')
  // Review S3: rute generik opsi-dropdown (hanya `operational`) tidak membawa lima daftar, untuk unit mana pun.
  for (const [s, label] of [[op, 'operator Sumda'], [luar, 'grant unit lain']]) {
    const od = await s.call('GET', '/api/v1/subbagsumda/opsi-dropdown/')
    equal(od.status === 200 && LIMA.every((k) => !(k in json(od))), true, `${label}: opsi-dropdown tanpa lima daftar`)
  }
  // Superadmin ditolak di jalur tulis operasional.
  status(await sa.call('POST', PER, { nama: 'Superadmin R5H56', jenis: 'Polri', pangkat: 'BRIPDA', status: 'Aktif', tanggalPensiun: '2060-01-01', nrp: N('sa'), agama: 'Islam' }, true), 403, 'Superadmin POST personel')
  status(await sa.call('PATCH', `${PER}/00000000-0000-4000-8000-000000000000`, { version: 1, agama: 'Islam' }, true), 403, 'Superadmin PATCH personel')
  status(await sa.upload(`${PER}/impor?mode=pratinjau`, { filename: 'data.xlsx', data: buildXlsx([{ name: 'DATA KGB DAN SL', rows: [['NAMA']] }]) }), 403, 'Superadmin impor pratinjau')
  const opsi = json(await op.call('GET', `${PER}/opsi`))
  equal(Array.isArray(opsi.agama) && opsi.agama.length >= 6 && opsi.pangkatPertamaTambahan.some((x) => x.name === 'CAPEG'), true, 'operator membaca daftar baru')

  // ---- 3. Validasi nama/kode (K11, R5) ----
  const bad = [
    ['BEL', 'Agama\u0007Uji'], ['NUL', 'Agama\u0000Uji'], ['DEL', 'Agama\u007FUji'], ['C1 U+0085', 'Agama\u0085Uji'],
    ['bidi U+202E', 'Agama \u202EUji'], ['bidi U+2067', 'Agama \u2067Uji'], ['zero-width U+200B', 'Agama\u200BUji'],
    ['soft hyphen', 'Aga\u00ADma'], ['41 karakter', 'A'.repeat(41)], ['1 karakter', 'A'],
  ]
  for (const [label, name] of bad) {
    const r = await tulis(sa, 'sumda-agama', 'R56BAD', name)
    status(r, 400, `nama ${label}`); contains(r, 'invalid_name', `kode galat nama ${label}`)
  }
  status(await sa.call('POST', `${M}/sumda-agama`, raw('{"code":"R56SUR","name":"Agama \\ud800 Uji"}'), true), 400, 'nama surrogate tunggal')
  status(await tulis(sa, 'sumda-dikum', 'R56DK', 'S'.repeat(61)), 400, 'dikum 61 karakter')
  status(await tulis(sa, 'sumda-dikbang', 'R56DB', 'D'.repeat(101)), 400, 'dikbang 101 karakter')
  for (const code of ['r', '1ABC', 'A-B', 'A'.repeat(25), '../x']) status(await tulis(sa, 'sumda-agama', code, 'Agama Uji'), 400, `kode ${code}`)
  status(await sa.call('POST', `${M}/sumda-agama`, { code: 'R56X', name: 'Agama Uji', extra: 1 }, true), 400, 'field asing')
  status(await sa.call('POST', `${M}/sumda-tidakada`, { code: 'R56X', name: 'Uji' }, true), 404, 'set tidak dikenal')
  status(await sa.call('POST', `${M}/__proto__`, { code: 'R56X', name: 'Uji' }, true), 404, 'set __proto__')
  status(await sa.call('GET', `${M}/constructor`), 404, 'set constructor')
  status(await sa.call('GET', `${M}/__proto__`), 404, 'GET set __proto__')
  status(await sa.call('PATCH', `${M}/constructor/R56X`, { code: 'R56X', name: 'Uji' }, true), 404, 'PATCH set constructor')
  status(await sa.call('DELETE', `${M}/__proto__/R56X`, undefined, true), 404, 'DELETE set __proto__')
  equal(await jumlah("SELECT count(*) AS n FROM sdl_opsi_dropdown WHERE code LIKE 'R56%'"), 0, 'tidak ada baris dari masukan ditolak')

  // ---- 4. Tambah, pakai, hapus (409), formulir menolak nilai di luar daftar ----
  status(await tulis(sa, 'sumda-dikbang', 'R56DIK', 'Dikbang Uji Aman'), 201, 'Superadmin tambah Dikbang')
  status(await tulis(sa, 'sumda-dikbang', 'R56DIK2', 'dikbang uji aman'), 409, 'nama sama beda huruf → 409')
  const dasar = { nama: 'Personel R5H56', jenis: 'Polri', pangkat: 'BRIPDA', status: 'Aktif', tanggalPensiun: '2060-01-01' }
  status(await op.call('POST', PER, { ...dasar, nrp: N('luar'), dikbangAkhir: 'Dikbang Liar' }, true), 400, 'formulir Dikbang di luar daftar')
  status(await op.call('POST', PER, { ...dasar, nrp: N('agama'), agama: 'Agama Liar' }, true), 400, 'formulir Agama di luar daftar')
  status(await op.call('POST', PER, { ...dasar, nrp: N('capeg'), pangkatPertama: 'CAPEG' }, true), 400, 'formulir CAPEG untuk Polri')
  status(await op.call('POST', PER, { ...dasar, nrp: N('pakai'), dikbangAkhir: 'DIKBANG UJI AMAN', agama: 'islam' }, true), 201, 'formulir nilai dari daftar')
  // K10: CHECK agama dilonggarkan → aplikasi satu-satunya penjaga keanggotaan. Nilai lama di luar daftar boleh dipertahankan.
  const pk = (await env.pool.query('SELECT id::text, version FROM sdl_sumda_personel WHERE nrp=$1', [N('pakai')])).rows[0]
  await env.pool.query("UPDATE sdl_sumda_personel SET agama='Kepercayaan Lama' WHERE id=$1::uuid", [pk.id])
  const badan = { ...dasar, nrp: N('pakai'), dikbangAkhir: 'Dikbang Uji Aman' }
  status(await op.call('PATCH', `${PER}/${pk.id}`, { ...badan, agama: 'Agama Liar', version: pk.version }, true), 400, 'PATCH agama di luar daftar')
  const tetap = await op.call('PATCH', `${PER}/${pk.id}`, { ...badan, agama: 'Kepercayaan Lama', version: pk.version }, true)
  status(tetap, 200, 'PATCH agama lama (di luar daftar) dipertahankan')
  const hapus = await sa.call('DELETE', `${M}/sumda-dikbang/R56DIK`, undefined, true)
  status(hapus, 409, 'hapus pilihan yang dipakai'); contains(hapus, 'code_in_use', 'kode galat dipakai')

  // ---- 5. Impor: hak sebelum body, peringatan tanpa nilai ----
  const judul = ['NAMA', 'PANGKAT', 'NRP', 'AGAMA', 'DIKUM']
  const data = buildXlsx([{ name: 'DATA KGB DAN SL', rows: [judul.map((v) => ({ v, bold: true })), ['Impor R5H56', 'BRIPDA', N('impor'), 'AGAMA RAHASIA', '-']] }])
  status(await baca.upload(`${PER}/impor?mode=pratinjau`, { filename: 'data.xlsx', data: Buffer.concat([data, Buffer.alloc(6 << 20)]) }), 403, 'impor akun baca saja + berkas > batas → 403 sebelum body')
  const p = await op.upload(`${PER}/impor?mode=pratinjau`, { filename: 'data.xlsx', data })
  status(p, 200, 'pratinjau impor')
  equal(p.text.includes('AGAMA RAHASIA'), false, 'peringatan tanpa nilai sel')
  equal(json(p).ringkasan.galat, 0, 'agama tak dikenal bukan galat')
  equal(json(p).peringatan.map((w) => w.kode).sort().join(), 'pilihan_tidak_dikenal,pilihan_tidak_sah', 'peringatan agama + dikum "-"')
  // K11 tidak bisa diakali lewat impor: Dik* berkarakter format/kendali → galat baris, tidak masuk daftar.
  const jahat = buildXlsx([{ name: 'DATA KGB DAN SL', rows: [['NAMA', 'PANGKAT', 'NRP', 'DIKUM', 'DIKBANG AKHIR'].map((v) => ({ v, bold: true })),
    ['Impor Jahat Satu', 'BRIPDA', N('jahat1'), 'SMA \u202EJAHAT', ''], ['Impor Jahat Dua', 'BRIPDA', N('jahat2'), '', 'DIK\u200BJAHAT']] }])
  const pj = await op.upload(`${PER}/impor?mode=pratinjau`, { filename: 'data.xlsx', data: jahat })
  status(pj, 200, 'pratinjau impor Dik* jahat')
  equal(json(pj).ringkasan.galat === 2 && json(pj).masterBaru.dikum.length === 0 && json(pj).masterBaru.dikbang.length === 0, true, 'Dik* jahat → galat, tidak ke masterBaru')
  equal(pj.text.includes('JAHAT'), false, 'galat tanpa nilai sel')

  // ---- 6. Audit K12 ----
  const au = (await env.pool.query("SELECT event_key, metadata FROM sdl_audit_events WHERE subject_type='master_data'")).rows
  equal(au.some((a) => a.event_key === 'master_data.create'), true, 'audit master_data.create')
  equal(au.every((a) => Object.keys(a.metadata).sort().join() === 'code,set' && !JSON.stringify(a.metadata).includes('Dikbang Uji')), true, 'audit hanya {set, code}')
}
