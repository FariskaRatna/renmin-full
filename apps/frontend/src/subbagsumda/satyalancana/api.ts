import { makeApi } from '../SumdaBersama'

export const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  duplicate_sl: 'Penerimaan Satyalancana jenis ini untuk personel tersebut sudah ada di register.',
  belum_memenuhi:
    'Masa dinas personel ini belum cukup untuk jenis tersebut per 1 Juli tahun Kep. Periksa tanggal Kep, jenis, atau TMT di Master Personel.',
  bukan_polri: 'Satyalancana Pengabdian hanya untuk personel Polri. PNS tidak dihitung.',
  kep_masa_depan: 'Tanggal Kep tidak boleh lebih dari 30 hari setelah hari ini. Periksa kembali tanggal Kep.',
  personel_terarsip: 'Personel sudah diarsipkan di Master Personel.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  not_found: 'Data tidak ditemukan (mungkin sudah diarsipkan).',
  terlalu_banyak: 'Data terlalu banyak untuk diunduh sekaligus.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export const api = makeApi(ERRORS, 'Satyalancana tidak tersedia di server saat ini.')

export const enc = encodeURIComponent
