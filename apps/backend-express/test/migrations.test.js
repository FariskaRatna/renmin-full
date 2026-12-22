import assert from 'node:assert/strict'
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'

import { MANIFEST, load, migrationsDir } from '../src/migrations/index.js'
import { migrationSafetyIssue } from '../src/migrations/safety.js'

test('folder migrasi bawaan menunjuk db/migrations dan ada', () => {
  const dir = migrationsDir({})
  assert.equal(dir, resolve(import.meta.dirname, '../../../db/migrations'))
  assert.ok(existsSync(dir), `folder tidak ada: ${dir}`)
})

test('isi folder = MANIFEST, berurutan, tidak kosong, dan semuanya aman', async () => {
  const items = await load(migrationsDir())
  assert.equal(items.length, MANIFEST.length)
  items.forEach((m, i) => {
    assert.equal(m.name, MANIFEST[i], `migrasi ${i + 1}`)
    assert.match(m.checksum, /^[0-9a-f]{64}$/)
    assert.notEqual(m.statement.trim(), '', `${m.name} kosong`)
    assert.equal(migrationSafetyIssue(m.name, m.statement), '', `SQL tidak aman di ${m.name}`)
  })
})

test('migrasi tambahan yang sudah ditinjau diterima', () => {
  const cases = [
    [
      'sql/003_role_editor.sql',
      'ALTER TABLE sdl_roles\n  ADD COLUMN description VARCHAR(500),\n  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;',
    ],
    [
      'sql/004_users_access.sql',
      'ALTER TABLE sdl_users\n  ADD COLUMN version BIGINT NOT NULL DEFAULT 1,\n  ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT FALSE;',
    ],
    [
      'sql/009_self_profile.sql',
      "ALTER TABLE sdl_users ADD COLUMN profile_phone VARCHAR(40) NOT NULL DEFAULT '', ADD COLUMN avatar_jpeg BYTEA;",
    ],
    [
      'sql/013_disposition_hierarchy.sql',
      'ALTER TABLE sdl_urmin_disposition_tasks ADD COLUMN parent_task_id UUID, ADD COLUMN depth SMALLINT NOT NULL DEFAULT 0;',
    ],
  ]
  for (const [name, sql] of cases) assert.equal(migrationSafetyIssue(name, sql), '', name)
})

test('pernyataan merusak ditolak', () => {
  for (const sql of [
    'DROP TABLE sdl_users;',
    'TRUNCATE TABLE sdl_users;',
    'DELETE FROM sdl_users;',
    'ALTER TABLE sdl_roles DROP COLUMN display_name;',
    'ALTER TABLE sdl_roles ALTER COLUMN display_name TYPE TEXT;',
    'ALTER TABLE sdl_sessions ADD COLUMN note TEXT;',
    'ALTER TABLE sdl_roles ADD COLUMN note TEXT, DROP COLUMN display_name;',
  ])
    assert.notEqual(migrationSafetyIssue('sql/003_role_editor.sql', sql), '', sql)
})

test('ALTER sdl_users yang merusak ditolak', () => {
  for (const sql of [
    'ALTER TABLE sdl_users DROP COLUMN email;',
    'ALTER TABLE sdl_users ALTER COLUMN email TYPE TEXT;',
    'ALTER TABLE sdl_users ADD COLUMN temp TEXT, DROP COLUMN password_hash;',
  ])
    assert.notEqual(migrationSafetyIssue('sql/004_users_access.sql', sql), '', sql)
})

test('hanya pencabutan izin Superadmin yang ditinjau yang diizinkan', () => {
  const file = 'sql/006_superadmin_limited.sql'
  const allowed =
    "DELETE FROM sdl_role_permissions WHERE role_key = 'superadmin' AND permission_key NOT IN ('identity.users.manage', 'identity.roles.manage');"
  assert.equal(migrationSafetyIssue(file, allowed), '')
  for (const sql of [
    "DELETE FROM sdl_users WHERE id='some-user';",
    "DELETE FROM sdl_role_permissions WHERE role_key='operator';",
    "DELETE FROM sdl_role_permissions WHERE role_key = 'superadmin';",
    "UPDATE sdl_role_permissions SET role_key='superadmin';",
  ])
    assert.notEqual(migrationSafetyIssue(file, sql), '', sql)
  assert.notEqual(migrationSafetyIssue('sql/007_unknown.sql', allowed), '')
})

test('batas ukuran lampiran yang ditinjau bersifat ketat', () => {
  const name = 'sql/027_urmin_attachment_10mb.sql'
  const allowed =
    'ALTER TABLE sdl_urmin_incoming_attachments DROP CONSTRAINT sdl_urmin_incoming_attachments_size_bytes_check, ADD CONSTRAINT sdl_urmin_incoming_attachments_size_bytes_check CHECK (size_bytes BETWEEN 1 AND 10485760);'
  assert.equal(migrationSafetyIssue(name, allowed), '')
  for (const sql of [
    'ALTER TABLE sdl_urmin_incoming_attachments DROP COLUMN body;',
    'ALTER TABLE sdl_urmin_incoming_attachments DROP CONSTRAINT sdl_urmin_incoming_attachments_size_bytes_check;',
    'ALTER TABLE sdl_urmin_incoming_attachments DROP CONSTRAINT sdl_urmin_incoming_attachments_size_bytes_check, ADD CONSTRAINT sdl_urmin_incoming_attachments_size_bytes_check CHECK (size_bytes BETWEEN 1 AND 1048576000);',
  ])
    assert.notEqual(migrationSafetyIssue(name, sql), '', sql)
  assert.notEqual(migrationSafetyIssue('sql/099_unreviewed.sql', allowed), '')
})

test('R6C 074: hanya pernyataan object storage yang ditinjau yang diterima', () => {
  const name = 'sql/074_object_storage.sql'
  const ok =
    'ALTER TABLE sdl_unit_work_files ADD COLUMN storage_key TEXT, ALTER COLUMN file_data DROP NOT NULL,\n' +
    '  ADD CONSTRAINT sdl_unit_work_files_payload_check CHECK ((file_data IS NULL) <> (storage_key IS NULL));\n' +
    'CREATE UNIQUE INDEX sdl_unit_work_files_storage_key_uq ON sdl_unit_work_files(storage_key) WHERE storage_key IS NOT NULL;'
  assert.equal(migrationSafetyIssue(name, ok), '')
  for (const sql of [
    'ALTER TABLE sdl_unit_work_files ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL, ADD CONSTRAINT sdl_unit_work_files_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));',
    // DROP NOT NULL pada kolom lain.
    'ALTER TABLE sdl_unit_work_files ADD COLUMN storage_key TEXT, ALTER COLUMN filename DROP NOT NULL, ADD CONSTRAINT sdl_unit_work_files_payload_check CHECK ((file_data IS NULL) <> (storage_key IS NULL));',
    'ALTER TABLE sdl_users ADD COLUMN storage_key TEXT, ALTER COLUMN avatar_jpeg DROP NOT NULL, ADD CONSTRAINT sdl_users_payload_check CHECK ((avatar_jpeg IS NULL) <> (storage_key IS NULL));',
    'ALTER TABLE sdl_unit_work_files ADD COLUMN storage_key TEXT, ALTER COLUMN file_data DROP NOT NULL;',
    'ALTER TABLE sdl_unit_work_files ADD COLUMN storage_key TEXT, ALTER COLUMN file_data DROP NOT NULL, ADD CONSTRAINT sdl_unit_work_files_payload_check CHECK (TRUE);',
    'ALTER TABLE sdl_unit_work_files ALTER COLUMN file_data TYPE TEXT;',
    // Penghapusan data tetap dilarang di berkas ini.
    'UPDATE sdl_unit_work_files SET file_data = NULL;',
    'ALTER TABLE sdl_unit_work_files DROP COLUMN file_data;',
  ])
    assert.notEqual(migrationSafetyIssue(name, sql), '', sql)
  // Pernyataan yang sama di berkas lain ditolak (nama berbeda dari 075_sumda_personel_notulen.sql).
  assert.notEqual(migrationSafetyIssue('sql/075_lain.sql', ok), '')
})

test('R5H33 075: hanya konversi status personel yang ditinjau yang diterima', () => {
  const name = 'sql/075_sumda_personel_notulen.sql'
  const [lebar, ubah, sahkan] = [
    'ALTER TABLE sdl_sumda_personel DROP CONSTRAINT sdl_sumda_personel_status_check, ALTER COLUMN status TYPE VARCHAR(12),\n' +
      "  ADD CONSTRAINT sdl_sumda_personel_status_check CHECK (status IN ('Aktif','Tidak aktif')) NOT VALID;",
    "UPDATE sdl_sumda_personel SET status = CASE WHEN status = 'MPP' THEN 'Aktif' ELSE 'Tidak aktif' END,\n" +
      "  version = version + 1, updated_at = now() WHERE status IN ('MPP','Pensiun','Nonaktif');",
    'ALTER TABLE sdl_sumda_personel VALIDATE CONSTRAINT sdl_sumda_personel_status_check;',
  ]
  const kolom =
    "ALTER TABLE sdl_sumda_personel ADD COLUMN tanggal_lahir DATE CHECK (tanggal_lahir BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),\n" +
    "  ADD COLUMN agama VARCHAR(12) NOT NULL DEFAULT '' CHECK (agama ~ '^(|Islam|Kristen)$');"
  assert.equal(migrationSafetyIssue(name, [kolom, lebar, ubah, sahkan].join('\n')), '')
  for (const sql of [
    "UPDATE sdl_sumda_personel SET status = 'Aktif';", // tanpa WHERE
    "UPDATE sdl_sumda_personel SET status = CASE WHEN status = 'MPP' THEN 'Aktif' ELSE 'Tidak aktif' END, catatan = '', version = version + 1, updated_at = now() WHERE status IN ('MPP','Pensiun','Nonaktif');",
    "UPDATE sdl_sumda_personel SET status = CASE WHEN status = 'MPP' THEN 'Tidak aktif' ELSE 'Aktif' END, version = version + 1, updated_at = now() WHERE status IN ('MPP','Pensiun','Nonaktif');",
    "ALTER TABLE sdl_sumda_personel DROP CONSTRAINT sdl_sumda_personel_status_check, ALTER COLUMN status TYPE VARCHAR(12), ADD CONSTRAINT sdl_sumda_personel_status_check CHECK (status IN ('Aktif','MPP','Tidak aktif')) NOT VALID;",
    "ALTER TABLE sdl_sumda_personel DROP CONSTRAINT sdl_sumda_personel_status_check, ALTER COLUMN status TYPE VARCHAR(12), ADD CONSTRAINT sdl_sumda_personel_status_check CHECK (status IN ('Aktif','Tidak aktif'));", // tanpa NOT VALID
    'ALTER TABLE sdl_sumda_personel ALTER COLUMN status TYPE TEXT;',
    'DELETE FROM sdl_sumda_personel;',
    'ALTER TABLE sdl_sumda_personel DROP COLUMN catatan;',
    'ALTER TABLE sdl_sumda_personel RENAME COLUMN unit_kerja TO bagian;',
    'ALTER TABLE sdl_users ADD COLUMN catatan TEXT;',
    // T5: CHECK ... IN ('a','b') di ADD COLUMN terpecah di koma dan ditolak — 075 memakai regex.
    "ALTER TABLE sdl_sumda_personel ADD COLUMN x VARCHAR(5) CHECK (x IN ('a','b'));",
  ])
    assert.notEqual(migrationSafetyIssue(name, sql), '', sql)
  // Pernyataan yang sama di berkas lain ditolak.
  assert.notEqual(migrationSafetyIssue('sql/076_lain.sql', ubah), '')
})

test('R5H33 075: berkas memuat ketiga pernyataan tinjau, berurutan', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal, R5H33_STATUS_STATEMENTS } = await import('../src/migrations/safety.js')
  const stmts = pernyataanTernormal(await readFile(join(migrationsDir({}), '075_sumda_personel_notulen.sql'), 'utf8'))
  const idx = R5H33_STATUS_STATEMENTS.map((s) => stmts.indexOf(s))
  assert.ok(
    idx.every((i) => i >= 0),
    `pernyataan tinjau hilang: ${idx}`,
  )
  assert.ok(idx[0] < idx[1] && idx[1] < idx[2], `urutan salah: ${idx}`)
  // Indeks pensiun baru tidak lagi memuat MPP.
  assert.ok(
    stmts.some((s) => s.startsWith('CREATE INDEX SDL_SUMDA_PERSONEL_PENSIUN_IDX') && s.endsWith("STATUS = 'AKTIF'")),
  )
  assert.ok(!stmts.some((s) => s.startsWith('CREATE INDEX') && s.includes("'MPP'")))
})

test('R5H36 076: hanya CREATE TABLE/INDEX pengadaan dan seed permission, dengan payload_check', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const stmts = pernyataanTernormal(await readFile(join(migrationsDir({}), '076_sumda_pengadaan.sql'), 'utf8'))
  const boleh =
    /^(CREATE TABLE SDL_SUMDA_PENGADAAN|CREATE (UNIQUE )?INDEX SDL_SUMDA_PENGADAAN|INSERT INTO SDL_PERMISSIONS|INSERT INTO SDL_ROLE_PERMISSIONS)/
  for (const s of stmts) assert.match(s, boleh)
  assert.ok(stmts.some((s) => s.includes('SDL_SUMDA_PENGADAAN_DOKUMEN_PAYLOAD_CHECK')))
  assert.ok(stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_SUMDA_PENGADAAN_DOKUMEN_STORAGE_KEY_UQ')))
  // T5: klausa ON UPDATE di FK ikut tertangkap penjaga "UPDATE ".
  assert.notEqual(
    migrationSafetyIssue(
      'sql/076_sumda_pengadaan.sql',
      'CREATE TABLE sdl_sumda_pengadaan_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    ),
    '',
  )
})

test('R5H34 077: hanya CREATE TABLE/INDEX animo dan DSP, FK hanya ke sdl_users', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const stmts = pernyataanTernormal(await readFile(join(migrationsDir({}), '077_sumda_animo_ukp.sql'), 'utf8'))
  assert.equal(stmts.length, 3)
  for (const s of stmts)
    assert.match(s, /^(CREATE TABLE SDL_SUMDA_(ANIMO|DSP) |CREATE UNIQUE INDEX SDL_SUMDA_ANIMO_NRP_IDX )/)
  // Tidak menyebut tabel lain selain miliknya dan REFERENCES sdl_users (tanpa FK ke master personel, K1).
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g))
      assert.match(t, /^SDL_(SUMDA_ANIMO|SUMDA_DSP|USERS|SUMDA_ANIMO_NRP_IDX)$/, t)
  assert.ok(
    stmts.some((s) => s.includes('CARDINALITY(RIWAYAT_DIKUM) <= 16')),
    'K45: riwayat <= 16',
  )
  // T6: klausa ON UPDATE di FK dan ALTER tabel lama ditolak penjaga untuk berkas 077.
  assert.notEqual(
    migrationSafetyIssue(
      'sql/077_sumda_animo_ukp.sql',
      'CREATE TABLE sdl_sumda_animo_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    ),
    '',
  )
  assert.notEqual(
    migrationSafetyIssue('sql/077_sumda_animo_ukp.sql', 'ALTER TABLE sdl_sumda_personel ADD COLUMN animo TEXT;'),
    '',
  )
})

test('R5H40 083: hanya CREATE TABLE/INDEX Satyalancana dan seed permission; Master tidak disentuh', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const stmts = pernyataanTernormal(await readFile(join(migrationsDir({}), '083_sumda_satyalancana.sql'), 'utf8'))
  const boleh =
    /^(CREATE TABLE SDL_SUMDA_SATYALANCANA|CREATE (UNIQUE )?INDEX SDL_SUMDA_SATYALANCANA|INSERT INTO SDL_PERMISSIONS|INSERT INTO SDL_ROLE_PERMISSIONS)/
  for (const s of stmts) assert.match(s, boleh)
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g)) {
      assert.match(t, /^SDL_(SUMDA_SATYALANCANA[A-Z_]*|SUMDA_PERSONEL|USERS|PERMISSIONS|ROLES|ROLE_PERMISSIONS)$/, t)
    }
  assert.ok(
    stmts.some(
      (s) =>
        s.startsWith('CREATE UNIQUE INDEX SDL_SUMDA_SATYALANCANA_AKTIF_UQ') && s.includes('WHERE DELETED_AT IS NULL'),
    ),
  )
  assert.notEqual(
    migrationSafetyIssue('sql/083_sumda_satyalancana.sql', 'ALTER TABLE sdl_sumda_personel ADD COLUMN sl_x TEXT;'),
    '',
  )
  assert.notEqual(
    migrationSafetyIssue(
      'sql/083_sumda_satyalancana.sql',
      'CREATE TABLE sdl_sumda_satyalancana_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    ),
    '',
  )
})

test('R5H39 081: hanya CREATE TABLE/INDEX KGB dan seed permission; Master dan Karier tidak disentuh', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const stmts = pernyataanTernormal(await readFile(join(migrationsDir({}), '081_sumda_kgb.sql'), 'utf8'))
  const boleh =
    /^(CREATE TABLE SDL_SUMDA_KGB|CREATE (UNIQUE )?INDEX SDL_SUMDA_KGB|INSERT INTO SDL_PERMISSIONS|INSERT INTO SDL_ROLE_PERMISSIONS)/
  for (const s of stmts) assert.match(s, boleh)
  // Tabel yang disebut: milik KGB + FK ke personel/users + tabel permission. Tidak ada tabel Karier.
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g)) {
      assert.match(t, /^SDL_(SUMDA_KGB[A-Z_]*|SUMDA_PERSONEL|USERS|PERMISSIONS|ROLES|ROLE_PERMISSIONS)$/, t)
    }
  assert.ok(stmts.some((s) => s.includes('SDL_SUMDA_KGB_GAJI_CHECK')))
  assert.ok(stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_SUMDA_KGB_AKTIF_UQ')))
  assert.notEqual(
    migrationSafetyIssue('sql/081_sumda_kgb.sql', 'ALTER TABLE sdl_sumda_personel ADD COLUMN kgb_x TEXT;'),
    '',
  )
  assert.notEqual(
    migrationSafetyIssue('sql/081_sumda_kgb.sql', 'ALTER TABLE sdl_sumda_karier ADD COLUMN kgb_x TEXT;'),
    '',
  )
  assert.notEqual(
    migrationSafetyIssue(
      'sql/081_sumda_kgb.sql',
      'CREATE TABLE sdl_sumda_kgb_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    ),
    '',
  )
})

test('R5H38 080: hanya CREATE TABLE/INDEX perkasatfung dan seed permission, tanpa menyentuh registry lama', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const stmts = pernyataanTernormal(await readFile(join(migrationsDir({}), '080_binfung_perkasatfung.sql'), 'utf8'))
  const boleh =
    /^(CREATE TABLE SDL_BINFUNG_PERKASATFUNG|CREATE (UNIQUE )?INDEX SDL_BINFUNG_PERKASATFUNG|INSERT INTO SDL_PERMISSIONS|INSERT INTO SDL_ROLE_PERMISSIONS)/
  for (const s of stmts) assert.match(s, boleh)
  assert.ok(stmts.some((s) => s.includes('SDL_BINFUNG_PERKASATFUNG_LAMPIRAN_VERSI_PAYLOAD_CHECK')))
  assert.ok(
    stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_BINFUNG_PERKASATFUNG_LAMPIRAN_VERSI_STORAGE_KEY_UQ')),
  )
  assert.ok(
    stmts.some((s) => s.includes('SDL_BINFUNG_PERKASATFUNG_SAH_NOMOR_CHECK')),
    'K6: sah wajib nomor+tahun',
  )
  // K2: registry SOP lama tidak disentuh.
  assert.ok(!stmts.some((s) => s.includes('SDL_BINFUNG_REGISTRY')))
  assert.notEqual(
    migrationSafetyIssue(
      'sql/080_binfung_perkasatfung.sql',
      'CREATE TABLE sdl_binfung_perkasatfung_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    ),
    '',
  )
  assert.notEqual(
    migrationSafetyIssue('sql/080_binfung_perkasatfung.sql', 'ALTER TABLE sdl_binfung_registry ADD COLUMN x TEXT;'),
    '',
  )
})

test('R5H38 082: hanya ADD COLUMN jenis/tipe dan pelebaran batas ukuran, tanpa menghapus apa pun', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/082_binfung_perkasatfung_jenis_lampiran.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  assert.equal(stmts.length, 3)
  for (const s of stmts) assert.match(s, /^ALTER TABLE SDL_BINFUNG_PERKASATFUNG_LAMPIRAN(_VERSI)? /)
  assert.ok(stmts.some((s) => s.includes("ADD COLUMN JENIS VARCHAR(20) NOT NULL DEFAULT 'UMUM'")))
  assert.ok(stmts.some((s) => s.includes("ADD COLUMN TIPE VARCHAR(8) NOT NULL DEFAULT 'PDF'")))
  // Penjaga: tabel lain, DROP CONSTRAINT lain, atau DROP COLUMN tetap ditolak untuk berkas ini.
  assert.notEqual(migrationSafetyIssue(nama, 'ALTER TABLE sdl_binfung_registry ADD COLUMN x TEXT;'), '')
  assert.notEqual(
    migrationSafetyIssue(
      nama,
      'ALTER TABLE sdl_binfung_perkasatfung_lampiran_versi DROP CONSTRAINT sdl_binfung_perkasatfung_lampiran_versi_payload_check;',
    ),
    '',
  )
  assert.notEqual(migrationSafetyIssue(nama, 'ALTER TABLE sdl_binfung_perkasatfung_lampiran DROP COLUMN jenis;'), '')
})

test('R5H41 084: hanya CREATE TABLE/INDEX dokumen hukum dan seed permission, tanpa CASCADE dan tanpa Perkasatfung', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/084_binfung_dokumen_hukum.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  const boleh =
    /^(CREATE TABLE SDL_BINFUNG_DOKUMEN_HUKUM|CREATE (UNIQUE )?INDEX SDL_BINFUNG_DOKUMEN_HUKUM|INSERT INTO SDL_PERMISSIONS|INSERT INTO SDL_ROLE_PERMISSIONS)/
  for (const s of stmts) assert.match(s, boleh)
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g)) {
      assert.match(t, /^SDL_(BINFUNG_DOKUMEN_HUKUM[A-Z_]*|USERS|PERMISSIONS|ROLES|ROLE_PERMISSIONS)$/, t)
    }
  assert.ok(stmts.some((s) => s.includes('SDL_BINFUNG_DOKUMEN_HUKUM_LAMPIRAN_VERSI_PAYLOAD_CHECK')))
  assert.ok(
    stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_BINFUNG_DOKUMEN_HUKUM_LAMPIRAN_VERSI_STORAGE_KEY_UQ')),
  )
  // K6: tidak ada hapus fisik, jadi tidak ada CASCADE sama sekali (riwayat juga RESTRICT, beda dari 080).
  assert.ok(!stmts.some((s) => s.includes('CASCADE')))
  assert.notEqual(
    migrationSafetyIssue(
      nama,
      'CREATE TABLE sdl_binfung_dokumen_hukum_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    ),
    '',
  )
  assert.notEqual(migrationSafetyIssue(nama, 'ALTER TABLE sdl_binfung_perkasatfung ADD COLUMN x TEXT;'), '')
})

test('R5H43 086: hanya CREATE TABLE/INDEX perpol dan seed permission, tanpa CASCADE dan tanpa Perkasatfung/Dokumen Hukum', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/086_binfung_perpol.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  const boleh =
    /^(CREATE TABLE SDL_BINFUNG_PERPOL|CREATE (UNIQUE )?INDEX SDL_BINFUNG_PERPOL|INSERT INTO SDL_PERMISSIONS|INSERT INTO SDL_ROLE_PERMISSIONS)/
  for (const s of stmts) assert.match(s, boleh)
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g)) {
      assert.match(t, /^SDL_(BINFUNG_PERPOL[A-Z_]*|USERS|PERMISSIONS|ROLES|ROLE_PERMISSIONS)$/, t)
    }
  assert.ok(stmts.some((s) => s.includes('SDL_BINFUNG_PERPOL_LAMPIRAN_VERSI_PAYLOAD_CHECK')))
  assert.ok(stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_BINFUNG_PERPOL_LAMPIRAN_VERSI_STORAGE_KEY_UQ')))
  // K6: tidak ada hapus fisik, jadi tidak ada CASCADE sama sekali (riwayat juga RESTRICT, beda dari 080).
  assert.ok(!stmts.some((s) => s.includes('CASCADE')))
  assert.notEqual(
    migrationSafetyIssue(
      nama,
      'CREATE TABLE sdl_binfung_perpol_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    ),
    '',
  )
  assert.notEqual(migrationSafetyIssue(nama, 'ALTER TABLE sdl_binfung_perkasatfung ADD COLUMN x TEXT;'), '')
  // P4: bentuk identik dengan 084 — hanya nama yang berbeda.
  const isi084 = await readFile(join(migrationsDir({}), '084_binfung_dokumen_hukum.sql'), 'utf8')
  const inti = (x) => pernyataanTernormal(x).map((st) => st.replaceAll('DOKUMEN_HUKUM', 'X').replaceAll('PERPOL', 'X'))
  assert.deepEqual(inti(isi).slice(0, -2), inti(isi084).slice(0, -2))
})

test('R5H44 087: hanya tabel rujukan Perkasatfung + pemecahan data lama, tanpa CASCADE, ALTER, atau permission', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/087_binfung_perkasatfung_rujukan.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  const boleh =
    /^(CREATE TABLE SDL_BINFUNG_PERKASATFUNG_RUJUKAN |CREATE (UNIQUE )?INDEX SDL_BINFUNG_PERKASATFUNG_RUJUKAN_|INSERT INTO SDL_BINFUNG_PERKASATFUNG_RUJUKAN\()/
  for (const s of stmts) assert.match(s, boleh)
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g)) {
      assert.match(
        t,
        /^SDL_(BINFUNG_PERKASATFUNG_RUJUKAN[A-Z_]*|BINFUNG_PERKASATFUNG|BINFUNG_PERPOL|BINFUNG_DOKUMEN_HUKUM|USERS)$/,
        t,
      )
    }
  assert.ok(!stmts.some((s) => s.includes('CASCADE')))
  assert.ok(!stmts.some((s) => s.includes('SDL_PERMISSIONS')))
  assert.ok(stmts.some((s) => s.includes('SDL_BINFUNG_PERKASATFUNG_RUJUKAN_BENTUK_CHECK')))
  assert.ok(
    stmts.some((s) => s.includes('SDL_BINFUNG_PERKASATFUNG_RUJUKAN_URUTAN_UQ UNIQUE (PERKASATFUNG_ID, URUTAN)')),
  )
  assert.ok(stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_BINFUNG_PERKASATFUNG_RUJUKAN_PERPOL_UQ')))
  assert.ok(stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_BINFUNG_PERKASATFUNG_RUJUKAN_DOKUMEN_HUKUM_UQ')))
  const ins = stmts.filter((s) => s.startsWith('INSERT INTO'))
  assert.equal(ins.length, 1)
  for (const k of ['REGEXP_SPLIT_TO_TABLE', 'WITH ORDINALITY', 'LEAST(S.N, 30)', 'STRING_AGG'])
    assert.ok(ins[0].includes(k), k)
  assert.notEqual(migrationSafetyIssue(nama, 'ALTER TABLE sdl_binfung_perkasatfung ADD COLUMN x TEXT;'), '')
  assert.notEqual(
    migrationSafetyIssue(
      nama,
      'CREATE TABLE sdl_binfung_perkasatfung_rujukan_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    ),
    '',
  )
})

test('R5H45 088: lima ALTER persis, indeks, permission dan grant Perkap/SOP, tanpa data diubah', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal, R5H45_STATEMENTS } = await import('../src/migrations/safety.js')
  const nama = 'sql/088_binfung_perkap_sop.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  assert.deepEqual(
    stmts.filter((s) => s.startsWith('ALTER TABLE')),
    R5H45_STATEMENTS,
  )
  const boleh =
    /^(ALTER TABLE SDL_BINFUNG_PERKASATFUNG(_RUJUKAN)? |CREATE (UNIQUE )?INDEX SDL_BINFUNG_PERKASATFUNG_(RUJUKAN_PERKAP|HIERARKI)_|INSERT INTO SDL_PERMISSIONS\(|INSERT INTO SDL_ROLE_PERMISSIONS\()/
  for (const s of stmts) assert.match(s, boleh)
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g)) {
      assert.match(
        t,
        /^SDL_(BINFUNG_PERKASATFUNG(_RUJUKAN)?(_[A-Z_]+(CHECK|UQ|IDX))?|PERMISSIONS|ROLES|ROLE_PERMISSIONS)$/,
        t,
      )
    }
  for (const k of ['CASCADE', 'UPDATE ', 'DELETE FROM', 'DROP COLUMN', 'DROP TABLE'])
    assert.ok(!stmts.some((s) => s.includes(k)), k)
  assert.ok(
    stmts.includes(
      "ALTER TABLE SDL_BINFUNG_PERKASATFUNG DROP CONSTRAINT SDL_BINFUNG_PERKASATFUNG_HIERARKI_CHECK, ADD CONSTRAINT SDL_BINFUNG_PERKASATFUNG_HIERARKI_CHECK CHECK (HIERARKI IN ('PERKADENSUS','PERKAP','SOP'))",
    ),
  )
  assert.ok(
    stmts.some((s) =>
      s.startsWith(
        'CREATE UNIQUE INDEX SDL_BINFUNG_PERKASATFUNG_RUJUKAN_PERKAP_UQ ON SDL_BINFUNG_PERKASATFUNG_RUJUKAN(PERKASATFUNG_ID, PERKAP_ID) WHERE PERKAP_ID IS NOT NULL',
      ),
    ),
  )
  const kunci = (s) => [...s.matchAll(/'(SUBBAGBINFUNG\.[A-Z_.]+)'/g)].map((m) => m[1].toLowerCase())
  const izin = stmts.find((s) => s.startsWith('INSERT INTO SDL_PERMISSIONS('))
  assert.deepEqual(
    kunci(izin).sort(),
    ['perkap.manage', 'perkap.read', 'perkap.sahkan', 'sop.manage', 'sop.read', 'sop.sahkan'].map(
      (k) => `subbagbinfung.${k}`,
    ),
  )
  assert.ok(izin.includes('ON CONFLICT (PERMISSION_KEY) DO NOTHING'))
  const grant = stmts.find((s) => s.startsWith('INSERT INTO SDL_ROLE_PERMISSIONS('))
  const pasangan = [...grant.matchAll(/\('(BR_[A-Z_]+)', '(SUBBAGBINFUNG\.[A-Z_.]+)'\)/g)]
    .map((m) => `${m[1]} ${m[2]}`.toLowerCase())
    .sort()
  const harap = []
  for (const menu of ['perkap', 'sop']) {
    for (const r of ['br_op_subbagbinfung', 'br_staf_subbagbinfung', 'br_kasubbagbinfung'])
      for (const h of ['read', 'manage']) harap.push(`${r} subbagbinfung.${menu}.${h}`)
    harap.push(`br_kasubbagbinfung subbagbinfung.${menu}.sahkan`, `br_kabagrenmin subbagbinfung.${menu}.read`)
  }
  assert.deepEqual(pasangan, harap.sort())
  // Uji mutasi: ALTER lain di nama 088 ditolak (tidak ada di REVIEWED_ALTERS).
  for (const x of [
    'ALTER TABLE sdl_binfung_perkasatfung DROP CONSTRAINT sdl_binfung_perkasatfung_sah_check;',
    'ALTER TABLE sdl_binfung_perkasatfung_rujukan DROP COLUMN perkap_id;',
    'ALTER TABLE sdl_binfung_registry ADD COLUMN x TEXT;',
    'ALTER TABLE sdl_binfung_perkasatfung_rujukan ADD COLUMN x TEXT;',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H46 089: hanya CREATE TABLE/INDEX kendaraan dan seed permission, tanpa CASCADE dan tanpa ALTER', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/089_sumda_kendaraan.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  const boleh =
    /^(CREATE TABLE SDL_SUMDA_KENDARAAN|CREATE (UNIQUE )?INDEX SDL_SUMDA_KENDARAAN|INSERT INTO SDL_PERMISSIONS|INSERT INTO SDL_ROLE_PERMISSIONS)/
  for (const s of stmts) assert.match(s, boleh)
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g)) {
      assert.match(t, /^SDL_(SUMDA_KENDARAAN[A-Z_]*|SUMDA_PERSONEL|USERS|PERMISSIONS|ROLES|ROLE_PERMISSIONS)$/, t)
    }
  // Kendaraan tidak pernah dihapus fisik: semua FK RESTRICT (T13), tidak ada ALTER tabel lama.
  assert.ok(!stmts.some((s) => s.includes('CASCADE')))
  assert.ok(!stmts.some((s) => s.startsWith('ALTER')))
  // Nama indeks satu skema: nama ganda membuat migrasi gagal di Postgres (pernah lolos sampai suite keamanan).
  const indeks = stmts.map((s) => s.match(/^CREATE (?:UNIQUE )?INDEX (\S+)/)?.[1]).filter(Boolean)
  assert.equal(new Set(indeks).size, indeks.length, `nama indeks ganda: ${indeks}`)
  assert.ok(stmts.some((s) => s.includes('SDL_SUMDA_KENDARAAN_LAMPIRAN_PAYLOAD_CHECK')))
  assert.ok(stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_SUMDA_KENDARAAN_LAMPIRAN_STORAGE_KEY_UQ')))
  assert.ok(stmts.some((s) => s.includes('SDL_SUMDA_KENDARAAN_PEMUTUS')))
  assert.ok(stmts.some((s) => s.includes('SDL_SUMDA_KENDARAAN_PEMEGANG_BA_CHECK')))
  assert.notEqual(
    migrationSafetyIssue(
      nama,
      'CREATE TABLE sdl_sumda_kendaraan_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    ),
    '',
  )
  assert.notEqual(migrationSafetyIssue(nama, 'ALTER TABLE sdl_sumda_aset ADD COLUMN x TEXT;'), '')
})

test('R5H47 090: hanya CREATE TABLE/INDEX SPIP dan seed permission, tanpa CASCADE, tanpa ALTER, registry RB tidak disentuh', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/090_binfung_spip.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  const boleh =
    /^(CREATE TABLE SDL_BINFUNG_SPIP_|CREATE (UNIQUE )?INDEX SDL_BINFUNG_SPIP_|INSERT INTO SDL_PERMISSIONS\(|INSERT INTO SDL_ROLE_PERMISSIONS\()/
  for (const s of stmts) assert.match(s, boleh)
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g)) {
      assert.match(t, /^SDL_(BINFUNG_SPIP_[A-Z_]+|USERS|PERMISSIONS|ROLES|ROLE_PERMISSIONS)$/, t)
    }
  assert.equal(stmts.filter((s) => s.startsWith('CREATE TABLE')).length, 7)
  for (const k of ['CASCADE', 'UPDATE ', 'DELETE FROM', 'DROP ', 'ALTER ', 'SDL_BINFUNG_REGISTRY'])
    assert.ok(!stmts.some((s) => s.includes(k)), k)
  assert.ok(stmts.some((s) => s.includes('SDL_BINFUNG_SPIP_BERKAS_VERSI_PAYLOAD_CHECK')))
  assert.ok(stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_BINFUNG_SPIP_BERKAS_VERSI_STORAGE_KEY_UQ')))
  const kunci = (s) => [...s.matchAll(/'(SUBBAGBINFUNG\.[A-Z_.]+)'/g)].map((m) => m[1].toLowerCase())
  const izin = stmts.find((s) => s.startsWith('INSERT INTO SDL_PERMISSIONS('))
  assert.deepEqual(kunci(izin).sort(), [
    'subbagbinfung.spip.manage',
    'subbagbinfung.spip.master',
    'subbagbinfung.spip.read',
  ])
  assert.ok(izin.includes('ON CONFLICT (PERMISSION_KEY) DO NOTHING'))
  const grant = stmts.find((s) => s.startsWith('INSERT INTO SDL_ROLE_PERMISSIONS('))
  const pasangan = [...grant.matchAll(/\('(BR_[A-Z_]+)', '(SUBBAGBINFUNG\.[A-Z_.]+)'\)/g)]
    .map((m) => `${m[1]} ${m[2]}`.toLowerCase())
    .sort()
  const harap = []
  for (const r of ['br_op_subbagbinfung', 'br_staf_subbagbinfung', 'br_kasubbagbinfung'])
    for (const h of ['read', 'manage']) harap.push(`${r} subbagbinfung.spip.${h}`)
  harap.push('br_kasubbagbinfung subbagbinfung.spip.master', 'br_kabagrenmin subbagbinfung.spip.read')
  assert.deepEqual(pasangan, harap.sort())
  // Uji mutasi: ALTER, FK ON-UPDATE CASCADE, dan DROP di nama 090 ditolak penjaga.
  for (const x of [
    'ALTER TABLE sdl_binfung_registry ADD COLUMN x TEXT;',
    'CREATE TABLE sdl_binfung_spip_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    'ALTER TABLE sdl_binfung_spip_kegiatan DROP COLUMN nama;',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H47: seed-bagrenmin membawa grant SPIP yang sama dengan 090', async () => {
  const { ROLES } = await import('../src/cli/seed-bagrenmin.js')
  const spip = (k) =>
    ROLES.find((r) => r.key === k)
      .permissions.filter((p) => p.startsWith('subbagbinfung.spip.'))
      .sort()
  assert.deepEqual(spip('br_op_subbagbinfung'), ['subbagbinfung.spip.manage', 'subbagbinfung.spip.read'])
  assert.deepEqual(spip('br_staf_subbagbinfung'), ['subbagbinfung.spip.manage', 'subbagbinfung.spip.read'])
  assert.deepEqual(spip('br_kasubbagbinfung'), [
    'subbagbinfung.spip.manage',
    'subbagbinfung.spip.master',
    'subbagbinfung.spip.read',
  ])
  assert.deepEqual(spip('br_kabagrenmin'), ['subbagbinfung.spip.read'])
})

test('R5H48 091: hanya CREATE TABLE/INDEX ABK dan seed permission, tanpa CASCADE, tanpa ALTER, registry ABK lama tidak disentuh', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/091_binfung_abk.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  const boleh =
    /^(CREATE TABLE SDL_BINFUNG_ABK_|CREATE (UNIQUE )?INDEX SDL_BINFUNG_ABK_|INSERT INTO SDL_PERMISSIONS\(|INSERT INTO SDL_ROLE_PERMISSIONS\()/
  for (const s of stmts) assert.match(s, boleh)
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g)) {
      assert.match(t, /^SDL_(BINFUNG_ABK_[A-Z_]+|USERS|PERMISSIONS|ROLES|ROLE_PERMISSIONS)$/, t)
    }
  assert.equal(stmts.filter((s) => s.startsWith('CREATE TABLE')).length, 2)
  for (const k of ['CASCADE', 'UPDATE ', 'DELETE FROM', 'DROP ', 'ALTER ', 'SDL_BINFUNG_REGISTRY'])
    assert.ok(!stmts.some((s) => s.includes(k)), k)
  assert.ok(stmts.some((s) => s.includes('SDL_BINFUNG_ABK_IMPOR_PAYLOAD_CHECK')))
  assert.ok(stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_BINFUNG_ABK_IMPOR_STORAGE_KEY_UQ')))
  assert.ok(stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_BINFUNG_ABK_IMPOR_SHA256_AKTIF_UQ')))
  const kunci = (s) => [...s.matchAll(/'(SUBBAGBINFUNG\.[A-Z_.]+)'/g)].map((m) => m[1].toLowerCase())
  const izin = stmts.find((s) => s.startsWith('INSERT INTO SDL_PERMISSIONS('))
  assert.deepEqual(kunci(izin).sort(), ['subbagbinfung.abk.impor', 'subbagbinfung.abk.read'])
  assert.ok(izin.includes('ON CONFLICT (PERMISSION_KEY) DO NOTHING'))
  const grant = stmts.find((s) => s.startsWith('INSERT INTO SDL_ROLE_PERMISSIONS('))
  const pasangan = [...grant.matchAll(/\('(BR_[A-Z_]+)', '(SUBBAGBINFUNG\.[A-Z_.]+)'\)/g)]
    .map((m) => `${m[1]} ${m[2]}`.toLowerCase())
    .sort()
  const harap = []
  for (const r of ['br_op_subbagbinfung', 'br_staf_subbagbinfung', 'br_kasubbagbinfung'])
    for (const h of ['read', 'impor']) harap.push(`${r} subbagbinfung.abk.${h}`)
  harap.push('br_kabagrenmin subbagbinfung.abk.read')
  assert.deepEqual(pasangan, harap.sort())
  for (const x of [
    'ALTER TABLE sdl_binfung_registry ADD COLUMN x TEXT;',
    'CREATE TABLE sdl_binfung_abk_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    'ALTER TABLE sdl_binfung_abk_impor DROP COLUMN judul;',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H48: seed-bagrenmin membawa grant ABK yang sama dengan 091', async () => {
  const { ROLES } = await import('../src/cli/seed-bagrenmin.js')
  const abk = (k) =>
    ROLES.find((r) => r.key === k)
      .permissions.filter((p) => p.startsWith('subbagbinfung.abk.'))
      .sort()
  for (const r of ['br_op_subbagbinfung', 'br_staf_subbagbinfung', 'br_kasubbagbinfung'])
    assert.deepEqual(abk(r), ['subbagbinfung.abk.impor', 'subbagbinfung.abk.read'])
  assert.deepEqual(abk('br_kabagrenmin'), ['subbagbinfung.abk.read'])
})

test('R5H49 092: hanya CREATE TABLE/INDEX peta proses dan seed permission, tanpa CASCADE, tanpa ALTER', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/092_binfung_peta_proses.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  const boleh =
    /^(CREATE TABLE SDL_BINFUNG_PETA_PROSES|CREATE (UNIQUE )?INDEX SDL_BINFUNG_PETA_PROSES_|INSERT INTO SDL_PERMISSIONS\(|INSERT INTO SDL_ROLE_PERMISSIONS\()/
  for (const s of stmts) assert.match(s, boleh)
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g)) {
      assert.match(t, /^SDL_(BINFUNG_PETA_PROSES[A-Z_]*|USERS|PERMISSIONS|ROLES|ROLE_PERMISSIONS)$/, t)
    }
  assert.equal(stmts.filter((s) => s.startsWith('CREATE TABLE')).length, 3)
  for (const k of ['CASCADE', 'UPDATE ', 'DELETE FROM', 'DROP ', 'ALTER ', 'SDL_BINFUNG_REGISTRY'])
    assert.ok(!stmts.some((s) => s.includes(k)), k)
  assert.ok(stmts.some((s) => s.includes('SDL_BINFUNG_PETA_PROSES_VERSI_PAYLOAD_CHECK')))
  assert.ok(stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_BINFUNG_PETA_PROSES_VERSI_STORAGE_KEY_UQ')))
  const kunci = (s) => [...s.matchAll(/'(SUBBAGBINFUNG\.[A-Z_.]+)'/g)].map((m) => m[1].toLowerCase())
  const izin = stmts.find((s) => s.startsWith('INSERT INTO SDL_PERMISSIONS('))
  assert.deepEqual(kunci(izin).sort(), ['subbagbinfung.peta_proses.manage', 'subbagbinfung.peta_proses.read'])
  const grant = stmts.find((s) => s.startsWith('INSERT INTO SDL_ROLE_PERMISSIONS('))
  const pasangan = [...grant.matchAll(/\('(BR_[A-Z_]+)', '(SUBBAGBINFUNG\.[A-Z_.]+)'\)/g)]
    .map((m) => `${m[1]} ${m[2]}`.toLowerCase())
    .sort()
  const harap = []
  for (const r of ['br_op_subbagbinfung', 'br_staf_subbagbinfung', 'br_kasubbagbinfung'])
    for (const h of ['read', 'manage']) harap.push(`${r} subbagbinfung.peta_proses.${h}`)
  harap.push('br_kabagrenmin subbagbinfung.peta_proses.read')
  assert.deepEqual(pasangan, harap.sort())
  for (const x of [
    'ALTER TABLE sdl_binfung_registry ADD COLUMN x TEXT;',
    'CREATE TABLE sdl_binfung_peta_proses_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    'ALTER TABLE sdl_binfung_peta_proses DROP COLUMN judul;',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H49: seed-bagrenmin membawa grant peta proses yang sama dengan 092', async () => {
  const { ROLES } = await import('../src/cli/seed-bagrenmin.js')
  const pp = (k) =>
    ROLES.find((r) => r.key === k)
      .permissions.filter((p) => p.startsWith('subbagbinfung.peta_proses.'))
      .sort()
  for (const r of ['br_op_subbagbinfung', 'br_staf_subbagbinfung', 'br_kasubbagbinfung'])
    assert.deepEqual(pp(r), ['subbagbinfung.peta_proses.manage', 'subbagbinfung.peta_proses.read'])
  assert.deepEqual(pp('br_kabagrenmin'), ['subbagbinfung.peta_proses.read'])
})

test('runner menolak folder yang tidak sesuai MANIFEST', async () => {
  const src = migrationsDir()
  const base = await mkdtemp(join(tmpdir(), 'sdl-mig-'))
  try {
    const asing = join(base, 'asing')
    await cp(src, asing, { recursive: true })
    await writeFile(join(asing, '999_tidak_ditinjau.sql'), 'SELECT 1;')
    await assert.rejects(load(asing), /expected \d+ migration files/)
    const hilang = join(base, 'hilang')
    await cp(src, hilang, { recursive: true })
    await rm(join(hilang, MANIFEST[10].slice('sql/'.length)))
    await assert.rejects(load(hilang), /expected \d+ migration files/)
    // Urutan bergeser (nama diganti, jumlah tetap).
    const geser = join(base, 'geser')
    await cp(src, geser, { recursive: true })
    await rm(join(geser, MANIFEST[5].slice('sql/'.length)))
    await writeFile(join(geser, '000a_diselipkan.sql'), 'SELECT 1;')
    await assert.rejects(load(geser), /migration 1: expected/)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

test('R5H37 078: hanya pemisahan NRP/NIP yang ditinjau yang diterima', async () => {
  const { R5H37_NOMOR_SQL } = await import('../src/migrations/safety.js')
  const name = 'sql/078_sumda_personel_nrp_nip.sql'
  const ok = R5H37_NOMOR_SQL.map((s) => `${s};`)
  assert.equal(migrationSafetyIssue(name, ok.join('\n')), '')
  // Spasi/baris baru berbeda tetap diterima (penormal).
  assert.equal(migrationSafetyIssue(name, ok[1].replace(' WHERE', '\n  WHERE')), '')
  for (const sql of [
    'UPDATE sdl_sumda_personel SET nip = nrp, nrp = NULL;', // tanpa WHERE
    "UPDATE sdl_sumda_personel SET nip = nrp, nrp = NULL, version = version + 1, updated_at = now() WHERE jenis IS DISTINCT FROM 'PNS';",
    "UPDATE sdl_sumda_personel SET nrp = NULL, version = version + 1, updated_at = now() WHERE jenis = 'PNS';",
    "UPDATE sdl_sumda_personel SET nip = nrp, nrp = NULL, catatan = '', version = version + 1, updated_at = now() WHERE jenis = 'PNS';",
    'ALTER TABLE sdl_sumda_personel ADD COLUMN nip VARCHAR(64), ALTER COLUMN nama DROP NOT NULL;',
    'ALTER TABLE sdl_sumda_personel ADD CONSTRAINT sdl_sumda_personel_nomor_check CHECK (TRUE);',
    'ALTER TABLE sdl_sumda_personel ADD CONSTRAINT sdl_sumda_personel_nomor_check CHECK (nrp IS NOT NULL OR nip IS NOT NULL);',
    'ALTER TABLE sdl_sumda_personel DROP COLUMN nrp;',
    'ALTER TABLE sdl_sumda_personel RENAME COLUMN nrp TO nomor;',
    'ALTER TABLE sdl_sumda_personel ALTER COLUMN nip TYPE TEXT;',
    'DELETE FROM sdl_sumda_personel;',
  ])
    assert.notEqual(migrationSafetyIssue(name, sql), '', sql)
  // Pernyataan yang sama di berkas lain ditolak.
  for (const s of ok) assert.notEqual(migrationSafetyIssue('sql/079_lain.sql', s), '', s)
})

test('R5H37 078: berkas memuat ketiga pernyataan tinjau berurutan, audit sebelum UPDATE, indeks NIP', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal, R5H37_NOMOR_STATEMENTS } = await import('../src/migrations/safety.js')
  const stmts = pernyataanTernormal(await readFile(join(migrationsDir({}), '078_sumda_personel_nrp_nip.sql'), 'utf8'))
  const idx = R5H37_NOMOR_STATEMENTS.map((s) => stmts.indexOf(s))
  assert.ok(
    idx.every((i) => i >= 0),
    `pernyataan tinjau hilang: ${idx}`,
  )
  assert.ok(idx[0] < idx[1] && idx[1] < idx[2], `urutan salah: ${idx}`)
  const audit = stmts.findIndex((s) => s.startsWith('INSERT INTO SDL_AUDIT_EVENTS'))
  assert.ok(audit >= 0 && audit < idx[1], 'jejak audit harus dihitung sebelum UPDATE')
  assert.ok(
    stmts.some(
      (s) =>
        s.startsWith('CREATE UNIQUE INDEX SDL_SUMDA_PERSONEL_NIP_AKTIF_IDX') && s.endsWith('WHERE DELETED_AT IS NULL'),
    ),
  )
  // Selain tiga pernyataan tinjau: hanya audit dan indeks NIP.
  const lain = stmts.filter((_, i) => !idx.includes(i))
  for (const s of lain)
    assert.match(s, /^(INSERT INTO SDL_AUDIT_EVENTS|CREATE UNIQUE INDEX SDL_SUMDA_PERSONEL_NIP_AKTIF_IDX)/)
  assert.equal(stmts.length, 5)
})

test('R5H37 BALIK_078 merujuk constraint, indeks, dan ledger yang sama dengan 078', async () => {
  const { readFile } = await import('node:fs/promises')
  const { BALIK_078 } = await import('../src/migrations/balik-078.js')
  const sql = (await readFile(join(migrationsDir({}), '078_sumda_personel_nrp_nip.sql'), 'utf8')).toLowerCase()
  const balik = BALIK_078.join(';\n').toLowerCase()
  for (const nama of ['sdl_sumda_personel_nomor_check', 'sdl_sumda_personel_nip_aktif_idx']) {
    assert.ok(sql.includes(nama) && balik.includes(nama), nama)
  }
  assert.ok(MANIFEST.includes('sql/078_sumda_personel_nrp_nip.sql'))
  assert.ok(balik.includes("filename = 'sql/078_sumda_personel_nrp_nip.sql'"))
  // Urutan: constraint & indeks dilepas sebelum nomor dikembalikan; NOT NULL dipasang sesudahnya.
  const i = (t) => BALIK_078.findIndex((s) => s.includes(t))
  assert.ok(i('DROP CONSTRAINT') < i('UPDATE') && i('DROP INDEX') < i('UPDATE') && i('UPDATE') < i('SET NOT NULL'))
})

test('R5H42 085: satu ALTER personel berisi lima ADD COLUMN, selebihnya CREATE TABLE/INDEX berkas UKP', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/085_sumda_ukp_lanjutan.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  const alter = stmts.filter((s) => s.startsWith('ALTER TABLE'))
  assert.equal(alter.length, 1)
  assert.match(alter[0], /^ALTER TABLE SDL_SUMDA_PERSONEL ADD COLUMN /)
  const kolom = [...alter[0].matchAll(/ADD COLUMN ([A-Z_]+) /g)].map((m) => m[1])
  assert.deepEqual(kolom, [
    'DIKUM_STATUS',
    'DIKUM_AKREDITASI',
    'DIKJUR',
    'PERCEPATAN_DIKJUR_DIPAKAI',
    'PERCEPATAN_IJAZAH_DIPAKAI',
  ])
  for (const s of stmts.filter((x) => !x.startsWith('ALTER TABLE'))) {
    assert.match(s, /^CREATE (TABLE|(UNIQUE )?INDEX) SDL_SUMDA_UKP_BERKAS/)
    for (const t of s.match(/SDL_[A-Z_]+/g)) assert.match(t, /^SDL_(SUMDA_UKP_BERKAS[A-Z_]*|SUMDA_PERSONEL|USERS)$/, t)
  }
  // Tanpa permission baru (K5): seed dan golden tidak berubah.
  assert.ok(!stmts.some((s) => s.includes('SDL_PERMISSIONS')))
  assert.ok(stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_SUMDA_UKP_BERKAS_UQ')))
  // Penjaga: DROP COLUMN, ALTER tabel lain, dan FK ON-UPDATE tetap ditolak untuk berkas ini.
  assert.notEqual(migrationSafetyIssue(nama, 'ALTER TABLE sdl_sumda_personel DROP COLUMN dikjur;'), '')
  assert.notEqual(migrationSafetyIssue(nama, 'ALTER TABLE sdl_sumda_karier ADD COLUMN x TEXT;'), '')
  assert.notEqual(
    migrationSafetyIssue(nama, 'ALTER TABLE sdl_sumda_personel ADD COLUMN x TEXT, DROP CONSTRAINT y;'),
    '',
  )
  assert.notEqual(
    migrationSafetyIssue(
      nama,
      'CREATE TABLE sdl_sumda_ukp_berkas_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    ),
    '',
  )
})

test('R5H50 093: hanya CREATE TABLE/INDEX belanja rutin, tanpa permission baru, CASCADE hanya FK bulan', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/093_sumda_belanja_rutin.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  for (const s of stmts) assert.match(s, /^(CREATE TABLE SDL_SUMDA_RUTIN_|CREATE (UNIQUE )?INDEX SDL_SUMDA_RUTIN_)/)
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g)) {
      assert.match(t, /^SDL_(SUMDA_RUTIN_[A-Z_]*|USERS)$/, t)
    }
  assert.equal(stmts.filter((s) => s.startsWith('CREATE TABLE')).length, 2)
  for (const k of ['UPDATE ', 'DELETE FROM', 'DROP ', 'ALTER ', 'INSERT INTO', 'SDL_SUMDA_PENGADAAN'])
    assert.ok(!stmts.some((s) => s.includes(k)), k)
  assert.equal(stmts.join(' ').split('CASCADE').length - 1, 1)
  assert.ok(
    stmts
      .find((s) => s.startsWith('CREATE TABLE SDL_SUMDA_RUTIN_BULAN'))
      .includes('REFERENCES SDL_SUMDA_RUTIN_ITEM(ID) ON DELETE CASCADE'),
  )
  const item = stmts.find((s) => s.startsWith('CREATE TABLE SDL_SUMDA_RUTIN_ITEM '))
  for (const k of [
    'SDL_SUMDA_RUTIN_ITEM_PAYLOAD_CHECK',
    'SDL_SUMDA_RUTIN_ITEM_BERKAS_CHECK',
    'SDL_SUMDA_RUTIN_ITEM_URAIAN_UQ UNIQUE (TAHUN, URAIAN_NORM)',
    'GENERATED ALWAYS AS (LOWER(URAIAN)) STORED',
    "'PEMELIHARAAN','SEWA','ATK','KONSUMSI_TAHANAN','BAHAN'",
  ])
    assert.ok(item.includes(k), k)
  assert.ok(stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_SUMDA_RUTIN_ITEM_STORAGE_KEY_UQ')))
  for (const x of [
    'ALTER TABLE sdl_sumda_pengadaan ADD COLUMN jenis_belanja TEXT;',
    'CREATE TABLE sdl_sumda_rutin_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
    'ALTER TABLE sdl_sumda_rutin_item DROP COLUMN uraian;',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H51 094: tepat dua ALTER yang memperlebar CHECK REN dan penanggung jawab Paket Almatsus', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal, R5H51_STATEMENTS, R5H51_SQL } = await import('../src/migrations/safety.js')
  const nama = 'sql/094_sumda_pengadaan_opsional.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  assert.deepEqual(pernyataanTernormal(isi), R5H51_STATEMENTS)
  for (const x of R5H51_SQL)
    assert.match(x, /CHECK \((referensi_ren|penanggung_jawab) = '' OR length\(btrim\(\1\)\) BETWEEN 2 AND 200\)$/)
  for (const x of [
    'ALTER TABLE sdl_sumda_pengadaan DROP CONSTRAINT sdl_sumda_pengadaan_nama_check;',
    'ALTER TABLE sdl_sumda_pengadaan DROP COLUMN penyedia;',
    "UPDATE sdl_sumda_pengadaan SET penanggung_jawab = '';",
    'ALTER TABLE sdl_sumda_pengadaan DROP CONSTRAINT sdl_sumda_pengadaan_referensi_ren_check;',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
  assert.notEqual(migrationSafetyIssue('sql/093_sumda_belanja_rutin.sql', R5H51_SQL[0] + ';'), '')
})

test('R5H51 095: hanya CREATE TABLE/INDEX Persiapan, FK paket RESTRICT, tanpa CASCADE/ALTER/permission', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/095_sumda_pengadaan_persiapan.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  for (const s of stmts)
    assert.match(s, /^CREATE (TABLE|(UNIQUE )?INDEX) SDL_SUMDA_PENGADAAN_(SPH|PERSIAPAN|BERKAS|TAHAP_SELESAI)/)
  assert.equal(stmts.filter((s) => s.startsWith('CREATE TABLE')).length, 4)
  for (const k of ['UPDATE ', 'DELETE FROM', 'DROP ', 'ALTER ', 'INSERT INTO', 'CASCADE', 'SDL_PERMISSIONS'])
    assert.ok(!stmts.some((s) => s.includes(k)), k)
  for (const s of stmts.filter((x) => x.startsWith('CREATE TABLE')))
    assert.ok(s.includes('REFERENCES SDL_SUMDA_PENGADAAN(ID) ON DELETE RESTRICT'), s.slice(0, 60))
  const berkas = stmts.find((s) => s.startsWith('CREATE TABLE SDL_SUMDA_PENGADAAN_BERKAS '))
  for (const k of [
    "DECODE('53444C31', 'HEX')",
    'SDL_SUMDA_PENGADAAN_BERKAS_PAYLOAD_CHECK',
    "BUTIR IN ('SPH','SPEKTEK','HPS')",
  ])
    assert.ok(berkas.includes(k), k)
  assert.ok(stmts.some((s) => s.startsWith('CREATE UNIQUE INDEX SDL_SUMDA_PENGADAAN_BERKAS_STORAGE_KEY_UQ')))
  for (const x of ['ALTER TABLE sdl_sumda_pengadaan ADD COLUMN hps TEXT;', 'DELETE FROM sdl_sumda_pengadaan_berkas;'])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H51 096: tepat satu ALTER yang memperlebar CHECK butir berkas untuk Pemilihan', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal, R5H51C_STATEMENTS } = await import('../src/migrations/safety.js')
  const nama = 'sql/096_sumda_pengadaan_pemilihan.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  assert.deepEqual(pernyataanTernormal(isi), R5H51C_STATEMENTS)
  assert.ok(R5H51C_STATEMENTS[0].includes("CHECK (BUTIR IN ('SPH','SPEKTEK','HPS','KUALIF','TAWAR'))"))
  for (const x of [
    'ALTER TABLE sdl_sumda_pengadaan_berkas DROP CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check;',
    'ALTER TABLE sdl_sumda_pengadaan_berkas ALTER COLUMN butir TYPE TEXT;',
    "UPDATE sdl_sumda_pengadaan_berkas SET butir = 'tawar';",
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
  assert.notEqual(migrationSafetyIssue('sql/095_sumda_pengadaan_persiapan.sql', R5H51C_STATEMENTS[0] + ';'), '')
})

test('R5H51 097: hanya ADD COLUMN pada tabel berkas Pengadaan', async () => {
  const { readFile } = await import('node:fs/promises')
  const nama = 'sql/097_sumda_pengadaan_pemilihan_dokumen.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  assert.match(isi, /ADD COLUMN keterangan VARCHAR\(200\)/)
  assert.match(isi, /ADD COLUMN dihapus_by UUID REFERENCES sdl_users\(id\) ON DELETE RESTRICT/)
  for (const x of [
    'ALTER TABLE sdl_sumda_pengadaan_berkas DROP COLUMN body;',
    'ALTER TABLE sdl_sumda_pengadaan_berkas ADD COLUMN x INT, ALTER COLUMN butir TYPE TEXT;',
    'ALTER TABLE sdl_sumda_pengadaan_sph ADD COLUMN x INT;',
    'UPDATE sdl_sumda_pengadaan_berkas SET dihapus_at = now();',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H51 099: hanya satu ADD COLUMN induk_id (FK RESTRICT) pada tabel berkas Pengadaan', async () => {
  const { readFile } = await import('node:fs/promises')
  const nama = 'sql/099_sumda_pengadaan_pemilihan_versi.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  assert.match(isi, /ADD COLUMN induk_id UUID REFERENCES sdl_sumda_pengadaan_berkas\(id\) ON DELETE RESTRICT;/)
  for (const x of [
    'ALTER TABLE sdl_sumda_pengadaan_berkas DROP COLUMN induk_id;',
    'ALTER TABLE sdl_sumda_pengadaan_berkas ADD COLUMN x INT, DROP COLUMN body;',
    'ALTER TABLE sdl_sumda_pengadaan_adendum ADD COLUMN x INT;',
    'UPDATE sdl_sumda_pengadaan_berkas SET induk_id = id;',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H51 101: hanya memperlebar kolom butir (16) dan batas ukuran berkas (10 MB), satu pernyataan persis', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal, R5H51F_STATEMENTS } = await import('../src/migrations/safety.js')
  const nama = 'sql/101_sumda_pengadaan_berkas_pelaksanaan.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  assert.deepEqual(pernyataanTernormal(isi), R5H51F_STATEMENTS)
  for (const x of [
    'ALTER TABLE sdl_sumda_pengadaan_berkas ALTER COLUMN butir TYPE VARCHAR(4);',
    'ALTER TABLE sdl_sumda_pengadaan_berkas ALTER COLUMN body TYPE TEXT;',
    'ALTER TABLE sdl_sumda_pengadaan_berkas DROP CONSTRAINT sdl_sumda_pengadaan_berkas_size_bytes_check;',
    'ALTER TABLE sdl_sumda_pengadaan_berkas ALTER COLUMN butir TYPE VARCHAR(16);',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H51 100: CHECK butir diperlebar persis, tabel rapat baru (FK RESTRICT, kick off unik), ADD COLUMN rapat_id + termin_ke', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal, R5H51E_STATEMENTS } = await import('../src/migrations/safety.js')
  const nama = 'sql/100_sumda_pengadaan_pelaksanaan.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const st = pernyataanTernormal(isi)
  assert.equal(st[0], R5H51E_STATEMENTS[0])
  assert.ok(R5H51E_STATEMENTS[0].includes("'KONTRAK','ADENDUM','PAPARAN','DOKUMENTASI','BAST'"))
  assert.equal(st.filter((x) => x.startsWith('ALTER TABLE')).length, 2)
  assert.equal(st.filter((x) => x.startsWith('CREATE TABLE')).length, 1)
  assert.match(
    isi,
    /CREATE UNIQUE INDEX sdl_sumda_pengadaan_rapat_kickoff_uq ON sdl_sumda_pengadaan_rapat\(paket_id\) WHERE jenis = 'kickoff' AND dihapus_at IS NULL;/,
  )
  assert.ok(!/ON DELETE CASCADE/i.test(isi))
  for (const x of [
    'ALTER TABLE sdl_sumda_pengadaan_berkas DROP CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check;',
    'ALTER TABLE sdl_sumda_pengadaan_berkas DROP COLUMN body;',
    'ALTER TABLE sdl_sumda_pengadaan ADD COLUMN x INT;',
    'DELETE FROM sdl_sumda_pengadaan_berkas;',
    'UPDATE sdl_sumda_pengadaan_berkas SET termin_ke = 1;',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H51 098: CHECK butir diperlebar persis, tabel Kontrak baru (FK RESTRICT), satu ADD COLUMN', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal, R5H51D_STATEMENTS } = await import('../src/migrations/safety.js')
  const nama = 'sql/098_sumda_pengadaan_kontrak.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const st = pernyataanTernormal(isi)
  assert.equal(st[0], R5H51D_STATEMENTS[0])
  assert.ok(R5H51D_STATEMENTS[0].includes("'KONTRAK','ADENDUM'"))
  assert.equal(st.filter((x) => x.startsWith('ALTER TABLE')).length, 2)
  assert.equal(st.filter((x) => x.startsWith('CREATE TABLE')).length, 3)
  assert.ok(!/ON DELETE CASCADE/i.test(isi))
  for (const x of [
    'ALTER TABLE sdl_sumda_pengadaan_berkas DROP CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check;',
    'ALTER TABLE sdl_sumda_pengadaan ADD COLUMN x INT;',
    'DELETE FROM sdl_sumda_pengadaan_termin;',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H52 102: satu ALTER personel (dua ADD COLUMN), CREATE TABLE/INDEX Absen, dua permission, tujuh grant', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/102_sumda_absen.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  const boleh =
    /^(ALTER TABLE SDL_SUMDA_PERSONEL ADD COLUMN |CREATE TABLE SDL_SUMDA_ABSEN_|CREATE (UNIQUE )?INDEX SDL_SUMDA_ABSEN_|INSERT INTO SDL_PERMISSIONS\(|INSERT INTO SDL_ROLE_PERMISSIONS\()/
  for (const s of stmts) assert.match(s, boleh)
  const alter = stmts.filter((s) => s.startsWith('ALTER TABLE'))
  assert.equal(alter.length, 1)
  assert.deepEqual(
    [...alter[0].matchAll(/ADD COLUMN ([A-Z_]+) /g)].map((m) => m[1]),
    ['STATUS_PENUGASAN', 'JABATAN_LAMA'],
  )
  assert.ok(!/NOW\(|GEN_RANDOM|CHECK/.test(alter[0]))
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g) ?? []) {
      assert.match(t, /^SDL_(SUMDA_ABSEN_[A-Z_]*|SUMDA_PERSONEL|USERS|PERMISSIONS|ROLES|ROLE_PERMISSIONS)$/, t)
    }
  assert.ok(!stmts.some((s) => /CASCADE|DELETE FROM|DROP /.test(s)))
  const indeks = stmts.filter((s) => s.includes(' INDEX ')).map((s) => s.match(/INDEX (SDL_[A-Z_]+)/)[1])
  assert.equal(new Set(indeks).size, indeks.length)
  assert.ok(indeks.includes('SDL_SUMDA_ABSEN_BAGIAN_NAMA_UQ') && indeks.includes('SDL_SUMDA_ABSEN_FORMASI_JABATAN_UQ'))
  const izin = [...isi.matchAll(/\('(subbagsumda\.absen\.[a-z]+)', '/g)].map((m) => m[1])
  assert.deepEqual(izin, ['subbagsumda.absen.read', 'subbagsumda.absen.manage'])
  const grant = [...isi.matchAll(/\('(br_[a-z_]+)', '(subbagsumda\.absen\.[a-z]+)'\)/g)].map((m) => `${m[1]} ${m[2]}`)
  assert.equal(grant.length, 7)
  // Penjaga: DROP COLUMN, klausa non-ADD, ALTER tabel lain, dan FK ON-UPDATE ditolak untuk berkas ini.
  for (const x of [
    'ALTER TABLE sdl_sumda_personel DROP COLUMN jabatan_lama;',
    'ALTER TABLE sdl_sumda_personel ADD COLUMN x TEXT, DROP CONSTRAINT y;',
    'ALTER TABLE sdl_sumda_karier ADD COLUMN x TEXT;',
    'CREATE TABLE sdl_sumda_absen_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H52: seed-bagrenmin membawa grant absen yang sama dengan 102', async () => {
  const { ROLES } = await import('../src/cli/seed-bagrenmin.js')
  const { readFile } = await import('node:fs/promises')
  const isi = await readFile(join(migrationsDir({}), '102_sumda_absen.sql'), 'utf8')
  const dariMigrasi = [...isi.matchAll(/\('(br_[a-z_]+)', '(subbagsumda\.absen\.[a-z]+)'\)/g)]
    .map((m) => `${m[1]} ${m[2]}`)
    .sort()
  const dariSeed = ROLES.flatMap((r) =>
    r.permissions.filter((p) => p.startsWith('subbagsumda.absen.')).map((p) => `${r.key} ${p}`),
  ).sort()
  assert.deepEqual(dariSeed, dariMigrasi)
})

test('R5H53 103: satu ALTER bagian Absen (tiga ADD COLUMN), DSP golongan 13 baris, arsip; tanpa UPDATE/permission', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/103_sumda_absen_rekap.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  const boleh =
    /^(ALTER TABLE SDL_SUMDA_ABSEN_BAGIAN ADD COLUMN |CREATE TABLE SDL_SUMDA_ABSEN_|CREATE (UNIQUE )?INDEX SDL_SUMDA_ABSEN_|INSERT INTO SDL_SUMDA_ABSEN_DSP_GOLONGAN\()/
  for (const s of stmts) assert.match(s, boleh)
  const alter = stmts.filter((s) => s.startsWith('ALTER TABLE'))
  assert.equal(alter.length, 1)
  assert.deepEqual(
    [...alter[0].matchAll(/ADD COLUMN ([A-Z_]+) /g)].map((m) => m[1]),
    ['DSP_RESMI', 'KELOMPOK', 'ALIAS'],
  )
  assert.ok(!/NOW\(|GEN_RANDOM/.test(alter[0]))
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g) ?? []) assert.match(t, /^SDL_(SUMDA_ABSEN_[A-Z_]*|USERS)$/, t)
  assert.ok(!stmts.some((s) => /CASCADE|DELETE FROM|DROP |UPDATE |SDL_PERMISSIONS/.test(s)))
  const indeks = stmts.filter((s) => s.includes(' INDEX ')).map((s) => s.match(/INDEX (SDL_[A-Z_]+)/)[1])
  assert.equal(new Set(indeks).size, indeks.length)
  assert.ok(stmts.some((s) => /^CREATE UNIQUE INDEX SDL_SUMDA_ABSEN_ARSIP_AKTIF_UQ .* WHERE AKTIF$/.test(s)))
  // Golongan DSP di migrasi = GOLONGAN_DSP di kode (urutan sama), baik di INSERT maupun CHECK.
  const { GOLONGAN_DSP } = await import('../src/modules/subbagsumda/absen-rekap.js')
  const kode = GOLONGAN_DSP.map((g) => g[0])
  assert.deepEqual(
    [...isi.matchAll(/\('([A-Z_]+)', (\d+)\)/g)].map((m) => [m[1], Number(m[2])]),
    kode.map((k, i) => [k, i + 1]),
  )
  assert.deepEqual(
    isi
      .match(/golongan IN \(([^)]*)\)/)[1]
      .replace(/\s/g, '')
      .split(',')
      .map((x) => x.slice(1, -1)),
    kode,
  )
  for (const x of [
    'ALTER TABLE sdl_sumda_personel ADD COLUMN x TEXT;',
    'ALTER TABLE sdl_sumda_absen_bagian ADD COLUMN x INT, DROP CONSTRAINT y;',
    "ALTER TABLE sdl_sumda_absen_bagian ADD COLUMN k VARCHAR(9) CHECK (k IN ('a','b'));",
    "UPDATE sdl_sumda_absen_bagian SET kelompok='Satgaswil';",
    'DELETE FROM sdl_sumda_absen_arsip;',
    'CREATE TABLE sdl_sumda_absen_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H55 104: tiga CREATE TABLE + indeks saja (Keluar-Masuk, Sprin, arsip kejadian); jenis = JENIS_KM; tanpa ALTER/UPDATE/permission', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal } = await import('../src/migrations/safety.js')
  const nama = 'sql/104_sumda_absen_keluar_masuk.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const stmts = pernyataanTernormal(isi)
  const boleh =
    /^(CREATE TABLE SDL_SUMDA_ABSEN_(MUTASI|SPRIN|ARSIP_MUTASI) |CREATE (UNIQUE )?INDEX SDL_SUMDA_ABSEN_(MUTASI|SPRIN)_)/
  for (const s of stmts) assert.match(s, boleh)
  assert.equal(stmts.filter((s) => s.startsWith('CREATE TABLE')).length, 3)
  for (const s of stmts)
    for (const t of s.match(/SDL_[A-Z_]+/g) ?? [])
      assert.match(t, /^SDL_(SUMDA_ABSEN_[A-Z_]*|SUMDA_PERSONEL|USERS)$/, t)
  assert.ok(!stmts.some((s) => /ALTER |CASCADE|DELETE FROM|DROP |UPDATE |SDL_PERMISSIONS/.test(s)))
  const indeks = stmts.filter((s) => s.includes(' INDEX ')).map((s) => s.match(/INDEX (SDL_[A-Z_]+)/)[1])
  assert.equal(new Set(indeks).size, indeks.length)
  assert.ok(
    stmts.some((s) => /^CREATE UNIQUE INDEX SDL_SUMDA_ABSEN_MUTASI_KUNCI_UQ .* WHERE DIHAPUS_AT IS NULL$/.test(s)),
  )
  assert.ok(
    stmts.some((s) => /^CREATE UNIQUE INDEX SDL_SUMDA_ABSEN_SPRIN_KUNCI_UQ .* WHERE DIHAPUS_AT IS NULL$/.test(s)),
  )
  const { JENIS_KM } = await import('../src/modules/subbagsumda/absen-tahap3.js')
  const daftar = [...isi.matchAll(/jenis IN \(([^)]*)\)/g)].map((m) =>
    m[1]
      .replace(/\s/g, '')
      .split(',')
      .map((x) => x.slice(1, -1)),
  )
  assert.equal(daftar.length, 2)
  for (const d of daftar) assert.deepEqual(d, [...JENIS_KM])
  for (const x of [
    'ALTER TABLE sdl_sumda_absen_arsip ADD COLUMN x JSONB;',
    "UPDATE sdl_sumda_absen_mutasi SET nama='';",
    'CREATE TABLE sdl_sumda_absen_x (u UUID REFERENCES sdl_users(id) ON UPDATE CASCADE);',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H56 105: satu ALTER agama persis + INSERT lima daftar pilihan saja; batas seed = nameMax; tanpa UPDATE/DELETE/permission', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal, R5H56_STATEMENTS } = await import('../src/migrations/safety.js')
  const { OPSI_DROPDOWN } = await import('../src/modules/unitwork/opsi-dropdown.js')
  const nama = 'sql/105_sumda_master_data_personel.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const st = pernyataanTernormal(isi)
  assert.equal(st[0], R5H56_STATEMENTS[0])
  for (const s of st.slice(1)) assert.match(s, /^INSERT INTO SDL_OPSI_DROPDOWN\(SET_KEY, CODE, NAME\) /)
  assert.ok(!st.some((s) => /UPDATE |DELETE FROM|CASCADE|SDL_PERMISSIONS|DROP TABLE/.test(s)))
  const baru = OPSI_DROPDOWN.filter((o) => o.kolom && !['jabatan', 'unit_kerja'].includes(o.kolom))
  const setDiSql = new Set([...isi.matchAll(/'(sumda-[a-z-]+)'/g)].map((m) => m[1]))
  assert.deepEqual([...setDiSql].sort(), baru.map((o) => o.set).sort())
  for (const o of baru.filter((x) => ['sumda-dikpol', 'sumda-dikbang', 'sumda-dikum'].includes(x.set))) {
    const blok = isi.split('INSERT INTO').find((b) => b.includes(`'${o.set}'`))
    assert.match(blok, new RegExp(`length\\(n\\) BETWEEN 2 AND ${o.nameMax} `), o.set)
  }
  const agama = [
    ...isi.matchAll(/\('sumda-agama', 'AG' \|\| upper\(substr\(md5\('([a-z]+)'\), 1, 12\)\), '([A-Za-z]+)'\)/g),
  ]
  assert.deepEqual(
    agama.map((m) => m[2]),
    ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'],
  )
  for (const m of agama) assert.equal(m[1], m[2].toLowerCase())
  for (const x of [
    'ALTER TABLE sdl_sumda_personel DROP CONSTRAINT sdl_sumda_personel_agama_check;',
    'ALTER TABLE sdl_sumda_personel ALTER COLUMN agama TYPE TEXT;',
    "UPDATE sdl_sumda_personel SET agama='Islam';",
    "DELETE FROM sdl_opsi_dropdown WHERE set_key='sumda-agama';",
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})

test('R5H57 106: lima ALTER persis berurutan + INSERT enam daftar saja; isi = konstanta lama; batas 60 = nameMax; tanpa UPDATE/DELETE', async () => {
  const { readFile } = await import('node:fs/promises')
  const { pernyataanTernormal, R5H57_STATEMENTS } = await import('../src/migrations/safety.js')
  const { OPSI_DROPDOWN } = await import('../src/modules/unitwork/opsi-dropdown.js')
  const { ISI_AWAL, SET_TAHAP2 } = await import('../src/modules/subbagsumda/pilihan-master.js')
  const nama = 'sql/106_sumda_master_data_tahap2.sql'
  const isi = await readFile(join(migrationsDir({}), nama.slice('sql/'.length)), 'utf8')
  assert.equal(migrationSafetyIssue(nama, isi), '')
  const st = pernyataanTernormal(isi)
  assert.equal(R5H57_STATEMENTS.length, 5)
  assert.deepEqual(st.slice(0, 5), R5H57_STATEMENTS)
  for (const s of st.slice(5)) assert.match(s, /^INSERT INTO SDL_OPSI_DROPDOWN\(SET_KEY, CODE, NAME\) /)
  assert.ok(!st.some((s) => /UPDATE |DELETE FROM|CASCADE|SDL_PERMISSIONS|DROP TABLE/.test(s)))
  const baru = OPSI_DROPDOWN.filter((o) => o.pakai)
  const setDiSql = new Set([...isi.matchAll(/'(sumda-[a-z-]+)'/g)].map((m) => m[1]))
  assert.deepEqual([...setDiSql].sort(), baru.map((o) => o.set).sort())
  assert.deepEqual(
    baru.map((o) => o.set).sort(),
    Object.values(SET_TAHAP2)
      .map((x) => x.key)
      .sort(),
  )
  for (const o of baru) assert.equal(o.nameMax, 60, o.set)
  for (const s of R5H57_STATEMENTS) {
    assert.ok(!/VARCHAR\((?!60\))/.test(s), s)
    for (const m of s.matchAll(/BETWEEN 2 AND (\d+)/g)) assert.equal(Number(m[1]), 60, s)
  }
  assert.match(isi, /length\(n\) BETWEEN 2 AND 60 /)
  for (const [set, nilai] of Object.entries(ISI_AWAL)) {
    const prefix = Object.values(SET_TAHAP2).find((x) => x.key === set).prefix
    const re = new RegExp(
      `\\('${set}', '${prefix}' \\|\\| upper\\(substr\\(md5\\('([^']+)'\\), 1, 12\\)\\), '([^']+)'\\)`,
      'g',
    )
    const m = [...isi.matchAll(re)]
    assert.deepEqual(
      m.map((x) => x[2]),
      nilai,
      set,
    )
    for (const x of m) assert.equal(x[1], x[2].toLowerCase())
  }
  const prefiks = ['JB', 'BG', 'PP', 'AG', 'DP', 'DB', 'DK', ...Object.values(SET_TAHAP2).map((x) => x.prefix)]
  assert.equal(new Set(prefiks).size, prefiks.length)
  for (const x of [
    'ALTER TABLE sdl_sumda_aset DROP CONSTRAINT sdl_sumda_aset_kondisi_check;',
    'ALTER TABLE sdl_sumda_diklat ALTER COLUMN jenis TYPE TEXT;',
    "UPDATE sdl_sumda_aset SET kondisi='Baik';",
    "DELETE FROM sdl_opsi_dropdown WHERE set_key='sumda-kondisi-aset';",
    'ALTER TABLE sdl_sumda_pengadaan DROP CONSTRAINT sdl_sumda_pengadaan_jenis_check, ALTER COLUMN jenis TYPE VARCHAR(61), ADD CONSTRAINT sdl_sumda_pengadaan_jenis_check CHECK (length(btrim(jenis)) BETWEEN 2 AND 61);',
  ])
    assert.notEqual(migrationSafetyIssue(nama, x), '', x)
})
