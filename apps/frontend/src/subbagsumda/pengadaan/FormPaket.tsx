import { useState, type FormEvent } from 'react'
import { hariIniWib } from '../SumdaCuti'
import { showToast } from '../../umum/UIFeedback'
import { Shade, OpsiDaftar } from '../SumdaBersama'
import type { Caps, Paket } from './tipe'
import { api, enc } from './api'
import { Field } from './Komponen'
import { rupiah } from './format'

export function FormPaket({
  caps,
  item,
  onClose,
  onSaved,
}: {
  caps: Caps
  item: Paket | null
  onClose: () => void
  onSaved: (p: Paket) => void
}) {
  const [v, setV] = useState({
    nama: item?.nama ?? '',
    referensiRen: item?.referensiRen ?? '',
    jenis: item?.jenis ?? '',
    nilai: item?.nilai ?? '',
    tanggalMulai: item ? item.tanggalMulai : hariIniWib(),
    targetSelesai: item?.targetSelesai ?? '',
    catatan: item?.catatan ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const nilai = v.nilai.replace(/\D/g, '')
    if (!nilai) return setError('Nilai paket wajib diisi (angka rupiah).')
    if (v.tanggalMulai && v.targetSelesai && v.targetSelesai < v.tanggalMulai)
      return setError('Target penyelesaian tidak boleh sebelum tanggal mulai.')
    setBusy(true)
    setError('')
    try {
      const isi = { ...v, nilai }
      const r = item
        ? await api<{ item: Paket }>(`/pengadaan/${enc(item.id)}`, 'PATCH', { ...isi, version: item.version })
        : await api<{ item: Paket }>('/pengadaan', 'POST', isi)
      showToast(item ? 'Perubahan paket disimpan.' : `Paket ${r.item.nomor} berhasil diregistrasi.`)
      onSaved(r.item)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={item ? 'Edit paket Almatsus' : 'Registrasi paket Almatsus'} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">BELANJA MODAL ALMATSUS · 532111</span>
          <h2>{item ? 'Edit paket Almatsus' : 'Registrasi paket Almatsus'}</h2>
          <p>Catat pelaksanaan paket. Referensi REN boleh dikosongkan.{!item && ' Nomor paket dibuat otomatis.'}</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Nama paket" wajib wide>
            <input value={v.nama} maxLength={200} autoFocus onChange={set('nama')} />
          </Field>
          <Field label="Referensi REN / penugasan" hint="Opsional.">
            <input
              value={v.referensiRen}
              maxLength={200}
              placeholder="mis. REN-2026-014"
              onChange={set('referensiRen')}
            />
          </Field>
          <Field label="Jenis" wajib>
            <select value={v.jenis} required onChange={set('jenis')}>
              <option value="" disabled>
                Pilih jenis
              </option>
              <OpsiDaftar daftar={caps.opsi.jenis} lama={item?.jenis} />
            </select>
          </Field>
          <Field
            label="Nilai paket (Rp)"
            wajib
            hint={v.nilai.replace(/\D/g, '') ? rupiah(v.nilai.replace(/\D/g, '')) : undefined}
          >
            <input inputMode="numeric" value={v.nilai} maxLength={20} placeholder="185000000" onChange={set('nilai')} />
          </Field>
          <Field label="Tanggal mulai">
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.tanggalMulai}
              onChange={set('tanggalMulai')}
            />
          </Field>
          <Field label="Target penyelesaian" wajib>
            <input
              type="date"
              min={v.tanggalMulai || '2000-01-01'}
              max="2100-12-31"
              value={v.targetSelesai}
              onChange={set('targetSelesai')}
            />
          </Field>
          <Field label="Catatan" wide>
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
            {busy ? 'Menyimpan…' : item ? 'Simpan perubahan' : 'Registrasi paket'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
