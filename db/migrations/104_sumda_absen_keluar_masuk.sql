-- R5H55 (2026-12-15): Subbagsumda — Absen tahap 3: register Keluar-Masuk, riwayat Sprin Luar Struktur, kejadian beku di arsip.
-- Dokumen: docs/R5H55-SUMDA-ABSEN-KELUAR-MASUK.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
-- (1) Kejadian (K1, K2): TANPA personel_id — kecocokan Master dihitung saat dibaca (R6). `kunci` = sidik sha256 isi asal
--     (dihitung Express, TIDAK berubah saat diedit, R19); unik di antara baris belum dihapus; impor memeriksa semua baris
--     termasuk yang dihapus (hapus lunak, R2), sehingga sheet kumulatif tidak membangkitkannya lagi.
-- (2) Sprin (K3): FK ke Master (RESTRICT); instansi '' = otomatis dari jabatan Master (R9); urutan tanggal TIDAK di-CHECK
--     (data impor yang salah disimpan dengan tanda, R3; formulir menolaknya).
-- (3) Arsip (K2): salinan beku kejadian per arsip 103; mutasi_id/p_id SENGAJA tanpa FK (pola 103).
-- Tanpa ALTER, tanpa permission baru (subbagsumda.absen.read/.manage dari 102). Penjaga safety.js menolak substring
-- "UPDATE ": FK tanpa klausa ON-UPDATE. Nomor 104: 103 = R5H53.

CREATE TABLE sdl_sumda_absen_mutasi (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 jenis VARCHAR(9) NOT NULL CHECK (jenis IN ('MASUK','KELUAR','PENSIUN','MENINGGAL','PTDH')),
 tmt DATE NOT NULL CHECK (tmt BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
 nama VARCHAR(200) NOT NULL DEFAULT '' CHECK (nama = btrim(nama)),
 pangkat VARCHAR(60) NOT NULL DEFAULT '' CHECK (pangkat = btrim(pangkat)),
 nomor VARCHAR(64) NOT NULL DEFAULT '' CHECK (nomor = btrim(nomor)),
 jabatan VARCHAR(200) NOT NULL DEFAULT '',
 keterangan VARCHAR(1000) NOT NULL DEFAULT '',
 no_tr VARCHAR(100) NOT NULL DEFAULT '',
 kunci CHAR(64) NOT NULL CHECK (kunci ~ '^[0-9a-f]{64}$'),
 sumber VARCHAR(6) NOT NULL CHECK (sumber IN ('manual','impor')),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 dihapus_at TIMESTAMPTZ,
 dihapus_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 CONSTRAINT sdl_sumda_absen_mutasi_identitas_check CHECK (nama <> '' OR nomor <> ''),
 CONSTRAINT sdl_sumda_absen_mutasi_hapus_check CHECK ((dihapus_at IS NULL) = (dihapus_by IS NULL))
);
CREATE UNIQUE INDEX sdl_sumda_absen_mutasi_kunci_uq ON sdl_sumda_absen_mutasi(kunci) WHERE dihapus_at IS NULL;
CREATE INDEX sdl_sumda_absen_mutasi_kunci_idx ON sdl_sumda_absen_mutasi(kunci);
CREATE INDEX sdl_sumda_absen_mutasi_tmt_idx ON sdl_sumda_absen_mutasi(tmt) WHERE dihapus_at IS NULL;
CREATE INDEX sdl_sumda_absen_mutasi_nomor_idx ON sdl_sumda_absen_mutasi(lower(nomor), tmt DESC, created_at DESC)
 WHERE dihapus_at IS NULL AND nomor <> '';

CREATE TABLE sdl_sumda_absen_sprin (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 personel_id UUID NOT NULL REFERENCES sdl_sumda_personel(id) ON DELETE RESTRICT,
 nomor VARCHAR(100) NOT NULL DEFAULT '' CHECK (nomor = btrim(nomor)),
 instansi VARCHAR(100) NOT NULL DEFAULT '' CHECK (instansi = btrim(instansi)),
 tmt_mulai DATE CHECK (tmt_mulai BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
 tmt_berakhir DATE CHECK (tmt_berakhir BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
 kunci CHAR(64) NOT NULL CHECK (kunci ~ '^[0-9a-f]{64}$'),
 sumber VARCHAR(6) NOT NULL CHECK (sumber IN ('manual','impor')),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 dihapus_at TIMESTAMPTZ,
 dihapus_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 CONSTRAINT sdl_sumda_absen_sprin_isi_check CHECK (nomor <> '' OR tmt_mulai IS NOT NULL),
 CONSTRAINT sdl_sumda_absen_sprin_hapus_check CHECK ((dihapus_at IS NULL) = (dihapus_by IS NULL))
);
CREATE UNIQUE INDEX sdl_sumda_absen_sprin_kunci_uq ON sdl_sumda_absen_sprin(kunci) WHERE dihapus_at IS NULL;
CREATE INDEX sdl_sumda_absen_sprin_kunci_idx ON sdl_sumda_absen_sprin(kunci);
CREATE INDEX sdl_sumda_absen_sprin_personel_idx ON sdl_sumda_absen_sprin(personel_id, tmt_mulai DESC NULLS LAST, created_at DESC)
 WHERE dihapus_at IS NULL;

CREATE TABLE sdl_sumda_absen_arsip_mutasi (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 arsip_id UUID NOT NULL REFERENCES sdl_sumda_absen_arsip(id) ON DELETE RESTRICT,
 urut INTEGER NOT NULL CHECK (urut BETWEEN 1 AND 5000),
 mutasi_id UUID NOT NULL,
 jenis VARCHAR(9) NOT NULL CHECK (jenis IN ('MASUK','KELUAR','PENSIUN','MENINGGAL','PTDH')),
 tmt DATE NOT NULL,
 nama VARCHAR(200) NOT NULL,
 pangkat VARCHAR(60) NOT NULL,
 nomor VARCHAR(64) NOT NULL,
 jabatan VARCHAR(200) NOT NULL,
 keterangan VARCHAR(1000) NOT NULL,
 no_tr VARCHAR(100) NOT NULL,
 cocok VARCHAR(11) NOT NULL CHECK (cocok IN ('aktif','tidak_ada','ambigu','tanpa_nomor')),
 p_id UUID,
 CONSTRAINT sdl_sumda_absen_arsip_mutasi_urut_uq UNIQUE (arsip_id, urut)
);
