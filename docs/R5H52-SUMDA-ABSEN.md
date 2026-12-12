# R5H52 — Subbagsumda: Absen tahap 1 (nominatif per bagian, Gabungan, formasi/DSP)

Status: **`/fitur` selesai (2026-12-12), menunggu `/rencana`.** K1–K5 diputuskan pemilik 2026-12-12 ("aku ikut saran kamu
dulu ya"). Belum ada kode. Branch `feat/r5h52-sumda-absen` dari `main` (4f30a48, setelah R5H51 PR #25).

Khusus Express (satu-satunya backend sejak R6A). Nomor yang dipesan:
- migrasi **102** (main berakhir di 101 = R5H51);
- skenario keamanan **x31** (x30 = R5H51);
- DEVIATIONS **C33** (C32 terakhir di main).

Nomor disesuaikan saat `/rencana` atau `/implementasi` kalau ada rilis lain yang lebih dulu masuk `main`.

Sumber (folder `panduan/`, tidak di-commit):
- `12. DESEMBER 2026 - DUMMY.xlsx`: 47 sheet nominatif per bagian (`ANJAK`, `LUAR STRUKTUR`, `PIMPINAN`, `URKEU`, …,
  `PAPUA BARAT`) + `KELUAR-MASUK` + 5 sheet `REKAP *`.
- `12. AUTO UPDATE ABSEN DESEMBER 2026 - DUMMY.xlsx`: sheet `Gabungan` (hasil Power Query: 47 sheet disatukan, 4.367 baris).
- `MOHON DIBACA TERLEBIH DAHULU.txt`, keputusan pemilik 2026-12-07 (memory "Absen decisions").

Rilis Absen dibagi tiga:
1. **R5H52 (dokumen ini):** nominatif per bagian + Gabungan + formasi/DSP + impor + unduh Excel.
2. Tahap 2: lima rekap (`REKAP PERBAGIAN`, `PERPANGKAT`, `DETAIL`, `JABATAN`, `POLWAN`) + snapshot bulanan (tutup buku).
3. Tahap 3: `KELUAR-MASUK` + rincian `LUAR STRUKTUR` (Sprin, TMT mulai/berakhir).

## Kebutuhan (kata pemilik)

- `MOHON DIBACA TERLEBIH DAHULU.txt`: "BUATKAN BAGAN TERPISAH DARI KEDUA DATA INI, MUNGKIN BISA DIBIKIN DENGAN NAMA ABSEN
  DAN GABUNGAN ABSEN. DATA DENGAN NAMA (12. AUTO UPDATE ABSEN DESEMBER 2026 - DUMMY) HASIL IMPORT DARI DATA (12. DESEMBER
  2026- DUMMY) YANG DIGABUNG MENJADI 1 SHEET EXCEL".
- Keputusan 2026-12-07: sumber **otomatis dari Master Personel**, tetapi **impor Excel bulanan tetap bisa**; **DSP/slot
  jabatan diinput di sistem**; tutup buku = **snapshot bulanan** (tahap 2); nilai STATUS (`NKRI 7`, `NKRI 12`, `SIP 53 2`,
  `AKPOL 2025`) artinya belum diketahui → **teks bebas**, tidak diturunkan logika apa pun.
- 2026-12-12: "kita kerjakan yang absen dulu, kerjakan yang nomor 1 dulu ya"; lalu "aku ikut saran kamu dulu ya" untuk lima
  pertanyaan `/fitur` (K1–K5).

## Kondisi sekarang (hasil membaca data dan kode)

| # | Temuan | Dampak |
|---|---|---|
| T1 | 47 sheet nominatif berkepala sama: `NAMA · PANGKAT · NRP · JABATAN · NIVELERING · BAGIAN · TANDA POLWAN / PNS WANITA · STATUS · URUTAN PANGKAT · URUTAN BAGIAN · JABATAN LAMA`. `LUAR STRUKTUR` punya 6 kolom tambahan (Sprin/TMT 2024 dan 2026) | Satu format impor; kolom tambahan `LUAR STRUKTUR` diabaikan di tahap 1 (tahap 3) |
| T2 | **4.394 slot** (baris ber-JABATAN): **2.973 terisi**, **1.421 lowong** (NAMA/PANGKAT/NRP kosong). Jumlah terisi = jumlah baris `DATA KGB DAN SL` (impor Master R5H33) | Absen = Master yang disusun per jabatan + slot lowong. Yang belum ada di sistem hanya **jumlah slot per jabatan (DSP)** |
| T3 | Satu jabatan bisa banyak slot (BAGOPS maks 73 slot untuk satu jabatan, satgaswil maks 7, DITINTEL 140 jabatan unik). Urutan baris dalam sheet = urutan jabatan (pimpinan bagian dulu, lalu turun) | Formasi = (bagian, jabatan, nivelering, **DSP**, **urutan**) |
| T4 | Kolom `BAGIAN` di baris berisi nama lengkap (`SATGASWIL DKI JAKARTA`), sedangkan nama sheet singkat (`DKI JAKARTA`). Satu baris di `SI PROVOS` ber-BAGIAN kosong | Kunci bagian = kolom `BAGIAN`; bila kosong dipakai bagian baris lain di sheet yang sama (dirinci `/rencana`) |
| T5 | `URUTAN BAGIAN` 1–48 (PIMPINAN 1 … PAPUA BARAT 48; ANJAK dan LUAR STRUKTUR tanpa nomor di baris terisi). `URUTAN PANGKAT`: IRJEN 32, BRIGJEN 31, KOMBES 30, AKBP 29, KOMPOL 28, AKP 27, …, BRIGPOL 21, BRIPTU 20, BRIPDA 19; slot lowong 0 | Urutan bagian disimpan di formasi; urutan pangkat **dihitung** dari `sdl_polri_rank_master.sort_order` (padanan angka Excel dipastikan di `/rencana`) |
| T6 | `STATUS` terisi di ±320 baris (`NKRI 4`–`NKRI 13`, `SIP 53 2`, `AKPOL 2025`); `JABATAN LAMA` terisi di 2.946 baris. **Keduanya belum ada di Master** | Dua kolom baru di Master Personel (K3) |
| T7 | `TANDA`: `POLWAN` 154, `PNS WANITA` 3. PNS ikut di sheet nominatif | Diambil dari Master (`tanda`, R5H33); PNS ikut ditampilkan |
| T8 | Data dummy hanya punya **50 NRP unik** untuk 2.973 baris terisi (nama/NRP diulang) | Impor harus menangani NRP yang muncul di banyak baris: tidak diterapkan ke Master, dilaporkan (K2). Pembanding verify memakai hitungan slot, bukan nama |
| T9 | Master menyimpan jabatan dan bagian sebagai **nama** (`jabatan`, `unit_kerja`), pilihannya dari Master Data `sumda-jabatan`/`sumda-bagian` (075, R5H33 K11). Mengganti nama opsi tidak mengubah data personel | Penempatan ke slot mencocokkan **nama** (rapat spasi, tanpa peka huruf). Formasi menyimpan nama juga (pola 047) |
| T10 | Pola yang dipakai ulang: `PERMIT_SQL` (`umum.js`), impor pratinjau → simpan bersidik + `harap` (R5H33 K38, R5H46 K14), pembaca `src/http/xlsx-baca.js`, penulis `src/http/xlsx.js` (`buildXlsx`, dipakai rekap R5H46), baca `REPEATABLE READ READ ONLY` + `statement_timeout` | Tidak ada pola baru |

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Penempatan personel ke slot | **Otomatis dari Master.** Personel Polri/PNS **Aktif** (belum terarsip) ditempatkan di slot formasi yang bagian **dan** jabatannya sama dengan isian Master-nya (nama dirapatkan, tanpa peka huruf). Dalam satu jabatan, slot diisi urut pangkat tertinggi lalu nama. Personel melebihi DSP jabatan itu → baris bertanda **Lebih**. Personel yang bagian/jabatannya tidak ada di formasi → **Di luar formasi** (tampil di bagiannya, atau kelompok "Bagian tanpa formasi"). Slot tanpa personel → **Lowong**. Tidak ada penempatan manual per slot | Pemilik 2026-12-12 (saran 1a) |
| K2 | Impor Excel bulanan | Membaca semua sheet nominatif (atau satu sheet `Gabungan`). (1) **Membangun/memperbarui formasi**: per (bagian, jabatan) DSP = jumlah baris, nivelering dan urutan dari berkas; urutan bagian dari `URUTAN BAGIAN`/urutan sheet. Jabatan formasi yang tidak ada di berkas **dilaporkan, tidak dihapus**. (2) Baris terisi dicocokkan ke Master lewat **NRP atau NIP** (R5H37): **hanya** `STATUS` dan `JABATAN LAMA` yang diisi ke Master. Bagian/jabatan/nivelering yang berbeda dengan Master **dilaporkan saja** di pratinjau, tidak menimpa. NRP tidak ada di Master, atau muncul di lebih dari satu baris berisi berbeda → peringatan, baris itu tidak diterapkan. Pratinjau → simpan bersidik + `harap` | Pemilik 2026-12-12 (saran 2a) |
| K3 | STATUS dan JABATAN LAMA | **Dua kolom baru di Master Personel**: `status_penugasan` (teks bebas ≤ 30, mis. `NKRI 12`) dan `jabatan_lama` (≤ 200). Bisa diubah di formulir Master (hak U Master) dan lewat impor Absen. **Tidak dibatasi khusus**: terlihat oleh siapa pun yang boleh membaca Master/Absen. Label UI: "Status (penugasan)" dan "Jabatan lama". Pada PATCH Master, kunci yang absen mempertahankan nilai lama (pola R5H42 R12) | Pemilik 2026-12-12 (saran 3) |
| K4 | Hak akses | Permission baru **`subbagsumda.absen.read`** (Operator, Staf, Kasubbag Sumda, Kabagrenmin) dan **`subbagsumda.absen.manage`** (Operator, Staf, Kasubbag Sumda): kelola formasi/DSP dan impor. Mengubah `status_penugasan`/`jabatan_lama` lewat formulir Master tetap memakai `personel.update`; lewat impor Absen butuh `absen.manage` **dan** `personel.update` (impor menyentuh Master). Superadmin 403 (guard operasional) | Pemilik 2026-12-12 (saran 4) |
| K5 | Cakupan tahap 1 | Halaman **Absen** dengan pilihan bagian (urutan seperti Excel), tampilan **Gabungan** bersaringan, tanda Lowong/Lebih/Di luar formasi, kelola formasi (tambah/ubah/hapus/urutkan), impor, **unduh Excel** (per bagian = satu sheet; semua = sheet `Gabungan` + satu sheet per bagian, kolom sama dengan Excel sekarang). `ANJAK` dan `LUAR STRUKTUR` tampil sebagai bagian biasa. PNS ikut | Pemilik 2026-12-12 (saran 5) |
| K6 | Letak menu | Ruang kerja **SDM** Subbagsumda, grup MENU UTAMA setelah Monitoring Pensiun: menu **Absen** (ikon `users`). Tab: **Per Bagian** · **Gabungan** · **Formasi (DSP)** · **Impor** (dua terakhir hanya untuk `absen.manage`) | Usulan |
| K7 | Bagian formasi | Tabel bagian formasi menyimpan **nama** (cocok dengan `unit_kerja` Master, rapat + tanpa peka huruf), **nama singkat** sheet (opsional, untuk nama sheet unduhan), dan **urutan**. Bagian Master yang belum ada di formasi tetap tampil di kelompok "Bagian tanpa formasi" (tidak hilang) | Usulan (T4, T9) |
| K8 | Kolom tampilan | Sama dengan Excel: Nama, Pangkat, NRP/NIP, Jabatan, Nivelering, Bagian, Tanda, Status, Jabatan lama, plus kolom **Keadaan** (`Terisi`/`Lowong`/`Lebih`/`Di luar formasi`). `URUTAN PANGKAT`/`URUTAN BAGIAN` tidak ditampilkan, tetapi ikut di unduhan Excel | Usulan (T5) |
| K9 | Gabungan | Satu daftar semua bagian (urut bagian → urutan jabatan → pangkat). Saringan: bagian, pangkat, keadaan, tanda, status penugasan (berisi/kosong), cari nama/NRP/NIP/jabatan. Ringkasan di atas: DSP, terisi, lowong, lebih, di luar formasi | Usulan |
| K10 | DSP | Bilangan bulat 0–999 per (bagian, jabatan). DSP 0 boleh (jabatan tercatat tanpa slot). Nama jabatan formasi **teks bebas** (≤ 200, saran dari Master Data `sumda-jabatan`), karena 1.421 jabatan lowong belum tentu ada di Master Data. Unik per bagian (tanpa peka huruf/spasi) | Usulan (T3, T9) |
| K11 | Konkurensi | Formasi ber-`version` (409 `version_conflict`). Impor simpan di satu transaksi dengan advisory lock (satu impor Absen pada satu waktu) | Usulan (pola R5H33) |
| K12 | Audit | `subject_type='subbagsumda.absen'`. Metadata daftar putih: formasi `{bagian, fields, version}`; impor `{formasiBaru, formasiBerubah, personelDiperbarui, peringatan}` (angka saja). **Tanpa** nama, NRP/NIP, status penugasan, jabatan lama | Usulan |
| K13 | Aturan bisnis | Prinsip K43 R5H30: migrasi hanya struktural (tabel, rentang DSP, panjang teks, unik nama, FK RESTRICT, permission + grant). Penempatan slot (K1), aturan impor (K2), dan keadaan baris dihitung di Express **saat dibaca** (tidak disimpan) | Usulan |

## Alur

```
 Master Personel (sumber nama, pangkat, jabatan, bagian, tanda, status penugasan, jabatan lama)
        │  dibaca setiap kali (K1, K13)
        ▼
 Formasi (bagian × jabatan × DSP × urutan) ──► Nominatif per bagian / Gabungan ──► unduh Excel
        ▲                                      (Terisi · Lowong · Lebih · Di luar formasi)
        │ kelola manual (absen.manage)
        │ impor Excel bulanan: pratinjau → simpan
        │   ├─ formasi baru/berubah (DSP, nivelering, urutan)
        │   └─ Master: hanya status penugasan + jabatan lama (perlu juga personel.update)
        │      selisih bagian/jabatan → dilaporkan, tidak ditimpa
```

1. **Per Bagian**: pilih bagian (urutan formasi) → tabel slot seperti sheet Excel; ringkasan DSP/terisi/lowong/lebih.
2. **Gabungan**: semua bagian dalam satu tabel + saringan K9.
3. **Formasi (DSP)**: per bagian, daftar jabatan (urutan, jabatan, nivelering, DSP) yang bisa ditambah/diubah/dihapus/diurutkan;
   daftar bagian formasi (nama, nama singkat, urutan).
4. **Impor**: unggah `.xlsx` → pratinjau (formasi baru/berubah/tidak ada di berkas, personel diperbarui, selisih dengan Master,
   peringatan) → simpan.

## Backend yang melayani

Express saja. `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express:8080`, jadi **Caddy tidak berubah**. Mount baru
`/api/v1/subbagsumda/absen` (modul `src/modules/subbagsumda/absen.js` + `absen-impor.js`). Master Personel (`personel.js`)
mendapat dua kolom aditif.

**Rollback** (image Express sebelum R5H52 di atas skema 102): `/absen*` → 404; tabel formasi diam; kolom Master baru
diabaikan dan isinya tetap tersimpan (INSERT/PATCH lama tidak menyentuhnya). Tidak ada data lain yang tersentuh.

## Endpoint baru / berubah

Prefix `/api/v1/subbagsumda/absen`. Guard operasional, `PERMIT_SQL` (`umum.js`), validasi strict (kunci asing → 400).
`R` = `absen.read`, `M` = `absen.manage`, `U` = `personel.update`.

| Method | Path | Hak | Catatan (rinci di `/rencana`) |
|---|---|---|---|
| GET | `/bagian` | R | Daftar bagian formasi urut + ringkasan `{dsp, terisi, lowong, lebih, diLuarFormasi}` per bagian, ditambah kelompok "Bagian tanpa formasi" |
| GET | `/` | R | Nominatif. `?bagian=` (kosong = Gabungan), `pangkat`, `keadaan∈terisi\|lowong\|lebih\|luar`, `tanda`, `status∈ada\|kosong`, `q`, `page`, `size∈{5,10,50,100}` → `{items:[{keadaan, slot, bagian, jabatan, nivelering, personel:{id,nama,pangkat,pangkatLabel,nrp,nip,tanda,statusPenugasan,jabatanLama}\|null}], total, ringkasan}`. Transaksi `READ ONLY` + `statement_timeout` 5 s |
| GET | `/unduh` | R | `.xlsx`. `?bagian=` → satu sheet; tanpa `bagian` → `Gabungan` + satu sheet per bagian. Kolom = 11 kolom Excel (T1). Netralisasi rumus (`=`, `+`, `-`, `@` → awalan `'`) |
| GET | `/formasi` | R | `?bagian=` → `{bagian:[{id,nama,namaSingkat,urutan,version}], jabatan:[{id,bagianId,jabatan,nivelering,dsp,urutan,version}]}` |
| POST | `/formasi/bagian` | M | `{nama,namaSingkat,urutan}` → 201; nama unik (409 `bagian_ganda`) |
| PATCH | `/formasi/bagian/:id` | M | `{nama,namaSingkat,urutan,version}` |
| DELETE | `/formasi/bagian/:id` | M | Hanya bila tidak punya jabatan (409 `bagian_berisi`) |
| POST | `/formasi/jabatan` | M | `{bagianId,jabatan,nivelering,dsp,urutan}` → 201; unik per bagian (409 `jabatan_ganda`) |
| PATCH | `/formasi/jabatan/:id` | M | `{jabatan,nivelering,dsp,urutan,version}` |
| DELETE | `/formasi/jabatan/:id` | M | `?version=` |
| POST | `/formasi/urutan` | M | `{bagianId?, ids:[…]}`: urutkan ulang bagian atau jabatan dalam satu bagian (satu transaksi) |
| POST | `/impor?mode=pratinjau\|simpan[&sidik=&harap=]` | R **dan** M (+U untuk simpan bila ada pembaruan Master) | multipart `file` (.xlsx ≤ 10 MB). Hak diperiksa **sebelum** berkas dibaca. Pola R5H33/R5H46 (sidik SHA-256, `harap`, 409 `berkas_berubah`/`pratinjau_kedaluwarsa`) |

**Endpoint lama yang berubah (aditif):**

| Endpoint | Perubahan |
|---|---|
| GET `/subbagsumda/personel/:id`, GET `/personel` | + `statusPenugasan`, `jabatanLama` |
| POST, PATCH `/subbagsumda/personel[/:id]` | + isian opsional `statusPenugasan` (≤ 30), `jabatanLama` (≤ 200), teks tanpa karakter kontrol/bidi/zero-width. PATCH: kunci absen = nilai lama |
| POST `/subbagsumda/personel/impor` (R5H33) | Kolom opsional `STATUS` dan `JABATAN LAMA` dikenali bila ada (dipastikan di `/rencana`) |

## Migrasi `102_sumda_absen.sql` (garis besar, rinci di `/rencana`)

- `sdl_sumda_absen_bagian`: `id`, `nama` (≤ 120, unik tanpa peka huruf/spasi), `nama_singkat` (≤ 31, nama sheet), `urutan`,
  `version`, `created_*`/`updated_*`.
- `sdl_sumda_absen_formasi`: `id`, `bagian_id` (FK RESTRICT), `jabatan` (≤ 200), `nivelering` (≤ 20), `dsp`
  (`SMALLINT` 0–999), `urutan`, `version`, `created_*`/`updated_*`; unik `(bagian_id, lower(rapat(jabatan)))`.
- `ALTER TABLE sdl_sumda_personel ADD COLUMN status_penugasan VARCHAR(30) NOT NULL DEFAULT ''`, `ADD COLUMN jabatan_lama
  VARCHAR(200) NOT NULL DEFAULT ''` (bawaan konstan, tanpa tulis ulang tabel).
- Permission `subbagsumda.absen.read`/`.manage` + grant (K4) dengan pola 083.
- Tanpa isi awal formasi: formasi dibangun lewat impor atau input manual.

Deploy butuh centang **"Izinkan migrasi"**.

## Otorisasi

- **Engine**: pola Subbagsumda (`permit()` → `PERMIT_SQL` di `umum.js`, keputusan di SQL sebelum data dibaca), seperti R5H27–R5H51.
  Bukan engine A (`policy.go`).
- **Permission**: K4. `absen.read` tidak diturunkan dari `personel.read`, dan sebaliknya, supaya kelak bisa dipisah.
- **Scope/klasifikasi**: tidak dipakai. Semua data Absen berstatus *biasa*; scope grant tidak menyaring baris (sama dengan
  Master, R5H27 K2). **Bila kelak ada visibilitas per baris, predikatnya wajib masuk WHERE**, bukan disaring di JS.
- **Impor**: hak R+M diperiksa sebelum body dibaca; langkah simpan yang memperbarui Master juga menuntut `personel.update`
  (diperiksa sebelum body dibaca bila `mode=simpan`).
- **Data sensitif**: status penugasan dan jabatan lama tidak masuk audit, log, maupun badan galat (K12).

## Rencana uji

- **`verify/r5h52-sumda-absen.js`**:
  - penempatan K1: slot terisi urut pangkat; Lebih; Lowong; Di luar formasi; personel Tidak aktif/terarsip tidak tampil;
    pencocokan nama tanpa peka huruf/spasi;
  - ringkasan `/bagian` = jumlah baris `/` per keadaan; Gabungan = gabungan per bagian;
  - formasi CRUD + version + urutan + unik + DSP 0;
  - impor pratinjau/simpan dengan berkas buatan (formasi baru/berubah/tidak ada di berkas; NRP ganda; NRP tak dikenal; selisih
    bagian dilaporkan tanpa menimpa; hanya `status_penugasan`/`jabatan_lama` yang berubah di Master);
  - unduh `.xlsx`: kepala 11 kolom, sheet per bagian, netralisasi rumus;
  - Master: dua kolom baru lewat POST/PATCH, PATCH tanpa kunci mempertahankan nilai.
- **Pembanding dummy** (opsional, berkas `panduan/` tidak di-commit): impor `12. DESEMBER 2026 - DUMMY.xlsx` → total DSP
  **4.394**, per bagian sama dengan hitungan slot sheet (T2).
- **Skenario keamanan `x31_r5h52_sumda_absen_guard`**: anonim 401; Superadmin 403 (termasuk GET); `must_change_password`;
  CSRF/Origin; grant unit lain; tanpa keanggotaan unit; matriks R/M/U (impor tanpa M → 403 sebelum body dibaca, berkas besar;
  simpan yang memperbarui Master tanpa U → 403); pencabutan (grant kedaluwarsa, role nonaktif, dicabut); masukan jahat
  (kunci asing, `__proto__`, karakter bidi/zero-width/NUL di jabatan/status, DSP di luar rentang, UUID palsu, versi basi);
  audit tanpa nama/NRP/status penugasan.
- **Uji mutasi**: matikan pemeriksaan hak impor dan pemeriksaan U saat simpan → x31 harus merah (dicatat di C33).
- **Regresi**: verify r5h27/r5h33/r5h37 (Master), r5h32 (laporan), `npm test`, suite keamanan Express, build frontend; uji
  browser halaman Absen (desktop + 390 px) mengikuti `docs/DESIGN-BRIEF.md`.

## Di luar cakupan

- Lima rekap (`REKAP PERBAGIAN`, `PERPANGKAT`, `DETAIL`, `JABATAN`, `POLWAN`), kolom DSP/±/pinjam jabatan, dan **snapshot
  bulanan** → tahap 2.
- `KELUAR-MASUK` dan rincian **LUAR STRUKTUR** (no. Sprin, TMT mulai/berakhir) → tahap 3. Di tahap 1 `LUAR STRUKTUR` dan
  `ANJAK` hanya bagian biasa.
- Penempatan manual orang per slot (K1), pinjam jabatan antar-subsatker.
- Arti nilai STATUS (`NKRI …`) dan logika apa pun darinya.
- Impor yang menimpa jabatan/bagian/nivelering Master (K2); perubahan itu tetap lewat Master atau impor `DATA KGB DAN SL`.
- Kartu dashboard dan modul ekspor CSV Laporan untuk Absen (bisa bersama rekap tahap 2).
- Golden harness: tidak direkam ulang di rilis ini (tugas pemilik).
