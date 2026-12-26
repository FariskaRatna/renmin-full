import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, UUID_RE } from '../../subbagsumda/SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { NavSpip, Caps } from './tipe'
import { api, TIDAK_TERSEDIA } from './api'
import { TabMaster } from './TabMaster'
import { TabDataDukung } from './TabDataDukung'
import '../../subbagren/Progar.css'
import '../../subbagsumda/SumdaPersonel.css'
import '../../subbagsumda/SumdaKarier.css'
import '../../subbagsumda/SumdaPengadaan.css'
import '../BinfungPerkasatfung.css'
import '../BinfungSpip.css'

export default function BinfungSpip({
  tab,
  initialID,
  onNavigate,
}: {
  tab?: string
  initialID?: string
  onNavigate: NavSpip
}) {
  const [caps, setCaps] = useState<Caps | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    api<Caps>('/capabilities')
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
        else showToast((e as Error).message, 'error')
      })
  }, [lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>{TIDAK_TERSEDIA}</strong>
          <p>Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.</p>
        </div>
      </section>
    )
  if (!caps)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat…
      </p>
    )
  if (!caps.canRead && !caps.canMaster)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Akun ini tidak memegang hak baca SPIP.</strong>
          <p>Menu Subbagbinfung lain tetap bisa dibuka dari menu samping.</p>
        </div>
      </section>
    )
  const master = caps.canMaster && (tab === 'master' || !caps.canRead)
  const tahun =
    tab && /^\d{4}$/.test(tab) && Number(tab) >= caps.tahunMin && Number(tab) <= caps.tahunMax
      ? Number(tab)
      : caps.tahunBerjalan
  const orgId = initialID && UUID_RE.test(initialID) ? initialID.toLowerCase() : undefined
  return (
    <section className="sdl-sumda sdl-spip">
      {caps.canMaster && caps.canRead && (
        <div className="sdl-spip__tabs" role="tablist" aria-label="Bagian SPIP">
          <button
            type="button"
            role="tab"
            aria-selected={!master}
            className={!master ? 'is-aktif' : undefined}
            onClick={() => onNavigate({ tab: String(tahun), recordID: orgId })}
          >
            Data dukung
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={master}
            className={master ? 'is-aktif' : undefined}
            onClick={() => onNavigate({ tab: 'master' })}
          >
            Daftar uraian &amp; organisasi
          </button>
        </div>
      )}
      {master ? (
        <TabMaster caps={caps} onLost={lost} />
      ) : (
        <TabDataDukung caps={caps} tahun={tahun} orgId={orgId} onNavigate={onNavigate} onLost={lost} />
      )}
    </section>
  )
}
