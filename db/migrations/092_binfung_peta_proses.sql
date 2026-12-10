-- R5H49: Subbagbinfung — Peta Proses Bisnis (flowchart): judul + satu berkas berversi (PDF/PNG/JPG/WEBP).
-- Dokumen: docs/R5H49-BINFUNG-PETA-PROSES-BISNIS.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
-- Nomor 089 milik R5H46, 090 R5H47, 091 R5H48.
--
-- Tiga tabel baru, dua permission, dan grant ke role BagRenmin yang sudah ada. Tidak mengubah tabel lama. Hapus = disembunyikan
-- (soft); versi berkas dan riwayat hanya ditambah. Tidak ada hapus fisik di kode, jadi semua FK RESTRICT (tanpa CASCADE).
--
-- Penjaga safety.js menolak substring "UPDATE " di pernyataan mana pun, jadi FK di berkas ini tidak memakai
-- klausa ON-UPDATE dan deskripsi permission tidak memuat kata itu.

CREATE TABLE sdl_binfung_peta_proses (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 judul VARCHAR(300) NOT NULL CHECK (length(btrim(judul)) BETWEEN 3 AND 300),
 dihapus_at TIMESTAMPTZ,
 dihapus_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 dihapus_alasan VARCHAR(500) NOT NULL DEFAULT '',
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_binfung_peta_proses_hapus_check CHECK ((dihapus_at IS NULL) = (dihapus_by IS NULL))
);
CREATE INDEX sdl_binfung_peta_proses_daftar_idx ON sdl_binfung_peta_proses(updated_at DESC, id) WHERE dihapus_at IS NULL;

-- P5/P11: versi berkas. Isi tersegel SDL_EVIDENCE_KEY di body (mode db) ATAU objek RustFS di storage_key (mode s3, R6C) —
-- tidak pernah keduanya. Versi lama tidak pernah ditimpa atau dihapus.
CREATE TABLE sdl_binfung_peta_proses_versi (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 peta_id UUID NOT NULL REFERENCES sdl_binfung_peta_proses(id) ON DELETE RESTRICT,
 versi SMALLINT NOT NULL CHECK (versi BETWEEN 1 AND 20),
 catatan VARCHAR(500) NOT NULL DEFAULT '',
 filename VARCHAR(160) NOT NULL,
 tipe VARCHAR(4) NOT NULL CHECK (tipe IN ('pdf','png','jpg','webp')),
 size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
 sha256 CHAR(64) NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
 body BYTEA CHECK (body IS NULL OR substring(body FROM 1 FOR 4) = decode('53444c31', 'hex')),
 storage_key TEXT,
 uploaded_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_binfung_peta_proses_versi_uq UNIQUE (peta_id, versi),
 CONSTRAINT sdl_binfung_peta_proses_versi_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL))
);
CREATE UNIQUE INDEX sdl_binfung_peta_proses_versi_storage_key_uq ON sdl_binfung_peta_proses_versi(storage_key) WHERE storage_key IS NOT NULL;

-- P10: riwayat per peta. Ringkasan disusun server; detail = {field: {lama, baru}}.
CREATE TABLE sdl_binfung_peta_proses_riwayat (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 peta_id UUID NOT NULL REFERENCES sdl_binfung_peta_proses(id) ON DELETE RESTRICT,
 peristiwa VARCHAR(8) NOT NULL CHECK (peristiwa IN ('buat','ubah','versi','hapus')),
 ringkasan VARCHAR(300) NOT NULL,
 detail JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail) = 'object'),
 oleh UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sdl_binfung_peta_proses_riwayat_idx ON sdl_binfung_peta_proses_riwayat(peta_id, id);

INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagbinfung.peta_proses.read', 'Lihat peta proses bisnis Subbagbinfung'),
 ('subbagbinfung.peta_proses.manage', 'Unggah, ganti berkas, ubah judul, dan hapus peta proses bisnis')
ON CONFLICT (permission_key) DO NOTHING;

-- P9: diberikan ke role BagRenmin yang SUDAH ADA. Pada database baru role belum ada saat migrasi berjalan;
-- seed-bagrenmin Express membawa permission yang sama.
INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key
  FROM sdl_roles r
  JOIN (VALUES
    ('br_op_subbagbinfung', 'subbagbinfung.peta_proses.read'),
    ('br_op_subbagbinfung', 'subbagbinfung.peta_proses.manage'),
    ('br_staf_subbagbinfung', 'subbagbinfung.peta_proses.read'),
    ('br_staf_subbagbinfung', 'subbagbinfung.peta_proses.manage'),
    ('br_kasubbagbinfung', 'subbagbinfung.peta_proses.read'),
    ('br_kasubbagbinfung', 'subbagbinfung.peta_proses.manage'),
    ('br_kabagrenmin', 'subbagbinfung.peta_proses.read')
  ) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
