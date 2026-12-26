import type { Menu, NavPeraturan } from './tipe'
import { MenuCtx } from './menu'
import { HalamanPeraturan } from './HalamanPeraturan'
import '../../subbagren/Progar.css'
import '../../subbagsumda/SumdaPersonel.css'
import '../../subbagsumda/SumdaKarier.css'
import '../../subbagsumda/SumdaPengadaan.css'
import '../BinfungPerkasatfung.css'

export default function BinfungPeraturan({
  menu: m,
  initialID,
  onNavigate,
}: {
  menu: Menu
  initialID?: string
  onNavigate: NavPeraturan
}) {
  return (
    <MenuCtx.Provider value={m}>
      <HalamanPeraturan initialID={initialID} onNavigate={onNavigate} />
    </MenuCtx.Provider>
  )
}
