-- R5H51 bagian E (lanjutan 100): berkas Pelaksanaan (foto dokumentasi, paparan PPTX, BAST bebas format) boleh sampai 10 MB, dan
-- nama butir `dokumentasi` (11 huruf) muat di kolom butir. Hanya memperlebar: VARCHAR(8) → VARCHAR(16) (tanpa penulisan ulang
-- tabel) dan batas ukuran 5 MB → 10 MB. Butir Persiapan/Pemilihan/Kontrak tetap dibatasi 5 MB oleh kode (bacaPdf).
-- Satu pernyataan persis (R5H51F_STATEMENTS); tidak ada data yang diubah.

ALTER TABLE sdl_sumda_pengadaan_berkas ALTER COLUMN butir TYPE VARCHAR(16), DROP CONSTRAINT sdl_sumda_pengadaan_berkas_size_bytes_check, ADD CONSTRAINT sdl_sumda_pengadaan_berkas_size_bytes_check CHECK (size_bytes BETWEEN 1 AND 10485760);
