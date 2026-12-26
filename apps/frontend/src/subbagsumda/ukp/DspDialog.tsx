import { useState, type FormEvent } from 'react'
import { ApiError, Shade } from '../SumdaBersama'
import type { BarisRekap } from './tipe'
import { api } from './api'
import { angka } from './format'

export function DspDialog({
  baris,
  onClose,
  onSaved,
  onConflict,
}: {
  baris: BarisRekap[]
  onClose: () => void
  onSaved: () => void
  onConflict: () => void
}) {
  const [v, setV] = useState<Record<string, string>>(() =>
    Object.fromEntries(baris.map((b) => [b.tujuan, b.dsp === null ? '' : String(b.dsp)])),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ubah = baris.filter((b) => v[b.tujuan] !== (b.dsp === null ? '' : String(b.dsp)))
  const salah = ubah.some((b) => !/^\d{1,6}$/.test(v[b.tujuan]) || Number(v[b.tujuan]) > 100000)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || ubah.length === 0 || salah) return
    setBusy(true)
    setError('')
    try {
      await api('/ukp/dsp', 'PUT', {
        items: ubah.map((b) => ({ pangkat: b.tujuan, jumlah: Number(v[b.tujuan]), version: b.dspVersion })),
      })
      onSaved()
    } catch (err) {
      setError((err as Error).message)
      if (err instanceof ApiError && err.code === 'version_conflict') onConflict()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Ubah DSP" busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">REKAP UKP</span>
          <h2>Ubah DSP</h2>
          <p>Daftar susunan personel per pangkat tujuan. Berlaku sampai diubah lagi; kosong = belum diisi.</p>
        </header>
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-ukp__dsp">
            <thead>
              <tr>
                <th>Pangkat</th>
                <th className="is-num">RILL</th>
                <th className="is-num">DSP</th>
              </tr>
            </thead>
            <tbody>
              {baris.map((b, i) => (
                <tr key={b.tujuan}>
                  <th scope="row">
                    <label htmlFor={`dsp-${b.tujuan}`}>{b.tujuanLabel.toUpperCase()}</label>
                  </th>
                  <td className="is-num sdl-sumda__mono">{angka(b.rill)}</td>
                  <td className="is-num">
                    <input
                      id={`dsp-${b.tujuan}`}
                      className="sdl-ukp__angka"
                      inputMode="numeric"
                      value={v[b.tujuan]}
                      maxLength={6}
                      autoFocus={i === 0}
                      onChange={(e) => setV((o) => ({ ...o, [b.tujuan]: e.target.value.trim() }))}
                      aria-invalid={ubah.includes(b) && !/^\d{1,6}$/.test(v[b.tujuan])}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {salah && (
          <p className="sdl-progar__error" role="alert">
            DSP harus bilangan bulat 0–100.000. Isian yang sudah tersimpan tidak bisa dikosongkan kembali.
          </p>
        )}
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={busy || ubah.length === 0 || salah}>
            {busy ? 'Menyimpan…' : 'Simpan DSP'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
