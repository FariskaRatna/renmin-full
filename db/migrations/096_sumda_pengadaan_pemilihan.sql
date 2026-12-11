-- R5H51 bagian C (pemilik 2026-12-11): isian tahap Pemilihan Paket Almatsus — dokumen kualifikasi dan dokumen penawaran,
-- masing-masing PDF berversi di sdl_sumda_pengadaan_berkas. Kode butir pendek karena kolom VARCHAR(8): 'kualif', 'tawar'.
-- Hanya memperlebar CHECK butir; tidak ada pengubahan/penghapusan data. Dijaga persis oleh R5H51C_STATEMENTS (safety.js).

ALTER TABLE sdl_sumda_pengadaan_berkas DROP CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check, ADD CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check CHECK (butir IN ('sph','spektek','hps','kualif','tawar'));
