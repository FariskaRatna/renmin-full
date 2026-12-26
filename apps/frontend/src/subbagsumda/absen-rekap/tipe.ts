export type Jenis = 'perbagian' | 'perpangkat' | 'detail' | 'jabatan' | 'polwan'

export type Kol = { bagDit: number; satgaswil: number; luarStruktur: number; tanpaFormasi: number }

export type Arsip = {
  periode: string
  versi: number
  aktif: boolean
  ditutupAt: string
  ditutupOleh: { nama: string }
  baris: number
}

export type Respons<T> = {
  jenis: Jenis
  sumber: 'hari_ini' | 'arsip'
  periode: string | null
  versi: number | null
  aktif: boolean | null
  dihitungAt: string
  data: T
}

export type DspGol = { golongan: string; label: string; dsp: number | null; version: number }
