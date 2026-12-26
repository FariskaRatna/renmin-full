import type { Golongan, StatusK, JenisJadwal } from './tipe'

export const GOLONGAN: Golongan[] = ['R2', 'R4']

export const LABEL_GOLONGAN: Record<Golongan, string> = { R2: 'R2 (roda dua)', R4: 'R4 (roda empat)' }

export const KONDISI = ['Baik', 'Rusak Ringan', 'Rusak Berat']

export const BBM: Record<string, string> = { PERTAMAX: 'Pertamax', SOLAR: 'Solar', LAINNYA: 'Lainnya' }

export const STATUS: StatusK[] = ['Aktif', 'Perbaikan', 'Usulan Penghapusan', 'Dihapus']

export const JENIS_SERVIS: Record<string, string> = {
  RUTIN: 'Rutin',
  PERBAIKAN: 'Perbaikan',
  PEMERIKSAAN: 'Pemeriksaan',
}

export const JADWAL_LABEL: Record<JenisJadwal, string> = { pajak: 'Pajak', stnk: 'STNK', servis: 'Servis' }

export const ASAL: Record<string, string> = {
  awal: 'Pencatatan awal',
  impor: 'Impor DATA R4',
  serah_terima: 'Serah terima',
  koreksi: 'Koreksi serah terima',
}

export const LAMPIRAN_JENIS: Record<string, string> = {
  BA_SERAH_TERIMA: 'BA serah terima',
  SK_PENGHAPUSAN: 'SK/BA penghapusan',
  STNK: 'STNK',
  BPKB: 'BPKB',
  LAINNYA: 'Lainnya',
}

export const LAMPIRAN_BEBAS = ['STNK', 'BPKB', 'LAINNYA']

export const BOLEH_UBAH: StatusK[] = ['Aktif', 'Perbaikan']

export const MAKS_LAMPIRAN = 20
