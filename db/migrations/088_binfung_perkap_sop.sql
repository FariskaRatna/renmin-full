-- R5H45: Subbagbinfung — menu Perkap dan SOP (docs/R5H45-BINFUNG-PERKAP-SOP.md, L1–L12, R1–R18).
-- Perkap dan SOP memakai tabel Perkasatfung yang sama; yang membedakan hanya kolom `hierarki` (L3, L4). Express
-- menyaring hierarki di SETIAP query (L5). Perkap berstatus Sah menjadi sumber rujukan ketiga (L7).
--
-- Tanpa pengubahan atau penghapusan data: baris lama tetap 'perkadensus' (default kolom tidak berubah). Semua CHECK
-- hanya memperlebar, jadi baris lama pasti lolos. Pernyataan ALTER di bawah dicocokkan PERSIS oleh
-- apps/backend-express/src/migrations/safety.js (R5H45_SQL); mengubah satu karakter pun menggagalkan `npm test`.
-- Nama constraint otomatis (…_hierarki_check dari 080, …_rujukan_sumber_check dari 087) sudah dicek di DB dev; DROP
-- tanpa IF EXISTS supaya nama yang salah langsung menggagalkan transaksi runner.

-- S1 (L3): hierarki perkap dan sop.
ALTER TABLE sdl_binfung_perkasatfung DROP CONSTRAINT sdl_binfung_perkasatfung_hierarki_check, ADD CONSTRAINT sdl_binfung_perkasatfung_hierarki_check CHECK (hierarki IN ('perkadensus','perkap','sop'));

-- S2 (L7): sumber rujukan Perkap. RESTRICT: Perkap Sah tidak pernah dihapus (hanya Konsep tanpa tahapan yang bisa).
ALTER TABLE sdl_binfung_perkasatfung_rujukan ADD COLUMN perkap_id UUID REFERENCES sdl_binfung_perkasatfung(id) ON DELETE RESTRICT;

-- S3: nilai sumber 'perkap'.
ALTER TABLE sdl_binfung_perkasatfung_rujukan DROP CONSTRAINT sdl_binfung_perkasatfung_rujukan_sumber_check, ADD CONSTRAINT sdl_binfung_perkasatfung_rujukan_sumber_check CHECK (sumber IN ('teks','perpol','dokumen_hukum','perkap'));

-- S4: tepat satu kolom sumber terisi, sesuai `sumber`.
ALTER TABLE sdl_binfung_perkasatfung_rujukan DROP CONSTRAINT sdl_binfung_perkasatfung_rujukan_bentuk_check, ADD CONSTRAINT sdl_binfung_perkasatfung_rujukan_bentuk_check CHECK ((sumber = 'teks' AND teks IS NOT NULL AND perpol_id IS NULL AND dokumen_hukum_id IS NULL AND perkap_id IS NULL AND judul_salin IS NULL AND tentang_salin IS NULL) OR (sumber = 'perpol' AND teks IS NULL AND perpol_id IS NOT NULL AND dokumen_hukum_id IS NULL AND perkap_id IS NULL AND judul_salin IS NOT NULL AND tentang_salin IS NOT NULL) OR (sumber = 'dokumen_hukum' AND teks IS NULL AND perpol_id IS NULL AND dokumen_hukum_id IS NOT NULL AND perkap_id IS NULL AND judul_salin IS NOT NULL AND tentang_salin IS NOT NULL) OR (sumber = 'perkap' AND teks IS NULL AND perpol_id IS NULL AND dokumen_hukum_id IS NULL AND perkap_id IS NOT NULL AND judul_salin IS NOT NULL AND tentang_salin IS NOT NULL));

-- S5 (L8, lapis DB): Perkap tidak merujuk dirinya sendiri.
ALTER TABLE sdl_binfung_perkasatfung_rujukan ADD CONSTRAINT sdl_binfung_perkasatfung_rujukan_perkap_diri_check CHECK (perkap_id IS NULL OR perkap_id <> perkasatfung_id);

CREATE UNIQUE INDEX sdl_binfung_perkasatfung_rujukan_perkap_uq ON sdl_binfung_perkasatfung_rujukan(perkasatfung_id, perkap_id) WHERE perkap_id IS NOT NULL;
CREATE INDEX sdl_binfung_perkasatfung_rujukan_perkap_idx ON sdl_binfung_perkasatfung_rujukan(perkap_id) WHERE perkap_id IS NOT NULL;
CREATE INDEX sdl_binfung_perkasatfung_hierarki_idx ON sdl_binfung_perkasatfung(hierarki, created_at DESC);

-- L6/R1: permission per menu. subbagbinfung.sop.read sudah ada sejak 003 ("Lihat SOP dan regulasi") -> no-op.
INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagbinfung.perkap.read', 'Lihat Perkap Subbagbinfung'),
 ('subbagbinfung.perkap.manage', 'Susun dan kelola Perkap beserta tahapan dan lampirannya'),
 ('subbagbinfung.perkap.sahkan', 'Sahkan Perkap (final, tidak dapat dibuka kembali)'),
 ('subbagbinfung.sop.read', 'Lihat SOP dan regulasi'),
 ('subbagbinfung.sop.manage', 'Susun dan kelola SOP beserta tahapan dan lampirannya'),
 ('subbagbinfung.sop.sahkan', 'Sahkan SOP (final, tidak dapat dibuka kembali)')
ON CONFLICT (permission_key) DO NOTHING;

-- Pembagian sama dengan Perkasatfung (080): Operator & Staf read + manage, Kasubbagbinfung read + manage + sahkan,
-- Kabagrenmin read. Role yang belum ada (database baru sebelum seed) dilewati lewat JOIN; seed-bagrenmin mengisinya.
INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key
  FROM sdl_roles r
  JOIN (VALUES
    ('br_op_subbagbinfung', 'subbagbinfung.perkap.read'),
    ('br_op_subbagbinfung', 'subbagbinfung.perkap.manage'),
    ('br_staf_subbagbinfung', 'subbagbinfung.perkap.read'),
    ('br_staf_subbagbinfung', 'subbagbinfung.perkap.manage'),
    ('br_kasubbagbinfung', 'subbagbinfung.perkap.read'),
    ('br_kasubbagbinfung', 'subbagbinfung.perkap.manage'),
    ('br_kasubbagbinfung', 'subbagbinfung.perkap.sahkan'),
    ('br_kabagrenmin', 'subbagbinfung.perkap.read'),
    ('br_op_subbagbinfung', 'subbagbinfung.sop.read'),
    ('br_op_subbagbinfung', 'subbagbinfung.sop.manage'),
    ('br_staf_subbagbinfung', 'subbagbinfung.sop.read'),
    ('br_staf_subbagbinfung', 'subbagbinfung.sop.manage'),
    ('br_kasubbagbinfung', 'subbagbinfung.sop.read'),
    ('br_kasubbagbinfung', 'subbagbinfung.sop.manage'),
    ('br_kasubbagbinfung', 'subbagbinfung.sop.sahkan'),
    ('br_kabagrenmin', 'subbagbinfung.sop.read')
  ) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
