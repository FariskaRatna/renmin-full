# R5H56 — Subbagsumda: daftar pilihan Master Personel dikelola Superadmin

Status: **`/fitur` selesai (2026-12-15)** di branch `feat/r5h56-sumda-master-data-superadmin` (dari `main` de6d215, sesudah
R5H55 di-merge lewat PR #29). K1–K4 diputuskan pemilik 2026-12-15. **Belum ada kode.** Berikutnya: `/rencana`, yang juga harus
menjawab R1–R6.

## Kebutuhan (kata pemilik)

> "gimana kalau misalkan yang bentuknya tuh list gitu tuh bisa ditambahkan sendiri nantinya di superadmin, jadi data-data yang
> sifatnya pilihan tuh bisa ditambah maupun dihapus tapi disisi super admin saja? itu mungkin ga sih?" (2026-12-15)

**Pemicu:** uji coba impor penuh berkas panduan pada 2026-12-15 (salinan dummy dengan NRP unik) menolak **14 PNS**. Penyebabnya,
kolom PANGKAT PERTAMA berisi `CAPEG`, nilai yang tidak dikenal aplikasi. Galatnya `pangkat_tidak_dikenal`, dari
`personel-normalisasi.js` `pangkatPns()`. Dari 15 PNS di berkas `DATABASE KGB, SL, UKP - DUMMY.xlsx`, 14 bernilai `CAPEG`.

## Yang sudah ada (titik berangkat)

- **Master Data Superadmin** (R5G12): `GET/POST/PATCH/DELETE /api/v1/admin/master/:set` di `modules/unitwork/master-data.js`,
  di belakang `requireRoleEditor` (Superadmin + `identity.roles.manage`). UI-nya di `MasterDataR5G12.tsx`, dengan grup
  "Subbagsumda" yang sudah memuat **Jabatan Personel** (`sumda-jabatan`) dan **Bagian Personel** (`sumda-bagian`).
- Isi daftar disimpan di tabel `sdl_opsi_dropdown` (migrasi 047): `set_key`, `code` (`^[A-Z][A-Z0-9_]{1,23}$`), `name`
  (2–120 karakter, unik per set tanpa membedakan huruf). Data personel menyimpan **NAMA** pilihan, bukan kodenya.
- Pilihan yang masih dipakai **tidak bisa dihapus**. `opsiDropdownInUse()` memeriksa kolom personel yang belum dihapus.
- Operator membaca daftar lewat `GET /api/v1/subbagsumda/opsi-dropdown/` (guard operasional) dan tidak bisa mengubahnya.
- Impor Master Personel (R5H33) **sudah** menambahkan Jabatan/Bagian baru ke daftar secara otomatis dan melaporkannya sebagai
  `masterBaru` (uji coba 2026-12-15: 1.016 jabatan + 45 bagian).
- Preseden: `master-data.js` sengaja **tidak** memuat derajat dan klasifikasi surat, karena keduanya ikut menentukan aturan dan
  hak akses.

## Inventarisasi daftar pilihan Subbagsumda

Dibagi dua: daftar yang hanya label (aman dikelola Superadmin) dan daftar yang punya aturan di kode (tetap di kode, berubah
lewat rilis).

| Daftar | Tempat sekarang | Dipakai untuk hitungan/aturan? | Golongan |
|---|---|---|---|
| Jabatan, Bagian personel | `sdl_opsi_dropdown` (sudah di Master Data) | Tidak (Absen memakai formasi sendiri) | Label, **sudah ada** |
| **Pangkat pertama** | Divalidasi ke pangkat Polri / golongan PNS (`cekPangkat`, `pangkatPns`) | **Tidak**: hanya disimpan, ditampilkan, dan diekspor. Satyalancana memakai **TMT** pangkat pertama, bukan nilainya | Label |
| **Agama** | Konstanta `AGAMA` (`personel.js:64`) + alias impor (`personel-normalisasi.js:170`) | Tidak | Label |
| **Dikpol pertama, Dikbang akhir, Dikum** | Teks bebas (maks 100/100/60 karakter) | Dikbang dibaca **aturan UKP** (`SESPIMMEN`, `PKN TK II`, …) sebagai teks | Label (lihat R4) |
| Pangkat Polri (22) | `sdl_polri_rank_master` (migrasi 021) | **Ya**: urutan, kelompok PATI/PAMEN/…, rekap Absen, UKP, KGB, Animo | Aturan, tetap di kode |
| Golongan PNS | `GOLONGAN_PNS` (`umum.js:35`) | **Ya**: urutan, rekap, KGB | Aturan |
| Status personel (Aktif/Tidak aktif) | `STATUS` (`personel.js:60`) | **Ya**: Absen, pensiun, semua "Aktif" | Aturan |
| Jenis Keluar-Masuk, status Sprin | `JENIS_KM`, `STATUS_SPRIN` (`absen-tahap3.js`) | **Ya**: ringkasan, tindak lanjut, kelompok | Aturan |
| Status alur (cuti, karier, kinerja, kesejahteraan, pengadaan) | Konstanta per modul | **Ya**: transisi status | Aturan |
| Kategori aset, jenis diklat, kategori kompetensi, jenis cuti, jenis layanan, BBM, jenis lampiran | Konstanta per modul | Sebagian tidak | Label, **rilis berikutnya** (K1) |

## Keputusan

| Kode | Topik | Keputusan | Oleh |
|---|---|---|---|
| K1 | Cakupan R5H56 | **Hanya daftar Master Personel**: Pangkat pertama tambahan (awal: `CAPEG`), Agama, Dikpol pertama, Dikbang akhir, Dikum. Daftar label Logistik, Pengadaan, Cuti, Diklat, dan lainnya menyusul di rilis lain | Pemilik 2026-12-15 |
| K2 | `CAPEG` | Daftar baru **"Pangkat pertama tambahan"** yang dikelola Superadmin, isi awal `CAPEG`. Berlaku **hanya** untuk kolom Pangkat pertama: tidak bisa dipakai sebagai pangkat sekarang, dan tidak ikut urutan atau rekap pangkat. Pangkat Polri dan golongan PNS yang sah tetap diterima seperti sekarang | Pemilik 2026-12-15 |
| K3 | Hapus pilihan yang masih dipakai | **Ditolak** (409 `in_use`), sama seperti Master Data yang sudah ada | Pemilik 2026-12-15 |
| K4 | Nilai impor yang belum ada di daftar | **Ditambahkan otomatis** ke daftar dan dilaporkan di ringkasan impor, sama seperti Jabatan/Bagian sekarang (`masterBaru`) | Pemilik 2026-12-15 |
| K5 | Siapa yang boleh mengubah | Hanya **Superadmin + `identity.roles.manage`**, lewat guard `requireRoleEditor` yang sudah ada. Operator hanya membaca. Tidak ada permission baru | Usulan (pola R5G12) |
| K6 | Daftar yang punya aturan | Pangkat Polri, golongan PNS, status personel, jenis Keluar-Masuk, status Sprin, dan status alur **tetap di kode**, sesuai tabel inventarisasi | Usulan (preseden derajat/klasifikasi) |
| K7 | Isi awal daftar | Agama: 6 nilai yang sekarang. Pangkat pertama tambahan: `CAPEG`. Dikpol/Dikbang/Dikum: **nilai unik dari data personel yang ada**, dirapikan spasinya, pola migrasi 075 untuk Jabatan/Bagian | Usulan |
| K8 | Audit | Memakai audit Master Data yang sudah ada (`master_data.*`): kode, set, versi. Tanpa isi lain | Usulan |

## Alur

```
Superadmin ── Master Data ▸ Subbagsumda ──► tambah / ubah nama / hapus pilihan
                                           │   (hapus ditolak bila masih dipakai personel — K3)
                                           ▼
                                    sdl_opsi_dropdown (set sumda-*)
                                           │
Operator ── Master Personel (formulir) ◄───┤  dropdown hanya dari daftar
         ── Impor Excel Master ────────────┘  nilai baru → masuk daftar otomatis + dilaporkan (K4)
```

## Backend yang melayani

Express saja: Caddy meneruskan seluruh `/api/*` ke `api-express` (R6A, `infra/Caddyfile:25-31`). Go sudah pensiun.

## Endpoint baru/berubah

**Tidak ada rute baru.** Lima set baru didaftarkan ke `OPSI_DROPDOWN` (`unitwork/opsi-dropdown.js`), sehingga otomatis tersedia
di rute yang sudah ada:

| Set (usulan nama) | Kolom personel | Isi awal |
|---|---|---|
| `sumda-pangkat-pertama` | `pangkat_pertama` (hanya nilai tambahan; pangkat sah tetap dari kode) | `CAPEG` |
| `sumda-agama` | `agama` | Islam, Kristen, Katolik, Hindu, Buddha, Konghucu |
| `sumda-dikpol` | `dikpol_pertama` | nilai unik dari data |
| `sumda-dikbang` | `dikbang_akhir` | nilai unik dari data |
| `sumda-dikum` | `dikum` | nilai unik dari data |

- `GET/POST/PATCH/DELETE /api/v1/admin/master/:set` menerima lima set baru (Superadmin).
- `GET /api/v1/subbagsumda/opsi-dropdown/` ikut mengembalikan lima set baru (operator, baca saja).
- **Berubah:** `POST`/`PATCH /api/v1/subbagsumda/personel` memvalidasi kelima kolom terhadap daftar (R2). `POST
  /subbagsumda/personel/impor` menambahkan nilai baru ke daftar (K4), dengan `masterBaru` diperluas dari `{jabatan, bagian}` ke
  tujuh kunci. Perubahan ini harus dicatat di `API-CONTRACT.md` (§ R5H33 / § R5H56).
- Frontend: `MasterDataR5G12.tsx` mendapat lima baris di grup Subbagsumda. Formulir Master Personel memakai dropdown untuk
  kelima kolom itu.

## Migrasi

**`105_sumda_master_data_personel.sql`** (baris MANIFEST baru). Isinya hanya `INSERT INTO sdl_opsi_dropdown … ON CONFLICT DO
NOTHING`: isi awal K7, kode deterministik dengan pola 075 (`PP`/`AG`/`DP`/`DB`/`DK` + 12 hex `md5(lower(nama))`), nilai >120
karakter dilewati. **Tanpa** ALTER, tanpa tabel baru, tanpa permission. Rollback image: set baru tidak dibaca kode lama
(diam); data personel tidak berubah.

## Otorisasi

- **Bukan engine A maupun B.** Tulis Master Data = guard `AuthorizeRoleEditor` (`requireRoleEditor`): Superadmin +
  `identity.roles.manage` + CSRF + `NOT must_change_password`. Tidak berubah.
- Baca daftar oleh operator = guard `AuthorizeOperational` di `/subbagsumda/opsi-dropdown`. Tidak berubah. Superadmin tetap
  ditolak di rute operasional.
- Validasi personel dan impor tetap di bawah `need()` Sumda (`personel.update` dan seterusnya). Tidak ada permission atau scope
  baru.
- Isi daftar **bukan data sensitif** (nama agama, nama pendidikan). Data agama per personel tetap hanya dipilih di detail
  (R5H33 K12/K40), tidak berubah.

## Rencana uji

- **Verify baru** `verify/r5h56-sumda-master-data-personel.js`:
  - Superadmin menambah, mengubah, dan menghapus pilihan di kelima set.
  - Hapus pilihan yang masih dipakai → 409.
  - Operator: `GET opsi-dropdown` memuat set baru; `POST /admin/master/sumda-agama` → 403.
  - Formulir personel dengan nilai di luar daftar → 400. Dengan `CAPEG` sebagai pangkat pertama PNS → 201. `CAPEG` sebagai
    pangkat sekarang → 400.
  - Impor berkas sintetis yang memuat `CAPEG` dan Dikbang baru → masuk, `masterBaru` melaporkan nilai baru.
  - Ulangi uji coba 2026-12-15: 14 baris `CAPEG` kini masuk.
- **Regresi:** verify r5h33, r5h34, r5h37, r5h39, r5h40, r5h42 (UKP membaca Dikbang), dan `sumda-master-uji.js`. Belum ada verify khusus Master Data R5G12; pemeriksaannya masuk ke verify R5H56.
- **Suite keamanan:** skenario **x34**:
  - semua aktor operasional, kabag, dan anon → 403/401 di tulis Master Data untuk set baru;
  - Superadmin dengan `must_change_password` → 403;
  - tanpa CSRF → 403;
  - kode/nama berbahaya (kendali, bidi, >120, koma untuk set multi) → 400;
  - hapus saat dipakai → 409;
  - impor dari akun R saja → 403 sebelum body dibaca.
- `npm test`: penjaga migrasi 105 (hanya INSERT ke `sdl_opsi_dropdown`, set_key sesuai daftar).
- Golden harness: golden Master Data hanya untuk set `jenis-surat` (`harness/golden/admin-master/149__*`), jadi set baru
  diperkirakan **tidak** mengubah golden. Dipastikan di `/rencana`; rekam ulang tetap tugas pemilik.

## Pertanyaan untuk `/rencana` (R)

- **R1. K4 untuk Agama dan Pangkat pertama tambahan.** Penambahan otomatis membuat salah ketik (`ISLM`, `CAPEG.`) langsung
  menjadi pilihan baru. Usulan: alias yang sudah ada di kode tetap dipakai (`PROTESTAN` → Kristen, dan seterusnya), dan
  penambahan otomatis hanya berlaku untuk Dikpol/Dikbang/Dikum. Nilai tak dikenal untuk Agama dan Pangkat pertama tetap galat,
  kecuali pemilik memilih ikut otomatis.
- **R2. Data lama di luar daftar.** Personel yang nilainya tidak ada di daftar, misalnya Dikum >120 karakter yang dilewati
  migrasi: PATCH tanpa mengubah kolom itu tetap diterima (pola `pangkatPertamaTetap`). Mengubahnya ke nilai di luar daftar →
  400.
- **R3. Pangkat pertama tambahan untuk Polri.** `CAPEG` khusus PNS. Usulan: daftar tambahan berlaku untuk PNS saja; Polri tetap
  `sdl_polri_rank_master`.
- **R4. Dikbang dan aturan UKP.** UKP mencocokkan teks Dikbang (`SESPIMMEN`, `PKN TK II`, `SESKO AD`, …). Kalau Superadmin
  mengganti nama pilihan, data personel ikut berubah atau tidak? Usulan: ganti nama **tidak** menyentuh data personel (pola
  047). Aturan UKP tetap di kode, dan halaman Master Data memberi catatan bahwa nama Dikbang dibaca aturan UKP.
- **R5. Batas panjang.** Dikum di personel maks 60 karakter, sedangkan nama pilihan maks 120. Usulan: validasi set
  `sumda-dikum` maks 60.
- **R6. Golden harness.** Pastikan tidak ada kasus golden yang membaca semua set sekaligus (lihat Rencana uji).

## Di luar cakupan

- Daftar label di luar Master Personel: kategori aset, jenis diklat, kategori kompetensi, jenis cuti, jenis layanan
  kesejahteraan, BBM, jenis lampiran, dan lainnya (K1, rilis berikutnya).
- Mengelola daftar yang punya aturan lewat UI: pangkat Polri, golongan PNS, status personel, jenis Keluar-Masuk, status Sprin,
  status alur (K6).
- Menonaktifkan pilihan tanpa menghapus. Mengganti nama pilihan sekaligus memperbarui data personel.
- Log aktivitas per user (diajukan lalu dibatalkan pemilik 2026-12-15).
- Arti status "NKRI" di Absen.
