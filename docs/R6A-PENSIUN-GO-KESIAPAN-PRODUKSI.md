# R6A — Pensiun backend Go & kesiapan produksi

Status: **SELESAI, TERPASANG DI PRODUKSI (2026-11-30)** lewat PR #10 (`f64625e`). Titik kembali ke Go: tag
`express-urmin` (= `33bf9af`, commit terakhir sebelum R6A; dokumen lain menyebutnya `pre-pensiun-go`). R6B belum dikerjakan.
tidak ada endpoint, tabel, atau permission baru.

## Kebutuhan (kata pemilik)

> "kalau misalkan aku mulai serius membuat backend untuk persiapan production apa yang harus aku lakukan? kita
> mulai full gunakan express ya, untuk yang Go jangan digunakan lagi?"
>
> "tapi kan aku masih masa pengembangan ya, misal langsung kan juga aman aja"

## Posisi awal (dilaporkan pemilik, 2026-11-30)

| Hal | Keadaan |
|---|---|
| Peralihan trafik | **Langkah 5 selesai**: `SDL_EXPRESS_PATHS=/api/*`. Seluruh API, termasuk login, admin, dan `/me`, dilayani Express |
| Worker email | **Fase 3 selesai**: Go berhenti, Express mengirim |
| Login + OTP lewat Express | Diuji pemilik, berhasil |
| Worker notifikasi (disposisi, surat masuk) | **Belum teruji**: belum ada akun dengan `urmin.disposisi.issue` (`PERTANYAAN-KONFIGURASI-AKSES.md` Q1), dan email Kabagrenmin di produksi masih `@siera.invalid`. Dicatat sebagai hal terbuka, bukan penghalang |
| Masa cadangan Fase 4 | **Dipersingkat** atas keputusan pemilik (masih masa pengembangan) |
| Go | Masih hidup, menganggur. Masih dipakai untuk: **`api -migrate` di `scripts/deploy.sh:148`**, perkakas darurat `reset-all-passwords.sh`, serta `compose.harness.yaml` dan `local-setup.sh` (lihat Rencana §5, K18) |

## Keputusan pemilik (2026-11-30)

| # | Hal | Keputusan |
|---|---|---|
| K1 | Lokasi berkas migrasi | **`db/migrations/`** (folder netral di root repo) |
| K2 | Kode Go | **Tetap di repo, tidak dipakai**: dikeluarkan dari compose, CI, dan deploy; diberi tag git `pre-pensiun-go`. Penghapusan folder dilakukan di rilis terpisah |
| K3 | Penyajian frontend | **Caddy menyajikan build statis**; `/api/*` diteruskan langsung ke Express. Container Vite tidak dipakai di produksi |
| K4 | Backup database | **Harian, simpan 14 hari** (cron server), **uji restore bulanan** ke database sementara |
| K5 | Aturan kerja setelah Go | **Kontrak tetap dijaga, acuan pindah**: `API-CONTRACT.md` menjadi acuan; perubahan endpoint boleh asal dicatat di sana dan diuji (verify + suite keamanan). Golden harness direkam ulang dari Express sebagai patokan baru |
| K6 | Mode produksi | `SDL_ENV=production`, `SDL_COOKIE_SECURE=true`, `SDL_DEV_SUPERADMIN_WORKSPACE=false` |
| K7 | Cadangan | Tag git `pre-pensiun-go` + backup DB sesaat sebelum service Go dimatikan |

## Temuan yang menentukan rancangan

1. **Migrasi masih dijalankan oleh Go** (`deploy.sh:148`: `docker compose … run --rm --no-deps api -migrate`).
   Go baru bisa dimatikan setelah deploy memakai runner Express (`--migrate`, service `migrate-express`).
2. **Folder migrasi dirujuk di lebih dari 8 tempat** (daftar lengkap di Rencana Implementasi §4), antara lain:
   - `migrate.go` (`//go:embed`), `migrations/index.js:135`;
   - `compose.express.yaml:24` (`additional_contexts`), `compose.security-test-express.yaml:42`;
   - `deploy.yml:55`, `deploy.sh:59,63`, `package-release.sh:41-42`;
   - hook `.claude/hooks/guard-files.sh:26` (pengaman "jangan edit migrasi").
3. **Checksum aman saat folder dipindah.** Ledger `sdl_schema_migrations` menyimpan nama `sql/<berkas>` (prefiks
   tetap, bukan path folder) dan SHA-256 **isi** berkas (`migrations/index.js:16,146`). Selama isi berkas tidak
   disentuh dan prefiks `sql/` dipertahankan, database lama tetap cocok.
4. **`SDL_ENV=production` membuat Express menolak start bila `SDL_COOKIE_SECURE` bukan `true`**
   (`config.js:37-39`); `.env` server harus dicek lebih dulu. Jalur demo Superadmin **tidak** otomatis mati: gerbangnya
   (`auth/guards.js:41`) hanya membaca `SDL_DEV_SUPERADMIN_WORKSPACE`, jadi flag itu harus dipaksa `false` (Rencana §6).
5. **Express sudah dikeraskan** (`read_only`, `cap_drop: ALL`, tmpfs, healthcheck; `compose.express.yaml:50-60`),
   tetapi `SDL_ENV` dikunci `"development"` (`compose.express.yaml:29`).
6. **Frontend produksi masih Vite dev server** (`apps/frontend/Dockerfile`: `CMD npm run dev`), dan berkas compose
   produksi bernama `compose.dev.yaml`.

## Alur (urutan kerja, masing-masing bisa di-rollback)

| Langkah | Isi | Rollback |
|---|---|---|
| **A. Cadangan** | Tag `pre-pensiun-go` di commit terakhir yang masih memakai Go; backup DB manual (`server-backup.sh`) | – |
| **B. Pindah migrasi** | `git mv apps/backend/internal/migrations/sql db/migrations` (isi byte-identik). Express, compose, CI, deploy, package-release, dan hook menunjuk folder baru. Go (yang tidak lagi dijalankan) dibiarkan tidak terbangun, atau `//go:embed` diarahkan lewat salinan build-context | Kembali ke tag |
| **C. Deploy tanpa Go** | `deploy.sh` menjalankan `api-express --migrate` (image yang baru dibangun; K10), bukan `api -migrate`. Service `api` dikeluarkan dari daftar build/up. Job CI `backend-go` dan suite keamanan Go dihapus; suite Express tetap wajib | Redeploy tag A (Go hidup lagi; DB tidak berubah) |
| **D. Frontend statis** | Image Caddy dibangun multi-stage: `npm run build`, lalu `dist/` disalin ke Caddy. Caddyfile: `handle /api/*` → `api-express:8080`; selain itu `file_server` + `try_files {path} /index.html` (SPA fallback, alamat bersih R5H26). Service `frontend` (Vite) tidak dijalankan di produksi; tetap untuk pengembangan lokal | Kembalikan Caddyfile/compose sebelumnya |
| **E. Mode produksi** | `compose.prod.yaml` (overlay di atas `compose.dev.yaml`; K9): `SDL_ENV=production` untuk Express; cek `SDL_COOKIE_SECURE=true`, `SDL_DEV_SUPERADMIN_WORKSPACE=false` di `.env`. `scripts/server-check.sh` memeriksa ketiganya | Kembali ke compose lama |
| **F. Backup terjadwal** | `scripts/backup-harian.sh` (pg_dump terkompresi, rotasi 14 hari) + contoh entri cron; `scripts/uji-restore.sh` (restore ke database sementara, hitung tabel/baris, hapus) | Hapus entri cron |
| **G. Aturan & patokan** | CLAUDE.md: status backend, aturan migrasi diganti aturan K5; `MIGRATION-PLAN.md` Tahap 6 ditutup; golden harness direkam ulang dari Express (butuh `seed-docs`, izin pemilik) | – |

Langkah A–C adalah inti "pensiun Go". D–F adalah kesiapan produksi dan **boleh menjadi rilis terpisah**
(`/rencana` yang menentukan pembagiannya).

## Backend yang melayani

**Express saja.** Caddy: `/api/*` → `api-express`. Go tidak menerima trafik, tidak mengirim email, dan setelah
langkah C tidak lagi dibangun maupun dijalankan di server.

## Endpoint baru/berubah

**Tidak ada.** Kontrak 142 endpoint + endpoint khusus Express tetap. Satu-satunya perbedaan yang terlihat dari
luar: `GET /` dan halaman aplikasi disajikan Caddy (berkas statis), bukan Vite. Header keamanan (CSP,
`X-Content-Type-Options`, `X-Frame-Options`) ditetapkan eksplisit di Caddy untuk respons statis; HSTS tidak dipasang (K13).

## Migrasi

- **Tidak ada migrasi SQL baru.** Yang berubah hanya lokasi folder: `apps/backend/internal/migrations/sql/` →
  `db/migrations/`, isi berkas byte-identik, nama di ledger tetap `sql/<berkas>`.
- `migrations/index.js` (`MANIFEST` dan resolusi folder) disesuaikan; `migrate_test.go` tidak lagi menjadi
  penjaga. Pemeriksa yang sama (urutan manifes, pengaman pola SQL berbahaya) **dipindah ke test Node** agar
  perlindungannya tidak hilang bersama Go.
- Hook `guard-files.sh` menunjuk folder baru (tetap memblokir pengeditan migrasi yang sudah di-commit).

## Otorisasi

**Tidak berubah.** Engine A/B, guard `AuthorizeOperational`/`AuthorizeRoleEditor`, permission, dan grant tetap.
Jalur demo Superadmin dimatikan dengan memaksa `SDL_DEV_SUPERADMIN_WORKSPACE=false` (bukan lewat `SDL_ENV`; lihat Rencana §6).

## Rencana uji

| Uji | Cara |
|---|---|
| Checksum migrasi | Database laptop (073) + database kosong: `migrate-express` setelah pindah folder → "applied 0" pada DB lama; skema identik (`pg_dump --schema-only` dibandingkan) pada DB baru |
| Penjaga migrasi pengganti | Test Node: manifes cocok dengan isi folder; pola SQL terlarang tetap ditolak (uji dengan berkas palsu) |
| Express tanpa Go | Stack lokal tanpa service `api`: login HTTPS (CAPTCHA, ganti password, OTP Superadmin), verify R5H13/R5H21/R5H25/R5H27–R5H32 |
| Suite keamanan | `security-test-express.sh` (semua skenario) dengan folder migrasi baru |
| Frontend statis | Caddy lokal: alamat dalam (`/subbagren/dalgar/myinterest`) → 200 HTML; refresh/back; `/api/*` ke Express; berkas `.js`/`.css` ber-hash ter-cache, `index.html` `no-store`; header keamanan ada |
| Mode produksi | Express menolak start tanpa `SDL_COOKIE_SECURE=true`; status `demoSuperadminWorkspace:false` |
| Backup/restore | `backup-harian.sh` menghasilkan berkas; rotasi menghapus yang > 14 hari (uji dengan tanggal palsu); `uji-restore.sh` memulihkan ke DB sementara dan menghitung baris tabel kunci |
| Deploy | Gladi `deploy.sh` lokal (atau staging) dengan migrasi tertunda: memakai `migrate-express`, Go tidak dibangun |
| Harness golden | Direkam ulang dari Express (langkah G, izin pemilik) |

## Hal terbuka (bukan penghalang)

- Worker notifikasi email belum teruji di produksi (lihat Posisi awal). Diuji begitu ada akun dengan
  `urmin.disposisi.issue` atau email Kabagrenmin yang sah.
- `PERTANYAAN-KONFIGURASI-AKSES.md` (27 endpoint tak terjangkau) tetap menunggu jawaban pemilik.

## Di luar cakupan

- Menghapus folder `apps/backend/` (rilis terpisah, setelah yakin; K2).
- Mengubah perilaku endpoint mana pun, skema database, atau otorisasi.
- Object storage untuk lampiran (`docs/OBJECT-STORAGE-RUSTFS.md`).
- Pemantauan/alerting eksternal (mis. Uptime Kuma, Grafana); cukup healthcheck + `server-check.sh` di rilis ini.
- Backup ke lokasi di luar server (offsite); dicatat sebagai rekomendasi lanjutan.
- Mengganti SMTP atau penyedia email.

## Rencana Implementasi

> Disusun 2026-11-30 oleh subagen `planner`, diperiksa ulang (73 berkas migrasi; `guards.js:41`; `extends` di
> `compose.express-cli.yaml`). K1–K7 tidak diubah. Status: **menunggu persetujuan K8–K18** (§9).

### 1. Pembagian rilis

| Rilis | Isi | Alasan |
|---|---|---|
| **R6A — inti pensiun Go** | Langkah A, B, C + bagian G yang mengikutinya (hook, test Node, CI, dokumen, golden) | Risiko di jalur deploy/migrasi; UI tidak berubah; gagal = rollback otomatis deploy |
| **R6B — kesiapan produksi** | F (backup) → E (`SDL_ENV=production`) → D (Caddy statis + CSP) | Risiko di "pintu depan": CSP/SPA fallback yang salah merusak UI tanpa error server; butuh gladi browser sendiri |

R6B dikerjakan setelah R6A stabil minimal satu hari kerja.

### 2. Backend yang diubah

**Express saja**; kode aplikasi tidak berubah (hanya resolusi folder migrasi `migrations/index.js:135`).

- **R6A:** `infra/Caddyfile:39-42` (`@express path {$SDL_EXPRESS_PATHS}`) diganti `handle /api/* { reverse_proxy
  api-express:8080 }` (tanpa ini, `/api` yang tidak cocok jatuh ke Vite → `http://api:8080` yang sudah tidak ada →
  502). `SDL_EXPRESS_PATHS` tidak diperlukan lagi. `vite.config.ts:16` default upstream → `http://api-express:8080`
  (khusus dev).
- **R6B (K3):** Caddy menyajikan `dist/` dari image multi-stage (`apps/frontend/Dockerfile`: stage `build` →
  `static` (Caddy) → `dev` tetap terakhir sehingga dev/CI tidak berubah). Caddyfile produksi:
  `handle /api/*` → Express (header API tidak disentuh); `handle /assets/*` → `file_server` + `immutable`, **tanpa**
  fallback (chunk hilang = 404); `handle` lain → `try_files {path} /index.html` + `no-store` (alamat bersih R5H26).
  Header statis: `X-Content-Type-Options`, `X-Frame-Options DENY`, `Referrer-Policy`, `Permissions-Policy`, CSP yang
  disusun dari pemakaian nyata (pdf.js worker, `blob:` iframe PDF, `data:` TTD). Dev lokal tetap HMR lewat
  `infra/Caddyfile.dev` di `compose.proxy.yaml`.
- Berkas non-`/api` yang dulu dari Vite: `/logo.png` (ikut ke `dist/`), `/ds.png` tidak dirujuk kode, `/@vite/*` dan
  HMR hanya dev.

### 3. Dampak kontrak API & rollback

- **Tidak ada endpoint berubah.** Yang terlihat dari luar hanya respons statis (header keamanan, cache, 404 untuk
  aset tak dikenal) di R6B.
- Host/Origin tidak berubah: `/api/*` sudah langsung ke Express sejak langkah 5; Express tidak membaca Host, cookie
  host-only, CSRF memeriksa `Origin` terhadap `SDL_ALLOWED_ORIGINS` (`auth/csrf.js:16-18`).
- `API-CONTRACT.md`: catatan kepala bahwa dokumen ini acuan sejak R6A (K5); tidak ada entri endpoint.
- **Rollback ke Go (tag `pre-pensiun-go`)**: DB tidak berubah; `.env` tetap `SDL_EXPRESS_PATHS=/api/*` (K11), jadi
  seluruh `/api` tetap ke Express. **Jendela rollback tertutup begitu ada baris yang isinya di object storage** (K12, diperbarui
  R6C 2026-12-01): migrasi 074 (R6C) aditif dan Go tetap start di atasnya, tetapi Go tidak mengenal `storage_key`,
  jadi berkas yang diunggah setelah `SDL_FILE_STORAGE=s3` tidak bisa diunduh lewat Go (gagal tertutup, tidak bocor).

### 4. Migrasi (tidak ada SQL baru)

- `git mv apps/backend/internal/migrations/sql db/migrations` (73 berkas, byte-identik; `.gitattributes` `eol=lf`).
  Ledger tetap `sql/<berkas>` karena prefiks dibentuk kode (`migrations/index.js:146,163`). Jeda sinkronisasi
  OneDrive saat `git mv`.
- Rujukan yang ikut diubah: `migrations/index.js:135` (+komentar), `Dockerfile` & `Dockerfile.security-test` (komentar),
  `compose.express.yaml:24`, `compose.security-test-express.yaml:42`, `security-test-express.sh:16-17`,
  `deploy.yml:55`, `deploy.sh:59,63`, `server-check.sh:121,127`, `package-release.sh:41-42`, hook
  `guard-files.sh:26-28` dan `verify-changed.sh:35-43` (cabang build Go dihapus; kalau tidak, `git mv` memicu build Go
  yang pasti gagal), `.claude/agents/*` & `commands/*` yang menyebut `migrate_test.go`, `dbeaver-readonly-role.sql:2`.
  Harness dan `verify/*` tidak membaca folder migrasi.
- **Go sesudahnya (K8):** `cmd/api` dan suite `securitytest` tidak lagi terbangun di HEAD (`//go:embed` kehilangan
  berkas); dibangun dari tag bila perlu (`git worktree`). Tanpa symlink (ditolak `go:embed`, rapuh di Windows).
  `apps/backend/PENSIUN.md` menjelaskan.
- **Penjaga pengganti `migrate_test.go`:** `apps/backend-express/src/migrations/safety.js` (port 1:1
  `migrationSafetyIssue`, termasuk daftar pengecualian yang sudah ditinjau) + `apps/backend-express/test/
  migrations.test.js` (`node:test`, tanpa pustaka baru): manifes = isi folder & berurutan, semua berkas lolos
  pengaman, kasus negatif/positif dari test Go, folder palsu harus ditolak. Dijalankan di CI dan di stage build image
  Express (build gagal bila merah, seperti `apps/backend/Dockerfile:7` dulu). Tidak dipanggil saat runtime (K14).

### 5. Deploy, CI, worker email

- **`infra/deploy-layout.sh` (baru)** berisi susunan compose, service yang dibangun, dan service yang dipensiunkan;
  di-*source* oleh `deploy.sh` dan `server-check.sh`. Rollback memakai susunan dari pohon kode **lama** (memperbaiki
  `deploy.sh:112-130` yang kini memakai susunan kode baru setelah `git reset`).
- **Langkah migrasi** `deploy.sh:148` → `run --rm --no-deps api-express --migrate` (image yang baru dibangun; K10).
  `migrate-express` tidak dipakai karena `extends` membuat image terpisah yang bisa basi.
- Container `api` dihentikan setelah `up`; **image tidak dihapus** (dibutuhkan rollback).
- **Compose:** service `api` dihapus dari `compose.dev.yaml` (dan `frontend.depends_on: api`). **`infra/compose.prod.
  yaml` (baru) = overlay** di atas `compose.dev.yaml` (K9), bukan pengganti, supaya service `db` dan volume tetap satu
  definisi. R6A: worker email Express di-hardcode `SDL_EMAIL_NOTIFICATIONS_ENABLED/SDL_EMAIL_WORKER_ENABLED="true"`.
  R6B: `SDL_ENV="production"`, `SDL_DEV_SUPERADMIN_WORKSPACE="false"`, `frontend` hanya profil `vite-dev`, service
  `caddy` statis (volume `sdl_caddy_*` bernama sama).
- **Worker tidak bisa mati diam-diam:** `compose.email-express.yaml` dihapus; `deploy.sh` menyaring token itu dari
  `SDL_COMPOSE_EXTRA` (variabel GitHub dibiarkan untuk rollback; K11). `server-check.sh post` menjadikan worker
  Express yang tidak menyala = **GAGAL** (memicu rollback).
- **CI (`deploy.yml`):** job `backend-go` dan matriks suite Go dihapus; job `backend-express` menjalankan `npm test`.
  R6B: job "Cek Caddy" (`build --target static` + `caddy validate`).
- **Lain-lain:** izin `security-test-r2d5.sh` dihapus dari `.claude/settings.json:16` (butuh persetujuan pemilik);
  `security-test-r2d5.sh` diberi penjaga "pensiun sejak R6A"; `local-setup.sh`, `compose.harness.yaml`,
  `harness/config.js` pindah ke perkakas Express.

### 6. Otorisasi

**Tidak berubah.** Catatan K6: `SDL_ENV=production` membuat Express menolak start tanpa `SDL_COOKIE_SECURE=true`
(`config.js:37-40`). Gerbang demo Superadmin (`auth/guards.js:41`) hanya membaca `SDL_DEV_SUPERADMIN_WORKSPACE`,
sedangkan `devdemo.js` hanya aktif saat `SDL_ENV=development`. Kombinasi `production` + `WORKSPACE=true` belum
pernah diuji, maka `compose.prod.yaml` memaksa `"false"` dan `server-check` menjadikan `true` di `.env` GAGAL.
Perkakas seed/reset tetap memaksa `SDL_ENV=development` sendiri.

### 7. Berkas yang dibuat/diubah (ringkas)

- **R6A baru:** `db/migrations/` (pindahan), `src/migrations/safety.js`, `test/migrations.test.js`,
  `infra/compose.prod.yaml`, `infra/deploy-layout.sh`, `infra/Caddyfile.dev`, `apps/backend/PENSIUN.md`.
  **Hapus:** `infra/compose.email-express.yaml`.
- **R6A ubah:** Express (`migrations/index.js`, `Dockerfile`, `package.json`, `harness/config.js`), compose
  (`express`, `security-test-express`, `dev`, `proxy`, `harness`), `infra/Caddyfile`, `vite.config.ts`, skrip
  (`deploy.sh`, `server-check.sh`, `package-release.sh`, `security-test-express.sh`, `security-test-r2d5.sh`,
  `local-setup.sh`), `deploy.yml`, `.claude/` (hooks, settings, agents, commands), dokumen (`CLAUDE.md` — butuh
  persetujuan, `CICD.md`, `DEPLOY-SERVER.md`, `PERALIHAN-EXPRESS-PRODUKSI.md`, `MIGRATION-PLAN.md`, `API-CONTRACT.md`,
  `infra/README.md`, `.env.example`, `R2D5-SECURITY-TESTS.md`).
- **R6B baru:** `scripts/backup-harian.sh` (pg_dump `-Fc`, validasi `pg_restore -l`, sha256, rotasi 14 hari),
  `scripts/uji-restore.sh` (container Postgres sementara terisolasi, hitung tabel/baris kunci, lalu hapus),
  `docs/BACKUP-RESTORE.md` (contoh cron harian 01.30 dan bulanan). **Ubah:** `infra/Caddyfile`, `compose.prod.yaml`,
  `deploy-layout.sh`, `apps/frontend/Dockerfile`, `server-check.sh` (mode produksi efektif, `api`/`frontend` tidak
  jalan, deep link 200 HTML, cache & CSP), `deploy.yml`, `DEPLOY-SERVER.md`.

### 8. Pengujian

| Uji | Rilis |
|---|---|
| 73 rename 100% byte-identik (`git diff -M100%`, sha256 sama) | A |
| DB laptop (073): `api-express --migrate` → applied 0, skipped 73; Express start OK | A |
| DB kosong: skema dari Go di tag vs Express sesudah pindah identik (`pg_dump --schema-only`) | A |
| Penjaga Node: `npm test`; uji mutasi (`DROP TABLE` di salinan → merah); vonis sama dengan `go test` sebelum pindah; build image gagal bila manifes rusak | A |
| Suite keamanan Express (semua skenario) dengan path baru | A |
| verify R5H13, R5H21, R5H25, R5H27–R5H32 terhadap stack tanpa `api` | A |
| Golden direkam ulang dari Express di **proyek/volume terpisah** (seed-docs menghapus data latihan), oleh manusia | A (G) |
| Gladi deploy di clone terpisah: deploy tag lama → deploy R6A → paksa gagal → rollback memulihkan susunan lama + Go; jalur migrasi tertunda | A |
| Login HTTPS (CAPTCHA, ganti password, OTP Superadmin) | A, B |
| Mode produksi: tanpa `SDL_COOKIE_SECURE=true` Express menolak start; Superadmin 403 di endpoint operasional | B |
| Frontend statis + CSP aktif: alamat dalam/refresh/back, pratinjau PDF, TTD, unduh lampiran, 25 langkah UI gladi; konsol bebas pelanggaran CSP | B |
| Backup: berkas valid, rotasi (`touch -d '15 days ago'`), `uji-restore.sh` cocok dan container sementara hilang | B |

### 9. Keputusan yang perlu disetujui pemilik

| # | Keputusan | Usulan |
|---|---|---|
| K8 | Go setelah folder pindah | `cmd/api` tidak terbangun di HEAD; dibangun dari tag bila perlu; tanpa symlink/salinan |
| K9 | `compose.prod.yaml` | Overlay di atas `compose.dev.yaml` (bukan pengganti; risiko volume DB kosong). Ganti nama berkas di rilis penghapusan Go |
| K10 | Perintah migrasi di deploy | `run --rm --no-deps api-express --migrate` |
| K11 | Peninggalan untuk rollback | `SDL_COMPOSE_EXTRA` (GitHub) dan `SDL_EXPRESS_PATHS=/api/*` (`.env`) dibiarkan sampai rilis penghapusan Go; jangan `docker image prune -a` selama masa cadangan |
| K12 | Jendela rollback ke Go | ~~Tertutup saat migrasi 074 (R5H15) diterapkan~~ **Diperbarui R6C (2026-12-01):** 074 kini milik R6C (R5H15 → 075) dan aditif — Go start normal di atasnya. Jendela tertutup saat baris pertama ber-`storage_key` ada (tahap 2 K24 R6C, `SDL_FILE_STORAGE=s3`) |
| K13 | Header | Tanpa HSTS (IP + sertifikat self-signed); CSP langsung ditegakkan setelah gladi |
| K14 | Penjaga migrasi | Di CI + stage build image Express; tidak dipanggil saat runtime |
| K15 | Backup | Uji restore di container sementara terisolasi. **Backup tidak memuat `.env`**: tanpa `SDL_EVIDENCE_KEY` lampiran terenkripsi di dump tidak terbaca; simpan salinan `.env` terpisah secara offline |
| K16 | Pembagian rilis | R6A (A–C + G), lalu R6B (F → E → D) |
| K17 | Rekam ulang golden | Di proyek/volume terpisah supaya data latihan laptop tidak terhapus |
| K18 | Reset password darurat | `reset-all-passwords.sh` masih Go (tetap terbangun, tidak bergantung folder migrasi); dipakai sampai ada pembungkus Express; atau buat pembungkusnya di R6A |

Risiko lain: tab yang terbuka sejak sebelum deploy bisa memuat chunk lama yang sudah tidak ada (pesan "F5" di akhir
deploy sudah ada); versi image Caddy sebaiknya dipin.

### 10. Langkah server untuk pemilik

**Sebelum R6A:**
1. `git -C ~/renmin/1.siera-delta-lima rev-parse HEAD`, lalu dari laptop `git tag pre-pensiun-go <hash itu>`
   dan `git push origin pre-pensiun-go`. Tag harus menunjuk commit yang terpasang di server.
2. `bash scripts/server-backup.sh` (K7).
3. Pastikan image `api` dan `frontend` `:latest` ada (`docker image ls 'sdl-foundation-r1-*'`). Jangan ubah `.env`
   atau variabel GitHub (K11).

**Deploy R6A:** merge ke `staging` lalu Approve (migrasi tidak dicentang); log menunjukkan `api` dihentikan dan
`server-check post` hijau; `docker ps` tanpa `api`; log Express "email notification worker enabled"; login dari jendela
penyamaran. **Rollback:** `git revert` merge R6A, bawa ke `staging`, deploy (Go dibangun lagi, DB tidak berubah).

**Sebelum R6B:** `.env` server `SDL_COOKIE_SECURE=true`, `SDL_DEV_SUPERADMIN_WORKSPACE=false`; setelah commit F
terpasang jalankan `backup-harian.sh` dan `uji-restore.sh` sekali, lalu pasang cron dari `docs/BACKUP-RESTORE.md`;
simpan salinan `.env` offline. **Deploy R6B:** Approve, lalu uji browser (F5, alamat dalam, pratinjau PDF, TTD, unduh
lampiran). **Rollback:** `git revert`, deploy.

## Progres implementasi R6A (2026-11-30)

K8–K18 disetujui pemilik (K18: reset password darurat tetap Go untuk sementara). Branch `feat/r6a-pensiun-go`.

| Bagian | Hasil |
|---|---|
| Pindah migrasi | `git mv` 73 berkas ke `db/migrations/`; sha256 sebelum/sesudah identik; `.gitattributes` (`* eol=lf`) berlaku |
| Penjaga pengganti | `src/migrations/safety.js` + `test/migrations.test.js` (8 test, port 1:1 `migrate_test.go`); `npm test`; stage `verify` Dockerfile. Uji mutasi: `DROP TABLE` di salinan → merah; berkas liar `999_*.sql` → build image GAGAL |
| DB lama | `api-express --migrate` → `applied 0, skipped 73` |
| Skema baru | Postgres sekali pakai, Express membangun 73 migrasi dari nol → `pg_dump --schema-only` **identik** (3037 baris) dengan DB laptop |
| Stack tanpa Go | `api` dihentikan; `api-express` + `frontend` sehat; `/api/v1/system/status` 200 lewat Vite (default upstream Express) |
| Suite keamanan Express | **28/28 LULUS** dengan `db/migrations`; `security-test-r2d5.sh` keluar dengan pesan pensiun |
| verify domain | R5H13, R5H21, R5H25, R5H27–R5H32 LULUS (R5H32: 140 OK / 0 gagal) |
| Susunan produksi | `deploy-layout.sh`: service `api-express caddy db frontend` (tanpa `api`); overlay email di `SDL_COMPOSE_EXTRA` tersaring; worker `true` terkunci |
| Caddyfile | `caddy validate` dengan sertifikat uji: **Valid configuration** |
| `deploy.sh` | Sintaks OK; **dry-run tidak dijalankan** (hook proyek memblokir `deploy.sh`). Gladi deploy/rollback penuh dilakukan pemilik di staging |
| Belum | Rekam ulang golden dari Express (K17, butuh izin + proyek terpisah); deploy dan langkah server pemilik (Rencana §10) |

### Deploy produksi (2026-11-30)

PR #10 di-merge ke `main` lalu `staging`; CI hijau (frontend, backend Express + `npm test`, suite keamanan
Express) dan job Deploy hijau. Pemilik memastikan: Go tidak berjalan, worker email Express aktif, login biasa +
OTP Superadmin, menu unit, dan Master Data berfungsi. Backup DB otomatis dibuat oleh `deploy.sh`. Tag cadangan
dibuat setelah deploy dengan nama `express-urmin` (`33bf9af`). Image Go `sdl-foundation-r1-api:latest` disimpan
di server sebagai jalur rollback; jangan `docker image prune -a` selama masa cadangan.
