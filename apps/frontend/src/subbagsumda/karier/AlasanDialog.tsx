import { useState } from 'react'
import { Shade } from '../SumdaBersama'

export function AlasanDialog({
  judul,
  onClose,
  onSubmit,
}: {
  judul: string
  onClose: () => void
  onSubmit: (alasan: string) => Promise<void>
}) {
  const [alasan, setAlasan] = useState('')
  const [error, setError] = useState('')
  return (
    <Shade onClose={onClose} label={judul}>
      <form
        className="sdl-sumda__form"
        onSubmit={(e) => {
          e.preventDefault()
          if ([...alasan.trim()].length < 8) {
            setError('Alasan minimal 8 karakter.')
            return
          }
          void onSubmit(alasan.trim())
        }}
      >
        <header>
          <span className="sdl-progar__eyebrow">KARIER &amp; MUTASI</span>
          <h2>{judul}</h2>
          <p>Alasan tercatat di riwayat pengajuan.</p>
        </header>
        <div className="sdl-progar__fields">
          <label>
            <span>
              Alasan<b aria-hidden="true"> *</b>
            </span>
            <textarea rows={3} maxLength={1000} autoFocus value={alasan} onChange={(e) => setAlasan(e.target.value)} />
          </label>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Kembali
          </button>
          <button type="submit" className="btn primary sdl-progar__danger-solid">
            {judul.split(' ')[0]}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
