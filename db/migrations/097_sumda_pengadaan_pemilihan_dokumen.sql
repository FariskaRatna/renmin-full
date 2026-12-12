-- R5H51 bagian C2 (pemilik 2026-12-11: "kasih aja form tambah dokumen, bisa lebih dari satu"): dokumen Pemilihan menjadi daftar —
-- tiap unggahan kualif/tawar adalah dokumen tersendiri dengan keterangan bebas, dan bisa dihapus lunak (PDF tetap tersimpan).
-- Hanya ADD COLUMN nullable; tidak ada pengubahan data. Butir Persiapan tidak memakai kolom ini.

ALTER TABLE sdl_sumda_pengadaan_berkas
  ADD COLUMN keterangan VARCHAR(200),
  ADD COLUMN dihapus_at TIMESTAMPTZ,
  ADD COLUMN dihapus_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT;
