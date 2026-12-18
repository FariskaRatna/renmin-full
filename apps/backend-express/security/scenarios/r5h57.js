import { contains, equal, status } from '../assert.js'

/**
 * R5H57 — daftar pilihan Subbagsumda tahap 2 dikelola Superadmin (migrasi 106). EXPRESS SAJA: `x35_`, setelah x34.
 *
 * Yang dibuktikan, karena harness golden tidak bisa melihatnya:
 *   - enam set baru di /admin/master hanya lewat AuthorizeRoleEditor: anonim 401, akun Subbagsumda yang SAH (bisa mengisi
 *     modulnya), pemegang grant unit lain 403; Superadmin tanpa CSRF/Origin, must_change_password, role nonaktif, atau tanpa
 *     identity.roles.manage 403;
 *   - operator tidak bisa menambah pilihan lewat jalur mana pun (`/personel/opsi/*`, formulir, `/opsi-dropdown/`);
 *   - rute opsi per modul butuh hak baca modulnya; Superadmin 403; `capabilities` pengadaan tanpa hak → daftar kosong;
 *   - ganti nama berantai terisolasi: hanya kolom/set yang dipetakan, nama bermuatan SQL tersimpan harfiah, respons dan audit
 *     hanya {set, code, jumlah}; kode/set aneh → 404.
 */
const M = '/api/v1/admin/master'
const PER = '/api/v1/subbagsumda/personel'
const D = '/api/v1/subbagsumda/diklat'
const ENAM = ['sumda-jenis-diklat', 'sumda-kategori-kompetensi', 'sumda-kategori-aset', 'sumda-kondisi-aset', 'sumda-jenis-paket', 'sumda-jenis-kendaraan']
const OPSI = [
  ['/api/v1/subbagsumda/diklat/opsi', 'subbagsumda.personel.read'],
  ['/api/v1/subbagsumda/kompetensi/opsi', 'subbagsumda.personel.read'],
  ['/api/v1/subbagsumda/aset/opsi', 'subbagsumda.inventaris.read'],
  ['/api/v1/subbagsumda/kendaraan/opsi', 'subbagsumda.kendaraan.read'],
]

export async function verifyR5H57SumdaMasterDataTahap2({ env }) {
  const penuh = ['subbagsumda.personel.read', 'subbagsumda.personel.create', 'subbagsumda.personel.update', 'subbagsumda.diklat.manage',
    'subbagsumda.inventaris.read', 'subbagsumda.aset.manage', 'subbagsumda.pengadaan.read', 'subbagsumda.pengadaan.manage',
    'subbagsumda.kendaraan.read', 'subbagsumda.kendaraan.manage']
  await env.createRole('br_r5h57_penuh', 'br_r5h57_penuh'); await env.grantPermissions('br_r5h57_penuh', penuh)
  // Akun tanpa satu pun hak baca modul tahap 2 (hanya hak tulis diklat) → rute opsi 403, capabilities pengadaan tanpa daftar.
  await env.createRole('br_r5h57_sempit', 'br_r5h57_sempit'); await env.grantPermissions('br_r5h57_sempit', ['subbagsumda.diklat.manage'])
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  for (const [name, role, unit] of [['penuh_r5h57', 'br_r5h57_penuh', 'subbagsumda'], ['sempit_r5h57', 'br_r5h57_sempit', 'subbagsumda'],
    ['luar_r5h57', 'br_r5h57_penuh', 'subbagren']]) {
    const u = await env.createUser(name)
    await env.attachUnit(u.id, unit)
    await env.grant(u.id, role, unit, 'unit', { reason: 'Isolated R5H57 grant only' })
  }
  const anon = await env.newBrowser()
  const [op, sempit, luar] = await Promise.all(['penuh_r5h57', 'sempit_r5h57', 'luar_r5h57'].map((u) => env.newSession(u)))
  const sa = await env.loginSuperadmin()
  const saId = env.users.get('sa_r2d5').id
  const json = (r) => JSON.parse(r.text)
  const tulis = (s, set, code, name, mutation = true, options = {}) => s.call('POST', `${M}/${set}`, { code, name }, mutation, options)
  const jumlah = async (q, p = []) => Number((await env.pool.query(q, p)).rows[0].n)

  // ---- 1. Guard enam set ----
  for (const set of ENAM) {
    status(await anon.call('GET', `${M}/${set}`), 401, `anonim baca ${set}`)
    status(await tulis(anon, set, 'R57A', 'Nama Uji'), 401, `anonim tulis ${set}`)
    for (const [s, label] of [[op, 'operator penuh'], [sempit, 'operator sempit'], [luar, 'grant unit lain']]) {
      status(await s.call('GET', `${M}/${set}`), 403, `${label} baca ${set}`)
      status(await tulis(s, set, 'R57A', 'Nama Uji'), 403, `${label} tulis ${set}`)
      status(await s.call('PATCH', `${M}/${set}/R57A`, { code: 'R57A', name: 'Nama Uji' }, true), 403, `${label} ubah ${set}`)
      status(await s.call('DELETE', `${M}/${set}/R57A`, undefined, true), 403, `${label} hapus ${set}`)
    }
    status(await sa.call('GET', `${M}/${set}`), 200, `Superadmin baca ${set}`)
  }
  status(await tulis(sa, 'sumda-jenis-paket', 'R57CSRF', 'Paket Uji', false), 403, 'Superadmin tulis tanpa CSRF')
  status(await tulis(sa, 'sumda-jenis-paket', 'R57ORIG', 'Paket Uji', true, { origin: 'https://evil.example' }), 403, 'Superadmin tulis dengan Origin asing')
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [saId])
  try { status(await tulis(sa, 'sumda-jenis-paket', 'R57MCP', 'Paket Uji'), 403, 'Superadmin must_change_password') } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [saId])
  }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='superadmin'")
  try { status(await tulis(sa, 'sumda-jenis-paket', 'R57ROLE', 'Paket Uji'), 403, 'role superadmin nonaktif') } finally {
    await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='superadmin'")
  }
  await env.pool.query("DELETE FROM sdl_role_permissions WHERE role_key='superadmin' AND permission_key='identity.roles.manage'")
  try { status(await tulis(sa, 'sumda-jenis-paket', 'R57PERM', 'Paket Uji'), 403, 'tanpa identity.roles.manage') } finally {
    await env.pool.query("INSERT INTO sdl_role_permissions(role_key,permission_key) VALUES('superadmin','identity.roles.manage') ON CONFLICT DO NOTHING")
  }
  equal(await jumlah("SELECT count(*) AS n FROM sdl_opsi_dropdown WHERE code LIKE 'R57%'"), 0, 'tidak ada pilihan tertulis oleh permintaan yang ditolak')

  // ---- 2. Operator tidak bisa menambah pilihan lewat jalur lain ----
  for (const s of ['jenis-diklat', 'sumda-jenis-diklat', 'kondisi-aset', 'jenisKendaraan', 'jenis-paket']) {
    status(await op.call('POST', `${PER}/opsi/${s}`, { name: 'Pilihan Operator' }, true), 400, `operator POST /personel/opsi/${s}`)
  }
  const diklat = (extra = {}) => ({ nama: 'Diklat R5H57', jenis: 'Pelatihan', penyelenggara: 'Pusdik', lokasi: 'Jakarta', nomorSurat: 'SPRIN/57',
    tanggalMulai: '2026-01-05', tanggalSelesai: '', catatan: '', ...extra })
  const liar = await op.call('POST', D, diklat({ jenis: 'Pilihan Operator' }), true)
  status(liar, 400, 'formulir diklat dengan jenis di luar daftar'); contains(liar, 'pilihan_tidak_dikenal', 'kode galat pilihan')
  equal(await jumlah("SELECT count(*) AS n FROM sdl_opsi_dropdown WHERE name='Pilihan Operator'"), 0, 'jalur operator tidak menulis pilihan')
  for (const [s, label] of [[op, 'operator Sumda'], [luar, 'grant unit lain']]) {
    const od = await s.call('GET', '/api/v1/subbagsumda/opsi-dropdown/')
    equal(od.status === 200 && ENAM.every((k) => !(k in json(od))), true, `${label}: opsi-dropdown tanpa enam daftar`)
  }

  // ---- 3. Rute opsi per modul ----
  for (const [path] of OPSI) {
    status(await anon.call('GET', path), 401, `anonim ${path}`)
    status(await sempit.call('GET', path), 403, `tanpa hak baca ${path}`)
    status(await luar.call('GET', path), 403, `grant unit lain ${path}`)
    status(await sa.call('GET', path), 403, `Superadmin ${path}`)
    status(await op.call('GET', path), 200, `operator ${path}`)
  }
  // Review: must_change_password memblokir rute opsi; filter berbentuk larik/terlalu panjang → 400, bukan 500/lolos.
  const opId = env.users.get('penuh_r5h57').id
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [opId])
  try { for (const [path] of OPSI) status(await op.call('GET', path), 403, `must_change_password ${path}`) } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [opId])
  }
  for (const q of ['/api/v1/subbagsumda/diklat?jenis=Pelatihan&jenis=Kursus', '/api/v1/subbagsumda/aset?kondisi=Baik&kondisi=Baik', '/api/v1/subbagsumda/kompetensi?kategori=Kursus&kategori=Lisensi',
    '/api/v1/subbagsumda/pengadaan?jenis=Barang&jenis=Jasa', `/api/v1/subbagsumda/diklat?jenis=${'J'.repeat(121)}`]) {
    status(await op.call('GET', q), 400, `filter tidak sah ${q.slice(0, 60)}`)
  }
  const capSempit = json(await sempit.call('GET', '/api/v1/subbagsumda/pengadaan/capabilities'))
  equal(capSempit.canRead === false && Array.isArray(capSempit.opsi.jenis) && capSempit.opsi.jenis.length === 0, true, 'capabilities pengadaan tanpa hak → daftar kosong')
  const capOp = json(await op.call('GET', '/api/v1/subbagsumda/pengadaan/capabilities'))
  equal(capOp.opsi.jenis.join() === 'Barang,Jasa', true, 'capabilities pengadaan operator → daftar dari DB')
  const asetOpsi = json(await op.call('GET', '/api/v1/subbagsumda/aset/opsi'))
  equal(asetOpsi.kondisi.join() === 'Baik,Perlu Pemeriksaan,Rusak Ringan,Rusak Berat' && asetOpsi.perKondisi.length === 4, true, 'aset/opsi dari isi awal 106')

  // ---- 4. Ganti nama berantai terisolasi ----
  status(await tulis(sa, 'sumda-jenis-diklat', 'R57JD', 'Jenis R57 Uji'), 201, 'Superadmin tambah Jenis Diklat')
  status(await tulis(sa, 'sumda-kategori-kompetensi', 'R57KK', 'Jenis R57 Uji'), 201, 'nama sama di set lain')
  status(await tulis(sa, 'sumda-jenis-diklat', 'R57JD2', 'jenis r57 uji'), 409, 'nama sama beda huruf → 409')
  const d1 = await op.call('POST', D, diklat({ nama: 'Jenis R57 Uji', jenis: 'jenis r57 uji' }), true)
  status(d1, 201, 'diklat dengan jenis huruf kecil')
  equal(json(d1).item.jenis, 'Jenis R57 Uji', 'jenis disimpan kanonik')
  const sebelum = (await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_diklat')).rows[0].n
  const jahat = "R57'); DELETE FROM sdl_sumda_diklat;--"
  const ganti = await sa.call('PATCH', `${M}/sumda-jenis-diklat/R57JD`, { code: 'R57JD', name: jahat }, true)
  status(ganti, 200, 'ganti nama bermuatan SQL')
  equal(Object.keys(json(ganti)).sort().join() === 'code,diperbarui,name' && json(ganti).diperbarui === 1, true, 'respons {code,name,diperbarui}')
  const row = (await env.pool.query('SELECT nama, jenis, version FROM sdl_sumda_diklat WHERE id=$1::uuid', [json(d1).item.id])).rows[0]
  equal(row.jenis === jahat && row.nama === 'Jenis R57 Uji' && row.version === json(d1).item.version + 1, true, 'hanya kolom jenis ikut diganti, versi +1, nama harfiah')
  equal((await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_diklat')).rows[0].n, sebelum, 'tidak ada baris terhapus')
  equal(await jumlah("SELECT count(*) AS n FROM sdl_opsi_dropdown WHERE set_key='sumda-kategori-kompetensi' AND name='Jenis R57 Uji'"), 1, 'set lain tidak ikut diganti')
  const au = (await env.pool.query("SELECT metadata FROM sdl_audit_events WHERE event_key='master_data.update' AND metadata->>'code'='R57JD'")).rows
  equal(au.length === 1 && Object.keys(au[0].metadata).sort().join() === 'code,jumlah,set' && au[0].metadata.jumlah === 1, true, 'audit {set,code,jumlah} tanpa nama')
  const hapus = await sa.call('DELETE', `${M}/sumda-jenis-diklat/R57JD`, undefined, true)
  status(hapus, 409, 'hapus pilihan yang dipakai'); contains(hapus, 'code_in_use', 'kode galat dipakai')

  // ---- 5. Kode/set aneh ----
  for (const code of ["X';--", '__proto__', 'constructor', 'hasOwnProperty', '../R57JD']) {
    status(await sa.call('PATCH', `${M}/sumda-jenis-diklat/${encodeURIComponent(code)}`, { code, name: 'Nama Uji' }, true), 404, `PATCH kode ${code}`)
    status(await sa.call('DELETE', `${M}/sumda-jenis-diklat/${encodeURIComponent(code)}`, undefined, true), 404, `DELETE kode ${code}`)
  }
  for (const set of ['__proto__', 'constructor', 'hasOwnProperty']) {
    status(await sa.call('GET', `${M}/${set}`), 404, `GET set ${set}`)
    status(await tulis(sa, set, 'R57X', 'Nama Uji'), 404, `POST set ${set}`)
  }
  status(await tulis(sa, 'sumda-jenis-diklat', 'R57PJ', 'J'.repeat(61)), 400, 'nama 61 karakter')
  status(await tulis(sa, 'sumda-jenis-kendaraan', 'R57JK', 'sedan dinas'), 201, 'Superadmin tambah Jenis Kendaraan')
  equal(await jumlah("SELECT count(*) AS n FROM sdl_opsi_dropdown WHERE set_key='sumda-jenis-kendaraan' AND code='R57JK' AND name='SEDAN DINAS'"), 1, 'Jenis Kendaraan huruf besar (K9)')
}
