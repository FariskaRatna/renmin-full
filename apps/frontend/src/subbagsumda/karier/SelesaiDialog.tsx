import { useState, type FormEvent } from 'react'
import { ApiError, Shade } from '../SumdaBersama'
import type { Karier, Nilai } from './tipe'
import { useRanks, useOpsiMaster, api } from './api'
import { FIELD, FIELD_LABEL } from './konstanta'
import { NilaiFields } from './Komponen'

export function SelesaiDialog({
  k,
  onClose,
  onDone,
  onReload,
}: {
  k: Karier
  onClose: () => void
  onDone: () => void
  onReload: () => void
}) {
  const ranks = useRanks()
  const opsi = useOpsiMaster()
  const [tmt, setTmt] = useState(k.tanggalEfektif)
  const [catatan, setCatatan] = useState('')
  const [nilai, setNilai] = useState<Nilai>({
    pangkat: k.usulan.pangkat,
    jabatan: k.usulan.jabatan,
    bagian: k.usulan.bagian,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!tmt) return setError('Tanggal efektif (TMT) wajib diisi.')
    setBusy(true)
    setError('')
    try {
      const terapkan =
        k.jenis === 'KGB'
          ? undefined
          : { ...Object.fromEntries(FIELD[k.jenis].map((f) => [f, nilai[f]])), personelVersion: k.personel.version }
      await api(`/karier/${encodeURIComponent(k.id)}/aksi`, 'POST', {
        aksi: 'selesai',
        catatan,
        version: k.version,
        tanggalEfektif: tmt,
        ...(terapkan ? { terapkan } : {}),
      })
      onDone()
    } catch (err) {
      setError((err as Error).message)
      if (err instanceof ApiError && (err.code === 'personel_berubah' || err.code === 'version_conflict')) {
        onReload()
        onClose()
      }
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Tandai selesai" busy={busy}>
      <form onSubmit={(e) => void submit(e)} className="sdl-sumda__form">
        <header>
          <span className="sdl-progar__eyebrow">KARIER &amp; MUTASI</span>
          <h2>Tandai selesai</h2>
          <p>
            {k.jenis === 'KGB'
              ? 'KGB tidak mengubah Master Personel.'
              : 'Periksa nilai baru. Setelah disimpan, Master Personel diperbarui dan tidak bisa dibatalkan dari sini.'}
          </p>
        </header>
        {k.personel.status !== 'Aktif' && (
          <p className="sdl-sumda__notice is-warn">
            Status personel saat ini {k.personel.status}. Pastikan penerapan ini memang dimaksud.
          </p>
        )}
        <div className="sdl-progar__fields sdl-sumda__grid">
          {FIELD[k.jenis].map((f) => (
            <label key={`now-${f}`}>
              <span>{FIELD_LABEL[f]} sekarang</span>
              <input
                value={
                  (f === 'pangkat'
                    ? k.personel.pangkatLabel
                    : f === 'jabatan'
                      ? k.personel.jabatan
                      : k.personel.bagian) || '—'
                }
                disabled
              />
            </label>
          ))}
          <NilaiFields
            jenis={k.jenis}
            jenisPersonel={k.personel.jenis}
            v={nilai}
            set={(kk, x) => setNilai((s) => ({ ...s, [kk]: x }))}
            ranks={ranks}
            opsi={opsi}
            tetap={{ jabatan: k.usulan.jabatan, bagian: k.usulan.bagian }}
          />
          <label>
            <span>
              Tanggal efektif (TMT)<b aria-hidden="true"> *</b>
            </span>
            <input type="date" min="2000-01-01" max="2100-12-31" value={tmt} onChange={(e) => setTmt(e.target.value)} />
          </label>
          <label className="sdl-sumda__wide">
            <span>Catatan</span>
            <textarea rows={2} maxLength={1000} value={catatan} onChange={(e) => setCatatan(e.target.value)} />
          </label>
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
            {busy ? 'Menyimpan…' : 'Simpan & terapkan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
