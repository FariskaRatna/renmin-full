import { makeApi, useDaftar } from '../SumdaBersama'

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  self_review_forbidden:
    'Pengusul, atau orang yang mengubah lampiran sejak usulan, tidak boleh memutus penghapusan ini.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  status_tidak_sesuai:
    'Tindakan ini tidak berlaku untuk status aset sekarang (aset dibekukan selama usulan penghapusan; aset Dihapus hanya-baca).',
  kode_bmn_ganda: 'Kode BMN sudah dipakai aset lain.',
  lampiran_wajib: 'Unggah SK/berita acara penghapusan (PDF) dulu; lampiran harus diunggah setelah usulan dibuat.',
  personel_terarsip: 'Personel itu sudah diarsipkan; pilih penanggung jawab lain.',
  batas_lampiran: 'Batas 10 lampiran tercapai.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  invalid_file_type: 'Berkas harus PDF yang sah dan tidak terkunci kata sandi (nama berakhiran .pdf).',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  not_found: 'Data tidak ditemukan.',
  pilihan_tidak_dikenal: 'Pilihan tidak ada di daftar (mungkin baru diganti Superadmin). Muat ulang lalu pilih lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export const api = makeApi(ERRORS, 'Inventaris & BMN tidak tersedia di server saat ini.')

export const useOpsiAset = () =>
  useDaftar(() => api<{ kategori: string[]; kondisi: string[] }>('/aset/opsi'), {
    kategori: [] as string[],
    kondisi: [] as string[],
  })

export const enc = encodeURIComponent
