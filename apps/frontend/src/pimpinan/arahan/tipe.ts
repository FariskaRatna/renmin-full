type Recipient = {
  id: string
  name: string
  unit: string
  section?: string
  readAt: string | null
  acknowledgedAt: string | null
}

export type Sheet = {
  letterFrom: string
  letterNumber: string
  directiveDate: string
  letterDate: string
  subject: string
  classification: string
  derajat: string
  dispositions: string[]
  dispositionNote: string
  agendaNo?: number | null
}

export type DispositionOption = { code: string; name: string }

export type Directive = {
  id: string
  title: string
  body: string
  kind: string
  priority: string
  issuerId: string
  issuerName: string
  dueAt: string | null
  createdAt: string
  total: number
  read: number
  acknowledged: number
  myReadAt?: string | null
  myAcknowledgedAt?: string | null
  recipients?: Recipient[]
  incomingId?: string
  agendaSurat?: string
  sheet?: Sheet
}

export type Tab = 'list' | 'create'

export type ViewItem = Directive & { direction: 'received' | 'sent' }

export type Attachment = { id: string; name: string; mime: string; size: number; createdAt: string }

type SectionHolder = { id: string; name: string; canReceiveBiasa: boolean; canReceivePenting: boolean }

export type Section = {
  key: string
  label: string
  kind: 'jabatan' | 'bagian' | 'paur'
  unit: string
  holders: SectionHolder[]
  letterBiasa: boolean
  letterPenting: boolean
}

export type LinkableLetter = {
  id: string
  agendaNo: number
  letterNumber: string
  sender: string
  subject: string
  classification: string
  derajat: string
  letterKind: string
  letterDate: string
  receivedAt: string | null
  directiveCount: number
}

export type SendForm = {
  title: string
  body: string
  kind: string
  priority: string
  dueAt: string
  recipients: string[]
  sections: string[]
  incomingId: string | null
  sheet: Sheet
}

export type DraftStatus = 'loading' | 'empty' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict'

export type ChipOption = { key: string; label: string; detail: string; blocked: string }
