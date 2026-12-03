# R5H33 — Subbagsumda: Master Personel versi notulen + impor Excel "DATA KGB DAN SL"

Status: **backend selesai (2026-12-02), frontend menunggu persetujuan wireframe**. Branch `feat/r5h33-sumda-personel-impor` (tag `pre-r5h33`); migrasi 075 + backend + verify (84 cek LULUS) + skenario x13 (suite 34/34) + uji mutasi; belum di-push. K1–K4 dijawab pemilik 2026-12-02; K5–K21 (usulan) disetujui pemilik 2026-12-02 ("lanjut ke /rencana"); K22–K45 (rencana) disetujui pemilik 2026-12-02 ("oke lanjutkan saja ya"), K29 gugur (T7 dikoreksi), **K35 sementara** (nilai enumerasi data asli belum dijawab); K32 diputus pemilik 2026-12-03 (pensiun = lahir + 60, otomatis, bisa dikoreksi; verify 91 cek LULUS). Gladi konversi status di DB lokal; gladi dengan salinan produksi menunggu dump dari pemilik.
Khusus Express (sejak R6A satu-satunya backend). Migrasi **075** (R5H15 digeser lagi ke **076**).
Lanjutan R5H27 (Master Personel, migrasi 068). Rilis pertama dari rangkaian notulen rapat Subbagsumda
(`panduan/notulen.txt`); rilis berikutnya (Absen & Gabungan Absen, KGB/Satyalancana/UKP, laporan KGB selesai,
Dikbang, data pernikahan, Penugasan Luar Struktur) memakai kolom yang disiapkan di sini.

Sumber:
- `panduan/notulen.txt` — bagian "Master Personel" dan "hide dulu untuk bagian kesejahteraan dan kinerja & pembinaan".
- `panduan/DATABASE KGB, SL, UKP - DUMMY.xlsx`, sheet **`DATA KGB DAN SL`** — format impor (2.972 baris dummy,
  28 kolom). Rumus di sheet itu: `TAHUN DIKPOL = YEAR(TMT PKT PERTAMA)`, `LAMA DINAS = DATEDIF(TMT PKT PERTAMA, TODAY(), "Y")`.
- `panduan/RAKAP DAFTAR KGB YANG SUDAH SELESAI - DUMMY.xlsx` — satu-satunya berkas yang memuat **tanggal lahir**.

## Kebutuhan (kata pemilik)

> "untuk yang master personel tuh harusnya diimport via excel sih … sepertinya untuk sekarang gunakan data kgb untuk master personel ya"

Notulen rapat (Master Personel):
> Dipilih mau pakai NRP atau NIP · Gelar langsung masuk ke nama lengkap · Hilangkan kepanjangan di pangkat, singkatan saja ·
> Jabatan dibuat pilihan (bisa ditambah di master data) · Unit Kerja diganti ke bagian (dibuat pilihan bisa ditambah lewat
> master data) · TMT pangkat pertama bukan TMT dinas · tambah suggest di tanggal pensiun · tambah tanggal lahir · Aktif dan
> tidak aktif saja di status · catatan administrasi dihilangkan · field tambah … dibawah jabatan · filter untuk setiap field ·
> hide dulu untuk bagian kesejahteraan dan kinerja & pembinaan

## Kondisi sekarang

- Master Personel R5H27 (`sdl_sumda_personel`): `nrp, nama, jenis (Polri/PNS), pangkat, jabatan, unit_kerja (teks bebas),
  tmt_dinas, tanggal_pensiun, status (Aktif/MPP/Pensiun/Nonaktif), catatan`. Tambah/ubah lewat form satu per satu; belum
  ada impor.
- Status **Aktif/MPP** dipakai sebagai syarat di **enam modul**: alert pensiun (`tahapSql`), Karier, Diklat, Cuti, Kinerja,
  Kesejahteraan (termasuk "terapkan status MPP/Pensiun"), serta Laporan & ekspor (R5H32). `unit_kerja` dipakai Karier
  (usulan mutasi), Diklat, Laporan (komposisi per unit), dan ekspor.
- Sudah ada pembaca XLSX tanpa dependensi (`src/http/xlsx.js`, dipakai impor myinterest R5H20) dan pola Master Data
  (`/admin/master`, `sdl_opsi_dropdown`).
- Data contoh bersifat **dummy**: 2.972 baris memakai satu NRP yang sama; tanggal campur format (teks `dd/mm/yyyy`,
  tanggal Excel asli, sebagian rusak seperti `0313-01-17`); pangkat PNS ditulis bebas (`PENGATUR / II C`, `PENDA TK I/III/B`).

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Siapa boleh mengimpor | **Kasubbagsumda + operator/staf**: semua yang boleh menambah **dan** mengubah personel (`personel.create` + `personel.update`). Selalu lewat **pratinjau** sebelum disimpan | Pemilik |
| K2 | Status personel | **Aktif / Tidak aktif murni** (tanpa keterangan alasan). Data lama: Aktif, MPP → **Aktif**; Pensiun, Nonaktif → **Tidak aktif**. Semua syarat "Aktif/MPP" di modul lain menjadi "Aktif". "Terapkan status MPP/Pensiun" dari Kesejahteraan tidak berlaku lagi (menu disembunyikan, K14) | Pemilik |
| K3 | Tanggal lahir | **Kolom opsional di impor**: diambil bila Excel memuat kolom `TANGGAL LAHIR`, kalau tidak dibiarkan kosong dan diisi lewat form. ~~Saran tanggal pensiun = lahir + 58~~ → **diubah pemilik 2026-12-03 (K32): tanggal pensiun otomatis = lahir + 60 tahun, bisa dikoreksi** | Pemilik |
| K4 | Kolom yang disimpan | **Semua kolom** sheet DATA KGB DAN SL, supaya rilis KGB/Satyalancana/UKP/pernikahan tidak perlu impor ulang. Dihitung sistem, tidak diimpor: `NO`, `TAHUN DIKPOL`, `LAMA DINAS` | Pemilik |
| K5 | Perilaku impor | **Tambah + perbarui**: NRP baru → personel baru; NRP yang sudah ada (belum terarsip) → diperbarui dari Excel; baris yang sama persis → dilewati. Personel yang **tidak** ada di Excel **tidak disentuh** (tidak dinonaktifkan) | Usulan |
| K6 | Pratinjau | Dua langkah tanpa menyimpan berkas di server: unggah → pratinjau `{baru, berubah, sama, galat}` + daftar baris galat dengan nomor baris Excel & alasan + contoh perubahan per kolom → unggah ulang berkas yang sama dengan `simpan` → disimpan **dalam satu transaksi** (semua atau tidak sama sekali). Berkas yang berubah di antara keduanya terdeteksi (sidik jari SHA-256 dari pratinjau) → 409 | Usulan |
| K7 | Baris galat | Baris galat **tidak** ikut disimpan; baris sah tetap bisa disimpan (pemakai memilih "simpan yang sah"). Batas 5.000 baris dan 5 MB per berkas | Usulan |
| K8 | NRP / NIP | Satu kolom (notulen "pilih NRP atau NIP"). Disimpan sebagai **teks** (angka nol di depan dipertahankan). Jenis ditentukan: `PNS` bila NIP 18 digit atau pangkat golongan PNS atau `TANDA = PNS WANITA`, selain itu `Polri` | Usulan |
| K9 | NRP ganda di dalam satu berkas | Semua baris dengan NRP itu **galat** ("NRP ganda di baris 12, 40"), tidak ada yang dipilih diam-diam | Usulan |
| K10 | Pangkat | Disimpan sebagai **kode**: Polri dari master pangkat (singkatan, mis. `BRIPTU`; varian `BRIPTU/II/B` dikenali), PNS ke daftar golongan `III/b` dst. (varian `PENATA/III/C`, `PENDA TK I/III/B`, `PENGATUR / II C` dikenali). Tampilan **singkatan saja** di semua layar (notulen). Pangkat tak dikenal → galat | Usulan |
| K11 | Jabatan & Bagian | Jadi **pilihan dari master data** (dua set baru di Master Data: `Jabatan Sumda`, `Bagian`). Saat impor, nilai yang belum ada di master **ditambahkan otomatis** (ditandai "baru" di pratinjau). `unit_kerja` diganti **bagian**; nilai lama dipindah ke bagian | Usulan |
| K12 | Kolom baru | Tanggal lahir · nivelering (di bawah jabatan — "field tambah … dibawah jabatan") · tanda (Polki/Polwan/PNS Wanita) · agama · **TMT pangkat pertama** (menggantikan TMT dinas, notulen) · pangkat pertama · TMT pangkat terakhir · TMT MDS · TMT pangkat perwira · Dikpol pertama · Dikbang akhir · Dikum · TMT KGB · KGB (tahun/"SUDAH MAKSIMAL") · tanda kehormatan · SL 8/16/24/25/32 (Ada/Sudah/kosong) · status pernikahan. Hanya kolom notulen yang tampil di daftar; sisanya di detail (bagian "Data kepegawaian") | Usulan |
| K13 | TMT dinas lama | Kolom `tmt_dinas` dipakai ulang sebagai **TMT pangkat pertama** (label berubah; data lama dipertahankan apa adanya karena biasanya sama untuk personel yang belum pernah naik dari jalur lain) | Usulan |
| K14 | Menu disembunyikan | **Kesejahteraan** dan **Kinerja & Pembinaan** dihapus dari sidebar Sumda dan dari kartu dashboard/laporan (notulen "hide dulu"). Data, endpoint, dan permission tetap ada; tidak dihapus | Usulan |
| K15 | Catatan | Kolom **catatan administrasi disembunyikan** dari form dan detail; data lama tetap tersimpan (tidak dihapus) | Usulan |
| K16 | Gelar | Gelar ikut di nama lengkap (seperti Excel: `FAZLILLAH, S.H.`); tidak ada kolom gelar terpisah. Batas nama dinaikkan bila perlu (lihat Migrasi) | Usulan |
| K17 | Filter | Daftar Master Personel bisa disaring per kolom: pangkat, jenis, jabatan, bagian, nivelering, status, tanda, agama, Dikum, Dikbang; pencarian nama/NRP tetap | Usulan |
| K18 | Tanggal di Excel | Diterima: tanggal Excel asli, teks `dd/mm/yyyy`, `dd-mm-yyyy`, `d Bulan yyyy` (Indonesia). Tanggal tidak sah (`0313-01-17`, `1005/1998`, 31 Feb) → **galat baris**, tidak ditebak. Rentang 1940–2100 | Usulan |
| K19 | Kolom STATUS di Excel | Berarti **status pernikahan** (`MENIKAH`/`BELUM MENIKAH`), bukan status aktif. Semua personel hasil impor baru berstatus **Aktif** | Usulan |
| K20 | Audit | Satu event per impor `subbagsumda.personel.impor` `{baru, berubah, sama, galat, baris}` + event per personel yang dibuat/diubah (pola R5H27), tanpa nama/NRP di metadata | Usulan |
| K21 | Kode & migrasi | R5H33, migrasi **075**; R5H15 → **076** | Usulan |

## Alur

**Impor**
```
 [Unggah .xlsx]  →  pratinjau: 2.950 baru · 12 berubah · 3 sama · 7 galat (daftar baris + alasan)
        │                     └─ jabatan/bagian baru yang akan ditambahkan ke master
        └─ [Simpan yang sah]  →  unggah ulang berkas yang sama  →  satu transaksi  →  ringkasan hasil
```
1. Tombol **Impor Excel** di Master Personel (bagi K1). Unduh contoh format (`TANGGAL LAHIR` opsional).
2. Sheet yang dibaca: `DATA KGB DAN SL` (nama sheet lain → pilih sheet). Kolom dicocokkan dari **judul baris 1**, bukan
   posisi; kolom tak dikenal diabaikan, kolom wajib (`NAMA`, `NRP`, `PANGKAT`) hilang → berkas ditolak.
3. Pratinjau menampilkan ringkasan, baris galat (nomor baris Excel + alasan), dan contoh perubahan per kolom untuk baris
   "berubah".

**Master Personel** (notulen)
- Daftar: Nama (bergelar), NRP/NIP, Pangkat (singkatan), Jabatan, Nivelering, Bagian, Tanggal pensiun, Status
  (Aktif/Tidak aktif) + filter per kolom (K17).
- Form: pilihan Jabatan & Bagian dari master (bisa "tambah baru"), tanggal lahir → saran tanggal pensiun, TMT pangkat
  pertama, tanpa catatan.
- Detail: bagian baru "Data kepegawaian" (kolom K12 lainnya).

## Backend yang melayani

Express saja. Sejak R6A `infra/Caddyfile` meneruskan **seluruh `/api/*`** ke `api-express`; tidak ada perubahan Caddy.
Endpoint lama yang berubah semuanya milik R5H27–R5H32 (Express-only, di luar 142 endpoint asli); sesuai
[Aturan kontrak API](../CLAUDE.md) perubahan dicatat di `API-CONTRACT.md` dan diuji.

## Endpoint baru / berubah

Guard operasional, validasi strict, `no-store`. Hak: `R`/`C`/`U` = `personel.read`/`.create`/`.update`.

| Metode | Path | Hak | Isi |
|---|---|---|---|
| POST | `/subbagsumda/personel/impor?mode=pratinjau` | C + U | multipart `.xlsx` → `{sidik, sheet, ringkasan:{baru,berubah,sama,galat}, galat:[{baris,nrp?,alasan}], perubahan:[≤50], masterBaru:{jabatan[],bagian[]}}` |
| POST | `/subbagsumda/personel/impor?mode=simpan&sidik=` | C + U | berkas yang sama → `{baru,berubah,sama,galat}`; sidik beda → 409 `berkas_berubah` |
| GET | `/subbagsumda/personel/impor/contoh` | C + U | `.xlsx` contoh judul kolom |
| GET | `/subbagsumda/personel` | R | **Berubah:** filter K17; item + `tanggalLahir, nivelering, bagian, tanda, …`; `unitKerja` → `bagian`; status Aktif/Tidak aktif |
| POST · PATCH | `/subbagsumda/personel[/:id]` | C · U | **Berubah:** isian K12; `catatan` tidak lagi diterima (K15); `status` ∈ {Aktif, Tidak aktif} |
| GET | `/subbagsumda/personel/opsi` | R | pilihan jabatan & bagian (master) + saran tanggal pensiun |
| GET · POST · PATCH | Master Data set `jabatan-sumda`, `bagian` | (pola Master Data yang ada; pemegang lihat Otorisasi) | tambah/ubah/nonaktifkan pilihan |
| (berubah) | Karier, Diklat, Cuti, Kesejahteraan, Kinerja, Laporan/ekspor, Dashboard | — | syarat "Aktif/MPP" → "Aktif"; `unitKerja` → `bagian`; kartu MPP hilang; ekspor personel memakai kolom baru |

Kode galat baru: `berkas_berubah` (409), `kolom_wajib_hilang` (400), `terlalu_banyak` (413, dipakai ulang), galat per
baris (di badan pratinjau, bukan status HTTP): `nrp_ganda`, `tanggal_tidak_sah`, `pangkat_tidak_dikenal`,
`nama_tidak_sah`, `nrp_tidak_sah`, `nrp_terarsip`.

## Migrasi `075_sumda_personel_notulen.sql`

Dirinci di `/rencana`. Yang sudah jelas:
- Kolom baru K12 pada `sdl_sumda_personel` (atau tabel 1:1 `sdl_sumda_personel_profil` — dipilih di `/rencana`;
  penjaga migrasi `npm test` hanya menerima `ALTER TABLE` yang **ditinjau dan didaftarkan** di
  `test/migrations.test.js`, preseden R6C 074).
- Status: CHECK `('Aktif','Tidak aktif')` dan konversi data K2 (MPP → Aktif, Pensiun/Nonaktif → Tidak aktif) dalam
  migrasi yang sama; indeks parsial `status IN ('Aktif','MPP')` diganti. Ini juga butuh entri yang ditinjau di penjaga
  (`UPDATE` terbatas pada kolom status tabel ini).
- `unit_kerja` → `bagian`; dua set master data (`jabatan-sumda`, `bagian`) diisi dari nilai unik yang sudah ada.
- **Satu arah**: setelah 075, kode lama (R5H32) tidak cocok lagi dengan nilai status → deploy kode + migrasi bersamaan;
  rollback butuh restore backup (R6B harian). Gladi wajib di salinan `pg_dump`.

## Otorisasi

Bukan Engine A/B. Pola R5H27: guard `AuthorizeOperational` + `PERMIT_SQL` (grant aktif unit `subbagsumda` + permission
role), diputus di SQL; scope dan `classification_limit` tidak dipakai (K2 R5H27).
- Impor butuh `personel.create` **dan** `personel.update` (K1) — dimiliki op, staf, Kasubbagsumda; Kabagrenmin tidak.
- Master Data `jabatan-sumda` & `bagian`: **diusulkan** dikelola pemegang `personel.update` di Sumda (bukan Superadmin,
  yang ditolak dari endpoint operasional) — diputus di `/rencana`.
- Tidak ada data baru yang lebih sensitif dari R5H27 kecuali **tanggal lahir, agama, status pernikahan**: tampil bagi
  semua pembaca Master Personel (`personel.read`) seperti kolom lain. Bila perlu dibatasi → keputusan pemilik di `/rencana`.

## Rencana uji

**`verify/r5h33-sumda-personel-impor.js`**: pratinjau tanpa menulis DB · simpan = pratinjau (angka sama) · impor ulang
berkas sama → semua "sama" (idempoten) · NRP baru/ada/terarsip · NRP ganda di berkas · NRP berawalan 0 · NIP 18 digit →
PNS · semua format tanggal K18 + tanggal rusak → galat · pangkat varian Polri/PNS → kode · jabatan/bagian baru masuk master
· kolom wajib hilang → 400 · sidik beda → 409 · > 5.000 baris → 413 · satu transaksi (galat DB di tengah → tidak ada
yang tersimpan) · konversi status 075 (MPP → Aktif, dst.) · regresi R5H27–R5H32 dengan status baru · audit tanpa PII.
Berkas uji dibuat di verify dari judul kolom sheet DATA KGB DAN SL dengan NRP unik (data dummy hanya punya 1 NRP).

**Skenario keamanan `x13_r5h33_sumda_personel_impor_guard`** (setelah x12): anonim 401 · Superadmin 403 · hak (R saja,
C tanpa U, Kabag) → 403 · CSRF/Origin multipart · berkas bukan xlsx / zip bom / XML entity / sheet raksasa → ditolak
tanpa menghabiskan memori · formula di sel (`=HYPERLINK`) disimpan sebagai teks, bukan dievaluasi · grant dicabut →
403 · uji mutasi (hapus syarat `personel.update`, hapus penolakan NRP ganda) → hanya x13 merah.

**Harness golden:** endpoint R5H27 tidak direkam harness; 127/128 (permission) berubah hanya bila 075 menambah
permission. Rekam ulang oleh pemilik bila berubah.

## Di luar cakupan

- Absen & Gabungan Absen, KGB/Satyalancana/UKP (jadwal & rekap), laporan KGB selesai, Dikbang (pengganti Diklat), data
  pernikahan lengkap (nama pasangan, tanggal pengajuan), Penugasan Luar Struktur — **rilis berikutnya**, memakai kolom
  K12.
- Impor dari tiga berkas lain (Gabungan Absen, DATA UKP, Rekap KGB) dan penggabungan antarberkas.
- Menghapus personel yang tidak ada di Excel (K5), menghapus data Kesejahteraan/Kinerja (K14), menghapus catatan lama (K15).
- Pengelompokan sidebar "Logistik / Pengadaan / SDM" (notulen baris pertama) — perlu penjelasan pemilik.

## Rencana Implementasi

> Disusun 2026-12-02 dari: dokumen ini (K1–K21), `CLAUDE.md`, `infra/Caddyfile`, `apps/backend-express/docs/MIGRATION-PLAN.md` (§ "LANJUT DARI SINI" baris 8–18), `apps/backend-express/docs/API-CONTRACT.md` § R5H27 (baris 1655–1702), dan kode Sumda/master data/impor myinterest. Nomor baris di bawah mengacu ke `main` @ `58be164`. Keputusan baru yang perlu persetujuan pemilik ada di **K22–K44** (akhir bagian ini). Selama belum disetujui, bagian yang ditandai **(menunggu Kxx)** belum boleh diimplementasikan.

### 0. Temuan yang mengubah rancangan (dicatat di `DEVIATIONS.md` sebelum kode, aturan kontrak no. 3)

| # | Temuan | Bukti | Akibat |
|---|---|---|---|
| T1 | **`'Tidak aktif'` (11 karakter) tidak muat di kolom `status VARCHAR(10)`** | `db/migrations/068_sumda_personel_pensiun.sql:19` | Kolom harus diperlebar, dan penjaga memperlakukan `ALTER COLUMN` sebagai terlarang (`src/migrations/safety.js:65`). Butuh pernyataan yang ditinjau, lihat K22 |
| T2 | `src/http/xlsx.js` hanya **penulis** XLSX (`buildXlsx`, baris 14). Pembacanya ada di `src/modules/subbagren/myinterest-xlsx.js` | xlsx.js:1–89; myinterest-xlsx.js:20–113 | Dokumen ini (baris 34) keliru. Pembaca untuk impor dibuat sebagai modul baru (K40) |
| T3 | Pembaca myinterest **hanya membaca sheet pertama** (`wb.match(/<sheet\b…/)`, baris 89). Ia tidak mengenal tanggal Excel atau `date1904`, dan dibatasi 2 MB (baris 10) | myinterest-xlsx.js:10, 89, 98–111 | Diperlukan: pemilihan sheet berdasarkan nama, serial tanggal, dan batas ukuran sendiri |
| T4 | Regex shared string `<si>([\s\S]*?)<\/si>` (baris 96) **tidak menangkap `<si/>`**, sehingga indeks shared string bisa bergeser diam-diam | myinterest-xlsx.js:96 | Pembaca baru wajib menangani `<si/>`. Myinterest tidak diubah di rilis ini, cukup dicatat |
| T5 | Penjaga memecah klausa `ALTER TABLE` **per koma** (`clauses.split(',')`, safety.js:114). `ADD COLUMN … CHECK (x IN ('a','b'))` akan ditolak | safety.js:114–116 | CHECK di kolom baru ditulis tanpa koma (regex/`BETWEEN`) |
| T6 | `RENAME COLUMN` dan `UPDATE ` terlarang (safety.js:65) | — | `unit_kerja`/`tmt_dinas` tidak di-rename (K24); konversi status masuk daftar `REVIEWED_STATEMENTS` |
| T7 | ~~Berkas sumber 7,8 MB, sedangkan K7 membatasi 5 MB~~ **Dikoreksi saat ditempel:** yang 7,8 MB adalah berkas Absen (`12. AUTO UPDATE ABSEN …`); berkas sumber impor `DATABASE KGB, SL, UKP - DUMMY.xlsx` berukuran **550 KB** | `ls -la panduan/` | Batas 5 MB (K7) cukup; K29 tidak diperlukan |
| T8 | Sheet sumber tidak punya kolom tanggal pensiun. R5H27 K1 mewajibkan tanggal pensiun untuk personel yang dipantau (`personel.js:116`) | — | Seluruh personel hasil impor akan berstatus "perlu dilengkapi", lihat K31 |
| T9 | Semua skenario keamanan x2–x7 mem-POST personel dengan `unitKerja/tmtDinas/catatan` | `security/scenarios/r5h27.js:66–69`, `r5h28.js:72,166`, `r5h29.js:58,128`, `r5h30.js:63,219,240`, `r5h31.js:68`, `r5h32.js:78` | Validasi strict memutus enam skenario sekaligus. Diselesaikan dengan helper bersama (§9) |
| T10 | Server menghentikan request setelah ReadTimeout/WriteTimeout 15 dtk; pool 8 koneksi | API-CONTRACT.md:141–147 | Simpan impor harus memakai pernyataan massal (`unnest`), bukan 5.000 query |
| T11 | `migrations.verify()` hanya memeriksa bahwa berkas MANIFEST sudah diterapkan. Ledger yang lebih panjang dibiarkan | `src/migrations/index.js:227–238` | Kode lama **tetap bisa start** di atas DB yang sudah 075. Relevan untuk rollback (§3) |

### 1. Backend yang diubah

**Hanya Express (`apps/backend-express/`).** `infra/Caddyfile:30–32` meneruskan seluruh `/api/*` ke `api-express:8080` sejak R6A, dan Go sudah pensiun (`CLAUDE.md`, "Status repositori"). Caddyfile **tidak diubah**. Endpoint baru dipasang di router `/subbagsumda/personel` yang sudah ada (`src/app.js:123`), jadi **`app.js` tidak berubah**. Guard `operational` (`app.js:104`) sudah menegakkan autentikasi, CSRF + Origin untuk non-GET, akun aktif, `NOT must_change_password`, dan penolakan Superadmin. Semua endpoint yang disentuh adalah milik R5H27–R5H32 dan Express-only (di luar 142 endpoint asli).

### 2. Dampak ke kontrak API

Semua perubahan dicatat di `apps/backend-express/docs/API-CONTRACT.md` sebagai **§ "R5H33"** baru setelah § R5H32. Di setiap tabel § R5H27–R5H32 yang terdampak ditambahkan penanda `**Berubah R5H33:** …` (pola `+R5H28` di baris 1671/1676). Perubahan bersifat langsung, tanpa masa transisi. Frontend adalah satu-satunya konsumen dan dideploy bersamaan (lihat K25).

**Endpoint baru** (semua di bawah guard O, `Cache-Control: no-store`, validasi strict):

| Metode | Path | Hak | Isi |
|---|---|---|---|
| POST | `/api/v1/subbagsumda/personel/impor?mode=pratinjau[&sheet=]` | C **dan** U | multipart field `file` (.xlsx ≤ batas K29) → 200 `{sidik, sheet, sheets[], kolom:{dikenali[],diabaikan[],opsionalHilang[]}, ringkasan:{baris,baru,berubah,sama,galat}, galat:[{baris,nrp?,kode,kolom?}] (≤1.000, K44), galatTerpotong, perubahan:[{baris,nrp,kolom:[{kolom,lama,baru}]}] (≤50), masterBaru:{jabatan[],bagian[]}}`. **Tidak menulis DB** |
| POST | `/api/v1/subbagsumda/personel/impor?mode=simpan&sidik=<64hex>&harap=<baru>.<berubah>.<sama>.<galat>[&sheet=]` | C dan U | berkas yang sama → 200 `{baru,berubah,sama,galat,masterBaru:{jabatan:n,bagian:n}}`. Satu transaksi. Sidik berbeda → 409 `berkas_berubah`. Hitungan ulang ≠ `harap` → 409 `pratinjau_kedaluwarsa` (K38) |
| GET | `/api/v1/subbagsumda/personel/impor/contoh` | C dan U | `.xlsx` dari `buildXlsx` (`src/http/xlsx.js:14`): sheet `DATA KGB DAN SL` berisi baris judul saja + sheet `Petunjuk` (format tanggal K18, nilai enumerasi K35). Tanpa data contoh pribadi |
| GET | `/api/v1/subbagsumda/personel/opsi` | R | `{jabatan:[{code,name}], bagian:[…], filter:{nivelering[],dikum[],dikbang[],agama[],tanda[]}, usiaPensiun:58}` |
| POST · PATCH · DELETE | `/api/v1/subbagsumda/personel/opsi/:set[/:code]` (`set` ∈ `jabatan`\|`bagian`) | U (K27) | `{name}` → 201/200. DELETE hanya bila nilai tidak dipakai personel aktif mana pun (409 `code_in_use`). Nama ganda → 409 `duplicate` |

**Endpoint lama yang berubah:**

| Endpoint (modul) | Perubahan |
|---|---|
| `GET /personel/capabilities` (R5H27) | Bertambah `canImport` (C∧U) dan `canManageOpsi` (U) |
| `GET /personel` (R5H27) | Query: `unitKerja` diganti `bagian`. Baru: `pangkat, jenis, jabatan, nivelering, tanda, agama, dikum, dikbang` (K17). `status` ∈ {`Aktif`,`Tidak aktif`}. Respons: `unitKerja:[…]` dihapus (daftar pilihan pindah ke `/opsi`). Item: `unitKerja`→`bagian`, `tmtDinas`→`tmtPangkatPertama`, `catatan` dihapus (K15), bertambah `nivelering`. Data pribadi tidak muncul di daftar (K40) |
| `GET /personel/:id` (R5H27) | Item juga memuat seluruh kolom K12 (`tanggalLahir, tanda, agama, pangkatPertama(+Label), tmtPangkatTerakhir, tmtMds, tmtPangkatPerwira, dikpolPertama, dikbangAkhir, dikum, tmtKgb, kgb, tandaKehormatan, sl8, sl16, sl24, sl25, sl32, statusPernikahan`) ditambah turunan `tahunDikpol`, `lamaDinas` (dihitung di SQL dengan `HARI_INI`). `riwayatKesejahteraan`/`kinerja` **tetap** dikirim (K14: data dan endpoint tidak dihapus) |
| `POST`/`PATCH /personel[/:id]` (R5H27) | Badan: `{nrp,nama,jenis,pangkat,jabatan,nivelering,bagian,tmtPangkatPertama,tanggalPensiun,status,tanggalLahir,tanda,agama,pangkatPertama,tmtPangkatTerakhir,tmtMds,tmtPangkatPerwira,dikpolPertama,dikbangAkhir,dikum,tmtKgb,kgb,tandaKehormatan,sl8,sl16,sl24,sl25,sl32,statusPernikahan}` (+`version` pada PATCH). Kunci `unitKerja`/`tmtDinas`/`catatan` → 400 `invalid_body`. `jabatan`/`bagian` wajib nama dari master atau sama dengan nilai lama (K28) → 400 `pilihan_tidak_dikenal`. PATCH **tidak menyentuh** kolom `catatan` |
| `GET /pensiun/alert`, `POST /pensiun/alert/tinjau` (R5H27) | Tahap hanya dihitung untuk status `Aktif`; item personel memakai bentuk baru |
| `GET /dashboard` (R5H27…R5H32) | `totals.mpp` diganti `totals.tidakAktif`. Bertambah `totals.cutiMenunggu` (K41). `layananMenunggu`/`pembinaanLewatTenggat` tetap dikirim (UI berhenti memakainya). `aktivitas` memuat event impor dan konversi (§5) |
| Karier `/karier*` (R5H28) | `usulan.unitKerja`→`usulan.bagian`, `terapkan.unitKerja`→`terapkan.bagian`, `personel.unitKerja`→`personel.bagian`. `diterapkan` lama (JSONB berisi `unitKerja`) dinormalkan saat dibaca. Jabatan/bagian usulan wajib nama master (K28). Syarat personel `Aktif` (dulu Aktif/MPP) |
| Diklat `/diklat*` (R5H29) | Peserta: `unitKerja`→`bagian`. Syarat peserta `Aktif` |
| Kompetensi (R5H29) | Tahap kedaluwarsa hanya untuk personel `Aktif` |
| Cuti `/cuti*` (R5H30) | Syarat `Aktif` (409 `personel_tidak_aktif` tetap) |
| Kesejahteraan `/kesejahteraan*` (R5H30) | Syarat layanan baru `Aktif`. `statusUsulan` selalu `null`. `terapkan` pada `selesai` → 400 `invalid_input` (K42). Jenis layanan `MPP` tetap sah (data lama) |
| Kinerja `/kinerja*` (R5H31) | Syarat `Aktif` |
| Laporan `/laporan/ringkasan` (R5H32) | `personel.mpp`→`personel.tidakAktif`; `personel.perUnit`→`personel.perBagian`. Hitungan "aktif" = status `Aktif` |
| Ekspor `/laporan/ekspor/personel` | Filter `status` ∈ status baru. Header: `NRP/NIP; Nama; Jenis; Pangkat; Jabatan; Nivelering; Bagian; TMT pangkat pertama; Pangkat pertama; TMT pangkat terakhir; Dikum; Dikbang akhir; Tanggal pensiun; Status`. Tanggal lahir, agama, dan status pernikahan **tidak** diekspor (K40) |
| Ekspor `/pensiun`, `/karier`, `/diklat` | Header "Unit kerja" diganti "Bagian" / "Usulan bagian" |
| `GET /subbagsumda/opsi-dropdown/` (R5H8) | Aditif: kunci `sumda-jabatan`, `sumda-bagian` |
| `GET/POST/PATCH/DELETE /admin/master/:set` (R5G12, guard R) | Aditif: set `sumda-jabatan`, `sumda-bagian` (K27) |

**Kode galat baru:** 400 `bukan_xlsx`, `sheet_tidak_ditemukan` (+`sheets`), `kolom_wajib_hilang`, `kolom_ganda`, `pilihan_tidak_dikenal`; 409 `berkas_berubah`, `pratinjau_kedaluwarsa`, `master_bentrok`; 413 `file_too_large`, `terlalu_banyak`. Galat per baris (di badan pratinjau, bukan status HTTP): `nrp_ganda`, `nrp_tidak_sah`, `nrp_terarsip`, `nama_tidak_sah`, `pangkat_tidak_dikenal`, `jenis_tidak_konsisten`, `tanggal_tidak_sah`, `nilai_tidak_dikenal`, `teks_terlalu_panjang` (+`kolom`). `EXTRA_GALAT` di `umum.js:49` diperluas dengan `sheets`.

### 3. Rollback

Go sudah pensiun, jadi rollback = **kode Express versi sebelumnya**, ditambah restore backup karena 075 satu arah.

- **Sebelum merge:** tag `pre-r5h33` di `main` (saat ini `58be164`).
- **Rollback kode saja** (bila gangguan ada di kode baru dan data 075 baik): deploy image dari `pre-r5h33`. Kode lama **masih bisa start** (T11). Penurunannya terbatas pada Master Personel: personel `Tidak aktif` tidak bisa disunting lewat form lama (`pilihan(b.status, STATUS)`, `personel.js:112` → 400), dan memilih MPP/Pensiun/Nonaktif ditolak CHECK (23514 → 400, `umum.js:87`). Kolom baru diabaikan dan tidak rusak. Auth, guard, dan unit lain tidak tersentuh. Ini **jalur darurat jangka pendek**, bukan tempat bertahan.
- **Rollback penuh:** restore `pg_dump -Fc` yang diambil **tepat sebelum** `--migrate` (selain backup harian R6B), lalu kode `pre-r5h33`. Semua tulisan setelah deploy (di modul mana pun) hilang, jadi keputusan ini milik pemilik. Bila data pasca-deploy penting, pilih **perbaikan maju**.
- **Bagian yang reversibel tanpa restore:** penyembunyian menu (K14, frontend saja); kolom baru (dibiarkan); master `sumda-*` (dibiarkan).

### 4. Migrasi `075_sumda_personel_notulen.sql`

**Pilihan bentuk: kolom di `sdl_sumda_personel`, bukan tabel 1:1 profil (K23).** Alasan:
1. Relasinya selalu 1:1 dan wajib, sehingga tabel terpisah tidak memberi manfaat normalisasi.
2. Tetap satu `version` untuk optimistic locking. PATCH dan impor cukup satu `UPDATE` per baris; dengan dua tabel, kunci versi dan audit harus dijaga berpasangan.
3. Filter K17 dan ekspor cukup memakai pola `KOLOM`/`DARI` yang ada (`personel.js:123–128`), tanpa JOIN di setiap query enam modul.
4. `sdl_sumda_personel` tetap harus di-ALTER untuk status (T1), jadi tabel terpisah tidak menghindarkan entri daftar putih.
5. Pembatasan data pribadi (K40) tetap bisa dilakukan di SQL lewat pemilihan kolom per endpoint.

Kekurangannya: CHECK harus ditulis tanpa koma (T5). Ini dijaga dengan uji penjaga.

**Nama kolom lama dipertahankan (K24):** `unit_kerja` menyimpan **Bagian** dan `tmt_dinas` menyimpan **TMT pangkat pertama** (K13). API memakai `bagian`/`tmtPangkatPertama`. Pilihan ini menghindari `RENAME COLUMN` dan `UPDATE` salin data (keduanya terlarang, T6).

**SQL usulan** (urutan penting):

```sql
-- R5H33 (2026-12-02): Master Personel versi notulen + impor Excel "DATA KGB DAN SL".
-- Dokumen: docs/R5H33-SUMDA-PERSONEL-IMPOR-EXCEL.md. EXPRESS SAJA.
-- SATU ARAH (K2): status MPP -> Aktif, Pensiun/Nonaktif -> Tidak aktif. Rollback = restore backup.
-- Nama kolom lama SENGAJA tetap (K24): unit_kerja = Bagian, tmt_dinas = TMT pangkat pertama (K13).
-- Penjaga npm test memecah klausa ALTER per koma: CHECK di ADD COLUMN memakai regex/BETWEEN, bukan IN (...).
-- Kolom catatan TIDAK diubah (K15). Tidak ada permission baru.

-- 1. Kolom K12 (aditif; DEFAULT konstanta = tanpa rewrite tabel).
ALTER TABLE sdl_sumda_personel
  ADD COLUMN tanggal_lahir DATE CHECK (tanggal_lahir BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
  ADD COLUMN nivelering VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN tanda VARCHAR(12) NOT NULL DEFAULT '' CHECK (tanda ~ '^(|Polki|Polwan|PNS Wanita)$'),
  ADD COLUMN agama VARCHAR(12) NOT NULL DEFAULT '' CHECK (agama ~ '^(|Islam|Kristen|Katolik|Hindu|Buddha|Konghucu)$'),
  ADD COLUMN pangkat_pertama VARCHAR(40) NOT NULL DEFAULT '',
  ADD COLUMN tmt_pangkat_terakhir DATE CHECK (tmt_pangkat_terakhir BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
  ADD COLUMN tmt_mds DATE CHECK (tmt_mds BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
  ADD COLUMN tmt_pangkat_perwira DATE CHECK (tmt_pangkat_perwira BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
  ADD COLUMN dikpol_pertama VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN dikbang_akhir VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN dikum VARCHAR(60) NOT NULL DEFAULT '',
  ADD COLUMN tmt_kgb DATE CHECK (tmt_kgb BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
  ADD COLUMN kgb VARCHAR(20) NOT NULL DEFAULT '',
  ADD COLUMN tanda_kehormatan VARCHAR(300) NOT NULL DEFAULT '',
  ADD COLUMN sl_8 VARCHAR(5) NOT NULL DEFAULT '' CHECK (sl_8 ~ '^(|Ada|Sudah)$'),
  ADD COLUMN sl_16 VARCHAR(5) NOT NULL DEFAULT '' CHECK (sl_16 ~ '^(|Ada|Sudah)$'),
  ADD COLUMN sl_24 VARCHAR(5) NOT NULL DEFAULT '' CHECK (sl_24 ~ '^(|Ada|Sudah)$'),
  ADD COLUMN sl_25 VARCHAR(5) NOT NULL DEFAULT '' CHECK (sl_25 ~ '^(|Ada|Sudah)$'),
  ADD COLUMN sl_32 VARCHAR(5) NOT NULL DEFAULT '' CHECK (sl_32 ~ '^(|Ada|Sudah)$'),
  ADD COLUMN status_pernikahan VARCHAR(16) NOT NULL DEFAULT '' CHECK (status_pernikahan ~ '^(|Menikah|Belum menikah)$');

-- 2. Jejak konversi (dihitung SEBELUM UPDATE; termasuk baris terarsip, karena CHECK berlaku untuk semua baris).
INSERT INTO sdl_audit_events(actor_id, event_key, subject_type, subject_id, metadata)
SELECT NULL, 'subbagsumda.personel.konversi_status', 'subbagsumda.personel', '075',
       jsonb_build_object('mpp', count(*) FILTER (WHERE status = 'MPP'),
                          'pensiun', count(*) FILTER (WHERE status = 'Pensiun'),
                          'nonaktif', count(*) FILTER (WHERE status = 'Nonaktif'))
  FROM sdl_sumda_personel
HAVING count(*) FILTER (WHERE status IN ('MPP','Pensiun','Nonaktif')) > 0;

-- 3. Indeks parsial lama menyebut 'MPP' (068:36-37).
DROP INDEX sdl_sumda_personel_pensiun_idx;

-- 4. [DITINJAU] Lebarkan kolom (T1) + CHECK baru NOT VALID: baris lama belum diperiksa,
--    tetapi setiap UPDATE di bawah sudah diperiksa terhadap CHECK baru.
ALTER TABLE sdl_sumda_personel DROP CONSTRAINT sdl_sumda_personel_status_check, ALTER COLUMN status TYPE VARCHAR(12), ADD CONSTRAINT sdl_sumda_personel_status_check CHECK (status IN ('Aktif','Tidak aktif')) NOT VALID;

-- 5. [DITINJAU] Konversi K2. version+1: form yang terbuka saat deploy mendapat 409 version_conflict (K45).
UPDATE sdl_sumda_personel SET status = CASE WHEN status = 'MPP' THEN 'Aktif' ELSE 'Tidak aktif' END, version = version + 1, updated_at = now() WHERE status IN ('MPP','Pensiun','Nonaktif');

-- 6. [DITINJAU] Sekarang semua baris wajib lolos.
ALTER TABLE sdl_sumda_personel VALIDATE CONSTRAINT sdl_sumda_personel_status_check;

CREATE INDEX sdl_sumda_personel_pensiun_idx ON sdl_sumda_personel(tanggal_pensiun)
 WHERE deleted_at IS NULL AND status = 'Aktif';

-- 7. Dua set master (K11/K26) di sdl_opsi_dropdown (047). Yang disimpan di data = NAMA (pola 047:21-23).
--    Isi awal: nilai unik personel belum terarsip + pengajuan karier yang masih terbuka (supaya Selesai tidak macet, K28).
--    Kode deterministik 'JB'/'BG' + 12 hex md5(lower(nama)); nama > 120 karakter dilewati (tetap sebagai "nilai lama").
INSERT INTO sdl_opsi_dropdown(set_key, code, name)
SELECT DISTINCT ON (lower(n)) 'sumda-jabatan', 'JB' || upper(substr(md5(lower(n)), 1, 12)), n
  FROM (SELECT regexp_replace(btrim(jabatan), '\s+', ' ', 'g') AS n FROM sdl_sumda_personel WHERE deleted_at IS NULL
        UNION ALL
        SELECT regexp_replace(btrim(usulan_jabatan), '\s+', ' ', 'g') FROM sdl_sumda_karier
         WHERE status IN ('Diajukan','Diproses','Disetujui')) s
 WHERE length(n) BETWEEN 2 AND 120
 ORDER BY lower(n), n
ON CONFLICT DO NOTHING;

INSERT INTO sdl_opsi_dropdown(set_key, code, name)
SELECT DISTINCT ON (lower(n)) 'sumda-bagian', 'BG' || upper(substr(md5(lower(n)), 1, 12)), n
  FROM (SELECT regexp_replace(btrim(unit_kerja), '\s+', ' ', 'g') AS n FROM sdl_sumda_personel WHERE deleted_at IS NULL
        UNION ALL
        SELECT regexp_replace(btrim(usulan_unit_kerja), '\s+', ' ', 'g') FROM sdl_sumda_karier
         WHERE status IN ('Diajukan','Diproses','Disetujui')) s
 WHERE length(n) BETWEEN 2 AND 120
 ORDER BY lower(n), n
ON CONFLICT DO NOTHING;
```

Catatan isi:
- Nama constraint `sdl_sumda_personel_status_check` adalah nama otomatis Postgres untuk CHECK kolom di `068:19`. Gladi wajib memastikannya (langkah G2). Bila namanya berbeda, langkah 4 gagal dan seluruh migrasi dibatalkan karena runner transaksional (`index.js:181–215`). Kegagalannya tertutup, tidak setengah jalan.
- Pola DROP + ADD constraint bernama sama dalam satu `ALTER` sudah terbukti di 027, 053, dan 058 (`safety.js:58–62`).
- **CHECK/indeks lain yang menyebut 'MPP':**
  - Hanya `068:19` (CHECK) dan `068:36–37` (indeks), keduanya ditangani di atas.
  - `071:77` (`jenis … 'MPP'`) adalah **jenis layanan** kesejahteraan, bukan status personel, jadi tetap.
  - Kolom `diterapkan` JSONB (`071:84`, CHECK `071:97–98` hanya `IS NOT NULL`) menyimpan riwayat `{lama:'Aktif', baru:'MPP'}`. Ini **riwayat, tidak dikonversi**, dan ditampilkan apa adanya.
  - Set dropdown `personel-status` (`047:49–52`) milik registry R5B, tidak disentuh.
  - Tidak ada CHECK/indeks lain di 069–074 yang menyebut status personel (hasil grep `db/migrations/0[67]*`).
- Tidak ada tabel baru. Jumlah tabel tetap 126; berkas SQL menjadi 75.

**MANIFEST** (`apps/backend-express/src/migrations/index.js:120`): tambahkan `'sql/075_sumda_personel_notulen.sql',` setelah `074_object_storage.sql`. **R5H15 menjadi `076`**: dokumen R5H15 dan catatan sesi diperbarui.

**Daftar putih penjaga** (`apps/backend-express/src/migrations/safety.js`):
- `REVIEWED_STATEMENTS` (baris 52–63) mendapat entri larik untuk `'sql/075_sumda_personel_notulen.sql'`, berisi **persis** tiga pernyataan yang sudah dinormalkan (huruf besar, spasi tunggal): langkah 4, 5, dan 6 di atas.
- `REVIEWED_ALTERS` (baris 71–90) mendapat `'sql/075_sumda_personel_notulen.sql': ['SDL_SUMDA_PERSONEL']` untuk langkah 1.
- `DROP INDEX`/`CREATE INDEX`/`INSERT` tidak termasuk FORBIDDEN (baris 65), jadi tidak perlu entri.
- Ekspor helper `pernyataanTernormal(body)` (pemecah + penormal yang sekarang ada di baris 95–100) supaya test bisa memeriksa urutan.
- Batasan yang dicatat: normalisasi huruf besar membuat penjaga **tidak peka huruf pada literal**. Salah ketik `'aktif'` lolos penjaga tetapi ditolak CHECK saat runtime, jadi kegagalannya tetap tertutup.

**Test** (`apps/backend-express/test/migrations.test.js`, pola R6C baris 90–114):
1. `R5H33 075: pernyataan yang ditinjau diterima`: ketiga pernyataan + satu `ADD COLUMN` contoh → `''`.
2. Ditolak di 075: UPDATE tanpa `WHERE`; UPDATE yang juga men-`SET catatan=''`; peta tertukar (MPP → `'Tidak aktif'`); CHECK yang masih memuat `'MPP'`; `ADD CONSTRAINT` tanpa `NOT VALID`; `ALTER COLUMN status TYPE TEXT`; `DELETE FROM sdl_sumda_personel`; `DROP COLUMN catatan`; `RENAME COLUMN unit_kerja TO bagian`; `ADD COLUMN` pada `sdl_users`; `ADD COLUMN x VARCHAR(5) CHECK (x IN ('a','b'))` (mendokumentasikan T5).
3. Ketiga pernyataan yang sama di `sql/076_lain.sql` → ditolak. Uji R6C baris 113 memakai `sql/075_lain.sql`, yang tetap ditolak karena namanya berbeda; cukup tambahkan komentar.
4. `075 memuat ketiga pernyataan tinjau, berurutan`: muat `075` dari `migrationsDir()` dan pastikan indeks langkah 4 < 5 < 6. Tujuannya agar penghapusan `VALIDATE` tidak lolos diam-diam.

**Prosedur gladi (wajib, sebelum deploy produksi):**
- G1. Di server: `pg_dump -Fc` database produksi, salin ke mesin lokal, lalu restore ke **volume terpisah** (bukan volume dev biasa). Juga simpan salinan offline.
- G2. Sebelum 075: `SELECT status, count(*) … GROUP BY 1` (termasuk `deleted_at`). Lalu `SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='sdl_sumda_personel'::regclass` untuk memastikan nama CHECK. Catat juga `SELECT count(DISTINCT lower(jabatan)), count(DISTINCT lower(unit_kerja))` dan nilai dengan panjang > 120.
- G3. Jalankan `--migrate` dengan image baru dan catat durasinya.
- G4. Setelah 075, periksa:
  - Aktif = Aktif + MPP lama; Tidak aktif = Pensiun + Nonaktif lama.
  - `convalidated = true`.
  - `INSERT … status='MPP'` di dalam `BEGIN … ROLLBACK` → 23514.
  - Definisi indeks baru di `pg_indexes`.
  - Jumlah set `sumda-*` = jumlah nilai unik yang memenuhi syarat.
  - Ada audit `konversi_status` dengan angka yang cocok dengan G2.
  - `SELECT count(*) FROM sdl_schema_migrations` = 75.
- G5. Smoke login dengan akun operasional Sumda dan satu akun unit lain di salinan gladi, lalu buka Master Personel, Karier, Cuti, dan Laporan. Bukti bahwa auth tidak tersentuh.
- G6. Pratinjau impor dengan **berkas asli pemilik** (bukan dummy) di salinan gladi. Daftar galat ditinjau bersama pemilik sebelum ada satu pun simpan di produksi.

### 5. Otorisasi

- **Bukan Engine A (`access/policy`) dan bukan Engine B (`unitwork.permit`).** Pola R5H27/R5H11: guard `AuthorizeOperational` + `PERMIT_SQL` di `src/modules/subbagsumda/umum.js:38–47`. Keputusannya diambil seluruhnya di SQL: grant aktif di unit `subbagsumda`, keanggotaan `sdl_user_units`, role aktif bukan superadmin, `rp.permission_key=$2`, akun aktif, tidak `must_change_password`, dan tidak memegang role superadmin. Scope dan `classification_limit` tidak menyaring baris, sesuai keputusan R5H27 K2: Master Personel tidak punya penyaringan baris per pengguna. Akibatnya tidak ada `SELECT` yang disaring belakangan di JavaScript. Fragmen penyaring baris yang sudah ada (kinerja `boleh`, arsip `bolehArsip`) tidak disentuh.
- **Impor:** `await need(req, P.create)` **dan** `await need(req, P.update)`. Masing-masing satu `PERMIT_SQL`, dijalankan **sebelum** body multipart dibaca, sehingga pengguna tanpa hak tidak memicu parsing 10 MB. Pemegangnya op, staf, dan Kasubbagsumda (068:64–74 + seed). Kabagrenmin hanya punya `read` → 403. Superadmin → 403 di guard dan di `PERMIT_SQL`.
- **Opsi master:** GET = R; POST/PATCH/DELETE = U (K27). Superadmin hanya lewat `/admin/master/:set` (guard R, `app.js:101`). `OPSI_DROPDOWN` (`unitwork/opsi-dropdown.js:19–32`) mendapat dua entri dengan properti baru `inUseSql`, yang memeriksa `sdl_sumda_personel.jabatan`/`unit_kerja` milik personel belum terarsip. Fungsi `opsiDropdownInUse(o)` dipakai sebagai cadangan, dan `master-data.js:75` diubah menjadi `o.inUseSql ?? opsiDropdownInUse(o)`.
- **Data pribadi (usulan K40):**
  - `tanggal_lahir`, `agama`, dan `status_pernikahan` hanya muncul di `GET /personel/:id` (pemegang R). Ketiganya tidak ada di daftar/pencarian dan `CariPersonel`, tidak diekspor CSV, tidak tercatat di audit (hanya nama field), dan tidak muncul di `perubahan` pratinjau untuk pengguna selain C∧U.
  - Tidak ada permission baru, sehingga harness 127/128 dan seed tidak berubah.
  - Alternatif yang ditawarkan ke pemilik: permission baru `subbagsumda.personel.pribadi`, dengan kolom disamarkan di SQL (`CASE WHEN $can THEN p.agama END`).
- **Audit (K20/K39):**
  - Satu event `subbagsumda.personel.impor` `{baru,berubah,sama,galat,baris}`.
  - Per personel: `subbagsumda.personel.impor_create` `{status:'Aktif'}` / `impor_update` `{fields:[…], version}`.
  - Event `subbagsumda.personel.opsi.create|update|delete` `{set}`.
  - Semuanya tanpa nama/NRP.
  - `RINCIAN_KUNCI` (`personel.js:367`) ditambah `baru, berubah, sama, galat, baris, mpp, pensiun, nonaktif, set`. `AKTIVITAS_EVENT` (`personel.js:374–377`) ditambah `impor` dan `konversi_status` saja, sehingga 5.000 event per baris tidak membanjiri "Aktivitas terakhir".

### 6. Impor XLSX

**Pembaca (K40):** berkas baru `apps/backend-express/src/http/xlsx-baca.js`. Logika zip dari `myinterest-xlsx.js:20–47` diambil, lalu ditambah:
- **Pemilihan sheet berdasarkan nama:** semua `<sheet name=… r:id=…>` diurai (nama di-unxml). Bawaannya `DATA KGB DAN SL`, dan `?sheet=` boleh menimpanya. Bila tidak ada → 400 `sheet_tidak_ditemukan` + `sheets`.
- **Validasi relasi:** target relasi wajib cocok dengan `^xl\/worksheets\/[A-Za-z0-9_]+\.xml$` (pola baris 94).
- **Shared string:** termasuk `<si/>` (T4) dan teks kaya `<r><t>`. Isi `<rPh>` (fonetik) dibuang.
- **Tipe sel:** `s`, `inlineStr`, `str` (hasil rumus dari `<v>` cache; **rumus tidak pernah dievaluasi**), `n`, `b`. Tipe `e` (galat Excel, mis. `#N/A`) menjadi sel kosong plus catatan. Sel tanpa atribut `r` dilewati.
- **`date1904`:** dibaca dari `<workbookPr … date1904="1|true">`.
- **Entity XML:** tidak ada DTD/entity kustom yang diekspansi, karena pengurai berbasis regex hanya menerjemahkan lima entity bawaan + numerik (baris 73–75). `&#x110000;` menimbulkan RangeError yang **ditangkap** menjadi 400 `bukan_xlsx` (pola `myinterest.js:133–136`), bukan 503.
- **Batas:** berkas ≤ 10 MB (K29). Per entri setelah inflate ≤ 16 MB (`maxOutputLength`, baris 42, anti zip bomb). Total entri yang dibaca ≤ 40 MB. Pembacaan berhenti setelah baris ke-5.001 data → 413 `terlalu_banyak`.
- **Myinterest tidak diubah** di rilis ini; penggabungan menunggu rilis lain.

**Alur route** (`src/modules/subbagsumda/personel-impor.js`, dipasang di `createSumdaPersonelRouter` **sebelum** `/:id`, `personel.js:159`):
1. `need` C dan U.
2. `readSingleFile(req, {fieldName:'file', maxBodyBytes: BODY_LIMITS.SUMDA_IMPOR, maxFileBytes: 10 MiB, maxFiles:2})` (`src/http/multipart.js:27`, pola `myinterest.js:127–131`, termasuk `SAFE_NAME` dan berakhiran `.xlsx`). `BODY_LIMITS.SUMDA_IMPOR = 10 MiB + 64 KiB` ditambahkan di `src/http/payload.js:90–115`.
3. `sidik = sha256(buffer)` (`node:crypto`, pola `myinterest.js:140`).
4. Pembacaan dan normalisasi dilakukan di luar transaksi.
5. `mode=pratinjau`: klasifikasi dengan **satu** SELECT baca (`WHERE lower(btrim(nrp)) = ANY($1)`, termasuk terarsip) dan SELECT master. Tidak ada tulisan.
6. `mode=simpan`:
   - Bandingkan `sidik`. Bila beda → 409.
   - Mulai `withTransaction`, `SET LOCAL statement_timeout='10s'`, lalu `pg_advisory_xact_lock(hashtext('sdl_sumda_personel_impor'))` sehingga hanya satu impor berjalan pada satu waktu.
   - `SELECT … FOR UPDATE` atas baris yang cocok, `ORDER BY id`.
   - Hitung ulang klasifikasi. Bila ≠ `harap` → 409.
   - Insert master baru: `INSERT … SELECT $set, 'JB'||upper(substr(md5(lower(x)),1,12)), x FROM unnest($2::text[]) x ON CONFLICT DO NOTHING`, lalu baca balik nama kanonik dengan `lower(name)=lower(x)`. Bila ada yang hilang → 409 `master_bentrok`.
   - Satu `INSERT … SELECT FROM unnest(…)` untuk baris baru dan satu `UPDATE … FROM unnest(…)` untuk baris berubah (`version=version+1`).
   - Audit dengan `INSERT … SELECT FROM unnest`.
   - COMMIT. Galat DB di tengah → ROLLBACK, tidak ada yang tersimpan. Bentrok indeks NRP dengan POST form yang berjalan bersamaan → 409 `duplicate_nrp`, dan semuanya batal.

**Pencocokan judul:**
- Cari di **10 baris pertama** satu baris yang memuat `NAMA`, `NRP`, dan `PANGKAT` (K36).
- Normalisasi: huruf besar, spasi dirapatkan, spasi di sekitar `/` dirapatkan, titik di akhir dibuang.
- Alias: `NRP` ← `NRP/NIP`, `NIP`. `TANDA POLWAN/PNS WANITA` ← `TANDA`.
- Judul ganda → 400 `kolom_ganda`. Kolom wajib hilang → 400 `kolom_wajib_hilang`. Kolom tak dikenal diabaikan dan dilaporkan.
- Diabaikan (dihitung sistem): `NO`, `TAHUN DIKPOL`, `LAMA DINAS`.

**Peta kolom → kolom DB:**

| Judul | Kolom DB |
|---|---|
| NAMA | `nama` |
| PANGKAT | `pangkat` (+`jenis`) |
| NRP | `nrp` |
| JABATAN | `jabatan` |
| NIVELERING | `nivelering` |
| BAGIAN | `unit_kerja` |
| TANDA POLWAN/PNS WANITA | `tanda` |
| AGAMA | `agama` |
| TMT PKT TERAKHIR | `tmt_pangkat_terakhir` |
| PANGKAT PERTAMA | `pangkat_pertama` |
| TMT PKT PERTAMA | `tmt_dinas` |
| TMT MDS | `tmt_mds` |
| TMT PKT PERWIRA | `tmt_pangkat_perwira` |
| DIKPOL PERTAMA | `dikpol_pertama` |
| DIKBANG AKHIR | `dikbang_akhir` |
| DIKUM | `dikum` |
| TMT KGB | `tmt_kgb` |
| KGB | `kgb` |
| TANDA KEHORMATAN | `tanda_kehormatan` |
| SL 8/16/24/25/32 | `sl_*` |
| STATUS | `status_pernikahan` (K19) |
| TANGGAL LAHIR (opsional, K3) | `tanggal_lahir` |

**Normalisasi** (fungsi murni di `src/modules/subbagsumda/personel-normalisasi.js`, diuji langsung oleh verify):
- **NRP (K8, K33):**
  - Sel teks: `teks(…,2,64)` + `NRP_RE` (`personel.js:48`). Nol di depan dipertahankan.
  - Sel angka: hanya bilangan bulat ≤ 15 digit. NIP 18 digit dalam sel angka → `nrp_tidak_sah` (presisi double hilang). Sel angka < 8 digit bila jenis Polri → `nrp_tidak_sah` (nol depan sudah hilang, tidak ditebak).
- **Jenis (K8, K34):** `PNS` bila NIP 18 digit, pangkat berupa golongan, atau tanda `PNS WANITA`; selainnya `Polri`. NIP 18 digit dengan pangkat Polri → `jenis_tidak_konsisten`.
- **Pangkat Polri (K10):**
  - Ambil token pertama sebelum `/`, buang titik/spasi ganda, jadikan huruf besar, buang akhiran `POL`.
  - Cocokkan ke `sdl_polri_rank_master.code` atau `upper(short_name)` yang aktif (`021:10–32`; dibaca sekali per request).
  - Alias: `BRIGADIR`→`BRIGPOL`, `KOMBES POL`→`KOMBES`, `BRIGJEN POL`→`BRIGJEN`, dst.
  - Contoh: `BRIPTU/II/B` → `BRIPTU`, karena token Polri yang dikenali menang atas golongan.
- **Pangkat PNS:**
  - Regex golongan `(IV|III|II|I)\s*[/ ]?\s*([A-E])` di bagian mana pun → `III/c`, sesuai `GOLONGAN_PNS` (`umum.js:35–36`).
  - Bila tidak ada golongan, pakai peta nama: Juru Muda=I/a … Penata Muda=III/a, Penata Muda Tk I/`PENDA TK I`=III/b, Penata=III/c, Penata Tk I=III/d, Pembina=IV/a … Pembina Utama=IV/e.
  - Contoh: `PENATA/III/C`→`III/c`, `PENDA TK I/III/B`→`III/b`, `PENGATUR / II C`→`II/c`.
  - Nama dan golongan yang bertentangan → `pangkat_tidak_dikenal`. Pangkat tidak dikenal → galat baris. `PANGKAT PERTAMA` diperlakukan sama (K34).
- **Tanggal (K18, K37):**
  - Sel angka = serial Excel, basis 1899-12-30 (atau 1904-01-01 bila `date1904`); bagian jam dibuang.
  - Teks: `dd/mm/yyyy`, `dd-mm-yyyy`, `d Bulan yyyy` (nama bulan Indonesia penuh, termasuk `Nopember`/`Pebruari`), dan ISO `yyyy-mm-dd`.
  - Tanggal harus benar-benar ada (pemeriksaan bolak-balik seperti `umum.js:120–128`) dan berada di rentang 1940–2100.
  - `0313-01-17`, `1005/1998`, dan `31/02/…` → `tanggal_tidak_sah` + `kolom`.
- **Enumerasi (K35):**
  - Agama: `ISLAM`→Islam, `KRISTEN`/`PROTESTAN`/`KRISTEN PROTESTAN`→Kristen, `KATOLIK`/`KATHOLIK`→Katolik, `HINDU`, `BUDHA`/`BUDDHA`→Buddha, `KONGHUCU`/`KHONGHUCU`.
  - Tanda: `POLWAN`, `PNS WANITA`, `POLKI`, kosong.
  - SL: `ADA`/`SUDAH`/kosong.
  - STATUS: `MENIKAH`/`KAWIN`→Menikah, `BELUM MENIKAH`/`BELUM KAWIN`→Belum menikah.
  - Nilai lain → `nilai_tidak_dikenal` + `kolom`.
- **Teks bebas:** lewat `teks()` (`umum.js:109–117`, menolak karakter kendali dan Cf) dengan batas panjang kolom; pelanggaran → `teks_terlalu_panjang`. Jabatan/bagian dirapatkan spasinya dan ≤ 120 karakter (batas `sdl_opsi_dropdown.name`, `047:31`). Nilai yang belum ada di master → `masterBaru`.
- **Nama:** `teks(…,3,200)`, gelar ikut (K16); pelanggaran → `nama_tidak_sah`. Teks berawalan `=` disimpan sebagai teks. Ekspor CSV sudah menetralkannya (`csv.js:13–25`).

**Klasifikasi (K5, K9, K30):**
- NRP ganda di berkas → semua barisnya `nrp_ganda` ("baris 12, 40").
- NRP hanya cocok dengan baris terarsip → `nrp_terarsip`.
- NRP cocok dengan personel aktif → bandingkan **hanya** kolom yang ada di berkas, dan sel kosong **tidak menghapus** nilai tersimpan (K30). Tidak ada beda → `sama`; ada beda → `berubah` (`status` tidak pernah diubah impor).
- NRP baru → `baru`, dengan `status='Aktif'` (K19) dan `tanggal_pensiun` NULL (K31).

### 7. Semua tempat yang berubah karena status, `unit_kerja`, `tmt_dinas`, `catatan`, dan K14

**Express (`apps/backend-express/src/modules/subbagsumda/`):**

| Berkas:baris | Sekarang | Menjadi |
|---|---|---|
| `personel.js:50–51` | `STATUS` 4 nilai; `STATUS_DIPANTAU ['Aktif','MPP']` | `['Aktif','Tidak aktif']`; `['Aktif']` |
| `personel.js:66–71` (`tahapSql`), `:78–83` (`proyeksiPensiunSql`), `:129` (`BELUM_LENGKAP`), `:399` (terdekat) | `IN ('Aktif','MPP')` | `= 'Aktif'`. Uji identitas string dashboard 6 bulan di verify R5H32 diperbarui |
| `personel.js:95, 102–121` | `FIELD_INPUT`/`validasi` lama | Isian K12. `jabatan`/`bagian` dicek ke master dengan pengecualian nilai lama (K28). `tmtPangkatPertama` 1940–2100. `catatan` dihapus dari input |
| `personel.js:123–139` | `KOLOM`/`mapPersonel` | `bagian`, `tmtPangkatPertama`, `nivelering`. Tanpa `catatan`. Data pribadi hanya di `ambil()` versi detail (K40) |
| `personel.js:166–197` | Filter `unitKerja`, daftar `unitKerja` | Filter K17 (parameter → `$n`, nilai dicocokkan sama persis). Daftar pilihan pindah ke `/opsi` |
| `personel.js:204–207, 251–267` | INSERT/UPDATE menyertakan `catatan` | Tanpa `catatan`; UPDATE tidak menyentuhnya (K15) |
| `personel.js:385–394, 410` | `mpp` | `tidakAktif` + `cutiMenunggu` (K41) |
| `personel.js:367, 374–377` | — | §5 Audit |
| `umum.js:49` | `EXTRA_GALAT=['id']` | `['id','sheets']` |
| `karier.js:53, 56, 64, 96–132, 222, 342–371` | `unitKerja`, `['Aktif','MPP']` | `bagian` (kolom DB `usulan_unit_kerja`/`unit_kerja` tetap). `'Aktif'`. Usulan jabatan/bagian dicek ke master (K28). `diterapkan.fields.unitKerja`/`dikoreksi:['unitKerja']` dinormalkan menjadi `bagian` di `mapKarier` |
| `diklat.js:205, 224, 338` | `unit_kerja`→`unitKerja`; `['Aktif','MPP']` | `bagian`; `'Aktif'` |
| `cuti.js:315, 368` | `['Aktif','MPP']` | `'Aktif'` |
| `kinerja.js:257` | sama | `'Aktif'` |
| `kompetensi.js:24 (komentar), 40` | `p.status IN ('Aktif','MPP')` | `p.status='Aktif'` |
| `kesejahteraan.js:33–35, 82, 186, 299–321` | `PETA_TERAPKAN {MPP,PERSIAPAN_PENSIUN}`, `ASAL_TERAPKAN`, `['Aktif','MPP']` | `PETA_TERAPKAN = {}`, sehingga `statusUsulan` null dan `terapkan` → 400 di baris 309. `ASAL_TERAPKAN` dihapus. Syarat `'Aktif'` (K42) |
| `laporan.js:47–53, 59–64, 146` | `AKTIF` Aktif/MPP, `mpp`, `perUnit` | `status='Aktif'`, `tidakAktif`, `perBagian` (label "Lainnya (n bagian)") |
| `ekspor.js:40–66, 67–81` | Header "Unit kerja"/"TMT dinas" | §2 |
| `unitwork/opsi-dropdown.js:19–41`, `unitwork/master-data.js:74–76` | — | Dua set + `inUseSql` |

**Frontend (`apps/frontend/src/`):**

| Berkas:baris | Perubahan |
|---|---|
| `SumdaPersonelR5H27.tsx:26, 36, 57, 68` | Tipe/daftar status baru; `Personel` memakai `bagian`, `tmtPangkatPertama`, dan K12; tanpa `catatan`; pesan galat diperbarui |
| `:88–90` `StatusBadge` | Kelas dari slug (`'Tidak aktif'`→`is-tidak-aktif`); `toLowerCase()` sekarang menghasilkan kelas berspasi |
| `:137, 139, 173` | Kartu "Personel terdata": `aktif · tidakAktif`; teks "Aktif/MPP" → "Aktif" |
| `:147–150` | Kartu "Cuti & layanan" → "Cuti menunggu keputusan" (`cutiMenunggu`, tanpa tautan Kesejahteraan). Kartu "Pembinaan lewat tenggat" dihapus (K14) |
| `:188–190, 289, 306, 346–347, 527` | "Unit kerja" → "Bagian"; "TMT dinas" → "TMT pangkat pertama" |
| `:221, 236–257, 289` | Panel filter K17 (pilihan dari `/personel/opsi`) |
| `:319, 535` | Tombol "Proses pensiun" (membuat layanan kesejahteraan) dihapus (K14/K41) |
| `:346–356` | Detail: urutan Jabatan → Nivelering → Bagian. Bagian baru "Data kepegawaian" (K12). Catatan dihapus. Bagian Kesejahteraan & Kinerja tidak dirender (K41) |
| `:413–465` | Form: Jabatan/Bagian berupa pilihan + "Tambah baru" (bila `canManageOpsi`); Nivelering di bawah Jabatan; Tanggal lahir → tombol "Pakai saran tanggal pensiun" (tidak mengisi otomatis, K3/K32); TMT pangkat pertama; tanpa Catatan; status dua pilihan; isian K12 lain dalam bagian yang bisa dilipat |
| `:514` | Teks aturan tahap: "personel Aktif" |
| baru `SumdaPersonelImporR5H33.tsx` | Dialog Impor Excel: unggah → pratinjau (ringkasan, tabel galat bernomor baris, contoh perubahan, master baru) → "Simpan yang sah" (mengirim ulang berkas yang sama + `sidik` + `harap`) → hasil. Tautan unduh contoh |
| `SumdaPersonelR5H27.css:59–61, 133–136` | `is-tidak-aktif` (warna netral eks `is-nonaktif`). Kelas lama dibiarkan |
| `SumdaBersama.tsx:119–128` | `CariPersonel`: `['Aktif']` (satu panggilan) |
| `SumdaKarierR5H28.tsx:21–22, 43–44, 59, 174, 182, 208, 213, 216, 289–297, 347, 356, 368, 370` | `unitKerja`→`bagian`; pilihan master untuk jabatan/bagian; `['Aktif']`; label "Bagian"; tampilan `diterapkan` memakai kunci yang sudah dinormalkan |
| `SumdaDiklatR5H29.tsx:22, 42, 83, 316, 429` | `bagian`; teks "Aktif"; `['Aktif']` |
| `SumdaCutiR5H30.tsx:39`, `SumdaKinerjaR5H31.tsx:46` | Teks "Aktif" |
| `SumdaKesejahteraanR5H30.tsx:12, 30, 40, 43, 238–250` | `ASAL` dihapus. Cabang terapkan otomatis jatuh ke "Layanan ini tidak mengubah Master Personel" (baris 244) karena `statusUsulan` null. Teks MPP-status dihapus |
| `SumdaLaporanR5H32.tsx:19, 21, 48–49, 130, 132, 138, 144` | `tidakAktif`; "Personel aktif per bagian" (`perBagian`); "Layanan SDM berjalan" = karier + cuti; baris register `kesejahteraan`/`kinerja` disaring; blok kategori kinerja disembunyikan; modul ekspor `kesejahteraan`/`kinerja` disembunyikan (K14/K41) |
| `App.tsx:160–161, 165` | Kolom "Unit Kerja" → "Bagian"; deskripsi tanpa MPP |
| `App.tsx:444, 594` | Konstanta `SUMDA_TERSEMBUNYI=['kesejahteraan','kinerja']`: dibuang dari grup **ADMINISTRASI SDM** (baris 594) dan dari `menuIdsOf`, sehingga deep link jatuh ke dashboard. Cabang render 631–632 dibiarkan supaya mudah dibuka kembali |
| `MasterDataR5G12.tsx:27, 129` | Dua set baru: "Jabatan Sumda" dan "Bagian Sumda" (K27) |

**Verify dan skenario yang ikut berubah:**
- `verify/r5h27-sumda-personel.js`:
  - Baris 10, 127, 144, 146, 161–163, 192, 214: status baru, `bagian`, `tmtPangkatPertama`, tanpa `catatan`, kasus "MPP → H-14" diganti "Tidak aktif → tanpa tahap".
  - Baris 101: peta salinan 068 harus **dikomposisi** dengan 075 (`aktif|mpp`→Aktif, lainnya→Tidak aktif).
- `verify/r5h28-sumda-karier.js:171` (+MUTASI memakai nama master).
- `verify/r5h29-sumda-diklat.js:102, 124`.
- `verify/r5h30-sumda-cuti-kesejahteraan.js:202, 300` (`UPDATE … 'Tidak aktif'`), `338` (`statusUsulan` null), `357–382` (seluruh blok terapkan diganti satu set "terapkan apa pun → 400; Selesai tanpa terapkan → 200, status personel tetap").
- `verify/r5h31-sumda-kinerja-aset.js:195`.
- `verify/r5h32-sumda-arsip-laporan.js:309–333` (`tidakAktif`, `perBagian`, acuan SQL `status='Aktif'`).
- Skenario `security/scenarios/r5h27.js:66–69, 138`, `r5h28.js:72, 109–115, 166–206`, `r5h29.js:58, 128`, `r5h30.js:63, 181, 219–240`, `r5h31.js:68`, `r5h32.js:78`: semua badan personel lewat helper baru `security/scenarios/sumda-isi.js` (`isiPersonel(nrp, extra)`); MUTASI memakai `bagian`; asersi "status menjadi Pensiun" diganti "terapkan → 400".

### 8. Berkas yang dibuat/diubah

**Baru:**
- `db/migrations/075_sumda_personel_notulen.sql`
- `apps/backend-express/src/http/xlsx-baca.js`
- `apps/backend-express/src/modules/subbagsumda/personel-impor.js` (handler pratinjau/simpan/contoh)
- `apps/backend-express/src/modules/subbagsumda/personel-normalisasi.js` (NRP/jenis/pangkat/tanggal/enumerasi; murni)
- `apps/backend-express/src/modules/subbagsumda/personel-opsi.js` (GET/POST/PATCH/DELETE `/opsi`)
- `apps/backend-express/verify/r5h33-sumda-personel-impor.js`
- `apps/backend-express/security/scenarios/r5h33.js`
- `apps/backend-express/security/scenarios/sumda-isi.js`
- `apps/frontend/src/SumdaPersonelImporR5H33.tsx`

**Diubah (Express):**
- `src/migrations/index.js`, `src/migrations/safety.js`, `test/migrations.test.js`
- `src/http/payload.js`
- `src/modules/subbagsumda/{umum,personel,karier,diklat,kompetensi,cuti,kesejahteraan,kinerja,laporan,ekspor}.js`
- `src/modules/unitwork/{opsi-dropdown,master-data}.js`
- `security/index.js` (baris 35–36 import, baris 84 entri x13)
- verify r5h27–r5h32 dan skenario r5h27–r5h32 (§7)

**Diubah (frontend):** `SumdaPersonelR5H27.tsx/.css`, `SumdaBersama.tsx`, `SumdaKarierR5H28.tsx`, `SumdaDiklatR5H29.tsx`, `SumdaCutiR5H30.tsx`, `SumdaKesejahteraanR5H30.tsx`, `SumdaKinerjaR5H31.tsx`, `SumdaLaporanR5H32.tsx`, `App.tsx`, `MasterDataR5G12.tsx`.

**Docs:**
- `apps/backend-express/docs/API-CONTRACT.md` (§ R5H33 + penanda di § R5H27–R5H32)
- `apps/backend-express/docs/DEVIATIONS.md` (T1–T5, T7, T8)
- dokumen ini (bagian Rencana + koreksi baris 34)
- `docs/R5H15-*.md` (076)
- `CLAUDE.md`: "74 file SQL" menjadi 75 di dua tempat, suite 33/33 menjadi 34/34, x13
- `apps/backend-express/docs/MIGRATION-PLAN.md:16` ("migrasi 049–075", + R5H33)
- `docs/CATATAN-SESI-2026-12-0x.md`

**Frontend mengikuti `docs/DESIGN-BRIEF.md`:**
- Tawarkan 2–3 wireframe untuk dialog impor dan panel filter (Proses 1). Ini gerbang pemilik.
- Daftar/tabel, bukan kartu (Hierarki).
- Angka tabular untuk NRP, tanggal, dan nomor baris galat (Ciri khas 2).
- Aksen emas hanya untuk status penting.
- Tidak ada animasi selain umpan balik.
- Screenshot 1440 dan 390 lewat playwright-cli `--browser=msedge`, lalu kritik sendiri.

### 9. Pengujian

**`verify/r5h33-sumda-personel-impor.js`** (berkas uji dibangun di verify dengan `buildXlsx` dan zip mentah; NRP unik berprefiks `R5H33-`):
- **Pembaca:** sheet dipilih berdasarkan nama; sheet tidak ada → 400 + `sheets`; `<si/>`; inlineStr; `str` (rumus) memakai cache; `date1904`; judul di baris ke-3; judul ganda → 400; kolom wajib hilang → 400.
- **Normalisasi** (tabel kasus, dipanggil langsung):
  - Pangkat: `BRIPTU/II/B`→BRIPTU, `KOMBES POL`→KOMBES, `PENATA/III/C`→III/c, `PENDA TK I/III/B`→III/b, `PENGATUR / II C`→II/c, `JURU`→I/c; tak dikenal → galat.
  - Tanggal: serial 1900 & 1904, `dd/mm/yyyy`, `dd-mm-yyyy`, `5 Agustus 1998`, `5 Nopember 1998`, ISO; `0313-01-17`, `1005/1998`, `31/02/2000`, 1939, 2101 → galat.
  - NRP: teks `00123456` dipertahankan; angka < 8 digit Polri → galat; angka 18 digit → galat; teks 18 digit → PNS; NIP + pangkat Polri → `jenis_tidak_konsisten`.
  - Agama/SL/tanda/STATUS varian.
- **Alur:**
  - Pratinjau tidak menulis DB (hitung baris `sdl_sumda_personel`, `sdl_opsi_dropdown`, `sdl_audit_events` sebelum = sesudah).
  - Simpan = pratinjau (angka sama).
  - Impor ulang berkas sama → semua `sama` (idempoten).
  - NRP baru/ada/terarsip.
  - NRP ganda → semua barisnya galat.
  - Sel kosong tidak menghapus (K30); kolom `TANGGAL LAHIR` ada/tidak (K3).
  - Status personel `Tidak aktif` yang ada tetap `Tidak aktif`.
  - Jabatan/bagian baru masuk master dengan kode `JB…`/`BG…`.
  - `sidik` beda → 409; `harap` beda (personel diubah lewat PATCH di antara keduanya) → 409 `pratinjau_kedaluwarsa`.
  - 5.001 baris → 413; berkas > batas → 413.
  - **Atomik:** paksa galat DB di tengah simpan (NRP disisipkan lewat SQL antara pratinjau dan simpan di sesi lain, sehingga 23505) → tidak ada satu pun baris/master/audit tersimpan.
  - Waktu simpan 5.000 baris < 5 dtk.
- **Konversi 075 tanpa menyentuh data:** di dalam `BEGIN … ROLLBACK`, buat `TEMP TABLE sdl_sumda_personel` berdefinisi 068 (pg_temp didahulukan dalam `search_path`). Isi baris Aktif/MPP/Pensiun/Nonaktif (termasuk terarsip), jalankan **persis** tiga pernyataan tinjau yang dibaca dari berkas 075, lalu periksa peta, `version+1`, dan `convalidated`. Pada tabel nyata: tidak ada status lama, definisi CHECK dan indeks sesuai, set `sumda-*` ada.
- **Kontrak:** `GET /personel` tanpa `catatan`/data pribadi; detail memuat K12 + `tahunDikpol`/`lamaDinas`; POST dengan `unitKerja`/`catatan` → 400 `invalid_body`; jabatan di luar master → 400; PATCH nilai lama di luar master tetap boleh; `/opsi` CRUD + `code_in_use`; dashboard `tidakAktif`/`cutiMenunggu`; ekspor personel tanpa tanggal lahir/agama/pernikahan.
- **Audit tanpa PII:** metadata event impor/per personel/opsi tidak mengandung NRP, nama, atau nilai.

**Skenario keamanan `x13_r5h33_sumda_personel_impor_guard`** (`security/scenarios/r5h33.js`, didaftarkan setelah baris 84 `security/index.js`; suite menjadi **34/34**):
- **Peran:** role terisolasi `penuh` (R,C,U), `buat` (R,C), `ubah` (R,U), `baca` (R), pola `r5h27.js:33–38`.
- **Akses:**
  - Anonim → 401; Superadmin → 403 di semua endpoint baru.
  - `buat`/`ubah`/`baca` → 403 untuk impor dan contoh; `baca` → 403 untuk POST/PATCH/DELETE opsi tetapi 200 untuk GET opsi.
  - Grant dicabut, kedaluwarsa, tanpa keanggotaan unit, role nonaktif, `must_change_password`, grant di unit lain → 403.
  - Multipart tanpa CSRF/Origin sah → 403.
  - **403 dijawab sebelum body dibaca:** kirim 10 MB dari role `baca`, lalu ukur bahwa body tidak diproses (respons cepat, tidak ada parsing).
- **Masukan berbahaya:**
  - Bukan zip, zip terpotong, CFB/xlsx terenkripsi → 400 `bukan_xlsx`.
  - **Zip bom** (entri 1 GB nol → ~1 MB) → 400, dengan kenaikan RSS < 100 MB dan waktu < 3 dtk.
  - **XML entity** (`<!DOCTYPE … <!ENTITY a "aaaa…">` + `&a;` berlapis) → tidak diekspansi, tersimpan apa adanya atau galat baris, bukan 503.
  - `&#x110000;` → 400.
  - Sheet raksasa (> 5.000 baris) → 413.
  - Relasi sheet ke `../../etc` → 400.
- **Sel `=HYPERLINK("http://…","x")`** (teks) tersimpan sebagai teks dan ekspor CSV memberinya awalan `'`.
- **Penyaringan di SQL:** hasil pratinjau `baca` = 403 tanpa angka. `perubahan` tidak memuat kolom pribadi bagi siapa pun selain C∧U.
- **Uji mutasi** (dijalankan manual, hasilnya dicatat di laporan):
  - (a) hapus `need(req, P.update)` di impor → **hanya x13** merah;
  - (b) hapus penolakan NRP ganda → x13 dan verify r5h33 merah;
  - (c) `PETA_TERAPKAN` dikembalikan → x5 merah;
  - (d) indeks 075 kembali `IN ('Aktif','MPP')` → `npm test` merah.

**Regresi:**
- `npm test` (penjaga migrasi) dan `npm run verify`.
- Seluruh `verify/r5h27*`–`r5h32*` (diperbarui §7) + `r5h33`.
- `bash scripts/security-test-express.sh` (34/34, termasuk 21 skenario inti yang **tidak berubah**, sebagai bukti login dan otorisasi tidak tersentuh).
- `npm run build` frontend (tsc + vite).

**Harness golden:**
- Tidak ada endpoint R5H27–R5H33 maupun `/subbagsumda/opsi-dropdown` yang direkam (grep `harness/` kosong).
- Golden `admin-master` hanya `jenis-surat` (149–151).
- 075 tidak menambah permission, jadi 127/128 tidak berubah.
- **Tidak perlu rekam ulang.** Bila ternyata ada beda, rekam ulang tetap pekerjaan pemilik.

### 10. Urutan kerja per irisan, gerbang, dan risiko

| Irisan | Isi | Gerbang (wajib lulus sebelum lanjut) |
|---|---|---|
| 0 | Branch `feat/r5h33-sumda-personel-impor`; tag `pre-r5h33`; catat T1–T5, T7, T8 di `DEVIATIONS.md`; minta dump produksi untuk gladi | Persetujuan K22–K44 |
| 1 | Migrasi 075 + MANIFEST + `safety.js` + test | `npm test` hijau. `local-setup up` di DB bersih. Gladi G1–G5 di salinan produksi (angka konversi dicatat). Pemilik melihat angka konversi |
| 2 | Status baru di semua modul Express (§7 baris status) + verify r5h27–r5h32 + skenario x2–x7 via `sumda-isi.js` | Semua verify Sumda hijau; security 33/33 |
| 3 | API Personel notulen (K12/K15/K17/K24/K25/K28), `/opsi`, master di `/admin/master`, karier/diklat/laporan/ekspor `bagian`; API-CONTRACT § R5H33 | Verify r5h27–r5h32 + bagian kontrak r5h33 hijau; security 33/33 |
| 4 | `xlsx-baca.js`, normalisasi, impor pratinjau/simpan/contoh; x13; uji mutasi | Verify r5h33 penuh; security 34/34; uji mutasi tercatat; G6 (berkas asli, pratinjau saja) ditinjau pemilik |
| 5 | Frontend (wireframe dulu → satu halaman → sisanya), K14 | tsc/vite hijau; screenshot 1440/390; persetujuan UI pemilik |
| 6 | Docs, `/review`, deploy | `/review` tanpa temuan terbuka; runbook deploy disetujui |

**Runbook deploy (K43):**
1. `pg_dump -Fc` manual, selain backup harian R6B.
2. Build image baru.
3. **Hentikan `api-express`.**
4. `--migrate` dengan image baru.
5. Start.
6. `scripts/server-check.sh post`.
7. Smoke login akun Sumda + satu akun unit lain.
8. Impor produksi pertama dilakukan pemilik/Kasubbag lewat pratinjau.

**Risiko dan mitigasinya:**
1. **Konversi status satu arah (data produksi nyata).** Mitigasi: gladi G1–G4 dengan angka sebelum/sesudah yang dicatat di audit `konversi_status`, dump sebelum migrasi, dan migrasi transaksional yang gagal tertutup. MPP tidak bisa dibedakan lagi setelah konversi; itu keputusan K2.
2. **Korban login/otorisasi:** tidak ada tabel, guard, permission, atau seed identitas yang disentuh. Bukti: 21 skenario inti suite keamanan + smoke G5 dan langkah 7 runbook. Satu-satunya efek "akses" adalah UI Kesejahteraan/Kinerja yang disembunyikan (K14), dan endpoint-nya tetap hidup.
3. **Kode lama tetap start di atas DB 075 (T11):** rollback kode-saja terdegradasi (§3). Deploy dengan jeda (K43) mencegah kode lama menulis `MPP` setelah migrasi.
4. **Kualitas data Excel:** data dummy memakai satu NRP, sehingga semua barisnya galat. Berkas asli bisa menghasilkan galat massal. Mitigasi: pratinjau wajib, daftar galat bernomor baris, dan G6 sebelum produksi.
5. **Memori/waktu:** batas 10 MB, inflate ≤ 16 MB per entri, berhenti di baris 5.001, simpan massal dengan `unnest`, `statement_timeout` 10 dtk, advisory lock satu impor. Sisa risikonya sharedStrings workbook berukuran besar. G6 mengukurnya dengan berkas asli.
6. **Perluasan validasi master (K28)** bisa memblokir PATCH karier/personel lama. Mitigasinya: seed master dari nilai yang ada + pengajuan terbuka, pengecualian "nilai lama", dan nama > 120 karakter tetap dipertahankan sebagai nilai lama.
7. **Ganti nama kunci API (K25):** tab browser lama setelah deploy akan menampilkan galat sampai dimuat ulang. Ini dicatat di catatan rilis.

### Keputusan baru yang butuh persetujuan pemilik (lanjutan K21)

| # | Hal | Usulan | Alasan / alternatif |
|---|---|---|---|
| K22 | Lebar kolom status | Perlebar `status` ke `VARCHAR(12)` lewat pernyataan yang ditinjau (T1) | Alternatif: simpan `Nonaktif` di DB dan tampilkan "Tidak aktif". Ditolak karena dua nama untuk satu nilai menjadi sumber bug di enam modul |
| K23 | Tempat kolom K12 | Kolom baru di `sdl_sumda_personel` | §4. Alternatif: tabel 1:1 `sdl_sumda_personel_profil` |
| K24 | Nama kolom DB | `unit_kerja` (= Bagian) dan `tmt_dinas` (= TMT pangkat pertama) tidak di-rename | `RENAME`/`UPDATE` terlarang penjaga; data lama tetap utuh |
| K25 | Nama kunci API | `unitKerja`→`bagian`, `tmtDinas`→`tmtPangkatPertama`, `mpp`→`tidakAktif`, `perUnit`→`perBagian` di **semua** respons Sumda; `diterapkan` lama dinormalkan saat dibaca | Satu kosakata. Alternatif: kunci API tetap, hanya label UI yang berubah (lebih sedikit perubahan, tetapi tidak konsisten) |
| K26 | Set master | `sumda-jabatan`, `sumda-bagian` di `sdl_opsi_dropdown`; menyimpan NAMA (pola 047); nama ≤ 120 karakter; isi awal dari personel belum terarsip + pengajuan karier terbuka; ganti nama di master tidak mengubah data personel | Nama usulan di dokumen (`jabatan-sumda`, `bagian`) diganti berprefiks unit supaya tidak tertukar dengan "bagian" di arahan |
| K27 | Pengelola master | Sumda pemegang `personel.update`: tambah, ganti nama, hapus bila tak terpakai (lewat `/personel/opsi`). Superadmin juga lewat Master Data. Tidak ada status "nonaktif" (tabel tidak punya kolomnya) | Impor wajib bisa menambah master. Alternatif: hapus/ganti nama hanya Kasubbag |
| K28 | Validasi pilihan | Jabatan/Bagian di form Personel dan di Karier (usulan dan saat Selesai) wajib nama dari master, kecuali sama dengan nilai lama | Tanpa ini, Karier menulis teks bebas yang melompati master |
| K29 | Batas berkas | ~~**10 MB**~~ **Tidak diperlukan** (T7 dikoreksi): batas tetap 5 MB / 5.000 baris (K7) | Berkas sumber 550 KB |
| K30 | Sel kosong | Sel kosong pada kolom yang ada **tidak menghapus** nilai tersimpan; kolom yang tidak ada di berkas tidak disentuh | Mencegah data form terhapus oleh Excel yang tidak lengkap. Menghapus nilai dilakukan lewat form |
| K31 | Tanggal pensiun hasil impor | **Diubah pemilik 2026-12-03:** bila kolom `TANGGAL LAHIR` terisi, impor mengisi tanggal pensiun = lahir + 60 untuk personel baru, personel yang tanggal pensiunnya kosong, atau yang tanggal lahirnya berubah. Koreksi manual tidak ditimpa selama tanggal lahir sama. Tanpa tanggal lahir → tetap "perlu dilengkapi" | Pemilik: "pensiun itu dihitung dari tanggal lahir ya, jadi tepat 60 tahun" |
| K32 | Rumus pensiun | **Diputus pemilik 2026-12-03:** lahir + **60** tahun, tanggal persis (29 Feb → 28 Feb bila tahun tujuan bukan kabisat), Polri dan PNS. **Otomatis tetapi bisa dikoreksi**: form mengisi tanggal pensiun saat tanggal lahir diisi (tombol "Kembalikan ke otomatis" bila dikoreksi); server mengisi bila POST/PATCH mengirim tanggal pensiun kosong; impor lihat K31. Konstanta `USIA_PENSIUN` + `pensiunDariLahir` di `umum.js` | Pemilik ("Otomatis, bisa dikoreksi") |
| K33 | NRP dari sel angka | Sel angka > 15 digit atau < 8 digit (Polri) → galat; tidak dipad atau ditebak | Presisi Excel hilang di atas 15 digit; nol di depan sudah hilang di sel angka |
| K34 | Pangkat pertama & konsistensi jenis | `PANGKAT PERTAMA` tak dikenal → galat (sama dengan PANGKAT). NIP 18 digit + pangkat Polri → galat | Tidak menebak (semangat K18) |
| K35 | Nilai enumerasi | Agama {Islam, Kristen, Katolik, Hindu, Buddha, Konghucu}; status pernikahan {Menikah, Belum menikah}; tanda {Polki, Polwan, PNS Wanita, kosong}; SL {Ada, Sudah, kosong}. Varian umum dikenali; lainnya galat baris | Perlu tahu apakah data asli memuat mis. "CERAI" |
| K36 | Baris judul | Dicari di 10 baris pertama, bukan harus baris 1; judul ganda → 400 | Berkas dinas sering diawali baris kop |
| K37 | Format tanggal tambahan | ISO `yyyy-mm-dd` (teks) dan workbook `date1904` diterima | Di luar daftar K18; tetap ketat untuk rentang dan tanggal yang tidak ada |
| K38 | Pratinjau kedaluwarsa | Simpan menghitung ulang di transaksi; ringkasan ≠ yang dilihat pemakai → 409 `pratinjau_kedaluwarsa` | Menjamin "yang disimpan = yang dipratinjau" (K6) walau data diubah orang lain di antara dua langkah |
| K39 | Event audit per baris impor | `subbagsumda.personel.impor_create`/`impor_update` (bukan `create`/`update`). "Aktivitas terakhir" hanya menampilkan ringkasan impor | 5.000 event tidak menenggelamkan aktivitas lain |
| K40 | Pembaca XLSX & data pribadi | (a) Pembaca baru `src/http/xlsx-baca.js`; myinterest tidak diubah di rilis ini. (b) Tanggal lahir, agama, status pernikahan hanya di detail; tidak di daftar, pencarian, atau CSV; tanpa permission baru | (b) Alternatif: permission `subbagsumda.personel.pribadi` dengan penyamaran di SQL (seed dan golden 127/128 ikut berubah) |
| K41 | Cakupan "hide" K14 | Juga: tombol "Proses pensiun" (Master Personel & Monitoring Pensiun), bagian Kesejahteraan/Kinerja di detail personel, kartu dashboard terkait, register/grafik/ekspor Laporan, dan deep link menu. Dashboard mendapat `cutiMenunggu` aditif | Tanpa ini, menu yang "disembunyikan" tetap terjangkau dari layar lain |
| K42 | Terapkan status dari Kesejahteraan | `terapkan` → selalu 400; `statusUsulan` null; jenis layanan "MPP" tetap sah untuk data lama | Konsekuensi langsung K2 |
| K43 | Cara deploy | Hentikan `api-express` → `--migrate` → start (jeda singkat), bukan migrasi sambil kode lama melayani | Kode lama yang masih hidup akan menulis status lama dan ditolak CHECK |
| K44 | Batas daftar galat | Respons pratinjau memuat ≤ 1.000 galat + jumlah total (`galatTerpotong`) | Berkas 5.000 baris yang galat semua tidak menghasilkan JSON raksasa |
| K45 | Versi personel saat konversi | Konversi 075 menaikkan `version` baris yang dikonversi | Form yang terbuka saat deploy mendapat 409, bukan menimpa dengan status lama |

## Menyimpang dari rencana

Dicatat saat /implementasi (2026-12-02). Tidak ada yang mengubah keputusan K1–K45.

1. **Uji mutasi (c)** — rencana: `PETA_TERAPKAN` dikembalikan → x5 merah. Kenyataan: x5 tetap hijau, karena CHECK
   status 075 menolak `UPDATE status='Pensiun'` (23514 → 400) sehingga respons yang diuji x5 tidak berubah. Mutasi itu
   ditangkap `verify/r5h30` (2 cek `statusUsulan null`). Pertahanan lapis kedua di DB, bukan celah.
2. **Uji mutasi (d)** — tidak dijalankan: hook melarang menyunting migrasi yang sudah di-commit, dan itu benar.
   Predikat indeks `status = 'Aktif'` dan larangan `'MPP'` dijaga langsung oleh `test/migrations.test.js` (2 asersi).
3. **Mutasi (e) ditambahkan**: membuang `maxOutputLength` di `xlsx-baca.js` → hanya x13 merah (bom ber-header bohong).
4. **Zip bom di x13**: 200 MB setelah inflate (bukan 1 GB) agar runner uji tidak mengalokasikan 1 GB; dua varian (header
   jujur dan header berbohong), batas waktu < 3 dtk. Kenaikan RSS container tidak diukur dari skenario (tidak ada akses
   ke proses API); yang dibuktikan adalah inflate berhenti di 16 MB (mutasi e).
5. **403 sebelum body dibaca** dibuktikan dengan berkas 6 MB di atas batas: akun tanpa hak → 403, akun berhak → 413.
   Urutan status itu hanya mungkin bila hak diperiksa sebelum body dibaca.
6. **Teks sel**: baris baru/tab di dalam sel dirapatkan menjadi satu spasi (data asli memuat jabatan dengan baris baru di
   dalam sel). Tidak ada di rencana; tanpa itu nilai tersebut gagal cocok dengan master.
7. **Uji normalisasi dan pembaca** ada di verify script (dipanggil langsung), bukan di `npm test`, sesuai pola rencana §9;
   `npm test` tetap hanya penjaga migrasi.

Temuan data dummy yang masih menunggu keputusan pemilik: PANGKAT PERTAMA `CAPEG` (14 baris → galat), tanggal
`00/01/1900` (sel tanggal kosong dari Excel → galat), tanggal rusak seperti `1029-03-04` (→ galat). Dari berkas dummy
dengan NRP dibuat unik: 2.953 dari 2.972 baris sah.
