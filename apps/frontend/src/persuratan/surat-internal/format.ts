import type { UnitKey, Surat } from './tipe'
import { KEPADA_INTERNAL, KEPADA_UNIT } from './konstanta'

export function unitDariKepada(kepada: string | undefined): UnitKey[] {
  const k = (kepada ?? '').trim().toLowerCase()
  const lama: Record<string, string> = {
    kaurmin: 'urmin',
    kasubbagren: 'subbagren',
    kasubbagsumda: 'subbagsumda',
    kasubbagbinfung: 'subbagbinfung',
    'para kasubbag': 'seluruh subbag',
  }
  const key = lama[k] ?? k
  return KEPADA_INTERNAL.find((x) => x.label.toLowerCase() === key)?.units ?? []
}

export const tgl = (iso: string | null | undefined) =>
  iso
    ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : ''

export const ukuran = (n: number) =>
  n >= 1048576
    ? `${(n / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`

export const tujuanText = (s: Surat) =>
  [...s.tujuan.map((t) => KEPADA_UNIT[t.unit] ?? t.label), ...(s.tujuanEksternal ? [s.tujuanEksternal] : [])].join(', ')
