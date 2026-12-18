#!/usr/bin/env node
/**
 * Suite integrasi keamanan untuk backend Express — port dari
 * `apps/backend/internal/securitytest` (9 berkas, build tag `r2d5integration`).
 *
 * KENAPA INI ADA. Harness golden-file membuktikan Express dan Go menghasilkan
 * BENTUK respons yang sama. Ia tidak membuktikan siapa yang boleh
 * mendapatkannya, dan ia tidak pernah menjalankan skenario BERURUTAN — OTP
 * dipakai dua kali, CAPTCHA diputar ulang, sesi dicabut saat sedang dipakai.
 * Suite Go menguji semua itu, tetapi menguji BINER GO. Begitu Caddy
 * mengalihkan satu prefix ke Express, suite itu tetap hijau sambil berhenti
 * menjaga backend yang sebenarnya melayani. Berkas inilah penggantinya.
 *
 * Dijalankan lewat `scripts/security-test-express.sh`, yang menyiapkan
 * PostgreSQL ephemeral terisolasi. Jangan dijalankan langsung terhadap
 * database apa pun yang datanya masih dibutuhkan.
 */
import { SecurityAssertionError } from './assert.js'
import { SecurityEnv } from './env.js'
import * as core from './scenarios/core.js'
import { verifyR3BSecureDistribution } from './scenarios/r3b.js'
import { verifyR3CDisposition } from './scenarios/r3c.js'
import { verifyR3D2Hierarchy } from './scenarios/r3d2.js'
import { verifyR3D3Leadership } from './scenarios/r3d3.js'
import { verifyR4A1Usulan } from './scenarios/r4a1.js'
import { verifyR4A2ReviewConsolidation } from './scenarios/r4a2.js'
import { verifyR4A3Budget } from './scenarios/r4a3.js'
import { verifyR4A3BProof } from './scenarios/r4a3b.js'
import { verifyR5H25MasterTahap } from './scenarios/r5h25.js'
import { verifyR5H27SumdaPersonel } from './scenarios/r5h27.js'
import { verifyR5H28SumdaKarier } from './scenarios/r5h28.js'
import { verifyR5H29SumdaDiklat } from './scenarios/r5h29.js'
import { verifyR5H30SumdaLayanan } from './scenarios/r5h30.js'
import { verifyR5H31SumdaKinerjaAset } from './scenarios/r5h31.js'
import { verifyR5H32SumdaArsipLaporan } from './scenarios/r5h32.js'
import { verifyR5H33SumdaPersonelImpor } from './scenarios/r5h33.js'
import { verifyR5H34SumdaAnimoUkp } from './scenarios/r5h34.js'
import { verifyR5H36SumdaPengadaan } from './scenarios/r5h36.js'
import { verifyR5H37SumdaNrpNip } from './scenarios/r5h37.js'
import { verifyR5H38BinfungPerkasatfung } from './scenarios/r5h38.js'
import { verifyR5H39SumdaKgb } from './scenarios/r5h39.js'
import { verifyR5H40SumdaSatyalancana } from './scenarios/r5h40.js'
import { verifyR5H41BinfungDokumenHukum, verifyR5H43BinfungPerpol } from './scenarios/r5h41.js'
import { verifyR5H42SumdaUkpLanjutan } from './scenarios/r5h42.js'
import { verifyR5H44PerkasatfungRujukan } from './scenarios/r5h44.js'
import { verifyR5H45BinfungPerkapSop } from './scenarios/r5h45.js'
import { verifyR5H46SumdaKendaraan } from './scenarios/r5h46.js'
import { verifyR5H47BinfungSpip } from './scenarios/r5h47.js'
import { verifyR5H48BinfungAbk } from './scenarios/r5h48.js'
import { verifyR5H49BinfungPetaProses } from './scenarios/r5h49.js'
import { verifyR5H50SumdaBelanjaRutin } from './scenarios/r5h50.js'
import { verifyR5H51SumdaAlmatsusPersiapan } from './scenarios/r5h51.js'
import { verifyR5H52SumdaAbsen } from './scenarios/r5h52.js'
import { verifyR5H53SumdaAbsenRekap } from './scenarios/r5h53.js'
import { verifyR5H55SumdaAbsenKeluarMasuk } from './scenarios/r5h55.js'
import { verifyR5H56SumdaMasterDataPersonel } from './scenarios/r5h56.js'
import { verifyR5H57SumdaMasterDataTahap2 } from './scenarios/r5h57.js'
import { verifyR6CBadCredentials, verifyR6CFilterBeforeFetch, verifyR6CGuards, verifyR6CNoLeak, verifyR6CS3Isolation } from './scenarios/r6c.js'

/**
 * URUTAN INI ADALAH BAGIAN DARI UJINYA, sama seperti di Go.
 *
 * Skenario berbagi state: 05 yang membuat sesi `op`, 07 yang membuat sesi
 * Superadmin, 09 yang membuat dokumen yang dibaca 13. Menjalankannya acak atau
 * paralel bukan "mempercepat" — ia menguji hal yang berbeda.
 *
 * 09b–09i sengaja memakai penomoran bersisipan, bukan 14–21, supaya tetap
 * sejajar satu lawan satu dengan nama subtest di Go dan laporan keduanya bisa
 * ditaruh berdampingan.
 */
const SCENARIOS = [
  ['01_public_status_and_secure_headers', core.publicStatusAndSecureHeaders],
  ['02_anonymous_admin_and_documents_denied', core.anonymousDenied],
  ['03_csrf_origin_and_token_required', core.csrfOriginAndToken],
  ['04_captcha_invalid_replay_and_expiry', core.captchaInvalidReplayExpiry],
  ['05_non_superadmin_otp_off_login', core.passwordOnlyLogin],
  ['06_otp_on_and_superadmin_fail_closed_without_smtp', core.otpFailClosedWithoutSmtp],
  ['07_expired_otp_denied_and_valid_otp_single_use', core.otpExpiryAndSingleUse],
  ['08_superadmin_operational_and_delegation_access_denied', core.superadminOperationalDenied],
  ['09_role_scope_and_cross_unit_document_enforced', core.roleScopeAndCrossUnit],
  ['09b_r3b_secure_distribution', verifyR3BSecureDistribution],
  ['09c_r3c_r3d1_disposition_review', verifyR3CDisposition],
  ['09d_r3d2_parent_child_hierarchy', verifyR3D2Hierarchy],
  ['09e_r3d3_leadership_final_approval', verifyR3D3Leadership],
  ['09f_r4a1_subbagren_usulan_access', verifyR4A1Usulan],
  ['09g_r4a2_internal_review_consolidation', verifyR4A2ReviewConsolidation],
  ['09h_r4a3_verified_budget_realization', verifyR4A3Budget],
  ['09i_r4a3b_private_evidence_reconciliation', verifyR4A3BProof],
  ['10_protected_profile_avatar_and_input_validation', core.profileAvatarAndValidation],
  ['11_otp_toggle_audit_and_live_session_revocation', core.otpToggleAndSessionRevocation],
  ['12_logout_and_disabled_account_rejected', core.logoutAndDisabledAccount],
  ['13_unauthorized_mutation_and_no_secret_leak', core.unauthorizedMutationNoLeak],
  // Skenario EXPRESS SAJA (tanpa padanan Go): berawalan x, selalu setelah urutan 1:1 di atas.
  ['x1_r5h25_master_tahap_admin_guard', verifyR5H25MasterTahap],
  ['x2_r5h27_sumda_personel_guard', verifyR5H27SumdaPersonel],
  ['x3_r5h28_sumda_karier_guard', verifyR5H28SumdaKarier],
  ['x4_r5h29_sumda_diklat_guard', verifyR5H29SumdaDiklat],
  ['x5_r5h30_sumda_layanan_guard', verifyR5H30SumdaLayanan],
  ['x6_r5h31_sumda_kinerja_aset_guard', verifyR5H31SumdaKinerjaAset],
  ['x7_r5h32_sumda_arsip_laporan_guard', verifyR5H32SumdaArsipLaporan],
  // R6C: object storage (RustFS sekali pakai di jaringan terisolasi). Berurutan: x8 menyiapkan state x9–x11.
  ['x8_r6c_s3_sql_filter_before_object', verifyR6CS3Isolation],
  ['x9_r6c_s3_superadmin_and_mcp_denied', verifyR6CGuards],
  ['x10_r6c_no_storage_key_or_host_leak', verifyR6CNoLeak],
  ['x11_r6c_bad_s3_credentials_fail_closed', verifyR6CBadCredentials],
  ['x12_r6c_sql_filter_happens_before_object_fetch', verifyR6CFilterBeforeFetch],
  // R5H33: impor Excel Master Personel + master Jabatan/Bagian (setelah urutan R6C).
  ['x13_r5h33_sumda_personel_impor_guard', verifyR5H33SumdaPersonelImpor],
  // R5H34: Animo SIP (impor ganti utuh) + Prediksi/Rekap UKP + DSP.
  ['x14_r5h34_sumda_animo_ukp_guard', verifyR5H34SumdaAnimoUkp],
  // R5H36: Pengadaan barang/jasa.
  ['x15_r5h36_sumda_pengadaan_guard', verifyR5H36SumdaPengadaan],
  // R5H37: NRP dan NIP dipisah.
  ['x16_r5h37_sumda_nrp_nip_guard', verifyR5H37SumdaNrpNip],
  // R5H38: Perkasatfung Binfung.
  ['x17_r5h38_binfung_perkasatfung_guard', verifyR5H38BinfungPerkasatfung],
  // R5H39: KGB (jadwal, register, rekap, impor RAKAP).
  ['x18_r5h39_sumda_kgb_guard', verifyR5H39SumdaKgb],
  // R5H40: Satyalancana (calon, register penerimaan, rekap).
  ['x19_r5h40_sumda_satyalancana_guard', verifyR5H40SumdaSatyalancana],
  // R5H41: Dokumen Hukum Binfung.
  ['x20_r5h41_binfung_dokumen_hukum_guard', verifyR5H41BinfungDokumenHukum],
  // R5H42: UKP bintara, daftar periksa berkas UKP, kolom Master pendidikan.
  ['x21_r5h42_sumda_ukp_lanjutan_guard', verifyR5H42SumdaUkpLanjutan],
  // R5H43: Perpol Binfung (cetakan Dokumen Hukum + pemisahan hak).
  ['x22_r5h43_binfung_perpol_guard', verifyR5H43BinfungPerpol],
  // R5H44: rujukan Perkasatfung multi-entri (pemisahan hak menu sumber, pemecahan data lama 087).
  ['x23_r5h44_binfung_perkasatfung_rujukan_guard', verifyR5H44PerkasatfungRujukan],
  // R5H45: menu Perkap dan SOP (satu tabel, dipisah hierarki; hak per menu; Perkap Sah sebagai sumber rujukan).
  ['x24_r5h45_binfung_perkap_sop_guard', verifyR5H45BinfungPerkapSop],
  // R5H46: Kendaraan Dinas Subbagsumda (ruang kerja Logistik).
  ['x25_r5h46_sumda_kendaraan_guard', verifyR5H46SumdaKendaraan],
  // R5H47: SPIP Binfung (master organisasi/uraian/butir, kegiatan, berkas berversi).
  ['x26_r5h47_binfung_spip_guard', verifyR5H47BinfungSpip],
  // R5H48: ABK Binfung (impor Rekapitulasi SI ABK, snapshot, < 90%).
  ['x27_r5h48_binfung_abk_guard', verifyR5H48BinfungAbk],
  // R5H49: Peta Proses Bisnis Binfung (judul + satu berkas berversi PDF/PNG/JPG/WEBP).
  ['x28_r5h49_binfung_peta_proses_guard', verifyR5H49BinfungPetaProses],
  // R5H50: Belanja Rutin Pengadaan Subbagsumda (RPD per item, impor Excel, PDF kontrak).
  ['x29_r5h50_sumda_belanja_rutin_guard', verifyR5H50SumdaBelanjaRutin],
  ['x30_r5h51_sumda_almatsus_persiapan_guard', verifyR5H51SumdaAlmatsusPersiapan],
  // R5H52: Absen tahap 1 Subbagsumda (nominatif per bagian, Gabungan, formasi/DSP jabatan, impor Excel).
  ['x31_r5h52_sumda_absen_guard', verifyR5H52SumdaAbsen],
  // R5H53: Absen tahap 2 Subbagsumda (lima rekap, DSP golongan, tutup buku bulanan).
  ['x32_r5h53_sumda_absen_rekap_guard', verifyR5H53SumdaAbsenRekap],
  // R5H55: Absen tahap 3 Subbagsumda (register Keluar-Masuk, riwayat Sprin Luar Struktur, arsip kejadian).
  ['x33_r5h55_sumda_absen_keluar_masuk_guard', verifyR5H55SumdaAbsenKeluarMasuk],
  // R5H56: daftar pilihan Master Personel dikelola Superadmin (lima set Master Data, validasi nama, audit).
  ['x34_r5h56_sumda_master_data_personel_guard', verifyR5H56SumdaMasterDataPersonel],
  // R5H57: daftar pilihan Subbagsumda tahap 2 (enam set Master Data, ganti nama berantai, rute opsi per modul).
  ['x35_r5h57_sumda_master_data_tahap2_guard', verifyR5H57SumdaMasterDataTahap2],
]

function line(text = '') {
  process.stdout.write(`${text}\n`)
}

async function main() {
  line('='.repeat(62))
  line(' SIERA DELTA LIMA | UJI INTEGRASI KEAMANAN — BACKEND EXPRESS')
  line('='.repeat(62))

  const env = new SecurityEnv()
  const started = process.hrtime.bigint()
  let passed = 0
  const failures = []

  try {
    await env.setup()
    line(`Skema dibangun, 5 akun fixture dibuat, server di ${env.base}`)
    line('')

    // State bersama antar skenario, padanan variabel `op`, `outsider`, `sa`,
    // dan `docID` di TestR2D5EndToEndSecurity.
    const ctx = { env, op: null, outsider: null, sa: null, docID: '' }

    for (const [name, fn] of SCENARIOS) {
      // Kegagalan satu skenario TIDAK menghentikan sisanya, meniru t.Run():
      // skenario berikutnya kemungkinan ikut merah karena state-nya hilang,
      // dan kegagalan PERTAMA-lah yang harus dibaca lebih dulu.
      try {
        await fn(ctx)
        passed++
        line(`  LULUS  ${name}`)
      } catch (error) {
        failures.push({ name, error })
        const kind = error instanceof SecurityAssertionError ? '' : `[${error.constructor.name}] `
        line(`  GAGAL  ${name}`)
        line(`           ${kind}${error.message}`)
      }
    }
  } catch (error) {
    line('')
    line(`SETUP GAGAL: ${error.message}`)
    line('Tidak ada satu pun skenario yang dijalankan.')
    await env.teardown().catch(() => {})
    process.exit(2)
  }

  await env.teardown()

  const seconds = Number(process.hrtime.bigint() - started) / 1e9
  line('')
  line('='.repeat(62))
  if (failures.length === 0) {
    line(`LULUS — ${passed}/${SCENARIOS.length} skenario keamanan, ${seconds.toFixed(1)} detik.`)
    process.exit(0)
  }
  line(`GAGAL — ${failures.length} dari ${SCENARIOS.length} skenario, ${seconds.toFixed(1)} detik.`)
  line('')
  line('Skenario yang gagal, berurutan — perbaiki yang PERTAMA lebih dulu:')
  for (const f of failures) line(`  ${f.name}`)
  line('')
  line('Kegagalan di sini berarti salah satu dari dua hal, dan keduanya serius:')
  line('  (a) port-nya keliru, atau')
  line('  (b) Express benar-benar berperilaku berbeda dari Go pada jalur otorisasi.')
  line('Jangan melonggarkan pemeriksaan sampai jelas yang mana.')
  process.exit(1)
}

await main()
