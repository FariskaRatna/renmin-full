-- R6C (2026-12-01): object storage RustFS untuk lampiran. Express saja.
-- Untuk 20 tabel berkas: kolom storage_key (kunci objek di bucket), kolom isi lama boleh NULL,
-- dan CHECK yang menjamin setiap baris punya TEPAT SATU sumber isi (kolom lama XOR objek).
-- Prinsip K43 R5H30 / K22 R6C: hanya struktural. TIDAK memindahkan data; backfill = R6D.
-- CHECK lama (octet_length(...)=size_bytes, awalan SDL1) tetap lolos saat kolom isi NULL.
-- Tabel mati sdl_ren_dokumen_tahap_berkas (053, diganti 055) sengaja tidak disentuh.
-- Daftar tabel ditinjau di apps/backend-express/src/migrations/safety.js (R6C_FILE_TABLES).

ALTER TABLE sdl_urmin_incoming_attachments ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_urmin_incoming_attachments_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_urmin_incoming_attachments_storage_key_uq ON sdl_urmin_incoming_attachments(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_unit_work_files ADD COLUMN storage_key TEXT, ALTER COLUMN file_data DROP NOT NULL,
  ADD CONSTRAINT sdl_unit_work_files_payload_check CHECK ((file_data IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_unit_work_files_storage_key_uq ON sdl_unit_work_files(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_leadership_directive_files ADD COLUMN storage_key TEXT, ALTER COLUMN file_data DROP NOT NULL,
  ADD CONSTRAINT sdl_leadership_directive_files_payload_check CHECK ((file_data IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_leadership_directive_files_storage_key_uq ON sdl_leadership_directive_files(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_urmin_disposition_files ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_urmin_disposition_files_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_urmin_disposition_files_storage_key_uq ON sdl_urmin_disposition_files(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_outgoing_signed_files ADD COLUMN storage_key TEXT, ALTER COLUMN file_data DROP NOT NULL,
  ADD CONSTRAINT sdl_outgoing_signed_files_payload_check CHECK ((file_data IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_outgoing_signed_files_storage_key_uq ON sdl_outgoing_signed_files(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_subbagren_evidence ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_subbagren_evidence_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_subbagren_evidence_storage_key_uq ON sdl_subbagren_evidence(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_ren_realisasi_bukti ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_ren_realisasi_bukti_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_ren_realisasi_bukti_storage_key_uq ON sdl_ren_realisasi_bukti(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_ren_realisasi_dok_bukti ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_ren_realisasi_dok_bukti_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_ren_realisasi_dok_bukti_storage_key_uq ON sdl_ren_realisasi_dok_bukti(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_ren_dokumen_berkas ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_ren_dokumen_berkas_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_ren_dokumen_berkas_storage_key_uq ON sdl_ren_dokumen_berkas(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_ren_dokumen_tahap_lampiran ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_ren_dokumen_tahap_lampiran_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_ren_dokumen_tahap_lampiran_storage_key_uq ON sdl_ren_dokumen_tahap_lampiran(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_ren_dokumen_lampiran ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_ren_dokumen_lampiran_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_ren_dokumen_lampiran_storage_key_uq ON sdl_ren_dokumen_lampiran(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_surat_antar_berkas ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_surat_antar_berkas_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_surat_antar_berkas_storage_key_uq ON sdl_surat_antar_berkas(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_leadership_directive_followup_files ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_leadership_directive_followup_files_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_leadership_directive_followup_files_storage_key_uq ON sdl_leadership_directive_followup_files(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_sumda_karier_lampiran ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_sumda_karier_lampiran_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_sumda_karier_lampiran_storage_key_uq ON sdl_sumda_karier_lampiran(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_sumda_diklat_lampiran ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_sumda_diklat_lampiran_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_sumda_diklat_lampiran_storage_key_uq ON sdl_sumda_diklat_lampiran(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_sumda_cuti_lampiran ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_sumda_cuti_lampiran_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_sumda_cuti_lampiran_storage_key_uq ON sdl_sumda_cuti_lampiran(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_sumda_kesejahteraan_lampiran ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_sumda_kesejahteraan_lampiran_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_sumda_kesejahteraan_lampiran_storage_key_uq ON sdl_sumda_kesejahteraan_lampiran(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_sumda_kinerja_lampiran ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_sumda_kinerja_lampiran_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_sumda_kinerja_lampiran_storage_key_uq ON sdl_sumda_kinerja_lampiran(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_sumda_aset_lampiran ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_sumda_aset_lampiran_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_sumda_aset_lampiran_storage_key_uq ON sdl_sumda_aset_lampiran(storage_key) WHERE storage_key IS NOT NULL;

ALTER TABLE sdl_sumda_arsip_lampiran ADD COLUMN storage_key TEXT, ALTER COLUMN body DROP NOT NULL,
  ADD CONSTRAINT sdl_sumda_arsip_lampiran_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX sdl_sumda_arsip_lampiran_storage_key_uq ON sdl_sumda_arsip_lampiran(storage_key) WHERE storage_key IS NOT NULL;
