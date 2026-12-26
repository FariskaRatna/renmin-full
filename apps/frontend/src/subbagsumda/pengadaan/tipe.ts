import type { Persiapan, Pemilihan, Kontrak, Pelaksanaan, SerahTerima, TahapSelesai } from '../almatsus'

export type ViewPengadaan = 'dashboard' | 'paket' | 'rekap' | 'rutin'

export type Status = 'Persiapan' | 'Berjalan' | 'Tertunda' | 'Selesai' | 'Dibatalkan'

export type Paket = {
  id: string
  nomor: string
  nama: string
  jenis: string
  referensiRen: string
  nilai: string
  penanggungJawab: string
  penyedia: string
  tanggalMulai: string
  targetSelesai: string
  catatan: string
  tahap: number
  tahapLabel: string
  fisik: number
  status: Status
  tanggalSerahTerima: string
  sisaHari: number
  perhatian: boolean
  jumlahDokumen: number
  adaBast: boolean
  version: number
  createdByName: string
  updatedAt: string
  updatedByName: string
}

export type Dokumen = {
  id: string
  nama: string
  nomor: string
  jenis: string
  jenisLabel: string
  tanggal: string
  createdByName: string
  berkas: { filename: string; size: number; uploadedAt: string; uploadedByName: string } | null
}

export type Detail = {
  item: Paket
  persiapan: Persiapan
  pemilihan: Pemilihan
  kontrak: Kontrak
  pelaksanaan: Pelaksanaan
  serahTerima: SerahTerima
  tahapSelesai: TahapSelesai[]
  dokumen: Dokumen[]
  riwayat: { peristiwa: string; ringkasan: string; catatan: string; oleh: string; pada: string }[]
  riwayatTerpotong: boolean
}

export type Caps = {
  canRead: boolean
  canManage: boolean
  canExport: boolean
  ambangHari: number
  maksLampiran: number
  opsi: {
    jenis: string[]
    status: Status[]
    tahap: { kode: number; label: string }[]
    jenisDokumen: { kode: string; label: string }[]
  }
}

export type Ringkasan = {
  hariIni: string
  total: { paket: number; nilai: string }
  aktif: number
  perluPerhatian: number
  mendekati: number
  selesai: { jumlah: number; persen: number }
  perStatus: { status: Status; jumlah: number; nilai: string }[]
  perTahap: { tahap: number; label: string; jumlah: number }[]
  tenggat: { lewat: number; h7: number; h14: number; lebih: number }
  ketepatan: { tepat: number; terlambat: number }
  tren: { bulan: string; jumlah: number; nilai: string }[]
  tindakLanjut: {
    id: string
    nomor: string
    nama: string
    status: Status
    tahapLabel: string
    fisik: number
    targetSelesai: string
    sisaHari: number
    alasan: 'lewat_target' | 'mendekati' | 'tertunda'
  }[]
}

export type Halaman<T> = { items: T[]; total: number; page: number; size: number }

export type NavPengadaan = (view: ViewPengadaan, o?: { recordID?: string; tab?: string }) => void
