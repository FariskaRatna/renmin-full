import type { Jenis, Status, Nilai } from './tipe'

export const JENIS: { key: Jenis; label: string; bantuan: string }[] = [
  { key: 'UKP', label: 'UKP (kenaikan pangkat)', bantuan: 'Mengubah pangkat/golongan saat Selesai.' },
  { key: 'KGB', label: 'KGB (kenaikan gaji berkala)', bantuan: 'Pengajuan lama. KGB baru dicatat di menu KGB.' },
  { key: 'MUTASI', label: 'Mutasi', bantuan: 'Mengubah jabatan dan/atau unit kerja saat Selesai.' },
  { key: 'PENYESUAIAN_JABATAN', label: 'Penyesuaian jabatan', bantuan: 'Mengubah jabatan saat Selesai.' },
]

export const JENIS_BARU = JENIS.filter((j) => j.key !== 'KGB')

export const JENIS_LABEL: Record<Jenis, string> = {
  UKP: 'UKP',
  KGB: 'KGB',
  MUTASI: 'Mutasi',
  PENYESUAIAN_JABATAN: 'Penyesuaian jabatan',
}

export const STATUS: Status[] = ['Diajukan', 'Diproses', 'Disetujui', 'Ditolak', 'Selesai', 'Dibatalkan']

export const FIELD: Record<Jenis, (keyof Nilai)[]> = {
  UKP: ['pangkat'],
  KGB: [],
  MUTASI: ['jabatan', 'bagian'],
  PENYESUAIAN_JABATAN: ['jabatan'],
}

export const FIELD_LABEL: Record<keyof Nilai, string> = {
  pangkat: 'Pangkat / golongan',
  jabatan: 'Jabatan',
  bagian: 'Bagian',
}

export const GOLONGAN_PNS = ['I', 'II', 'III', 'IV'].flatMap((g) =>
  (g === 'IV' ? ['a', 'b', 'c', 'd', 'e'] : ['a', 'b', 'c', 'd']).map((r) => `${g}/${r}`),
)

export const MAKS_PDF = 5 * 1024 * 1024
