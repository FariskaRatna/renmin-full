import { useState, type FormEvent } from 'react'
import { confirmDialog, showToast } from '../../umum/UIFeedback'
import { Shade } from '../SumdaBersama'
import type { Paket } from './tipe'
import { api, enc } from './api'
import { Field } from './Komponen'
import { STATUS } from './konstanta'

export function FormProgres({ p, onClose, onSaved }: { p: Paket; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ status: p.status === 'Selesai' ? 'Berjalan' : p.status, catatan: p.catatan })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (v.status === 'Dibatalkan' && [...v.catatan.trim()].length < 3)
      return setError('Pembatalan harus disertai alasan di keterangan.')
    if (
      p.status === 'Selesai' &&
      !(await confirmDialog(
        'Paket ini sudah Selesai. Menyimpan status akan membuka kembali paket dan mengosongkan tanggal serah terima. Lanjutkan?',
        { confirmLabel: 'Buka kembali' },
      ))
    )
      return
    setBusy(true)
    setError('')
    try {
      await api(`/pengadaan/${enc(p.id)}/progres`, 'POST', { status: v.status, catatan: v.catatan, version: p.version })
      showToast('Status berhasil diperbarui.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Update status paket" busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{p.nomor}</span>
          <h2>Update status paket</h2>
          <p>
            Tahap maju lewat "Tandai … selesai" di Ringkasan dan progres dihitung otomatis. Status Selesai dicatat lewat
            "Catat hasil / serah terima".
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Status pekerjaan" wajib wide>
            <select value={v.status} onChange={set('status')}>
              {STATUS.filter((s) => s !== 'Selesai').map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field
            label={v.status === 'Dibatalkan' ? 'Alasan pembatalan' : 'Keterangan perkembangan'}
            wajib={v.status === 'Dibatalkan'}
            wide
          >
            <textarea rows={3} maxLength={2000} value={v.catatan} onChange={set('catatan')} />
          </Field>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Menyimpan…' : 'Simpan status'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
