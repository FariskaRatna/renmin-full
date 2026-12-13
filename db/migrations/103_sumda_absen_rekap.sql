-- R5H53 (2026-12-13): Subbagsumda — Absen tahap 2 (lima rekap + tutup buku bulanan).
-- Dokumen: docs/R5H53-SUMDA-ABSEN-REKAP.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
-- (1) Tiga isian bagian formasi (K1–K3). kelompok NULL = "otomatis dari nama" (dihitung Express, absen-rekap.js
--     kelompokBawaan), sehingga tidak ada pengisian data di migrasi dan bagian baru dari impor otomatis benar (R1).
--     Penjaga safety.js memecah klausa ALTER per koma: CHECK di sini sengaja tanpa koma (BETWEEN, regex, cardinality;
--     preseden 075). Aturan per elemen alias (2-60, rapat, unik lintas bagian) ditegakkan aplikasi di bawah kunci formasi (R2).
-- (2) DSP resmi per golongan rekap (K1, T9): 13 baris tetap, dsp NULL = belum diisi. Terpisah dari sdl_sumda_dsp (UKP).
-- (3) Arsip tutup buku (K4, K9): kepala + baris nominatif beku. Aplikasi hanya pernah menandai versi lama
--     (aktif=false, diganti_*). Tanpa hapus fisik; FK RESTRICT; tanpa CASCADE. b_id/f_id/p_id SENGAJA tanpa FK:
--     arsip harus utuh walau bagian/jabatan/personel kelak dihapus. Nama kolom baris = kolom CTE `baris` (absen-tempat.js).
-- Tanpa permission baru (subbagsumda.absen.read/.manage dari 102). Penjaga safety.js menolak substring "UPDATE ":
-- FK tanpa klausa ON-UPDATE. Nomor 103: 102 = R5H52.

ALTER TABLE sdl_sumda_absen_bagian
  ADD COLUMN dsp_resmi INTEGER CHECK (dsp_resmi BETWEEN 0 AND 99999),
  ADD COLUMN kelompok VARCHAR(13) CHECK (kelompok ~ '^(Bag/Dit|Satgaswil|Luar Struktur)$'),
  ADD COLUMN alias TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(alias) <= 5);

CREATE TABLE sdl_sumda_absen_dsp_golongan (
 golongan VARCHAR(10) PRIMARY KEY CHECK (golongan IN ('IRJEN','BRIGJEN','KOMBES','AKBP','KOMPOL','AKP','IPTU_IPDA',
   'BINTARA','TAMTAMA','PNS_IV','PNS_III','PNS_II','PNS_I')),
 urutan SMALLINT NOT NULL UNIQUE CHECK (urutan BETWEEN 1 AND 13),
 dsp INTEGER CHECK (dsp BETWEEN 0 AND 99999),
 updated_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_at TIMESTAMPTZ,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 CONSTRAINT sdl_sumda_absen_dsp_golongan_pengubah_check CHECK ((updated_by IS NULL) = (updated_at IS NULL))
);
INSERT INTO sdl_sumda_absen_dsp_golongan(golongan, urutan) VALUES
 ('IRJEN', 1), ('BRIGJEN', 2), ('KOMBES', 3), ('AKBP', 4), ('KOMPOL', 5), ('AKP', 6), ('IPTU_IPDA', 7),
 ('BINTARA', 8), ('TAMTAMA', 9), ('PNS_IV', 10), ('PNS_III', 11), ('PNS_II', 12), ('PNS_I', 13)
ON CONFLICT (golongan) DO NOTHING;

CREATE TABLE sdl_sumda_absen_arsip (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 -- Hari pertama bulan (YYYY-MM-01).
 periode DATE NOT NULL CHECK (EXTRACT(DAY FROM periode) = 1 AND periode BETWEEN DATE '2020-01-01' AND DATE '2100-12-01'),
 versi SMALLINT NOT NULL CHECK (versi BETWEEN 1 AND 20),
 aktif BOOLEAN NOT NULL DEFAULT TRUE,
 alasan VARCHAR(500) NOT NULL DEFAULT '',
 jumlah_baris INTEGER NOT NULL CHECK (jumlah_baris BETWEEN 0 AND 40000),
 rumus_versi SMALLINT NOT NULL CHECK (rumus_versi >= 1),
 parameter JSONB NOT NULL CHECK (jsonb_typeof(parameter) = 'object'),
 rekap JSONB NOT NULL CHECK (jsonb_typeof(rekap) = 'object'),
 ditutup_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 ditutup_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 diganti_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 diganti_at TIMESTAMPTZ,
 -- K4: tutup ulang (versi >= 2) wajib beralasan 10-500.
 CONSTRAINT sdl_sumda_absen_arsip_alasan_check CHECK (versi = 1 OR length(btrim(alasan)) BETWEEN 10 AND 500),
 CONSTRAINT sdl_sumda_absen_arsip_diganti_check CHECK ((aktif = (diganti_at IS NULL)) AND ((diganti_at IS NULL) = (diganti_by IS NULL))),
 CONSTRAINT sdl_sumda_absen_arsip_versi_uq UNIQUE (periode, versi)
);
-- K11: satu arsip aktif per periode (dua tutup buku serentak -> satu 23505 -> 409).
CREATE UNIQUE INDEX sdl_sumda_absen_arsip_aktif_uq ON sdl_sumda_absen_arsip(periode) WHERE aktif;

CREATE TABLE sdl_sumda_absen_arsip_baris (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 arsip_id UUID NOT NULL REFERENCES sdl_sumda_absen_arsip(id) ON DELETE RESTRICT,
 urut INTEGER NOT NULL CHECK (urut BETWEEN 1 AND 40000),
 keadaan VARCHAR(6) NOT NULL CHECK (keadaan IN ('terisi','lowong','lebih','luar')),
 slot INTEGER CHECK (slot >= 1),
 grup SMALLINT NOT NULL CHECK (grup IN (0, 1, 2)),
 b_id UUID,
 b_nama VARCHAR(200) NOT NULL DEFAULT '',
 b_singkat VARCHAR(31) NOT NULL DEFAULT '',
 b_urut INTEGER NOT NULL DEFAULT 0,
 f_id UUID,
 f_urut INTEGER,
 jabatan VARCHAR(200) NOT NULL DEFAULT '',
 nivelering VARCHAR(100) NOT NULL DEFAULT '',
 p_id UUID,
 nama VARCHAR(200),
 jenis VARCHAR(8),
 pangkat VARCHAR(200),
 pangkat_label VARCHAR(200),
 nrp VARCHAR(64),
 nip VARCHAR(64),
 tanda VARCHAR(12),
 status_penugasan VARCHAR(30),
 jabatan_lama VARCHAR(200),
 unit_master VARCHAR(200),
 kel SMALLINT NOT NULL DEFAULT 0,
 nil SMALLINT NOT NULL DEFAULT 0,
 CONSTRAINT sdl_sumda_absen_arsip_baris_orang_check CHECK ((p_id IS NULL) = (keadaan = 'lowong')),
 CONSTRAINT sdl_sumda_absen_arsip_baris_urut_uq UNIQUE (arsip_id, urut)
);
CREATE INDEX sdl_sumda_absen_arsip_baris_bagian_idx ON sdl_sumda_absen_arsip_baris(arsip_id, b_id);
