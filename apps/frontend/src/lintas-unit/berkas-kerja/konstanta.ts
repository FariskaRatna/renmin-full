import type { FormDataItem, Unit } from './tipe'

export const blank: FormDataItem = { category: 'Administrasi', title: '', description: '', classification: 'biasa' }

export const MAX_SIZE = 5 * 1024 * 1024

export const MAX_FILES = 10

export const units: Record<Unit, string> = {
  urmin: 'Urmin',
  subbagren: 'Subbagren',
  subbagsumda: 'Subbagsumda',
  subbagbinfung: 'Subbagbinfung',
}

export const taskNames: Record<string, string> = {
  pending: 'Menunggu',
  received: 'Dikerjakan',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
}

export const eventNames: Record<string, string> = {
  created: 'Berkas Dibuat',
  updated: 'Berkas Diperbarui',
  deleted: 'Berkas Diarsipkan',
  uploaded: 'Lampiran Diunggah',
  file_removed: 'Lampiran Dihapus',
  assigned: 'Disposisi Dikirim',
  received: 'Tugas Diterima',
  completed: 'Tugas Diselesaikan',
  cancelled: 'Disposisi Dibatalkan',
}
