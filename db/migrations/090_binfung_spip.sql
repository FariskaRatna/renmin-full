-- R5H47: Subbagbinfung — SPIP: data dukung per tahun, organisasi, uraian, dan butir.
-- Dokumen: docs/R5H47-BINFUNG-SPIP.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
-- Nomor 089 milik R5H46 Kendaraan Dinas (branch terpisah); runner hanya menuntut kesamaan dengan MANIFEST.
--
-- Tujuh tabel baru, tiga permission, dan grant ke role BagRenmin yang sudah ada. Tidak mengubah tabel lama
-- (registry kind=rb tetap utuh). Daftar organisasi, uraian, dan butir TIDAK diisi di sini: diisi Kasubbagbinfung
-- di aplikasi (S5). Tanpa alur (S9); kegiatan dan berkas hanya ditarik (soft), versi berkas dan riwayat hanya
-- ditambah. Hapus fisik hanya untuk master yang belum pernah dipakai (D1), dijaga FK RESTRICT (tanpa CASCADE).
--
-- Penjaga safety.js menolak substring "UPDATE " di pernyataan mana pun, jadi FK di berkas ini tidak memakai
-- klausa ON-UPDATE dan deskripsi permission tidak memuat kata itu.

-- S4: organisasi (Bag, Dit, Profos). Nama unik tanpa membedakan huruf besar dan spasi ganda.
CREATE TABLE sdl_binfung_spip_organisasi (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 nama VARCHAR(150) NOT NULL CHECK (length(btrim(nama)) BETWEEN 2 AND 150),
 jenis VARCHAR(8) NOT NULL CHECK (jenis IN ('bag','dit','profos')),
 urutan SMALLINT NOT NULL DEFAULT 0 CHECK (urutan BETWEEN 0 AND 9999),
 aktif BOOLEAN NOT NULL DEFAULT TRUE,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX sdl_binfung_spip_organisasi_nama_uq ON sdl_binfung_spip_organisasi(lower(regexp_replace(btrim(nama), '\s+', ' ', 'g')));
CREATE INDEX sdl_binfung_spip_organisasi_urut_idx ON sdl_binfung_spip_organisasi(urutan, nama);

-- S5: uraian (kode mis. 1.1) bersama untuk semua organisasi dan tahun.
CREATE TABLE sdl_binfung_spip_uraian (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 kode VARCHAR(20) NOT NULL CHECK (length(btrim(kode)) BETWEEN 1 AND 20),
 judul VARCHAR(500) NOT NULL CHECK (length(btrim(judul)) BETWEEN 3 AND 500),
 urutan SMALLINT NOT NULL DEFAULT 0 CHECK (urutan BETWEEN 0 AND 9999),
 aktif BOOLEAN NOT NULL DEFAULT TRUE,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX sdl_binfung_spip_uraian_kode_uq ON sdl_binfung_spip_uraian(lower(btrim(kode)));

-- S5: butir di bawah uraian (1, 2, 3).
CREATE TABLE sdl_binfung_spip_butir (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 uraian_id UUID NOT NULL REFERENCES sdl_binfung_spip_uraian(id) ON DELETE RESTRICT,
 nomor SMALLINT NOT NULL CHECK (nomor BETWEEN 1 AND 999),
 teks VARCHAR(1000) NOT NULL CHECK (length(btrim(teks)) BETWEEN 3 AND 1000),
 aktif BOOLEAN NOT NULL DEFAULT TRUE,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_binfung_spip_butir_nomor_uq UNIQUE (uraian_id, nomor)
);

-- S6/S7: kegiatan = tahun + organisasi + butir + nama + klasifikasi. Ditarik = dihapus lunak.
CREATE TABLE sdl_binfung_spip_kegiatan (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tahun SMALLINT NOT NULL CHECK (tahun BETWEEN 2000 AND 2100),
 organisasi_id UUID NOT NULL REFERENCES sdl_binfung_spip_organisasi(id) ON DELETE RESTRICT,
 butir_id UUID NOT NULL REFERENCES sdl_binfung_spip_butir(id) ON DELETE RESTRICT,
 nama VARCHAR(300) NOT NULL CHECK (length(btrim(nama)) BETWEEN 3 AND 300),
 klasifikasi VARCHAR(10) NOT NULL CHECK (klasifikasi IN ('undangan','sprin','notulen','absen','foto','laporan','lainnya')),
 ditarik_at TIMESTAMPTZ,
 ditarik_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 ditarik_alasan VARCHAR(500) NOT NULL DEFAULT '',
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_binfung_spip_kegiatan_tarik_check CHECK ((ditarik_at IS NULL) = (ditarik_by IS NULL))
);
CREATE INDEX sdl_binfung_spip_kegiatan_aktif_idx ON sdl_binfung_spip_kegiatan(tahun, organisasi_id, butir_id) WHERE ditarik_at IS NULL;
CREATE INDEX sdl_binfung_spip_kegiatan_butir_idx ON sdl_binfung_spip_kegiatan(butir_id);
CREATE INDEX sdl_binfung_spip_kegiatan_organisasi_idx ON sdl_binfung_spip_kegiatan(organisasi_id);

-- S8: induk berkas per kegiatan (tanpa isi); isi ada di tabel versi.
CREATE TABLE sdl_binfung_spip_berkas (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 kegiatan_id UUID NOT NULL REFERENCES sdl_binfung_spip_kegiatan(id) ON DELETE RESTRICT,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 ditarik_at TIMESTAMPTZ,
 ditarik_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 ditarik_alasan VARCHAR(500) NOT NULL DEFAULT '',
 CONSTRAINT sdl_binfung_spip_berkas_tarik_check CHECK ((ditarik_at IS NULL) = (ditarik_by IS NULL))
);
CREATE INDEX sdl_binfung_spip_berkas_idx ON sdl_binfung_spip_berkas(kegiatan_id, created_at);
CREATE INDEX sdl_binfung_spip_berkas_aktif_idx ON sdl_binfung_spip_berkas(kegiatan_id) WHERE ditarik_at IS NULL;

-- S8: versi berkas. Isi tersegel SDL_EVIDENCE_KEY di kolom body (mode db) ATAU objek RustFS di storage_key
-- (mode s3, R6C) — tidak pernah keduanya. Versi lama tidak pernah ditimpa atau dihapus.
CREATE TABLE sdl_binfung_spip_berkas_versi (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 berkas_id UUID NOT NULL REFERENCES sdl_binfung_spip_berkas(id) ON DELETE RESTRICT,
 versi SMALLINT NOT NULL CHECK (versi BETWEEN 1 AND 20),
 catatan VARCHAR(500) NOT NULL DEFAULT '',
 filename VARCHAR(160) NOT NULL,
 tipe VARCHAR(8) NOT NULL CHECK (tipe IN ('pdf','jpg','png','docx','xlsx','pptx')),
 size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
 sha256 CHAR(64) NOT NULL,
 body BYTEA CHECK (body IS NULL OR substring(body FROM 1 FOR 4) = decode('53444c31', 'hex')),
 storage_key TEXT,
 uploaded_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_binfung_spip_berkas_versi_uq UNIQUE (berkas_id, versi),
 CONSTRAINT sdl_binfung_spip_berkas_versi_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL))
);
CREATE UNIQUE INDEX sdl_binfung_spip_berkas_versi_storage_key_uq ON sdl_binfung_spip_berkas_versi(storage_key) WHERE storage_key IS NOT NULL;

-- S11: riwayat kegiatan. Ringkasan disusun server; detail = {field: {lama, baru}} atau metadata berkas.
CREATE TABLE sdl_binfung_spip_riwayat (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 kegiatan_id UUID NOT NULL REFERENCES sdl_binfung_spip_kegiatan(id) ON DELETE RESTRICT,
 berkas_id UUID REFERENCES sdl_binfung_spip_berkas(id) ON DELETE RESTRICT,
 peristiwa VARCHAR(14) NOT NULL CHECK (peristiwa IN ('buat','ubah','tarik','berkas_tambah','berkas_versi','berkas_tarik')),
 ringkasan VARCHAR(300) NOT NULL,
 detail JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail) = 'object'),
 oleh UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sdl_binfung_spip_riwayat_idx ON sdl_binfung_spip_riwayat(kegiatan_id, id);

INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagbinfung.spip.read', 'Lihat data dukung SPIP Subbagbinfung'),
 ('subbagbinfung.spip.manage', 'Catat kegiatan data dukung SPIP beserta berkasnya'),
 ('subbagbinfung.spip.master', 'Kelola daftar organisasi, uraian, dan butir SPIP')
ON CONFLICT (permission_key) DO NOTHING;

-- S10: diberikan ke role BagRenmin yang SUDAH ADA. Pada database baru role belum ada saat migrasi berjalan;
-- seed-bagrenmin Express membawa permission yang sama.
INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key
  FROM sdl_roles r
  JOIN (VALUES
    ('br_op_subbagbinfung', 'subbagbinfung.spip.read'),
    ('br_op_subbagbinfung', 'subbagbinfung.spip.manage'),
    ('br_staf_subbagbinfung', 'subbagbinfung.spip.read'),
    ('br_staf_subbagbinfung', 'subbagbinfung.spip.manage'),
    ('br_kasubbagbinfung', 'subbagbinfung.spip.read'),
    ('br_kasubbagbinfung', 'subbagbinfung.spip.manage'),
    ('br_kasubbagbinfung', 'subbagbinfung.spip.master'),
    ('br_kabagrenmin', 'subbagbinfung.spip.read')
  ) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
