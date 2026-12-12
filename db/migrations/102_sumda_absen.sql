-- R5H52 (2026-12-12): Subbagsumda — Absen tahap 1 (nominatif per bagian, Gabungan, formasi/DSP jabatan).
-- Dokumen: docs/R5H52-SUMDA-ABSEN.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
-- (1) Dua kolom Master Personel (K3): ADD COLUMN ber-DEFAULT konstan '' (tanpa penulisan ulang tabel, PG >= 11).
--     Penjaga safety.js memecah klausa ALTER per koma: tanpa CHECK berkoma di sini.
-- (2) Formasi (K7, K10): bagian (nama = kunci cocok ke unit_kerja Master, nama singkat = nama sheet unduhan, urutan) dan
--     jabatan per bagian (DSP 0-999, nivelering, urutan). Tanpa isi awal: dibangun lewat impor atau input manual.
--     Nama disimpan RAPAT (spasi tunggal, tanpa spasi tepi; dirapikan aplikasi, ditegakkan CHECK), sehingga indeks unik
--     lower(nama) = unik tanpa peka huruf dan spasi. Panjang mengikuti kolom Master (unit_kerja/jabatan 200, nivelering 100).
-- (3) Dua permission + grant ke role BagRenmin yang SUDAH ADA (pola 083); seed-bagrenmin membawa hak yang sama.
-- Prinsip K13 (K43 R5H30): hanya STRUKTURAL. Penempatan slot (K1), keadaan baris, dan aturan impor (K2) dihitung Express.
-- Tanpa CASCADE. Penjaga safety.js menolak substring "UPDATE ": FK tanpa klausa ON-UPDATE, deskripsi tanpa kata itu.
-- Nomor 102: 101 = R5H51 (terakhir di main), 079 dicadangkan R5H15.

ALTER TABLE sdl_sumda_personel
  ADD COLUMN status_penugasan VARCHAR(30) NOT NULL DEFAULT '',
  ADD COLUMN jabatan_lama VARCHAR(200) NOT NULL DEFAULT '';

CREATE TABLE sdl_sumda_absen_bagian (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 nama VARCHAR(200) NOT NULL CHECK (length(nama) BETWEEN 2 AND 200
   AND nama = btrim(regexp_replace(nama, '\s+', ' ', 'g'))),
 -- Nama sheet Excel yang sah (T14): tanpa [ ] : * ? / \, tidak diawali/diakhiri petik, bukan nama cadangan.
 nama_singkat VARCHAR(31) NOT NULL DEFAULT '' CHECK (nama_singkat = btrim(nama_singkat)
   AND length(translate(nama_singkat, '[]:*?/' || chr(92), '')) = length(nama_singkat)
   AND left(nama_singkat, 1) <> '''' AND right(nama_singkat, 1) <> ''''
   AND lower(nama_singkat) NOT IN ('gabungan', 'history')),
 urutan INTEGER NOT NULL DEFAULT 0 CHECK (urutan BETWEEN 0 AND 9999),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX sdl_sumda_absen_bagian_nama_uq ON sdl_sumda_absen_bagian(lower(nama));
CREATE UNIQUE INDEX sdl_sumda_absen_bagian_singkat_uq ON sdl_sumda_absen_bagian(lower(nama_singkat)) WHERE nama_singkat <> '';
CREATE INDEX sdl_sumda_absen_bagian_urutan_idx ON sdl_sumda_absen_bagian(urutan, lower(nama));

CREATE TABLE sdl_sumda_absen_formasi (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 bagian_id UUID NOT NULL REFERENCES sdl_sumda_absen_bagian(id) ON DELETE RESTRICT,
 jabatan VARCHAR(200) NOT NULL CHECK (length(jabatan) BETWEEN 1 AND 200
   AND jabatan = btrim(regexp_replace(jabatan, '\s+', ' ', 'g'))),
 nivelering VARCHAR(100) NOT NULL DEFAULT '' CHECK (nivelering = btrim(nivelering)),
 -- K10: DSP 0 boleh (jabatan tercatat tanpa slot).
 dsp SMALLINT NOT NULL CHECK (dsp BETWEEN 0 AND 999),
 urutan INTEGER NOT NULL DEFAULT 0 CHECK (urutan BETWEEN 0 AND 99999),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- K10: jabatan unik per bagian tanpa peka huruf/spasi (nama tersimpan rapat, CHECK di atas).
CREATE UNIQUE INDEX sdl_sumda_absen_formasi_jabatan_uq ON sdl_sumda_absen_formasi(bagian_id, lower(jabatan));
CREATE INDEX sdl_sumda_absen_formasi_urutan_idx ON sdl_sumda_absen_formasi(bagian_id, urutan);

INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagsumda.absen.read', 'Lihat nominatif Absen per bagian, Gabungan, dan formasi DSP jabatan Subbagsumda'),
 ('subbagsumda.absen.manage', 'Kelola formasi dan DSP jabatan Absen serta impor Excel nominatif bulanan')
ON CONFLICT (permission_key) DO NOTHING;

-- K4: diberikan ke role BagRenmin yang SUDAH ADA. Pada database baru role belum ada saat migrasi
-- berjalan; seed-bagrenmin Express membawa permission yang sama.
INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key
  FROM sdl_roles r
  JOIN (VALUES
    ('br_op_subbagsumda', 'subbagsumda.absen.read'),
    ('br_op_subbagsumda', 'subbagsumda.absen.manage'),
    ('br_staf_subbagsumda', 'subbagsumda.absen.read'),
    ('br_staf_subbagsumda', 'subbagsumda.absen.manage'),
    ('br_kasubbagsumda', 'subbagsumda.absen.read'),
    ('br_kasubbagsumda', 'subbagsumda.absen.manage'),
    ('br_kabagrenmin', 'subbagsumda.absen.read')
  ) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
