-- R5H37 (2026-12-06): NRP dan NIP dipisah di Master Personel. Dokumen: docs/R5H37-SUMDA-NRP-NIP.md. EXPRESS SAJA.
-- Tiap personel mengisi TEPAT SATU dari nrp / nip (K1). Data lama: jenis PNS -> nip apa adanya, lainnya tetap nrp (K5).
-- Aturan format (NIP 18 angka, NRP baru angka 8-18) ada di Express, bukan di sini (K43: migrasi = aturan struktural).
-- TIDAK kompatibel mundur: image R5H34 di atas skema ini menduplikasi PNS saat impor (DEVIATIONS C17 T1).
-- Jalan darurat: BALIK_078 di apps/backend-express/src/migrations/balik-078.js (diuji verify r5h37).
-- Penjaga npm test memecah klausa ALTER per koma: pernyataan 2-4 persis R5H37_NOMOR_SQL (src/migrations/safety.js).

-- 1. Jejak pemindahan, dihitung SEBELUM pindah (termasuk baris terarsip).
INSERT INTO sdl_audit_events(actor_id, event_key, subject_type, subject_id, metadata)
SELECT NULL, 'subbagsumda.personel.pisah_nip', 'subbagsumda.personel', '078',
       jsonb_build_object('pindah', count(*) FILTER (WHERE jenis = 'PNS'),
                          'tidakStandar', count(*) FILTER (WHERE jenis = 'PNS' AND btrim(nrp) !~ '^[0-9]{18}$'))
  FROM sdl_sumda_personel
HAVING count(*) FILTER (WHERE jenis = 'PNS') > 0;

-- 2. [DITINJAU] Kolom nip (panjang sama dengan nrp supaya nilai lama muat) + nrp boleh NULL.
ALTER TABLE sdl_sumda_personel ADD COLUMN nip VARCHAR(64) CHECK (length(btrim(nip)) BETWEEN 2 AND 64), ALTER COLUMN nrp DROP NOT NULL;

-- 3. [DITINJAU] K5. version+1: formulir yang terbuka saat deploy mendapat 409 version_conflict (pola 075).
UPDATE sdl_sumda_personel SET nip = nrp, nrp = NULL, version = version + 1, updated_at = now() WHERE jenis = 'PNS';

-- 4. [DITINJAU] Tepat satu nomor terisi (K1).
ALTER TABLE sdl_sumda_personel ADD CONSTRAINT sdl_sumda_personel_nomor_check CHECK ((nrp IS NULL) <> (nip IS NULL));

-- 5. NIP unik di antara personel yang belum diarsipkan (K9), pola indeks nrp 068.
CREATE UNIQUE INDEX sdl_sumda_personel_nip_aktif_idx ON sdl_sumda_personel(lower(btrim(nip)))
 WHERE deleted_at IS NULL;
