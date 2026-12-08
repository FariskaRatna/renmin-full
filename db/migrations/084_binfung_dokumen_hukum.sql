-- R5H41: Subbagbinfung — Dokumen Hukum (judul, tentang, materi pokok peraturan, lampiran berversi).
-- Dokumen: docs/R5H41-BINFUNG-DOKUMEN-HUKUM.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
--
-- Empat tabel baru, dua permission, dan grant ke role BagRenmin yang sudah ada. Tidak mengubah tabel lama.
-- K5/K6: tanpa alur; hapus = disembunyikan (soft) untuk dokumen maupun berkas. Versi berkas hanya DITAMBAH,
-- riwayat hanya ditambah. Tidak ada hapus fisik di kode, jadi semua FK RESTRICT (tanpa CASCADE).
--
-- Penjaga safety.js menolak substring "UPDATE " di pernyataan mana pun, jadi FK di berkas ini tidak memakai
-- klausa ON-UPDATE dan deskripsi permission tidak memuat kata itu.

CREATE TABLE sdl_binfung_dokumen_hukum (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 judul VARCHAR(300) NOT NULL CHECK (length(btrim(judul)) BETWEEN 3 AND 300),
 tentang VARCHAR(500) NOT NULL CHECK (length(btrim(tentang)) BETWEEN 3 AND 500),
 materi_pokok TEXT CHECK (materi_pokok IS NULL OR char_length(materi_pokok) BETWEEN 1 AND 20000),
 dihapus_at TIMESTAMPTZ,
 dihapus_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 dihapus_alasan VARCHAR(500) NOT NULL DEFAULT '',
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_binfung_dokumen_hukum_hapus_check CHECK ((dihapus_at IS NULL) = (dihapus_by IS NULL))
);
CREATE INDEX sdl_binfung_dokumen_hukum_aktif_idx ON sdl_binfung_dokumen_hukum(updated_at DESC, id) WHERE dihapus_at IS NULL;
CREATE INDEX sdl_binfung_dokumen_hukum_semua_idx ON sdl_binfung_dokumen_hukum(updated_at DESC, id);

-- K4: induk berkas per dokumen (tanpa isi); isi ada di tabel versi.
CREATE TABLE sdl_binfung_dokumen_hukum_lampiran (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 dokumen_id UUID NOT NULL REFERENCES sdl_binfung_dokumen_hukum(id) ON DELETE RESTRICT,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 dihapus_at TIMESTAMPTZ,
 dihapus_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 dihapus_alasan VARCHAR(500) NOT NULL DEFAULT '',
 CONSTRAINT sdl_binfung_dokumen_hukum_lampiran_hapus_check CHECK ((dihapus_at IS NULL) = (dihapus_by IS NULL))
);
CREATE INDEX sdl_binfung_dokumen_hukum_lampiran_idx ON sdl_binfung_dokumen_hukum_lampiran(dokumen_id, created_at);
CREATE INDEX sdl_binfung_dokumen_hukum_lampiran_aktif_idx ON sdl_binfung_dokumen_hukum_lampiran(dokumen_id) WHERE dihapus_at IS NULL;

-- K4: versi berkas. Isi tersegel SDL_EVIDENCE_KEY di kolom body (mode db) ATAU objek RustFS di storage_key
-- (mode s3, R6C) — tidak pernah keduanya. Versi lama tidak pernah ditimpa atau dihapus.
CREATE TABLE sdl_binfung_dokumen_hukum_lampiran_versi (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 lampiran_id UUID NOT NULL REFERENCES sdl_binfung_dokumen_hukum_lampiran(id) ON DELETE RESTRICT,
 versi SMALLINT NOT NULL CHECK (versi BETWEEN 1 AND 20),
 catatan VARCHAR(500) NOT NULL DEFAULT '',
 filename VARCHAR(160) NOT NULL,
 tipe VARCHAR(8) NOT NULL CHECK (tipe IN ('pdf','docx')),
 size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
 sha256 CHAR(64) NOT NULL,
 body BYTEA CHECK (body IS NULL OR substring(body FROM 1 FOR 4) = decode('53444c31', 'hex')),
 storage_key TEXT,
 uploaded_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_binfung_dokumen_hukum_lampiran_versi_uq UNIQUE (lampiran_id, versi),
 CONSTRAINT sdl_binfung_dokumen_hukum_lampiran_versi_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL))
);
CREATE UNIQUE INDEX sdl_binfung_dokumen_hukum_lampiran_versi_storage_key_uq ON sdl_binfung_dokumen_hukum_lampiran_versi(storage_key) WHERE storage_key IS NOT NULL;

-- K7: riwayat dokumen. Ringkasan disusun server; detail = {field: {lama, baru}} atau metadata berkas.
CREATE TABLE sdl_binfung_dokumen_hukum_riwayat (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 dokumen_id UUID NOT NULL REFERENCES sdl_binfung_dokumen_hukum(id) ON DELETE RESTRICT,
 lampiran_id UUID REFERENCES sdl_binfung_dokumen_hukum_lampiran(id) ON DELETE RESTRICT,
 peristiwa VARCHAR(16) NOT NULL CHECK (peristiwa IN ('buat','ubah','hapus','lamp_tambah','lamp_versi','lamp_hapus')),
 ringkasan VARCHAR(300) NOT NULL,
 detail JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail) = 'object'),
 oleh UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sdl_binfung_dokumen_hukum_riwayat_idx ON sdl_binfung_dokumen_hukum_riwayat(dokumen_id, id);

INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagbinfung.dokumen_hukum.read', 'Lihat Dokumen Hukum Subbagbinfung'),
 ('subbagbinfung.dokumen_hukum.manage', 'Tambah, ubah, dan hapus Dokumen Hukum beserta berkasnya')
ON CONFLICT (permission_key) DO NOTHING;

-- Diberikan ke role BagRenmin yang SUDAH ADA (R4: op/staf juga read, pola 080). Pada database baru role belum
-- ada saat migrasi berjalan; seed-bagrenmin Express membawa permission yang sama.
INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key
  FROM sdl_roles r
  JOIN (VALUES
    ('br_op_subbagbinfung', 'subbagbinfung.dokumen_hukum.read'),
    ('br_op_subbagbinfung', 'subbagbinfung.dokumen_hukum.manage'),
    ('br_staf_subbagbinfung', 'subbagbinfung.dokumen_hukum.read'),
    ('br_staf_subbagbinfung', 'subbagbinfung.dokumen_hukum.manage'),
    ('br_kasubbagbinfung', 'subbagbinfung.dokumen_hukum.read'),
    ('br_kasubbagbinfung', 'subbagbinfung.dokumen_hukum.manage'),
    ('br_kabagrenmin', 'subbagbinfung.dokumen_hukum.read')
  ) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
