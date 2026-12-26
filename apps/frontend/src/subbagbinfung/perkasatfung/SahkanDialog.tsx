import { useState, type FormEvent } from 'react'
import { showToast } from '../../umum/UIFeedback'
import { Shade } from '../../subbagsumda/SumdaBersama'
import type { Dok } from './tipe'
import { useMenu } from './menu'
import { enc, kode } from './format'

export function SahkanDialog({
  p,
  onClose,
  onSaved,
  onGagal,
}: {
  p: Dok
  onClose: () => void
  onSaved: () => void
  onGagal: (e: unknown) => void
}) {
  const m = useMenu()
  const [paham, setPaham] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !paham) return
    setBusy(true)
    setError('')
    try {
      await m.api(`${m.path}/${enc(p.id)}/sahkan`, 'POST', { version: p.version })
      showToast(`${m.label} disahkan dan kini terkunci.`)
      onSaved()
    } catch (err) {
      if (['version_conflict', 'perkasatfung_sah', 'not_found'].includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={`Sahkan ${m.label}`} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">PENGESAHAN</span>
          <h2>Sahkan {m.label}</h2>
        </header>
        <dl className="sdl-sumda__detail">
          <div>
            <dt>Hierarki</dt>
            <dd>{p.hierarkiLabel}</dd>
          </div>
          <div>
            <dt>Nomor / Tahun</dt>
            <dd className="sdl-sumda__mono">
              {p.nomor} / {p.tahun}
            </dd>
          </div>
          <div className="sdl-r5h38__penuh">
            <dt>Tentang</dt>
            <dd>{p.tentang}</dd>
          </div>
        </dl>
        <p className="sdl-sumda__notice is-warn" role="note">
          <strong>
            {m.label} yang sudah Sah tidak dapat diubah atau dibuka kembali. Perubahan aturan dilakukan dengan membuat{' '}
            {m.label} baru.
          </strong>{' '}
          Identitas, {p.jumlahTahapan} tahapan, dan seluruh lampirannya ikut terkunci.
        </p>
        <label className="sdl-r5h38__paham">
          <input type="checkbox" checked={paham} onChange={(e) => setPaham(e.target.checked)} /> Saya sudah memeriksa
          isi dan memahami bahwa pengesahan tidak dapat dibatalkan.
        </label>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={busy || !paham}>
            {busy ? 'Mengesahkan…' : 'Sahkan permanen'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
