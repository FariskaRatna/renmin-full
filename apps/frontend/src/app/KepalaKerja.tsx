import { Icon } from './Icon'
import { tabUrmin, urminTabs } from './menu'
import type { Kerja } from './tipe'

export default function KepalaKerja({ kerja }: { kerja: Kerja }) {
  const {
    unit,
    chosenModule,
    workMenu,
    activeTab,
    navigate,
    isSuperadmin,
    isKabagrenmin,
    pimpinanUnit,
    renSubInfo,
    sumdaRuang,
    sumdaPersuratan,
    suratUnit,
    suratBadge,
  } = kerja
  const workTitle = sumdaPersuratan
    ? 'Persuratan & Arsip'
    : unit?.id === 'urmin' && workMenu === 'surat-masuk' && isKabagrenmin
      ? 'Disposisi'
      : unit?.id === 'urmin' && workMenu === '__unitwork'
        ? 'Berkas Kerja'
        : unit?.id === 'urmin' && workMenu === 'disposisi'
          ? 'Disposisi'
          : unit?.id === 'urmin' && workMenu === 'arsip'
            ? 'Arsip'
            : unit?.id === 'urmin' && workMenu === '__admin'
              ? 'Pengguna & Hak Akses'
              : workMenu === '__unitwork'
                ? 'Berkas, Foto & Disposisi'
                : workMenu === '__surat-masuk'
                  ? 'Surat Masuk'
                  : workMenu === '__persetujuan-surat'
                    ? 'Surat Antar-Unit'
                    : workMenu === '__surat-keluar'
                      ? 'Surat Keluar'
                      : workMenu === '__tasks' && suratUnit
                        ? 'Disposisi'
                        : workMenu === '__distribution-inbox'
                          ? 'Inbox'
                          : workMenu === '__tasks'
                            ? 'Tugas Disposisi'
                            : (chosenModule?.title ?? renSubInfo?.name ?? unit?.name ?? '')
  const workSubtitle =
    unit?.id === 'urmin' && workMenu === 'surat-masuk' && isKabagrenmin
      ? 'Surat masuk yang diajukan kepada Anda untuk didisposisikan.'
      : workMenu === '__unitwork'
        ? 'Kelola berkas, lampiran, dan tugas internal.'
        : workMenu === '__surat-masuk'
          ? 'Surat dari Urmin dan subbag lain yang ditujukan ke unit ini.'
          : workMenu === '__persetujuan-surat'
            ? 'Surat keluar subbag yang menunggu tanda tangan dan persetujuan Anda.'
            : workMenu === '__surat-keluar'
              ? 'Surat ke unit internal atau instansi luar, disetujui Kabagrenmin sebelum dikirim.'
              : workMenu === '__tasks' && suratUnit
                ? 'Disposisi Kabagrenmin dan tindak lanjutnya.'
                : workMenu === 'disposisi' && unit?.id === 'urmin'
                  ? 'Tugas, tindak lanjut, dan review disposisi.'
                  : workMenu === '__admin'
                    ? 'Kelola akun dan kewenangan sesuai hak akses.'
                    : workMenu === '__distribution-inbox'
                      ? 'Semua yang menunggu tindakan Anda: disposisi, surat keluar, tugas, dan surat yang diteruskan.'
                      : workMenu === '__tasks'
                        ? 'Pantau tugas dan tindak lanjut.'
                        : (chosenModule?.description ?? renSubInfo?.description ?? unit?.subtitle ?? '')
  return (
    <>
      <div className="breadcrumb">
        <button onClick={() => navigate({ view: 'portal' })}>Portal</button>
        <Icon name="chevron" size={13} />
        <button onClick={() => navigate({ view: 'workspace', unit: unit.id })}>{unit.title}</button>
        {renSubInfo && (
          <>
            <Icon name="chevron" size={13} />
            {chosenModule || workMenu ? (
              <button onClick={() => navigate({ view: 'workspace', unit: unit.id, sub: renSubInfo.id })}>
                {renSubInfo.title}
              </button>
            ) : (
              <strong>{renSubInfo.title}</strong>
            )}
          </>
        )}
        {(chosenModule || workMenu) && (
          <>
            <Icon name="chevron" size={13} />
            <strong>{workTitle}</strong>
          </>
        )}
      </div>
      <div className="section-heading sdl-consistent-heading">
        <div>
          {!(unit.id === 'sumda' && chosenModule?.id === 'paket') && (
            <span className="eyebrow">
              {unit.title}
              {renSubInfo ? ` · ${renSubInfo.title}` : ''}
            </span>
          )}
          <h1>{workTitle}</h1>
          {!(unit.id === 'sumda' && chosenModule?.id === 'paket') && <p>{workSubtitle}</p>}
        </div>
      </div>
      {sumdaPersuratan && (
        <nav className="sdl-r5f5-tabs" aria-label="Bagian Persuratan & Arsip">
          {(
            [
              ['arsip', 'Arsip Dokumen'],
              ['__surat-masuk', 'Surat Masuk'],
              ['__surat-keluar', 'Surat Keluar'],
            ] as const
          ).map(([id, label]) => (
            <button
              type="button"
              key={id}
              className={`sdl-r5f5-tab ${workMenu === id ? 'is-active' : ''}`}
              aria-current={workMenu === id ? 'page' : undefined}
              onClick={() => navigate({ view: 'workspace', unit: 'sumda', menu: id, sub: sumdaRuang })}
            >
              {label}
              {id === '__surat-masuk' && suratBadge > 0 ? ` (${suratBadge})` : ''}
            </button>
          ))}
        </nav>
      )}
      {suratUnit && workMenu === '__tasks' && pimpinanUnit && (
        <nav className="sdl-r5f5-tabs" aria-label="Bagian Disposisi">
          {(
            [
              [undefined, 'Disposisi Saya'],
              ['arahan-unit', 'Arahan Unit'],
            ] as const
          ).map(([tab, label]) => (
            <button
              type="button"
              key={label}
              className={`sdl-r5f5-tab ${activeTab === tab ? 'is-active' : ''}`}
              aria-current={activeTab === tab ? 'page' : undefined}
              onClick={() => navigate({ view: 'tasks', unit: unit.id, tab })}
            >
              {label}
            </button>
          ))}
        </nav>
      )}
      {unit.id === 'urmin' && workMenu && urminTabs[workMenu] && (workMenu !== '__admin' || isSuperadmin) && (
        <nav className="sdl-r5f5-tabs" aria-label={`Bagian ${workTitle}`}>
          {tabUrmin(workMenu, pimpinanUnit).map((tab) => (
            <button
              type="button"
              key={tab.id}
              className={`sdl-r5f5-tab ${activeTab === tab.id ? 'is-active' : ''}`}
              aria-current={activeTab === tab.id ? 'page' : undefined}
              onClick={() => navigate({ view: 'workspace', unit: 'urmin', menu: workMenu, tab: tab.id })}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      )}
    </>
  )
}
