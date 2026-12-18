import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

/**
 * Runner migrasi skema, port dari `apps/backend/internal/migrations/migrate.go`.
 *
 * R6A (2026-11-30): backend Go dipensiunkan. Berkas SQL kini di `db/migrations/` (folder netral,
 * dipindah byte-identik dari folder Go) dan runner ini satu-satunya yang menerapkannya.
 *
 * Empat detail ledger yang dipertahankan dari era Go. Database yang sudah berjalan mencatat
 * migrasi dengan format ini, jadi mengubahnya membuat `verify()` melaporkan migrasi hilang atau
 * checksum berbeda:
 *
 *   1. `filename` disimpan BERIKUT prefiks `sql/` (`sql/001_core.sql`), karena
 *      Go memakai `fs.Glob(sqlFiles, "sql/*.sql")` yang mengembalikan jalur
 *      ber-prefiks. Menyimpan basename saja membuat `Verify()` Go melaporkan
 *      seluruh 33 migrasi hilang.
 *   2. Checksum adalah sha256 atas **byte mentah** berkas, hex huruf kecil.
 *      Membaca sebagai string lalu menormalkan akhir baris akan mengubahnya.
 *   3. Urutannya hasil sort leksikografis atas nama ber-prefiks, sama seperti
 *      `sort.Strings` di Go.
 *   4. SELURUH berkas diterapkan dalam **SATU** transaksi, bukan satu
 *      transaksi per berkas. Go membuka `tx` sekali di luar loop; kegagalan di
 *      berkas ke-20 karena itu mengembalikan database ke keadaan semula, bukan
 *      meninggalkannya separuh termigrasi.
 */

const LOCK_KEY = 20261017

const CREATE_LEDGER = `CREATE TABLE IF NOT EXISTS sdl_schema_migrations (
 filename TEXT PRIMARY KEY,
 checksum CHAR(64) NOT NULL,
 applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`

/**
 * Manifes eksplisit (dulu padanan `TestEmbeddedMigrationOrderAndSafety` di Go).
 *
 * Pemeriksaannya ada di JALUR EKSEKUSI: berkas asing, hilang, atau berubah urutan membuat runner
 * MENOLAK JALAN, bukan diam-diam menerapkan sesuatu yang belum ditinjau. Sejak R6A, `test/
 * migrations.test.js` juga memeriksanya (bersama pengaman `safety.js`) di CI dan saat build image.
 *
 * Menambah migrasi = menambah berkas di `db/migrations/` dan satu baris di daftar ini.
 */
export const MANIFEST = [
  'sql/001_core.sql',
  'sql/002_security.sql',
  'sql/003_role_editor.sql',
  'sql/004_users_access.sql',
  'sql/005_access_delegation.sql',
  'sql/006_superadmin_limited.sql',
  'sql/007_urmin_incoming.sql',
  'sql/008_local_captcha_otp_policy.sql',
  'sql/009_self_profile.sql',
  'sql/010_urmin_attachments_distribution.sql',
  'sql/011_urmin_dispositions.sql',
  'sql/012_disposition_review_sla.sql',
  'sql/013_disposition_hierarchy.sql',
  'sql/014_leadership_approval.sql',
  'sql/015_subbagren_usulan.sql',
  'sql/016_subbagren_review_consolidation.sql',
  'sql/017_subbagren_budget_realization.sql',
  'sql/018_subbagren_evidence_reconciliation.sql',
  'sql/019_unit_berkas_tugas.sql',
  'sql/020_sumda_master_crud.sql',
  'sql/021_polri_rank_master.sql',
  'sql/022_binfung_master_crud.sql',
  'sql/023_urmin_register_crud.sql',
  'sql/024_urmin_flexible_intake.sql',
  'sql/025_outgoing_review.sql',
  'sql/026_urmin_email_outbox.sql',
  'sql/027_urmin_attachment_10mb.sql',
  'sql/028_project_roadmap.sql',
  'sql/029_bagrenmin_portal.sql',
  'sql/030_urmin_intake_mail_outbox.sql',
  'sql/031_direct_leadership_directives.sql',
  'sql/032_leadership_directive_drafts.sql',
  'sql/033_leadership_directive_files.sql',
  'sql/034_urmin_derajat_doc_kind.sql',
  'sql/035_directive_incoming_link.sql',
  'sql/036_disposition_files.sql',
  'sql/037_surat_kode_arsip.sql',
  'sql/038_surat_jenis.sql',
  'sql/039_surat_nomor_urut.sql',
  'sql/040_arahan_bagian.sql',
  'sql/041_arahan_lembar_disposisi.sql',
  'sql/042_surat_keluar_opsi.sql',
  'sql/043_arahan_paur.sql',
  'sql/044_berkas_pendukung.sql',
  'sql/045_ttd_kabag.sql',
  'sql/046_nomor_reservasi.sql',
  'sql/047_opsi_dropdown.sql',
  'sql/048_opsi_agenda_hadir.sql',
  'sql/049_progar_pagu.sql',
  'sql/050_realisasi_kegiatan.sql',
  'sql/051_dokumen_kinerja.sql',
  'sql/052_pagu_dasar_dipa.sql',
  'sql/053_dokumen_tahap.sql',
  'sql/054_dokumen_final.sql',
  'sql/055_tahap_lampiran_banyak.sql',
  'sql/056_tahap_cek.sql',
  'sql/057_dokumen_anggaran.sql',
  'sql/058_dokumen_laporan.sql',
  'sql/059_realisasi_dokumen.sql',
  'sql/060_laporan_revisi_rpd.sql',
  'sql/061_revisi_rpd_dipa.sql',
  'sql/062_myinterest_impor.sql',
  'sql/063_dokumen_lampiran.sql',
  'sql/064_persuratan_antar_unit.sql',
  'sql/065_tahap_sumber_surat.sql',
  'sql/066_arahan_tindak_lanjut.sql',
  'sql/067_master_tahap.sql',
  'sql/068_sumda_personel_pensiun.sql',
  'sql/069_sumda_karier_mutasi.sql',
  'sql/070_sumda_diklat_kompetensi.sql',
  'sql/071_sumda_cuti_kesejahteraan.sql',
  'sql/072_sumda_kinerja_aset.sql',
  'sql/073_sumda_arsip_laporan.sql',
  'sql/074_object_storage.sql',
  'sql/075_sumda_personel_notulen.sql',
  'sql/076_sumda_pengadaan.sql',
  'sql/077_sumda_animo_ukp.sql',
  'sql/078_sumda_personel_nrp_nip.sql',
  // 079 dicadangkan R5H15; runner hanya menuntut kesamaan dengan MANIFEST.
  'sql/080_binfung_perkasatfung.sql',
  'sql/081_sumda_kgb.sql',
  // R5H38 K15–K20: jenis lampiran Rapat Pembahasan.
  'sql/082_binfung_perkasatfung_jenis_lampiran.sql',
  // R5H40: Satyalancana Subbagsumda (register penerimaan).
  'sql/083_sumda_satyalancana.sql',
  // R5H41: Dokumen Hukum Subbagbinfung.
  'sql/084_binfung_dokumen_hukum.sql',
  // R5H42: UKP lanjutan (kolom Master status dikum/akreditasi/Dikjur/penanda percepatan + daftar periksa berkas).
  // Bisa diterapkan setelah 086 di database yang lebih dulu menerima R5H43: runner menerapkan per berkas yang belum tercatat.
  'sql/085_sumda_ukp_lanjutan.sql',
  // R5H43: Perpol Subbagbinfung.
  'sql/086_binfung_perpol.sql',
  // R5H44: rujukan Perkasatfung multi-entri.
  'sql/087_binfung_perkasatfung_rujukan.sql',
  // R5H45: menu Perkap dan SOP (hierarki) + Perkap Sah sebagai sumber rujukan.
  'sql/088_binfung_perkap_sop.sql',
  // R5H46: Kendaraan Dinas Subbagsumda (ruang kerja Logistik).
  'sql/089_sumda_kendaraan.sql',
  // R5H47: SPIP Subbagbinfung (data dukung per tahun, organisasi, uraian, butir).
  'sql/090_binfung_spip.sql',
  // R5H48: ABK Subbagbinfung (impor Rekapitulasi SI ABK).
  'sql/091_binfung_abk.sql',
  // R5H49: Peta Proses Bisnis Subbagbinfung (flowchart berversi).
  'sql/092_binfung_peta_proses.sql',
  // R5H50: Belanja Rutin Pengadaan Subbagsumda (RPD per item, rencana/realisasi bulanan).
  'sql/093_sumda_belanja_rutin.sql',
  // R5H51: referensi REN + penanggung jawab Paket Almatsus boleh kosong (memperlebar CHECK saja).
  'sql/094_sumda_pengadaan_opsional.sql',
  // R5H51 bagian B: isian tahap Persiapan (SPH, spektek, HPS, durasi), versi berkas, tahap selesai.
  'sql/095_sumda_pengadaan_persiapan.sql',
  // R5H51 bagian C: butir berkas Pemilihan (dokumen kualifikasi, dokumen penawaran) — memperlebar CHECK saja.
  'sql/096_sumda_pengadaan_pemilihan.sql',
  // R5H51 bagian C2: dokumen Pemilihan berupa daftar (keterangan, hapus lunak) — ADD COLUMN saja.
  'sql/097_sumda_pengadaan_pemilihan_dokumen.sql',
  // R5H51 bagian D: isian tahap Kontrak (kontrak, termin, addendum) — CHECK butir diperlebar + tabel baru + ADD COLUMN.
  'sql/098_sumda_pengadaan_kontrak.sql',
  // R5H51 bagian C3: versi PDF dokumen Pemilihan (induk_id) — ADD COLUMN saja.
  'sql/099_sumda_pengadaan_pemilihan_versi.sql',
  // R5H51 bagian E: isian tahap Pelaksanaan (rapat, BAST termin) — CHECK butir diperlebar + tabel baru + ADD COLUMN.
  'sql/100_sumda_pengadaan_pelaksanaan.sql',
  // R5H51 bagian E: berkas Pelaksanaan — kolom butir 16 huruf, batas 10 MB (memperlebar saja).
  'sql/101_sumda_pengadaan_berkas_pelaksanaan.sql',
  // R5H52: Absen tahap 1 — formasi bagian/jabatan (DSP), dua kolom Master (ADD COLUMN), permission absen.
  'sql/102_sumda_absen.sql',
  // R5H53: Absen tahap 2 — isian rekap bagian (ADD COLUMN), DSP golongan (13 baris), arsip tutup buku.
  'sql/103_sumda_absen_rekap.sql',
  // R5H55: Absen tahap 3 — register Keluar-Masuk, riwayat Sprin Luar Struktur, kejadian beku di arsip (CREATE saja).
  'sql/104_sumda_absen_keluar_masuk.sql',
  // R5H56: daftar pilihan Master Personel (Superadmin) — CHECK agama dilonggarkan + isi awal lima set (tanpa UPDATE).
  'sql/105_sumda_master_data_personel.sql',
  // R5H57: daftar pilihan Sumda tahap 2 (Superadmin) — CHECK enam kolom dilonggarkan + isi awal enam set (tanpa UPDATE).
  'sql/106_sumda_master_data_tahap2.sql',
]

/**
 * Lokasi berkas SQL (`db/migrations/` di root repo). Dapat ditimpa `SDL_MIGRATIONS_DIR` karena di
 * dalam container jalur relatif terhadap source tidak selalu ada: image menyalinnya ke
 * `/app/migrations/sql`, dan stack uji keamanan mem-bind-mount direktori yang sama read-only.
 */
export function migrationsDir(env = process.env) {
  const override = (env.SDL_MIGRATIONS_DIR ?? '').trim()
  if (override !== '') return override
  return resolve(import.meta.dirname, '../../../../db/migrations')
}

/** Daftar migrasi terurut beserta isi dan checksum-nya. */
export async function load(dir = migrationsDir()) {
  let entries
  try {
    entries = await readdir(dir)
  } catch (error) {
    throw new Error(`cannot read migration directory ${dir}: ${error.message}`)
  }
  const names = entries.filter((n) => n.endsWith('.sql')).map((n) => `sql/${n}`).sort()
  if (names.length === 0) throw new Error(`empty SQL migration set in ${dir}`)

  if (names.length !== MANIFEST.length) {
    throw new Error(`expected ${MANIFEST.length} migration files, found ${names.length} in ${dir}`)
  }
  for (let i = 0; i < names.length; i++) {
    if (names[i] !== MANIFEST[i]) {
      throw new Error(`migration ${i + 1}: expected ${MANIFEST[i]}, found ${names[i]}`)
    }
  }

  const out = []
  for (const name of names) {
    // Dibaca sebagai Buffer, BUKAN string. sha256 Go dihitung atas byte mentah;
    // dekode-lalu-encode-ulang akan mengubah checksum pada berkas apa pun yang
    // bukan ASCII murni, dan Go lalu menolak start dengan "checksum mismatch".
    const data = await readFile(join(dir, name.slice('sql/'.length)))
    out.push({
      name,
      statement: data.toString('utf8'),
      checksum: createHash('sha256').update(data).digest('hex'),
    })
  }
  return out
}

/**
 * Menerapkan migrasi yang belum tercatat. Idempoten, dan menolak kalau isi
 * berkas yang SUDAH diterapkan berubah — mengedit migrasi yang sudah berjalan
 * adalah cara paling mudah membuat dua lingkungan diam-diam berbeda skema.
 *
 * @returns {Promise<{applied: string[], skipped: number}>}
 */
export async function run(pool) {
  const items = await load()
  const client = await pool.connect()
  const applied = []
  try {
    await client.query('BEGIN')
    // Lock tingkat transaksi: dua proses yang start bersamaan tidak boleh
    // menerapkan berkas yang sama dua kali. Dilepas otomatis saat COMMIT.
    await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY])
    await client.query(CREATE_LEDGER)
    for (const m of items) {
      const { rows } = await client.query(
        'SELECT checksum FROM sdl_schema_migrations WHERE filename=$1',
        [m.name],
      )
      if (rows.length > 0) {
        if (rows[0].checksum !== m.checksum) {
          throw new Error(`migration checksum changed: ${m.name}`)
        }
        continue
      }
      // SATU berkas memuat BANYAK perintah DDL. Dikirim tanpa parameter supaya
      // `pg` memakai simple query protocol — padanan
      // pgx.QueryExecModeSimpleProtocol di Go. Menambahkan parameter apa pun
      // akan memaksa extended protocol, yang hanya menerima satu pernyataan.
      await client.query(m.statement)
      await client.query(
        'INSERT INTO sdl_schema_migrations(filename, checksum) VALUES($1, $2)',
        [m.name, m.checksum],
      )
      applied.push(m.name)
    }
    await client.query('COMMIT')
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch {
      // Rollback yang gagal tidak boleh menutupi error aslinya.
    }
    throw error
  } finally {
    client.release()
  }
  return { applied, skipped: items.length - applied.length }
}

/**
 * Padanan `migrations.Verify()`: menolak kalau ada migrasi yang belum
 * diterapkan atau checksum-nya bergeser. Go memanggilnya di setiap start
 * normal dan menolak menyala kalau gagal.
 */
export async function verify(pool) {
  const items = await load()
  for (const m of items) {
    const { rows } = await pool.query(
      'SELECT checksum FROM sdl_schema_migrations WHERE filename=$1',
      [m.name],
    )
    if (rows.length === 0) throw new Error(`missing migration ${m.name}`)
    if (rows[0].checksum !== m.checksum) throw new Error(`schema checksum mismatch: ${m.name}`)
  }
  return items.length
}
