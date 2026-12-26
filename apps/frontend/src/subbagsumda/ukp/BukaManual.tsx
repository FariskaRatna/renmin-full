import { useState, useEffect } from 'react'
import { Shade, tgl, labelNomor } from '../SumdaBersama'
import { api } from './api'
import { PANGKAT_CALON } from './konstanta'

export function BukaManual({
  periode,
  onClose,
  onPilih,
}: {
  periode: string
  onClose: () => void
  onPilih: (p: { id: string; nama: string }) => void
}) {
  const [q, setQ] = useState('')
  const [hasil, setHasil] = useState<
    | {
        id: string
        nama: string
        nrp: string
        nip: string
        pangkat: string
        pangkatLabel: string
        jenis: string
        status: string
      }[]
    | null
  >(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const kata = q.trim()
    if (kata.length < 3) {
      setHasil(null)
      return
    }
    const t = setTimeout(() => {
      api<{ items: NonNullable<typeof hasil> }>(
        `/personel?${new URLSearchParams({ q: kata, status: 'Aktif', size: '10' })}`,
      )
        .then((r) => {
          setHasil(r.items.filter((p) => p.jenis === 'Polri' && PANGKAT_CALON.includes(p.pangkat)))
          setError('')
        })
        .catch((e) => setError((e as Error).message))
    }, 300)
    return () => clearTimeout(t)
  }, [q])
  return (
    <Shade onClose={onClose} label="Buka checklist berkas">
      <div className="sdl-sumda__form">
        <header>
          <span className="sdl-progar__eyebrow">BERKAS UKP · PERIODE {tgl(periode).toUpperCase()}</span>
          <h2>Buka checklist personel lain</h2>
          <p>
            Untuk personel yang tidak muncul sebagai calon (mis. tanggal prediksi berbeda dari keputusan). Hanya Polri
            Aktif IPDA–AKBP atau BRIPDA–AIPDA.
          </p>
        </header>
        <label>
          <span>Cari nama, NRP, atau NIP (minimal 3 huruf)</span>
          <input type="search" autoFocus value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} />
        </label>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        {hasil &&
          (hasil.length === 0 ? (
            <p className="sdl-sumda__muted">Tidak ada personel yang memenuhi.</p>
          ) : (
            <ul className="sdl-ukp__pilih">
              {hasil.map((p) => (
                <li key={p.id}>
                  <button type="button" className="sdl-sumda__link" onClick={() => onPilih({ id: p.id, nama: p.nama })}>
                    {p.nama}
                  </button>{' '}
                  <span className="sdl-sumda__mono sdl-sumda__muted">
                    {labelNomor(p)} · {p.pangkatLabel}
                  </span>
                </li>
              ))}
            </ul>
          ))}
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Batal
          </button>
        </footer>
      </div>
    </Shade>
  )
}
