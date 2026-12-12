-- R5H51 bagian D (pemilik 2026-12-11): isian tahap Kontrak / Pesanan Paket Almatsus — dokumen kontrak (PDF berversi), tanggal,
-- nilai, termin pembayaran (persen + tanggal; rupiah dihitung), addendum opsional (bisa lebih dari satu, PDF per addendum).
-- Sisa pagu dihitung (nilai paket - nilai kontrak berlaku), tidak disimpan. Tidak ada pengubahan/penghapusan data:
-- CHECK butir diperlebar (pernyataan persis R5H51D_STATEMENTS), tabel baru, satu ADD COLUMN nullable.

ALTER TABLE sdl_sumda_pengadaan_berkas DROP CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check, ADD CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check CHECK (butir IN ('sph','spektek','hps','kualif','tawar','kontrak','adendum'));

CREATE TABLE sdl_sumda_pengadaan_kontrak (
 paket_id UUID PRIMARY KEY REFERENCES sdl_sumda_pengadaan(id) ON DELETE RESTRICT,
 nomor VARCHAR(100) NOT NULL DEFAULT '',
 tanggal DATE,
 nilai NUMERIC(18,0) CHECK (nilai IS NULL OR (nilai >= 0 AND nilai < 1000000000000000)),
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sdl_sumda_pengadaan_termin (
 paket_id UUID NOT NULL REFERENCES sdl_sumda_pengadaan(id) ON DELETE RESTRICT,
 ke SMALLINT NOT NULL CHECK (ke BETWEEN 1 AND 12),
 persen NUMERIC(5,2) NOT NULL CHECK (persen > 0 AND persen <= 100),
 tanggal DATE,
 PRIMARY KEY (paket_id, ke)
);

CREATE TABLE sdl_sumda_pengadaan_adendum (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 paket_id UUID NOT NULL REFERENCES sdl_sumda_pengadaan(id) ON DELETE RESTRICT,
 nomor VARCHAR(100) NOT NULL DEFAULT '',
 tanggal DATE NOT NULL,
 uraian VARCHAR(500) NOT NULL DEFAULT '',
 nilai NUMERIC(18,0) CHECK (nilai IS NULL OR (nilai >= 0 AND nilai < 1000000000000000)),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 dihapus_at TIMESTAMPTZ,
 dihapus_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 CHECK ((dihapus_at IS NULL) = (dihapus_by IS NULL))
);
CREATE INDEX sdl_sumda_pengadaan_adendum_paket_idx ON sdl_sumda_pengadaan_adendum(paket_id);

ALTER TABLE sdl_sumda_pengadaan_berkas ADD COLUMN adendum_id UUID REFERENCES sdl_sumda_pengadaan_adendum(id) ON DELETE RESTRICT;
