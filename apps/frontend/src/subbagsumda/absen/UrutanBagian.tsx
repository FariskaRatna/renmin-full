import { useState } from 'react'
import { Shade } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { BagianFormasi } from './tipe'
import { useKirim, api } from './api'

export function UrutanBagian({
  bagian,
  onClose,
  onSaved,
  onConflict,
}: {
  bagian: BagianFormasi[]
  onClose: () => void
  onSaved: () => void
  onConflict: () => void
}) {
  const [urut, setUrut] = useState(bagian)
  const { busy, error, kirim } = useKirim(onConflict)
  const geser = (i: number, arah: -1 | 1) =>
    setUrut((u) => {
      const v = [...u]
      ;[v[i], v[i + arah]] = [v[i + arah], v[i]]
      return v
    })
  const berubah = urut.some((b, i) => b.id !== bagian[i].id)
  return (
    <Shade onClose={onClose} label="Urutan bagian" busy={busy}>
      <div className="sdl-sumda__form">
        <header>
          <span className="sdl-progar__eyebrow">FORMASI ABSEN</span>
          <h2>Urutan bagian</h2>
          <p>Urutan ini dipakai untuk Gabungan, unduhan, dan kolom URUTAN BAGIAN (1, 2, 3, …).</p>
        </header>
        <ol className="sdl-absen__urutan">
          {urut.map((b, i) => (
            <li key={b.id}>
              <span className="sdl-sumda__mono">{i + 1}</span>
              <span>{b.nama}</span>
              <button
                type="button"
                className="btn"
                disabled={busy || i === 0}
                aria-label={`Naikkan ${b.nama}`}
                onClick={() => geser(i, -1)}
              >
                Naik
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy || i === urut.length - 1}
                aria-label={`Turunkan ${b.nama}`}
                onClick={() => geser(i, 1)}
              >
                Turun
              </button>
            </li>
          ))}
        </ol>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={busy || !berubah}
            onClick={() =>
              void kirim(async () => {
                await api('/absen/formasi/urutan', 'POST', { ids: urut.map((b) => b.id) })
                showToast('Urutan bagian disimpan.')
                onSaved()
              })
            }
          >
            {busy ? 'Menyimpan…' : 'Simpan urutan'}
          </button>
        </footer>
      </div>
    </Shade>
  )
}
