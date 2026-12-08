-- R5H44: Subbagbinfung — Rujukan Perkasatfung multi-entri (dari arsip Perpol/Dokumen Hukum atau diketik sendiri).
-- Dokumen: docs/R5H44-PERKASATFUNG-RUJUKAN.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
--
-- Satu tabel baru dan pemindahan data lama. Tidak mengubah tabel lama: kolom sdl_binfung_perkasatfung.rujukan (TEXT)
-- tetap ada dan ditulis ulang kode setiap simpan sebagai teks satu butir per baris (J12, untuk image lama saat rollback).
-- Tanpa permission baru (memakai perkasatfung/perpol/dokumen_hukum .read/.manage).
--
-- J4: butir dari arsip menyimpan tautan (id) DAN salinan judul/tentang saat dipilih. Semua FK RESTRICT: Perpol dan
-- Dokumen Hukum tidak pernah dihapus fisik; hapus fisik Konsep (R5H38 D1) menghapus butirnya lebih dulu di kode.
--
-- Penjaga safety.js menolak substring "UPDATE " di pernyataan mana pun, jadi FK di berkas ini tidak memakai
-- klausa ON-UPDATE.

CREATE TABLE sdl_binfung_perkasatfung_rujukan (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 perkasatfung_id UUID NOT NULL REFERENCES sdl_binfung_perkasatfung(id) ON DELETE RESTRICT,
 urutan SMALLINT NOT NULL CHECK (urutan BETWEEN 1 AND 30),
 sumber VARCHAR(16) NOT NULL CHECK (sumber IN ('teks','perpol','dokumen_hukum')),
 teks VARCHAR(4000) CHECK (teks IS NULL OR char_length(btrim(teks)) BETWEEN 1 AND 4000),
 perpol_id UUID REFERENCES sdl_binfung_perpol(id) ON DELETE RESTRICT,
 dokumen_hukum_id UUID REFERENCES sdl_binfung_dokumen_hukum(id) ON DELETE RESTRICT,
 judul_salin VARCHAR(300),
 tentang_salin VARCHAR(500),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_binfung_perkasatfung_rujukan_urutan_uq UNIQUE (perkasatfung_id, urutan),
 CONSTRAINT sdl_binfung_perkasatfung_rujukan_bentuk_check CHECK (
   (sumber = 'teks' AND teks IS NOT NULL AND perpol_id IS NULL AND dokumen_hukum_id IS NULL
      AND judul_salin IS NULL AND tentang_salin IS NULL)
   OR (sumber = 'perpol' AND teks IS NULL AND perpol_id IS NOT NULL AND dokumen_hukum_id IS NULL
      AND judul_salin IS NOT NULL AND tentang_salin IS NOT NULL)
   OR (sumber = 'dokumen_hukum' AND teks IS NULL AND perpol_id IS NULL AND dokumen_hukum_id IS NOT NULL
      AND judul_salin IS NOT NULL AND tentang_salin IS NOT NULL))
);
-- J11: satu sumber arsip paling banyak sekali per Perkasatfung.
CREATE UNIQUE INDEX sdl_binfung_perkasatfung_rujukan_perpol_uq
 ON sdl_binfung_perkasatfung_rujukan(perkasatfung_id, perpol_id) WHERE perpol_id IS NOT NULL;
CREATE UNIQUE INDEX sdl_binfung_perkasatfung_rujukan_dokumen_hukum_uq
 ON sdl_binfung_perkasatfung_rujukan(perkasatfung_id, dokumen_hukum_id) WHERE dokumen_hukum_id IS NOT NULL;
CREATE INDEX sdl_binfung_perkasatfung_rujukan_perpol_idx
 ON sdl_binfung_perkasatfung_rujukan(perpol_id) WHERE perpol_id IS NOT NULL;
CREATE INDEX sdl_binfung_perkasatfung_rujukan_dokumen_hukum_idx
 ON sdl_binfung_perkasatfung_rujukan(dokumen_hukum_id) WHERE dokumen_hukum_id IS NOT NULL;

-- J7: teks rujukan lama dipecah per baris menjadi butir "diketik sendiri". Baris kosong dibuang, spasi/tab/CR di tepi
-- dirapikan (R17). Baris ke-30 dan seterusnya digabung ke butir 30 (dipisah baris baru) sehingga tidak ada yang hilang;
-- hasil gabungan <= 4000 karakter karena kolom asal dibatasi 4000. Dokumen Sah ikut dipecah (hanya representasi).
INSERT INTO sdl_binfung_perkasatfung_rujukan(perkasatfung_id, urutan, sumber, teks, created_by, created_at)
SELECT b.pid, b.kelompok, 'teks', string_agg(b.baris, E'\n' ORDER BY b.n), b.oleh, b.pada
  FROM (SELECT s.pid, s.oleh, s.pada, s.baris, s.n, LEAST(s.n, 30) AS kelompok
          FROM (SELECT p.id AS pid, p.updated_by AS oleh, p.updated_at AS pada,
                       btrim(x.baris, E' \t\r') AS baris,
                       row_number() OVER (PARTITION BY p.id ORDER BY x.ord) AS n
                  FROM sdl_binfung_perkasatfung p
                 CROSS JOIN LATERAL regexp_split_to_table(p.rujukan, E'\r\n|\r|\n') WITH ORDINALITY AS x(baris, ord)
                 WHERE p.rujukan IS NOT NULL AND btrim(x.baris, E' \t\r') <> '') s) b
 GROUP BY b.pid, b.kelompok, b.oleh, b.pada;
