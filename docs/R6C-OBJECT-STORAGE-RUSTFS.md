# R6C — Object storage RustFS untuk lampiran

> **2026-12-04:** jumlah tabel berkas menjadi **21** — R5H36 menambah `sdl_sumda_pengadaan_dokumen` (prefix `sd-pg/`,
> segel `evidence`, daftar `FILE_TABLES_SESUDAH_074` di `safety.js`). Angka "20 tabel" di bawah adalah keadaan R6C.
> **2026-12-06:** menjadi **22** — R5H38 menambah `sdl_binfung_perkasatfung_lampiran_versi` (prefix `bf-ps/`, segel
> `evidence`). Baris versi tidak pernah dihapus (lampiran hanya ditarik di tabel induk), jadi objeknya tidak pernah yatim.
> **2026-12-08:** menjadi **23** — R5H41 menambah `sdl_binfung_dokumen_hukum_lampiran_versi` (prefix `bf-dh/`, segel
> `evidence`). Sama: berkas dan dokumen hanya dihapus soft, baris versi tidak pernah dihapus.
> **2026-12-08:** menjadi **24** — R5H43 menambah `sdl_binfung_perpol_lampiran_versi` (prefix `bf-pp/`, segel `evidence`).
> **2026-12-10:** menjadi **29** — R5H46 `sd-kd/`, R5H47 `bf-sp/`, R5H48 `bf-ab/`, R5H49 `bf-pb/`, dan R5H50 menambah
> `sdl_sumda_rutin_item` (prefix `sd-rt/`, segel `evidence`): PDF kontrak Belanja Rutin, satu per item. Kontrak yang diganti/dihapus dan
> item yang dihapus (hanya bila realisasi 0) meninggalkan objek yatim yang disapu pembersih K10.
> **2026-12-10:** menjadi **30** — R5H51 menambah `sdl_sumda_pengadaan_berkas` (prefix `sd-pb/`, segel `evidence`): versi PDF
> butir Persiapan Paket Almatsus (SPH, spesifikasi teknis, HPS). Baris versi tidak pernah dihapus.

Status: **Langkah B sebagian besar terimplementasi di branch `feat/r6c-object-storage` (2026-12-01), belum di-push.**
Tahap 1–4 dan pembersih K10 selesai + diuji (lihat "Progres implementasi" di akhir dokumen); yang tersisa: backup bucket
(K25, menunggu keputusan pemilik soal ketergantungan pada R6B), `server-check.sh`/`deploy-layout.sh`, skenario keamanan
x8–x11, harness compare mode s3, `CLAUDE.md`. K1–K4 dijawab pemilik 2026-11-30; K25 = **opsi A** (2026-12-01).
Langkah A (RustFS) dikerjakan pemilik sendiri dengan panduan Claude.
**Langkah A di laptop selesai 2026-12-01** (pemilik): `infra/compose.rustfs.yaml`, `rustfs/rustfs:1.0.7` healthy sebagai
user `rustfs` dengan `cap_drop: ALL` (tidak perlu capability tambahan), network `storage` internal hanya berisi rustfs,
9000 tak terjangkau dari host, console hanya `127.0.0.1:9001`, bucket `sdl-files` menolak anonim (403), access key
aplikasi `sdl_api_express` dengan policy satu bucket. Belum terbukti: pembatasan policy (diuji x11 di Langkah B).
Server: belum (setelah R6B, K24). K5–K24 + K26–K33 dianggap disetujui saat pemilik meminta lanjut ke Langkah B.
Khusus Express. Migrasi **074** (R5H15 digeser lagi ke **075**, lihat K23).
Lanjutan R6A (Go pensiun 2026-11-30). **Dikerjakan setelah R6B terdeploy dan backup harian berjalan** (K3).
Rancangan dasar: `docs/OBJECT-STORAGE-RUSTFS.md` (2026-11-06). Dokumen ini **menggantikan** daftar tabel §0 dan
langkah B di sana; langkah A (infrastruktur), C (backfill), dan §5 (backup) tetap menjadi acuan untuk rilis lanjutan.

## Kebutuhan (kata pemilik)

> "RustFS object storage untuk lampiran PDF (lanjutan R6A, rancangan di docs/OBJECT-STORAGE-RUSTFS.md)"

Jawaban klarifikasi 2026-11-30:

> - Cakupan: **semua tabel lampiran**; avatar dan tanda tangan tersimpan tetap di DB.
> - Enkripsi: **kunci baru untuk yang polos**; yang sudah `SDL1` dipindah byte-identik.
> - Rilis: **R6B dulu, lalu A+B**; backfill + perluasan backup rilis terpisah ±2 minggu kemudian.
> - Mode gagal: **tolak 503 tanpa fallback**; saklar env `SDL_FILE_STORAGE=db|s3` untuk rollback.

## Kondisi sekarang

- Caddy (`infra/Caddyfile`) meneruskan **seluruh** `/api/*` ke `api-express:8080` sejak R6A; tidak ada prefix ke Go.
  Syarat waktu §1 rancangan lama (Go harus mati dulu) **sudah terpenuhi**.
- Semua file disimpan sebagai `BYTEA` di Postgres, dibaca utuh ke `Buffer`. Batas terbesar: file arahan **100 MiB**
  (`directives/attachments.js`), persuratan antar-unit 20 MiB, sisanya 5 MiB.
- Rancangan 2026-11-06 hanya mendata 5 tabel; sejak itu R5H-series menambah 15. Inventaris lengkap (dicek dari
  `db/migrations/` dan `grep` modul Express):

| # | Tabel | Kolom | Segel sekarang | Modul Express |
|---|---|---|---|---|
| 1 | `sdl_urmin_incoming_attachments` | `body` | **polos** | `urmin/surat-masuk.js` |
| 2 | `sdl_unit_work_files` | `file_data` | **polos** | `unitwork/work.js`, `outgoing-review.js`, `outgoing-sign.js`, `persuratan/index.js` (membaca) |
| 3 | `sdl_leadership_directive_files` | `file_data` | **polos**, ≤ 100 MiB | `directives/attachments.js`, `draft.js`, `index.js` |
| 4 | `sdl_urmin_disposition_files` | `body` | **polos** | `urmin/dispositions.js` |
| 5 | `sdl_outgoing_signed_files` | `file_data` | **polos** | `unitwork/outgoing-sign.js`, `persuratan/index.js` |
| 6 | `sdl_subbagren_evidence` | `body` | `SDL1` / EVIDENCE_KEY | `subbagren/budget.js` |
| 7 | `sdl_ren_realisasi_bukti` | `body` | `SDL1` / EVIDENCE_KEY | `subbagren/progar.js` |
| 8 | `sdl_ren_realisasi_dok_bukti` | `body` | `SDL1` / EVIDENCE_KEY | `subbagren/progar.js` |
| 9 | `sdl_ren_dokumen_berkas` | `body` | `SDL1` / EVIDENCE_KEY | `subbagren/perencanaan.js` |
| 10 | `sdl_ren_dokumen_tahap_lampiran` | `body` | `SDL1` / EVIDENCE_KEY | `subbagren/perencanaan.js` |
| 11 | `sdl_ren_dokumen_lampiran` | `body` | `SDL1` / EVIDENCE_KEY | `subbagren/perencanaan.js` |
| 12 | `sdl_surat_antar_berkas` | `body` | `SDL1` / EVIDENCE_KEY | `persuratan/index.js` |
| 13 | `sdl_leadership_directive_followup_files` | `body` | `SDL1` / EVIDENCE_KEY | `directives/tindak-lanjut.js` |
| 14–20 | `sdl_sumda_{karier,diklat,cuti,kesejahteraan,kinerja,aset,arsip}_lampiran` | `body` | `SDL1` / EVIDENCE_KEY (CHECK di skema) | `subbagsumda/lampiran.js` + modul masing-masing |
| — | `sdl_ren_dokumen_tahap_berkas` | `body` | — | **tidak dipakai kode** sejak 055 (isinya disalin ke #10); tidak disentuh |
| — | `sdl_users.avatar_jpeg`, `sdl_user_signatures.image_seal` | — | — | **tetap di DB** (K1) |

Kolom segel #7–#11 disimpulkan dari pemanggilan `sealEvidence` di modulnya; `/rencana` wajib memastikannya per tabel
sebelum K2 diterapkan (salah golongan = file tak terbaca, batasan keras 7).

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Cakupan tabel | **20 tabel aktif** di inventaris (#1–#20). Avatar dan tanda tangan tersimpan tetap di DB. Tabel mati `sdl_ren_dokumen_tahap_berkas` tidak disentuh | Pemilik |
| K2 | Enkripsi | Tabel **sudah `SDL1`** (#6–#20): blob tersegel EVIDENCE_KEY diunggah **apa adanya, byte-identik**, tidak dienkripsi ulang. Tabel **polos** (#1–#5): disegel envelope `SDL1` dengan kunci baru **`SDL_FILE_KEY`** (64 hex, wajib berbeda dari `SDL_AUTH_SECRET` dan `SDL_EVIDENCE_KEY`) sebelum diunggah. Kunci ditentukan **per tabel** (tetap), tidak per baris | Pemilik |
| K3 | Pembagian rilis | **R6B dulu.** R6C = langkah A (RustFS) + B (kode Express): unggahan **baru** masuk RustFS, file lama tetap di DB dan tetap terbaca. Backfill (langkah C) dan perluasan backup = **R6D**, ±2 minggu setelah R6C stabil | Pemilik |
| K4 | Mode gagal | RustFS mati/tak terjangkau → unggahan ditolak **503 `file_storage_unavailable`**, tidak ada baris setengah jadi, **tanpa fallback** ke DB. File lama (`body`) tetap bisa diunduh. Saklar `SDL_FILE_STORAGE=db\|s3` (bawaan `db`) untuk rollback manual | Pemilik |
| K5 | Saklar hanya mengatur tulis | `SDL_FILE_STORAGE` hanya menentukan **ke mana unggahan baru ditulis**. Jalur baca **selalu** mendukung keduanya (`storage_key` → RustFS, selain itu → kolom lama), apa pun nilai saklar — supaya rollback ke `db` tidak membuat file yang sudah di RustFS hilang | Usulan |
| K6 | Konfigurasi | `SDL_FILE_STORAGE=s3` menuntut `SDL_S3_ENDPOINT`, `SDL_S3_BUCKET`, `SDL_S3_ACCESS_KEY`, `SDL_S3_SECRET_KEY`, `SDL_FILE_KEY` valid; kalau ada yang hilang/tidak valid → **proses menolak start** (pola `config.js` untuk `SDL_COOKIE_SECURE`). Kalau ada baris ber-`storage_key` tapi konfigurasi S3 kosong (mode `db` setelah rollback), unduhan baris itu → 503, bukan crash | Usulan |
| K7 | Kunci objek | `<prefix-tabel>/<uuid-v4>`, mis. `uw/2f6c…`. Prefix pendek tetap per tabel (memudahkan pembersih K10 memeriksa satu tabel); **tanpa** nama file asli, id baris, atau unit. Nama asli tetap di kolom DB | Usulan |
| K8 | Urutan tulis | Segel → unggah objek → `INSERT` baris (`storage_key`, kolom lama `NULL`) dalam transaksi yang sama dengan audit. Transaksi gagal → hapus objek (best effort); sisa objek yatim dibersihkan K10 | Usulan |
| K9 | Urutan hapus | Hapus baris dulu (perilaku sekarang, 16 pernyataan `DELETE` tidak berubah urutannya); objek dihapus belakangan oleh K10. Tidak pernah ada baris yang menunjuk ke objek yang sudah hilang | Usulan |
| K10 | Pembersih objek yatim | Job harian di proses Express (pola ticker worker email, satu instans, advisory lock): untuk tiap prefix, objek **berumur > 24 jam** yang `storage_key`-nya tidak ada di tabelnya → dihapus. Jumlah dihapus dicatat di log (tanpa nama file). Bawaan mati di kode, dinyalakan bersama `SDL_FILE_STORAGE=s3` | Usulan |
| K11 | Salinan lintas modul | Alur yang menyalin file dari satu tabel ke tabel lain (persuratan menyegel `sdl_unit_work_files.file_data` ke `sdl_surat_antar_berkas`; TTD membaca berkas unit-work lalu menulis `sdl_outgoing_signed_files`) **harus** lewat lapisan penyimpanan yang sama, bukan membaca kolom lama langsung. `/rencana` mendaftar semua pembaca dengan `grep` kolom `body`/`file_data` | Usulan |
| K12 | Lapisan penyimpanan | Satu modul `src/storage/files.js`: `simpan(tabel, plain\|sealed)` → `storage_key`, `ambil(tabel, row)` → Buffer polos. Modul fitur tidak memanggil S3 langsung. Library `@aws-sdk/client-s3` (versi dipin persis) dengan `forcePathStyle: true` | Usulan |
| K13 | Memori & streaming | File dibaca **utuh ke memori** seperti sekarang (dekripsi AES-GCM satu envelope tidak bisa di-stream). Envelope ber-chunk ditunda; perilaku memori tidak memburuk dibanding hari ini | Usulan |
| K14 | Integritas | Objek yang gagal didekripsi/autentikasi → 503 `evidence_integrity_failure` (kode yang sudah ada). SHA-256 polos di kolom `sha256` (yang sudah ada) dibandingkan setelah dekripsi untuk tabel yang memilikinya | Usulan |
| K15 | Tanpa presigned URL | Browser **tidak pernah** menerima URL RustFS. File tetap dilayani endpoint API yang ada: query ber-RBAC dulu, baru ambil objek | Usulan |
| K16 | RustFS: jaringan | API S3 (9000) hanya di network internal compose, tidak diekspos ke host maupun Caddy. Console (9001) hanya `127.0.0.1` server, dibuka lewat SSH tunnel | Usulan |
| K17 | RustFS: versi & pengerasan | Image dipin versi persis (bukan `latest`), dicek di Docker Hub saat `/rencana`. `cap_drop: [ALL]`, `no-new-privileges`; capability ditambah satu per satu hanya kalau terbukti perlu | Usulan |
| K18 | Kredensial | Bucket `sdl-files` private. Aplikasi memakai **access key khusus** dengan policy hanya bucket itu (`Get/Put/Delete/ListBucket`); root user RustFS tidak pernah dipakai aplikasi | Usulan |
| K19 | Healthcheck | `--healthcheck` dan `/api/v1/system/status` **tidak** bergantung pada RustFS (RustFS mati tidak boleh membuat API dianggap mati dan di-restart). Status RustFS dicatat di log saat start | Usulan |
| K20 | Pengerasan api-express | Tidak butuh tmpfs baru (semua di memori); `read_only` tetap | Usulan |
| K21 | Kontrak API | Endpoint, field, status code, dan nama berkas unduhan **tidak berubah**. Satu tambahan: kode error 503 `file_storage_unavailable` pada endpoint unggah — dicatat di `apps/backend-express/docs/API-CONTRACT.md` | Usulan |
| K22 | Aturan bisnis di Express | Prinsip K43 R5H30: migrasi hanya struktural (kolom + CHECK satu sumber); pilihan kunci, saklar, pembersih di Express | Usulan |
| K23 | Nomor migrasi | R6C memakai **074**; R5H15 digeser ke **075** | Usulan |
| K24 | Deploy | Dua tahap: (1) deploy kode + migrasi dengan `SDL_FILE_STORAGE=db` (tidak ada perubahan perilaku, migrasi hanya menambah kolom); (2) nyalakan RustFS + `s3`, uji unggah/unduh satu file per modul di browser. Rollback = kembali ke `db` | Usulan |
| K25 | Celah backup | **Opsi A (pemilik, 2026-12-01).** Backup bucket masuk **R6C**: `backup-harian.sh` mengarsip volume `sdl_root_rustfs_data` **sesudah** `pg_dump`, dengan rotasi yang sama, plus uji restore yang mengunduh objek yang dirujuk dump. Alasannya: tanpa ini, file baru hanya ada di volume RustFS sampai R6D. Backfill tetap di R6D | Pemilik |

## Alur

```
UNGGAH (SDL_FILE_STORAGE=s3)
  multipart ─► validasi (tidak berubah) ─► segel?  ──► PUT objek RustFS ──► BEGIN
                                          #1–#5: SDL_FILE_KEY            INSERT baris (storage_key, body=NULL)
                                          #6–#20: segel EVIDENCE_KEY     audit
                                                  yang sudah ada         COMMIT ──gagal──► DELETE objek (best effort)
                                     RustFS gagal ─► 503 file_storage_unavailable (tidak ada INSERT)

UNDUH (selalu, apa pun saklarnya)
  query ber-RBAC (SQL, tidak berubah) ─► 403/404 seperti sekarang
     └─ baris ada ─► storage_key?  ya ─► GET objek ─► buka segel sesuai tabel ─► respons
                                  tidak ─► kolom lama (perilaku sekarang)

HAPUS
  DELETE baris (tidak berubah) ──► … job harian K10 menghapus objek tanpa baris berumur > 24 jam
```

## Backend yang melayani

**Express saja** (`apps/backend-express/`). Tidak ada backend lain sejak R6A. Infrastruktur baru: service `rustfs`
di `infra/compose.rustfs.yaml` (overlay, ikut `compose.prod.yaml` dan `deploy.sh` di produksi), network internal yang
sama dengan `api-express`.

## Endpoint baru/berubah

**Tidak ada endpoint baru.** Endpoint unggah/unduh di 20 tabel berubah **hanya di tempat penyimpanan byte**:

| Area | Endpoint (prefix) | Perubahan yang terlihat |
|---|---|---|
| Urmin surat masuk, disposisi | `/api/v1/urmin/*` | 503 `file_storage_unavailable` saat unggah bila RustFS mati |
| Unit-work, surat keluar, TTD | `/api/v1/unit-work/*`, `/api/v1/persuratan/*` | idem |
| Arahan + tindak lanjut | `/api/v1/leadership/directives/*` | idem |
| Subbagren evidence, realisasi, dokumen | `/api/v1/subbagren/*` | idem |
| Sumda (7 modul lampiran) | `/api/v1/subbagsumda/*` | idem |

Bentuk respons JSON, nama berkas, `Content-Type`, dan `Content-Disposition` identik — dijaga harness golden-file.

## Migrasi

`db/migrations/074_object_storage.sql` (baru) + baris di `MANIFEST`. Untuk tiap tabel #1–#20:

```sql
ALTER TABLE <tabel> ADD COLUMN storage_key TEXT;
ALTER TABLE <tabel> ALTER COLUMN <body|file_data> DROP NOT NULL;
ALTER TABLE <tabel> ADD CONSTRAINT <tabel>_payload_check
  CHECK ((<body|file_data> IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX <tabel>_storage_key_uq ON <tabel>(storage_key) WHERE storage_key IS NOT NULL;
```

Catatan:
- CHECK lama (`substring(body …) = 'SDL1'` di tabel Sumda, `octet_length(body)` di evidence) tetap lolos saat
  `body IS NULL` (NULL → tidak melanggar). Tidak ada CHECK lama yang diubah.
- Kolom `size_bytes`/`sha256` yang sudah ada tetap diisi dari isi **polos** (perilaku sekarang).
- Migrasi tidak memindahkan data apa pun (K22). Nama constraint panjang dicek terhadap batas 63 karakter Postgres.
- Penjaga: `npm test` (manifes + pengaman SQL).

## Otorisasi (engine A/B, permission, scope)

**Tidak berubah.** Setiap endpoint tetap memakai penjaga yang sama dengan sekarang. Tabel per tabel yang
dicek di kode ada di **Rencana Implementasi §5**; ringkasnya: Engine A (surat masuk, disposisi, evidence Subbagren),
Engine B (berkas unit-work, TTD), SQL kepemilikan arahan (file arahan, tindak lanjut), dan `PERMIT_SQL` per modul
(Subbagren R5H12–R5H16, persuratan, Sumda — bukan Engine A maupun B). Semua di bawah `AuthorizeOperational`:
Superadmin tetap ditolak, `must_change_password` tetap memblokir. Arsip/kinerja/cuti Terbatas tetap diputus di SQL.

Tidak ada permission baru. Aturan desain yang menjaga ini: objek **hanya** diambil setelah query ber-RBAC
mengembalikan baris (K15), dan `storage_key` tidak pernah dikirim ke browser (tidak masuk respons JSON mana pun).

## Rencana uji

**Penjaga migrasi:** `npm test` hijau dengan 074 di `MANIFEST`.

**Verify script baru** `apps/backend-express/verify/r6c-object-storage.js` (jalan di profil harness dengan RustFS
ephemeral):
1. Untuk **setiap** tabel #1–#20: unggah lewat endpoint asli → baris punya `storage_key`, kolom lama `NULL`;
   unduh → SHA-256 sama dengan file asli.
2. Isi objek di bucket: 4 byte pertama `SDL1` untuk **semua** tabel (tidak ada objek polos); kunci objek tidak
   memuat nama berkas.
3. Tabel #6–#20: objek **byte-identik** dengan blob yang akan ditulis ke `body` oleh kode lama (bandingkan dengan
   mode `db` untuk input yang sama minus nonce → buka dengan EVIDENCE_KEY berhasil).
4. Baris lama (`body` terisi, dibuat di mode `db`) tetap terunduh setelah saklar `s3` — **dan** baris `s3` tetap
   terunduh setelah kembali ke `db` (K5).
5. Objek diubah 1 byte → unduhan 503 `evidence_integrity_failure`.
6. RustFS dihentikan → unggah 503 `file_storage_unavailable`, jumlah baris tidak bertambah, tidak ada audit;
   unduh baris lama tetap 200.
7. Kegagalan `INSERT` setelah PUT (dipaksa) → objek dihapus; objek yatim buatan berumur > 24 jam dibersihkan K10,
   objek berumur < 24 jam tidak.
8. Salinan lintas modul (K11): ajukan surat keluar yang lampirannya dari unit-work, tanda tangani → berkas
   tersalin dan terunduh benar.
9. File arahan 100 MiB: unggah + unduh berhasil dalam batas memori container.

**Suite keamanan** `scripts/security-test-express.sh` (tambah RustFS ephemeral di jaringan terisolasi):
- **x8** — pengguna unit lain meminta file berstorage RustFS di tiap area (urmin, unit-work, arahan, subbagren,
  Sumda Terbatas) → 403/404 **sama persis** dengan file berstorage DB.
- **x9** — Superadmin dan akun `must_change_password` meminta file RustFS → ditolak seperti sekarang.
- **x10** — tidak ada respons API yang memuat `storage_key`, endpoint RustFS, atau URL presigned.
- **x11** — port 9000 RustFS tidak terjangkau dari host/Caddy; kredensial aplikasi ditolak saat mengakses bucket lain
  atau operasi admin.

**Harness golden-file:** `compare` identik di mode `s3` (bentuk respons tidak berubah; tidak perlu rekam ulang).

**Gerbang lain:** `npm run verify`, `node --check` file yang berubah. Frontend tidak berubah.

**Gladi browser (sebelum deploy tahap 2):** satu unggah + unduh + pratinjau PDF per modul dengan akun operasional
nyata di lokal; matikan RustFS, pastikan pesan error terbaca jelas di UI dan unduhan lama masih jalan.

## Di luar cakupan

- **Backfill** file lama ke RustFS, `VACUUM FULL`/`pg_repack` → R6D (K3).
- Backup offsite bucket → R6D (backup bucket harian lokal **masuk R6C**, K25 opsi A).
- Avatar (`sdl_users.avatar_jpeg`) dan tanda tangan tersimpan (`sdl_user_signatures`) — tetap di DB (K1).
- Tabel mati `sdl_ren_dokumen_tahap_berkas` (dihapus di rilis pembersihan tersendiri, bila perlu).
- Enkripsi ulang file EVIDENCE_KEY ke SDL_FILE_KEY / rotasi kunci.
- Envelope ber-chunk dan streaming unduhan (K13).
- Presigned URL, akses langsung browser ke RustFS, CDN (K15).
- Replikasi/HA RustFS, VM terpisah, backup offsite.
- Perubahan UI, batas ukuran, jenis berkas, atau aturan siapa-boleh-apa.

## Rencana Implementasi

> Disusun 2026-11-30 (subagen `planner`) dari kode `staging` (f64625e); temuan utama dicek ulang langsung di kode.
> **Menunggu persetujuan K5–K24 + K26–K33** (§11); K25 = opsi A (pemilik, 2026-12-01). Langkah A (RustFS: container, bucket, access key)
> dikerjakan **pemilik sendiri** dengan panduan langkah demi langkah dari Claude; rencana ini fokus Langkah B.
> Koreksi atas rancangan di atas: tabel Otorisasi (§5), prefix arahan `/api/v1/leadership/directives/*`
> (`app.js:146`), K14/K21 (→ K28/K29), dan migrasi 074 butuh perluasan penjaga (K27).

### 1. Backend yang diubah

**Express saja.** `infra/Caddyfile:30-32` meneruskan seluruh `/api/*` ke `api-express:8080`; **Caddyfile tidak
berubah**, RustFS tidak pernah dirutekan lewat Caddy (K15/K16). Go (`apps/backend/`) pensiun dan tidak disentuh.
Frontend tidak berubah (K32).

### 2. Dampak kontrak API

- Tidak ada endpoint baru; field, status, nama berkas, `Content-Type`, `Content-Disposition` tetap. `storage_key`
  tidak pernah masuk respons.
- Satu kode baru **503 `file_storage_unavailable`** dicatat di `apps/backend-express/docs/API-CONTRACT.md` (bagian
  "R6C"). Muncul di (K29): **unggah** ke 20 tabel (mode `s3`); **unduh** baris ber-`storage_key` saat RustFS tak
  terjangkau/konfigurasi kosong (K6); **alur turunan** yang membaca berkas — TTD unit-work (`outgoing-sign.js:257`),
  `ttd-setujui` (`persuratan/index.js:376`), `dari-urmin` (`:473`), verifikasi realisasi (`budget.js:790`), review
  bukti (`budget.js:1130`), review realisasi (`progar.js:613,809`), pengesahan dokumen (`perencanaan.js:431`).
- Modul arahan memakai `deny(res, status)` dengan peta kode tetap (`directives/shared.js:38`); kode baru dikirim
  langsung sebagai `{error:'file_storage_unavailable'}`.
- Kode integritas **tetap per tabel** (K28): #1, #4 `attachment_integrity_failure`; #2, #5 `integrity_mismatch`;
  #3 `deny(503)`; #6–#20 `evidence_integrity_failure`.

### 3. Arti rollback

| Rollback | Yang terjadi |
|---|---|
| **Saklar `SDL_FILE_STORAGE=db`** (image R6C) | **Jalur resmi.** Unggahan baru kembali ke kolom lama; baris ber-`storage_key` tetap terbaca selama `SDL_S3_*` + `SDL_FILE_KEY` dibiarkan di `.env` (K5). Dikosongkan → unduhan baris itu 503, tidak crash (K6) |
| **Image Express sebelum R6C** | 074 aditif dan `verify()` hanya memeriksa manifes image sendiri (`migrations/index.js:226-237`) → proses tetap start; image lama selalu mengisi `body`, lolos CHECK. **Baris ber-`storage_key` gagal tertutup**: #1–#5 → 500/503, #6–#20 → 503 `evidence_integrity_failure`. Tidak bocor, tapi berkas baru tak terunduh. Hanya aman **sebelum** tahap 2 K24 |
| **"Ke Go"** (tag `pre-pensiun-go` / `express-urmin` 33bf9af) | Caddy sudah tidak punya rute per prefix; Go tidak mengenal `storage_key` maupun tabel #7–#20. Jendela rollback ke Go **tertutup secara fungsional begitu ada baris `s3`** — R6A K12 diperbarui |

### 4. Migrasi 074

`db/migrations/074_object_storage.sql`, 20 × 2 pernyataan, tanpa memindahkan data (K22):

```sql
ALTER TABLE <t> ADD COLUMN storage_key TEXT, ALTER COLUMN <body|file_data> DROP NOT NULL,
  ADD CONSTRAINT <t>_payload_check CHECK ((<body|file_data> IS NULL) <> (storage_key IS NULL));
CREATE UNIQUE INDEX <t>_storage_key_uq ON <t>(storage_key) WHERE storage_key IS NOT NULL;
```

- `file_data` di #2, #3, #5; tabel lain `body`.
- CHECK lama lolos saat body NULL (`octet_length(...)=size_bytes` di 010/019/033/036/045, `octet_length(body)>28` di
  018, `substring(body…)='SDL1'` di 069–073).
- Nama terpanjang 54 karakter (`sdl_leadership_directive_followup_files_storage_key_uq`), di bawah batas 63.
- ADD CONSTRAINT memindai heap dengan ACCESS EXCLUSIVE, tapi `IS NULL` tidak membaca TOAST → singkat.
- **`MANIFEST`**: tambah `'sql/074_object_storage.sql'` setelah `src/migrations/index.js:119`.
- **Penjaga (K27):** `safety.js:26` melarang `ALTER COLUMN` dan `:74-76` hanya menerima klausa `ADD COLUMN`;
  `REVIEWED_STATEMENTS` hanya menampung satu pernyataan per berkas. Usulan: nilainya boleh array, diisi 20 pernyataan
  ALTER 074 persis (pola "pernyataan persis yang ditinjau" tetap). Test baru di `test/migrations.test.js`: positif
  (074 diterima) + negatif (`DROP NOT NULL` kolom lain, `ALTER COLUMN … TYPE`, CHECK hilang, pernyataan sama di berkas
  lain).
- R5H15 → **075** (K23).

### 5. Otorisasi (koreksi tabel Otorisasi di atas)

Tidak ada permission baru; setiap query baris berkas **tidak berubah**. Objek diambil **setelah** query ber-RBAC
mengembalikan baris; perubahan di jalur baca hanya `row.body` → `await files.ambil(T, row)` + kolom `storage_key` di
SELECT.

| # | Penjaga yang sebenarnya | Penyaringan SQL → baris berkas |
|---|---|---|
| 1 | **Engine A** (`urmin/shared.js:3`) | `loadOr404` + `canAttachment` `surat-masuk.js:560-565` → `:570` |
| 4 | **Engine A** + pihak tugas | `dispositions.js:1108` → `:1118` |
| 2 | **Engine B** `permit` | `visible()` `work.js:551` → `:556` |
| 5 | **Engine B** (`loadOwned`) | `outgoing-sign.js:358` → `:362` |
| 3, 13 | SQL kepemilikan/penerima arahan (bukan A/B) | `attachments.js:114-130,328-374` → `:379`; `tindak-lanjut.js:55-61,173` → `:174` |
| 6 | **Engine A** (`subbagren/shared.js:1`) | `evidenceAuth` `budget.js:1010` → `:1025` |
| 7–11 | `PERMIT_SQL` `progar.js:71` (bukan A/B) | `progar.js:583,779`; `perencanaan.js:373,704,884-885` |
| 12 | `PERMIT_SQL` `persuratan/index.js:53` (+ B untuk `dari-urmin` `:460`) | JOIN unit `:322-323`, `:572-577` |
| 14–20 | `PERMIT_SQL` `subbagsumda/umum.js:38` (bukan A/B) | JOIN induk + Terbatas: `cuti.js:520`, `kinerja.js:519`, `arsip.js:453`, `diklat.js:455,519`, `kompetensi.js:302`, `karier.js:446`, `kesejahteraan.js:389`, `aset.js:414` |

Guard `AuthorizeOperational` (`app.js:98`) tetap.

### 6. Inventaris kode yang diubah

| # | Tabel | Tulis | Baca body | Hapus / sumber yatim |
|---|---|---|---|---|
| 1 | incoming_attachments | `surat-masuk.js:527`, `:965` (intake) | `:570` | – |
| 2 | unit_work_files | `work.js:525` | `work.js:556`; `outgoing-sign.js:257`; `persuratan:490` | soft-delete `work.js:604` |
| 3 | directive_files | `attachments.js:219` (≤ 100 MiB) | `:379` | `attachments.js:266`; `draft.js:247` |
| 4 | disposition_files | `dispositions.js:1052` | `:1118` | – |
| 5 | outgoing_signed_files | `outgoing-sign.js:287` | `:362`; `persuratan:488` | – |
| 6 | subbagren_evidence | `budget.js:971` | `:790`, `:1025`, `:1130` | – |
| 7 | ren_realisasi_bukti | `progar.js:566` **UPSERT** | `:583`, `:613` | ganti via upsert |
| 8 | ren_realisasi_dok_bukti | `progar.js:764` **UPSERT** | `:779`, `:809` | ganti via upsert |
| 9 | ren_dokumen_berkas | `perencanaan.js:361` **UPSERT** | `:373` (`:405`, `:431`) | ganti via upsert |
| 10 | ren_dokumen_tahap_lampiran | `perencanaan.js:851` | `:885` | `:871`; CASCADE `:827` |
| 11 | ren_dokumen_lampiran | `perencanaan.js:678` | `:704` | `:692`; CASCADE |
| 12 | surat_antar_berkas | `persuratan:295`, `:436`, `:509` | `:322`, `:413`, `:572` | `:289`, `:310`; CASCADE `:264` |
| 13 | followup_files | `tindak-lanjut.js:150` | `:174` | `:163` |
| 14 | sumda_karier_lampiran | `karier.js:410` | `:446` | `:430` |
| 15 | sumda_diklat_lampiran | `diklat.js:423,486`; `kompetensi.js:270` | `diklat.js:455,519`; `kompetensi.js:302` | `diklat.js:439,502`; `kompetensi.js:286` |
| 16–20 | cuti / kesejahteraan / kinerja / aset / arsip | `:483` / `:355` / `:482` / `:383` / `:420` | `:520` / `:389` / `:519` / `:414` / `:453` | `:502` / `:374` / `:499` / `:399` / `:436` |

- **Golongan segel terkonfirmasi**: setiap INSERT #6–#20 menulis keluaran `sealEvidence` (`budget.js:947`,
  `progar.js:560,758`, `perencanaan.js:345,654`, `persuratan:183,430,507`, `tindak-lanjut.js:140`, `lampiran.js:49`);
  #1–#5 polos. Ke-20 tabel punya kolom `sha256`.
- Tidak ada `octet_length`/`length(body)` di `src/`; ukuran respons dari `size_bytes`/`byte_size`.
- Pembaca di luar `src`: `harness/seed-documents.js` mengisi body langsung (sah, baris mode `db`); verify `r5h12`,
  `r5h13`, `r5h28`–`r5h32` dan `security/scenarios/r4a3b.js:151` membaca/mengubah body → **hanya valid di mode `db`**.
- Sumber objek yatim (K9/K10) bukan hanya `DELETE`: juga 3 UPSERT, CASCADE, penggantian naskah `persuratan:289`.

### 7. Rancangan lapisan penyimpanan

| Berkas | Isi |
|---|---|
| `src/storage/tabel.js` | Registri 20 tabel `{prefix, segel:'file'\|'evidence'}` (prefix `um/`, `uw/`, `ar/`, `ds/`, `ttd/`, `ev/`, `rb/`, `rdb/`, `dk/`, `dtl/`, `dl/`, `sa/`, `atl/`, `sd-kr/`…`sd-ar/`, K7) |
| `src/storage/files.js` | Satu instans di `createApp` (`app.js:66`), diteruskan ke router seperti `config`. `simpan(T, data)` → `{body, storageKey, batalkan()}`: mode `db` → `{body:data}`; mode `s3` #1–#5 → `sealEvidence(fileKey)` lalu PUT; #6–#20 → **wajib** sudah diawali `SDL1` (pengaman golongan, fail-closed), PUT byte-identik. `ambil(T, row)` → isi setara kolom lama; #1–#5 dibuka FILE_KEY; #6–#20 tetap dibuka modul dengan EVIDENCE_KEY + cek sha256 seperti sekarang (kode galat tidak berubah). Galat: `FileStorageUnavailable` (jaringan/5xx/timeout/config kosong) dan `FileIntegrityError` (segel gagal/objek 404 → kode integritas tabel) |
| `src/storage/s3.js` | Klien S3 minimal (K26): PUT/GET/DELETE/ListObjectsV2/HEAD bucket; SigV4 (`node:crypto`), `fetch`, `AbortSignal.timeout(10 s)`, path-style |
| `src/storage/pembersih.js` | K10. Ticker 24 jam meniru `notifications/urmin.js:184-229`; `pg_try_advisory_xact_lock(20261130)` (≠ kunci migrasi). List per prefix → umur > 24 jam → `SELECT storage_key … = ANY($1)` → DELETE yang tak ada. **Galat List/DB = lewati prefix, tidak menghapus.** `now` dapat disuntik |
| `src/config.js` | `fileStorage ∈ {db,s3}` (bawaan `db`, lain → tolak start); `fileKey = hexKey('SDL_FILE_KEY', {required: s3})`, wajib ≠ AUTH_SECRET ≠ EVIDENCE_KEY; `s3:{endpoint, bucket, accessKey, secretKey, region='us-east-1'}` (endpoint http(s) tanpa path/kredensial, bucket regex S3). Mode `s3` tak lengkap → **tolak start** (K6); mode `db` opsional tapi tetap dibaca (K5) |
| `src/server.js` | Setelah `loadConfig` (`:115`): log `{mode, s3: reachable\|unreachable\|not_configured}` (HEAD 2 s, tidak menghalangi start, K19); pembersih start/stop bersama worker email (`:129,143`) |

**Pola tulis (K8):** `simpan` dulu → `withTransaction` INSERT `(…, body, storage_key)` → `batalkan()` kalau gagal
**atau** hasil non-sukses yang tetap COMMIT (409/403, mis. `surat-masuk.js:511-523`). UPSERT (`progar.js:568,766`;
`perencanaan.js:362`) wajib menyetel `body` dan `storage_key` dari `EXCLUDED` bersamaan. Alur lintas modul (K11:
`outgoing-sign.js:256-293`, `persuratan:413-439`, `:488-512`) melakukan GET/PUT **di dalam** transaksi pemegang kunci.

### 8. Berkas dibuat/diubah

**Claude (Langkah B)**
- Baru: `db/migrations/074_object_storage.sql`; `src/storage/{tabel,files,s3,pembersih}.js`;
  `test/storage.test.js` (vektor uji resmi SigV4, validasi config, golongan segel — ikut stage `verify` Dockerfile);
  `verify/r6c-object-storage.js`; `security/scenarios/r6c.js`.
- Ubah inti: `src/config.js`, `src/app.js`, `src/server.js`, `src/migrations/{index,safety}.js`,
  `test/migrations.test.js`, `package.json` (`verify:r6c`).
- Ubah modul: `urmin/{surat-masuk,dispositions}.js`, `unitwork/{work,outgoing-sign}.js`,
  `directives/{attachments,tindak-lanjut}.js`, `subbagren/{budget,progar,perencanaan}.js`, `persuratan/index.js`,
  `subbagsumda/{lampiran,karier,diklat,kompetensi,cuti,kesejahteraan,kinerja,aset,arsip}.js`.
- Uji keamanan: `security/env.js`, `security/index.js` (x8–x11).
- Infra/skrip: `infra/compose.express.yaml` (env `SDL_FILE_STORAGE:-db`, `SDL_FILE_KEY:-`, `SDL_S3_*:-`; tanpa tmpfs
  baru, `read_only` tetap); `infra/compose.harness.yaml` (`rustfs-uji` ephemeral); `infra/compose.security-test-express.yaml`
  + `scripts/security-test-express.sh` (RustFS tmpfs di `security_isolated`); `infra/deploy-layout.sh` (tambah
  `compose.rustfs.yaml` untuk deploy tahap 2); `scripts/server-check.sh` (cek `SDL_FILE_KEY`; rustfs hanya
  `127.0.0.1:9001`, Caddy tak menjangkau `rustfs:9000`); `.env.example`.
- Dokumen: `apps/backend-express/docs/API-CONTRACT.md`, `docs/R2D5-SECURITY-TESTS.md`, dokumen ini, R6A K12,
  `CLAUDE.md` (74 migrasi, RustFS, `SDL_FILE_KEY`; minta persetujuan). K25 = A: `scripts/backup-harian.sh`,
  `scripts/uji-restore.sh`, `docs/BACKUP-RESTORE.md`.

**Pemilik (Langkah A, dipandu Claude)**
- `infra/compose.rustfs.yaml` (ditinjau Claude): image dipin setelah cek Docker Hub (K17); network `storage`
  `internal: true` bersama `api-express`; network bridge terpisah khusus console `127.0.0.1:9001`; volume
  `sdl_root_rustfs_data`; `cap_drop: [ALL]`.
- Bucket `sdl-files` (private) + access key aplikasi ber-policy satu bucket (K18).
- `.env`: `SDL_RUSTFS_ROOT_*`, `SDL_S3_*`, `SDL_FILE_KEY` (`openssl rand -hex 32`) + salinan `.env` offline.

**Tidak berubah:** frontend, Go, Caddyfile, `crypto/evidence.js` (FILE_KEY memakai `sealEvidence`/`openEvidence`
yang sama — zona kripto tidak disentuh).

### 9. Urutan pengerjaan dan gerbang

| Tahap | Isi | Gerbang |
|---|---|---|
| 0 | Prasyarat: R6B terdeploy + backup harian jalan (K3); RustFS pemilik jalan di laptop | – |
| 1 | Migrasi 074 + `safety.js` + test | `npm test`; `--migrate` di laptop; **image sebelum R6C start di atas DB 074** dan unggah/unduh normal |
| 2 | Lapisan storage + config + wiring + log | `npm test` (SigV4, config); mode `db`: harness `compare` identik, verify R5H12/13/28–32 lulus; mode `s3` tanpa konfigurasi → tolak start |
| 3 | **Percontohan #1 surat masuk** (FILE_KEY; unggah tunggal + intake) | verify r6c bagian #1; harness `compare` mode `db` dan `s3`; uji browser |
| 4 | Per modul, satu tuntas baru lanjut: (a) disposisi #4; (b) unit-work #2 + TTD #5 + persuratan #12; (c) arahan #3 + #13; (d) Subbagren #6–#11; (e) Sumda #14–#20 | per modul: verify r6c + verify domain lama (mode `db`) + suite keamanan 28/28 |
| 5 | Pembersih K10 + `server-check.sh` + compose/deploy-layout | verify butir 7; `server-check post` di gladi lokal |
| 6 | Uji penuh + dokumen | §10 lengkap; gladi browser; deploy tahap 1 (`db`) → tahap 2 (`s3`) sesuai K24 |

### 10. Pengujian

- **`verify/r6c-object-storage.js`**: dua instans `createApp` in-process (mode `db` dan `s3`, pola
  `security/env.js:96-115`) terhadap DB dev + `rustfs-uji`, di profil harness. Butir 1–9 rancangan berlaku, dengan
  penyesuaian: butir 3 = objek == buffer tersegel yang diserahkan modul, `SDL1`, terbuka dengan EVIDENCE_KEY; butir 6
  = endpoint tak terjangkau; butir 7 = `now` + 25 jam; butir 9 = 100 MiB selesai dalam `requestTimeout` 15 s
  (`server.js:137`). Tambahan: UPSERT mode `s3` meninggalkan objek lama yang disapu K10; hasil 409 setelah PUT
  memanggil `batalkan`; `simpan` menolak input non-`SDL1` untuk #6–#20.
- **Verify lama** (`r5h12`, `r5h13`, `r5h28`–`r5h32`) dijalankan di mode `db`.
- **Suite keamanan**: 28 skenario lama tetap mode `db`; baru di instans `s3`:
  - **x8** unit lain/Terbatas meminta file `s3` (urmin, unit-work, arahan, subbagren, persuratan, Sumda) → status
    dan body **byte-identik** dengan file `db`.
  - **x9** Superadmin dan `must_change_password` tetap ditolak.
  - **x10** tidak ada respons yang memuat `storage_key`, host, atau port RustFS.
  - **x11** kunci root RustFS ditolak sebagai kredensial aplikasi; penolakan bucket lain diotomatiskan bila admin API
    RustFS mendukung pembuatan user ber-policy di stack ephemeral, kalau tidak jadi checklist Langkah A; bagian
    jaringan di `server-check.sh post`.
- **Harness golden: tidak direkam ulang.** Tidak ada respons yang dihitung dari body di SQL dan `storage_key` tidak
  keluar; `compare` dijalankan di mode `db` dan `s3`.
- Lainnya: `npm test`, `npm run verify`, `node --check`, gladi browser (unggah + unduh + pratinjau PDF per modul;
  RustFS dimatikan → pesan 503 terbaca, unduhan lama jalan).

### 11. Risiko dan keputusan yang perlu disetujui

**Risiko:** memori — arahan 100 MiB di mode `s3` memegang isi polos + tersegel sekaligus (±2× hari ini untuk #3;
container tanpa batas memori); latensi PUT/GET di bawah `requestTimeout` 15 s; kunci baris lebih lama di alur lintas
modul selama I/O RustFS; RustFS proyek muda (pin + uji di laptop); **`SDL_FILE_KEY` hilang = berkas #1–#5 baru tak
terbaca permanen** (batasan keras 7 versi baru).

| # | Keputusan | Usulan |
|---|---|---|
| **K25** | Celah backup — **DIPUTUS: opsi A** (pemilik 2026-12-01) | **A (dipilih):** `backup-harian.sh` (produk R6B, belum ada di repo) mengarsip volume `sdl_root_rustfs_data` **sesudah** `pg_dump` (container alpine dipin, mount `:ro`, rotasi sama); objek tak pernah ditimpa, jadi semua `storage_key` di dump ada di arsip; `uji-restore.sh` memulihkan ke RustFS sementara dan mengunduh satu objek yang dirujuk dump. **B:** terima risiko sampai R6D, dicatat. **B':** kode R6C terdeploy, tetapi tahap 2 K24 ditunda sampai R6D |
| K26 | Library S3 | **Klien minimal sendiri** (`src/storage/s3.js`, ±200 baris, `node:crypto`, diuji vektor resmi SigV4), bukan `@aws-sdk/client-s3` yang menarik puluhan paket `@smithy/*`. Kalau memilih @aws-sdk: versi dipin persis + `package-lock.json` |
| K27 | Penjaga migrasi | `safety.js` diperluas: `REVIEWED_STATEMENTS` menerima array berisi 20 pernyataan 074 persis + test negatif |
| K28 | Semantik lapisan (koreksi K12/K14) | `ambil` mengembalikan isi setara kolom lama; #6–#20 tetap dibuka modul; kode integritas per tabel dipertahankan (§2) |
| K29 | Cakupan 503 (koreksi K21) | `file_storage_unavailable` juga di unduhan baris `s3` dan alur turunan (§2) |
| K30 | Jaringan RustFS | Network `storage` `internal: true` hanya `api-express` ↔ `rustfs`; Caddy tidak tergabung; console lewat bridge terpisah di `127.0.0.1:9001` |
| K31 | Cara uji | Verify r6c in-process + `rustfs-uji` ephemeral; verify lama dan suite keamanan bawaan di mode `db`; bagian jaringan x11 di `server-check.sh` |
| K32 | Frontend | Tidak diubah; `file_storage_unavailable` tampil sebagai "Permintaan gagal (HTTP 503)". Pesan khusus = rilis kecil terpisah bila diinginkan |
| K33 | Batas waktu/memori | Timeout S3 10 s, `requestTimeout` 15 s tidak diubah; uji 100 MiB jadi gerbang; dinaikkan hanya lewat keputusan baru kalau gerbang gagal |

**Langkah server pemilik:** sebelum deploy tahap 1 isi `.env` (S3 boleh kosong, saklar `db`) → deploy tahap 1
(migrasi, perilaku tidak berubah) → tahap 2: RustFS + bucket + key, isi `SDL_S3_*`/`SDL_FILE_KEY`, saklar `s3`,
`server-check post`, uji satu file per modul. Rollback: saklar `db`, `.env` S3 dibiarkan.

## Progres implementasi (2026-12-01, branch `feat/r6c-object-storage`)

| Tahap | Commit | Hasil uji |
|---|---|---|
| 1 Migrasi 074 + penjaga (K27) | `8b6278f` | `npm test` hijau; `--migrate` di DB laptop: applied 1; image **pre-R6C** start normal di atas DB 074 (`schema verified: 73`); CHECK satu sumber diuji langsung di SQL |
| 2 Lapisan storage + klien S3 (K26) + config (K6) + log (K19) | `9307927` | 19/19 unit test termasuk dua vektor resmi AWS SigV4; klien diuji ke RustFS laptop dengan kunci aplikasi: PUT/GET/LIST/DELETE ok, **policy satu bucket terbukti** (buat bucket lain → 403 `AccessDenied`) |
| 3 Percontohan #1 surat masuk | `337bc25` | verify r6c bagian #1 |
| 4a Disposisi #4 | `a640f29` | verify r6c `ujiTabel` |
| 4b Unit-work #2, TTD #5, persuratan #12 (+ K11 `ttd-setujui`, `dari-urmin`) | `18d604d` | verify r6c, termasuk TTD saat RustFS mati |
| 4c Arahan #3 (100 MiB) + tindak lanjut #13 | `e8471c2` | butir 9: unggah 100 MiB 1,8 s, unduh 3,4 s (laptop) |
| 4d Subbagren #6–#11 | `dd782b3` | #7, #9 (UPSERT), #11, pengesahan & verifikasi di dalam transaksi |
| 4e Sumda #14–#20 | `d7021e4` | #20 generik + arsip TERBATAS di RustFS: 404 byte-identik bagi yang tidak berhak |
| 5 Pembersih K10 | `bf46772` | butir 7: baru tidak disapu, kunci dipegang → dilewati, > 24 jam disapu (430 yatim sisa run lama), objek dirujuk utuh |

`verify/r6c-object-storage.js`: **196 pemeriksaan lulus**, idempoten (dijalankan berulang). Pemindai statis: 24 `INSERT`
dan 31 pembacaan kolom isi di `src/modules` semuanya lewat `storage_key` (tidak ada jalur yang melewati lapisan).

### Menyimpang dari rencana / temuan

1. **Belum diuji di mode s3:** #6 (`budget.js`, diedit manual), #8 dan #10 (transformasi mekanis identik dengan #7/#11),
   #14–#19 (lewat `lampiran.js` yang sama dengan #20). Diuji hanya lewat `node --check` + pemindai statis.
2. `ListBuckets` dengan kunci aplikasi menjawab 200 (daftar NAMA bucket, bukan isi). Pembatasan tulis/baca ke bucket lain
   terbukti; ini dicatat, tidak diperbaiki (perilaku RustFS 1.0.7).
3. `infra/compose.rustfs.yaml` (berkas pemilik) ditambah tiga baris: `api-express` ikut network `storage` (§8, K30).
4. Verifikasi/review bukti anggaran (`budget.js`) tetap menjawab **409** `evidence_integrity_failure` untuk objek rusak
   (kontrak lama); RustFS tidak terjangkau di jalur itu → 503 `file_storage_unavailable`.
5. **K25 (backup bucket) belum dikerjakan:** `scripts/backup-harian.sh` adalah produk R6B dan belum ada di repo.

## Hasil /verifikasi (2026-12-01)

| Gerbang | Hasil | Catatan |
|---|---|---|
| `npm test` | 19/19 | juga di stage `verify` image |
| `npm run verify` | lulus | email 16/16 byte-identik |
| Suite keamanan | **32/32** | x8–x11 baru (RustFS sekali pakai); uji mutasi: x8, x10, x11 masing-masing terbukti merah lalu dipulihkan (`docs/R2D5-SECURITY-TESTS.md`) |
| `verify/r6c-object-storage.js` | **224/224** | kini juga #8 (UPSERT + review di dalam transaksi) dan #10 (lampiran tahap) |
| Verify domain lama, mode **db** | 12/13 lulus | r5h5: lihat di bawah |
| Verify domain lama, mode **s3 sungguhan** (RustFS laptop, kunci aplikasi, `.env` asli) | 12/13 lulus | jumlah objek per prefix di `sdl-files` naik untuk `uw ds ttd rb dk sa sd-kr sd-dk sd-ct sd-ks sd-kn sd-as sd-ar` → #14–#19 kini teruji lewat alur modul asli |
| Harness golden (`seed-docs` + `compare`) di **salinan** DB `sdl_harness_r6c` | 424 cocok, 12 beda | 12 beda IDENTIK di image pre-R6C, R6C mode db, dan R6C mode s3 → bukan R6C: 7 baris efek R5H9 (kasus 143 ×6, 043 source=disposisi), 3 baris tenggat seed 2026-11-30 yang sudah lewat (077 ×2, 107), 2 baris katalog permission/role yang bertambah sejak golden direkam (127, 128). Unduhan berkas di mode s3 cocok dengan golden. `sdl_root_dev` tidak disentuh; golden tidak direkam ulang |

Perbaikan selama /verifikasi:
- `verify/r5h5-flow.js` membandingkan semua surat op-urmin vs ka-urmin, padahal op-urmin ber-batas `biasa` → gagal semu
  setelah r5h4 meninggalkan surat `penting`. Diperbaiki (hanya surat biasa). Gagal yang sama di image pre-R6C.
- Verify lama (r5h12, r5h13, r5h28–r5h32) yang membaca/merusak kolom `body` lewat SQL dibuat sadar mode: di mode s3
  memeriksa `storage_key`/`body NULL`, dan cek "body dirusak" DILEWATI dengan keterangan (perusakan objek diuji r6c).
  Di mode db perilakunya tidak berubah.

Masih terbuka:
1. **r5h5 §5** — pembaca arsip (ka-urmin) tidak bisa membaca bukti disposisi yang disetujui: efek samping R5H9 yang
   menunggu keputusan pemilik sejak 2026-11-11 (`docs/CATATAN-SESI-2026-11-11.md` §9). Bukan R6C; tidak diubah.
2. **#6 bukti anggaran di mode s3** — endpoint anggaran tidak terjangkau akun produksi
   (`docs/PERTANYAAN-KONFIGURASI-AKSES.md`); jalur kodenya lulus skenario 09h/09i di mode db, belum di mode s3.
3. K25 backup bucket, `server-check.sh`/`deploy-layout.sh`, `CLAUDE.md`.

## Hasil /review (2026-12-01) dan perbaikannya

Review `migration-guard` + `security-reviewer` atas `git diff main...HEAD`. Dua temuan dinaikkan ke **wajib**; keduanya
sudah diperbaiki dan diuji ulang.

| # | Temuan | Perbaikan |
|---|---|---|
| W1 | COMMIT yang ambigu (sudah diterapkan server, balasan hilang) memicu `batalkan()` → baris permanen menunjuk objek yang terhapus | `withTransaction` menandai galat SAAT COMMIT (`commitUncertain`); `batalkan(error)` tidak menghapus objek untuk galat itu (pembersih K10 menyapunya bila ternyata yatim). 13 titik pemanggilan meneruskan galatnya. Unit test |
| W2 | I/O S3 di dalam transaksi pemegang kunci → RustFS yang menggantung menghabiskan pool 8 koneksi (melanggar K19) | TTD unit-work, `ttd-setujui`, `dari-urmin`: unduh/tanda tangan/segel/unggah di LUAR transaksi; transaksi memeriksa ulang keadaan + sidik naskah (id, sha256, kunci). Review realisasi ×2, pengesahan dokumen, verifikasi & review bukti anggaran: isi diambil sebelum transaksi SETELAH pemeriksaan hak (anggaran: `evidenceAuth` lebih dulu, K15); galat objek ditunda ke titik yang sama sehingga urutan outcome tetap; isi berganti di sela → 409 `version_conflict` / `conflict` |

Saran yang dikerjakan: S1 klien S3 `redirect: 'error'` (+ test) · S2 skenario **x12** dengan klien mata-mata (setiap penolakan
NOL GET, kontrol positif tepat satu GET; mutasi "ambil sebelum filter" hanya memerahkan x12) · S4 R6A K12 diperbarui ·
S6 `DEVIATIONS.md` C13 · S7 + `version_conflict` dicatat di `API-CONTRACT.md` · S8 `SDL_FILE_KEY` tidak sah di mode db
dicatat di log start (`fileKey: invalid`, tanpa nilai) · S5 `CLAUDE.md` (disetujui pemilik).

Uji setelah perbaikan: `npm test` **22/22** · suite keamanan **33/33** · verify r6c **224/224** · r5h7 39, r5h21 62, r5h12 31,
r5h13 42, r5h9 15, r5h1 28, r5h28 66, r5h32 140 (semua 0 gagal, mode db).

Tetap **syarat sebelum tahap 2 (mode s3)**: K25 backup volume RustFS; `server-check.sh` + `deploy-layout.sh`.
Catatan reviewer yang tidak diubah: pembersih memegang satu koneksi pool selama sapuan; GET tanpa batas ukuran; timeout 10 s
untuk 100 MiB di bawah beban; console RustFS berkredensial root di 127.0.0.1:9001, network `console` ber-egress, image
dipin per tag; audit unduhan persuratan dicatat sebelum isi diambil (pola lama); `harness` kini selalu menyalakan `rustfs-uji`.
