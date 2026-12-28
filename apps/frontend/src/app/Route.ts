export type RouteView =
  | 'portal'
  | 'executive'
  | 'arahan'
  | 'inbox'
  | 'tasks'
  | 'workspace'
  | 'roadmap'
  | 'security'
  | 'roles'
  | 'users'
  | 'master'
  | 'delegations'
  | 'profile'
  | 'login-preview'
export type RouteUnit = 'urmin' | 'ren' | 'sumda' | 'binfung'
export type RouteSub = 'progar' | 'pagu' | 'sdm' | 'logistik' | 'pengadaan'
export type RouteScreen = {
  view: RouteView
  unit?: RouteUnit
  menu?: string
  tab?: string
  recordID?: string
  create?: boolean
  sub?: RouteSub
  /** R5H58: tab Pemantauan Arahan dengan saringan ini. */
  saringan?: RouteSaringan
}
export const SARINGAN = ['semua', 'belum_diterima', 'belum_tindak_lanjut', 'terlambat'] as const
export type RouteSaringan = (typeof SARINGAN)[number]

const UNIT_SLUG: Record<RouteUnit, string> = {
  urmin: 'urmin',
  ren: 'subbagren',
  sumda: 'subbagsumda',
  binfung: 'subbagbinfung',
}
const SUB_SLUG: Record<RouteSub, string> = {
  progar: 'progar',
  pagu: 'dalgar',
  sdm: 'sdm',
  logistik: 'logistik',
  pengadaan: 'pengadaan',
}
const UNIT_SUBS: Partial<Record<RouteUnit, RouteSub[]>> = {
  ren: ['progar', 'pagu'],
  sumda: ['sdm', 'logistik', 'pengadaan'],
}
const VIEW_PATH: Partial<Record<RouteView, string>> = {
  executive: 'dashboard',
  arahan: 'arahan',
  roadmap: 'roadmap',
  security: 'admin/kewenangan',
  roles: 'admin/role',
  users: 'admin/pengguna',
  master: 'admin/master-data',
  delegations: 'delegasi',
  profile: 'profil',
  'login-preview': 'login-preview',
}
const UNIT_VIEW_SLUG = { inbox: 'inbox', tasks: 'tugas' } as const
const enc = encodeURIComponent

export function screenToUrl(s: RouteScreen): string {
  const q = new URLSearchParams()
  if (s.recordID) q.set('id', s.recordID)
  if (s.create) q.set('baru', '1')
  if (s.view === 'arahan' && s.saringan) q.set('pantau', s.saringan)
  const query = q.toString() ? `?${q.toString()}` : ''
  if (s.view === 'portal') return `/${query}`
  const fixed = VIEW_PATH[s.view]
  if (fixed) return `/${fixed}${query}`
  const unit = s.unit ? UNIT_SLUG[s.unit] : ''
  if (s.view === 'inbox' || s.view === 'tasks') {
    const tab = unit && s.view === 'tasks' && s.tab ? `/${enc(s.tab)}` : ''
    return `/${unit ? `${unit}/` : ''}${UNIT_VIEW_SLUG[s.view]}${tab}${query}`
  }
  const parts = [unit]
  if (s.unit && s.sub && UNIT_SUBS[s.unit]?.includes(s.sub)) parts.push(SUB_SLUG[s.sub])
  if (s.menu) parts.push(enc(s.menu.replace(/^__/, '')))
  if (s.menu && s.tab) parts.push(enc(s.tab))
  return `/${parts.filter(Boolean).join('/')}${query}`
}

export function urlToScreen(pathname: string, search: string, menuIds: (u: RouteUnit) => string[]): RouteScreen | null {
  const seg = pathname
    .split('/')
    .filter(Boolean)
    .map((x) => {
      try {
        return decodeURIComponent(x)
      } catch {
        return x
      }
    })
  const q = new URLSearchParams(search)
  const extra: Partial<RouteScreen> = {}
  const id = q.get('id')
  if (id) extra.recordID = id
  if (q.get('baru') === '1') extra.create = true
  const saringan = SARINGAN.find((x) => x === q.get('pantau'))
  if (saringan) extra.saringan = saringan
  if (!seg.length) return { view: 'portal', ...extra }
  const joined = seg.join('/')
  const fixed = (Object.entries(VIEW_PATH) as [RouteView, string][]).find(([, p]) => p === joined)
  if (fixed) return { view: fixed[0], ...extra }
  const unit = (Object.entries(UNIT_SLUG) as [RouteUnit, string][]).find(([, slug]) => slug === seg[0])?.[0]
  if (!unit) {
    if (seg.length === 1 && seg[0] === UNIT_VIEW_SLUG.inbox) return { view: 'inbox', ...extra }
    if (seg.length === 1 && seg[0] === UNIT_VIEW_SLUG.tasks) return { view: 'tasks', ...extra }
    return null
  }
  let rest = seg.slice(1)
  if (rest.length === 1 && rest[0] === UNIT_VIEW_SLUG.inbox) return { view: 'inbox', unit, ...extra }
  if (rest.length <= 2 && rest[0] === UNIT_VIEW_SLUG.tasks)
    return { view: 'tasks', unit, ...(rest[1] ? { tab: rest[1] } : {}), ...extra }
  const out: RouteScreen = { view: 'workspace', unit, ...extra }
  const subs = UNIT_SUBS[unit]
  if (subs) {
    const sub = subs.find((x) => SUB_SLUG[x] === rest[0])
    if (sub) {
      out.sub = sub
      rest = rest.slice(1)
    }
  }
  if (rest[0]) {
    const ids = menuIds(unit)
    out.menu = ids.includes(rest[0]) ? rest[0] : `__${rest[0]}`
    if (rest[1]) out.tab = rest[1]
  }
  if (rest.length > 2) return null
  return out
}
