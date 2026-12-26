export type Kategori = 'baru' | 'tertunggak'

type Personel = {
  id: string
  nrp: string
  nip: string
  nama: string
  pangkat: string
  pangkatLabel: string
  bagian: string
  version: number
}

export type BarisCalon = {
  personel: Personel
  jenis: number
  dasar: 'tmt_mds' | 'tmt_pangkat_pertama'
  tanggalDasar: string
  tanggalMemenuhi: string
  kategori: Kategori
  masaDinasTahun: number
  tandaKehormatan: string
  jenisLebihTinggiAda: boolean
  pensiunSebelumPatokan: boolean
  tanggalPensiun: string
}

type Ringkas = Record<string, { baru: number; tertunggak: number }> & { belumAdaTmt?: number }

export type Calon = { tahun: number; ringkas: Ringkas; items: BarisCalon[]; total: number; page: number; size: number }

export type Hak = {
  canRead: boolean
  canManage: boolean
  canExport: boolean
  jenis: number[]
  patokan: string
  tahunIni: number
}

export type Sl = {
  id: string
  personelId: string
  jenis: number
  nama: string
  nrp: string
  nip: string
  pangkat: string
  pangkatLabel: string
  bagian: string
  kepNomor: string
  kepTanggal: string
  keterangan: string
  version: number
  createdAt: string
  createdByName: string
  updatedAt: string
  updatedByName: string
}

type Riwayat = {
  peristiwa: 'catat' | 'koreksi' | 'arsip'
  fields: string[]
  masterDiisi: boolean
  oleh: string
  pada: string
}

export type Detail = {
  item: Sl
  personel: { sl: string; version: number } | null
  riwayat: Riwayat[]
  riwayatTerpotong: boolean
}

export type Rekap = {
  tahun: number[]
  perJenis: { jenis: number; perTahun: number[]; total: number }[]
  total: { perTahun: number[]; total: number }
  calon: Record<string, { baru: number; tertunggak: number }>
  belumAdaTmt: number
  tanpaCatatanKep: Record<string, number>
  registerTanpaMaster: Record<string, number>
}

export type Awal = {
  personel: { id: string; nrp: string; nip?: string; nama: string }
  jenis: number | null
  tanggalDasar: string
}

export type TabSl = 'calon' | 'register' | 'rekap'
