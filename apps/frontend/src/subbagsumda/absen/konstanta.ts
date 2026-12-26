import type { Keadaan } from './tipe'

export const TANPA_FORMASI = 'tanpa-formasi'

export const SIZES = [10, 50, 100] as const

export const KEADAAN: Record<Keadaan, string> = {
  terisi: 'Terisi',
  lowong: 'Lowong',
  lebih: 'Lebih dari DSP',
  luar: 'Di luar formasi',
}
