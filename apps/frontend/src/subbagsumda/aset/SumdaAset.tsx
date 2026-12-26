import { type ReactNode, useState, useCallback, useEffect } from 'react'
import { TidakTersedia, UUID_RE } from '../SumdaBersama'
import type { Caps } from './tipe'
import { api } from './api'
import { DaftarAset } from './DaftarAset'
import { JadwalAset } from './JadwalAset'
import { DetailAset } from './DetailAset'
import '../../subbagren/Progar.css'
import '../SumdaPersonel.css'
import '../SumdaKarier.css'
import '../SumdaLayanan.css'
import '../SumdaKinerjaAset.css'

export default function SumdaAset({
  tab,
  onTab,
  initialID,
  userId,
  legacy,
  onOpenFiles,
  onOpenKendaraan,
}: {
  tab?: string
  onTab: (t: 'daftar' | 'jadwal') => void
  initialID?: string
  userId: string
  legacy?: ReactNode
  onOpenFiles?: () => void
  onOpenKendaraan?: () => void
}) {
  const [unavailable, setUnavailable] = useState(false)
  const [showLegacy, setShowLegacy] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  const [caps, setCaps] = useState<Caps | null>(null)
  useEffect(() => {
    api<Caps>('/aset/capabilities')
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
      })
  }, [lost])
  const [openId, setOpenId] = useState<string | null>(initialID && UUID_RE.test(initialID) ? initialID : null)
  const [refresh, setRefresh] = useState(0)
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Inventaris &amp; BMN tidak tersedia di server saat ini.</strong>
          <p>
            Layanan ini sedang dialihkan. Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.
          </p>
          {legacy && (
            <button type="button" className="btn" onClick={() => setShowLegacy((v) => !v)}>
              {showLegacy ? 'Sembunyikan' : 'Buka'} registry inventaris lama (darurat)
            </button>
          )}
        </div>
        {showLegacy && legacy}
      </section>
    )
  const aktif = tab === 'jadwal' ? 'jadwal' : 'daftar'
  return (
    <section className="sdl-sumda">
      <nav className="sdl-sumda__tabs" aria-label="Bagian Inventaris & BMN">
        <button
          type="button"
          className={aktif === 'daftar' ? 'is-on' : ''}
          aria-pressed={aktif === 'daftar'}
          onClick={() => onTab('daftar')}
        >
          Daftar aset
        </button>
        <button
          type="button"
          className={aktif === 'jadwal' ? 'is-on' : ''}
          aria-pressed={aktif === 'jadwal'}
          onClick={() => onTab('jadwal')}
        >
          Jadwal pemeliharaan
        </button>
      </nav>
      {aktif === 'daftar' && (
        <p className="sdl-sumda__rule">
          Kendaraan dinas (R2/R4) dicatat di menu{' '}
          {onOpenKendaraan ? (
            <button type="button" className="sdl-sumda__link" onClick={onOpenKendaraan}>
              Kendaraan
            </button>
          ) : (
            <strong>Kendaraan</strong>
          )}
          , lengkap dengan pemegang, pajak/STNK, dan servis. Aset lama berkategori Kendaraan di sini tidak dipindahkan
          otomatis.
        </p>
      )}
      {aktif === 'daftar' ? (
        <DaftarAset caps={caps} onLost={lost} onOpen={setOpenId} refresh={refresh} />
      ) : (
        <JadwalAset onLost={lost} onOpen={setOpenId} refresh={refresh} />
      )}
      {openId && (
        <DetailAset
          id={openId}
          caps={caps}
          userId={userId}
          onClose={() => setOpenId(null)}
          onChanged={() => setRefresh((n) => n + 1)}
          onLost={lost}
          onOpenFiles={onOpenFiles}
        />
      )}
    </section>
  )
}
