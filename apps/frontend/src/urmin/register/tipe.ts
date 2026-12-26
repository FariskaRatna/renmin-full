export type DefinisiRegister = {
  title: string
  singular: string
  code: string
  name: string
  icon: Glyph
  helper: string
  fields: Field[]
}

export type NaskahFile = { id: string; name: string }

export type NaskahTtd = NaskahFile & { size: number; signedAt: string; signer: string; marks: number }

export type Kind = 'surat_keluar' | 'agenda' | 'arsip'

export type OutgoingStatus = 'all' | 'draft' | 'submitted' | 'approved' | 'rejected' | 'legacy'

export type WorkflowDetail = {
  status: string
  version: number
  canSubmit: boolean
  canReview: boolean
  signingAvailable: boolean
  emailDeliveryAvailable: boolean
  events: { id: string; action: string; actor: string; note: string; at: string }[]
}

export type ArsipSource = '' | 'manual' | 'disposisi' | 'surat_keluar'

export type Entry = {
  id: string
  kind: Kind
  code: string
  title: string
  classification: 'biasa' | 'penting'
  fields: Record<string, string>
  workRecordId: string
  version: number
  createdAt: string
  workflowStatus?: string
  archivedAt?: string
}

export type Field = {
  key: string
  label: string
  input?: 'number' | 'date' | 'select' | 'textarea' | 'multi' | 'kodearsip' | 'jenissurat' | 'nomorsurat' | 'kepada'
  choices?: string[]
  placeholder?: string
}

export type KodeArsip = { code: string; name: string; depth: number }

export type StoredFile = {
  id: string
  name: string
  mediaType: string
  size: number
  createdAt: string
  purpose?: 'pendukung'
}

export type QueuedFile = { id: string; file: File; url: string }

export type FilePreview = { name: string; mime: string; url: string; temporary: boolean }

export type Draft = {
  kind: Kind
  code: string
  title: string
  classification: 'biasa' | 'penting'
  fields: Record<string, string>
  version: number
}

export type Glyph =
  | 'plus'
  | 'search'
  | 'refresh'
  | 'edit'
  | 'archive'
  | 'attachment'
  | 'close'
  | 'check'
  | 'surat_keluar'
  | 'agenda'
  | 'arsip'
  | 'arrow'
  | 'info'
  | 'list'
  | 'shield'
  | 'calendar'
  | 'image'
  | 'file'
  | 'eye'
  | 'trash'
  | 'upload'

type OpsiRow = { code: string; name: string }

export type SuratOpsi = Record<
  'jalurSurat' | 'penandatangan' | 'pemberiNomor' | 'verifikator' | 'tembusan' | 'tipeSurat',
  OpsiRow[]
>

export type SuratKeluarChoices = {
  choices: Record<string, string[]>
  suratOfArahan: Record<string, string>
  arahanIdOf: Record<string, string>
}

export type LinkedFile = { key: string; name: string; mime: string; size: number; url: string }

export type LinkedGroup = { title: string; state: 'loading' | 'ready' | 'denied'; files: LinkedFile[] }
