# R5H46 — Subbagbinfung: menu SPIP (data dukung per organisasi dan uraian)

Status: **/fitur selesai 2026-12-08, menunggu /rencana.** Belum ada kode. Worktree `D88/sdl-binfung`, branch
`feat/r5h46-binfung-spip`, dibuat dari `feat/r5h45-binfung-perkap-sop` 31ee086 (menu Binfung di `App.tsx` baru diubah di sana).
Perkiraan: migrasi **089**, skenario keamanan **x25**, DEVIATIONS **C26**.

## Kebutuhan (kata pemilik)

> "selanjutnya kita beralih ke menu SPIP ya, jadi di menu SPIP itu ada pilih organisasinya (setiap bagian saja (bag, dit, atau
> profos), uraiannya 1.1 lalu tingkat dibawahnya (1, 2, 3), baru kemudian upload data dukungnya, lalu saat upload itu tambah field
> nama kegiatan sama klasifikasinya (undangan, sprin atau yang lain), terkait uraian itu nanti ada listnya sih cuma belum dapat
> sampai saat ini, nanti tinggal ditambahkan kalau misalkan aku udah dapat datanya"

Jawaban klarifikasi (2026-12-08):
1. Menu: "ganti nama menjadi SPIP saja, RB dihapus saja".
2. Per tahun penilaian: ya.
3. Hak: seperti Perkasatfung (Operator/Staf unggah; Kasubbag juga + kelola daftar organisasi dan uraian; Kabag baca; tanpa alur persetujuan).
4. Unggahan: klasifikasi daftar tetap, satu kegiatan boleh banyak berkas, berkas bisa diganti versinya.

## Keputusan

| # | Topik | Keputusan | Sumber |
|---|---|---|---|
| S1 | Menu | Menu "Reformasi Birokrasi & SPIP" diganti **"SPIP"** di posisi yang sama (di atas ABK). Register RB lama (`registry kind=rb`) **tidak lagi tampil**; datanya tetap di database, tidak dihapus. Alamat lama `/subbagbinfung/rb` dialihkan ke `/subbagbinfung/spip` | Pemilik (1) |
| S2 | Struktur | **Tahun → Organisasi → Uraian (kode mis. `1.1`) → Butir (nomor 1, 2, 3 di bawah uraian) → Kegiatan data dukung → Berkas** | Pemilik |
| S3 | Tahun | Data dukung dicatat per tahun penilaian (2000–2100). Tahun berikutnya mulai kosong; tahun lalu tetap terbaca | Pemilik (2) |
| S4 | Organisasi | Master **organisasi** di dalam menu SPIP: nama + jenis **Bag / Dit / Profos** + urutan. Satu daftar untuk semua tahun. Organisasi yang tidak dipakai lagi **dinonaktifkan** (tidak dihapus bila sudah punya data dukung) | Pemilik + usulan |
| S5 | Uraian dan butir | Master **uraian** (kode teks bebas mis. `1.1`, judul, urutan) dan **butir** per uraian (nomor 1, 2, 3 …, teks). Daftar awal **kosong**; diisi Kasubbag lewat aplikasi saat datanya sudah ada. Sama untuk semua organisasi dan semua tahun; uraian/butir yang tidak dipakai dinonaktifkan agar data tahun lalu tetap terbaca | Pemilik + usulan |
| S6 | Kegiatan data dukung | Satu **kegiatan** = tahun + organisasi + butir + **nama kegiatan** + **klasifikasi**. Satu butir boleh punya banyak kegiatan | Pemilik |
| S7 | Klasifikasi | Daftar tetap: **Undangan, Sprin, Notulen, Absen, Foto dokumentasi, Laporan, Lainnya** | Pemilik (4) |
| S8 | Berkas | Satu kegiatan boleh banyak berkas (PDF, JPG, PNG, DOCX/XLSX/PPTX tanpa makro; ≤ 10 MB), berkas bisa diganti versinya (versi lama tetap terunduh) dan dihapus lunak (ditarik). Pemeriksaan isi dan penyegelan sama dengan lampiran Perkasatfung; ikut object storage R6C (prefix baru) | Pemilik (4) + usulan |
| S9 | Status | **Tanpa** alur persetujuan atau pengesahan | Pemilik (3) |
| S10 | Hak akses | Permission baru `subbagbinfung.spip.read`, `.manage` (catat kegiatan dan berkas), `.master` (kelola organisasi, uraian, butir). Operator & Staf Subbagbinfung: read + manage; Kasubbagbinfung: read + manage + master; Kabagrenmin: read | Pemilik (3) |
| S11 | Riwayat dan audit | Riwayat per kegiatan (dibuat, diubah lama → baru, berkas ditambah/diganti/ditarik, kegiatan ditarik); audit `subbagbinfung.spip` tanpa teks bebas | Usulan (pola R5H38) |
| S12 | Tampilan | Halaman SPIP: pemilih tahun + organisasi di atas, lalu daftar uraian → butir (bisa dilipat) dengan jumlah kegiatan/berkas per butir; klik butir membuka daftar kegiatannya + tombol unggah. Tab terpisah **"Daftar uraian & organisasi"** hanya untuk pemegang `master` | Usulan (rinci di /rencana, ikut DESIGN-BRIEF) |

## Alur

```
SPIP ─► pilih Tahun (bawaan tahun berjalan) ─► pilih Organisasi (Bag … / Dit … / Profos)
     ─► Uraian 1.1 ─► Butir 1, 2, 3 …  (jumlah kegiatan & berkas per butir)
     ─► klik butir ─► daftar kegiatan ─► "Unggah data dukung": nama kegiatan + klasifikasi + berkas (boleh banyak)
                                     ─► ubah / ganti versi berkas / tarik berkas / tarik kegiatan, riwayat
Kasubbag ─► tab "Daftar uraian & organisasi": tambah/ubah/nonaktifkan organisasi, uraian, butir
```

## Backend yang melayani

Express saja (Go pensiun sejak R6A). `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express`; tidak ada perubahan Caddyfile.

## Endpoint baru / berubah

Prefix baru `/api/v1/subbagbinfung/spip` (dirinci di /rencana dan dicatat di `apps/backend-express/docs/API-CONTRACT.md` § R5H46):

| Kelompok | Rute (perkiraan) | Hak |
|---|---|---|
| Capabilities | `GET /capabilities` (hak, klasifikasi, batas) | apa saja |
| Master | `GET/POST /organisasi`, `PATCH /organisasi/:id`; `GET/POST /uraian`, `PATCH /uraian/:id`; `POST /uraian/:id/butir`, `PATCH /butir/:id` | baca: read · ubah: master |
| Ringkasan | `GET /ringkasan?tahun=&organisasi=` (uraian → butir + jumlah kegiatan/berkas) | read |
| Kegiatan | `GET /kegiatan?tahun=&organisasi=&butir=`, `POST /kegiatan`, `GET/PATCH /kegiatan/:id`, `POST /kegiatan/:id/tarik`, `GET /kegiatan/:id/riwayat` | read / manage |
| Berkas | `POST /kegiatan/:id/berkas` (multipart), `POST …/berkas/:bid/versi`, `GET …/berkas/:bid/versi`, `GET …/berkas/:bid/versi/:n/berkas`, `POST …/berkas/:bid/tarik` | read / manage |

Endpoint lama tidak berubah. `GET /subbagbinfung/registry?kind=rb` tetap ada (hanya tidak dipakai menu); harness n:38–42 tidak terdampak.

## Migrasi 089 (perkiraan)

`db/migrations/089_binfung_spip.sql`, berkas baru + baris MANIFEST:
- Tabel baru: `sdl_binfung_spip_organisasi`, `sdl_binfung_spip_uraian`, `sdl_binfung_spip_butir`, `sdl_binfung_spip_kegiatan`,
  `sdl_binfung_spip_berkas`, `sdl_binfung_spip_berkas_versi`, `sdl_binfung_spip_riwayat` (± 7 tabel; angka CLAUDE.md berubah).
- CHECK: jenis organisasi `bag|dit|profos`, klasifikasi daftar tetap, tahun 2000–2100; unik: nama organisasi, kode uraian,
  (uraian, nomor butir). FK RESTRICT dari kegiatan ke organisasi/butir (master yang sudah dipakai tidak bisa dihapus).
- Tabel versi berkas didaftarkan ke object storage R6C (`storage/tabel.js` + `R6C_FILE_TABLES`/`FILE_TABLES_SESUDAH_074` di `safety.js`).
- Tiga permission + grant ke `br_op_subbagbinfung`, `br_staf_subbagbinfung`, `br_kasubbagbinfung`, `br_kabagrenmin`; seed ikut.
- Tanpa UPDATE/DELETE data lama; data registry `kind=rb` tidak disentuh. Daftar organisasi dan uraian **tidak** diisi migrasi.

## Otorisasi

Bukan engine A atau B: Binfung memakai `PERMIT_SQL`/`permitPredikat` (`subbagbinfung/umum.js`), sama seperti R5H38–R5H45.
- Setiap rute: `need(spip.read|manage|master)` di SQL; query baca mengulang hak baca di WHERE (pola R5H43 R9).
- Tidak ada scope per organisasi (semua pemegang hak SPIP melihat semua organisasi; organisasi bukan akun di sistem).
- Berkas: unduh menegakkan `spip.read` di query yang sama yang mengambil baris versi, sebelum object storage dan audit.
- Superadmin ditolak (guard operasional).

## Rencana uji

- **Verify** `verify/r5h46-binfung-spip.js` (prefix `UJI-R5H46-`): master (tambah/ubah/nonaktif organisasi, uraian, butir; unik;
  master terpakai tidak bisa dihapus); alur tahun → organisasi → butir → kegiatan + 3 berkas → ganti versi (versi lama
  byte-identik) → tarik berkas/kegiatan; ringkasan per butir; pemisahan per tahun dan organisasi; riwayat; audit tanpa teks bebas;
  Kabag baca saja; Operator mengubah master → 403.
- **Skenario keamanan x25**: guard (anonim, Superadmin, unit lain, tanpa keanggotaan unit, baca saja, must_change_password,
  CSRF/Origin) tanpa jejak; manage tanpa master → 403 di master; IDOR berkas/versi lintas kegiatan → 404; berkas berbahaya ditolak;
  body strict; pencabutan grant.
- **Penjaga migrasi** (`npm test`): manifes 089, CREATE TABLE baru, tanpa CASCADE.
- **Harness golden**: n:127/128 (`/admin/permissions`, `/admin/roles`) berubah lagi → rekam ulang.
- **Browser**: menu SPIP menggantikan RB & SPIP; alur unggah; tab master; 1440/390; persetujuan UI pemilik.

## Di luar cakupan

- Isi daftar uraian dan organisasi (menunggu data pemilik; diisi lewat aplikasi).
- Penilaian/skor SPIP, bobot, maturitas, atau rekap nilai.
- Alur persetujuan/verifikasi data dukung (S9).
- Akses langsung oleh Bag/Dit/Profos (mereka bukan pengguna sistem).
- Menghapus data register RB lama dari database (hanya disembunyikan dari menu).
- Impor massal uraian dari Excel (bisa jadi rilis lanjutan bila daftar uraiannya panjang).
