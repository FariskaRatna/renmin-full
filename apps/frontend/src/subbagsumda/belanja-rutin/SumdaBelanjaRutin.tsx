import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Opsi } from './tipe'
import { api, R } from './api'
import { ImporRutin } from './ImporRutin'
import { TabelRpd } from './TabelRpd'
import '../../subbagren/Progar.css'
import '../SumdaPersonel.css'
import '../SumdaAnimoUkp.css'
import '../SumdaBelanjaRutin.css'

export default function SumdaBelanjaRutin() {
  const [opsi, setOpsi] = useState<Opsi | null>(null)
  const [lost, setLost] = useState(false)
  const onLost = useCallback(() => setLost(true), [])
  const [layar, setLayar] = useState<'rpd' | 'impor'>('rpd')
  const [tahun, setTahun] = useState<number | null>(null)
  const muatOpsi = useCallback(
    () =>
      api<Opsi>(`${R}/opsi`)
        .then((o) => {
          setOpsi(o)
          setTahun((t) => t ?? o.tahunBawaan)
        })
        .catch((e) => {
          if (e instanceof TidakTersedia) onLost()
          else showToast((e as Error).message, 'error')
        }),
    [onLost],
  )
  useEffect(() => {
    void muatOpsi()
  }, [muatOpsi])
  if (lost)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Modul Belanja Rutin tidak tersedia di server saat ini.</strong>
          <p>Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.</p>
        </div>
      </section>
    )
  if (opsi && !opsi.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Akun ini tidak memegang hak baca Pengadaan.</strong>
          <p>Belanja Rutin Pengadaan memakai hak yang sama dengan menu Pengadaan.</p>
        </div>
      </section>
    )
  if (!opsi || tahun === null)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat…
      </p>
    )
  if (layar === 'impor' && opsi.canManage)
    return (
      <ImporRutin
        opsi={opsi}
        tahunAwal={tahun}
        onLost={onLost}
        onBatal={() => setLayar('rpd')}
        onSelesai={(t) => {
          setTahun(t)
          setLayar('rpd')
          void muatOpsi()
        }}
      />
    )
  return (
    <TabelRpd
      opsi={opsi}
      tahun={tahun}
      setTahun={setTahun}
      onLost={onLost}
      onImpor={() => setLayar('impor')}
      onTahunBaru={() => void muatOpsi()}
    />
  )
}
