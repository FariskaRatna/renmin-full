import { useState, useEffect, useRef } from 'react'
import { MAKS_PDF, waktu } from '../SumdaBersama'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import type { Kendaraan, Lampiran } from './tipe'
import { MAKS_LAMPIRAN, LAMPIRAN_BEBAS, LAMPIRAN_JENIS } from './konstanta'
import { ERRORS_KENDARAAN, namaAman, api, enc } from './api'

export function LampiranKendaraan({
  k,
  items,
  kelola,
  userId,
  isApprover,
  onPreview,
  onChanged,
}: {
  k: Kendaraan
  items: Lampiran[]
  kelola: boolean
  userId: string
  isApprover: boolean
  onPreview: (l: Lampiran) => void
  onChanged: () => void
}) {
  const usulan = k.status === 'Usulan Penghapusan'
  const [jenis, setJenis] = useState(usulan ? 'SK_PENGHAPUSAN' : 'STNK')
  useEffect(() => {
    setJenis(usulan ? 'SK_PENGHAPUSAN' : 'STNK')
  }, [usulan])
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLInputElement | null>(null)
  const dihitung = items.filter((l) => l.jenis !== 'BA_SERAH_TERIMA').length
  const bisaUnggah = kelola && k.status !== 'Dihapus' && dihitung < MAKS_LAMPIRAN
  const bisaHapus = (l: Lampiran) =>
    kelola && k.status !== 'Dihapus' && LAMPIRAN_BEBAS.includes(l.jenis) && (l.uploadedBy === userId || isApprover)
  async function pilih(f: File) {
    if (f.size > MAKS_PDF) {
      showToast(ERRORS_KENDARAAN.file_too_large, 'error')
      return
    }
    const fd = new FormData()
    fd.append('jenis', jenis)
    fd.append('file', f, namaAman(f))
    setBusy(true)
    try {
      await api(`/kendaraan/${enc(k.id)}/lampiran`, 'POST', fd)
      showToast('Lampiran diunggah.')
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      if (ref.current) ref.current.value = ''
    }
  }
  async function buang(l: Lampiran) {
    if (!(await confirmDialog(`Hapus lampiran ${l.filename}?`, { confirmLabel: 'Hapus', danger: true }))) return
    try {
      await api(`/kendaraan/${enc(k.id)}/lampiran/${enc(l.id)}`, 'DELETE')
      showToast('Lampiran dihapus.')
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  const pilihanJenis = [...(usulan ? ['SK_PENGHAPUSAN'] : []), ...LAMPIRAN_BEBAS]
  return (
    <section className="sdl-sumda__riwayat" aria-label="Lampiran kendaraan">
      <strong>
        Lampiran ({dihitung}/{MAKS_LAMPIRAN}
        {items.length > dihitung ? ` + ${items.length - dihitung} BA serah terima` : ''})
      </strong>
      {items.length === 0 ? (
        <p className="sdl-sumda__muted">Belum ada lampiran.</p>
      ) : (
        <ol className="sdl-karier__lampiran">
          {items.map((l) => (
            <li key={l.id}>
              <span>
                <span className="sdl-sumda__muted">{LAMPIRAN_JENIS[l.jenis] ?? l.jenis}:</span>{' '}
                <button type="button" className="sdl-sumda__link" onClick={() => onPreview(l)}>
                  {l.filename}
                </button>
              </span>
              <span className="sdl-sumda__muted">
                {l.size < 1024 ? '< 1 KB' : `${Math.round(l.size / 1024)} KB`}
                {l.uploadedByName ? ` · ${l.uploadedByName}` : ''}
                {l.uploadedAt ? ` · ${waktu(l.uploadedAt)}` : ''}
              </span>
              {bisaHapus(l) ? (
                <button type="button" className="btn sdl-progar__danger" onClick={() => void buang(l)}>
                  Hapus
                </button>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ol>
      )}
      {usulan && (
        <p className="sdl-sumda__rule">
          Penghapusan hanya bisa disetujui bila ada SK/BA penghapusan yang diunggah setelah usulan dibuat.
        </p>
      )}
      {bisaUnggah && (
        <div className="sdl-sumda__toolbar">
          <label>
            <span className="sdl-sumda__sr">Jenis lampiran</span>
            <select value={jenis} onChange={(e) => setJenis(e.target.value)}>
              {pilihanJenis.map((j) => (
                <option key={j} value={j}>
                  {LAMPIRAN_JENIS[j]}
                </option>
              ))}
            </select>
          </label>
          <input
            ref={ref}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void pilih(f)
            }}
          />
          <button type="button" className="btn" disabled={busy} onClick={() => ref.current?.click()}>
            {busy ? 'Mengunggah…' : 'Unggah PDF (maks. 5 MB)'}
          </button>
          <span className="sdl-sumda__muted">
            BA serah terima diunggah lewat Serah terima; BA dan SK tidak bisa dihapus.
          </span>
        </div>
      )}
    </section>
  )
}
