import type { Keterangan, SyaratEselon, KetBintara, StatusBerkas } from './tipe'

export const PANGKAT = ['IPDA', 'IPTU', 'AKP', 'KOMPOL', 'AKBP']

export const PANGKAT_BINTARA = ['BRIPDA', 'BRIPTU', 'BRIGPOL', 'BRIPKA', 'AIPDA']

export const KET: Record<Keterangan, string> = { ok: 'Bisa', tidak_bisa: 'Tidak bisa', data_kurang: 'Data kurang' }

export const CABANG: Record<string, string> = {
  sespim: 'Sespimmen',
  s2_s3: 'S2/S3 Dinas',
  ptik: 'PTIK/STIK',
  s2_non_dinas: 'S2 Non Dinas',
  lain: 'Non Dikbang',
  semua: '',
}

export const KURANG: Record<string, string> = {
  tmtPangkatPerwira: 'TMT pangkat perwira',
  tmtPangkatTerakhir: 'TMT pangkat terakhir',
}

export const KURANG_PENDIDIKAN: Record<string, string> = {
  dikumStatus: 'status dikum',
  dikumAkreditasi: 'akreditasi dikum',
}

export const ESELON: Record<SyaratEselon, string> = {
  memenuhi: 'Memenuhi',
  belum: 'Belum memenuhi',
  kosong: 'Nivelering kosong',
  tidak_dikenal: 'Nivelering tidak dikenal',
}

export const KET_BINTARA: Record<KetBintara, string> = { ok: 'Bisa', data_kurang: 'Data kurang' }

export const STATUS_BERKAS: [Exclude<StatusBerkas, ''>, string][] = [
  ['ada', 'Ada'],
  ['belum', 'Belum'],
  ['tidak_perlu', 'Tidak perlu'],
]

export const PANGKAT_CALON = [...PANGKAT, ...PANGKAT_BINTARA]
