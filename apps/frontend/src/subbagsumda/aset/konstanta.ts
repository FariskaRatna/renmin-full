import type { StatusAset } from './tipe'

export const STATUS: StatusAset[] = ['Aktif', 'Pemeliharaan', 'Usulan Penghapusan', 'Dihapus']

export const JENIS: Record<string, string> = { RUTIN: 'Rutin', PERBAIKAN: 'Perbaikan', PEMERIKSAAN: 'Pemeriksaan' }
