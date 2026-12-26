import { createContext, useContext } from 'react'
import { RUJUKAN_ERRORS } from '../BinfungRujukan'
import { makeApi } from '../../subbagsumda/SumdaBersama'
import type { MenuId, MenuDokumen } from './tipe'

export const BASE = '/api/v1/subbagbinfung'

const errorsFor = (L: string): Record<string, string> => ({
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  not_found: 'Data tidak ditemukan. Mungkin sudah dihapus.',
  perkasatfung_sah: `${L} ini sudah Sah dan terkunci. Perubahan aturan dilakukan dengan membuat ${L} baru.`,
  nomor_sudah_dipakai: `Nomor dan tahun tersebut sudah dipakai ${L} lain.`,
  nomor_tahun_wajib: 'Isi nomor dan tahun lebih dulu sebelum mengesahkan.',
  tahapan_wajib: 'Tambahkan minimal satu tahapan sebelum mengesahkan.',
  pernah_ada_tahapan: `${L} yang pernah punya tahapan tidak dapat dihapus (termasuk tahapan yang sudah dihapus). Biarkan sebagai Konsep atau lanjutkan pengerjaannya.`,
  batas_versi: 'Batas versi berkas untuk lampiran ini sudah tercapai.',
  batas_lampiran: 'Batas lampiran untuk tahapan ini sudah tercapai (lampiran aktif, atau total termasuk yang dihapus).',
  batas_tahapan: `Batas jumlah tahapan untuk satu ${L} sudah tercapai.`,
  sudah_ditarik: 'Data ini sudah dihapus sebelumnya.',
  version_conflict:
    'Data sudah berubah sejak terakhir dimuat (oleh Anda di bagian lain atau pengguna lain). Data dimuat ulang; periksa lalu ulangi.',
  invalid_file_type:
    'Isi berkas tidak sesuai jenisnya atau rusak. Terima: PDF (tidak terkunci kata sandi), JPG, PNG, Word/Excel/PowerPoint tanpa makro (.docx/.xlsx/.pptx).',
  tipe_tidak_sesuai_jenis: 'Format berkas ini tidak diterima untuk jenis lampiran tersebut.',
  jenis_lampiran_wajib:
    'Pilih jenis lampiran (Sprin, Undangan, Materi, Absen, Foto dokumentasi, Notulen, atau Rujukan).',
  file_too_large: 'Berkas lebih dari 10 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
  ...RUJUKAN_ERRORS,
})

const menuDokumen = (id: MenuId, label: string, hierarki: string, hintHierarki: string): MenuDokumen => ({
  id,
  path: `/${id}`,
  label,
  hierarki,
  hintHierarki,
  api: makeApi(errorsFor(label), `Modul ${label} tidak tersedia di server saat ini.`, BASE),
})

export const MENU_PERKAP = menuDokumen('perkap', 'Perkap', 'Perkap', 'Otomatis untuk menu Perkap; tidak dapat diubah.')

export const MENU_PERKASATFUNG = menuDokumen(
  'perkasatfung',
  'Perkasatfung',
  'Perkadensus',
  'Otomatis untuk lingkup Densus; tidak dapat diubah.',
)

export const MENU_SOP = menuDokumen('sop', 'SOP', 'SOP', 'Otomatis untuk menu SOP; tidak dapat diubah.')

export const MenuCtx = createContext<MenuDokumen>(MENU_PERKASATFUNG)

export const useMenu = () => useContext(MenuCtx)
