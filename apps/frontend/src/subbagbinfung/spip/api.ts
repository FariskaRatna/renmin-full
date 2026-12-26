import { makeApi } from '../../subbagsumda/SumdaBersama'

const BASE = '/api/v1/subbagbinfung/spip'

export const TIDAK_TERSEDIA = 'Modul SPIP tidak tersedia di server saat ini.'

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  not_found: 'Data tidak ditemukan.',
  sudah_ditarik: 'Data ini sudah dihapus sebelumnya.',
  version_conflict: 'Data sudah berubah sejak terakhir dimuat. Data dimuat ulang; periksa lalu ulangi.',
  master_nonaktif: 'Organisasi, uraian, atau butir yang dipilih sudah dinonaktifkan. Pilih yang aktif.',
  master_terpakai: 'Sudah dipakai oleh kegiatan (atau masih punya butir), jadi tidak bisa dihapus. Nonaktifkan saja.',
  nama_sudah_dipakai: 'Nama organisasi itu sudah ada.',
  kode_sudah_dipakai: 'Kode uraian itu sudah ada.',
  nomor_sudah_dipakai: 'Nomor butir itu sudah ada di uraian ini.',
  batas_master: 'Batas jumlah daftar sudah tercapai.',
  batas_kegiatan: 'Batas jumlah kegiatan untuk butir ini sudah tercapai.',
  batas_berkas: 'Batas berkas untuk kegiatan ini sudah tercapai (berkas aktif, atau total termasuk yang dihapus).',
  batas_versi: 'Batas versi untuk berkas ini sudah tercapai.',
  invalid_file_type:
    'Isi berkas tidak sesuai jenisnya atau rusak. Terima: PDF (tidak terkunci kata sandi), JPG, PNG, Word, Excel, PowerPoint tanpa makro.',
  file_too_large: 'Berkas lebih dari 10 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export const api = makeApi(ERRORS, TIDAK_TERSEDIA, BASE)

export const enc = encodeURIComponent

export const MUAT_ULANG = ['version_conflict', 'sudah_ditarik', 'not_found']

export const urlBerkas = (kegId: string, bid: string, versi: number | 'terbaru') =>
  `${BASE}/kegiatan/${enc(kegId)}/berkas/${enc(bid)}/versi/${versi}/berkas`
