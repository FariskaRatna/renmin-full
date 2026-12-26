import { makeApi } from '../SumdaBersama'

export const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  uraian_ganda: 'Uraian ini sudah ada di tahun yang sama. Gunakan uraian lain atau ubah item yang sudah ada.',
  ada_realisasi:
    'Item yang sudah punya realisasi tidak bisa dihapus. Kosongkan realisasinya lebih dulu bila memang salah catat.',
  batas_item: 'Batas 500 item per tahun tercapai.',
  tahun_wajib: 'Tahun anggaran tidak terbaca dari judul berkas (T.A. NNNN). Pilih tahun lalu periksa ulang.',
  kategori_wajib: 'Pilih kategori untuk setiap item baru sebelum menyimpan.',
  berkas_bergalat: 'Masih ada baris galat. Perbaiki di Excel lalu periksa ulang.',
  tabel_rutin_tidak_ditemukan: 'Tabel "I. BELANJA RUTIN" tidak ditemukan di sheet ini.',
  sheet_tidak_ditemukan: 'Sheet RPD tidak ditemukan. Pilih sheet yang berisi tabel I. BELANJA RUTIN.',
  kolom_wajib_hilang: 'Kolom URAIAN dan PAGU harus ada di baris judul tabel I.',
  kolom_ganda: 'Ada judul kolom yang muncul dua kali. Hapus salah satunya lalu coba lagi.',
  kolom_terlalu_banyak: 'Baris judul berisi terlalu banyak kolom (maks. 64).',
  terlalu_banyak: 'Berkas berisi terlalu banyak baris. Bagi menjadi beberapa berkas.',
  bukan_xlsx: 'Berkas tidak bisa dibaca sebagai Excel (.xlsx). Simpan ulang sebagai "Excel Workbook" lalu coba lagi.',
  berkas_berubah: 'Berkas berbeda dari yang dipratinjau. Periksa ulang berkas sebelum menyimpan.',
  pratinjau_kedaluwarsa: 'Data RPD berubah sejak pratinjau. Periksa ulang berkas sebelum menyimpan.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Pilih tepat satu berkas.',
  invalid_file_type: 'Jenis atau nama berkas tidak sah.',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  not_found: 'Data tidak ditemukan.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export const api = makeApi(ERRORS, 'Modul Belanja Rutin tidak tersedia di server saat ini.')

export const R = '/pengadaan/rutin'

export const enc = encodeURIComponent
