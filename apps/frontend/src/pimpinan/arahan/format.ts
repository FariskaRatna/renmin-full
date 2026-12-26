import type { Sheet, SendForm } from './tipe'

const todayJakarta = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

export const blankSheet = (): Sheet => ({
  letterFrom: '',
  letterNumber: '',
  directiveDate: todayJakarta(),
  letterDate: '',
  subject: '',
  classification: 'biasa',
  derajat: 'biasa',
  dispositions: [],
  dispositionNote: '',
})

export const sheetPayload = (s: Sheet): Sheet => ({
  letterFrom: s.letterFrom,
  letterNumber: s.letterNumber,
  directiveDate: s.directiveDate,
  letterDate: s.letterDate,
  subject: s.subject,
  classification: s.classification,
  derajat: s.derajat,
  dispositions: [...s.dispositions],
  dispositionNote: s.dispositionNote,
})

export const initialForm = (): SendForm => ({
  title: '',
  body: '',
  kind: 'umum',
  priority: 'biasa',
  dueAt: '',
  recipients: [],
  sections: [],
  incomingId: null,
  sheet: blankSheet(),
})

export const fmtDate = (date?: string) =>
  date ? new Date(date + 'T00:00:00').toLocaleDateString('id-ID', { dateStyle: 'medium' }) : '—'

export const initialsOf = (label: string) =>
  label
    .replace(/[^A-Za-z ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || '•'

export const fmt = (date?: string | null) =>
  date
    ? new Date(date).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }) +
      ' WIB'
    : '—'

export const formKey = (form: SendForm) => JSON.stringify(form)

export const sizeFmt = (n: number) =>
  n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.ceil(n / 1024))} KB`
