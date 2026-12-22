import type { Dispatch, SetStateAction } from 'react'
import { Icon } from './Icon'
import type { Screen } from './menu'
import type { Theme } from './tipe'

export default function MenuSeluler({
  effectiveScreen,
  displayTheme,
  executiveKind,
  isSuperadmin,
  restrictedSuperadmin,
  setMobileMenu,
  navigate,
  toggleDisplayTheme,
  logout,
}: {
  effectiveScreen: Screen
  displayTheme: Theme
  executiveKind: 'leader' | 'admin' | null
  isSuperadmin: boolean
  restrictedSuperadmin: boolean
  setMobileMenu: Dispatch<SetStateAction<boolean>>
  navigate: (next: Screen) => void
  toggleDisplayTheme: () => void
  logout: () => Promise<void>
}) {
  return (
    <>
      <button
        type="button"
        className="sdl-r5f23c-nav-backdrop"
        aria-label="Tutup navigasi"
        onClick={() => setMobileMenu(false)}
      />
      <aside id="sdl-mobile-primary-nav" className="sdl-r5f23c-nav-drawer" aria-label="Navigasi seluler">
        <div className="sdl-r5f23c-nav-heading">
          <strong>Menu SIERA</strong>
          <button type="button" aria-label="Tutup menu" onClick={() => setMobileMenu(false)}>
            <Icon name="x" size={20} />
          </button>
        </div>
        <nav aria-label="Navigasi utama seluler">
          <button
            type="button"
            className={effectiveScreen.view === 'portal' ? 'is-active' : ''}
            onClick={() => navigate({ view: 'portal' })}
          >
            <Icon name="grid" size={18} /> Portal
          </button>
          {executiveKind && (
            <button
              type="button"
              className={effectiveScreen.view === 'executive' ? 'is-active' : ''}
              onClick={() => navigate({ view: 'executive' })}
            >
              <Icon name="chart" size={18} /> Dashboard
            </button>
          )}
          {!restrictedSuperadmin && (
            <button
              type="button"
              className={effectiveScreen.view === 'arahan' ? 'is-active' : ''}
              onClick={() => navigate({ view: 'arahan' })}
            >
              <Icon name="bell" size={18} /> Arahan
            </button>
          )}
          {!restrictedSuperadmin && (
            <button
              type="button"
              className={effectiveScreen.view === 'inbox' ? 'is-active' : ''}
              onClick={() => navigate({ view: 'inbox' })}
            >
              <Icon name="inbox" size={18} /> Inbox
            </button>
          )}
          {!restrictedSuperadmin && (
            <button
              type="button"
              className={effectiveScreen.view === 'tasks' ? 'is-active' : ''}
              onClick={() => navigate({ view: 'tasks' })}
            >
              <Icon name="clipboard" size={18} /> Tasks
            </button>
          )}
          <button
            type="button"
            className={effectiveScreen.view === 'roadmap' ? 'is-active' : ''}
            onClick={() => navigate({ view: 'roadmap' })}
          >
            <Icon name="list" size={18} /> Roadmap
          </button>
          <div className="sdl-r5f23c-nav-divider" />
          <button type="button" onClick={() => navigate({ view: 'profile' })}>
            <Icon name="user" size={18} /> Profil Saya
          </button>
          {isSuperadmin && (
            <>
              <button type="button" onClick={() => navigate({ view: 'users' })}>
                <Icon name="users" size={18} /> Users & Access
              </button>
              <button type="button" onClick={() => navigate({ view: 'roles' })}>
                <Icon name="key" size={18} /> Roles & Permissions
              </button>
              <button type="button" onClick={() => navigate({ view: 'master' })}>
                <Icon name="folder" size={18} /> Master Data
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              toggleDisplayTheme()
              setMobileMenu(false)
            }}
          >
            <Icon name={displayTheme === 'dark' ? 'sun' : 'moon'} size={18} />{' '}
            {displayTheme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
          </button>
          <div className="sdl-r5f23c-nav-divider" />
          <button type="button" className="sdl-r5f23c-nav-logout" onClick={() => void logout()}>
            <Icon name="lock" size={18} /> Keluar Akun
          </button>
        </nav>
      </aside>
    </>
  )
}
