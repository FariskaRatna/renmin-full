import type { ReactNode } from 'react'
import RoleManagement from '../../admin/RoleManagement'
import MasterData from '../../admin/MasterData'
import UserManagement from '../../admin/pengguna'
import SuratMasuk from '../../urmin/surat-masuk'
import { InboxDistribusi } from '../../persuratan/InboxDistribusi'
import Persuratan, { PersetujuanSurat } from '../../persuratan/surat-internal'
import TugasDisposisi from '../../disposisi/tugas'
import SeluruhDisposisi from '../../disposisi/SeluruhDisposisi'
import ArahanUnit from '../../disposisi/ArahanUnit'
import UrminRegister from '../../urmin/register'
import { Icon } from '../Icon'
import type { Kerja } from '../tipe'

export function kontenUrmin(kerja: Kerja): ReactNode {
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
    pimpinanUnit,
  } = kerja
  if (unit.id !== 'urmin') return null
  const adminSecurity = (
    <section className="panel sdl-r5f5-admin-note">
      <h2>Kewenangan</h2>
      <p>
        Hak akses ditentukan oleh role dan izin yang diberikan. Pengelolaan akun tidak otomatis membuka seluruh data
        unit.
      </p>
      <button
        type="button"
        className="btn"
        onClick={() => navigate({ view: 'workspace', unit: 'urmin', menu: '__admin', tab: 'roles' })}
      >
        <Icon name="key" size={16} /> Lihat Role & Akses
      </button>
    </section>
  )
  if (workMenu === '__admin' && isSuperadmin)
    return activeTab === 'roles' ? (
      <RoleManagement />
    ) : activeTab === 'security' ? (
      adminSecurity
    ) : activeTab === 'master' ? (
      <MasterData />
    ) : (
      <UserManagement />
    )
  if (workMenu === 'surat-masuk' && activeTab === 'inbox')
    return <InboxDistribusi key="inbox" initialID={effectiveScreen.recordID} workspaceMode="inbox" />
  if (workMenu === 'surat-masuk' && activeTab === 'riwayat')
    return (
      <>
        <p className="sdl-r5f5-context">
          Riwayat distribusi yang telah diterima oleh akun Anda. Detail setiap surat menampilkan perjalanan
          penerimaannya.
        </p>
        <InboxDistribusi key="history" workspaceMode="history" />
      </>
    )
  if (['surat-keluar', 'agenda', 'arsip'].includes(chosenModule?.id || ''))
    return (
      <UrminRegister
        key={chosenModule?.id}
        initialID={effectiveScreen.recordID}
        initialCreate={effectiveScreen.create}
        kind={
          (
            { 'surat-keluar': 'surat_keluar', agenda: 'agenda', arsip: 'arsip' } as Record<
              string,
              'surat_keluar' | 'agenda' | 'arsip'
            >
          )[chosenModule!.id]
        }
        openFiles={(recordID) => navigate({ view: 'workspace', unit: 'urmin', menu: '__unitwork', recordID })}
        isKabagrenmin={isKabagrenmin}
      />
    )
  if (workMenu === '__persetujuan-surat')
    return (
      <PersetujuanSurat
        key={effectiveScreen.recordID ?? 'list'}
        userId={account.id}
        initialID={effectiveScreen.recordID}
      />
    )
  if (workMenu === 'surat-masuk' && activeTab === 'antar-unit')
    return <Persuratan key="urmin-antar" unit="urmin" mode="masuk" userId={account.id} />
  if (chosenModule?.id === 'surat-masuk')
    return (
      <SuratMasuk
        initialID={effectiveScreen.recordID}
        initialCreate={effectiveScreen.create}
        isKabagrenmin={isKabagrenmin}
      />
    )
  if (chosenModule?.id === 'disposisi' && activeTab === 'semua')
    return (
      <SeluruhDisposisi
        pantau={pimpinanUnit}
        onOpenLetter={(incomingID) =>
          navigate({
            view: 'workspace',
            unit: 'urmin',
            menu: 'surat-masuk',
            tab: 'daftar',
            recordID: incomingID,
          })
        }
      />
    )
  if (chosenModule?.id === 'disposisi' && activeTab === 'arahan-unit') return <ArahanUnit umumSaja />
  if (chosenModule?.id === 'disposisi')
    return (
      <TugasDisposisi
        key={activeTab || 'mine'}
        currentUserId={account.id}
        initialID={effectiveScreen.recordID}
        onOpenDirective={(id) => navigate({ view: 'arahan', recordID: id })}
        workspaceTab={(activeTab || 'mine') as 'mine' | 'review'}
        onOpenLetter={(incomingID) =>
          navigate({
            view: 'workspace',
            unit: 'urmin',
            menu: 'surat-masuk',
            tab: 'daftar',
            recordID: incomingID,
          })
        }
      />
    )
  return null
}
