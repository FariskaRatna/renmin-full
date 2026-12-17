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
  equal(await jumlah("SELECT count(*) AS n FROM sdl_opsi_dropdown WHERE code LIKE 'R56%'"), 0, 'tidak ada baris dari masukan ditolak')

  // ---- 4. Tambah, pakai, hapus (409), formulir menolak nilai di luar daftar ----
  status(await tulis(sa, 'sumda-dikbang', 'R56DIK', 'Dikbang Uji Aman'), 201, 'Superadmin tambah Dikbang')
  status(await tulis(sa, 'sumda-dikbang', 'R56DIK2', 'dikbang uji aman'), 409, 'nama sama beda huruf → 409')
  const dasar = { nama: 'Personel R5H56', jenis: 'Polri', pangkat: 'BRIPDA', status: 'Aktif', tanggalPensiun: '2060-01-01' }
  status(await op.call('POST', PER, { ...dasar, nrp: N('luar'), dikbangAkhir: 'Dikbang Liar' }, true), 400, 'formulir Dikbang di luar daftar')
  status(await op.call('POST', PER, { ...dasar, nrp: N('agama'), agama: 'Agama Liar' }, true), 400, 'formulir Agama di luar daftar')
  status(await op.call('POST', PER, { ...dasar, nrp: N('capeg'), pangkatPertama: 'CAPEG' }, true), 400, 'formulir CAPEG untuk Polri')
  status(await op.call('POST', PER, { ...dasar, nrp: N('pakai'), dikbangAkhir: 'DIKBANG UJI AMAN', agama: 'islam' }, true), 201, 'formulir nilai dari daftar')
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

  // ---- 6. Audit K12 ----
  const au = (await env.pool.query("SELECT event_key, metadata FROM sdl_audit_events WHERE subject_type='master_data'")).rows
  equal(au.some((a) => a.event_key === 'master_data.create'), true, 'audit master_data.create')
  equal(au.every((a) => Object.keys(a.metadata).sort().join() === 'code,set' && !JSON.stringify(a.metadata).includes('Dikbang Uji')), true, 'audit hanya {set, code}')
}
