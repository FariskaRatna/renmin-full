/**
 * R5H37 (2026-12-06): jalan DARURAT untuk membalik migrasi 078 (NRP/NIP dipisah). docs/R5H37-SUMDA-NRP-NIP.md §3.
 *
 * Jalur baku saat deploy R5H37 gagal adalah MAJU-PERBAIKI (hotfix R5H37.x). Pernyataan ini hanya untuk keadaan
 * DEVIATIONS C17 T1/T2: trap rollback `deploy.sh` sudah memasang image R5H34 di atas skema 078, dan image itu akan
 * menduplikasi personel PNS saat impor. Jalankan lewat psql SEBELUM pengguna masuk, dalam satu transaksi:
 *
 *   BEGIN; <BALIK_078 berurutan>; COMMIT;
 *
 * Sifat:
 * - Lossless untuk nomor: nip kembali ke nrp. Yang hilang hanya informasi "nomor ini NIP" untuk personel yang
 *   jenisnya bukan PNS (K3). Ekspor dulu: SELECT id, nip FROM sdl_sumda_personel WHERE nip IS NOT NULL
 *   AND jenis IS DISTINCT FROM 'PNS'.
 * - NIP yang sama dengan NRP personel aktif lain membuat pernyataan 4 gagal (indeks unik nrp) dan seluruh
 *   transaksi batal. Itu aman: tidak ada yang berubah.
 * - Baris ledger 078 dihapus supaya `--migrate` image R5H37 berikutnya menerapkan 078 lagi.
 *
 * Tidak ditaruh di db/migrations/: `load()` menolak berkas di luar MANIFEST. Ditaruh di src/ supaya ikut image
 * harness dan diuji sungguhan (verify/r5h37-sumda-nrp-nip.js bagian M, di dalam BEGIN … ROLLBACK).
 */
export const BALIK_078 = [
  `INSERT INTO sdl_audit_events(actor_id, event_key, subject_type, subject_id, metadata)
   SELECT NULL, 'subbagsumda.personel.balik_nip', 'subbagsumda.personel', '078',
          jsonb_build_object('kembali', count(*) FILTER (WHERE nip IS NOT NULL))
     FROM sdl_sumda_personel`,
  'ALTER TABLE sdl_sumda_personel DROP CONSTRAINT sdl_sumda_personel_nomor_check',
  'DROP INDEX sdl_sumda_personel_nip_aktif_idx',
  'UPDATE sdl_sumda_personel SET nrp = nip, nip = NULL, version = version + 1, updated_at = now() WHERE nip IS NOT NULL',
  'ALTER TABLE sdl_sumda_personel ALTER COLUMN nrp SET NOT NULL, DROP COLUMN nip',
  "DELETE FROM sdl_schema_migrations WHERE filename = 'sql/078_sumda_personel_nrp_nip.sql'",
]
