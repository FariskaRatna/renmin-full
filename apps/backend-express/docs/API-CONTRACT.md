# Kontrak API SDL — Baseline Go (acuan migrasi Express)

> **Sejak R6A (2026-11-30) dokumen ini ACUAN kontrak API**, menggantikan backend Go sebagai pembanding
> (Go dipensiunkan). Perubahan endpoint boleh, asal dicatat di sini dan diuji (verify script + suite
> keamanan Express); golden harness direkam ulang dari Express sebagai patokan baru (keputusan K5).


> **Status dokumen:** diekstrak langsung dari source Go pada 2026-10-30.
> **Sumber kebenaran:** `apps/backend/` (Go + chi). Dokumen ini adalah *acceptance test* migrasi,
> bukan dokumentasi aspiratif. Kalau Express berbeda dari dokumen ini, Express yang salah.
>
> **Aturan main:** selama migrasi, kontrak ini **beku**. Tidak ada perbaikan desain API,
> tidak ada rename field, tidak ada penggantian status code — sekalipun yang sekarang terasa keliru.
> Frontend (`apps/frontend`) memanggil path relatif `/api/v1/...` dan tidak boleh disentuh.
> Perbaikan desain dilakukan **setelah** paritas tercapai, sebagai pekerjaan terpisah.

---

## 0. Ringkasan

| Metrik | Nilai |
|---|---|
| Endpoint terpasang (mounted) | **157** (142 + R5G3 arsip disposisi + R5G6 lampiran + R5G10 kode arsip + R5G12 master data + R5H1 bagian & surat tertaut + R5H2 opsi disposisi + R5H4 Paur) |
| Prefix mount | 15 |
| Tabel Postgres | 57 (+`sdl_disposisi_opsi` R5H2, +`sdl_paur` dan `sdl_user_paur` R5H4) |
| File migrasi SQL | 43 (`001_core.sql` … `043_arahan_paur.sql`) |
| Model otorisasi | **2 engine berbeda** (lihat §4) |
| Worker latar | 1 (notifications, tick 10 detik) |

### Koreksi angka

Estimasi awal **173** berasal dari hitungan mentah pemanggilan `.Get(/.Post(/...` di seluruh
file `.go` — termasuk file `_test.go` dan helper yang tidak terpasang. Setelah ditelusuri
pohon komposisi router yang sebenarnya, jumlah endpoint yang benar-benar dilayani adalah **142**.
Sejak R5G3 dan R5G6 (2026-11-03) bertambah empat menjadi **146**; penomorannya melanjutkan, bukan menyisip,
supaya nomor yang sudah dirujuk di golden file dan dokumen lain tidak bergeser.

Selisihnya bukan hanya file test. Ada juga **kode mati yang sengaja tidak dipasang**:
`internal/delegations/service.go` mendefinisikan 4 route lengkap, tapi `router.go:242-247`
menggantinya dengan handler `denyDelegation` yang selalu `403`. Paket `delegations`
bahkan tidak di-import oleh router. **Jangan porting paket ini** — porting perilaku 403-nya saja.

---

## 1. Konvensi global

### 1.1 Envelope respons

Tidak ada envelope pembungkus. Body sukses adalah objek domain langsung.
Ada **4 helper berbeda** di codebase (`writeJSON`, `respond`, `jsonResponse`, `write`)
tapi semuanya identik perilakunya:

```
Content-Type: application/json; charset=utf-8
```

### 1.2 Envelope error

Seragam di seluruh API — satu field, snake_case, tanpa pesan manusia:

```json
{ "error": "invalid_request" }
```

Kode error yang terverifikasi dipakai:

| Kode | Status | Dipakai saat |
|---|---|---|
| `invalid_request` | 400 | body gagal validasi / JSON malformed |
| `invalid_credentials` | 401 | username/password salah |
| `unauthenticated` | 401 | cookie sesi hilang/kedaluwarsa |
| `invalid_otp` | 401 | OTP salah, kedaluwarsa, terpakai, atau attempts ≥ 5 |
| `access_denied` | 401/403 | gagal guard `AuthorizeOperational` / `AuthorizeRoleEditor` |
| `csrf_invalid` | 403 | Origin tidak di allowlist atau token CSRF tidak cocok |
| `captcha_invalid` | 403 | proof-of-work captcha gagal/replay |
| `policy_changed_retry_login` | 403 | OTP dinyalakan admin di tengah login |
| `not_found` | 404 | `pgx.ErrNoRows` |
| `version_or_status_conflict` | 409 | optimistic locking gagal (review evidence) |
| `try_later` | 429 | throttle login / OTP / captcha |
| `unavailable` | 503 | error database generik |
| `database_unavailable` | 503 | idem, varian paket `unitwork` |
| `authorization_unavailable` | 503 | query otorisasi gagal |
| `email_delivery_unavailable` | 503 | SMTP tidak siap atau gagal kirim |

> **Catatan porting:** status 503 untuk error DB adalah pilihan desain yang disengaja
> (fail-closed), bukan bug. Express harus meniru, bukan mengubahnya jadi 500.

### 1.3 Security header (middleware global, semua respons)

```
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: no-referrer
Cache-Control: no-store
```

Di Express: **jangan** pakai `helmet()` default — set empat header ini persis,
karena helmet menambah header lain (HSTS, CSP) yang mengubah perilaku di balik Caddy.

### 1.4 Trailing slash — jebakan nyata

chi memperlakukan `Get("/")` di dalam `Route("/portal/posts")` sebagai
`/api/v1/portal/posts/` **dengan** slash, dan melakukan redirect 301 dari versi tanpa slash.
Express default (`strict routing: false`) menganggap keduanya sama — **tanpa** redirect.

Frontend memanggil `/api/v1/portal/posts/?...` (dengan slash). Perbedaan ini tidak akan
terlihat sampai ada klien yang bergantung pada 301. Keputusan yang disarankan:
biarkan Express menerima keduanya (lebih longgar, tidak memecahkan frontend),
dan catat sebagai deviasi sadar di `DEVIATIONS.md`.

### 1.5 Batas ukuran body

Diverifikasi dari `http.MaxBytesReader` / konstanta:

| Konteks | Batas | Sumber |
|---|---|---|
| **Semua** body JSON `/api/v1/auth/*` | 4 096 B, `DisallowUnknownFields` **aktif** | `auth/service.go:89` |
| Avatar profil | 2 MiB + 1 | `auth/profile.go:143` |
| `project-roadmap`, `subbagren/usulan`, `urmin/surat-masuk` | 8 192 B | masing-masing paket |
| `POST /leadership/directives`, draft directive | 14 000 B | `directives/api.go:181`, `draft.go:110` |
| Satu endpoint draft directive | 512 B | `directives/draft.go:152` |
| `portal/posts` | 16 000 B | `portal/api.go:139` |
| `admin/roles`, `unit-work` (JSON) | 16 384 B | `roles/service.go:19`, `unitwork/work.go:42` |
| `admin/users` | 32 768 B | `users/service.go:88` |
| Unggah berkas unit-work | 6 MiB | `unitwork/work.go:579` |
| Bukti/evidence anggaran | 5 MiB + 64 KiB | `subbagren/evidence.go:130` |
| Lampiran surat masuk | 10 MiB + 64 KiB | `urmin/r3b.go:244` |
| `POST /urmin/surat-masuk/intake` | 10×10 MiB + 1 MiB | `urmin/r5f7.go:165` |
| Lampiran direktif | 100 MiB + 1 | `directives/attachments.go:26` |
| Header HTTP | 1 MiB | `cmd/api/main.go` |

> **Koreksi.** Versi awal dokumen ini menulis `POST /profile/email/verify` = 512 B
> dan `PATCH /profile` = 16 000 B. Keduanya salah: angka 512 milik
> `directives/draft.go` dan 16 000 milik `portal/api.go`. Seluruh endpoint JSON
> auth memakai `readPayload` yang seragam 4 096 B.

> **Penting:** `DisallowUnknownFields` pada endpoint auth berarti field asing di body
> menghasilkan **400**, bukan diabaikan. `express.json()` default mengabaikannya.
> Ini wajib direplikasi dengan validasi mode strict, kalau tidak ada celah perilaku.

### 1.6 Timeout server

```
ReadHeaderTimeout 5s · ReadTimeout 15s · WriteTimeout 15s · IdleTimeout 65s
Graceful shutdown 10s
Pool Postgres: MaxConns 8, MinConns 1, MaxConnIdleTime 5m
```

---

## 2. Autentikasi

### 2.1 Cookie

| Nama | HttpOnly | Umur | Isi |
|---|---|---|---|
| `sdl_session` | **ya** | 8 jam | token acak 32 byte, base64url **raw** (43 char) |
| `sdl_csrf` | **tidak** | 1 jam | token acak 32 byte, base64url raw (43 char) |

Keduanya: `Path=/`, `SameSite=Strict`, `Secure` mengikuti `SDL_COOKIE_SECURE`.

Sesi **disimpan di database** (`sdl_sessions`), bukan JWT. Yang disimpan adalah
`sha256(token)` hex, bukan tokennya. Validasi sesi = satu query join ke `sdl_users`
dengan syarat `expires_at > NOW() AND revoked_at IS NULL AND u.is_active`.

> **Jangan ganti ke JWT saat migrasi.** Itu menambah variabel baru persis di saat
> kamu sedang mengejar paritas, dan menghapus kemampuan revoke sesi yang sekarang ada.

### 2.2 CSRF — double-submit, bukan token sesi

`allowMutation()` (`auth/service.go:108`) menolak kecuali **ketiganya** benar:

1. Header `Origin` ada **di dalam allowlist** `SDL_ALLOWED_ORIGINS` (tidak pernah `*`)
2. Cookie `sdl_csrf` ada, panjang 24–128 char
3. Header `X-CSRF-Token` **sama persis** dengan cookie (dibanding konstan-waktu)

Gagal salah satu → `403 csrf_invalid`.

> **Jebakan produksi yang sudah pernah terjadi:** kalau `SDL_ALLOWED_ORIGINS` tidak diisi
> saat di balik reverse proxy HTTPS, browser mengirim `Origin` berisi alamat publik,
> allowlist menolaknya, dan UI menampilkannya sebagai **pesan CAPTCHA gagal** — bukan
> pesan CSRF. Gejalanya menyesatkan. Lihat komentar di `cmd/api/main.go:110`.

CSRF diberlakukan di dua tempat berbeda:
- `wrapMutation()` membungkus tiap mutation di `/api/v1/auth/*`
- `AuthorizeOperational` / `AuthorizeRoleEditor` memanggil `allowMutation` untuk
  semua method **selain GET**

### 2.3 Hash password — argon2id (zona bahaya)

```
algoritma  argon2id
versi      19
memory     65536 KiB  (64 MiB)
time       3
threads    2
keyLen     32 byte
salt       16 byte
encoding   $argon2id$v=19$m=65536,t=3,p=2$<salt>$<hash>
base64     RawStdEncoding — standard alphabet, TANPA padding '='
```

Verifier menerima rentang: `memory` 32768–131072, `time` 1–5, `threads` 1–4,
salt tepat 16 byte, hash tepat 32 byte. Di luar itu → tolak.

> **Ini satu-satunya bagian yang kalau salah tidak bisa diperbaiki.** Password yang
> tersimpan tidak bisa dipulihkan. Kalau format atau parameter Express meleset,
> seluruh user existing terkunci permanen dan harus reset massal.
>
> Di Node, paket `argon2` (bukan `argon2-browser`) mendukung ini. Dua hal yang
> paling sering meleset: (a) `memoryCost` dalam **KiB** bukan MiB, (b) output default
> paket Node memakai base64 **tanpa padding** juga — verifikasi dengan test vektor,
> jangan diasumsikan.
>
> **Gerbang wajib:** ambil satu hash nyata dari kolom `sdl_users.password_hash`
> di database dev, dan buktikan implementasi Express memverifikasinya `true`
> dengan password yang benar dan `false` dengan yang salah. Lakukan ini **sebelum**
> menulis endpoint login. Lihat Tahap 1 di `MIGRATION-PLAN.md`.

Saat username tidak ditemukan, Go tetap menjalankan `HashPassword()` pada string dummy
agar waktu respons tidak membocorkan keberadaan akun. **Replikasi ini** — menghapusnya
mengembalikan celah enumerasi akun.

### 2.4 CAPTCHA lokal — proof-of-work SHA-256

Bukan reCAPTCHA. Murni lokal, tanpa layanan eksternal.

```
GET /api/v1/auth/captcha  →  { id, nonce, difficulty: 16, expiresInSeconds: 120 }
```

Klien mencari `counter` sehingga `sha256(nonce + ":" + counter)` dua byte pertamanya nol
(`sum[0] == 0 && sum[1] == 0`). `counter` maksimum 5 000 000. Hasilnya dikirim di body login
sebagai `{ "captcha": { "id": "...", "counter": 12345 } }`.

Challenge **dikonsumsi transaksional** sebelum query kredensial — sekali pakai, anti-replay,
aman terhadap request konkuren. Rate limit: 60 challenge per menit per IP (berdasarkan
`RemoteAddr`, **bukan** header `X-Forwarded-For` — disengaja, header klien tidak dipercaya).

> **Konsekuensi deployment yang sudah terdokumentasi:** frontend menghitung proof pakai
> `crypto.subtle`, yang hanya tersedia di *secure context*. Akses lewat `http://<ip>:port`
> tidak akan pernah bisa login. Wajib HTTPS. Ini bukan bug Express/Go, tapi harus
> tetap jalan setelah migrasi.
>
> **Catatan proxy:** karena rate limit captcha memakai `RemoteAddr` langsung, di balik
> Caddy semua request terlihat datang dari satu IP proxy. Verifikasi apakah batas 60/menit
> sudah jadi masalah di deployment sekarang — kalau ya, itu bug yang sudah ada di Go,
> catat di `DEVIATIONS.md` dan perbaiki setelah paritas, bukan sambil jalan.

### 2.5 Alur login

```
1. GET  /api/v1/auth/csrf            → cookie sdl_csrf + {csrfToken}
2. GET  /api/v1/auth/captcha         → {id, nonce, difficulty}
3. (klien menghitung proof-of-work)
4. POST /api/v1/auth/login           {username, password, captcha:{id, counter}}
      ├─ captcha gagal       → 403 captcha_invalid
      ├─ terkunci            → 429 try_later
      ├─ kredensial salah    → 401 invalid_credentials
      ├─ OTP tidak wajib     → 200 {authenticated:true, otpRequired:false} + cookie sesi  ← SELESAI
      ├─ SMTP tidak siap     → 503 email_delivery_unavailable
      └─ OTP wajib           → 200 {challenge, otpRequired:true, expiresInSeconds:300}
5. POST /api/v1/auth/verify-otp      {challenge, code}
      └─ sukses              → 200 {authenticated:true} + cookie sesi
```

**`mustUseOTP(enabled, isSuperadmin) = isSuperadmin || enabled`** —
Superadmin **selalu** wajib OTP, apa pun nilai `otp_enabled` di database. Tidak bisa dimatikan.
Artinya: tanpa SMTP yang berfungsi, Superadmin tidak bisa login sama sekali.

Validasi ketat yang harus direplikasi:
- `username` 3–254 char, `password` 1–256 char
- `challenge` **tepat 43 char**, `code` **tepat 6 digit** (dicek karakter per karakter)
- OTP hidup 5 menit, maksimum **5 percobaan**, sekali pakai
- Menerbitkan challenge baru otomatis membatalkan challenge lama akun itu (transaksional)

Jalur tanpa-OTP mengunci baris user (`FOR SHARE`) dan **memeriksa ulang** policy di dalam
transaksi, untuk mencegah race dengan admin yang menyalakan OTP → `403 policy_changed_retry_login`.

### 2.6 Throttling login

Tabel `sdl_login_limits`, kunci = HMAC-SHA256 (bukan nilai mentah):

| Tujuan | Kunci |
|---|---|
| per username | `signature("limit-user", lowercase(username))` |
| per IP | `signature("limit-ip", remoteIP)` |
| penerbitan OTP per user | `signature("otp-send-user", userID)` |
| penerbitan OTP per IP | `signature("otp-send-peer", ipKey)` |
| ganti password per user | `signature("password-change-user", userID)` |

Aturan: jendela 15 menit · kunci setelah **5 kegagalan** (`failures >= 4` lalu +1) ·
durasi kunci 15 menit · counter di-cap di 20 · sukses login menghapus counter.

Semua HMAC memakai `SDL_AUTH_SECRET` dengan pola `HMAC(secret, purpose || 0x00 || value)`.
**Byte pemisah `0x00` wajib direplikasi** — tanpa itu, nilai hash berbeda dan seluruh
baris throttle/challenge existing jadi tidak cocok.

---

## 3. Variabel lingkungan

| Variabel | Wajib | Catatan |
|---|---|---|
| `DATABASE_URL` | ya | proses exit kalau kosong |
| `SDL_AUTH_SECRET` | ya | **tepat 64 char hex** (32 byte). Dipakai HMAC throttle, challenge, captcha, OTP |
| `SDL_EVIDENCE_KEY` | untuk file bukti | 64 char hex (32 byte), **harus berbeda** dari `SDL_AUTH_SECRET`. Kunci AES-256-GCM; invalid → operasi file evidence **fail-closed** |
| `SDL_ALLOWED_ORIGINS` | ya di produksi | koma-separated. Default dev: `http://127.0.0.1:5174,http://localhost:5174` |
| `SDL_COOKIE_SECURE` | ya di produksi | `"true"`. Proses **menolak start** kalau `SDL_ENV != development` dan ini bukan true |
| `SDL_ENV` | — | `development` melonggarkan syarat cookie secure |
| `SDL_SMTP_HOST/PORT/USER/PASSWORD/FROM` | ya | port dipaksa 465 atau 587; selain itu jadi 587 |
| `SDL_EMAIL_NOTIFICATIONS_ENABLED` | — | worker aktif kecuali diisi persis `"false"` |
| `SDL_DEV_SUPERADMIN_WORKSPACE` | — | workspace demo lokal, jangan pernah di produksi |
| `HTTP_ADDR` | — | default `:8080` |

Flag CLI yang juga harus punya padanan di Express:

| Flag | Fungsi |
|---|---|
| `--migrate` | jalankan migrasi lalu keluar |
| `--bootstrap-superadmin` | bootstrap sekali, **hanya via stdin** |
| `--healthcheck` | probe `127.0.0.1:8080/readyz`, exit 0/1 (dipakai Docker HEALTHCHECK) |

Saat start normal (tanpa `--migrate`), server menjalankan `migrations.Verify()` dan
**menolak start** kalau skema tidak konsisten. Migrasi tidak pernah jalan otomatis.

---

## 4. Dua model otorisasi (jangan disatukan)

Ini temuan arsitektural paling penting untuk migrasi. Codebase punya **dua engine
otorisasi yang berdiri sendiri**, dipakai oleh kelompok endpoint yang berbeda.
Menyatukannya saat porting akan mengubah perilaku keamanan secara halus.

### 4.1 Engine A — RBAC + grant (`internal/access`)

Dipakai oleh: `urmin/*`, `subbagren/*`, `directives`, `executive/v2`.

`Evaluate(userID, permission, resource, grants, now)` menolak kecuali **semua** lolos:

1. `userID`, `permission`, `resource.Unit` tidak kosong → else `invalid_context`
2. Prefix permission harus cocok dengan unit resource
   (`urmin.*` hanya untuk unit `urmin`, dst.) → else `permission_unit_mismatch`
3. Klasifikasi ∈ {`biasa`, `penting`} → else `classification_denied`
4. Permission `*.update` hanya kalau status = `draft` → else `workflow_denied`
5. Permission `*.approve` hanya kalau status = `review` → else `workflow_denied`
6. Ada grant yang: role aktif · punya permission · unit cocok · belum kedaluwarsa ·
   kalau dokumen `penting` maka `classification_limit` harus `penting` juga
7. Scope grant cocok: `unit` (selalu lolos) / `own` (creator = user) /
   `assigned` (user ada di `AssignedUserIDs`)

Default: **deny** (`no_matching_grant`). Superadmin **tidak** mendapat hak apa pun di sini.

### 4.2 Engine B — grant-scope langsung (`internal/unitwork`)

Dipakai oleh: `unit-work`, `subbagsumda/registry`, `subbagbinfung/registry`, `urmin/registry`.

`permit(ctx, unit, classification, owner, recordID, action)` — **tidak memakai
`permission_key` sama sekali**. Ia query `sdl_access_grants` langsung dan mencocokkan
`scope` dengan verb (`create` / `read` / …). Untuk `read` dengan scope `assigned`,
ia melakukan query tambahan ke `sdl_unit_work_tasks`.

Unit yang diterima dibatasi hard-code: `urmin`, `subbagren`, `subbagsumda`, `subbagbinfung`.

### 4.3 Guard tingkat router

| Guard | Dipakai di | Aturan |
|---|---|---|
| `AuthorizeOperational` | semua mount operasional | authenticated · bukan GET → wajib CSRF · `is_active` · **`NOT must_change_password`** · **bukan Superadmin** |
| `AuthorizeRoleEditor` | `/api/v1/admin` | authenticated · bukan GET → wajib CSRF · **harus** Superadmin · role aktif · punya `identity.roles.manage` · `NOT must_change_password` |

Dua hal yang kontra-intuitif dan wajib dipertahankan:

- **Superadmin ditolak dari semua endpoint operasional.** Ia administrator identitas,
  bukan pengguna operasional. Pengecualian hanya lewat `devdemo.Superadmin()` yang
  harus mati di produksi.
- **`must_change_password = true` memblokir hampir semua hal.** User yang belum
  rotasi password sementara hanya bisa mengakses endpoint auth. Ini sering salah
  didiagnosis sebagai "RBAC rusak".

### 4.4 Otorisasi ad-hoc

Tiga tempat memakai pengecekan sendiri, bukan engine A atau B:

- `directives.isKabag()` — satu query cek grant `br_kabagrenmin` aktif
- `portal.editor()` — cek grant editor portal
- `executiveV2Access()` — Superadmin **boleh** di sini (read-only), atau pemegang
  `br_kabagrenmin` + permission `dashboard.cross_unit.read`

`executive/v2` adalah **satu-satunya tempat Superadmin boleh membaca data operasional**.
Jangan generalisasi aturan ini ke endpoint lain.

---

## 5. Inventaris endpoint (155)

Legenda guard: **P** = publik · **S** = butuh sesi · **O** = `AuthorizeOperational` ·
**R** = `AuthorizeRoleEditor` · **C** = butuh CSRF + Origin

### 5.1 Root — 2

| # | Method | Path | Guard | Catatan |
|---|---|---|---|---|
| 1 | GET | `/healthz` | P | `{"status":"alive"}`, tidak menyentuh DB |
| 2 | GET | `/readyz` | P | ping DB timeout 2 s → 200 `ready` / 503 `unavailable` |

### 5.2 `/api/v1` — 1

| # | Method | Path | Guard | Catatan |
|---|---|---|---|---|
| 3 | GET | `/api/v1/system/status` | P | `{service, phase:"urmin-r5d", status, demoSuperadminWorkspace}` |

### 5.3 `/api/v1/auth` — 15

Semua handler di `internal/auth/service.go` + `profile.go`.

| # | Method | Path | Guard | Request | Respons sukses |
|---|---|---|---|---|---|
| 4 | GET | `/csrf` | P | — | `{csrfToken}` + set cookie |
| 5 | GET | `/bootstrap-status` | P | — | `{hasSuperadmin, smtpConfigured}` |
| 6 | GET | `/captcha` | P | — | `{id, nonce, difficulty, expiresInSeconds}` |
| 7 | POST | `/login` | P + C | `{username, password, captcha:{id,counter}}` | lihat §2.5 |
| 8 | POST | `/verify-otp` | P + C | `{challenge, code}` | `{authenticated:true}` |
| 9 | GET | `/me` | S | — | `{id, username, email, displayName, roles[], units[], mustChangePassword}` |
| 10 | POST | `/logout` | C | — | **204 tanpa body** |
| 11 | POST | `/change-password` | S + C | `{current, new}` | password baru min **14** char, ≠ current |
| 12 | GET | `/profile` | S | — | `{username, displayName, email, phone, hasAvatar}` |
| 13 | PATCH | `/profile` | S + C | `{displayName, phone}` | nama 3–160 rune, telepon cocok `^[+0-9() .-]{0,40}$` |
| 14 | GET | `/profile/avatar` | S | — | `image/jpeg`, `Cache-Control: no-store, private`; tanpa avatar → 404 teks |
| 15 | PUT | `/profile/avatar` | S + C | body biner JPEG/PNG | maks 2 MiB; 413 `avatar_too_large`, 400 `invalid_avatar`. Dikodekan ulang jadi JPEG 256×256 q85 |
| 16 | DELETE | `/profile/avatar` | S + C | — | |
| 17 | POST | `/profile/email/start` | S + C | `{email, password}` | 202 `{challenge}`; maks 3 per 15 menit; 409 `email_in_use`, 400 `same_email` |
| 18 | POST | `/profile/email/verify` | S + C | `{challenge, code}` | challenge 43 char, code 6 digit; gagal → 400 `invalid_or_expired_code` |

> `/me` menggabungkan role dari **dua sumber**: `sdl_user_roles` (langsung) `UNION`
> `sdl_access_grants` (grant aktif, belum dicabut, belum kedaluwarsa). Query ini
> harus diporting apa adanya — menyederhanakannya mengubah role yang terlihat user.

### 5.4 `/api/v1/unit-work` — 13 · guard **O** · engine B

`{unit}` ∈ `urmin` | `subbagren` | `subbagsumda` | `subbagbinfung` (hard-coded).

| # | Method | Path |
|---|---|---|
| 19 | GET | `/{unit}/people` |
| 20 | GET | `/{unit}/records` |
| 21 | POST | `/{unit}/records` |
| 22 | GET | `/{unit}/records/{id}` |
| 23 | PATCH | `/{unit}/records/{id}` |
| 24 | DELETE | `/{unit}/records/{id}` |
| 25 | POST | `/{unit}/records/{id}/files` |
| 26 | GET | `/{unit}/records/{id}/files/{fileID}` |
| 27 | DELETE | `/{unit}/records/{id}/files/{fileID}` |
| 28 | POST | `/{unit}/records/{id}/tasks` |
| 29 | POST | `/{unit}/records/{id}/tasks/{taskID}/receive` |
| 30 | POST | `/{unit}/records/{id}/tasks/{taskID}/complete` |
| 31 | POST | `/{unit}/records/{id}/tasks/{taskID}/cancel` |

Ketiga task action memakai handler-factory `taskAction(status)` dengan transisi
`received` / `completed` / `cancelled`. Ada cabang khusus `unit == "urmin"` di
4 tempat (`work.go:370, 423, 613, 700`) — periksa saat porting.

#### R5H5 — berkas pendukung (migrasi 044, 2026-11-05)

Kolom baru `sdl_unit_work_files.purpose`: `lampiran` (default, termasuk setiap
berkas sebelum 044) atau `pendukung`. Diubah di Go dan Express bersamaan.

| Di mana | Perubahan |
|---|---|
| `POST /{unit}/records/{id}/files` | field multipart opsional `purpose`: kosong/`lampiran`/`pendukung`; selain itu `400 invalid_purpose` (diperiksa sesudah `unsupported_file_type`). Batas `max_10_files` dihitung **per jenis** |
| `GET /{unit}/records/{id}` | objek di `files` mendapat `"purpose":"pendukung"` sebagai kunci terakhir, **hanya** untuk berkas pendukung (`omitempty`) |
| upload & `DELETE …/files/{fileID}` | berkas pendukung **tidak** melewati `lockOutgoingEditing`, jadi tidak pernah `409 outgoing_locked`. Pada DELETE, berkas yang tidak ditemukan diperlakukan sebagai lampiran sehingga urutan kunci → 404 tidak berubah |
| alur surat keluar (submit/approve) | sidik jari dokumen dan syarat `pdf_required_before_submit` hanya menghitung `purpose='lampiran'` |

Keputusan pemilik sistem: tombol "Berkas" di daftar Surat Keluar menambah
berkas pendukung yang boleh ditambah kapan saja dan tidak ikut ditinjau
Kabagrenmin. Lampiran surat tetap dikelola lewat form Edit dan tetap terkunci.

### 5.5 `/api/v1/subbagsumda/registry` — 6 · guard **O** · engine B

| # | Method | Path |
|---|---|---|
| 32 | GET | `/ranks` |
| 33 | GET | `/` |
| 34 | POST | `/` |
| 35 | GET | `/{id}` |
| 36 | PATCH | `/{id}` |
| 37 | DELETE | `/{id}` |

`/ranks` membaca master `sdl_polri_rank_master`; `validRank()` memvalidasi input terhadapnya.

### 5.6 `/api/v1/subbagbinfung/registry` — 5 · guard **O** · engine B

| # | Method | Path |
|---|---|---|
| 38 | GET | `/` |
| 39 | POST | `/` |
| 40 | GET | `/{id}` |
| 41 | PATCH | `/{id}` |
| 42 | DELETE | `/{id}` |

### 5.7 `/api/v1/urmin/registry` — 9 · guard **O** · engine B

Registry surat **keluar** (`sdl_outgoing_workflows`, `sdl_outgoing_events`).

| # | Method | Path | Catatan |
|---|---|---|---|
| 43 | GET | `/` | |
| 44 | POST | `/` | |
| 45 | GET | `/{id}` | |
| 46 | PATCH | `/{id}` | |
| 47 | DELETE | `/{id}` | |
| 48 | GET | `/{id}/workflow` | |
| 49 | POST | `/{id}/submit` | |
| 50 | POST | `/{id}/approve` | `outgoingDecision(true)` |
| 51 | POST | `/{id}/reject` | `outgoingDecision(false)` |

### 5.7.1 `/api/v1/urmin/kode-arsip` — 1 · guard **O**

| # | Method | Path | Catatan |
|---|---|---|---|
| 147 | GET | `/` | `?q=` nama atau kode · `?prefix=` keluarga |

#### R5G13 — nomor surat keluar dirakit sistem (migrasi 039, 2026-11-03)

Pada **endpoint 44** (`POST /urmin/registry` dengan `kind=surat_keluar`),
`fields.nomorSurat` **tidak lagi diisi pemanggil**. Backend merakitnya dan
menimpa apa pun yang dikirim:

```
B/ND-157/X/HUM.1.2./2026/Bagrenmin
│ │   │   │     │     │      └─ fields.unitNomor
│ │   │   │     │     └──────── tahun, jam sistem
│ │   │   │     └────────────── fields.kodeArsip
│ │   │   └──────────────────── bulan Romawi, jam sistem
│ │   └──────────────────────── sdl_surat_nomor_urut, satu deret per tahun
│ └──────────────────────────── fields.jenisSurat
└────────────────────────────── fields.sifatSurat: Biasa=B, Kilat=K
```

Empat field menjadi **wajib** untuk `kind=surat_keluar`, masing-masing dengan
kode errornya sendiri — semuanya 400:

| Kurang | Kode |
|---|---|
| `sifatSurat` bukan Biasa/Kilat | `derajat_required` |
| `jenisSurat` kosong | `jenis_surat_required` |
| `kodeArsip` kosong | `kode_arsip_required` |
| `unitNomor` di luar lima nilai sah | `unit_nomor_required` |

`unitNomor` hanya menerima `Bagrenmin` · `Urmin` · `Subbagren` · `Subbagsumda`
· `Subbagbinfung`.

Empat hal yang mudah salah diporting:

- **Pemeriksaan kelengkapan terjadi SEBELUM transaksi dibuka.** Kalau ditunda
  ke dalam transaksi, permintaan yang tidak lengkap sudah terlanjur mengambil
  nomor dari deret sebelum ditolak.
- **Perakitan terjadi DI DALAM transaksi.** Kalau penyimpanan suratnya gagal,
  nomor yang terlanjur diambil ikut dibatalkan — tanpa itu setiap kegagalan
  penyimpanan membakar satu nomor.
- **Alokasinya `INSERT ... ON CONFLICT(tahun) DO UPDATE ... RETURNING`.** Itu
  mengambil row lock sehingga atomik tanpa `SELECT ... FOR UPDATE` terpisah.
  Membacanya lalu menulisnya terpisah membuka celah dua surat bernomor sama.
- **Deret tidak dijamin rapat, dan itu disengaja.** Nomor diberikan saat draf
  dibuat, jadi draf yang batal meninggalkan lubang yang tidak diisi ulang.

> **Golden endpoint 44 tetap stabil** karena responsnya hanya `{id, workRecordId}`
> — nomor yang dirakit tidak ikut terkirim. Tapi `sdl_surat_nomor_urut` **wajib**
> ada di daftar TRUNCATE `seed-docs`, kalau tidak capture memperoleh nomor 1 dan
> compare memperoleh 2 untuk surat yang sama.

#### R5G10 — master kode arsip (migrasi 037, 2026-11-03)

Data referensi untuk segmen keempat nomor surat dinas:

```
B/ND-157/X/HUM.1.2./2026/Bagrenmin
           ^^^^^^^^
```

Arah pencariannya **nama → kode**: petugas mengetik `buku tamu`, sistem
menjawab `HUM.1.2.`. Kode tetap bisa dicari langsung bagi yang hafal, tapi itu
bonus, bukan alur utamanya.

| Param | Nilai | Gagal |
|---|---|---|
| `q` | maks 100 karakter, dicocokkan ke `name` **atau** `code` dengan ILIKE | > 100 → **400 `invalid_search`** |
| `prefix` | 2–5 huruf, dinormalkan ke huruf besar | pola lain → **400 `invalid_prefix`** |

Respons: `{ items: [{code, name, depth}], limited }`. Dibatasi **50 baris**;
`limited: true` berarti masih ada sisanya. Pencarian kosong mengembalikan 50
pertama, bukan seluruh 701 baris.

Tiga hal yang mudah salah diporting:

- **Mount tersendiri, bukan sub-path `/urmin/registry`.** Di sana ia akan
  bersaing dengan `/{id}`, dan Express mencocokkan route berurutan sehingga
  segmen statis tidak otomatis menang. Lihat §6.
- **Hanya guard operasional — tidak memanggil Engine A maupun B.** Isinya data
  referensi yang sama untuk semua unit: tidak ada kepemilikan atau klasifikasi
  yang bisa dilanggar, dan setiap akun yang boleh menyusun surat perlu
  membacanya. Ini satu-satunya endpoint operasional dengan sifat itu, dan
  karena itu disebutkan di sini.
- **`LIMIT 51`, lalu baris ke-51 dibuang.** Satu baris lebih diambil hanya
  untuk menentukan `limited`; ia tidak pernah ikut terkirim.

> **Isi tabelnya belum lengkap.** Berkas sumber terpotong di bagian depan —
> keluarga HUK hanya menyisakan tiga kode, dan `HUK.7.1.` dari contoh permintaan
> asli tidak ada. Rinciannya di `PENOMORAN-SURAT-KELUAR.md`.

### 5.7.2 `/api/v1/urmin/jenis-surat` — 1 · guard **O**

| # | Method | Path | Catatan |
|---|---|---|---|
| 148 | GET | `/` | seluruh daftar, tanpa pencarian dan tanpa batas |

### 5.7.3 `/api/v1/admin/master/{set}` — 4 · guard **R** (Superadmin)

> **R5H56 (2026-12-17):** lima set Sumda baru, `invalid_name` juga untuk karakter kendali/format tak terlihat di SEMUA set, audit `master_data.*`, `__proto__`/`constructor` → 404 — lihat § R5H56.
> **R5H57 (2026-12-18):** enam set Sumda tahap 2, ganti nama berantai ke data (`diperbarui`, batas 10.000), Jenis Kendaraan HURUF BESAR, hapus mengunci pilihan dulu — lihat § R5H57.

| # | Method | Path |
|---|---|---|
| 149 | GET | `/master/{set}` |
| 150 | POST | `/master/{set}` |
| 151 | PATCH | `/master/{set}/{code}` |
| 152 | DELETE | `/master/{set}/{code}` |

#### R5G12 — master data persuratan (migrasi 038, 2026-11-03)

`{set}` hanya menerima **tiga** nilai (`disposisi` sejak R5H2); selain itu → **404 `not_found`**:

| `set` | Tabel | Pola kode |
|---|---|---|
| `jenis-surat` | `sdl_surat_jenis` | `^[A-Z0-9][A-Z0-9/-]{0,11}$` |
| `kode-arsip` | `sdl_surat_kode_arsip` | `^[A-Z]{2,5}(\.[0-9]+)+\.$` |
| `disposisi` | `sdl_disposisi_opsi` | `^[A-Z][A-Z0-9_]{1,23}$` (nama maks 120) |

Payload POST dan PATCH seragam `{code, name}` untuk ketiga himpunan, dengan
`DisallowUnknownFields`. Kode dinormalkan ke huruf besar dan nama dirapatkan
spasinya sebelum diperiksa.

| Kode error | Status | Sebab |
|---|---|---|
| `invalid_code` | 400 | kode tidak sesuai pola himpunannya |
| `invalid_name` | 400 | nama < 2 karakter atau melewati batas |
| `code_immutable` | 400 | `code` di body berbeda dari `code` di path |
| `duplicate` | 409 | kode sudah ada, atau nama bentrok (jenis surat unik per nama) |
| `code_in_use` | 409 | masih dipakai surat yang tercatat; untuk `disposisi`: disebut di `sheet->'dispositions'` arahan **terkirim** (draf tidak menahan penghapusan) |

Lima hal yang mudah salah diporting:

- **Derajat dan klasifikasi SENGAJA bukan bagian dari `{set}`.** Derajat terikat
  CHECK constraint di `sdl_urmin_incoming` (migrasi 034), sehingga "bisa
  dikelola" hanya akan jadi ilusi — menambah nilai ketiga tetap menuntut
  migrasi. Klasifikasi dibaca `permit()` untuk menentukan siapa boleh membuka
  dokumen; menjadikannya data yang dapat disunting berarti satu operasi di sini
  menggeser hak akses di empat unit sekaligus.
- **Kode tidak dapat diubah lewat PATCH.** Ia kunci primer dan sudah tercetak
  di nomor surat yang terlanjur terbit. Hanya nama yang boleh berganti.
- **`prefix` dan `depth` kode arsip diturunkan dari kodenya**, bukan diminta ke
  pemanggil — keduanya selalu bisa dihitung, dan memintanya hanya membuka
  peluang mereka tidak cocok dengan kodenya.
- **Tidak ada foreign key dari surat ke master ini.** Kodenya tersimpan sebagai
  teks di JSONB, jadi penghapusan tidak merusak surat yang sudah ada — tapi
  membuat kodenya yatim. Karena itu dihalangi `code_in_use` selama terpakai.
- **Guard Superadmin, bukan operasional.** Ini konfigurasi, bukan pekerjaan
  unit. Endpoint 148 yang membaca daftar jenis surat untuk formulir justru
  sebaliknya: guard operasional, sama alasannya dengan kode arsip (147).

#### R5G7 — `source` pada endpoint 43 (2026-11-03)

Arsip Urmin terbagi dua kategori, dan pembedanya `fields->>'sumber'` — kunci
yang **hanya** ditulis endpoint 143 saat mengarsipkan disposisi.

| `source` | Hasil |
|---|---|
| absen / `''` | semua, perilaku sebelum R5G7 |
| `manual` | `fields->>'sumber'` bukan `'disposisi'` — **termasuk yang tidak punya kunci itu sama sekali** |
| `disposisi` | lahir dari pengarsipan disposisi |

Nilai lain → **400 `invalid_source`**.

Tiga hal yang mudah salah diporting:

- **Tidak ada backfill, dan tidak perlu.** Entri arsip yang dibuat sebelum R5G7
  tidak punya kunci `sumber`; `IS DISTINCT FROM` memperlakukan NULL itu sebagai
  manual, yang memang benar — semuanya dulu diinput tangan.
- **Disaring di SQL, bukan sesudahnya.** Endpoint ini memotong di 100 baris
  SETELAH penyaringan izin per baris (pola B5). Menyaring kategori di luar SQL
  berarti arsip manual bisa terdorong keluar jendela begitu entri disposisi
  menumpuk. Dengan filter di SQL, tiap kategori punya 100 barisnya sendiri.
- **Param ini berlaku untuk ketiga `kind`**, bukan hanya `arsip` — tapi hanya
  di `arsip` ia bermakna, karena `surat_keluar` dan `agenda` tidak pernah punya
  kunci `sumber` sehingga keduanya selalu terhitung `manual`.

### 5.8 `/api/v1/subbagren/usulan` — 10 · guard **O** · engine A

| # | Method | Path | Permission |
|---|---|---|---|
| 52 | GET | `/capabilities` | — (probe izin) |
| 53 | GET | `/` | `subbagren.usulan.read` |
| 54 | POST | `/` | `subbagren.usulan.create` |
| 55 | GET | `/{id}` | `subbagren.usulan.read` |
| 56 | PATCH | `/{id}` | `subbagren.usulan.update` |
| 57 | POST | `/{id}/submit` | `subbagren.usulan.submit` |
| 58 | POST | `/{id}/review` | `subbagren.usulan.review` |
| 59 | PATCH | `/{id}/revision` | `subbagren.usulan.update` |
| 60 | POST | `/{id}/resubmit` | `subbagren.usulan.submit` |
| 61 | GET | `/consolidation` | `subbagren.usulan.consolidate` |

### 5.9 `/api/v1/subbagren/budget` — 11 · guard **O** · engine A

Endpoint file menyimpan bukti **terenkripsi AES-256-GCM** di kolom `body`
(`subbagren/evidence_crypto.go`): prefix envelope ASCII `"SDL1"` + nonce 96-bit acak
+ ciphertext/tag, dengan envelope `"SDL1"` dipakai sebagai **AAD**. Kunci 32 byte
dari `SDL_EVIDENCE_KEY`; kunci invalid → **fail-closed**, tidak ada fallback plaintext.

Review bukti memakai **optimistic locking**: body menyertakan `version`, dan
ketidakcocokan menghasilkan `409 version_or_status_conflict` (`evidence.go:328`).

| # | Method | Path | Permission |
|---|---|---|---|
| 62 | GET | `/` | `subbagren.anggaran.read` |
| 63 | GET | `/capabilities` | — |
| 64 | POST | `/pagu` | `subbagren.anggaran.pagu.register` |
| 65 | POST | `/pagu/{id}/review` | `subbagren.anggaran.pagu.verify` |
| 66 | POST | `/realisasi` | `subbagren.anggaran.realisasi.record` |
| 67 | POST | `/realisasi/{id}/review` | `subbagren.anggaran.realisasi.verify` |
| 68 | GET | `/realisasi/{id}/evidence` | `subbagren.anggaran.bukti.read` |
| 69 | POST | `/realisasi/{id}/evidence` | `subbagren.anggaran.bukti.upload` (maks 5 MiB) |
| 70 | GET | `/realisasi/{id}/evidence/{proofId}/download` | `subbagren.anggaran.bukti.read` |
| 71 | POST | `/realisasi/{id}/evidence/{proofId}/review` | `subbagren.anggaran.bukti.verify` |
| 72 | GET | `/reconciliation` | `subbagren.anggaran.reconcile` |

### 5.10 `/api/v1/portal/posts` — 3 · guard **ad-hoc**

Guard unik: coba `AuthorizeOperational`; kalau gagal **dan** method GET,
coba `AuthorizeRoleEditor` (Superadmin boleh baca publikasi terbit saja).

| # | Method | Path |
|---|---|---|
| 73 | GET | `/` |
| 74 | POST | `/` |
| 75 | PUT | `/{id}` |

POST dan PUT memakai handler yang **sama** (`portalAPI.Save`).

### 5.11 `/api/v1/executive/v2` — 2 · guard **ad-hoc**

| # | Method | Path | Catatan |
|---|---|---|---|
| 76 | GET | `/access` | apakah pemanggil boleh melihat ringkasan |
| 77 | GET | `/overview` | query param `period`. Sejak R5H38 tanpa metrik/flag `sop_draft` (lihat § R5H38). R5H58 mengganti metrik disposisi dan arahan (lihat § R5H58) |

Satu-satunya tempat Superadmin boleh membaca data operasional (read-only).
Jalur non-Superadmin: `br_kabagrenmin` + `dashboard.cross_unit.read`.

### 5.12 `/api/v1/leadership/directives` — 21 (+3 baca, R5H58) · guard **O** · ad-hoc `isKabag()`

| # | Method | Path | Catatan |
|---|---|---|---|
| 78 | GET | `/meta` | |
| 79 | GET | `/candidates` | **LIMIT 300**, mengecualikan Superadmin & Kabagrenmin. **Tidak lagi dipakai layar sejak R5H1**; tetap ada karena kontrak beku |
| 153 | GET | `/sections` | R5H1, diperluas R5H4. Sebelas pilihan tujuan (jabatan · bagian · Paur), selalu kesebelasnya |
| 154 | GET | `/letters` | R5H1. Surat yang boleh ditautkan, **LIMIT 100** |
| 155 | GET | `/disposition-options` | R5H2. Opsi centang disposisi. **Tanpa `isKabag()`** — penerima juga butuh namanya |
| 80 | GET | `/draft` | |
| 81 | PUT | `/draft` | |
| 82 | DELETE | `/draft` | |
| 83 | GET | `/draft/attachments` | |
| 84 | POST | `/draft/attachments` | |
| 85 | DELETE | `/draft/attachments/{fileID}` | |
| 86 | GET | `/attachments/{fileID}/download` | |
| 87 | GET | `/inbox` | |
| 88 | GET | `/sent` | |
| — | GET | `/pemantauan`, `/unit`, `/disposisi-surat` | R5H58, Express saja; didaftarkan sebelum `/{id}` |
| 89 | GET | `/notifications` | |
| 90 | POST | `/` | body maks 14 000 B |
| 91 | GET | `/{id}` | |
| 92 | GET | `/{id}/attachments` | |
| 93 | POST | `/{id}/read` | `event(w, r, "read")` |
| 94 | POST | `/{id}/acknowledge` | `event(w, r, "acknowledged")` |
| 95 | POST | `/{id}/ack-seen` | |

> **Urutan route penting.** `GET /{id}/attachments` didaftarkan **sebelum** `GET /{id}`
> (`api.go:80-81`), dan `/draft`, `/inbox`, `/sent`, `/meta`, `/candidates`,
> `/sections`, `/letters`, `/disposition-options`, `/notifications` semuanya didaftarkan sebelum `/{id}`.
> Express mencocokkan route **berurutan** — kalau `/{id}` naik ke atas,
> `GET /inbox` akan tertangkap sebagai `id = "inbox"`. Pertahankan urutan
> deklarasi persis seperti di Go.

#### R5H2 — lembar disposisi (migrasi 041, 2026-11-04)

Arahan boleh membawa **satu objek `sheet` opsional** berisi isian lembar
disposisi kertas. Disimpan sebagai satu kolom JSONB (`sheet`) di
`sdl_leadership_directives` dan `sdl_leadership_directive_drafts`; `NULL` =
arahan tanpa lembar. **Diubah di Go dan Express bersamaan**
(`directives/sheet.go` ↔ `modules/directives/sheet.js`).

Bentuk, dengan **urutan kunci = urutan field struct Go**:

```
{letterFrom, letterNumber, directiveDate, letterDate, subject,
 classification, derajat, dispositions, dispositionNote, agendaNo}
```

| Kunci | Aturan (400 kalau dilanggar) |
|---|---|
| `letterFrom` / `letterNumber` / `subject` / `dispositionNote` | string, maks 200 / 100 / 250 / 1000 **rune**, dihitung atas nilai **mentah**; di-`TrimSpace` saat disimpan |
| `directiveDate` / `letterDate` | `''` atau tanggal kalender nyata `YYYY-MM-DD` (`2026-02-30` → 400); **tidak** di-trim |
| `classification` | **wajib** `biasa` \| `penting` — kunci absen menjadi `''` dan ditolak |
| `derajat` | **wajib** `biasa` \| `kilat` |
| `dispositions` | string[] 0–20, tiap kode `^[A-Z][A-Z0-9_]{1,23}$`, tanpa duplikat; absen/`null` → `[]` |
| `agendaNo` | milik server, **selalu `null`**; nilai bukan-null → 400 |

Kunci teks yang absen atau `null` menjadi `''` (zero value Go), bukan error.

| Endpoint | Bentuk | Catatan |
|---|---|---|
| 155 `GET /disposition-options` | `{items:[{code,name}]}` urut `name` | Guard **O** saja, **tanpa `isKabag()`** — penerima arahan juga butuh namanya untuk menampilkan lembar. Hanya 503 saat database gagal |
| 90 `POST /` | body: `sheet` objek \| `null` \| absen | Kunci asing **di dalam** `sheet` → 400 (`DisallowUnknownFields` berlaku bersarang). Tipe salah → 400 |
| 81 `PUT /draft` | body: idem | Hanya **bentuk** (`validSheet`); master disposisi tidak diperiksa — autosave tidak boleh gagal karena Superadmin menghapus satu opsi |
| 80 `GET /draft` | respons: `draft.sheet` **ber-`omitempty`**, kunci terakhir | BERBEDA dari `draft.incomingId` yang selalu hadir |
| 87, 88, 91 | respons: `sheet` **ber-`omitempty`**, kunci **terakhir** (sesudah `incomingId`) | Arahan tanpa lembar terserialisasi persis seperti sebelum 041 |

Gerbang saat kirim (`sheetAllowed`, di transaksi, **sesudah** gerbang surat
tertaut; ditolak → **400**, galat database → **503**):

- setiap kode `dispositions` harus ada di `sdl_disposisi_opsi`;
- dengan `incomingId`, lembar `biasa` atas surat `penting` ditolak — lembar
  tidak boleh menurunkan klasifikasi surat;
- lembar `penting`: setiap penerima wajib punya grant aktif ber-
  `classification_limit='penting'` (jalur bagian: di unit bagiannya; jalur
  `recipients` lama: unit mana pun).

> **Belum byte-identik di dua hal, keduanya bukan milik R5H2.** Encoder Go
> menulis `<`, `>`, `&`, U+2028, U+2029 sebagai escape Unicode; `writeJson`
> Express memakai `JSON.stringify` untuk **semua** endpoint, jadi isinya sama
> tapi byte-nya tidak. Dan decoder Go mencocokkan nama field **tanpa peka huruf
> besar** (`"LetterFrom"` diterima), sedangkan `parsePayload` / `sheet.js`
> mencocokkan persis (400). Keduanya teruji di `verify/r5h2-sheet-parity.js`
> sebagai deviasi yang diketahui.

#### R5H4 — jabatan, seluruh bagian, dan Paur (migrasi 043, 2026-11-04)

Keputusan pemilik sistem. **Diubah di Go dan Express bersamaan**
(`directives/sections.go` ↔ `modules/directives/sections.js`), diverifikasi
`verify/r5h4-flow.js` termasuk paritas byte. Desain lengkap:
`docs/R5H4-ARAHAN-BAGIAN-PAUR.md`.

| Jenis (`kind`) | Kunci | Penerima |
|---|---|---|
| `jabatan` | `kasubbagren` `kasubbagsumda` `kasubbagbinfung` `kasubbagurmin` | pemegang role kepala (perilaku R5H1, kunci tidak berubah) |
| `bagian` | `subbagren` `subbagsumda` `subbagbinfung` `urmin` | **seluruh** anggota unit ber-grant aktif di unit itu, tanpa Kabagrenmin/Superadmin |
| `paur` | `paur_sumda` `paur_log` `paur_ada` | anggota `sdl_user_paur` untuk Paur itu |

Perubahan kontrak:

- **153** `items[]` kini 11 dan membawa kunci **`kind`** sesudah `label`.
  Label `kasubbagurmin` berubah `Kasubbagurmin` → `Kaurmin`.
  `canReceive*` kini dihitung atas semua grant orang itu di unitnya, dengan
  syarat scope `unit`/`assigned` — sama dengan `urmin.recipientEligible`.
- **90 / 81** `sections` 1–11 / 0–11. Orang yang terjaring dua pilihan dicatat
  **sekali**, dengan `section` pilihan pertama yang menyebutnya.
- **90: klasifikasi tidak lagi menolak penerima.** Lembar `penting` tidak lagi
  menuntut grant `penting` pada setiap penerima, dan penerima yang tidak berhak
  atas surat tertaut **dilewati** saat penyerahan surat (dulu 400 untuk seluruh
  payload). Arahannya tetap sampai; naskah suratnya tidak. Pemeriksaan akses
  surat di modul Urmin tidak berubah.
- Yang tetap 400: pilihan tanpa anggota, lembar `biasa` atas surat `penting`.

#### R5H5 — No. Agenda dari surat keluar (tanpa migrasi, 2026-11-05)

Keputusan pemilik sistem: No. Agenda pada lembar arahan diisi **nomor surat
keluar lengkap** dari surat keluar **pertama** (menurut `created_at`, lalu `id`)
yang merujuk arahan itu, **sejak draf dibuat**. Diubah di Go dan Express
bersamaan; keduanya aditif.

| Field | Di mana | Nilai |
|---|---|---|
| `rujukanArahanId` | `fields` surat keluar, endpoint `/urmin/registry` (create & PATCH) | `""` atau UUID kanonik huruf kecil; selain itu `400 invalid_urminregister_record` |
| `agendaSurat` | respons endpoint 91 (`GET /{id}`) saja, **kunci terakhir** sesudah `sheet` | string, `omitempty` |

- Dihitung saat dibaca, tidak disalin ke `sheet`. `sheet.agendaNo` tetap
  selalu `null` dan tetap ditolak saat dikirim.
- Surat keluar terhapus (`deleted_at`) tidak dihitung; surat berikutnya yang
  menggantikan.
- `rujukanArahan` (label teks) tetap disimpan untuk tampilan. Surat keluar
  lama yang hanya punya label **tidak** ikut terhitung.
- ID tidak divalidasi terhadap hak akses arahan: surat keluar bisa merujuk ID
  arahan yang tidak terlihat oleh pembuatnya. Dampaknya hanya isi No. Agenda.

#### R5H1 — penunjukan lewat bagian (migrasi 040, 2026-11-04)

Kabagrenmin menunjuk **bagian**, bukan orang. Siapa orangnya ditentukan sistem
saat kirim, dari pemegang jabatan yang berlaku waktu itu. **Diubah di Go dan
Express bersamaan.**

Empat bagian, daftarnya hidup di kode (`directives/sections.go` ↔
`modules/directives/sections.js`) dan **wajib identik di kedua backend**:

| `key` | `unit` | `role_key` |
|---|---|---|
| `kasubbagren` | `subbagren` | `br_kasubbagren` |
| `kasubbagsumda` | `subbagsumda` | `br_kasubbagsumda` |
| `kasubbagbinfung` | `subbagbinfung` | `br_kasubbagbinfung` |
| `kasubbagurmin` | `urmin` | **`br_ka_urmin`** — bukan `br_kasubbagurmin`; begitulah seed menamainya |

Kenapa bukan tabel: `sdl_org_units` hanya punya empat baris dan tidak bisa
membedakan `kasubbagurmin` dari `kabagrenmin`, yang sama-sama di unit `urmin`.
Peta bagian → (unit, role) adalah keputusan struktur organisasi, jadi ia
dipaksa lewat tinjauan kode, bukan lewat Role Editor.

| Endpoint | Bentuk | Catatan |
|---|---|---|
| 153 `GET /sections` | `{items:[{key,label,unit,holders:[{id,name,canReceiveBiasa,canReceivePenting}],letterBiasa,letterPenting}]}` | **Selalu empat item**, termasuk bagian tanpa pemegang jabatan (`holders:[]`) |
| 154 `GET /letters` | `{items:[{id,agendaNo,letterNumber,sender,subject,classification,derajat,letterKind,letterDate,receivedAt,directiveCount}]}` | Syaratnya SAMA PERSIS dengan `letterLinkAllowed`, supaya layar tak pernah menawarkan pilihan yang akan ditolak 400 |
| 90 `POST /` | body: `sections` string[] 1–4 | Mengisi `sections` **dan** `recipients` sekaligus → **400** |
| 81 `PUT /draft` | body: `sections` string[] 0–4 | Draf menerima keduanya terisi; gerbangnya hanya saat kirim |
| 80 `GET /draft` | respons: `draft.sections`, **selalu hadir** | Urutan kunci: **di antara `recipients` dan `incomingId`** |
| 91 `GET /{id}` | respons: `recipients[].section` **ber-`omitempty`** | `/candidates` memakai pemeta yang sama dan tidak pernah mengisinya → responsnya byte-identik seperti sebelum R5H1 |

`letterBiasa` / `letterPenting` adalah agregat **semua-atau-tidak-sama-sekali**:
`true` hanya kalau SELURUH pemegang jabatan di bagian itu boleh menerima
distribusi surat seklasifikasi tersebut. Alasannya, penolakan di `POST /`
memang membatalkan seluruh payload saat satu penerima tidak sah.

**Efek samping yang disengaja — arahan yang menyebut surat ikut menyerahkan
suratnya.** `POST /` dengan `incomingId` **dan** `sections` terisi juga menulis
satu baris `sdl_urmin_distributions` per penerima, di transaksi yang sama,
berikut `sdl_urmin_distribution_events('sent')` dan audit
`urmin.distribution.sent` (metadata `{section, via:'arahan'}`). Tanpa baris itu
penerima tahu ada surat tapi tidak bisa membukanya — seluruh pembacaan surat
masuk disaring di level SQL lewat tabel tersebut — dan rantai disposisi ke
dalam unitnya tetap putus karena `sdl_urmin_disposition_tasks.distribution_id`
NOT NULL.

- `ON CONFLICT (incoming_id,recipient_user) WHERE status='sent' DO NOTHING`
  mengacu ke indeks unik **parsial** `sdl_urmin_delivery_one_pending_idx`;
  klausa `WHERE`-nya wajib ditulis ulang persis atau Postgres melempar error.
- Penerima yang tidak berwenang atas klasifikasi surat → **400**, dan seluruh
  arahan batal. Arahan yang sampai tanpa suratnya adalah instruksi yang tidak
  bisa dikerjakan.
- Jalur `recipients` (lama) **tidak pernah** membuat distribusi: di sana tidak
  ada unit penerima yang bisa dipertanggungjawabkan.

#### R5G2 — `incomingId` (migrasi 035, 2026-11-03)

Tautan opsional dari arahan ke surat masuk yang memicunya. **Diubah di Go dan
Express bersamaan** dan golden direkam ulang dalam satu siklus.

| Endpoint | Bentuk | Catatan |
|---|---|---|
| 90 `POST /` | body: `incomingId` UUID \| `null` \| absen | Absen dan `null` sama artinya: tidak ada surat asal |
| 81 `PUT /draft` | body: idem | Draf hanya diperiksa **bentuknya**, bukan izinnya |
| 80 `GET /draft` | respons: `draft.incomingId`, **selalu hadir**, `null` kalau kosong | Field draf lain pun selalu hadir, jadi tanpa `omitempty` |
| 87, 88, 91 | respons: `incomingId` **ber-`omitempty`** | Arahan tanpa surat asal terserialisasi persis seperti sebelum R5G2 |

> **Koreksi 2026-11-04 (ditemukan tahap 7 `verify/r5h1-flow.js`).** Express
> menempatkan `incomingId` pada **posisi kunci yang salah** di endpoint 87 dan
> 91: tepat sesudah `acknowledged`. Go menserialisasi mengikuti urutan
> deklarasi struct dan menaruhnya **sesudah** `myReadAt`, `myAcknowledgedAt`,
> dan `recipients`. Golden file yang basi sejak R5G tidak menangkapnya.
> Diperbaiki dengan memisahkan `appendIncomingId()` dari `mapSummary()` di
> `shared.js`; pemanggil wajib memanggilnya **paling akhir**. Endpoint 88
> (`/sent`) tidak pernah terpengaruh — ia tidak mengisi `my*` maupun
> `recipients`.

Dua hal yang mudah salah diporting:

- **`omitempty` berbeda antara draf dan summary.** Di `GET /draft` field-nya
  selalu muncul (bisa `null`); di 87/88/91 ia **hilang sama sekali** saat kosong.
  Ketidaksamaan ini mengikuti struct Go apa adanya.
- **Gerbang izin hanya berjalan saat kirim, bukan saat autosave.** Draf adalah
  kertas buram privat yang tidak pernah terkirim; memvalidasi izin di sana akan
  membuat autosave gagal selagi penulisnya masih memilih surat.

Surat yang boleh ditautkan: hanya yang `route_status='awaiting_kabag'`, yang
`kabag_recipient`-nya adalah aktor itu sendiri, **dan** yang distribusinya sudah
berstatus `received`. Gagal memenuhi salah satunya → **400 `invalid_request`**,
sama dengan jalur penerima tidak sah. Surat tanpa baris intake (sebelum R5F7)
sengaja **tidak** bisa ditautkan.

### 5.13 `/api/v1/urmin/surat-masuk` — 15 · guard **O** · engine A

Komposisi: `incoming.Routes` (6) + `R3BRoutes` (7) + `R5F7Routes` (2).

| # | Method | Path | Permission |
|---|---|---|---|
| 96 | GET | `/capabilities` | probe `urmin.surat_masuk.create` |
| 97 | GET | `/` | `urmin.surat_masuk.read` (difilter per dokumen) |
| 98 | POST | `/` | `urmin.surat_masuk.create` |
| 99 | GET | `/{id}` | `urmin.surat_masuk.read` |
| 100 | PATCH | `/{id}` | `urmin.surat_masuk.update` |
| 101 | POST | `/{id}/register` | `urmin.surat_masuk.update` (`mutating(…, true)`) |
| 102 | GET | `/{id}/attachments` | `urmin.surat_masuk.read` |
| 103 | POST | `/{id}/attachments` | `urmin.surat_masuk.attach`, maks 10 MiB |
| 104 | GET | `/{id}/attachments/{attachmentId}/download` | `urmin.surat_masuk.download` |
| 105 | GET | `/{id}/recipient-candidates` | `read` + `distribute` |
| 106 | GET | `/{id}/distributions` | `urmin.surat_masuk.read` |
| 107 | GET | `/{id}/disposition-tracking` | `surat_masuk.read` + `disposisi.read` |
| 108 | POST | `/{id}/distributions` | `read` + `distribute` |
| 109 | POST | `/intake` | `create` atau `update` + `attach` (R5F7) |
| 110 | GET | `/{id}/intake` | `urmin.surat_masuk.read` |

> `GET /` memuat daftar lalu **memfilter per dokumen** lewat `a.decision()` — otorisasi
> baris demi baris, bukan satu query. Lambat tapi disengaja. Jangan "optimasi" jadi
> filter SQL saat migrasi; itu mengubah semantik klasifikasi/scope.
>
> `POST /intake` adalah endpoint gabungan terbesar: membuat **atau** mengubah dokumen,
> melampirkan file, mendaftarkan, **dan** mendistribusikan dalam satu transaksi
> (`r5f7.go:164-430`). Ia menulis ke `sdl_urmin_intake_mail_outbox`. Porting paling akhir
> di domain Urmin.

#### R5G1 — `derajat` dan `docKind` (migrasi 034, 2026-11-02)

Dua field aditif. **Keduanya diubah di Go dan Express bersamaan** dan golden
file direkam ulang dalam satu siklus — bukan perubahan sepihak di Express.

| Field | Di mana | Nilai | Catatan |
|---|---|---|---|
| `derajat` | body & respons endpoint 97–101, 109–110 | `biasa` \| `kilat` | Posisi **persis setelah `classification`** dalam urutan field. Go menserialisasi sesuai urutan deklarasi struct, jadi posisi ini bagian dari kontrak |
| `docKind` | respons endpoint 102; field form endpoint 103; nama field multipart endpoint 109 | `surat` \| `lampiran` | Memisahkan naskah surat dari berkas pendukung |

Tiga perilaku yang mudah salah diporting:

- **`derajat` kosong diterima, bukan 400.** Pemanggil yang belum mengenal field
  ini harus tetap jalan, jadi `""` dinormalkan jadi `biasa` sebelum menyentuh
  SQL — string kosong melanggar CHECK constraint di 034.
- **`docKind` di endpoint 103 bersifat opsional**, dan nilai di luar dua itu
  ditolak `400 invalid_doc_kind` — tidak didiamkan jadi `lampiran`.
- **Endpoint 109 memakai dua field multipart**: `surat` (paling banyak satu) dan
  `files` (lampiran). Batas 10 berkas dihitung **gabungan**, bukan per field,
  karena `MaxBytesReader` menimbang seluruh body.

`derajat` **tidak ikut keputusan otorisasi mana pun.** `classification` mengatur
siapa boleh melihat; `derajat` hanya mengatur seberapa cepat ditangani.
Memasukkannya ke Engine A akan mengubah arti `classification_limit` pada grant
yang sudah ada.

#### R5G2 — dua nilai `workflowStatus` baru (migrasi 035, 2026-11-03)

`workflowStatus` **bukan kolom**; ia diturunkan saat dibaca dari `route_status`
ditambah keadaan distribusi, tugas, dan — sejak R5G2 — arahan yang tertaut.
Kolom `route_status` sendiri tidak pernah berubah setelah intake.

> **Diperbarui R5G8 (2026-11-03).** Kriteria arsip disposisi **tidak lagi umur
> surat, melainkan status**. Lihat blok R5G8 di §5.15. Rentang ±30 hari tetap
> ada pada endpoint 116 tapi perannya berubah: menjaga daftar aktif tidak
> membengkak, bukan menentukan keanggotaan arsip.

Saat `route_status='awaiting_kabag'`, presedensinya **paling maju lebih dulu**:

| Urutan | Nilai | Syarat |
|---|---|---|
| 1 | `directive_issued` | ada arahan dengan `incoming_id` = surat ini |
| 2 | `in_progress` / `awaiting_review` / `dispatched` | Kabagrenmin sudah meneruskan (jalur distribusi lama) |
| 3 | `read_kabag` | distribusi ke Kabagrenmin sudah `received` |
| 4 | `awaiting_kabag` | belum satu pun di atas |

`directive_issued` **mengalahkan** `dispatched`: begitu pimpinan menjawab
suratnya, apakah ia juga diteruskan bukan lagi yang dilaporkan field ini.

#### R5G5 — `workflowSince` pada endpoint 97 (2026-11-03)

Field aditif di sebelah `workflowStatuses`, **bukan di dalamnya**: peta
`{incomingId: submitted_at}` dari `sdl_urmin_incoming_intake`.

```json
{
  "items": [...],
  "limited": false,
  "workflowStatuses": { "<id>": "awaiting_kabag" },
  "workflowSince":    { "<id>": "2026-11-01T02:15:30Z" }
}
```

Tiga hal yang mudah salah diporting:

- **Peta terpisah, bukan nilai gabungan.** Mengubah `workflowStatuses[id]` dari
  string menjadi objek akan mematahkan setiap pemanggil lama; peta kedua tidak.
- **Hanya memuat surat yang punya baris intake.** Surat warisan R3B tidak punya
  `submitted_at`, jadi id-nya tidak muncul sama sekali — bukan muncul bernilai
  null. Pemanggil harus menyiapkan diri atas id yang tidak ada.
- **Selalu `{}` saat kosong, tidak pernah `null`.** Di Go map-nya diinisialisasi
  non-nil; di Express ia objek literal.

Gunanya: tanpa angka ini `awaiting_kabag` tidak bisa dibedakan antara surat yang
diajukan tadi pagi dan yang menggantung dua minggu. Itulah yang dibutuhkan
Staf Urmin untuk tahu kapan perlu mengingatkan Kabagrenmin.

#### R5G8 — arsip otomatis saat telaah disetujui (2026-11-03)

Menggantikan kriteria R5G3. Disposisi masuk arsip karena **pekerjaannya selesai
dan disahkan**, bukan karena suratnya sudah tua.

**Endpoint 116 — arti `window` berubah:**

| Nilai | Sebelum (R5G3) | Sejak R5G8 |
|---|---|---|
| `active` | surat dalam ±30 hari | surat dalam ±30 hari **DAN** `rev.decision<>'approved'` |
| `archive` | surat di luar ±30 hari | `rev.decision='approved'`, **tanpa memandang tanggal** |
| `all` | semua | semua (tidak berubah) |

> **R5H5 — bukti tindak lanjut di arsip (endpoint 145 & 146, GET saja).**
> Selain pihak tugas, pembaca **entri arsip disposisi** di register Urmin kini
> boleh mendaftar dan mengunduh bukti tindak lanjut: syaratnya tugas sudah
> `approved` dan aktor lolos Engine B (`read`) atas berkas kerja entri arsip
> yang `fields.dispositionId`-nya menunjuk tugas itu. Unggah (144) tetap hanya
> pelaksana. Penolakan tetap `404 not_found`. Go: `urmin.archiveReader` lewat
> `unitwork.PermitRead`; Express: `archiveReader` lewat `permit()`.

> **R5H5 (2026-11-05), keputusan pemilik sistem:** rentang `active` menjadi
> **±15 hari** (`CURRENT_DATE - 15 AND CURRENT_DATE + 15`), diubah di Go
> (`r3c.go`) dan Express bersamaan. Hanya batas daftar aktif; keanggotaan
> `archive` tetap ditentukan status, bukan tanggal. Angka ±30 di bagian lain
> dokumen ini adalah catatan historis.

Keduanya tetap saling melengkapi di arti yang penting: yang sudah disahkan
selalu terjangkau lewat `archive` berapa pun umurnya, yang belum selalu
terjangkau lewat `active` selama suratnya masih baru, dan `all` menampilkan
semuanya.

**Endpoint 120 (`review`) kini menulis entri arsip** ketika `decision='approved'`,
di **transaksi yang sama** dengan telaahnya. `revision_requested` tidak.

**Endpoint 143 berganti syarat:** dulu menolak `409 still_active` kalau surat
masih dalam rentang; kini menolak **`409 not_approved`** kalau telaahnya belum
disetujui. Perannya turun menjadi cadangan — untuk tugas yang terlanjur selesai
sebelum R5G8 dan karenanya tidak punya entri arsip.

Tiga hal yang mudah salah diporting:

- **Pengarsipan otomatis di endpoint 120 SENGAJA tidak digerbangi
  `archiveRegisterAllowed`**, berbeda dari endpoint 143. Penerbit yang menelaah
  hampir selalu berada di `subbagren`/`subbagsumda`/`subbagbinfung` dan tidak
  punya grant di unit `urmin`; menggerbanginya akan membuat jalur otomatis ini
  **tidak pernah berjalan** untuk kasus paling lazim — bentuk kegagalan B9 lagi.
  Di sini entri arsip adalah **akibat** dari aksi yang sudah berwenang, bukan
  aksi tersendiri, persis seperti antrean email di baris sebelumnya yang juga
  tidak digerbangi. Siapa yang boleh **membaca** entri itu tetap ditentukan
  Engine B seperti biasa.
- **Keberadaan `ref_code` diperiksa LEBIH DULU, bukan diserahkan ke
  `ON CONFLICT`.** Baris register selalu berpasangan dengan satu berkas kerja;
  menyisipkan berkas kerjanya dulu lalu membiarkan register-nya bentrok akan
  meninggalkan **berkas kerja yatim** pada transaksi telaah yang tetap di-commit.
- **Menelaah dua kali mustahil**, jadi tidak ada balapan: `INSERT ... ON CONFLICT
  (disposition_id) DO NOTHING` plus pemeriksaan `RowsAffected` memastikan satu
  tugas hanya pernah disetujui sekali.

#### R5G6 — lampiran hasil tindak lanjut (migrasi 036, 2026-11-03)

Tiga endpoint baru pada mount disposisi, dan **gerbangnya tidak sama**:

| # | Aksi | Siapa | Gagal |
|---|---|---|---|
| 144 | unggah | pihak tugas **dan** pelaksananya, selama tugas belum `completed` | bukan pihak → 404 · pihak tapi bukan pelaksana → **403** · sudah selesai → **409 `already_completed`** |
| 145 | daftar | seluruh pihak tugas | bukan pihak → 404 |
| 146 | unduh | seluruh pihak tugas | bukan pihak → 404 · berkas bukan milik tugas itu → 404 |

Pembedaan itu yang menjadikannya bukti. Kalau penerbit boleh mengunggah, berkas
di sini berhenti berarti "ini yang dikerjakan pelaksana"; kalau pelaksana masih
boleh mengunggah sesudah selesai, telaah penerbit berjalan atas kumpulan berkas
yang masih bisa berubah di belakangnya.

Empat hal yang mudah salah diporting:

- **403 pada endpoint 144, bukan 404.** Penerbit adalah pihak tugas, jadi
  keberadaan tugasnya memang sudah boleh ia ketahui — yang ditolak hanyalah
  perbuatannya. Dua endpoint lainnya tetap 404 untuk bukan-pihak.
- **Status dinilai ULANG di dalam transaksi, dengan `FOR UPDATE`.** Tugas bisa
  diselesaikan selama berkasnya dibaca dari jaringan; tanpa penguncian itu,
  bukti bisa menyelinap sesudah telaah dimulai.
- **Batas 10 berkas per tugas**, dihitung di dalam transaksi yang sama →
  409 `attachment_limit`.
- **`Content-Type` balasan 146 SELALU `application/octet-stream`**, apa pun
  `mime_type` yang tersimpan, berikut `Content-Security-Policy: sandbox` dan
  `X-Content-Type-Options: nosniff`. Berkas ini tidak pernah dirender peramban.
  SHA-256 diperiksa ulang sebelum satu byte pun dikirim; tidak cocok →
  503 `attachment_integrity_failure`.

Batas ukuran, daftar MIME, dan kode errornya sengaja **sama persis** dengan
lampiran surat masuk (102–104): PDF/PNG/JPEG, maksimal 10 MiB,
`invalid_attachment` · `file_required` · `file_too_large` · `invalid_file_type`
· `invalid_reason`.

> **Urutan route di Express.** `/{taskId}/attachments` harus dideklarasikan
> sebelum `/{taskId}/attachments/{fileId}/download`, dan keduanya setelah
> `/leadership`. Lihat §6.

> **Belum ada endpoint "kirim pengingat", dan itu disengaja.** Kedua tabel
> outbox yang ada tidak bisa membawanya: `sdl_urmin_email_outbox` terikat ke
> tugas disposisi dengan `event_key` ber-CHECK tertutup, dan
> `sdl_urmin_intake_mail_outbox` ber-`UNIQUE(distribution_id,recipient_user)`
> yang kuotanya sudah terpakai oleh pemberitahuan intake. Pengingat lewat email
> karena itu menuntut migrasi tersendiri.

### 5.13.1 Catatan daftar vs detail

> **Daftar (97) dan detail (110) sengaja tidak sama dalamnya.** Keduanya
> mengenali `directive_issued` dan `read_kabag`, tetapi hanya 110 yang
> menghitung rantai tugas `in_progress`/`awaiting_review` — 97 berhenti di
> `dispatched`. Asimetri ini sudah ada sebelum R5G2 dan dipertahankan apa adanya;
> menyamakannya akan mengubah baris yang tidak diniatkan tersentuh.

### 5.14 `/api/v1/urmin/distribution-inbox` — 5 · guard **O**

Komposisi: `R3BInboxRoutes` (3) + `R3CInboxRoutes` (2).

| # | Method | Path |
|---|---|---|
| 111 | GET | `/` |
| 112 | POST | `/{distributionId}/receive` |
| 113 | GET | `/{distributionId}/events` |
| 114 | GET | `/{distributionId}/disposition-candidates` |
| 115 | POST | `/{distributionId}/dispositions` |

### 5.15 `/api/v1/urmin/dispositions` — 15 · guard **O**

Komposisi: `R3CTaskRoutes` (11) + `R3D3Routes` (4).

| # | Method | Path | Permission |
|---|---|---|---|
| 116 | GET | `/` | `urmin.disposisi.read` |
| 143 | POST | `/{taskId}/archive` | `urmin.surat_masuk.read` atas suratnya **+** wewenang buat register Urmin |
| 144 | POST | `/{taskId}/attachments` | pihak tugas **dan** pelaksananya |
| 145 | GET | `/{taskId}/attachments` | pihak tugas |
| 146 | GET | `/{taskId}/attachments/{fileId}/download` | pihak tugas |
| 117 | GET | `/{taskId}/history` | |
| 118 | POST | `/{taskId}/accept` | `urmin.disposisi.execute` |
| 119 | POST | `/{taskId}/complete` | `urmin.disposisi.execute` |
| 120 | POST | `/{taskId}/review` | `urmin.disposisi.review` |
| 121 | GET | `/{taskId}/forward-candidates` | `urmin.disposisi.forward` |
| 122 | POST | `/{taskId}/forward` | `urmin.disposisi.forward` |
| 123 | GET | `/leadership` | `urmin.disposisi.final.monitor` |
| 124 | GET | `/{taskId}/final-status` | `urmin.disposisi.final.monitor` |
| 125 | POST | `/{taskId}/submit-final` | `disposisi.review` + `final.submit` |
| 126 | POST | `/{taskId}/decide-final` | `urmin.disposisi.final.approve` |

> **Jebakan urutan route:** `GET /leadership` didaftarkan di `R3D3Routes`, yang dipanggil
> **setelah** `R3CTaskRoutes` mendaftarkan `/{taskId}/...`. Di chi ini aman karena chi
> memakai radix tree yang memprioritaskan segmen statis. **Di Express tidak** — Express
> mencocokkan berurutan, jadi `/leadership` harus dipindah ke **atas** `/{taskId}/...`,
> kalau tidak ia tidak akan pernah tereksekusi untuk path `/leadership/...`.
>
> Ini perbedaan router paling berbahaya dalam migrasi ini. Sapu **seluruh** route
> dan pastikan segmen statis selalu dideklarasikan sebelum parameter yang setara.
> Lihat §6.

`taskChainValid()` memvalidasi rantai disposisi berjenjang (`sdl_urmin_disposition_tasks`
dengan parent), dan `leadershipAllowed()` punya validasi UUID + whitelist permission sendiri.

#### R5G3 — rentang tanggal, dan arsip disposisi (2026-11-03)

**Diubah di Go dan Express bersamaan**, golden direkam ulang dalam satu siklus.

**Endpoint 116 menerima tiga query param baru**, dan **perilaku bawaannya berubah**:

| Param | Nilai | Arti |
|---|---|---|
| `window` | `active` (bawaan) · `archive` · `all` | `active` = `letter_date` dalam ±30 hari; `archive` komplemen persisnya; `all` perilaku sebelum R5G3 |
| `from` + `to` | `YYYY-MM-DD` | Rentang eksplisit atas `letter_date`; **menimpa `window`** |

Empat hal yang mudah salah diporting:

- **Tanpa param apa pun, 116 TIDAK lagi mengembalikan semua.** Bawaannya kini
  `window=active`. `window=all` memulihkan perilaku lama; tidak ada baris yang
  menjadi tak terjangkau, ia hanya berpindah tampilan.
- **`from` dan `to` wajib berpasangan.** Salah satu saja → `400 invalid_input`.
  Rentang setengah terbuka terbaca sebagai "sejak tanggal ini seterusnya" oleh
  pemanggil, padahal diam-diam tetap kena batas ±30 hari.
- **Nilai `window` di luar ketiganya → `400 invalid_input`**, bukan didiamkan
  jatuh ke `active`.
- **Klausa pihak WAJIB dalam kurung.** `WHERE (t.issued_by=$1 OR t.assigned_to=$1)`
  — tanpa kurungnya `AND` yang disusulkan mengikat ke `t.assigned_to=$1` saja,
  dan setiap tugas yang pemanggilnya hanya menerbitkan lolos dari saringan tanggal.

**Endpoint 143 `POST /{taskId}/archive`** membuat entri di register Arsip Urmin:

- Tunduk pada **dua** gerbang: Engine A `urmin.surat_masuk.read` atas surat di
  balik disposisinya (gagal → **404**, bentuk yang sama dengan endpoint 99),
  **dan** wewenang membuat register Urmin — pemeriksaan yang sama dengan
  `unitwork.permit()` di endpoint 44 (gagal → **403**).

> **Gerbang pertama sengaja BUKAN `taskParty()`.** Mengarsipkan adalah urusan
> rumah tangga Urmin atas daur hidup surat, sedangkan pihak disposisi hampir
> selalu berada di `subbagren`/`subbagsumda`/`subbagbinfung` — dan tidak satu
> pun dari ketiganya punya grant di unit `urmin`. Memasangkan `taskParty`
> dengan pemeriksaan register akan menghasilkan endpoint yang **tidak
> terjangkau akun nyata mana pun**: 403 bagi para pihak, 404 bagi staf Urmin
> yang justru memiliki arsipnya. Itu persis bentuk kegagalan B9. Akun yang
> benar-benar bisa memakainya: `ka-urmin` dan `kabagrenmin` (scope unit),
> serta `op-urmin`/`staf-urmin` untuk surat buatan sendiri.
- Menulis **dua baris**, sama seperti endpoint 44: satu `sdl_unit_work_records`
  lalu satu `sdl_urmin_registry` yang menunjuknya (`work_record_id` NOT NULL UNIQUE).
- `ref_code` deterministik: `ARS-DISP-<nomor surat>-<8 digit id tugas>`, huruf
  besar, maksimal 64 karakter. Karena deterministik, `UNIQUE(kind, lower(ref_code))`
  menjadi penjaga idempotensi: percobaan kedua → **409 `already_archived`**.
- Surat yang masih di dalam rentang aktif → **409 `still_active`**. Rentangnya
  ditegakkan di server, bukan hanya di UI.
- **Tidak menghapus atau memindahkan apa pun.** Baris disposisinya tetap di
  tempatnya dan tetap terjangkau lewat `?window=archive`.

> **Paginasi tidak ada di API ini, dan itu disengaja.** Pilihan 5/10/50/100 per
> halaman dikerjakan frontend atas data yang sudah lolos otorisasi. Endpoint 116
> menyaring izin **sesudah** `LIMIT 200` (lihat B5), jadi `?page`/`?size` di
> server akan menghasilkan halaman yang jumlah barisnya tidak tetap.

### 5.16 `/api/v1/admin` — 16 · guard **R** (Superadmin)

**roles** (`internal/roles/service.go`):

| # | Method | Path |
|---|---|---|
| 127 | GET | `/permissions` |
| 128 | GET | `/roles` |
| 129 | POST | `/roles` |
| 130 | PUT | `/roles/{roleKey}` |

**roadmap** (`internal/roadmap/api.go`):

| # | Method | Path |
|---|---|---|
| 131 | GET | `/project-roadmap` |
| 132 | PATCH | `/project-roadmap/{id}` |

**delegasi — fail-closed, `HandleFunc` jadi berlaku untuk SEMUA method:**

| # | Method | Path | Perilaku |
|---|---|---|---|
| 133 | * | `/delegations` | selalu `403 {"error":"access_denied"}` |
| 134 | * | `/delegations/*` | selalu `403` |
| 135 | * | `/delegation-candidates` | selalu `403` |

**users** (`internal/users/service.go`), dibungkus group yang meneruskan actor:

| # | Method | Path |
|---|---|---|
| 136 | GET | `/users` |
| 137 | POST | `/users` |
| 138 | PATCH | `/users/{userID}` |
| 139 | PUT | `/users/{userID}/access` |
| 140 | GET | `/units` |
| 141 | GET | `/audit` |
| 142 | PATCH | `/users/{userID}/otp` |

**Paur** (`internal/users/paur.go` ↔ `modules/users/paur.js`), R5H4, guard dan
pembawa actor yang sama dengan `/users`:

| # | Method | Path | Catatan |
|---|---|---|---|
| 156 | GET | `/paur` | `{items:[{key,label,unit}], members:[{userId,paurKey,isHead}]}` |
| 157 | PUT | `/users/{userID}/paur` | body `{paurKey: string\|null, isHead: bool, reason}` → `{isHead,paurKey}` |

157: field asing/tipe salah → 400 `invalid_request`; alasan < 8, pola kunci
salah, atau `isHead` tanpa Paur → 400 `invalid_input`; Paur tak dikenal atau
pengguna bukan anggota unit Paur itu → 400 `paur_unit_mismatch`; diri sendiri
→ 403 `self_change_denied`; Superadmin → 403 `protected_user`; tidak ada → 404
`user_missing`. Audit `identity.user_paur_updated`. Keanggotaan Paur **tidak
memberi akses apa pun** dan tidak mencabut sesi.

> `PATCH /users/{userID}/otp` **tidak bisa** mematikan OTP untuk Superadmin —
> `mustUseOTP()` mengabaikan nilai database untuk Superadmin (§2.5).

---

## 6. Perbedaan router chi → Express (wajib dibaca sebelum coding)

| Aspek | chi (Go) | Express | Tindakan |
|---|---|---|---|
| Pencocokan route | radix tree, segmen statis menang atas parameter **apa pun urutan deklarasinya** | berurutan, yang pertama cocok menang | **Urutkan ulang manual**: semua segmen statis sebelum `:param` yang setara |
| Parameter | `{id}` | `:id` | konversi mekanis |
| Wildcard | `/delegations/*` | `/delegations/*` atau `/delegations/:rest(*)` | verifikasi |
| Trailing slash | `Route("/x")` + `Get("/")` → redirect 301 | sama, tanpa redirect | catat deviasi (§1.4) |
| Field JSON asing | ditolak (`DisallowUnknownFields`) | diabaikan | validasi mode strict |
| Batas body | `MaxBytesReader` per handler | `express.json({limit})` global | set **per route**, bukan global |
| Panic | `middleware.Recoverer` → 500 | perlu error handler eksplisit (+ `async` handler) | pasang handler global |

Route yang **dipastikan** butuh penataan ulang urutan:

- `/api/v1/urmin/dispositions/leadership` sebelum `/{taskId}/*`
- `/api/v1/leadership/directives/{meta,candidates,draft,inbox,sent,notifications,attachments}`
  sebelum `/{id}`
- `/api/v1/subbagren/usulan/{capabilities,consolidation}` sebelum `/{id}`
- `/api/v1/subbagren/budget/{capabilities,pagu,realisasi,reconciliation}` sebelum pola `/{id}`
- `/api/v1/urmin/surat-masuk/{capabilities,intake}` sebelum `/{id}`
- `/api/v1/subbagsumda/registry/ranks` sebelum `/{id}`

---

## 7. Yang BELUM ada di dokumen ini

Jujur soal batas dokumen ini. Yang sudah diverifikasi dari source: daftar route,
guard, permission, cookie, parameter kripto, batas ukuran, kode error, env.

Yang **belum** diekstrak dan masih harus dikerjakan per-endpoint saat porting:

1. **Bentuk request/response body** untuk 124 endpoint domain (semua kecuali auth).
2. **Query parameter** (`?q=`, `?period=`, paginasi) — baru sebagian terlihat.
3. **Status code sukses** non-200 di luar `logout` (204).
4. **Header `Content-Disposition`** pada endpoint download.

**Jangan menebak keempatnya.** Ambil lewat *golden file capture*: jalankan Go backend
yang ada, panggil tiap endpoint dengan data benih yang sama, simpan respons mentahnya
sebagai fixture, lalu jadikan itu test paritas untuk Express. Itu Tahap 0 di
`MIGRATION-PLAN.md`, dan alasan utama kenapa `apps/backend/` tidak boleh dihapus
sampai migrasi selesai.

---

## R5H3 — isian tambahan Surat Keluar (2026-11-04)

Allowlist `fields` untuk `kind=surat_keluar` di `/api/v1/urmin/register`
bertambah delapan kunci, di Go (`unitwork/urmin_register.go`) dan Express
(`modules/unitwork/urmin-register.js`) bersamaan:

`rujukanSurat` · `rujukanArahan` · `jalurSurat` · `penandatangan` ·
`pemberiNomor` · `verifikator` · `tembusan` · `tipeSurat`

Aturannya sama dengan kunci lain: teks bebas ≤ 200 karakter (setelah trim),
boleh kosong, kunci di luar allowlist → 400.

### Pilihan dropdown dari master data (migrasi `042_surat_keluar_opsi.sql`)

Enam tabel baru berbentuk identik dengan `sdl_surat_jenis`
(`code` `^[A-Z][A-Z0-9_]{1,23}$`, `name` 2–120, nama unik tanpa beda huruf),
diisi data dummy dan dikelola Superadmin:

| Set Master Data | Tabel | Kunci `fields` | Pilih |
|---|---|---|---|
| `jalur-surat` | `sdl_surat_jalur` | `jalurSurat` | satu |
| `penandatangan` | `sdl_surat_penandatangan` | `penandatangan` | satu |
| `pemberi-nomor` | `sdl_surat_pemberi_nomor` | `pemberiNomor` | satu |
| `verifikator` | `sdl_surat_verifikator` | `verifikator` | banyak |
| `tembusan` | `sdl_surat_tembusan` | `tembusan` | banyak |
| `tipe-surat` | `sdl_surat_tipe` | `tipeSurat` | satu |

* Surat menyimpan **nama** pilihan (pilih-banyak: nama digabung `", "`).
  Karena itu nama pada `verifikator`/`tembusan` tidak boleh memuat koma →
  400 `invalid_name` (juga dijaga CHECK di tabel).
* `DELETE /api/v1/admin/master/{set}/{code}` → 409 `code_in_use` selama ada
  surat keluar aktif yang isiannya memuat nama kode itu saat ini.

**Endpoint baru** — `GET /api/v1/urmin/surat-opsi/` · guard `AuthorizeOperational`
saja (alasan sama dengan `/urmin/jenis-surat`) · 200, kunci berurutan:

```json
{"jalurSurat":[{"code":"…","name":"…"}],"penandatangan":[…],"pemberiNomor":[…],
 "verifikator":[…],"tembusan":[…],"tipeSurat":[…]}
```

Tiap larik diurut `name`; larik kosong `[]`, bukan `null`. Gagal DB → 503
`database_unavailable`.

`rujukanSurat` dan `rujukanArahan` **tidak** punya master data: layar mengisi
pilihannya dari `GET /urmin/surat-masuk/` dan `GET /leadership/directives/inbox`
(+ `/sent` untuk Kabagrenmin), yaitu data nyata yang sudah disaring backend.

## R5H7 — tanda tangan Kabagrenmin pada surat keluar (2026-11-10, EXPRESS SAJA)

Tambahan, **tidak punya padanan Go** dan tidak diliput golden harness. Tidak
mengubah satu pun endpoint lama. Rancangan: `docs/R5H7-TTD-KABAG-SURAT-KELUAR.md`;
uji: `verify/r5h7-flow.js`, `verify/r5h7-pdf-sign.js`. Migrasi `045_ttd_kabag.sql`.

| Method | Path | Guard | Catatan |
|---|---|---|---|
| GET | `/api/v1/urmin/ttd/me` | O + `canManageOutgoing` | `{saved:false}` atau `{saved:true,image,updatedAt}` |
| PUT | `/api/v1/urmin/ttd/me` | O + `canManageOutgoing` | `{image:"data:image/png;base64,..."}` ≤ 200 KB, didekode ulang `sharp` |
| DELETE | `/api/v1/urmin/ttd/me` | O + `canManageOutgoing` | `{saved:false}` |
| POST | `/api/v1/urmin/registry/:id/sign-approve` | O + Engine B read + `canManageOutgoing` | `{version,note?,useSaved,image?,saveAsMine?,placements:{fileId:[{page,x,y,w,h}]}}` → `{ok,status:"approved",signedFiles}` |
| GET | `/api/v1/urmin/registry/:id/signed-files` | O + Engine B read | `{items:[{id,sourceFileId,name,size,signedAt,signer,marks}]}` |
| GET | `/api/v1/urmin/registry/:id/signed-files/:fileID` | O + Engine B read | PDF, `attachment`, sha256 diverifikasi saat unduh |

Galat `sign-approve`: 400 `invalid_input` / `invalid_placements` /
`placements_mismatch` / `invalid_signature_image`; 403 `access_denied`; 409
`workflow_state_changed` / `document_integrity_changed` / `already_signed` /
`no_saved_signature` / `pdf_required_before_submit`; 422 `{error:pdf_unreadable|pdf_encrypted|page_out_of_range,file}`;
503 `signature_key_unavailable`.

`POST /:id/approve` lama tetap ada (Go masih jalur rollback); layar tidak
memakainya lagi untuk Kabagrenmin.

### Pesan Kode Register saat "Tambah" (migrasi 046, Express saja)

| Method | Path | Guard | Catatan |
|---|---|---|---|
| POST | `/api/v1/urmin/registry/nomor-urut` | O + Engine B `create` urmin | `{id,urut,tahun}`. Pesanan terbuka milik akun yang sama pada tahun yang sama DIKEMBALIKAN lagi (tidak membakar deret) |
| POST | `/api/v1/urmin/registry/?reservasi=<uuid>` | sama dengan `POST /` | Query opsional; body TIDAK berubah. Nomor surat memakai `urut` pesanan. 400 `invalid_reservation` (bukan UUID); 409 `reservation_invalid` (bukan milik aktor / terpakai / tahun lain) |

Tanpa `?reservasi` perilakunya identik dengan sebelumnya (nomor diambil saat
draf disimpan) -- yang dipakai Go bila `/urmin` di-rollback.


## R5H8 — pilihan dropdown umum sebagai master data (2026-11-11, EXPRESS SAJA)

Sepuluh pilihan dropdown yang tadinya tertulis di kode frontend kini dikelola
Superadmin. Tidak mengubah satu pun endpoint lama. Rancangan:
`docs/R5H8-MASTER-DATA-DROPDOWN.md`. Migrasi `047_opsi_dropdown.sql`.

| Metode | Path | Guard | Isi |
|---|---|---|---|
| GET | `/api/v1/urmin/opsi-dropdown/` | O | `{"arsip-jenis":[{code,name}],"arsip-status":[...],"agenda-hadir":[...]}` urut `seq` (`agenda-hadir`: migrasi 048, nama tanpa koma) |
| GET | `/api/v1/subbagsumda/opsi-dropdown/` | O | `personel-status`, `kondisi-barang` |
| GET | `/api/v1/subbagbinfung/opsi-dropdown/` | O | `sop-jenis`, `sop-status`, `pid-kategori`, `pid-tingkat-akses`, `pid-status`, `rb-status` |
| GET/POST/PATCH/DELETE | `/api/v1/admin/master/{set}` untuk 11 `set` di atas | RE | Bentuk sama dengan himpunan lama (`{code,name}`; 409 `duplicate`, `code_in_use`; 400 `code_immutable`). Daftar Superadmin diurut `seq`, bukan `code` |

`/api/v1/admin/master/*` masih dilayani Go di produksi; Go menjawab 404 untuk
sepuluh `set` baru. Di server, tambahkan `/api/v1/admin/master/*` ke
`SDL_EXPRESS_PATHS` (atau langkah 5 `/api/*`). Formulir yang tidak bisa membaca
`opsi-dropdown` memakai daftar bawaannya sendiri.

## R5H9 — Arsip "Dari Surat Keluar"; pengarsipan disposisi dihentikan (2026-11-11, EXPRESS SAJA)

Keputusan pemilik sistem 2026-11-11. Go tidak diubah (prefix `/api/v1/urmin/*`
sudah dilayani Express di server).

- `GET /api/v1/urmin/registry/?kind=arsip` — `source` menerima nilai baru
  **`surat_keluar`**: surat keluar dengan `stage='approved'` dan
  `approved_at <= now()-7 hari`. Barisnya adalah register surat keluar itu
  sendiri (`kind:"surat_keluar"`, bukan salinan), plus field tambahan
  `archivedAt` = `approved_at + 7 hari`. `source=''` (Semua Arsip) memuat
  arsip register **dan** surat keluar tersebut, diurutkan menurut
  `archivedAt`/`createdAt`. `manual` dan `disposisi` tidak berubah. Nilai lain
  tetap `400 invalid_source`. Hak baca tetap Engine B per baris.
  `?kind=surat_keluar` tidak berubah (tanpa `archivedAt`).
- Endpoint 120 (`POST /dispositions/{id}/review`, `approved`) **tidak lagi**
  membuat entri arsip. Entri `sumber:'disposisi'` yang sudah ada tidak disentuh.
- Endpoint 143 (`POST /dispositions/{id}/archive`) — setelah gerbang 404/403
  yang sama, menjawab **`409 disposition_archive_disabled`**. Tombolnya sudah
  tidak ada di UI sejak 2026-11-05.
- Konsekuensi: pembaca arsip Urmin (R5H5 `archiveReader`) hanya bisa membaca
  bukti tindak lanjut disposisi yang **sudah punya** entri arsip lama.
  `verify/r5h5-flow.js` bagian 5 cek "pembaca arsip MEMBACA daftar bukti"
  kini gagal karena hal ini. Golden 143 (`already_archived`) juga berubah.
- Uji: `verify/r5h9-flow.js`.

## R5H11 — Program Anggaran → Kegiatan → Pagu (2026-11-13, EXPRESS SAJA)

Keputusan pemilik sistem 2026-11-13. Tidak mengubah endpoint lama; pagu lama
R4A3 (`/subbagren/budget`, berbasis Usulan) tetap apa adanya. Migrasi
`049_progar_pagu.sql`; rancangan `docs/R5H11-PROGAR-PAGU.md`; uji
`verify/r5h11-flow.js`.

Hak akses: permission pada grant unit `subbagren` (scope tidak dipakai).
`R` = `subbagren.progar.read`, `M` = `subbagren.progar.manage`,
`A` = `subbagren.pagu.approve`. Semua di balik guard Operasional.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/api/v1/subbagren/progar/capabilities` | — | `{canRead,canManage,canApprove}` |
| GET | `/api/v1/subbagren/progar/?tahun=YYYY` | R | `{tahun,programs:[{id,tahun,kode,nama,keterangan,version,createdAt,kegiatan:[{id,kode,nama,keterangan,version,pagu,ditolak}]}],totals:{disetujui,draft}}`; tahun kosong = tahun berjalan; 400 `invalid_year` |
| POST | `/api/v1/subbagren/progar/program` | M | `{tahun,kode,nama,keterangan}` → 201 `{id}` |
| PUT | `/api/v1/subbagren/progar/program/:id` | M | `{kode,nama,keterangan,version}` |
| DELETE | `/api/v1/subbagren/progar/program/:id` | M | 409 `program_has_kegiatan` |
| POST | `/api/v1/subbagren/progar/program/:id/kegiatan` | M | `{kode,nama,keterangan}` → 201 `{id}` |
| PUT | `/api/v1/subbagren/progar/kegiatan/:id` | M | `{kode,nama,keterangan,version}` |
| DELETE | `/api/v1/subbagren/progar/kegiatan/:id` | M | 409 `kegiatan_has_pagu` (pagu draft/disetujui) |
| POST | `/api/v1/subbagren/progar/pagu` | M | `{kegiatanId,jumlah,dasar,keterangan}`; `jumlah` string digit rupiah ≤ 10^15; 409 `pagu_exists` |
| PUT | `/api/v1/subbagren/progar/pagu/:id` | M | `{jumlah,dasar,keterangan,version}`; hanya draft, 409 `pagu_not_draft` |
| POST | `/api/v1/subbagren/progar/pagu/:id/review` | A | `{keputusan:"disetujui"\|"ditolak",catatan,version}`; tolak wajib catatan ≥ 8; 403 `self_review_forbidden` bila peninjau = pencatat (juga CHECK di DB) |

Objek pagu: `{id,jumlah,dasar,keterangan,status,version,createdBy,createdByName,createdAt,reviewedByName,reviewedAt,reviewNote}`.
`pagu` = pagu hidup (draft/disetujui) atau `null`; `ditolak` = penolakan
terakhir bila tidak ada pagu hidup. Galat umum: 400 `invalid_body` /
`invalid_input`, 403 `access_denied`, 404 `not_found`, 409 `duplicate` /
`version_conflict`, 503 `database_unavailable`.

## R5H12 — Realisasi per kegiatan (2026-11-13, EXPRESS SAJA)

Realisasi dicatat terhadap **pagu kegiatan yang disetujui** (R5H11), bukan lagi
pagu berbasis Usulan. Endpoint R4A3 (`/subbagren/budget/*`) TIDAK diubah;
layar LRA lama hanya menyembunyikan formulir inputnya (arsip baca). Migrasi
`050_realisasi_kegiatan.sql`; rancangan `docs/R5H12-REALISASI-KEGIATAN.md`;
uji `verify/r5h12-flow.js`.

`RM` = `subbagren.realisasi.manage`, `RV` = `subbagren.realisasi.verify`,
`R` = `subbagren.progar.read`. `capabilities` kini juga mengembalikan
`canRecordRealisasi` dan `canVerifyRealisasi`.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/api/v1/subbagren/progar/realisasi?tahun=YYYY` | R | `{tahun,items:[{paguId,pagu,terverifikasi,menunggu,sisa,program,kegiatan,realisasi:[…]}],totals:{pagu,terverifikasi,menunggu,sisa}}`; hanya pagu `disetujui` |
| POST | `/api/v1/subbagren/progar/realisasi` | RM | `{paguId,tanggal,uraian,nomorBukti,jumlah}`; 400 `tahun_tidak_cocok`; 409 `pagu_not_approved` / `melebihi_sisa_pagu` |
| PUT | `/api/v1/subbagren/progar/realisasi/:id` | RM | `{tanggal,uraian,nomorBukti,jumlah,version}`; draft saja, 409 `realisasi_not_draft` |
| POST | `/api/v1/subbagren/progar/realisasi/:id/bukti` | RM | multipart `file`, PDF/JPG/PNG ≤ 5 MB, divalidasi dari isi, disimpan AES-256-GCM (`SDL_EVIDENCE_KEY`); menimpa bukti lama dan menaikkan `version` |
| GET | `/api/v1/subbagren/progar/realisasi/:id/bukti` | R | `attachment`, `application/octet-stream`, `nosniff`, sha256 diverifikasi; setiap unduhan masuk audit |
| POST | `/api/v1/subbagren/progar/realisasi/:id/review` | RV | `{keputusan:"terverifikasi"\|"ditolak",catatan,version}`; tolak wajib catatan ≥ 8; 409 `bukti_required`; 409 `melebihi_sisa_pagu` (dicek dengan kunci baris pagu); 403 `self_review_forbidden` |

Objek realisasi: `{id,tanggal,uraian,nomorBukti,jumlah,status,version,createdBy,createdByName,createdAt,reviewedByName,reviewedAt,reviewNote,bukti:{filename,mimeType,size}|null}`.

## R5H13 — Dokumen Perencanaan + Monitoring Kinerja & LKIP (2026-11-13, EXPRESS SAJA)

Migrasi `051_dokumen_kinerja.sql`; rancangan `docs/R5H13-DOKUMEN-KINERJA.md`;
uji `verify/r5h13-flow.js`. Prefix `/api/v1/subbagren/perencanaan`.
`R` = `subbagren.progar.read`, `M` = `subbagren.progar.manage`,
`S` = `subbagren.dokumen.sahkan`.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canManage,canSahkan}` |
| GET | `/dokumen?tahun=` | R | `{tahun,items:[{id,jenis,jenisLabel,judul,nomor,tanggal,status,version,penggantiDari,digantikan,program,kegiatan,berkas,…}]}` |
| POST | `/dokumen` | M | `{tahun,jenis,judul,nomor,tanggal,programId,kegiatanId,keterangan,penggantiDari}`; jenis ∈ renstra, renja, rka_kl, dipa, revisi_dipa, pok, tor_kak, rab, lainnya; 400 `invalid_link`; 409 `revisi_hanya_dari_dokumen_sah` / `revisi_sudah_ada` |
| PUT | `/dokumen/:id` | M | tanpa `tahun`/`penggantiDari`, + `version`; draft saja |
| POST | `/dokumen/:id/berkas` | M | multipart `file`, PDF ≤ 20 MB, terenkripsi; menaikkan `version` |
| GET | `/dokumen/:id/berkas` | R | unduh `attachment`, sha256 diverifikasi, diaudit |
| POST | `/dokumen/:id/review` | S | `{keputusan:"disahkan"\|"ditolak",catatan,version}`; 409 `berkas_required`; 403 `self_review_forbidden` |
| GET | `/kinerja?tahun=` | R | `{tahun,kegiatan:[{id,kode,nama,program,pagu,realisasi,indikator:[{id,nama,satuan,version,target:[4],capaian:[4×{nilai,catatan,updatedAt,updatedByName}\|null]}]}]}` |
| POST | `/kinerja/indikator` | M | `{kegiatanId,nama,satuan,target:["tw1","tw2","tw3","tw4"]}`; desimal string; 400 `target_tidak_kumulatif` / `target_tahunan_wajib` |
| PUT | `/kinerja/indikator/:id` | M | `{nama,satuan,target,version}` |
| DELETE | `/kinerja/indikator/:id` | M | 409 `indikator_has_capaian` |
| PUT | `/kinerja/indikator/:id/capaian/:tw` | M | `{nilai,catatan}`; tw 1–4; upsert |
| GET | `/kinerja/lkip.xlsx?tahun=` | R | XLSX dua sheet: Capaian Kinerja (+ pagu/realisasi/serapan), Dokumen Sah (versi terbaru) |

## R5H14 — Dasar pagu wajib DIPA sah (2026-11-13, EXPRESS SAJA)

Migrasi `052_pagu_dasar_dipa.sql` (kolom `sdl_ren_pagu.dokumen_id`, nullable,
tanpa backfill). Rancangan `docs/R5H14-PAGU-DASAR-DIPA.md`; uji
`verify/r5h11-flow.js` bagian 3a dan 5a.

- `POST /api/v1/subbagren/progar/pagu` kini `{kegiatanId,jumlah,dokumenId,keterangan}`;
  `PUT /pagu/:id` kini `{jumlah,dokumenId,keterangan,version}`. Field `dasar`
  **tidak lagi diterima** (400 `invalid_body`); server mengisinya dari dokumen
  ("DIPA <nomor>").
- `dokumenId` wajib: dokumen `dipa`/`revisi_dipa`, berstatus `disahkan`, belum
  digantikan revisi sah, dan setahun dengan program kegiatannya.
  400 `dasar_dipa_wajib` / `dasar_dipa_tidak_sah`; 409 `dasar_dipa_digantikan`.
- `POST /pagu/:id/review` dengan `disetujui` memeriksa ulang aturan yang sama
  (DIPA bisa direvisi di antara pencatatan dan persetujuan).
- Objek pagu di `GET /` bertambah `dokumen:{id,jenis,judul,nomor,digantikan}|null`.

## R5H25 — Master Data tahap pekerjaan aktif/nonaktif (2026-11-22, EXPRESS SAJA)

Migrasi `067_master_tahap.sql` (`sdl_ren_tahap_nonaktif`, `sdl_ren_tahap_master_versi`);
rancangan `docs/R5H25-MASTER-DATA-TAHAP-PEKERJAAN.md`; uji `verify/r5h25-master-tahap.js`
dan skenario keamanan `x1_r5h25_master_tahap_admin_guard`. `RE` = AuthorizeRoleEditor
(Superadmin + `identity.roles.manage` + CSRF non-GET + bukan `must_change_password`);
`R`/`M` = `subbagren.progar.read`/`.manage` di bawah guard operasional.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/api/v1/admin/master/tahap-pekerjaan` | RE | `{version,jenis:[{key,label,kelompok:"progar"\|"dalgar",tahap:[{key,label,aktif,terkunci,alasanKunci?}]}]}` |
| PUT | `/api/v1/admin/master/tahap-pekerjaan/:jenis` | RE | `{aktif:{<tahap>:bool},reason,version}` → `{version,changed}`. 400 `invalid_request` (field asing/bukan JSON), 400 `invalid_input` (jenis/tahap tidak dikenal, nilai bukan boolean, alasan < 8 / > 500 atau berisi karakter kendali/surrogate tunggal); 409 `tahap_terkunci` / `minimal_satu_tahap` / `version_conflict`. Tanpa perubahan nyata: 200 `changed:0`, versi & audit tidak berubah. Audit `master.tahap.update` |
| GET | `/api/v1/subbagren/perencanaan/tahap-katalog` | R | Endpoint R5H16; **aditif**: `nonaktif:{<jenis>:[<tahap>]}`. `jenis` tetap daftar lengkap |
| POST | `/api/v1/subbagren/perencanaan/dokumen/:id/tahap` | M | Endpoint R5H16; tahap nonaktif → 409 `tahap_nonaktif`. Jika masih ada tahap yang belum diterima Kasubbagren → 409 `tahap_belum_diterima` |

Didaftarkan **sebelum** router `/master/:set` (R5G12) di `app.js` supaya tidak tertangkap
sebagai himpunan tak dikenal. Path berada di bawah pola Caddy `/api/v1/admin/master/*`
(R5H8), jadi tidak perlu entri `SDL_EXPRESS_PATHS` baru.

**Rollback.** Bila `/api/v1/admin/master/*` kembali ke Go: guard Go tetap menjawab
401/403, Superadmin mendapat GET 404 `not_found` (himpunan `{set}` tak dikenal; PUT kemungkinan 405 dari chi), dan tab
Tahap Pekerjaan menampilkan galat muat. Baris nonaktif yang tersimpan tetap ditegakkan
Express selama `/api/v1/subbagren/*` di Express. Bila `/api/v1/subbagren/*` kembali ke Go,
seluruh PROGAR/DALGAR memang sudah tidak tersedia di Go; tabel 067 diabaikan. Skema tidak
perlu dibalik.

## R5H27 — Subbagsumda: Master Personel & Monitoring Pensiun (2026-11-23, EXPRESS SAJA)

**+R5H52:** isian opsional `statusPenugasan` (≤ 30) dan `jabatanLama` (≤ 200) di daftar/detail/POST/PATCH (PATCH: kunci absen = tetap). Lihat § R5H52.

**+R5H42:** lima isian pendidikan/percepatan opsional (PATCH: kunci absen = tetap), `totals.ukpBerkasBelumLengkap`. Lihat § R5H42.

**Berubah R5H33:** status `Aktif`\|`Tidak aktif`; `unitKerja`→`bagian`, `tmtDinas`→`tmtPangkatPertama`, `catatan` dihapus, kolom kepegawaian baru, `totals.mpp`→`totals.tidakAktif`. Lihat § R5H33.

Migrasi `068_sumda_personel_pensiun.sql` (`sdl_sumda_personel`, `sdl_sumda_pensiun_tinjau`,
permission `subbagsumda.personel.archive` dan `subbagsumda.pensiun.review`, salinan sekali dari
registry personel R5B); rancangan `docs/R5H27-SUMDA-PERSONEL-PENSIUN.md`; uji
`verify/r5h27-sumda-personel.js` dan skenario keamanan `x2_r5h27_sumda_personel_guard`.
Semua endpoint di bawah guard operasional (**O**). Hak = permission pada grant aktif unit
`subbagsumda` (scope apa pun; scope/klasifikasi tidak menyaring baris): `R`/`C`/`U`/`A` =
`subbagsumda.personel.read`/`.create`/`.update`/`.archive`, `V` = `subbagsumda.pensiun.review`.
Validasi strict: field asing → 400 `invalid_body`. Semua respons `Cache-Control: no-store`.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/api/v1/subbagsumda/personel/capabilities` | O | `{canRead,canCreate,canUpdate,canArchive,canReview}` (tanpa hak → semua `false`, tetap 200) |
| GET | `/api/v1/subbagsumda/personel` | R | `?q=&status=&unitKerja=&lengkap=belum&page=&size=` (size 5/10/50/100, bawaan 10) → `{items,total,page,size,unitKerja:[…]}`. Item: `{id,nrp,nama,jenis,pangkat,pangkatLabel,jabatan,unitKerja,tmtDinas,tanggalPensiun,status,catatan,version,salinan,perluDilengkapi,sisaHari,tahap,createdAt,updatedAt}` |
| POST | `/api/v1/subbagsumda/personel` | C | `{nrp,nama,jenis,pangkat,jabatan,unitKerja,tmtDinas,tanggalPensiun,status,catatan}` → 201 `{item}` |
| GET | `/api/v1/subbagsumda/personel/:id` | R | `{item}`; id bukan UUID/terarsip → 404 `not_found`. **+R5H28:** `item.riwayatKarier[]` (lihat § R5H28). **+R5H29:** `item.riwayatDiklat[]`, `item.kompetensi[]` (lihat § R5H29). **+R5H30:** `item.cutiTahunIni`, `item.riwayatKesejahteraan[]` (lihat § R5H30). **+R5H31:** `item.kinerja[]` (lihat § R5H31). **+R5H32:** `item.arsip[]` (lihat § R5H32) |
| PATCH | `/api/v1/subbagsumda/personel/:id` | U | Badan penuh + `version` → 200 `{item}`; 409 `version_conflict` |
| DELETE | `/api/v1/subbagsumda/personel/:id?version=` | A | Arsip (soft delete) → 204; 409 `version_conflict` |
| GET | `/api/v1/subbagsumda/pensiun/alert` | R | `?tahap=H-60\|H-30\|H-14\|H-7\|JATUH_TEMPO` → `{ringkas:{<tahap>:n},belumDitinjau,items:[{personel,sisaHari,tahap,ditinjau:{oleh,pada}\|null}]}` |
| POST | `/api/v1/subbagsumda/pensiun/alert/tinjau` | V | `{items:[{personelId,tahap,tanggalPensiun}]}` (1–200 butir, kunci persis) → `{ditinjau:n}` (idempoten). Satu butir yang tahap/tanggalnya tidak cocok dengan keadaan sekarang → 409 `alert_berubah`, tidak ada yang tersimpan |
| GET | `/api/v1/subbagsumda/dashboard` | R | **+R5H39:** `totals.kgbJatuhTempo90`, `totals.kgbTerlewat` (lihat § R5H39). **+R5H40:** `totals.slCalon` (lihat § R5H40). **+R5H34:** `totals.ukpTahunDepan`, `totals.animoTahunDepan` (lihat § R5H34). **+R5H28:** `totals.karierMenunggu` (lihat § R5H28). **+R5H29:** `totals.kompetensiKedaluwarsa60`. **+R5H30:** `totals.cutiHariIni`, `totals.layananMenunggu`. **+R5H31:** `totals.pembinaanLewatTenggat`, `totals.pemeliharaanJatuhTempo14`. **+R5H32:** `totals.arsipRetensi30`. `{totals:{personel,aktif,mpp,alert,belumDitinjau,belumLengkap,enamBulan},proyeksi:[{bulan:"YYYY-MM",jumlah}×6],alertTerdekat[≤5],terdekat[≤5],aktivitas[≤5]}` |

Aturan isi (**+R5H37:** nomor = `nrp` **atau** `nip`, aturan baru di § R5H37; kalimat berikut berlaku sebelum R5H37): `nrp` 2–64 dari `A-Z a-z 0-9 spasi . _ / ( ) [ ] -` (NRP lama yang sudah tersimpan boleh dipertahankan), `nama` 3–200, `jenis` `Polri`\|`PNS` (wajib), `pangkat` kode rank master
aktif (Polri) atau golongan `I/a`…`IV/e` (PNS) — pangkat lama yang sudah tersimpan boleh
dipertahankan selama `jenis` tidak diganti; `jabatan`/`unitKerja` ≤ 200, `catatan` ≤ 1000; `tmtDinas` 1950–2100,
`tanggalPensiun` 2000–2100, wajib bila status `Aktif`/`MPP`; karakter kendali/surrogate tunggal
ditolak, begitu pula karakter format tak terlihat (Unicode `Cf`: zero-width, pembalik arah) di semua isian. Daftar `aktivitas` dashboard tidak memuat nama personel terarsip, dan `rincian` hanya memuat kunci `fields,status,tahap,version,sumber,disalin`. Kode galat: 400 `invalid_body` / `invalid_input` / `invalid_rank`; 403 `access_denied`;
404 `not_found`; 409 `duplicate_nrp` / `duplicate_nip` (**+R5H37**) / `version_conflict` / `alert_berubah`; 503 `database_unavailable`.
Sejak R5H28 galat FK (23503) menjadi 400 `invalid_input`, bukan 503 (helper bersama `umum.js`).

Tahap dihitung di Postgres dengan `(now() AT TIME ZONE 'Asia/Jakarta')::date` (pool Express
bersesi UTC): H-60 31–60 hari, H-30 15–30, H-14 8–14, H-7 1–7, `JATUH_TEMPO` ≤ 0; hanya status
`Aktif`/`MPP` bertanggal. Audit `subbagsumda.personel.create|update|archive`,
`subbagsumda.pensiun.review`, `subbagsumda.personel.salin_registry` (migrasi), metadata tanpa
data pribadi.

Tiga mount spesifik (`/subbagsumda/dashboard`, `/personel`, `/pensiun`), di bawah pola Caddy
`/api/v1/subbagsumda/*` yang sudah ada. Endpoint registry R5B (§5.5), `/registry/ranks`, dan
`/opsi-dropdown` tidak berubah; registry personel menjadi arsip de facto (tetap bisa ditulis
lewat API lama, tanpa sinkronisasi ke Master Personel).

**Rollback.** Bila `/api/v1/subbagsumda/*` kembali ke Go: registry dilayani Go, tiga endpoint
baru dijawab chi 404 `text/plain`. Frontend menampilkan "Master Personel tidak tersedia" dan
tombol "Buka data registry lama (darurat)". Tabel 068 diam; skema tidak perlu dibalik. Untuk
mengembalikan registry saja, ganti pola dengan `/api/v1/subbagsumda/personel*
/api/v1/subbagsumda/pensiun/* /api/v1/subbagsumda/dashboard /api/v1/subbagsumda/opsi-dropdown/*`.
**Usang sejak R5H28:** pola ini belum memuat `/api/v1/subbagsumda/karier*` — pakai pola di § R5H28.

## R5H28 — Subbagsumda: Karier & Mutasi (2026-11-23, EXPRESS SAJA)

**Berubah R5H33:** `unitKerja`→`bagian` di usulan/terapkan/personel; jabatan/bagian wajib nama master; syarat `Aktif`. Lihat § R5H33.

Migrasi `069_sumda_karier_mutasi.sql` (`sdl_sumda_karier`, `sdl_sumda_karier_riwayat`, `sdl_sumda_karier_lampiran`,
permission `subbagsumda.karier.manage`/`.approve`); rancangan `docs/R5H28-SUMDA-KARIER-MUTASI.md`; uji
`verify/r5h28-sumda-karier.js` dan skenario keamanan `x3_r5h28_sumda_karier_guard`. Guard operasional (**O**). Hak =
permission pada grant aktif unit `subbagsumda` (scope apa pun): `R` = `subbagsumda.personel.read`, `M` =
`subbagsumda.karier.manage`, `A` = `subbagsumda.karier.approve`, `U` = `subbagsumda.personel.update`. Validasi strict;
semua respons `Cache-Control: no-store`.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/api/v1/subbagsumda/karier/capabilities` | O | `{canRead,canManage,canApprove}` |
| GET | `/api/v1/subbagsumda/karier` | R | `?q=&status=&jenis=&personelId=&page=&size=` (size 5/10/50/100) → `{items,total,page,size}`. Item: `{id,jenis,nomorReferensi,tanggalUsulan,tanggalEfektif,status,catatan,version,usulan:{pangkat,pangkatLabel,jabatan,unitKerja},ringkas,diterapkan,createdBy,createdByName,updatedBy,decidedByName,decidedAt,selesaiAt,personel:{id,nrp,nama,jenis,pangkat,pangkatLabel,jabatan,unitKerja,status,version,terarsip}}` |
| POST | `/api/v1/subbagsumda/karier` | M | `{personelId,jenis,nomorReferensi,tanggalUsulan,tanggalEfektif,usulan,catatan}` → 201 `{item}`. `jenis` `UKP`\|`KGB`\|`MUTASI`\|`PENYESUAIAN_JABATAN`; `usulan` berkunci sesuai jenis (UKP `pangkat`; MUTASI `jabatan`/`unitKerja`, min. satu; PENYESUAIAN_JABATAN `jabatan`; KGB kosong) |
| GET | `/api/v1/subbagsumda/karier/:id` | R | `{item,lampiran:[{id,filename,size,uploadedBy,uploadedByName,uploadedAt}],riwayat:[{dari,ke,catatan,oleh,pada}]}` |
| PATCH | `/api/v1/subbagsumda/karier/:id` | M | `{nomorReferensi,tanggalUsulan,tanggalEfektif,usulan,catatan,version}`; hanya status Diajukan. `personelId`/`jenis` tidak diterima (400 `invalid_body`) |
| POST | `/api/v1/subbagsumda/karier/:id/aksi` | M/A(+U) | `{aksi,catatan,version}`; `selesai` juga `{tanggalEfektif,terapkan:{<field>,personelVersion}}` (KGB tanpa `terapkan`). `proses` M (Diajukan); `setujui`/`tolak` A + bukan pencatat/pengubah terakhir (Diproses); `batalkan` M + pencatat atau A (Diajukan/Diproses); `selesai` M+U (Disetujui) — menerapkan nilai ke Master Personel dalam transaksi yang sama. Tolak/batalkan: catatan ≥ 8 karakter |
| POST | `/api/v1/subbagsumda/karier/:id/lampiran` | M | multipart `file`, PDF ≤ 5 MB, maks. 10; selama Diajukan/Diproses/Disetujui; disegel SDL1 → 201 `{id,sha256}` |
| GET | `/api/v1/subbagsumda/karier/:id/lampiran/:lid` | R | unduh `application/octet-stream`, `attachment`, `nosniff`, `CSP: sandbox`; id silang → 404 |
| DELETE | `/api/v1/subbagsumda/karier/:id/lampiran/:lid` | M | pengunggah atau A; hanya Diajukan/Diproses |

Kode galat: 400 `invalid_body`/`invalid_input`/`invalid_rank`/`invalid_file_type`/`one_file_required`; 413
`file_too_large`; 403 `access_denied`/`self_review_forbidden`; 404 `not_found`; 409 `version_conflict`/
`status_tidak_sesuai`/`pengajuan_ganda`/`personel_berubah`/`personel_terarsip`/`personel_tidak_aktif`/
`personel_belum_lengkap`/`batas_lampiran`; 503 `evidence_encryption_unavailable`/`evidence_integrity_failure`/
`database_unavailable`. Menambah/menghapus lampiran menaikkan `version` dan mencatat pengubahnya sebagai
`updated_by`, sehingga orang yang mengganti lampiran tidak bisa memutus pengajuan itu (perluasan K19). Lampiran juga
ditolak (409 `personel_terarsip`) bila personelnya sudah diarsipkan. **Sejak R5H29:** PDF terenkripsi atau rusak (gagal
diparse pdf-lib / tanpa halaman) → 400 `invalid_file_type`. Nama berkas Unicode diunduh dengan
`filename*=UTF-8''…` (RFC 5987). Bila nilai yang diterapkan saat Selesai berbeda dari usulan yang disetujui,
`diterapkan.dikoreksi` memuat nama field-nya (juga di metadata audit `selesai`). Pengajuan milik personel terarsip hanya bisa
dibatalkan.

Audit `subbagsumda.karier.create|update|proses|setujui|tolak|batalkan|selesai|lampiran.add|lampiran.delete|
lampiran.download` (metadata `{jenis,status,fields,version}` saja); Selesai yang mengubah master juga menulis
`subbagsumda.personel.update {fields,version}`.

**Aditif pada R5H27:** `GET /api/v1/subbagsumda/personel/:id` → `item.riwayatKarier[]` `{id,jenis,status,
tanggalUsulan,tanggalEfektif,ringkas}` (maks. 50, terbaru di atas; tidak ada di respons POST/PATCH); `GET
/api/v1/subbagsumda/dashboard` → `totals.karierMenunggu` (status Diproses, personel belum terarsip). Galat FK (23503) di
modul Sumda kini 400 `invalid_input`, bukan 503.

**Rollback.** Bila `/api/v1/subbagsumda/*` kembali ke Go, `/karier*` dijawab chi 404 `text/plain`; layar Karier
menampilkan "tidak tersedia" (tanpa cadangan registry). Tabel 069 diam; skema tidak perlu dibalik. **Usang sejak R5H29**
(belum memuat `/diklat*`, `/kompetensi*`; pakai pola di § R5H29). Rollback sempit:
`/api/v1/subbagsumda/personel* /api/v1/subbagsumda/pensiun/* /api/v1/subbagsumda/dashboard /api/v1/subbagsumda/karier*
/api/v1/subbagsumda/opsi-dropdown/*`.

## R5H29 — Subbagsumda: Diklat & Kompetensi (2026-11-23, EXPRESS SAJA)

**Berubah R5H33:** peserta `unitKerja`→`bagian`; syarat/tahap hanya personel `Aktif`. Lihat § R5H33.

Migrasi `070_sumda_diklat_kompetensi.sql` (`sdl_sumda_diklat`, `sdl_sumda_diklat_peserta`, `sdl_sumda_kompetensi`,
`sdl_sumda_diklat_lampiran`, `sdl_sumda_diklat_riwayat`; permission `subbagsumda.diklat.manage`/`.archive`; salinan
sekali dari registry `kind='pendidikan'`); rancangan `docs/R5H29-SUMDA-DIKLAT-KOMPETENSI.md`; uji
`verify/r5h29-sumda-diklat.js` dan skenario `x4_r5h29_sumda_diklat_guard`. Guard operasional (**O**). Hak = permission
pada grant aktif unit `subbagsumda`: `R` = `subbagsumda.personel.read`, `M` = `subbagsumda.diklat.manage`, `A` =
`subbagsumda.diklat.archive`. Validasi strict; semua respons `Cache-Control: no-store`. Tanpa persetujuan (K3).

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/api/v1/subbagsumda/diklat/capabilities` | O | `{canRead,canManage,canArchive}` |
| GET | `/api/v1/subbagsumda/diklat` | R | `?q=&status=&jenis=&tahun=&page=&size=` → `{items,total,page,size}`. Item: `{id,nama,jenis,penyelenggara,lokasi,nomorSurat,tanggalMulai,tanggalSelesai,status,catatan,version,salinan,jumlahPeserta,createdByName,createdAt,updatedAt}` |
| POST | `/api/v1/subbagsumda/diklat` | M | `{nama,jenis,penyelenggara,lokasi,nomorSurat,tanggalMulai,tanggalSelesai,catatan}` → 201 `{item}`. `jenis` `Pendidikan`\|`Pelatihan`\|`Kursus`\|`Seminar/Lokakarya`\|`Sertifikasi`\|`Lainnya` |
| GET | `/api/v1/subbagsumda/diklat/:id` | R | `{item,peserta:[{id,personelId,nrp,nama,personelStatus,terarsip,pangkatLabel,unitKerja,hasil,nomorSertifikat,keterangan,version,kompetensiId,lampiran[]}],lampiran:[{id,filename,size,uploadedBy,uploadedByName,uploadedAt}],riwayat:[{dari,ke,catatan,oleh,pada}]}` |
| PATCH | `/api/v1/subbagsumda/diklat/:id` | M | badan penuh + `version`; setelah Selesai/Dibatalkan hanya `catatan` boleh berbeda, selain itu 409 `status_tidak_sesuai` |
| POST | `/api/v1/subbagsumda/diklat/:id/status` | M | `{status,catatan,version,tanggalSelesai?}`; Terjadwal→Berjalan→Selesai, Terjadwal/Berjalan→Dibatalkan (alasan ≥ 8 karakter); Selesai wajib tanggal selesai; `tanggalSelesai` hanya untuk Selesai |
| DELETE | `/api/v1/subbagsumda/diklat/:id?version=` | A | arsip; sesudahnya semua sub-endpoint 404; kompetensi turunan tetap |
| POST | `/api/v1/subbagsumda/diklat/:id/peserta` | M | `{personelIds:[uuid…],version}`; 1–50 per kirim, total ≤ 200, all-or-nothing; personel Aktif/MPP; hanya Terjadwal/Berjalan |
| PATCH | `/api/v1/subbagsumda/diklat/:id/peserta/:pid` | M | `{hasil,nomorSertifikat,keterangan,version}`; hanya saat Selesai; `nomorSertifikat` hanya untuk `Lulus`; Lulus→lainnya ditolak 409 `kompetensi_terkait` bila ada kompetensi turunan aktif |
| DELETE | `/api/v1/subbagsumda/diklat/:id/peserta/:pid?version=` | M | versi peserta; hanya Terjadwal/Berjalan; personel terarsip → 409 `personel_terarsip` |
| POST · GET · DELETE | `/api/v1/subbagsumda/diklat/:id/lampiran` · `…/lampiran/:lid` · `…/lampiran/:lid` | M · R · M | PDF kegiatan: POST unggah, GET `:lid` unduh, DELETE `:lid` hapus (daftar ada di `GET /:id`). ≤ 5 MB, maks. 10, SDL1; PDF terenkripsi/rusak → 400 `invalid_file_type`; hapus = pengunggah atau A |
| POST · GET · DELETE | `/api/v1/subbagsumda/diklat/:id/peserta/:pid/lampiran` · `…/:lid` · `…/:lid` | M · R · M | sertifikat peserta (sama); unggah/hapus hanya saat kegiatan Selesai dan personel belum terarsip; rantai induk penuh diperiksa (id silang → 404) |
| GET | `/api/v1/subbagsumda/kompetensi/capabilities` | O | `{canRead,canManage,canArchive}` |
| GET | `/api/v1/subbagsumda/kompetensi/alert` | R | `?tahap=` → `{ringkas:{"H-60","H-30","KEDALUWARSA"},items}`; hanya personel Aktif/MPP belum terarsip; `items` maks. 500 (terdekat dulu), `ringkas` hitungan penuh |
| GET | `/api/v1/subbagsumda/kompetensi` | R | `?q=&personelId=&kategori=&tahap=&page=&size=`. Item: `{id,personelId,nama,kategori,nomor,penerbit,tanggalTerbit,berlakuSampai,catatan,version,dariPesertaId,dariDiklat:{id,nama}\|null,personel:{id,nrp,nama,status,terarsip},sisaHari,tahap}` |
| POST | `/api/v1/subbagsumda/kompetensi` | M | `{personelId,nama,kategori,nomor,penerbit,tanggalTerbit,berlakuSampai,catatan,dariPesertaId?}` → 201; dengan `dariPesertaId`: peserta Lulus, kegiatan Selesai, personel sama (FK komposit), satu kompetensi aktif per peserta (409 `kompetensi_ganda`) |
| GET | `/api/v1/subbagsumda/kompetensi/:id` | R | `{item,lampiran[],sertifikatPeserta:[{id,filename,size}]}` (tautan, tidak disalin); bila kegiatan asal terarsip: `dariDiklat` null (`dariPesertaId` tetap) dan `sertifikatPeserta` kosong |
| PATCH | `/api/v1/subbagsumda/kompetensi/:id` | M | badan penuh + `version`; personel terarsip → 409 `personel_terarsip` |
| DELETE | `/api/v1/subbagsumda/kompetensi/:id?version=` | A | arsip; personel terarsip → 409 `personel_terarsip` |
| POST · GET · DELETE | `/api/v1/subbagsumda/kompetensi/:id/lampiran` · `…/:lid` · `…/:lid` | M · R · M | sertifikat kompetensi (sama) |

Tahap kompetensi dihitung server dari `berlaku_sampai` terhadap hari WIB: `H-60` (31–60 hari), `H-30` (1–30),
`KEDALUWARSA` (≤ 0); `null` bila tanpa batas, personel bukan Aktif/MPP/terarsip, atau ada kompetensi aktif lain dengan
nama sama (`lower(btrim)`) yang berlaku lebih akhir atau tanpa batas (K30).

Kode galat: 400 `invalid_body`/`invalid_input`/`invalid_file_type`/`one_file_required`; 413 `file_too_large`; 403
`access_denied`; 404 `not_found`; 409 `version_conflict`/`status_tidak_sesuai`/`peserta_ganda`/`batas_peserta`/
`personel_tidak_aktif`/`personel_terarsip`/`hasil_belum_boleh`/`kompetensi_ganda`/`kompetensi_terkait`/`batas_lampiran`;
503 `evidence_encryption_unavailable`/`evidence_integrity_failure`/`database_unavailable`.

Audit `subbagsumda.diklat.*` dan `subbagsumda.kompetensi.*` (metadata daftar putih `{jenis,kategori,status,fields,
version,jumlah}`; tanpa nama, NRP, atau nomor sertifikat).

**Aditif pada R5H27:** `GET /api/v1/subbagsumda/personel/:id` → `item.riwayatDiklat[]` `{diklatId,pesertaId,nama,jenis,
status,tanggalMulai,tanggalSelesai,hasil,nomorSertifikat}` dan `item.kompetensi[]` `{id,nama,kategori,nomor,penerbit,
tanggalTerbit,berlakuSampai,sisaHari,tahap}` (masing-masing maks. 50); `GET /api/v1/subbagsumda/dashboard` →
`totals.kompetensiKedaluwarsa60` (H-60 + H-30 + Kedaluwarsa).

**Rollback.** Bila `/api/v1/subbagsumda/*` kembali ke Go, `/diklat*` dan `/kompetensi*` dijawab chi 404 `text/plain`;
layar menampilkan "tidak tersedia" dengan tombol registry pendidikan lama (darurat, K35). Tabel 070 diam; skema tidak
perlu dibalik. **Usang sejak R5H30** (belum memuat `/cuti*`, `/kesejahteraan*`; pakai pola di § R5H30). Rollback sempit: `/api/v1/subbagsumda/personel* /api/v1/subbagsumda/pensiun/*
/api/v1/subbagsumda/dashboard /api/v1/subbagsumda/karier* /api/v1/subbagsumda/diklat* /api/v1/subbagsumda/kompetensi*
/api/v1/subbagsumda/opsi-dropdown/*`.

## R5H30 — Subbagsumda: Cuti & Perizinan + Kesejahteraan (2026-11-24, EXPRESS SAJA)

**Berubah R5H33:** syarat `Aktif`; kesejahteraan `statusUsulan` selalu `null` dan `terapkan` → 400 (K42). Lihat § R5H33.

Migrasi `071_sumda_cuti_kesejahteraan.sql` (`sdl_sumda_cuti`, `sdl_sumda_cuti_riwayat`, `sdl_sumda_cuti_lampiran`,
`sdl_sumda_kesejahteraan`, `sdl_sumda_kesejahteraan_riwayat`, `sdl_sumda_kesejahteraan_lampiran`; permission
`subbagsumda.cuti.manage`/`.approve`, `subbagsumda.kesejahteraan.manage`/`.approve`); rancangan
`docs/R5H30-SUMDA-CUTI-KESEJAHTERAAN.md` (aturan bisnis versi sementara untuk paparan, K43); uji
`verify/r5h30-sumda-cuti-kesejahteraan.js` dan skenario `x5_r5h30_sumda_layanan_guard`. Guard operasional (**O**). Hak =
permission pada grant aktif unit `subbagsumda`: `R` = `subbagsumda.personel.read`, `Mc`/`Ac` = `cuti.manage`/`.approve`,
`Mk`/`Ak` = `kesejahteraan.manage`/`.approve`, `U` = `personel.update`. Validasi strict; semua respons `no-store`.
Alur keduanya: Diajukan → Diproses → Disetujui/Ditolak → Selesai, batalkan dari Diajukan/Diproses/Disetujui (pencatat
atau pemegang approve, alasan ≥ 8 karakter). Setujui/tolak: approve + bukan pencatat, bukan pengubah terakhir, dan
**tidak pernah** mengubah isian/lampiran pengajuan itu (dibaca dari audit; `self_review_forbidden`, CHECK DB untuk
pencatat). Personel terarsip: hanya batalkan.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/api/v1/subbagsumda/cuti/capabilities` | O | `{canRead,canManage,canApprove}` |
| GET | `/api/v1/subbagsumda/cuti` | R | `?q=&status=&jenis=&bulan=YYYY-MM&personelId=&page=&size=` → `{items,total,page,size}`. Item: `{id,jenis,tanggalMulai,tanggalSelesai,tanggalKembali,jumlahHari,hariDisesuaikan,status,catatan,catatanDibatasi,version,createdBy,createdByName,updatedBy,decidedByName,decidedAt,selesaiAt,createdAt,updatedAt,personel:{id,nrp,nama,status,terarsip}}` |
| GET | `/api/v1/subbagsumda/cuti/kalender` | R | `?bulan=YYYY-MM` (parameter lain → 400) → `{bulan,hari:[{tanggal,items:[{id,nama,jenis,status}]}],terpotong}`; status Diproses/Disetujui/Selesai, personel belum terarsip, maks. 1000, tanpa NRP |
| GET | `/api/v1/subbagsumda/cuti/jatah` | R | `?personelId=&tahun=` (bawaan tahun WIB) → `{tahun,jatah:12,terpakai,dalamProses,sisa}`; terpakai = Tahunan Disetujui+Selesai bertanggal mulai di tahun itu |
| POST | `/api/v1/subbagsumda/cuti` | Mc | `{personelId,jenis,tanggalMulai,tanggalSelesai,jumlahHari?,catatan}` → 201 `{item,peringatan:[]\|["melebihi_jatah"]}`. `jenis` `TAHUNAN`\|`SAKIT`\|`ALASAN_PENTING`\|`BESAR`\|`LAINNYA`. Hari kerja Senin–Jumat dihitung server; `jumlahHari` manual 1…hari kalender (`hariDisesuaikan`). 0 hari kerja tanpa manual, > 366 hari kalender, Tahunan lintas tahun → 400. Personel Aktif/MPP; beririsan dengan cuti Diajukan/Diproses/Disetujui/Selesai → 409 `cuti_bertumpuk` |
| GET | `/api/v1/subbagsumda/cuti/:id` | R | `{item,jatah,lampiran:[{id,filename,dibatasi,size,uploadedBy,uploadedByName,uploadedAt}],riwayat:[{dari,ke,catatan,oleh,pada}]}`; lampiran cuti SAKIT: `filename` null + `dibatasi:true` bagi selain pengunggah dan pemegang `Ac`. Cuti SAKIT: `item.catatan` null + `item.catatanDibatasi:true` bagi selain pencatat dan `Ac` (juga di daftar); `riwayat[].catatan` null bagi selain penulisnya, pencatat cuti, dan `Ac` |
| PATCH | `/api/v1/subbagsumda/cuti/:id` | Mc | `{tanggalMulai,tanggalSelesai,jumlahHari?,catatan,version}` → `{item,peringatan}`; hanya Diajukan, personel Aktif/MPP; `personelId`/`jenis` tidak diterima; `catatan: null` = tidak diubah |
| POST | `/api/v1/subbagsumda/cuti/:id/aksi` | Mc/Ac | `{aksi,catatan,version}`; `selesai` juga `{tanggalKembali?,jumlahHari?}` (hari terakhir yang dijalani ∈ [mulai, min(selesai, hari ini WIB)]; jumlah hari dihitung ulang, tidak melebihi yang disetujui; `jumlahHari` hanya bersama `tanggalKembali` dan ≤ jumlah yang disetujui). Selesai sebelum hari pertama cuti → 409 `status_tidak_sesuai`; isian `selesai` pada aksi lain → 400 |
| POST · GET · DELETE | `/api/v1/subbagsumda/cuti/:id/lampiran` · `…/:lid` · `…/:lid` | Mc · R* · Mc | PDF ≤ 5 MB, maks. 10, SDL1, terenkripsi/rusak → 400; unggah selama Diajukan/Diproses/Disetujui/Selesai, hapus (pengunggah atau `Ac`) hanya Diajukan/Diproses. *Unduh lampiran cuti SAKIT: pengunggah atau `Ac`, selain itu 403 `access_denied` (diputus di SQL) |
| GET | `/api/v1/subbagsumda/kesejahteraan/capabilities` | O | `{canRead,canManage,canApprove}` |
| GET | `/api/v1/subbagsumda/kesejahteraan` | R | `?q=&status=&jenis=&personelId=&lewatTarget=1&page=&size=`. Item: `{id,jenis,nomorReferensi,targetSelesai,lewatTarget,status,catatan,diterapkan,statusUsulan,version,createdBy,createdByName,updatedBy,decidedByName,decidedAt,selesaiAt,createdAt,updatedAt,personel:{id,nrp,nama,status,tanggalPensiun,version,terarsip}}` |
| POST | `/api/v1/subbagsumda/kesejahteraan` | Mk | `{personelId,jenis,nomorReferensi,targetSelesai,catatan}` → 201 `{item}`. `jenis` `PERSIAPAN_PENSIUN`\|`MPP`\|`ASABRI`\|`KARTU_IDENTITAS`\|`LAINNYA`. Personel Aktif/MPP. Masih ada layanan terbuka jenis sama (kecuali `LAINNYA`) → 409 `{error:"pengajuan_ganda",id}` |
| GET | `/api/v1/subbagsumda/kesejahteraan/:id` | R | `{item,lampiran[],riwayat[]}` |
| PATCH | `/api/v1/subbagsumda/kesejahteraan/:id` | Mk | `{nomorReferensi,targetSelesai,catatan,version}`; hanya Diajukan |
| POST | `/api/v1/subbagsumda/kesejahteraan/:id/aksi` | Mk/Ak(+U) | `{aksi,catatan,version}`; `selesai` boleh `{terapkan:{status,personelVersion}}` hanya untuk MPP (`status:"MPP"`, dari Aktif, tanggal pensiun wajib → 409 `personel_belum_lengkap`) dan PERSIAPAN_PENSIUN (`status:"Pensiun"`, dari Aktif/MPP); butuh `U`. Versi personel beda → 409 `personel_berubah`; status asal lain → 409 `personel_tidak_aktif`. Tanpa `terapkan`: `diterapkan={}` |
| POST · GET · DELETE | `/api/v1/subbagsumda/kesejahteraan/:id/lampiran` · `…/:lid` · `…/:lid` | Mk · R · Mk | sama dengan lampiran cuti, tanpa pembatasan Sakit |

Kode galat: 400 `invalid_body`/`invalid_input`/`invalid_file_type`/`one_file_required`; 413 `file_too_large`; 403
`access_denied`/`self_review_forbidden`; 404 `not_found`; 409 `version_conflict`/`status_tidak_sesuai`/`cuti_bertumpuk`/
`pengajuan_ganda`/`personel_tidak_aktif`/`personel_terarsip`/`personel_berubah`/`personel_belum_lengkap`/`batas_lampiran`;
503 `evidence_encryption_unavailable`/`evidence_integrity_failure`/`database_unavailable`. "Melebihi jatah" bukan galat.

Audit `subbagsumda.cuti.*` dan `subbagsumda.kesejahteraan.*` (`create|update|proses|setujui|tolak|batalkan|selesai|
lampiran.add|lampiran.delete|lampiran.download`, metadata `{jenis,status,fields,version}` saja). Selesai yang mengubah
status personel juga menulis `subbagsumda.personel.update {fields:["status"],version}`.

**Aditif pada R5H27:** `GET /api/v1/subbagsumda/personel/:id` → `item.cutiTahunIni` `{tahun,jatah,terpakai,dalamProses,
sisa,items:[{id,jenis,status,tanggalMulai,tanggalSelesai,tanggalKembali,jumlahHari}]}` dan `item.riwayatKesejahteraan[]`
`{id,jenis,status,targetSelesai,nomorReferensi,selesaiAt}` (masing-masing maks. 50; tidak ada di POST/PATCH);
`GET /api/v1/subbagsumda/dashboard` → `totals.cutiHariIni` (personel berbeda yang sedang cuti hari ini WIB) dan
`totals.layananMenunggu` (cuti + kesejahteraan berstatus Diproses, personel belum terarsip). **Aditif umum:** badan
galat Sumda boleh membawa kunci tambahan di samping `error` (daftar putih: hanya `id`, saat ini pada `pengajuan_ganda`).

**Rollback.** Bila `/api/v1/subbagsumda/*` kembali ke Go, `/cuti*` dan `/kesejahteraan*` dijawab chi 404 `text/plain`;
layar menampilkan "tidak tersedia" (tanpa cadangan). Tabel 071 diam; skema tidak perlu dibalik. Rollback sempit:
`/api/v1/subbagsumda/personel* /api/v1/subbagsumda/pensiun/* /api/v1/subbagsumda/dashboard /api/v1/subbagsumda/karier*
/api/v1/subbagsumda/diklat* /api/v1/subbagsumda/kompetensi* /api/v1/subbagsumda/cuti* /api/v1/subbagsumda/kesejahteraan*
/api/v1/subbagsumda/opsi-dropdown/*`. **Usang sejak R5H31** (belum memuat `/kinerja*`, `/aset*`; pakai pola di § R5H31).

## R5H31 — Subbagsumda: Kinerja & Pembinaan + Inventaris/BMN (2026-11-24, EXPRESS SAJA)

**Berubah R5H33:** kinerja hanya untuk personel `Aktif`. Lihat § R5H33.

Migrasi `072_sumda_kinerja_aset.sql` (`sdl_sumda_kinerja` + `_tindak_lanjut`/`_riwayat`/`_lampiran`, `sdl_sumda_aset` +
`_pemeliharaan`/`_riwayat`/`_lampiran`; permission `subbagsumda.kinerja.read|manage|approve`, `subbagsumda.aset.manage|
approve`; salinan sekali registry `kind='inventaris'`); rancangan `docs/R5H31-SUMDA-KINERJA-INVENTARIS.md`; uji
`verify/r5h31-sumda-kinerja-aset.js` dan skenario `x6_r5h31_sumda_kinerja_aset_guard`. Guard operasional (**O**).
Hak: `R` = `subbagsumda.personel.read`, `Rk`/`Mk`/`Ak` = `kinerja.read`/`.manage`/`.approve`, `Ri` =
`subbagsumda.inventaris.read` (003), `Ma`/`Aa` = `aset.manage`/`.approve`. Validasi strict; semua respons `no-store`.
Registry R5B (`/subbagsumda/registry/*`) tidak berubah.

**Kinerja — penyamaran K1 (diputus di SQL):** bagi selain pencatat dan pemegang `Rk`, item hanya membawa
`{id,tahun,periode,statusRingkas:BELUM_DINILAI|DIAJUKAN|DINILAI,dibatasi:true,personel}`; `kategori`, `catatan`,
`penilai`, `tanggalPenilaian`, `status`, `version`, `lewatTenggat`, pencatat/pemutus bernilai `null`; penilaian
Dibatalkan tidak tampil; `tindakLanjut`/`lampiran`/`riwayat` `null`; filter `kategori`/`lewatTenggat`/`status` bekerja
atas kolom tersamar. Mutasi oleh bukan-pencatat tanpa `Rk` → 403 sebelum validasi status/kategori.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/api/v1/subbagsumda/kinerja/capabilities` | O | `{canRead,canReadDetail,canManage,canApprove}` |
| GET | `/api/v1/subbagsumda/kinerja` | R | `?q=&tahun=&periode=&status=&kategori=&lewatTenggat=1&page=&size=` → `{items,total,page,size}`. Item: `{id,tahun,periode,statusRingkas,dibatasi,kategori,catatan,penilai,tanggalPenilaian,status,version,lewatTenggat,createdBy,createdByName,updatedBy,decidedByName,decidedAt,selesaiAt,createdAt,updatedAt,personel:{id,nrp,nama,pangkatLabel,status,terarsip}}` |
| POST | `/api/v1/subbagsumda/kinerja` | Mk | `{personelId,tahun,periode,kategori,penilai,tanggalPenilaian,catatan}` → 201 Draft. `periode` `SEMESTER_I`\|`SEMESTER_II`\|`TAHUNAN`; `kategori` `BAIK_SEKALI`\|`BAIK`\|`CUKUP`\|`PERLU_PEMBINAAN`. Personel Aktif/MPP; sudah ada penilaian aktif periode itu → 409 `{error:"penilaian_ganda",id}` |
| GET | `/api/v1/subbagsumda/kinerja/:id` | R | `{item,tindakLanjut:[{id,bentuk,uraian,tenggat,status,hasil,lewatTenggat,selesaiAt,updatedByName,updatedAt}],lampiran[],riwayat[]}` (tersamar, lihat atas) |
| PATCH | `/api/v1/subbagsumda/kinerja/:id` | Mk + (pencatat\|Rk) | `{tahun,periode,kategori,penilai,tanggalPenilaian,catatan,version}`; hanya Draft; PP → kategori lain dengan tindak lanjut aktif → 409 `tindak_lanjut_terbuka` |
| POST | `/api/v1/subbagsumda/kinerja/:id/aksi` | Mk/Ak | `{aksi,catatan,version}`: `ajukan` (Draft→Diajukan; Mk + pencatat saja), `setujui` (Ak+Rk; PP → Disetujui, lainnya → Selesai; PP tanpa tindak lanjut → 409 `tindak_lanjut_wajib`), `kembalikan` (Ak+Rk, alasan ≥ 8, → Draft), `batalkan` (pencatat, atau Ak+Rk; Draft/Diajukan; alasan ≥ 8), `selesai` (Disetujui PP; semua tindak lanjut tuntas dan ≥ 1 Selesai, kalau tidak 409 `tindak_lanjut_terbuka`). Pemutus bukan pencatat dan tidak pernah mengubah isi/lampiran/tindak lanjut (`self_review_forbidden`) |
| POST | `/api/v1/subbagsumda/kinerja/:id/tindak-lanjut` | Mk + (pencatat\|Rk) | `{bentuk,uraian,tenggat,version}`; hanya PP, Draft/Diajukan/Disetujui, personel belum terarsip; maks. 20 (`batas_tindak_lanjut`). `bentuk` `KONSELING`\|`PELATIHAN`\|`PENDAMPINGAN`\|`TEGURAN`\|`LAINNYA` |
| PATCH | `/api/v1/subbagsumda/kinerja/:id/tindak-lanjut/:tid` | Mk + (pencatat\|Rk) | `{bentuk,uraian,tenggat,status,hasil,version}`; `version` = versi penilaian; Selesai wajib `hasil` ≥ 3; tindak lanjut final tidak bisa diubah |
| POST · GET · DELETE | `/api/v1/subbagsumda/kinerja/:id/lampiran` · `…/:lid` · `…/:lid` | Mk · pencatat\|Rk · Mk | PDF tersegel; unduh oleh selain pencatat/Rk → 403 |
| GET | `/api/v1/subbagsumda/aset/capabilities` | O | `{canRead,canManage,canApprove}` |
| GET | `/api/v1/subbagsumda/aset` | Ri | `?q=&kategori=&kondisi=&status=&tahap=&page=&size=`; tanpa `status` tidak memuat Dihapus. Item: `{id,kodeBmn,nama,kategori,merekTipe,tahunPerolehan,jumlah,satuan,lokasi,kondisi,penanggungJawab:{id,nama,nrp,terarsip,teks},jadwalPemeliharaan,sisaHari,tahap,status,statusSebelum,usulan,decidedByName,decidedAt,catatan,salinan,version,createdAt,updatedAt,updatedBy}` |
| GET | `/api/v1/subbagsumda/aset/jadwal` | Ri | `?tahap=` → `{ringkas:{"H-14","JATUH_TEMPO"},items}` (maks. 500; Aktif/Pemeliharaan; WIB) |
| POST | `/api/v1/subbagsumda/aset` | Ma | `{kodeBmn,nama,kategori,merekTipe,tahunPerolehan,jumlah,satuan,lokasi,kondisi,penanggungJawabId,penanggungJawabTeks,jadwalPemeliharaan,catatan}` → 201 Aktif. Kode unik tanpa peka huruf di antara aset belum Dihapus (409 `kode_bmn_ganda`); PJ id + teks sekaligus → 400; PJ terarsip baru → 409 `personel_terarsip` |
| GET | `/api/v1/subbagsumda/aset/:id` | Ri | `{item,pemeliharaan:[≤200],pemeliharaanTerpotong,lampiran[],riwayat[]}` |
| PATCH | `/api/v1/subbagsumda/aset/:id` | Ma | badan penuh + `version`; hanya Aktif/Pemeliharaan; kode salinan di luar format boleh dipertahankan |
| POST | `/api/v1/subbagsumda/aset/:id/aksi` | Ma/Aa | `{aksi,catatan,version}`: `pemeliharaan`/`aktifkan` (Ma), `usulkan_hapus` (Ma, alasan ≥ 8; membekukan aset), `setujui_hapus` (Aa; ≥ 1 lampiran diunggah sejak usulan, kalau tidak 409 `lampiran_wajib`) → Dihapus (final), `tolak_hapus` (Aa, alasan ≥ 8) → status sebelumnya. Pemutus bukan pengusul dan tidak mengubah lampiran sejak usulan (`self_review_forbidden`, CHECK DB) |
| POST | `/api/v1/subbagsumda/aset/:id/pemeliharaan` | Ma | `{tanggal,jenis,uraian,pelaksana,kondisi,jadwalBerikutnya,koreksiDari?,version}` → 201 `{item}`; tanggal ≤ hari ini WIB; RUTIN wajib jadwal berikutnya (> tanggal); memperbarui kondisi + jadwal aset; `koreksiDari` aset lain → 400 |
| POST · GET · DELETE | `/api/v1/subbagsumda/aset/:id/lampiran` · `…/:lid` · `…/:lid` | Ma · Ri · Ma | PDF tersegel; unggah/hapus tidak saat Dihapus; hapus oleh pengunggah atau Aa |

Kode galat: 400 `invalid_body`/`invalid_input`/`invalid_file_type`/`one_file_required`; 413 `file_too_large`; 403
`access_denied`/`self_review_forbidden`; 404 `not_found`; 409 `version_conflict`/`status_tidak_sesuai`/`penilaian_ganda`/
`tindak_lanjut_wajib`/`tindak_lanjut_terbuka`/`batas_tindak_lanjut`/`kode_bmn_ganda`/`lampiran_wajib`/
`personel_tidak_aktif`/`personel_terarsip`/`batas_lampiran`; 503 `evidence_*`/`database_unavailable`.

Audit `subbagsumda.kinerja.*` (metadata `{status,fields,version}`, **tanpa kategori**; `setujui` tanpa status hasil) dan
`subbagsumda.aset.*` (`{status,kondisi,fields,version}`); migrasi menulis `subbagsumda.aset.salin_registry
{sumber,disalin,riwayat}` bila ada salinan.

**Aditif pada R5H27:** `GET /api/v1/subbagsumda/personel/:id` → `item.kinerja[]` `{id,tahun,periode,statusRingkas,dibatasi,
status,kategori}` (bagi non-K1 hanya entri `DINILAI`, `kategori`/`status` null); `GET /api/v1/subbagsumda/dashboard` →
`totals.pembinaanLewatTenggat` (`null` tanpa `Rk`, review S1) dan `totals.pemeliharaanJatuhTempo14` (`null` tanpa `Ri`).

**Rollback.** Bila `/api/v1/subbagsumda/*` kembali ke Go, `/kinerja*` dan `/aset*` dijawab chi 404 `text/plain`; Kinerja
"tidak tersedia", Inventaris menampilkan tombol registry lama (darurat). Tabel 072 diam; **data yang ditulis ke registry
selama rollback tidak tersalin ke `sdl_sumda_aset`** (input ulang manual setelah kembali). Rollback sempit:
`/api/v1/subbagsumda/personel* /api/v1/subbagsumda/pensiun/* /api/v1/subbagsumda/dashboard /api/v1/subbagsumda/karier*
/api/v1/subbagsumda/diklat* /api/v1/subbagsumda/kompetensi* /api/v1/subbagsumda/cuti* /api/v1/subbagsumda/kesejahteraan*
/api/v1/subbagsumda/kinerja* /api/v1/subbagsumda/aset* /api/v1/subbagsumda/opsi-dropdown/*`. **Usang sejak R5H32** (belum memuat
`/arsip*`, `/laporan*`; pakai pola di § R5H32). Catatan: executive v2
`assets_care` tetap menghitung registry lama (kontrak beku, K49).

## R5H32 — Subbagsumda: Persuratan & Arsip + Laporan & Analitik (2026-11-24, EXPRESS SAJA)

**+R5H42:** modul ekspor `ukp-bintara`, `ukp-berkas` (20 modul), tipe filter `periode`, kolom tambahan di akhir CSV `ukp`/`personel`. Lihat § R5H42.
**+R5H46:** blok `kendaraan` di ringkasan, register `kendaraan`, modul ekspor `kendaraan` (21 modul). Lihat § R5H46.

**Berubah R5H33:** ringkasan `personel.mpp`→`tidakAktif`, `perUnit`→`perBagian`; header ekspor personel/pensiun/karier baru. Lihat § R5H33.

Migrasi `073_sumda_arsip_laporan.sql` (`sdl_sumda_arsip` + `_riwayat`/`_lampiran`; `surat_id` **tanpa FK**; permission
`subbagsumda.arsip.read|manage|restricted`, `subbagsumda.laporan.export`); rancangan `docs/R5H32-SUMDA-ARSIP-LAPORAN.md`;
uji `verify/r5h32-sumda-arsip-laporan.js` dan skenario `x7_r5h32_sumda_arsip_laporan_guard`. Guard operasional (**O**).
Hak: `R` = `subbagsumda.personel.read`, `Ra`/`Ma`/`Xa` = `arsip.read`/`.manage`/`.restricted`, `E` = `laporan.export`,
`Ps` = `persuratan.read` pada grant `subbagsumda`, `Ri` = `inventaris.read`, `Rk` = `kinerja.read`. Validasi strict;
semua respons `no-store`. Persuratan R5H21 (`/api/v1/persuratan/*`) tidak berubah; arsip hanya membaca tabel 064.

**Visibilitas arsip TERBATAS (K29, diputus di SQL):** baris `kerahasiaan='TERBATAS'` hanya ada bagi pencatatnya dan
pemegang `Xa`. Bagi akun lain baris itu tidak tampil, tidak dihitung (`total`, dashboard, analitik), tidak bisa dicari
atau disaring, dan detail/unduh/PATCH/aksi/unggah/hapus lampiran → **404 `not_found` byte-identik dengan UUID fiktif**.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/api/v1/subbagsumda/arsip/capabilities` | O | `{canRead,canManage,canRestricted,canTautSurat}` (`canTautSurat` = `Ps`) |
| GET | `/api/v1/subbagsumda/arsip` | Ra | `?q=&jenis=&status=&tahun=&kerahasiaan=&retensi=1&page=&size=` → `{items,total,page,size}`. Item: `{id,nomor,jenis,perihal,tanggal,asalTujuan,kodeKlasifikasi,lokasiSimpan,retensiSampai,sisaRetensi,tahapRetensi,kerahasiaan,catatan,personel:{id,nama,nrp,terarsip}\|null,suratId,status,musnah:{olehNama,pada}\|null,createdBy,createdByName,version,createdAt,updatedAt,updatedBy,bertautSurat}` (`suratId` null tanpa Ps). `jenis` `SURAT_MASUK`\|`SURAT_KELUAR`\|`NOTA_DINAS`\|`SURAT_KEPUTUSAN`\|`BERITA_ACARA`\|`LAINNYA`; `status` `Aktif`\|`Inaktif`\|`Musnah` (tanpa saringan: semua); `tahapRetensi` `H-30`\|`JATUH_TEMPO` (WIB, Aktif/Inaktif) |
| GET | `/api/v1/subbagsumda/arsip/surat-tertaut` | Ma + Ps | `{items:[{id,arah:masuk\|keluar,nomor,tanggal,perihal,unitPengirim,kodeArsip,tujuan[],dikirimPada}]}` maks. 200: surat `dikirim` oleh Sumda atau ditujukan ke Sumda dan sudah diterima, belum diarsipkan |
| POST | `/api/v1/subbagsumda/arsip` | Ma (+Ps bila `suratId`) | `{nomor,jenis,perihal,tanggal,asalTujuan,kodeKlasifikasi,lokasiSimpan,retensiSampai,kerahasiaan,catatan,personelId,suratId}` → 201 Aktif. `retensiSampai` ≥ `tanggal`; `suratId` + `kerahasiaan:TERBATAS` tanpa Xa → 403 (K51); personel terarsip baru → 409 `personel_terarsip`; surat tidak sah → 400 `surat_tidak_berlaku`; surat sudah diarsip (termasuk arsip Musnah) → 409 `surat_sudah_diarsip` |
| GET | `/api/v1/subbagsumda/arsip/:id` | Ra | `{item,surat,lampiran:[{id,peran,filename,size,uploadedBy,uploadedByName,uploadedAt}],riwayat[]}`; `surat` = `null` \| `{id,arah,nomor,tanggal,perihal,unitPengirim}` (Ps) \| `{dibatasi:true}` (tanpa Ps) \| `{hilang:true}` (surat sudah tidak ada atau tidak lagi sah) |
| PATCH | `/api/v1/subbagsumda/arsip/:id` | Ma | badan penuh + `version` → 200 `{item}`, atau **`{item:null,tersembunyi:true}`** bila perubahan (naik ke TERBATAS oleh bukan pencatat tanpa Xa) membuat arsip tak terlihat lagi. Turun TERBATAS→BIASA butuh Xa (403); kunci `suratId` tidak dikirim = tautan dipertahankan; mengubah `suratId` butuh Ps (403); arsip bersurat menjadi TERBATAS atau tautan baru pada arsip TERBATAS tanpa Xa → 403 (K51); Musnah → 409 `status_tidak_sesuai` |
| POST | `/api/v1/subbagsumda/arsip/:id/aksi` | Ma / Ma+Xa | `{aksi,catatan,version}`: `inaktifkan` (Aktif→Inaktif), `aktifkan` (Inaktif→Aktif), `musnahkan` (Ma+Xa; hanya dari Inaktif; alasan ≥ 8; ≥ 1 lampiran `BA_MUSNAH`, kalau tidak 409 `lampiran_wajib`) → Musnah (final, hanya-baca) |
| POST · GET · DELETE | `/api/v1/subbagsumda/arsip/:id/lampiran` · `…/:lid` · `…/:lid` | Ma · Ra · Ma | PDF tersegel; POST `?peran=DOKUMEN\|BA_MUSNAH` (bawaan DOKUMEN); maks. 10 gabungan; unggah/hapus tidak saat Musnah; hapus oleh pengunggah atau Xa |
| GET | `/api/v1/subbagsumda/laporan/capabilities` | O | `{canRead,canExport,modul:{personel,pensiun,karier,diklat,kompetensi,cuti,kesejahteraan,kinerja,aset,arsip}}` (`modul` = boleh ekspor). **+R5H34:** `ukp`, `ukp-rekap`, `animo`, `animo-rekap` (14 modul). **+R5H39:** `kgb`, `kgb-jadwal` (16). **+R5H40:** `satyalancana`, `satyalancana-calon` (18; lihat § R5H39/§ R5H40) |
| GET | `/api/v1/subbagsumda/laporan/ringkasan` | R | `?tahun=` (1950–2100; bawaan tahun WIB; kunci lain → 400) → `{tahun,tahunIni,hariIni,personel:{aktif,mpp,total,perUnit[≤16],perPangkat:{polri,pns},proyeksi[12]},pensiun30,layananBerjalan:{karier,cuti,kesejahteraan,total},cuti:{perBulan[12]},diklat:{perBulan[12]},register[],kinerja,aset,arsip}`. `kinerja` null tanpa Rk, `aset` null tanpa Ri, `arsip` null tanpa Ra (angka arsip atas baris terlihat; `arsip.terbatas` null tanpa Xa). Satu transaksi REPEATABLE READ READ ONLY, `statement_timeout` 5 s |
| GET | `/api/v1/subbagsumda/laporan/ekspor/:modul` | E + hak modul | `200 text/csv; charset=utf-8`, `Content-Disposition: attachment; filename=sumda-<modul>-<YYYYMMDD WIB>.csv`, `nosniff`, `CSP: sandbox`. Hak modul: `aset` Ri, `arsip` Ra (+ baris terlihat), `kinerja` R (+ hanya baris pencatat/Rk), lainnya R. Saringan per modul: personel `status`; pensiun `tahap`; karier `tahun,status,jenis`; diklat `tahun,status`; kompetensi `tahap`; cuti `tahun,status,jenis`; kesejahteraan `tahun,status,jenis`; kinerja `tahun,status`; aset `status,kondisi`; arsip `tahun,status,jenis`; **+R5H34:** ukp `tahun,pangkat,keterangan`; animo `pangkat,kecocokan`; ukp-rekap/animo-rekap `dari`; **+R5H39/+R5H40:** saringan modul baru di § R5H39/§ R5H40. Kunci/nilai lain → 400 JSON; modul tak dikenal → 404 JSON; > 10.000 baris → 413 `terlalu_banyak`; transaksi baca dengan `statement_timeout` 10 s (→ 503) |

**Format CSV (K20/K44):** UTF-8 + BOM, pemisah `;`, CRLF, semua sel berkutip (`"` → `""`); sel teks berawalan `=`, `+`,
`-`, `@`, tab, CR, atau padanan lebar penuhnya diberi awalan `'`. Kolom = tabel daftar di layar, **tanpa** catatan/alasan,
nama petugas, id, hash, atau nama berkas (K41; catatan cuti Sakit tidak pernah diekspor).

Kode galat: 400 `invalid_body`/`invalid_input`/`invalid_file_type`/`one_file_required`/`surat_tidak_berlaku`; 413
`file_too_large`/`terlalu_banyak`; 403 `access_denied`; 404 `not_found`; 409 `version_conflict`/`status_tidak_sesuai`/
`surat_sudah_diarsip`/`lampiran_wajib`/`personel_terarsip`/`batas_lampiran`; 503 `evidence_*`/`database_unavailable`.

Audit `subbagsumda.arsip.{create,update,inaktifkan,aktifkan,musnahkan,lampiran.add,lampiran.delete,lampiran.download}`
(metadata `{status,jenis,kerahasiaan,fields,version}`, tanpa nomor/perihal/catatan/nama berkas) dan
`subbagsumda.laporan.export` (`subject_type='subbagsumda.laporan'`, `subject_id`=modul, metadata `{modul,jumlah,filter}`),
ditulis dalam transaksi sendiri **sebelum** berkas dikirim (gagal → 503 tanpa data); 400/403/404/413 tidak diaudit.

**Aditif pada R5H27:** `GET /api/v1/subbagsumda/personel/:id` → `item.arsip[]` `{id,nomor,jenis,perihal,tanggal,status,
kerahasiaan,retensiSampai,tahapRetensi}` (maks. 50, baris terlihat; `null` tanpa Ra); `GET /api/v1/subbagsumda/dashboard` →
`totals.arsipRetensi30` (baris terlihat; `null` tanpa Ra). POST/PATCH personel tidak berubah.

**Rollback.** Bila `/api/v1/subbagsumda/*` kembali ke Go, `/arsip*` dan `/laporan*` dijawab chi 404 `text/plain`; kedua
layar menampilkan "tidak tersedia" (tanpa cadangan). Tabel 073 diam. Bila hanya `/api/v1/persuratan/*` yang
dikembalikan, arsip tetap jalan (membaca tabel 064 langsung). Rollback sempit:
`/api/v1/subbagsumda/personel* /api/v1/subbagsumda/pensiun/* /api/v1/subbagsumda/dashboard /api/v1/subbagsumda/karier*
/api/v1/subbagsumda/diklat* /api/v1/subbagsumda/kompetensi* /api/v1/subbagsumda/cuti* /api/v1/subbagsumda/kesejahteraan*
/api/v1/subbagsumda/kinerja* /api/v1/subbagsumda/aset* /api/v1/subbagsumda/arsip* /api/v1/subbagsumda/laporan*
/api/v1/subbagsumda/opsi-dropdown/*`.

## R5H33 — Subbagsumda: Master Personel versi notulen + impor Excel (2026-12-02, EXPRESS SAJA)

> **R5H56 (2026-12-17):** validasi Agama/Dik*/Pangkat pertama dan peringatan impor berubah — lihat § R5H56.

**+R5H52:** impor Master **tidak** mengenali kolom `STATUS`/`JABATAN LAMA`; keduanya diisi lewat formulir Master atau impor Absen (`/subbagsumda/absen/impor`). Lihat § R5H52.

**+R5H42:** kolom impor `STATUS DIKUM`, `AKREDITASI`, `DIKJUR` (`ESELON` = alias `NIVELERING`); `/personel/opsi` + `ukp`. Lihat § R5H42.

Migrasi `075_sumda_personel_notulen.sql` (kolom K12 di `sdl_sumda_personel`, status menjadi `Aktif`\|`Tidak aktif`
dengan konversi MPP→Aktif dan Pensiun/Nonaktif→Tidak aktif, set master `sumda-jabatan`/`sumda-bagian` di
`sdl_opsi_dropdown`); rancangan `docs/R5H33-SUMDA-PERSONEL-IMPOR-EXCEL.md`; uji `verify/r5h33-sumda-personel-impor.js` dan
skenario `x13_r5h33_sumda_personel_impor_guard`. Guard operasional (**O**). Hak: `R`/`C`/`U` =
`subbagsumda.personel.read`/`.create`/`.update` pada grant `subbagsumda`. Validasi strict; semua respons `no-store`.
**Perubahan bersifat langsung tanpa masa transisi**: frontend satu-satunya konsumen dan dideploy bersamaan.

### Endpoint baru

| Method | Path | Hak | Catatan |
|---|---|---|---|
| POST | `/api/v1/subbagsumda/personel/impor?mode=pratinjau[&sheet=]` | R, C **dan** U (R: +R5H34 review D1) | multipart, tepat satu berkas `*.xlsx` (nama `[huruf angka spasi ._()-,]`, ≤ 5 MB) → 200 `{sidik,harap,sheet,sheets[],kolom:{dikenali[],diabaikan[],opsionalHilang[]},ringkasan:{baris,baru,berubah,sama,galat},galat:[{baris,nrp?,kode,kolom?,barisLain?,barisLainJumlah?}] (≤ 1.000),galatTerpotong,perubahan:[{baris,nrp,kolom[]}] (≤ 50),masterBaru:{jabatan[],bagian[]}}`. Sheet bawaan `DATA KGB DAN SL`. **Tidak menulis DB** |
| POST | `/api/v1/subbagsumda/personel/impor?mode=simpan&sidik=<sha256 hex>&harap=<baru>.<berubah>.<sama>.<galat>[&sheet=]` | R, C dan U | berkas yang sama → 200 `{baris,baru,berubah,sama,galat,masterBaru}`. Satu transaksi, advisory lock (satu impor pada satu waktu), `statement_timeout` 10 s. Baris bergalat dilewati; baris sah disimpan. SHA-256 berkas ≠ `sidik` → 409 `berkas_berubah`; hitungan ulang ≠ `harap` → 409 `pratinjau_kedaluwarsa`; nama master yang hendak dibuat bentrok → 409 `master_bentrok`. **K32 (2026-12-03):** bila kolom `TANGGAL LAHIR` terisi, `tanggal_pensiun` = lahir + 60 tahun untuk personel baru, personel yang tanggal pensiunnya masih kosong, atau yang tanggal lahirnya berbeda dari yang tersimpan; koreksi manual tidak ditimpa selama tanggal lahir sama (perubahan itu ikut dihitung "berubah" di pratinjau) |
| GET | `/api/v1/subbagsumda/personel/impor/contoh` | C dan U | `.xlsx` `contoh-impor-master-personel.xlsx`: sheet `DATA KGB DAN SL` (baris judul saja) + sheet `Petunjuk`. Tanpa data pribadi |
| GET | `/api/v1/subbagsumda/personel/opsi` | R | `{jabatan:[{code,name}],bagian:[{code,name}],filter:{nivelering[],dikum[],dikbang[],agama[],tanda[]},usiaPensiun:60}` (nilai filter = nilai yang ada pada personel belum terarsip, ≤ 500) |
| POST | `/api/v1/subbagsumda/personel/opsi/:set` | U | `set` ∈ `jabatan`\|`bagian`; `{name}` 2–120 (spasi dirapatkan) → 201 `{item:{code,name}}`; kode `JB`/`BG` + 12 hex md5(lower(name)); nama ganda (abaikan huruf besar) → 409 `duplicate` |
| PATCH | `/api/v1/subbagsumda/personel/opsi/:set/:code` | U | `{name}` → 200 `{item}`; kode tidak ada → 404. Personel yang memakai nama lama **tidak** ikut berubah (nilai lama tetap boleh dipertahankan, K28) |
| DELETE | `/api/v1/subbagsumda/personel/opsi/:set/:code` | U | 200 `{ok:true}`; masih dipakai personel belum terarsip (status apa pun) → 409 `code_in_use` |

Urutan pemeriksaan impor: guard → hak (C dan U) **sebelum body dibaca** → kunci query (hanya `mode,sheet,sidik,harap`) →
batas ukuran → baca XLSX. Pembaca XLSX (`src/http/xlsx-baca.js`) tanpa pustaka luar: inflate per entri dibatasi 16 MB
(total 40 MB), entity XML kustom tidak diekspansi, titik kode tidak sah dan relasi sheet keluar folder `xl/` → 400
`bukan_xlsx`, berkas terenkripsi → 400 `bukan_xlsx`. > 5.000 baris → 413 `terlalu_banyak`.

**Aturan isi impor:** baris judul dicari di 10 baris pertama; `NO`, `TAHUN DIKPOL`, `LAMA DINAS` diabaikan (dihitung
sistem). Kunci = NRP/NIP (sel angka ≥ 8 digit dibaca utuh; dibandingkan tanpa beda huruf, abaikan spasi tepi). NRP ganda
di dalam berkas → **semua** baris itu galat `nrp_ganda`. Sel kosong tidak menghapus data tersimpan. Pangkat Polri lewat
alias ke kode master rank; PNS dari golongan atau nama pangkat. Tanggal: serial Excel (1900/1904), `dd/mm/yyyy`,
`dd-mm-yyyy`, `yyyy-mm-dd`, `d Bulan yyyy`; tahun 1940–2100. Jabatan/Bagian yang belum ada di master dibuat otomatis saat
simpan (dilaporkan di `masterBaru`). Teks: baris baru/tab dalam sel dirapatkan menjadi satu spasi. Sel berawalan `=`
disimpan apa adanya sebagai teks (rumus tidak dievaluasi; ekspor CSV menetralkannya, § R5H32). Kode galat per baris:
`nrp_ganda`, `nrp_tidak_sah`, `nrp_terarsip`, `nama_tidak_sah`, `pangkat_tidak_dikenal`, `jenis_tidak_konsisten`,
`tanggal_tidak_sah`, `nilai_tidak_dikenal`, `teks_terlalu_panjang` (+`kolom`).

### Endpoint lama yang berubah

| Endpoint (modul) | Perubahan |
|---|---|
| `GET /personel/capabilities` (R5H27) | Bertambah `canImport` (C∧U; sejak review R5H34 D1: R∧C∧U) dan `canManageOpsi` (U) |
| `GET /personel` (R5H27) | Query `unitKerja` diganti `bagian`; baru `pangkat,jenis,jabatan,nivelering,tanda,agama,dikum,dikbang`; kunci lain → 400. `status` ∈ `Aktif`\|`Tidak aktif`. Respons tanpa `unitKerja:[…]` (pilihan pindah ke `/opsi`). Item: `unitKerja`→`bagian`, `tmtDinas`→`tmtPangkatPertama`, `catatan` dihapus, bertambah `nivelering`. Tanggal lahir, agama, status pernikahan **tidak** ada di daftar |
| `GET /personel/:id` (R5H27) | Item bertambah `tanggalLahir,tanda,agama,pangkatPertama,pangkatPertamaLabel,tmtPangkatTerakhir,tmtMds,tmtPangkatPerwira,dikpolPertama,dikbangAkhir,dikum,tmtKgb,kgb,tandaKehormatan,sl8,sl16,sl24,sl25,sl32,statusPernikahan` + turunan `tahunDikpol`, `lamaDinas` (SQL, `HARI_INI` WIB), `saranTanggalPensiun` (lahir + 60 tahun, K32) |
| `POST`/`PATCH /personel[/:id]` (R5H27) | Badan: `{nrp,nama,jenis,pangkat,jabatan,nivelering,bagian,tmtPangkatPertama,tanggalPensiun,status,tanggalLahir,tanda,agama,pangkatPertama,tmtPangkatTerakhir,tmtMds,tmtPangkatPerwira,dikpolPertama,dikbangAkhir,dikum,tmtKgb,kgb,tandaKehormatan,sl8,sl16,sl24,sl25,sl32,statusPernikahan}` (+`version` pada PATCH). Kunci `unitKerja`/`tmtDinas`/`catatan` → 400 `invalid_body`. `jabatan`/`bagian` wajib nama master atau sama dengan nilai lama → 400 `pilihan_tidak_dikenal`. Enumerasi (persis, peka huruf): `tanda` `Polki`\|`Polwan`\|`PNS Wanita`, `agama` `Islam`\|`Kristen`\|`Katolik`\|`Hindu`\|`Buddha`\|`Konghucu`, `sl*` `Ada`\|`Sudah`, `statusPernikahan` `Menikah`\|`Belum menikah` (semua boleh kosong; impor menerima varian huruf besar dan menormalkannya). Tanggal 1940–2100. PATCH tidak menyentuh kolom `catatan`. **K32 (2026-12-03):** `tanggalPensiun` kosong + `tanggalLahir` terisi → server mengisi lahir + 60 tahun (tanggal persis; 29 Feb → 28 Feb bila tahun tujuan bukan kabisat); `tanggalPensiun` yang dikirim (koreksi manual) selalu dipakai apa adanya |
| `GET /pensiun/alert`, `POST /pensiun/alert/tinjau` (R5H27) | Tahap hanya untuk status `Aktif`; item personel berbentuk baru |
| `GET /dashboard` (R5H27…R5H32) | `totals.mpp` diganti `totals.tidakAktif`; bertambah `totals.cutiMenunggu`. `layananMenunggu`/`pembinaanLewatTenggat` tetap dikirim. `aktivitas` memuat event `impor` dan `konversi_status` |
| Karier `/karier*` (R5H28) | `usulan.unitKerja`/`terapkan.unitKerja`/`personel.unitKerja` → `bagian` (riwayat `diterapkan` lama dinormalkan saat dibaca). Jabatan/bagian usulan wajib nama master (K28). Syarat personel `Aktif` |
| Diklat `/diklat*`, Kompetensi (R5H29) | Peserta: `unitKerja`→`bagian`. Syarat/tahap hanya personel `Aktif` |
| Cuti `/cuti*` (R5H30) | Syarat `Aktif` (409 `personel_tidak_aktif` tetap) |
| Kesejahteraan `/kesejahteraan*` (R5H30) | Syarat `Aktif`; `statusUsulan` selalu `null`; `terapkan` pada `selesai` → 400 `invalid_input` (K42). Jenis `MPP` tetap sah (data lama) |
| Kinerja `/kinerja*` (R5H31) | Syarat `Aktif` |
| Laporan `/laporan/ringkasan` (R5H32) | `personel.mpp`→`personel.tidakAktif`; `personel.perUnit`→`personel.perBagian` (`Lainnya (n bagian)`); hitungan aktif = `Aktif` |
| Ekspor `/laporan/ekspor/personel` (R5H32) | Header `NRP/NIP;Nama;Jenis;Pangkat/Golongan;Jabatan;Nivelering;Bagian;TMT pangkat pertama;Pangkat pertama;TMT pangkat terakhir;Dikum;Dikbang akhir;Tanggal pensiun;Status`. Tanggal lahir, agama, status pernikahan tidak diekspor |
| Ekspor `/pensiun`, `/karier` (R5H32) | Header "Unit kerja" → "Bagian" / "Usulan bagian" |
| `/subbagsumda/opsi-dropdown/` (R5H8), `/admin/master/:set` (R5G12) | Aditif: set `sumda-jabatan`, `sumda-bagian`; hapus dari admin diblokir (409) selama dipakai personel |

Kode galat baru: 400 `bukan_xlsx`, `sheet_tidak_ditemukan` (+`sheets`), `kolom_wajib_hilang`, `kolom_ganda`,
`pilihan_tidak_dikenal`, `one_file_required`, `invalid_file_type`; 409 `berkas_berubah`, `pratinjau_kedaluwarsa`,
`master_bentrok`, `code_in_use`, `duplicate`; 413 `file_too_large`, `terlalu_banyak`. `EXTRA_GALAT` (`umum.js`) = `id,sheets`.

Audit: `subbagsumda.personel.impor` (subject = sidik berkas; metadata `{baru,berubah,sama,galat,baris}`, tanpa NRP/nama),
`subbagsumda.personel.impor_create` / `.impor_update` per baris yang ditulis (metadata `{status}` / `{fields,version}`;
kunci terpisah agar tidak membanjiri Aktivitas terakhir, K39),
`subbagsumda.personel.opsi.{create,update,delete}`, dan `subbagsumda.personel.konversi_status` (migrasi 075, hitungan saja).
Pratinjau dan 4xx tidak diaudit.

**Rollback.** Go pensiun; rollback = image `pre-r5h33`. Kode lama tetap start di atas skema 075, tetapi personel
`Tidak aktif` tidak bisa disunting lewat form lama dan status MPP/Pensiun/Nonaktif ditolak CHECK (400). Konversi status 075
satu arah: rollback penuh butuh restore `pg_dump` sebelum `--migrate`. Rinciannya di dokumen rilis § Rencana Implementasi 3.

## R5H34 — Subbagsumda: Animo SIP (impor terpisah) + Prediksi & Rekap UKP (2026-12-04, EXPRESS SAJA)

**+R5H42 (nilai berubah):** aturan UKP mengikuti Pedoman Cek UKP, periode 1 Jan/1 Jul "pada atau setelah", enum `cabang` `dikum_s2` → `s2_non_dinas`, field aditif eselon/pendidikan. "Persis Excel" (K2) dicabut — DEVIATIONS C22. Lihat § R5H42.

Migrasi `077_sumda_animo_ukp.sql` (tabel `sdl_sumda_animo`, `sdl_sumda_dsp`; **tanpa permission baru**); rancangan
`docs/R5H34-SUMDA-ANIMO-SIP-UKP.md` (K1–K45); uji `verify/r5h34-sumda-animo-ukp.js`, pembanding Excel
`verify/r5h34-pembanding-excel.js` (K37), skenario keamanan x14. Guard operasional (**O**). Hak: `R`/`C`/`U` =
`subbagsumda.personel.read`/`.create`/`.update`; `E` = `subbagsumda.laporan.export` (pola PERMIT_SQL `umum.js`; Superadmin
403 termasuk GET). Validasi strict: kunci query asing dan kunci item asing → 400 `invalid_input`; kunci body asing di tingkat atas → 400 `invalid_body` (aturan umum Sumda); semua respons `no-store`.
Prediksi UKP dan tahun animo **dihitung saat dibaca** (K12), tidak disimpan.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/api/v1/subbagsumda/animo` | R | Query `q,pangkat∈BRIPDA…AIPTU,dikum∈SD…S3\|kosong,tahun,kecocokan,page,size∈{5,10,50,100}` → `{items:[{id,nrp,nama,pangkat,pangkatLabel,jabatan,tmtPangkat,dikumAkhir,riwayatDikum[],tahunMemenuhi,tahunAnimo,keterangan,kecocokan}],total,page,size,tahunIni,dari}`. `keterangan` ∈ `ok`\|`langsung`\|`tanpa_aturan`\|`data_kurang`; `kecocokan` ∈ `cocok`\|`belum_di_master`\|`pangkat_berbeda` (JOIN NRP di SQL, K19). `tahun` ∈ `dari…dari+7` (filter tampilan atas `tahunAnimo`); `dari` = tahun berjalan WIB + 1 |
| GET | `/api/v1/subbagsumda/animo/rekap` | R | `?dari=` (bawaan tahun berjalan + 1; rentang tahun berjalan … +10, di luar → 400) → `{dari,tahun[8],baris:[{pangkat,pangkatLabel,perTahun[8],total}],total:{perTahun[8],total},diLuar:{tanpaAturan,dataKurang,setelahRentang},tahunIni,catatan[]}`. Baris BRIGPOL/BRIPKA/AIPDA/AIPTU; kolom pertama **kumulatif** (Excel) |
| GET | `/api/v1/subbagsumda/animo/impor/contoh` | C **dan** U | `.xlsx` `contoh-impor-animo-sip.xlsx`: sheet `ANIMO SIP` (judul + satu baris contoh) + sheet `Petunjuk` |
| POST | `/api/v1/subbagsumda/animo/impor?mode=pratinjau[&sheet=]` | R, C dan U | Hak (termasuk R, review D1: pratinjau memperlihatkan data tersimpan) dicek **sebelum** body dibaca. multipart `file` (.xlsx ≤ 5 MB, ≤ 5.000 baris → 413). Sheet bawaan `ANIMO SIP` → 200 `{sidik,harap,sheet,sheets[],kolom:{dikenali[],diabaikan[],riwayat:{dari,sampai}\|null},ringkasan:{baris,baru,berubah,sama,hilang,tertahan,galat},galat[≤1.000],galatTerpotong,perubahan[≤50],hilang:[{nrp,nama}][≤50],belumDiMaster}`. **Tidak menulis DB** |
| POST | `/api/v1/subbagsumda/animo/impor?mode=simpan&sidik=<64hex>&harap=<baru>.<berubah>.<sama>.<hilang>.<galat>.<jejak16hex>[&sheet=]` | R, C dan U | Berkas yang sama → 200 `{baris,baru,berubah,sama,hilang,tertahan,galat}`. **Ganti utuh** dalam satu transaksi (K7): baris hilang dihapus fisik; NRP yang barisnya galat = **tertahan** (tidak diubah/dihapus, K29). 409 `berkas_berubah` / `pratinjau_kedaluwarsa` (juga bila `jejak` — SHA-256 `id:version` baris yang akan dihapus/diubah — berbeda walau jumlahnya sama, review D2); 400 `tidak_ada_baris_sah`. Audit satu event `subbagsumda.animo.impor` (hitungan saja) |
| GET | `/api/v1/subbagsumda/ukp` | R | Query `tahun,pangkat∈IPDA…AKBP,bagian,keterangan,page,size∈{5,10,50,100}` → `{items:[{id,nrp,nama,pangkat,pangkatLabel,bagian,dikbangAkhir,dikum,cabang,dasarMdp,mdp,mddp,tmtBerikutnya,tahunBerikutnya,pangkatTujuan,keterangan,kurang[]}],total,page,size,ringkasan:{ok,tidakBisa,dataKurang},tahunIni}`. Sumber: Master Personel Aktif non-PNS. `keterangan` ∈ `ok`\|`tidak_bisa`\|`data_kurang`. Tanpa kolom pribadi |
| GET | `/api/v1/subbagsumda/ukp/rekap` | R | `?dari=` (aturan sama dengan rekap animo) → `{dari,tahun[4],baris:[{transisi,asal,tujuan,tujuanLabel,rill,dsp,dspVersion,selisih,perTahun:[{tahun,ukp,pensiun,selisih}]}],catatan:{tanpaTanggalLahir,lewatUsiaPensiun,pensiunBedaKoreksi,dataKurangUkp,tidakBisaUkp},aturan:[{kode,teks}×7],tahunIni}`. `dsp`/`selisih` `null` bila DSP belum diisi. ± = ± tahun sebelumnya + UKP − PENSIUN (**K17, menunggu konfirmasi pengguna**). PENSIUN = lahir + 60 per tahun, agregat SQL. Satu snapshot REPEATABLE READ |
| PUT | `/api/v1/subbagsumda/ukp/dsp` | C dan U | Hak dicek **sebelum** body dibaca. `{items:[{pangkat∈IPTU\|AKP\|KOMPOL\|AKBP\|KOMBES,jumlah 0–100.000 bulat,version}]}` 1–5 item tanpa duplikat; `version` 0 = belum ada → 200 `{dsp:[{pangkat,jumlah,version,updatedAt}]}`. Satu saja usang → 409 `version_conflict`, semuanya batal. Audit `subbagsumda.ukp.dsp` `{pangkat,lama,baru,version}` per pangkat yang berubah |
| GET | `/api/v1/subbagsumda/laporan/ekspor/{ukp,ukp-rekap,animo,animo-rekap}` | E + R | Route R5H32 yang sudah ada; modul memakai hook `ambil()` (K26). Kolom tahun rekap mengikuti `dari`. Tanpa kolom pribadi |

**Endpoint lama yang berubah (aditif):** `GET /personel/capabilities` + `canImportAnimo` (R∧C∧U), `canEditDsp` (C∧U); `canImport` R5H33 kini juga menuntut R (review D1);
`GET /dashboard` + `totals.ukpTahunDepan` (perwira `ok` dengan TMT berikutnya di tahun depan), `totals.animoTahunDepan`
(kolom pertama rekap animo tahun depan); `GET /laporan/capabilities` + 4 modul.

**Kode galat baru:** 400 `tidak_ada_baris_sah`; galat baris pratinjau `pangkat_bukan_bintara`, `riwayat_terlalu_panjang`
(riwayat > 16 kolom, K45). Sisanya dipakai ulang dari R5H33.

**Pembaca berkas.** Judul dicari di 10 baris pertama: `NRP`/`NRP/NIP`, `NAMA`, `PANGKAT`, `TMT PANGKAT`, `DIKUM AKHIR`
wajib (sel TMT/dikum boleh kosong → `data_kurang`, K30); `JABATAN` opsional; `NO` diabaikan. Riwayat dikum = kolom
berjudul `DIKUM` dan kolom tanpa judul di kanannya sampai kolom berjudul berikutnya, ≤ 16 (K45); judul di kanan blok
(tabel ringkasan Excel) tidak dibaca. Baris tanpa NRP dan nama dilewati. NRP ganda → semua barisnya `nrp_ganda`.

Golden harness tidak berubah (tidak ada permission baru; path baru tidak direkam). **Rollback:** image sebelum R5H34;
kode lama tetap start di atas skema 077 (hanya tabel baru). Go tidak mengenal path ini (Caddy tidak punya route ke Go).

## R5H36 — Subbagsumda: Pengadaan barang dan jasa (2026-12-04, EXPRESS SAJA)

Migrasi `076_sumda_pengadaan.sql` (tabel `sdl_sumda_pengadaan_nomor`, `sdl_sumda_pengadaan`, `sdl_sumda_pengadaan_dokumen`,
`sdl_sumda_pengadaan_riwayat`; permission `subbagsumda.pengadaan.read`/`.manage`); rancangan `docs/R5H36-SUMDA-PENGADAAN.md`;
alur mengikuti mockup pemilik `docs/reference/sumda-pengadaan.html`; uji `verify/r5h36-sumda-pengadaan.js` (90/90).
Guard operasional (**O**). Hak: `R` = `read` **atau** `manage`, `M` = `manage`, pada grant `subbagsumda` (pola PERMIT_SQL
`umum.js`; Superadmin 403). Validasi strict (kunci asing → 400); semua respons `no-store`. Prefix `/api/v1/subbagsumda/pengadaan`.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canManage,canExport,ambangHari:14,maksLampiran:10,opsi:{jenis[],status[],tahap:[{kode,label}],jenisDokumen:[{kode,label}]}}`. `canExport` = `canRead` |
| GET | `/ringkasan` | R | Tanpa query. Satu snapshot REPEATABLE READ: `hariIni` (WIB), `total{paket,nilai}`, `aktif`, `perluPerhatian`, `mendekati`, `selesai{jumlah,persen}`, `perStatus`, `perTahap`, `tenggat{lewat,h7,h14,lebih}`, `ketepatan`, `tren` (6 bulan menurut **tanggal mulai**), `tindakLanjut` (≤ 10, `alasan` ∈ `tertunda`\|`lewat_target`\|`mendekati`). `nilai` = string digit |
| GET | `/` | R | Query `q,status,jenis,tahap,bulan(YYYY-MM, tanggal mulai),perhatian(=1),page,size∈{10,25,50,100}` → `{items,total,page,size}`. "Perhatian" = `Tertunda` atau lewat target (belum Selesai/Dibatalkan) |
| GET | `/ekspor.csv` | R | Filter sama dengan daftar (tanpa page/size), ≤ 20.000 baris (413 `terlalu_banyak`). Header `Nomor Paket;Nama Paket;Referensi REN;Jenis;Nilai;Penanggung Jawab;Penyedia;Mulai;Target;Tahap;Progres Fisik;Status;Serah Terima`; BOM, `;`, sel berawalan `= + - @` diberi `'`. Audit `subbagsumda.pengadaan.export` ditulis **sebelum** berkas dikirim (gagal → 503) |
| GET | `/dokumen` | R | Register dokumen lintas paket: `q,jenis,page,size` → `{items:[{id,paketId,paketNomor,paketNama,nama,nomor,jenis,jenisLabel,tanggal,berkas:{filename,size}\|null}],total,page,size}` |
| POST | `/` | M | `{nama,referensiRen,jenis,nilai,penanggungJawab,penyedia,tanggalMulai,targetSelesai,catatan}` → 201 `{item}`. Nomor `ADA-YYYY-NNN` (tahun registrasi WIB, tanpa celah, tidak dipakai ulang). **Referensi REN wajib** (2–200). `nilai` string digit (bilangan bulat aman juga diterima) < 10^15. Target < mulai → 400 `target_sebelum_mulai` |
| GET | `/:id` | R | `{item,dokumen[],riwayat[] (≤ 200),riwayatTerpotong}` |
| PATCH | `/:id` | M | Badan sama dengan POST + `version`; 409 `version_conflict`. Status/tahap/fisik tidak diubah di sini. Paket `Dibatalkan` dengan catatan < 3 karakter → 400 `alasan_wajib` (catatan = alasan batal). Paket Selesai tetap boleh disunting (mockup) |
| POST | `/:id/progres` | M | **Diubah R5H51 (lihat R5H51 bagian B):** kini tanpa `tahap`/`fisik` (400). Rumusan asli: `{tahap 0–3, fisik 0–100, status, catatan, version}`. `status=Selesai` → 400 `selesai_wajib_serah_terima`; `Dibatalkan` tanpa alasan ≥ 3 → 400 `alasan_wajib`. Catatan menggantikan catatan paket (mockup). Paket Selesai **boleh dibuka kembali** lewat jalur ini (tanggal serah terima dikosongkan; UI meminta konfirmasi). Audit `.progres` atau `.batal` |
| POST | `/:id/serah-terima` | M | `{tanggal,catatan≥3,version}`. Dibatalkan → 409 `status_tidak_sesuai`; fisik ≠ 100 → 409 `fisik_belum_100` (**diubah R5H51:** kini 409 `tahap_belum_selesai`, lihat R5H51 bagian B); tanpa dokumen `SERAH_TERIMA` ber-PDF → 409 `bast_wajib`; tanggal > hari ini WIB → 400 `tanggal_masa_depan`; < mulai → 400. Sukses: tahap 4, Selesai |
| POST | `/:id/dokumen` | M | `{nama,nomor,jenis(kode),tanggal}` → 201 `{item:{id}}`; ≤ 50 per paket (409 `batas_dokumen`). Juga diterima pada paket Selesai (mockup tidak membatasi; hanya hapus yang diblokir) |
| POST | `/:id/dokumen/:dokId/berkas` | M | → 201 `{id,sha256}`. Dokumen bukan milik paket ini → 404. multipart satu PDF ≤ 5 MB (413 `file_too_large`); hak diperiksa **sebelum** body dibaca; satu berkas per dokumen (409 `berkas_sudah_ada`); ≤ 10 PDF per paket (409 `batas_lampiran`). Disegel `SDL_EVIDENCE_KEY` (mode db) atau objek RustFS `sd-pg/` (mode s3) |
| GET | `/:id/dokumen/:dokId/berkas` | R | PDF `inline`; objek diambil setelah query ber-RBAC; dokumen paket lain → 404. Audit `.berkas.download` |
| DELETE | `/:id/dokumen/:dokId` | M | Paket Selesai → 409 `status_tidak_sesuai`. Paket tidak pernah dihapus |

Audit: `subbagsumda.pengadaan.{create,update,progres,batal,serah_terima,dokumen.add,berkas.add,berkas.download,dokumen.delete,export}`
(metadata whitelist; tanpa nama paket/penyedia). Riwayat per paket (`sdl_sumda_pengadaan_riwayat`) disusun server.
Endpoint lama tidak berubah. Golden harness 127/128 (daftar permission/role) berubah karena dua permission baru: rekam ulang oleh pemilik.

**Rollback.** Image sebelum R5H36. Kode lama tetap start di atas skema 076 (hanya tabel baru); data pengadaan tetap di DB.

## R5H37 — Subbagsumda: NRP dan NIP dipisah (2026-12-06, EXPRESS SAJA)

Migrasi `078_sumda_personel_nrp_nip.sql`: kolom `nip` baru, `nrp` boleh NULL, CHECK `sdl_sumda_personel_nomor_check`
(tepat satu terisi), indeks unik `sdl_sumda_personel_nip_aktif_idx` (personel belum diarsipkan). Data lama: jenis `PNS` →
`nip` apa adanya (`version+1`), selainnya tetap `nrp`. Rancangan `docs/R5H37-SUMDA-NRP-NIP.md` (K1–K11, R1–R11);
uji `verify/r5h37-sumda-nrp-nip.js`, skenario keamanan `x16`. **Tanpa endpoint dan permission baru**; hak tidak berubah.

**Perubahan kontrak yang disengaja (aturan kontrak no. 1).** Dua yang TIDAK kompatibel mundur:
(a) `nrp` bernilai `''` untuk personel ber-NIP (sebelumnya NIP ada di `nrp`); (b) satu kolom CSV `NRP/NIP` menjadi dua
kolom `NRP;NIP` (posisi kolom sesudahnya bergeser). Sisanya aditif: kunci `nip` di setiap objek personel, body lama
yang hanya berisi `nrp` tetap sah.

| Endpoint | Perubahan |
|---|---|
| GET `/subbagsumda/personel`, `/personel/:id`, `/pensiun/alert`, `/dashboard` | Item + `nip` (`''` bila kosong); `nrp` = NRP saja. `q` juga mencari `nip` |
| POST, PATCH `/subbagsumda/personel[/:id]` | Body menerima `nip`. **Tepat satu** dari `nrp`/`nip` tidak kosong, selain itu 400 `invalid_input`. Nomor BARU: NIP `^[0-9]{18}$`, NRP `^[0-9]{8,18}$` (ASCII); nomor lama yang tersimpan dan tidak diubah boleh tetap tidak standar. 409 `duplicate_nip` (baru) / `duplicate_nrp`; 409 `nomor_beda_kolom` (baru, pemilik 2026-12-06) bila nomor yang sama tersimpan di kolom LAIN milik personel aktif lain (respons hanya kode galat). Mengirim `nrp` saja atas personel ber-NIP memindahkan nomornya ke NRP (dijaga `version`; migrasi menaikkan `version` baris PNS) |
| POST `/subbagsumda/personel/impor` | Judul `NRP` → nrp, `NIP` → nip, `NRP/NIP` → kolom campur. Kolom campur (atau `NRP` tanpa `NIP`): PNS → NIP, selainnya → NRP; nomor 18 digit di luar PNS tetap `jenis_tidak_konsisten`. Kolom `NIP` ada → nomor apa adanya, tanpa cek jenis. `NRP/NIP` bersama `NRP`/`NIP` → 400 `kolom_ganda`; tanpa satu pun kolom nomor → 400 `kolom_wajib_hilang`. Galat baris baru: `nip_tidak_sah`, `nip_ganda`, `nip_terarsip`, `nomor_ganda` (dua kolom terisi), `nomor_kosong`, `nomor_beda_kolom` (nomor tersimpan di kolom lain — tidak dipindah diam-diam); nomor yang sama di dua baris berkas — juga bila sekali di kolom NRP dan sekali di kolom NIP — memberi `nrp_ganda`/`nip_ganda` pada semua barisnya; `nrp_tidak_sah` kini juga untuk NRP baru yang bukan 8–18 angka. Sel ANGKA > 15 digit → galat (presisi Excel hilang). `galat[]`/`perubahan[]`: `nrp` = nomor yang terisi (nama kunci lama) + `nomorJenis` `'NRP'`\|`'NIP'`. `kolom.opsionalHilang` tidak memuat kolom nomor |
| GET `/subbagsumda/personel/impor/contoh` | Judul `NRP` dan `NIP` terpisah; sheet Petunjuk menjelaskan kolom campur |
| GET `karier`, `cuti`, `diklat/:id` (peserta), `kompetensi`, `kesejahteraan`, `kinerja`, `aset` (`penanggungJawab`), `arsip`, `ukp` | Objek personel + `nip` (`penanggungJawab` teks: `nip: null`). `q` karier/cuti/kompetensi/kesejahteraan/kinerja juga mencari `nip` |
| GET `/laporan/ekspor/{personel,pensiun,karier,kompetensi,cuti,kesejahteraan,kinerja,ukp}` | `NRP/NIP` → `NRP;NIP` |
| GET `/laporan/ekspor/diklat`, `/arsip` | `NRP/NIP peserta` → `NRP peserta;NIP peserta`; `NRP/NIP personel` → `NRP personel;NIP personel` |
| GET `/laporan/ekspor/animo`, `/subbagsumda/animo` | **Tidak berubah** (K11): kecocokan Animo tetap JOIN pada `nrp`; personel ber-NIP = `belum_di_master` |

Audit: perubahan personel memuat nama field `nip` di `fields` (tanpa nilai); migrasi menulis satu event
`subbagsumda.personel.pisah_nip` `{pindah,tidakStandar}` (hanya bila ada PNS), tampil di aktivitas dashboard tanpa
`personelId`. Golden harness tidak berubah (registry harness Sumda hanya `/subbagsumda/registry*`).

**Rollback.** Image R5H34–R5H36 **tidak** aman di atas skema 078: PNS tampil `nrp: null`, PATCH PNS 400, dan impor lama
menduplikasi personel PNS. Jalur baku = maju-perbaiki; jalan darurat = `BALIK_078` (`src/migrations/balik-078.js`)
lewat psql sebelum pengguna masuk. Runbook di dokumen rilis § Rencana Implementasi 3.

## R5H42 — Subbagsumda: UKP lanjutan (pedoman, UKP bintara, syarat eselon, daftar periksa berkas) (2026-12-08, EXPRESS SAJA)

Migrasi `085_sumda_ukp_lanjutan.sql`:
- lima kolom baru di `sdl_sumda_personel`: `dikum_status` (`''`\|`Dinas`\|`Non Dinas`), `dikum_akreditasi` (`''`\|`A`\|`B`\|`C`), `dikjur`
  (≤ 100), `percepatan_dikjur_dipakai`, `percepatan_ijazah_dipakai` (boolean, bawaan `false`);
- tabel `sdl_sumda_ukp_berkas` (satu checklist per personel per periode, `version`, snapshot `golongan`/`pangkat`) dan
  `sdl_sumda_ukp_berkas_item` (kode `p01`–`p12` / `b01`–`b11`, status `ada`\|`belum`\|`tidak_perlu`, catatan ≤ 200);
- **tanpa permission baru** dan **tanpa kolom eselon** (syarat eselon dibaca dari `nivelering`, M3).

Rancangan `docs/R5H42-SUMDA-UKP-LANJUTAN.md` (K1–K12, R1–R24, M1–M4). Uji `verify/r5h42-sumda-ukp-lanjutan.js`, pembanding
`verify/r5h34-pembanding-excel.js` (semua selisih harus punya sebab), skenario keamanan `x21`. DEVIATIONS **C22** (aturan
"persis Excel" R5H34 K2 dicabut, dicatat sebelum kode).

Guard operasional (**O**), pola PERMIT_SQL `umum.js`, Superadmin 403. `R`/`U` = `subbagsumda.personel.read`/`.update`,
`E` = `subbagsumda.laporan.export`. Validasi strict. Baca berjalan dalam transaksi `REPEATABLE READ READ ONLY` dengan
`statement_timeout` 5 s. Cakupan calon: Polri Aktif tidak terarsip (`POLRI_SQL` R5H40), perwira IPDA–AKBP, bintara BRIPDA–AIPDA.

**Nilai `/ukp` dan `/ukp/rekap` berubah (bentuk tetap kecuali yang ditandai aditif):**
- aturan MDP/MDDP mengikuti Pedoman Cek UKP (tabel per pangkat dan cabang pendidikan; rincian `docs/R5H42…` § 1.1);
- `tmtBerikutnya` = periode 1 Januari / 1 Juli **pada atau setelah** max(MDP, MDDP) (dulu pembulatan Excel Jan–Feb/Mar–Agu/Sep–Des);
- enum `cabang`: `dikum_s2` dihapus, `s2_non_dinas` ditambah (konsumen satu-satunya: frontend R5H34, dirilis bersama);
- `aturan[]` rekap = kode `p1`–`p6`, `d`, `e`, `g`;
- **cakupan (R23):** personel ber-`jenis` kosong tetapi ber-NIP kini dianggap PNS (`POLRI_SQL`, sama dengan R5H40 R1), jadi
  keluar dari `/ukp`, `/ukp/rekap` (RILL dan UKP), dan ekspor `ukp`/`ukp-rekap`. Dulu hanya `jenis = 'PNS'` yang dikeluarkan.

| Method | Path (prefix `/api/v1/subbagsumda/ukp`) | Hak | Catatan |
|---|---|---|---|
| GET | `/` | R | **Aditif:** per item `dikumStatus`, `dikumAkreditasi`, `nivelering`, `kurangPendidikan[]` (`dikumStatus`\|`dikumAkreditasi`; terpisah dari `kurang[]` yang tetap berarti "tanggal tidak bisa dihitung"), `eselon` (hasil `normEselon`, `null` bila tidak dikenal), `eselonMinimal`, `syaratEselon` (`memenuhi`\|`belum`\|`kosong`\|`tidak_dikenal`\|`null` bila tidak ada syarat). `ringkasan.pendidikanKurang`. Syarat eselon **tidak** menggeser tanggal |
| GET | `/bintara` | R | Query `tahun`, `pangkat∈BRIPDA…AIPDA`, `bagian`, `keterangan∈ok\|data_kurang`, `page`, `size∈{5,10,50,100}` → `{items:[{id,nrp,nip,nama,pangkat,pangkatLabel,bagian,dikum,dikumAkreditasi,dikjur,pangkatTujuan,mddp,tmtReguler,percepatan:{dikjur,ijazah,bulan},tmtPercepatan,keterangan,kurang[],tahunReguler,tahunPercepatan}],total,page,size,ringkasan:{ok,dataKurang,berhakPercepatan},tahunIni}`. `tahun` cocok dengan tahun reguler **atau** tahun dengan percepatan. Percepatan: Dikjur terisi = 6 bulan, ijazah S1–S3 akreditasi A/B = 12 bulan, maks 18; yang ditandai "sudah dipakai" di Master tidak dihitung |
| GET | `/bintara/rekap` | R | `?dari=` → `{dari,tahun[4],baris:[{transisi,asal,tujuan,asalLabel,tujuanLabel,perTahun:[{tahun,reguler,percepatan}]}],catatan:{dataKurang},aturan[b1–b3],tahunIni}`. Tanpa RILL/DSP |
| GET | `/berkas` | R | Query `periode` (bawaan: periode berikutnya WIB; selainnya wajib `YYYY-01-01`/`YYYY-07-01`, 2000–2100), `golongan∈perwira\|bintara`, `kelengkapan∈lengkap\|belum`, `q` (nama/NRP/NIP, ≤ 100), `page`, `size` → `{periode,items:[{personel:{id,nrp,nip,nama,pangkat,pangkatLabel,bagian},golongan,sumber∈prediksi\|manual,tmtPrediksi,ringkas:{ada,belum,tidakPerlu,kosong,lengkap},berkasVersion}],ringkasan:{calon,lengkap,belum,terlewat},total,page,size}`. Calon = prediksi jatuh di periode itu + checklist yang sudah dibuka untuk periode itu (tetap tampil walau personelnya kemudian bukan calon lagi, selama belum terarsip; `sumber: manual`). `terlewat` = calon `ok` yang tanggal prediksinya sebelum periode (R20) |
| GET | `/berkas/:personelId` | R | `?periode=` → `{item:{personel,periode,golongan,pangkat,items:[{kode,label,terkunci,status∈''\|ada\|belum\|tidak_perlu,catatan}],version,karierUkp:[{id,status}]}}`. `version 0` = belum ada. `p12` (beladiri) terkunci `tidak_perlu` untuk PAMEN. 400 `bukan_calon_ukp` bila bukan calon dan belum punya checklist; 404 bila tidak ada/terarsip/bukan UUID |
| PUT | `/berkas/:personelId` | U (diperiksa **sebelum** body dibaca) | `?periode=` wajib. Body strict `{items:[{kode,status,catatan?}] (1–jumlah butir), version}`. `version 0` membuat checklist (`ON CONFLICT DO NOTHING` → 409 bila sudah ada), selainnya pembaruan bersyarat versi. Butir yang tidak dikirim tidak berubah; butir tanpa kunci `catatan` mempertahankan catatan lamanya (R12, review S1). Checklist yang sudah ada memakai snapshot pangkat (R16) dan tetap boleh diubah walau personelnya bukan calon lagi (naik ke KOMBES, Tidak aktif, PNS) selama belum terarsip (review S2). Galat: 400 `invalid_input` (kode di luar golongan, `p12` PAMEN ≠ `tidak_perlu`, kode ganda, status asing, catatan berkarakter kontrol/zero-width/bidi, > 200); 400 `bukan_calon_ukp` (bukan calon **dan** belum punya checklist periode itu); 404; 409 `version_conflict`; body melebihi batas SUMDA → 400 `invalid_body`. Hasil 200 `{item}`; pemanggil tanpa R hanya menerima `{version}` (R19) |

**Endpoint lama yang berubah (aditif):**

| Endpoint | Perubahan |
|---|---|
| POST, PATCH `/subbagsumda/personel[/:id]`; GET `/personel/:id` | Lima isian opsional `dikumStatus`, `dikumAkreditasi`, `dikjur`, `percepatanDikjurDipakai`, `percepatanIjazahDipakai` (boolean ketat). Pada PATCH, kunci yang **absen** mempertahankan nilai lama (R12), jadi formulir lama tidak mengosongkannya. Kunci `eselon` ditolak (tidak ada) |
| POST `/subbagsumda/personel/impor` | Kolom opsional `STATUS DIKUM`/`STATUS PENDIDIKAN`, `AKREDITASI`/`AKREDITASI DIKUM` (`UNGGUL`→A, `BAIK SEKALI`→B, `BAIK`→C), `DIKJUR`; `ESELON` = alias `NIVELERING`. Nilai di luar daftar → `nilai_tidak_dikenal` |
| GET `/subbagsumda/personel/opsi` | + `ukp:{statusDikum,akreditasi,eselon}` (eselon = daftar Perkap 9/2016, M1) |
| GET `/subbagsumda/dashboard` | + `totals.ukpBerkasBelumLengkap` (= `ringkasan.belum` tab Berkas, periode bawaan). `ukpTahunDepan` dan angka ini dibaca sekali dalam transaksi `READ ONLY` bertimeout (R22) |
| GET `/subbagsumda/laporan/capabilities`, `/laporan/ekspor/:modul` | `modul` kini **20** kunci. Tipe filter baru `periode` (R17). CSV `ukp` + 5 kolom di akhir: `Status dikum;Akreditasi;Nivelering;Syarat eselon;Kurang data pendidikan` (R18). CSV `personel` + 3 kolom di akhir: `Status dikum;Akreditasi;Dikjur` |

Dua modul ekspor baru (hak R + E):
- `ukp-bintara`: filter `tahun`, `pangkat`, `keterangan`; header `NRP;NIP;Nama;Pangkat;Bagian;Dikum;Akreditasi;Dikjur;Pangkat tujuan;MDDP;TMT reguler;Percepatan (bulan);TMT dengan percepatan;Keterangan`.
- `ukp-berkas`: filter `periode` (kosong = periode berikutnya), `golongan`, `kelengkapan`; header `NRP;NIP;Nama;Pangkat;Bagian;Golongan;Periode;Sumber;TMT prediksi;Ada;Belum;Tidak perlu;Belum diisi;Kelengkapan`. **Tanpa catatan** (R5H32 K41).

**Audit.** `subbagsumda.ukp.berkas` dengan metadata `{periode,golongan,kode[],version}` saja; catatan tidak pernah masuk audit,
log, maupun badan galat (K12). Perubahan isian Master memakai `subbagsumda.personel.update {fields,version}` seperti biasa.

**Rollback.** Image sebelum R5H42 aman di atas skema 085 (`verify()` hanya memeriksa MANIFEST image yang berjalan):
- INSERT/PATCH/impor lama tidak menyentuh kolom baru; isinya tetap tersimpan;
- `/ukp` kembali ke nilai Excel (beri tahu pengguna bahwa tanggal "berbalik");
- `/ukp/bintara*`, `/ukp/berkas*` → 404, checklist tetap tersimpan; kartu dashboard tidak tampil.

Tidak ada migrasi balik. Frontend dikembalikan bersama image.

## R5H40 — Subbagsumda: Satyalancana Pengabdian (calon, register penerimaan, rekap) (2026-12-07, EXPRESS SAJA)

Migrasi `083_sumda_satyalancana.sql`:
- tabel `sdl_sumda_satyalancana` dan `sdl_sumda_satyalancana_riwayat`;
- permission `subbagsumda.sl.read` dan `subbagsumda.sl.manage`;
- grant: Operator, Staf, dan Kasubbag Sumda mendapat keduanya; Kabagrenmin mendapat `read`.

Rancangan ada di `docs/R5H40-SUMDA-SATYALANCANA.md` (K1–K14, R1–R12). Uji: `verify/r5h40-sumda-satyalancana.js` dan skenario keamanan `x19`. DEVIATIONS C20.

Guard operasional (**O**). Hak diperiksa lewat PERMIT_SQL `umum.js` dengan grant `subbagsumda`; Superadmin mendapat 403.
- `R` = `sl.read`, `M` = `sl.manage`. Keduanya **tidak** saling menurunkan.
- Validasi strict: kunci asing → 400.
- Baca (calon, rekap, register, detail) berjalan dalam transaksi `READ ONLY` dengan `statement_timeout` 5 s.

Prefix: `/api/v1/subbagsumda/satyalancana`.

**Rumus calon (K5/K10, R1/R3):**
- Patokan per 1 Juli tahun T.
- Dasar hitung = `TMT MDS`, atau `TMT pangkat pertama` bila MDS kosong.
- Cakupan: hanya personel Polri Aktif yang belum diarsip. `jenis` kosong dianggap PNS bila ber-NIP, selain itu Polri.
- Personel dihitung calon jenis N bila ketiganya terpenuhi:
  - dasar ≤ 1 Juli (T−N);
  - kolom `sl_N` Master kosong;
  - belum ada catatan aktif di register.
- Kategori `baru` bila dasar > 1 Juli (T−1−N); selain itu `tertunggak`.
- `Ada` dan `Sudah` di Master sama-sama dibaca "sudah".

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canManage,canExport: R∧laporan.export,jenis:[8,16,24,32],patokan:'07-01',tahunIni,opsi:{kategori:['baru','tertunggak']}}` |
| GET | `/calon` | R | Query `tahun` (2000–2100, bawaan tahun ini WIB), `jenis∈{8,16,24,32}`, `kategori∈{baru,tertunggak}`, `bagian`, `pangkat`, `q` (nama/NRP/NIP), `page`, `size∈{10,25,50,100}` → `{tahun,ringkas:{8:{baru,tertunggak},…,belumAdaTmt},items:[{personel:{id,nrp,nip,nama,pangkat,pangkatLabel,bagian,version},jenis,dasar:'tmt_mds'\|'tmt_pangkat_pertama',tanggalDasar,tanggalMemenuhi,kategori,masaDinasTahun (per 1 Juli T),tandaKehormatan,jenisLebihTinggiAda (R7),pensiunSebelumPatokan (R8),tanggalPensiun}],total,page,size}`. Satu baris per (personel, jenis). `ringkas` tidak terkena saringan |
| GET | `/rekap` | R | `?tahun=` (tahun tengah, bawaan tahun ini) → `{tahun:[t-1,t,t+1],perJenis:[{jenis,perTahun[3],total}],total:{perTahun[3],total},calon:{<jenis>:{baru,tertunggak}},belumAdaTmt,tanpaCatatanKep:{<jenis>:n},registerTanpaMaster:{<jenis>:n}}`. Penerimaan dihitung per tahun tanggal Kep, tanpa catatan yang diarsip. `tanpaCatatanKep` = `sl_N` Master terisi tanpa catatan aktif (mis. hasil impor Excel). `registerTanpaMaster` = ada catatan aktif tetapi `sl_N` Master kosong (R9) |
| GET | `/` | R | Register: `tahun` (tahun Kep), `jenis`, `bagian`, `q` (nama/NRP/NIP/nomor Kep), `page`, `size` → `{items:[{id,personelId,jenis,nama,nrp,nip,pangkat,pangkatLabel,bagian,kepNomor,kepTanggal,keterangan,version,createdAt,createdByName,updatedAt,updatedByName}],total,page,size}` |
| POST | `/` | M | Body `{personelId,jenis (angka 8/16/24/32),kepNomor (1–100),kepTanggal (1960–2100),keterangan (0–200)}` → 201 `{item,master:{sl,version}\|null}`. Dalam satu transaksi: baris personel dikunci (`FOR NO KEY UPDATE`), lalu `sl_N` Master diisi `Ada` **hanya bila masih kosong** (K7/R5; `Sudah`/`Ada` tidak ditimpa). `master` bernilai `null` bila Master tidak berubah. Nama/NRP/NIP/pangkat/bagian adalah snapshot Master. Galat: 404 `not_found` (personel tidak ada); 409 `personel_terarsip`; 400 `bukan_polri`; 400 `belum_memenuhi` (K11: dasar + N tahun > 1 Juli tahun Kep, berlaku hanya bila dasar ada; personel tanpa TMT tetap boleh dicatat, R3); 400 `kep_masa_depan` (review S1: tanggal Kep > hari ini WIB + 30 hari; diperiksa sebelum K11); 409 `duplicate_sl` (sudah ada catatan aktif untuk (personel, jenis), K12). Tanpa `personelVersion` (R12). **Review S2:** pemanggil tanpa `sl.read` hanya menerima `item: {id, version}` (tanpa nama/NRP/NIP/nomor Kep) |
| GET | `/:id` | R | `{item,personel:{sl,version}\|null,riwayat[≤200]{peristiwa:'catat'\|'koreksi'\|'arsip',fields,masterDiisi,oleh,pada},riwayatTerpotong}`. Id bukan UUID atau terarsip → 404 |
| PATCH | `/:id` | M | Body `{kepNomor,kepTanggal,keterangan,version}` → `{item}`; `personelId`/`jenis` tidak bisa diubah. Bila tanggal Kep berubah: 400 `kep_masa_depan` (S1); K11 dicek ulang bila tahun Kep berubah. 409 `version_conflict`. Master tidak disentuh. Tanpa `sl.read`: `item: {id, version}` (S2) |
| DELETE | `/:id?version=` | M | Arsip (204). Kolom `sl_N` Master **tidak** dikosongkan (K12); (personel, jenis) boleh dicatat lagi. 409 `version_conflict` |

**Endpoint lama yang berubah (aditif):**

| Endpoint | Perubahan |
|---|---|
| GET `/subbagsumda/dashboard` | + `totals.slCalon`: jumlah baris calon (baru + tertunggak) tahun berjalan (R4). Bernilai `null` tanpa `sl.read`. Dihitung dalam transaksi `READ ONLY` dengan `statement_timeout` 5 s (review S4) |
| GET `/subbagsumda/laporan/capabilities`, `/laporan/ekspor/:modul` | Dua modul baru, keduanya butuh hak `sl.read` + `laporan.export`. `modul` kini 18 kunci. Rincian modul ada di bawah tabel ini |
| POST, PATCH `/subbagsumda/personel[/:id]` | Tidak berubah. Kolom `sl8`…`sl32` tetap teks bebas; register hanya mengisi kolom yang kosong |

Dua modul ekspor baru:
- `satyalancana`:
  - filter `tahun` (tahun Kep) dan `jenis`;
  - header `NRP;NIP;Nama;Pangkat;Bagian;Jenis;Nomor Kep;Tanggal Kep;Keterangan`;
  - Keterangan ikut diekspor dan dinetralkan dari formula (R6, mengikuti preseden R5H39 R7).
- `satyalancana-calon`:
  - filter `tahun` (bawaan tahun ini WIB), `jenis`, `kategori`;
  - header `NRP;NIP;Nama;Pangkat;Bagian;Jenis;Dasar hitung;Tanggal dasar;Memenuhi syarat;Masa dinas per 1 Juli (tahun);Kategori;Jenis lebih tinggi sudah ada;Pensiun sebelum 1 Juli`.

**Audit dan riwayat.**
- Event `subbagsumda.satyalancana.{create,update,archive}`. Metadata memakai daftar putih `{fields,version,jenis,masterDiisi}`.
- Bila Master terisi, ditulis juga `subbagsumda.personel.update {fields:['sl<N>'],version}`, event yang sama dengan formulir Master.
- Nomor Kep dan keterangan tidak pernah masuk audit, riwayat, atau badan galat. Riwayat hanya mencatat nama field.
- Golden harness 127/128 (daftar permission/role) berubah karena dua permission baru. Rekam ulang oleh pemilik.

**Rollback.** Image sebelum R5H40 aman di atas skema 083, karena migrasinya hanya menambah tabel dan permission:
- register tetap tersimpan di DB;
- kolom `sl_N` yang sudah diisi `Ada` tetap terisi.

Selama rollback, build frontend R5H40 terdampak:
- layar Satyalancana mendapat 404 ("tidak tersedia");
- kartu "Calon Satyalancana" di dashboard kosong;
- modul ekspor `satyalancana`/`satyalancana-calon` hilang dari Laporan.

Rollback frontend bersama backend.

## R5H39 — Subbagsumda: KGB (jadwal, register KGB selesai, rekap, impor RAKAP) (2026-12-06, EXPRESS SAJA)

Migrasi `081_sumda_kgb.sql` (tabel `sdl_sumda_kgb`, `sdl_sumda_kgb_riwayat`; permission `subbagsumda.kgb.read`/`.manage`/`.impor`;
grant ke Operator/Staf/Kasubbag Sumda = ketiganya, Kabagrenmin = `read`). Nomor 081 karena 079 dicadangkan R5H15 dan 080 dipakai
R5H38 (branch terpisah). Rancangan `docs/R5H39-SUMDA-KGB.md` (K1–K14, R1–R14); uji `verify/r5h39-sumda-kgb.js`, skenario
keamanan `x18`. Guard operasional (**O**). Hak (PERMIT_SQL `umum.js`, grant `subbagsumda`; Superadmin 403): `R` = `kgb.read`,
`M` = `kgb.manage`, `I` = `kgb.impor`; **tidak** saling menurunkan. Validasi strict (kunci asing → 400). Prefix
`/api/v1/subbagsumda/kgb`.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canManage,canImport: R∧I,canExport: R∧laporan.export,ambangHari:90,bulanPensiun:6,siklusTahun:2,kgbMaksimal:'SUDAH MAKSIMAL',opsi:{status[],tanda[]}}` |
| GET | `/jadwal` | R | Dari Master (`tmt_kgb`/`kgb`), personel `Aktif` belum diarsip dan bukan `SUDAH MAKSIMAL`. Query `status∈{terlewat,jatuh_tempo,akan_datang,tercatat,belum_ada_tmt},bagian,pangkat,bulan(YYYY-MM),tanda∈{menjelang_pensiun,setelah_pensiun},q,page,size∈{10,25,50,100}` → `{ringkas:{<status>:n},items:[{personel:{id,nrp,nip,nama,jenis,pangkat,pangkatLabel,bagian,version},tmtKgb,mkg,kgb,sisaHari,status,sudahTercatat,menjelangPensiun,setelahPensiun,tanggalPensiun,usulan:{tmt,mkg,berikutnya,mkgBerikutnya}\|null}],total,page,size}`. `jatuh_tempo` = 0–90 hari (WIB); `tercatat` = ada register `(personel, tmt_kgb)`; `menjelang_pensiun` = TMT dalam 6 bulan terakhir sebelum pensiun; `ringkas` tanpa saringan |
| GET | `/rekap` | R | `?tahun=` (1950–2100, bawaan tahun ini WIB) → `{tahun:[t-1,t,t+1],kelompok:[{kode,baris:[{pangkatKode,label,perTahun[3],total}],subtotal}],total,tanpaSkGaji}`. Tahun = tahun SK gaji, atau TMT bila SK kosong. Kelompok PATI/PAMEN/PAMA/BINTARA/TAMTAMA (rank_group) lalu PEMBINA/PENATA/PENGATUR/JURU (golongan) |
| GET | `/impor/contoh` | I | `.xlsx` sheet `2025-2026` (judul) + `Petunjuk` |
| POST | `/impor?mode=pratinjau\|simpan[&sheet=&sidik=&harap=]` | R **dan** I | multipart `file` (.xlsx ≤ 5 MB, ≤ 5.000 baris). Hak diperiksa **sebelum** berkas dibaca. Sheet bawaan `2025-2026`; judul dicari di 10 baris pertama. Pratinjau → `{sidik,harap:'baru.berubah.sama.galat.<jejak16hex>',sheet,sheets,kolom,ringkasan{baris,baru,berubah,sama,galat,peringatan},galat[≤1000]{baris,nrp,nomorJenis,kode,kolom},peringatan[≤1000]{baris,nrp,nomorJenis,kode:'selisih_bukan_24_bulan',bulan},perubahan[≤50]{baris,nrp,nomorJenis,kolom:[{kolom,lama,baru}]}}` (gaji tampil di `perubahan`, R14). Galat baris: `nrp_tidak_sah`, `nip_tidak_sah`, `nomor_ganda`, `nomor_kosong`, `tanggal_tidak_sah`, `tmt_bukan_tanggal_1`, `mkg_tidak_sah`, `gaji_tidak_sah`, `gaji_turun`, `pangkat_tidak_dikenal`, `teks_terlalu_panjang`, `nama_tidak_sah`, `nilai_tidak_dikenal`, `belum_di_master`, `personel_terarsip`, `jenis_tidak_konsisten`, `kgb_ganda`, `nomor_ambigu` (review D2: nomor yang sama dipakai dua personel aktif, mis. NRP X = NIP Y; tidak menebak pemilik). Sel `PANGKAT` lewat `teks()` (review W1): karakter kendali, NUL, bidi, zero-width → galat baris. Klasifikasi pratinjau dalam transaksi `READ ONLY`, `statement_timeout` 10 s (review D4). Simpan: 409 `berkas_berubah`/`pratinjau_kedaluwarsa` (juga bila `jejak` — 16 hex pertama SHA-256 atas kunci baris baru `personel|TMT` serta `id:version` baris yang akan diubah dan yang sama — berbeda walau hitungannya sama, review D3; `harap` di luar format → 400 `invalid_input`), 400 `tidak_ada_baris_sah`; kunci `(personel, TMT)` → baru/berubah/sama (sel kosong tidak menghapus). **Master Personel tidak disentuh.** 400 `sheet_tidak_ditemukan {sheets}`/`kolom_wajib_hilang`/`kolom_ganda`/`bukan_xlsx`; 413 `file_too_large`/`terlalu_banyak` |
| GET | `/` | R | Register: `tahun` (SK gaji, atau TMT), `bagian`, `pangkat` (kode), `q` (nama/NRP/NIP/nomor SK gaji), `page`, `size` → `{items,total,page,size}`. Register dan `/rekap` dalam transaksi `READ ONLY`, `statement_timeout` 5 s (review D4) |
| POST | `/` | M | `{personelId,pangkatGolongan,bagian,tmt(tanggal 1),mkg 0–40,gajiLama,gajiBaru (bulat 1–1e9, baru ≥ lama),kepDari,kepNomor,kepTanggal,kepTmt,kepMkg,berikutnya(tanggal 1, > tmt; kosong bila sudahMaksimal),sudahMaksimal,skGajiNomor,skGajiTanggal,keterangan,perbaruiMaster?}` → 201 `{item,master:{tmtKgb,kgb,version}\|null}`. `perbaruiMaster = {tmtKgb,kgb,personelVersion}` memajukan **hanya** `tmt_kgb`/`kgb` Master (tanpa `personel.update`); sudah maksimal → `kgb='SUDAH MAKSIMAL'`, `tmtKgb` kosong, `tmt_kgb` tetap. 400 `invalid_rank`; 409 `duplicate_kgb`, `personel_terarsip`, `personel_berubah` (versi basi, tanpa sisa), `master_lebih_baru`. **Batas `perbaruiMaster` (review D1, pemilik 2026-12-06):** `tmt` lebih tua dari `tmt_kgb` Master → 409 `tmt_lebih_tua_dari_master`; `sudahMaksimal` dengan `mkg` < 26 → 400 `maksimal_terlalu_dini`; `tmtKgb` > `tmt` + 3 tahun → 400 `master_terlalu_jauh`. Tanpa `perbaruiMaster` KGB lama tetap boleh dicatat. Personel Tidak aktif boleh (R13). Nama/NRP/NIP/jenis = snapshot Master |
| GET | `/:id` | R | `{item,personel:{tmtKgb,kgb,version},riwayat[≤200]{peristiwa,fields,masterMaju,oleh,pada},riwayatTerpotong}` |
| PATCH | `/:id` | M | Isian POST tanpa `personelId`/`perbaruiMaster` + `version`; Master tidak disentuh; 409 `version_conflict` |
| DELETE | `/:id?version=` | M | Arsip (204). `(personel, TMT)` boleh dicatat lagi |

**Endpoint lama yang berubah (aditif kecuali disebut):**

| Endpoint | Perubahan |
|---|---|
| POST `/subbagsumda/karier` | Jenis `KGB` → 400 `jenis_ditutup` (**tidak kompatibel mundur**, K4). PATCH pengajuan KGB lama → 400 `jenis_ditutup`; `/aksi` (proses/setujui/selesai/batalkan) KGB lama tetap jalan; GET `?jenis=KGB` tetap |
| GET `/subbagsumda/karier/capabilities` | + `jenisTerbuka` (`UKP`, `MUTASI`, `PENYESUAIAN_JABATAN`) |
| POST, PATCH `/subbagsumda/personel[/:id]` | `kgb` = `''`, MKG `0`–`40`, atau `SUDAH MAKSIMAL` (beda huruf/spasi dinormalkan); selain itu 400 `invalid_input`, kecuali nilai lama yang tersimpan dan tidak diubah |
| POST `/subbagsumda/personel/impor` | `kgb` dinormalkan (`8`, `8 TAHUN`/`TH`/`THN` → `8`; varian SUDAH MAKSIMAL → kanonik); nilai lain → galat baris baru `kgb_tidak_sah`, kecuali sama persis dengan yang tersimpan |
| GET `/subbagsumda/dashboard` | `totals` + `kgbJatuhTempo90`, `kgbTerlewat` (rumus jadwal; `null` tanpa `kgb.read`) |
| GET `/subbagsumda/laporan/capabilities`, `/laporan/ekspor/:modul` | Modul baru `kgb` (filter `tahun`; header `NRP;NIP;Nama;Pangkat/Golongan;Bagian;TMT;MKG;Gaji lama;Gaji baru;KGB berikutnya;Nomor SK gaji;Tanggal SK gaji;Keterangan;Sumber` — Keterangan diekspor, R7) dan `kgb-jadwal` (filter `status`, `tanda=menjelang_pensiun`; header `NRP;NIP;Nama;Pangkat;Bagian;TMT KGB berikutnya;MKG;Sisa hari;Status;Menjelang pensiun`), hak `kgb.read` + `laporan.export`. `modul` kini 16 kunci |

Audit: `subbagsumda.kgb.{create,update,archive,impor}` dengan metadata daftar putih `{fields,version,sumber,masterMaju,baru,berubah,sama,galat,baris}`;
memajukan Master juga menulis `subbagsumda.personel.update {fields:['tmtKgb','kgb'],version}` (`['kgb']` saja bila sudah maksimal). Gaji, nomor SK, keterangan, dan tanggal
lahir tidak pernah masuk audit, riwayat, atau badan galat. Golden harness 127/128 (daftar permission/role) berubah karena tiga
permission baru: rekam ulang oleh pemilik.

**Rollback.** Image sebelum R5H39 aman di atas skema 081 (hanya tabel/permission baru): register tetap di DB, jenis KGB di Karier
terbuka lagi, validasi `kgb` Master kembali teks bebas. Selama rollback, layar KGB dari build frontend R5H39 mendapat 404 ("tidak tersedia"), kartu KGB di dashboard kosong, modul ekspor `kgb`/`kgb-jadwal` hilang dari Laporan, dan register tidak terbaca lewat UI (data tetap di tabel 081). Rollback frontend bersama backend.

## R5H38 — Subbagbinfung: Perkasatfung / Peraturan Satuan Fungsi (2026-12-06, EXPRESS SAJA)

> **R5H45:** rute ini dipakai juga oleh `/subbagbinfung/perkap` dan `/subbagbinfung/sop` (hierarki lain, permission sendiri);
> Perkasatfung kini hanya `hierarki=perkadensus` — lihat § R5H45.

Migrasi `080_binfung_perkasatfung.sql` (tabel `sdl_binfung_perkasatfung`, `…_tahap`, `…_lampiran`, `…_lampiran_versi`,
`…_riwayat`; permission `subbagbinfung.perkasatfung.read`/`.manage`/`.sahkan`); rancangan `docs/R5H38-BINFUNG-PERKASATFUNG.md`;
uji `verify/r5h38-binfung-perkasatfung.js` dan skenario keamanan `x17`. Menggantikan menu SOP Binfung di layar; registry
`/subbagbinfung/registry` (termasuk `kind=sop`) **tidak berubah**.
Guard operasional (**O**). Hak: `R` = `read` **atau** `manage`, `M` = `manage`, `S` = `sahkan` (hanya Kasubbagbinfung), pada
grant `subbagbinfung` (PERMIT_SQL `subbagbinfung/umum.js`; Superadmin 403). Validasi strict (kunci asing body/query/multipart
→ 400); semua respons `no-store`. Prefix `/api/v1/subbagbinfung/perkasatfung`. Id bukan UUID → 404.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canManage,canSahkan,maksLampiran:10,maksLampiranTotal:30,maksVersi:20,maksTahapan:200,maksUkuran:10485760,tipePerJenis:{<jenis>:[tipe]},opsi:{hierarki,jenisTahapan,status,jenisLampiran}}` (opsi masing-masing `[{kode,label}]`) |
| GET | `/` | R | Query `q` (tentang/nomor, ILIKE ter-escape), `status∈{konsep,proses,sah}`, `tahun` (4 digit), `page`, `size∈{10,25,50,100}` (bawaan 25) → `{items,total,page,size}`; urut terbaru dibuat dulu. Item: `{id,hierarki,hierarkiLabel,nomor,tahun\|null,tentang,rujukan,status,statusLabel,disahkanAt,disahkanByName,jumlahTahapan(aktif),version,createdAt,createdByName,updatedAt,updatedByName}` |
| POST | `/` | M | `{tentang(3–300),nomor?(≤100, teks bebas, spasi dirapikan),tahun?(2000–2100, bilangan),rujukan?(≤4000, multi-baris)}` → 201 `{item}`; hierarki selalu `perkadensus` (kunci `hierarki` dari klien → 400). Nomor+tahun sama (abaikan huruf besar/spasi) → 409 `nomor_sudah_dipakai` |
| GET | `/:id` | R | `?ditarik=1` ikut menampilkan yang ditarik. `{item,tahapan:[{id,jenis,jenisLabel,nama,tanggal,catatan,isian,ditarik,ditarikAt,ditarikAlasan,ditarikByName,version,createdAt,createdByName,lampiran:[{id,jenis,jenisLabel,ditarik,ditarikAt,ditarikAlasan,jumlahVersi,versiTerbaru:{versi,filename,tipe,size,catatan,uploadedAt,uploadedByName}}]}]}`; `jenis` lampiran naskah dan baris sebelum 082 = `umum` dengan `jenisLabel` `''`; `tipe` baris sebelum 082 = `pdf`; tahapan urut tanggal lalu waktu dibuat; tanpa isi berkas/`storage_key`/`sha256` |
| GET | `/:id/riwayat` | R | `page,size` → `{items:[{peristiwa,ringkasan,detail:{field:{lama,baru}},tahapId,lampiranId,oleh,pada}],total,page,size}`, terbaru dulu |
| PATCH | `/:id` | M | Parsial `{tentang?,nomor?,tahun?,rujukan?,version}`; `null`/`''` mengosongkan nomor/tahun/rujukan; tanpa perubahan → 200 tanpa riwayat. 409 `perkasatfung_sah`/`version_conflict`/`nomor_sudah_dipakai` |
| DELETE | `/:id?version=` | M | Hapus fisik hanya Konsep yang **belum pernah** punya tahapan (riwayatnya ikut, audit `delete` tetap) → `{ok:true}`; 409 `pernah_ada_tahapan`/`perkasatfung_sah`/`version_conflict` |
| POST | `/:id/sahkan` | S | `{version}` → `{item}` status `sah`. 409 `nomor_tahun_wajib` (nomor/tahun kosong), `tahapan_wajib` (tanpa tahapan aktif), `version_conflict`, `perkasatfung_sah`. Sah **final**: semua mutasi di bawah ini → 409 `perkasatfung_sah` |
| POST | `/:id/tahapan` | M | `{jenis∈{rapat,naskah},nama(3–200),tanggal,catatan?(≤4000)}` → 201 `{item:{id}}`; ≤ 200 per dokumen termasuk yang ditarik (409 `batas_tahapan`). `isian` belum diterima (diisi `{}`) |
| PATCH | `/:id/tahapan/:tahapId` | M | `{nama?,tanggal?,catatan?,version(tahap)}` → `{item:{id,version}}`; `jenis` → 400; ditarik → 409 `sudah_ditarik` |
| POST | `/:id/tahapan/:tahapId/tarik` | M | `{alasan?(≤500),version(tahap)}` → `{ok:true}`; tahapan disembunyikan, tidak dihapus |
| POST | `/:id/tahapan/:tahapId/lampiran` | M | multipart `file` (≤ 10 MB) + `jenis` + `catatan?` (≤ 500; field lain → 400) → 201 `{id,jenis,versi:1,tipe,sha256}`. **K15:** tahapan `rapat` wajib `jenis∈{sprin,undangan,materi,absen,foto,notulen,rujukan}` (400 `jenis_lampiran_wajib`); tahapan `naskah` tanpa `jenis` (ada → 400 `invalid_body`, disimpan `umum`). **K18:** tipe diputus dari isi (PDF/JPG/PNG magic bytes; DOCX/XLSX/PPTX = ZIP + berkas inti) dan harus cocok ekstensi (400 `invalid_file_type`). Juga `invalid_file_type` (review K15–K20 S1/S2): PDF yang stream ObjStm/XRef-nya memakai filter selain satu FlateDecode atau mengembang > 32 MB per stream / 64 MB total; Office berisi VBA/ActiveX/OLE/lembar makro/`externalLinks`/`customUI`, entri program (`.bin`, `.exe`, …; kecuali `(xl|word|ppt)/printerSettings/printerSettingsN.bin` ≤ 64 KB yang relasinya bertipe `…/printerSettings`, R5H48/C28), tertanam selain OOXML/gambar, `[Content_Types].xml` bermakro, atau relasi `TargetMode="External"` selain hyperlink; tipe per jenis: sprin/undangan/absen/notulen/foto = pdf,jpg,png; materi/rujukan = pdf,jpg,png,docx,xlsx,pptx; umum (naskah) = pdf,docx (lain → 400 `tipe_tidak_sesuai_jenis`). Hak diperiksa **sebelum** body dibaca; jenis/tipe ditolak sebelum objek disimpan; ≤ 10 lampiran aktif **dan** ≤ 30 total termasuk yang ditarik per tahapan (409 `batas_lampiran`, diperiksa sebelum body dibaca dan diulang di bawah kunci) |
| POST | `/:id/tahapan/:tahapId/lampiran/:lampId/versi` | M | Sama tanpa `jenis` (ada → 400; jenis melekat pada lampiran, tipe dibatasi jenis itu) → 201 `{versi,tipe,sha256}` (versi berikutnya; versi lama tidak pernah ditimpa); > 20 → 409 `batas_versi` (sebelum body dibaca); lampiran/tahapan ditarik → 409 `sudah_ditarik` |
| GET | `/:id/tahapan/:tahapId/lampiran/:lampId/versi` | R | `{items:[{versi,filename,tipe,size,sha256,catatan,uploadedAt,uploadedByName}]}`, terbaru dulu |
| GET | `/:id/tahapan/:tahapId/lampiran/:lampId/versi/:versi/berkas` | R | `:versi` = `1`–`20` atau `terbaru` (lainnya 404). Tipe apa pun selalu `application/octet-stream` + `attachment` (CSP sandbox, nosniff); objek diambil setelah query ber-rantai; juga untuk yang ditarik dan sesudah Sah. Audit `.berkas.download` |
| POST | `/:id/tahapan/:tahapId/lampiran/:lampId/tarik` | M | `{alasan?}` → `{ok:true}`; semua versi tetap tersimpan dan terunduh |

Rantai kepemilikan diperiksa di SQL (lampiran ∈ tahapan ∈ dokumen); id anak milik dokumen lain → 404. Setiap mutasi tahapan/
lampiran menaikkan `version` dokumen dan menghitung ulang status `konsep`/`proses`. Kode galat baru: `perkasatfung_sah`,
`nomor_sudah_dipakai`, `nomor_tahun_wajib`, `tahapan_wajib`, `pernah_ada_tahapan`, `batas_tahapan`, `batas_versi`, `sudah_ditarik`,
`jenis_lampiran_wajib`, `tipe_tidak_sesuai_jenis` (K15–K20, migrasi `082_binfung_perkasatfung_jenis_lampiran.sql`: kolom
`jenis` lampiran, `tipe` versi, batas ukuran 10 MB).
Audit: `subbagbinfung.perkasatfung.{create,update,delete,sahkan,tahap.add,tahap.update,tahap.tarik,lampiran.add,lampiran.tarik,versi.add,berkas.download}`
(metadata whitelist `status,jenis,versi,version`; tanpa tentang/nomor/rujukan/catatan). Mode s3: objek `bf-ps/`.
**Endpoint lama yang berubah (arahan pemilik 2026-12-06):** `GET /api/v1/executive/v2/overview` tidak lagi memuat metrik
`sop_draft` ("SOP Belum Final") maupun peringatan "SOP perlu penyelesaian" untuk unit `binfung`; metrik lain tetap.
Endpoint lain tidak berubah; `/subbagbinfung/opsi-dropdown` tetap melayani set `sop-jenis`/`sop-status` (registry lama utuh),
hanya layar Master Data yang tidak lagi menampilkannya. Golden harness 127/128 (daftar permission/role) berubah karena tiga
permission baru, dan golden n:77 bila menangkap metrik binfung: rekam ulang oleh pemilik.

**Sejak R5H44** `rujukan` di POST/GET berbentuk array butir dan PATCH tidak menerimanya lagi; lihat § R5H44.

**Rollback.** Image sebelum R5H38. Kode lama tetap start di atas skema 080/082 (tabel dan kolom baru ber-DEFAULT); data
Perkasatfung tetap di DB; menu SOP lama muncul kembali di layar. Rollback ke image R5H38 **sebelum K15–K20** (skema 082 tetap):
lampiran rapat baru tersimpan `jenis='umum'`, `tipe='pdf'`; frontend lama memperlakukan berkas non-PDF sebagai PDF di
pratinjau (gagal tampil, unduhan tetap octet-stream); batas sama (10 aktif / 30 total).

## R5H41 — Subbagbinfung: Dokumen Hukum (2026-12-08, EXPRESS SAJA)

Migrasi `084_binfung_dokumen_hukum.sql`:
- tabel `sdl_binfung_dokumen_hukum`, `…_lampiran`, `…_lampiran_versi`, `…_riwayat` (semua FK RESTRICT, tanpa CASCADE);
- permission `subbagbinfung.dokumen_hukum.read` dan `subbagbinfung.dokumen_hukum.manage`;
- grant: Operator, Staf, dan Kasubbag Binfung mendapat keduanya; Kabagrenmin mendapat `read`.

Rancangan `docs/R5H41-BINFUNG-DOKUMEN-HUKUM.md` (K1–K10, R1–R11). Uji: `verify/r5h41-binfung-dokumen-hukum.js` dan skenario
keamanan `x20`. DEVIATIONS C21.
Guard operasional (**O**). Hak: `R` = `read` **atau** `manage`, `M` = `manage`, pada grant `subbagbinfung` (PERMIT_SQL
`subbagbinfung/umum.js`; Superadmin 403). Hak baca **diulang di WHERE** daftar, detail, daftar versi, dan unduh (R9).
Validasi strict (kunci asing body/query/multipart → 400); semua respons `no-store`. Prefix
`/api/v1/subbagbinfung/dokumen-hukum`. Id bukan UUID → 404. Body JSON ≤ 128 KB (`BODY_LIMITS.BINFUNG_DOKUMEN`).

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canManage,maksLampiran:10,maksLampiranTotal:30,maksVersi:20,maksUkuran:10485760,tipe:['pdf','docx'],maksJudul:300,maksTentang:500,maksMateri:20000}` |
| GET | `/` | R | Query `q` (≤ 100; judul/tentang/materi pokok, ILIKE ter-escape), `dihapus=1` (ikut menampilkan yang dihapus), `page`, `size∈{10,25,50,100}` (bawaan 25) → `{items,total,page,size}`; urut terakhir diubah dulu. Item: `{id,judul,tentang,jumlahLampiran(aktif),dihapus,dihapusAt,dihapusByName,dihapusAlasan,version,createdAt,createdByName,updatedAt,updatedByName}` (tanpa `materiPokok`) |
| POST | `/` | M | `{judul(3–300),tentang(3–500),materiPokok?(≤ 20.000 karakter, multi-baris)}` → 201 `{item}` (item detail, termasuk `materiPokok`; kosong = `''`). Judul tidak unik |
| GET | `/:id` | R | `?dihapus=1` ikut menampilkan berkas yang dihapus. `{item:{…,materiPokok},lampiran:[{id,dihapus,dihapusAt,dihapusAlasan,dihapusByName,createdAt,jumlahVersi,versiTerbaru:{versi,filename,tipe,size,catatan,uploadedAt,uploadedByName}}]}`; dokumen yang dihapus tetap 200 dengan `dihapus:true` (R8); tanpa isi berkas/`storage_key`/`sha256` |
| GET | `/:id/riwayat` | R | `page,size` → `{items:[{peristiwa∈{buat,ubah,hapus,lamp_tambah,lamp_versi,lamp_hapus},ringkasan,detail:{field:{lama,baru}},lampiranId,oleh,pada}],total,page,size}`, terbaru dulu; `detail.materiPokok` menyimpan nilai lama dan baru utuh (R6) |
| PATCH | `/:id` | M | Parsial `{judul?,tentang?,materiPokok?,version}`; `materiPokok` `null`/`''` mengosongkan; tanpa perubahan → 200 tanpa riwayat. 409 `version_conflict`/`sudah_dihapus` |
| POST | `/:id/hapus` | M | `{alasan?(≤500),version}` → `{ok:true}`; disembunyikan (soft), tidak ada pulihkan. 409 `sudah_dihapus`/`version_conflict` |
| POST | `/:id/lampiran` | M | multipart `file` (≤ 10 MB) + `catatan?` (≤ 500; field lain → 400 `invalid_body`) → 201 `{id,versi:1,tipe,sha256}`. Tipe diputus dari **isi** (`tipeBerkasDariIsi`, satu sumber dengan Perkasatfung): hanya PDF (≥ 1 halaman, tidak terenkripsi, tanpa bom ObjStm) dan DOCX (tanpa makro/ActiveX/OLE/tautan eksternal selain hyperlink; `printerSettings` bawaan Office diterima sejak R5H48/C28), cocok dengan ekstensi `.pdf`/`.docx` → selain itu 400 `invalid_file_type`. Hak diperiksa **sebelum** body dibaca (403 mendahului 413); ≤ 10 berkas aktif **dan** ≤ 30 total termasuk yang dihapus (409 `batas_lampiran`, sebelum body dibaca dan diulang di bawah kunci); dokumen dihapus → 409 `sudah_dihapus`; > 10 MB → 413 `file_too_large` |
| POST | `/:id/lampiran/:lampId/versi` | M | Sama → 201 `{versi,tipe,sha256}` (versi berikutnya; versi lama tidak pernah ditimpa); > 20 → 409 `batas_versi` (sebelum body dibaca); berkas/dokumen dihapus → 409 `sudah_dihapus` |
| GET | `/:id/lampiran/:lampId/versi` | R | `{items:[{versi,filename,tipe,size,sha256,catatan,uploadedAt,uploadedByName}]}`, terbaru dulu; juga untuk berkas yang dihapus |
| GET | `/:id/lampiran/:lampId/versi/:versi/berkas` | R | `:versi` = `1`–`20` atau `terbaru` (lainnya 404). Selalu `application/octet-stream` + `attachment` (CSP sandbox, nosniff); objek diambil setelah query ber-rantai dan ber-hak; juga untuk berkas/dokumen yang dihapus. Audit `.berkas.download` |
| POST | `/:id/lampiran/:lampId/hapus` | M | `{alasan?}` → `{ok:true}`; semua versi tetap tersimpan dan terunduh. 409 `sudah_dihapus` |

Rantai kepemilikan diperiksa di SQL (versi ∈ berkas ∈ dokumen); id anak milik dokumen lain → 404. Setiap mutasi, termasuk
berkas, menaikkan `version` dan `updatedAt/updatedByName` dokumen (R3). Kode galat baru: `sudah_dihapus` (409); lainnya
dipakai ulang dengan arti R5H38.
Audit: `subbagbinfung.dokumen_hukum.{create,update,hapus,lampiran.add,versi.add,lampiran.hapus,berkas.download}` (metadata
whitelist `versi,version,tipe`; tanpa judul/tentang/materi/catatan/alasan). Mode s3: objek `bf-dh/` (tabel berkas ke-23).
**Endpoint lama tidak berubah kodenya.** Hanya data `GET /admin/permissions` dan `GET /admin/roles` bertambah 2 permission +
grant → golden harness 127/128 direkam ulang oleh pemilik. Path baru tidak masuk registry harness.

**Rollback.** Image sebelum R5H41 (tag `pre-r5h41`) aman di atas skema 084 (migrasi murni aditif; `verify()` hanya memeriksa
berkas di MANIFEST image). Data tetap; path baru jatuh ke 404 teks yang dibaca frontend baru sebagai "Modul Dokumen Hukum tidak
tersedia"; objek `bf-dh/` tidak dikenal pembersih lama sehingga tidak disentuh. `pg_dump -Fc` sebelum `--migrate`.

## R5H43 — Subbagbinfung: Perpol (2026-12-08, EXPRESS SAJA)

Migrasi `086_binfung_perpol.sql`: tabel `sdl_binfung_perpol`, `…_lampiran`, `…_lampiran_versi`, `…_riwayat` berbentuk
**identik** dengan 084; permission `subbagbinfung.perpol.read` dan `subbagbinfung.perpol.manage`, grant persis seperti
R5H41 (Operator/Staf/Kasubbag Binfung keduanya, Kabagrenmin `read`). Rancangan `docs/R5H43-BINFUNG-PERPOL.md` (P1–P6).
Uji: `verify/r5h43-binfung-perpol.js`, skenario keamanan `x22`, `test/binfung-peraturan-hak.test.js`. DEVIATIONS C23.

Prefix **`/api/v1/subbagbinfung/perpol`**. Dua belas rute, hak, validasi, bentuk respons, batas, dan kode galat **sama persis
dengan § R5H41** (satu cetakan kode `subbagbinfung/peraturan.js`), dengan perbedaan berikut:
- Hak memakai permission Perpol sendiri: permission Dokumen Hukum **tidak** membuka Perpol dan sebaliknya (x22).
- Tabel terpisah: id dokumen Dokumen Hukum lewat jalur Perpol (dan sebaliknya) → 404.
- Riwayat: ringkasan `Perpol ditambahkan` / `Perpol dihapus` (Dokumen Hukum tetap `Dokumen hukum …`).
- Audit: `subbagbinfung.perpol.{create,update,hapus,lampiran.add,versi.add,lampiran.hapus,berkas.download}`, whitelist
  metadata sama. Mode s3: objek `bf-pp/` (tabel berkas ke-24).

Endpoint lama tidak berubah kodenya; Dokumen Hukum kini dilayani cetakan yang sama tanpa beda perilaku (verify r5h41 dan
x20 tetap hijau). Data `GET /admin/permissions` dan `GET /admin/roles` bertambah 2 permission + grant → golden 127/128
direkam ulang pemilik (bersama R5H41). **Rollback:** sama dengan R5H41; skema 086 aditif, path `/perpol` jatuh ke 404 dan
frontend baru menampilkan "Modul Perpol tidak tersedia"; objek `bf-pp/` tidak disentuh pembersih lama.

## R5H44 — Subbagbinfung: Rujukan Perkasatfung multi-entri (2026-12-08, EXPRESS SAJA)

> **R5H45:** sumber ketiga `perkap` (Perkap Sah, hak `subbagbinfung.perkap.read`) — lihat § R5H45.

Migrasi `087_binfung_perkasatfung_rujukan.sql`: tabel `sdl_binfung_perkasatfung_rujukan` (butir berurutan 1–30; sumber
`teks` / `perpol` / `dokumen_hukum`; tautan id + salinan `judul`/`tentang` saat dipilih) dan pemecahan teks rujukan lama per
baris. Tanpa permission baru. Rancangan `docs/R5H44-PERKASATFUNG-RUJUKAN.md` (J1–J13, R1–R17). Uji
`verify/r5h44-perkasatfung-rujukan.js`, skenario keamanan `x23`, `test/perkasatfung-rujukan.test.js`,
`test/binfung-perkasatfung-rujukan-hak.test.js`. DEVIATIONS C24. Prefix `/api/v1/subbagbinfung/perkasatfung`, guard
operasional; `M` = `subbagbinfung.perkasatfung.manage`, `R` = `.read` atau `.manage`.

**Butir di body** (array, urutan array = urutan tampil, 0–30 butir; bentuk lain atau kunci asing → 400 `invalid_input`):
- `{teks}` — diketik sendiri, satu baris, 1–500 karakter.
- `{sumber:'perpol'|'dokumen_hukum', id}` — dari arsip. Server menyalin `judul`/`tentang` sumber **saat itu**. Sumber tidak
  ada, terhapus, atau tidak boleh dibaca pengisi (hak baca menu sumber, diputus di SQL) → 400 `rujukan_tidak_ditemukan`
  (satu kode untuk ketiganya).
- `{butir}` — **hanya PUT**: pertahankan butir yang sudah ada (id dari `GET /:id`) apa adanya, termasuk salinannya
  (R2/R3). Butir milik Perkasatfung lain → 400 `rujukan_tidak_ditemukan`.
- Sumber arsip atau butir yang sama dua kali → 400 `rujukan_ganda`.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/rujukan/cari?q=` | M | **Baru.** `q` 2–100 karakter, dipecah per kata (≤ 8 kata dipakai; semua harus cocok, ILIKE ter-escape) pada `judul` + `tentang` → `{items:[{sumber,sumberLabel,id,judul,tentang}]}`; ≤ 10 per sumber, terbaru diubah dulu, dokumen terhapus tidak ikut, sumber yang tidak boleh dibaca pengisi tidak ikut (di SQL) |
| PUT | `/:id/rujukan` | M | **Baru.** `{rujukan:[butir…],version}` → `{item}`; ganti seluruh daftar. Sah → 409 `perkasatfung_sah`; version basi → 409 `version_conflict`. Tanpa perubahan → 200 tanpa riwayat dan `version` tetap. Riwayat (peristiwa `ubah`): satu baris per simpan (review D4, disetujui pemilik 2026-12-08): "Rujukan dihapus: A; B · ditambahkan: C · urutan diubah" (bagian yang kosong dilewati; satu perubahan tetap "Rujukan ditambahkan: …" / "Rujukan dihapus: …"; hanya urutan → "Urutan rujukan diubah"), dipotong ≤ 300 karakter; `detail.rujukan = {lama,baru}` (teks bernomor) selalu ada. Audit `subbagbinfung.perkasatfung.rujukan.update` (`{jumlah,sumber:{teks,perpol,dokumen_hukum}}`) |
| POST | `/` | M | **Berubah.** `rujukan?` kini array butir (`{teks}` / `{sumber,id}`); string → 400 `invalid_input`. Riwayat "Perkasatfung dibuat" + satu baris "Rujukan ditambahkan: A; B; …" dengan `detail.rujukan` (`lama` = null) (R12, review D4) |
| PATCH | `/:id` | M | **Berubah.** Kunci `rujukan` tidak diterima lagi → 400 `invalid_body` |
| GET | `/:id` dan semua `{item}` (POST, PATCH, sahkan, PUT) | R | **Berubah.** `item.rujukan` = `[{id,urutan,sumber:'teks'\|'perpol'\|'dokumen_hukum',sumberLabel,teks,judul,tentang,tautan?:{id},berubah?,sumberDihapus?}]` + `item.jumlahRujukan`. Butir teks: `judul`/`tentang` `''`; butir arsip: `teks` `''`, judul/tentang = salinan. `tautan` (sumber belum dihapus), `berubah` (judul/tentang arsip kini beda dari salinan), dan `sumberDihapus` **hanya ada** bila pembaca punya hak baca menu sumber (diputus di SQL; tanpa hak tidak ada id sumber di respons) |
| GET | `/` | R | **Berubah.** Item tidak lagi memuat `rujukan`; diganti `jumlahRujukan` |
| GET | `/capabilities` | — | Tambahan `maksRujukan:30`, `maksTeksRujukan:500` |

Batas body POST `/` dan PUT `/:id/rujukan` naik ke `BODY_LIMITS.BINFUNG_DOKUMEN` (128 KB; sebelumnya 32 KB,
R7). Kolom lama `rujukan` (TEXT) tetap diisi setiap simpan: satu butir per baris (`teks`, atau `<judul> tentang <tentang>`),
dipotong 3999 karakter + `…` bila lebih (R1, R11) — hanya untuk image lama saat rollback. Kode galat baru:
`rujukan_tidak_ditemukan`, `rujukan_ganda`. Golden harness tidak terdampak (tidak ada kasus Perkasatfung; tanpa permission
baru). **Rollback:** image Express **dan** frontend sebelum R5H44 bersama-sama; skema 087 tetap. Image lama membaca kolom teks
(terkini); DELETE Konsep yang punya butir → 400 selama rollback (FK RESTRICT, R6); butir menjadi basi bila image lama
menyimpan rujukan — pecah ulang manual (R14).

## R5H45 — Subbagbinfung: menu Perkap dan SOP (2026-12-08, EXPRESS SAJA)

Rancangan `docs/R5H45-BINFUNG-PERKAP-SOP.md` (L1–L12, R1–R18); deviasi **C25**; migrasi **088**; skenario **x24**.

Dua prefix baru dengan bentuk **persis** `/api/v1/subbagbinfung/perkasatfung/*` (§ R5H38 + § R5H44; 18 rute: `capabilities`,
daftar, POST, detail, riwayat, PATCH, DELETE, sahkan, tiga rute tahapan, lima rute lampiran, `rujukan/cari`, PUT rujukan):

| Prefix | Hierarki | Permission | Audit `subject_type` | Teks riwayat buat |
|---|---|---|---|---|
| `/subbagbinfung/perkap` | `perkap` ("Perkap") | `subbagbinfung.perkap.read/manage/sahkan` | `subbagbinfung.perkap` | "Perkap dibuat" |
| `/subbagbinfung/perkasatfung` | `perkadensus` ("Perkadensus") | `subbagbinfung.perkasatfung.*` (tetap) | `subbagbinfung.perkasatfung` (tetap) | "Perkasatfung dibuat (Perkadensus)" (tetap) |
| `/subbagbinfung/sop` | `sop` ("SOP") | `subbagbinfung.sop.read` (sudah ada sejak 003, R1) + `sop.manage/sahkan` | `subbagbinfung.sop` | "SOP dibuat" |

- **Pemisahan menu (L5):** setiap query menyaring `hierarki` milik prefix di SQL. Id dokumen jenis lain lewat prefix mana pun
  (detail, riwayat, mutasi, tahapan, lampiran, daftar versi, unduh, PUT rujukan) → **404 `not_found`** tanpa jejak. Hak satu
  menu tidak membuka menu lain. `/perkasatfung/*` bentuknya tetap; daftar, `total`, dan detailnya kini hanya `perkadensus`.
- `GET /capabilities`: `opsi.hierarki` berisi satu entri milik menu itu; `canSahkan` = permission `…sahkan` menu itu.
- Body tetap strict; kunci `hierarki` → 400. Kode galat sama untuk ketiga menu (`perkasatfung_sah`, `nomor_sudah_dipakai`,
  `nomor_tahun_wajib`, `tahapan_wajib`, `pernah_ada_tahapan`, …; R4). Nomor + tahun unik **per hierarki** (L9).
- **Perkap Sah sebagai sumber rujukan (L7), di ketiga menu:** `GET …/rujukan/cari` menambah butir
  `{sumber:'perkap', sumberLabel:'Perkap', id, judul:'Perkap No. <nomor> Tahun <tahun>', tentang}` — hanya Perkap berstatus
  `sah` dan hanya bila pengisi memegang `subbagbinfung.perkap.read` atau `.manage` (diputus di SQL). `POST /` dan
  `PUT /:id/rujukan` menerima `{sumber:'perkap', id}`; Perkap tidak ada / bukan Sah / jenis lain / tanpa hak / dokumen itu
  sendiri → 400 `rujukan_tidak_ditemukan`; ganda → 400 `rujukan_ganda`. Detail: butir `sumber:'perkap'`, `sumberLabel:'Perkap'`,
  `tautan:{id}` hanya bagi pembaca berhak Perkap; `berubah`/`sumberDihapus` selalu `false` (Perkap Sah tidak bisa diubah atau
  dihapus). Audit `metadata.sumber` menambah kunci `perkap` (R12). SOP dan Perkadensus tidak menjadi sumber rujukan.
- **Rollback** ke image Express sebelumnya: `/perkap/*` dan `/sop/*` → 404; image tanpa filter hierarki menampilkan Perkap/SOP
  di menu Perkasatfung (R3); image R5H44 gagal (500) pada detail yang memuat butir Perkap (R2: deploy R5H44 + R5H45 bersama).
- Golden harness: n:127 `/admin/permissions` dan n:128 `/admin/roles` berubah (permission dan grant baru) → rekam ulang (R17).

## R5H58 — Pemantauan disposisi & arahan (Kabagrenmin, Kasubbag, Kaurmin) (2026-12-28, EXPRESS SAJA)

Rinci: `docs/R5H58-PEMANTAUAN-DISPOSISI-KABAG.md`. Tanpa migrasi, tanpa permission baru. Prefix `/api/v1/leadership/directives`, guard **O**.

| GET (baru) | Hak | Respons 200 |
|---|---|---|
| `/pemantauan?status=` | `isKabag()`, selain itu 403 `access_denied` | `{items, jumlah:{semua, belumDiterima, belumTindakLanjut, terlambat}, limited}`; arahan milik pemanggil saja |
| `/unit` | pimpinan unit (Kasubbag/Kaurmin, grant aktif `scope=unit`), selain itu 403 | `{items, limited}`; arahan untuk anggota unitnya yang tidak ditujukan ke pemanggil. Kaurmin: hanya arahan tanpa surat |
| `/disposisi-surat` | Kaurmin, selain itu 403 | `{items, limited}`; disposisi surat semua unit yang suratnya boleh ia baca di register |

`status`: kosong, `belum_diterima`, `belum_tindak_lanjut`, `terlambat`; nilai lain atau ganda → 400 `invalid_request`. Batas 500 baris (`limited`).
`items[]`: `{id,title,kind,priority,incomingId,nomorSurat,perihal,derajat,rahasia,dueAt,createdAt,tujuan:[{section,nama,penerima,diterima,ditindaklanjuti}],penerima,diterima,tujuanTotal,tujuanDitindaklanjuti,terlambat}`.
Isi arahan, isi laporan, dan nama berkas tidak ada di daftar. Pada `/unit` semua angka hanya menghitung penerima di unit pemanggil.
Satu tujuan = satu `section_key` (atau satu orang bila arahan dikirim per orang); ditindaklanjuti = minimal satu penerimanya punya laporan
berisi teks atau berkas; terlambat = tenggat lewat dan masih ada tujuan tanpa laporan.

**Berubah di endpoint lama:**

| Endpoint | Perubahan |
|---|---|
| `POST /` | `incomingId` + `sheet.derajat='kilat'` tanpa `dueAt` → 400 `tenggat_wajib`. Orang yang terjaring beberapa pilihan dicatat di pilihan paling khusus (jabatan, Paur, bagian), bukan lagi pilihan pertama |
| `GET /{id}` | Penerbit dan penerima: tidak berubah. Pembaca baru: kunci tambahan `akses` (`unit` atau `lembar`) dan `recipients[].tindakLanjut`; untuk `unit`, `recipients` dan `total/read/acknowledged` hanya unitnya. Untuk `lembar`, `body` tidak dikirim. `agendaSurat` dikirim ke pembaca baru hanya bila surat keluarnya `biasa` |
| `GET /{id}/tindak-lanjut`, `…/berkas/{fid}` | Pimpinan unit membaca laporan unitnya (`bisaTulis:false`); selain itu baris tidak dikirim / 404 |
| `GET /{id}/attachments`, `/attachments/{fileID}/download` | Dibuka untuk pimpinan unit; hak `lembar` saja tetap 404 |
| `GET /executive/v2/overview` (Kabag) | Metrik/sorotan `active_tasks`, `overdue_tasks`, `unack`, `urgent_directives` diganti `belum_diterima`, `belum_tindak_lanjut`, `terlambat` (satuan arahan) dengan kunci tambahan `saringan`; `sourcesTotal` 9 → 8. `awaiting_leader` tidak lagi menghitung surat yang sudah punya arahan. Superadmin tidak berubah |

Rahasia (lembar atau surat `penting`) tidak pernah terbuka lewat hak `unit`. Rute tulis tetap khusus penerima; pembaca baru yang mencoba menulis,
mengunggah, atau menghapus laporan mendapat 403 `access_denied` (sebelumnya 404, karena arahannya belum boleh ia baca). Golden 077 `kabagrenmin` direkam ulang oleh pemilik.
Rollback: image Express sebelumnya **bersama** frontend-nya; ketiga rute baru jatuh ke `/{id}` → 404.

## R5H57 — Subbagsumda: daftar pilihan tahap 2 dikelola Superadmin (2026-12-18, EXPRESS SAJA)

Dokumen: `docs/R5H57-SUMDA-MASTER-DATA-TAHAP-2.md` (K1–K17). Migrasi **106** (lima kolom diperlebar ke `VARCHAR(60)`, CHECK
enumerasi diganti CHECK bentuk 2..60; isi awal lima daftar = konstanta lama; Jenis Kendaraan dari data kendaraan belum Dihapus,
HURUF BESAR). Deviasi C38. Tiga rute baca baru; tidak ada rute dihapus atau berganti path.

| Endpoint | Perubahan |
|---|---|
| `GET/POST/PATCH/DELETE /api/v1/admin/master/:set` (§5.7.3) | Enam set baru: `sumda-jenis-diklat`, `sumda-kategori-kompetensi`, `sumda-kategori-aset`, `sumda-kondisi-aset`, `sumda-jenis-paket`, `sumda-jenis-kendaraan` (nama ≤ 60). `sumda-jenis-kendaraan` disimpan HURUF BESAR (K9). **PATCH enam set berantai (K3/K10):** bila nama berubah, semua baris data yang memakai nama lama (tanpa beda huruf, termasuk terarsip/Dihapus dan riwayat pemeliharaan aset) ikut diganti, `version` +1 (kecuali riwayat pemeliharaan), `updated_by/updated_at` tetap; respons `{code, name, diperbarui}`; lebih dari **10.000** baris → 409 `terlalu_banyak_dipakai` tanpa perubahan; habis waktu kunci (5 dtk) → 503. Audit `master_data.update` + `jumlah`. DELETE enam set: 409 `code_in_use` bila dipakai baris hidup (pengadaan: semua paket, K5). **Semua set `sdl_opsi_dropdown`:** pilihan dikunci `FOR UPDATE` sebelum pemeriksaan dipakai (K17); hasil terlihat sama |
| `GET /api/v1/subbagsumda/opsi-dropdown/` | Tidak berubah: enam daftar baru **tidak** dikirim (`bacaUnit:false`) |
| **Baru** `GET /api/v1/subbagsumda/diklat/opsi` | `{jenis: string[]}` urut Superadmin; butuh `subbagsumda.personel.read` |
| **Baru** `GET /api/v1/subbagsumda/kompetensi/opsi` | `{kategori: string[]}` urut Superadmin; butuh `subbagsumda.personel.read` |
| **Baru** `GET /api/v1/subbagsumda/aset/opsi` | `{kategori, kondisi, perKondisi:[{label, jumlah}]}`; `perKondisi` = aset belum Dihapus per kondisi, urut daftar, nilai di luar daftar di akhir; butuh `subbagsumda.inventaris.read` |
| `GET /api/v1/subbagsumda/kendaraan/opsi` | `jenis` dari daftar (urut abjad, ≤ 1.000), bukan lagi `DISTINCT` data; + `jenisLama`: nilai jenis kendaraan belum Dihapus yang tidak ada di daftar (≤ 200). Rute opsi lain juga ≤ 1.000 nama |
| `GET /api/v1/subbagsumda/pengadaan/capabilities` | `opsi.jenis` dari daftar; akun tanpa read/manage → `[]` |
| `POST`/`PATCH` diklat, kompetensi, aset, `POST /aset/:id/pemeliharaan`, pengadaan, kendaraan | Jenis/Kategori/Kondisi harus ada di daftar (tanpa beda huruf; disimpan kanonik) atau, pada PATCH (dan pemeliharaan: kondisi aset sekarang), **sama persis dengan nilai tersimpan**; selainnya 400 `pilihan_tidak_dikenal` (sebelumnya `invalid_input`; Jenis Kendaraan sebelumnya teks bebas). Kosong/di atas 60 karakter tetap 400 `invalid_input` |
| Filter `GET /diklat?jenis=`, `/kompetensi?kategori=`, `/aset?kategori=&kondisi=`, `/pengadaan?jenis=`, `/pengadaan/ekspor.csv?jenis=`, `/laporan/ekspor/aset?kondisi=` | Dicocokkan ke daftar tanpa beda huruf; tidak ada, berbentuk larik (kunci berulang `?jenis=a&jenis=b`), atau > 120 karakter → 400 `invalid_input` (kode sama) |
| `GET /api/v1/subbagsumda/laporan/ringkasan` | `aset.perKondisi` mengikuti daftar dan urutannya; nilai di luar daftar di akhir |
| `POST /api/v1/subbagsumda/kendaraan/impor` | JENIS dikanonikkan ke daftar; jenis baru ditambahkan saat simpan (kode turunan bila bentrok, pola R5H56 S1). Pratinjau + `masterBaru:{jenis: string[]}`, simpan + `masterBaru:{jenis: n}`. Lebih dari **100** jenis baru per impor: galat `pilihan_baru_terlalu_banyak` (kendaraan baru) / peringatan (kendaraan lama, jenis tidak diubah) (K13). Daftar sudah berisi **500** jenis (review D4): jenis baru → galat/peringatan `daftar_penuh` dengan pola yang sama. JENIS tanpa huruf/angka: galat `jenis_tidak_sah` (baru) / peringatan `pilihan_tidak_sah` (lama). Simpan: jenis baru yang tidak bisa dipastikan ada di daftar (Superadmin mengubah daftar di sela impor, atau > 20 bentrok kode) → 409 `master_bentrok`, tidak ada yang tersimpan (review D2/D3). **`harap` tetap 5 angka**, jadi perubahan daftar oleh Superadmin di antara pratinjau dan simpan tidak memicu 409 `pratinjau_kedaluwarsa` |
| `GET /api/v1/subbagsumda/kendaraan/impor/contoh` | Baris Petunjuk JENIS |

Rollback image ke sebelum R5H57 di atas skema 106: enam set diam (Master Data 404); baris berpilihan baru tidak bisa di-PATCH
lewat image lama (enumerasi lama); laporan per kondisi hanya menghitung empat kondisi lama; Jenis Kendaraan kembali teks bebas (nilai
baru bisa di luar daftar). CHECK enumerasi tidak dipasang ulang.

## R5H56 — Subbagsumda: daftar pilihan Master Personel dikelola Superadmin (2026-12-17, EXPRESS SAJA)

Dokumen: `docs/R5H56-SUMDA-MASTER-DATA-SUPERADMIN.md` (K1–K13). Migrasi **105** (CHECK enam agama dilepas → batas bentuk,
`agama` VARCHAR(40); isi awal lima daftar). Deviasi C37. **Tidak ada rute baru**; semua perubahan di rute lama:

| Endpoint | Perubahan |
|---|---|
| `GET/POST/PATCH/DELETE /api/v1/admin/master/:set` (§5.7.3) | Lima set baru: `sumda-pangkat-pertama` (nama ≤ 40), `sumda-agama` (≤ 40), `sumda-dikpol` (≤ 100), `sumda-dikbang` (≤ 100), `sumda-dikum` (≤ 60); di atas batas → 400 `invalid_name`. Hapus pilihan yang dipakai personel belum terarsip → 409 `code_in_use`. **Semua set:** nama berkarakter kendali (C0/C1), format tak terlihat (`\p{Cf}`: zero-width, bidi, soft hyphen) atau surrogate tunggal → 400 `invalid_name` (K11); pengecualian BOM U+FEFF: dibuang perapatan spasi, nama tersimpan tanpa BOM. `:set` = `__proto__`/`constructor` → 404 (sebelumnya 500). POST/PATCH/DELETE berhasil menulis audit `master_data.create|update|delete`, subjek `<set>:<code>`, metadata `{set, code}` (K12) |
| `GET /api/v1/subbagsumda/opsi-dropdown/` | Tidak berubah: lima daftar baru **tidak** dikirim di sini (rute ini hanya `operational` tanpa permission unit); formulir memakai `/personel/opsi` (butuh personel.read) |
| `GET /api/v1/subbagsumda/personel/opsi` | Kunci baru `pangkatPertamaTambahan`, `agama` (urut Superadmin), `dikpol`, `dikbang`, `dikum` (urut abjad), masing-masing `[{code,name}]`. `filter.agama` kini dari daftar (bentuk tetap `string[]`) |
| `POST /api/v1/subbagsumda/personel/opsi/:set` (dan PATCH/DELETE) | Tidak berubah: `set` hanya `jabatan`/`bagian`. Lima daftar baru → 400 (hanya Superadmin) |
| `POST`/`PATCH /api/v1/subbagsumda/personel[/:id]` | `agama` (≤ 40), `dikpolPertama`, `dikbangAkhir`, `dikum`: nama dari daftar (tanpa beda huruf; disimpan nama kanonik), kosong, atau **sama persis dengan nilai lama**; selainnya 400 `pilihan_tidak_dikenal`. Untuk `agama` ini menggantikan enumerasi + 400 `invalid_input` (§ R5H33). `pangkatPertama` PNS: golongan **atau** nama dari `sumda-pangkat-pertama` (mis. CAPEG); Polri tetap rank master; selainnya 400 `invalid_rank`. Filter daftar `agama` ≤ 40 karakter |
| `POST /api/v1/subbagsumda/personel/impor` | `masterBaru` + `dikpol`, `dikbang`, `dikum` (pratinjau: larik nama; simpan: hitungan). Pratinjau + `peringatan:[{baris,nrp,nomorJenis,kode,kolom}]` (≤ 1.000, `peringatanTerpotong`) dan `ringkasan.peringatan`; simpan + `peringatan` (angka). **`harap` tetap 4 angka.** Kode peringatan: `pilihan_tidak_dikenal` (Agama tidak ada di daftar; Pangkat pertama tidak dikenal — daftar tambahan khusus PNS), `pilihan_tidak_sah` (Jabatan/Bagian/Dik* kurang dari 2 karakter atau tanpa huruf/angka, mis. "-"), `pilihan_baru_terlalu_banyak` (lebih dari **100** pilihan baru per daftar per impor; nilai baru ke-101 dst. menurut urutan baris). Kode pilihan baru yang bentrok dengan pilihan yang namanya sudah diganti Superadmin diberi kode turunan (bukan lagi 409 `master_bentrok`). Baris tetap disimpan, kolom itu tidak ditulis. Sebelumnya: agama/pangkat pertama tak dikenal = galat baris, Jabatan/Bagian 1 karakter = seluruh simpan 400. Metadata audit `subbagsumda.personel.impor` + `peringatan` |
| `GET /api/v1/subbagsumda/personel/impor/contoh` | Teks sheet Petunjuk (AGAMA, PANGKAT PERTAMA, DIK*, JABATAN/BAGIAN) |

Rollback image ke sebelum R5H56 di atas skema 105: lima set diam (Master Data 404); personel dengan agama di luar enam
bawaan tidak bisa di-PATCH lewat image lama; CHECK agama tidak dipasang ulang otomatis.

## R5H55 — Subbagsumda: Absen tahap 3 (register Keluar-Masuk + Luar Struktur/Sprin) (2026-12-15, EXPRESS SAJA)

Dokumen: `docs/R5H55-SUMDA-ABSEN-KELUAR-MASUK.md` (K1–K5, T13–T24, R1–R19). Deviasi **C36**; migrasi **104**; skenario keamanan **x33**.
Prefix `/api/v1/subbagsumda/absen` (router R5H52; `absen-km.js`, `absen-sprin.js`), guard operasional, `PERMIT_SQL` Sumda. **Tanpa
permission baru** (K4): `R` = `subbagsumda.absen.read`, `M` = `subbagsumda.absen.manage`; tanpa saringan per baris. Pada
`POST`/`PATCH` baru, hak M diputus **sebelum body dibaca** (pola R5H53 D1). Mutasi di bawah kunci formasi R5H52 (sama dengan impor dan
tutup buku). Rute baca: `REPEATABLE READ READ ONLY` + `statement_timeout` 5 s. **Master personel tidak pernah diubah** oleh rute ini.

**Keluar-Masuk** — `jenis ∈ MASUK|KELUAR|PENSIUN|MENINGGAL|PTDH`. Bentuk `item`: `{id, jenis, tmt, nama, pangkat, nomor, jabatan,
keterangan, noTr, sumber:'manual'|'impor', version, master:{cocok, personelId|null}, tindakLanjut}`. `master.cocok` dihitung saat dibaca
(R6): `aktif` (tepat satu personel **Aktif** ber-NRP/NIP sama) · `tidak_ada` (nol; personel Tidak aktif juga dijawab `tidak_ada`) ·
`ambigu` (> 1) · `tanpa_nomor`. `tindakLanjut` hanya untuk kejadian **terakhir** per nomor (R7): KELUAR/PENSIUN/MENINGGAL/PTDH yang
orangnya masih Aktif → `masih_aktif`; MASUK yang belum ada di Master → `belum_aktif`.

| Method | Path | Hak | Body / hasil |
|---|---|---|---|
| GET | `/keluar-masuk?bulan=&jenis=&q=&page=&size=` | R | `bulan` `YYYY-MM` 2020–2100 (kosong = bulan berjalan WIB) menurut **TMT**; `q` ≤ 100 atas nama/nomor/no. TR; `size` ∈ ukuran halaman R5H52. → `{bulan, items, total, page, size, ringkasan:{MASUK,KELUAR,PENSIUN,MENINGGAL,PTDH,jumlah}, tindakLanjut:n, bulanDitutup:{versi}\|null}`, urut TMT naik |
| GET | `/keluar-masuk/tindak-lanjut?alasan=&page=&size=` | R | Lintas bulan; `alasan ∈ masih_aktif\|belum_aktif`. → `{items:[{...item, alasan}], total, page, size, jumlah:{masihAktif, belumAktif}}`, urut TMT turun |
| POST | `/keluar-masuk` | M | `{jenis, tmt, nama?, pangkat?, nomor?, jabatan?, keterangan?, noTr?}` (kunci ketat; `tmt` `YYYY-MM-DD` 1940–2100; nama ≤ 200, pangkat ≤ 60, nomor 2–64 `[A-Za-z0-9 ._/()[\]-]`, jabatan ≤ 200, keterangan ≤ 1000, noTr ≤ 100; nama **atau** nomor wajib; karakter kendali/bidi/zero-width → 400) → 201 `{item}`. Kembar (jenis + TMT + nomor — atau nama + pangkat bila nomor kosong — + no. TR, dinormalkan) dengan kejadian hidup → 409 `kejadian_ganda` |
| PATCH | `/keluar-masuk/:id` | M | Isian penuh + `version` (bulat) → `{item}`; versi usang → 409 `version_conflict`; `:id` tidak ada/terhapus → 404. **Kunci kejadian tidak dihitung ulang** (R19): kejadian impor yang dikoreksi tidak diimpor lagi |
| DELETE | `/keluar-masuk/:id?version=` | M | Hapus lunak → 204. Kunci yang pernah dihapus **tidak dibangkitkan** impor berikutnya (R2); entri manual boleh dibuat lagi |
| HEAD | `/keluar-masuk/unduh` | — | 405 + `Allow: GET`, tanpa query/audit |
| GET | `/keluar-masuk/unduh?bulan=` | R | `bulan` wajib. `.xlsx` satu sheet `KELUAR-MASUK` (`NO, NAMA, PANGKAT, NRP, JABATAN, STATUS, TMT dd-mm-yyyy, KETERANGAN, NO TR`), `absen-keluar-masuk-YYYY-MM.xlsx`; > 5.000 kejadian → 409 `terlalu_banyak`. Jatah unduhan R5H54 (429 `try_later`). Tanpa `<f>`; `nosniff` + `no-store` + `attachment`; audit sebelum kirim. Bisa diimpor ulang tanpa menggandakan kejadian |

**Luar Struktur / Sprin** — daftar = personel Aktif yang **penempatannya** (rumus R5H53, `absen-tempat.js`) jatuh ke bagian berkelompok
efektif `Luar Struktur`; jumlahnya sama dengan kolom JUMLAH rekap perbagian kelompok itu. Status Sprin (WIB, ambang 60 hari):
`tanpa_sprin` · `periksa` (berakhir < mulai; hanya dari impor) · `belum_mulai` · `berlaku` (juga tanpa TMT berakhir) · `segera_berakhir`
(0–60 hari lagi) · `berakhir`. Sprin **terkini** = yang sudah mulai dengan TMT mulai terbaru; bila belum ada, yang akan datang.
`instansi` kosong diisi dari jabatan (`PENUGASAN PD|PADA <instansi>`) dengan `instansiOtomatis:true` — tidak disimpan.

| Method | Path | Hak | Body / hasil |
|---|---|---|---|
| GET | `/luar-struktur?status=&q=&page=&size=` | R | → `{items:[{personel:{id,nama,pangkat,pangkatLabel,nrp,nip,jabatan}, bagian:{id,nama}, sprin:{id,nomor,instansi,instansiOtomatis,tmtMulai,tmtBerakhir,sisaHari}\|null, status}], total, page, size, ringkasan:{<status>:n}, ambangHari:60}`, urut: berakhir, segera berakhir, periksa, tanpa Sprin, belum mulai, berlaku |
| GET | `/luar-struktur/:personelId/sprin` | R | Personel Aktif saja (lainnya 404). → `{personel, items:[{id,nomor,instansi,instansiOtomatis,tmtMulai,tmtBerakhir,tanggalTerbalik,status,sisaHari,sumber,version}]}` terbaru di atas, ≤ 50 |
| POST | `/luar-struktur/sprin` | M | `{personelId, nomor?, instansi?, tmtMulai?, tmtBerakhir?}` (nomor ≤ 100, instansi ≤ 100; nomor **atau** TMT mulai wajib) → 201 `{item:{..., personelId}}`. Personel tidak ada/Tidak aktif → 400 `personel_tidak_aktif` (kode sama, tanpa membocorkan status); berakhir < mulai → 400 `tmt_terbalik`; kembar per personel (nomor, atau TMT mulai bila tanpa nomor) → 409 `sprin_ganda`; > 50 Sprin hidup → 409 `batas_sprin` |
| PATCH | `/luar-struktur/sprin/:id` | M | `{nomor?, instansi?, tmtMulai?, tmtBerakhir?, version}` (penggantian penuh) → `{item}`; kunci Sprin dihitung ulang |
| DELETE | `/luar-struktur/sprin/:id?version=` | M | Hapus lunak → 204 |

**Impor (R5H52, aditif)**. Tanpa `sheet=`, berkas dengan sheet `KELUAR-MASUK` (juga `KELUAR MASUK`/`KELUARMASUK`, tanpa peka huruf)
dibaca sebagai register; sheet itu tetap **bukan** nominatif (`sheets.diabaikan`). Kolom `NO SURAT <tahun>`, `TMT MULAI …`, `TMT
BERAKHIR …` di sheet nominatif kini **dikenali** (`kolom.dikenali`, tidak lagi `kolom.diabaikan`) dan dipasangkan per kelompok menurut
urutan. Semua masalah tahap 3 adalah **peringatan**, bukan galat — impor bulanan tetap jalan. Pratinjau bertambah
`sheets.keluarMasuk` (nama\|null), `keluarMasuk:{perJenis, perBulan:[{bulan, jumlah}] (≤ 36, terbaru dulu)}`, dan ringkasan `kmBaris, kmBaru, kmSudahAda, kmSudahAdaBeda,
kmDihapus, kmDilewati, kmGandaDiBerkas, sprinBaru, sprinSudahAda, sprinSudahAdaBeda, sprinDihapus, sprinDilewati`. **`harap` kini 13
angka** (9 lama + `kmBaru.kmSudahAda.sprinBaru.sprinSudahAda`); `simpan` dengan `harap` 9 angka → 400. Kejadian/Sprin yang sudah ada
**tidak pernah ditimpa** (beda isi → peringatan); yang pernah dihapus tidak dibangkitkan. Sprin hanya untuk NRP/NIP yang cocok dengan
tepat satu personel Aktif. Kode peringatan baru: `km_kolom_tidak_dikenali`, `km_jenis_tidak_dikenal`, `km_tmt_tidak_sah`,
`km_teks_tidak_sah`, `km_nomor_tidak_sah`, `km_identitas_kosong`, `kejadian_ganda_di_berkas`, `kejadian_ganda_beda_isi`,
`kejadian_sudah_ada_beda`, `sprin_nomor_tidak_dikenal`, `sprin_teks_tidak_sah`, `sprin_tanggal_tidak_sah`, `sprin_tidak_lengkap`,
`sprin_tanpa_nomor`, `sprin_tanggal_terbalik`, `sprin_sudah_ada_beda`, `sprin_batas`. Sheet KM > 5.000 baris → 413 `terlalu_banyak`.

**Tutup buku (R5H53, aditif)**. `POST /tutup-buku` menyalin kejadian hidup bulan itu (menurut TMT) ke arsip — **beku**, tidak ikut
koreksi sesudahnya; > 5.000 → 409 `arsip_terlalu_besar`. `rekap.keluarMasuk = {jumlah, perJenis}`; `GET /tutup-buku` → `items[].keluarMasuk`
(`null` untuk arsip sebelum 104); audit `tutup_buku`/`tutup_ulang` bertambah `keluarMasuk` (angka). Rute baru:

| Method | Path | Hak | Body / hasil |
|---|---|---|---|
| GET | `/tutup-buku/:periode/keluar-masuk?versi=&jenis=&page=&size=` | R | → `{arsip:{periode,versi,aktif,ditutupAt,ditutupOleh}, tersedia, items, total, page, size, ringkasan}`; `items[]` berbentuk kejadian dengan `master` **beku** saat tutup; `tersedia:false` untuk arsip sebelum 104. Tidak ada → 404 `arsip_tidak_ada`. Tanpa rute ubah/hapus |

**Audit** (`subject_type='subbagsumda.absen'`): `keluar_masuk.create {version}`, `keluar_masuk.update {fields, version}`, `keluar_masuk.delete {version}`, `keluar_masuk.export
{bulan, jumlah}`, `sprin.create|delete {personelId, version}`, `sprin.update {personelId, fields, version}` — **tanpa** nama, nomor, keterangan, no. TR, no. Sprin,
instansi, jabatan, atau tanggal.

**Rollback** ke image sebelum R5H55 di atas skema 104: start normal; rute baru → 404; tiga tabel baru diam dan utuh; impor lama
mengabaikan sheet KM dan kolom Sprin, `harap` 13 angka dari frontend baru → 400 (frontend wajib ikut di-rollback). Arsip yang ditutup
dengan 104 tetap terbaca oleh backend lama (kunci `rekap.keluarMasuk` diabaikan). Tidak ada migrasi balik.

## R5H53 — Subbagsumda: Absen tahap 2 (lima rekap + tutup buku bulanan) (2026-12-13, EXPRESS SAJA)

> **R5H55 (aditif)** — tutup buku juga membekukan kejadian Keluar-Masuk bulan itu; `items[].keluarMasuk`, metadata audit
> `keluarMasuk`, dan rute `GET /tutup-buku/:periode/keluar-masuk`. Lihat § R5H55.

Dokumen: `docs/R5H53-SUMDA-ABSEN-REKAP.md` (K1–K11, T11–T29, R1–R25). Deviasi **C34**; migrasi **103**; skenario keamanan **x32**.
Prefix `/api/v1/subbagsumda/absen` (router R5H52, `absen-arsip.js`), guard operasional, `PERMIT_SQL` Sumda. **Tanpa permission
baru**: `R` = `subbagsumda.absen.read`, `M` = `subbagsumda.absen.manage`. Pada `PUT`/`POST` baru, hak M diputus **sebelum body
dibaca** (403 tiba walau body belum selesai dikirim); sejak review R5H53 (D1) hal yang sama berlaku untuk lima rute mutasi
formasi R5H52 yang ber-body (`POST`/`PATCH /formasi/bagian`, `POST`/`PATCH /formasi/jabatan`, `POST /formasi/urutan`) — status dan
bentuk respons tidak berubah, hanya urutannya. Rute baca: `REPEATABLE READ READ ONLY` + `statement_timeout` 5 s.

| Method | Path | Hak | Body / hasil |
|---|---|---|---|
| GET | `/rekap?jenis=&periode=&versi=` | R | `jenis ∈ perbagian\|perpangkat\|detail\|jabatan\|polwan` wajib; `periode` `YYYY-MM` (2020–2100); `versi` 1–20 hanya bersama `periode`; kunci lain/ganda → 400. → `{jenis, sumber:'hari_ini'\|'arsip', periode, versi, aktif, dihitungAt, rumusVersi, parameter:{dspGolongan:{KODE:n\|null}, bagian:[{id,nama,namaSingkat,kelompok,kelompokOtomatis,dspResmi,alias}]}, data}`. Tanpa `periode`: dihitung dari nominatif hari ini; dengan `periode`: `data` = rekap **tersimpan** di arsip (aktif, atau `versi`), tidak dihitung ulang; tidak ada → 404 `arsip_tidak_ada` |
| HEAD | `/rekap/unduh` | — | 405 + `Allow: GET`, tanpa query/audit |

> **R5H54 (C35)** — `GET /rekap/unduh` dan `GET /unduh` (R5H52) berbagi jatah unduhan per proses: satu unduhan berjalan per aktor dan
> paling banyak 2 serentak. Di luar jatah → **429 `try_later`** + `Retry-After: 5`, tanpa query data dan tanpa audit. Jatah diperiksa
> sesudah hak dan validasi kueri (403/400/404 tetap lebih dulu) dan selalu dilepas setelah selesai, termasuk saat gagal.

| GET | `/rekap/unduh[?periode=&versi=]` | R | `.xlsx`. Hari ini: lima sheet `REKAP PERBAGIAN`, `REKAP PERPANGKAT`, `REKAP DETAIL`, `REKAP JABATAN`, `REKAP POLWAN` (`absen-rekap.xlsx`), audit `subbagsumda.absen.rekap.export {jumlah}`. Arsip: lima sheet dari rekap tersimpan + `Gabungan` + satu sheet per bagian dari baris arsip (+ `Tanpa formasi`), nama unik ≤ 31 (`absen-arsip-YYYY-MM.xlsx`), audit `subbagsumda.absen.arsip.export {periode, versi, jumlah}`. Audit **sebelum** kirim (gagal → 503). Tanpa `<f>`; `null` → `-`; `nosniff` + `no-store` + `attachment`. Impor R5H52 mengabaikan sheet `REKAP*`, jadi unduhan arsip bisa dipratinjau ulang |
| GET | `/dsp-golongan` | R | `{items:[{golongan, label, dsp:n\|null, version, updatedAt}]}` — 13 butir tetap: `IRJEN, BRIGJEN, KOMBES, AKBP, KOMPOL, AKP, IPTU_IPDA, BINTARA, TAMTAMA, PNS_IV, PNS_III, PNS_II, PNS_I` |
| PUT | `/dsp-golongan` | M | `{items:[{golongan, dsp: 0–99999\|null, version}]}` 1–13 butir unik, kunci butir ketat (kunci asing di butir → 400 `invalid_input`; di tingkat atas → 400 `invalid_body`). Di bawah kunci formasi; satu versi usang → 409 `version_conflict`, seluruh PUT batal. → `{items}`. Audit `subbagsumda.absen.dsp_golongan.update {golongan:[kode berubah], jumlah}` **tanpa angka** |
| GET | `/tutup-buku` | R | `{items:[{periode, versi, aktif, ditutupAt, ditutupOleh:{id,nama}, diganti:{at, oleh:{id,nama}}\|null, baris, alasan}], bulanIni, bulanLalu, terakhir:{periode,versi}\|null}`, urut periode turun lalu versi turun (≤ 4.800). `alasan` tampil bagi pemegang R |
| POST | `/tutup-buku` | M | `{periode, versi, alasan?}` → 201 `{item}`. `versi` = versi aktif yang dilihat klien (0 = belum pernah ditutup). Aturan di bawah |
| GET | `/tutup-buku/:periode?versi=&bagian=&pangkat=&keadaan=&tanda=&status=&q=&page=&size=` | R | `:periode` tidak sah → 404. Saringan sama dengan `GET /` R5H52, atas baris arsip (bagian yang sudah dihapus tetap bisa disaring). → `{arsip:{periode,versi,aktif,ditutupAt,ditutupOleh}, items, total, page, size, ringkasan}` |

**Tidak ada rute ubah/hapus arsip** (`PATCH`/`DELETE`/`PUT` → 404). Satu-satunya UPDATE atas arsip menandai versi lama
`aktif=false` saat tutup ulang.

**Aturan periode `POST /tutup-buku`** (WIB; satu transaksi `READ COMMITTED` + kunci formasi R5H52, baris dibaca dalam satu
pernyataan sesudah kunci):

| Kondisi | Hasil |
|---|---|
| kunci body tingkat atas asing (juga di `PUT /dsp-golongan`) | 400 `invalid_body` |
| `periode` tidak sah, `versi` bukan bulat 0–20, alasan berkarakter kendali/tak terlihat | 400 `invalid_input` |
| `periode` > bulan berjalan | 400 `periode_masa_depan` |
| ada arsip dan `periode` < periode terakhir yang ditutup | 409 `periode_terkunci` |
| `periode` = periode terakhir (tutup ulang) | `versi` ≠ versi aktif → 409 `version_conflict`; alasan < 10 atau > 500 karakter → 400 `alasan_wajib`; versi aktif sudah 20 → 409 `batas_tutup_ulang`; selain itu versi + 1, versi lama tetap tersimpan |
| `periode` baru | `versi` ≠ 0 → 409 `version_conflict`; bukan bulan berjalan/bulan lalu → 400 `periode_terlalu_lama`; alasan opsional ≤ 500 |
| formasi kosong / > 40.000 baris | 409 `formasi_kosong` / `arsip_terlalu_besar` |

Dua tutup buku serentak → satu 201, satu 409 `version_conflict`. Audit `subbagsumda.absen.tutup_buku {periode, versi, baris}` /
`tutup_ulang {periode, versi, baris, panjangAlasan}` — **tanpa isi alasan**.

**Rekap** (`absen-rekap.js`, murni; `RUMUS_VERSI` 1 disimpan di arsip). Bentuk `data` per jenis: dokumen rilis § 1.2, dengan
tambahan aditif `perpangkat.pnsBaris` (16 baris golongan PNS) dan `polwan.lain`. Ringkas: `jumlah` = terisi + lebih + di luar
formasi; pinjam di dalam = slot terisi/lebih berjabatan kata `PENUGASAN`; pinjam di luar = penugasan bagian lain yang tujuannya
(`PENUGASAN PD/PADA <nama | nama singkat | alias>`, cocok terpanjang, tanpa peka huruf) bagian ini; ril = jumlah − pinjam di dalam;
Luar Struktur hanya `jumlah`; DSP `null` → `selisih`/`persen` `null`. `status_penugasan` tidak pernah dibaca rekap.

**Aditif pada rute R5H52** (`GET /bagian`, `GET /formasi`, respons `POST`/`PATCH /formasi/bagian`): `dspResmi` (n\|null),
`kelompok` (efektif: `Bag/Dit`\|`Satgaswil`\|`Luar Struktur`), `kelompokOtomatis` (bool), `alias` (string[]). `POST`/`PATCH
/formasi/bagian` menerima tiga kunci opsional `dspResmi` (0–99999\|null), `kelompok` (tiga nilai\|null = otomatis dari nama:
diawali `SATGASWIL` → Satgaswil, persis `LUAR STRUKTUR` → Luar Struktur, lainnya Bag/Dit), `alias` (≤ 5 × 2–60, unik). Pada
`PATCH`, kunci baru yang **tidak dikirim = nilai lama** (berbeda dari `namaSingkat` R5H52 yang menjadi `''`, tidak diubah).
Alias/nama yang sama dengan nama, nama singkat, atau alias bagian lain (tanpa peka huruf) → 409 `alias_ganda`. Impor R5H52 tidak
berubah: bagian baru dari impor mendapat kelompok otomatis.

**Rollback** ke image sebelum R5H53 di atas skema 103: start normal; rute baru → 404; kolom/tabel baru diam dan utuh; PATCH
bagian lama tidak menyentuh kolom baru. **Frontend wajib ikut di-rollback** (frontend R5H53 mengirim kunci baru → 400
`invalid_body` di backend lama). Tidak ada migrasi balik.

## R5H52 — Subbagsumda: Absen tahap 1 (nominatif per bagian, Gabungan, formasi/DSP jabatan) (2026-12-12, EXPRESS SAJA)

> **R5H55 (aditif)** — impor membaca sheet `KELUAR-MASUK` dan kolom Sprin (`NO SURAT`/`TMT MULAI`/`TMT BERAKHIR`), `harap` menjadi
> 13 angka, dan ringkasan/peringatan bertambah. Lihat § R5H55.

Dokumen: `docs/R5H52-SUMDA-ABSEN.md` (K1–K13, T1–T34, R1–R23). Deviasi **C33**; migrasi **102**; skenario keamanan **x31**.
Isian bagian tambahan (`dspResmi`, `kelompok`, `alias`) dan rute rekap/tutup buku: lihat **§ R5H53** di atas.
Prefix `/api/v1/subbagsumda/absen`, guard operasional, `PERMIT_SQL` Sumda (`umum.js`): hak diputus di SQL **sebelum** data atau body
dibaca. Tanpa scope/klasifikasi per baris (K4). `R` = `subbagsumda.absen.read`, `M` = `subbagsumda.absen.manage`,
`U` = `subbagsumda.personel.update`. Grant migrasi 102: operator/staf/kasubbag Sumda R+M, kabag R.

Penempatan (K1) dihitung di SQL (`absen-tempat.js`) dari Master Personel aktif + formasi: personel menempati slot jabatan di
bagiannya menurut pangkat (Polri sebelum PNS, lalu nama); slot sisa = **Lowong**; personel melebihi DSP = **Lebih**; jabatan
tanpa formasi = **Di luar formasi**; bagian Master tanpa formasi = kelompok "Tanpa formasi".

| Method | Path | Hak | Body / hasil |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead, canManage, canImport}`; `canImport` = R∧M∧U |
| GET | `/bagian` | R | `{items:[{id,nama,namaSingkat,urutan,version,dsp,terisi,lowong,lebih,diLuarFormasi}], tanpaFormasi:[{nama,jumlah}], total:{…}}` |
| GET | `/` | R | Kueri `bagian` (UUID \| `tanpa-formasi`; kosong = Gabungan), `pangkat`, `keadaan∈terisi\|lowong\|lebih\|luar`, `tanda`, `status∈ada\|kosong`, `q` (≤ 100, wildcard di-escape), `page`, `size∈{5,10,50,100}`; kunci lain/ganda → 400 `invalid_input`. → `{items:[{keadaan,slot,bagian:{id,nama},formasiId,jabatan,nivelering,personel:{id,nama,jenis,pangkat,pangkatLabel,nrp,nip,tanda,statusPenugasan,jabatanLama}\|null}], total, page, size, ringkasan}`. Saringan, hitungan, paginasi di SQL; `REPEATABLE READ READ ONLY` + `statement_timeout` 5 s |
| HEAD | `/unduh` | — | 405 + `Allow: GET`, tanpa query/audit |
| GET | `/unduh` | R | `.xlsx`. `?bagian=` → satu sheet; tanpa → `Gabungan` + satu sheet per bagian (+ `Tanpa formasi`). 11 kolom Excel (T1) + `KEADAAN` (R3). Sel teks `inlineStr`, tanpa `<f>`, tanpa awalan `'` (R2). `URUTAN PANGKAT`: Polri = urutan master + 12, PNS kosong, lowong 0. Audit `subbagsumda.absen.export {jumlah, semua}` ditulis **sebelum** dikirim (gagal → 503). `nosniff` + `no-store` + `attachment` |
| GET | `/formasi` | R | `?bagian=` → `{bagian:[{id,nama,namaSingkat,urutan,version,jumlahJabatan,dsp}], jabatan:[{id,bagianId,jabatan,nivelering,dsp,urutan,version}], saran:{jabatan:[…]}}`; tanpa `bagian`: `jabatan:[]` |
| POST | `/formasi/bagian` | M | `{nama 2–200, namaSingkat 0–31 (nama sheet sah), urutan 0–9999}` → 201 `{item}`; 409 `bagian_ganda`/`nama_singkat_ganda`/`batas_formasi` |
| PATCH | `/formasi/bagian/:id` | M | `{nama,namaSingkat,urutan,version}` → `{item}`; 409 `version_conflict` |
| DELETE | `/formasi/bagian/:id?version=` | M | masih punya jabatan → 409 `bagian_berisi` |
| POST | `/formasi/jabatan` | M | `{bagianId, jabatan 1–200, nivelering 0–100, dsp 0–999 (bilangan bulat), urutan?}` → 201; bagian tidak ada → 400; 409 `jabatan_ganda`/`batas_formasi` |
| PATCH | `/formasi/jabatan/:id` | M | `{jabatan,nivelering,dsp,urutan,version}`; `bagianId` tidak diterima (400); DSP naik melewati batas → 409 `batas_formasi` |
| DELETE | `/formasi/jabatan/:id?version=` | M | hapus fisik + audit |
| POST | `/formasi/urutan` | M | `{bagianId?, ids:[≤ 5000 UUID unik]}`: harus **tepat** seluruh bagian (tanpa `bagianId`) atau seluruh jabatan bagian itu, kalau tidak 409 `urutan_tidak_lengkap`. Bagian dinomori 1, 2, 3, … (= `URUTAN BAGIAN` Excel); jabatan 10, 20, 30, … |
| POST | `/impor?mode=pratinjau\|simpan[&sheet=][&sidik=&harap=]` | R+M (simpan +U) | multipart **hanya** satu berkas `file` (`.xlsx` ≤ 10 MB; field teks/bagian lain → 400 `invalid_body`). Hak diperiksa **sebelum** body dibaca (body 11 MB tanpa hak → 403, bukan 413) |

Semua mutasi formasi dan impor simpan memegang `pg_advisory_xact_lock(hashtext('sdl_sumda_absen_formasi'))` (K11).
**Batas total formasi** (review D1, diperiksa di dalam kunci itu, layar maupun impor): ≤ 200 bagian, ≤ 5.000 jabatan, Σ DSP ≤ 20.000
slot; lewat → 409 `batas_formasi` (impor: seluruh simpan batal).

**Impor.** Sheet nominatif dikenali dari baris judul (kolom wajib `JABATAN` dan `BAGIAN`); `Gabungan` diabaikan bila ada sheet per
bagian (R11). Pratinjau → `{sidik, harap, sheets:{dibaca,diabaikan}, kolom:{dikenali,diabaikan}, ringkasan:{baris,slot,terisi,lowong,
bagianBaru,bagianBerubah,formasiBaru,formasiBerubah,formasiSama,personelBerubah,personelSama,selisih,peringatan,galat}, bagian[],
bagianTidakAdaDiBerkas[], formasiTidakAdaDiBerkas[], perubahanMaster[], selisih[], galat[], peringatan[] (+ `*Terpotong`)}`.
Simpan menulis bagian/formasi (tambah/ubah; yang tidak ada di berkas **tidak dihapus**) dan hanya `status_penugasan` + `jabatan_lama`
Master (K2; sel kosong tidak menghapus, R7). Kolom lain yang berbeda dari Master dilaporkan sebagai `selisih`, tidak ditulis.

- Galat baris (simpan ditolak 409 `impor_bergalat`): `bagian_kosong`, `bagian_tidak_sah`, `jabatan_kosong`, `teks_tidak_sah`,
  `teks_terlalu_panjang`, `dsp_terlalu_besar`.
- Peringatan: `bagian_diisi`, `gabungan_diabaikan`, `nivelering_beda`, `urutan_bagian_beda`, `urutan_bagian_tidak_sah`,
  `nama_singkat_dipakai`, `nama_singkat_alias` (R5H54: nama sheet = alias bagian lain → nama singkat tidak diisi), `nama_bagian_alias`
  (R5H54: bagian baru bernama sama dengan alias bagian lain, perbandingan `kunciNama`, kolom `BAGIAN`; bagian TETAP dibuat dan impor
  tetap bisa disimpan), `keadaan_tidak_dikenal`, `nomor_kosong`, `nomor_tidak_sah`, `isian_master_tidak_sah`,
  `bagian_tanpa_personel_master`, `nomor_tidak_dikenal`, `nomor_ambigu`, `nomor_ganda_beda_isi`. Personel yang tidak Aktif
  dijawab `nomor_tidak_dikenal` tanpa `selisih` (review D2: pratinjau hanya menuntut hak Absen, tidak membuka Master non-Aktif).
- Galat permintaan: 400 `bukan_xlsx`, `sheet_nominatif_tidak_ada`, `sheet_tidak_ditemukan`, `kolom_terlalu_banyak` (> 64),
  `one_file_required`, `invalid_file_type`, `invalid_body`, `invalid_input`; 409 `berkas_berubah`, `pratinjau_kedaluwarsa`,
  `impor_bergalat`, `batas_formasi`; 413 `file_too_large`, `terlalu_banyak` (> 10.000 baris, > 100 sheet nominatif, > 255 sheet di
  workbook, > 200 bagian, > 5.000 formasi). Sel lebih dari 4× batas kolomnya ditolak `teks_terlalu_panjang` tanpa diproses (review W2).
  Pratinjau dibaca dalam snapshot READ ONLY dengan `statement_timeout` 5 s (review D3).

**Audit** (K12, metadata daftar putih, tanpa nama/NRP/NIP/status/jabatan/bagian): `subject_type='subbagsumda.absen'`, event
`subbagsumda.absen.{bagian.create|bagian.update|bagian.delete|formasi.create|formasi.update|formasi.delete|urutan|impor|export}`;
per personel yang berubah lewat impor `subbagsumda.personel.absen_impor {fields, version}` (tidak tampil di aktivitas dashboard).

**Berubah (aditif) di Master Personel** (§ R5H27): `statusPenugasan` (≤ 30) dan `jabatanLama` (≤ 200), teks tanpa karakter kendali/
bidi/zero-width, `''` = kosong; ada di `GET /personel`, `GET /personel/:id`, respons `POST`/`PATCH`; `POST`/`PATCH` menerimanya
sebagai kunci opsional (PATCH: kunci absen = nilai lama). `/pensiun/alert`, `/dashboard`, dan impor R5H33 **tidak** berubah.

**Rollback** image ke sebelum R5H52 di atas skema 102: rute `/absen` hilang (404), dua kolom Master tetap tersimpan tetapi tidak
tampil; `PATCH /personel/:id` lama tidak menyentuh kedua kolom (tidak hilang). Tabel 102 dibiarkan; tidak perlu migrasi balik.
**Frontend wajib ikut di-rollback:** formulir Master frontend baru selalu mengirim `statusPenugasan`/`jabatanLama`, dan body ketat
image lama menolaknya → `POST`/`PATCH /personel` 400 `invalid_body` (review D4).

## R5H51 — Subbagsumda: Paket Almatsus, isian dirampingkan (2026-12-10, EXPRESS SAJA)

Deviasi **C31**; migrasi **094** (hanya memperlebar dua CHECK `sdl_sumda_pengadaan`). Rute R5H36 tidak bertambah/berkurang.
- `POST /pengadaan` dan `PATCH /pengadaan/:id`: `referensiRen` **opsional** (`''` atau 2–200 karakter; 1 karakter → 400 `invalid_input`).
- `penanggungJawab` dan `penyedia` tidak lagi diisi dari UI, tetapi kuncinya tetap **diterima** (klien lama): `''` atau 2–200 (PJ) /
  0–200 (penyedia). Kunci **tidak dikirim** → `POST` menyimpan `''`, `PATCH` **mempertahankan** isi lama; kunci dikirim `''` → dikosongkan.
- Respons, CSV ekspor, dan pencarian `q` tidak berubah (kolom PJ/penyedia tetap ada, bisa kosong).
- **Rollback** image ke sebelum R5H51: paket ber-REN/PJ kosong tetap terbaca, tetapi `PATCH`-nya ditolak 400 sampai REN dan PJ diisi.

### Bagian B — isian tahap Persiapan (deviasi **C32**, migrasi **095**)

Dokumen: `docs/R5H51-SUMDA-ALMATSUS-PERSIAPAN.md`. Hak sama dengan R5H36 (manage = mutasi, read/manage = baca/unduh).

| Metode | Path (prefix `/api/v1/subbagsumda/pengadaan`) | Body / hasil |
|---|---|---|
| POST | `/:id/sph` | `{penyedia 2–200, nomor 0–100, tanggal, nilai}` → 201 `{id, item}`; 50 SPH aktif → 409 `batas_sph` |
| PATCH | `/:id/sph/:sphId` | isian SPH + `version` paket → 200 `{item}` |
| DELETE | `/:id/sph/:sphId` | hapus lunak → 200 `{item}`; Persiapan sudah selesai dan SPH ber-PDF jadi < 3 → 409 `persiapan_terkunci` |
| POST | `/:id/berkas` | multipart `file` (PDF ≤ 5 MB) + `butir` ∈ {sph, spektek, hps} (+ `sphId` UUID hanya untuk sph; field lain → 400) → 201 `{id, versi, sha256, item}`; 200 berkas/paket → 409 `batas_berkas` |
| GET | `/:id/berkas/:berkasId` | unduh satu versi (header aman R5H36); query apa pun → 400 |
| PUT | `/:id/hps` | `{nilai, version}` → 200 `{item}` |
| PUT | `/:id/durasi` | `{mulai, selesai, version}`; selesai < mulai → 400 `durasi_terbalik` |
| POST | `/:id/tahap-selesai` | `{tahap 0–3, version}`; tahap ≠ tahap aktif → 409 `tahap_tidak_sesuai`; tahap 0 belum lengkap → 409 `{error:'persiapan_belum_lengkap', kurang:[sph,spektek,hps,durasi]}` |

Semua mutasi: paket Dibatalkan → 409 `status_tidak_sesuai`; tahap-selesai juga menolak paket Selesai.

**Berubah:**
- `GET /:id` menambah `persiapan {minSph, sph[{…, versi[]}], spektek{versi[]}, hps{nilai, versi[]}, durasi, lengkap, jumlahLengkap,
  jumlahButir, bisaSelesai}` dan `tahapSelesai[4] {tahap, selesai, pada, oleh, dataLama}` (aditif).
- `fisik` di semua respons (daftar, detail, ringkasan, CSV) **dihitung**: Selesai 100; tahap aktif t > 0 → t × 20; tahap 0 → 5 × butir lengkap.
  Nilai manual lama tidak lagi tampil (U2).
- `POST /:id/progres`: body hanya `{status, catatan, version}`; kunci `tahap`/`fisik` → 400 `invalid_body`. Meninggalkan Selesai
  tidak mengubah tahap (tetap 4, progres 80).
- `POST /:id/serah-terima`: syarat `fisik_belum_100` diganti 409 `tahap_belum_selesai` (tahap aktif harus 4 = Pelaksanaan selesai).
- **Rollback** image ke sebelum bagian B: tabel 095 diabaikan; `fisik` kembali kolom (berisi hitungan terakhir); klien lama mengirim
  `tahap`/`fisik` lagi lewat progres.

### Bagian C — isian tahap Pemilihan (2026-12-11, deviasi **C32** diperluas, migrasi **096**)

- `POST /:id/berkas`: `butir` kini juga `kualif` (dokumen kualifikasi) dan `tawar` (dokumen penawaran); `sphId` untuk keduanya → 400.
  Sebelum Persiapan selesai (tahap 0) → 409 `tahap_belum_dimulai`, tanpa jejak.
- `POST /:id/tahap-selesai` `{tahap:1}`: kedua dokumen wajib ada → selain itu 409 `pemilihan_belum_lengkap` `{kurang:['kualif','tawar']}`.
- `GET /:id`: tambahan `pemilihan: {kualifikasi:{versi[]}, penawaran:{versi[]}, lengkap:{kualif,tawar}, jumlahLengkap, jumlahButir:2, bisaSelesai}`.
- `fisik` saat tahap 1: 20 + 10 per dokumen (daftar, ringkasan, detail).
- **Rollback** image ke sebelum bagian C: baris `kualif`/`tawar` diabaikan; Pemilihan kembali tanpa syarat.
- **C2 (migrasi 097)**: tiap unggahan `kualif`/`tawar` = dokumen tersendiri; field multipart `keterangan` opsional (0–200, hanya untuk
  kualif/tawar, selain itu 400). `GET /:id` → `pemilihan.dokumen[]` (`jenis`, `keterangan`, …) menggantikan `kualifikasi`/`penawaran`.
  `DELETE /:id/berkas/:berkasId` (manage, CSRF): hapus lunak dokumen Pemilihan → 200 `{item}`; butir Persiapan 409 `status_tidak_sesuai`;
  sudah terhapus/paket lain 404; setelah Pemilihan selesai dan jenisnya jadi kosong 409 `pemilihan_terkunci`. PDF terhapus tetap
  terunduh lewat `GET /:id/berkas/:berkasId`.
- **C3 (2026-12-12, migrasi 099)**: `GET /:id` → `pemilihan.dokumen[]` berbentuk `{id, jenis, keterangan, versi[]}` (`id` = id dokumen =
  versi pertama; `versi[]` terbaru dulu, dinomori ulang per dokumen) — menggantikan bentuk datar C2. `POST /:id/berkas` menerima field
  `gantiId` (UUID dokumen Pemilihan, hanya `kualif`/`tawar`, jenis harus sama, tanpa `keterangan`; bentuk salah 400) → versi baru dokumen
  itu; dokumen tidak ada/terhapus/paket lain/id versi pengganti → 404. `PATCH /:id/berkas/:berkasId` `{keterangan(0–200), version}`
  (manage, CSRF, strict) → 200 `{item}`; butir bukan Pemilihan atau id versi pengganti → 409 `status_tidak_sesuai`. `DELETE` dokumen
  menghapus lunak semua versinya; id versi pengganti → 409 `status_tidak_sesuai`. Audit `persiapan.berkas.update {butir}`,
  `persiapan.berkas.add {…, ganti:true}`.
- **Hapus PDF Persiapan (2026-12-12, tanpa migrasi)**: `DELETE /:id/spektek` dan `DELETE /:id/hps/dokumen` (manage, CSRF, tanpa body;
  kueri asing 400 `invalid_input`) → 200 `{item}`; semua versi aktif butir itu dihapus lunak (PDF tetap tersimpan dan terunduh, nilai
  HPS tidak tersentuh); tidak ada PDF aktif → 404; setelah Persiapan selesai butirnya jadi tidak lengkap → 409 `persiapan_terkunci` (U1).
  Kelengkapan spektek/HPS hanya menghitung PDF yang belum dihapus; `persiapan.spektek.versi[]`/`hps.versi[]` dinomori ulang dari PDF aktif.
  Audit `persiapan.berkas.delete {butir, jumlah}`.

### Bagian D — isian tahap Kontrak (2026-12-11, deviasi **C32** diperluas, migrasi **098**)

Semua rute di bawah: manage + CSRF, strict; paket Dibatalkan 409 `status_tidak_sesuai`; tahap < 2 → 409 `tahap_belum_dimulai`.

| Rute | Body | Hasil |
|---|---|---|
| `PUT /:id/kontrak` | `{nomor(0–100), tanggal|null, nilai|null, version}` | 200 `{item}`; setelah Kontrak selesai, tanggal/nilai kosong → 409 `kontrak_terkunci` |
| `PUT /:id/termin` | `{termin:[{persen, tanggal|null}] (1–12), version}`; persen angka/teks ≤ 2 desimal, 0 < p ≤ 100 | 200 `{item}`; total > 100 → 400 `termin_lebih_100`; kunci asing di termin → 400 `invalid_body`; setelah selesai tidak lengkap → 409 `kontrak_terkunci` |
| `POST /:id/adendum` | `{nomor, tanggal (wajib), uraian(0–500), nilai|null}` | 201 `{id, item}`; > 20 → 409 `batas_adendum` |
| `PATCH /:id/adendum/:adendumId` | sama + `version` | 200 `{item}`; addendum paket lain/terhapus → 404 |
| `DELETE /:id/adendum/:adendumId` | — | 200 `{item}` (hapus lunak) |
| `DELETE /:id/kontrak` (2026-12-12) | — | 200 `{item}` (nomor/tanggal/nilai dikosongkan); belum pernah diisi → 404; setelah selesai → 409 `kontrak_terkunci` |
| `DELETE /:id/kontrak/dokumen` (2026-12-12) | — | 200 `{item}` (semua versi PDF kontrak dihapus lunak; PDF tetap tersimpan); tidak ada → 404; setelah selesai → 409 `kontrak_terkunci` |
| `DELETE /:id/termin` (2026-12-12) | — | 200 `{item}` (seluruh termin); tidak ada → 404; setelah selesai → 409 `kontrak_terkunci` |

- `POST /:id/berkas`: `butir` juga `kontrak` (berversi) dan `adendum` (wajib `adendumId` UUID; bentuk salah 400; addendum paket lain/terhapus 404).
- `POST /:id/tahap-selesai` `{tahap:2}`: 409 `kontrak_belum_lengkap` `{kurang:['dokumen','tanggal','nilai','termin']}`.
- `GET /:id`: tambahan `kontrak: {nomor, tanggal, nilai, dokumen[versi], nilaiBerlaku, sisaPagu, termin[{ke,persen,tanggal,jumlah}],
  totalPersen, adendum[{id,ke,nomor,tanggal,uraian,nilai,versi[]}], lengkap{dokumen,tanggal,nilai,termin}, jumlahLengkap, jumlahButir:4, bisaSelesai}`.
  Rupiah sebagai string; `sisaPagu` bisa negatif.
- `fisik` saat tahap 2: 40 + 5 per butir.
- Kelengkapan `dokumen` hanya menghitung PDF kontrak yang belum dihapus; `kontrak.dokumen[].versi` dinomori ulang dari PDF aktif (v1 lagi setelah dihapus lalu diunggah).
- Kueri asing pada ketiga rute hapus → 400 `invalid_input`. Audit: `kontrak.delete`, `kontrak.dokumen.delete {jumlah}`, `kontrak.termin.delete {jumlah}`.
- **Rollback** image ke sebelum bagian D: tabel 098 diabaikan; Kontrak kembali tanpa syarat.

### Bagian E — isian tahap Pelaksanaan (2026-12-12, deviasi **C32** diperluas, migrasi **100–101**)

Semua mutasi: manage + CSRF, strict; paket Dibatalkan 409 `status_tidak_sesuai`; tahap < 3 → 409 `tahap_belum_dimulai`; id bukan UUID 404.
- `GET /:id` → `pelaksanaan {kickoff: Rapat|null, pengendalian: Rapat[], termin: [{ke, persen, tanggal, jumlah, bast: Versi[]}], bastAda,
  lengkap{kickoff,pengendalian,bast}, jumlahLengkap, jumlahButir:3, bisaSelesai}`; `Rapat = {id, jenis, ke, tanggal, uraian,
  paparan: Dok[], dokumentasi: Dok[], lengkap}`, `Dok = {id, versi[]}`; tiap versi juga membawa `tipe` (`pdf|jpg|png|docx|xlsx|pptx`).
  Termin = termin Kontrak (nilai berlaku).
- `POST /:id/rapat` `{jenis: kickoff|pengendalian, tanggal, uraian(0–500)}` → 201 `{id, item}`; kick off kedua 409 `kickoff_sudah_ada`;
  > 24 rapat 409 `batas_rapat`. `PATCH /:id/rapat/:rapatId` `{tanggal, uraian, version}` → 200 `{item}`. `DELETE /:id/rapat/:rapatId`
  → 200 `{item}` (rapat + berkasnya dihapus lunak). Rapat paket lain/terhapus → 404.
- `POST /:id/pelaksanaan/berkas` multipart: `butir` (`paparan|dokumentasi` + `rapatId`, opsional `gantiId`; atau `bast` + `terminKe` 1–12),
  satu `file` ≤ 10 MB (PDF/JPG/PNG/DOCX/XLSX/PPTX, tipe dari isi; selain itu 400 `invalid_file_type`) → 201 `{id, versi, sha256, item}`.
  Field asing/salah pasangan 400; rapat/termin/`gantiId` tidak ada, terhapus, beda rapat/jenis, atau paket lain → 404/400. Butir
  Pelaksanaan lewat `POST /:id/berkas` → 400; butir lama lewat rute ini → 400.
- `DELETE /:id/pelaksanaan/berkas/:berkasId` → 200 `{item}` (semua versi berkas itu, lunak); id versi pengganti → 409 `status_tidak_sesuai`.
  `DELETE /:id/pelaksanaan/bast/:ke` → 200 `{item}`; tidak ada BAST aktif → 404. Berkas Pelaksanaan lewat `DELETE /:id/berkas/:id` → 409.
- Unduh: `GET /:id/berkas/:berkasId` (sudah ada) melayani berkas Pelaksanaan dengan Content-Type sesuai tipe.
- `POST /:id/tahap-selesai {tahap:3}` → 409 `pelaksanaan_belum_lengkap {kurang}` bila belum lengkap. Setelah selesai, mutasi yang membuat
  butir tidak lengkap → 409 `pelaksanaan_terkunci`. `PUT /:id/termin` yang menghilangkan termin ber-BAST → 409 `termin_ber_bast`.
- Progres tahap 3 = 60 + 5 + 5 + 0–10 (BAST). Audit `pelaksanaan.rapat.add|update|delete`, `pelaksanaan.berkas.add|delete`,
  `pelaksanaan.bast.delete`.
- **Rollback** image ke sebelum bagian E: tabel/kolom 100–101 diabaikan; Pelaksanaan kembali tanpa syarat.

### Bagian F — tahap Serah Terima (2026-12-12, deviasi **C32** diperluas, tanpa migrasi)

- `POST /:id/serah-terima/berkas` (manage, CSRF) multipart satu `file` tanpa field lain (field apa pun → 400) ≤ 10 MB, tipe dari isi
  (PDF/JPG/PNG/DOCX/XLSX/PPTX, selain itu 400 `invalid_file_type`) → 201 `{id, versi, sha256, item}`; tahap < 4 → 409 `tahap_belum_dimulai`;
  Dibatalkan 409 `status_tidak_sesuai`; > 20 versi 409 `batas_berkas`. (**Diubah bagian G:** field opsional `gantiId`, batas 40 berkas.) Boleh juga setelah Selesai (versi baru). Tidak ada rute hapus;
  rute hapus Pelaksanaan/Persiapan menolaknya (404/409). Unduh lewat `GET /:id/berkas/:berkasId`.
- `POST /:id/tahap-selesai` kini menerima `tahap` 0–4 (5 → 400). `tahap:4` wajib BAST serah terima (atau dokumen R5H36 jenis
  `SERAH_TERIMA` ber-PDF) → 409 `serah_terima_belum_lengkap {kurang:['bast']}`; sukses → `status:'Selesai'`, `fisik:100`,
  `tanggalSerahTerima` = hari ini WIB; riwayat `serah_terima`, audit `subbagsumda.pengadaan.serah_terima {lewat:'tahap'}`.
- `GET /:id` → `serahTerima {bast: Versi[] (dengan tipe), dokumenLama, lengkap, tanggal, bisaSelesai}`. Progres tahap 4 = 80 + 10 bila BAST ada.
- `POST /:id/serah-terima` (R5H36) tidak berubah.
- **Rollback** image ke sebelum bagian F: `tahap-selesai {tahap:4}` → 400 dan rute unggah BAST serah terima tidak ada (404); BAST yang
  sudah diunggah tetap tersimpan (butir `bast`, `termin_ke` NULL) tetapi tidak tampil; paket yang sudah Selesai tetap Selesai.

### Bagian G — dokumen bisa lebih dari satu (2026-12-12, deviasi **C32** diperluas, tanpa migrasi)

- Butir `spektek`, `hps`, `kontrak` (lewat `POST /:id/berkas`), BAST termin (`POST /:id/pelaksanaan/berkas {butir:'bast',terminKe}`) dan
  BAST serah terima (`POST /:id/serah-terima/berkas`) kini berupa **daftar dokumen**: unggah tanpa `gantiId` = dokumen baru; dengan field
  `gantiId` (UUID baris induk butir yang sama — untuk BAST: `termin_ke` yang sama / NULL) = versi baru dokumen itu (`induk_id`, 099).
  `gantiId` salah butir/termin/paket → 404 (`POST /:id/berkas` dengan butir berbeda → 400 seperti C3); bentuk salah → 400.
  Batas BAST per termin dan serah terima: 40 berkas (`batas_berkas`). Serah terima kini menerima satu field opsional `gantiId`.
- `DELETE /:id/berkas/:berkasId` kini juga untuk dokumen `spektek`/`hps`/`kontrak` (id baris induk; id versi pengganti → 409
  `status_tidak_sesuai`); kontrak sebelum tahap 2 → 409 `tahap_belum_dimulai`. Tahap yang sudah ditandai selesai tidak boleh kehilangan
  dokumen terakhir butir itu → 409 `persiapan_terkunci` / `kontrak_terkunci` / `pemilihan_terkunci` (transaksi dibatalkan). BAST tetap
  tanpa hapus. `DELETE /:id/spektek`, `/:id/hps/dokumen`, `/:id/kontrak/dokumen` (hapus semua) tetap ada, tidak lagi dipakai UI.
- `GET /:id` menambah `persiapan.spektek.dokumen`, `persiapan.hps.dokumen`, `kontrak.daftarDokumen`, `pelaksanaan.termin[].bastDokumen`,
  `serahTerima.dokumen`, masing-masing `[{id, versi: Versi[]}]` urut unggah, versi dinomori ulang per dokumen (terbaru dulu). Larik datar lama
  (`versi`, `dokumen`, `bast`) tetap ada dan kini berisi semua berkas aktif butir itu.
- **Review D1** (2026-12-12): berkas rapat (paparan/dokumentasi) dibatasi juga **500 per paket**, termasuk rapat dan berkas yang sudah
  dihapus lunak → 409 `batas_berkas` (selain 40 per rapat). **C2**: metadata audit kini menyimpan `termin`, `ganti`, `lewat`.
- **Rollback** image ke sebelum bagian G: data tidak hilang; dokumen spektek/HPS/kontrak/BAST yang terpisah tampil sebagai satu larik versi
  datar; `gantiId` untuk butir selain kualif/tawar → 400; hapus per dokumen hanya untuk kualif/tawar.

## R5H50 — Subbagsumda: Pengadaan Belanja Rutin (RPD per item) (2026-12-10, EXPRESS SAJA)

Rancangan `docs/R5H50-SUMDA-PENGADAAN-RUTIN.md` (K1–K18, K-R1–K-R6); deviasi **C30**; migrasi **093**; skenario **x29**. Prefix baru
`/api/v1/subbagsumda/pengadaan/rutin`, di-mount **sebelum** router paket R5H36 dan diakhiri `notFound` (path `/rutin/...` tak dikenal →
plain 404, tidak pernah ke `/:id` paket). Guard operasional **O**, strict (kunci body asing → 400 `invalid_body`, kueri asing → 400
`invalid_input`), id bukan UUID → 404, semua respons `no-store`. Hak memakai permission R5H36 (tanpa permission baru): **R** =
`subbagsumda.pengadaan.read` ∨ `.manage`; **M** = `.manage`. Endpoint paket R5H36 (termasuk `/capabilities`) **tidak berubah**.

| Method | Path | Hak | Ringkas |
|---|---|---|---|
| GET | `/opsi` | — | `{canRead,canManage,canExport,kategori:[{kode,label}×5],tahun:[…],tahunBerjalan,tahunBawaan,maksItem:500,maksPdf}`; tanpa R `tahun:[]` |
| GET | `/?tahun=&kategori=&q=` | R | `{tahun,items:[Item],subtotal:Subtotal,jumlah}`; satu tahun (bawaan K-R2), urut `urut, uraian`, `q` cari uraian/no kontrak (ILIKE ter-escape); subtotal mengikuti filter |
| GET | `/ringkasan?tahun=` | R | `{tahun,tahunTersedia,tahunBerjalan,jumlahItem,pagu,totalRpd,totalRealisasi,sisaPagu,penyerapan,melebihiPagu,perBulan:[{bulan,rencana,realisasi}×12],perKategori:[{kode,label,jumlah,pagu,totalRpd,totalRealisasi}×5]}` |
| GET | `/ekspor.csv?tahun=&kategori=&q=` | R | CSV BOM `;`: NO…SATUAN, PAGU RKAKL, NILAI KONTRAK, 12 rencana, TOTAL RPD, SISA PAGU, 12 realisasi, TOTAL REALISASI, PENYERAPAN %, baris SUBTOTAL; audit lebih dulu (gagal → 503) |
| POST | `/impor/pratinjau?tahun=&sheet=` | M | multipart `file` .xlsx ≤ 5 MB, tanpa field lain; **tidak menulis**. → `{sidik,harap,tahun,tahunJudul,sheet,sheets,kolom:{dikenali,diabaikan},ringkasan:{baris,baru,ubah,sama,galat,peringatan},itemTersimpan,baris:[…],peringatan:[{barisExcel,kode}]}` |
| POST | `/impor/terapkan?tahun=&sheet=&sidik=&harap=` | M | berkas yang sama + field `koreksi` opsional (JSON `{"<barisExcel>":"<KATEGORI>"}`, hanya baris `baru`, sekali) → `{tahun,baru,ubah,sama}` |
| POST | `/` | M | `{tahun,kategori,uraian,noKontrak?,volume?,satuan?,pagu,nilaiKontrak?,catatan?,urut?}` → 201 `{item}` (12 bulan bernilai 0) |
| GET | `/:id` | R | `{item}` |
| PATCH | `/:id` | M | isian POST **tanpa `tahun`** + `version` → `{item}` |
| PUT | `/:id/bulan` | M | `{version,bulan:[{bulan,rencana,realisasi}×12]}` (tepat 12, bulan 1–12 unik) → `{item}` |
| DELETE | `/:id?version=` | M | `{ok:true}`; 409 `ada_realisasi` bila ada realisasi > 0 (K13) |
| POST | `/:id/kontrak` | M | multipart PDF ≤ 5 MB (pemeriksa `bacaPdf`), mengganti yang lama → 201 `{item}` |
| GET | `/:id/kontrak` | R | octet-stream + attachment + nosniff + CSP sandbox + no-store; audit. `HEAD` → 405 `method_not_allowed` tanpa query/audit (tanpa CSRF, guard menjawab 403 lebih dulu) |
| DELETE | `/:id/kontrak` | M | → `{item}`; 404 bila tidak ada kontrak |

- `Item = {id,tahun,urut,kategori,kategoriLabel,uraian,noKontrak,volume,satuan,pagu,nilaiKontrak,catatan,bulan:[{bulan,rencana,realisasi}×12],
  totalRpd,totalRealisasi,sisaPagu,melebihiPagu,penyerapan,kontrak:{filename,size,uploadedAt,uploadedByName}|null,version,createdAt,
  createdByName,updatedAt,updatedByName}`. Rupiah = string digit (< 10^15); `sisaPagu` boleh negatif; `penyerapan` = string 2 desimal
  atau `null` bila pagu 0; `volume` string desimal (≤ 3 angka di belakang titik) atau `null`.
- **Rumus (K6)**: Total RPD = Σ rencana; sisa pagu = pagu − Total RPD; melebihi = Total RPD > pagu (tidak ditolak, K7). Dihitung SQL.
- **Impor**: tabel dicari lewat judul berawalan `I. BELANJA RUTIN`; kolom menurut teks judul; berhenti di SUBTOTAL/JUMLAH/TOTAL atau
  judul `II.` (tabel II tidak dibaca); bulan Excel = **rencana**; realisasi tidak pernah ditulis impor (K9); cocok = (tahun, `lower(uraian)`);
  kosong di berkas tidak menghapus no kontrak/volume/nilai kontrak (K-R3); kategori & urut item lama tetap (K-R5). Tahun = `?tahun` atau
  judul `T.A. NNNN`.
- **Kode galat baru**: `uraian_ganda` (409), `ada_realisasi` (409), `batas_item` (409, > 500 item/tahun), `tahun_wajib`, `kategori_wajib`,
  `berkas_bergalat`, `tabel_rutin_tidak_ditemukan`, `kolom_wajib_hilang`, `kolom_ganda`, `kolom_terlalu_banyak` (400),
  `berkas_berubah`, `pratinjau_kedaluwarsa` (409), `method_not_allowed` (405). Galat per baris pratinjau: `uraian_tidak_sah`,
  `nilai_tidak_sah`, `pagu_kosong`, `volume_tidak_sah`, `satuan_tidak_sah`, `uraian_ganda_berkas`. Peringatan: `tahun_judul_beda`,
  `subtotal_tidak_ditemukan`, `baris_tanpa_nilai`, `total_rpd_beda`, `sisa_pagu_beda`, `melebihi_pagu`.
- **Otorisasi**: PERMIT_SQL Subbagsumda (bukan Engine A/B), hak diputus sebelum query data dan sebelum body dibaca. Audit
  `subbagsumda.pengadaan.rutin.{create,update,bulan,delete,impor,impor_create,impor_update,kontrak.add,kontrak.delete,kontrak.download,export}`,
  metadata hanya `tahun,kategori,version,jumlah,baru,ubah,sama,filter`.
- **Object storage** `sd-rt/` (tabel berkas ke-29). **Rollback** ke image sebelumnya: `GET /pengadaan/rutin` → 404 `not_found` (pemegang R,
  ditangkap `/:id` paket) atau 403; path lebih dalam → plain 404; data dan objek tetap. Rollback ke Go tidak didukung.
- Golden: tidak berubah (tanpa permission/grant baru; pengadaan di luar harness).

## R5H49 — Subbagbinfung: Peta Proses Bisnis (2026-12-10, EXPRESS SAJA)

Rancangan `docs/R5H49-BINFUNG-PETA-PROSES-BISNIS.md` (P1–P11, K1–K14, R3); deviasi **C29**; migrasi **092**; skenario **x28**. Prefix
baru `/api/v1/subbagbinfung/peta-proses`, guard operasional **O**, strict, id bukan UUID → 404, semua respons `no-store`. Hak: **R** =
`subbagbinfung.peta_proses.read` ∨ `.manage`; **M** = `.manage`. Grant: op/staf/kasubbag R+M, kabagrenmin read.

| Method | Path | Hak | Ringkas |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canManage,tipe:['pdf','png','jpg','webp'],maksUkuran:10485760,maksVersi:20,maksPeta:1000,maksPetaTotal:3000,maksJudul:300,maksPiksel:40000000}` |
| GET | `/?q=&dihapus=1&page=&size=` | R | `{items:[Peta],total,page,size}` urut `updated_at DESC`; cari judul (ILIKE, `% _ \` literal) |
| POST | `/` | M | multipart `judul` (3–300) + satu `file` → 201 `{item}` (v1) |
| GET | `/:id` | R | `{item}`; peta dihapus tetap 200 (`dihapus:true`); query apa pun → 400 |
| PATCH | `/:id` | M | `{judul,version}` → `{item}`; tanpa perubahan → tanpa riwayat; 409 `sudah_dihapus` / `version_conflict` |
| POST | `/:id/versi` | M | multipart `file` + `catatan?` (≤ 500) → 201 `{versi,tipe,sha256,item}`; format boleh berbeda dari versi sebelumnya |
| GET | `/:id/versi` | R | `{items:[{versi,filename,tipe,tipeLabel,size,sha256,catatan,uploadedAt,uploadedByName}]}` |
| GET | `/:id/versi/:n/berkas` | R | `:n` 1–20 / `terbaru`; octet-stream + attachment + nosniff + CSP sandbox + no-store; audit (pratinjau = unduhan) |
| GET | `/:id/riwayat?page=&size=` | R | `{items:[{peristiwa∈{buat,ubah,versi,hapus},ringkasan,detail,oleh,pada}],total,page,size}` |
| POST | `/:id/hapus` | M | `{alasan?,version}` → `{ok:true}` (soft); 409 `sudah_dihapus` / `version_conflict` |

- `Peta = {id,judul,berkas:{versi,filename,tipe,tipeLabel,size,catatan,uploadedAt,uploadedByName},dihapus,dihapusAt,dihapusByName,dihapusAlasan,
  version,createdAt,createdByName,updatedAt,updatedByName}`.
- **Urutan**: hak (403) sebelum body → (POST `/`) `batas_peta` 409 / (POST `/versi`) 404, `sudah_dihapus` 409, `batas_versi` 409 → 413
  `file_too_large` / 400 `one_file_required` → field multipart hanya `judul` (atau `catatan`), masing-masing sekali (ganda/asing → 400
  `invalid_body`) → judul → nama `.pdf|.png|.jpg|.jpeg|.webp` → tipe dari isi → gambar: format cocok, 1 bingkai, sisi ≤ 16384, ≤ 40 MP, bukan
  ZIP tempelan (400 `invalid_file_type`) → segel (503) → objek sebelum transaksi → kunci, cek ulang → 201.
- **Batas (review)**: 409 `batas_peta` bila peta **aktif** ≥ 1000 atau total termasuk yang dihapus ≥ 3000. Bagian multipart yang dibuang
  pengurai karena batas (field ke-21 dst., berkas di field lain) → 400 `invalid_body`.
- **Pemeriksaan gambar (review)**: PNG ditelusuri chunk sampai `IEND` tepat di ujung (APNG `acTL/fcTL/fdAT` ditolak); JPEG ditelusuri
  segmen sampai `EOI` tepat di ujung; WEBP struktur RIFF tepat dengan flag VP8X cocok dengan chunk yang ada. Metadata (PNG teks/ICC,
  JPEG COM/APPn, WEBP ICCP/EXIF/XMP) dan 4 KB pertama tidak boleh memuat penanda `%PDF-`, `<html`, `<script`, `<svg`, `<iframe`,
  `<?php`, atau tanda ZIP → 400 `invalid_file_type`. Berkas asli disimpan utuh (tidak di-encode ulang).

- **WEBP** dikenali hanya di pemeriksa Binfung (`berkas-aman.js` `webpSah`): RIFF/WEBP utuh tanpa byte buntut, VP8/VP8L/VP8X, tanpa animasi.
  `detectFileType` tidak berubah → `/unit-work` dan menu Binfung lain tetap menolak WEBP.
- **Otorisasi**: PERMIT_SQL Binfung; hak baca diulang di WHERE daftar, detail, versi, unduh, kedua query riwayat. Audit
  `subbagbinfung.peta_proses.{create,update,versi.add,berkas.download,hapus}`, metadata `versi,version,tipe`.
- **Object storage** `bf-pb/`. **Rollback** ke image sebelumnya: `/peta-proses/*` → 404, data dan objek tetap.
- Golden: n:127/128 berubah (2 permission, 7 grant).

#### R5H49b — Peta Proses Bisnis di beranda (`/api/v1/beranda/peta-proses`, baca-saja)

Guard operasional; tanpa permission/migrasi baru. Hak = predikat `hakBeranda` (aktif, tanpa `must_change_password`, bukan
Superadmin, minimal satu grant aktif di unit **aktif** yang diikuti, role aktif non-superadmin; **tidak** menuntut permission apa pun —
role tanpa permission tetap melihat, penutupan akses = cabut grant / nonaktifkan role, akun, atau unit) — diperiksa di gerbang (403 `access_denied`)
dan **diulang di WHERE** setiap query. Bukan perluasan hak Subbagbinfung (`/subbagbinfung/peta-proses` tetap menolak divisi lain).

| Metode | Path | Respons |
|---|---|---|
| GET | `/?q=&page=&size=` | `{items:[{id,judul,updatedAt,berkas:{versi,filename,tipe,tipeLabel,size}}],total,page,size,maksUkuran}` — hanya peta **aktif**, urut terbaru diubah; query asing, `q` > 100 karakter/ganda, `page` ∉ 1–100000, `size` ∉ {10,25,50,100} → 400 `invalid_input`; JSON `no-store` |
| GET | `/:id/berkas` | versi **terbaru** peta aktif; header unduh sama dengan menu (octet-stream, attachment, nosniff, CSP sandbox, no-store); dihapus/tak dikenal/id bukan UUID → 404 tanpa audit; `HEAD` → 405 tanpa membuka berkas/audit; audit `subbagbinfung.peta_proses.beranda.download` `{versi}` |

Tanpa nama pengunggah, alasan hapus, riwayat, versi lama, sha256, atau kunci objek. Tidak ada rute mutasi (metode lain → 404). Pratinjau di frontend = unduhan, jadi setiap pratinjau tercatat di audit.
**Rollback** ke image sebelum R5H49b: `/beranda/peta-proses` → 404 (frontend menampilkan "belum tersedia"); tanpa data hilang (tanpa
migrasi/tabel); baris audit `beranda.download` yang sudah ada tetap. Golden tidak berubah.

## R5H48 — Subbagbinfung: ABK (impor Rekapitulasi SI ABK) (2026-12-09, EXPRESS SAJA)

Rancangan `docs/R5H48-BINFUNG-ABK.md` (A1–A12, K1–K15); deviasi **C28**; migrasi **091**; skenario **x27**. Menu ABK di frontend
kini hanya menampilkan hasil impor; **endpoint lama tidak berubah** (`/subbagbinfung/registry` termasuk `kind=abk`, Engine B).
Prefix baru `/api/v1/subbagbinfung/abk`, guard operasional **O**, strict (query/multipart/JSON asing → 400), id bukan UUID → 404,
semua respons `no-store`. Hak: **R** = `subbagbinfung.abk.read`; **I** = `subbagbinfung.abk.impor`. Grant: op/staf/kasubbag R+I,
kabagrenmin R.

| Method | Path | Hak | Ringkas |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canImpor (= read ∧ impor),maksUkuran:5242880,maksKesatuan:300,ambang:0.9,toleransiPersentase:0.005,tipe:['xlsx']}` |
| GET | `/impor?tahun=&ditarik=1&page=&size=` | R | `{items,total,page,size}`; urut periode akhir terbaru |
| POST | `/impor?mode=pratinjau[&sheet=]` | R + I | multipart `file` (.xlsx ≤ 5 MB) → 200 tanpa menulis apa pun |
| POST | `/impor?mode=simpan&sidik=&harap=[&sheet=]` | R + I | berkas yang sama → 201 `{item}` |
| GET | `/impor/:id` | R | `{item,ambang,kelompok:[{urut,nama,subtotal,baris:[…,kurang90]}],kurang90}`; snapshot dihapus tetap 200 |
| GET | `/impor/:id/berkas` | R | Excel asli; attachment + octet-stream + nosniff + CSP sandbox; audit |
| POST | `/impor/:id/hapus` | R + I | `{alasan?,version}` → `{ok:true}` (soft) |

- **item snapshot**: `{id,judul,sheet,periodeTeks,periodeAwal,periodeAkhir,tahun,jumlahBaris,jumlahKelompok,jumlahPeringatan,jumlahKurang90,
  total:{kesatuan,bebanKerja,jumlahWaktu,jumlahInput,dsp,persentase},filename,size,createdAt,createdByName,ditarik,ditarikAt,ditarikByName,
  ditarikAlasan,version}`. Persentase pecahan (0.8696), `null` bila DSP 0.
- **pratinjau**: `{sidik,harap,berkas:{filename,size},sheet,sheets,judul,periode:{teks,awal,akhir,tahun}|null,total,kelompok:[{urut,nama,jumlah,
  subtotal}],baris:[{urut,kelompok,kelompokUrut,nomor,barisExcel,kesatuan,bebanKerja,jumlahWaktu,jumlahInput,dsp,persentase,persentaseHitung}],
  kurang90,galat[≤200],galatTerpotong,peringatan[≤200],peringatanTerpotong,pembanding,kesatuanBaru[≤50],kesatuanHilang[≤50],duplikat,bisaDisimpan}`.
  Galat/peringatan `{baris?,kolom?,kode,…}`: galat `sel_kosong, sel_galat_excel, angka_tidak_sah, angka_ambigu, angka_negatif, bukan_bulat,
  teks_tidak_sah, teks_terlalu_panjang, kesatuan_ganda, total_ganda, total_tidak_ada, tidak_ada_baris, periode_kosong, periode_berbeda,
  periode_tidak_sah, skala_persentase, terlalu_banyak_kelompok`; peringatan `persentase_tidak_cocok, persentase_kosong, dsp_nol,
  total_tidak_cocok, periode_lintas_tahun, tahun_judul_berbeda, tanpa_kelompok, kelompok_kosong, periode_sudah_ada`.
- **Urutan E3/E4**: hak (403) sebelum body → query strict → (simpan) `batas_snapshot` 409 → 413 `file_too_large` / 400 `one_file_required`,
  `invalid_body` → nama .xlsx → (simpan) 409 `berkas_berubah` → tipe dari isi (400 `invalid_file_type`) → urai (400 `bukan_xlsx`,
  `sheet_tidak_ditemukan {sheets}`, `kolom_wajib_hilang`, `kolom_ganda`; 413 `terlalu_banyak`) → simpan: 400 `berkas_bergalat`,
  503 `evidence_encryption_unavailable`, lalu di bawah kunci 409 `sudah_diimpor` / `batas_snapshot` / `pratinjau_kedaluwarsa` → 201.
- **Otorisasi**: PERMIT_SQL Binfung; hak baca (`abk.read`) diulang di WHERE daftar, detail (header + baris), unduh, dan query
  duplikat/pembanding pratinjau. Audit `subbagbinfung.abk.{impor,hapus,berkas.download}`, metadata hanya `tahun,jumlah,version`.
- **Batas (review)**: total inflate per permintaan impor 16 MB (workbook + sharedStrings + sheet yang dicoba; sheet bertarget sama
  dicoba sekali) → melebihi = 400 `bukan_xlsx`; nama sheet kendali/> 31/kosong → 400 `sheet_tidak_sah`; kuota 409 `batas_snapshot` bila
  snapshot **aktif** ≥ 300 atau total termasuk yang dihapus ≥ 1000.
- **Pemeriksa paket Office Binfung (berlaku semua menu)**: sejak R5H48 menerima `(xl|word|ppt)/printerSettings/printerSettingsN.bin`
  (≤ 64 KB, relasi wajib bertipe `…/printerSettings`) — dipakai Perkasatfung/Perkap/SOP, Dokumen Hukum/Perpol, SPIP, ABK. `.bin` lain,
  makro, ActiveX, OLE tetap 400 `invalid_file_type`.
- **Object storage**: objek `bf-ab/`. **Rollback** ke image sebelumnya: `/abk/*` → 404, snapshot dan objek tetap; pengecualian
  printerSettings ikut hilang (unggahan Office berpengaturan printer di menu Binfung lain kembali 400; berkas tersimpan tetap terbaca).
- Golden: n:127/128 berubah (2 permission, 7 grant).

## R5H47 — Subbagbinfung: SPIP (data dukung per tahun, organisasi, uraian, butir) (2026-12-08, EXPRESS SAJA)

Rancangan `docs/R5H47-BINFUNG-SPIP.md` (S1–S12, D0–D8); deviasi **C27**; migrasi **090**; skenario **x26**. Menggantikan menu
"Reformasi Birokrasi & SPIP" di frontend; **endpoint lama tidak berubah** (`/subbagbinfung/registry` termasuk `kind=rb`,
`opsi-dropdown rb-status`). Prefix baru `/api/v1/subbagbinfung/spip`, guard operasional **O**, body/query/multipart strict
(kunci asing → 400), id URL bukan UUID → 404, id di body/filter query bukan UUID → 400, body JSON ≤ 32 KB, semua respons
`no-store`. Hak: **R** = `subbagbinfung.spip.read` ∨ `.manage`; **M** = `.manage`; **K** = `.master`; **RK** = R ∨ K.
Grant: op/staf R+M, kasubbag R+M+K, kabagrenmin R.

| Method | Path | Hak | Ringkas |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canManage,canMaster,klasifikasi[7],jenisOrganisasi[3],tipe[6],maksUkuran,maksBerkas:20,maksBerkasTotal:60,maksVersi:20,maksKegiatan:200,tahunMin,tahunMax,tahunBerjalan}` |
| GET | `/tahun` | R | `{items:[2026,…]}` tahun yang punya kegiatan aktif |
| GET | `/organisasi?nonaktif=1&tahun=` | RK | `{items:[{id,nama,jenis,jenisLabel,urutan,aktif,version,jumlahKegiatan?}]}`; `jumlahKegiatan` hanya bila `tahun` diisi DAN pemanggil memegang read/manage |
| POST · PATCH `/:id` · DELETE `/:id?version=` | `/organisasi` | K | `{nama(2–150),jenis,urutan?}`; 409 `nama_sudah_dipakai` / `version_conflict` / `master_terpakai` / `batas_master` |
| GET | `/uraian?nonaktif=1` | RK | `{items:[{id,kode,judul,urutan,aktif,version,butir:[{id,nomor,teks,aktif,version}]}]}`; 1.2 sebelum 1.10 |
| POST · PATCH `/:id` · DELETE `/:id?version=` | `/uraian` | K | `{kode(1–20),judul(3–500),urutan?}`; 409 `kode_sudah_dipakai`; DELETE hanya tanpa butir |
| POST | `/uraian/:id/butir` | K | `{nomor(1–999),teks(3–1000)}`; 409 `nomor_sudah_dipakai` / `master_nonaktif` |
| PATCH · DELETE `?version=` | `/butir/:id` | K | DELETE hanya tanpa kegiatan (termasuk yang ditarik) → selain itu 409 `master_terpakai` |
| GET | `/ringkasan?tahun=&organisasi=` | R | pohon uraian → butir `{jumlahKegiatan,jumlahBerkas}` tanpa yang ditarik; master nonaktif ikut hanya bila punya kegiatan |
| GET | `/kegiatan?tahun=&organisasi=&butir=&q=&ditarik=1&page=&size=` | R | `tahun` wajib; `{items,total,page,size}` |
| POST | `/kegiatan` | M | `{tahun(number),organisasiId,butirId,nama(3–300),klasifikasi}` → 201; 400 master tidak ada; 409 `master_nonaktif` / `batas_kegiatan` |
| GET | `/kegiatan/:id?ditarik=1` | R | `{item,berkas:[…versiTerbaru]}`; kegiatan ditarik tetap 200 |
| PATCH | `/kegiatan/:id` | M | `{nama?,klasifikasi?,tahun?,organisasiId?,butirId?,version}` (pindah hanya ke master aktif, D3) |
| POST | `/kegiatan/:id/tarik` | M | `{alasan?,version}`; mutasi berikutnya 409 `sudah_ditarik` |
| GET | `/kegiatan/:id/riwayat?page=&size=` | R | peristiwa `buat,ubah,tarik,berkas_tambah,berkas_versi,berkas_tarik` |
| POST | `/kegiatan/:id/berkas` | M | multipart `file` ≤ 10 MB (+`catatan`); pdf/jpg/png/docx/xlsx/pptx dari isi; 409 `batas_berkas` (20 aktif / 60 total) |
| POST | `/kegiatan/:id/berkas/:bid/versi` | M | versi baru; 409 `batas_versi` (20) |
| GET | `/kegiatan/:id/berkas/:bid/versi` | R | daftar versi |
| GET | `/kegiatan/:id/berkas/:bid/versi/:n/berkas` | R | `:n` 1–20 / `terbaru`; attachment octet-stream + nosniff + CSP sandbox; audit `berkas.download` |
| POST | `/kegiatan/:id/berkas/:bid/tarik` | M | `{alasan?}`; semua versi tetap tersimpan dan terunduh |

- **Otorisasi**: PERMIT_SQL Binfung (bukan Engine A/B); hak baca diulang di WHERE setiap query baca termasuk unduh (versi ⋈
  berkas ⋈ kegiatan + hak dalam satu query, 404 sebelum object storage dan audit). Tanpa scope per organisasi.
- **Urutan**: hak sebelum body (403 mendahului 413); batas jumlah dicek sebelum body dan diulang di bawah kunci (409 mendahului 413).
  `version` kegiatan naik di setiap mutasi termasuk berkas.
- **Audit** `subbagbinfung.spip.{organisasi,uraian,butir}.{create,update,delete}`, `kegiatan.{create,update,tarik}`,
  `berkas.add`, `versi.add`, `berkas.tarik`, `berkas.download`; metadata daftar putih `tahun,klasifikasi,jenis,aktif,versi,version,tipe,berkas`
  (`berkas` = UUID berkas pada event berkas, review D3).
- **Bentuk item** (dipakai frontend dan dashboard):
  - kegiatan: `{id,tahun,organisasiId,organisasiNama,butirId,butirNomor,uraianId,uraianKode,nama,klasifikasi,klasifikasiLabel,jumlahBerkas,
    ditarik,ditarikAt,ditarikAlasan,ditarikByName,version,createdAt,createdByName,updatedAt,updatedByName}`
  - berkas (detail): `{id,ditarik,ditarikAt,ditarikAlasan,ditarikByName,createdAt,jumlahVersi,versiTerbaru:{versi,filename,tipe,size,catatan,uploadedAt,uploadedByName}}`
  - versi: `{versi,filename,tipe,size,sha256,catatan,uploadedAt,uploadedByName}`; riwayat: `{peristiwa,ringkasan,detail,berkasId,oleh,pada}`
  - ringkasan: `{tahun,organisasi:{id,nama,jenis,jenisLabel,aktif},uraian:[{id,kode,judul,aktif,butir:[{id,nomor,teks,aktif,jumlahKegiatan,jumlahBerkas}]}]}`
  - unggah: 201 `{id,versi:1,tipe,sha256}` (berkas baru) / `{versi,tipe,sha256}` (versi baru); tarik/hapus: `{ok:true}`
- **Object storage**: objek `bf-sp/` (tabel berkas ke-25 di branch ini; ke-26 setelah R5H46 Kendaraan bergabung).
- **Rollback** ke image Express sebelumnya: `/spip/*` → 404 (frontend baru: "Modul SPIP tidak tersedia"); tabel dan
  permission SPIP tetap ada tanpa dipakai; objek `bf-sp/` tidak disentuh pembersih lama.
- Golden harness: n:127 `/admin/permissions` dan n:128 `/admin/roles` berubah (3 permission, 8 grant) → rekam ulang.
## R5H46 — Subbagsumda: Kendaraan Dinas (ruang kerja Logistik) (2026-12-08, EXPRESS SAJA)

Migrasi `089_sumda_kendaraan.sql` (tabel `sdl_sumda_kendaraan`, `…_lampiran`, `…_pemegang`, `…_servis`, `…_riwayat`;
permission `subbagsumda.kendaraan.read`/`.manage`/`.approve`: Operator/Staf `read`+`manage`, Kasubbag ketiganya,
Kabagrenmin `read`). Rancangan `docs/R5H46-SUMDA-KENDARAAN.md` (K1–K23, R1–R20). Uji `verify/r5h46-sumda-kendaraan.js`,
skenario keamanan `x25`. DEVIATIONS C26. Guard operasional (**O**); hak pola PERMIT_SQL `umum.js` pada grant `subbagsumda`
(Superadmin 403): `Rv` = read, `Mv` = manage, `Av` = approve. Scope/klasifikasi tidak menyaring baris (K4/K21). Validasi
strict (kunci asing → 400 `invalid_body`); semua respons `no-store`. Prefix **`/api/v1/subbagsumda/kendaraan`**.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canManage,canApprove}` |
| GET | `/opsi` | Rv | `{jenis[],subsatker[]}` dari kendaraan belum Dihapus (≤ 200 masing-masing) |
| GET | `/jadwal` | Rv | `{ringkas:{pajak:{H-30,JATUH_TEMPO},stnk:{H-30,JATUH_TEMPO},servis:{H-14,JATUH_TEMPO}},items:[{jenisJadwal,tanggal,sisaHari,tahap,kendaraan}]}` (≤ 500). Tahap WIB; hanya status Aktif/Perbaikan; tanggal kosong = tanpa tanda |
| GET | `/rekap` | Rv | `{total,perGolongan:{R2,R4},luarSatker,tanpaNup,perSubsatker:[{subsatker,R2,R4,total}],perJenis:[{golongan,jenis,jumlah}],perKondisi:[{kondisi,jumlah}]}` tanpa Dihapus. `?format=xlsx` (satu-satunya query) → sheet `Rekap`, `Daftar R4`, `Daftar R2` berformat DATA R4 (bisa diimpor ulang, R11; tanpa NRP, R12). Audit `.export` ditulis **sebelum** berkas dikirim (gagal → 503) |
| GET | `/impor/contoh` | Mv | xlsx contoh (`Sheet1` judul dua baris + `Petunjuk`) |
| POST | `/impor?mode=pratinjau\|simpan&golongan=R2\|R4[&sheet=][&sidik=&harap=]` | Rv + Mv | multipart satu `.xlsx` ≤ 5 MB, ≤ 2000 baris. Hak diperiksa **sebelum** body dibaca. Pratinjau → `{sidik,harap,golongan,sheet,sheets,kolom:{dikenali,diabaikan},ringkasan:{baru,berubah,sama,galat,peringatan,…},galat[],peringatan[],perubahan[]}` tanpa menulis DB. Simpan: 409 `berkas_berubah` (sidik), 409 `pratinjau_kedaluwarsa` (harap). Pencocokan nomor rangka (tanpa spasi/huruf besar-kecil). Kendaraan yang sudah ada: field diperbarui bila sel terisi, **pemegang/subsatker tidak pernah diubah** (peringatan `pemegang_beda`/`subsatker_beda`, R9); baru: dua entri pemegang `impor` (lama, sekarang, R10). Galat 400 berkas: `bukan_xlsx`, `sheet_tidak_ditemukan`, `kolom_wajib_hilang`, `kolom_ganda`; 413 `terlalu_banyak`/`file_too_large` |
| GET | `/` | Rv | Query `q,golongan,jenis,kondisi,subsatker,luarSatker(0\|1),tanpaNup(1),status,jadwal(pajak\|stnk\|servis)+tahap,page,size∈{5,10,50,100}` → `{items,total,page,size}`. Tanpa `status` → Dihapus tidak ikut |
| POST | `/` | Mv | `{golongan,jenis,merekTipe,nopolDinas,nomorMesin,nomorRangka,tahun,cc,kondisi,bbm,kodeBarang,nup,subsatker,luarSatker,tanggalPajak,tanggalStnk,jadwalServis,catatan,pemegangPersonelId,pemegangTeks,pemegangJabatan}` → 201 `{item}`. Kode Barang (10 digit) + NUP berpasangan (R3). Pemegang personel **atau** teks; personel tidak Aktif/terarsip → 409 `personel_tidak_aktif`. 409 `nomor_rangka_ganda`/`nopol_ganda`/`kode_nup_ganda` (unik tanpa peka spasi/huruf di antara yang belum Dihapus) |
| GET | `/:id` | Rv | `{item,pemegang[],servis[] (≤ 200),servisTerpotong,lampiran[],riwayat[]}` |
| PATCH | `/:id` | Mv | Badan POST + `version`; hanya Aktif/Perbaikan (409 `status_tidak_sesuai`). Field pemegang boleh dikirim **sama**; berbeda → 409 `pakai_serah_terima` (K11) |
| POST | `/:id/aksi` | Mv / Av | `{aksi,catatan,version}`: `perbaikan`, `aktifkan`, `usulkan_hapus` (alasan ≥ 8) dengan Mv; `setujui_hapus`, `tolak_hapus` (alasan ≥ 8) dengan Av. Setujui wajib SK_PENGHAPUSAN yang diunggah **sejak** usulan (409 `lampiran_wajib`); pemutus bukan pengusul dan tidak mengubah kendaraan sejak usulan (403 `self_review_forbidden`, R1; CHECK DB). Tolak → status sebelum usulan |
| POST | `/:id/servis` | Mv | `{tanggal,jenis(RUTIN\|PERBAIKAN\|PEMERIKSAAN),uraian,pelaksana,km,kondisi,jadwalBerikutnya,koreksiDari,version}` → 201 `{item}`; memperbarui kondisi + jadwal servis. RUTIN wajib jadwal > tanggal; tanggal tidak di masa depan (WIB); `koreksiDari` kendaraan lain → 400 |
| POST | `/:id/serah-terima` | Mv | multipart tepat dua bagian: `data` (JSON ≤ 8 KB, kunci `tanggal,pemegangPersonelId,pemegangTeks,pemegangJabatan,subsatker,luarSatker,catatan,koreksiDari,version`) + `file` (BA PDF wajib). Hak diperiksa **sebelum** body dibaca. Entri `serah_terima`/`koreksi` terikat BA. Koreksi hanya entri terakhir (409 `bukan_entri_terakhir`, R5); entri kendaraan lain → 400 |
| POST | `/:id/lampiran` | Mv | multipart PDF + field `jenis` ∈ `STNK,BPKB,LAINNYA,SK_PENGHAPUSAN` (SK hanya saat Usulan Penghapusan, 409). BA hanya lewat serah terima (400). ≤ 20 per kendaraan tanpa menghitung BA (409 `batas_lampiran`, R7). Dihapus → 409. → 201 `{id,sha256}`. Disegel `SDL_EVIDENCE_KEY` (db) atau objek RustFS `sd-kd/` (s3) |
| GET | `/:id/lampiran/:lid` | Rv | PDF; lampiran kendaraan lain → 404; objek diambil setelah query. Audit `.lampiran.download` |
| DELETE | `/:id/lampiran/:lid` | Mv | BA/SK → 409 `lampiran_tetap` (R20); lainnya hanya pengunggah atau pemegang Av (403) |

Audit `subbagsumda.kendaraan.{create,update,perbaikan_status,aktifkan,usulkan_hapus,setujui_hapus,tolak_hapus,servis.add,serah_terima,
lampiran.add,lampiran.delete,lampiran.download,export,impor,impor_create,impor_update}`; metadata daftar putih
(`status,fields,version,golongan,jenis,jumlah` + ringkasan impor), tanpa nopol/rangka/mesin/nama/NRP/nama berkas (K22).

**Aditif di endpoint lama:** `GET /subbagsumda/laporan/ringkasan` mendapat kunci `kendaraan`
(`{terdaftar,pajakStnk30,servis14,perGolongan,perKondisi}`, `null` tanpa Rv) dan entri `register` `kendaraan`;
`/laporan/capabilities` mendapat `modul.kendaraan`; `GET /laporan/ekspor/kendaraan` baru (filter `status,kondisi,golongan`;
header `Golongan;Jenis;Merek/tipe;Nopol dinas;Nomor mesin;Nomor rangka;Tahun;CC;Kondisi;Jenis BBM;Kode barang;NUP;Pemegang;Subsatker;Luar satker;Pajak;STNK;Jadwal servis;Status`, tanpa NRP/id/catatan). Modul ekspor 20 → **21**.
Endpoint lain tidak berubah. Golden 127/128 (daftar permission/role) berubah karena tiga permission baru: rekam ulang oleh pemilik.

**Rollback.** Image sebelum R5H46. Skema 089 aditif (hanya tabel baru); path `/kendaraan` jatuh ke 404, laporan kembali 20 modul.
Objek `sd-kd/` tidak disentuh pembersih lama. Hal terbuka: arti RANJEN (kolom `bbm`, label "Jenis BBM"); pajak/STNK plat dinas (kolom opsional).

## R6C — Object storage RustFS untuk lampiran (2026-12-01, EXPRESS SAJA)

Rinci: `docs/R6C-OBJECT-STORAGE-RUSTFS.md`. **Tidak ada endpoint baru dan tidak ada endpoint yang berubah bentuk.**
Field, status sukses, nama berkas, `Content-Type`, dan `Content-Disposition` identik; `storage_key` tidak pernah
masuk respons. Yang berubah hanya tempat byte disimpan: bila `SDL_FILE_STORAGE=s3`, isi lampiran baru di 20 tabel (21 sejak R5H36: `sdl_sumda_pengadaan_dokumen`, prefix `sd-pg/`; 22 sejak R5H38: `sdl_binfung_perkasatfung_lampiran_versi`, prefix `bf-ps/`; 23 sejak R5H41: `sdl_binfung_dokumen_hukum_lampiran_versi`, prefix `bf-dh/`; 24 sejak R5H43: `sdl_binfung_perpol_lampiran_versi`, prefix `bf-pp/`; 25 sejak R5H46: `sdl_sumda_kendaraan_lampiran`, prefix `sd-kd/`; 26 sejak R5H47: `sdl_binfung_spip_berkas_versi`, prefix `bf-sp/`; 27 sejak R5H48: `sdl_binfung_abk_impor`, prefix `bf-ab/`; 28 sejak R5H49: `sdl_binfung_peta_proses_versi`, prefix `bf-pb/`)
berkas disimpan di RustFS (tersegel `SDL1`), baris lama tetap dibaca dari kolom lamanya.

Satu kode galat BARU, bentuk `{"error":"file_storage_unavailable"}` dengan status **503**, pada:

| Kapan | Endpoint |
|---|---|
| Unggah saat mode `s3` dan RustFS tidak terjangkau | semua endpoint unggah lampiran di `/urmin/surat-masuk/*` (termasuk `intake`), `/urmin/dispositions/*`, `/unit-work/*/records/*/files`, `/leadership/directives/draft/attachments`, `/leadership/directives/*/tindak-lanjut/berkas`, `/persuratan/*`, `/subbagren/budget/*`, `/subbagren/progar/*`, `/subbagren/perencanaan/*`, `/subbagsumda/{karier,diklat,kompetensi,cuti,kesejahteraan,kinerja,aset,arsip,kendaraan}/*` |
| Unduh baris yang isinya di RustFS saat RustFS tidak terjangkau atau konfigurasi S3 dikosongkan | endpoint unduh pasangannya |
| Alur turunan yang membaca berkas | TTD surat keluar Urmin (`/urmin/registry/:id/sign-approve`), `ttd-setujui` dan `dari-urmin` persuratan, verifikasi/review bukti Subbagren, pengesahan dokumen perencanaan |

Tidak ada baris yang tertulis setengah jadi pada 503 ini (objek dibatalkan; pembersih harian menyapu sisanya).
Kode integritas TIDAK berubah per tabel: objek hilang/rusak dijawab dengan kode yang sudah ada
(`attachment_integrity_failure`, `integrity_mismatch`, `unavailable` untuk arahan, `evidence_integrity_failure`;
verifikasi/review bukti anggaran tetap 409 `evidence_integrity_failure`).

Urutan status saat RustFS mati: 503 `file_storage_unavailable` dapat **mendahului** 409 yang diperiksa di dalam
transaksi (mis. `attachment_limit`, `batas_lampiran`, `outgoing_locked`), karena isi disimpan sebelum transaksi.
Otorisasi (403/404) tetap diperiksa lebih dulu. Saat RustFS hidup, urutannya sama dengan sebelum R6C.

`POST /persuratan/dari-urmin/:rid` (dan `ttd-setujui`, review realisasi Subbagren, pengesahan dokumen) dapat menjawab
409 `version_conflict` bila isi berkas sumber berganti di antara persiapan berkas (di luar transaksi) dan transaksi.

Rollback: `SDL_FILE_STORAGE=db` (unggahan baru kembali ke kolom lama; baris di RustFS tetap terbaca selama
`SDL_S3_*` dan `SDL_FILE_KEY` dibiarkan).
