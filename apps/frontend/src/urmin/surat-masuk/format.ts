import type { Derajat, Item, Draft } from './tipe'
import { systemReason, safeFilename, allowedExt, maxBytes } from './konstanta'

export function waitingDays(since?: string): number | null {
  if (!since) return null
  const t = new Date(since).getTime()
  if (Number.isNaN(t)) return null
  return Math.max(0, Math.floor((Date.now() - t) / 86400000))
}

export function waitingLabel(days: number): string {
  return days === 0 ? 'hari ini' : days === 1 ? '1 hari' : `${days} hari`
}

export function classificationLabel(value: 'biasa' | 'penting') {
  return value === 'penting' ? 'Rahasia' : 'Biasa'
}

export function derajatLabel(value: Derajat) {
  return value === 'kilat' ? 'Kilat' : 'Biasa'
}

export function formOf(i: Item): Draft {
  return {
    letterNumber: i.letterNumber,
    sender: i.sender,
    letterDate: i.letterDate,
    receivedDate: i.receivedDate,
    subject: i.subject,
    classification: i.classification,
    derajat: i.derajat ?? 'biasa',
    reason: systemReason,
  }
}

export function readableDate(date: string) {
  if (!date) return '—'
  const d = new Date(`${date.slice(0, 10)}T12:00:00Z`)
  return Number.isNaN(d.getTime())
    ? date.slice(0, 10)
    : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

export function fileError(file: File): string | null {
  if (!safeFilename.test(file.name) || !allowedExt.test(file.name))
    return `Nama atau format file tidak didukung: ${file.name}. Gunakan nama sederhana dan PDF/JPG/PNG.`
  if (file.size === 0 || file.size > maxBytes) return `Ukuran ${file.name} harus lebih dari 0 dan maksimal 10 MB.`
  return null
}

export function statusTone(
  workflow: string | undefined,
  registerStatus: string,
): 'neutral' | 'warn' | 'info' | 'ok' | 'review' {
  switch (workflow) {
    case 'awaiting_kabag':
      return 'warn'
    case 'read_kabag':
    case 'in_progress':
      return 'info'
    case 'directive_issued':
    case 'dispatched':
      return 'ok'
    case 'awaiting_review':
      return 'review'
    case 'draft':
    case 'recorded':
      return 'neutral'
  }
  return registerStatus === 'registered' ? 'ok' : 'neutral'
}
