import type { Screen, RenSub, SubDef, Module, Unit } from './menu'

export type Theme = 'light' | 'dark'

export type Account = {
  id: string
  username: string
  email: string
  displayName: string
  roles: string[]
  units: string[]
  mustChangePassword: boolean
}

export type Kerja = {
  account: Account
  unit: Unit
  chosenModule: Module | undefined
  workMenu: string | undefined
  activeTab: string | undefined
  effectiveScreen: Screen
  navigate: (next: Screen) => void
  isSuperadmin: boolean
  restrictedSuperadmin: boolean
  isKabagrenmin: boolean
  pimpinanUnit: boolean
  demoAdminEnabled: boolean
  renSub: RenSub | undefined
  renSubInfo: SubDef | undefined
  sumdaRuang: RenSub | undefined
  sumdaPersuratan: boolean
  suratUnit: 'subbagren' | 'subbagsumda' | 'subbagbinfung' | null
  suratBadge: number
}
