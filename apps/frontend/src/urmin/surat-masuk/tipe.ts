export type Derajat = 'biasa' | 'kilat'

export type Item = {
  id: string
  agendaNo: number
  letterNumber: string
  sender: string
  letterDate: string
  receivedDate: string
  subject: string
  classification: 'biasa' | 'penting'
  derajat: Derajat
  status: 'draft' | 'registered'
  createdBy: string
  version: number
  createdAt: string
  updatedAt: string
}

export type History = {
  action: string
  fromStatus: string | null
  toStatus: string
  reason: string
  version: number
  actor: string
  at: string
}

export type Draft = {
  letterNumber: string
  sender: string
  letterDate: string
  receivedDate: string
  subject: string
  classification: 'biasa' | 'penting'
  derajat: Derajat
  reason: string
}

export type FileSummary = { items: { id: string }[]; canUpload: boolean; canDownload: boolean; canDistribute: boolean }

export type Kind = 'undangan' | 'permintaan' | 'pemberitahuan' | 'lainnya'

export type IntakeExtra = {
  letterKind: Kind
  responseDue: string
  eventStart: string
  eventEnd: string
  eventLocation: string
  eventAgenda: string
  details: string
  needsDisposition: boolean
}

export type IntakeRecord = IntakeExtra & { routeStatus: string; workflowStatus: string; submittedAt: string | null }
