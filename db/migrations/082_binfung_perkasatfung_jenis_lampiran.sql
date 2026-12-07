-- R5H38 tambahan K15–K20 (2026-12-06): jenis lampiran Rapat Pembahasan dan tipe berkas per versi.
-- 080 sudah di-commit dan diterapkan di DB dev, jadi tidak diedit; 081 = R5H39 (branch lain).
-- Aditif saja: dua kolom baru ber-DEFAULT (baris lama = lampiran PDF tanpa jenis) dan batas ukuran 5 -> 10 MB.
-- CHECK memakai regex tanpa koma agar setiap klausa tetap ADD COLUMN bagi penjaga migrasi.

-- K15/K19: jenis melekat pada lampiran (versi baru tetap jenis yang sama). 'umum' = lampiran Penyusunan Naskah
-- dan baris lama sebelum K15.
ALTER TABLE sdl_binfung_perkasatfung_lampiran
 ADD COLUMN jenis VARCHAR(20) NOT NULL DEFAULT 'umum'
 CONSTRAINT sdl_binfung_perkasatfung_lampiran_jenis_check CHECK (jenis ~ '^(umum|sprin|undangan|materi|absen|foto|notulen|rujukan)$');

-- K18: tipe berkas dari pemeriksaan isi (bukan nama). Baris lama semuanya PDF.
ALTER TABLE sdl_binfung_perkasatfung_lampiran_versi
 ADD COLUMN tipe VARCHAR(8) NOT NULL DEFAULT 'pdf'
 CONSTRAINT sdl_binfung_perkasatfung_lampiran_versi_tipe_check CHECK (tipe ~ '^(pdf|jpg|png|docx|xlsx|pptx)$');

-- K20: HANYA memperlebar batas ukuran berkas 5 MB -> 10 MB (pola 027). Tidak ada kolom/tabel dihapus.
ALTER TABLE sdl_binfung_perkasatfung_lampiran_versi
 DROP CONSTRAINT sdl_binfung_perkasatfung_lampiran_versi_size_bytes_check,
 ADD CONSTRAINT sdl_binfung_perkasatfung_lampiran_versi_size_bytes_check CHECK (size_bytes BETWEEN 1 AND 10485760);
