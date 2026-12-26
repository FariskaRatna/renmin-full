export type Grant = {
  roleKey: string
  unitKey: string
  scope: 'own' | 'assigned' | 'unit'
  classificationLimit: 'biasa' | 'penting'
  expiresAt: string | null
}

export type User = {
  id: string
  username: string
  email: string
  displayName: string
  active: boolean
  forcePasswordChange: boolean
  version: number
  protected: boolean
  otpEnabled: boolean
  primaryUnit: string
  grants: Grant[]
}

export type Unit = { key: string; name: string; active: boolean }

export type Role = { key: string; name: string; active: boolean; permissions: string[] }

export type Audit = {
  id: number
  key: string
  type: string
  subject: string
  at: string
  actor: string
  reason: string
}

export type Draft = {
  email: string
  displayName: string
  active: boolean
  version: number
  primaryUnit: string
  grants: Grant[]
}

export type Paur = { key: string; label: string; unit: string }

export type PaurMember = { userId: string; paurKey: string; isHead: boolean }

export type Tab = 'profile' | 'access' | 'security' | 'paur'

export type Mode = { kind: 'create' } | { kind: 'edit'; id: string }
