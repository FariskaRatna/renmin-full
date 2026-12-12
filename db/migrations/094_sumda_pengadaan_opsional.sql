-- R5H51 (pemilik 2026-12-10): Paket Almatsus — referensi REN tidak wajib, penanggung jawab tidak lagi diisi.
-- Hanya memperlebar CHECK kedua kolom supaya boleh '' (kosong); kolom dan data lama tetap (tidak ada UPDATE/DELETE).
-- Penyedia sudah opsional sejak 076. Dijaga persis oleh R5H51_STATEMENTS di src/migrations/safety.js.

ALTER TABLE sdl_sumda_pengadaan DROP CONSTRAINT sdl_sumda_pengadaan_referensi_ren_check, ADD CONSTRAINT sdl_sumda_pengadaan_referensi_ren_check CHECK (referensi_ren = '' OR length(btrim(referensi_ren)) BETWEEN 2 AND 200);

ALTER TABLE sdl_sumda_pengadaan DROP CONSTRAINT sdl_sumda_pengadaan_penanggung_jawab_check, ADD CONSTRAINT sdl_sumda_pengadaan_penanggung_jawab_check CHECK (penanggung_jawab = '' OR length(btrim(penanggung_jawab)) BETWEEN 2 AND 200);
