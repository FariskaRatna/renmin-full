# R5H57 — Subbagsumda: daftar pilihan tahap 2 dikelola Superadmin (Diklat, Kompetensi, Inventaris, Pengadaan, Kendaraan)

Status: **`/implementasi` selesai (2026-12-18)** di branch `feat/r5h57-sumda-master-data-tahap2`, **ditumpuk di atas R5H56**
(`feat/r5h56-sumda-master-data-superadmin` 11074b9, belum di-merge; PR R5H57 baru bisa dibuka **sesudah** PR R5H56 di-merge).
K1–K4 diputuskan pemilik 2026-12-18; K5–K17 disetujui sesuai usulan 2026-12-18. Migrasi **106** diterapkan di dev (uji coba
BEGIN/ROLLBACK lebih dulu, termasuk seed Jenis Kendaraan dengan data sementara). Hasil uji saat implementasi: `npm test` 262/262,
verify R5H57 lulus (A–I), regresi verify R5H29/R5H31/R5H32/R5H33/R5H36/R5H46/R5H50/R5H51/R5H56 lulus, `npm run verify` exit 0
(paritas email 16/16), suite keamanan **56/56** (x35 baru), `npm run build` frontend lulus. Belum: persetujuan UI pemilik di browser,
`/verifikasi` resmi (uji mutasi, golden), `/review`. Belum di-push.

## Kebutuhan (kata pemilik)

> "Daftar pilihan Sumda tahap 2" — lanjutan R5H56 K1 ("Master Personel dulu; daftar label Logistik, Pengadaan, Cuti, Diklat, dan
> lainnya menyusul di rilis lain"). Dipilih pemilik 2026-12-18 dari daftar pekerjaan berikutnya.

Kebutuhan asalnya sama dengan R5H56: *"data-data yang sifatnya pilihan tuh bisa ditambah maupun dihapus tapi disisi super admin
saja"* (2026-12-15).

## Inventarisasi (2026-12-18)

Hasil penelusuran semua modul Subbagsumda selain Master Personel. Rinciannya per berkas:baris ada di catatan `/rencana`.

### A. Label murni (tidak ada kode yang bercabang pada nilainya)

| Daftar | Kolom | Nilai sekarang | Dijaga di | Dipakai rekap/ekspor | R5H57 |
|---|---|---|---|---|---|
| Jenis Diklat | `sdl_sumda_diklat.jenis` VARCHAR(20) | Pendidikan, Pelatihan, Kursus, Seminar/Lokakarya, Sertifikasi, Lainnya | `diklat.js:32` + CHECK `070:11` + FE | kolom ekspor; filter daftar `diklat.js:156` | **Ya** (K1) |
| Kategori Kompetensi | `sdl_sumda_kompetensi.kategori` VARCHAR(24) | Sertifikasi profesi, Kursus, Lisensi, Keahlian, Lainnya | `kompetensi.js:29` + CHECK `070:58` + FE | kolom ekspor; filter daftar | **Ya** |
| Kategori Aset | `sdl_sumda_aset.kategori` VARCHAR(20) | Komputer, Perangkat Jaringan, Perabot, Elektronik, Kendaraan, Lainnya | `aset.js:29` + CHECK `072:86` + FE | kolom/filter ekspor | **Ya** ("Kendaraan" tidak tersambung ke modul Kendaraan) |
| Kondisi Aset | `sdl_sumda_aset.kondisi` + `sdl_sumda_aset_pemeliharaan.kondisi` VARCHAR(20) | Baik, Perlu Pemeriksaan, Rusak Ringan, Rusak Berat | `aset.js:30` + dua CHECK `072` + FE Aset + FE Ruang | **Laporan** per kondisi (`laporan.js:128`), filter ekspor, kartu Ruang Kerja per kondisi (`SumdaRuangR5H35.tsx:28`) | **Ya**; laporan dan Ruang Kerja ikut membaca daftar |
| Jenis Paket Pengadaan | `sdl_sumda_pengadaan.jenis` **VARCHAR(6)** | Barang, Jasa | `pengadaan.js:43` + CHECK `076:26` | kolom ekspor/CSV | **Ya**; kolom dilebarkan |
| Jenis Arsip | `sdl_sumda_arsip.jenis` (menyimpan KODE) | Surat Masuk, Surat Keluar, Nota Dinas, SK, BA, Lainnya | `arsip.js:34` + CHECK | laporan per jenis | Tidak (K1); SURAT_MASUK/KELUAR dipakai otomatis oleh frontend |
| Jenis Layanan Kesejahteraan | `sdl_sumda_kesejahteraan.jenis` (KODE) | Persiapan Pensiun, MPP, ASABRI, Kartu Identitas, Lainnya | `kesejahteraan.js:30` + CHECK | filter ekspor | Tidak (K1); `LAINNYA` dikecualikan dari aturan permohonan ganda |
| Bentuk Tindak Lanjut Kinerja | `…kinerja_tindak_lanjut.bentuk` (KODE) | Konseling, Pelatihan, Pendampingan, Teguran, Lainnya | `kinerja.js:37` + CHECK | — | Tidak (K1) |

### B. Punya aturan di kode: tetap di kode (preseden R5H56 K6)

Semua daftar **status** alur (cuti, karier, kesejahteraan, diklat, kinerja, aset, kendaraan, arsip, pengadaan); **Jenis Cuti**
(jatah tahunan, cuti sakit rahasia); **Hasil Diklat** (hanya Lulus menjadi kompetensi); **Kategori** dan **Periode Kinerja**
(PERLU_PEMBINAAN wajib tindak lanjut; kunci unik); **Jenis Karier**; **Jenis Pemeliharaan/Servis** (RUTIN wajib jadwal berikut);
**Golongan, Kondisi, BBM Kendaraan** (kolom tetap template DATA R4); **Kategori Belanja Rutin** (tebakan kategori impor, tata letak
RPD); **Kerahasiaan Arsip**; jenis dokumen/butir/rapat Pengadaan; aturan UKP, Animo, KGB, Satyalancana, dan Absen.

### C. Teks bebas yang bisa dijadikan daftar

| Isian | Kolom | Sekarang | R5H57 |
|---|---|---|---|
| **Jenis Kendaraan** | `sdl_sumda_kendaraan.jenis` VARCHAR(60), CHECK panjang saja | saran dari `SELECT DISTINCT` (`kendaraan.js:152`); rekap golongan × jenis (`kendaraan.js:184`); impor DATA R4 menulis HURUF BESAR (`kendaraan-impor.js:106`) | **Ya** (K2) |
| Penyelenggara/lokasi Diklat, penerbit Kompetensi, satuan/lokasi Aset, pelaksana servis, penyedia Pengadaan, subsatker Kendaraan, instansi Sprin | VARCHAR(32–200) | bebas | Tidak (K2) |

### D. Fondasi R5H56 yang belum cukup

- `opsiDropdownInUse` (`unitwork/opsi-dropdown.js:49`) untuk set ber-`kolom` **selalu** membaca `sdl_sumda_personel`. Tahap 2 butuh
  tabel lain, termasuk satu daftar yang dipakai dua tabel (Kondisi Aset), dan predikat "baris hidup" yang berbeda per tabel
  (`deleted_at` di diklat/kompetensi; `status <> 'Dihapus'` di aset/kendaraan; pengadaan → R2).
- Ganti nama di Master Data hanya mengubah `sdl_opsi_dropdown.name` (R5H56). K3 mengubah ini untuk daftar R5H57.
- Set lama `kondisi-barang` (migrasi 047, registry `inventaris`: Baik, Rusak Ringan, Rusak Berat, Lainnya) **berbeda** dengan Kondisi
  Aset R5H31 dan tidak dipakai ulang.

## Keputusan

| Kode | Topik | Keputusan | Oleh |
|---|---|---|---|
| K1 | Daftar label yang dipindah | **Lima**: Jenis Diklat, Kategori Kompetensi, Kategori Aset, Kondisi Aset, Jenis Paket Pengadaan. Laporan Inventaris per kondisi dan kartu Ruang Kerja ikut membaca daftar. Jenis Arsip, Jenis Layanan, Bentuk TL, dan semua daftar § B tetap di kode | Pemilik 2026-12-18 |
| K2 | Teks bebas yang dijadikan daftar | **Jenis Kendaraan saja**. Nilai lama di luar daftar tetap boleh dipertahankan saat mengedit (pola R5H56); impor DATA R4 menambah jenis baru otomatis ke daftar (pola R5H56 K4, batas 100 per impor, peringatan bukan galat) | Pemilik 2026-12-18 |
| K3 | Ganti nama pilihan | **Data lama ikut diganti**: semua baris yang memakai nama lama diperbarui dalam satu transaksi dengan ganti nama, dan tercatat di audit — supaya laporan/rekap tidak terpecah dua kelompok. Berlaku untuk enam daftar R5H57 (daftar R5H56 tidak diubah) | Pemilik 2026-12-18 |
| K4 | Siapa yang menambah | **Hanya Superadmin** (`requireRoleEditor` + `identity.roles.manage`), sama dengan R5H56. Operator hanya memilih | Pemilik 2026-12-18 |
| K5 | Hapus pilihan yang dipakai | Ditolak 409 `code_in_use` (R5H56 K3), dihitung dari baris hidup di tabel pemakainya | Usulan (pola R5H56) |
| K6 | Isi awal | Lima daftar label: nilai konstanta sekarang, urutan sama (`seq`). Jenis Kendaraan: nilai unik dari data kendaraan yang ada (rapat spasi, tanpa beda huruf, aturan seed 105) | Usulan |
| K7 | Daftar yang tetap di kode | Sesuai § B | Usulan (preseden R5H56 K6) |

## Alur

1. Superadmin membuka **Master Data → Subbagsumda** dan melihat enam daftar baru di bawah lima daftar R5H56.
2. Superadmin menambah, mengganti nama, mengurutkan, atau menghapus pilihan.
   - Hapus pilihan yang dipakai data hidup → 409.
   - Ganti nama → data yang memakai nama lama ikut berganti (K3); audit mencatat set, kode, dan jumlah baris yang diperbarui.
3. Operator Sumda membuka formulir Diklat / Kompetensi / Inventaris / Pengadaan / Kendaraan. Dropdown berisi daftar terkini. Nilai
   lama yang sudah tidak ada di daftar tetap tampil dan boleh dipertahankan, tetapi tidak bisa dipilih untuk data lain.
4. Filter daftar, ekspor, Laporan Inventaris per kondisi, dan kartu Ruang Kerja memakai daftar, bukan konstanta.
5. Impor DATA R4 Kendaraan: jenis baru masuk daftar otomatis (maks. 100 per impor); kelebihannya peringatan.

## Backend yang melayani

**Express saja.** `infra/Caddyfile:25-31`: sejak R6A seluruh `/api/*` diteruskan ke `api-express:8080`. Backend Go pensiun, jadi
tidak ada rollback ke Go.

## Endpoint baru/berubah

Tidak ada rute baru. Semua perubahan pada rute lama, dan dicatat di `API-CONTRACT.md` § R5H57:

| Endpoint | Perubahan |
|---|---|
| `GET/POST/PATCH/DELETE /api/v1/admin/master/:set` | Enam set baru, misalnya `sumda-jenis-diklat`, `sumda-kategori-kompetensi`, `sumda-kategori-aset`, `sumda-kondisi-aset`, `sumda-jenis-paket`, `sumda-jenis-kendaraan` (nama final di `/rencana`). PATCH ganti nama ikut memperbarui data (K3). DELETE dipakai → 409 |
| Opsi per modul (`/diklat`, `/kompetensi`, `/aset`, `/pengadaan`, `/kendaraan` — rute `opsi`/caps yang sudah ada atau baru, R3) | Daftar dikirim ke formulir, dijaga permission baca modul masing-masing (`bacaUnit: false`, pola R5H56 S3) |
| `POST/PATCH` diklat, kompetensi, aset, pemeliharaan aset, pengadaan, kendaraan | Validasi terhadap daftar (tanpa beda huruf, disimpan nama kanonik), kosong tidak berubah, **atau sama dengan nilai lama**; selainnya 400 `pilihan_tidak_dikenal` (sebelumnya `invalid_input`) |
| Filter daftar, ekspor, `GET /laporan` (Inventaris per kondisi) | Nilai filter divalidasi terhadap daftar; laporan per kondisi mengikuti daftar dan urutannya |
| `POST /kendaraan/impor` | `masterBaru.jenis` + peringatan `pilihan_baru_terlalu_banyak` (pola R5H56) |

## Migrasi

Berkas baru **`106_sumda_master_data_tahap2.sql`** (nomor berikutnya sesudah 105 R5H56) dan baris `MANIFEST`. Isi ringkas:
- **ALTER yang ditinjau** (masuk `REVIEWED_STATEMENTS` di `safety.js`, pola 105): melepas CHECK nilai tetap di `diklat.jenis`,
  `kompetensi.kategori`, `aset.kategori`, `aset.kondisi`, `aset_pemeliharaan.kondisi`, dan `pengadaan.jenis`, diganti batas bentuk
  (2..N); melebarkan `pengadaan.jenis` VARCHAR(6) → R4.
- **INSERT** isi awal enam daftar ke `sdl_opsi_dropdown` dengan `ON CONFLICT DO NOTHING` (K6).
- Tidak ada tabel baru, tidak ada UPDATE/DELETE data.

Nama CHECK yang dibuat otomatis (`<tabel>_<kolom>_check`) diverifikasi di `/rencana`. Deploy butuh centang **"Izinkan migrasi"**
(105 R5H56 + 106).

## Otorisasi

- **Kelola daftar:** guard router `AuthorizeRoleEditor` (`requireRoleEditor`): Superadmin + `identity.roles.manage`, CSRF,
  `NOT must_change_password`. Tidak ada permission baru (K4).
- **Baca dan pakai daftar:** di modul masing-masing, guard `operational` + `need()`/`PERMIT_SQL` Sumda yang sudah ada (pola R5H11,
  bukan engine A/B). Daftar baru tidak dikirim lewat `/subbagsumda/opsi-dropdown/` (`bacaUnit: false`).
- **Cek "masih dipakai" dan ganti nama berantai (K3)** berjalan di SQL, di dalam transaksi Master Data. Superadmin tidak bisa membaca
  data operasional lewat rute ini: jawabannya hanya 409, atau jumlah baris yang diperbarui.
- Superadmin tetap ditolak di semua rute operasional Sumda.

## Rencana uji

- **Verify baru** `apps/backend-express/verify/r5h57-sumda-master-data-tahap2.js`:
  - isi awal 106 dan CHECK baru;
  - Superadmin mengelola enam daftar (batas `nameMax`, K11);
  - formulir lima modul menolak nilai di luar daftar, menerima nilai lama;
  - ganti nama berantai (K3) per tabel, termasuk Kondisi Aset di dua tabel;
  - hapus dipakai 409, tidak terpakai atau hanya di baris terhapus 200;
  - filter, ekspor, laporan per kondisi mengikuti daftar;
  - impor DATA R4 jenis baru dan batas 100;
  - pembersihan data uji.
- **Regresi:** verify R5H29 (diklat/kompetensi), R5H31 (aset), R5H32 (laporan), R5H35 (ruang kerja), R5H36/R5H51 (pengadaan),
  R5H46 (kendaraan, termasuk impor), R5H56.
- **Keamanan `x35`** (`security/scenarios/r5h57.js`):
  - guard enam set (anonim, operator sah, grant unit lain, Superadmin tanpa CSRF / must_change_password / role nonaktif);
  - operator tidak bisa menambah lewat jalur mana pun;
  - formulir menolak nilai di luar daftar;
  - ganti nama berantai tidak menyentuh data unit lain atau baris di luar kolom itu, dan audit tanpa nilai lama/baru selain
    `{set, code, jumlah}`;
  - balapan ganti nama ‖ simpan formulir;
  - `__proto__`/`constructor`;
  - opsi tiap modul butuh permission baca modul itu.
- **Uji mutasi** di `/verifikasi`. **Golden**: diperkirakan tidak terdampak (registry harness tidak memuat rute Sumda ini); dicek
  di `/rencana`.

## Pertanyaan untuk `/rencana` (R)

| Kode | Pertanyaan |
|---|---|
| R1 | Bentuk entri `OPSI_DROPDOWN` untuk tabel selain personel (`tabel`, predikat hidup, beberapa tabel per set), dan cara membangun SQL tanpa interpolasi masukan |
| R2 | Predikat "baris hidup" per tabel untuk cek dipakai (pengadaan selesai/batal? aset/kendaraan Dihapus?) |
| R3 | Rute pembaca daftar per modul: pakai caps/opsi yang sudah ada atau rute `opsi` baru per modul |
| R4 | Lebar kolom dan `nameMax` per daftar (pengadaan.jenis 6 → ?; kondisi 20 dipakai dua tabel) |
| R5 | K3 dan `version`: apakah baris yang ikut diganti nama naik versinya (formulir yang sedang terbuka jadi 409) dan dicatat di riwayat modul? Batas jumlah baris per ganti nama? |
| R6 | Huruf besar Jenis Kendaraan: impor menulis HURUF BESAR, formulir bebas; nama kanonik di daftar mengikuti yang mana |
| R7 | Kartu Ruang Kerja per kondisi (frontend menghitung per nilai): ikut daftar, dengan batas jumlah kartu? |

## Di luar cakupan

- Daftar § B (semua status dan daftar beraturan) dan daftar label yang ditunda K1: Jenis Arsip, Jenis Layanan, Bentuk TL.
- Teks bebas selain Jenis Kendaraan (penyelenggara, penerbit, satuan, penyedia, lokasi, dan lain-lain).
- Ganti nama berantai untuk daftar R5H56 (Agama, Dik*, Jabatan/Bagian) — tetap seperti R5H56.
- Operator menambah pilihan sendiri (K4).
- Set lama `kondisi-barang` (registry inventaris lama) dan modul Urmin/Subbagren/Binfung.
- Rekam ulang golden (tugas pemilik).

## Rencana Implementasi (disusun 2026-12-18)

Status: **`/rencana` (2026-12-18), menunggu persetujuan pemilik** untuk K5–K7 (dua dengan koreksi) dan usulan baru K8–K17 (§ 9).
Belum ada kode. Nomor: deviasi **C38**, migrasi **106**, skenario keamanan **x35** (target 56/56). Ditumpuk di atas R5H56 (11074b9).

### 0. Temuan saat membaca kode (koreksi `/fitur`, dicatat di DEVIATIONS C38 sebelum kode)

| Kode | Temuan | Bukti | Akibat |
|---|---|---|---|
| T1 | Tiap kolom punya tepat satu CHECK sebaris bernama otomatis: `sdl_sumda_diklat_jenis_check`, `sdl_sumda_kompetensi_kategori_check`, `sdl_sumda_aset_kategori_check`, `sdl_sumda_aset_kondisi_check`, `sdl_sumda_aset_pemeliharaan_kondisi_check`, `sdl_sumda_pengadaan_jenis_check`. Pola sudah terbukti: 094 melepas CHECK sebaris 076 | `070:11,58`; `072:85-86,92,133`; `076:26`; `094:5` | Lima ALTER di 106; kueri `pg_constraint` baca-saja sebelum deploy (§ 4); nama lain → migrasi gagal utuh |
| T2 | CHECK `aset_pemeliharaan.kondisi` ada. Lebar: diklat.jenis 20, kompetensi.kategori 24, aset.kategori/kondisi 20, pemeliharaan.kondisi 20, pengadaan.jenis **6**, kendaraan.jenis 60 | migrasi 070/072/076/089 | K8 |
| T3 | **Formulir Kendaraan juga menulis HURUF BESAR** (`jenisKendaraan()` = `normBesar`, POST/PATCH dan filter), bukan hanya impor. "Formulir bebas" di `/fitur` keliru | `kendaraan-nilai.js:55,91-95,117`; `kendaraan.js:256,279`; `kendaraan-impor.js:106` | K9 |
| T4 | Formulir hari ini tidak mengambil daftar dari server: Diklat/Kompetensi/Aset/Ruang pakai konstanta frontend; Pengadaan dari `capabilities.opsi.jenis`; Kendaraan dari `GET /kendaraan/opsi` (`DISTINCT`, butuh `kendaraan.read`). Rute `capabilities` diklat/kompetensi/aset/pengadaan **tanpa `need()`** | `diklat.js:144-147`; `kompetensi.js:121-124`; `aset.js:158-161`; `pengadaan.js:258-269`; `kendaraan.js:149-156` | K12: daftar tidak masuk `capabilities` terbuka (pola R5H56 S3) |
| T5 | Nilai tertulis di frontend: bawaan `'Komputer'`/`'Baik'`, `'Pelatihan'`, `'Barang'`; aturan kompetensi-dari-diklat `jenis === 'Sertifikasi' ? 'Sertifikasi profesi' : 'Kursus'`. Backend **tidak** bercabang pada nilai enam daftar ini | `SumdaAsetR5H31.tsx:170,172`; `SumdaDiklatR5H29.tsx:175,360`; `SumdaPengadaanR5H36.tsx:380` | Bawaan = pilihan pertama; aturan kompetensi berlaku hanya bila kedua nama ada |
| T6 | Ekspor: hanya `aset` memfilter kondisi lewat konstanta (`m.filter[k].includes(raw)`); diklat/kompetensi tanpa filter jenis/kategori; CSV pengadaan lewat `filterDaftar` | `ekspor.js:103-130,172-186`; `laporan.js:224-234`; `pengadaan.js:161-191,322-344` | Filter `{opsi: set}` di `MODUL_EKSPOR` |
| T7 | `laporan.js` `perKondisi` dari konstanta, cocok persis | `laporan.js:5,121,128` | Rumus pindah ke `aset.js`, diimpor |
| T8 | Kartu Ruang Kerja = N+4 permintaan `GET /aset?kondisi=…` | `SumdaRuangR5H35.tsx:55-60` | K16 |
| T9 | `opsiDropdownInUse` cabang `kolom` selalu `sdl_sumda_personel`; test 105 dan `sumda-master-uji.js` memilih set personel lewat `o.kolom` | `opsi-dropdown.js:49-53`; `test/migrations.test.js:861`; `verify/sumda-master-uji.js:22` | Entri R5H57 memakai kunci baru **`pakai`**; penjaga R5H56 tidak berubah |
| T10 | PATCH Master Data mengganti nama tanpa membaca nama lama/mengunci; DELETE cek-lalu-hapus tanpa kunci (Catatan review R5H56) | `master-data.js:241-252,276-288` | K3 butuh `FOR UPDATE`; DELETE juga (K17) |
| T11 | Master Data **tidak punya fitur urutkan** ("mengurutkan" di Alur `/fitur` tidak bisa) | `master-data.js:159-298` | K14 |
| T12 | Di database baru daftar Jenis Kendaraan **kosong**; suite keamanan dan verify R5H46 membuat kendaraan `jenis:'Sedan'` → akan 400 | `security/scenarios/r5h46.js:80`; `verify/r5h46-sumda-kendaraan.js:100` | x25 dan verify R5H46 menyiapkan pilihan (K15) |
| T13 | Ganti nama berantai harus melewati pembekuan modul (diklat Selesai/Dibatalkan, aset Usulan/Dihapus, kendaraan non-Aktif; riwayat pemeliharaan append-only) | `diklat.js:252`; `aset.js:261`; `kendaraan.js:50,383`; `072:125` | K10: pelabelan ulang oleh sistem, bukan suntingan operator |
| T14 | Audit modul menyimpan nilai label di metadata (diklat `{jenis}`, aset `{kondisi}`, dst.) | `diklat.js:193`; `aset.js:219,268,358`; `pengadaan.js:373,423`; `kendaraan.js:321` | Audit lama tetap memuat nama lama (§ 10) |
| T15 | Maker-checker `pernahMengubahSql` membaca audit `subject_type` modul; audit ganti nama `master_data` → Superadmin tidak dianggap pengubah. Naik versi → formulir persetujuan terbuka 409 | `umum.js:57-60`; `aset.js:286,312-317` | Sesuai K10 |
| T16 | `harap` impor kendaraan 5 angka (termasuk peringatan); `kodeBebas` (R5H56 S1) tidak diekspor | `kendaraan-impor.js:317-320`; `personel-impor.js:213-229` | `kodeBebas` dipindah ke berkas bersama; `harap` tetap |
| T17 | Pengadaan tanpa arsip/hapus; paket Selesai/Dibatalkan tetap tampil | `076:20-51`; `pengadaan.js:271-285` | Semua paket dihitung "dipakai" (K11) |
| T18 | Registry harness hanya memuat Master Data `jenis-surat` dan registry R5B Sumda | `harness/registry.js:159-169,328-337` | Golden tidak berubah |
| T19 | Tidak ada verify Ruang Kerja (R5H35) | `verify/` | Verify R5H57 F + uji browser |
| T20 | Enam kolom NOT NULL dan min. 2 karakter: "kosong tidak berubah" di `/fitur` tidak berlaku | migrasi | Kosong → 400 `invalid_input` seperti sekarang |
| T21 | Klaim baris lain `/fitur` benar. C berikutnya C38 (`DEVIATIONS.md:100,109`), x berikutnya x35 (`security/index.js:148`) | — | — |

### 1. Backend yang diubah

**Express saja** (`apps/backend-express`) + `apps/frontend`. `infra/Caddyfile:25-31`: sejak R6A seluruh `/api/*` → `api-express:8080`;
Go pensiun (tag `pre-pensiun-go`).

### 2. Dampak kontrak API

Tiga rute baca baru (Express saja); tidak ada rute dihapus atau berganti path. Dicatat di `API-CONTRACT.md` § R5H57 (sebelum § R5H56)
dan `DEVIATIONS.md` C38.

| Endpoint | Lama → baru |
|---|---|
| `GET/POST /api/v1/admin/master/:set` | Aditif: `sumda-jenis-diklat`, `sumda-kategori-kompetensi`, `sumda-kategori-aset`, `sumda-kondisi-aset`, `sumda-jenis-paket`, `sumda-jenis-kendaraan`; `nameMax` 60; Jenis Kendaraan dijadikan HURUF BESAR (K9); GET urut `seq` |
| `PATCH /api/v1/admin/master/:set/:code` | Enam set: data bernama lama ikut diganti (K3/K10); respons + `diperbarui`; > 10.000 baris → 409 `terlalu_banyak_dipakai`; habis waktu kunci → 503. Set lain tidak berantai |
| `DELETE /api/v1/admin/master/:set/:code` | Enam set: 409 `code_in_use` bila dipakai baris hidup (K11). Semua set `sdl_opsi_dropdown`: pilihan dikunci `FOR UPDATE` sebelum cek (K17), hasil terlihat sama |
| `GET /api/v1/subbagsumda/opsi-dropdown/` | Tidak berubah (`bacaUnit:false`) |
| **Baru** `GET /subbagsumda/diklat/opsi` · `/kompetensi/opsi` | `{jenis}` / `{kategori}` urut `seq`; butuh `personel.read` |
| **Baru** `GET /subbagsumda/aset/opsi` | `{kategori, kondisi, perKondisi:[{label,jumlah}]}` (aset belum Dihapus; nilai di luar daftar di akhir); butuh `inventaris.read` |
| `GET /subbagsumda/kendaraan/opsi` | `jenis` dari daftar (urut nama), bukan `DISTINCT`; + `jenisLama` (nilai data hidup di luar daftar, ≤ 200) |
| `GET /subbagsumda/pengadaan/capabilities` | `opsi.jenis` dari daftar; akun tanpa read/manage → `[]` |
| `POST/PATCH` diklat, kompetensi, aset, `POST /aset/:id/pemeliharaan`, pengadaan, kendaraan | Nilai wajib ada di daftar (tanpa beda huruf → kanonik), atau pada PATCH sama persis dengan nilai tersimpan; selainnya 400 `pilihan_tidak_dikenal` (sebelumnya `invalid_input`; kendaraan sebelumnya teks bebas). Kosong tetap 400 `invalid_input` |
| Filter `GET /diklat?jenis=`, `/kompetensi?kategori=`, `/aset?kategori=&kondisi=`, `/pengadaan[?jenis=]`, `/pengadaan/ekspor.csv?jenis=`, `/laporan/ekspor/aset?kondisi=` | Dicocokkan ke daftar; tidak ada → 400 `invalid_input` (kode sama) |
| `GET /laporan/ringkasan` | `aset.perKondisi` mengikuti daftar + urutan `seq`, nilai di luar daftar di akhir |
| `POST /kendaraan/impor` | Jenis dikanonikkan; `masterBaru:{jenis}`; pilihan baru ke-101 dst.: galat `pilihan_baru_terlalu_banyak` (kendaraan baru) / peringatan (kendaraan lama, jenis tidak diubah) (K13); jenis tanpa huruf/angka → galat `jenis_tidak_sah` / peringatan `pilihan_tidak_sah`. `harap` tetap 5 angka |
| `GET /kendaraan/impor/contoh` | Teks Petunjuk JENIS |

**Rollback ke Go:** tidak relevan — Go pensiun dan tidak pernah mengenal modul-modul ini (R5H29+ Express saja) maupun `sdl_opsi_dropdown`.

### 3. Rollback ke image Express sebelum R5H57 di atas skema 106

Image lama tetap start (`verify()` hanya memeriksa manifesnya sendiri). Akibat: validasi kembali ke konstanta — baris bernama baru
**tidak bisa di-PATCH** (400) dan filter bernama baru 400; `perKondisi` hanya empat kondisi lama; enam set Master Data 404 (data diam);
kendaraan kembali teks bebas. CHECK nilai tetap **tidak dipasang ulang**. Frontend wajib ikut di-rollback; deploy bersamaan sesudah
`--migrate` (Izinkan migrasi 105 + 106).

### 4. Migrasi `106_sumda_master_data_tahap2.sql`

1. **Lima ALTER yang ditinjau** (masuk `REVIEWED_STATEMENTS`, bentuk persis; `ALTER COLUMN` ada di `FORBIDDEN`, `safety.js:191`):
   `DROP CONSTRAINT <nama T1>, ALTER COLUMN <kolom> TYPE VARCHAR(60), ADD CONSTRAINT <nama sama> CHECK (length(btrim(<kolom>)) BETWEEN 2 AND 60)`
   untuk diklat.jenis, kompetensi.kategori, aset.kategori + aset.kondisi (satu pernyataan), aset_pemeliharaan.kondisi, pengadaan.jenis.
   Memperlebar varchar tanpa rewrite tabel/indeks; semua nilai yang ada sudah memenuhi batas bentuk.
2. **INSERT lima daftar label** (K6): nilai konstanta sekarang, urutan `VALUES` = `seq`; kode = prefiks + 12 hex `md5(lower(nama))`
   (= `kodeOpsi`). Prefiks baru **JD, KK, KA, KN, JP, JK** (tidak bentrok JB, BG, PP, AG, DP, DB, DK). `ON CONFLICT DO NOTHING`.
3. **INSERT Jenis Kendaraan**: `DISTINCT ON (lower(n))` dari kendaraan `status <> 'Dihapus'`, aturan seed 105 (rapat lalu `btrim`,
   2..60, ber-huruf/angka, tanpa kendali/format). Data sudah HURUF BESAR (T3).
4. Tanpa `UPDATE`/`DELETE`, tanpa tabel atau permission baru.

Penjaga: baris `MANIFEST` sesudah 105 (`src/migrations/index.js:176`); `R5H57_SQL`/`R5H57_STATEMENTS` + entri `REVIEWED_STATEMENTS`
(`safety.js`); test `R5H57 106` di `test/migrations.test.js` (ALTER persis berurutan, sisanya hanya INSERT ke `sdl_opsi_dropdown`,
set_key = entri `OPSI_DROPDOWN` ber-`pakai`, isi daftar = konstanta lama berurutan, prefiks unik, batas 60 = `nameMax`, kasus negatif:
DROP saja, `TYPE TEXT`, UPDATE, DELETE, lebar 61). Test 105 tidak berubah (T9).

**Kueri baca-saja untuk pemilik sebelum deploy:**

```sql
SELECT conrelid::regclass, conname, pg_get_constraintdef(oid) FROM pg_constraint
 WHERE contype='c' AND conrelid IN ('sdl_sumda_diklat'::regclass,'sdl_sumda_kompetensi'::regclass,'sdl_sumda_aset'::regclass,
       'sdl_sumda_aset_pemeliharaan'::regclass,'sdl_sumda_pengadaan'::regclass) ORDER BY 1,2;
SELECT jenis, count(*) FROM sdl_sumda_kendaraan WHERE status<>'Dihapus' GROUP BY 1 ORDER BY 1;
```

### 5. Otorisasi

- **Bukan engine A maupun B.**
- **Kelola daftar:** `requireRoleEditor` (`app.js:115`): Superadmin + `identity.roles.manage` + `NOT must_change_password` (di SQL) +
  CSRF/Origin. Tidak ada permission baru (K4).
- **Baca/pakai daftar:** guard `operational` + `need()` = `PERMIT_SQL` Sumda (`umum.js:38-47`, pola R5H11), Superadmin dikecualikan
  di SQL. `/diklat/opsi`, `/kompetensi/opsi`: `personel.read`; `/aset/opsi`: `inventaris.read`; `/kendaraan/opsi`: `kendaraan.read`;
  pengadaan: read ∨ manage; impor kendaraan tetap Rv∧Mv sebelum body.
- **Penyaringan di SQL:** isi daftar global per set (`set_key=$n`); cek dipakai berupa `EXISTS` di SQL. Data Sumda sengaja tidak
  disaring per baris (R5H27 K2), jadi tidak ada predikat visibilitas yang dilangkahi ganti nama. Ganti nama berantai hanya menyentuh
  **tabel dan kolom konstanta** milik Subbagsumda, `WHERE lower(kolom)=lower($2)`.
- **Kebocoran:** Superadmin hanya menerima `{code, name, diperbarui}` atau 409; audit `master_data.update` metadata `{set, code, jumlah}`.
- **Urutan kunci (K17):** selalu pilihan → baris modul. Modul mencari pilihan `FOR SHARE` sebelum mengunci barisnya; ganti nama
  mengunci pilihan `FOR UPDATE` lalu meng-UPDATE; DELETE mengunci dulu; impor kendaraan mengunci set `FOR SHARE ORDER BY code`.

### 6. Berkas dibuat/diubah

**Express**
- `unitwork/opsi-dropdown.js`: enam entri `{set, unit:'subbagsumda', nameMax:60, bacaUnit:false, berantai:true, urut, pakai:[{tabel,
  kolom, hidup, versi}]}` (Kondisi Aset dua target; Jenis Kendaraan `huruf:'besar'`, `urut:'nama'`); konstanta `HIDUP`, daftar putih
  tabel, pemeriksaan identifier saat modul dimuat; `opsiDropdownInUse` mendukung `pakai`; `gantiNamaSql()` baru.
- `unitwork/master-data.js`: `SETS` membawa `berantai/pakai/huruf`; huruf besar di `readBody`; PATCH `SELECT … FOR UPDATE` → ganti nama →
  bila berbeda: `SET LOCAL lock_timeout='5s'`, `statement_timeout='15s'`, hitung (batas `MAKS_BERANTAI=10000`), UPDATE per target,
  `diperbarui`; DELETE mengunci dulu; audit + `jumlah`.
- `subbagsumda/pilihan-master.js` (baru): `SET_TAHAP2`, `cariPilihan` (FOR SHARE), `pastikanPilihan(kanon, nilai, lama)`,
  `daftarPilihan`, `filterPilihan`, `kodeBebas` (dipindah dari `personel-impor.js`), `ISI_AWAL_*` (konstanta lama, untuk test).
- `personel-impor.js` (impor `kodeBebas`, perilaku sama); `diklat.js`, `kompetensi.js` (`GET /opsi` sebelum `/:id`, lookup dalam
  transaksi, filter, konstanta dihapus); `aset.js` (`GET /opsi`, `perKondisiAsetSql`, kategori/kondisi + kondisi pemeliharaan, filter);
  `laporan.js` (`perKondisi` dari `aset.js`); `ekspor.js` (filter `{opsi}`; validator `laporan.js:224-234`); `pengadaan.js`
  (`capabilities.opsi.jenis` dari DB bila read∨manage, formulir, `filterDaftar`); `kendaraan.js`/`kendaraan-nilai.js` (lookup POST/PATCH,
  `/opsi` dari daftar + `jenisLama`); `kendaraan-impor.js` (kunci set, kanonik, `masterBaru` ≤ 100, `bermakna`, `kodeBebas('JK')`,
  Petunjuk).
- Migrasi: `106_*.sql`, `index.js`, `safety.js`, `test/migrations.test.js`. Test baru `test/sumda-pilihan-tahap2.test.js` (identifier
  daftar putih, SQL hanya `$1`/`$2`, `nameMax` = lebar 106, prefiks unik, huruf besar, `MAKS_BERANTAI`).
- Verify: `verify/r5h57-sumda-master-data-tahap2.js` (baru); `verify/sumda-master-uji.js` (`siapkanPilihan`, `hapusPilihan` untuk set
  ber-`pakai`); `verify/r5h46-sumda-kendaraan.js` (siapkan `SEDAN`, bersihkan jenis tambahan).
- Keamanan: `security/scenarios/r5h57.js` (baru) + `security/index.js` (x35); `security/scenarios/r5h46.js` (siapkan `SEDAN`).

**Frontend** (ikuti `docs/DESIGN-BRIEF.md`, tanpa komponen/pustaka baru): `MasterDataR5G12.tsx` (enam set, blurb "mengganti nama ikut
mengubah data", konfirmasi + toast "n data ikut diperbarui"); `SumdaDiklatR5H29.tsx`; `SumdaAsetR5H31.tsx`; `SumdaRuangR5H35.tsx` (satu
panggilan `/aset/opsi`); `SumdaPengadaanR5H36.tsx`; `SumdaKendaraanR5H46.tsx` (datalist → `<select>` + "(data lama)", pesan bila daftar
kosong); `SumdaKendaraanImporR5H46.tsx` (`masterBaru.jenis`, galat/peringatan baru).

**Dokumen:** dokumen ini; `API-CONTRACT.md` § R5H57; `DEVIATIONS.md` C38 (sebelum kode); `docs/R2D5-SECURITY-TESTS.md` (x35, 56/56);
`MIGRATION-PLAN.md`. Angka CLAUDE.md = tugas pemilik.

### 7. Pengujian

**Verify `verify/r5h57-sumda-master-data-tahap2.js`** (data uji `R5H57UJI`):
- **A** isi awal dan skema (enam set, urutan, kode = md5, nama/definisi CHECK, lebar 60);
- **B** Superadmin di Master Data (tambah/ganti/hapus, 61 karakter, K11, beda huruf 409, `sedan dinas` → `SEDAN DINAS`);
- **C** ganti nama berantai per tabel, termasuk diklat Selesai/terarsip, aset Dihapus + pemeliharaan, pengadaan Dibatalkan: versi +1,
  `updated_by/updated_at` dan kolom lain tetap (sidik baris), teks sama di kolom lain tidak berubah, varian huruf ikut kanonik,
  `diperbarui` = jumlah, audit `{set,code,jumlah}`, set R5H56 tetap tidak berantai, 10.001 baris → 409 tanpa perubahan;
- **D** formulir lima modul (di luar daftar 400, huruf kecil → kanonik, kosong 400, nilai lama dipertahankan 200, formulir terbuka
  sebelum ganti nama → 409 `version_conflict`);
- **E** hapus (dipakai 409; hanya terarsip/Dihapus 200; pengadaan Dibatalkan 409);
- **F** filter, ekspor, laporan, `/aset/opsi`, `capabilities` tanpa hak → `[]`, `/kendaraan/opsi`;
- **G** impor DATA R4 (`masterBaru`, impor ulang kosong, 101 jenis baru, `--`, ganti nama lalu impor nama lama → kode turunan);
- **H** balapan (ganti nama ‖ 20 POST nama lama → tanpa sisa nama lama; hapus ‖ simpan → tanpa yatim);
- **I** pembersihan.

**Regresi:** verify R5H29, R5H31, R5H32, R5H36, R5H50, R5H51, R5H46 (disesuaikan, T12), R5H56, `npm run verify`, `npm test`; Ruang Kerja
lewat uji browser (T19).

**x35** (`security/scenarios/r5h57.js`): guard enam set (anon 401; operator, kasubbag, kabag, unit lain 403; Superadmin tanpa
CSRF/Origin, must_change_password, role nonaktif, tanpa `identity.roles.manage` 403); operator tidak bisa menambah lewat jalur mana pun
(`/personel/opsi/*`, formulir, `/opsi-dropdown/` tanpa enam kunci, impor R saja 403 sebelum body); rute opsi per modul butuh hak baca
modulnya, Superadmin 403; ganti nama berantai terisolasi (kolom/tabel lain, registry `kondisi-barang`, data Urmin tidak berubah; respons
dan audit hanya `{set,code,jumlah}`; nama bermuatan SQL tersimpan harfiah; kode `X';--` → 404); `__proto__`/`constructor`/`hasOwnProperty`
→ 404; balapan ganti nama ‖ simpan. Target **56/56**.

**Uji mutasi** (harus merah): `lower()` dibuang dari `gantiNamaSql`; `versi:true` dihapus; predikat hidup diganti `TRUE`; `bacaUnit:false`
dibuang; `huruf:'besar'` dibuang; `need()` di `/aset/opsi` dibuang; `MAKS_BERANTAI` dibuang; lookup dilewati di satu modul; audit memuat
nama; `FOR SHARE` di `cariPilihan` dibuang.

**Golden:** tidak berubah (T18); `harness compare` tetap di `/verifikasi`.

### 8. Jawaban R1–R7

- **R1** Entri `pakai: [{tabel, kolom, hidup, versi}]`, boleh beberapa target per set. Semua identifier konstanta modul (diuji
  `^[a-z_]+$` + daftar putih); nilai request hanya lewat `$1`/`$2`. Cek dipakai: `EXISTS(pilihan $1 AND (EXISTS(target1 hidup AND
  lower(kolom)=lower(nama)) OR …))`. Ganti nama: `UPDATE <tabel> SET <kolom>=$1[, version=version+1] WHERE lower(<kolom>)=lower($2) AND
  <kolom><>$1`, satu pernyataan per target, urutan tetap. Cabang `kolom` (personel) dan registry tidak berubah.
- **R2** Hidup: diklat/kompetensi `deleted_at IS NULL`; aset/kendaraan `status<>'Dihapus'`; pemeliharaan = asetnya belum Dihapus;
  pengadaan = **semua paket** (T17). Ganti nama menyentuh **semua** baris (K10).
- **R3** Tiga rute `opsi` baru ber-hak baca modul + isi `/kendaraan/opsi` dan `capabilities` pengadaan dari DB (K12).
- **R4** Semua kolom 60 (pengadaan 6 → 60, kondisi di dua tabel), `nameMax` 60 (K8).
- **R5** Baris yang diganti naik versi (formulir terbuka 409 lalu muat ulang); `updated_by/updated_at` tetap; tanpa riwayat modul; satu
  audit `master_data.update {set,code,jumlah}`; batas 10.000 baris; `lock_timeout` 5 detik.
- **R6** Daftar Jenis Kendaraan HURUF BESAR, karena formulir dan impor sudah begitu (T3, K9).
- **R7** Kartu Ruang Kerja dari satu panggilan `/aset/opsi`, maks 8 batang + "Lainnya (n kondisi)", nilai di luar daftar ikut terhitung (K16).

### 9. Keputusan untuk pemilik

| Kode | Usulan | Alternatif |
|---|---|---|
| K5 | Konfirmasi: 409 `code_in_use`, predikat R2 (pengadaan: semua paket) | Pengadaan hanya paket aktif |
| K6 | Konfirmasi dengan koreksi: Jenis Kendaraan dari kendaraan **belum Dihapus**, HURUF BESAR; nilai tanpa huruf/angka tidak di-seed | Ikut kendaraan Dihapus |
| K7 | Konfirmasi sesuai § B | — |
| **K8** | Lima kolom diperlebar ke 60 + CHECK bentuk 2..60; `nameMax` 60 | Lebar tetap, `nameMax` = lebar (pengadaan tetap harus dilebarkan) |
| **K9** | Jenis Kendaraan selalu HURUF BESAR, juga di Master Data | Berhenti menulis huruf besar |
| **K10** | Ganti nama mengubah **semua** baris (termasuk terarsip/Dihapus dan riwayat pemeliharaan): versi +1, `updated_by` tetap, tanpa riwayat modul, audit `{set,code,jumlah}`, batas 10.000 | Hanya baris hidup; tanpa naik versi; riwayat pemeliharaan tidak disentuh |
| **K11** | Predikat dipakai sesuai R2 | — |
| **K12** | Tiga rute `opsi` baru + `/kendaraan/opsi` dan `capabilities` pengadaan dari DB | Daftar di `capabilities` hanya bila `canRead` |
| **K13** | Impor: pilihan baru ke-101 dst. → **galat** untuk kendaraan baru, **peringatan** untuk kendaraan lama | Semua peringatan |
| **K14** | Tanpa fitur urutkan (T11): urutan tambah; Jenis Kendaraan urut abjad | Rute urutan baru |
| **K15** | Database baru: Jenis Kendaraan kosong sampai diisi Superadmin/impor; formulir memberi pesan | Isi awal tebakan (SEDAN, JEEP…) |
| **K16** | Kartu kondisi Ruang Kerja dari daftar, maks 8 + "Lainnya" | Semua kondisi tanpa batas |
| **K17** | Urutan kunci pilihan → baris; hapus pilihan mengunci dulu untuk **semua** set (menutup Catatan balapan R5H56) | Hanya enam set baru |

### 10. Risiko

1. Penjaga DB enam enumerasi hilang; keanggotaan hanya dijaga aplikasi (mitigasi: CHECK bentuk, verify D, uji mutasi).
2. Ganti nama menulis ulang sejarah (riwayat pemeliharaan, data terarsip, paket Selesai); audit modul lama tetap nama lama (T14).
3. Kunci hingga 10.000 baris selama ganti nama; formulir terbuka 409; bisa 503 bila ada transaksi panjang (impor).
4. Menggabungkan dua pilihan tidak didukung (ganti nama ke nama yang ada → 409).
5. Jenis Kendaraan kosong di database baru; isi awal produksi bisa membawa nilai sampah yang terkunci selama dipakai (kueri § 4).
6. Deadlock bila modul tidak mengikuti urutan kunci K17 (verify H; 40P01 → 503).
7. Frontend lama di atas backend baru setelah ganti nama → 400; deploy bersamaan.
8. Rollback image: baris berpilihan baru tidak bisa di-PATCH, laporan per kondisi tidak lengkap (§ 3).
9. Jumlah baris di respons = hitungan agregat per label bagi Superadmin (diterima).
10. Dev: 106 di atas data uji mengisi Jenis Kendaraan dari data dev.

### 11. Urutan langkah (satu commit per langkah; `node --check` + `npm test` tiap langkah backend)

1. `docs` /rencana + DEVIATIONS C38 → **berhenti untuk persetujuan**.
2. Migrasi 106 + `safety.js` + `MANIFEST` + test.
3. `pilihan-master.js` (`kodeBebas` dipindah) + `opsiDropdownInUse` mendukung `pakai` + test, tanpa perubahan set lama.
4. Master Data enam set, huruf besar, ganti nama berantai, kunci hapus.
5. Diklat + Kompetensi. 6. Inventaris (+ laporan, ekspor). 7. Pengadaan. 8. Kendaraan (+ impor).
9. Verify R5H57 + penyesuaian R5H46/`sumda-master-uji`. 10. x35 + setup x25 → 56/56.
11. Frontend → `npm run build` → persetujuan UI pemilik di browser.
12. Dokumen kontrak/R2D5/MIGRATION-PLAN/status → `/verifikasi` + `/review`.

## Menyimpang dari rencana (implementasi 2026-12-18)

1. **Seed Jenis Kendaraan memakai `upper()`** di migrasi 106 (rencana § 4 hanya merapatkan spasi). Alasannya K9: daftar selalu HURUF
   BESAR, jadi "sedan" dan "SEDAN" di data lama harus menjadi satu pilihan `SEDAN`. Diuji di dev (BEGIN/ROLLBACK): `sedan`, ` Sedan  `
   → `SEDAN`; `JEEP  HDTP`, `Jeep hdtp` → `JEEP HDTP`; `--` tidak di-seed.
2. **Riwayat pemeliharaan aset:** kondisi boleh dari daftar **atau** sama persis dengan kondisi aset sekarang (pola nilai lama
   formulir), supaya aset berkondisi di luar daftar tetap bisa dicatat pemeliharaannya tanpa mengubah kondisi.
3. **Formulir baru tanpa nilai bawaan.** Dulu Jenis Diklat = Pelatihan, Kategori Aset = Komputer, Kondisi = Baik, Jenis Paket = Barang
   terisi otomatis; sekarang pengguna memilih ("Pilih …"), karena Superadmin bisa mengganti nama/menghapus nilai bawaan itu.
   Kategori Kompetensi dari peserta diklat tetap menebak Sertifikasi profesi/Kursus seperti dulu.
4. **Filter Jenis di daftar Kendaraan** tetap pencocokan teks (tidak divalidasi ke daftar), karena data lama di luar daftar
   (`jenisLama`) juga harus bisa disaring; opsi filter = daftar + `jenisLama`.
5. **Dev:** tabel kendaraan di dev kosong, jadi daftar Jenis Kendaraan dev kosong setelah 106 (K15). Verify R5H46/R5H57 menyiapkan
   `SEDAN` sendiri dan menghapus pilihan tambahan di akhir bila tidak dipakai.
6. Nama fungsi `perKondisiAset(c)` (rencana: `perKondisiAsetSql`) karena mengembalikan hasil, bukan potongan SQL.

## Perbaikan `/review` (2026-12-18, disetujui pemilik)

| Kode | Perbaikan |
|---|---|
| D1 | Impor Kendaraan mengunci daftar Jenis `FOR SHARE` **paling awal** (sebelum kendaraan/personel), searah K17; verify H: impor simpan ‖ ganti nama → keduanya 200, tanpa yatim |
| D2 | Sesudah INSERT jenis baru, impor membaca balik daftar `FOR SHARE`; nama yang hilang → 409 `master_bentrok`; nama kanonik dipakai |
| D3 | `master_bentrok` + catatan `harap` dicatat di kontrak § R5H57 |
| D4 | Batas total daftar untuk impor **500** jenis (`MAKS_DAFTAR_IMPOR`) → galat/peringatan `daftar_penuh`; semua pembaca daftar `LIMIT 1000` |
| D5 | `lock_timeout`/`statement_timeout` ganti nama berantai dipasang sebelum kunci pertama |
| — | Filter daftar berbentuk larik (kunci berulang `?jenis=a&jenis=b`) → 400 (sebelumnya diterima sebagai teks); x35 + must_change_password di rute opsi |

Catatan review yang diterima sesuai keputusan K3/K10 (tidak diubah): Superadmin bisa melihat jumlah baris per nilai lewat
`diperbarui` dan mengubah massal kolom label lewat ganti nama (dicatat di `SUPERADMIN-ACCESS-POLICY.md`); riwayat pemeliharaan aset
ikut berganti label; dua ganti nama serentak Kategori dan Kondisi Aset bisa 503 lalu diulang.
