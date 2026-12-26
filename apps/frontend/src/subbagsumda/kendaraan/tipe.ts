export type Golongan = 'R2' | 'R4'

export type StatusK = 'Aktif' | 'Perbaikan' | 'Usulan Penghapusan' | 'Dihapus'

export type TahapPs = 'H-30' | 'JATUH_TEMPO'

export type TahapServis = 'H-14' | 'JATUH_TEMPO'

export type Pemegang = {
  personelId: string | null
  nama: string | null
  pangkatLabel: string
  nrp: string
  nip: string
  terarsip: boolean
  teks: string
  jabatan: string
} | null

export type Kendaraan = {
  id: string
  golongan: Golongan
  jenis: string
  merekTipe: string
  nopolDinas: string
  nomorMesin: string
  nomorRangka: string
  tahun: number | null
  cc: number | null
  kondisi: string
  bbm: string
  kodeBarang: string
  nup: number | null
  tanpaNup: boolean
  subsatker: string
  luarSatker: boolean
  pemegang: Pemegang
  tanggalPajak: string
  sisaHariPajak: number | null
  tahapPajak: TahapPs | null
  tanggalStnk: string
  sisaHariStnk: number | null
  tahapStnk: TahapPs | null
  jadwalServis: string
  sisaHariServis: number | null
  tahapServis: TahapServis | null
  catatan: string
  status: StatusK
  statusSebelum: string | null
  usulan: { alasan: string; oleh: string; olehNama: string; pada: string } | null
  decidedByName: string | null
  decidedAt: string | null
  version: number
}

export type EntriPemegang = {
  id: string
  urutan: number
  asal: 'awal' | 'impor' | 'serah_terima' | 'koreksi'
  tanggal: string
  personelId: string | null
  nama: string | null
  pangkatLabel: string
  nrp: string
  nip: string
  teks: string
  jabatan: string
  subsatker: string
  luarSatker: boolean
  catatan: string
  lampiranId: string | null
  koreksiDari: string | null
  olehNama: string
  pada: string
}

export type Servis = {
  id: string
  tanggal: string
  jenis: string
  uraian: string
  pelaksana: string
  km: number | null
  kondisi: string
  jadwalBerikutnya: string
  koreksiDari: string | null
  olehNama: string
  pada: string
}

export type Lampiran = {
  id: string
  jenis: string
  filename: string
  size: number
  uploadedBy: string
  uploadedByName: string
  uploadedAt: string
}

export type Detail = {
  item: Kendaraan
  pemegang: EntriPemegang[]
  servis: Servis[]
  servisTerpotong: boolean
  lampiran: Lampiran[]
  riwayat: { dari: string | null; ke: string; catatan: string; oleh: string; pada: string }[]
}

export type Caps = { canRead: boolean; canManage: boolean; canApprove: boolean }

export type Opsi = { jenis: string[]; jenisLama: string[]; subsatker: string[] }

export type JenisJadwal = 'pajak' | 'stnk' | 'servis'

export type Jadwal = {
  ringkas: { pajak: Record<TahapPs, number>; stnk: Record<TahapPs, number>; servis: Record<TahapServis, number> }
  items: {
    jenisJadwal: JenisJadwal
    tanggal: string
    sisaHari: number | null
    tahap: TahapPs | TahapServis
    kendaraan: Kendaraan
  }[]
}

export type Rekap = {
  total: number
  perGolongan: Record<Golongan, number>
  luarSatker: number
  tanpaNup: number
  perSubsatker: { subsatker: string; R2: number; R4: number; total: number }[]
  perJenis: { golongan: Golongan; jenis: string; jumlah: number }[]
  perKondisi: { kondisi: string; jumlah: number }[]
}

export type TabKendaraan = 'daftar' | 'jadwal' | 'rekap' | 'impor'
