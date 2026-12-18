# R5H57 — Subbagsumda: daftar pilihan tahap 2 dikelola Superadmin (Diklat, Kompetensi, Inventaris, Pengadaan, Kendaraan)

Status: **`/fitur` selesai (2026-12-18)** di branch `feat/r5h57-sumda-master-data-tahap2`, **ditumpuk di atas R5H56**
(`feat/r5h56-sumda-master-data-superadmin` 11074b9, belum di-merge). R5H57 memakai fondasi R5H56: `nameMax` per set, `bacaUnit: false`,
penolakan karakter tak terlihat (K11), dan audit `master_data.*` (K12). K1–K4 diputuskan pemilik 2026-12-18. **Belum ada kode.**
Berikutnya: `/rencana`, yang juga harus menjawab R1–R7. PR R5H57 baru bisa dibuka **sesudah** PR R5H56 di-merge.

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
