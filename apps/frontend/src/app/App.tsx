import './urutan-gaya'
import UIFeedbackHost from '../umum/UIFeedback'
import { useEffect, useRef, useState } from 'react'
import DevelopmentChecklist from '../admin/DevelopmentChecklist'
import Portal from '../portal/Portal'
import Directives from '../pimpinan/arahan'
import ExecutiveDecision from '../pimpinan/ExecutiveDecision'
import RoleManagement from '../admin/RoleManagement'
import MasterData from '../admin/MasterData'
import UserManagement from '../admin/pengguna'
import { screenToUrl, urlToScreen } from './Route'
import { usePersuratanBadge } from '../persuratan/surat-internal'
import MyProfile from '../akun/MyProfile'
import {
  type Screen,
  SUMDA_TERSEMBUNYI,
  type UnitKey,
  unitSubs,
  renSubOf,
  urminNav,
  memimpin,
  tabUrmin,
  defaultUrminTab,
  units,
} from './menu'
import type { Theme, Account, Kerja } from './tipe'
import Authentication from '../akun/Authentication'
import PasswordRotation from '../akun/PasswordRotation'
import HeaderAplikasi from './HeaderAplikasi'
import MenuSeluler from './MenuSeluler'
import SidebarKerja from './SidebarKerja'
import KepalaKerja from './KepalaKerja'
import PilihRuangKerja from './PilihRuangKerja'
import HalamanKewenangan from './HalamanKewenangan'
import { kontenKerja } from './konten'

function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem('sdl-theme') === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })
  const [portalTheme, setPortalTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem('sdl-portal-theme') === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })
  const [screen, setScreen] = useState<Screen>({ view: 'portal' })
  const [mobileMenu, setMobileMenu] = useState(false)
  const [lastWorkspaceUnit, setLastWorkspaceUnit] = useState<UnitKey>('urmin')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sdl-sidebar-collapsed') === 'true'
    } catch {
      return false
    }
  })
  const [demoAdminEnabled, setDemoAdminEnabled] = useState(false)
  const [account, setAccount] = useState<Account | null>(null)
  useEffect(() => {
    const home = (
      { urmin: 'urmin', subbagren: 'ren', subbagsumda: 'sumda', subbagbinfung: 'binfung' } as Record<string, UnitKey>
    )[account?.units?.includes('urmin') ? 'urmin' : (account?.units?.[0] ?? '')]
    if (home) setLastWorkspaceUnit(home)
  }, [account?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [profileAvatarRevision, setProfileAvatarRevision] = useState(0)
  const [, setInboxPending] = useState(0)
  const [, setDirectiveAlerts] = useState(0)
  const [executiveKind, setExecutiveKind] = useState<'leader' | 'admin' | null>(null)
  const [executiveChecked, setExecutiveChecked] = useState(false)
  useEffect(() => {
    if (!account) {
      setExecutiveKind(null)
      setExecutiveChecked(false)
      return
    }
    let active = true
    fetch('/api/v1/executive/v2/access', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (r) => (r.ok ? await r.json() : null))
      .then((payload: { kind?: string } | null) => {
        if (active) setExecutiveKind(payload?.kind === 'leader' || payload?.kind === 'admin' ? payload.kind : null)
      })
      .catch(() => {
        if (active) setExecutiveKind(null)
      })
      .finally(() => {
        if (active) setExecutiveChecked(true)
      })
    return () => {
      active = false
    }
  }, [account?.id])
  useEffect(() => {
    try {
      localStorage.setItem('sdl-theme', theme)
    } catch {}
  }, [theme])
  useEffect(() => {
    try {
      localStorage.setItem('sdl-portal-theme', portalTheme)
    } catch {}
  }, [portalTheme])
  useEffect(() => {
    try {
      localStorage.setItem('sdl-sidebar-collapsed', String(sidebarCollapsed))
    } catch {}
  }, [sidebarCollapsed])
  const isSuperadmin = account?.roles.includes('superadmin') ?? false
  const restrictedSuperadmin = isSuperadmin
  const isKabagrenmin = account?.roles.includes('br_kabagrenmin') ?? false

  useEffect(() => {
    if (!account || restrictedSuperadmin) return
    let alive = true
    async function refreshInbox() {
      try {
        const r = await fetch('/api/v1/urmin/distribution-inbox/', { credentials: 'same-origin', cache: 'no-store' })
        if (!r.ok) return
        const data: { pending?: number } = await r.json()
        if (alive) setInboxPending(data.pending ?? 0)
      } catch {}
    }
    void refreshInbox()
    const onInboxChanged = () => {
      void refreshInbox()
    }
    window.addEventListener('sdl:inbox-changed', onInboxChanged)
    const interval = window.setInterval(() => {
      void refreshInbox()
    }, 60000)
    return () => {
      alive = false
      window.clearInterval(interval)
      window.removeEventListener('sdl:inbox-changed', onInboxChanged)
    }
  }, [account?.email, restrictedSuperadmin])
  useEffect(() => {
    if (!account || restrictedSuperadmin) {
      setDirectiveAlerts(0)
      return
    }
    let active = true
    const load = async () => {
      try {
        const r = await fetch('/api/v1/leadership/directives/notifications', {
          cache: 'no-store',
          credentials: 'same-origin',
        })
        if (!r.ok) return
        const d: { total?: number } = await r.json()
        if (active) setDirectiveAlerts(Math.max(0, Number(d.total || 0)))
      } catch {}
    }
    void load()
    const timer = window.setInterval(() => {
      void load()
    }, 30000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [account?.id, restrictedSuperadmin])
  const superadminViews: Screen['view'][] = [
    'portal',
    'executive',
    'executive',
    'users',
    'roles',
    'master',
    'profile',
    'roadmap',
  ]
  function navigate(next: Screen) {
    if (next.view === 'executive' && !executiveKind) return
    const destination: Screen =
      next.view === 'inbox' && next.recordID && (next.unit ?? lastWorkspaceUnit) === 'urmin'
        ? { view: 'workspace', unit: 'urmin', menu: 'surat-masuk', tab: 'daftar', recordID: next.recordID }
        : next.view === 'tasks' && (next.unit ?? lastWorkspaceUnit) === 'urmin'
          ? { view: 'workspace', unit: 'urmin', menu: 'disposisi', tab: 'mine', recordID: next.recordID }
          : next.view === 'workspace' && next.unit === 'urmin' && next.menu === '__distribution-inbox'
            ? { ...next, menu: 'surat-masuk', tab: 'daftar' }
            : next.view === 'workspace' && next.unit === 'urmin' && next.menu === '__tasks'
              ? { ...next, menu: 'disposisi', tab: 'mine' }
              : next
    if (
      destination.view === 'workspace' &&
      destination.unit === 'binfung' &&
      (destination.menu === 'rb' || destination.menu === '__rb')
    ) {
      navigate({ view: 'workspace', unit: 'binfung', menu: 'spip' })
      return
    }
    if (
      isKabagrenmin &&
      destination.view === 'workspace' &&
      destination.unit === 'urmin' &&
      destination.menu === 'disposisi'
    ) {
      setScreen({
        view: 'workspace',
        unit: 'urmin',
        menu: 'surat-masuk',
        tab: 'daftar',
        recordID: destination.recordID,
      })
      setMobileMenu(false)
      return
    }
    if (
      destination.view === 'workspace' &&
      destination.unit === 'urmin' &&
      destination.menu === '__admin' &&
      !isSuperadmin
    )
      return
    if (restrictedSuperadmin && !superadminViews.includes(destination.view)) return
    if (
      destination.unit &&
      (destination.view === 'workspace' || destination.view === 'inbox' || destination.view === 'tasks')
    )
      setLastWorkspaceUnit(destination.unit)
    const ctxUnit = destination.unit ?? lastWorkspaceUnit
    setScreen(
      destination.view === 'inbox' || destination.view === 'tasks'
        ? {
            ...destination,
            unit: ctxUnit,
            sub: destination.sub ?? (screen.unit === ctxUnit ? renSubOf(screen) : undefined),
          }
        : destination,
    )
    setMobileMenu(false)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }
  useEffect(() => {
    if (restrictedSuperadmin && !superadminViews.includes(screen.view)) setScreen({ view: 'portal' })
  }, [restrictedSuperadmin, screen.view])
  function refresh() {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 4000)
    fetch('/api/v1/system/status', { cache: 'no-store', signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error('API not ready')
        const data: unknown = await res.json()
        if (!data || typeof data !== 'object' || !('status' in data) || data.status !== 'ready')
          throw new Error('API not ready')
        setDemoAdminEnabled('demoSuperadminWorkspace' in data && data.demoSuperadminWorkspace === true)
      })
      .catch(() => {
        setDemoAdminEnabled(false)
      })
      .finally(() => window.clearTimeout(timer))
  }
  useEffect(() => {
    refresh()
  }, [])
  const effectiveScreen: Screen =
    restrictedSuperadmin && !superadminViews.includes(screen.view) ? { view: 'portal' } : screen
  const routeReady = useRef(false)
  const routeReplace = useRef(false)
  const [routeTick, setRouteTick] = useState(0)
  const navigateRef = useRef(navigate)
  navigateRef.current = navigate
  const menuIdsOf = (u: UnitKey) => [
    ...(u === 'urmin' ? urminNav.map((i) => i.id) : []),
    ...(units
      .find((x) => x.id === u)
      ?.modules.map((m) => m.id)
      .filter((id) => u !== 'sumda' || !SUMDA_TERSEMBUNYI.includes(id)) ?? []),
  ]
  const routeTarget =
    account && !account.mustChangePassword
      ? urlToScreen(window.location.pathname, window.location.search, menuIdsOf)
      : null
  const waitExecutive = routeTarget?.view === 'executive' && !executiveChecked
  useEffect(() => {
    if (!account || account.mustChangePassword) {
      routeReady.current = false
      return
    }
    if (routeReady.current || waitExecutive) return
    routeReady.current = true
    routeReplace.current = true
    const target = urlToScreen(window.location.pathname, window.location.search, menuIdsOf)
    if (target && target.view !== 'portal') navigateRef.current(target as Screen)
    else setScreen((target ?? { view: 'portal' }) as Screen)
    setRouteTick((n) => n + 1)
  }, [account?.id, account?.mustChangePassword, waitExecutive]) // eslint-disable-line react-hooks/exhaustive-deps
  const currentUrl = screenToUrl(effectiveScreen)
  useEffect(() => {
    if (!routeReady.current) return
    const here = window.location.pathname + window.location.search
    const replace = routeReplace.current
    routeReplace.current = false
    if (currentUrl === here) return
    if (replace) window.history.replaceState(null, '', currentUrl)
    else window.history.pushState(null, '', currentUrl)
  }, [currentUrl, routeTick])
  useEffect(() => {
    const onPop = () => {
      if (!routeReady.current) return
      routeReplace.current = true
      const target = urlToScreen(window.location.pathname, window.location.search, menuIdsOf)
      navigateRef.current((target ?? { view: 'portal' }) as Screen)
      setRouteTick((n) => n + 1)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const displayTheme: Theme =
    account && !account.mustChangePassword && effectiveScreen.view === 'portal' ? portalTheme : theme
  useEffect(() => {
    document.documentElement.dataset.theme = displayTheme
  }, [displayTheme])
  function toggleDisplayTheme() {
    if (effectiveScreen.view === 'portal') setPortalTheme((t) => (t === 'dark' ? 'light' : 'dark'))
    else setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  }
  useEffect(() => {
    if (!mobileMenu) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenu(false)
    }
    const desktop = () => {
      if (window.innerWidth > 760) setMobileMenu(false)
    }
    window.addEventListener('keydown', escape)
    window.addEventListener('resize', desktop)
    return () => {
      window.removeEventListener('keydown', escape)
      window.removeEventListener('resize', desktop)
    }
  }, [mobileMenu])
  const unit = effectiveScreen.unit
    ? units.find((u) => u.id === effectiveScreen.unit)
    : effectiveScreen.view === 'inbox' || effectiveScreen.view === 'tasks'
      ? units.find((u) => u.id === lastWorkspaceUnit)
      : undefined
  const chosenModule = unit?.modules.find((m) => m.id === effectiveScreen.menu)
  const renSub = renSubOf({ ...effectiveScreen, unit: unit?.id })
  const subList = unit ? unitSubs[unit.id] : undefined
  const renSubInfo = subList?.find((g) => g.id === renSub)
  const renChooser = effectiveScreen.view === 'workspace' && Boolean(subList) && !renSub && !effectiveScreen.menu
  const sumdaRuang = unit?.id === 'sumda' ? (renSub ?? 'sdm') : undefined

  const workspace =
    !renChooser &&
    (effectiveScreen.view === 'workspace' || effectiveScreen.view === 'inbox' || effectiveScreen.view === 'tasks') &&
    unit
  const workMenu =
    effectiveScreen.view === 'inbox'
      ? '__distribution-inbox'
      : effectiveScreen.view === 'tasks'
        ? '__tasks'
        : effectiveScreen.menu
  const suratUnit = unit
    ? ((
        { ren: 'subbagren', sumda: 'subbagsumda', binfung: 'subbagbinfung' } as Record<
          string,
          'subbagren' | 'subbagsumda' | 'subbagbinfung'
        >
      )[unit.id] ?? null)
    : null
  const sumdaPersuratan = unit?.id === 'sumda' && ['__surat-masuk', '__surat-keluar', 'arsip'].includes(workMenu ?? '')
  const suratBadge = usePersuratanBadge(account && !account.mustChangePassword && !isSuperadmin ? suratUnit : null)

  const pimpinanUnit = memimpin(account?.roles ?? [], unit?.id)
  const activeTab =
    workMenu && unit?.id === 'urmin'
      ? tabUrmin(workMenu, pimpinanUnit).some((t) => t.id === effectiveScreen.tab)
        ? effectiveScreen.tab
        : defaultUrminTab[workMenu]
      : workMenu === '__tasks' && pimpinanUnit && effectiveScreen.tab === 'arahan-unit'
        ? 'arahan-unit'
        : undefined

  async function logout() {
    try {
      const c = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
      if (c.ok) {
        const data: { csrfToken: string } = await c.json()
        await fetch('/api/v1/auth/logout', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'X-CSRF-Token': data.csrfToken },
        })
      }
    } finally {
      setAccount(null)
      navigate({ view: 'portal' })
      try {
        window.history.replaceState(null, '', '/')
      } catch {}
    }
  }
  if (!account)
    return (
      <div className="sdl-shell" data-theme={theme}>
        <Authentication onAuthenticated={setAccount} />
      </div>
    )
  if (account.mustChangePassword)
    return (
      <div className="sdl-shell" data-theme={theme}>
        <PasswordRotation onComplete={setAccount} />
      </div>
    )
  const kerja: Kerja | null = workspace
    ? {
        account,
        unit: workspace,
        chosenModule,
        workMenu,
        activeTab,
        effectiveScreen,
        navigate,
        isSuperadmin,
        restrictedSuperadmin,
        isKabagrenmin,
        pimpinanUnit,
        demoAdminEnabled,
        renSub,
        renSubInfo,
        sumdaRuang,
        sumdaPersuratan,
        suratUnit,
        suratBadge,
      }
    : null
  return (
    <div className="sdl-shell sdl-shell--active" data-theme={displayTheme}>
      <UIFeedbackHost />
      <HeaderAplikasi
        account={account}
        effectiveScreen={effectiveScreen}
        displayTheme={displayTheme}
        executiveKind={executiveKind}
        restrictedSuperadmin={restrictedSuperadmin}
        mobileMenu={mobileMenu}
        setMobileMenu={setMobileMenu}
        profileAvatarRevision={profileAvatarRevision}
        workspace={Boolean(workspace)}
        navigate={navigate}
        toggleDisplayTheme={toggleDisplayTheme}
        logout={logout}
      />
      {!workspace && mobileMenu && (
        <MenuSeluler
          effectiveScreen={effectiveScreen}
          displayTheme={displayTheme}
          executiveKind={executiveKind}
          isSuperadmin={isSuperadmin}
          restrictedSuperadmin={restrictedSuperadmin}
          setMobileMenu={setMobileMenu}
          navigate={navigate}
          toggleDisplayTheme={toggleDisplayTheme}
          logout={logout}
        />
      )}
      {kerja ? (
        <div className="work-layout">
          {mobileMenu && (
            <button aria-label="Tutup navigasi" className="nav-overlay" onClick={() => setMobileMenu(false)} />
          )}
          <SidebarKerja
            kerja={kerja}
            mobileMenu={mobileMenu}
            sidebarCollapsed={sidebarCollapsed}
            setSidebarCollapsed={setSidebarCollapsed}
          />
          <main className="work-main">
            <div className="content-wrap">
              <KepalaKerja kerja={kerja} />
              {kontenKerja(kerja)}
            </div>
          </main>
        </div>
      ) : (
        <main
          className={
            effectiveScreen.view === 'portal' ||
            effectiveScreen.view === 'arahan' ||
            effectiveScreen.view === 'executive'
              ? 'portal-main portal-main--wide'
              : 'portal-main'
          }
        >
          {renChooser && unit && subList && <PilihRuangKerja unit={unit} subList={subList} navigate={navigate} />}
          {effectiveScreen.view === 'portal' && (
            <Portal isSuperadmin={isSuperadmin} onOpenUnit={(id) => navigate({ view: 'workspace', unit: id })} />
          )}
          {effectiveScreen.view === 'executive' && executiveKind && (
            <ExecutiveDecision
              onBack={() => navigate({ view: 'portal' })}
              onOpen={(area, saringan) => {
                switch (area) {
                  case 'arahan':
                    navigate({ view: 'arahan', saringan })
                    break
                  case 'users':
                    navigate({ view: 'users' })
                    break
                  case 'roles':
                    navigate({ view: 'roles' })
                    break
                  case 'roadmap':
                    navigate({ view: 'roadmap' })
                    break
                  case 'urmin':
                    navigate({ view: 'workspace', unit: 'urmin' })
                    break
                  case 'ren':
                    navigate({ view: 'workspace', unit: 'ren' })
                    break
                  case 'sumda':
                    navigate({ view: 'workspace', unit: 'sumda' })
                    break
                  case 'binfung':
                    navigate({ view: 'workspace', unit: 'binfung' })
                    break
                }
              }}
            />
          )}
          {effectiveScreen.view === 'arahan' && !restrictedSuperadmin && (
            <Directives
              key={effectiveScreen.recordID || 'arahan'}
              initialID={effectiveScreen.recordID}
              saringan={effectiveScreen.saringan}
              onSaringan={(saringan) => navigate({ view: 'arahan', saringan })}
              onNotificationChange={() => {
                fetch('/api/v1/leadership/directives/notifications', { cache: 'no-store', credentials: 'same-origin' })
                  .then((r) => (r.ok ? r.json() : null))
                  .then((n: { total?: number } | null) => {
                    if (n) setDirectiveAlerts(Math.max(0, Number(n.total || 0)))
                  })
                  .catch(() => {})
              }}
            />
          )}
          {effectiveScreen.view === 'delegations' && (
            <div className="page-heading">
              <h1>Akses ditolak</h1>
              <p>Delegasi memerlukan kebijakan persetujuan terpisah dari Superadmin.</p>
            </div>
          )}
          {effectiveScreen.view === 'profile' && (
            <MyProfile
              onBack={() => navigate({ view: 'portal' })}
              onChanged={(c) => {
                if (c.displayName || c.email)
                  setAccount((old) =>
                    old
                      ? {
                          ...old,
                          ...(c.displayName ? { displayName: c.displayName } : {}),
                          ...(c.email ? { email: c.email } : {}),
                        }
                      : old,
                  )
                if (c.avatar) setProfileAvatarRevision((x) => x + 1)
              }}
            />
          )}
          {effectiveScreen.view === 'users' &&
            (account.roles.includes('superadmin') ? (
              <UserManagement />
            ) : (
              <div className="page-heading">
                <h1>Akses ditolak</h1>
              </div>
            ))}
          {effectiveScreen.view === 'roles' &&
            (account.roles.includes('superadmin') ? (
              <RoleManagement />
            ) : (
              <div className="page-heading">
                <h1>Akses ditolak</h1>
                <p>Hanya Superadmin yang berwenang mengelola role.</p>
              </div>
            ))}
          {effectiveScreen.view === 'master' &&
            (account.roles.includes('superadmin') ? (
              <MasterData />
            ) : (
              <div className="page-heading">
                <h1>Akses ditolak</h1>
                <p>Hanya Superadmin yang berwenang mengelola master data.</p>
              </div>
            ))}
          {effectiveScreen.view === 'roadmap' && (
            <>
              <div className="page-heading">
                <span className="eyebrow">ROADMAP</span>
                <h1>Roadmap Pengembangan</h1>
                <p>Progres modul dan layanan SIERA DELTA LIMA.</p>
              </div>
              <DevelopmentChecklist />
            </>
          )}
          {effectiveScreen.view === 'security' && <HalamanKewenangan account={account} navigate={navigate} />}
        </main>
      )}
      <footer className="sdl-footer">
        <span>© 2026 SIERA DELTA LIMA</span>
        <span>BagRenmin Densus 88 AT Polri</span>
      </footer>
    </div>
  )
}
export default App
