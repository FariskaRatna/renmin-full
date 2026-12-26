import { tgl } from '../SumdaBersama'
import type { Cuti } from './tipe'

export const hariIniWib = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())

export function hariKerja(mulai: string, selesai: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(mulai) || !/^\d{4}-\d{2}-\d{2}$/.test(selesai) || selesai < mulai) return 0
  let n = 0
  for (let t = Date.parse(`${mulai}T00:00:00Z`), b = Date.parse(`${selesai}T00:00:00Z`); t <= b; t += 86400000) {
    const d = new Date(t).getUTCDay()
    if (d !== 0 && d !== 6) n++
  }
  return n
}

export const rentangTeks = (c: Cuti) =>
  `${tgl(c.tanggalMulai)}${c.tanggalSelesai !== c.tanggalMulai ? ` – ${tgl(c.tanggalKembali || c.tanggalSelesai)}` : ''}`
