export const LAMPIRAN_DOK_ACCEPT =
  '.pdf,.xlsx,.docx,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export const BASE = '/api/v1/subbagren/perencanaan'

export const JENIS: [string, string][] = [
  ['rancangan_renstra', 'Rancangan Renstra'],
  ['renstra', 'Renstra'],
  ['rancangan_renja', 'Rancangan Renja'],
  ['renja', 'Renja'],
  ['iku', 'IKU'],
  ['rkks_renbut', 'RKKS Renbut'],
  ['rkks_pagu_indikatif', 'RKKS Pagu Indikatif'],
  ['rkks_pagu_anggaran', 'RKKS Pagu Anggaran'],
  ['rkks_pagu_alokasi', 'RKKS Pagu Alokasi'],
  ['rka_kl', 'RKA-K/L'],
  ['dipa', 'DIPA'],
  ['revisi_dipa', 'Revisi DIPA'],
  ['pok', 'POK'],
  ['rendisgar', 'Rendisgar'],
  ['rengiat', 'Rengiat'],
  ['renaksi', 'Renaksi'],
  ['perjanjian_kinerja', 'Perjanjian Kinerja'],
  ['tor_kak', 'TOR/KAK'],
  ['rab', 'RAB'],
  ['lainnya', 'Lainnya'],
  ['lap_lra', 'LRA'],
  ['lap_penggunaan_anggaran', 'Laporan Penggunaan Anggaran'],
  ['lap_eka_pn', 'Laporan EKA PN'],
  ['lap_capaian_kinerja', 'Laporan Capaian Kinerja'],
  ['lap_lkip', 'LKIP'],
  ['lap_hibah', 'Laporan Hibah'],
  ['revisi_pok', 'Revisi POK'],
  ['revisi_rpd', 'Revisi RPD'],
]

export const LAPORAN = [
  'lap_lra',
  'lap_penggunaan_anggaran',
  'lap_eka_pn',
  'lap_capaian_kinerja',
  'lap_lkip',
  'lap_hibah',
]

export const REVISI = ['revisi_pok', 'revisi_rpd']

export const DALGAR = [...LAPORAN, ...REVISI]

export const PINDAH_KE_REVISI = ['revisi_dipa']

export const alurDokumen = (d: { jenis: string }) => !DALGAR.includes(d.jenis)

export const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_link: 'Program/kegiatan atau dokumen yang direvisi tidak sesuai tahun/jenisnya.',
  dokumen_not_draft: 'Dokumen ini sudah diputuskan dan tidak dapat diubah lagi.',
  version_conflict: 'Data sudah diubah (mungkin berkas baru diunggah). Muat ulang lalu coba lagi.',
  berkas_required:
    'Belum ada PDF dokumen. Unggah PDF bertanda tangan ke dokumen, atau untuk jenis bertahap lampirkan "Dokumen yang sudah ditandatangani" di tahap pengesahannya.',
  tahap_nonaktif:
    'Tahap ini dinonaktifkan Superadmin di Master Data, jadi tidak bisa ditambahkan lagi. Muat ulang halaman.',
  tahap_sudah_diterima: 'Tahap yang sudah diterima Kasubbagren tidak bisa dihapus.',
  pdf_sah_wajib_ada: 'Dokumen sudah sah: PDF bertanda tangan terakhir tidak boleh dihapus. Unggah penggantinya dulu.',
  tahap_belum_diterima: 'Masih ada tahap yang belum diterima Kasubbagren.',
  sumber_tidak_ditemukan: 'Disposisi/surat masuk yang dipilih tidak ditemukan atau bukan untuk Subbagren.',
  sumber_tidak_berlaku: 'Jenis pekerjaan ini tidak bisa ditautkan ke disposisi/surat masuk.',
  tahap_bukan_menunggu: 'Tahap ini sudah diperiksa. Muat ulang halaman.',
  self_review_forbidden: 'Dokumen yang Anda unggah sendiri harus disahkan oleh orang lain.',
  revisi_hanya_dari_dokumen_sah: 'Revisi hanya bisa dibuat dari dokumen yang sudah disahkan.',
  revisi_sudah_ada: 'Dokumen ini sudah punya revisi yang sedang diproses atau sudah sah.',
  pekerjaan_tidak_sesuai: 'Pekerjaan itu tidak termasuk tahap untuk jenis dokumen ini.',
  dokumen_terkunci: 'Dokumen sudah final/selesai atau sudah digantikan revisi; tidak bisa diubah lagi.',
  final_hanya_dokumen_sah: 'Hanya dokumen yang sudah disahkan (dan belum digantikan revisi) yang bisa ditandai final.',
  sudah_final: 'Dokumen ini sudah final.',
  belum_final: 'Dokumen ini belum final.',
  jenis_terkunci_tahap: 'Jenis tidak bisa diganti karena dokumen sudah punya tahap pekerjaan.',
  batas_tahap: 'Satu dokumen paling banyak 50 tahap.',
  jenis_tanpa_pengesahan: 'Jenis dokumen ini tidak disahkan; tandai Selesai setelah semua tahap diterima.',
  tahap_kosong: 'Catat minimal satu tahap pekerjaan sebelum menandai Selesai.',
  periode_tidak_sesuai: 'Pilih bulan/triwulan laporan.',
  anggaran_di_bawah_realisasi: 'Anggaran tidak boleh lebih kecil dari realisasi yang sudah terverifikasi.',
  dipa_baru_belum:
    'Revisi RPD baru bisa Selesai setelah tahap "DIPA baru terbit" diterima Kasubbagren dengan PDF DIPA terlampir.',
  dipa_belum_ditautkan: 'Tautkan dulu dokumen DIPA hasil revisi ini (baris "DIPA terkait" di detail).',
  dipa_tidak_sesuai: 'Pilih DIPA/Revisi DIPA tahun yang sama, yang tidak ditolak dan belum digantikan revisi.',
  bukan_revisi_anggaran: 'Dokumen ini bukan revisi anggaran.',
  revisi_kosong: 'Atur dulu daftar perubahan (dokumen dan angka barunya) sebelum menandai Selesai.',
  revisi_sudah_diterapkan:
    'Revisi ini sudah diterapkan ke anggaran/RPD dan tidak bisa dibuka kembali. Buat revisi baru untuk koreksi.',
  rpd_tidak_sama_anggaran: 'Total RPD 12 bulan harus sama dengan anggaran dokumennya. Perbarui daftar perubahan RPD.',
  pos_tidak_aktif:
    'Ada dokumen di daftar perubahan yang tidak lagi Final atau sudah digantikan revisi. Perbarui daftarnya.',
  tahun_tidak_cocok: 'Dokumen di daftar perubahan harus setahun anggaran dengan revisinya.',
  jenis_beda_alur: 'Jenis RKKS/pagu tidak bisa ditukar dengan jenis yang disahkan. Buat dokumen baru.',
  batas_lampiran: 'Batas jumlah lampiran tercapai (10 per jenis lampiran tahap, 30 per dokumen).',
  invalid_body: 'Isian tidak sesuai atau terlalu panjang.',
  invalid_file_type:
    'Berkas tidak valid. Lampiran tahap umumnya PDF (hasil unduhan myinterest boleh Excel/Word); lampiran dokumen boleh PDF, Excel (.xlsx), atau Word (.docx).',
  file_too_large: 'Ukuran berkas maksimal 20 MB.',
  one_file_required: 'Pilih satu berkas.',
  evidence_encryption_unavailable: 'Kunci enkripsi berkas belum dikonfigurasi di server. Hubungi administrator.',
  evidence_integrity_failure: 'Berkas gagal diperiksa keutuhannya. Unggah ulang.',
  not_found: 'Data sudah tidak ada. Muat ulang halaman.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export const labelJenis = (j: string) => JENIS.find(([k]) => k === j)?.[1] ?? j
