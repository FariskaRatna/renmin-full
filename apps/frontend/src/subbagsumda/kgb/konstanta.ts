import type { Status } from './tipe'

export const STATUS: { kode: Status; label: string }[] = [
  { kode: 'terlewat', label: 'Terlewat' },
  { kode: 'jatuh_tempo', label: 'Jatuh tempo' },
  { kode: 'akan_datang', label: 'Akan datang' },
  { kode: 'tercatat', label: 'Sudah tercatat' },
  { kode: 'belum_ada_tmt', label: 'Belum ada TMT' },
]

export const LABEL: Record<Status, string> = Object.fromEntries(STATUS.map((s) => [s.kode, s.label])) as Record<
  Status,
  string
>

export const KELAS: Record<Status, string> = {
  terlewat: 'sdl-sumda__tahap is-due',
  jatuh_tempo: 'sdl-sumda__tahap is-h-30',
  akan_datang: 'sdl-sumda__tahap is-h-60',
  tercatat: 'sdl-sumda__status is-aktif',
  belum_ada_tmt: 'sdl-sumda__status is-nonaktif',
}

export const KGB_MAKS = 'SUDAH MAKSIMAL'

export const MKG_MAKS = 40

export const MKG_MIN_MAKSIMAL = 26

export const MAJU_MAKS_TAHUN = 3

export const LABEL_FIELD: Record<string, string> = {
  pangkatGolongan: 'pangkat/golongan',
  bagian: 'bagian',
  tmt: 'TMT',
  mkg: 'MKG',
  gajiLama: 'gaji lama',
  gajiBaru: 'gaji baru',
  kepDari: 'KEP dari',
  kepNomor: 'nomor KEP',
  kepTanggal: 'tanggal KEP',
  kepTmt: 'TMT KEP',
  kepMkg: 'masa kerja golongan',
  berikutnya: 'KGB berikutnya',
  sudahMaksimal: 'sudah maksimal',
  skGajiNomor: 'nomor SK gaji',
  skGajiTanggal: 'tanggal SK gaji',
  keterangan: 'keterangan',
  masterDikoreksi: 'Master diisi berbeda dari usulan +2',
}

export const PERISTIWA: Record<string, string> = {
  catat: 'Dicatat',
  koreksi: 'Dikoreksi',
  arsip: 'Diarsipkan',
  impor: 'Diimpor dari RAKAP',
}
