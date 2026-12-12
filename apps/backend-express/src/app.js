import express from 'express'

import { createAuthRouter } from './auth/routes.js'
import { Mailer } from './auth/mailer.js'
import { requireOperational, requireRoleEditor } from './auth/guards.js'
import { errorHandler, notFound, requestId, securityHeaders } from './http/middleware.js'
import { writeJson } from './http/respond.js'
import { createAdminRouter } from './modules/admin/index.js'
import { createBinfungRouter } from './modules/unitwork/binfung.js'
import { createSumdaRouter } from './modules/unitwork/sumda.js'
import { createKodeArsipRouter, createJenisSuratRouter } from './modules/unitwork/kode-arsip.js'
import { createSuratOpsiRouter } from './modules/unitwork/surat-opsi.js'
import { createOpsiDropdownRouter } from './modules/unitwork/opsi-dropdown.js'
import { createMasterDataRouter } from './modules/unitwork/master-data.js'
import { createMasterTahapRouter } from './modules/subbagren/master-tahap.js'
import { createUrminRegisterRouter } from './modules/unitwork/urmin-register.js'
import { createTtdRouter } from './modules/unitwork/outgoing-sign.js'
import { createUnitWorkRouter } from './modules/unitwork/work.js'
import { createPortalRouter } from './modules/portal/index.js'
import { createBudgetRouter } from './modules/subbagren/budget.js'
import { createProgarRouter } from './modules/subbagren/progar.js'
import { createSumdaDashboardRouter, createSumdaPensiunRouter, createSumdaPersonelRouter } from './modules/subbagsumda/personel.js'
import { createSumdaKarierRouter } from './modules/subbagsumda/karier.js'
import { createSumdaDiklatRouter } from './modules/subbagsumda/diklat.js'
import { createSumdaKompetensiRouter } from './modules/subbagsumda/kompetensi.js'
import { createSumdaCutiRouter } from './modules/subbagsumda/cuti.js'
import { createSumdaKesejahteraanRouter } from './modules/subbagsumda/kesejahteraan.js'
import { createSumdaKinerjaRouter } from './modules/subbagsumda/kinerja.js'
import { createSumdaAsetRouter } from './modules/subbagsumda/aset.js'
import { createSumdaKendaraanRouter } from './modules/subbagsumda/kendaraan.js'
import { createSumdaArsipRouter } from './modules/subbagsumda/arsip.js'
import { createSumdaLaporanRouter } from './modules/subbagsumda/laporan.js'
import { createSumdaPengadaanRouter } from './modules/subbagsumda/pengadaan.js'
import { createSumdaRutinRouter } from './modules/subbagsumda/pengadaan-rutin.js'
import { createPerkapRouter, createPerkasatfungRouter, createSopRouter } from './modules/subbagbinfung/perkasatfung.js'
import { createDokumenHukumRouter } from './modules/subbagbinfung/dokumen-hukum.js'
import { createPerpolRouter } from './modules/subbagbinfung/perpol.js'
import { createSpipRouter } from './modules/subbagbinfung/spip.js'
import { createAbkRouter } from './modules/subbagbinfung/abk.js'
import { createPetaProsesBerandaRouter, createPetaProsesRouter } from './modules/subbagbinfung/peta-proses.js'
import { createSumdaAnimoRouter } from './modules/subbagsumda/animo.js'
import { createSumdaUkpRouter } from './modules/subbagsumda/ukp.js'
import { createSumdaKgbRouter } from './modules/subbagsumda/kgb.js'
import { createSumdaSatyalancanaRouter } from './modules/subbagsumda/satyalancana.js'
import { createSumdaAbsenRouter } from './modules/subbagsumda/absen.js'
import { createPerencanaanRouter } from './modules/subbagren/perencanaan.js'
import { createUsulanRouter } from './modules/subbagren/usulan.js'
import { createExecutiveRouter } from './modules/executive/index.js'
import { createDirectivesRouter } from './modules/directives/index.js'
import { createDispositionsRouter } from './modules/urmin/dispositions.js'
import { createDistributionInboxRouter } from './modules/urmin/distribution-inbox.js'
import { createSuratMasukRouter } from './modules/urmin/surat-masuk.js'
import { createPersuratanRouter } from './modules/persuratan/index.js'
import { createFileStore } from './storage/files.js'

/**
 * Perakitan router, padanan NewRouterWithAuth (internal/httpapi/router.go:32).
 *
 * URUTAN PENDAFTARAN ADALAH KONTRAK. chi memakai radix tree sehingga segmen
 * statis selalu menang atas parameter, apa pun urutan deklarasinya. Express
 * mencocokkan BERURUTAN — route statis wajib didaftarkan sebelum `:param` yang
 * setara, kalau tidak ia tidak akan pernah tereksekusi.
 *
 * Tahap 2 baru memasang /api/v1/auth. Mount lain menyusul di Tahap 4.
 */
export function createApp({ pool, config, mailer: injectedMailer, files: injectedFiles }) {
  const app = express()

  // R6C: satu lapisan penyimpanan berkas per proses (K12), diteruskan ke router seperti `config`.
  // Bawaan dibuat dari config (mode 'db' bila SDL_FILE_STORAGE kosong) sehingga pemanggil lama
  // (suite keamanan, verify) tetap berperilaku seperti sebelum R6C.
  const files = injectedFiles ?? createFileStore(config)

  // Go membaca RemoteAddr langsung dan SENGAJA tidak mempercayai header
  // X-Forwarded-For. 'trust proxy' dibiarkan mati supaya req.socket.remoteAddress
  // tetap jadi sumber IP, sama seperti remoteIP() di captcha.go:26.
  app.set('trust proxy', false)
  app.disable('x-powered-by')
  app.set('etag', false)

  app.use(requestId)
  app.use(securityHeaders)

  // Satu Mailer dipakai bersama lapisan auth dan worker outbox, meniru
  // main.go yang membuat `smtpMailer` sekali lalu menyerahkannya ke keduanya.
  const mailer = injectedMailer ?? new Mailer(config.smtp)

  // ---- Di luar /api/v1 ----
  app.get('/healthz', (req, res) => {
    writeJson(res, 200, { status: 'alive' })
  })

  app.get('/readyz', async (req, res) => {
    const ready = await pingDatabase(pool)
    if (!ready) {
      writeJson(res, 503, { status: 'unavailable' })
      return
    }
    writeJson(res, 200, { status: 'ready' })
  })

  // ---- /api/v1 ----
  const v1 = express.Router()
  v1.use('/auth', createAuthRouter({ pool, config, mailer }))

  // Modul identitas: Superadmin + identity.roles.manage.
  v1.use('/admin', requireRoleEditor(pool, config), createAdminRouter({ pool, config, files }))
  // R5G12: master data persuratan. Guard Superadmin yang sama dengan /admin
  // lainnya — ini konfigurasi, bukan pekerjaan unit. Mount terpisah supaya
  // /master/:set tidak bersaing dengan route ber-parameter di createAdminRouter.
  // R5H25: tahap pekerjaan aktif/nonaktif. Dipasang di path-nya sendiri dan SEBELUM master data
  // persuratan supaya /master/tahap-pekerjaan[/:jenis] tidak ditangkap /master/:set (404), dan
  // supaya request /admin lainnya tidak menjalankan guard tambahan.
  v1.use('/admin/master/tahap-pekerjaan', requireRoleEditor(pool, config), createMasterTahapRouter({ pool }))
  v1.use('/admin', requireRoleEditor(pool, config), createMasterDataRouter({ pool }))

  // Modul operasional: Superadmin justru DITOLAK di sini.
  const operational = requireOperational(pool, config)
  v1.use('/subbagsumda/registry', operational, createSumdaRouter({ pool, config, files }))
  v1.use('/subbagbinfung/registry', operational, createBinfungRouter({ pool, config, files }))
  v1.use('/urmin/registry', operational, createUrminRegisterRouter({ pool, config, files }))
  // R5G10: master kode arsip. Mount sendiri, BUKAN sub-path /urmin/registry —
  // di sana ia akan bersaing dengan /:id, dan Express mencocokkan route secara
  // berurutan sehingga segmen statis tidak otomatis menang.
  v1.use('/urmin/kode-arsip', operational, createKodeArsipRouter({ pool }))
  v1.use('/urmin/jenis-surat', operational, createJenisSuratRouter({ pool }))
  v1.use('/urmin/surat-opsi', operational, createSuratOpsiRouter({ pool }))
  // R5H8: pilihan dropdown umum per unit (migrasi 047, Express saja). Prefix
  // per unit supaya ikut peralihan Caddy yang sudah ada (urmin, subbag*).
  v1.use('/urmin/opsi-dropdown', operational, createOpsiDropdownRouter({ pool, unit: 'urmin' }))
  v1.use('/subbagsumda/opsi-dropdown', operational, createOpsiDropdownRouter({ pool, unit: 'subbagsumda' }))
  v1.use('/subbagbinfung/opsi-dropdown', operational, createOpsiDropdownRouter({ pool, unit: 'subbagbinfung' }))
  // R5H38: Perkasatfung (migrasi 080, Express saja). Mount spesifik, tidak bertabrakan dengan /subbagbinfung/registry.
  // R5H45: Perkap dan SOP memakai cetakan yang sama atas tabel yang sama, dipisah oleh kolom hierarki (migrasi 088).
  v1.use('/subbagbinfung/perkap', operational, createPerkapRouter({ pool, config, files }))
  v1.use('/subbagbinfung/perkasatfung', operational, createPerkasatfungRouter({ pool, config, files }))
  v1.use('/subbagbinfung/sop', operational, createSopRouter({ pool, config, files }))
  // R5H49: Peta Proses Bisnis Subbagbinfung (migrasi 092, Express saja).
  v1.use('/subbagbinfung/peta-proses', operational, createPetaProsesRouter({ pool, config, files }))
  // R5H49b: Peta Proses Bisnis baca-saja di beranda untuk semua akun operasional (predikat hakBeranda di SQL).
  v1.use('/beranda/peta-proses', operational, createPetaProsesBerandaRouter({ pool, config, files }))
  // R5H41: Dokumen Hukum (migrasi 084, Express saja).
  v1.use('/subbagbinfung/dokumen-hukum', operational, createDokumenHukumRouter({ pool, config, files }))
  // R5H43: Perpol Subbagbinfung (cetakan yang sama dengan Dokumen Hukum, tabel dan hak sendiri).
  v1.use('/subbagbinfung/perpol', operational, createPerpolRouter({ pool, config, files }))
  // R5H47: SPIP Subbagbinfung (migrasi 090, Express saja). Menggantikan menu RB & SPIP; registry kind=rb tidak disentuh.
  v1.use('/subbagbinfung/spip', operational, createSpipRouter({ pool, config, files }))
  // R5H48: ABK Subbagbinfung (migrasi 091, Express saja): snapshot impor SI ABK. Registry kind=abk tidak disentuh.
  v1.use('/subbagbinfung/abk', operational, createAbkRouter({ pool, config, files }))
  // R5H27: Master Personel + Monitoring Pensiun + Dashboard Sumda (migrasi 068, Express saja).
  // Tiga mount spesifik, bukan satu '/subbagsumda', supaya request registry/opsi-dropdown
  // tidak menjalankan guard dua kali. Semuanya di bawah pola Caddy /api/v1/subbagsumda/*.
  v1.use('/subbagsumda/dashboard', operational, createSumdaDashboardRouter({ pool }))
  v1.use('/subbagsumda/personel', operational, createSumdaPersonelRouter({ pool }))
  v1.use('/subbagsumda/pensiun', operational, createSumdaPensiunRouter({ pool }))
  // R5H28: Karier & Mutasi (migrasi 069, Express saja). Butuh config.evidenceKey untuk lampiran.
  v1.use('/subbagsumda/karier', operational, createSumdaKarierRouter({ pool, config, files }))
  // R5H29: Diklat & Kompetensi (migrasi 070, Express saja). Dua mount spesifik; butuh config.evidenceKey.
  v1.use('/subbagsumda/diklat', operational, createSumdaDiklatRouter({ pool, config, files }))
  v1.use('/subbagsumda/kompetensi', operational, createSumdaKompetensiRouter({ pool, config, files }))
  // R5H30: Cuti & Perizinan (migrasi 071, Express saja). Mount spesifik; butuh config.evidenceKey.
  v1.use('/subbagsumda/cuti', operational, createSumdaCutiRouter({ pool, config, files }))
  v1.use('/subbagsumda/kesejahteraan', operational, createSumdaKesejahteraanRouter({ pool, config, files }))
  // R5H31: Kinerja & Pembinaan (migrasi 072, Express saja). Mount spesifik; butuh config.evidenceKey.
  v1.use('/subbagsumda/kinerja', operational, createSumdaKinerjaRouter({ pool, config, files }))
  // R5H31: Inventaris & BMN (menggantikan registry inventaris di layar; registry R5B tetap utuh).
  v1.use('/subbagsumda/aset', operational, createSumdaAsetRouter({ pool, config, files }))
  // R5H46: Kendaraan Dinas, ruang kerja Logistik (migrasi 089, Express saja). Mount spesifik; butuh config.evidenceKey.
  v1.use('/subbagsumda/kendaraan', operational, createSumdaKendaraanRouter({ pool, config, files }))
  // R5H32: Persuratan & Arsip + Laporan & Analitik (migrasi 073, Express saja).
  v1.use('/subbagsumda/arsip', operational, createSumdaArsipRouter({ pool, config, files }))
  v1.use('/subbagsumda/laporan', operational, createSumdaLaporanRouter({ pool }))
  // R5H34: Animo SIP (impor terpisah, migrasi 077) + Prediksi & Rekap UKP dari Master Personel. Express saja.
  v1.use('/subbagsumda/animo', operational, createSumdaAnimoRouter({ pool }))
  v1.use('/subbagsumda/ukp', operational, createSumdaUkpRouter({ pool }))
  // R5H50: Belanja Rutin Pengadaan (migrasi 093, Express saja). Mount spesifik SEBELUM paket R5H36; router diakhiri notFound,
  // sehingga /pengadaan/rutin/... tidak pernah sampai ke `/:id` paket.
  v1.use('/subbagsumda/pengadaan/rutin', operational, createSumdaRutinRouter({ pool, config, files }))
  // R5H36: Pengadaan barang dan jasa (migrasi 076, Express saja).
  v1.use('/subbagsumda/pengadaan', operational, createSumdaPengadaanRouter({ pool, config, files }))
  // R5H39: KGB — jadwal dari Master, register KGB selesai, rekap, impor RAKAP (migrasi 081, Express saja).
  v1.use('/subbagsumda/kgb', operational, createSumdaKgbRouter({ pool }))
  // R5H40: Satyalancana — calon dari Master, register penerimaan, rekap (migrasi 083, Express saja).
  v1.use('/subbagsumda/satyalancana', operational, createSumdaSatyalancanaRouter({ pool }))
  // R5H52: Absen tahap 1 — nominatif per bagian, Gabungan, formasi/DSP jabatan (migrasi 102, Express saja).
  v1.use('/subbagsumda/absen', operational, createSumdaAbsenRouter({ pool }))
  // R5H7: tanda tangan tersimpan Kabagrenmin (Express saja).
  v1.use('/urmin/ttd', operational, createTtdRouter({ pool, config, files }))
  v1.use('/unit-work', operational, createUnitWorkRouter({ pool, config, files }))
  v1.use('/subbagren/usulan', operational, createUsulanRouter({ pool, config, files }))
  v1.use('/subbagren/budget', operational, createBudgetRouter({ pool, config, files }))
  // R5H11: Program Anggaran -> Kegiatan -> Pagu (migrasi 049, Express saja).
  v1.use('/subbagren/progar', operational, createProgarRouter({ pool, config, files }))
  // R5H13: Dokumen Perencanaan + Monitoring Kinerja & LKIP (migrasi 051, Express saja).
  v1.use('/subbagren/perencanaan', operational, createPerencanaanRouter({ pool, config, files }))
  // R5H21: persuratan antar-unit (migrasi 064, Express saja). Prefix baru: Caddy harus
  // mengalihkan /api/v1/persuratan/* ke Express (SDL_EXPRESS_PATHS).
  v1.use('/persuratan', operational, createPersuratanRouter({ pool, config, files }))
  v1.use('/leadership/directives', operational, createDirectivesRouter({ pool, config, files }))
  v1.use('/urmin/surat-masuk', operational, createSuratMasukRouter({ pool, config, files }))
  v1.use('/urmin/distribution-inbox', operational, createDistributionInboxRouter({ pool, config, files }))
  v1.use('/urmin/dispositions', operational, createDispositionsRouter({ pool, config, files }))

  // Guard ad-hoc, bukan salah satu dari dua engine. Keduanya memasang
  // pemeriksanya sendiri di dalam router.
  v1.use('/portal/posts', createPortalRouter({ pool, config, files }))
  v1.use('/executive/v2', createExecutiveRouter({ pool, config, files }))

  v1.get('/system/status', async (req, res) => {
    const ready = await pingDatabase(pool)
    if (!ready) {
      writeJson(res, 503, {
        service: 'siera-delta-lima',
        phase: 'urmin-r5d',
        status: 'unavailable',
      })
      return
    }
    writeJson(res, 200, {
      service: 'siera-delta-lima',
      phase: 'urmin-r5d',
      status: 'ready',
      demoSuperadminWorkspace: config.demoSuperadminWorkspace,
    })
  })

  app.use('/api/v1', v1)

  app.use(notFound)
  app.use(errorHandler)

  return app
}

/** Padanan db.Ping dengan timeout 2 detik (router.go:49). */
async function pingDatabase(pool) {
  if (!pool) return false
  try {
    await Promise.race([
      pool.query('SELECT 1'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000)),
    ])
    return true
  } catch {
    return false
  }
}
