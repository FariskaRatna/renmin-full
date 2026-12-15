# Catatan sesi 2026-12-12 s.d. 2026-12-13: R5H52 Absen tahap 1

Sesi ini menuntaskan **R5H52** untuk Subbagsumda: menu **Absen** berisi nominatif personel per bagian dan Gabungan, formasi
jabatan/DSP yang diinput di sistem, dan impor Excel bulanan. Alurnya penuh: `/fitur` → `/rencana` → `/implementasi` →
`/verifikasi` → `/review` → perbaikan review. Khusus Express, migrasi **102**, skenario keamanan **x31**, deviasi **C33**.
Keputusan (K1–K13, R1–R23), penyimpangan (I1–I6), dan hasilnya ada di `docs/R5H52-SUMDA-ABSEN.md`.

## Posisi sekarang

| Hal | Keadaan |
|---|---|
| Repo (`sdl-express`) | `origin/main` = `4f30a48` (merge PR #25, R5H51; migrasi terakhir **101**). `main` lokal tertinggal di `1cd6398`, jadi bandingkan dengan `origin/main` |
| Branch kerja | `feat/r5h52-sumda-absen` dari `4f30a48`: **13 commit + catatan ini, belum di-push** (`git push` diblokir hook; pemilik yang push dan buka PR). Draf judul dan deskripsi PR diberikan di sesi |
| Server produksi | **Tidak disentuh** sesi ini |
| Syarat deploy R5H52 | ☑ **Izinkan migrasi database** (102, aditif: 2 kolom Master ber-DEFAULT `''`, 2 tabel formasi, permission `subbagsumda.absen.read/.manage` + grant). Rebuild `api-express` **dan** `frontend`. Rollback: image Express **dan** frontend dikembalikan bersama (frontend baru mengirim dua kunci Master baru → image lama 400); skema 102 dibiarkan, tanpa migrasi balik |
| Database laptop | Migrasi sampai **102** (181 tabel `sdl_`). Data [UJI] utuh. **Formasi demo** dari berkas DESEMBER dummy (49 bagian, 1.918 jabatan) dibiarkan untuk ditinjau pemilik; isian Master [UJI] sudah dikembalikan, sesi demo dihapus |
| Uji yang sudah jalan | `npm test` **219/219** · build frontend · verify r5h52 **118/118** · regresi verify r5h32, r5h33, r5h34, r5h37, r5h39, r5h40, r5h42, r5h48, r5h50 lulus (r5h27 104/105: 7 baris gladi lama di DB dev, bukan R5H52) · `npm run verify` lulus (paritas email 16/16) · suite keamanan **52/52** (x31) · uji mutasi 8/8 + uji W1/W2 merah bila perbaikan dicabut · browser Edge 1440/390 |
| Uji yang BELUM jalan | Harness golden: `seed-docs` mengosongkan 37 tabel dev yang dipakai bersama. `admin/127–128` **pasti berubah** (+2 permission) dan direkam ulang oleh pemilik. Suite keamanan dijalankan sebelum helper uji dipindah ke `test/zip-mentah.js` (perubahan berkas uji saja; `npm test` diulang dan lulus) |
| Menunggu pemilik | Push + PR · deploy dengan Izinkan migrasi · golden `admin/127–128` · angka di CLAUDE.md (usulan di bawah) |

## 1. Rancangan (`/fitur`, `/rencana`)

- Sumber: `panduan/12. DESEMBER 2026 - DUMMY.xlsx` (47 sheet per bagian) dan `panduan/12. AUTO UPDATE ABSEN DESEMBER 2026 - DUMMY.xlsx`
  (sheet Gabungan). Patokan: **4.394 slot = 2.973 terisi + 1.421 lowong**. `panduan/` tidak pernah di-commit.
- **K1** Slot terisi otomatis dari Master (nama bagian + jabatan, Aktif saja); slot tanpa nama = lowong. Penempatan dihitung di SQL saat
  dibaca (K13), jadi tidak ada status yang basi.
- **K2** Impor membangun formasi/DSP dan hanya mengisi `status_penugasan` + `jabatan_lama` Master; kolom lain yang beda dilaporkan
  sebagai `selisih`. Sel kosong tidak menghapus (R7).
- **K3** Dua kolom Master baru (Status penugasan, mis. "NKRI 12", dan Jabatan lama), teks bebas.
- **K4** Permission baru `absen.read` / `absen.manage`; Kabagrenmin baca saja. Simpan impor juga butuh `personel.update` (R5).
- Tahap 2 = 5 rekap + snapshot bulanan; tahap 3 = Keluar-Masuk + Luar Struktur.

## 2. Implementasi dan tampilan

- Backend `absen.js`, `absen-tempat.js`, `absen-urai.js`, `absen-impor.js` (13 rute + impor pratinjau/simpan dengan sidik, harap,
  dan advisory lock), `bacaXlsxBanyak` di pembaca XLSX bersama, batas impor 10 MB (berkas Gabungan 7,9 MB).
- Pemilik memilih **tampilan B**: satu tabel, bagian dipilih lewat saringan. Tab: Per bagian, Gabungan, Formasi (DSP), Impor Excel
  (dua terakhir hanya untuk pengelola). Unduh Excel per bagian (+ kolom ke-12 `KEADAAN`, sel tanpa rumus).
- Penyimpangan: **I1** urutan bagian 1, 2, 3 (= `URUTAN BAGIAN` Excel), **disetujui pemilik**; **I2** impor menolak field multipart
  asing (temuan x31).
- Uji browser: impor DESEMBER dummy → simpan → per bagian/Gabungan cocok, ubah DSP + geser urutan, unduh 51 sheet, Kabag hanya 2 tab.

## 3. `/review` dan perbaikan (disetujui pemilik 2026-12-13)

Reviewer migrasi tidak menemukan pelanggaran. Reviewer keamanan menemukan dua **Wajib**, dan keduanya dibuktikan ulang:

| # | Masalah | Perbaikan |
|---|---|---|
| W1 | Pembaca XLSX bersama mencocokkan relasi per sheet secara kuadratik: zip 5 KB berisi 20.000 sheet membekukan event loop **22 dtk**. Ikut berdampak ke impor ABK (R5H48) dan Belanja Rutin (R5H50) | Relasi dipetakan sekali; workbook > 255 sheet → 413 `terlalu_banyak` (2 ms) |
| W2 | Sel raksasa dibersihkan dulu, baru dicek panjangnya (≈ 37 dtk per permintaan) | Sel > 4× batas kolom langsung `teks_terlalu_panjang` (60 ms) |
| D1 | Formasi lewat layar tanpa batas (≈ 2 juta slot) | 200 bagian / 5.000 jabatan / 20.000 slot DSP → 409 `batas_formasi` |
| D2 | Pratinjau membuka data Master personel non-Aktif dan bisa dipakai menebak NRP | Non-Aktif = `nomor_tidak_dikenal`, tanpa selisih |
| D3–D5 | Pratinjau tanpa batas waktu; catatan rollback frontend; tanggal SQL di dokumen | snapshot READ ONLY 5 s; dokumen dibetulkan |

Commit `5a08be0` (kode + uji) dan `1556315` (dokumen; C33 I3–I6, R2D5).

Pelajaran teknis:
- Image harness memuat verify script saat build, jadi setelah mengubah verify, bangun ulang `harness` dulu.
- Stage `verify` di Dockerfile Express tidak memuat `security/`, sehingga uji unit tidak boleh meng-import dari sana.

## Langkah berikutnya

1. **Pemilik:** push `feat/r5h52-sumda-absen`, buka PR (draf di sesi), merge.
2. **Deploy** dengan ☑ Izinkan migrasi (102), rebuild `api-express` + `frontend`.
3. **Golden:** rekam ulang `admin/127–128` (+2 permission) saat `seed-docs` boleh dijalankan.
4. **CLAUDE.md:** perbarui angka (usulan di bawah, menunggu persetujuan).
5. Tinjau formasi demo di DB dev. Kalau tidak dipakai, hapus lewat layar Formasi atau minta dibersihkan.
6. **R5H52 tahap 2:** 5 rekap + snapshot bulanan, dimulai dengan `/fitur` baru. Masih terbuka: arti status "NKRI".
