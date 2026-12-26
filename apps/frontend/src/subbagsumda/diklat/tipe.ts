export type StatusK = 'Terjadwal' | 'Berjalan' | 'Selesai' | 'Dibatalkan'

export type Hasil = 'Belum' | 'Lulus' | 'Tidak lulus' | 'Tidak hadir'

export type Tahap = 'H-60' | 'H-30' | 'KEDALUWARSA'

export type Lampiran = {
  id: string
  filename: string
  size: number
  uploadedBy: string
  uploadedByName: string
  uploadedAt: string
}

export type Kegiatan = {
  id: string
  nama: string
  jenis: string
  penyelenggara: string
  lokasi: string
  nomorSurat: string
  tanggalMulai: string
  tanggalSelesai: string
  status: StatusK
  catatan: string
  version: number
  salinan: boolean
  jumlahPeserta: number
  createdByName: string
}

export type Peserta = {
  id: string
  personelId: string
  nrp: string
  nip?: string
  nama: string
  personelStatus: string
  terarsip: boolean
  pangkatLabel: string
  bagian: string
  hasil: Hasil
  nomorSertifikat: string
  keterangan: string
  version: number
  kompetensiId: string | null
  lampiran: Lampiran[]
}

export type DetailK = {
  item: Kegiatan
  peserta: Peserta[]
  lampiran: Lampiran[]
  riwayat: { dari: string | null; ke: string; catatan: string; oleh: string; pada: string }[]
}

export type Kompetensi = {
  id: string
  personelId: string
  nama: string
  kategori: string
  nomor: string
  penerbit: string
  tanggalTerbit: string
  berlakuSampai: string
  catatan: string
  version: number
  dariPesertaId: string | null
  dariDiklat: { id: string; nama: string } | null
  personel: { id: string; nrp: string; nip?: string; nama: string; status: string; terarsip: boolean }
  sisaHari: number | null
  tahap: Tahap | null
}

export type Caps = { canRead: boolean; canManage: boolean; canArchive: boolean }

export type PersonelCari = { id: string; nrp: string; nip?: string; nama: string; status: string }
