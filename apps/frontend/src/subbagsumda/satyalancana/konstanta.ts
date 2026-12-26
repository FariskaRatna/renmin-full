import type { BarisCalon } from './tipe'

export const JENIS = [8, 16, 24, 32]

export const LABEL_FIELD: Record<string, string> = {
  kepNomor: 'nomor Kep',
  kepTanggal: 'tanggal Kep',
  keterangan: 'keterangan',
}

export const PERISTIWA: Record<string, string> = { catat: 'Dicatat', koreksi: 'Dikoreksi', arsip: 'Diarsipkan' }

export const DASAR: Record<BarisCalon['dasar'], string> = {
  tmt_mds: 'TMT MDS',
  tmt_pangkat_pertama: 'TMT pangkat pertama',
}
