import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia } from '../SumdaBersama'
import SumdaAbsenKeluarMasuk from '../SumdaAbsenKeluarMasuk'
import SumdaAbsenLuarStruktur from '../SumdaAbsenLuarStruktur'
import SumdaAbsenRekap from '../absen-rekap'
import SumdaAbsenTutupBuku from '../SumdaAbsenTutupBuku'
import SumdaAbsenImpor from '../SumdaAbsenImpor'
import type { TabAbsen, Hak } from './tipe'
import { api } from './api'
import { FormasiView } from './FormasiView'
import { NominatifView } from './NominatifView'
import '../../subbagren/Progar.css'
import '../SumdaPersonel.css'
import '../SumdaAnimoUkp.css'
import '../SumdaKgb.css'
import '../SumdaAbsen.css'

export default function SumdaAbsen({ tab, onTab }: { tab?: string; onTab: (t: TabAbsen) => void }) {
  const [unavailable, setUnavailable] = useState(false)
  const [hak, setHak] = useState<Hak | null>(null)
  const lost = useCallback(() => setUnavailable(true), [])
  const [periodeRekap, setPeriodeRekap] = useState('')
  useEffect(() => {
    api<Hak>('/absen/capabilities')
      .then(setHak)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
      })
  }, [lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Absen tidak tersedia di server saat ini.</strong>
          <p>Layanan ini sedang dialihkan. Data Master Personel tidak terpengaruh; coba lagi beberapa saat lagi.</p>
        </div>
      </section>
    )
  if (hak && !hak.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="status">
          <strong>Akun ini belum memiliki akses Absen.</strong>
          <p>Hubungi administrator untuk hak baca Absen Subbagsumda.</p>
        </div>
      </section>
    )
  const kelola = hak?.canManage === true
  const aktif: TabAbsen =
    tab === 'gabungan' || tab === 'rekap' || tab === 'keluar-masuk' || tab === 'luar-struktur' || tab === 'tutup-buku'
      ? tab
      : kelola && tab === 'formasi'
        ? 'formasi'
        : kelola && tab === 'impor'
          ? 'impor'
          : 'bagian'
  const tombol = (t: TabAbsen, label: string) => (
    <button type="button" className={aktif === t ? 'is-on' : ''} aria-pressed={aktif === t} onClick={() => onTab(t)}>
      {label}
    </button>
  )
  return (
    <section className="sdl-sumda sdl-absen">
      <nav className="sdl-sumda__tabs" aria-label="Bagian Absen">
        {tombol('bagian', 'Per bagian')}
        {tombol('gabungan', 'Gabungan')}
        {tombol('rekap', 'Rekap')}
        {tombol('keluar-masuk', 'Keluar-Masuk')}
        {tombol('luar-struktur', 'Luar Struktur')}
        {tombol('tutup-buku', 'Tutup buku')}
        {kelola && (
          <>
            {tombol('formasi', 'Formasi (DSP)')}
            {tombol('impor', 'Impor Excel')}
          </>
        )}
      </nav>
      {aktif === 'keluar-masuk' ? (
        <SumdaAbsenKeluarMasuk kelola={kelola} onLost={lost} />
      ) : aktif === 'luar-struktur' ? (
        <SumdaAbsenLuarStruktur kelola={kelola} onLost={lost} />
      ) : aktif === 'rekap' ? (
        <SumdaAbsenRekap kelola={kelola} periodeAwal={periodeRekap} onLost={lost} />
      ) : aktif === 'tutup-buku' ? (
        <SumdaAbsenTutupBuku
          kelola={kelola}
          onLost={lost}
          onRekap={(p) => {
            setPeriodeRekap(p)
            onTab('rekap')
          }}
        />
      ) : aktif === 'formasi' ? (
        <FormasiView onLost={lost} />
      ) : aktif === 'impor' ? (
        <SumdaAbsenImpor bisaSimpan={hak?.canImport === true} onLost={lost} onSelesai={() => onTab('bagian')} />
      ) : (
        <NominatifView
          key={aktif}
          gabungan={aktif === 'gabungan'}
          onLost={lost}
          kelola={kelola}
          onFormasi={() => onTab('formasi')}
        />
      )}
    </section>
  )
}
