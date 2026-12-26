import type { Grant } from './tipe'

export const emptyCreate = { username: '', email: '', displayName: '', reason: '' }

export const blankGrant: Grant = {
  roleKey: '',
  unitKey: '',
  scope: 'assigned',
  classificationLimit: 'biasa',
  expiresAt: null,
}

export const scopes = [
  { key: 'own', label: 'Dibuat sendiri' },
  { key: 'assigned', label: 'Ditugaskan' },
  { key: 'unit', label: 'Satu unit' },
] as const

export const PAGE_SIZE = 10
