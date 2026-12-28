import type { ReactNode } from 'react'
import { InboxSaya } from '../../persuratan/InboxSaya'
import Persuratan from '../../persuratan/surat-internal'
import TugasDisposisi from '../../disposisi/tugas'
import ArahanUnit from '../../disposisi/ArahanUnit'
import UnitWork from '../../lintas-unit/berkas-kerja'
import SumdaRegister from '../../subbagsumda/SumdaRegister'
import SumdaPersonel from '../../subbagsumda/personel'
import { SumdaLogistik } from '../../subbagsumda/SumdaLogistik'
import SumdaPengadaan from '../../subbagsumda/pengadaan'
import SmartUnitDashboard from '../../lintas-unit/SmartUnitDashboard'
import UrminCommandDashboard from '../../urmin/UrminCommandDashboard'
import { Icon } from '../Icon'
import type { Kerja } from '../tipe'
import { EmptyState, Label } from '../KomponenKecil'
import { kontenUrmin } from './urmin'
import { kontenSubbagren } from './subbagren'
import { kontenSubbagsumda } from './subbagsumda'
import { kontenSubbagbinfung } from './subbagbinfung'

export function kontenKerja(kerja: Kerja): ReactNode {
  const {
    account,
    unit,
    chosenModule,
    workMenu,
    activeTab,
    effectiveScreen,
    navigate,
    isSuperadmin,
    isKabagrenmin,
    demoAdminEnabled,
    renSub,
    sumdaRuang,
    suratUnit,
  } = kerja
  if (workMenu === '__unitwork')
    return (
      <UnitWork
        key={unit.id}
        unit={
          { urmin: 'urmin', ren: 'subbagren', sumda: 'subbagsumda', binfung: 'subbagbinfung' }[unit.id] as
            'urmin' | 'subbagren' | 'subbagsumda' | 'subbagbinfung'
        }
        userID={account.id}
        initialRecordID={effectiveScreen.recordID}
        demoAdmin={isSuperadmin && demoAdminEnabled}
      />
    )
  const layarUnit =
    kontenUrmin(kerja) ?? kontenSubbagren(kerja) ?? kontenSubbagsumda(kerja) ?? kontenSubbagbinfung(kerja)
  if (layarUnit) return layarUnit
  if (workMenu === '__distribution-inbox')
    return (
      <InboxSaya
        me={{ id: account.id, isKabagrenmin }}
        initialID={effectiveScreen.recordID}
        onOpen={(t) =>
          t.view === 'surat-keluar'
            ? navigate({ view: 'workspace', unit: 'urmin', menu: 'surat-keluar', recordID: t.recordID })
            : t.view === 'persetujuan-surat'
              ? navigate({
                  view: 'workspace',
                  unit: 'urmin',
                  menu: '__persetujuan-surat',
                  recordID: t.recordID,
                })
              : navigate({ view: t.view, recordID: t.recordID })
        }
      />
    )
  if ((workMenu === '__surat-masuk' || workMenu === '__surat-keluar') && suratUnit)
    return (
      <Persuratan
        key={`${suratUnit}:${workMenu}`}
        unit={suratUnit}
        mode={workMenu === '__surat-masuk' ? 'masuk' : 'keluar'}
        userId={account.id}
        initialID={effectiveScreen.recordID}
        onOpenDisposisi={() => navigate({ view: 'tasks' })}
      />
    )
  if (workMenu === '__tasks' && activeTab === 'arahan-unit') return <ArahanUnit key={unit.id} />
  if (workMenu === '__tasks')
    return (
      <TugasDisposisi
        currentUserId={account.id}
        initialID={effectiveScreen.recordID}
        onOpenDirective={(id) => navigate({ view: 'arahan', recordID: id })}
      />
    )
  if (chosenModule)
    return (
      <>
        <div className="panel table-panel">
          <div className="table-toolbar">
            <label className="search-box">
              <Icon name="search" size={17} />
              <input disabled placeholder="Cari data (tersedia setelah API aktif)" aria-label="Cari data" />
            </label>
            <Label>0 data tersambung</Label>
            <button className="btn primary" disabled title="Fitur tambah data memerlukan backend dan autentikasi">
              <Icon name="plus" size={15} /> Tambah Data
            </button>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  {chosenModule.columns.map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
            </table>
          </div>
          <EmptyState
            title="Belum ada data operasional"
            description={`${chosenModule.title} sedang dipersiapkan. Pencarian, tambah/edit dan ekspor baru akan aktif setelah API, permission, dan modul ini selesai.`}
            icon={chosenModule.icon}
          />
        </div>
        <div className="info-strip">
          <Icon name="info" size={18} />{' '}
        </div>
      </>
    )
  if (unit.id === 'urmin')
    return (
      <UrminCommandDashboard
        accountID={account.id}
        onOpen={(menu, recordID, create) => navigate({ view: 'workspace', unit: 'urmin', menu, recordID, create })}
        onInbox={(distributionID) =>
          navigate({
            view: 'workspace',
            unit: 'urmin',
            menu: 'disposisi',
            tab: 'mine',
            recordID: distributionID,
          })
        }
        onTask={(taskID) =>
          navigate({ view: 'workspace', unit: 'urmin', menu: 'disposisi', tab: 'mine', recordID: taskID })
        }
      />
    )
  if (unit.id === 'sumda' && sumdaRuang === 'logistik')
    return (
      <SumdaLogistik
        onNavigate={(menu, o) =>
          navigate({
            view: 'workspace',
            unit: 'sumda',
            menu,
            tab: o?.tab,
            recordID: o?.recordID,
            sub: 'logistik',
          })
        }
      />
    )
  if (unit.id === 'sumda' && sumdaRuang === 'pengadaan')
    return (
      <SumdaPengadaan
        view="dashboard"
        onNavigate={(view, o) =>
          navigate({
            view: 'workspace',
            unit: 'sumda',
            menu: view === 'dashboard' ? undefined : view,
            recordID: o?.recordID,
            tab: o?.tab,
            sub: 'pengadaan',
          })
        }
      />
    )
  if (unit.id === 'sumda')
    return (
      <SumdaPersonel
        mode="dashboard"
        onNavigate={(menu, o) =>
          navigate({ view: 'workspace', unit: 'sumda', menu, recordID: o?.recordID, tab: o?.tab, sub: 'sdm' })
        }
        legacy={
          <SumdaRegister
            kind="personel"
            openFiles={(recordID) => navigate({ view: 'workspace', unit: 'sumda', menu: '__unitwork', recordID })}
          />
        }
      />
    )
  return (
    <SmartUnitDashboard
      unit={unit.id}
      title={unit.name}
      accent={unit.accent}
      onOpen={(menu) => navigate({ view: 'workspace', unit: unit.id, menu, sub: renSub })}
    />
  )
}
