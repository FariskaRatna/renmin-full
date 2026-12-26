import { createContext, useContext } from 'react'
import { makeApi } from '../../subbagsumda/SumdaBersama'
import type { Menu } from './tipe'

export const BASE = '/api/v1/subbagbinfung'

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  not_found: 'Data tidak ditemukan.',
  sudah_dihapus: 'Data ini sudah dihapus sebelumnya.',
  version_conflict:
    'Data sudah berubah sejak terakhir dimuat (oleh Anda di bagian lain atau pengguna lain). Data dimuat ulang; periksa lalu ulangi.',
  batas_versi: 'Batas versi untuk berkas ini sudah tercapai.',
  batas_lampiran: 'Batas berkas untuk dokumen ini sudah tercapai (berkas aktif, atau total termasuk yang dihapus).',
  invalid_file_type:
    'Isi berkas tidak sesuai jenisnya atau rusak. Terima: PDF (tidak terkunci kata sandi) dan Word tanpa makro (.docx).',
  file_too_large: 'Berkas lebih dari 10 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

function menu(path: Menu['path'], nama: string, contohJudul: string, contohTentang: string): Menu {
  const tidakTersedia = `Modul ${nama} tidak tersedia di server saat ini.`
  return { path, nama, contohJudul, contohTentang, tidakTersedia, api: makeApi(ERRORS, tidakTersedia, BASE) }
}

export const MENU_DOKUMEN_HUKUM = menu(
  'dokumen-hukum',
  'Dokumen Hukum',
  'Undang-Undang Nomor 2 Tahun 2002',
  'Kepolisian Negara Republik Indonesia',
)

export const MENU_PERPOL = menu(
  'perpol',
  'Perpol',
  'Peraturan Kepolisian Negara Republik Indonesia Nomor 7 Tahun 2022',
  'Kode Etik Profesi dan Komisi Kode Etik Kepolisian Negara Republik Indonesia',
)

export const MenuCtx = createContext<Menu>(MENU_DOKUMEN_HUKUM)

export const useMenu = () => useContext(MenuCtx)
