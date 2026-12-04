# R5H35 — Subbagsumda: tiga ruang kerja (SDM, Logistik, Pengadaan)

Status: **dibangun 2026-12-03, menunggu persetujuan UI pemilik**. Frontend saja (tidak ada endpoint, migrasi, atau
permission baru). Dikerjakan sebelum R5H34; menu Animo SIP dan UKP dari R5H34 masuk ke ruang kerja **SDM**.

## Kebutuhan (kata pemilik)

> "aku mau kamu pisah dulu untuk yang subbagsumda jadi kayak yang subbagren, tapi ini ada 3 yaitu sumber daya manusia
> (SDM), Logistik, dan Pengadaan ya, nah yang kita bahas ini masuknya ke sdm"

Notulen baris 1: "di sumbda masih ada logistic dan pengadaan dan SDM".

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Pola | Sama dengan SUBBAGREN: klik SUBBAGSUMDA → halaman pilihan tiga kartu → sidebar hanya berisi menu ruang kerja itu, tombol "Kembali ke SUBBAGSUMDA", breadcrumb `Portal › SUBBAGSUMDA › <ruang>` | Pemilik |
| K2 | Pengadaan | Kartu **tetap tampil**; ruang kerjanya berisi pesan "Modul Pengadaan belum tersedia" + Persuratan & Arsip | Pemilik |
| K3 | Menu bersama | **Persuratan & Arsip** di ketiga ruang kerja. **Laporan & Analitik** di SDM dan Logistik dengan isi per ruang kerja (SDM: personel/pensiun/cuti/diklat/karier; Logistik: inventaris) — arsip tampil di keduanya | Pemilik |
| K4 | Dashboard | **Per ruang kerja.** SDM = dashboard personel yang ada (kartu pemeliharaan BMN dipindah). Logistik = ringkasan inventaris dari endpoint `/aset` + `/aset/jadwal`. Pengadaan = pesan belum tersedia | Pemilik |
| K5 | Pembagian menu | SDM: Master Personel, Monitoring Pensiun, Karier & Mutasi, Diklat & Kompetensi, Cuti & Perizinan (+ Kesejahteraan/Kinerja yang masih disembunyikan R5H33 K14). Logistik: Inventaris & BMN | Usulan, mengikuti deskripsi modul |
| K6 | Alamat | `/subbagsumda` = pilihan; `/subbagsumda/{sdm,logistik,pengadaan}[/menu[/tab]]`. Alamat lama tanpa ruang kerja (`/subbagsumda/personel`, `/subbagsumda/inventaris`) tetap berlaku: ruang kerja diturunkan dari menu; menu internal tanpa ruang kerja (`/subbagsumda/surat-masuk`) jatuh ke SDM | Usulan |
| K7 | Otorisasi | Tidak berubah. Ini pengelompokan **navigasi**; hak tetap diputus backend per endpoint. Dashboard Logistik bagi akun tanpa `inventaris.read` menampilkan pesan, bukan galat | — |

## Berkas

- `apps/frontend/src/App.tsx` — `sumdaSubs`, `unitSubs`, `renSubOf` digeneralisasi (ruang kerja aktif dipertahankan
  untuk menu bersama), sidebar Sumda per ruang kerja, halaman pilihan generik, footer/breadcrumb.
- `apps/frontend/src/RouteR5H26.ts` — `RouteSub` + `UNIT_SUBS` (ren: progar/dalgar; sumda: sdm/logistik/pengadaan).
- `apps/frontend/src/SumdaRuangR5H35.tsx` (baru) — dashboard Logistik, halaman Pengadaan.
- `apps/frontend/src/SumdaLaporanR5H32.tsx` — prop `ruang`.
- `apps/frontend/src/SumdaPersonelR5H27.tsx` — kartu pemeliharaan BMN dihapus dari dashboard SDM.
- `apps/frontend/src/RenChooser.css` — tata letak tiga kolom (`.sdl-ren-chooser--tiga`).

## Uji

- `tsc --noEmit` lulus.
- Uji browser (Edge, akun Kasubbagsumda): halaman pilihan 3 kartu; SDM/Logistik/Pengadaan dengan sidebar masing-masing;
  Persuratan & Arsip dan tab Surat Masuk mempertahankan ruang kerja (`/subbagsumda/logistik/arsip`); Laporan per ruang
  kerja; alamat lama `/subbagsumda/personel` → breadcrumb SDM; SUBBAGREN (2 kartu, `/subbagren/dalgar/myinterest`) tidak
  berubah. Screenshot 1440 dan 390.
- Tidak ada perubahan backend, sehingga verify, suite keamanan, dan harness tidak terdampak.

## Di luar cakupan

- Modul Pengadaan (pencatatan pengadaan barang/jasa) — rilis tersendiri setelah kebutuhannya dijelaskan pemilik.
- Memisahkan hak akses per ruang kerja (mis. role khusus Logistik).
