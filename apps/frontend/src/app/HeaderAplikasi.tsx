import type { Dispatch, SetStateAction } from 'react'
import { Icon } from './Icon'
import type { Screen } from './menu'
import type { Theme, Account } from './tipe'
import { HeaderAvatar, Brand } from './KomponenKecil'

export default function HeaderAplikasi({
  account,
  effectiveScreen,
  displayTheme,
  executiveKind,
  restrictedSuperadmin,
  mobileMenu,
  setMobileMenu,
  profileAvatarRevision,
  workspace,
  navigate,
  toggleDisplayTheme,
  logout,
}: {
  account: Account
  effectiveScreen: Screen
  displayTheme: Theme
  executiveKind: 'leader' | 'admin' | null
  restrictedSuperadmin: boolean
  mobileMenu: boolean
  setMobileMenu: Dispatch<SetStateAction<boolean>>
  profileAvatarRevision: number
  workspace: boolean
  navigate: (next: Screen) => void
  toggleDisplayTheme: () => void
  logout: () => Promise<void>
}) {
  return (
    <header className="sdl-header">
      <div className="header-left">
        <button
          type="button"
          className="icon-btn hamburger"
          aria-label={mobileMenu ? 'Tutup navigasi' : 'Buka navigasi'}
          aria-expanded={mobileMenu}
          aria-controls={workspace ? 'sdl-work-sidebar' : 'sdl-mobile-primary-nav'}
          onClick={() => setMobileMenu((o) => !o)}
        >
          <Icon name={mobileMenu ? 'x' : 'menu'} />
        </button>
        <button className="brand-button" onClick={() => navigate({ view: 'portal' })}>
          <Brand compact />
        </button>
      </div>
      <nav className="header-actions sdl-nav-clean" aria-label="Main navigation">
        <button
          type="button"
          className={`header-text-btn ${effectiveScreen.view === 'portal' ? 'nav-current' : ''}`}
          onClick={() => navigate({ view: 'portal' })}
        >
          <Icon name="grid" size={17} /> <span>Portal</span>
        </button>
        {executiveKind && (
          <button
            type="button"
            className={`header-text-btn ${effectiveScreen.view === 'executive' ? 'nav-current' : ''}`}
            onClick={() => navigate({ view: 'executive' })}
          >
            <Icon name="chart" size={17} /> <span>Dashboard</span>
          </button>
        )}
        {!restrictedSuperadmin && (
          <button
            type="button"
            className={`header-text-btn ${effectiveScreen.view === 'arahan' ? 'nav-current' : ''}`}
            onClick={() => navigate({ view: 'arahan' })}
          >
            <Icon name="bell" size={17} /> <span>Arahan</span>
          </button>
        )}
        {!restrictedSuperadmin && (
          <button
            type="button"
            className={`header-text-btn ${effectiveScreen.view === 'inbox' ? 'nav-current' : ''}`}
            onClick={() => navigate({ view: 'inbox' })}
          >
            <Icon name="inbox" size={17} /> <span>Inbox</span>
          </button>
        )}
        {!restrictedSuperadmin && (
          <button
            type="button"
            className={`header-text-btn ${effectiveScreen.view === 'tasks' ? 'nav-current' : ''}`}
            onClick={() => navigate({ view: 'tasks' })}
          >
            <Icon name="clipboard" size={17} /> <span>Tasks</span>
          </button>
        )}
        {account.roles.includes('superadmin') && (
          <details className="sdl-nav-menu">
            <summary aria-label="Management">
              <Icon name="settings" size={17} /> <span>Manage</span>
              <Icon name="chevron" size={13} />
            </summary>
            <div className="sdl-nav-dropdown" role="group" aria-label="Management">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open')
                  navigate({ view: 'users' })
                }}
              >
                <Icon name="users" size={16} /> Users & Access
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open')
                  navigate({ view: 'roles' })
                }}
              >
                <Icon name="key" size={16} /> Roles & Permissions
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open')
                  navigate({ view: 'master' })
                }}
              >
                <Icon name="folder" size={16} /> Master Data
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open')
                  navigate({ view: 'roadmap' })
                }}
              >
                <Icon name="list" size={16} /> Roadmap
              </button>
            </div>
          </details>
        )}
        <span className="sdl-nav-separator" aria-hidden="true" />
        <button
          type="button"
          className="icon-btn sdl-nav-theme"
          title={displayTheme === 'dark' ? 'Aktifkan tampilan terang' : 'Aktifkan tampilan gelap'}
          aria-label={displayTheme === 'dark' ? 'Light mode' : 'Dark mode'}
          onClick={toggleDisplayTheme}
        >
          <Icon name={displayTheme === 'dark' ? 'sun' : 'moon'} />
        </button>
        <details className="sdl-nav-menu sdl-nav-account">
          <summary aria-label="Account menu">
            <HeaderAvatar revision={profileAvatarRevision} />
            <span className="sdl-nav-account-name">{account.displayName}</span>
            <Icon name="chevron" size={13} />
          </summary>
          <div className="sdl-nav-dropdown sdl-nav-dropdown--right" role="group" aria-label="Account">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.closest('details')?.removeAttribute('open')
                navigate({ view: 'profile' })
              }}
            >
              <Icon name="user" size={16} /> My Profile
            </button>
            <button type="button" className="sdl-nav-signout" onClick={() => void logout()}>
              <Icon name="lock" size={16} /> Sign Out
            </button>
          </div>
        </details>
      </nav>
    </header>
  )
}
