export type Tahap = 'H-60' | 'H-30' | 'H-14' | 'H-7' | 'JATUH_TEMPO'

export type Status = 'Aktif' | 'Tidak aktif'

type RiwayatKarier = {
  id: string
  jenis: string
  status: string
  tanggalUsulan: string
  tanggalEfektif: string
  ringkas: string
}

type RiwayatDiklat = {
  diklatId: string
  pesertaId: string
  nama: string
  jenis: string
  status: string
  tanggalMulai: string
  tanggalSelesai: string
  hasil: string
  nomorSertifikat: string
}

type KompetensiRingkas = {
  id: string
  nama: string
  kategori: string
  nomor: string
  berlakuSampai: string
  sisaHari: number | null
  tahap: 'H-60' | 'H-30' | 'KEDALUWARSA' | null
}

type CutiTahunIni = {
  tahun: number
  jatah: number
  terpakai: number
  dalamProses: number
  sisa: number
  items: {
    id: string
    jenis: string
    status: string
    tanggalMulai: string
    tanggalSelesai: string
    tanggalKembali: string
    jumlahHari: number
  }[]
}

type ArsipRingkas = {
  id: string
  nomor: string
  jenis: string
  perihal: string
  tanggal: string
  status: string
  kerahasiaan: 'BIASA' | 'TERBATAS'
  retensiSampai: string
  tahapRetensi: 'H-30' | 'JATUH_TEMPO' | null
}

type Kepegawaian = {
  tanggalLahir: string
  tanda: string
  agama: string
  pangkatPertama: string
  pangkatPertamaLabel: string
  tmtPangkatTerakhir: string
  tmtMds: string
  tmtPangkatPerwira: string
  dikpolPertama: string
  dikbangAkhir: string
  dikum: string
  tmtKgb: string
  kgb: string
  tandaKehormatan: string
  sl8: string
  sl16: string
  sl24: string
  sl25: string
  sl32: string
  statusPernikahan: string
  tahunDikpol: number | null
  lamaDinas: number | null
  saranTanggalPensiun: string
  dikumStatus: string
  dikumAkreditasi: string
  dikjur: string
  percepatanDikjurDipakai: boolean
  percepatanIjazahDipakai: boolean
  statusPenugasan: string
  jabatanLama: string
}

export type Personel = {
  id: string
  nrp: string
  nip: string
  nama: string
  jenis: '' | 'Polri' | 'PNS'
  pangkat: string
  pangkatLabel: string
  jabatan: string
  nivelering: string
  bagian: string
  tmtPangkatPertama: string
  tanggalPensiun: string
  status: Status
  version: number
  salinan: boolean
  perluDilengkapi: boolean
  sisaHari: number | null
  tahap: Tahap | null
} & Partial<Kepegawaian> & {
    riwayatKarier?: RiwayatKarier[]
    riwayatDiklat?: RiwayatDiklat[]
    kompetensi?: KompetensiRingkas[]
    cutiTahunIni?: CutiTahunIni
    arsip?: ArsipRingkas[] | null
  }

export type Alert = {
  personel: Personel
  sisaHari: number
  tahap: Tahap
  ditinjau: { oleh: string; pada: string } | null
}

export type Caps = {
  canRead: boolean
  canCreate: boolean
  canUpdate: boolean
  canArchive: boolean
  canReview: boolean
  canImport: boolean
  canManageOpsi: boolean
}

export type OpsiPersonel = {
  jabatan: { code: string; name: string }[]
  bagian: { code: string; name: string }[]
  filter: { nivelering: string[]; dikum: string[]; dikbang: string[]; agama: string[]; tanda: string[] }
  usiaPensiun: number
  ukp?: { statusDikum: string[]; akreditasi: string[]; eselon: string[] }
  pangkatPertamaTambahan?: Pilihan[]
  agama?: Pilihan[]
  dikpol?: Pilihan[]
  dikbang?: Pilihan[]
  dikum?: Pilihan[]
}

type Pilihan = { code: string; name: string }

export type Aktivitas = {
  jenis: string
  personelId: string | null
  personelNama: string | null
  oleh: string
  pada: string
  rincian: Record<string, unknown>
}

export type Dashboard = {
  totals: {
    personel: number
    aktif: number
    tidakAktif: number
    cutiMenunggu?: number
    alert: number
    belumDitinjau: number
    belumLengkap: number
    enamBulan: number
    karierMenunggu?: number
    kompetensiKedaluwarsa60?: number
    cutiHariIni?: number
    layananMenunggu?: number
    pembinaanLewatTenggat?: number | null
    pemeliharaanJatuhTempo14?: number | null
    arsipRetensi30?: number | null
    ukpTahunDepan?: number
    ukpBerkasBelumLengkap?: number
    animoTahunDepan?: number
    kgbJatuhTempo90?: number | null
    kgbTerlewat?: number | null
    slCalon?: number | null
  }
  proyeksi: { bulan: string; jumlah: number }[]
  alertTerdekat: Alert[]
  terdekat: Personel[]
  aktivitas: Aktivitas[]
}

export type Rank = { code: string; shortName: string; fullName: string; group: string }

export type Mode = 'dashboard' | 'master' | 'pensiun'

export type SumdaNav = (
  menu:
    | 'personel'
    | 'pensiun'
    | 'karier'
    | 'kgb'
    | 'satyalancana'
    | 'ukp'
    | 'animo'
    | 'diklat'
    | 'cuti'
    | 'kesejahteraan'
    | 'kinerja'
    | 'inventaris'
    | 'arsip'
    | 'laporan',
  opts?: { recordID?: string; tab?: string },
) => void

export type ListResp = { items: Personel[]; total: number; page: number; size: number }

export type FilterKey =
  'bagian' | 'pangkat' | 'jenis' | 'jabatan' | 'nivelering' | 'tanda' | 'agama' | 'dikum' | 'dikbang'

export type AlertResp = { ringkas: Record<Tahap, number>; belumDitinjau: number; items: Alert[] }
