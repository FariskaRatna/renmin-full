import { useState, type FormEvent } from 'react'
import { panjang, Field, Kaki } from '../BinfungBersama'
import { showToast } from '../../umum/UIFeedback'
import { Shade } from '../../subbagsumda/SumdaBersama'
import type { DefField } from './tipe'
import { MUAT_ULANG } from './api'
import { kode } from './format'

export function DialogIsian({
  judul,
  fields,
  awal,
  kirim,
  onClose,
  onSaved,
  onGagal,
}: {
  judul: string
  fields: DefField[]
  awal: Record<string, string>
  kirim: (x: Record<string, unknown>) => Promise<unknown>
  onClose: () => void
  onSaved: () => void
  onGagal: (e: unknown) => void
}) {
  const [v, setV] = useState(awal)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ubah = judul.startsWith('Ubah')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const x: Record<string, unknown> = {}
    for (const f of fields) {
      const s = (v[f.k] ?? '').trim()
      if (f.jenis === 'angka') {
        if (s === '' && !f.wajib) continue
        const n = Number(s)
        if (!/^\d+$/.test(s) || n < (f.min ?? 0) || n > (f.max ?? 9999))
          return setError(`${f.label} harus angka ${f.min ?? 0}–${f.max ?? 9999}.`)
        if (!ubah || s !== awal[f.k]) x[f.k] = n
      } else {
        if (f.wajib && s === '') return setError(`${f.label} wajib diisi.`)
        if (f.min !== undefined && panjang(s) < f.min) return setError(`${f.label} minimal ${f.min} karakter.`)
        if (f.max !== undefined && panjang(s) > f.max) return setError(`${f.label} paling banyak ${f.max} karakter.`)
        if (!ubah || s !== awal[f.k]) x[f.k] = s
      }
    }
    if (ubah && Object.keys(x).length === 0) {
      onClose()
      return
    }
    setBusy(true)
    setError('')
    try {
      await kirim(x)
      showToast(ubah ? 'Perubahan disimpan.' : 'Ditambahkan.')
      onSaved()
    } catch (err) {
      if (MUAT_ULANG.includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">SPIP</span>
          <h2>{judul}</h2>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          {fields.map((f, i) => (
            <Field key={f.k} label={f.label} wajib={f.wajib} wide={f.jenis === 'panjang'} hint={f.hint}>
              {f.jenis === 'pilih' ? (
                <select
                  value={v[f.k]}
                  autoFocus={i === 0}
                  onChange={(e) => setV((s) => ({ ...s, [f.k]: e.target.value }))}
                >
                  <option value="" disabled>
                    Pilih…
                  </option>
                  {(f.opsi ?? []).map((o) => (
                    <option key={o.kode} value={o.kode}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.jenis === 'panjang' ? (
                <textarea
                  rows={3}
                  maxLength={f.max}
                  value={v[f.k]}
                  autoFocus={i === 0}
                  onChange={(e) => setV((s) => ({ ...s, [f.k]: e.target.value }))}
                />
              ) : (
                <input
                  className={f.jenis === 'angka' || f.k === 'kode' ? 'sdl-sumda__mono' : undefined}
                  inputMode={f.jenis === 'angka' ? 'numeric' : undefined}
                  maxLength={f.max}
                  value={v[f.k]}
                  autoFocus={i === 0}
                  onChange={(e) => setV((s) => ({ ...s, [f.k]: e.target.value }))}
                />
              )}
            </Field>
          ))}
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <Kaki busy={busy} onClose={onClose} label={ubah ? 'Simpan perubahan' : 'Tambah'} />
      </form>
    </Shade>
  )
}

export function HapusMaster({
  label,
  kirim,
  onClose,
  onSaved,
  onGagal,
}: {
  label: string
  kirim: () => Promise<unknown>
  onClose: () => void
  onSaved: () => void
  onGagal: (e: unknown) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await kirim()
      showToast(`${label} dihapus.`)
      onSaved()
    } catch (err) {
      if (MUAT_ULANG.includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={`Hapus ${label}`} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <h2>Hapus {label}?</h2>
        </header>
        <p className="sdl-sumda__notice">
          Hanya untuk koreksi salah ketik: yang sudah dipakai kegiatan (atau uraian yang masih punya butir) tidak bisa
          dihapus, nonaktifkan saja.
        </p>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary sdl-progar__danger-solid" disabled={busy}>
            {busy ? 'Menghapus…' : 'Hapus'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
