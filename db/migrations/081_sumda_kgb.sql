-- R5H39 (2026-12-06): Subbagsumda KGB — register KGB selesai (jadwal dan rekap dihitung, tanpa tabel).
-- Dokumen: docs/R5H39-SUMDA-KGB.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
-- HANYA tabel baru + tiga permission + grant ke role BagRenmin yang SUDAH ADA (pola 076). Master Personel dan Karier
-- TIDAK diubah: arti tmt_kgb/kgb (K6) dan penutupan jenis KGB di Karier (K4) ditegakkan aplikasi; data lama tetap sah.
-- Penjaga safety.js menolak substring "UPDATE ": FK tanpa klausa ON-UPDATE, deskripsi permission tanpa kata itu.
-- Nomor 081: 079 dicadangkan R5H15, 080 dipakai R5H38 Binfung (branch terpisah).

CREATE TABLE sdl_sumda_kgb (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 personel_id UUID NOT NULL REFERENCES sdl_sumda_personel(id) ON DELETE RESTRICT,
 -- Snapshot saat dicatat (K8): register tetap terbaca walau Master berubah kemudian.
 nama VARCHAR(200) NOT NULL CHECK (length(btrim(nama)) BETWEEN 3 AND 200),
 nrp VARCHAR(64),
 nip VARCHAR(64),
 jenis VARCHAR(8) NOT NULL CHECK (jenis IN ('Polri','PNS')),
 pangkat_kode VARCHAR(16) NOT NULL CHECK (length(btrim(pangkat_kode)) BETWEEN 3 AND 16),
 pangkat_golongan VARCHAR(40) NOT NULL CHECK (length(btrim(pangkat_golongan)) BETWEEN 2 AND 40),
 bagian VARCHAR(200) NOT NULL DEFAULT '',
 tmt DATE NOT NULL CHECK (extract(day FROM tmt) = 1 AND tmt BETWEEN DATE '1970-01-01' AND DATE '2100-12-01'),
 mkg_tahun SMALLINT NOT NULL CHECK (mkg_tahun BETWEEN 0 AND 40),
 gaji_lama BIGINT NOT NULL,
 gaji_baru BIGINT NOT NULL,
 kep_dari VARCHAR(100) NOT NULL DEFAULT '',
 kep_nomor VARCHAR(100) NOT NULL DEFAULT '',
 kep_tanggal DATE,
 kep_tmt DATE,
 kep_mkg VARCHAR(40) NOT NULL DEFAULT '',
 berikutnya DATE,
 sudah_maksimal BOOLEAN NOT NULL DEFAULT FALSE,
 sk_gaji_nomor VARCHAR(100) NOT NULL DEFAULT '',
 sk_gaji_tanggal DATE,
 keterangan VARCHAR(100) NOT NULL DEFAULT '',
 sumber VARCHAR(6) NOT NULL CHECK (sumber IN ('manual','impor')),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 deleted_at TIMESTAMPTZ,
 CONSTRAINT sdl_sumda_kgb_nomor_check CHECK ((nrp IS NULL) <> (nip IS NULL)),
 CONSTRAINT sdl_sumda_kgb_gaji_check CHECK (gaji_lama > 0 AND gaji_lama <= gaji_baru AND gaji_baru <= 1000000000),
 CONSTRAINT sdl_sumda_kgb_berikutnya_check CHECK ((berikutnya IS NULL) = sudah_maksimal)
);
-- K10: satu catatan aktif per (personel, TMT KGB).
CREATE UNIQUE INDEX sdl_sumda_kgb_aktif_uq ON sdl_sumda_kgb(personel_id, tmt) WHERE deleted_at IS NULL;
-- K12: rekap per tahun SK gaji (atau TMT bila SK kosong).
CREATE INDEX sdl_sumda_kgb_tahun_idx ON sdl_sumda_kgb((coalesce(sk_gaji_tanggal, tmt))) WHERE deleted_at IS NULL;
CREATE INDEX sdl_sumda_kgb_tmt_idx ON sdl_sumda_kgb(tmt DESC) WHERE deleted_at IS NULL;

-- Riwayat: NAMA field saja, tanpa nilai (gaji tidak pernah masuk riwayat atau audit, K5).
CREATE TABLE sdl_sumda_kgb_riwayat (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 kgb_id UUID NOT NULL REFERENCES sdl_sumda_kgb(id) ON DELETE RESTRICT,
 peristiwa VARCHAR(8) NOT NULL CHECK (peristiwa IN ('catat','impor','koreksi','arsip')),
 fields TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(fields) <= 30 AND array_position(fields, NULL) IS NULL),
 master_maju BOOLEAN NOT NULL DEFAULT FALSE,
 oleh UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sdl_sumda_kgb_riwayat_idx ON sdl_sumda_kgb_riwayat(kgb_id, id);

INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagsumda.kgb.read', 'Lihat jadwal, register, dan rekap KGB Subbagsumda'),
 ('subbagsumda.kgb.manage', 'Catat, koreksi, dan arsipkan KGB selesai, termasuk memajukan kolom KGB Master Personel'),
 ('subbagsumda.kgb.impor', 'Impor Excel RAKAP KGB selesai Subbagsumda')
ON CONFLICT (permission_key) DO NOTHING;

-- Diberikan ke role BagRenmin yang SUDAH ADA. Pada database baru role belum ada saat migrasi
-- berjalan; seed-bagrenmin Express membawa permission yang sama.
INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key
  FROM sdl_roles r
  JOIN (VALUES
    ('br_op_subbagsumda', 'subbagsumda.kgb.read'),
    ('br_op_subbagsumda', 'subbagsumda.kgb.manage'),
    ('br_op_subbagsumda', 'subbagsumda.kgb.impor'),
    ('br_staf_subbagsumda', 'subbagsumda.kgb.read'),
    ('br_staf_subbagsumda', 'subbagsumda.kgb.manage'),
    ('br_staf_subbagsumda', 'subbagsumda.kgb.impor'),
    ('br_kasubbagsumda', 'subbagsumda.kgb.read'),
    ('br_kasubbagsumda', 'subbagsumda.kgb.manage'),
    ('br_kasubbagsumda', 'subbagsumda.kgb.impor'),
    ('br_kabagrenmin', 'subbagsumda.kgb.read')
  ) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
