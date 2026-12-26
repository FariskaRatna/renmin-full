import { useState, type FormEvent } from 'react'
import { hariIniWib } from '../SumdaCuti'
import { MAKS_PDF, Shade } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Caps, Paket } from './tipe'
import { api, enc, unggahPdf } from './api'
import { Field } from './Komponen'

export function FormDokumen({
  caps,
  p,
  onClose,
  onSaved,
}: {
  caps: Caps
  p: Paket
  onClose: () => void
  onSaved: () => void
}) {
  const [v, setV] = useState({ nama: '', nomor: '', jenis: 'PERSIAPAN', tanggal: hariIniWib() })
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (file && file.size > MAKS_PDF) return setError('Berkas lebih dari 5 MB.')
    setBusy(true)
    setError('')
    try {
      const r = await api<{ item: { id: string } }>(`/pengadaan/${enc(p.id)}/dokumen`, 'POST', v)
      if (file) {
        try {
          await unggahPdf(p.id, r.item.id, file)
        } catch (err) {
          showToast(
            `Dokumen dicatat, tetapi berkas gagal diunggah: ${(err as Error).message} Unggah ulang dari tab Dokumen.`,
            'error',
          )
          onSaved()
          return
        }
      }
      showToast('Dokumen berhasil dicatat.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Tambah dokumen pengadaan" busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{p.nomor}</span>
          <h2>Tambah dokumen pengadaan</h2>
          <p>Catat metadata dokumen dan, bila ada, unggah berkas PDF-nya. BAST dicatat dengan jenis "Serah terima".</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Nama dokumen" wajib wide>
            <input value={v.nama} maxLength={200} autoFocus onChange={set('nama')} />
          </Field>
          <Field label="Nomor dokumen">
            <input value={v.nomor} maxLength={100} onChange={set('nomor')} />
          </Field>
          <Field label="Jenis dokumen" wajib>
            <select value={v.jenis} onChange={set('jenis')}>
              {caps.opsi.jenisDokumen.map((j) => (
                <option key={j.kode} value={j.kode}>
                  {j.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tanggal dokumen" wajib>
            <input type="date" min="2000-01-01" max="2100-12-31" value={v.tanggal} onChange={set('tanggal')} />
          </Field>
          <Field
            label="Berkas PDF (opsional, maks. 5 MB)"
            wide
            hint={file ? `${file.name} · ${Math.max(1, Math.round(file.size / 1024))} KB` : undefined}
          >
            <input type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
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
            {busy ? 'Menyimpan…' : 'Simpan dokumen'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
