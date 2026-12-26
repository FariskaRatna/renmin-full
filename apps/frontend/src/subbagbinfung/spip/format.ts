import { ApiError } from '../../subbagsumda/SumdaBersama'

export const kode = (e: unknown) => (e instanceof ApiError ? e.code : '')

export const LABEL_FIELD: Record<string, string> = {
  nama: 'Nama kegiatan',
  klasifikasi: 'Klasifikasi',
  tahun: 'Tahun',
  organisasi: 'Organisasi',
  butir: 'Butir',
  alasan: 'Alasan',
}

export const labelButir = (kodeUraian: string, nomor: number) => `${kodeUraian} · butir ${nomor}`
