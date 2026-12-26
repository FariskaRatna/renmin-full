export type Unit = 'urmin' | 'subbagren' | 'subbagsumda' | 'subbagbinfung'

export type RecordItem = {
  id: string
  unit: string
  category: string
  title: string
  description: string
  classification: 'biasa' | 'penting'
  owner: string
  version: number
  createdAt: string
}

export type FileItem = {
  id: string
  name: string
  mediaType: string
  size: number
  createdAt: string
  purpose?: 'pendukung'
}

export type TaskItem = {
  id: string
  from: string
  to: string
  toName: string
  instruction: string
  dueDate: string | null
  status: string
  response: string
  createdAt: string
}

type EventItem = { action: string; note: string; user: string; at: string }

export type Details = { record: RecordItem; files: FileItem[]; tasks: TaskItem[]; events: EventItem[] }

export type Person = { id: string; name: string }

export type Preview = { name: string; type: string; url: string }

export type FormDataItem = { category: string; title: string; description: string; classification: 'biasa' | 'penting' }

export type LoadState = 'loading' | 'ready' | 'error'
