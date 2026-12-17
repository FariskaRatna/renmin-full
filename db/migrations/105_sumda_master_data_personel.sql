-- R5H56: daftar pilihan Master Personel dikelola Superadmin (Pangkat pertama tambahan/CAPEG, Agama, Dikpol pertama,
-- Dikbang akhir, Dikum). EXPRESS SAJA. Data personel TIDAK diubah (tanpa UPDATE/DELETE), tanpa tabel/permission baru.
-- Dokumen: docs/R5H56-SUMDA-MASTER-DATA-SUPERADMIN.md (K1-K13), DEVIATIONS C37.

-- 1. [DITINJAU, R5H56_STATEMENTS] K10: CHECK enam agama (075) diganti batas bentuk; lebar 12 -> 40 (memperlebar varchar
--    tanpa menulis ulang tabel). Keanggotaan agama sejak ini dijaga aplikasi lewat daftar `sumda-agama`.
ALTER TABLE sdl_sumda_personel DROP CONSTRAINT sdl_sumda_personel_agama_check, ALTER COLUMN agama TYPE VARCHAR(40), ADD CONSTRAINT sdl_sumda_personel_agama_check CHECK (agama = '' OR length(btrim(agama)) BETWEEN 2 AND 40);

-- 2. Isian tetap (K7). Kode deterministik = prefiks + 12 hex md5(lower(nama)), sama dengan kodeOpsi() di personel-opsi.js.
--    Urutan VALUES = urutan seq (urutan tampil Agama).
INSERT INTO sdl_opsi_dropdown(set_key, code, name) VALUES
  ('sumda-agama', 'AG' || upper(substr(md5('islam'), 1, 12)), 'Islam'),
  ('sumda-agama', 'AG' || upper(substr(md5('kristen'), 1, 12)), 'Kristen'),
  ('sumda-agama', 'AG' || upper(substr(md5('katolik'), 1, 12)), 'Katolik'),
  ('sumda-agama', 'AG' || upper(substr(md5('hindu'), 1, 12)), 'Hindu'),
  ('sumda-agama', 'AG' || upper(substr(md5('buddha'), 1, 12)), 'Buddha'),
  ('sumda-agama', 'AG' || upper(substr(md5('konghucu'), 1, 12)), 'Konghucu'),
  ('sumda-pangkat-pertama', 'PP' || upper(substr(md5('capeg'), 1, 12)), 'CAPEG')
ON CONFLICT DO NOTHING;

-- 3. Dikpol/Dikbang/Dikum (K7, revisi T7): nilai unik personel belum terarsip, dirapatkan lalu di-btrim. Dilewati (tetap
--    tersimpan di personel sebagai "nilai lama", R2): di luar 2..lebar kolom, tanpa huruf/angka (mis. "-"), atau memuat
--    karakter kendali/format tak terlihat.
INSERT INTO sdl_opsi_dropdown(set_key, code, name)
SELECT DISTINCT ON (lower(n)) 'sumda-dikpol', 'DP' || upper(substr(md5(lower(n)), 1, 12)), n
  FROM (SELECT btrim(regexp_replace(dikpol_pertama, '\s+', ' ', 'g')) AS n FROM sdl_sumda_personel WHERE deleted_at IS NULL) s
 WHERE length(n) BETWEEN 2 AND 100 AND n ~ '[[:alnum:]]' AND n !~ '[[:cntrl:]]'
   AND n !~ '[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD]'
 ORDER BY lower(n), n
ON CONFLICT DO NOTHING;

INSERT INTO sdl_opsi_dropdown(set_key, code, name)
SELECT DISTINCT ON (lower(n)) 'sumda-dikbang', 'DB' || upper(substr(md5(lower(n)), 1, 12)), n
  FROM (SELECT btrim(regexp_replace(dikbang_akhir, '\s+', ' ', 'g')) AS n FROM sdl_sumda_personel WHERE deleted_at IS NULL) s
 WHERE length(n) BETWEEN 2 AND 100 AND n ~ '[[:alnum:]]' AND n !~ '[[:cntrl:]]'
   AND n !~ '[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD]'
 ORDER BY lower(n), n
ON CONFLICT DO NOTHING;

INSERT INTO sdl_opsi_dropdown(set_key, code, name)
SELECT DISTINCT ON (lower(n)) 'sumda-dikum', 'DK' || upper(substr(md5(lower(n)), 1, 12)), n
  FROM (SELECT btrim(regexp_replace(dikum, '\s+', ' ', 'g')) AS n FROM sdl_sumda_personel WHERE deleted_at IS NULL) s
 WHERE length(n) BETWEEN 2 AND 60 AND n ~ '[[:alnum:]]' AND n !~ '[[:cntrl:]]'
   AND n !~ '[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD]'
 ORDER BY lower(n), n
ON CONFLICT DO NOTHING;
