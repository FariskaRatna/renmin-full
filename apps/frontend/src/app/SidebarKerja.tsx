import { Fragment, type Dispatch, type SetStateAction } from 'react'
import { type IconName, Icon } from './Icon'
import { SUMDA_TERSEMBUNYI, type RenSub, type Module, urminNav } from './menu'
import type { Kerja } from './tipe'
import { Label } from './KomponenKecil'

export default function SidebarKerja({
  kerja,
  mobileMenu,
  sidebarCollapsed,
  setSidebarCollapsed,
}: {
  kerja: Kerja
  mobileMenu: boolean
  sidebarCollapsed: boolean
  setSidebarCollapsed: Dispatch<SetStateAction<boolean>>
}) {
  const {
    account,
    unit,
    chosenModule,
    workMenu,
    navigate,
    isSuperadmin,
    restrictedSuperadmin,
    isKabagrenmin,
    renSub,
    renSubInfo,
    sumdaRuang,
    sumdaPersuratan,
    suratUnit,
    suratBadge,
  } = kerja
  const visibleUrminNav = isKabagrenmin
    ? [
        ...urminNav
          .filter((item) => item.id !== 'disposisi')
          .map((item) => (item.id === 'surat-masuk' ? { ...item, label: 'Disposisi' } : item)),
        { id: '__persetujuan-surat', label: 'Surat Antar-Unit', icon: 'send' as IconName },
      ]
    : urminNav
  const sidebarModules = (
    unit?.id === 'ren' && renSubInfo
      ? unit.modules.filter((m) => renSubInfo.modules.includes(m.id))
      : (unit?.modules ?? [])
  ).filter((m) => !(unit?.id === 'ren' && m.id === 'realisasi'))
  const persuratanLinks = (sub?: RenSub) =>
    unit ? (
      <>
        <button
          type="button"
          title="Surat Masuk"
          className={`side-link ${workMenu === '__surat-masuk' ? 'selected' : ''}`}
          disabled={restrictedSuperadmin}
          onClick={() => navigate({ view: 'workspace', unit: unit.id, menu: '__surat-masuk', sub })}
        >
          <Icon name="inbox" size={18} />
          <span>Surat Masuk</span>
          {suratBadge > 0 && (
            <b className="side-count" aria-label={`${suratBadge} belum diterima`}>
              {suratBadge}
            </b>
          )}
        </button>
        <button
          type="button"
          title="Surat Keluar"
          className={`side-link ${workMenu === '__surat-keluar' ? 'selected' : ''}`}
          disabled={restrictedSuperadmin}
          onClick={() => navigate({ view: 'workspace', unit: unit.id, menu: '__surat-keluar', sub })}
        >
          <Icon name="send" size={18} />
          <span>Surat Keluar</span>
        </button>
        <button
          type="button"
          title="Disposisi"
          className={`side-link ${workMenu === '__tasks' ? 'selected' : ''}`}
          disabled={restrictedSuperadmin}
          onClick={() => navigate({ view: 'tasks' })}
        >
          <Icon name="clipboard" size={18} />
          <span>Disposisi</span>
        </button>
      </>
    ) : null
  return (
    <aside
      id="sdl-work-sidebar"
      className={`work-sidebar ${mobileMenu ? 'open' : ''} ${sidebarCollapsed ? 'sdl-sidebar--collapsed' : ''}`}
    >
      <button
        className="sdl-side-toggle"
        type="button"
        title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-pressed={sidebarCollapsed}
        onClick={() => setSidebarCollapsed((v) => !v)}
      >
        <Icon name="chevron" size={17} />
      </button>
      <div className="sidebar-unit">
        <Label tone="amber">
          <Icon name={unit.icon} size={14} /> {unit.title}
        </Label>
        <strong>{renSubInfo?.name ?? unit.name}</strong>
        <p>{renSubInfo?.description ?? unit.subtitle}</p>
      </div>
      <nav className="sidebar-scroll" aria-label={`Menu ${unit.title}`}>
        {unit.id === 'urmin' ? (
          <>
            <div className="sidebar-group">MENU UTAMA</div>
            {visibleUrminNav.map((item) => (
              <button
                key={item.id || 'dashboard'}
                type="button"
                title={item.label}
                className={`side-link ${workMenu === item.id || (!workMenu && !item.id) ? 'selected' : ''}`}
                disabled={restrictedSuperadmin}
                onClick={() => navigate({ view: 'workspace', unit: 'urmin', menu: item.id || undefined })}
              >
                <Icon name={item.icon} size={18} />
                <span>{item.label}</span>
              </button>
            ))}
            {isSuperadmin && (
              <>
                <div className="sidebar-group">ADMINISTRASI</div>
                <button
                  type="button"
                  title="Pengguna & Hak Akses"
                  className={`side-link ${workMenu === '__admin' ? 'selected' : ''}`}
                  onClick={() => navigate({ view: 'workspace', unit: 'urmin', menu: '__admin', tab: 'users' })}
                >
                  <Icon name="users" size={18} />
                  <span>Pengguna & Hak Akses</span>
                </button>
              </>
            )}
          </>
        ) : unit.id === 'ren' ? (
          <>
            <div className="sidebar-group">MENU UTAMA</div>
            <button
              type="button"
              title="Dashboard"
              className={`side-link ${!chosenModule && !workMenu ? 'selected' : ''}`}
              disabled={restrictedSuperadmin}
              onClick={() => navigate({ view: 'workspace', unit: 'ren', sub: renSub })}
            >
              <Icon name="grid" size={18} />
              <span>Dashboard</span>
            </button>
            {sidebarModules.map((m) => (
              <button
                type="button"
                key={m.id}
                title={m.title}
                className={`side-link ${chosenModule?.id === m.id ? 'selected' : ''}`}
                disabled={restrictedSuperadmin}
                onClick={() => navigate({ view: 'workspace', unit: 'ren', menu: m.id, sub: renSub })}
              >
                <Icon name={m.icon} size={18} />
                <span>{m.title}</span>
              </button>
            ))}
            <div className="sidebar-group">PERSURATAN</div>
            {persuratanLinks(renSub)}
          </>
        ) : unit.id === 'sumda' ? (
          <>
            {(
              (sumdaRuang === 'logistik'
                ? [
                    ['MENU UTAMA', ['inventaris', 'kendaraan']],
                    ['DUKUNGAN & LAPORAN', ['arsip', 'laporan']],
                  ]
                : sumdaRuang === 'pengadaan'
                  ? [
                      ['RINGKASAN', []],
                      ['MENU UTAMA', ['rutin', 'paket']],
                      ['DUKUNGAN & LAPORAN', ['rekap', 'arsip']],
                    ]
                  : [
                      ['MENU UTAMA', ['personel', 'pensiun', 'absen']],
                      [
                        'ADMINISTRASI SDM',
                        ['karier', 'kgb', 'satyalancana', 'ukp', 'animo', 'diklat', 'cuti'].filter(
                          (id) => !SUMDA_TERSEMBUNYI.includes(id),
                        ),
                      ],
                      ['DUKUNGAN & LAPORAN', ['arsip', 'laporan']],
                    ]) as [string, string[]][]
            ).map(([judul, ids], gi) => (
              <Fragment key={judul}>
                <div className="sidebar-group">{judul}</div>
                {gi === 0 && (
                  <button
                    type="button"
                    title="Dashboard"
                    className={`side-link ${!chosenModule && !workMenu ? 'selected' : ''}`}
                    disabled={restrictedSuperadmin}
                    onClick={() => navigate({ view: 'workspace', unit: 'sumda', sub: sumdaRuang })}
                  >
                    <Icon name="grid" size={18} />
                    <span>Dashboard</span>
                  </button>
                )}
                {ids
                  .map((id) => unit.modules.find((m) => m.id === id))
                  .filter((m): m is Module => Boolean(m))
                  .map((m) =>
                    m.id === 'arsip' ? (
                      <button
                        type="button"
                        key={m.id}
                        title={m.title}
                        className={`side-link ${sumdaPersuratan ? 'selected' : ''}`}
                        disabled={restrictedSuperadmin}
                        onClick={() => navigate({ view: 'workspace', unit: 'sumda', menu: 'arsip', sub: sumdaRuang })}
                      >
                        <Icon name={m.icon} size={18} />
                        <span>{m.title}</span>
                        {suratBadge > 0 && (
                          <b className="side-count" aria-label={`${suratBadge} surat belum diterima`}>
                            {suratBadge}
                          </b>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        key={m.id}
                        title={m.title}
                        className={`side-link ${chosenModule?.id === m.id ? 'selected' : ''}`}
                        disabled={restrictedSuperadmin}
                        onClick={() => navigate({ view: 'workspace', unit: 'sumda', menu: m.id, sub: sumdaRuang })}
                      >
                        <Icon name={m.icon} size={18} />
                        <span>{m.title}</span>
                      </button>
                    ),
                  )}
              </Fragment>
            ))}
          </>
        ) : (
          <>
            <div className="sidebar-group">RINGKASAN</div>
            <button
              title="Dashboard Unit"
              className={`side-link ${!chosenModule && !workMenu ? 'selected' : ''}`}
              disabled={restrictedSuperadmin}
              onClick={() => navigate({ view: 'workspace', unit: unit.id, sub: renSub })}
            >
              <Icon name="grid" size={18} /> Dashboard Unit
            </button>
            {suratUnit ? (
              <>
                <div className="sidebar-group">PERSURATAN</div>
                {persuratanLinks(renSub)}
              </>
            ) : (
              <div className="sidebar-group">DISTRIBUSI</div>
            )}
            <button
              title="Inbox Distribusi"
              className={`side-link ${workMenu === '__distribution-inbox' ? 'selected' : ''}`}
              disabled={restrictedSuperadmin}
              onClick={() => navigate({ view: 'inbox' })}
            >
              <Icon name="inbox" size={18} /> Inbox Distribusi
            </button>
            {!suratUnit && (
              <button
                title="Tugas Disposisi"
                className={`side-link ${workMenu === '__tasks' ? 'selected' : ''}`}
                onClick={() => navigate({ view: 'tasks' })}
              >
                <Icon name="clipboard" size={18} />
                <span>Tugas Disposisi</span>
              </button>
            )}
            <div className="sidebar-group">BERKAS & TUGAS AKTIF</div>
            <button
              title="Berkas, Foto & Disposisi"
              className={`side-link ${workMenu === '__unitwork' ? 'selected' : ''}`}
              disabled={restrictedSuperadmin}
              onClick={() => navigate({ view: 'workspace', unit: unit.id, menu: '__unitwork', sub: renSub })}
            >
              <Icon name="folder" size={18} /> Berkas, Foto & Disposisi
            </button>
            <div className="sidebar-group">LAYANAN OPERASIONAL</div>
            {sidebarModules.map((m) => (
              <button
                key={m.id}
                title={m.title}
                className={`side-link ${chosenModule?.id === m.id ? 'selected' : ''}`}
                disabled={restrictedSuperadmin}
                onClick={() => navigate({ view: 'workspace', unit: unit.id, menu: m.id })}
              >
                <Icon name={m.icon} size={18} />
                <span>{m.title}</span>
              </button>
            ))}
            <div className="sidebar-group">MANAJEMEN</div>
            {account.roles.includes('superadmin') && (
              <button
                title="User & Access Management"
                className="side-link"
                onClick={() => navigate({ view: 'users' })}
              >
                <Icon name="users" size={18} /> User & Access Management
              </button>
            )}
            <button title="Delegasi Kewenangan" className="side-link restricted-menu" disabled>
              <Icon name="clock" size={18} /> Delegasi Kewenangan
            </button>
            <button
              title="Akses & Kewenangan"
              className="side-link"
              disabled={restrictedSuperadmin}
              onClick={() => navigate({ view: 'security' })}
            >
              <Icon name="shield" size={18} /> Akses & Kewenangan
            </button>
            <button title="Roadmap Pengembangan" className="side-link" onClick={() => navigate({ view: 'roadmap' })}>
              <Icon name="list" size={18} /> Roadmap Pengembangan
            </button>
          </>
        )}
      </nav>
      <div className="sidebar-footer">
        {renSubInfo ? (
          <button
            type="button"
            title={`Kembali ke pilihan ruang kerja ${unit.title}`}
            className="back-to-portal"
            onClick={() => navigate({ view: 'workspace', unit: unit.id })}
          >
            <Icon name="back" size={16} /> Kembali ke {unit.title}
          </button>
        ) : (
          <button title="Kembali ke Portal" className="back-to-portal" onClick={() => navigate({ view: 'portal' })}>
            <Icon name="back" size={16} /> Kembali ke Portal
          </button>
        )}
      </div>
    </aside>
  )
}
