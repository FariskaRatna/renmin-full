import type { Status, Tahap } from './tipe'

export const STATUS: Status[] = ['Aktif', 'Tidak aktif']

export const TANDA = ['Polki', 'Polwan', 'PNS Wanita']

export const AGAMA = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu']

export const SL = ['Ada', 'Sudah']

export const PERNIKAHAN = ['Menikah', 'Belum menikah']

export const SL_KOLOM = [
  ['sl8', 'SL 8'],
  ['sl16', 'SL 16'],
  ['sl24', 'SL 24'],
  ['sl25', 'SL 25'],
  ['sl32', 'SL 32'],
] as const

export const TAHAP: { key: Tahap; label: string; rentang: string }[] = [
  { key: 'H-60', label: '2 bulan lagi', rentang: '31–60 hari' },
  { key: 'H-30', label: '1 bulan lagi', rentang: '15–30 hari' },
  { key: 'H-14', label: '2 minggu lagi', rentang: '8–14 hari' },
  { key: 'H-7', label: '1 minggu lagi', rentang: '1–7 hari' },
  { key: 'JATUH_TEMPO', label: 'Jatuh tempo', rentang: 'hari ini atau terlewat' },
]

export const GOLONGAN_PNS = ['I', 'II', 'III', 'IV'].flatMap((g) =>
  (g === 'IV' ? ['a', 'b', 'c', 'd', 'e'] : ['a', 'b', 'c', 'd']).map((r) => `${g}/${r}`),
)

export const JENIS_KARIER_LABEL: Record<string, string> = {
  UKP: 'UKP',
  KGB: 'KGB',
  MUTASI: 'Mutasi',
  PENYESUAIAN_JABATAN: 'Penyesuaian jabatan',
}
