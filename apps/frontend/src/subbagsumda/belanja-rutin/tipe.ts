type Kategori = { kode: string; label: string }

export type Opsi = {
  canRead: boolean
  canManage: boolean
  canExport: boolean
  kategori: Kategori[]
  tahun: number[]
  tahunBerjalan: number
  tahunBawaan: number
  maksItem: number
  maksPdf: number
}

export type Bulan = { bulan: number; rencana: string; realisasi: string }

export type Item = {
  id: string
  tahun: number
  urut: number
  kategori: string
  kategoriLabel: string
  uraian: string
  noKontrak: string
  volume: string | null
  satuan: string
  pagu: string
  nilaiKontrak: string | null
  catatan: string
  bulan: Bulan[]
  totalRpd: string
  totalRealisasi: string
  sisaPagu: string
  melebihiPagu: boolean
  penyerapan: string | null
  kontrak: { filename: string; size: number; uploadedAt: string; uploadedByName: string } | null
  version: number
  createdAt: string
  createdByName: string
  updatedAt: string
  updatedByName: string
}

type Subtotal = {
  jumlah: number
  pagu: string
  nilaiKontrak: string
  totalRpd: string
  totalRealisasi: string
  sisaPagu: string
  penyerapan: string | null
  melebihiPagu: number
  bulan: Bulan[]
}

export type Daftar = { tahun: number; items: Item[]; subtotal: Subtotal; jumlah: number }

export type Ringkasan = {
  tahun: number
  tahunTersedia: number[]
  tahunBerjalan: number
  jumlahItem: number
  pagu: string
  totalRpd: string
  totalRealisasi: string
  sisaPagu: string
  penyerapan: string | null
  melebihiPagu: number
  perBulan: Bulan[]
  perKategori: { kode: string; label: string; jumlah: number; pagu: string; totalRpd: string; totalRealisasi: string }[]
}

export type Tampil = 'rencana' | 'realisasi' | 'keduanya'

type BarisImpor = {
  barisExcel: number
  status: 'baru' | 'ubah' | 'sama' | 'galat'
  uraian: string
  kategori: string | null
  kategoriTebakan: string | null
  volumeTeks: string
  volume: string | null
  satuan: string
  pagu: string | null
  nilaiKontrak: string | null
  noKontrak: string
  rencana: string[] | null
  perubahan?: { kolom: string; lama: unknown; baru: unknown }[]
  galat?: { kode: string; kolom?: string }
}

export type Pratinjau = {
  sidik: string
  harap: string
  tahun: number
  tahunJudul: number | null
  sheet: string
  sheets: string[]
  kolom: { dikenali: string[]; diabaikan: string[] }
  ringkasan: { baris: number; baru: number; ubah: number; sama: number; galat: number; peringatan: number }
  itemTersimpan: number
  baris: BarisImpor[]
  peringatan: { barisExcel: number | null; kode: string }[]
}
