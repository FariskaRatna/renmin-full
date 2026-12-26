import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, Shade, tgl, labelNomor, waktu } from '../SumdaBersama'
import { confirmDialog, showToast } from '../../umum/UIFeedback'
import type { Hak, Kgb, Detail } from './tipe'
import { api, enc } from './api'
import { rupiah } from './format'
import { PERISTIWA, LABEL_FIELD } from './konstanta'

export function DetailKgb({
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
  onEdit: (k: Kgb) => void
}) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const muat = useCallback(async () => {
    try {
      setD(await api<Detail>(`/kgb/${enc(id)}`))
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
      <Shade onClose={onClose} label="Detail KGB">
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
      `Arsipkan KGB ${x.nama} TMT ${tgl(x.tmt)}? Master Personel TIDAK dikembalikan otomatis: bila TMT KGB/MKG Master ikut dimajukan saat dicatat, ubah Master secara manual.`,
      { confirmLabel: 'Arsipkan', danger: true },
    )
    if (!ok) return
    setBusy(true)
    try {
      await api(`/kgb/${enc(x.id)}?version=${x.version}`, 'DELETE')
      showToast('KGB diarsipkan.')
      onChanged()
      onClose()
    } catch (e) {
      showToast((e as Error).message, 'error')
      void muat()
    } finally {
      setBusy(false)
    }
  }
  const baris = (dt: string, dd: string | number, mono = false) => (
    <div>
      <dt>{dt}</dt>
      <dd className={mono ? 'sdl-sumda__mono' : undefined}>{dd === '' ? '—' : dd}</dd>
    </div>
  )
  return (
    <Shade onClose={onClose} label={`KGB ${x.nama}`} busy={busy}>
      <header>
        <span className="sdl-progar__eyebrow">KGB SELESAI</span>
        <h2>{x.nama}</h2>
        <p>
          <span className="sdl-sumda__mono">{labelNomor(x)}</span> · {x.pangkatGolongan}
          {x.bagian ? ` · ${x.bagian}` : ''}
        </p>
      </header>
      <dl className="sdl-sumda__detail">
        {baris('TMT', tgl(x.tmt), true)}
        {baris('MKG', `${x.mkg} tahun`, true)}
        {baris('Gaji lama', rupiah(x.gajiLama), true)}
        {baris('Gaji baru', rupiah(x.gajiBaru), true)}
        {baris('Nomor SK gaji', x.skGajiNomor, true)}
        {baris('Tanggal SK gaji', x.skGajiTanggal ? tgl(x.skGajiTanggal) : '', true)}
        {baris('KGB berikutnya', x.sudahMaksimal ? 'Sudah maksimal' : tgl(x.berikutnya), true)}
        {baris('Sumber', x.sumber === 'impor' ? 'Impor RAKAP' : 'Dicatat manual')}
        {baris('KEP dari', x.kepDari)}
        {baris('Nomor KEP', x.kepNomor, true)}
        {baris('Tanggal KEP', x.kepTanggal ? tgl(x.kepTanggal) : '', true)}
        {baris('TMT KEP', x.kepTmt ? tgl(x.kepTmt) : '', true)}
        {baris('Masa kerja golongan', x.kepMkg)}
        {baris('Dicatat oleh', x.createdByName)}
      </dl>
      {x.keterangan && (
        <div className="sdl-sumda__catatan">
          <strong>Keterangan</strong>
          <p>{x.keterangan}</p>
        </div>
      )}
      {d.personel && (
        <p className="sdl-sumda__rule">
          Master Personel sekarang: TMT KGB{' '}
          <strong className="sdl-sumda__mono">{d.personel.tmtKgb ? tgl(d.personel.tmtKgb) : '—'}</strong>, KGB (MKG){' '}
          <strong className="sdl-sumda__mono">{d.personel.kgb || '—'}</strong>.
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
                {h.masterMaju && ' · Master Personel dimajukan'}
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
