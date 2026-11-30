# Progres SIERA DELTA LIMA: Urmin dan Subbagren

SIERA DELTA LIMA (SDL) adalah ruang kerja digital BagRenmin. Laporan ini menyampaikan perkembangan pembangunan
sistem untuk dua unit, yaitu **Urmin** (persuratan) dan **Subbagren** (perencanaan dan anggaran), beserta fungsi
dasar yang dipakai bersama oleh seluruh unit.

> **Status.** Seluruh fungsi yang diuraikan dalam laporan ini telah selesai dibangun dan diuji. Sebagian fungsi
> terbaru masih menunggu pemasangan di server kantor, sebagaimana dijelaskan pada bagian terakhir.

---

## 1. Ringkasan

| Bagian | Yang dapat dilakukan saat ini |
|---|---|
| **Fungsi dasar** | Login yang aman, pengelolaan akun dan hak akses per unit, portal, dashboard pimpinan, pengaturan pilihan isian formulir (Master Data), dan tautan halaman yang dapat dibagikan |
| **Urmin** | Pencatatan surat masuk dan surat keluar, distribusi surat, disposisi berjenjang hingga persetujuan pimpinan, tanda tangan Kabagrenmin pada naskah, agenda dan kalender, arsip, serta notifikasi email |
| **Subbagren** | Dokumen perencanaan dengan tahap pekerjaan, data realisasi resmi dari myinterest beserta dashboardnya, laporan anggaran dan kinerja, revisi anggaran (DIPA, POK, RPD), serta surat-menyurat dengan unit lain |
| **Lintas unit** | Arahan langsung Kabagrenmin dengan laporan tindak lanjut, dan kotak masuk (Inbox) gabungan |

---

## 2. Fungsi dasar

**Login dan keamanan**
- Login menggunakan nama pengguna dan kata sandi, dilengkapi verifikasi otomatis (CAPTCHA) dan, bila diaktifkan,
  kode OTP melalui email. Akun Superadmin selalu menggunakan OTP.
- Pengguna baru wajib mengganti kata sandi sementara saat pertama kali masuk.
- Setiap tindakan penting tercatat dalam jejak audit (siapa, kapan, dan apa yang dilakukan).

**Akun dan hak akses**
- Superadmin mengelola akun, peran, dan izin. Hak akses diberikan **per unit**, dengan batas klasifikasi dokumen
  (biasa/penting) dan masa berlaku.
- Superadmin hanya mengelola akun dan pengaturan, dan tidak dapat membuka data pekerjaan unit.
- Setiap pengguna memiliki halaman Profil (data diri dan foto).

**Tampilan umum**
- Portal sebagai halaman depan: pintu masuk ke empat unit, berita, kalender, dan SOP.
- **Dashboard pimpinan** bagi Kabagrenmin: ringkasan lintas unit dan hal-hal yang memerlukan tindakan.
- Mode terang dan gelap, serta tampilan yang menyesuaikan layar ponsel.
- Setiap halaman memiliki alamat tersendiri, sehingga tombol Kembali/Maju pada browser berfungsi, halaman tidak
  berpindah saat dimuat ulang, dan tautan halaman dapat dibagikan kepada rekan kerja.

**Master Data**
- Superadmin dapat mengatur pilihan isian formulir persuratan, antara lain jenis surat, kode arsip, pilihan
  disposisi, jalur surat, penandatangan, dan tembusan, tanpa perlu mengubah program.
- Tahap pekerjaan Subbagren yang tidak digunakan dapat dinonaktifkan. Tahap yang sudah tercatat pada dokumen
  tetap tersimpan.

---

## 3. Urmin (persuratan)

Menu yang tersedia: **Dashboard, Surat Masuk, Surat Keluar, Disposisi, Berkas Kerja, Agenda & Rapat, dan Arsip**.

### Dashboard
- Ringkasan surat masuk, surat keluar, agenda, dan tugas disposisi yang sedang menunggu.
- Kalender agenda bulanan dan mingguan; setiap agenda dapat dibuka untuk melihat rinciannya.

### Surat Masuk
- Pencatatan surat dalam satu formulir: nomor, pengirim, tanggal, klasifikasi, perihal, jenis, tanggal penting,
  tenggat, lampiran (PDF/gambar hingga 10 MB per berkas), dan keterangan perlu tidaknya disposisi.
- Lampiran dapat dilihat langsung di layar tanpa perlu diunduh.
- Surat dapat **didistribusikan** kepada penerima tertentu, yang kemudian mengonfirmasi penerimaan melalui kotak
  masuknya.
- Surat yang memerlukan disposisi langsung diteruskan kepada Kabagrenmin dan disertai **pemberitahuan email**.
- Bagi Kabagrenmin, menu ini tampil sebagai **"Disposisi"** yang berisi surat-surat yang menunggu keputusannya.
  Disposisi dapat dibuat langsung dari halaman detail surat.

### Disposisi
- Pemberi tugas menyampaikan disposisi kepada petugas, dan petugas melaporkan hasil pekerjaannya.
- Disposisi dapat **diteruskan secara berjenjang** hingga dua tingkat, tanpa melewati tenggat dari disposisi
  induknya.
- Hasil pekerjaan dinilai oleh pemberi tugas (diterima atau diminta perbaikan), dilengkapi penanda keterlambatan.
- Surat tertentu memerlukan **persetujuan akhir** dari Kabagrenmin.
- Pemberitahuan email dikirim secara otomatis saat tugas diberikan, diteruskan, diselesaikan, dan dinilai.

### Surat Keluar
- Register surat keluar dengan alur resmi: **Draf, Menunggu Persetujuan, lalu Disetujui atau Perlu Perbaikan**.
- Nomor surat tersusun dari pilihan yang baku (jenis surat, kode arsip, dan sebagainya).
- **Tanda tangan Kabagrenmin** dibubuhkan langsung pada naskah PDF, baik menggunakan tanda tangan tersimpan maupun
  yang digambar, pada posisi yang dipilih (dapat lebih dari satu titik). Penerima melihat naskah yang telah
  ditandatangani.
- Surat untuk unit internal (Subbagren, Subbagsumda, Subbagbinfung) dapat **diteruskan** sehingga masuk ke menu
  Surat Masuk unit tujuan.

### Berkas Kerja, Agenda & Rapat, dan Arsip
- **Berkas Kerja**: pengelolaan berkas, foto, dan tugas internal unit.
- **Agenda & Rapat**: daftar kegiatan dan rapat yang juga tampil pada kalender dashboard.
- **Arsip & Dokumentasi**: arsip surat, yang dapat dibuat langsung dari surat keluar.

---

## 4. Subbagren (perencanaan dan anggaran)

Saat membuka Subbagren, pengguna memilih salah satu ruang kerja berikut.

| Ruang kerja | Menu |
|---|---|
| **PROGAR** (Program dan Perencanaan) | Dokumen Perancangan, Dokumen Final |
| **DALGAR** (Pengendalian Anggaran) | Data myinterest (LRA), Laporan, Revisi Anggaran |
| Tersedia di kedua ruang kerja | Surat Masuk, Surat Keluar, Disposisi |

### 4.1 PROGAR: Dokumen Perancangan dan Dokumen Final
- Dokumen perencanaan dicatat sesuai jenisnya: Rancangan Renstra, Renstra, Rancangan Renja, Renja, IKU, RKKS
  (Renbut, Pagu Indikatif, Pagu Anggaran, Pagu Alokasi), RKA-K/L, DIPA, POK, Rendisgar, Rengiat, Renaksi,
  Perjanjian Kinerja, TOR/KAK, dan RAB.
- Setiap dokumen dikerjakan melalui **tahap pekerjaan** sesuai alur kerja, misalnya rapat koordinasi, penyusunan
  Tim Pokja, rapat penyusunan, pengesahan, dan distribusi. Setiap tahap memiliki isian tersendiri (nomor surat,
  tanggal, peserta, dan sebagainya) serta lampiran yang dapat lebih dari satu berkas.
- **Setiap tahap diperiksa oleh Kasubbagren** (diterima atau dikembalikan dengan catatan). Tahap berikutnya baru
  dapat ditambahkan setelah tahap sebelumnya diterima. Ketentuan ini berlaku sejak 23 November 2026.
- Tahap penerimaan surat atau undangan dapat **mengisi data secara otomatis** dari Disposisi atau Surat Masuk yang
  dipilih, sehingga nomor, tanggal, pengirim, dan perihal tidak perlu diketik ulang.
- Dokumen disahkan oleh Kasubbagren, kemudian ditetapkan sebagai **Final**. Perubahan atas dokumen yang telah sah
  dibuat sebagai **revisi**, sedangkan versi sebelumnya tetap tersimpan sebagai riwayat.
- Setiap dokumen dapat diberi **estimasi anggaran** dan **lampiran dokumen** (PDF, Excel, Word) di luar tahap
  pekerjaan. Lampiran terkunci setelah dokumen ditetapkan Final.
- Pagu anggaran **wajib mengacu pada DIPA atau Revisi DIPA yang telah disahkan**.

### 4.2 DALGAR: Data myinterest (LRA)
- Operator mengunggah berkas Excel resmi dari myinterest ("Realisasi Belanja per Jenis Kegiatan"). Sistem
  memeriksa kecocokan angka di dalam berkas (total per baris dan Grand Total) sebelum data diterima.
- Setiap unggahan disimpan sebagai data per tanggal, dan realisasi per bulan dihitung dari data akhir bulan.
- **Dashboard Realisasi Anggaran** menampilkan:
  - persentase serapan keseluruhan dan sisa anggaran;
  - ringkasan total pagu, realisasi, sisa, dan jumlah kegiatan;
  - serapan per kegiatan;
  - komposisi per jenis belanja dalam bentuk grafik, dilengkapi tabel pagu, realisasi, persentase realisasi, dan
    sisa;
  - realisasi per bulan;
  - **rincian per kegiatan dan jenis belanja** yang dapat dibuka per baris, selengkap isi berkas Excel;
  - fasilitas cetak.

### 4.3 DALGAR: Laporan
- Jenis laporan: LRA (bulanan), Laporan Penggunaan Anggaran, Laporan EKA PN, Laporan Capaian Kinerja (triwulanan),
  LKIP, dan Laporan Hibah.
- Setiap laporan dikerjakan melalui tahap pekerjaan (menerima permintaan, menyusun laporan, tanda tangan Kadensus,
  dan pengiriman), diperiksa oleh Kasubbagren, kemudian ditandai **Selesai**.
- Untuk LRA, hasil unduhan myinterest dilampirkan pada tahap "Mengunduh realisasi dari myinterest".
- Laporan yang berkaitan dengan anggaran menampilkan ringkasan angka dari dokumen terkait.

### 4.4 DALGAR: Revisi Anggaran
- **Revisi DIPA**: diunggah kemudian disahkan oleh Kasubbagren. Revisi DIPA yang telah sah menjadi dasar pagu.
  Sejak 23 November 2026 Revisi DIPA dikelola pada menu ini.
- **Revisi POK**: berisi daftar perubahan anggaran per dokumen, yang diterapkan saat revisi ditandai Selesai
  setelah ditandatangani Kadensus.
- **Revisi RPD**: perubahan RPD yang diproses hingga Eselon 1 dan Kanwil DJPB, dan dinyatakan Selesai setelah DIPA
  baru terbit dan ditautkan.
- Revisi yang telah diterapkan pada angka anggaran tidak dapat dibuka kembali; koreksi dilakukan melalui revisi
  baru.

### 4.5 Surat Masuk, Surat Keluar, dan Disposisi
- **Surat Masuk**: surat dari Urmin dan subbagian lain yang ditujukan kepada Subbagren. Surat dapat dikonfirmasi
  penerimaannya dan dapat dilihat oleh seluruh staf unit.
- **Surat Keluar**: ditujukan kepada unit internal (dipilih dari daftar unit) atau instansi luar. Surat wajib
  disetujui dan **ditandatangani Kabagrenmin** sebelum dikirim.
- **Disposisi**: disposisi Kabagrenmin atas surat untuk Subbagren, dilengkapi laporan tindak lanjut.

### 4.6 Fungsi yang telah dibangun tetapi belum ditampilkan pada menu
- **Realisasi Anggaran Dokumen** (pencatatan realisasi internal dengan bukti pembayaran) disembunyikan dari menu
  sesuai permintaan. Datanya tetap tersimpan dan masih digunakan oleh beberapa laporan.
- **Program & Pagu Anggaran** serta **Monitoring Kinerja & LKIP** tidak lagi tampil pada menu sejak susunan menu
  Subbagren diubah menjadi PROGAR dan DALGAR. Perlu diputuskan apakah kedua fungsi ini akan ditampilkan kembali.
- **Register Usulan, Review dan Konsolidasi Usulan, serta Pagu dan Realisasi** dari tahap awal pengembangan masih
  tersedia di sistem, namun sebagian belum dapat diakses karena pengaturan hak aksesnya belum ditetapkan.

---

## 5. Lintas unit

**Arahan Pimpinan (Kabagrenmin)**
- Kabagrenmin dapat mengirimkan arahan langsung kepada perorangan, jabatan tertentu, seluruh bagian, atau Paur.
- Arahan dapat disertai surat beserta **lembar disposisi** yang mengikuti format lembar disposisi kertas.
- Penerima mengonfirmasi penerimaan, kemudian menyampaikan **laporan tindak lanjut** (uraian dan hingga 10
  lampiran) yang dapat dilihat oleh pemberi arahan dan sesama penerima.

**Inbox**
- Satu kotak masuk yang memuat seluruh hal yang menunggu tindakan: disposisi, arahan, surat keluar yang perlu
  disetujui, tugas, dan surat yang diteruskan.
- Disposisi yang dibuka dari Inbox langsung menampilkan lembar disposisinya.

---

## 6. Tindak lanjut

| Hal | Keterangan |
|---|---|
| **Pemasangan di server kantor** | Fungsi terbaru (pengaturan tahap pekerjaan, alamat halaman, Revisi DIPA pada menu Revisi Anggaran, pemeriksaan tahap berurutan, dan dashboard myinterest lengkap) perlu dipasang di server kantor, termasuk penyesuaian pengaturan server untuk dua layanan baru |
| **Tahap PROGAR yang menunggu pemeriksaan** | Tahap yang dibuat sebelum ketentuan pemeriksaan berurutan berlaku perlu diterima oleh Kasubbagren agar dokumennya dapat dilanjutkan |
| **Penentuan tahap yang tidak digunakan** | Disepakati bersama pengguna, kemudian dinonaktifkan melalui Master Data |
| **Program & Pagu, Kinerja & LKIP** | Diputuskan apakah ditampilkan kembali atau tidak digunakan lagi |
| **Sumber surat pada tahap pekerjaan** | Diputuskan apakah surat masuk harus dikonfirmasi penerimaannya terlebih dahulu sebelum digunakan sebagai sumber isian tahap |
| **Riwayat versi dokumen** | Rancangan telah tersedia dan akan dibangun pada tahap berikutnya |
| **Data uji coba** | Data latihan perlu dirapikan sebelum demonstrasi kepada pengguna |
