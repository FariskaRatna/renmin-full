/**
 * R6A (2026-11-30): pengganti apps/backend/internal/migrations/migrate_test.go setelah Go pensiun.
 * Dijalankan `npm test` (CI) dan stage `verify` di Dockerfile, sehingga build GAGAL bila manifes
 * bergeser atau ada migrasi yang tidak aman. Kasus uji di bawah port 1:1 dari test Go.
 *
 * Jalankan: npm test   (dari apps/backend-express)
 */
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
    ['sql/003_role_editor.sql', 'ALTER TABLE sdl_roles\n  ADD COLUMN description VARCHAR(500),\n  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;'],
    ['sql/004_users_access.sql', 'ALTER TABLE sdl_users\n  ADD COLUMN version BIGINT NOT NULL DEFAULT 1,\n  ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT FALSE;'],
    ['sql/009_self_profile.sql', "ALTER TABLE sdl_users ADD COLUMN profile_phone VARCHAR(40) NOT NULL DEFAULT '', ADD COLUMN avatar_jpeg BYTEA;"],
    ['sql/013_disposition_hierarchy.sql', 'ALTER TABLE sdl_urmin_disposition_tasks ADD COLUMN parent_task_id UUID, ADD COLUMN depth SMALLINT NOT NULL DEFAULT 0;'],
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
  ]) assert.notEqual(migrationSafetyIssue('sql/003_role_editor.sql', sql), '', sql)
})

test('ALTER sdl_users yang merusak ditolak', () => {
  for (const sql of [
    'ALTER TABLE sdl_users DROP COLUMN email;',
    'ALTER TABLE sdl_users ALTER COLUMN email TYPE TEXT;',
    'ALTER TABLE sdl_users ADD COLUMN temp TEXT, DROP COLUMN password_hash;',
  ]) assert.notEqual(migrationSafetyIssue('sql/004_users_access.sql', sql), '', sql)
})

test('hanya pencabutan izin Superadmin yang ditinjau yang diizinkan', () => {
  const file = 'sql/006_superadmin_limited.sql'
  const allowed = "DELETE FROM sdl_role_permissions WHERE role_key = 'superadmin' AND permission_key NOT IN ('identity.users.manage', 'identity.roles.manage');"
  assert.equal(migrationSafetyIssue(file, allowed), '')
  for (const sql of [
    "DELETE FROM sdl_users WHERE id='some-user';",
    "DELETE FROM sdl_role_permissions WHERE role_key='operator';",
    "DELETE FROM sdl_role_permissions WHERE role_key = 'superadmin';",
    "UPDATE sdl_role_permissions SET role_key='superadmin';",
  ]) assert.notEqual(migrationSafetyIssue(file, sql), '', sql)
  assert.notEqual(migrationSafetyIssue('sql/007_unknown.sql', allowed), '')
})

test('batas ukuran lampiran yang ditinjau bersifat ketat', () => {
  const name = 'sql/027_urmin_attachment_10mb.sql'
  const allowed = 'ALTER TABLE sdl_urmin_incoming_attachments DROP CONSTRAINT sdl_urmin_incoming_attachments_size_bytes_check, ADD CONSTRAINT sdl_urmin_incoming_attachments_size_bytes_check CHECK (size_bytes BETWEEN 1 AND 10485760);'
  assert.equal(migrationSafetyIssue(name, allowed), '')
  for (const sql of [
    'ALTER TABLE sdl_urmin_incoming_attachments DROP COLUMN body;',
    'ALTER TABLE sdl_urmin_incoming_attachments DROP CONSTRAINT sdl_urmin_incoming_attachments_size_bytes_check;',
    'ALTER TABLE sdl_urmin_incoming_attachments DROP CONSTRAINT sdl_urmin_incoming_attachments_size_bytes_check, ADD CONSTRAINT sdl_urmin_incoming_attachments_size_bytes_check CHECK (size_bytes BETWEEN 1 AND 1048576000);',
  ]) assert.notEqual(migrationSafetyIssue(name, sql), '', sql)
  assert.notEqual(migrationSafetyIssue('sql/099_unreviewed.sql', allowed), '')
})

test('R6C 074: hanya pernyataan object storage yang ditinjau yang diterima', () => {
  const name = 'sql/074_object_storage.sql'
  const ok = 'ALTER TABLE sdl_unit_work_files ADD COLUMN storage_key TEXT, ALTER COLUMN file_data DROP NOT NULL,\n' +
    '  ADD CONSTRAINT sdl_unit_work_files_payload_check CHECK ((file_data IS NULL) <> (storage_key IS NULL));\n' +
    'CREATE UNIQUE INDEX sdl_unit_work_files_storage_key_uq ON sdl_unit_work_files(storage_key) WHERE storage_key IS NOT NULL;'
  assert.equal(migrationSafetyIssue(name, ok), '')
  for (const sql of [
    // Kolom isi yang salah untuk tabel itu.
    'ALTER TABLE sdl_unit_work_files ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL, ADD CONSTRAINT sdl_unit_work_files_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));',
    // DROP NOT NULL pada kolom lain.
    'ALTER TABLE sdl_unit_work_files ADD COLUMN storage_key TEXT, ALTER COLUMN filename DROP NOT NULL, ADD CONSTRAINT sdl_unit_work_files_payload_check CHECK ((file_data IS NULL) <> (storage_key IS NULL));',
    // Tabel di luar daftar.
    'ALTER TABLE sdl_users ADD COLUMN storage_key TEXT, ALTER COLUMN avatar_jpeg DROP NOT NULL, ADD CONSTRAINT sdl_users_payload_check CHECK ((avatar_jpeg IS NULL) <> (storage_key IS NULL));',
    // CHECK "tepat satu sumber" dihilangkan atau dilemahkan.
    'ALTER TABLE sdl_unit_work_files ADD COLUMN storage_key TEXT, ALTER COLUMN file_data DROP NOT NULL;',
    'ALTER TABLE sdl_unit_work_files ADD COLUMN storage_key TEXT, ALTER COLUMN file_data DROP NOT NULL, ADD CONSTRAINT sdl_unit_work_files_payload_check CHECK (TRUE);',
    // Perubahan tipe.
    'ALTER TABLE sdl_unit_work_files ALTER COLUMN file_data TYPE TEXT;',
    // Penghapusan data tetap dilarang di berkas ini.
    'UPDATE sdl_unit_work_files SET file_data = NULL;',
    'ALTER TABLE sdl_unit_work_files DROP COLUMN file_data;',
  ]) assert.notEqual(migrationSafetyIssue(name, sql), '', sql)
  // Pernyataan yang sama di berkas lain ditolak.
  assert.notEqual(migrationSafetyIssue('sql/075_lain.sql', ok), '')
})

test('runner menolak folder yang tidak sesuai MANIFEST', async () => {
  const src = migrationsDir()
  const base = await mkdtemp(join(tmpdir(), 'sdl-mig-'))
  try {
    // Berkas asing.
    const asing = join(base, 'asing')
    await cp(src, asing, { recursive: true })
    await writeFile(join(asing, '999_tidak_ditinjau.sql'), 'SELECT 1;')
    await assert.rejects(load(asing), /expected \d+ migration files/)
    // Berkas hilang.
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
