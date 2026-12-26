import type { TaskStatus, ReviewStatus, SLAStatus } from './tipe'

export const letterKindNames: Record<string, string> = {
  undangan: 'Undangan',
  permintaan: 'Permintaan Data / Dokumen',
  pemberitahuan: 'Pemberitahuan',
  lainnya: 'Lainnya',
}

export const unitNames: Record<string, string> = {
  urmin: 'Urmin',
  subbagren: 'Subbagren',
  subbagsumda: 'Subbagsumda',
  subbagbinfung: 'Subbagbinfung',
}

export const statusNames: Record<TaskStatus, string> = {
  pending: 'Menunggu Diterima',
  in_progress: 'Dalam Proses',
  completed: 'Selesai',
}

export const reviewNames: Record<ReviewStatus, string> = {
  not_ready: 'Belum Direview',
  awaiting_review: 'Menunggu Review',
  approved: 'Disetujui',
  revision_requested: 'Perlu Tindak Lanjut',
}

export const slaNames: Record<SLAStatus, string> = {
  on_track: 'Dalam Target',
  overdue: 'Terlambat',
  completed_on_time: 'Tepat Waktu',
  completed_late: 'Selesai Terlambat',
  unknown: '—',
}
