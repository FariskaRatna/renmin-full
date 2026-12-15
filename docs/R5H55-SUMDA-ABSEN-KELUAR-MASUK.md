# R5H55 — Absen tahap 3: Keluar-Masuk dan Luar Struktur (Subbagsumda)

Status: **`/fitur` selesai (2026-12-15); menunggu `/rencana`.** Empat keputusan pemilik (K1–K4) diambil sesuai rekomendasi.
Branch `feat/r5h55-sumda-absen-keluar-masuk`, ditumpuk di atas R5H54 (`feat/r5h54-sumda-absen-pengerasan`, belum di-merge)
karena menyentuh modul Absen yang sama. Belum ada kode.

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

## Pertanyaan untuk `/rencana` (bukan keputusan bisnis besar; akan diberi rekomendasi)

- R1 Kunci dedup impor Keluar-Masuk (T6): `nomor + jenis + tmt + no_tr + jabatan` dinormalkan? Data dummy berisi baris identik
  (T5) — baris yang benar-benar sama dalam satu berkas dihitung sekali atau sebanyak barisnya?
- R2 Hapus kejadian/Sprin: keras atau lunak; boleh mengubah kejadian ber-TMT di bulan yang sudah ditutup buku (arsip tetap beku)?
- R3 Sprin berakhir < mulai dari impor: tolak baris (peringatan) atau simpan apa adanya dengan tanda?
- R4 Luar Struktur menampilkan personel dari **formasi** (slot di bagian kelompok Luar Struktur) atau dari **Master** (unit kerja)?
- R5 Ambang "berakhir ≤ 60 hari" tetap atau bisa diatur?
