-- R5H57: daftar pilihan Subbagsumda tahap 2 dikelola Superadmin (Jenis Diklat, Kategori Kompetensi, Kategori/Kondisi Aset,
-- Jenis Paket Pengadaan, Jenis Kendaraan). EXPRESS SAJA. Data TIDAK diubah (tanpa UPDATE/DELETE), tanpa tabel/permission baru.
-- Dokumen: docs/R5H57-SUMDA-MASTER-DATA-TAHAP-2.md (K1-K17), DEVIATIONS C38.

-- 1. [DITINJAU, R5H57_STATEMENTS] K8: CHECK nilai tetap (070/072/076) diganti batas bentuk 2..60; lebar -> 60 (memperlebar varchar
--    tanpa menulis ulang tabel/indeks). Keanggotaan sejak ini dijaga aplikasi lewat daftar `sdl_opsi_dropdown`.
ALTER TABLE sdl_sumda_diklat DROP CONSTRAINT sdl_sumda_diklat_jenis_check, ALTER COLUMN jenis TYPE VARCHAR(60), ADD CONSTRAINT sdl_sumda_diklat_jenis_check CHECK (length(btrim(jenis)) BETWEEN 2 AND 60);
ALTER TABLE sdl_sumda_kompetensi DROP CONSTRAINT sdl_sumda_kompetensi_kategori_check, ALTER COLUMN kategori TYPE VARCHAR(60), ADD CONSTRAINT sdl_sumda_kompetensi_kategori_check CHECK (length(btrim(kategori)) BETWEEN 2 AND 60);
ALTER TABLE sdl_sumda_aset DROP CONSTRAINT sdl_sumda_aset_kategori_check, DROP CONSTRAINT sdl_sumda_aset_kondisi_check, ALTER COLUMN kategori TYPE VARCHAR(60), ALTER COLUMN kondisi TYPE VARCHAR(60), ADD CONSTRAINT sdl_sumda_aset_kategori_check CHECK (length(btrim(kategori)) BETWEEN 2 AND 60), ADD CONSTRAINT sdl_sumda_aset_kondisi_check CHECK (length(btrim(kondisi)) BETWEEN 2 AND 60);
ALTER TABLE sdl_sumda_aset_pemeliharaan DROP CONSTRAINT sdl_sumda_aset_pemeliharaan_kondisi_check, ALTER COLUMN kondisi TYPE VARCHAR(60), ADD CONSTRAINT sdl_sumda_aset_pemeliharaan_kondisi_check CHECK (length(btrim(kondisi)) BETWEEN 2 AND 60);
ALTER TABLE sdl_sumda_pengadaan DROP CONSTRAINT sdl_sumda_pengadaan_jenis_check, ALTER COLUMN jenis TYPE VARCHAR(60), ADD CONSTRAINT sdl_sumda_pengadaan_jenis_check CHECK (length(btrim(jenis)) BETWEEN 2 AND 60);

-- 2. Lima daftar label (K6): nilai konstanta sebelumnya; urutan VALUES = urutan seq. Kode = prefiks + 12 hex md5(lower(nama)),
--    sama dengan kodeOpsi(). Prefiks JD/KK/KA/KN/JP (tidak bentrok JB, BG, PP, AG, DP, DB, DK).
INSERT INTO sdl_opsi_dropdown(set_key, code, name) VALUES
  ('sumda-jenis-diklat', 'JD' || upper(substr(md5('pendidikan'), 1, 12)), 'Pendidikan'),
  ('sumda-jenis-diklat', 'JD' || upper(substr(md5('pelatihan'), 1, 12)), 'Pelatihan'),
  ('sumda-jenis-diklat', 'JD' || upper(substr(md5('kursus'), 1, 12)), 'Kursus'),
  ('sumda-jenis-diklat', 'JD' || upper(substr(md5('seminar/lokakarya'), 1, 12)), 'Seminar/Lokakarya'),
  ('sumda-jenis-diklat', 'JD' || upper(substr(md5('sertifikasi'), 1, 12)), 'Sertifikasi'),
  ('sumda-jenis-diklat', 'JD' || upper(substr(md5('lainnya'), 1, 12)), 'Lainnya'),
  ('sumda-kategori-kompetensi', 'KK' || upper(substr(md5('sertifikasi profesi'), 1, 12)), 'Sertifikasi profesi'),
  ('sumda-kategori-kompetensi', 'KK' || upper(substr(md5('kursus'), 1, 12)), 'Kursus'),
  ('sumda-kategori-kompetensi', 'KK' || upper(substr(md5('lisensi'), 1, 12)), 'Lisensi'),
  ('sumda-kategori-kompetensi', 'KK' || upper(substr(md5('keahlian'), 1, 12)), 'Keahlian'),
  ('sumda-kategori-kompetensi', 'KK' || upper(substr(md5('lainnya'), 1, 12)), 'Lainnya'),
  ('sumda-kategori-aset', 'KA' || upper(substr(md5('komputer'), 1, 12)), 'Komputer'),
  ('sumda-kategori-aset', 'KA' || upper(substr(md5('perangkat jaringan'), 1, 12)), 'Perangkat Jaringan'),
  ('sumda-kategori-aset', 'KA' || upper(substr(md5('perabot'), 1, 12)), 'Perabot'),
  ('sumda-kategori-aset', 'KA' || upper(substr(md5('elektronik'), 1, 12)), 'Elektronik'),
  ('sumda-kategori-aset', 'KA' || upper(substr(md5('kendaraan'), 1, 12)), 'Kendaraan'),
  ('sumda-kategori-aset', 'KA' || upper(substr(md5('lainnya'), 1, 12)), 'Lainnya'),
  ('sumda-kondisi-aset', 'KN' || upper(substr(md5('baik'), 1, 12)), 'Baik'),
  ('sumda-kondisi-aset', 'KN' || upper(substr(md5('perlu pemeriksaan'), 1, 12)), 'Perlu Pemeriksaan'),
  ('sumda-kondisi-aset', 'KN' || upper(substr(md5('rusak ringan'), 1, 12)), 'Rusak Ringan'),
  ('sumda-kondisi-aset', 'KN' || upper(substr(md5('rusak berat'), 1, 12)), 'Rusak Berat'),
  ('sumda-jenis-paket', 'JP' || upper(substr(md5('barang'), 1, 12)), 'Barang'),
  ('sumda-jenis-paket', 'JP' || upper(substr(md5('jasa'), 1, 12)), 'Jasa')
ON CONFLICT DO NOTHING;

-- 3. Jenis Kendaraan (K6/K9): nilai unik kendaraan belum Dihapus, aturan seed 105 (rapat lalu btrim, 2..60, ber-huruf/angka,
--    tanpa kendali/format tak terlihat). Formulir dan impor sudah menulis HURUF BESAR (T3); upper() menjaga data lama.
INSERT INTO sdl_opsi_dropdown(set_key, code, name)
SELECT DISTINCT ON (lower(n)) 'sumda-jenis-kendaraan', 'JK' || upper(substr(md5(lower(n)), 1, 12)), n
  FROM (SELECT upper(btrim(regexp_replace(jenis, '\s+', ' ', 'g'))) AS n FROM sdl_sumda_kendaraan WHERE status <> 'Dihapus') s
 WHERE length(n) BETWEEN 2 AND 60 AND n ~ '[[:alnum:]]' AND n !~ '[[:cntrl:]]'
   AND n !~ '[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD]'
 ORDER BY lower(n), n
ON CONFLICT DO NOTHING;
