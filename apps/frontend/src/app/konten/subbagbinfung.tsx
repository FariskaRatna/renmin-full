import type { ReactNode } from 'react'
import BinfungAbk from '../../subbagbinfung/BinfungAbk'
import BinfungPerkasatfung, {
  MENU_PERKAP,
  MENU_PERKASATFUNG,
  MENU_SOP,
  type MenuDokumen,
} from '../../subbagbinfung/BinfungPerkasatfung'
import BinfungPeraturan, { MENU_DOKUMEN_HUKUM, MENU_PERPOL } from '../../subbagbinfung/BinfungPeraturan'
import BinfungSpip from '../../subbagbinfung/BinfungSpip'
import BinfungPetaProses from '../../subbagbinfung/BinfungPetaProses'
import type { Kerja } from '../tipe'

const MENU_DOKUMEN_BERTAHAP: Record<string, MenuDokumen | undefined> = {
  perkap: MENU_PERKAP,
  perkasatfung: MENU_PERKASATFUNG,
  sop: MENU_SOP,
}

export function kontenSubbagbinfung(kerja: Kerja): ReactNode {
  const { unit, chosenModule, effectiveScreen, navigate } = kerja
  if (unit.id !== 'binfung') return null
  if (chosenModule?.id === 'dokumen-hukum')
    return (
      <BinfungPeraturan
        menu={MENU_DOKUMEN_HUKUM}
        key={`dh:${effectiveScreen.recordID ?? ''}`}
        initialID={effectiveScreen.recordID}
        onNavigate={(o) =>
          navigate({ view: 'workspace', unit: 'binfung', menu: 'dokumen-hukum', recordID: o?.recordID })
        }
      />
    )
  if (chosenModule?.id === 'perpol')
    return (
      <BinfungPeraturan
        menu={MENU_PERPOL}
        key={`pp:${effectiveScreen.recordID ?? ''}`}
        initialID={effectiveScreen.recordID}
        onNavigate={(o) => navigate({ view: 'workspace', unit: 'binfung', menu: 'perpol', recordID: o?.recordID })}
      />
    )
  if (MENU_DOKUMEN_BERTAHAP[chosenModule?.id ?? ''])
    return (() => {
      const m = MENU_DOKUMEN_BERTAHAP[chosenModule!.id]!
      return (
        <BinfungPerkasatfung
          menu={m}
          key={`${m.id}:${effectiveScreen.recordID ?? ''}`}
          tab={effectiveScreen.tab}
          initialID={effectiveScreen.recordID}
          onNavigate={(o) =>
            navigate({ view: 'workspace', unit: 'binfung', menu: m.id, recordID: o?.recordID, tab: o?.tab })
          }
          onBukaArsip={(sumber, id) =>
            navigate({
              view: 'workspace',
              unit: 'binfung',
              menu: sumber === 'perpol' ? 'perpol' : sumber === 'perkap' ? 'perkap' : 'dokumen-hukum',
              recordID: id,
            })
          }
        />
      )
    })()
  if (chosenModule?.id === 'peta-proses')
    return (
      <BinfungPetaProses
        key={`pp:${effectiveScreen.recordID ?? ''}`}
        initialID={effectiveScreen.recordID}
        onNavigate={(o) => navigate({ view: 'workspace', unit: 'binfung', menu: 'peta-proses', recordID: o?.recordID })}
      />
    )
  if (chosenModule?.id === 'spip')
    return (
      <BinfungSpip
        tab={effectiveScreen.tab}
        initialID={effectiveScreen.recordID}
        onNavigate={(o) =>
          navigate({ view: 'workspace', unit: 'binfung', menu: 'spip', tab: o?.tab, recordID: o?.recordID })
        }
      />
    )
  if (chosenModule?.id === 'abk')
    return (
      <BinfungAbk
        key={`abk:${effectiveScreen.tab ?? ''}`}
        tab={effectiveScreen.tab}
        initialID={effectiveScreen.recordID}
        onNavigate={(o) =>
          navigate({ view: 'workspace', unit: 'binfung', menu: 'abk', tab: o?.tab, recordID: o?.recordID })
        }
      />
    )
  return null
}
