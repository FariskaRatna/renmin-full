import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, Shade, labelNomor, tgl, waktu } from '../SumdaBersama'
import { confirmDialog, showToast } from '../../umum/UIFeedback'
import type { Hak, Sl, Detail } from './tipe'
import { api, enc } from './api'
import { PERISTIWA, LABEL_FIELD } from './konstanta'

export function DetailSl({
  id,
  hak,
  onClose,
  onChanged,
  onLost,
  onEdit,
}: {
  id: string
  hak: Hak | null
  onClose: () => void
  onChanged: () => void
  onLost: () => void
  onEdit: (k: Sl) => void
}) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const muat = useCallback(async () => {
    try {
      setD(await api<Detail>(`/satyalancana/${enc(id)}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [id, onLost])
  useEffect(() => {
    void muat()
  }, [muat])
  if (!d)
    return (
      <Shade onClose={onClose} label="Detail Satyalancana">
        <p className="sdl-sumda__muted">{error || 'Memuat…'}</p>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </Shade>
    )
  const x = d.item
  async function arsip() {
    const ok = await confirmDialog(
      `Arsipkan catatan SL ${x.jenis} ${x.nama}? Kolom SL ${x.jenis} di Master Personel TIDAK dikosongkan otomatis: bila penerimaan ini memang keliru, ubah Master secara manual.`,
      { confirmLabel: 'Arsipkan', danger: true },
    )
    if (!ok) return
    setBusy(true)
    try {
      await api(`/satyalancana/${enc(x.id)}?version=${x.version}`, 'DELETE')
      showToast('Catatan diarsipkan.')
      onChanged()
      onClose()
    } catch (e) {
      showToast((e as Error).message, 'error')
      void muat()
    } finally {
      setBusy(false)
    }
  }
  const baris = (dt: string, dd: string, mono = false) => (
    <div>
      <dt>{dt}</dt>
      <dd className={mono ? 'sdl-sumda__mono' : undefined}>{dd === '' ? '—' : dd}</dd>
    </div>
  )
  return (
    <Shade onClose={onClose} label={`Satyalancana ${x.nama}`} busy={busy}>
      <header>
        <span className="sdl-progar__eyebrow">SATYALANCANA PENGABDIAN {x.jenis} TAHUN</span>
        <h2>{x.nama}</h2>
        <p>
          <span className="sdl-sumda__mono">{labelNomor(x)}</span>
          {x.pangkatLabel ? ` · ${x.pangkatLabel}` : ''}
          {x.bagian ? ` · ${x.bagian}` : ''}
        </p>
      </header>
      <dl className="sdl-sumda__detail">
        {baris('Nomor Kep', x.kepNomor, true)}
        {baris('Tanggal Kep', tgl(x.kepTanggal), true)}
        {baris('Dicatat oleh', x.createdByName)}
        {baris('Dicatat pada', waktu(x.createdAt), true)}
      </dl>
      {x.keterangan && (
        <div className="sdl-sumda__catatan">
          <strong>Keterangan</strong>
          <p>{x.keterangan}</p>
        </div>
      )}
      {d.personel && (
        <p className="sdl-sumda__rule">
          Kolom SL {x.jenis} di Master Personel sekarang: <strong>{d.personel.sl || 'kosong'}</strong>.
        </p>
      )}
      <section className="sdl-sumda__riwayat" aria-label="Riwayat">
        <strong>Riwayat{d.riwayatTerpotong ? ' (200 terbaru)' : ''}</strong>
        <ol>
          {d.riwayat.map((h, i) => (
            <li key={i}>
              <span className="sdl-sumda__mono">{waktu(h.pada)}</span>
              <span>
                {PERISTIWA[h.peristiwa] ?? h.peristiwa}
                {h.masterDiisi && ` · kolom SL ${x.jenis} Master diisi "Ada"`}
                {h.fields.length > 0 && ` — ${h.fields.map((f) => LABEL_FIELD[f] ?? f).join(', ')}`}
              </span>
              <span className="sdl-sumda__muted">{h.oleh}</span>
            </li>
          ))}
        </ol>
      </section>
      <footer>
        {hak?.canManage && (
          <button type="button" className="btn sdl-progar__danger" disabled={busy} onClick={() => void arsip()}>
            Arsipkan
          </button>
        )}
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" onClick={onClose}>
          Tutup
        </button>
        {hak?.canManage && (
          <button type="button" className="btn primary" disabled={busy} onClick={() => onEdit(x)}>
            Koreksi
          </button>
        )}
      </footer>
    </Shade>
  )
}
