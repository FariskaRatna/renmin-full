import type { ReactNode } from 'react'
import Realisasi from '../../subbagren/Realisasi'
import Dokumen from '../../subbagren/Dokumen'
import Myinterest from '../../subbagren/Myinterest'
import type { Kerja } from '../tipe'

export function kontenSubbagren(kerja: Kerja): ReactNode {
  const { account, unit, chosenModule, navigate, renSub } = kerja
  if (unit.id !== 'ren') return null
  if (chosenModule?.id === 'realisasi')
    return (
      <Realisasi
        userId={account.id}
        onOpenDokumen={() => navigate({ view: 'workspace', unit: 'ren', menu: 'perencanaan', sub: 'progar' })}
      />
    )
  if (chosenModule?.id === 'myinterest')
    return (
      <Myinterest onOpenLaporan={() => navigate({ view: 'workspace', unit: 'ren', menu: 'laporan', sub: 'pagu' })} />
    )
  if (chosenModule?.id === 'laporan' || chosenModule?.id === 'revisi-anggaran')
    return (
      <Dokumen
        key={chosenModule.id}
        onOpenSumber={(s) =>
          s.jenis === 'disposisi'
            ? navigate({ view: 'arahan', recordID: s.id })
            : navigate({ view: 'workspace', unit: 'ren', menu: '__surat-masuk', sub: renSub, recordID: s.id })
        }
        mode={chosenModule.id === 'laporan' ? 'laporan' : 'revisi'}
        userId={account.id}
      />
    )
  if (chosenModule?.id === 'perencanaan' || chosenModule?.id === 'dokumen-final')
    return (
      <Dokumen
        key={chosenModule.id}
        onOpenSumber={(s) =>
          s.jenis === 'disposisi'
            ? navigate({ view: 'arahan', recordID: s.id })
            : navigate({ view: 'workspace', unit: 'ren', menu: '__surat-masuk', sub: renSub, recordID: s.id })
        }
        mode={chosenModule.id === 'perencanaan' ? 'rancang' : 'final'}
        userId={account.id}
        onOpenRancang={() => navigate({ view: 'workspace', unit: 'ren', menu: 'perencanaan', sub: 'progar' })}
        onOpenFinal={() => navigate({ view: 'workspace', unit: 'ren', menu: 'dokumen-final', sub: 'progar' })}
      />
    )
  return null
}
