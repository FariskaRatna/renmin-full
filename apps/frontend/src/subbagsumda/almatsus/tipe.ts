export type Dok = { id: string; versi: (Versi & { tipe?: string })[] }

export type Versi = {
  id: string
  versi: number
  filename: string
  size: number
  uploadedAt: string
  uploadedByName: string
}

export type Sph = { id: string; penyedia: string; nomor: string; tanggal: string; nilai: string; versi: Versi[] }

export type Butir = 'sph' | 'spektek' | 'hps' | 'durasi'

export type Persiapan = {
  minSph: number
  sph: Sph[]
  spektek: { versi: Versi[]; dokumen: Dok[] }
  hps: { nilai: string | null; versi: Versi[]; dokumen: Dok[] }
  durasi: { mulai: string; selesai: string } | null
  lengkap: Record<Butir, boolean>
  jumlahLengkap: number
  jumlahButir: number
  bisaSelesai: boolean
}

export type JenisPemilihan = 'kualif' | 'tawar'

export type DokumenPemilihan = { id: string; jenis: JenisPemilihan; keterangan: string; versi: Versi[] }

export type Pemilihan = {
  dokumen: DokumenPemilihan[]
  lengkap: Record<JenisPemilihan, boolean>
  jumlahLengkap: number
  jumlahButir: number
  bisaSelesai: boolean
}

export type Termin = { ke: number; persen: string; tanggal: string | null; jumlah: string | null }

export type Adendum = {
  id: string
  ke: number
  nomor: string
  tanggal: string
  uraian: string
  nilai: string | null
  versi: Versi[]
}

export type Kontrak = {
  nomor: string
  tanggal: string | null
  nilai: string | null
  dokumen: Versi[]
  daftarDokumen: Dok[]
  nilaiBerlaku: string | null
  sisaPagu: string | null
  termin: Termin[]
  totalPersen: string
  adendum: Adendum[]
  lengkap: { dokumen: boolean; tanggal: boolean; nilai: boolean; termin: boolean }
  jumlahLengkap: number
  jumlahButir: number
  bisaSelesai: boolean
}

export type VersiPel = Versi & { tipe: string }

export type DokPel = { id: string; versi: VersiPel[] }

export type Rapat = {
  id: string
  jenis: 'kickoff' | 'pengendalian'
  ke: number
  tanggal: string
  uraian: string
  paparan: DokPel[]
  dokumentasi: DokPel[]
  lengkap: boolean
}

export type Pelaksanaan = {
  kickoff: Rapat | null
  pengendalian: Rapat[]
  termin: (Termin & { bast: VersiPel[]; bastDokumen: DokPel[] })[]
  bastAda: number
  lengkap: { kickoff: boolean; pengendalian: boolean; bast: boolean }
  jumlahLengkap: number
  jumlahButir: number
  bisaSelesai: boolean
}

export type SerahTerima = {
  bast: VersiPel[]
  dokumen: DokPel[]
  dokumenLama: boolean
  lengkap: boolean
  tanggal: string | null
  bisaSelesai: boolean
}

export type TahapSelesai = { tahap: number; selesai: boolean; pada: string | null; oleh: string; dataLama: boolean }

export type PaketMini = {
  id: string
  nomor: string
  tahap: number
  status: string
  version: number
  fisik: number
  tanggalSerahTerima: string
}

export type IkonNama = 'unggah' | 'ubah' | 'hapus' | 'lagi' | 'tanggal' | 'berkas' | 'gambar' | 'tambah'

export type Aksi = { label: string; ikon: IkonNama; onClick?: () => void; pdf?: (f: File) => void; bahaya?: boolean }

export type VersiT = Versi & { tipe?: string }
