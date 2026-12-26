export type TaskStatus = 'pending' | 'in_progress' | 'completed'

export type ReviewStatus = 'not_ready' | 'awaiting_review' | 'approved' | 'revision_requested'

export type SLAStatus = 'on_track' | 'overdue' | 'completed_on_time' | 'completed_late' | 'unknown'

export type Task = {
  id: string
  distributionId: string
  incomingId: string
  letterNumber: string
  subject: string
  classification: string
  unit: string
  issuerId: string
  issuerName: string
  assigneeId: string
  assigneeName: string
  instruction: string
  dueDate: string
  status: TaskStatus
  completionNote: string | null
  createdAt: string
  acceptedAt: string | null
  completedAt: string | null
  version: number
  reviewStatus: ReviewStatus
  reviewReason: string | null
  reviewerName: string | null
  reviewedAt: string | null
  slaStatus: SLAStatus
  parentTaskId: string | null
  depth: number
}

export type Event = { action: string; actor: string; reason: string; at: string }

type Attachment = {
  id: string
  filename: string
  mimeType: string
  sizeBytes: number
  sha256: string
  uploadedBy: string
  createdAt: string
}

export type FileList = { items: Attachment[]; canUpload: boolean }

export type Candidate = { id: string; name: string; unit: string }

export type TaskList = { items: Task[]; pending: number; overdue: number; limited?: boolean }

export type IncomingLetter = {
  id: string
  incomingId: string
  agendaNo: number
  letterNumber: string
  subject: string
  classification: string
  unit: string
  status: 'sent' | 'received'
  sentAt: string
  reason: string
}

export type DirectiveRow = {
  id: string
  title: string
  priority: string
  issuerName: string
  dueAt: string | null
  createdAt: string
  myReadAt?: string | null
  myAcknowledgedAt?: string | null
  sheet?: {
    letterNumber?: string
    subject?: string
    letterFrom?: string
    letterDate?: string
    classification?: string
    derajat?: string
  }
  incomingId?: string
}

export type Detail = { item: Task; events: Event[] }

export type DispoLetter = {
  item: {
    agendaNo: number
    letterNumber: string
    sender: string
    letterDate: string
    receivedDate: string
    subject: string
    classification: string
    derajat?: string
    createdAt: string
  }
  intake: {
    letterKind: string
    responseDue: string
    eventStart: string
    eventEnd: string
    eventLocation: string
    eventAgenda: string
    details: string
  } | null
}

export type OwnerFilter = 'all' | 'mine' | 'issued'

export type StatusFilter = 'all' | 'pending' | 'in_progress' | 'completed' | 'awaiting_review'
