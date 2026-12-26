export type Keterangan = 'ok' | 'tidak_bisa' | 'data_kurang'

type Prediksi = {
  id: string
  nrp: string
  nip?: string
  nama: string
  pangkat: string
  pangkatLabel: string
  pangkatTujuan: string | null
  bagian: string
  dikbangAkhir: string
  dikum: string
  cabang: string | null
  dasarMdp: string | null
  mdp: string | null
  mddp: string | null
  tmtBerikutnya: string | null
  tahunBerikutnya: number | null
  keterangan: Keterangan
  kurang: string[]
  dikumStatus: string
  dikumAkreditasi: string
  nivelering: string
  kurangPendidikan: string[]
  eselon: string | null
  eselonMinimal: string | null
  syaratEselon: SyaratEselon | null
}

export type SyaratEselon = 'memenuhi' | 'belum' | 'kosong' | 'tidak_dikenal'

export type Daftar = {
  items: Prediksi[]
  total: number
  ringkasan: { ok: number; tidakBisa: number; dataKurang: number; pendidikanKurang?: number }
  tahunIni: number
}

export type KetBintara = 'ok' | 'data_kurang'

export type PrediksiBintara = {
  id: string
  nrp: string
  nip?: string
  nama: string
  pangkat: string
  pangkatLabel: string
  pangkatTujuan: string | null
  bagian: string
  dikum: string
  dikumAkreditasi: string
  dikjur: string
  mddp: string | null
  tmtReguler: string | null
  percepatan: { dikjur: boolean; ijazah: boolean; bulan: number }
  tmtPercepatan: string | null
  keterangan: KetBintara
  kurang: string[]
}

export type DaftarBintara = {
  items: PrediksiBintara[]
  total: number
  ringkasan: { ok: number; dataKurang: number; berhakPercepatan: number }
  tahunIni: number
}

export type BarisRekap = {
  transisi: string
  asal: string
  tujuan: string
  tujuanLabel: string
  rill: number
  dsp: number | null
  dspVersion: number
  selisih: number | null
  perTahun: { tahun: number; ukp: number; pensiun: number; selisih: number | null }[]
}

export type Rekap = {
  dari: number
  tahun: number[]
  baris: BarisRekap[]
  tahunIni: number
  aturan: { kode: string; teks: string }[]
  catatan: {
    tanpaTanggalLahir: number
    lewatUsiaPensiun: number
    pensiunBedaKoreksi: number
    dataKurangUkp: number
    tidakBisaUkp: number
  }
}

export type Tab = 'prediksi' | 'bintara' | 'rekap' | 'berkas'

export type RekapBintara = {
  dari: number
  tahun: number[]
  catatan: { dataKurang: number }
  aturan: { kode: string; teks: string }[]
  baris: {
    transisi: string
    asal: string
    tujuan: string
    asalLabel: string
    tujuanLabel: string
    perTahun: { tahun: number; reguler: number; percepatan: number }[]
  }[]
}

type Golongan = 'perwira' | 'bintara'

type Ringkas = { ada: number; belum: number; tidakPerlu: number; kosong: number; lengkap: boolean }

type CalonBerkas = {
  personel: {
    id: string
    nrp: string
    nip: string
    nama: string
    pangkat: string
    pangkatLabel: string
    bagian: string
  }
  golongan: Golongan
  sumber: 'prediksi' | 'manual'
  tmtPrediksi: string | null
  ringkas: Ringkas
  berkasVersion: number
}

export type DaftarBerkas = {
  periode: string
  items: CalonBerkas[]
  total: number
  ringkasan: { calon: number; lengkap: number; belum: number; terlewat: number }
}

export type StatusBerkas = '' | 'ada' | 'belum' | 'tidak_perlu'

export type DetailBerkas = {
  personel: CalonBerkas['personel']
  periode: string
  golongan: Golongan
  pangkat: string
  version: number
  items: { kode: string; label: string; terkunci: boolean; status: StatusBerkas; catatan: string }[]
  karierUkp: { id: string; status: string }[]
}

export type Hak = { dsp: boolean; ekspor: boolean; eksporBintara: boolean; eksporBerkas: boolean; ubahBerkas: boolean }
