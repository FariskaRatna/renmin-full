-- R5H51 bagian C3 (pemilik 2026-12-12: "di semua yang dokumen ada aksi hapus sama upload ulangnya"): PDF dokumen Pemilihan bisa
-- diganti dengan versi baru. Versi pengganti menunjuk baris pertama dokumen (induk_id); induk_id NULL = baris pertama.
-- Hanya ADD COLUMN nullable; tidak ada pengubahan data (dokumen lama = dokumen satu versi).

ALTER TABLE sdl_sumda_pengadaan_berkas
  ADD COLUMN induk_id UUID REFERENCES sdl_sumda_pengadaan_berkas(id) ON DELETE RESTRICT;
