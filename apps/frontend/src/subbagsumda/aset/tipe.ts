import type { LampiranItem } from '../SumdaBersama'

export type StatusAset = 'Aktif' | 'Pemeliharaan' | 'Usulan Penghapusan' | 'Dihapus'

export type Tahap = 'H-14' | 'JATUH_TEMPO'

export type Aset = {
  id: string
  kodeBmn: string
  nama: string
  kategori: string
  merekTipe: string
  tahunPerolehan: number | null
  jumlah: number
  satuan: string
  lokasi: string
  kondisi: string
  penanggungJawab: {
    id: string | null
    nama: string | null
    nrp: string | null
    nip?: string | null
    terarsip: boolean
    teks: string
  }
  jadwalPemeliharaan: string
  sisaHari: number | null
  tahap: Tahap | null
  status: StatusAset
  statusSebelum: string | null
  usulan: { alasan: string; oleh: string; olehNama: string; pada: string } | null
  decidedByName: string | null
  catatan: string
  salinan: boolean
  version: number
  updatedBy: string
}

export type Entri = {
  id: string
  tanggal: string
  jenis: string
  uraian: string
  pelaksana: string
  kondisi: string
  jadwalBerikutnya: string
  koreksiDari: string | null
  olehNama: string
}

export type Detail = {
  item: Aset
  pemeliharaan: Entri[]
  pemeliharaanTerpotong: boolean
  lampiran: LampiranItem[]
  riwayat: { dari: string | null; ke: string; catatan: string; oleh: string; pada: string }[]
}

export type Caps = { canRead: boolean; canManage: boolean; canApprove: boolean }
