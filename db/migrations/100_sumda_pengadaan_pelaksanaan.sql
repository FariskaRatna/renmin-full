-- R5H51 bagian E (pemilik 2026-12-12): isian tahap Pelaksanaan Paket Almatsus — kick off meeting (paparan + dokumentasi kegiatan),
-- rapat pengendalian kontrak (bisa lebih dari satu kali; paparan + dokumentasi), dan BAST per termin pembayaran (jumlah termin dan
-- nilainya diambil dari termin Kontrak; berkas boleh PDF/gambar/Office). Tidak ada pengubahan/penghapusan data:
-- CHECK butir diperlebar (pernyataan persis R5H51E_STATEMENTS), tabel baru, dua ADD COLUMN nullable.

ALTER TABLE sdl_sumda_pengadaan_berkas DROP CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check, ADD CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check CHECK (butir IN ('sph','spektek','hps','kualif','tawar','kontrak','adendum','paparan','dokumentasi','bast'));

CREATE TABLE sdl_sumda_pengadaan_rapat (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 paket_id UUID NOT NULL REFERENCES sdl_sumda_pengadaan(id) ON DELETE RESTRICT,
 jenis VARCHAR(16) NOT NULL CHECK (jenis IN ('kickoff','pengendalian')),
 tanggal DATE NOT NULL,
 uraian VARCHAR(500) NOT NULL DEFAULT '',
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 dihapus_at TIMESTAMPTZ,
 dihapus_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 CHECK ((dihapus_at IS NULL) = (dihapus_by IS NULL))
);
CREATE INDEX sdl_sumda_pengadaan_rapat_paket_idx ON sdl_sumda_pengadaan_rapat(paket_id);
CREATE UNIQUE INDEX sdl_sumda_pengadaan_rapat_kickoff_uq ON sdl_sumda_pengadaan_rapat(paket_id) WHERE jenis = 'kickoff' AND dihapus_at IS NULL;

ALTER TABLE sdl_sumda_pengadaan_berkas
  ADD COLUMN rapat_id UUID REFERENCES sdl_sumda_pengadaan_rapat(id) ON DELETE RESTRICT,
  ADD COLUMN termin_ke SMALLINT CHECK (termin_ke IS NULL OR termin_ke BETWEEN 1 AND 12);
