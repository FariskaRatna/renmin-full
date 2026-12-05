# Catatan sesi 2026-12-04 s.d. 2026-12-05: R5H34 Animo SIP + Prediksi & Rekap UKP

Sesi ini (dimulai 2026-12-04, sebelum paparan pemilik pukul 14:00) menuntaskan **R5H34** untuk Subbagsumda. Alurnya penuh:
`/implementasi` → `/verifikasi` → persetujuan UI → `/review` → perbaikan review. Semua pekerjaan **khusus Express**
dengan migrasi **077**. Rancangan, keputusan K1–K45, dan rincian hasilnya ada di `docs/R5H34-SUMDA-ANIMO-SIP-UKP.md`.

## Posisi sekarang

| Hal | Keadaan |
|---|---|
| Repo (`sdl-express`) | `main` = `origin/main` = `origin/staging` = `5d91510` (merge PR #12, R5H36; migrasi terakhir **076**) |
| Branch kerja | `feat/r5h34-sumda-animo-ukp` dari `main` (tag `pre-r5h34`), **14 commit, belum di-push** (`git push` diblokir hook; pemilik yang push dan buka PR) |
| Belum di-commit | Catatan ini |
| Server produksi | **Tidak disentuh** sesi ini |
| Syarat deploy R5H34 | Workflow deploy dengan ☑ **Izinkan migrasi database** (077: 2 tabel + 1 indeks unik, tanpa permission baru). Rebuild `api-express` dan `frontend`. Image baru menolak start sebelum 077 diterapkan; image lama tetap start di atas skema 077 (rollback aman) |
| Database laptop | Migrasi sampai **077**. Tabel `sdl_sumda_animo` berisi **580 baris** dari berkas dummy `panduan/DATABASE KGB, SL, UKP - DUMMY.xlsx`, diimpor lewat UI untuk uji. DSP kosong. Data [UJI] dan data latihan utuh |
| Uji yang sudah jalan | `npm test` 29/29; `tsc` + `vite build`; verify R5H34 **104 OK**; regresi R5H27 105, R5H28 65, R5H29 74, R5H30 117, R5H31 104, R5H32 143, R5H33 91, R5H36 90 (0 gagal); suite keamanan Express **36/36** (x14 baru); pembanding Excel K37 lulus; uji browser Edge 1440/390 |
| Uji yang BELUM jalan | Harness golden: tidak perlu direkam ulang (tidak ada permission baru), tapi juga belum dijalankan karena butuh `seed-docs`. `npm run verify` gagal karena paritas kripto/gojson/email masih memanggil Go yang sudah pensiun (masalah lama, tidak terkait R5H34) |
| Menunggu pemilik | Push + PR (draf sudah diberikan); jadwal deploy; konfirmasi pengguna untuk rumus ± rekap UKP (**K17**, termasuk pertanyaan "apakah IPTU yang naik ke AKP juga mengurangi baris IPTU?"); persetujuan usulan CLAUDE.md di bawah; rilis pemisahan NRP/NIP |

## 1. Implementasi backend (2026-12-04)

- **Aturan murni:**
  - `ukp-aturan.js`: 13 aturan UKP dan pembulatan TMT Jan–Feb / Mar–Agu / Sep–Des.
  - `animo-aturan.js`: BRIGPOL, BRIPKA, AIPDA/AIPTU; kolom rekap pertama kumulatif.
  - Dicocokkan dengan cache rumus Excel lewat `verify/r5h34-pembanding-excel.js`:
    - DATA UKP 486/486 baris sama;
    - rekap UKP 20/20 sel sama;
    - animo BRIGPOL 63/62/92/127/66/29/59/3, BRIPKA 67/2, AIPDA 6, AIPTU 4.
- **API:**
  - `/subbagsumda/animo`: daftar, rekap 8 tahun, impor Excel dua langkah.
  - Impor Animo bersifat **ganti utuh** (K7). Baris yang hilang dari berkas dihapus; NRP yang barisnya galat menjadi **tertahan** (K29).
  - `/subbagsumda/ukp`: prediksi MDP/MDDP/TMT berikutnya, rekap 4 tahun, PUT DSP berversi.
  - Aditif: capabilities, dashboard, dan 4 modul ekspor CSV di Laporan.
- **Keputusan pemilik:**
  - K17 "pakai usulan dulu".
  - K25–K44 disetujui.
  - **K45 (baru): riwayat dikum ≤ 16 kolom**, karena berkas asli punya dua baris dengan 9 jenjang.
- **Menyimpang dari rencana** (dicatat di dokumen rilis dan DEVIATIONS C16):
  - nomor migrasi 077, karena 076 sudah dipakai R5H36;
  - BRIPKA D3/S1/S2 n = 0;
  - header ekspor boleh berupa fungsi;
  - ukuran halaman 5 juga diterima.

## 2. Verifikasi (2026-12-05)

- Docker sengaja tidak disentuh sampai paparan Pengadaan pemilik selesai. Setelah itu: rebuild `api-express`, `--migrate` 077, verify, regresi, dan suite keamanan. Semuanya lulus (angka di tabel di atas).
- `npm run verify` gagal karena memanggil Go. Perlu rilis kecil tersendiri: hapus atau ganti paritas berbasis Go.

## 3. UI (arah A "register persis Excel")

- **Halaman Prediksi & Rekap UKP** dibangun lebih dulu, lalu di-screenshot di 1440/390 dan dikritisi sendiri. Yang diperbaiki:
  - dialog DSP terpotong karena `min-width:650px` `.data-table`;
  - label transisi tidak seimbang;
  - baris rekap tidak sejajar.
- **Pemilik menyetujui** tampilannya 2026-12-05.
- **Halaman Animo SIP** (menu ADMINISTRASI SDM):
  - Daftar bintara: cari, 4 saringan, tahun animo, kecocokan master.
  - Rekap animo: baris TOTAL.
  - Impor Excel tiga langkah dengan daftar **"akan dihapus"**, centang persetujuan, dan tombol hapus merah (K41).
- **Laporan:** 4 tombol unduh CSV. **Dashboard SDM:** kartu "UKP perwira tahun depan" dan "Animo SIP tahun depan".
- **Uji browser:**
  - impor 580 baris lewat UI menghasilkan rekap yang sama dengan Excel;
  - 2 baris `UJI-ANIMO-*` yang disisipkan langsung ke DB muncul di daftar hapus, lalu benar-benar terhapus setelah dicentang.
- Catatan rekap BRIPKA D3/S1/S2 diganti dari "langsung" menjadi "+ 0 tahun", supaya sama dengan perhitungannya.

## 4. Review dan perbaikan (2026-12-05)

`migration-guard` dan `security-reviewer`: **tidak ada temuan wajib**. Keempat saran dikerjakan (`bdc5caf`, `2d18d01`):

- **D1:** pratinjau impor Animo **dan** Master Personel (R5H33) kini juga menuntut `personel.read`, karena pratinjau memperlihatkan data tersimpan. `canImport` dan `canImportAnimo` = R∧C∧U. Role produksi selalu memuat R, jadi tidak ada akun yang kehilangan akses. Diuji di x14.
- **D2:** `harap` impor Animo mendapat segmen keenam `jejak` (SHA-256 `id:version` baris yang hilang dan berubah). Simpan sekarang menolak (409) kalau baris yang akan dihapus berbeda dari pratinjau, walaupun jumlahnya sama.
- **D3:** kontrak diluruskan: kunci asing di tingkat atas body PUT DSP → `invalid_body`.
- **D4:** R2D5 kini mencatat 36/36.

Catatan review yang belum dikerjakan:
- dashboard menghitung prediksi dan rekap setiap kali dimuat, tanpa `statement_timeout`;
- ekspor dengan hook `ambil` memuat semua baris dulu, baru mengecek batas;
- pembaca Animo berhenti di sel riwayat kosong pertama, dan tidak membaca judul di kanan blok DIKUM.

Ketiganya aman untuk ukuran data sekarang.

## 5. Keputusan baru: NRP dan NIP dipisah (rilis tersendiri)

Pemilik (2026-12-05): NRP (Polri) dan NIP (PNS) dipisah menjadi **dua kolom**. Keputusannya:

- **Rilis tersendiri sesudah R5H34**, bukan di branch R5H34. Kemungkinan bernama R5H37 dengan migrasi **078**, sehingga R5H15 bergeser ke **079**.
- **Pilih salah satu:** formulir menyediakan pilihan NRP atau NIP. Polri mengisi NRP, PNS mengisi NIP. Tabel dan CSV menampilkan dua kolom.
- **Data lama:** baris PNS dipindah ke NIP, yang lain tetap di NRP.
- **Cakupan:**
  - Master Personel (R5H27);
  - impor DATA KGB DAN SL (R5H33);
  - 10 ekspor berjudul "NRP/NIP";
  - pencarian;
  - JOIN NRP lintas modul, termasuk kecocokan Animo.

Halaman UKP dan Animo tidak terdampak karena isinya hanya Polri.

## Langkah berikutnya

1. **Pemilik:** push `feat/r5h34-sumda-animo-ukp` dan buka PR ke `main` (draf judul dan deskripsi sudah diberikan di sesi). Saat deploy, centang ☑ Izinkan migrasi (077).
2. **Pemilik:** paparkan K17 ke pengguna dan konfirmasi rumus ± rekap UKP.
3. `/fitur` untuk rilis **NRP/NIP dipisah** (migrasi 078).
4. Rilis kecil: `npm run verify` tanpa Go.
5. Harness golden kalau pemilik mengizinkan `seed-docs`. Untuk R5H34 tidak perlu rekam ulang.
6. Setelah stabil: satukan komponen impor R5H33 dan R5H34 (K41 menundanya).
