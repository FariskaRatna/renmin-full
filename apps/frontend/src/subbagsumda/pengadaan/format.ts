import { BULAN_PENDEK, STATUS } from './konstanta'
import type { Status } from './tipe'

export function rupiah(n: string | number) {
  try {
    return `Rp ${BigInt(n).toLocaleString('id-ID')}`
  } catch {
    return 'Rp 0'
  }
}

export function rupiahRingkas(n: string) {
  const x = Number(n)
  if (x >= 1e9) return `Rp ${(x / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 })} M`
  if (x >= 1e6) return `Rp ${(x / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`
  return rupiah(n)
}

export const labelBulan = (k: string) => `${BULAN_PENDEK[Number(k.slice(5, 7)) - 1]} ${k.slice(2, 4)}`

export const sisaTeks = (n: number) => (n < 0 ? `lewat ${-n} hari` : n === 0 ? 'hari ini' : `${n} hari lagi`)

export function filterDariTab(tab?: string) {
  const f = { status: '', tahap: '', bulan: '', perhatian: false }
  if (!tab) return f
  if (tab === 'perhatian') f.perhatian = true
  else if (tab.startsWith('status-') && STATUS.includes(tab.slice(7) as Status)) f.status = tab.slice(7)
  else if (/^tahap-[0-4]$/.test(tab)) f.tahap = tab.slice(6)
  else if (/^bulan-\d{4}-\d{2}$/.test(tab)) f.bulan = tab.slice(6)
  return f
}
