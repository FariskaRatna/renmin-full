import type { ReactNode } from 'react'
import SumdaRegister from '../../subbagsumda/SumdaRegister'
import SumdaPersonel from '../../subbagsumda/SumdaPersonel'
import SumdaKarier from '../../subbagsumda/SumdaKarier'
import SumdaUkp from '../../subbagsumda/SumdaUkp'
import SumdaKgb from '../../subbagsumda/SumdaKgb'
import SumdaSatyalancana from '../../subbagsumda/SumdaSatyalancana'
import SumdaAbsen from '../../subbagsumda/SumdaAbsen'
import SumdaAnimo from '../../subbagsumda/SumdaAnimo'
import SumdaDiklat from '../../subbagsumda/SumdaDiklat'
import SumdaCuti from '../../subbagsumda/SumdaCuti'
import SumdaKesejahteraan from '../../subbagsumda/SumdaKesejahteraan'
import SumdaKinerja from '../../subbagsumda/SumdaKinerja'
import SumdaAset from '../../subbagsumda/SumdaAset'
import SumdaKendaraan from '../../subbagsumda/SumdaKendaraan'
import SumdaArsip from '../../subbagsumda/SumdaArsip'
import SumdaLaporan from '../../subbagsumda/SumdaLaporan'
import SumdaPengadaan, { type ViewPengadaan } from '../../subbagsumda/SumdaPengadaan'
import SumdaBelanjaRutin from '../../subbagsumda/SumdaBelanjaRutin'
import type { Kerja } from '../tipe'

export function kontenSubbagsumda(kerja: Kerja): ReactNode {
  const { account, unit, chosenModule, effectiveScreen, navigate, sumdaRuang } = kerja
  if (unit.id !== 'sumda') return null
  if (chosenModule?.id === 'karier')
    return (
      <SumdaKarier
        key={`karier:${effectiveScreen.recordID ?? ''}`}
        initialID={effectiveScreen.recordID}
        userId={account.id}
      />
    )
  if (chosenModule?.id === 'personel' || chosenModule?.id === 'pensiun')
    return (
      <SumdaPersonel
        key={`${chosenModule.id}:${effectiveScreen.tab ?? ''}:${effectiveScreen.recordID ?? ''}`}
        mode={chosenModule.id === 'pensiun' ? 'pensiun' : 'master'}
        tab={effectiveScreen.tab}
        initialID={effectiveScreen.recordID}
        onNavigate={(menu, o) =>
          navigate({ view: 'workspace', unit: 'sumda', menu, recordID: o?.recordID, tab: o?.tab })
        }
        legacy={
          <SumdaRegister
            kind="personel"
            openFiles={(recordID) => navigate({ view: 'workspace', unit: 'sumda', menu: '__unitwork', recordID })}
          />
        }
      />
    )
  if (chosenModule?.id === 'absen')
    return (
      <SumdaAbsen
        key="absen"
        tab={effectiveScreen.tab}
        onTab={(t) => navigate({ view: 'workspace', unit: 'sumda', menu: 'absen', tab: t, sub: 'sdm' })}
      />
    )
  if (chosenModule?.id === 'kgb')
    return (
      <SumdaKgb
        key="kgb"
        tab={effectiveScreen.tab}
        onTab={(t) => navigate({ view: 'workspace', unit: 'sumda', menu: 'kgb', tab: t, sub: 'sdm' })}
      />
    )
  if (chosenModule?.id === 'satyalancana')
    return (
      <SumdaSatyalancana
        key="satyalancana"
        tab={effectiveScreen.tab}
        onTab={(t) => navigate({ view: 'workspace', unit: 'sumda', menu: 'satyalancana', tab: t, sub: 'sdm' })}
      />
    )
  if (chosenModule?.id === 'animo')
    return (
      <SumdaAnimo
        key="animo"
        tab={effectiveScreen.tab}
        onTab={(t) => navigate({ view: 'workspace', unit: 'sumda', menu: 'animo', tab: t, sub: 'sdm' })}
      />
    )
  if (chosenModule?.id === 'ukp')
    return (
      <SumdaUkp
        key="ukp"
        tab={effectiveScreen.tab}
        onTab={(t) => navigate({ view: 'workspace', unit: 'sumda', menu: 'ukp', tab: t, sub: 'sdm' })}
      />
    )
  if (chosenModule?.id === 'diklat')
    return (
      <SumdaDiklat
        key={`diklat:${effectiveScreen.tab ?? ''}:${effectiveScreen.recordID ?? ''}`}
        tab={effectiveScreen.tab}
        onTab={(t) => navigate({ view: 'workspace', unit: 'sumda', menu: 'diklat', tab: t })}
        initialID={effectiveScreen.recordID}
        userId={account.id}
        legacy={
          <SumdaRegister
            kind="pendidikan"
            openFiles={(recordID) => navigate({ view: 'workspace', unit: 'sumda', menu: '__unitwork', recordID })}
          />
        }
      />
    )
  if (chosenModule?.id === 'cuti')
    return (
      <SumdaCuti
        key={`cuti:${effectiveScreen.recordID ?? ''}`}
        tab={effectiveScreen.tab}
        onTab={(t) => navigate({ view: 'workspace', unit: 'sumda', menu: 'cuti', tab: t })}
        initialID={effectiveScreen.recordID}
        userId={account.id}
      />
    )
  if (chosenModule?.id === 'kesejahteraan')
    return (
      <SumdaKesejahteraan
        key={`kesejahteraan:${effectiveScreen.recordID ?? ''}`}
        initialID={effectiveScreen.recordID}
        userId={account.id}
      />
    )
  if (chosenModule?.id === 'kinerja')
    return (
      <SumdaKinerja
        key={`kinerja:${effectiveScreen.recordID ?? ''}`}
        initialID={effectiveScreen.recordID}
        userId={account.id}
      />
    )
  if (chosenModule?.id === 'inventaris')
    return (
      <SumdaAset
        key={`aset:${effectiveScreen.tab ?? ''}:${effectiveScreen.recordID ?? ''}`}
        tab={effectiveScreen.tab}
        onTab={(t) => navigate({ view: 'workspace', unit: 'sumda', menu: 'inventaris', tab: t })}
        initialID={effectiveScreen.recordID}
        userId={account.id}
        onOpenFiles={() => navigate({ view: 'workspace', unit: 'sumda', menu: '__unitwork' })}
        onOpenKendaraan={() => navigate({ view: 'workspace', unit: 'sumda', menu: 'kendaraan', sub: 'logistik' })}
        legacy={
          <SumdaRegister
            kind="inventaris"
            openFiles={(recordID) => navigate({ view: 'workspace', unit: 'sumda', menu: '__unitwork', recordID })}
          />
        }
      />
    )
  if (chosenModule?.id === 'kendaraan')
    return (
      <SumdaKendaraan
        key={`kendaraan:${effectiveScreen.tab ?? ''}:${effectiveScreen.recordID ?? ''}`}
        tab={effectiveScreen.tab}
        onTab={(t) => navigate({ view: 'workspace', unit: 'sumda', menu: 'kendaraan', tab: t, sub: 'logistik' })}
        initialID={effectiveScreen.recordID}
        userId={account.id}
      />
    )
  if (chosenModule?.id === 'arsip')
    return (
      <SumdaArsip
        key={`arsip:${effectiveScreen.recordID ?? ''}`}
        initialID={effectiveScreen.recordID}
        userId={account.id}
        onOpenSurat={(arah, id) =>
          navigate({
            view: 'workspace',
            unit: 'sumda',
            menu: arah === 'masuk' ? '__surat-masuk' : '__surat-keluar',
            recordID: id,
          })
        }
      />
    )
  if (chosenModule?.id === 'rutin') return <SumdaBelanjaRutin key="rutin" />
  if (['paket', 'rekap'].includes(chosenModule?.id || ''))
    return (
      <SumdaPengadaan
        key={`ada:${chosenModule!.id}:${effectiveScreen.recordID ?? ''}`}
        view={chosenModule!.id as ViewPengadaan}
        tab={effectiveScreen.tab}
        initialID={effectiveScreen.recordID}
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
  if (chosenModule?.id === 'laporan')
    return <SumdaLaporan key={`laporan:${sumdaRuang}`} ruang={sumdaRuang === 'logistik' ? 'logistik' : 'sdm'} />
  return null
}
