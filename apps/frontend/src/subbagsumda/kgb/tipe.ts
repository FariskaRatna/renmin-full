export type Status = 'terlewat' | 'jatuh_tempo' | 'akan_datang' | 'tercatat' | 'belum_ada_tmt'

export type BarisJadwal = {
  personel: {
    id: string
    nrp: string
    nip: string
    nama: string
    jenis: string
    pangkat: string
    pangkatLabel: string
    bagian: string
    version: number
  }
  tmtKgb: string
  mkg: number | null
  kgb: string
  sisaHari: number | null
  status: Status
  sudahTercatat: boolean
  menjelangPensiun: boolean
  setelahPensiun: boolean
  tanggalPensiun: string
  usulan: { tmt: string; mkg: number | null; berikutnya: string; mkgBerikutnya: number | null } | null
}

export type Jadwal = {
  ringkas: Record<Status, number>
  items: BarisJadwal[]
  total: number
  page: number
  size: number
}

export type Hak = {
  canRead: boolean
  canManage: boolean
  canImport: boolean
  canExport: boolean
  ambangHari: number
  bulanPensiun: number
}

export type Kgb = {
  id: string
  personelId: string
  nama: string
  nrp: string
  nip: string
  jenis: string
  pangkatKode: string
  pangkatLabel: string
  pangkatGolongan: string
  bagian: string
  tmt: string
  mkg: number
  gajiLama: number
  gajiBaru: number
  kepDari: string
  kepNomor: string
  kepTanggal: string
  kepTmt: string
  kepMkg: string
  berikutnya: string
  sudahMaksimal: boolean
  skGajiNomor: string
  skGajiTanggal: string
  keterangan: string
  sumber: 'manual' | 'impor'
  version: number
  createdAt: string
  createdByName: string
  updatedAt: string
  updatedByName: string
}

type Riwayat = {
  peristiwa: 'catat' | 'koreksi' | 'arsip' | 'impor'
  fields: string[]
  masterMaju: boolean
  oleh: string
  pada: string
}

export type Detail = {
  item: Kgb
  personel: { tmtKgb: string; kgb: string; version: number } | null
  riwayat: Riwayat[]
  riwayatTerpotong: boolean
}

export type Rekap = {
  tahun: number[]
  kelompok: {
    kode: string
    baris: { pangkatKode: string; label: string; perTahun: number[]; total: number }[]
    subtotal: { perTahun: number[]; total: number }
  }[]
  total: { perTahun: number[]; total: number }
  tanpaSkGaji: number
}

export type Awal = {
  personel: {
    id: string
    nrp: string
    nip: string
    nama: string
    jenis: string
    pangkat: string
    pangkatLabel: string
    bagian: string
    version: number
  }
  tmtKgb: string
  kgb: string
  usulan: BarisJadwal['usulan']
}

export type TabKgb = 'jadwal' | 'register' | 'rekap' | 'impor'

export type Isian = {
  pangkatGolongan: string
  bagian: string
  tmt: string
  mkg: string
  gajiLama: string
  gajiBaru: string
  kepDari: string
  kepNomor: string
  kepTanggal: string
  kepTmt: string
  kepMkg: string
  berikutnya: string
  sudahMaksimal: boolean
  skGajiNomor: string
  skGajiTanggal: string
  keterangan: string
}
