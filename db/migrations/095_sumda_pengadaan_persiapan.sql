-- R5H51 bagian B (pemilik 2026-12-10): isian tahap Persiapan Paket Almatsus — SPH (daftar bebas), spesifikasi teknis,
-- HPS, durasi pengadaan; versi berkas PDF; catatan tahap yang ditandai selesai. Dokumen: docs/R5H51-SUMDA-ALMATSUS-PERSIAPAN.md.
-- Hanya CREATE TABLE/INDEX: tidak ada ALTER, UPDATE, atau DELETE. Semua FK ke paket RESTRICT; tidak ada CASCADE.

-- SPH: dihapus secara lunak (dihapus_at) supaya versi berkasnya tetap tercatat.
CREATE TABLE sdl_sumda_pengadaan_sph (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 paket_id UUID NOT NULL REFERENCES sdl_sumda_pengadaan(id) ON DELETE RESTRICT,
 penyedia VARCHAR(200) NOT NULL CHECK (length(btrim(penyedia)) BETWEEN 2 AND 200),
 nomor VARCHAR(100) NOT NULL DEFAULT '',
 tanggal DATE NOT NULL,
 nilai NUMERIC(18,0) NOT NULL CHECK (nilai >= 0 AND nilai < 1000000000000000),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 dihapus_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 dihapus_at TIMESTAMPTZ,
 CONSTRAINT sdl_sumda_pengadaan_sph_hapus_check CHECK ((dihapus_by IS NULL) = (dihapus_at IS NULL))
);
CREATE INDEX sdl_sumda_pengadaan_sph_idx ON sdl_sumda_pengadaan_sph(paket_id, created_at) WHERE dihapus_at IS NULL;

-- HPS dan durasi: satu baris per paket, dibuat saat pertama diisi. Keduanya tidak bisa dikosongkan lagi.
CREATE TABLE sdl_sumda_pengadaan_persiapan (
 paket_id UUID PRIMARY KEY REFERENCES sdl_sumda_pengadaan(id) ON DELETE RESTRICT,
 hps_nilai NUMERIC(18,0) CHECK (hps_nilai IS NULL OR (hps_nilai >= 0 AND hps_nilai < 1000000000000000)),
 durasi_mulai DATE,
 durasi_selesai DATE,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_sumda_pengadaan_persiapan_durasi_check CHECK (
   (durasi_mulai IS NULL AND durasi_selesai IS NULL) OR (durasi_mulai IS NOT NULL AND durasi_selesai >= durasi_mulai))
);

-- Versi berkas PDF butir Persiapan. Tidak pernah diubah atau dihapus; versi terbesar = terkini.
-- Isi tersegel SDL_EVIDENCE_KEY di body (mode db) ATAU objek RustFS di storage_key (mode s3, R6C), tidak pernah keduanya.
CREATE TABLE sdl_sumda_pengadaan_berkas (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 paket_id UUID NOT NULL REFERENCES sdl_sumda_pengadaan(id) ON DELETE RESTRICT,
 butir VARCHAR(8) NOT NULL CHECK (butir IN ('sph','spektek','hps')),
 sph_id UUID REFERENCES sdl_sumda_pengadaan_sph(id) ON DELETE RESTRICT,
 versi INTEGER NOT NULL CHECK (versi >= 1),
 filename VARCHAR(160) NOT NULL,
 size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
 sha256 CHAR(64) NOT NULL,
 body BYTEA CHECK (body IS NULL OR substring(body FROM 1 FOR 4) = decode('53444c31', 'hex')),
 storage_key TEXT,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_sumda_pengadaan_berkas_sph_check CHECK ((butir = 'sph') = (sph_id IS NOT NULL)),
 CONSTRAINT sdl_sumda_pengadaan_berkas_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL))
);
CREATE UNIQUE INDEX sdl_sumda_pengadaan_berkas_versi_uq ON sdl_sumda_pengadaan_berkas(paket_id, butir, versi) WHERE sph_id IS NULL;
CREATE UNIQUE INDEX sdl_sumda_pengadaan_berkas_sph_versi_uq ON sdl_sumda_pengadaan_berkas(sph_id, versi) WHERE sph_id IS NOT NULL;
CREATE INDEX sdl_sumda_pengadaan_berkas_idx ON sdl_sumda_pengadaan_berkas(paket_id, butir);
CREATE UNIQUE INDEX sdl_sumda_pengadaan_berkas_storage_key_uq ON sdl_sumda_pengadaan_berkas(storage_key) WHERE storage_key IS NOT NULL;

-- Tahap yang ditandai selesai (siapa, kapan). Paket lama tanpa baris: tahap < tahap aktif = selesai (data lama).
CREATE TABLE sdl_sumda_pengadaan_tahap_selesai (
 paket_id UUID NOT NULL REFERENCES sdl_sumda_pengadaan(id) ON DELETE RESTRICT,
 tahap SMALLINT NOT NULL CHECK (tahap BETWEEN 0 AND 3),
 selesai_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 selesai_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY (paket_id, tahap)
);
