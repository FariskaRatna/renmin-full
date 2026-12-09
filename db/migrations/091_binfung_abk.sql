-- R5H48: Subbagbinfung — ABK: snapshot impor Rekapitulasi SI ABK (per kesatuan) beserta Excel aslinya.
-- Dokumen: docs/R5H48-BINFUNG-ABK.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
-- Nomor 089 milik R5H46 Kendaraan Dinas (branch terpisah), 090 milik R5H47 SPIP.
--
-- Dua tabel baru, dua permission, dan grant ke role BagRenmin yang sudah ada. Tidak mengubah tabel lama: register
-- manual kind=abk di sdl_binfung_registry tetap utuh (A10, hanya tidak tampil lagi di aplikasi). Snapshot tidak pernah
-- diubah isinya; salah impor = snapshot ditarik (soft). Tidak ada hapus fisik, jadi FK RESTRICT (tanpa CASCADE).
--
-- Penjaga safety.js menolak substring "UPDATE " di pernyataan mana pun, jadi FK di berkas ini tidak memakai
-- klausa ON-UPDATE dan deskripsi permission tidak memuat kata itu.

-- A2/A11: satu snapshot per impor yang disimpan. Excel asli tersegel SDL_EVIDENCE_KEY di body (mode db) ATAU objek
-- RustFS di storage_key (mode s3, R6C) — tidak pernah keduanya.
CREATE TABLE sdl_binfung_abk_impor (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 judul VARCHAR(200) NOT NULL DEFAULT '',
 sheet VARCHAR(31) NOT NULL CHECK (length(btrim(sheet)) BETWEEN 1 AND 31),
 periode_teks VARCHAR(40) NOT NULL CHECK (length(btrim(periode_teks)) BETWEEN 1 AND 40),
 periode_awal DATE NOT NULL,
 periode_akhir DATE NOT NULL,
 tahun SMALLINT NOT NULL CHECK (tahun BETWEEN 2000 AND 2100),
 total_kesatuan VARCHAR(150) NOT NULL,
 total_beban_kerja NUMERIC(20,4) NOT NULL CHECK (total_beban_kerja >= 0),
 total_jumlah_waktu NUMERIC(20,4) NOT NULL CHECK (total_jumlah_waktu >= 0),
 total_jumlah_input INTEGER NOT NULL CHECK (total_jumlah_input BETWEEN 0 AND 10000000),
 total_dsp INTEGER NOT NULL CHECK (total_dsp BETWEEN 0 AND 10000000),
 total_persentase NUMERIC(12,6) CHECK (total_persentase BETWEEN 0 AND 100),
 jumlah_baris SMALLINT NOT NULL CHECK (jumlah_baris BETWEEN 1 AND 1000),
 jumlah_kelompok SMALLINT NOT NULL CHECK (jumlah_kelompok BETWEEN 0 AND 50),
 jumlah_peringatan SMALLINT NOT NULL DEFAULT 0 CHECK (jumlah_peringatan >= 0),
 filename VARCHAR(160) NOT NULL,
 size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
 sha256 CHAR(64) NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
 body BYTEA CHECK (body IS NULL OR substring(body FROM 1 FOR 4) = decode('53444c31', 'hex')),
 storage_key TEXT,
 ditarik_at TIMESTAMPTZ,
 ditarik_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 ditarik_alasan VARCHAR(500) NOT NULL DEFAULT '',
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 CONSTRAINT sdl_binfung_abk_impor_periode_check CHECK (periode_awal <= periode_akhir AND tahun = EXTRACT(YEAR FROM periode_akhir)),
 CONSTRAINT sdl_binfung_abk_impor_total_persen_check CHECK ((total_persentase IS NULL) = (total_dsp = 0)),
 CONSTRAINT sdl_binfung_abk_impor_tarik_check CHECK ((ditarik_at IS NULL) = (ditarik_by IS NULL)),
 CONSTRAINT sdl_binfung_abk_impor_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL))
);
CREATE UNIQUE INDEX sdl_binfung_abk_impor_storage_key_uq ON sdl_binfung_abk_impor(storage_key) WHERE storage_key IS NOT NULL;
-- K4: berkas identik tidak boleh menjadi dua snapshot aktif.
CREATE UNIQUE INDEX sdl_binfung_abk_impor_sha256_aktif_uq ON sdl_binfung_abk_impor(sha256) WHERE ditarik_at IS NULL;
CREATE INDEX sdl_binfung_abk_impor_daftar_idx ON sdl_binfung_abk_impor(periode_akhir DESC, created_at DESC);

-- A6: baris per kesatuan. Persentase disimpan dari Excel (pecahan, bisa > 1); NULL bila DSP 0 (K6).
CREATE TABLE sdl_binfung_abk_baris (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 impor_id UUID NOT NULL REFERENCES sdl_binfung_abk_impor(id) ON DELETE RESTRICT,
 urut SMALLINT NOT NULL CHECK (urut BETWEEN 1 AND 1000),
 baris_excel INTEGER NOT NULL CHECK (baris_excel >= 1),
 kelompok VARCHAR(100) NOT NULL DEFAULT '',
 kelompok_urut SMALLINT NOT NULL CHECK (kelompok_urut BETWEEN 0 AND 50),
 nomor SMALLINT CHECK (nomor BETWEEN 1 AND 999),
 kesatuan VARCHAR(150) NOT NULL CHECK (length(btrim(kesatuan)) BETWEEN 1 AND 150),
 beban_kerja NUMERIC(20,4) NOT NULL CHECK (beban_kerja >= 0),
 jumlah_waktu NUMERIC(20,4) NOT NULL CHECK (jumlah_waktu >= 0),
 jumlah_input INTEGER NOT NULL CHECK (jumlah_input BETWEEN 0 AND 10000000),
 dsp INTEGER NOT NULL CHECK (dsp BETWEEN 0 AND 10000000),
 persentase NUMERIC(12,6) CHECK (persentase BETWEEN 0 AND 100),
 CONSTRAINT sdl_binfung_abk_baris_persen_check CHECK ((persentase IS NULL) = (dsp = 0)),
 CONSTRAINT sdl_binfung_abk_baris_urut_uq UNIQUE (impor_id, urut)
);
CREATE UNIQUE INDEX sdl_binfung_abk_baris_kesatuan_uq ON sdl_binfung_abk_baris(impor_id, lower(kesatuan));
CREATE INDEX sdl_binfung_abk_baris_persen_idx ON sdl_binfung_abk_baris(impor_id, persentase);

INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagbinfung.abk.read', 'Lihat rekap ABK Subbagbinfung'),
 ('subbagbinfung.abk.impor', 'Impor rekap ABK dari Excel SI ABK dan hapus hasil impor')
ON CONFLICT (permission_key) DO NOTHING;

-- A9: diberikan ke role BagRenmin yang SUDAH ADA. Pada database baru role belum ada saat migrasi berjalan;
-- seed-bagrenmin Express membawa permission yang sama.
INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key
  FROM sdl_roles r
  JOIN (VALUES
    ('br_op_subbagbinfung', 'subbagbinfung.abk.read'),
    ('br_op_subbagbinfung', 'subbagbinfung.abk.impor'),
    ('br_staf_subbagbinfung', 'subbagbinfung.abk.read'),
    ('br_staf_subbagbinfung', 'subbagbinfung.abk.impor'),
    ('br_kasubbagbinfung', 'subbagbinfung.abk.read'),
    ('br_kasubbagbinfung', 'subbagbinfung.abk.impor'),
    ('br_kabagrenmin', 'subbagbinfung.abk.read')
  ) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
