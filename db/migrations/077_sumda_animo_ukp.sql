-- R5H34 (2026-12-04): Subbagsumda Animo SIP (impor terpisah) + DSP untuk Rekap UKP.
-- Dokumen: docs/R5H34-SUMDA-ANIMO-SIP-UKP.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
--
-- HANYA tabel baru: tidak mengubah tabel lama, tidak ada permission baru (K4).
-- Prediksi UKP dan tahun animo dihitung saat dibaca (K12), tidak disimpan.
-- Animo dikaitkan ke Master Personel lewat NRP saat dibaca, SENGAJA tanpa FK (K1: NRP yang belum ada
-- di master tetap sah). Tanpa deleted_at: impor ganti utuh menghapus baris "hilang" secara fisik (K7, K36).
-- Riwayat dikum <= 16 butir (K45, pemilik 2026-12-04; berkas asli memuat 9 jenjang).
--
-- Penjaga safety.js menolak substring "UPDATE " di pernyataan mana pun, jadi FK di berkas ini hanya
-- memakai ON DELETE RESTRICT.

CREATE TABLE sdl_sumda_animo (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 nrp VARCHAR(64) NOT NULL CHECK (length(btrim(nrp)) BETWEEN 2 AND 64),
 nama VARCHAR(200) NOT NULL CHECK (length(btrim(nama)) BETWEEN 3 AND 200),
 pangkat VARCHAR(12) NOT NULL CHECK (pangkat IN ('BRIPDA','BRIPTU','BRIGPOL','BRIPKA','AIPDA','AIPTU')),
 jabatan VARCHAR(200) NOT NULL DEFAULT '',
 tmt_pangkat DATE CHECK (tmt_pangkat BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
 dikum_akhir VARCHAR(4) NOT NULL DEFAULT '' CHECK (dikum_akhir ~ '^(|SD|SMP|SMA|D1|D2|D3|D4|S1|S2|S3)$'),
 riwayat_dikum TEXT[] NOT NULL DEFAULT '{}'
   CHECK (cardinality(riwayat_dikum) <= 16 AND array_position(riwayat_dikum, NULL) IS NULL),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Kunci = NRP tanpa beda huruf/spasi tepi, sama dengan Master Personel (068) agar JOIN kecocokan memakai indeksnya.
CREATE UNIQUE INDEX sdl_sumda_animo_nrp_idx ON sdl_sumda_animo(lower(btrim(nrp)));

-- K18/K35: satu angka DSP per pangkat tujuan, berlaku sampai diubah. Tanpa baris awal (belum diisi = null di rekap).
CREATE TABLE sdl_sumda_dsp (
 pangkat VARCHAR(12) PRIMARY KEY CHECK (pangkat IN ('IPTU','AKP','KOMPOL','AKBP','KOMBES')),
 jumlah INTEGER NOT NULL CHECK (jumlah BETWEEN 0 AND 100000),
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1)
);
