# R5H52 — Subbagsumda: Absen tahap 1 (nominatif per bagian, Gabungan, formasi/DSP)

Status: **`/review` selesai, temuan diperbaiki (2026-12-13) — siap PR.** W1, W2, D1–D5 diperbaiki atas persetujuan pemilik (I3–I6,
C33): `npm test` 219/219 · keamanan 52/52 (x31 diperluas) · verify r5h52 118/118 · regresi r5h33/r5h34/r5h48/r5h50 lulus. UI tampilan B dan I1
disetujui pemilik 2026-12-13. K1–K13 dan R1–R23 disetujui
pemilik 2026-12-12 sesuai rekomendasi (R7: sel kosong tidak menghapus). Branch `feat/r5h52-sumda-absen`, belum di-push.
- Selesai: migrasi 102 + seed, Master (2 kolom), modul `absen*.js` (13 rute + impor), uji unit, verify, x31, dokumen kontrak.
- Hasil: `npm test` 217/217 · verify r5h52 LULUS · keamanan 52/52 · uji mutasi 8/8 · regresi verify Sumda LULUS (lihat C33).
- Frontend (2026-12-13, arah **B** dipilih pemilik: satu tabel, bagian lewat saringan): `SumdaAbsenR5H52.tsx` (tab Per bagian, Gabungan,
  Formasi (DSP), Impor Excel; dua terakhir hanya `canManage`), `SumdaAbsenImporR5H52.tsx`, `SumdaR5H52.css`, menu Absen di MENU UTAMA SDM,
  isian Status (penugasan) + Jabatan lama di Master. `npm run build` lulus. Browser Edge 1440/390 (sesi demo): impor DESEMBER dummy
  (4.394/2.973/1.421, 49 bagian, 1.918 jabatan) → simpan → Per bagian/Gabungan, ubah DSP + geser urutan, unduh (51 sheet), kabag hanya
  2 tab, isian Master tersimpan. Perbaikan dari kritik sendiri: kolom jabatan membungkus (1440), tombol aksi formasi diringkas, judul
  kolom Nama lengket di 390. Formasi demo dibiarkan di DB dev untuk ditinjau pemilik; isian Master [UJI] dikembalikan.
- `/verifikasi` 2026-12-13 (api-express dibangun ulang dari HEAD 621b4da): `npm test` 217/217 · `npm run build` frontend lulus ·
  keamanan **52/52** · `npm run verify` lulus (paritas email 16/16) · verify r5h52 117/117 · regresi r5h32, r5h33, r5h37, r5h39, r5h40,
  r5h42 lulus; r5h27 104/105 (satu gagal = 7 baris gladi lama di DB dev, bukan R5H52, lihat C33) · uji mutasi 8/8 (saat
  `/implementasi`) · browser Edge 1440/390 lulus. **Harness golden belum dijalankan:** `seed-docs` mengosongkan 37 tabel dokumen DB dev
  bersama; `admin/127–128` pasti berubah (+2 permission) dan direkam ulang oleh pemilik.

### Menyimpang dari rencana

| # | Rencana | Dikerjakan | Status |
|---|---|---|---|
| I1 | `/formasi/urutan` menomori bagian `(i+1)*10` (§ 1.2) | bagian 1, 2, 3, … (= `URUTAN BAGIAN` Excel, supaya unduh → impor ulang tanpa peringatan `urutan_bagian_beda`); jabatan tetap 10, 20, 30 | **disetujui pemilik 2026-12-13** |
| I2 | — | impor menolak field teks multipart asing (400 `invalid_body`), temuan x31 | perbaikan keamanan, sesuai pola R5H50 |
| I3 | — | `/review` W1: pembaca XLSX bersama (`src/http/xlsx-baca.js`, juga dipakai ABK R5H48 dan Belanja Rutin R5H50) memetakan relasi sekali (dulu kuadratik: 5 KB → 22 dtk) dan menolak workbook > 255 sheet (`terlalu_banyak`) | perbaikan keamanan, disetujui pemilik 2026-12-13 |
| I4 | — | `/review` W2: sel > 4× batas kolom ditolak `teks_terlalu_panjang` sebelum dibersihkan (dulu 49 KB → 7,5 dtk) | perbaikan keamanan, disetujui pemilik 2026-12-13 |
| I5 | — | `/review` D1: batas total formasi 200 bagian / 5.000 jabatan / 20.000 slot DSP untuk layar dan impor → 409 `batas_formasi`; urutan ≤ 5.000 id | disetujui pemilik 2026-12-13 |
| I6 | — | `/review` D2: personel tidak Aktif di pratinjau = `nomor_tidak_dikenal` tanpa selisih Master (kode `personel_tidak_aktif` tidak dipakai lagi); D3: pratinjau dalam snapshot READ ONLY 5 s | disetujui pemilik 2026-12-13 |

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

## Rencana Implementasi

> Disusun 2026-12-12 (`/rencana`) dari checkout `feat/r5h52-sumda-absen` (cabang dari `main` 4f30a48). Nomor yang dipakai: migrasi **102**, skenario keamanan **x31**, DEVIATIONS **C33**. Saat ini tidak ada branch lain yang memesan nomor tersebut.
>
> K1–K13 sudah disetujui pemilik. Rencana ini **tidak mengubah** keputusan itu. Ada beberapa hal di dokumen rilis yang ternyata bertentangan dengan kode atau data (T11, T12, T13, T16, T20, T22, T27). Untuk masing-masing saya ajukan keputusan baru R1–R22 di § 9, semuanya **menunggu persetujuan pemilik**.
>
> Berkas `panduan/*.xlsx` tidak dibaca. Semua angka data di bawah diambil dari dokumen rilis (T1–T8).

### 0. Temuan dari membaca kode (T11–T34; T1–T10 ada di atas)

| # | Temuan | Bukti | Akibat |
|---|---|---|---|
| T11 | **Judul `STATUS` sudah dipakai.** Di impor Master R5H33, `STATUS` dibaca sebagai **status pernikahan** (`MENIKAH`/`BELUM MENIKAH`, nilai lain jadi galat). Di Excel Absen, `STATUS` berarti status penugasan (`NKRI 7`). Kolom Master `status` sendiri berisi Aktif/Tidak aktif | `personel-normalisasi.js:17, 174, 259`; `personel.js:60` | Rencana "impor R5H33 mengenali STATUS" di dokumen rilis **tidak bisa dijalankan** tanpa merusak impor lama. Impor R5H33 tidak diubah (**R12**). Kolom baru diberi nama `status_penugasan`, label "Status (penugasan)" |
| T12 | **Netralisasi rumus `'` tidak diperlukan untuk .xlsx dan justru merusak data.** `buildXlsx` menulis semua teks sebagai `inlineStr` tanpa elemen `<f>`, sehingga Excel tidak pernah menjalankannya. Awalan `'` hanya dibutuhkan di CSV. Di xlsx, awalan itu ikut menjadi isi sel dan merusak impor ulang | `http/xlsx.js:40–48`; `csv.js:6–24`; unduhan xlsx R5H46 juga tanpa awalan (`kendaraan-impor.js:371–382`) | Unduhan tanpa awalan `'`. x31 membuktikan tidak ada `<f>` di sheet (**R2**) |
| T13 | **Pembaca xlsx meng-inflate `sharedStrings` setiap kali dipanggil.** Panggilan per sheet dengan anggaran bersama (pola R5H48/R5H50) aman untuk ≤ 10 sheet. Untuk 53 sheet, `sharedStrings` di-inflate 53 kali dan bisa melampaui anggaran 40 MB | `xlsx-baca.js:18–19, 102–122`; `abk-urai.js:51–77`; `rutin-impor.js:58–64` | Perlu fungsi **aditif** `bacaXlsxBanyak()` di `xlsx-baca.js` yang membaca workbook, rels, dan sharedStrings **sekali**. `bacaXlsx`/`daftarSheet` tidak berubah |
| T14 | `buildXlsx` hanya membuang karakter terlarang dan memotong nama sheet ke 31 karakter. **Nama ganda tidak ditolak**, padahal workbook dengan nama sheet ganda rusak saat dibuka Excel | `xlsx.js:17, 24` | `nama_singkat` unik (indeks DB) dan dicek CHECK sebagai nama sheet yang sah. Pemberi nama sheet di `absen.js` menghapus duplikat (akhiran ` (2)`) dan mencadangkan nama `Gabungan` |
| T15 | **`URUTAN PANGKAT` Excel = `sort_order + 12`** untuk kesembilan pangkat yang diketahui (BRIPDA 7→19, BRIPTU 8→20, BRIGPOL 9→21, AKP 15→27, KOMPOL 16→28, AKBP 17→29, KOMBES 18→30, BRIGJEN 19→31, IRJEN 20→32). Golongan PNS tidak ada di rank master. Laporan mengurutkan PNS memakai indeks `GOLONGAN_PNS` | `021_polri_rank_master.sql:7, 17–30`; `laporan.js:71–77`; `kgb.js:284, 290`; `umum.js:35–36` | Polri cukup dihitung, tanpa tabel atau kolom baru. **Angka PNS di Excel belum diketahui** (**R1**) |
| T16 | **Lebar kolom Master:** `unit_kerja`/`jabatan` 200 dan `nivelering` 100. Opsi Master Data ≤ 120. Impor R5H33 memotong jabatan/bagian di 120. Dokumen rilis menulis bagian ≤ 120 dan nivelering ≤ 20 | `068:15–16`; `075:11`; `personel-opsi.js:63, 77`; `personel-normalisasi.js:28` | Formasi memakai nama bagian ≤ 200 dan nivelering ≤ 100. Kalau lebih pendek dari Master, ada nilai Master yang tidak bisa dicocokkan atau dibandingkan (**R13**) |
| T17 | Daftar, detail, alert pensiun, dan dashboard Master memakai `KOLOM` + `mapPersonel` yang sama | `personel.js:222–265, 439–444, 545–548` | Kalau dua kolom baru ditambah ke `KOLOM`, keduanya ikut muncul di `/pensiun/alert` dan `/dashboard`. Dipakai `KOLOM_DAFTAR` khusus untuk daftar, supaya perubahan kontrak sesempit dokumen rilis |
| T18 | `KOLOM_ISIAN` dipakai impor R5H33 untuk INSERT/UPDATE lewat `unnest`. Preseden R5H42 R13: penanda percepatan ditaruh **di luar** `KOLOM_ISIAN` | `personel-impor.js:99–109, 177–198`; `personel.js:120–134` | Dibuat `KOLOM_ABSEN = {statusPenugasan:'status_penugasan', jabatanLama:'jabatan_lama'}` di luar `KOLOM_ISIAN`, digabung ke `KOLOM_TULIS`. Impor R5H33 tidak pernah menyentuhnya |
| T19 | Pola R12 (kunci yang absen = nilai lama) dan audit PATCH yang hanya mencatat nama field sudah tersedia | `personel.js:135–136, 181–189, 405, 411` | `FIELD_R5H52 = {statusPenugasan:'', jabatanLama:''}` dengan helper yang sama |
| T20 | **Daftar endpoint di dokumen rilis tidak memuat `/capabilities`**, padahal semua modul Sumda punya | `personel.js:291–299`; `kendaraan.js` (§ 1.1 R5H46) | Tambah `GET /absen/capabilities` (**R14**) |
| T21 | Istilah **"DSP" sudah dipakai** untuk DSP per **pangkat** (UKP perwira, tabel `sdl_sumda_dsp`, `canEditDsp`) | `077_sumda_animo_ukp.sql:33–39`; `personel.js:297` | Label UI "DSP jabatan" dan "DSP pangkat (UKP)" dibedakan. Tabel tidak disatukan (**R18**) |
| T22 | Batas multipart impor Sumda **5 MB** + 64 KB. Dokumen rilis menulis ≤ 10 MB. Ukuran berkas contoh: DESEMBER **0,6 MB**, AUTO UPDATE (Gabungan) **7,9 MB** | `payload.js:113–117`; `ls -l panduan/` | Gabungan tidak bisa diimpor dengan batas 5 MB (**R4**) |
| T23 | Mount Sumda bersifat spesifik per prefix di belakang `operational` | `app.js:117, 152–183` | Mount `/subbagsumda/absen` setelah `:183` (Satyalancana) |
| T24 | Penjaga migrasi: ALTER wajib terdaftar di `REVIEWED_ALTERS`, klausa dipecah **per koma** dan semuanya wajib `ADD COLUMN`. Substring `UPDATE ` dilarang | `safety.js:180, 186–219, 236–246` | 102 didaftarkan untuk `SDL_SUMDA_PERSONEL`. ADD COLUMN tanpa CHECK berkoma, deskripsi permission tanpa kata "update" |
| T25 | Role seed `br_op_subbagsumda`, `br_staf_subbagsumda`, `br_kasubbagsumda`, `br_kabagrenmin`. Pada database baru, role belum ada saat migrasi berjalan | `seed-bagrenmin.js:61–63, 67`; `083:50–64` | Migrasi memakai pola JOIN 083 **dan** `seed-bagrenmin.js` ikut ditambah, beserta test pembanding (pola `migrations.test.js:419–426`) |
| T26 | Harness golden **tidak** punya kasus `/subbagsumda/personel*`, yang terekam hanya `/subbagsumda/registry`. Kasus 127/128 = `/admin/permissions` dan `/admin/roles` | `harness/registry.js:159–169, 355–359` | Field aditif Master **tidak** mengubah golden. Hanya 127/128 yang berubah (+2 permission) |
| T27 | **Hitungan dua berkas berbeda:** DESEMBER berisi 4.394 slot, sheet Gabungan 4.367 baris. Dicek ulang dari data (2026-12-12): Gabungan **tidak memuat sheet `LUAR STRUKTUR`** (tepat 27 slot); ANJAK ikut (3) | Dokumen rilis baris 16 dan T2; pembacaan `Gabungan` | Impor Gabungan tidak membawa formasi LUAR STRUKTUR. Patokan verify = DESEMBER (**R19**) |
| T28 | Urutan sheet workbook (ANJAK, LUAR STRUKTUR, PIMPINAN, …) tidak sama dengan `URUTAN BAGIAN` (PIMPINAN = 1; ANJAK/LUAR STRUKTUR tanpa nomor) | Dokumen rilis baris 14 dan T5 | Aturan urutan bagian perlu diputuskan (**R9**) |
| T29 | `bacaTerkunci()` (REPEATABLE READ READ ONLY + `statement_timeout` 5 s) sudah diekspor | `ukp.js:184–190`; dipakai `personel.js:558` | Dipakai ulang. Tidak ada helper baru |
| T30 | **Angka di CLAUDE.md sudah basi:** tertulis 88 berkas SQL / 157 tabel / 46/46. Isi `main` sebenarnya **100 berkas** (001–101 tanpa 079) dan ±179 pernyataan `CREATE TABLE`, sementara R2D5 sudah mencatat 51/51 | `db/migrations/`; `docs/R2D5-SECURITY-TESTS.md:8` | Setelah R5H52: 101 berkas, +2 tabel, suite 52/52. Diperbarui **dengan izin pemilik** (**R21**) |
| T31 | Pola uji unit: router asli dengan pool tiruan membuktikan "hak diputus sebelum query/body". Pengurai murni diuji langsung | `test/sumda-rutin-hak.test.js:17–46`; `test/binfung-abk-urai.test.js` | Ditambah `test/sumda-absen-hak.test.js` dan `test/sumda-absen-urai.test.js` |
| T32 | Mengganti nama opsi `sumda-bagian`/`sumda-jabatan` tidak mengubah data personel, karena yang disimpan adalah nama | `personel-opsi.js:8–11, 79` | Kecocokan Absen = nama formasi ↔ nama di **baris** Master, bukan ↔ Master Data. Mengganti nama opsi tidak memutus penempatan |
| T33 | "Aktif" = `status='Aktif' AND deleted_at IS NULL`. Jenis boleh NULL untuk salinan registry | `personel.js:60`; `068:13, 30, 32` | Personel tanpa jenis tetap ditempatkan, dengan urutan pangkat 0 bila kodenya tidak dikenal (**R23**) |
| T34 | `\s` di JS mencakup NBSP, sedangkan `\s` regex Postgres tergantung locale (preseden R5H46 R14). HEAD otomatis dipetakan Express ke GET, sehingga rute unduh beraudit bisa menulis audit tanpa isi terkirim | `kendaraan-nilai.js`/R5H46 R14; `pengadaan-rutin.js:298–300` | Kunci cocok nama dihitung **di SQL** untuk kedua sisi (`translate(chr(160))` + `regexp_replace`), dan nama formasi disimpan sudah rapat. `HEAD /unduh` → 405 tanpa query/audit |

### 1. Backend yang diubah

**Hanya Express.** `infra/Caddyfile:30–32` meneruskan seluruh `/api/*` ke `api-express:8080` sejak R6A, jadi **Caddyfile tidak berubah**. Go pensiun dan `apps/backend/` tidak dibangun.

Mount baru di `src/app.js` setelah baris 183:

```js
// R5H52: Absen tahap 1 — nominatif per bagian, Gabungan, formasi/DSP jabatan (migrasi 102, Express saja).
v1.use('/subbagsumda/absen', operational, createSumdaAbsenRouter({ pool }))
```

Router tidak punya rute `/:id` di tingkat atas, sehingga rute statis (`/capabilities`, `/bagian`, `/unduh`, `/formasi/*`, `/impor`) tidak bersaing dengan parameter.

#### 1.1 `src/modules/subbagsumda/absen-tempat.js` (baru): satu-satunya rumus penempatan K1

Diputuskan **di SQL** (lihat juga § 5). Alasannya:
1. Kunci nama kedua sisi (formasi dan Master) dihitung dengan ekspresi yang **sama** (T34).
2. Saringan, hitungan, dan paginasi dikerjakan dalam satu snapshot.
3. Tidak ada ±3.000 baris personel yang ditarik ke JS pada setiap halaman.
4. Konsisten dengan aturan "penyaringan di SQL".

Penempatan adalah kalkulasi tampilan atas baris yang memang boleh dilihat semua pemegang `absen.read`, jadi tidak ada predikat visibilitas per baris.

- `kunciNamaSql(expr)` → `lower(btrim(regexp_replace(translate(${expr}, chr(160), ' '), '\s+', ' ', 'g')))`. Dipakai untuk `p.unit_kerja` dan `p.jabatan` Master. Di sisi formasi, `lower(nama)`/`lower(jabatan)` setara karena nama formasi disimpan rapat (CHECK 102).
- `urutPangkatSql('p')`: kunci urut `(kelompok, nilai)`:
  - Polri: kelompok 2, nilai `rm.sort_order + 12` (T15);
  - PNS: kelompok 1, nilai `array_position(GOLONGAN_PNS, p.pangkat)` (I/a = 1 … IV/e = 17);
  - kosong atau tidak dikenal: 0/0.

  Kolom unduhan `URUTAN PANGKAT` diisi `sort_order + 12` untuk Polri. Untuk PNS sementara kosong sampai **R1** dijawab.
- `penempatanSql()` → CTE (kerangka):
  1. `b` = bagian formasi.
  2. `f` = formasi.
  3. `s` = slot: `f CROSS JOIN LATERAL generate_series(1, f.dsp) AS slot`.
  4. `p` = personel `deleted_at IS NULL AND status='Aktif'` + `kb`/`kj` (kunciNamaSql) + `rn = row_number() OVER (PARTITION BY kb, kj ORDER BY kelompok DESC, nilai DESC, lower(nama), id)`.
  5. `pf` = `p LEFT JOIN b ON lower(b.nama)=p.kb LEFT JOIN f ON f.bagian_id=b.id AND lower(f.jabatan)=p.kj`.
  6. `UNION ALL` empat keadaan:
     - **terisi/lowong**: `s LEFT JOIN pf ON pf.formasi_id=s.id AND pf.rn=s.slot`;
     - **lebih**: `pf.formasi_id IS NOT NULL AND pf.rn > f.dsp`;
     - **luar**: `pf.formasi_id IS NULL`. Bila `bagian_id` NULL, baris masuk kelompok "Bagian tanpa formasi"; bagian Master kosong menjadi "(Tanpa bagian)".
  7. Kunci urut: `b.urutan, lower(b.nama), b.id, f.urutan, lower(f.jabatan), f.id, slot/rn`. Baris *luar* ditaruh di akhir bagiannya. Kelompok tanpa formasi ditaruh paling akhir, urut nama bagian Master → jabatan → pangkat → nama.
- **Saringan tampilan** (bukan hak) masuk `WHERE` di atas CTE: `bagian` (UUID | `tanpa-formasi`), `pangkat` (kode/golongan), `keadaan`, `tanda`, `status=ada|kosong` (`status_penugasan<>''`), dan `q` (ILIKE ber-escape pola `personel.js:324` pada nama, `cariNomorSql`, jabatan).
- Saringan dipasang **sesudah** penempatan, supaya posisi slot tidak bergeser oleh saringan.
- **Performa:** ±4.400 slot + ±3.000 personel, satu window function, dan tanpa indeks baru, diperkirakan jauh di bawah 100 ms. Dibaca lewat `bacaTerkunci` (T29), dan `statement_timeout` 5 s fail-closed menjadi 503.
- **Paginasi:** `LIMIT/OFFSET` atas hasil berurut; `total` = `count(*)` atas hasil tersaring. `ringkasan` dihitung atas lingkup bagian (atau semua) **tanpa** saringan lain. Semuanya dalam snapshot yang sama.

#### 1.2 `src/modules/subbagsumda/absen.js` (baru, cetakan `kendaraan.js`/`satyalancana.js`)

- `P = {read:'subbagsumda.absen.read', manage:'subbagsumda.absen.manage', personelUpdate:'subbagsumda.personel.update'}`
- `handle = makeHandle({ sdl_sumda_absen_bagian_nama_uq:'bagian_ganda', sdl_sumda_absen_bagian_singkat_uq:'nama_singkat_ganda', sdl_sumda_absen_formasi_jabatan_uq:'jabatan_ganda' })`
- Validasi memakai `teks()` dan `body()` strict (`umum.js:102–117`). Nama dirapatkan dengan `namaRapat` (`personel-opsi.js:29`).

| Rute | Hak | Isi |
|---|---|---|
| `GET /capabilities` | — | `{canRead, canManage, canImport: R∧M∧U}` (tiga `can()` paralel) |
| `GET /bagian` | R | `{items:[{id,nama,namaSingkat,urutan,version,dsp,terisi,lowong,lebih,diLuarFormasi}], tanpaFormasi:[{nama,jumlah}], total:{…}}` dari `penempatanSql` + `GROUP BY` |
| `GET /` | R | Kueri `bagian,pangkat,keadaan∈terisi\|lowong\|lebih\|luar,tanda,status∈ada\|kosong,q,page,size∈{5,10,50,100}`; kunci lain → 400. Hasil `{items:[{keadaan,slot,bagian:{id,nama},formasiId,jabatan,nivelering,personel:{id,nama,jenis,pangkat,pangkatLabel,nrp,nip,tanda,statusPenugasan,jabatanLama}\|null}],total,page,size,ringkasan}` |
| `HEAD /unduh` | — | 405 + `Allow: GET`, tanpa query/audit (pola `pengadaan-rutin.js:298–300`) |
| `GET /unduh` | R | Rinci di bawah tabel |
| `GET /formasi` | R | `?bagian=` → `{bagian:[…+jumlahJabatan,dsp], jabatan:[{id,bagianId,jabatan,nivelering,dsp,urutan,version}], saran:{jabatan:[nama Master Data sumda-jabatan ≤ 2000]}}`. Tanpa `bagian`: `jabatan:[]` |
| `POST /formasi/bagian` | M | `{nama(2–200),namaSingkat(0–31, nama sheet sah),urutan(0–9999)}` → 201 |
| `PATCH /formasi/bagian/:id` | M | `{nama,namaSingkat,urutan,version}`; 409 `version_conflict` |
| `DELETE /formasi/bagian/:id?version=` | M | Masih punya jabatan → 409 `bagian_berisi` (dicek eksplisit sebelum FK RESTRICT) |
| `POST /formasi/jabatan` | M | `{bagianId,jabatan(1–200),nivelering(0–100),dsp(0–999),urutan}` → 201; bagian tidak ada → 400 |
| `PATCH /formasi/jabatan/:id` | M | `{jabatan,nivelering,dsp,urutan,version}`; `bagianId` tidak diterima (400) |
| `DELETE /formasi/jabatan/:id?version=` | M | Hapus fisik + audit |
| `POST /formasi/urutan` | M | `{bagianId?, ids:[≤ 1000]}`; harus **tepat** seluruh bagian, atau seluruh jabatan bagian itu, kalau tidak 409 `urutan_tidak_lengkap`; baris `FOR UPDATE`, `urutan=(i+1)*10`, `version+1` |
| `POST /impor` | R+M (+U untuk simpan) | § 1.3 |

Rincian `GET /unduh`:
- `?bagian=<uuid>` → satu sheet. Tanpa `bagian` → sheet `Gabungan` + satu sheet per bagian formasi.
- Kolom: 11 kolom Excel (T1) + kolom ke-12 `KEADAAN` (**R3**).
- `NRP` = nrp atau nip; `PANGKAT` = kode Polri atau golongan; `TANDA` = `POLWAN`/`PNS WANITA`/kosong.
- `URUTAN BAGIAN` = `urutan` bagian (0 → kosong). Baris lowong berisi `URUTAN PANGKAT` 0.
- Tanpa awalan `'` (T12/**R2**).
- Audit `subbagsumda.absen.export {jumlah, semua}` ditulis **sebelum** berkas dikirim; gagal → 503 (pola `kendaraan.js:239`). Header `nosniff` + `no-store`.

**Semua mutasi formasi** berjalan dalam transaksi dengan `pg_advisory_xact_lock(hashtext('sdl_sumda_absen_formasi'))`, kunci yang sama dengan impor simpan (K11). Audit `subject_type='subbagsumda.absen'`:
- event `bagian.create|update|delete`, `formasi.create|update|delete`, `urutan`, `impor`, `export`;
- metadata daftar putih `{bagianId, fields, version, jumlah, …angka impor}` (K12). Nama bagian/jabatan, nama orang, NRP/NIP, status penugasan, dan jabatan lama tidak pernah masuk audit.

#### 1.3 Impor: `absen-urai.js` (baru, MURNI) + `absen-impor.js` (baru, cetakan `kendaraan-impor.js`)

**`src/http/xlsx-baca.js` (aditif):** `bacaXlsxBanyak(buf, {pilih:(nama)=>bool, maxBarisTotal, budget})`. Fungsi ini membaca `workbook.xml`, rels, dan `sharedStrings` **sekali**, lalu tiap sheet terpilih (target unik, `xl/worksheets/*.xml`) dengan anggaran inflate 40 MB bersama. Keluarannya `[{sheet, rows, date1904}]`. `bacaXlsx`/`daftarSheet` tidak diubah (T13).

**`absen-urai.js` (tanpa DB, diuji langsung):**
- **Judul:** `cariJudul(rows, {kolom: KOLOM_ABSEN_XLSX, wajib: ['nama','nomor','jabatan','bagian','urutanPangkat','urutanBagian'], diabaikan})` (`personel-normalisasi.js:38–54`).
  - Peta judul: `NAMA, PANGKAT, NRP (→nomor), JABATAN, NIVELERING, BAGIAN, TANDA POLWAN/PNS WANITA, STATUS (→statusPenugasan), URUTAN PANGKAT, URUTAN BAGIAN, JABATAN LAMA, KEADAAN (opsional)`.
  - Enam kolom tambahan `LUAR STRUKTUR` masuk `diabaikan`.
  - Judul ganda → 400 `kolom_ganda`.
- **Deteksi sheet nominatif:**
  - Sheet yang judulnya lolos (`URUTAN PANGKAT` + `URUTAN BAGIAN` menjadi pembeda) **dan** namanya bukan `KELUAR-MASUK` atau berawalan `REKAP`.
  - Sheet lain dilaporkan di `sheets.diabaikan`.
  - Tidak ada sheet nominatif → 400 `sheet_nominatif_tidak_ada`.
  - Ada `Gabungan` **dan** sheet nominatif lain → sheet per bagian dipakai dan `Gabungan` diabaikan dengan peringatan `gabungan_diabaikan` (**R11**).
  - Kueri `sheet=` memaksa satu sheet.
- **Baris:**
  - Baris tanpa sel pada kolom terpakai dilewati.
  - `JABATAN` kosong tetapi baris berisi → galat `jabatan_kosong`.
  - Teks dengan karakter kendali/Cf/bidi → galat `teks_tidak_sah` (memakai `teksSel`).
  - Jabatan > 200 atau bagian > 200 → galat `teks_terlalu_panjang`.
- **Bagian kosong (T4, R10):**
  - Bila semua `BAGIAN` terisi di sheet yang sama bernilai satu → baris diisi nilai itu (peringatan `bagian_diisi`).
  - Selainnya (termasuk sheet Gabungan) → diisi bila baris berisi terdekat di atas dan di bawahnya sama (peringatan `bagian_diisi`).
  - Selainnya → galat `bagian_kosong`.
- **Formasi dari berkas** (kunci `lower(namaRapat(bagian))` × `lower(namaRapat(jabatan))`):
  - `DSP` = jumlah baris, **kecuali** baris ber-`KEADAAN` `LEBIH`/`DI LUAR FORMASI`. Tujuannya agar unduhan sistem bisa diimpor ulang tanpa menggelembungkan DSP (**R3**).
  - Nivelering = nilai terisi pertama; nilai berbeda dalam satu jabatan → peringatan `nivelering_beda`.
  - Urutan jabatan = urutan kemunculan pertama di bagian.
  - DSP > 999 → galat `dsp_terlalu_besar`.
- **Urutan bagian (R9):** `URUTAN BAGIAN` bukan nol yang konsisten di bagian itu. Bagian tanpa nomor ditaruh sesudah nomor terbesar, menurut urutan sheet/kemunculan. Nilai berbeda dalam satu bagian → peringatan `urutan_bagian_beda`.
  - **Nama singkat** = nama sheet, hanya bila sheet itu memuat tepat satu bagian dan sheet bukan `Gabungan`.
- **Baris terisi** (`NRP` tidak kosong): `nomorSel` (`personel-normalisasi.js:120–131`).
  - Sel angka > 15 digit (NIP kehilangan presisi) → peringatan `nomor_tidak_sah`; baris tetap dihitung sebagai slot.
  - `NAMA` terisi tetapi `NRP` kosong → peringatan `nomor_kosong`.
  - `STATUS` dan `JABATAN LAMA` divalidasi (`teks` 0–30 / 0–200, dirapatkan). Gagal → peringatan `isian_master_tidak_sah`, dan baris tidak diterapkan ke Master.
- **Batas:**
  - `MAKS_BERKAS = 10 MB` (`BODY_LIMITS.SUMDA_ABSEN_IMPOR`, R4), `MAKS_SHEET = 100`, `MAKS_BARIS_TOTAL = 10.000` (413 `terlalu_banyak`), `MAKS_KOLOM_JUDUL = 64`, `MAKS_BAGIAN = 200`, `MAKS_FORMASI = 5.000`;
  - galat dan peringatan dipangkas di 1.000 (dengan penanda `…Terpotong`), perubahan Master di 50, selisih di 1.000.

**`absen-impor.js` → `pasangImporAbsen(router, {pool, need, handle})`.** Klasifikasi `klasifikasi(db, hasil, {lock})`:
- **Bagian:** dicocokkan `lower(nama)`. Hasilnya `baru`, `berubah` (urutan berbeda, atau nama singkat masih kosong lalu terisi), atau `sama`. Nama yang tersimpan **tidak** ditimpa bila hanya beda huruf/spasi.
- **Formasi:** `baru` / `berubah` (dsp, nivelering, urutan) / `sama`.
- **Tidak ada di berkas** (R8):
  - jabatan formasi milik **bagian yang ada di berkas** tetapi tidak muncul → `formasiTidakAdaDiBerkas`;
  - bagian formasi yang tidak ada di berkas → `bagianTidakAdaDiBerkas`;
  - keduanya **dilaporkan, tidak dihapus**.
- **Master** (`lower(btrim(nrp))=ANY OR lower(btrim(nip))=ANY`, `deleted_at IS NULL`, pola `personel-impor.js:104–109`):
  - nomor tidak cocok → peringatan `nomor_tidak_dikenal`;
  - cocok dua personel → `nomor_ambigu`;
  - personel Tidak aktif → `personel_tidak_aktif`, tidak diterapkan (**R15**);
  - nomor muncul di beberapa baris dengan `(STATUS, JABATAN LAMA)` **sama** → diterapkan sekali;
  - nomor muncul di beberapa baris dengan isi **berbeda** → peringatan `nomor_ganda_beda_isi` dan tidak diterapkan (**R16**);
  - sel kosong tidak menghapus nilai tersimpan (pola K30, **R7**);
  - `berubah` bila salah satu dari dua kolom berbeda; selebihnya `sama`.
- **Selisih (K2):** per baris terisi yang cocok, kunci bagian/jabatan/nivelering dibandingkan dengan Master → `selisih:[{sheet,baris,nomor,kolom,berkas,master}]` (lama/baru tampil di pratinjau, **tidak** pernah masuk audit). Master **tidak ditimpa**.
- **Kecocokan bagian:** pratinjau per bagian menampilkan `cocokMaster` = jumlah personel Aktif yang `unit_kerja`-nya cocok. Nilai 0 → peringatan `bagian_tanpa_personel_master` (risiko penamaan, § 9).

`harap = bagianBaru.bagianBerubah.formasiBaru.formasiBerubah.formasiSama.personelBerubah.personelSama.peringatan.galat` (regex `^\d{1,5}(\.\d{1,5}){8}$`). Sidik = SHA-256 berkas.

`POST /impor?mode=pratinjau|simpan[&sheet=][&sidik=&harap=]` (kueri lain → 400):
1. `need(R)`, `need(M)`, dan untuk `mode=simpan` juga `need(U)`, **sebelum** `readSingleFile` (**R5**).
2. `readSingleFile(..., maxBodyBytes: BODY_LIMITS.SUMDA_ABSEN_IMPOR, maxFileBytes: 10 MB, maxFiles: 2)`, nama `SAFE_NAME` `.xlsx`.
3. **Pratinjau** tidak menulis DB. Respons: `{sidik, harap, sheets:{dibaca,diabaikan}, kolom, ringkasan:{baris,slot,terisi,lowong,bagianBaru,bagianBerubah,formasiBaru,formasiBerubah,formasiSama,formasiTidakAdaDiBerkas,bagianTidakAdaDiBerkas,personelBerubah,personelSama,selisih,peringatan,galat}, bagian:[≤200 {nama,namaSingkat,urutan,dsp,jabatan,status,cocokMaster}], formasiTidakAdaDiBerkas:[≤200], perubahanMaster:[≤50], selisih, peringatan, galat, …Terpotong}`.
4. **Simpan:** sidik berbeda → 409 `berkas_berubah`; `galat > 0` → 409 `impor_bergalat` (**R6**). Lalu satu transaksi:
   - `SET LOCAL statement_timeout='10s'` → advisory lock `sdl_sumda_absen_formasi`;
   - klasifikasi ulang dengan urutan kunci bagian `FOR UPDATE` → formasi `FOR UPDATE` → personel `FOR UPDATE ORDER BY id`;
   - `harap` berbeda → 409 `pratinjau_kedaluwarsa`;
   - INSERT bagian/formasi baru (`unnest`); UPDATE yang berubah `WHERE id=x.id AND version=x.v` (jumlah baris kurang → 409 `pratinjau_kedaluwarsa`);
   - UPDATE personel `status_penugasan`, `jabatan_lama`, `version+1`, `updated_by`, `updated_at`;
   - audit per personel `subbagsumda.personel.absen_impor {fields, version}` (subject `subbagsumda.personel`, tidak masuk `AKTIVITAS_EVENT` dashboard) + ringkasan `subbagsumda.absen.impor {angka}`.

#### 1.4 Master Personel (`personel.js`, aditif, K3)

- `FIELD_INPUT` + `statusPenugasan`, `jabatanLama` (`:114–118`).
- `KOLOM_ABSEN` di luar `KOLOM_ISIAN`, digabung ke `KOLOM_TULIS` (`:129–134`, T18).
- `FIELD_R5H52` + helper R12 (`:181–189`): `statusPenugasan = namaRapat(teks(…,0,30))`, `jabatanLama = namaRapat(teks(…,0,200))`.
- `KOLOM_DAFTAR = KOLOM + p.status_penugasan, p.jabatan_lama`, **hanya** untuk `GET /` (`:338–340`). `KOLOM_DETAIL` + kedua kolom (`:230–237`).
- `mapPersonel` menambah kedua kunci hanya bila kolomnya ada (`Object.hasOwn`), sehingga alert dan dashboard tidak berubah (T17).
- Audit PATCH otomatis mencatat nama field (`:405`).
- **Impor R5H33 tidak diubah** (T11, **R12**).
- **`src/cli/seed-bagrenmin.js`:** `subbagsumda.absen.read`/`.manage` untuk op/staf/kasubbag (`:61–63`), `.read` untuk kabag (`:67`).

### 2. Dampak kontrak API

- **Endpoint lama tidak berubah**, kecuali perubahan aditif yang dicatat. Ini berlaku untuk 142 endpoint beku, registry Sumda, dan dashboard.
- **Aditif:**
  - `GET /subbagsumda/personel` dan `GET /personel/:id`, serta respons `POST`/`PATCH`: + `statusPenugasan`, `jabatanLama` (string, `''` = kosong);
  - `POST`/`PATCH /personel[/:id]`: kunci opsional baru dengan batas 30/200 dan teks tanpa kendali/Cf; pada PATCH, kunci yang absen = nilai lama;
  - `/pensiun/alert`, `/dashboard`, dan impor R5H33 **tidak** berubah.
- **Endpoint baru:** 13 rute `/api/v1/subbagsumda/absen` (§ 1.2), termasuk `/capabilities` yang tidak ada di dokumen rilis (**R14**).
- **`apps/backend-express/docs/API-CONTRACT.md`:** bagian baru "## R5H52 — Subbagsumda: Absen tahap 1 (nominatif per bagian, Gabungan, formasi/DSP jabatan) (2026-12-xx, EXPRESS SAJA)", disisipkan **sebelum § R5H51** (`:2514`, urutan terbaru di atas). Isinya:
  - tabel rute dan hak;
  - bentuk respons;
  - kueri yang diterima;
  - kode galat:
    - 409: `bagian_ganda`, `nama_singkat_ganda`, `jabatan_ganda`, `bagian_berisi`, `version_conflict`, `urutan_tidak_lengkap`, `berkas_berubah`, `pratinjau_kedaluwarsa`, `impor_bergalat`;
    - 400: `sheet_nominatif_tidak_ada`, `sheet_tidak_ditemukan`, `kolom_wajib_hilang`, `kolom_ganda`, `bukan_xlsx`, `one_file_required`, `invalid_file_type`;
    - 413: `terlalu_banyak`, `file_too_large`;
    - 405: `HEAD /unduh`;
  - kode galat/peringatan baris impor;
  - event audit + metadata daftar putih (K12).
- **Paragraf rollback** (§ 3). Ditambah catatan aditif di § R5H27 (`:1655`) dan § R5H33 (`:1990`): dua kolom Master, dan bahwa impor R5H33 tidak mengenalinya.
- **Golden harness:** tidak ada kasus `/subbagsumda/personel*` (T26), jadi field aditif tidak mengubah golden. Yang berubah hanya `admin/127` dan `admin/128` (+2 permission) → **direkam ulang oleh pemilik**.

### 3. Rollback (image Express sebelum R5H52 di atas skema 102)

"Kembali ke Go" tidak relevan: Go pensiun dan Caddy tidak punya jalur per prefix. Rollback = men-deploy ulang image dan checkout sebelum R5H52.

| Bagian | Perilaku image lama di atas skema 102 |
|---|---|
| Start | Normal. `verify()` hanya memeriksa MANIFEST milik image itu (`src/migrations/index.js:275–286`) |
| `/api/v1/subbagsumda/absen*` | 404 (tidak ada mount) |
| Master `POST` | Kolom baru terisi DEFAULT `''`. Kunci `statusPenugasan`/`jabatanLama` dari frontend baru → 400 `invalid_body` (frontend ikut dikembalikan) |
| Master `PATCH` | `KOLOM_TULIS` lama tidak menyentuh kedua kolom, jadi **isinya tetap**. Impor R5H33 lama juga tidak menyentuhnya. Frontend baru mengirim kedua kunci → 400 `invalid_body`, jadi **frontend wajib ikut di-rollback** (review D4) |
| Tabel `sdl_sumda_absen_*`, permission, grant | Diam, data utuh. Permission tampil di katalog admin tanpa pemakai |
| Maju lagi | Tidak ada yang hilang. Penempatan dihitung saat dibaca (K13), jadi tidak ada status yang basi |

Tidak ada migrasi balik.

### 4. Migrasi `db/migrations/102_sumda_absen.sql`

```sql
-- R5H52 (2026-12-12): Subbagsumda — Absen tahap 1 (nominatif per bagian, Gabungan, formasi/DSP jabatan).
-- Dokumen: docs/R5H52-SUMDA-ABSEN.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
-- (1) Dua kolom Master Personel (K3): ADD COLUMN ber-DEFAULT konstan '' (tanpa penulisan ulang tabel, PG >= 11).
--     Penjaga safety.js memecah klausa ALTER per koma: tanpa CHECK berkoma di sini.
-- (2) Formasi (K7, K10): bagian (nama = kunci cocok ke unit_kerja Master, nama singkat = nama sheet unduhan, urutan) dan
--     jabatan per bagian (DSP 0-999, nivelering, urutan). Tanpa isi awal: dibangun lewat impor atau input manual.
--     Nama disimpan RAPAT (spasi tunggal, tanpa spasi tepi; dirapikan aplikasi, ditegakkan CHECK), sehingga indeks unik
--     lower(nama) = unik tanpa peka huruf dan spasi. Panjang mengikuti kolom Master (unit_kerja/jabatan 200, nivelering 100).
-- (3) Dua permission + grant ke role BagRenmin yang SUDAH ADA (pola 083); seed-bagrenmin membawa hak yang sama.
-- Prinsip K13 (K43 R5H30): hanya STRUKTURAL. Penempatan slot (K1), keadaan baris, dan aturan impor (K2) dihitung Express.
-- Tanpa CASCADE. Penjaga safety.js menolak substring "UPDATE ": FK tanpa klausa ON-UPDATE, deskripsi tanpa kata itu.
-- Nomor 102: 101 = R5H51 (terakhir di main), 079 dicadangkan R5H15.

ALTER TABLE sdl_sumda_personel
  ADD COLUMN status_penugasan VARCHAR(30) NOT NULL DEFAULT '',
  ADD COLUMN jabatan_lama VARCHAR(200) NOT NULL DEFAULT '';

CREATE TABLE sdl_sumda_absen_bagian (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 nama VARCHAR(200) NOT NULL CHECK (length(nama) BETWEEN 2 AND 200
   AND nama = btrim(regexp_replace(nama, '\s+', ' ', 'g'))),
 -- Nama sheet Excel yang sah (T14): tanpa [ ] : * ? / \, tidak diawali/diakhiri petik, bukan nama cadangan.
 nama_singkat VARCHAR(31) NOT NULL DEFAULT '' CHECK (nama_singkat = btrim(nama_singkat)
   AND length(translate(nama_singkat, '[]:*?/' || chr(92), '')) = length(nama_singkat)
   AND left(nama_singkat, 1) <> '''' AND right(nama_singkat, 1) <> ''''
   AND lower(nama_singkat) NOT IN ('gabungan', 'history')),
 urutan INTEGER NOT NULL DEFAULT 0 CHECK (urutan BETWEEN 0 AND 9999),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX sdl_sumda_absen_bagian_nama_uq ON sdl_sumda_absen_bagian(lower(nama));
CREATE UNIQUE INDEX sdl_sumda_absen_bagian_singkat_uq ON sdl_sumda_absen_bagian(lower(nama_singkat)) WHERE nama_singkat <> '';
CREATE INDEX sdl_sumda_absen_bagian_urutan_idx ON sdl_sumda_absen_bagian(urutan, lower(nama));

CREATE TABLE sdl_sumda_absen_formasi (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 bagian_id UUID NOT NULL REFERENCES sdl_sumda_absen_bagian(id) ON DELETE RESTRICT,
 jabatan VARCHAR(200) NOT NULL CHECK (length(jabatan) BETWEEN 1 AND 200
   AND jabatan = btrim(regexp_replace(jabatan, '\s+', ' ', 'g'))),
 nivelering VARCHAR(100) NOT NULL DEFAULT '' CHECK (nivelering = btrim(nivelering)),
 -- K10: DSP 0 boleh (jabatan tercatat tanpa slot).
 dsp SMALLINT NOT NULL CHECK (dsp BETWEEN 0 AND 999),
 urutan INTEGER NOT NULL DEFAULT 0 CHECK (urutan BETWEEN 0 AND 99999),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- K10: jabatan unik per bagian tanpa peka huruf/spasi (nama tersimpan rapat, CHECK di atas).
CREATE UNIQUE INDEX sdl_sumda_absen_formasi_jabatan_uq ON sdl_sumda_absen_formasi(bagian_id, lower(jabatan));
CREATE INDEX sdl_sumda_absen_formasi_urutan_idx ON sdl_sumda_absen_formasi(bagian_id, urutan);

INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagsumda.absen.read', 'Lihat nominatif Absen per bagian, Gabungan, dan formasi DSP jabatan Subbagsumda'),
 ('subbagsumda.absen.manage', 'Kelola formasi dan DSP jabatan Absen serta impor Excel nominatif bulanan')
ON CONFLICT (permission_key) DO NOTHING;

-- K4: diberikan ke role BagRenmin yang SUDAH ADA. Pada database baru role belum ada saat migrasi
-- berjalan; seed-bagrenmin Express membawa permission yang sama.
INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key
  FROM sdl_roles r
  JOIN (VALUES
    ('br_op_subbagsumda', 'subbagsumda.absen.read'),
    ('br_op_subbagsumda', 'subbagsumda.absen.manage'),
    ('br_staf_subbagsumda', 'subbagsumda.absen.read'),
    ('br_staf_subbagsumda', 'subbagsumda.absen.manage'),
    ('br_kasubbagsumda', 'subbagsumda.absen.read'),
    ('br_kasubbagsumda', 'subbagsumda.absen.manage'),
    ('br_kabagrenmin', 'subbagsumda.absen.read')
  ) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
```

**Penjaga dan MANIFEST:**
- **`src/migrations/index.js`:** tambah setelah `:168`:
  ```js
  // R5H52: Absen tahap 1 — formasi bagian/jabatan (DSP), dua kolom Master (ADD COLUMN), permission absen.
  'sql/102_sumda_absen.sql',
  ```
- **`src/migrations/safety.js`:** `REVIEWED_ALTERS` (`:186–219`) tambah `'sql/102_sumda_absen.sql': ['SDL_SUMDA_PERSONEL']` dengan komentar "R5H52 K3: dua kolom Master (ADD COLUMN ber-DEFAULT konstan, tanpa CHECK)". `REVIEWED_STATEMENTS` dan daftar tabel berkas tidak berubah (tidak ada lampiran).
- **`test/migrations.test.js`:** kasus baru "R5H52 102" (pola 085 `:584–609` + 089 `:360–385`):
  - lolos `migrationSafetyIssue`;
  - setiap pernyataan cocok `^(ALTER TABLE SDL_SUMDA_PERSONEL ADD COLUMN |CREATE TABLE SDL_SUMDA_ABSEN_|CREATE (UNIQUE )?INDEX SDL_SUMDA_ABSEN_|INSERT INTO SDL_PERMISSIONS\(|INSERT INTO SDL_ROLE_PERMISSIONS\()`;
  - tepat satu ALTER dengan kolom `['STATUS_PENUGASAN','JABATAN_LAMA']`, keduanya `DEFAULT ''` dan tanpa `NOW(`/`GEN_RANDOM`;
  - token `SDL_` hanya `SUMDA_ABSEN_*|SUMDA_PERSONEL|USERS|PERMISSIONS|ROLES|ROLE_PERMISSIONS`;
  - tanpa `CASCADE`/`UPDATE `/`DELETE FROM`/`DROP `;
  - nama indeks unik;
  - `…_BAGIAN_NAMA_UQ` dan `…_FORMASI_JABATAN_UQ` ada;
  - kunci permission persis dua; pasangan grant persis tujuh;
  - kasus negatif ditolak: `ALTER TABLE sdl_sumda_personel DROP COLUMN jabatan_lama`, `ALTER TABLE sdl_sumda_personel ADD COLUMN x TEXT, DROP CONSTRAINT y`, `ALTER TABLE sdl_sumda_karier ADD COLUMN x TEXT`, FK `ON UPDATE CASCADE`.
- **Test seed:** "R5H52: seed-bagrenmin membawa grant absen yang sama dengan 102" (pola `:419–426`).
- **Gladi:**
  - salinan DB dev → `--migrate` dua kali (kedua kalinya no-op) → verify r5h27/r5h33/r5h52;
  - `pg_dump` produksi → database sementara oleh pemilik, karena `ssh` diblokir untuk saya;
  - ADD COLUMN ber-DEFAULT konstan hanya memegang kunci sesaat atas `sdl_sumda_personel`.
- **Deploy: ☑ Izinkan migrasi.**

### 5. Otorisasi

- **Engine:** bukan Engine A (`access/policy`) dan bukan Engine B (`unitwork.permit`). Dipakai pola Subbagsumda `permit(pool)` → `PERMIT_SQL` (`umum.js:11–13, 38–47, 94–100`), turunan pola R5H11 (`subbagren/progar.js:71`).
  - **Kaitan dengan A:** pola ini sama-sama mensyaratkan `permission_key` (Engine B tidak memakainya).
  - **Beda dengan A:** tidak memakai scope, klasifikasi, maupun syarat status dokumen.
  - **Kaitan dengan B:** tidak ada.
  - Keputusan diambil seluruhnya di satu `SELECT EXISTS`, **sebelum** data atau body dibaca:
    - user aktif dan `NOT must_change_password`;
    - anggota unit `subbagsumda`;
    - grant belum dicabut atau kedaluwarsa;
    - role aktif dan bukan superadmin, ditambah `NOT EXISTS` user-role superadmin;
    - `role_permissions` memuat permission yang diminta.
- **Guard router:** `requireOperational` (`app.js:117`). Superadmin 403 (termasuk GET), `must_change_password` 403, CSRF + Origin untuk semua non-GET termasuk multipart.
- **Scope/klasifikasi:** tidak dipakai (K4). Semua data Absen berstatus biasa, dan grant tidak menyaring baris, sama dengan Master R5H27 K2.
- **Bukti filter di SQL:** penempatan, saringan (`bagian`, `pangkat`, `keadaan`, `tanda`, `status`, `q`), hitungan, ringkasan, dan paginasi semuanya ada di `WHERE`/`GROUP BY`/`LIMIT` atas CTE `penempatanSql`. JS hanya memetakan baris. **Tidak ada penyaringan setelah SELECT.** Komentar berkas `absen-tempat.js` menegaskan: bila kelak ada visibilitas per bagian, predikatnya wajib masuk CTE `p`/`s`, bukan disaring di JS.
- **Matriks:**

| Hak | Permission | Role seed | Rute |
|---|---|---|---|
| R | `subbagsumda.absen.read` | op, staf, kasubbag, kabag | `GET /bagian`, `/`, `/unduh`, `/formasi` |
| M | `subbagsumda.absen.manage` | op, staf, kasubbag | mutasi `/formasi/*`; impor pratinjau = R ∧ M |
| U | `subbagsumda.personel.update` (lama) | op, staf, kasubbag | impor **simpan** = R ∧ M ∧ U (selalu, sebelum body, **R5**); PATCH Master dua kolom baru (tetap U saja) |
| — | — | Superadmin | 403 di semua rute |

- `absen.read` tidak diturunkan dari `personel.read`, dan sebaliknya (K4).
- **Id silang:**
  - `PATCH /formasi/jabatan/:id` tidak menerima `bagianId`;
  - `/formasi/urutan` menuntut himpunan id persis milik bagian itu (409);
  - UUID tidak sah → 404 (`idParam`).
- **Data sensitif:** status penugasan, jabatan lama, nama, dan NRP/NIP tidak masuk audit, log, maupun badan galat (K12). `EXTRA_GALAT` (`umum.js:49`) tidak diperluas.

### 6. Berkas dibuat / diubah

**Backend** (`apps/backend-express/`, kecuali migrasi):
- **Baru:**
  - `../../db/migrations/102_sumda_absen.sql`;
  - `src/modules/subbagsumda/absen.js`, `absen-tempat.js`, `absen-urai.js`, `absen-impor.js`.
- **Diubah:**
  - `src/app.js` (import + mount);
  - `src/modules/subbagsumda/personel.js` (§ 1.4);
  - `src/http/xlsx-baca.js` (`bacaXlsxBanyak` aditif);
  - `src/http/payload.js` (`BODY_LIMITS.SUMDA_ABSEN_IMPOR`, R4);
  - `src/cli/seed-bagrenmin.js`;
  - `src/migrations/index.js`, `src/migrations/safety.js`;
  - `test/migrations.test.js`.
- **Uji unit baru:**
  - `test/sumda-absen-hak.test.js` (pool tiruan, pola `sumda-rutin-hak.test.js:17–46`): tanpa R → 403 tanpa query data; impor tanpa M atau tanpa U (simpan) → 403 sebelum body; `HEAD /unduh` 405 tanpa query;
  - `test/sumda-absen-urai.test.js`: deteksi sheet, aturan bagian kosong, DSP mengabaikan `LEBIH`/`DI LUAR FORMASI`, Gabungan + sheet lain, urutan bagian, nivelering berbeda, batas;
  - `test/xlsx-baca-banyak.test.js`: sharedStrings di-inflate sekali, anggaran bersama, target ganda dibuang.

**Uji integrasi:**
- **Baru:** `verify/r5h52-sumda-absen.js`, `security/scenarios/r5h52.js`.
- **Diubah:** `security/index.js` (import + `['x31_r5h52_sumda_absen_guard', verifyR5H52SumdaAbsen]` setelah `:136`).

**Frontend** (`apps/frontend/src/`, mengikuti `docs/DESIGN-BRIEF.md` dan referensi pemilik di `design/`):
- **Baru:**
  - `SumdaAbsenR5H52.tsx`: tab Per Bagian, Gabungan, Formasi (DSP), Impor. Dua tab terakhir hanya tampil bila `canManage`.
  - `SumdaAbsenImporR5H52.tsx`: cetakan `SumdaKendaraanImporR5H46.tsx`.
  - `SumdaR5H52.css`.
- **`App.tsx`:**
  - modul `{id:'absen',title:'Absen',icon:'users',…}` setelah `pensiun` (`:196`);
  - `sumdaSubs.sdm.modules` + `'absen'` (`:82`);
  - sidebar `['MENU UTAMA',['personel','pensiun','absen']]` (`:658`);
  - cabang render `unit.id==='sumda'&&chosenModule?.id==='absen'` (sekitar `:694`, pola KGB/Satyalancana dengan `tab`/`onTab`, `sub:'sdm'`).
- **`SumdaPersonelR5H27.tsx`:**
  - tipe `Personel` (`:39`) + dua field;
  - baris detail "Status (penugasan)" dan "Jabatan lama" (`:434–449`);
  - `ISIAN_KOSONG` (`:511–516`);
  - dua isian teks di "Data kepegawaian lainnya" (`:645–673`, maxLength 30/200).
- **Pola tampilan:**
  - tabel serapat spreadsheet; NRP/NIP dan DSP berangka tabular;
  - lencana Keadaan kecil (Lowong redup, Lebih peringatan, Di luar formasi info), tanpa kartu;
  - di 390 px tabel bergulir horizontal dengan kolom Nama lengket;
  - urutan formasi lewat tombol naik/turun yang memanggil `/formasi/urutan`;
  - saran jabatan dari `GET /formasi.saran`.

**Dokumen:**
- `apps/backend-express/docs/API-CONTRACT.md` (§ 2);
- `apps/backend-express/docs/DEVIATIONS.md` **C33**: T11–T34 + R yang disetujui, **ditulis sebelum kode**, beserta baris tabel perubahan kontrak;
- `docs/R2D5-SECURITY-TESTS.md` (x31, 52/52);
- `apps/backend-express/docs/MIGRATION-PLAN.md` (daftar domain `:16`: "R5H52 Absen tahap 1", migrasi 049–102);
- dokumen ini;
- CLAUDE.md, **dengan izin pemilik** (R21).

### 7. Pengujian

#### 7.1 `verify/r5h52-sumda-absen.js`

Data uji memakai bagian berawalan `UJI-R5H52 ` dan personel `awalanUji('52')`/`nrpUji` (`verify/sumda-nomor-uji.js`). Data dihapus di awal dan akhir dengan urutan anak dulu: formasi, lalu bagian, lalu personel uji.

Semua perbandingan dilakukan **per bagian uji**, karena DB dev berisi Master sungguhan. Satu oracle JS kecil di verify menghitung penempatan yang diharapkan dari data uji, lalu dibandingkan dengan keluaran SQL.

- **A. Hak dan bentuk:**
  - capabilities per akun seed (op/staf/kasubbag penuh; kabag `canManage:false`, `canImport:false`; akun Binfung semua `false`; Superadmin 403);
  - kunci kueri/body asing → 400; `size` di luar `{5,10,50,100}` → 400.
- **B. Penempatan K1:**
  - jabatan DSP 2 dengan tiga personel (KOMBES, AKBP, AKBP bernama A/B) → slot 1 KOMBES, slot 2 AKBP "A", **Lebih** AKBP "B";
  - DSP 3 dengan satu personel → dua **Lowong**;
  - DSP 0 → semua Lebih;
  - personel berjabatan di luar formasi bagian itu → **Di luar formasi** di akhir bagian;
  - bagian Master tanpa formasi → kelompok `tanpa-formasi`;
  - personel Tidak aktif atau terarsip tidak tampil;
  - pencocokan `"  uji-r5h52   bagian a "` ↔ `UJI-R5H52 BAGIAN A` dan NBSP;
  - PNS di bawah Polri dalam jabatan yang sama;
  - pangkat tak dikenal di urutan terakhir;
  - tie-break nama, lalu id.
- **C. Ringkasan:**
  - `/bagian` per bagian = hitungan baris `/?bagian=` per keadaan;
  - jumlah seluruh `/bagian` + `tanpaFormasi` = `ringkasan` Gabungan (global);
  - `total` mengikuti saringan, `ringkasan` tidak.
- **D. Saringan Gabungan:**
  - `pangkat`, `keadaan`, `tanda`, `status=ada|kosong`, `q` (nama/NRP/NIP/jabatan, `%`/`_` di-escape);
  - paginasi stabil antarhalaman (tanpa baris ganda atau hilang);
  - urutan bagian → urutan jabatan → pangkat.
- **E. Formasi:**
  - CRUD bagian/jabatan; `version_conflict`;
  - `bagian_ganda`/`jabatan_ganda` beda huruf/spasi; `nama_singkat_ganda`; nama singkat `A:B`/`'X`/`Gabungan` → 400;
  - DSP −1/1000/`"5"` → 400; DSP 0 boleh;
  - hapus bagian berisi → 409 `bagian_berisi`;
  - `/formasi/urutan` lengkap → urutan baru + `version+1`; tidak lengkap atau id bagian lain → 409;
  - dua PATCH serentak dengan `version` sama → tepat satu 409.
- **F. Unduh:**
  - `?bagian=` → satu sheet; semua → `Gabungan` + per bagian dengan nama sheet unik ≤ 31 karakter (dua bagian ber-nama singkat sama dipotong → akhiran);
  - kepala 11 kolom + `KEADAAN`; `URUTAN PANGKAT` = `sort_order+12`; lowong = 0;
  - nama `=1+1` tersimpan sebagai `inlineStr` tanpa awalan `'` dan tanpa `<f>`;
  - audit `export` ada; `HEAD` 405 tanpa audit.
- **G. Impor** (berkas sintetis `buildXlsx` meniru T1: beberapa sheet + `REKAP X` + `KELUAR-MASUK`, satu baris BAGIAN kosong ala SI PROVOS, sheet ber-kolom ekstra ala LUAR STRUKTUR):
  - pratinjau tidak menulis DB (hitung baris tabel + audit);
  - formasi baru/berubah/sama; jabatan dan bagian formasi yang tidak ada di berkas dilaporkan, **tidak dihapus**;
  - sheet REKAP/KELUAR-MASUK diabaikan; bagian kosong diisi sesuai R10;
  - urutan bagian sesuai R9; DSP tidak menghitung baris `KEADAAN=LEBIH`;
  - NRP ganda isi sama → diterapkan sekali; isi beda → peringatan, tidak diterapkan;
  - NRP tak dikenal; personel Tidak aktif → peringatan;
  - selisih bagian/jabatan/nivelering dilaporkan, dan Master `unit_kerja`/`jabatan`/`nivelering` **tidak berubah** (dibaca langsung dari DB);
  - **hanya** `status_penugasan`/`jabatan_lama` (+`version`) yang berubah; sel kosong tidak menghapus;
  - `sidik` beda → `berkas_berubah`; `harap` basi → `pratinjau_kedaluwarsa`; berkas bergalat → simpan 409 `impor_bergalat`;
  - `Gabungan` + sheet lain → Gabungan diabaikan; `sheet=Gabungan` memaksa;
  - **round-trip:** unduhan semua diimpor ulang → `formasiBerubah=0`, `formasiBaru=0`, `personelBerubah=0`;
  - audit per personel hanya `{fields,version}`.
- **H. Pembanding lokal (opsional):** `SDL_R5H52_XLSX=<path DESEMBER>` → **pratinjau saja**, `ringkasan.slot === 4394`, `terisi === 2973`, `lowong === 1421`. `SDL_R5H52_GABUNGAN=<path>` mencetak angka Gabungan (diharapkan 4.367, **R19**). Berkas tidak pernah di-commit.
- **M. Master:**
  - POST/PATCH dua kolom; PATCH tanpa kunci mempertahankan nilai (R12);
  - batas 30/200; Cf/bidi/NUL → 400;
  - audit PATCH berisi nama field tanpa nilai;
  - `GET /personel` dan `/:id` memuat kedua kunci; `/pensiun/alert` dan `/dashboard` **tidak** (T17);
  - impor R5H33 tidak mengubah kedua kolom.
- **K. Audit:** regex pada `sdl_audit_events.metadata` untuk `subject_type IN ('subbagsumda.absen','subbagsumda.personel')` sejak mulai uji: tanpa nama uji, NRP uji, nilai status penugasan, jabatan lama, maupun nama jabatan.

#### 7.2 Skenario `x31_r5h52_sumda_absen_guard` (`security/scenarios/r5h52.js`)

Role uji terisolasi `br_r5h52_penuh` (R+M+U+`personel.read`), `br_r5h52_kelola` (R+M), `br_r5h52_baca` (R), `br_r5h52_m` (M saja). Akun luar unit memakai grant `subbagren`. CAPTCHA dimundurkan seperti `r5h46.js:58–59`.

- **Guard:**
  - anonim 401 di semua rute;
  - Superadmin 403 termasuk GET dan app demo `demoSuperadminWorkspace`;
  - `must_change_password` 403;
  - grant unit lain dan tanpa keanggotaan unit → 403, capabilities semua `false`;
  - semuanya tanpa jejak audit maupun baris baru.
- **Matriks:**
  - R saja → semua mutasi dan `/impor` 403;
  - M tanpa R → GET dan impor 403;
  - R+M tanpa U → pratinjau 200, **simpan 403 sebelum body**: body 11 MB > `SUMDA_ABSEN_IMPOR` tetap menghasilkan **403, bukan 413**. Ini juga berlaku walau berkas tidak mengubah Master (R5);
  - `absen.manage` saja tidak bisa `PATCH /personel` (403).
- **CSRF/Origin:** POST/PATCH/DELETE JSON dan multipart impor (tanpa token / Origin asing → 403).
- **Masukan jahat:**
  - kunci asing, `__proto__`/`constructor`;
  - bidi/zero-width/NUL di nama bagian, jabatan, status penugasan;
  - DSP di luar rentang atau string; UUID palsu → 404; versi basi → 409 tanpa detail pg;
  - `q` wildcard; kueri `keadaan`/`status` asing → 400.
- **Berkas berbahaya** (pola x29): bukan zip, terpotong, terenkripsi, zip bom jujur/berbohong, DTD/entity, titik kode, relasi keluar folder, > 10.000 baris → 413, > 64 kolom, `.xlsm`, field/kueri asing. Semuanya tanpa jejak.
- **Unduh:** `Content-Disposition` aman, `nosniff`, `no-store`, sheet tanpa `<f>`, `HEAD` 405 tanpa audit.
- **Pencabutan:** grant kedaluwarsa, role nonaktif, grant dicabut, permission dicabut, `must_change_password` → seketika 403.
- **Audit:** tanpa nama/NRP/status penugasan/jabatan lama.
- **Hitungan suite:** 51 → **52/52**.

#### 7.3 Uji mutasi (dijalankan lalu dibatalkan, hasil dicatat di C33)

| Mutasi | Harus merah |
|---|---|
| Buang `need(U)` pada `mode=simpan` | **x31** (matriks R+M tanpa U) + `sumda-absen-hak.test.js` |
| Pindahkan `need(M)` sesudah `readSingleFile` | x31 (413 menggantikan 403) + uji unit hak |
| Buang `need(R)` di `GET /` | x31 + uji unit hak |
| Impor menulis `jabatan`/`unit_kerja` Master | verify G |
| DSP ikut menghitung baris `KEADAAN=LEBIH` | verify G (round-trip) + uji urai |
| Urutan slot `lower(nama)` sebelum pangkat | verify B |
| `KOLOM` (bukan `KOLOM_DAFTAR`) memuat kolom baru | verify M (alert/dashboard) |
| Saringan `keadaan` dipindah ke JS setelah `LIMIT` | verify D (total/paginasi) |

#### 7.4 Regresi dan browser

- `npm test` (migrasi, seed, unit baru) dan `node --check` pada berkas yang berubah.
- `npm run verify`.
- Verify r5h27, r5h33 (impor Master tidak berubah), r5h37, r5h42 (audit `fields` PATCH tepat, `:272`), r5h39, r5h40 (penulis kolom Master lain), r5h32.
- `bash scripts/security-test-express.sh` → 52/52.
- Frontend `npm run build`.
- **Browser** (HTTPS, akun seed setelah ganti password; desktop 1440 dan 390 px, playwright `--browser=msedge`):
  - op: impor berkas DESEMBER dummy (pratinjau → simpan), Per Bagian, Gabungan + saringan, kelola formasi, unduh;
  - kabag: hanya-baca, tab Formasi/Impor tersembunyi;
  - Master: isian Status (penugasan) dan Jabatan lama.
- **Harness golden:** `admin/127`–`128` direkam ulang oleh pemilik. Tidak ada kasus lain yang berubah (T26).

### 8. Urutan kerja (satu irisan tuntas: route → authz → handler → test)

1. DEVIATIONS **C33** (T11–T34 + R yang disetujui), **sebelum kode**.
2. Migrasi 102 + MANIFEST + `safety.js` + `test/migrations.test.js` + `seed-bagrenmin.js` + test seed → `npm test` hijau → gladi di salinan dev.
3. Master aditif (`personel.js`) → verify M + regresi r5h27/r5h33/r5h37/r5h42.
4. `absen-tempat.js` + `absen.js` baca (`/capabilities`, `/bagian`, `/`) + mount + `sumda-absen-hak.test.js` → verify A–D.
5. Formasi CRUD + `/formasi/urutan` → verify E.
6. `/unduh` (+ HEAD 405) → verify F.
7. `bacaXlsxBanyak` + `absen-urai.js` + uji unitnya → `absen-impor.js` → verify G–H (termasuk round-trip dan pembanding lokal).
8. Skenario x31 + uji mutasi § 7.3.
9. Frontend: 2–3 arah wireframe untuk persetujuan pemilik (DESIGN-BRIEF Proses) → halaman Absen → Impor → isian Master → `npm run build` → browser 1440/390.
10. Dokumen: API-CONTRACT, R2D5, MIGRATION-PLAN, dokumen rilis; CLAUDE.md setelah izin pemilik.
11. `/verifikasi`, lalu `/review`.

### 9. Risiko dan keputusan baru untuk pemilik (dengan rekomendasi)

| # | Hal | Rekomendasi |
|---|---|---|
| R1 | Angka `URUTAN PANGKAT` untuk PNS di Excel belum diketahui (T15) | Urut dalam jabatan: Polri dulu (`sort_order+12`), lalu PNS golongan tertinggi (IV/e → I/a). Kolom unduhan untuk PNS dikosongkan sampai pemilik mengirim contoh baris PNS dari Excel |
| R2 | Netralisasi rumus `= + - @ → '` di unduhan (dokumen rilis) | **Tidak dipakai untuk .xlsx.** Sel teks ditulis `inlineStr` dan tidak pernah dijalankan; awalan `'` justru masuk ke isi sel dan merusak impor ulang (T12). Dibuktikan x31 (tanpa `<f>`) |
| R3 | Unduhan memuat baris Lebih/Di luar formasi tanpa penanda, sehingga impor ulang menggelembungkan DSP | Tambah kolom ke-12 **`KEADAAN`** di kanan (11 kolom Excel tetap persis di depannya). Impor tidak menghitung baris `LEBIH`/`DI LUAR FORMASI` ke DSP |
| R4 | Batas berkas 10 MB (dokumen rilis) atau 5 MB (batas Sumda yang ada) | **10 MB**: batas baru `BODY_LIMITS.SUMDA_ABSEN_IMPOR` (10 MB + 64 KB), karena berkas Gabungan contoh 7,9 MB (T22). Berkas DESEMBER (0,6 MB) tetap jalur utama. Anggaran inflate 40 MB dan batas 10.000 baris tidak berubah |
| R5 | Hak U saat simpan: selalu, atau hanya bila ada perubahan Master | **Selalu**, diperiksa sebelum body dibaca. Lebih sederhana dan tidak membaca berkas sebelum hak diputus. Ketiga role seed pemegang M juga memegang U |
| R6 | Impor dengan galat baris | **Simpan ditolak** (409 `impor_bergalat`), karena DSP parsial merusak formasi. Peringatan tidak memblokir |
| R7 | Sel STATUS/JABATAN LAMA kosong | **Tidak menghapus** nilai tersimpan (pola K30 R5H33). Pengosongan lewat formulir Master. Alternatifnya "kosong = hapus" bila penugasan memang berakhir setiap bulan; mohon dipilih |
| R8 | Lingkup "formasi tidak ada di berkas" | Dihitung hanya untuk **bagian yang ada di berkas**. Bagian formasi yang tidak ada di berkas dilaporkan terpisah. Impor satu sheet tidak membanjiri laporan |
| R9 | Urutan bagian (T28) | `URUTAN BAGIAN` dari berkas. Bagian tanpa nomor (ANJAK, LUAR STRUKTUR) ditaruh sesudah nomor terbesar, menurut urutan sheet. Bisa diubah manual di tab Formasi |
| R10 | BAGIAN kosong (SI PROVOS) | Diisi dari satu-satunya nilai BAGIAN di sheet itu; selain itu dari tetangga atas dan bawah yang sama; selain itu galat |
| R11 | Berkas memuat `Gabungan` **dan** sheet per bagian (termasuk unduhan sistem) | Sheet per bagian yang dipakai dan Gabungan diabaikan (peringatan). `?sheet=Gabungan` memaksa |
| R12 | Impor `DATA KGB DAN SL` (R5H33) mengenali STATUS/JABATAN LAMA (dokumen rilis) | **Tidak diubah.** `STATUS` di sana berarti status pernikahan (T11). Kedua kolom diisi lewat formulir Master dan impor Absen |
| R13 | Panjang nama bagian (dokumen rilis ≤ 120) dan nivelering (≤ 20) | **200 dan 100**, sama dengan kolom Master (T16) |
| R14 | Endpoint di luar daftar dokumen rilis | Tambah `GET /absen/capabilities` dan `saran.jabatan` di `GET /formasi` (tanpa bergantung pada `personel.read`) |
| R15 | NRP cocok dengan personel Tidak aktif | Peringatan, **tidak diterapkan** |
| R16 | NRP berulang (data dummy: 50 NRP untuk 2.973 baris) | Isi sama → diterapkan sekali; isi berbeda → peringatan, tidak diterapkan (K2). Pratinjau data dummy akan penuh peringatan; itu sesuai harapan |
| R17 | Audit unduhan (berisi nama dan NRP) | Audit `export {jumlah, semua}` **sebelum** berkas dikirim; HEAD 405 |
| R18 | Istilah DSP berbenturan dengan DSP pangkat UKP (T21) | Label "DSP jabatan" (Absen) dan "DSP pangkat (UKP)". Tidak disatukan di tahap 1 |
| R19 | 4.394 slot (DESEMBER) lawan 4.367 baris (Gabungan) (T27) | **Terjawab dari data:** selisih 27 = sheet LUAR STRUKTUR yang tidak ikut Power Query Gabungan. Patokan verify = DESEMBER; impor Gabungan diberi peringatan `luar_struktur_tidak_ada` bila bagian itu ada di formasi tetapi tidak di berkas (sudah tercakup R8) |
| R20 | Berkas `panduan/` di uji | Hanya lewat env lokal `SDL_R5H52_XLSX`/`SDL_R5H52_GABUNGAN` dan mode pratinjau. **Tidak di-commit** |
| R21 | Angka di CLAUDE.md (basi, T30) | Dengan izin pemilik: 101 berkas SQL, jumlah tabel dihitung dari DB dev (`pg_tables LIKE 'sdl_%'`), suite 52/52 (x31), daftar skenario x26–x31 |
| R22 | Hapus formasi | Hapus fisik beraudit (tidak ada data lain yang merujuk). Bagian hanya bisa dihapus bila kosong |
| R23 | Personel Aktif tanpa jenis (salinan registry) | **Ikut ditempatkan**; pangkat tak dikenal di urutan terakhir jabatannya |

**Risiko teknis:**
- (a) **Penamaan bagian Master ≠ BAGIAN Excel** membuat semua personel menjadi "Di luar formasi". Mitigasinya kolom `cocokMaster` + peringatan di pratinjau, dan kelompok "Bagian tanpa formasi" yang tetap tampil.
- (b) Spasi Unicode diperlakukan berbeda di JS dan PG. Mitigasinya: kunci dihitung di SQL untuk kedua sisi, dan nama formasi disimpan rapat dengan CHECK.
- (c) Workbook besar. Mitigasinya: sharedStrings dibaca sekali, anggaran 40 MB, batas 10.000 baris dan 100 sheet.
- (d) Penempatan dihitung saat dibaca, jadi tidak ada histori bulanan sampai snapshot tahap 2.
- (e) Golden `admin/127`–`128` merah sampai pemilik merekam ulang.
- (f) Selisih nama terhadap K-dokumen (R12–R14) dicatat di C33 supaya tidak dianggap penyimpangan diam-diam.
