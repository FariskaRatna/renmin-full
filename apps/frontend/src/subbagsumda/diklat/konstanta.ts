import type { StatusK, Hasil, Tahap } from './tipe'

export const STATUS: StatusK[] = ['Terjadwal', 'Berjalan', 'Selesai', 'Dibatalkan']

export const HASIL: Hasil[] = ['Belum', 'Lulus', 'Tidak lulus', 'Tidak hadir']

export const TAHAP: { key: Tahap; label: string }[] = [
  { key: 'H-60', label: 'H-60 · 2 bulan' },
  { key: 'H-30', label: 'H-30 · 1 bulan' },
  { key: 'KEDALUWARSA', label: 'Kedaluwarsa' },
]
