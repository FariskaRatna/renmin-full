-- R5H42 (2026-12-08): Subbagsumda UKP lanjutan — pedoman sebagai acuan, UKP bintara, syarat eselon, daftar periksa berkas.
-- Dokumen: docs/R5H42-SUMDA-UKP-LANJUTAN.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
-- (1) Enam kolom Master Personel (K2–K4): ADD COLUMN dengan bawaan konstan (tanpa penulisan ulang tabel, PG >= 11).
--     Penjaga safety.js memecah klausa ALTER per koma, jadi CHECK kolom baru memakai regex tanpa koma.
-- (2) Dua tabel daftar periksa berkas UKP per calon per periode (K5). Tanpa unggah berkas, tanpa permission baru:
--     baca = subbagsumda.personel.read, isi = subbagsumda.personel.update (R5H34 K4).
-- Daftar eselon (K8, 2026-12-08) mengikuti Perkap 9/2016 Sisbinkar: I.A, I.B, II.A, II.B.1–3, III.A.1–2, III.B.1–2, IV.A, IV.B.
-- Penjaga safety.js menolak substring "UPDATE ": FK tanpa klausa ON-UPDATE.
-- Nomor 085: 079 dicadangkan R5H15, 080/082 = R5H38, 081 = R5H39, 083 = R5H40, 084 dipesan R5H41 Dokumen Hukum Binfung.

ALTER TABLE sdl_sumda_personel
  ADD COLUMN dikum_status VARCHAR(9) NOT NULL DEFAULT '' CHECK (dikum_status ~ '^(|Dinas|Non Dinas)$'),
  ADD COLUMN dikum_akreditasi VARCHAR(1) NOT NULL DEFAULT '' CHECK (dikum_akreditasi ~ '^(|A|B|C)$'),
  ADD COLUMN eselon VARCHAR(8) NOT NULL DEFAULT '' CHECK (eselon ~ '^(|I\.A|I\.B|II\.A|II\.B\.[123]|III\.A\.[12]|III\.B\.[12]|IV\.A|IV\.B)$'),
  ADD COLUMN dikjur VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN percepatan_dikjur_dipakai BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN percepatan_ijazah_dipakai BOOLEAN NOT NULL DEFAULT FALSE;

-- Satu checklist per (personel, periode UKP). Periode = 1 Januari atau 1 Juli (K1b).
CREATE TABLE sdl_sumda_ukp_berkas (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 personel_id UUID NOT NULL REFERENCES sdl_sumda_personel(id) ON DELETE RESTRICT,
 periode DATE NOT NULL CHECK (
   extract(day FROM periode) = 1 AND extract(month FROM periode) IN (1, 7)
   AND periode BETWEEN DATE '2000-01-01' AND DATE '2100-07-01'),
 golongan VARCHAR(7) NOT NULL CHECK (golongan IN ('perwira', 'bintara')),
 -- R16: snapshot pangkat saat checklist dibuat.
 pangkat VARCHAR(200) NOT NULL DEFAULT '',
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX sdl_sumda_ukp_berkas_uq ON sdl_sumda_ukp_berkas(personel_id, periode);
CREATE INDEX sdl_sumda_ukp_berkas_periode_idx ON sdl_sumda_ukp_berkas(periode);

-- Status per butir. Kode tetap: p01–p12 (perwira), b01–b11 (bintara); label ada di kode (ukp-aturan.js).
-- Catatan tidak pernah masuk audit, riwayat, maupun galat (K12).
CREATE TABLE sdl_sumda_ukp_berkas_item (
 berkas_id UUID NOT NULL REFERENCES sdl_sumda_ukp_berkas(id) ON DELETE RESTRICT,
 kode VARCHAR(3) NOT NULL CHECK (kode ~ '^(p(0[1-9]|1[0-2])|b(0[1-9]|1[01]))$'),
 status VARCHAR(11) NOT NULL CHECK (status IN ('ada', 'belum', 'tidak_perlu')),
 catatan VARCHAR(200) NOT NULL DEFAULT '',
 PRIMARY KEY (berkas_id, kode)
);
