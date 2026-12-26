import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, UUID_RE } from '../SumdaBersama'
import SumdaKendaraanImpor from '../SumdaKendaraanImpor'
import type { TabKendaraan, Caps, Opsi } from './tipe'
import { api, PESAN_404 } from './api'
import { DaftarKendaraan } from './DaftarKendaraan'
import { JadwalKendaraan } from './JadwalKendaraan'
import { RekapKendaraan } from './RekapKendaraan'
import { DetailKendaraan } from './DetailKendaraan'
import '../../subbagren/Progar.css'
import '../SumdaPersonel.css'
import '../SumdaKarier.css'
import '../SumdaLayanan.css'
import '../SumdaKinerjaAset.css'
import '../SumdaArsipLaporan.css'

export default function SumdaKendaraan({
  tab,
  onTab,
  initialID,
  userId,
}: {
  tab?: string
  onTab: (t: TabKendaraan) => void
  initialID?: string
  userId: string
}) {
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  const [caps, setCaps] = useState<Caps | null>(null)
  useEffect(() => {
    api<Caps>('/kendaraan/capabilities')
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
      })
  }, [lost])
  const [opsi, setOpsi] = useState<Opsi>({ jenis: [], jenisLama: [], subsatker: [] })
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    if (caps?.canRead)
      api<Opsi>('/kendaraan/opsi')
        .then(setOpsi)
        .catch(() => undefined)
  }, [caps, refresh])
  const [openId, setOpenId] = useState<string | null>(initialID && UUID_RE.test(initialID) ? initialID : null)
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>{PESAN_404}</strong>
          <p>
            Layanan ini sedang dialihkan. Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.
          </p>
        </div>
      </section>
    )
  if (caps && !caps.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Kendaraan Dinas tidak ditampilkan.</strong>
          <p>Akun ini tidak memegang hak baca Kendaraan Dinas.</p>
        </div>
      </section>
    )
  const tabs: [TabKendaraan, string][] = [
    ['daftar', 'Daftar kendaraan'],
    ['jadwal', 'Jadwal pajak, STNK & servis'],
    ['rekap', 'Rekap'],
    ...(caps?.canManage ? [['impor', 'Impor Excel'] as [TabKendaraan, string]] : []),
  ]
  const aktif: TabKendaraan =
    tab === 'jadwal' || tab === 'rekap' || (tab === 'impor' && caps?.canManage) ? (tab as TabKendaraan) : 'daftar'
  const changed = () => setRefresh((n) => n + 1)
  return (
    <section className="sdl-sumda">
      <nav className="sdl-sumda__tabs" aria-label="Bagian Kendaraan Dinas">
        {tabs.map(([id, label]) => (
          <button
            type="button"
            key={id}
            className={aktif === id ? 'is-on' : ''}
            aria-pressed={aktif === id}
            onClick={() => onTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>
      {aktif === 'daftar' ? (
        <DaftarKendaraan
          caps={caps}
          opsi={opsi}
          onLost={lost}
          onOpen={setOpenId}
          refresh={refresh}
          onChanged={changed}
        />
      ) : aktif === 'jadwal' ? (
        <JadwalKendaraan onLost={lost} onOpen={setOpenId} refresh={refresh} />
      ) : aktif === 'rekap' ? (
        <RekapKendaraan onLost={lost} refresh={refresh} />
      ) : (
        <SumdaKendaraanImpor
          onLost={lost}
          onSelesai={() => {
            changed()
            onTab('daftar')
          }}
        />
      )}
      {openId && (
        <DetailKendaraan
          id={openId}
          caps={caps}
          opsi={opsi}
          userId={userId}
          onClose={() => setOpenId(null)}
          onChanged={changed}
          onLost={lost}
        />
      )}
    </section>
  )
}
