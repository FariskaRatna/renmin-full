# Peta berkas frontend

Sejak 2026-12-22 `apps/frontend/src/` dikelompokkan per unit dan nama berkas tidak lagi memakai kode rilis
(`R5H27`, `R5D`, dst.). Dokumen rilis lama tetap menyebut nama lama; cari padanannya di tabel di bawah.

## Folder

| Folder | Isi |
|---|---|
| `app/` | Kerangka aplikasi: `App.tsx`, rute URL, navigasi mobile |
| `umum/` | Komponen bersama: notifikasi, paginasi, pratinjau lampiran, dropdown |
| `portal/` | Halaman beranda/portal |
| `akun/` | Login, CAPTCHA, profil |
| `admin/` | Layar Superadmin: user, role, Master Data, roadmap |
| `pimpinan/` | Arahan Pimpinan dan dashboard keputusan |
| `persuratan/` | Persuratan antarunit, inbox, tanda tangan naskah |
| `disposisi/` | Disposisi dan tindak lanjut |
| `lintas-unit/` | Layar yang dipakai beberapa unit |
| `urmin/` | Surat Masuk, register Surat Keluar/Agenda/Arsip, dashboard Urmin |
| `subbagren/` | Perencanaan dan anggaran |
| `subbagsumda/` | Personel, karier, absen, logistik, pengadaan |
| `subbagbinfung/` | Perkasatfung, peraturan, SPIP, ABK, peta proses |

`main.tsx` dan `style.css` tetap di akar `src/`.

## Aturan nama

- Berkas baru masuk ke folder unitnya; komponen yang dipakai beberapa unit masuk `umum/` atau `lintas-unit/`.
- Nama menjelaskan isi, tanpa kode rilis. Kode rilis cukup di dokumen dan pesan commit.
- Berkas di `subbagsumda/` dan `subbagbinfung/` berawalan `Sumda`/`Binfung`.
- Urutan CSS memengaruhi tampilan dan dikunci di `app/urutan-gaya.ts`. Berkas CSS baru ditambahkan di akhir daftar itu.

## Isi folder `app/`

| Berkas | Isi |
|---|---|
| `App.tsx` | State, sesi, navigasi, dan susunan halaman |
| `menu.ts` | Daftar unit, modul, ruang kerja, dan tab |
| `tipe.ts` | Tipe bersama; `Kerja` = data yang diterima layar unit |
| `konten/` | Pemilihan layar per unit; tambahkan layar baru di berkas unitnya |
| `HeaderAplikasi`, `MenuSeluler`, `SidebarKerja`, `KepalaKerja` | Header, menu seluler, menu samping, judul dan tab |
| `PilihRuangKerja`, `HalamanKewenangan` | Pilihan ruang kerja dan halaman Kewenangan |
| `Icon.tsx`, `KomponenKecil.tsx` | Ikon dan komponen kecil |

## Isi folder `subbagsumda/almatsus/`

| Berkas | Isi |
|---|---|
| `TahapPaket.tsx` | Kerangka lima tahap paket Almatsus |
| `LembarPersiapan`, `LembarPemilihan`, `LembarKontrak`, `LembarPelaksanaan`, `LembarSerahTerima` | Satu berkas per tahap, termasuk dialognya |
| `Komponen.tsx` | Tombol, kartu butir, dan daftar dokumen yang dipakai semua tahap |
| `bersama.ts` | Pesan galat, unggah, unduh, dan hapus berkas |
| `tipe.ts` | Tipe data |

## Isi folder `urmin/register/`

Register Surat Keluar, Agenda, dan Arsip (satu komponen, dibedakan lewat `kind`).

| Berkas | Isi |
|---|---|
| `UrminRegister.tsx` | Semua state, efek, dan aksi (simpan, ajukan, setujui, arsipkan) |
| `DaftarRegister`, `ToolbarRegister`, `TabelRegister`, `RingkasanRegister` | Daftar, pencarian, dan tabel |
| `DialogFormulir`, `IsianRegister`, `LampiranFormulir`, `Pilihan` | Formulir tambah/edit dan isiannya |
| `DialogAlurSurat`, `InfoSurat`, `NaskahBertandaTangan` | Detail dan persetujuan surat keluar |
| `DialogBerkasSurat`, `DialogBerkasArsip`, `BerkasSuratKeluar`, `BerkasArsipDisposisi`, `DialogPratinjau` | Berkas dan pratinjau |
| `skema.ts` | Definisi kolom tiap register dan label status |
| `api.ts`, `format.ts`, `useSuratKeluarChoices.ts`, `Ikon.tsx`, `tipe.ts` | Panggilan API, format, pilihan surat, ikon, tipe |

## Isi folder `subbagsumda/personel/`

| Berkas | Isi |
|---|---|
| `SumdaPersonel.tsx` | Pintu masuk; memilih tampilan sesuai menu |
| `DashboardView`, `MasterView`, `PensiunView` | Dashboard, daftar personel, dan pemantauan pensiun |
| `DetailDialog`, `PersonelForm`, `PilihMaster` | Detail, formulir, dan pemilih data master |
| `konstanta.ts`, `api.ts`, `Komponen.tsx`, `tipe.ts` | Pilihan isian, panggilan API dan pesan galat, komponen kecil, tipe |

## Isi folder `subbagsumda/kendaraan/`

| Berkas | Isi |
|---|---|
| `SumdaKendaraan.tsx` | Pintu masuk dan tab |
| `DaftarKendaraan`, `JadwalKendaraan`, `RekapKendaraan` | Isi tiap tab |
| `DetailKendaraan`, `LampiranKendaraan` | Detail satu kendaraan dan lampirannya |
| `FormKendaraan`, `FormServis`, `FormSerahTerima` | Formulir |
| `konstanta.ts`, `api.ts`, `Komponen.tsx`, `tipe.ts` | Pilihan isian, panggilan API dan pesan galat, komponen kecil, tipe |

## Isi folder `subbagren/dokumen/`

| Berkas | Isi |
|---|---|
| `Dokumen.tsx` | State dan aksi (sahkan, tolak, revisi, final) |
| `BilahDokumen`, `PetunjukDokumen`, `TabelDokumen`, `AksiDokumen` | Saringan, petunjuk, tabel, dan tombol aksi di detail |
| `DetailDialog.tsx`, `RiwayatDialog.tsx` | Detail dokumen dan riwayat versinya |
| `konstanta.ts` | Jenis dokumen, label, dan pesan galat |
| `api.ts`, `format.ts`, `tipe.ts` | Panggilan API, format, tipe |

## Isi folder `subbagsumda/diklat/`

| Berkas | Isi |
|---|---|
| `SumdaDiklat.tsx` | Pintu masuk dan tab |
| `KegiatanView`, `DetailKegiatan`, `FormKegiatan` | Kegiatan diklat |
| `Peserta.tsx`, `CariPersonel.tsx` | Tambah peserta, hasil peserta, dan pencarian personel |
| `KompetensiView`, `DetailKompetensi`, `FormKompetensi` | Kompetensi dan sertifikat |
| `konstanta.ts`, `api.ts`, `Komponen.tsx`, `tipe.ts` | Pilihan isian, panggilan API dan pesan galat, komponen kecil, tipe |

## Isi folder `subbagbinfung/perkasatfung/`

Dipakai bersama oleh menu Perkap, Perkasatfung, dan SOP; perbedaannya diatur di `menu.ts`.

| Berkas | Isi |
|---|---|
| `BinfungPerkasatfung.tsx` | Pintu masuk |
| `menu.ts` | Pengaturan tiap menu, alamat API, dan pesan galat |
| `DaftarPerkasatfung`, `DetailPerkasatfung`, `TabelTahapan` | Daftar, detail, dan tahapan |
| `FormDok`, `FormTahap`, `SahkanDialog` | Formulir dan pengesahan |
| `Riwayat.tsx` | Riwayat dokumen, versi berkas, dan revisi |
| `berkas.ts`, `format.ts`, `StatusPerkasatfung.tsx`, `tipe.ts` | Pemeriksaan dan unggah berkas, format, lencana status, tipe |

## Isi folder `subbagbinfung/spip/`

| Berkas | Isi |
|---|---|
| `BinfungSpip.tsx` | Pintu masuk dan tab |
| `TabDataDukung`, `PohonUraian`, `PanelKegiatan` | Data dukung: pohon uraian dan kegiatannya |
| `FormKegiatan`, `RiwayatKegiatan` | Formulir dan riwayat kegiatan |
| `TabMaster`, `DialogMaster` | Data master, formulir isian, dan penghapusannya |
| `api.ts`, `format.ts`, `tipe.ts` | Panggilan API dan pesan galat, format, tipe |

## Isi folder `urmin/surat-masuk/`

| Berkas | Isi |
|---|---|
| `SuratMasuk.tsx` | Semua state, efek, dan aksi (muat, simpan, ajukan, unggah) |
| `DaftarSurat.tsx` | Pencarian dan tabel surat |
| `DialogDetail`, `DialogFormulir`, `DialogKonfirmasi`, `DialogUpload` | Detail, formulir, konfirmasi pengajuan, dan unggah lampiran |
| `konstanta.ts`, `api.ts`, `format.ts`, `Komponen.tsx`, `tipe.ts` | Label, panggilan API, format, lencana status, tipe |

## Isi folder `subbagsumda/ukp/`

| Berkas | Isi |
|---|---|
| `SumdaUkp.tsx` | Pintu masuk dan tab |
| `PrediksiView`, `BintaraView` | Prediksi UKP perwira dan bintara |
| `RekapView`, `RekapBintaraView`, `DspDialog` | Rekap dan isian DSP |
| `BerkasView`, `BerkasDialog`, `BukaManual` | Kelengkapan berkas calon |
| `konstanta.ts`, `api.ts`, `format.ts`, `tipe.ts` | Pangkat dan label, panggilan API dan pesan galat, format, tipe |

## Isi folder `subbagsumda/pengadaan/`

| Berkas | Isi |
|---|---|
| `SumdaPengadaan.tsx` | Pintu masuk; memilih tampilan sesuai menu |
| `Dashboard`, `DaftarPaket`, `DetailPaket`, `Rekap` | Tampilan utama |
| `FormPaket`, `FormProgres`, `FormDokumen` | Formulir |
| `konstanta.ts`, `api.ts`, `format.ts`, `Komponen.tsx`, `tipe.ts` | Tahap dan status, panggilan API dan pesan galat, format, komponen kecil, tipe |

## Isi folder `subbagsumda/kgb/`

| Berkas | Isi |
|---|---|
| `SumdaKgb.tsx` | Pintu masuk dan tab |
| `JadwalView`, `RegisterView`, `RekapView` | Isi tiap tab |
| `DetailKgb`, `FormKgb`, `isian.ts` | Detail, formulir, dan nilai awal formulir |
| `konstanta.ts`, `api.ts`, `format.ts`, `tipe.ts` | Status dan batas isian, panggilan API dan pesan galat, format rupiah, tipe |

## Isi folder `subbagsumda/belanja-rutin/`

| Berkas | Isi |
|---|---|
| `SumdaBelanjaRutin.tsx` | Pintu masuk |
| `TabelRpd`, `DialogItem`, `ImporRutin` | Tabel RPD, formulir item, dan impor Excel |
| `BlokBelanjaRutin.tsx` | Ringkasan yang tampil di dashboard Pengadaan |
| `konstanta.ts`, `api.ts`, `format.ts`, `Komponen.tsx`, `tipe.ts` | Bulan dan pesan impor, panggilan API, format angka, komponen kecil, tipe |

## Isi folder `persuratan/surat-internal/`

| Berkas | Isi |
|---|---|
| `Persuratan.tsx` | Daftar surat antarunit |
| `DetailSurat`, `EditorSurat` | Detail dan penulisan surat |
| `PersetujuanSurat.tsx` | Surat yang menunggu persetujuan |
| `KirimInternalUrmin`, `KepadaPick` | Dipakai Surat Keluar Urmin: kirim ke unit dan pilih tujuan |
| `konstanta.ts`, `api.ts`, `format.ts`, `tipe.ts` | Unit dan status, panggilan API dan penghitung badge, format, tipe |

## Isi folder `pimpinan/arahan/`

| Berkas | Isi |
|---|---|
| `Directives.tsx` | Semua state dan aksi (simpan draft, kirim, unggah, konfirmasi) |
| `FormArahan`, `IsiArahan`, `PengaturanArahan`, `ChipPicker` | Formulir arahan baru |
| `DaftarArahan`, `DialogDetailArahan`, `LembarDisposisi`, `DeliverySteps` | Daftar dan detail arahan |
| `DialogHapusDraft`, `DialogPratinjau` | Dialog kecil |
| `PemantauanArahan.tsx` | Tab Pemantauan Kabagrenmin; tabelnya dipakai juga oleh Arahan Unit |
| `konstanta.ts`, `api.ts`, `format.ts`, `tipe.ts` | Label, panggilan API, format, tipe |

## Pemantauan di `disposisi/` (R5H58)

| Berkas | Isi |
|---|---|
| `ArahanUnit.tsx` | Tab Arahan Unit untuk Kasubbag dan Kaurmin |
| `DialogPantauArahan.tsx` | Detail baca-saja; tidak pernah mengubah status baca atau terima |
| `SeluruhDisposisi.tsx` | Kolom tujuan, perkembangan, dan tenggat hanya untuk Kaurmin |

## Isi folder `disposisi/tugas/`

| Berkas | Isi |
|---|---|
| `TugasDisposisi.tsx` | Semua state dan aksi (terima, selesaikan, teruskan, review) |
| `DaftarTugas`, `SaringanTugas`, `TabelTugas` | Daftar, saringan, dan tabel |
| `DialogTugas`, `FormTeruskan` | Detail tugas dan penerusan ke petugas |
| `DialogDisposisi.tsx` | Detail disposisi pimpinan |
| `konstanta.ts`, `api.ts`, `format.ts`, `tipe.ts` | Label, panggilan API, format, tipe |

## Isi folder `admin/pengguna/`

| Berkas | Isi |
|---|---|
| `UserManagement.tsx` | Semua state dan aksi (buat akun, simpan profil, akses, OTP, Paur) |
| `DaftarPengguna`, `TabelPengguna`, `RiwayatAudit` | Daftar pengguna dan riwayat perubahan |
| `DialogPengguna`, `FormBuatPengguna`, `DialogSandi` | Dialog akun, formulir akun baru, dan password sementara |
| `TabProfil`, `TabAkses`, `TabKeamanan`, `TabPaur` | Isi tiap tab di dialog akun |
| `konstanta.ts`, `api.ts`, `format.ts`, `useModalFocus.ts`, `tipe.ts` | Nilai awal, panggilan API, format, fokus dialog, tipe |

## Isi folder `lintas-unit/berkas-kerja/`

| Berkas | Isi |
|---|---|
| `UnitWork.tsx` | Semua state dan aksi (simpan, unggah, kirim disposisi) |
| `DaftarBerkas`, `FormBerkas`, `DetailBerkas` | Daftar, formulir, dan detail berkas |
| `TabLampiran`, `TabTugas`, `TabRiwayat`, `PratinjauBerkas` | Isi tiap tab detail dan pratinjau lampiran |
| `konstanta.ts`, `api.ts`, `format.ts`, `tipe.ts` | Label dan batas ukuran, panggilan API, format tanggal, tipe |

## Isi folder `subbagsumda/absen/`

| Berkas | Isi |
|---|---|
| `SumdaAbsen.tsx` | Pintu masuk dan tab |
| `NominatifView`, `FormasiView` | Daftar nominatif dan formasi |
| `FormBagian`, `FormJabatan`, `UrutanBagian` | Formulir bagian, jabatan, dan urutannya |
| `konstanta.ts`, `api.ts`, `tipe.ts` | Pilihan keadaan, panggilan API dan unduh Excel, tipe |

## Isi folder `subbagsumda/absen-rekap/`

| Berkas | Isi |
|---|---|
| `SumdaAbsenRekap.tsx` | Pintu masuk dan pilihan jenis rekap |
| `PerBagian`, `PerPangkat`, `Detail`, `Jabatan`, `Polwan` | Satu berkas per jenis rekap |
| `Tabel.tsx` | Kerangka tabel dan catatannya |
| `konstanta.ts`, `api.ts`, `format.tsx`, `tipe.ts` | Jenis rekap, panggilan API, format sel, tipe |

## Isi folder `subbagsumda/satyalancana/`

| Berkas | Isi |
|---|---|
| `SumdaSatyalancana.tsx` | Pintu masuk dan tab |
| `CalonView`, `RegisterView`, `RekapView` | Isi tiap tab |
| `DetailSl`, `FormSl` | Detail dan formulir |
| `konstanta.ts`, `api.ts`, `format.ts`, `tipe.ts` | Jenis dan label, panggilan API dan pesan galat, format, tipe |

## Isi folder `subbagsumda/karier/`

| Berkas | Isi |
|---|---|
| `SumdaKarier.tsx` | Daftar pengajuan |
| `FormPengajuan`, `DetailPengajuan` | Formulir dan detail pengajuan |
| `SelesaiDialog`, `AlasanDialog` | Dialog penyelesaian dan alasan |
| `konstanta.ts`, `api.ts`, `Komponen.tsx`, `tipe.ts` | Jenis dan label, panggilan API, komponen kecil, tipe |

## Isi folder `subbagsumda/aset/`

| Berkas | Isi |
|---|---|
| `SumdaAset.tsx` | Pintu masuk dan tab |
| `DaftarAset`, `JadwalAset`, `DetailAset` | Daftar, jadwal, dan detail |
| `FormAset`, `FormEntri` | Formulir aset dan catatan pemeliharaan |
| `konstanta.ts`, `api.ts`, `Komponen.tsx`, `tipe.ts` | Status dan jenis, panggilan API, komponen kecil, tipe |

## Isi folder `subbagsumda/cuti/`

| Berkas | Isi |
|---|---|
| `SumdaCuti.tsx` | Pintu masuk dan tab |
| `DaftarView`, `KalenderView`, `DetailCuti` | Daftar, kalender, dan detail |
| `FormCuti`, `SelesaiCuti` | Formulir cuti dan penyelesaiannya |
| `format.ts` | `hariIniWib` (dipakai juga oleh aset, kendaraan, pengadaan) dan hitungan hari kerja |
| `konstanta.ts`, `api.ts`, `tipe.ts` | Jenis cuti, panggilan API, tipe |

## Isi folder `subbagbinfung/peraturan/`

| Berkas | Isi |
|---|---|
| `BinfungPeraturan.tsx`, `HalamanPeraturan.tsx` | Pintu masuk Dokumen Hukum dan Perpol |
| `menu.ts` | Pengaturan tiap menu, alamat API, dan pesan galat |
| `DaftarDokumen`, `DetailDokumen`, `RiwayatRevisi` | Daftar, detail, dan riwayat revisi |
| `FormDokumen`, `HapusDialog` | Formulir dan penghapusan |
| `format.ts`, `tipe.ts` | Format dan label, tipe |

## Nama lama ke nama baru

| Lama | Baru |
|---|---|
| `DevelopmentChecklist.tsx` | `admin/DevelopmentChecklist.tsx` |
| `MasterDataR5G12.css` | `admin/MasterData.css` |
| `MasterDataR5G12.tsx` | `admin/MasterData.tsx` |
| `MasterDataTahapR5H25.css` | `admin/MasterDataTahap.css` |
| `MasterDataTahapR5H25.tsx` | `admin/MasterDataTahap.tsx` |
| `ProjectRoadmapR5F19.css` | `admin/ProjectRoadmap.css` |
| `ProjectRoadmapR5F19.tsx` | `admin/ProjectRoadmap.tsx` |
| `RoleManagement.tsx` | `admin/RoleManagement.tsx` |
| `UserManagement.tsx` | `admin/pengguna/` (dipecah) |
| `AuthPremiumR5F14.css` | `akun/AuthPremium.css` |
| `LocalCaptcha.tsx` | `akun/LocalCaptcha.tsx` |
| `MyProfile.tsx` | `akun/MyProfile.tsx` |
| `App.tsx` | `app/App.tsx` |
| `MobileNavR5F23C.css` | `app/MobileNav.css` |
| `RouteR5H26.ts` | `app/Route.ts` |
| `WorkspaceConsistency.css` | `app/WorkspaceConsistency.css` |
| `DisposisiAutoCompleteR5F20.tsx` | `disposisi/DisposisiAutoComplete.tsx` |
| `DisposisiR3C.tsx` | `disposisi/DisposisiDistribusi.tsx` |
| `LeadershipR3D3.tsx` | `disposisi/DisposisiFinal.tsx` |
| `DisposisiSuratR5H6.css` | `disposisi/DisposisiSurat.css` |
| `DisposisiSuratR5H6.tsx` | `disposisi/DisposisiSurat.tsx` |
| `SeluruhDisposisiR5H5.tsx` | `disposisi/SeluruhDisposisi.tsx` |
| `TindakLanjutR5H23.css` | `disposisi/TindakLanjut.css` |
| `TindakLanjutR5H23.tsx` | `disposisi/TindakLanjut.tsx` |
| `TugasDisposisiR5F3.css` | `disposisi/TugasDisposisi.css` |
| `TugasDisposisiR5F3.tsx` | `disposisi/tugas/` (dipecah) |
| `SmartUnitDashboard.css` | `lintas-unit/SmartUnitDashboard.css` |
| `SmartUnitDashboard.tsx` | `lintas-unit/SmartUnitDashboard.tsx` |
| `UnitWorkR5F4.css` | `lintas-unit/UnitWork.css` |
| `UnitWorkR5A.tsx` | `lintas-unit/berkas-kerja/` (dipecah) |
| `SuratR3B.tsx` | `persuratan/DistribusiSurat.tsx` |
| `InboxDistribusiR5F2.tsx` | `persuratan/InboxDistribusi.tsx` |
| `InboxSayaR5H10.css` | `persuratan/InboxSaya.css` |
| `InboxSayaR5H10.tsx` | `persuratan/InboxSaya.tsx` |
| `PersuratanR5H21.css` | `persuratan/Persuratan.css` |
| `PersuratanR5H21.tsx` | `persuratan/surat-internal/` (dipecah) |
| `TtdNaskahR5H7.css` | `persuratan/TtdNaskah.css` |
| `TtdNaskahR5H7.tsx` | `persuratan/TtdNaskah.tsx` |
| `DirectivesR5F23.css` | `pimpinan/Directives.css` |
| `DirectivesR5F23.tsx` | `pimpinan/arahan/` (dipecah) |
| `ExecutiveDecisionR5F24.css` | `pimpinan/ExecutiveDecision.css` |
| `ExecutiveDecisionR5F24.tsx` | `pimpinan/ExecutiveDecision.tsx` |
| `PetaProsesBerandaR5H49.css` | `portal/PetaProsesBeranda.css` |
| `PetaProsesBerandaR5H49.tsx` | `portal/PetaProsesBeranda.tsx` |
| `PortalV3R5F21.css` | `portal/Portal.css` |
| `PortalV3R5F21.tsx` | `portal/Portal.tsx` |
| `PortalPremium.css` | `portal/PortalPremium.css` |
| `PortalRefresh.css` | `portal/PortalRefresh.css` |
| `BinfungAbkR5H48.css` | `subbagbinfung/BinfungAbk.css` |
| `BinfungAbkR5H48.tsx` | `subbagbinfung/BinfungAbk.tsx` |
| `BinfungBersama.tsx` | `subbagbinfung/BinfungBersama.tsx` |
| `BinfungPeraturan.tsx` | `subbagbinfung/peraturan/` (dipecah) |
| `BinfungR5H38.css` | `subbagbinfung/BinfungPerkasatfung.css` |
| `BinfungPerkasatfungR5H38.tsx` | `subbagbinfung/perkasatfung/` (dipecah) |
| `BinfungPetaProsesR5H49.css` | `subbagbinfung/BinfungPetaProses.css` |
| `BinfungPetaProsesR5H49.tsx` | `subbagbinfung/BinfungPetaProses.tsx` |
| `BinfungRujukanR5H44.css` | `subbagbinfung/BinfungRujukan.css` |
| `BinfungRujukanR5H44.tsx` | `subbagbinfung/BinfungRujukan.tsx` |
| `BinfungSpipR5H47.css` | `subbagbinfung/BinfungSpip.css` |
| `BinfungSpipR5H47.tsx` | `subbagbinfung/spip/` (dipecah) |
| `DalgarR5H19.tsx` | `subbagren/Dalgar.tsx` |
| `DokumenR5H13.tsx` | `subbagren/dokumen/` (dipecah) |
| `DokumenTahapR5H16.tsx` | `subbagren/DokumenTahap.tsx` |
| `LraDashboardR5H24.css` | `subbagren/LraDashboard.css` |
| `LraDashboardR5H24.tsx` | `subbagren/LraDashboard.tsx` |
| `MyinterestR5H20.css` | `subbagren/Myinterest.css` |
| `MyinterestR5H20.tsx` | `subbagren/Myinterest.tsx` |
| `ProgarR5H11.css` | `subbagren/Progar.css` |
| `ProgarR5H11.tsx` | `subbagren/Progar.tsx` |
| `RealisasiR5H12.tsx` | `subbagren/Realisasi.tsx` |
| `RenChooser.css` | `subbagren/RenChooser.css` |
| `SumberSuratR5H22.tsx` | `subbagren/SumberSurat.tsx` |
| `SumdaR5H52.css` | `subbagsumda/SumdaAbsen.css` |
| `SumdaAbsenR5H52.tsx` | `subbagsumda/absen/` (dipecah) |
| `SumdaAbsenGalat.ts` | `subbagsumda/SumdaAbsenGalat.ts` |
| `SumdaAbsenImporR5H52.tsx` | `subbagsumda/SumdaAbsenImpor.tsx` |
| `SumdaR5H55.css` | `subbagsumda/SumdaAbsenKeluarMasuk.css` |
| `SumdaAbsenKeluarMasukR5H55.tsx` | `subbagsumda/SumdaAbsenKeluarMasuk.tsx` |
| `SumdaAbsenLuarStrukturR5H55.tsx` | `subbagsumda/SumdaAbsenLuarStruktur.tsx` |
| `SumdaR5H53.css` | `subbagsumda/SumdaAbsenRekap.css` |
| `SumdaAbsenRekapR5H53.tsx` | `subbagsumda/absen-rekap/` (dipecah) |
| `SumdaAbsenTutupBukuR5H53.tsx` | `subbagsumda/SumdaAbsenTutupBuku.tsx` |
| `SumdaR5H51.css` | `subbagsumda/SumdaAlmatsus.css` |
| `SumdaAlmatsusPersiapanR5H51.tsx` | `subbagsumda/almatsus/` (dipecah per tahap) |
| `SumdaAnimoR5H34.tsx` | `subbagsumda/SumdaAnimo.tsx` |
| `SumdaAnimoImporR5H34.tsx` | `subbagsumda/SumdaAnimoImpor.tsx` |
| `SumdaR5H34.css` | `subbagsumda/SumdaAnimoUkp.css` |
| `SumdaArsipR5H32.tsx` | `subbagsumda/SumdaArsip.tsx` |
| `SumdaR5H32.css` | `subbagsumda/SumdaArsipLaporan.css` |
| `SumdaAsetR5H31.tsx` | `subbagsumda/aset/` (dipecah) |
| `SumdaR5H50.css` | `subbagsumda/SumdaBelanjaRutin.css` |
| `SumdaBelanjaRutinR5H50.tsx` | `subbagsumda/belanja-rutin/` (dipecah) |
| `SumdaBersama.tsx` | `subbagsumda/SumdaBersama.tsx` |
| `SumdaCutiR5H30.tsx` | `subbagsumda/cuti/` (dipecah) |
| `SumdaDiklatR5H29.css` | `subbagsumda/SumdaDiklat.css` |
| `SumdaDiklatR5H29.tsx` | `subbagsumda/diklat/` (dipecah) |
| `SumdaKarierR5H28.css` | `subbagsumda/SumdaKarier.css` |
| `SumdaKarierR5H28.tsx` | `subbagsumda/karier/` (dipecah) |
| `SumdaKendaraanR5H46.tsx` | `subbagsumda/kendaraan/` (dipecah) |
| `SumdaKendaraanImporR5H46.tsx` | `subbagsumda/SumdaKendaraanImpor.tsx` |
| `SumdaKesejahteraanR5H30.tsx` | `subbagsumda/SumdaKesejahteraan.tsx` |
| `SumdaR5H39.css` | `subbagsumda/SumdaKgb.css` |
| `SumdaKgbR5H39.tsx` | `subbagsumda/kgb/` (dipecah) |
| `SumdaKgbImporR5H39.tsx` | `subbagsumda/SumdaKgbImpor.tsx` |
| `SumdaKinerjaR5H31.tsx` | `subbagsumda/SumdaKinerja.tsx` |
| `SumdaR5H31.css` | `subbagsumda/SumdaKinerjaAset.css` |
| `SumdaLaporanR5H32.tsx` | `subbagsumda/SumdaLaporan.tsx` |
| `SumdaLayananR5H30.css` | `subbagsumda/SumdaLayanan.css` |
| `SumdaRuangR5H35.tsx` | `subbagsumda/SumdaLogistik.tsx` |
| `SumdaR5H36.css` | `subbagsumda/SumdaPengadaan.css` |
| `SumdaPengadaanR5H36.tsx` | `subbagsumda/pengadaan/` (dipecah) |
| `SumdaPersonelR5H27.css` | `subbagsumda/SumdaPersonel.css` |
| `SumdaPersonelR5H27.tsx` | `subbagsumda/personel/` (dipecah) |
| `SumdaPersonelImporR5H33.tsx` | `subbagsumda/SumdaPersonelImpor.tsx` |
| `SumdaR5B.css` | `subbagsumda/SumdaRegister.css` |
| `SumdaR5B.tsx` | `subbagsumda/SumdaRegister.tsx` |
| `SumdaR5H40.css` | `subbagsumda/SumdaSatyalancana.css` |
| `SumdaSatyalancanaR5H40.tsx` | `subbagsumda/satyalancana/` (dipecah) |
| `SumdaUkpR5H34.tsx` | `subbagsumda/ukp/` (dipecah) |
| `ClickableRowR5H7.css` | `umum/ClickableRow.css` |
| `ClickableRowR5H7.ts` | `umum/ClickableRow.ts` |
| `LampiranFileCardR5F16.css` | `umum/LampiranFileCard.css` |
| `LampiranFileCardR5F16.tsx` | `umum/LampiranFileCard.tsx` |
| `LampiranPreviewR5F15.css` | `umum/LampiranPreview.css` |
| `LampiranPreviewR5F15.tsx` | `umum/LampiranPreview.tsx` |
| `OpsiDropdownR5H8.ts` | `umum/OpsiDropdown.ts` |
| `PaginationR5H5.css` | `umum/Pagination.css` |
| `PaginationR5H5.tsx` | `umum/Pagination.tsx` |
| `PenampilGambarR5H49.css` | `umum/PenampilGambar.css` |
| `PenampilGambarR5H49.tsx` | `umum/PenampilGambar.tsx` |
| `SearchSelectR5H8.css` | `umum/SearchSelect.css` |
| `SearchSelectR5H8.tsx` | `umum/SearchSelect.tsx` |
| `UIFeedback.css` | `umum/UIFeedback.css` |
| `UIFeedback.tsx` | `umum/UIFeedback.tsx` |
| `AgendaCalendarR5F17.css` | `urmin/AgendaCalendar.css` |
| `AgendaCalendarR5F17.tsx` | `urmin/AgendaCalendar.tsx` |
| `SuratKeluarR5F9.css` | `urmin/SuratKeluar.css` |
| `SuratMasukR5F6.css` | `urmin/SuratMasuk.css` |
| `SuratMasuk.tsx` | `urmin/surat-masuk/` (dipecah) |
| `SuratMasukR5F7.css` | `urmin/SuratMasukDetail.css` |
| `SuratMasukStatusR5H5.css` | `urmin/SuratMasukStatus.css` |
| `UrminCommandDashboard.css` | `urmin/UrminCommandDashboard.css` |
| `UrminCommandDashboard.tsx` | `urmin/UrminCommandDashboard.tsx` |
| `UrminNavigationR5F5.css` | `urmin/UrminNavigation.css` |
| `UrminR5D.css` | `urmin/UrminRegister.css` |
| `UrminR5D.tsx` | `urmin/register/` (dipecah) |
