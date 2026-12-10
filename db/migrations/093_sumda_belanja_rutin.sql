-- R5H50: Subbagsumda Pengadaan, Belanja Rutin (RPD per item per tahun anggaran).
--
-- Keputusan pemilik sistem (2026-12-10), docs/R5H50-SUMDA-PENGADAAN-RUTIN.md:
--   * Acuan: tabel I "BELANJA RUTIN PENGADAAN" di RPD_PENGADAAN_DENSUS_2027.xlsx.
--   * Tiap item: kategori (5, ikut Excel), uraian, no kontrak, volume/satuan, pagu RKAKL, nilai kontrak,
--     dan 12 bulan berisi rencana DAN realisasi. Total RPD = jumlah rencana; sisa pagu = pagu - total RPD
--     (dihitung server, tidak disimpan; boleh negatif, ditandai "melebihi pagu").
--   * Satu PDF kontrak opsional per item: isi tersegel SDL_EVIDENCE_KEY di kolom body (mode db) ATAU
--     objek RustFS di storage_key (mode s3, R6C), tidak pernah keduanya.
--   * Hak memakai permission pengadaan R5H36 (076): tidak ada permission atau grant baru.
--
-- Hanya CREATE TABLE/INDEX. Tabel paket R5H36 tidak disentuh. Satu-satunya CASCADE: baris bulan ikut
-- terhapus bersama itemnya (bulan tidak bermakna tanpa item; hapus item dijaga aplikasi: realisasi harus 0).
--
-- EXPRESS SAJA.

CREATE TABLE sdl_sumda_rutin_item (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tahun SMALLINT NOT NULL CHECK (tahun BETWEEN 2000 AND 2100),
 urut INTEGER NOT NULL CHECK (urut BETWEEN 1 AND 9999),
 kategori VARCHAR(16) NOT NULL CHECK (kategori IN ('PEMELIHARAAN','SEWA','ATK','KONSUMSI_TAHANAN','BAHAN')),
 uraian VARCHAR(300) NOT NULL CHECK (length(uraian) BETWEEN 3 AND 300 AND uraian = btrim(uraian) AND uraian !~ '\s{2}'),
 uraian_norm VARCHAR(300) GENERATED ALWAYS AS (lower(uraian)) STORED,
 no_kontrak VARCHAR(100) NOT NULL DEFAULT '',
 volume NUMERIC(14,3) CHECK (volume IS NULL OR volume >= 0),
 satuan VARCHAR(20) NOT NULL DEFAULT '',
 pagu NUMERIC(18,0) NOT NULL CHECK (pagu >= 0 AND pagu < 1000000000000000),
 nilai_kontrak NUMERIC(18,0) CHECK (nilai_kontrak IS NULL OR (nilai_kontrak >= 0 AND nilai_kontrak < 1000000000000000)),
 catatan VARCHAR(1000) NOT NULL DEFAULT '',
 filename VARCHAR(160),
 size_bytes INTEGER CHECK (size_bytes BETWEEN 1 AND 5242880),
 sha256 CHAR(64),
 body BYTEA CHECK (body IS NULL OR substring(body FROM 1 FOR 4) = decode('53444c31', 'hex')),
 storage_key TEXT,
 berkas_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 berkas_at TIMESTAMPTZ,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_sumda_rutin_item_uraian_uq UNIQUE (tahun, uraian_norm),
 CONSTRAINT sdl_sumda_rutin_item_berkas_check CHECK (
   (sha256 IS NULL AND filename IS NULL AND size_bytes IS NULL AND berkas_by IS NULL AND berkas_at IS NULL)
   OR (sha256 IS NOT NULL AND filename IS NOT NULL AND size_bytes IS NOT NULL AND berkas_by IS NOT NULL AND berkas_at IS NOT NULL)),
 CONSTRAINT sdl_sumda_rutin_item_payload_check CHECK (
   (sha256 IS NULL AND body IS NULL AND storage_key IS NULL)
   OR (sha256 IS NOT NULL AND (body IS NULL) <> (storage_key IS NULL)))
);
CREATE INDEX sdl_sumda_rutin_item_urut_idx ON sdl_sumda_rutin_item(tahun, urut, uraian_norm);
CREATE UNIQUE INDEX sdl_sumda_rutin_item_storage_key_uq ON sdl_sumda_rutin_item(storage_key) WHERE storage_key IS NOT NULL;

-- Rencana dan realisasi per bulan. Setiap item punya tepat 12 baris (dibuat aplikasi dalam transaksi yang sama).
CREATE TABLE sdl_sumda_rutin_bulan (
 item_id UUID NOT NULL REFERENCES sdl_sumda_rutin_item(id) ON DELETE CASCADE,
 bulan SMALLINT NOT NULL CHECK (bulan BETWEEN 1 AND 12),
 rencana NUMERIC(18,0) NOT NULL DEFAULT 0 CHECK (rencana >= 0 AND rencana < 1000000000000000),
 realisasi NUMERIC(18,0) NOT NULL DEFAULT 0 CHECK (realisasi >= 0 AND realisasi < 1000000000000000),
 PRIMARY KEY (item_id, bulan)
);
