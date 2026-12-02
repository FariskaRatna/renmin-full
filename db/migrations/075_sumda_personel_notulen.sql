-- R5H33 (2026-12-02): Master Personel versi notulen rapat + impor Excel "DATA KGB DAN SL".
-- Dokumen: docs/R5H33-SUMDA-PERSONEL-IMPOR-EXCEL.md. EXPRESS SAJA.
-- SATU ARAH (K2): status MPP -> Aktif, Pensiun/Nonaktif -> Tidak aktif. Rollback = restore backup.
-- Nama kolom lama SENGAJA tetap (K24): unit_kerja = Bagian, tmt_dinas = TMT pangkat pertama (K13).
-- Penjaga npm test memecah klausa ALTER per koma: CHECK di ADD COLUMN memakai regex/BETWEEN, bukan IN (...).
-- Kolom catatan TIDAK diubah (K15). Tidak ada tabel atau permission baru.

-- 1. Kolom K12 (aditif; DEFAULT konstanta = tanpa rewrite tabel).
ALTER TABLE sdl_sumda_personel
  ADD COLUMN tanggal_lahir DATE CHECK (tanggal_lahir BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
  ADD COLUMN nivelering VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN tanda VARCHAR(12) NOT NULL DEFAULT '' CHECK (tanda ~ '^(|Polki|Polwan|PNS Wanita)$'),
  ADD COLUMN agama VARCHAR(12) NOT NULL DEFAULT '' CHECK (agama ~ '^(|Islam|Kristen|Katolik|Hindu|Buddha|Konghucu)$'),
  ADD COLUMN pangkat_pertama VARCHAR(40) NOT NULL DEFAULT '',
  ADD COLUMN tmt_pangkat_terakhir DATE CHECK (tmt_pangkat_terakhir BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
  ADD COLUMN tmt_mds DATE CHECK (tmt_mds BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
  ADD COLUMN tmt_pangkat_perwira DATE CHECK (tmt_pangkat_perwira BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
  ADD COLUMN dikpol_pertama VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN dikbang_akhir VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN dikum VARCHAR(60) NOT NULL DEFAULT '',
  ADD COLUMN tmt_kgb DATE CHECK (tmt_kgb BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
  ADD COLUMN kgb VARCHAR(20) NOT NULL DEFAULT '',
  ADD COLUMN tanda_kehormatan VARCHAR(300) NOT NULL DEFAULT '',
  ADD COLUMN sl_8 VARCHAR(5) NOT NULL DEFAULT '' CHECK (sl_8 ~ '^(|Ada|Sudah)$'),
  ADD COLUMN sl_16 VARCHAR(5) NOT NULL DEFAULT '' CHECK (sl_16 ~ '^(|Ada|Sudah)$'),
  ADD COLUMN sl_24 VARCHAR(5) NOT NULL DEFAULT '' CHECK (sl_24 ~ '^(|Ada|Sudah)$'),
  ADD COLUMN sl_25 VARCHAR(5) NOT NULL DEFAULT '' CHECK (sl_25 ~ '^(|Ada|Sudah)$'),
  ADD COLUMN sl_32 VARCHAR(5) NOT NULL DEFAULT '' CHECK (sl_32 ~ '^(|Ada|Sudah)$'),
  ADD COLUMN status_pernikahan VARCHAR(16) NOT NULL DEFAULT '' CHECK (status_pernikahan ~ '^(|Menikah|Belum menikah)$');

-- 2. Jejak konversi, dihitung SEBELUM konversi (termasuk baris terarsip: CHECK berlaku untuk semua baris).
INSERT INTO sdl_audit_events(actor_id, event_key, subject_type, subject_id, metadata)
SELECT NULL, 'subbagsumda.personel.konversi_status', 'subbagsumda.personel', '075',
       jsonb_build_object('mpp', count(*) FILTER (WHERE status = 'MPP'),
                          'pensiun', count(*) FILTER (WHERE status = 'Pensiun'),
                          'nonaktif', count(*) FILTER (WHERE status = 'Nonaktif'))
  FROM sdl_sumda_personel
HAVING count(*) FILTER (WHERE status IN ('MPP','Pensiun','Nonaktif')) > 0;

-- 3. Indeks parsial lama menyebut 'MPP' (068).
DROP INDEX sdl_sumda_personel_pensiun_idx;

-- 4. [DITINJAU] Lebarkan kolom ('Tidak aktif' = 11 karakter, K22) + CHECK baru NOT VALID: baris lama belum
--    diperiksa, tetapi setiap UPDATE di bawah sudah diperiksa terhadap CHECK baru.
ALTER TABLE sdl_sumda_personel DROP CONSTRAINT sdl_sumda_personel_status_check, ALTER COLUMN status TYPE VARCHAR(12), ADD CONSTRAINT sdl_sumda_personel_status_check CHECK (status IN ('Aktif','Tidak aktif')) NOT VALID;

-- 5. [DITINJAU] Konversi K2. version+1: formulir yang terbuka saat deploy mendapat 409 version_conflict (K45).
UPDATE sdl_sumda_personel SET status = CASE WHEN status = 'MPP' THEN 'Aktif' ELSE 'Tidak aktif' END, version = version + 1, updated_at = now() WHERE status IN ('MPP','Pensiun','Nonaktif');

-- 6. [DITINJAU] Sekarang semua baris wajib lolos.
ALTER TABLE sdl_sumda_personel VALIDATE CONSTRAINT sdl_sumda_personel_status_check;

CREATE INDEX sdl_sumda_personel_pensiun_idx ON sdl_sumda_personel(tanggal_pensiun)
 WHERE deleted_at IS NULL AND status = 'Aktif';

-- 7. Dua set master (K11/K26) di sdl_opsi_dropdown (047). Yang disimpan di data = NAMA (pola 047).
--    Isi awal: nilai unik personel belum terarsip + pengajuan karier yang masih terbuka (K28).
--    Kode deterministik 'JB'/'BG' + 12 hex md5(lower(nama)); nama > 120 karakter dilewati (tetap "nilai lama").
INSERT INTO sdl_opsi_dropdown(set_key, code, name)
SELECT DISTINCT ON (lower(n)) 'sumda-jabatan', 'JB' || upper(substr(md5(lower(n)), 1, 12)), n
  FROM (SELECT regexp_replace(btrim(jabatan), '\s+', ' ', 'g') AS n FROM sdl_sumda_personel WHERE deleted_at IS NULL
        UNION ALL
        SELECT regexp_replace(btrim(usulan_jabatan), '\s+', ' ', 'g') FROM sdl_sumda_karier
         WHERE status IN ('Diajukan','Diproses','Disetujui')) s
 WHERE length(n) BETWEEN 2 AND 120
 ORDER BY lower(n), n
ON CONFLICT DO NOTHING;

INSERT INTO sdl_opsi_dropdown(set_key, code, name)
SELECT DISTINCT ON (lower(n)) 'sumda-bagian', 'BG' || upper(substr(md5(lower(n)), 1, 12)), n
  FROM (SELECT regexp_replace(btrim(unit_kerja), '\s+', ' ', 'g') AS n FROM sdl_sumda_personel WHERE deleted_at IS NULL
        UNION ALL
        SELECT regexp_replace(btrim(usulan_unit_kerja), '\s+', ' ', 'g') FROM sdl_sumda_karier
         WHERE status IN ('Diajukan','Diproses','Disetujui')) s
 WHERE length(n) BETWEEN 2 AND 120
 ORDER BY lower(n), n
ON CONFLICT DO NOTHING;
