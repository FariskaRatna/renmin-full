# R5H55 — Absen tahap 3: Keluar-Masuk dan Luar Struktur (Subbagsumda)

Status: **`/implementasi` selesai (2026-12-15): backend + frontend (arah C "seperti Excel", dipilih pemilik); menunggu persetujuan tampilan, lalu `/verifikasi` + `/review`.** K1–K5 dan R1–R19
disetujui pemilik sesuai rekomendasi. Branch `feat/r5h55-sumda-absen-keluar-masuk` dari `main` (R5H54 sudah di-merge, PR #28).
Migrasi 104 diterapkan di DB dev; `npm test` 253/253; verify R5H55 96/96 (+ regresi R5H52 118, R5H53 123, R5H33 91, R5H37 75);
keamanan 54/54 (x33); uji mutasi 8/8 merah. Belum di-push.

Nomor yang dipesan: migrasi **104**, skenario keamanan **x33**, deviasi **C36**.

## Kebutuhan (kata pemilik)

- 2026-12-07 (memory `sdl-absen-keputusan`, dikutip di R5H52/R5H53): Absen dibagi tiga tahap; **tahap 3 = `KELUAR-MASUK` + rincian
  `LUAR STRUKTUR`** (Sprin, TMT mulai/berakhir). Arti STATUS (`NKRI 7`, `NKRI 12`, `SIP 53 2`, `AKPOL 2025`) tidak diketahui → teks bebas.
- 2026-12-15: "menurut aku kita kerjakan yang yang A dulu deh ya" (A = kelanjutan Absen), lalu memilih rekomendasi untuk keempat
  pertanyaan di bawah.

## Temuan dari berkas contoh (`panduan/12. DESEMBER 2026 - DUMMY.xlsx`)

Berkas `12. AUTO UPDATE ABSEN DESEMBER 2026 - DUMMY.xlsx` hanya berisi sheet `Gabungan`; kedua sheet tahap 3 hanya ada di berkas DESEMBER.

| # | Temuan | Akibat |
|---|---|---|
| T1 | Sheet **`KELUAR-MASUK`**: 830 baris, kepala `NO · NAMA · PANGKAT · NRP · JABATAN · STATUS · TMT · KETERANGAN · NO TR` | Satu kejadian = satu baris |
| T2 | `STATUS` di sheet ini = **jenis kejadian**: `MASUK` 413, `KELUAR` 310, `PENSIUN` 59, `MENINGGAL` 33, `PTDH` 15. **Bukan** STATUS penugasan (`NKRI …`) di sheet nominatif | Kolom berjudul sama, arti berbeda (ketiga kalinya setelah T11 R5H52) — dibaca per sheet |
| T3 | `JABATAN` = jabatan **tujuan** untuk MASUK (mis. `PAMA DENSUS 88 AT POLRI`) atau jabatan **asal/tujuan luar** untuk KELUAR (`PAMA POLDA METRO JAYA`); kadang kosong | Disimpan apa adanya, tidak ditafsirkan |
| T4 | `KETERANGAN` campuran: status proses (`SUDAH MENGHADAP` 25×), jabatan lama/asal (`PAMEN LEMDIKLAT POLRI (DLM RANGKA …)`), sebab meninggal (`LAKA LANTAS (BUKAN DINAS)`), catatan (`DITSIDIK MENYATAKAN SUDAH PINDAH KE PMJ`) | Teks bebas; **sensitif** (sebab kematian, PTDH) → tidak masuk audit (K4) |
| T5 | `TMT` berupa serial tanggal Excel; `NO TR` = nomor telegram (`ST/1588/VI/KEP./2019`) | Di data dummy **semua** baris ber-TMT sama (46352 = 2026-11-26), ber-NRP sama (`79041532`), ber-TR sama, ber-nama sama → data sudah dianonimkan; uji kecocokan Master tidak bisa memakai berkas ini apa adanya |
| T6 | Sheet ini **kumulatif** (830 kejadian, bukan hanya bulan Desember) dan ikut di berkas tiap bulan | Impor ulang berkas bulan berikutnya **tidak boleh menggandakan** kejadian (R1) |
| T7 | Sheet **`LUAR STRUKTUR`**: 27 baris; 11 kolom nominatif yang sama dengan sheet lain + `NO SURAT 2024 · TMT MULAI 2024 · TMT BERAKHIR 2025 · NO SURAT 2026 · TMT MULAI 2026 · TMT BERAKHIR 2027` | Dua pasang Sprin per orang → disimpan sebagai **riwayat** (K3), tidak dibatasi dua |
| T8 | Format TMT Luar Struktur campuran: serial Excel **dan** teks (`20 Februari 2026`, `31 Desember 2027`) | Pengurai tanggal perlu nama bulan Indonesia |
| T9 | Ada Sprin dengan TMT berakhir **sebelum** TMT mulai (baris 3: mulai 2025-04-11, berakhir 2025-03-31); 2 baris tanpa Sprin sama sekali; beberapa baris tanpa pangkat/urutan | Peringatan impor, bukan galat (pemilik 2026-12-15: impor harus tetap masuk, lihat R5H54 K1) |
| T10 | Instansi penugasan hanya tertulis di JABATAN: `(PENUGASAN PD BNPT)`, `PD SKK MIGAS`, `PD DPR RI`, `PD KEMENSOS`, `PD KEMENKOP UKM`, `PD BNN`, `PD BIN`, `PADA BNPT` | Instansi bisa **diturunkan** dari jabatan (pola `PENUGASAN PD/PADA …` yang sama dengan R5H53 K2), dan bisa diubah manual |
| T11 | Modul **Karier & Mutasi** (R5H28) hanya mengurus **usulan** untuk personel yang sudah ada di Master (`UKP`, `KGB`, `MUTASI`, `PENYESUAIAN_JABATAN`); Master hanya punya status `Aktif/MPP/Pensiun/Nonaktif` | Tidak ada tempat untuk kejadian masuk/keluar satuan dan tidak tumpang tindih; KELUAR-MASUK tetap register sendiri (K1) |
| T12 | Sejak R5H52 impor Absen sudah **mengabaikan** sheet `KELUAR-MASUK` dan enam kolom tambahan `LUAR STRUKTUR` (dicatat `diabaikan`) | Tahap 3 tinggal mulai membacanya |

## Keputusan

| # | Pertanyaan | Keputusan pemilik (2026-12-15) |
|---|---|---|
| K1 | Sumber KELUAR-MASUK dan pengaruhnya ke Master | **Register sendiri + petunjuk.** Diinput manual atau diimpor dari sheet `KELUAR-MASUK`. **Master tidak diubah otomatis.** Sistem menampilkan daftar **"perlu tindak lanjut"**: kejadian KELUAR/PENSIUN/MENINGGAL/PTDH yang personelnya di Master masih `Aktif`, dan kejadian MASUK yang NRP/NIP-nya belum ada di Master |
| K2 | Kaitan dengan bulan dan tutup buku | **Per bulan menurut TMT.** Layar menampilkan kejadian per bulan + jumlah per jenis. **Tutup buku** (R5H53) ikut membekukan kejadian bulan itu di arsip |
| K3 | Pencatatan LUAR STRUKTUR | **Riwayat Sprin per orang**: no. Sprin, instansi penugasan, TMT mulai, TMT berakhir; tidak dibatasi dua periode. Tanda **"berakhir ≤ 60 hari"** dan **"sudah berakhir"**. Bisa diimpor dari sheet `LUAR STRUKTUR`. **Tanpa lampiran PDF** |
| K4 | Akses dan data sensitif | **Ikut hak Absen**: `subbagsumda.absen.read` melihat (termasuk Kabagrenmin), `subbagsumda.absen.manage` input/impor. Keterangan tampil bagi pembaca Absen, **tidak masuk log audit**. Tanpa permission baru |
| K5 | STATUS `NKRI …` | Tetap teks bebas tanpa logika (keputusan 2026-12-07, tidak ditanyakan ulang) |

## Alur

### Keluar-Masuk (tab baru di halaman Absen)

1. Pilih **bulan** (bawaan bulan berjalan). Tampil tabel kejadian bulan itu (menurut TMT): jenis, TMT, nama, pangkat, NRP/NIP,
   jabatan, keterangan, no. TR, dan tanda kecocokan Master. Di atas tabel: jumlah per jenis (MASUK · KELUAR · PENSIUN · MENINGGAL ·
   PTDH) dan jumlah **perlu tindak lanjut**.
2. Pengelola (`absen.manage`) menambah, mengubah, atau menghapus kejadian lewat formulir (versi optimistis seperti bagian lain).
3. Kejadian dicocokkan ke Master lewat NRP/NIP (sama dengan impor Absen R5H52). Cocok → ditautkan ke personel; tidak cocok →
   tetap tersimpan dengan data yang diketik.
4. **Perlu tindak lanjut** (daftar tersendiri, lintas bulan): KELUAR/PENSIUN/MENINGGAL/PTDH tetapi personel di Master masih `Aktif`;
   MASUK tetapi NRP/NIP belum ada di Master. Petunjuk saja; perbaikan tetap dilakukan di Master Personel oleh pemegang hak Master.
5. Unduh .xlsx per bulan (kolom sama dengan sheet Excel), dengan jatah unduhan R5H54.

### Luar Struktur (tab baru di halaman Absen)

1. Daftar personel yang ditempatkan di bagian berkelompok **Luar Struktur** (R5H53 K3), dengan Sprin **terkini**: no. Sprin,
   instansi, TMT mulai, TMT berakhir, sisa hari, dan tanda `berlaku` · `berakhir ≤ 60 hari` · `sudah berakhir` · `belum ada Sprin`.
2. Buka satu personel → riwayat Sprin (terbaru di atas). Pengelola menambah/mengubah/menghapus Sprin.
3. Instansi otomatis diisi dari jabatan (`… (PENUGASAN PD BNPT)` → `BNPT`) bila kosong; bisa diubah.

### Impor (tab Impor Excel yang sudah ada)

Berkas bulanan yang sama: selain formasi dan Master (R5H52), pratinjau kini juga melaporkan **kejadian Keluar-Masuk baru / sudah
ada** dan **Sprin Luar Struktur baru / sudah ada**, lengkap dengan galat dan peringatan. Simpan tetap satu transaksi. Kejadian dan
Sprin yang sudah ada tidak digandakan (R1); yang tidak ada di berkas tidak dihapus.

### Tutup buku (R5H53)

Arsip bulan yang ditutup menyimpan juga **kejadian Keluar-Masuk ber-TMT bulan itu** (salinan beku) dan ringkasan per jenis.
Arsip lama (sebelum 104) tidak punya bagian ini dan ditampilkan "tidak tersedia".

## Backend yang melayani

**Express saja.** Sejak R6A (2026-11-30) `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express`; backend Go pensiun.
Rollback = image R5H54: rute baru 404, tabel 104 diam, data tetap.

## Endpoint baru/berubah (prefix `/api/v1/subbagsumda/absen`, usulan — dirinci di `/rencana`)

| Metode | Rute | Hak | Catatan |
|---|---|---|---|
| GET | `/keluar-masuk?bulan=YYYY-MM&jenis=&q=&page=&size=` | R | daftar + `ringkasan` per jenis + `tindakLanjut` (jumlah) |
| GET | `/keluar-masuk/tindak-lanjut?page=&size=` | R | daftar lintas bulan (K1) |
| POST | `/keluar-masuk` | M | `{jenis, tmt, nama, pangkat, nomor, jabatan, keterangan, noTr}` |
| PATCH | `/keluar-masuk/:id` | M | + `version` |
| DELETE | `/keluar-masuk/:id?version=` | M | hapus (lunak atau keras: R-pertanyaan) |
| HEAD/GET | `/keluar-masuk/unduh?bulan=` | R | .xlsx; HEAD 405 tanpa audit; jatah R5H54 |
| GET | `/luar-struktur?status=&q=&page=&size=` | R | personel kelompok Luar Struktur + Sprin terkini |
| GET | `/luar-struktur/:personelId/sprin` | R | riwayat Sprin |
| POST | `/luar-struktur/sprin` | M | `{personelId, nomor, instansi, tmtMulai, tmtBerakhir}` |
| PATCH | `/luar-struktur/sprin/:id` | M | + `version` |
| DELETE | `/luar-struktur/sprin/:id?version=` | M | |
| POST | `/impor` (berubah) | R+M(+U simpan) | pratinjau/simpan membaca `KELUAR-MASUK` dan kolom Sprin `LUAR STRUKTUR`; respons bertambah kunci (aditif) |
| POST | `/tutup-buku` (berubah) | M | arsip ikut menyimpan kejadian bulan itu |
| GET | `/tutup-buku/:periode/keluar-masuk` | R | kejadian beku arsip |

Semua mutasi di bawah kunci formasi `KUNCI_FORMASI` (sama dengan impor dan tutup buku) agar arsip konsisten. Hak M diputus sebelum
body dibaca (pola R5H53 D1). Respons yang sudah ada hanya bertambah kunci (aditif).

## Migrasi

**104** `db/migrations/104_sumda_absen_keluar_masuk.sql` (+ baris di `MANIFEST`), perkiraan:

- `sdl_sumda_absen_mutasi` — kejadian: `jenis` CHECK (`MASUK`,`KELUAR`,`PENSIUN`,`MENINGGAL`,`PTDH`), `tmt DATE`, `nama`, `pangkat`
  (teks seperti berkas), `nomor` (NRP/NIP teks), `personel_id` NULL FK, `jabatan`, `keterangan`, `no_tr`, `kunci` (sidik untuk
  dedup impor, UNIQUE parsial), `sumber` (`manual`/`impor`), `version`, jejak pembuat/pengubah. Indeks `(tmt)`, `(personel_id)`.
- `sdl_sumda_absen_sprin` — `personel_id` FK NOT NULL, `nomor`, `instansi`, `tmt_mulai`, `tmt_berakhir` (CHECK ≥ mulai, atau
  diperbolehkan untuk data impor yang salah: R-pertanyaan), `kunci` UNIQUE, `version`, jejak.
- `sdl_sumda_absen_arsip_mutasi` — salinan beku kejadian per arsip (FK ke `sdl_sumda_absen_arsip`), tanpa FK ke personel.

Tanpa ALTER tabel lama, tanpa permission baru. Batas ukuran (jumlah kejadian per impor, per arsip) di aplikasi + CHECK.

## Otorisasi

Bukan engine A maupun B: modul Subbagsumda memakai `permit()`/`need()` → `PERMIT_SQL` (`umum.js`), seperti R5H52/R5H53.
`subbagsumda.absen.read` = baca semua rute baru; `subbagsumda.absen.manage` = mutasi Keluar-Masuk dan Sprin; impor simpan
tetap menuntut `subbagsumda.personel.update` (R5H52 R5) karena ikut menulis Master. Scope `unit` Subbagsumda via grant; Superadmin
ditolak (`AuthorizeOperational`); `must_change_password` memblokir. Penyaringan di SQL (tidak ada data yang disaring setelah SELECT).
Audit: `subbagsumda.absen.mutasi.create/update/delete`, `…sprin.*`, impor/tutup buku bertambah angka — **tanpa** nama, NRP/NIP,
keterangan, no. TR, no. Sprin, atau instansi.

## Rencana uji

- **Unit** (`npm test`): pengurai sheet `KELUAR-MASUK` (jenis, TMT serial, kolom kosong), pengurai Sprin (serial + `20 Februari 2026`,
  berakhir < mulai → peringatan), turunan instansi dari jabatan, kunci dedup, status Sprin (`berlaku`/`≤ 60 hari`/`berakhir`),
  aturan tindak lanjut, uji hak (403 sebelum body/query) untuk rute baru.
- **Verify** `apps/backend-express/verify/r5h55-sumda-absen-keluar-masuk.js`: CRUD + versi basi 409; per bulan menurut TMT;
  tindak lanjut (KELUAR ber-Master Aktif, MASUK tanpa Master); impor berkas sintetis dua kali → tidak ada duplikat; Sprin riwayat +
  status; tutup buku membekukan kejadian bulan itu dan tidak berubah setelah kejadian diubah; unduh xlsx; bersih-bersih data uji.
- **Keamanan x33**: guard tanpa jejak di semua rute baru (anonim, Superadmin + app demo, grant unit lain, tanpa keanggotaan,
  `must_change_password`), matriks R/M, 403 sebelum body besar, CSRF/Origin, strict/`__proto__`, bidi/NUL/zero-width di teks,
  tanggal/jenis/bulan tidak sah, IDOR (`:id` dan `personelId` yang tidak ada/terhapus), keterangan dan no. TR tidak masuk audit
  maupun badan galat, xlsx tanpa `<f>` (nama `=HYPERLINK`), HEAD 405 tanpa audit, pencabutan hak seketika.
- **Regresi**: verify r5h52, r5h53, r5h33; `npm run verify`; harness golden tidak terdampak (tidak ada kasus absen).

## Di luar cakupan

- Perubahan Master otomatis dari kejadian (K1): menonaktifkan personel, membuat personel baru, mengubah bagian/jabatan.
- Lampiran PDF Sprin atau TR (K3).
- Pengingat email/notifikasi Sprin berakhir (cukup tanda di layar).
- Grafik dan perbandingan antarbulan; arti STATUS `NKRI …` (K5).
- Menyatukan dengan Karier & Mutasi (T11).

## Pertanyaan untuk `/rencana` (dijawab di Rencana Implementasi § 5)

- R1 Kunci dedup impor Keluar-Masuk (T6): `nomor + jenis + tmt + no_tr + jabatan` dinormalkan? Data dummy berisi baris identik
  (T5) — baris yang benar-benar sama dalam satu berkas dihitung sekali atau sebanyak barisnya?
- R2 Hapus kejadian/Sprin: keras atau lunak; boleh mengubah kejadian ber-TMT di bulan yang sudah ditutup buku (arsip tetap beku)?
- R3 Sprin berakhir < mulai dari impor: tolak baris (peringatan) atau simpan apa adanya dengan tanda?
- R4 Luar Struktur menampilkan personel dari **formasi** (slot di bagian kelompok Luar Struktur) atau dari **Master** (unit kerja)?
- R5 Ambang "berakhir ≤ 60 hari" tetap atau bisa diatur?

## Rencana Implementasi

> Disusun 2026-12-15 (`/rencana`, subagent `planner`) di checkout `feat/r5h55-sumda-absen-keluar-masuk` (ditumpuk di atas R5H54).
> Nomor diperiksa terhadap kode: migrasi terakhir **103** (MANIFEST `src/migrations/index.js:172`), skenario terakhir **x32**
> (`security/index.js:142`), deviasi terakhir **C35** (`DEVIATIONS.md:100`) → rilis ini **104 / x33 / C36**. K1–K5 tidak berubah.
> Temuan kode yang tidak cocok dengan bagian di atas dicatat T13–T24; R1–R19 **menunggu persetujuan pemilik**.

### 0. Temuan dari membaca kode (T13–T24)

| # | Temuan | Bukti | Akibat |
|---|---|---|---|
| T13 | Status Master sejak 075 **hanya `Aktif` / `Tidak aktif`** (`MPP`/`Pensiun`/`Nonaktif` sudah dikonversi). T11 di atas keliru | `personel.js:59–60`; `075_sumda_personel_notulen.sql:3, 45–48` | "Masih Aktif" = `status='Aktif' AND deleted_at IS NULL`. Masuk C36 |
| T14 | Pengurai tanggal `20 Februari 2026` **sudah ada**: `tanggalSel` membaca serial Excel (+`date1904`), `d-m-yyyy`, `yyyy-mm-dd`, `d <bulan Indonesia> yyyy`, tahun 1940–2100 | `personel-normalisasi.js:60–86` | T8 tidak perlu pengurai baru (R12) |
| T15 | `sheetRekap` hanya mengecualikan nama **persis** `KELUAR-MASUK`; varian `KELUAR MASUK` dibaca sebagai calon nominatif lalu diabaikan diam-diam (`kolom_wajib_hilang`) | `absen-urai.js:48`, `:121–125` | Nama sheet dikenali longgar `/^KELUAR\s*-?\s*MASUK$/i` (R12) |
| T16 | Batas 10.000 baris berlaku untuk **semua sheet terpilih bersama** (`maxBarisTotal`); sheet KM kumulatif terus tumbuh | `absen-urai.js:17, 93–96`; `xlsx-baca.js:184` | Panggilan `bacaXlsxBanyak` kedua khusus KM, batas sendiri, **`budget` inflate bersama** (R12) |
| T17 | `harap` berisi **tepat 9 angka** (`HARAP_RE`); uji hak memakai `'0.0.0.0.0.0.0.0.0'` | `absen-impor.js:34–36`; `test/sumda-absen-hak.test.js:16` | Angka KM/Sprin ikut `harap` → 13 angka (R15) |
| T18 | Master dihapus lunak di aplikasi, tetapi **verify lain menghapus personel fisik** saat bersih-bersih | `068:30`; `verify/r5h53-sumda-absen-rekap.js:93` | FK Sprin `ON DELETE RESTRICT`; verify r5h55 menghapus Sprin uji sebelum personel; verify lain tidak membuat Sprin |
| T19 | Pratinjau R5H52 memperlakukan personel **tidak Aktif** sama dengan nomor tak dikenal (review D2) agar `absen.read` tidak membaca status non-Aktif | `absen-impor.js:152–154` | Kecocokan KM: `aktif`/`tidak_ada`/`ambigu`/`tanpa_nomor` (R6) |
| T20 | Arsip 103 tidak bisa di-ALTER tanpa `REVIEWED_ALTERS`; `rekap JSONB` dibaca per kunci `jenis` | `safety.js:180–250`; `absen-arsip.js:131, 139–140` | Ringkasan KM di `rekap.keluarMasuk`; tanpa ALTER (R10) |
| T21 | Kelompok efektif bagian (`kelompok ?? kelompokBawaan(nama)`) hanya ada di JS | `absen-rekap.js:24–30` | Daftar Luar Struktur menerima **id bagian** (konfigurasi) dari JS; data personel tetap disaring di SQL |
| T22 | Skenario keamanan didaftarkan di `security/index.js` (`SCENARIOS`), bukan di `scripts/security-test-express.sh` | `security/index.js:68–143`; `security-test-express.sh:13` | x33 didaftarkan sesudah `:142` |
| T23 | Penjaga migrasi menolak substring `UPDATE ` (termasuk `ON UPDATE`) dan ALTER yang belum ditinjau | `safety.js:180, 240–249` | 104 hanya `CREATE TABLE`/`CREATE INDEX`; `safety.js` tidak diubah |
| T24 | Harness golden tidak punya kasus `/subbagsumda/absen*` | `harness/registry.js` | Golden **tidak berubah** |

### 1. Backend yang diubah

**Express saja.** `infra/Caddyfile:30–31` (`handle /api/* { reverse_proxy api-express:8080 }`) meneruskan seluruh `/api/*` ke Express;
Caddyfile tidak berubah; `apps/backend/` (Go, pensiun R6A) tidak disentuh. `src/app.js` tidak berubah: rute dipasang di router
Absen sebelum `router.use(notFound)` (`absen.js:393–397`) lewat `pasangKeluarMasukAbsen(...)` dan `pasangSprinAbsen(...)`.

**Rollback = image R5H54** (tidak ada rollback ke Go):

| Bagian | Perilaku image R5H54 di atas skema 104 |
|---|---|
| Start | Normal; `verify()` hanya memeriksa MANIFEST image itu (preseden R5H53 § 3) |
| Rute baru | 404 (`notFound` router Absen) |
| Tabel 104 | Diam, data utuh |
| Impor | Kembali mengabaikan sheet KM dan kolom Sprin; `harap` kembali 9 angka → pratinjau dari image baru 400 `invalid_input`, cukup pratinjau ulang |
| Tutup buku | Arsip yang ditutup image lama tanpa kejadian → `tersedia:false` saat maju lagi |
| Frontend | **Wajib ikut di-rollback** (tab baru akan 404; pelajaran R5H52 D4) |

Tidak ada migrasi balik.

### 2. Dampak kontrak API

**Endpoint lama tidak berubah**, hanya kunci aditif:
- `POST /impor` pratinjau: `ringkasan` + `kmBaris, kmBaru, kmSudahAda, kmSudahAdaBeda, kmDihapus, kmGandaDiBerkas, kmDilewati,
  sprinBaru, sprinSudahAda, sprinSudahAdaBeda, sprinDihapus, sprinDilewati`; `sheets.keluarMasuk` (nama | `null`);
  `keluarMasuk:{perJenis, perBulan:[{bulan,jumlah}] (≤ 36)}`. `harap` jadi 13 angka (buram bagi klien). `kolom.diabaikan` tidak lagi
  memuat kolom Sprin. Simpan: `ringkasan` bertambah kunci yang sama; audit `subbagsumda.absen.impor` bertambah angka.
- `GET /tutup-buku`: `items[].keluarMasuk:{jumlah, perJenis}|null`. `POST /tutup-buku`: `item.keluarMasuk`; > 5.000 kejadian
  sebulan → 409 `arsip_terlalu_besar` (kode lama).

Galat baru: `kejadian_ganda`, `sprin_ganda`, `batas_sprin` (409), `tmt_terbalik`, `personel_tidak_aktif` (400).

**Urutan pemeriksaan** (pola R5H53): GET → `need(R)` dulu → `kueriKetat` → data. POST/PATCH → `hakKelola` (M) **sebelum** `json`
(`BODY_LIMITS.SUMDA` 32 KB) → `need(M)` lagi di handler. DELETE → `need(M)` → `idParam` → `version`. Unduh → hak → validasi →
`jatahUnduh` (jatah R5H54 bersama).

**Endpoint baru (14 rute; R = `absen.read`, M = `absen.manage`):**

| Method | Path | Hak | Rincian |
|---|---|---|---|
| GET | `/keluar-masuk?bulan=&jenis=&q=&page=&size=` | R | `bulan` `YYYY-MM` 2020–2100 (kosong = bulan berjalan WIB); `jenis` ∈ 5 nilai; `q` ≤ 100 (nama/nomor/no. TR, wildcard di-escape); `size` ∈ {5,10,50,100} → `{bulan, items:[{id, jenis, tmt, nama, pangkat, nomor, jabatan, keterangan, noTr, sumber, version, master:{cocok, personelId}, tindakLanjut}], total, page, size, ringkasan:{MASUK,KELUAR,PENSIUN,MENINGGAL,PTDH,jumlah}, tindakLanjut:n, bulanDitutup:{versi}\|null}`. Urut `tmt, created_at, id`; saring/hitung/paginasi di SQL |
| GET | `/keluar-masuk/tindak-lanjut?alasan=&page=&size=` | R | `alasan` ∈ `masih_aktif`\|`belum_aktif` → `{items:[…, alasan], total, page, size, jumlah:{masihAktif, belumAktif}}` (R7) |
| POST | `/keluar-masuk` | M | `jenis`; `tmt` `YYYY-MM-DD` 1940–2100; `nama` 0–200; `pangkat` 0–60; `nomor` 0–64; `jabatan` 0–200; `keterangan` 0–1000; `noTr` 0–100. `nama` atau `nomor` wajib. Kunci asing → 400 `invalid_body`; teks kendali/Cf → 400. → 201; kunci kembar aktif → 409 `kejadian_ganda` |
| PATCH | `/keluar-masuk/:id` | M | Body sama + `version` (penggantian penuh); 404; 409 `version_conflict`; `kunci` tidak dihitung ulang (R19) |
| DELETE | `/keluar-masuk/:id?version=` | M | Hapus lunak (R2) → 204 |
| HEAD | `/keluar-masuk/unduh` | — | 405 + `Allow: GET`, tanpa query dan audit |
| GET | `/keluar-masuk/unduh?bulan=` | R | `bulan` wajib. `.xlsx` sheet `KELUAR-MASUK`, kolom `NO · NAMA · PANGKAT · NRP · JABATAN · STATUS · TMT · KETERANGAN · NO TR`, `inlineStr`, tanpa `<f>`. Audit `keluar_masuk.export {bulan, jumlah}` sebelum kirim; `nosniff`, `no-store`, `attachment`. Bisa diimpor ulang tanpa menggandakan |
| GET | `/luar-struktur?status=&q=&page=&size=` | R | `status` ∈ `berlaku`\|`segera_berakhir`\|`berakhir`\|`belum_mulai`\|`periksa`\|`tanpa_sprin` → `{items:[{personel, bagian, sprin:{id,nomor,instansi,instansiOtomatis,tmtMulai,tmtBerakhir,sisaHari}\|null, status}], total, page, size, ringkasan}` (R4, R5, R9) |
| GET | `/luar-struktur/:personelId/sprin` | R | Personel Aktif dan belum terhapus, kalau tidak 404 (T19) → `{personel, items:[{id, nomor, instansi, instansiOtomatis, tmtMulai, tmtBerakhir, tanggalTerbalik, status, sumber, version}]}`, terbaru di atas, ≤ 50 |
| POST | `/luar-struktur/sprin` | M | `personelId` (Aktif, kalau tidak 400 `personel_tidak_aktif`); `nomor` 0–100; `instansi` 0–100 (`''` = otomatis); `tmtMulai`, `tmtBerakhir` (`YYYY-MM-DD`\|`null`). `nomor` atau `tmtMulai` wajib. Berakhir < mulai → 400 `tmt_terbalik`. > 50 Sprin aktif → 409 `batas_sprin`; kembar → 409 `sprin_ganda` |
| PATCH | `/luar-struktur/sprin/:id` | M | Isian sama tanpa `personelId` + `version` |
| DELETE | `/luar-struktur/sprin/:id?version=` | M | Hapus lunak → 204 |
| GET | `/tutup-buku/:periode/keluar-masuk?versi=&jenis=&page=&size=` | R | `:periode` tidak sah → 404; arsip tidak ada → 404 `arsip_tidak_ada` → `{arsip:{periode,versi,aktif}, tersedia, items, total, page, size, ringkasan}`; arsip sebelum 104 → `tersedia:false` |

**Masalah data impor baru = peringatan semua** (R5H54 K1: berkas yang kini bisa disimpan tetap bisa disimpan); baris bermasalah
dilewati:
- KM: `km_jenis_tidak_dikenal`, `km_tmt_tidak_sah`, `km_identitas_kosong`, `km_teks_tidak_sah`, `km_nomor_tidak_sah`,
  `km_kolom_tidak_dikenali` (sheet dilewati), `kejadian_ganda_di_berkas`, `kejadian_ganda_beda_isi`, `kejadian_sudah_ada_beda`.
- Sprin: `sprin_nomor_tidak_dikenal` (personel tidak Aktif di Master), `sprin_tanggal_tidak_sah`, `sprin_tanpa_nomor` (tetap
  disimpan), `sprin_tanggal_terbalik` (tetap disimpan bertanda, R3), `sprin_sudah_ada_beda`.

**Batas:** KM ≤ 5.000 baris per berkas (lebih → 413 `terlalu_banyak`), Sprin ≤ 10 kelompok kolom per baris dan ≤ 5.000 per berkas.

**`API-CONTRACT.md`:** bagian baru "## R5H55 — Subbagsumda: Absen tahap 3 (Keluar-Masuk + Luar Struktur) (EXPRESS SAJA)" di atas
§ R5H53 (`:2518`): tabel di atas, aturan kunci/dedup, tindak lanjut, status Sprin, audit, rollback; plus rujukan di § R5H52 dan § R5H53.

### 3. Migrasi `db/migrations/104_sumda_absen_keluar_masuk.sql`

Hanya `CREATE TABLE`/`CREATE INDEX`: tanpa ALTER, UPDATE, permission baru, CASCADE, atau klausa ON-UPDATE (T23).

```sql
-- R5H55: Subbagsumda — Absen tahap 3: register Keluar-Masuk, riwayat Sprin Luar Struktur, kejadian beku di arsip.
-- Dokumen: docs/R5H55-SUMDA-ABSEN-KELUAR-MASUK.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
-- (1) Kejadian (K1, K2): TANPA personel_id — kecocokan Master dihitung saat dibaca (R6). `kunci` = sidik sha256 isi asal
--     (dihitung Express, tidak berubah saat diedit, R19); unik di antara baris belum dihapus; impor memeriksa semua baris
--     termasuk yang dihapus (R2), sehingga sheet kumulatif tidak membangkitkannya lagi.
-- (2) Sprin (K3): FK ke Master (RESTRICT); instansi '' = otomatis dari jabatan (R9); urutan tanggal TIDAK di-CHECK (R3).
-- (3) Arsip (K2): salinan beku kejadian per arsip 103; mutasi_id/p_id sengaja tanpa FK (pola 103).

CREATE TABLE sdl_sumda_absen_mutasi (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 jenis VARCHAR(9) NOT NULL CHECK (jenis IN ('MASUK','KELUAR','PENSIUN','MENINGGAL','PTDH')),
 tmt DATE NOT NULL CHECK (tmt BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
 nama VARCHAR(200) NOT NULL DEFAULT '' CHECK (nama = btrim(nama)),
 pangkat VARCHAR(60) NOT NULL DEFAULT '' CHECK (pangkat = btrim(pangkat)),
 nomor VARCHAR(64) NOT NULL DEFAULT '' CHECK (nomor = btrim(nomor)),
 jabatan VARCHAR(200) NOT NULL DEFAULT '',
 keterangan VARCHAR(1000) NOT NULL DEFAULT '',
 no_tr VARCHAR(100) NOT NULL DEFAULT '',
 kunci CHAR(64) NOT NULL CHECK (kunci ~ '^[0-9a-f]{64}$'),
 sumber VARCHAR(6) NOT NULL CHECK (sumber IN ('manual','impor')),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 dihapus_at TIMESTAMPTZ,
 dihapus_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 CONSTRAINT sdl_sumda_absen_mutasi_identitas_check CHECK (nama <> '' OR nomor <> ''),
 CONSTRAINT sdl_sumda_absen_mutasi_hapus_check CHECK ((dihapus_at IS NULL) = (dihapus_by IS NULL))
);
CREATE UNIQUE INDEX sdl_sumda_absen_mutasi_kunci_uq ON sdl_sumda_absen_mutasi(kunci) WHERE dihapus_at IS NULL;
CREATE INDEX sdl_sumda_absen_mutasi_kunci_idx ON sdl_sumda_absen_mutasi(kunci);
CREATE INDEX sdl_sumda_absen_mutasi_tmt_idx ON sdl_sumda_absen_mutasi(tmt) WHERE dihapus_at IS NULL;
CREATE INDEX sdl_sumda_absen_mutasi_nomor_idx ON sdl_sumda_absen_mutasi(lower(nomor), tmt DESC, created_at DESC)
 WHERE dihapus_at IS NULL AND nomor <> '';

CREATE TABLE sdl_sumda_absen_sprin (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 personel_id UUID NOT NULL REFERENCES sdl_sumda_personel(id) ON DELETE RESTRICT,
 nomor VARCHAR(100) NOT NULL DEFAULT '' CHECK (nomor = btrim(nomor)),
 instansi VARCHAR(100) NOT NULL DEFAULT '' CHECK (instansi = btrim(instansi)),
 tmt_mulai DATE CHECK (tmt_mulai BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
 tmt_berakhir DATE CHECK (tmt_berakhir BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
 kunci CHAR(64) NOT NULL CHECK (kunci ~ '^[0-9a-f]{64}$'),
 sumber VARCHAR(6) NOT NULL CHECK (sumber IN ('manual','impor')),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 dihapus_at TIMESTAMPTZ,
 dihapus_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 CONSTRAINT sdl_sumda_absen_sprin_isi_check CHECK (nomor <> '' OR tmt_mulai IS NOT NULL),
 CONSTRAINT sdl_sumda_absen_sprin_hapus_check CHECK ((dihapus_at IS NULL) = (dihapus_by IS NULL))
);
CREATE UNIQUE INDEX sdl_sumda_absen_sprin_kunci_uq ON sdl_sumda_absen_sprin(kunci) WHERE dihapus_at IS NULL;
CREATE INDEX sdl_sumda_absen_sprin_kunci_idx ON sdl_sumda_absen_sprin(kunci);
CREATE INDEX sdl_sumda_absen_sprin_personel_idx ON sdl_sumda_absen_sprin(personel_id, tmt_mulai DESC NULLS LAST, created_at DESC)
 WHERE dihapus_at IS NULL;

CREATE TABLE sdl_sumda_absen_arsip_mutasi (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 arsip_id UUID NOT NULL REFERENCES sdl_sumda_absen_arsip(id) ON DELETE RESTRICT,
 urut INTEGER NOT NULL CHECK (urut BETWEEN 1 AND 5000),
 mutasi_id UUID NOT NULL,
 jenis VARCHAR(9) NOT NULL CHECK (jenis IN ('MASUK','KELUAR','PENSIUN','MENINGGAL','PTDH')),
 tmt DATE NOT NULL,
 nama VARCHAR(200) NOT NULL,
 pangkat VARCHAR(60) NOT NULL,
 nomor VARCHAR(64) NOT NULL,
 jabatan VARCHAR(200) NOT NULL,
 keterangan VARCHAR(1000) NOT NULL,
 no_tr VARCHAR(100) NOT NULL,
 cocok VARCHAR(11) NOT NULL CHECK (cocok IN ('aktif','tidak_ada','ambigu','tanpa_nomor')),
 p_id UUID,
 CONSTRAINT sdl_sumda_absen_arsip_mutasi_urut_uq UNIQUE (arsip_id, urut)
);
```

- **MANIFEST** `src/migrations/index.js`, sesudah `:172`: `'sql/104_sumda_absen_keluar_masuk.sql',` dengan komentar R5H55.
- **`safety.js` tidak berubah** (tidak ada ALTER/UPDATE/DELETE; tidak perlu konstanta SQL).
- **`test/migrations.test.js`**: kasus "R5H55 104" pola 103 — `migrationSafetyIssue` = `''`; tiap pernyataan hanya
  `CREATE TABLE SDL_SUMDA_ABSEN_(MUTASI|SPRIN|ARSIP_MUTASI)` / `CREATE (UNIQUE )?INDEX`; token `SDL_` hanya
  `SUMDA_ABSEN_*|SUMDA_PERSONEL|USERS`; tanpa `ALTER `/`CASCADE`/`UPDATE `/`DELETE FROM`/`DROP `/`SDL_PERMISSIONS`; daftar `jenis`
  di CHECK sama persis dengan `JENIS_KM`; kasus negatif (ALTER arsip, FK `ON UPDATE CASCADE`) ditolak.
- **Gladi**: salinan DB dev `--migrate` dua kali (kedua no-op), DB baru dari nol, `npm test`. Gladi atas `pg_dump` produksi oleh pemilik.
- **Deploy**: ☑ **Izinkan migrasi** (104; bersama 102–103 bila belum).

### 4. Otorisasi

- **Bukan Engine A maupun B**: pola Subbagsumda `permit(pool)` → `need()` → `PERMIT_SQL` (`umum.js:38–47, 94–100`), satu
  `SELECT EXISTS`: user aktif, `NOT must_change_password`, anggota unit `subbagsumda`, grant belum dicabut/kedaluwarsa, role aktif
  dan bukan superadmin, permission ada. Mount memakai `requireOperational` (Superadmin 403, CSRF + Origin untuk non-GET).
- **Tanpa permission baru (K4):**

| Hak | Permission | Role (102) | Rute |
|---|---|---|---|
| R | `subbagsumda.absen.read` | op, staf, kasubbag Sumda, **kabagrenmin** | 7 GET (+ unduh) |
| M | `subbagsumda.absen.manage` | op, staf, kasubbag Sumda | POST/PATCH/DELETE kejadian dan Sprin |
| R+M+U | + `subbagsumda.personel.update` | yang memiliki | `POST /impor?mode=simpan` (tetap R5H52 R5) |

- **Penyaringan di SQL:** daftar KM `WHERE dihapus_at IS NULL AND tmt >= $bulan AND tmt < $bulan + 1 month [AND jenis] [AND q]`
  + `LIMIT/OFFSET`; kecocokan Master `LEFT JOIN LATERAL (… sdl_sumda_personel WHERE deleted_at IS NULL AND status='Aktif' AND
  (nrp|nip cocok))`; tindak lanjut CTE `DISTINCT ON (lower(nomor)) … ORDER BY lower(nomor), tmt DESC, created_at DESC, id DESC`
  lalu `WHERE` alasan, hitung dan paginasi di SQL; Luar Struktur `PENEMPATAN_CTE … WHERE b_id = ANY($1::uuid[])` + `LEFT JOIN
  LATERAL` Sprin terkini + status dihitung di SQL; arsip `WHERE arsip_id=$1`. `$1` Luar Struktur = id bagian konfigurasi (T21),
  bukan hasil saring data orang.
- **Audit** (metadata daftar putih): `subbagsumda.absen.keluar_masuk.{create|update|delete} {version, fields}`,
  `…keluar_masuk.export {bulan, jumlah}`, `subbagsumda.absen.sprin.{create|update|delete} {personelId, version, fields}`; impor dan
  tutup buku bertambah angka. **Tanpa** nama, NRP/NIP, jenis per subjek, keterangan, no. TR, no. Sprin, instansi, jabatan — juga
  tidak di badan galat atau log.

### 5. Jawaban R1–R5 dan keputusan tambahan (menunggu persetujuan pemilik)

| R# | Pertanyaan | Rekomendasi | Alasan |
|---|---|---|---|
| R1 | Kunci dedup KM; baris identik dalam satu berkas | `kunci = sha256(jenis ‖ tmt ‖ nomor ‖ noTr)` dinormalkan; nomor kosong → nama + pangkat. **Jabatan dan keterangan tidak masuk kunci.** Kunci sama dalam satu berkas dihitung **sekali** + peringatan `kejadian_ganda_di_berkas` (`…_beda_isi` bila kolom lain beda; baris pertama dipakai) | Sheet kumulatif sering dikoreksi teksnya; satu orang + jenis + TMT + TR = satu kejadian. Data dummy (T5) mengerut ke ±5 kejadian — benar menurut aturan; pratinjau menampilkan `kmGandaDiBerkas` |
| R2 | Hapus keras/lunak; ubah kejadian di bulan tertutup | **Lunak** untuk kejadian dan Sprin; impor tidak membangkitkan kunci yang pernah dihapus (`kmDihapus`). Kejadian di bulan tertutup **boleh** diubah/dihapus; respons membawa `bulanDitutup`, UI memperingatkan, arsip tetap beku, tutup ulang tersedia | Hapus keras + sheet kumulatif = muncul lagi bulan depan. Koreksi TR sering terlambat |
| R3 | Sprin berakhir < mulai dari impor | **Simpan** dengan `tanggalTerbalik`, status `periksa`, peringatan; formulir menolak 400 `tmt_terbalik`; DB tanpa CHECK urutan | R5H54 K1: impor masuk dulu, perbaikan lewat layar |
| R4 | Luar Struktur dari formasi atau Master | Dari **penempatan** (`PENEMPATAN_CTE`): personel Aktif yang unit kerjanya jatuh ke bagian berkelompok Luar Struktur | Angka sama dengan kolom Luar Struktur di rekap R5H53 |
| R5 | Ambang 60 hari | **Konstanta tetap** `AMBANG_SPRIN_HARI = 60` | Sesuai K3; pengaturan berarti tabel/rute tambahan tanpa kebutuhan |
| R6 | Kaitan kejadian ke Master | **Tidak disimpan**; kecocokan dihitung saat dibaca. Personel tidak Aktif dijawab `tidak_ada` | Tidak basi; tidak membuka status non-Aktif (T19); tidak menghalangi bersih-bersih |
| R7 | Aturan "perlu tindak lanjut" | Hanya **kejadian terakhir per nomor**: KELUAR/PENSIUN/MENINGGAL/PTDH + `aktif` → `masih_aktif`; MASUK + `tidak_ada` → `belum_aktif`. Tanpa nomor tidak masuk daftar | KELUAR 2019 lalu MASUK 2024 tidak boleh ditandai. "Belum ada di Master" dibaca "belum ada sebagai personel Aktif" (C36) |
| R8 | Sprin wajib personel Master | **Ya**, personel Aktif; baris sheet tanpa padanan → peringatan, Sprin dilewati | K3 = riwayat per orang |
| R9 | Instansi otomatis | `instansi ''` = otomatis dari **jabatan Master**, pola `(PENUGASAN )?(PD\|PADA) <X>` berbatas kata; isian manual tetap | Pola R5H53 (`kelompok NULL` = otomatis) |
| R10 | Arsip | Kejadian beku di `sdl_sumda_absen_arsip_mutasi` + `rekap.keluarMasuk`; **Sprin tidak diarsip** | Tanpa ALTER 103; K2 hanya menyebut kejadian |
| R11 | Batas | Impor ≤ 5.000 baris KM dan ≤ 5.000 Sprin; arsip ≤ 5.000 kejadian per periode; ≤ 50 Sprin aktif per personel; unduh ≤ 5.000 baris | Data nyata 830 kumulatif; batas ±6× |
| R12 | Membaca sheet KM | `bacaXlsxBanyak` kedua (nama longgar, batas 5.000, `budget` bersama), `cariJudul` + peta sendiri (`STATUS` → jenis), tanggal via `tanggalSel`. Dengan kueri `sheet=` tahap 3 tidak dibaca | T14–T16 |
| R13 | Kejadian/Sprin sudah ada tapi isi berkas beda | **Tidak ditimpa**; dihitung `…SudahAdaBeda` + peringatan | Koreksi di layar menang atas berkas bulanan |
| R14 | Hapus bagian/personel | Hapus bagian tidak memengaruhi KM; Sprin hanya hilang dari daftar. Personel diarsipkan/Tidak aktif → Sprin-nya 404, KELUAR selesai dari tindak lanjut, MASUK jadi `belum_aktif` | Mengikuti R6/R8 |
| R15 | `harap` | 13 angka (9 lama + `kmBaru, kmSudahAda, sprinBaru, sprinSudahAda`) | Simpan menolak pratinjau basi (T17) |
| R16 | Kunci konkurensi | Semua mutasi KM/Sprin + impor simpan + tutup buku di `KUNCI_FORMASI` | Arsip konsisten; volume kecil |
| R17 | Unduh Luar Struktur | **Tidak** di R5H55 | Tidak ada di K3 |
| R18 | TMT di masa depan | **Boleh** | Telegram terbit sebelum TMT |
| R19 | Kunci saat diedit | **Tidak berubah**; POST memeriksa kembaran, PATCH tidak | Kalau dihitung ulang, kejadian terkoreksi akan diimpor ulang |

### 6. Berkas dibuat / diubah

- **Migrasi**: `db/migrations/104_sumda_absen_keluar_masuk.sql` (baru); `src/migrations/index.js` (MANIFEST); `test/migrations.test.js`.
- **Express** (`apps/backend-express/src/modules/subbagsumda/`):
  - Baru: `absen-tahap3.js` (murni: `JENIS_KM`, `AMBANG_SPRIN_HARI`, `kunciKejadian`, `kunciSprin`, `instansiDariJabatan`,
    `statusSprin`, `bulanSah`, `uraiKeluarMasuk`, `uraiSprinKolom`); `absen-km.js` (`pasangKeluarMasukAbsen`: daftar, tindak
    lanjut, CRUD, unduh); `absen-sprin.js` (`pasangSprinAbsen`: Luar Struktur + Sprin).
  - Diubah: `absen-urai.js` (nama sheet longgar, panggilan kedua KM, kelompok kolom Sprin `NO SURAT|NO SPRIN [yyyy]` → `TMT MULAI`
    → `TMT BERAKHIR` dipasangkan menurut urutan kolom); `absen-impor.js` (klasifikasi + simpan KM/Sprin, `harap` 13, respons/audit
    aditif); `absen-arsip.js` (tutup buku menyalin kejadian + `rekap.keluarMasuk`, rute arsip KM); `absen.js` (dua `pasang…`).
  - Tidak diubah: `absen-tempat.js`, `absen-rekap.js`, `absen-baca.js` (hanya di-import), `umum.js`, `src/app.js`, `infra/*`, seed.
- **Uji**: `test/sumda-absen-tahap3.test.js` (baru); `test/sumda-absen-urai.test.js`, `test/sumda-absen-hak.test.js` (HARAP 13 +
  rute baru), `test/sumda-absen-unduh.test.js`; `verify/r5h55-sumda-absen-keluar-masuk.js` (baru); `security/scenarios/r5h55.js`
  (baru) + `security/index.js` (`x33_r5h55_sumda_absen_keluar_masuk_guard`).
- **Frontend** (`apps/frontend/src/`, ikut `docs/DESIGN-BRIEF.md`): `SumdaAbsenR5H52.tsx` (tab `keluar-masuk`, `luar-struktur` untuk
  semua pemegang R); baru `SumdaAbsenKeluarMasukR5H55.tsx` (pemilih bulan, jumlah per jenis + tindak lanjut, tabel, formulir,
  panel tindak lanjut, unduh, peringatan bulan tertutup), `SumdaAbsenLuarStrukturR5H55.tsx` (daftar + saringan status, lencana,
  riwayat Sprin, formulir), `SumdaR5H55.css`; diubah `SumdaAbsenImporR5H52.tsx` (peringatan + ringkasan KM/Sprin),
  `SumdaAbsenTutupBukuR5H53.tsx` (jumlah kejadian per arsip + tombol kejadian; "tidak tersedia" untuk arsip lama),
  `SumdaAbsenGalat.ts` (5 galat baru).
- **Dokumen**: API-CONTRACT (§ R5H55), DEVIATIONS **C36** (ditulis sebelum kode), `docs/R2D5-SECURITY-TESTS.md` (x33, 54/54),
  `MIGRATION-PLAN.md`, dokumen ini; `CLAUDE.md` (103 berkas SQL — 079 dicadangkan — sampai `104_*.sql`, +3 tabel, 54/54, x33) **hanya dengan izin pemilik**.
- **Go**: tidak ada.

### 7. Urutan kerja (route → authz → handler → test per irisan)

1. DEVIATIONS C36 (T13–T24 + R yang disetujui).
2. Migrasi 104 + MANIFEST + `migrations.test.js` → `npm test` → gladi di salinan dev.
3. `absen-tahap3.js` + uji unit.
4. `absen-km.js`: daftar + tindak lanjut → uji hak → CRUD → verify A–C.
5. Unduh KM (HEAD 405, jatah) → verify D.
6. `absen-sprin.js`: daftar + riwayat + CRUD → uji hak → verify E.
7. Impor (urai + impor, `harap`) → unit → verify F, lalu verify r5h52.
8. Tutup buku + rute arsip KM → verify G, lalu verify r5h53.
9. x33 + uji mutasi § 8.4.
10. Frontend: 2–3 arah wireframe (DESIGN-BRIEF) → **persetujuan pemilik** → bangun → `npm run build` → browser 1440/390.
11. Dokumen (CLAUDE.md setelah izin).
12. `/verifikasi`, lalu `/review`.

### 8. Pengujian

**8.1 Unit (`npm test`)**: `kunciKejadian` (jabatan/keterangan tidak memengaruhi; nomor kosong → nama + pangkat; normalisasi);
`kunciSprin`; `instansiDariJabatan` (`(PENUGASAN PD BNPT)` → `BNPT`, `PD SKK MIGAS` → `SKK MIGAS`, `PADA BNPT`, `SPDAM` tidak cocok,
tanpa pola → `''`); `statusSprin` (batas 60/61, berakhir kemarin, `belum_mulai`, berakhir `null` = berlaku, terbalik = `periksa`);
`uraiKeluarMasuk` (TMT 46352 → 2026-11-26 dan teks; jenis/TMT/identitas buruk → peringatan, **bukan galat**; kembar sekali; > 5.000
→ 413); `uraiSprinKolom` (dua kelompok tahun beda, `20 Februari 2026`, tanpa Sprin, terbalik tetap ada); `sheetRekap('KELUAR MASUK')`;
hak: GET baru tanpa R → 403 tanpa query data, POST/PATCH tanpa M dengan body 1 MB → 403 (bukan 413), DELETE tanpa M → 403,
HEAD unduh → 405 tanpa query, HARAP 13 angka.

**8.2 `verify/r5h55-sumda-absen-keluar-masuk.js`** (data uji `awalanUji('55')`, bagian `UJI-R5H55 LUAR STRUKTUR`, `no_tr`
berawalan `UJI-R5H55`; bersih-bersih awal dan akhir: arsip_mutasi → arsip uji → Sprin → kejadian → formasi → bagian → personel → audit):
- A. Hak: kabag GET 200 / mutasi 403; Binfung 403; Superadmin 403; kueri/body asing 400.
- B. CRUD KM, versi basi 409, hapus, kembar aktif 409, POST sesudah hapus 201, per bulan menurut TMT, ringkasan, `bulanDitutup`.
- C. Tindak lanjut: KELUAR + Aktif → `masih_aktif`, lalu Tidak aktif → hilang; MASUK nomor asing → `belum_aktif`, personel dibuat →
  hilang; KELUAR 2019 + MASUK 2024 → hanya MASUK dinilai; Tidak aktif → `tidak_ada`.
- D. Unduh: sheet + 9 kolom, tanpa `<f>`, `=HYPERLINK(…)` tetap teks, audit ada, HEAD 405 tanpa audit, impor ulang → `kmBaru=0`.
- E. Luar Struktur: `tanpa_sprin`; +30 `segera_berakhir`, −1 `berakhir`, +100 `berlaku`; instansi otomatis lalu manual; formulir
  terbalik 400; personel Tidak aktif 404/400; jumlah = kolom Luar Struktur di rekap perpangkat.
- F. Impor sintetis (bagian + KELUAR-MASUK + LUAR STRUKTUR dua pasang Sprin, tanggal campuran, satu terbalik, satu tanpa Sprin, satu
  NRP asing): pratinjau angka + peringatan tanpa galat; simpan lalu ulang → `kmBaru=0, sprinBaru=0`; berkas bulan berikut (+3, satu
  jabatan dikoreksi) → `kmBaru=3`, lama tidak ditimpa; dihapus lalu ulang → tidak bangkit; diedit lalu ulang → tidak ganda; `harap`
  9 angka → 400.
- G. Tutup buku: arsip memuat kejadian bulan itu + ringkasan; kejadian diubah/dihapus sesudahnya → arsip tidak berubah; arsip tanpa
  kejadian → `tersedia:false` (dilewati dengan pesan bila dev punya arsip asli).
- K. Audit: metadata sejak mulai uji tanpa nama/NRP/keterangan/no. TR/no. Sprin/instansi uji.

**8.3 Skenario `x33_r5h55_sumda_absen_keluar_masuk_guard`** (role uji `br_r5h55_kelola` R+M, `br_r5h55_baca` R, `br_r5h55_m` M):
- [ ] Guard tanpa jejak di 14 rute: anonim 401; Superadmin 403 (GET + app demo); grant unit lain / tanpa keanggotaan /
  `must_change_password` 403; tanpa baris atau audit baru.
- [ ] Matriks: R saja → mutasi 403; M saja → GET 403; tanpa M dengan body 1 MB → 403 bukan 413.
- [ ] CSRF/Origin non-GET.
- [ ] Masukan jahat: kunci asing, `__proto__`/`constructor`, bidi/zero-width/NUL, `jenis` asing, `tmt` `2026-02-30`/`1939-12-31`,
  `bulan` `2026-13`/`../x`/larik, `size` 7, `version` string.
- [ ] IDOR: `:id` acak/terhapus, `personelId` acak/terhapus/Tidak aktif → 404/400 tanpa bocor status.
- [ ] Kerahasiaan: keterangan dan no. TR berpenanda tidak muncul di audit, badan galat, log.
- [ ] Unduh: tanpa `<f>`, `Content-Disposition` aman, `nosniff`, `no-store`, HEAD 405 tanpa audit.
- [ ] Arsip KM tidak bisa diubah (PATCH/DELETE → 404/405; hash isi tetap).
- [ ] Pencabutan grant/role/permission → seketika 403.
- [ ] Suite **53 → 54/54**.

**8.4 Uji mutasi** (dijalankan lalu dibatalkan, dicatat di C36): buang `hakKelola` di POST; `hakKelola` sesudah `json`; `kunci`
dihitung ulang saat PATCH; impor hanya memeriksa kunci aktif; tindak lanjut tanpa `DISTINCT ON`; kecocokan memakai personel non-Aktif;
tutup buku tanpa salinan kejadian; keterangan masuk audit — masing-masing harus membuat uji terkait merah.

**8.5 Regresi**: `npm test`, `node --check`, `npm run verify`; verify r5h52, r5h53, r5h33, r5h37; security 54/54 (x31, x32 tetap
hijau); frontend `npm run build`; browser Edge 1440/390 (op + kabag). **Harness golden tidak berubah** (tidak ada kasus absen, T24;
dicek ulang dengan `grep -r "subbagsumda/absen" apps/backend-express/harness`).

### 9. Risiko dan keputusan untuk pemilik

| # | Risiko | Mitigasi |
|---|---|---|
| a | Data dummy (T5) mengerut ke ±5 kejadian, terkesan impor rusak | Pratinjau menampilkan `kmGandaDiBerkas`; dijelaskan di UI/kontrak; uji dengan berkas buatan |
| b | Kunci R1 menyatukan dua kejadian sah dengan jenis, TMT, nomor, TR sama | Secara administratif sama; bila ada, jabatan bisa ditambahkan ke kunci (tanpa migrasi) |
| c | Sheet KM kumulatif terus tumbuh | Batas terpisah 5.000 (R12); lewat → 413 jelas; bisa dinaikkan di kode |
| d | FK Sprin → personel menghambat hapus fisik personel di verify lain | Hanya r5h55 membuat Sprin; urutan bersih-bersih terdokumentasi (T18) |
| e | Arsip lama tanpa kejadian | `tersedia:false` + "tidak tersedia" di UI |
| f | Rollback | Frontend ikut di-rollback; impor lama mengabaikan KM/Sprin tanpa kehilangan data |
| g | Data sensitif terbaca semua pemegang `absen.read` (K4) | Sesuai keputusan; audit/log/galat bersih (x33); unduhan diaudit |
| h | Bergantung pada R5H54 yang belum di-merge | Rebase sebelum `/implementasi`; nomor menyesuaikan |

**Keputusan yang perlu disetujui pemilik:** R1 (kunci tanpa jabatan/keterangan; kembar dihitung sekali) · R2 (hapus lunak; bulan
tertutup tetap bisa dikoreksi, arsip beku) · R3 (Sprin terbalik dari impor disimpan bertanda) · R4 (Luar Struktur dari penempatan) ·
R5 (60 hari tetap) · R6–R7 (kecocokan saat dibaca; tindak lanjut = kejadian terakhir per nomor) · R8–R9 (Sprin wajib personel Aktif;
instansi otomatis dari jabatan) · R10–R11 (Sprin tidak diarsip; batas 5.000/50) · R13, R19 (impor tidak menimpa; kunci tetap) ·
angka CLAUDE.md setelah merge.

### Calon isi DEVIATIONS C36

1. T11 dokumen `/fitur` keliru: status Master hanya `Aktif`/`Tidak aktif` sejak 075.
2. K1 "MASUK belum ada di Master" dilaksanakan sebagai "belum ada sebagai personel Aktif" (konsisten dengan review D2 R5H52).
3. `personel_id` FK di kejadian (usulan `/fitur`) diganti kecocokan saat dibaca (R6).
4. `sheetRekap` hanya mengenali nama persis `KELUAR-MASUK` (`absen-urai.js:48`).
5. `maxBarisTotal` 10.000 dipakai bersama semua sheet terpilih (`absen-urai.js:93–96`).
6. `harap` berformat tetap 9 angka (`absen-impor.js:36`): pratinjau lintas image ditolak 400 saat deploy/rollback.
7. Skenario keamanan didaftarkan di `security/index.js`, bukan `scripts/security-test-express.sh`.
8. (Dokumentasi) `DEVIATIONS.md` punya baris tabel C35 tanpa bagian "### C35" (rincian di dokumen R5H54).
9. (Bukan cacat) `tanggalSel` sudah menangani `20 Februari 2026`; T8 tidak perlu pengurai baru.

## Menyimpang dari rencana (`/implementasi`, 2026-12-15)

Semua kecil; tidak ada yang mengubah keputusan K1–K5 atau R1–R19.

| # | Rencana | Yang dibuat | Alasan |
|---|---|---|---|
| I1 | Kode peringatan Sprin: lima kode (§ 2) | Tambah `sprin_teks_tidak_sah` (no. Sprin berkarakter kendali/terlalu panjang), `sprin_tidak_lengkap` (hanya TMT berakhir, tanpa nomor dan TMT mulai), `sprin_batas` (> 50 Sprin per personel dari impor) | Tiga kasus yang tidak tertampung kode lama; semuanya peringatan, baris dilewati |
| I2 | Sprin "terkini" = TMT mulai terbaru | Yang **sudah mulai** dengan TMT mulai terbaru; bila belum ada, yang akan datang | Sprin perpanjangan yang belum mulai tidak boleh menutupi Sprin yang sedang berjalan (status `berlaku` tetap tampil) |
| I3 | Unduh Keluar-Masuk tanpa batas tertulis | > 5.000 kejadian sebulan → 409 `terlalu_banyak` | Sama dengan batas arsip (`MAKS_KM_ARSIP`); memori unduhan terbatas |
| I4 | — | Riwayat Sprin (`GET /luar-struktur/:personelId/sprin`) bertambah `sisaHari` per butir | Dipakai UI untuk "x hari lagi"; aditif |
| I5 | — | Verify bagian F menemukan **bug** di hasil urai: nomor personel menimpa nomor Sprin sehingga dua Sprin satu orang berkunci sama dan satu hilang. Diperbaiki (`nomorPersonel`) dan unit test yang keliru mengukuhkannya dibetulkan (`f075719`) | — |

### Frontend (arah C "seperti Excel", dipilih pemilik 2026-12-15)

- Tab baru **Keluar-Masuk** (`SumdaAbsenKeluarMasukR5H55.tsx`): kolom persis sheet (No · Nama · Pangkat · NRP/NIP · Jabatan · Status · TMT dd-mm-yyyy ·
  Keterangan · No. TR) + kolom Master; bulan (TMT), saringan status, cari, Unduh Excel; tambah/ubah lewat jendela modal, **Hapus di dalam
  jendela ubah** (satu tombol per baris agar tabel muat di 1440); tautan "n perlu tindak lanjut" membuka daftar lintas bulan.
- Tab baru **Luar Struktur** (`SumdaAbsenLuarStrukturR5H55.tsx`): satu tabel dikelompokkan per status Sprin dengan baris judul grup; instansi
  otomatis ditulis redup-miring; riwayat Sprin + tambah/ubah/hapus di jendela modal.
- **Tutup buku**: kolom jumlah Keluar-Masuk + tampilan kejadian beku per arsip. **Impor**: ringkasan Keluar-Masuk/Sprin, 17 kode peringatan
  baru, simpan aktif bila hanya ada kejadian/Sprin baru.
- Diuji di Edge 1440 dan 390 dengan data demo `DEMO-R5H55` (masih ada di DB dev untuk dilihat pemilik). Audit web-design-guidelines:
  placeholder, tanggal lokal (bukan UTC), `scope` baris grup, hover tautan diperbaiki; tanggal `dd-mm-yyyy` dan filter tanpa URL sengaja
  mengikuti pola Absen yang ada.
