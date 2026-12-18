/**
 * R6A (2026-11-30): pengaman sumber migrasi, port 1:1 dari `migrationSafetyIssue` di
 * apps/backend/internal/migrations/migrate_test.go (tag `pre-pensiun-go`).
 *
 * Sejak backend Go dipensiunkan, test Go itu tidak lagi berjalan. Pengaman yang sama dipindah ke
 * sini dan dijalankan oleh `test/migrations.test.js` di CI dan di stage build image Express, sehingga
 * berkas migrasi yang merusak (DROP/DELETE/UPDATE/ALTER selain ADD COLUMN yang sudah ditinjau) tetap
 * menggagalkan build. TIDAK dipanggil saat runtime: `--migrate` tetap menerapkan apa adanya.
 *
 * Ini pengaman konservatif tingkat sumber, bukan parser SQL umum. Izin database, migrasi
 * transaksional, dan tinjauan manusia tetap kebutuhan terpisah.
 */

/**
 * R6C (2026-12-01): 20 tabel berkas yang boleh dipindah ke object storage. Untuk masing-masing,
 * 074 HANYA menambah `storage_key`, melepas NOT NULL pada kolom isi lama, dan memasang CHECK
 * "tepat satu sumber isi". Pernyataannya diturunkan dari daftar ini sehingga tiap pernyataan
 * tetap dicocokkan PERSIS; DROP NOT NULL pada kolom/tabel lain atau CHECK yang berbeda ditolak.
 */
export const R6C_FILE_TABLES = [
  ['sdl_urmin_incoming_attachments', 'body'],
  ['sdl_unit_work_files', 'file_data'],
  ['sdl_leadership_directive_files', 'file_data'],
  ['sdl_urmin_disposition_files', 'body'],
  ['sdl_outgoing_signed_files', 'file_data'],
  ['sdl_subbagren_evidence', 'body'],
  ['sdl_ren_realisasi_bukti', 'body'],
  ['sdl_ren_realisasi_dok_bukti', 'body'],
  ['sdl_ren_dokumen_berkas', 'body'],
  ['sdl_ren_dokumen_tahap_lampiran', 'body'],
  ['sdl_ren_dokumen_lampiran', 'body'],
  ['sdl_surat_antar_berkas', 'body'],
  ['sdl_leadership_directive_followup_files', 'body'],
  ['sdl_sumda_karier_lampiran', 'body'],
  ['sdl_sumda_diklat_lampiran', 'body'],
  ['sdl_sumda_cuti_lampiran', 'body'],
  ['sdl_sumda_kesejahteraan_lampiran', 'body'],
  ['sdl_sumda_kinerja_lampiran', 'body'],
  ['sdl_sumda_aset_lampiran', 'body'],
  ['sdl_sumda_arsip_lampiran', 'body'],
]

/**
 * R5H36 (2026-12-04): tabel berkas yang LAHIR sesudah 074 dengan kolom storage_key sejak CREATE TABLE.
 * Tidak ikut pernyataan tinjauan 074 (daftar di atas khusus 074); registri storage/tabel.js = gabungan keduanya.
 */
export const FILE_TABLES_SESUDAH_074 = [
  ['sdl_sumda_pengadaan_dokumen', 'body'],
  ['sdl_binfung_perkasatfung_lampiran_versi', 'body'],
  ['sdl_binfung_dokumen_hukum_lampiran_versi', 'body'],
  ['sdl_binfung_perpol_lampiran_versi', 'body'],
  ['sdl_sumda_kendaraan_lampiran', 'body'],
  ['sdl_binfung_spip_berkas_versi', 'body'],
  ['sdl_binfung_abk_impor', 'body'],
  ['sdl_binfung_peta_proses_versi', 'body'],
  ['sdl_sumda_rutin_item', 'body'],
  ['sdl_sumda_pengadaan_berkas', 'body'],
]

const r6cStatements = R6C_FILE_TABLES.map(([table, col]) => {
  const t = table.toUpperCase()
  const c = col.toUpperCase()
  return `ALTER TABLE ${t} ADD COLUMN STORAGE_KEY TEXT, ALTER COLUMN ${c} DROP NOT NULL, ` +
    `ADD CONSTRAINT ${t}_PAYLOAD_CHECK CHECK ((${c} IS NULL) <> (STORAGE_KEY IS NULL))`
})

/** Penormal yang sama dengan `migrationSafetyIssue`: komentar baris dibuang, spasi tunggal, huruf besar. */
export function pernyataanTernormal(body) {
  const clean = body.split('\n').map((line) => {
    const i = line.indexOf('--')
    return i < 0 ? line : line.slice(0, i)
  }).join('\n')
  return clean.split(';').map((raw) => raw.split(/\s+/).filter(Boolean).join(' ').toUpperCase()).filter((x) => x !== '')
}

/**
 * R5H33 (2026-12-02): konversi status Master Personel yang SATU ARAH (K2, K22, K45). Tiga pernyataan persis dan
 * berurutan (diuji): lebarkan kolom + CHECK baru NOT VALID, ubah MPP -> Aktif dan Pensiun/Nonaktif -> Tidak aktif,
 * lalu VALIDATE. Tidak menyentuh kolom lain selain status/version/updated_at; tidak ada DELETE.
 */
export const R5H33_STATUS_STATEMENTS = [
  "ALTER TABLE sdl_sumda_personel DROP CONSTRAINT sdl_sumda_personel_status_check, ALTER COLUMN status TYPE VARCHAR(12), ADD CONSTRAINT sdl_sumda_personel_status_check CHECK (status IN ('Aktif','Tidak aktif')) NOT VALID",
  "UPDATE sdl_sumda_personel SET status = CASE WHEN status = 'MPP' THEN 'Aktif' ELSE 'Tidak aktif' END, version = version + 1, updated_at = now() WHERE status IN ('MPP','Pensiun','Nonaktif')",
  'ALTER TABLE sdl_sumda_personel VALIDATE CONSTRAINT sdl_sumda_personel_status_check',
].map((x) => pernyataanTernormal(x)[0])

/**
 * R5H37 (2026-12-06): NRP dan NIP dipisah (K1, K5). Tiga pernyataan persis dan berurutan (diuji): kolom nip + nrp
 * boleh NULL, pindahkan nomor PNS ke nip, lalu CHECK tepat satu. Tidak menyentuh kolom lain selain
 * nrp/nip/version/updated_at; tidak ada DELETE. Bentuk mentah diekspor supaya verify r5h37 bisa MENJALANKANNYA
 * (harness tidak membaca db/migrations) bersama BALIK_078.
 */
export const R5H37_NOMOR_SQL = [
  'ALTER TABLE sdl_sumda_personel ADD COLUMN nip VARCHAR(64) CHECK (length(btrim(nip)) BETWEEN 2 AND 64), ALTER COLUMN nrp DROP NOT NULL',
  "UPDATE sdl_sumda_personel SET nip = nrp, nrp = NULL, version = version + 1, updated_at = now() WHERE jenis = 'PNS'",
  'ALTER TABLE sdl_sumda_personel ADD CONSTRAINT sdl_sumda_personel_nomor_check CHECK ((nrp IS NULL) <> (nip IS NULL))',
]
export const R5H37_NOMOR_STATEMENTS = R5H37_NOMOR_SQL.map((x) => pernyataanTernormal(x)[0])

/**
 * R5H45 (2026-12-08): menu Perkap dan SOP. Lima ALTER persis dan berurutan (diuji): hierarki diperlebar
 * (perkadensus/perkap/sop), kolom sumber rujukan `perkap_id` (FK RESTRICT), CHECK sumber dan bentuk diperlebar untuk
 * 'perkap', dan CHECK "Perkap tidak merujuk dirinya". Semua hanya memperlebar; tidak ada pengubahan/penghapusan data.
 * Sengaja TIDAK masuk REVIEWED_ALTERS: ALTER lain di 088 ditolak.
 */
export const R5H45_SQL = [
  "ALTER TABLE sdl_binfung_perkasatfung DROP CONSTRAINT sdl_binfung_perkasatfung_hierarki_check, ADD CONSTRAINT sdl_binfung_perkasatfung_hierarki_check CHECK (hierarki IN ('perkadensus','perkap','sop'))",
  'ALTER TABLE sdl_binfung_perkasatfung_rujukan ADD COLUMN perkap_id UUID REFERENCES sdl_binfung_perkasatfung(id) ON DELETE RESTRICT',
  "ALTER TABLE sdl_binfung_perkasatfung_rujukan DROP CONSTRAINT sdl_binfung_perkasatfung_rujukan_sumber_check, ADD CONSTRAINT sdl_binfung_perkasatfung_rujukan_sumber_check CHECK (sumber IN ('teks','perpol','dokumen_hukum','perkap'))",
  "ALTER TABLE sdl_binfung_perkasatfung_rujukan DROP CONSTRAINT sdl_binfung_perkasatfung_rujukan_bentuk_check, ADD CONSTRAINT sdl_binfung_perkasatfung_rujukan_bentuk_check CHECK ((sumber = 'teks' AND teks IS NOT NULL AND perpol_id IS NULL AND dokumen_hukum_id IS NULL AND perkap_id IS NULL AND judul_salin IS NULL AND tentang_salin IS NULL) OR (sumber = 'perpol' AND teks IS NULL AND perpol_id IS NOT NULL AND dokumen_hukum_id IS NULL AND perkap_id IS NULL AND judul_salin IS NOT NULL AND tentang_salin IS NOT NULL) OR (sumber = 'dokumen_hukum' AND teks IS NULL AND perpol_id IS NULL AND dokumen_hukum_id IS NOT NULL AND perkap_id IS NULL AND judul_salin IS NOT NULL AND tentang_salin IS NOT NULL) OR (sumber = 'perkap' AND teks IS NULL AND perpol_id IS NULL AND dokumen_hukum_id IS NULL AND perkap_id IS NOT NULL AND judul_salin IS NOT NULL AND tentang_salin IS NOT NULL))",
  'ALTER TABLE sdl_binfung_perkasatfung_rujukan ADD CONSTRAINT sdl_binfung_perkasatfung_rujukan_perkap_diri_check CHECK (perkap_id IS NULL OR perkap_id <> perkasatfung_id)',
]
export const R5H45_STATEMENTS = R5H45_SQL.map((x) => pernyataanTernormal(x)[0])

/**
 * R5H51 (2026-12-10): Paket Almatsus — referensi REN opsional, penanggung jawab tidak lagi diisi. Dua ALTER persis
 * (diuji) yang HANYA memperlebar CHECK supaya '' diterima; tidak ada pengubahan/penghapusan data atau kolom.
 */
export const R5H51_SQL = [
  "ALTER TABLE sdl_sumda_pengadaan DROP CONSTRAINT sdl_sumda_pengadaan_referensi_ren_check, ADD CONSTRAINT sdl_sumda_pengadaan_referensi_ren_check CHECK (referensi_ren = '' OR length(btrim(referensi_ren)) BETWEEN 2 AND 200)",
  "ALTER TABLE sdl_sumda_pengadaan DROP CONSTRAINT sdl_sumda_pengadaan_penanggung_jawab_check, ADD CONSTRAINT sdl_sumda_pengadaan_penanggung_jawab_check CHECK (penanggung_jawab = '' OR length(btrim(penanggung_jawab)) BETWEEN 2 AND 200)",
]
export const R5H51_STATEMENTS = R5H51_SQL.map((x) => pernyataanTernormal(x)[0])

/** R5H51 bagian C (2026-12-11): butir Pemilihan. Satu ALTER persis yang hanya memperlebar CHECK butir berkas (diuji). */
export const R5H51C_SQL = [
  "ALTER TABLE sdl_sumda_pengadaan_berkas DROP CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check, ADD CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check CHECK (butir IN ('sph','spektek','hps','kualif','tawar'))",
]
export const R5H51C_STATEMENTS = R5H51C_SQL.map((x) => pernyataanTernormal(x)[0])

/** R5H51 bagian D (2026-12-11): butir Kontrak. Satu ALTER persis yang hanya memperlebar CHECK butir berkas (diuji). */
export const R5H51D_SQL = [
  "ALTER TABLE sdl_sumda_pengadaan_berkas DROP CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check, ADD CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check CHECK (butir IN ('sph','spektek','hps','kualif','tawar','kontrak','adendum'))",
]
export const R5H51D_STATEMENTS = R5H51D_SQL.map((x) => pernyataanTernormal(x)[0])
// R5H51 bagian E (migrasi 100): CHECK butir berkas diperlebar dengan butir Pelaksanaan — persis, tidak lebih.
export const R5H51E_SQL = [
  "ALTER TABLE sdl_sumda_pengadaan_berkas DROP CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check, ADD CONSTRAINT sdl_sumda_pengadaan_berkas_butir_check CHECK (butir IN ('sph','spektek','hps','kualif','tawar','kontrak','adendum','paparan','dokumentasi','bast'))",
]
export const R5H51E_STATEMENTS = R5H51E_SQL.map((x) => pernyataanTernormal(x)[0])
// R5H51 bagian E (migrasi 101): kolom butir diperlebar 8 → 16 dan batas ukuran 5 → 10 MB — persis, tidak lebih.
export const R5H51F_SQL = [
  'ALTER TABLE sdl_sumda_pengadaan_berkas ALTER COLUMN butir TYPE VARCHAR(16), DROP CONSTRAINT sdl_sumda_pengadaan_berkas_size_bytes_check, ADD CONSTRAINT sdl_sumda_pengadaan_berkas_size_bytes_check CHECK (size_bytes BETWEEN 1 AND 10485760)',
]
export const R5H51F_STATEMENTS = R5H51F_SQL.map((x) => pernyataanTernormal(x)[0])

/**
 * R5H56 K10 (2026-12-17): CHECK enam agama Master Personel (075) diganti batas bentuk dan kolom diperlebar 12 -> 40, supaya
 * daftar `sumda-agama` yang dikelola Superadmin bukan ilusi. Satu ALTER persis (diuji); data personel tidak diubah.
 */
export const R5H56_SQL = [
  "ALTER TABLE sdl_sumda_personel DROP CONSTRAINT sdl_sumda_personel_agama_check, ALTER COLUMN agama TYPE VARCHAR(40), ADD CONSTRAINT sdl_sumda_personel_agama_check CHECK (agama = '' OR length(btrim(agama)) BETWEEN 2 AND 40)",
]
export const R5H56_STATEMENTS = R5H56_SQL.map((x) => pernyataanTernormal(x)[0])

/**
 * R5H57 K8 (2026-12-18): CHECK nilai tetap enam kolom Sumda (070/072/076) diganti batas bentuk 2..60 dan kolom diperlebar ke 60,
 * supaya daftar `sdl_opsi_dropdown` yang dikelola Superadmin bukan ilusi. Lima ALTER persis berurutan (diuji); data tidak diubah.
 */
export const R5H57_SQL = [
  "ALTER TABLE sdl_sumda_diklat DROP CONSTRAINT sdl_sumda_diklat_jenis_check, ALTER COLUMN jenis TYPE VARCHAR(60), ADD CONSTRAINT sdl_sumda_diklat_jenis_check CHECK (length(btrim(jenis)) BETWEEN 2 AND 60)",
  "ALTER TABLE sdl_sumda_kompetensi DROP CONSTRAINT sdl_sumda_kompetensi_kategori_check, ALTER COLUMN kategori TYPE VARCHAR(60), ADD CONSTRAINT sdl_sumda_kompetensi_kategori_check CHECK (length(btrim(kategori)) BETWEEN 2 AND 60)",
  "ALTER TABLE sdl_sumda_aset DROP CONSTRAINT sdl_sumda_aset_kategori_check, DROP CONSTRAINT sdl_sumda_aset_kondisi_check, ALTER COLUMN kategori TYPE VARCHAR(60), ALTER COLUMN kondisi TYPE VARCHAR(60), ADD CONSTRAINT sdl_sumda_aset_kategori_check CHECK (length(btrim(kategori)) BETWEEN 2 AND 60), ADD CONSTRAINT sdl_sumda_aset_kondisi_check CHECK (length(btrim(kondisi)) BETWEEN 2 AND 60)",
  "ALTER TABLE sdl_sumda_aset_pemeliharaan DROP CONSTRAINT sdl_sumda_aset_pemeliharaan_kondisi_check, ALTER COLUMN kondisi TYPE VARCHAR(60), ADD CONSTRAINT sdl_sumda_aset_pemeliharaan_kondisi_check CHECK (length(btrim(kondisi)) BETWEEN 2 AND 60)",
  "ALTER TABLE sdl_sumda_pengadaan DROP CONSTRAINT sdl_sumda_pengadaan_jenis_check, ALTER COLUMN jenis TYPE VARCHAR(60), ADD CONSTRAINT sdl_sumda_pengadaan_jenis_check CHECK (length(btrim(jenis)) BETWEEN 2 AND 60)",
]
export const R5H57_STATEMENTS = R5H57_SQL.map((x) => pernyataanTernormal(x)[0])

// Pengecualian yang sudah ditinjau: pernyataan persis (dinormalkan huruf besar + spasi tunggal).
// Nilai berupa string (satu pernyataan) atau array (beberapa pernyataan persis, sejak R6C).
const REVIEWED_STATEMENTS = {
  // R6C: object storage. Tidak memindahkan/menghapus data; hanya kolom baru + NOT NULL dilepas + CHECK.
  'sql/074_object_storage.sql': r6cStatements,
  // R5H33: konversi status personel (lihat R5H33_STATUS_STATEMENTS).
  'sql/075_sumda_personel_notulen.sql': R5H33_STATUS_STATEMENTS,
  // R5H37: NRP dan NIP dipisah (lihat R5H37_NOMOR_STATEMENTS).
  'sql/078_sumda_personel_nrp_nip.sql': R5H37_NOMOR_STATEMENTS,
  // R5H45: menu Perkap dan SOP (lihat R5H45_STATEMENTS).
  'sql/088_binfung_perkap_sop.sql': R5H45_STATEMENTS,
  // R5H51: REN/penanggung jawab Paket Almatsus boleh kosong (lihat R5H51_STATEMENTS).
  'sql/094_sumda_pengadaan_opsional.sql': R5H51_STATEMENTS,
  // R5H51 bagian C: butir Pemilihan (lihat R5H51C_STATEMENTS).
  'sql/096_sumda_pengadaan_pemilihan.sql': R5H51C_STATEMENTS,
  // R5H51 bagian D: butir Kontrak (lihat R5H51D_STATEMENTS).
  'sql/098_sumda_pengadaan_kontrak.sql': R5H51D_STATEMENTS,
  // R5H51 bagian E: butir Pelaksanaan (lihat R5H51E_STATEMENTS).
  'sql/100_sumda_pengadaan_pelaksanaan.sql': R5H51E_STATEMENTS,
  // R5H51 bagian E: kolom butir + batas ukuran berkas diperlebar (lihat R5H51F_STATEMENTS).
  'sql/101_sumda_pengadaan_berkas_pelaksanaan.sql': R5H51F_STATEMENTS,
  // R5H56 K10: CHECK agama dilonggarkan + kolom diperlebar (lihat R5H56_STATEMENTS).
  'sql/105_sumda_master_data_personel.sql': R5H56_STATEMENTS,
  // R5H57 K8: CHECK enam kolom Sumda dilonggarkan + diperlebar (lihat R5H57_STATEMENTS).
  'sql/106_sumda_master_data_tahap2.sql': R5H57_STATEMENTS,
  // Mencabut HANYA izin berlebih role Superadmin yang tetap. DELETE umum tetap dilarang.
  'sql/006_superadmin_limited.sql': "DELETE FROM SDL_ROLE_PERMISSIONS WHERE ROLE_KEY = 'SUPERADMIN' AND PERMISSION_KEY NOT IN ('IDENTITY.USERS.MANAGE', 'IDENTITY.ROLES.MANAGE')",
  // HANYA memperlebar batas ukuran lampiran surat masuk. Tidak ada kolom/tabel dihapus.
  'sql/027_urmin_attachment_10mb.sql': 'ALTER TABLE SDL_URMIN_INCOMING_ATTACHMENTS DROP CONSTRAINT SDL_URMIN_INCOMING_ATTACHMENTS_SIZE_BYTES_CHECK, ADD CONSTRAINT SDL_URMIN_INCOMING_ATTACHMENTS_SIZE_BYTES_CHECK CHECK (SIZE_BYTES BETWEEN 1 AND 10485760)',
  // R5H16: HANYA memperlebar daftar jenis dokumen Subbagren.
  'sql/053_dokumen_tahap.sql': "ALTER TABLE SDL_REN_DOKUMEN DROP CONSTRAINT SDL_REN_DOKUMEN_JENIS_CHECK, ADD CONSTRAINT SDL_REN_DOKUMEN_JENIS_CHECK CHECK (JENIS IN ('RENSTRA','RENJA','RKA_KL','DIPA','REVISI_DIPA','POK','TOR_KAK','RAB','LAINNYA','RANCANGAN_RENSTRA','RANCANGAN_RENJA','IKU','RKKS_RENBUT','RKKS_PAGU_INDIKATIF','RKKS_PAGU_ANGGARAN','RKKS_PAGU_ALOKASI','RENDISGAR','RENGIAT','RENAKSI','PERJANJIAN_KINERJA'))",
  // R5H17: HANYA memperlebar lagi daftar jenis (laporan/revisi anggaran DALGAR).
  'sql/058_dokumen_laporan.sql': "ALTER TABLE SDL_REN_DOKUMEN DROP CONSTRAINT SDL_REN_DOKUMEN_JENIS_CHECK, ADD CONSTRAINT SDL_REN_DOKUMEN_JENIS_CHECK CHECK (JENIS IN ('RENSTRA','RENJA','RKA_KL','DIPA','REVISI_DIPA','POK','TOR_KAK','RAB','LAINNYA','RANCANGAN_RENSTRA','RANCANGAN_RENJA','IKU','RKKS_RENBUT','RKKS_PAGU_INDIKATIF','RKKS_PAGU_ANGGARAN','RKKS_PAGU_ALOKASI','RENDISGAR','RENGIAT','RENAKSI','PERJANJIAN_KINERJA','LAP_LRA','LAP_PENGGUNAAN_ANGGARAN','LAP_EKA_PN','LAP_CAPAIAN_KINERJA','LAP_LKIP','LAP_HIBAH','REVISI_POK','REVISI_RPD'))",
  // R5H38 K20: HANYA memperlebar batas ukuran berkas Perkasatfung 5 MB -> 10 MB (pola 027).
  'sql/082_binfung_perkasatfung_jenis_lampiran.sql': 'ALTER TABLE SDL_BINFUNG_PERKASATFUNG_LAMPIRAN_VERSI DROP CONSTRAINT SDL_BINFUNG_PERKASATFUNG_LAMPIRAN_VERSI_SIZE_BYTES_CHECK, ADD CONSTRAINT SDL_BINFUNG_PERKASATFUNG_LAMPIRAN_VERSI_SIZE_BYTES_CHECK CHECK (SIZE_BYTES BETWEEN 1 AND 10485760)',
}

const FORBIDDEN = ['DROP TABLE', 'TRUNCATE TABLE', 'DELETE FROM', 'DROP COLUMN', 'ALTER COLUMN', 'RENAME COLUMN', 'RENAME TO', 'SET SCHEMA', 'UPDATE ']

/**
 * Setiap ALTER TABLE harus terdaftar sebagai pasangan (berkas, tabel) yang sudah ditinjau, dan tiap
 * klausanya wajib ADD COLUMN. Menambah kolom baru = menambah entri di sini lewat tinjauan.
 */
export const REVIEWED_ALTERS = {
  'sql/003_role_editor.sql': ['SDL_ROLES'],
  'sql/004_users_access.sql': ['SDL_USERS'],
  'sql/008_local_captcha_otp_policy.sql': ['SDL_USERS'],
  'sql/009_self_profile.sql': ['SDL_USERS'],
  'sql/013_disposition_hierarchy.sql': ['SDL_URMIN_DISPOSITION_TASKS'],
  'sql/034_urmin_derajat_doc_kind.sql': ['SDL_URMIN_INCOMING', 'SDL_URMIN_INCOMING_ATTACHMENTS'],
  'sql/035_directive_incoming_link.sql': ['SDL_LEADERSHIP_DIRECTIVES', 'SDL_LEADERSHIP_DIRECTIVE_DRAFTS'],
  'sql/040_arahan_bagian.sql': ['SDL_LEADERSHIP_DIRECTIVE_RECIPIENTS', 'SDL_LEADERSHIP_DIRECTIVE_DRAFTS'],
  'sql/041_arahan_lembar_disposisi.sql': ['SDL_LEADERSHIP_DIRECTIVES', 'SDL_LEADERSHIP_DIRECTIVE_DRAFTS'],
  'sql/044_berkas_pendukung.sql': ['SDL_UNIT_WORK_FILES'],
  'sql/052_pagu_dasar_dipa.sql': ['SDL_REN_PAGU'],
  'sql/054_dokumen_final.sql': ['SDL_REN_DOKUMEN'],
  'sql/056_tahap_cek.sql': ['SDL_REN_DOKUMEN_TAHAP'],
  'sql/057_dokumen_anggaran.sql': ['SDL_REN_DOKUMEN'],
  'sql/058_dokumen_laporan.sql': ['SDL_REN_DOKUMEN'],
  'sql/060_laporan_revisi_rpd.sql': ['SDL_REN_DOKUMEN'],
  'sql/061_revisi_rpd_dipa.sql': ['SDL_REN_DOKUMEN'],
  'sql/065_tahap_sumber_surat.sql': ['SDL_REN_DOKUMEN_TAHAP'],
  // R5H33: kolom K12 Master Personel (semua ADD COLUMN; CHECK tanpa koma).
  'sql/075_sumda_personel_notulen.sql': ['SDL_SUMDA_PERSONEL'],
  // R5H38 K15/K18: jenis lampiran dan tipe berkas (ADD COLUMN ber-DEFAULT, CHECK regex tanpa koma).
  'sql/082_binfung_perkasatfung_jenis_lampiran.sql': ['SDL_BINFUNG_PERKASATFUNG_LAMPIRAN', 'SDL_BINFUNG_PERKASATFUNG_LAMPIRAN_VERSI'],
  // R5H42 K2/K4: lima kolom Master (ADD COLUMN ber-DEFAULT konstan, CHECK regex tanpa koma).
  'sql/085_sumda_ukp_lanjutan.sql': ['SDL_SUMDA_PERSONEL'],
  // R5H51 bagian C2: keterangan + hapus lunak dokumen Pemilihan (ADD COLUMN nullable saja).
  'sql/097_sumda_pengadaan_pemilihan_dokumen.sql': ['SDL_SUMDA_PENGADAAN_BERKAS'],
  // R5H51 bagian D: tautan PDF addendum (ADD COLUMN nullable saja).
  'sql/098_sumda_pengadaan_kontrak.sql': ['SDL_SUMDA_PENGADAAN_BERKAS'],
  // R5H51 bagian C3: versi PDF dokumen Pemilihan (ADD COLUMN nullable saja).
  'sql/099_sumda_pengadaan_pemilihan_versi.sql': ['SDL_SUMDA_PENGADAAN_BERKAS'],
  // R5H51 bagian E: tautan berkas ke rapat dan termin (ADD COLUMN nullable, CHECK tanpa koma).
  'sql/100_sumda_pengadaan_pelaksanaan.sql': ['SDL_SUMDA_PENGADAAN_BERKAS'],
  // R5H52 K3: dua kolom Master status_penugasan/jabatan_lama (ADD COLUMN ber-DEFAULT konstan, tanpa CHECK).
  'sql/102_sumda_absen.sql': ['SDL_SUMDA_PERSONEL'],
  // R5H53 K1–K3: tiga isian bagian formasi (ADD COLUMN nullable/ber-DEFAULT konstan, CHECK tanpa koma).
  'sql/103_sumda_absen_rekap.sql': ['SDL_SUMDA_ABSEN_BAGIAN'],
}

/** "" bila aman; selain itu alasan penolakan. `name` memakai prefiks ledger `sql/`. */
export function migrationSafetyIssue(name, body) {
  // Migrasi yang ada hanya memakai komentar baris SQL.
  const clean = body.split('\n').map((line) => {
    const i = line.indexOf('--')
    return i < 0 ? line : line.slice(0, i)
  }).join('\n')
  for (const raw of clean.split(';')) {
    const stmt = raw.split(/\s+/).filter(Boolean).join(' ').toUpperCase()
    if (stmt === '') continue
    const reviewed = REVIEWED_STATEMENTS[name]
    if (Array.isArray(reviewed) ? reviewed.includes(stmt) : reviewed === stmt) continue
    for (const forbidden of FORBIDDEN) {
      if (stmt.includes(forbidden)) return `forbidden operation "${forbidden}"`
    }
    if (stmt.startsWith('ALTER TABLE ')) {
      let clauses = ''
      for (const table of REVIEWED_ALTERS[name] ?? []) {
        const prefix = `ALTER TABLE ${table} `
        if (stmt.startsWith(prefix)) { clauses = stmt.slice(prefix.length); break }
      }
      if (clauses === '') return 'ALTER TABLE outside reviewed additive migrations'
      for (const clause of clauses.split(',')) {
        if (!clause.trim().startsWith('ADD COLUMN ')) return 'ALTER TABLE clause other than ADD COLUMN'
      }
    }
  }
  return ''
}
