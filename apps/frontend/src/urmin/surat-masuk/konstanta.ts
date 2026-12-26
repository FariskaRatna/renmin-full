import type { IntakeExtra, Draft } from './tipe'

export const kindLabels: Record<string, string> = {
  undangan: 'Undangan',
  permintaan: 'Permintaan Data / Dokumen',
  pemberitahuan: 'Pemberitahuan',
  lainnya: 'Lainnya',
}

export const blankExtra: IntakeExtra = {
  letterKind: 'lainnya',
  responseDue: '',
  eventStart: '',
  eventEnd: '',
  eventLocation: '',
  eventAgenda: '',
  details: '',
  needsDisposition: false,
}

export const routeLabels: Record<string, string> = {
  draft: 'Draft',
  recorded: 'Tercatat · Tanpa Disposisi',
  awaiting_kabag: 'Menunggu Disposisi Kabagrenmin',
  read_kabag: 'Dibaca Kabagrenmin',
  directive_issued: 'Sudah Didisposisikan Kabagrenmin',
  dispatched: 'Sudah Didistribusikan Kabagrenmin',
  in_progress: 'Dalam Tindak Lanjut',
  awaiting_review: 'Menunggu Review',
}

export const REMIND_AFTER_DAYS = 2

export const systemReason = 'Pencatatan surat masuk melalui formulir Urmin.'

export const AUTO_RECEIVE_REASON = 'Diterima saat membuka detail'

export const blank: Draft = {
  letterNumber: '',
  sender: '',
  letterDate: '',
  receivedDate: '',
  subject: '',
  classification: 'biasa',
  derajat: 'biasa',
  reason: systemReason,
}

export const maxBytes = 10 * 1024 * 1024

export const safeFilename = /^[a-zA-Z0-9 _().-]{1,160}$/

export const allowedExt = /\.(pdf|jpe?g|png)$/i

export const listLabels: Record<string, string> = {
  draft: 'Draft',
  recorded: 'Tercatat',
  awaiting_kabag: 'Belum Dibuka Kabagrenmin',
  read_kabag: 'Dibuka Kabagrenmin',
  directive_issued: 'Didisposisikan',
  dispatched: 'Didistribusikan',
  in_progress: 'Ditindaklanjuti',
  awaiting_review: 'Menunggu Review',
}
