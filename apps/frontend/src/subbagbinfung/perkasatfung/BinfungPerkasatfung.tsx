import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, UUID_RE } from '../../subbagsumda/SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import { MENU_PERKASATFUNG, MenuCtx } from './menu'
import type { MenuDokumen, NavPerkasatfung, BukaArsip, Caps } from './tipe'
import { DetailPerkasatfung } from './DetailPerkasatfung'
import { DaftarPerkasatfung } from './DaftarPerkasatfung'
import '../../subbagren/Progar.css'
import '../../subbagsumda/SumdaPersonel.css'
import '../../subbagsumda/SumdaKarier.css'
import '../../subbagsumda/SumdaPengadaan.css'
import '../BinfungPerkasatfung.css'

export default function BinfungPerkasatfung({
  menu = MENU_PERKASATFUNG,
  tab,
  initialID,
  onNavigate,
  onBukaArsip,
}: {
  menu?: MenuDokumen
  tab?: string
  initialID?: string
  onNavigate: NavPerkasatfung
  onBukaArsip?: BukaArsip
}) {
  const m = menu
  const [caps, setCaps] = useState<Caps | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    m.api<Caps>(`${m.path}/capabilities`)
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
        else showToast((e as Error).message, 'error')
      })
  }, [m, lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Modul {m.label} tidak tersedia di server saat ini.</strong>
          <p>Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.</p>
        </div>
      </section>
    )
  if (caps && !caps.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Akun ini tidak memegang hak baca {m.label}.</strong>
          <p>Menu Subbagbinfung lain tetap bisa dibuka dari menu samping.</p>
        </div>
      </section>
    )
  if (!caps)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat…
      </p>
    )
  const id = initialID && UUID_RE.test(initialID) ? initialID : undefined
  return (
    <MenuCtx.Provider value={m}>
      {id ? (
        <DetailPerkasatfung
          key={id}
          id={id}
          caps={caps}
          tab={tab}
          onNavigate={onNavigate}
          onBukaArsip={onBukaArsip}
          onLost={lost}
        />
      ) : (
        <DaftarPerkasatfung caps={caps} onNavigate={onNavigate} onLost={lost} />
      )}
    </MenuCtx.Provider>
  )
}
