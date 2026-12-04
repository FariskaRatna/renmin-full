-- R5H36: Subbagsumda — Pengadaan barang dan jasa (ruang kerja Pengadaan, R5H35).
-- Dokumen: docs/R5H36-SUMDA-PENGADAAN.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
--
-- Empat tabel baru, dua permission, dan grant ke role BagRenmin yang sudah ada.
-- Tidak mengubah tabel lama. Alur mengikuti mockup pemilik docs/reference/sumda-pengadaan.html:
-- paket -> tahapan/progres -> dokumen (+PDF) -> serah terima (Selesai).
--
-- Penjaga safety.js menolak substring "UPDATE " di pernyataan mana pun, jadi FK di berkas ini
-- tidak memakai klausa ON-UPDATE dan deskripsi permission tidak memuat kata itu.

-- Penghitung nomor ADA-YYYY-NNN, satu baris per tahun (pola 039_surat_nomor_urut.sql):
-- INSERT ... ON CONFLICT(tahun) DO-UPDATE ... RETURNING mengambil row lock, jadi dua registrasi
-- bersamaan tidak pernah mendapat nomor yang sama; rollback ikut membatalkan kenaikan.
CREATE TABLE sdl_sumda_pengadaan_nomor (
 tahun SMALLINT PRIMARY KEY CHECK (tahun BETWEEN 2000 AND 2100),
 nomor_terakhir INTEGER NOT NULL DEFAULT 1 CHECK (nomor_terakhir > 0),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sdl_sumda_pengadaan (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tahun SMALLINT NOT NULL CHECK (tahun BETWEEN 2000 AND 2100),
 urut INTEGER NOT NULL CHECK (urut >= 1),
 nomor VARCHAR(16) NOT NULL CHECK (nomor ~ '^ADA-[0-9]{4}-[0-9]{3,}$'),
 nama VARCHAR(200) NOT NULL CHECK (length(btrim(nama)) BETWEEN 3 AND 200),
 jenis VARCHAR(6) NOT NULL CHECK (jenis IN ('Barang','Jasa')),
 referensi_ren VARCHAR(200) NOT NULL CHECK (length(btrim(referensi_ren)) BETWEEN 2 AND 200),
 nilai NUMERIC(18,0) NOT NULL CHECK (nilai >= 0 AND nilai < 1000000000000000),
 penanggung_jawab VARCHAR(200) NOT NULL CHECK (length(btrim(penanggung_jawab)) BETWEEN 2 AND 200),
 penyedia VARCHAR(200) NOT NULL DEFAULT '',
 tanggal_mulai DATE,
 target_selesai DATE NOT NULL,
 catatan VARCHAR(2000) NOT NULL DEFAULT '',
 tahap SMALLINT NOT NULL DEFAULT 0 CHECK (tahap BETWEEN 0 AND 4),
 fisik SMALLINT NOT NULL DEFAULT 0 CHECK (fisik BETWEEN 0 AND 100),
 status VARCHAR(10) NOT NULL DEFAULT 'Persiapan' CHECK (status IN ('Persiapan','Berjalan','Tertunda','Selesai','Dibatalkan')),
 tanggal_serah_terima DATE,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_sumda_pengadaan_nomor_uq UNIQUE (nomor),
 CONSTRAINT sdl_sumda_pengadaan_urut_uq UNIQUE (tahun, urut),
 CONSTRAINT sdl_sumda_pengadaan_target_check CHECK (tanggal_mulai IS NULL OR target_selesai >= tanggal_mulai),
 -- Selesai hanya lewat serah terima: tahap 4, fisik 100, tanggal serah terima terisi (mockup handoverForm).
 CONSTRAINT sdl_sumda_pengadaan_selesai_check CHECK ((status = 'Selesai') = (tahap = 4 AND tanggal_serah_terima IS NOT NULL)),
 CONSTRAINT sdl_sumda_pengadaan_selesai_fisik_check CHECK (status <> 'Selesai' OR fisik = 100),
 -- Pembatalan wajib disertai alasan (mockup progressForm): alasan disimpan sebagai catatan.
 CONSTRAINT sdl_sumda_pengadaan_batal_check CHECK (status <> 'Dibatalkan' OR length(btrim(catatan)) >= 3)
);
CREATE INDEX sdl_sumda_pengadaan_status_idx ON sdl_sumda_pengadaan(status, target_selesai);
CREATE INDEX sdl_sumda_pengadaan_urut_idx ON sdl_sumda_pengadaan(tahun DESC, urut DESC);
CREATE INDEX sdl_sumda_pengadaan_aktif_idx ON sdl_sumda_pengadaan(target_selesai) WHERE status NOT IN ('Selesai','Dibatalkan');

-- Dokumen paket: metadata wajib, PDF opsional (0 atau 1 per dokumen). Isi tersegel SDL_EVIDENCE_KEY
-- di kolom body (mode db) ATAU objek RustFS di storage_key (mode s3, R6C) — tidak pernah keduanya.
CREATE TABLE sdl_sumda_pengadaan_dokumen (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 paket_id UUID NOT NULL REFERENCES sdl_sumda_pengadaan(id) ON DELETE RESTRICT,
 nama VARCHAR(200) NOT NULL CHECK (length(btrim(nama)) BETWEEN 3 AND 200),
 nomor VARCHAR(100) NOT NULL DEFAULT '',
 jenis VARCHAR(12) NOT NULL CHECK (jenis IN ('PERSIAPAN','PEMILIHAN','KONTRAK','PELAKSANAAN','SERAH_TERIMA','LAINNYA')),
 tanggal DATE NOT NULL,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 filename VARCHAR(160),
 size_bytes INTEGER CHECK (size_bytes BETWEEN 1 AND 5242880),
 sha256 CHAR(64),
 body BYTEA CHECK (body IS NULL OR substring(body FROM 1 FOR 4) = decode('53444c31', 'hex')),
 storage_key TEXT,
 berkas_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 berkas_at TIMESTAMPTZ,
 CONSTRAINT sdl_sumda_pengadaan_dokumen_berkas_check CHECK (
   (sha256 IS NULL AND filename IS NULL AND size_bytes IS NULL AND berkas_by IS NULL AND berkas_at IS NULL)
   OR (sha256 IS NOT NULL AND filename IS NOT NULL AND size_bytes IS NOT NULL AND berkas_by IS NOT NULL AND berkas_at IS NOT NULL)),
 CONSTRAINT sdl_sumda_pengadaan_dokumen_payload_check CHECK (
   (sha256 IS NULL AND body IS NULL AND storage_key IS NULL)
   OR (sha256 IS NOT NULL AND (body IS NULL) <> (storage_key IS NULL)))
);
CREATE INDEX sdl_sumda_pengadaan_dokumen_idx ON sdl_sumda_pengadaan_dokumen(paket_id, tanggal, created_at);
CREATE INDEX sdl_sumda_pengadaan_dokumen_register_idx ON sdl_sumda_pengadaan_dokumen(tanggal DESC, created_at DESC);
CREATE INDEX sdl_sumda_pengadaan_dokumen_bast_idx ON sdl_sumda_pengadaan_dokumen(paket_id) WHERE jenis = 'SERAH_TERIMA' AND sha256 IS NOT NULL;
CREATE UNIQUE INDEX sdl_sumda_pengadaan_dokumen_storage_key_uq ON sdl_sumda_pengadaan_dokumen(storage_key) WHERE storage_key IS NOT NULL;

-- Riwayat aktivitas paket (tab "Riwayat Aktivitas" mockup). Ringkasan disusun server, bukan teks klien.
CREATE TABLE sdl_sumda_pengadaan_riwayat (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 paket_id UUID NOT NULL REFERENCES sdl_sumda_pengadaan(id) ON DELETE CASCADE,
 peristiwa VARCHAR(16) NOT NULL CHECK (peristiwa IN ('registrasi','ubah','progres','serah_terima','dokumen_tambah','berkas_unggah','dokumen_hapus')),
 ringkasan VARCHAR(300) NOT NULL,
 catatan VARCHAR(2000) NOT NULL DEFAULT '',
 oleh UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sdl_sumda_pengadaan_riwayat_idx ON sdl_sumda_pengadaan_riwayat(paket_id, id);

INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagsumda.pengadaan.read', 'Lihat paket dan dokumen pengadaan barang/jasa Subbagsumda'),
 ('subbagsumda.pengadaan.manage', 'Catat dan kelola paket pengadaan barang/jasa Subbagsumda')
ON CONFLICT (permission_key) DO NOTHING;

-- Diberikan ke role BagRenmin yang SUDAH ADA. Pada database baru role belum ada saat migrasi
-- berjalan; seed-bagrenmin Express membawa permission yang sama.
INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key
  FROM sdl_roles r
  JOIN (VALUES
    ('br_op_subbagsumda', 'subbagsumda.pengadaan.read'),
    ('br_op_subbagsumda', 'subbagsumda.pengadaan.manage'),
    ('br_staf_subbagsumda', 'subbagsumda.pengadaan.read'),
    ('br_staf_subbagsumda', 'subbagsumda.pengadaan.manage'),
    ('br_kasubbagsumda', 'subbagsumda.pengadaan.read'),
    ('br_kasubbagsumda', 'subbagsumda.pengadaan.manage'),
    ('br_kabagrenmin', 'subbagsumda.pengadaan.read')
  ) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
