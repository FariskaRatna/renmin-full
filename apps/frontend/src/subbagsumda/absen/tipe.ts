export type TabAbsen =
  'bagian' | 'gabungan' | 'rekap' | 'keluar-masuk' | 'luar-struktur' | 'tutup-buku' | 'formasi' | 'impor'

export type Hak = { canRead: boolean; canManage: boolean; canImport: boolean }

type Ringkas = { dsp: number; terisi: number; lowong: number; lebih: number; diLuarFormasi: number }

type Bagian = { id: string; nama: string; namaSingkat: string; urutan: number; version: number } & Ringkas

export type DaftarBagian = { items: Bagian[]; tanpaFormasi: { nama: string; jumlah: number }[]; total: Ringkas }

export type Keadaan = 'terisi' | 'lowong' | 'lebih' | 'luar'

type Baris = {
  keadaan: Keadaan
  slot: number | null
  bagian: { id: string | null; nama: string }
  formasiId: string | null
  jabatan: string
  nivelering: string
  personel: {
    id: string
    nama: string
    jenis: string
    pangkat: string
    pangkatLabel: string
    nrp: string
    nip: string
    tanda: string
    statusPenugasan: string
    jabatanLama: string
  } | null
}

export type Nominatif = { items: Baris[]; total: number; page: number; size: number; ringkasan: Ringkas }

export type Kelompok = 'Bag/Dit' | 'Satgaswil' | 'Luar Struktur'

export type BagianFormasi = {
  id: string
  nama: string
  namaSingkat: string
  urutan: number
  version: number
  jumlahJabatan: number
  dsp: number
  dspResmi: number | null
  kelompok: Kelompok
  kelompokOtomatis: boolean
  alias: string[]
}

export type Jabatan = {
  id: string
  bagianId: string
  jabatan: string
  nivelering: string
  dsp: number
  urutan: number
  version: number
}

export type Formasi = { bagian: BagianFormasi[]; jabatan: Jabatan[]; saran: { jabatan: string[] } }
