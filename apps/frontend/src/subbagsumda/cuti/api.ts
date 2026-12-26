import { makeApi } from '../SumdaBersama'

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  self_review_forbidden:
    'Pencatat atau orang yang pernah mengubah isian/lampiran pengajuan ini tidak boleh memutusnya. Minta pemutus lain.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali tanggal dan jumlah hari.',
  invalid_body: 'Isian tidak dapat diproses.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  status_tidak_sesuai: 'Status sudah berubah atau tindakan belum berlaku (Selesai baru bisa mulai hari pertama cuti).',
  cuti_bertumpuk: 'Personel ini sudah punya cuti lain pada rentang tanggal tersebut.',
  personel_tidak_aktif: 'Cuti hanya untuk personel berstatus Aktif.',
  personel_terarsip: 'Personel sudah diarsipkan; pengajuan hanya bisa dibatalkan.',
  batas_lampiran: 'Batas 10 lampiran tercapai.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  invalid_file_type: 'Berkas harus PDF yang sah dan tidak terkunci kata sandi (nama berakhiran .pdf).',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  not_found: 'Data tidak ditemukan.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export const api = makeApi(ERRORS, 'Cuti & Perizinan tidak tersedia di server saat ini.')

export const enc = encodeURIComponent
