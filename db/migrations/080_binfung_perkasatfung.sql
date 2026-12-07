-- R5H38: Subbagbinfung — Perkasatfung (Peraturan Satuan Fungsi), lingkup Densus (hierarki Perkadensus).
-- Dokumen: docs/R5H38-BINFUNG-PERKASATFUNG.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
--
-- Lima tabel baru, tiga permission, dan grant ke role BagRenmin yang sudah ada. Tidak mengubah tabel lama;
-- registry SOP lama (sdl_binfung_registry) dan datanya tidak disentuh (K2).
--
-- Prinsip pemilik (K11/K12/K14): tidak ada yang hilang. Tahapan dan lampiran hanya DITARIK (soft), versi
-- lampiran hanya DITAMBAH (kode tidak pernah mengubah/menghapus baris versi), riwayat hanya ditambah.
-- Satu-satunya hapus fisik: dokumen Konsep yang belum pernah punya tahapan (D1: riwayatnya ikut terhapus,
-- jejak tetap di sdl_audit_events).
--
-- Penjaga safety.js menolak substring "UPDATE " di pernyataan mana pun, jadi FK di berkas ini tidak memakai
-- klausa ON-UPDATE dan deskripsi permission tidak memuat kata itu.

CREATE TABLE sdl_binfung_perkasatfung (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 hierarki VARCHAR(16) NOT NULL DEFAULT 'perkadensus' CHECK (hierarki = 'perkadensus'),
 nomor VARCHAR(100) CHECK (nomor IS NULL OR length(btrim(nomor)) BETWEEN 1 AND 100),
 tahun SMALLINT CHECK (tahun BETWEEN 2000 AND 2100),
 tentang VARCHAR(300) NOT NULL CHECK (length(btrim(tentang)) BETWEEN 3 AND 300),
 rujukan TEXT CHECK (rujukan IS NULL OR char_length(rujukan) <= 4000),
 status VARCHAR(8) NOT NULL DEFAULT 'konsep' CHECK (status IN ('konsep','proses','sah')),
 disahkan_at TIMESTAMPTZ,
 disahkan_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_binfung_perkasatfung_sah_check CHECK ((status = 'sah') = (disahkan_at IS NOT NULL AND disahkan_by IS NOT NULL)),
 -- K6: Sah hanya dengan nomor dan tahun dari Stum.
 CONSTRAINT sdl_binfung_perkasatfung_sah_nomor_check CHECK (status <> 'sah' OR (nomor IS NOT NULL AND tahun IS NOT NULL))
);
-- K4: nomor + tahun unik per hierarki bila keduanya terisi; huruf besar/kecil dan spasi berlebih tidak membedakan.
CREATE UNIQUE INDEX sdl_binfung_perkasatfung_nomor_uq ON sdl_binfung_perkasatfung(hierarki, lower(regexp_replace(btrim(nomor), '\s+', ' ', 'g')), tahun) WHERE nomor IS NOT NULL AND tahun IS NOT NULL;
CREATE INDEX sdl_binfung_perkasatfung_status_idx ON sdl_binfung_perkasatfung(status, created_at DESC);
CREATE INDEX sdl_binfung_perkasatfung_tahun_idx ON sdl_binfung_perkasatfung(tahun);

-- K8/K9: tahapan Rapat Pembahasan (rapat) / Penyusunan Naskah (naskah). isian disiapkan untuk field per jenis
-- yang menyusul dari pemilik, tanpa migrasi tabel.
CREATE TABLE sdl_binfung_perkasatfung_tahap (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 perkasatfung_id UUID NOT NULL REFERENCES sdl_binfung_perkasatfung(id) ON DELETE RESTRICT,
 jenis VARCHAR(6) NOT NULL CHECK (jenis IN ('rapat','naskah')),
 nama VARCHAR(200) NOT NULL CHECK (length(btrim(nama)) BETWEEN 3 AND 200),
 tanggal DATE NOT NULL CHECK (tanggal BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'),
 catatan VARCHAR(4000) NOT NULL DEFAULT '',
 isian JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(isian) = 'object'),
 ditarik_at TIMESTAMPTZ,
 ditarik_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 ditarik_alasan VARCHAR(500) NOT NULL DEFAULT '',
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_binfung_perkasatfung_tahap_tarik_check CHECK ((ditarik_at IS NULL) = (ditarik_by IS NULL))
);
CREATE INDEX sdl_binfung_perkasatfung_tahap_idx ON sdl_binfung_perkasatfung_tahap(perkasatfung_id, tanggal, created_at);
CREATE INDEX sdl_binfung_perkasatfung_tahap_aktif_idx ON sdl_binfung_perkasatfung_tahap(perkasatfung_id) WHERE ditarik_at IS NULL;

-- K12: induk lampiran per tahapan (tanpa isi berkas); isi ada di tabel versi.
CREATE TABLE sdl_binfung_perkasatfung_lampiran (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tahap_id UUID NOT NULL REFERENCES sdl_binfung_perkasatfung_tahap(id) ON DELETE RESTRICT,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 ditarik_at TIMESTAMPTZ,
 ditarik_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 ditarik_alasan VARCHAR(500) NOT NULL DEFAULT '',
 CONSTRAINT sdl_binfung_perkasatfung_lampiran_tarik_check CHECK ((ditarik_at IS NULL) = (ditarik_by IS NULL))
);
CREATE INDEX sdl_binfung_perkasatfung_lampiran_idx ON sdl_binfung_perkasatfung_lampiran(tahap_id, created_at);
CREATE INDEX sdl_binfung_perkasatfung_lampiran_aktif_idx ON sdl_binfung_perkasatfung_lampiran(tahap_id) WHERE ditarik_at IS NULL;

-- K12: versi berkas. Isi tersegel SDL_EVIDENCE_KEY di kolom body (mode db) ATAU objek RustFS di storage_key
-- (mode s3, R6C) — tidak pernah keduanya. Versi lama tidak pernah ditimpa atau dihapus.
CREATE TABLE sdl_binfung_perkasatfung_lampiran_versi (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 lampiran_id UUID NOT NULL REFERENCES sdl_binfung_perkasatfung_lampiran(id) ON DELETE RESTRICT,
 versi SMALLINT NOT NULL CHECK (versi BETWEEN 1 AND 20),
 catatan VARCHAR(500) NOT NULL DEFAULT '',
 filename VARCHAR(160) NOT NULL,
 size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
 sha256 CHAR(64) NOT NULL,
 body BYTEA CHECK (body IS NULL OR substring(body FROM 1 FOR 4) = decode('53444c31', 'hex')),
 storage_key TEXT,
 uploaded_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_binfung_perkasatfung_lampiran_versi_uq UNIQUE (lampiran_id, versi),
 CONSTRAINT sdl_binfung_perkasatfung_lampiran_versi_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL))
);
CREATE UNIQUE INDEX sdl_binfung_perkasatfung_lampiran_versi_storage_key_uq ON sdl_binfung_perkasatfung_lampiran_versi(storage_key) WHERE storage_key IS NOT NULL;

-- K14: riwayat dokumen (tab Riwayat). Ringkasan disusun server; detail = {field: {lama, baru}}.
CREATE TABLE sdl_binfung_perkasatfung_riwayat (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 perkasatfung_id UUID NOT NULL REFERENCES sdl_binfung_perkasatfung(id) ON DELETE CASCADE,
 tahap_id UUID REFERENCES sdl_binfung_perkasatfung_tahap(id) ON DELETE RESTRICT,
 lampiran_id UUID REFERENCES sdl_binfung_perkasatfung_lampiran(id) ON DELETE RESTRICT,
 peristiwa VARCHAR(16) NOT NULL CHECK (peristiwa IN ('buat','ubah','tahap_tambah','tahap_ubah','tahap_tarik','lamp_tambah','lamp_versi','lamp_tarik','sahkan')),
 ringkasan VARCHAR(300) NOT NULL,
 detail JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail) = 'object'),
 oleh UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sdl_binfung_perkasatfung_riwayat_idx ON sdl_binfung_perkasatfung_riwayat(perkasatfung_id, id);

INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagbinfung.perkasatfung.read', 'Lihat Perkasatfung (Peraturan Satuan Fungsi) Subbagbinfung'),
 ('subbagbinfung.perkasatfung.manage', 'Susun dan kelola Perkasatfung beserta tahapan dan lampirannya'),
 ('subbagbinfung.perkasatfung.sahkan', 'Sahkan Perkasatfung (final, tidak dapat dibuka kembali)')
ON CONFLICT (permission_key) DO NOTHING;

-- Diberikan ke role BagRenmin yang SUDAH ADA. Pada database baru role belum ada saat migrasi
-- berjalan; seed-bagrenmin Express membawa permission yang sama.
INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key
  FROM sdl_roles r
  JOIN (VALUES
    ('br_op_subbagbinfung', 'subbagbinfung.perkasatfung.read'),
    ('br_op_subbagbinfung', 'subbagbinfung.perkasatfung.manage'),
    ('br_staf_subbagbinfung', 'subbagbinfung.perkasatfung.read'),
    ('br_staf_subbagbinfung', 'subbagbinfung.perkasatfung.manage'),
    ('br_kasubbagbinfung', 'subbagbinfung.perkasatfung.read'),
    ('br_kasubbagbinfung', 'subbagbinfung.perkasatfung.manage'),
    ('br_kasubbagbinfung', 'subbagbinfung.perkasatfung.sahkan'),
    ('br_kabagrenmin', 'subbagbinfung.perkasatfung.read')
  ) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
