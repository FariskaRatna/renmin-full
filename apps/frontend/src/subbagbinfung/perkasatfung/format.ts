import { ApiError } from '../../subbagsumda/SumdaBersama'
import { BASE } from './menu'
import type { Tahap, Caps } from './tipe'

export const enc = encodeURIComponent

export const kode = (e: unknown) => (e instanceof ApiError ? e.code : '')

export const hariIni = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())

export const urlBerkas = (path: string, id: string, tahapId: string, lampId: string, versi: number | 'terbaru') =>
  `${BASE}${path}/${enc(id)}/tahapan/${enc(tahapId)}/lampiran/${enc(lampId)}/versi/${versi}/berkas`

export function urutLampiran(t: Tahap, caps: Caps) {
  if (t.jenis !== 'rapat') return t.lampiran
  const urutan = new Map(caps.opsi.jenisLampiran.map((o, i) => [o.kode, i]))
  return [...t.lampiran].sort((a, b) => (urutan.get(a.jenis) ?? 99) - (urutan.get(b.jenis) ?? 99))
}

export const LABEL_FIELD: Record<string, string> = {
  tentang: 'Tentang',
  nomor: 'Nomor',
  tahun: 'Tahun',
  rujukan: 'Rujukan',
  nama: 'Nama kegiatan',
  tanggal: 'Tanggal',
  catatan: 'Catatan',
  alasan: 'Alasan',
}
