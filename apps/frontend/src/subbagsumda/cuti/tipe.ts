import type { LampiranItem } from '../SumdaBersama'

export type Status = 'Diajukan' | 'Diproses' | 'Disetujui' | 'Ditolak' | 'Selesai' | 'Dibatalkan'

export type Cuti = {
  id: string
  jenis: string
  tanggalMulai: string
  tanggalSelesai: string
  tanggalKembali: string
  jumlahHari: number
  hariDisesuaikan: boolean
  status: Status
  catatan: string | null
  catatanDibatasi?: boolean
  version: number
  createdBy: string
  createdByName: string
  updatedBy: string
  decidedByName: string | null
  personel: { id: string; nrp: string; nip?: string; nama: string; status: string; terarsip: boolean }
}

export type Jatah = { tahun: number; jatah: number; terpakai: number; dalamProses: number; sisa: number }

export type Detail = {
  item: Cuti
  jatah: Jatah
  lampiran: LampiranItem[]
  riwayat: { dari: string | null; ke: string; catatan: string | null; oleh: string; pada: string }[]
}

export type Caps = { canRead: boolean; canManage: boolean; canApprove: boolean }

export type Kalender = {
  bulan: string
  hari: { tanggal: string; items: { id: string; nama: string; jenis: string; status: Status }[] }[]
  terpotong: boolean
}
