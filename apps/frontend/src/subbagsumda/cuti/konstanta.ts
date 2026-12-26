import type { Status } from './tipe'

export const JENIS_CUTI: Record<string, string> = {
  TAHUNAN: 'Tahunan',
  SAKIT: 'Sakit',
  ALASAN_PENTING: 'Alasan penting',
  BESAR: 'Besar',
  LAINNYA: 'Lainnya',
}

export const STATUS: Status[] = ['Diajukan', 'Diproses', 'Disetujui', 'Ditolak', 'Selesai', 'Dibatalkan']

export const PETUNJUK_SAKIT = 'Jangan menulis diagnosis atau keterangan medis.'
