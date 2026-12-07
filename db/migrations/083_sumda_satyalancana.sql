-- R5H40 (2026-12-07): Subbagsumda Satyalancana Pengabdian — register penerimaan (calon dan rekap dihitung, tanpa tabel).
-- Dokumen: docs/R5H40-SUMDA-SATYALANCANA.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
-- HANYA tabel baru + dua permission + grant ke role BagRenmin yang SUDAH ADA (pola 081). Master Personel TIDAK diubah:
-- kolom sl_8 … sl_32 (075) dipakai apa adanya; pengisian 'Ada' saat catat (K7) ditegakkan aplikasi.
-- Penjaga safety.js menolak substring "UPDATE ": FK tanpa klausa ON-UPDATE, deskripsi permission tanpa kata itu.
-- Nomor 083: 079 dicadangkan R5H15, 080/082 = R5H38 Binfung, 081 = R5H39 KGB.

CREATE TABLE sdl_sumda_satyalancana (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 personel_id UUID NOT NULL REFERENCES sdl_sumda_personel(id) ON DELETE RESTRICT,
 jenis SMALLINT NOT NULL CHECK (jenis IN (8, 16, 24, 32)),
 -- Snapshot saat dicatat: register tetap terbaca walau Master berubah kemudian.
 nama VARCHAR(200) NOT NULL CHECK (length(btrim(nama)) BETWEEN 1 AND 200),
 nrp VARCHAR(64),
 nip VARCHAR(64),
 pangkat VARCHAR(200) NOT NULL DEFAULT '',
 bagian VARCHAR(200) NOT NULL DEFAULT '',
 kep_nomor VARCHAR(100) NOT NULL CHECK (length(btrim(kep_nomor)) BETWEEN 1 AND 100),
 kep_tanggal DATE NOT NULL CHECK (kep_tanggal BETWEEN DATE '1960-01-01' AND DATE '2100-12-31'),
 keterangan VARCHAR(200) NOT NULL DEFAULT '',
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 deleted_at TIMESTAMPTZ
);
-- K12: satu catatan aktif per (personel, jenis).
CREATE UNIQUE INDEX sdl_sumda_satyalancana_aktif_uq ON sdl_sumda_satyalancana(personel_id, jenis) WHERE deleted_at IS NULL;
-- K13: register dan rekap per tahun tanggal Kep.
CREATE INDEX sdl_sumda_satyalancana_kep_idx ON sdl_sumda_satyalancana(kep_tanggal DESC) WHERE deleted_at IS NULL;

-- Riwayat: NAMA field saja, tanpa nilai (nomor Kep dan keterangan tidak pernah masuk riwayat atau audit).
CREATE TABLE sdl_sumda_satyalancana_riwayat (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 sl_id UUID NOT NULL REFERENCES sdl_sumda_satyalancana(id) ON DELETE RESTRICT,
 peristiwa VARCHAR(8) NOT NULL CHECK (peristiwa IN ('catat','koreksi','arsip')),
 fields TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(fields) <= 10 AND array_position(fields, NULL) IS NULL),
 master_diisi BOOLEAN NOT NULL DEFAULT FALSE,
 oleh UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sdl_sumda_satyalancana_riwayat_idx ON sdl_sumda_satyalancana_riwayat(sl_id, id);

INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagsumda.sl.read', 'Lihat calon, register, dan rekap Satyalancana Subbagsumda'),
 ('subbagsumda.sl.manage', 'Catat, koreksi, dan arsipkan penerimaan Satyalancana, termasuk mengisi kolom SL Master Personel')
ON CONFLICT (permission_key) DO NOTHING;

-- Diberikan ke role BagRenmin yang SUDAH ADA (K8). Pada database baru role belum ada saat migrasi
-- berjalan; seed-bagrenmin Express membawa permission yang sama.
INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key
  FROM sdl_roles r
  JOIN (VALUES
    ('br_op_subbagsumda', 'subbagsumda.sl.read'),
    ('br_op_subbagsumda', 'subbagsumda.sl.manage'),
    ('br_staf_subbagsumda', 'subbagsumda.sl.read'),
    ('br_staf_subbagsumda', 'subbagsumda.sl.manage'),
    ('br_kasubbagsumda', 'subbagsumda.sl.read'),
    ('br_kasubbagsumda', 'subbagsumda.sl.manage'),
    ('br_kabagrenmin', 'subbagsumda.sl.read')
  ) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
