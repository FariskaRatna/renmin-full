import { useState, type FormEvent } from 'react'
import { Shade, OpsiDaftar } from '../SumdaBersama'
import type { Kegiatan } from './tipe'
import { useJenis, api, enc } from './api'

export function FormKegiatan({
  item,
  onClose,
  onSaved,
}: {
  item: Kegiatan | null
  onClose: () => void
  onSaved: (k: Kegiatan) => void
}) {
  const final = item ? !['Terjadwal', 'Berjalan'].includes(item.status) : false
  const JENIS = useJenis()
  const [v, setV] = useState({
    nama: item?.nama ?? '',
    jenis: item?.jenis ?? '',
    penyelenggara: item?.penyelenggara ?? '',
    lokasi: item?.lokasi ?? '',
    nomorSurat: item?.nomorSurat ?? '',
    tanggalMulai: item?.tanggalMulai ?? '',
    tanggalSelesai: item?.tanggalSelesai ?? '',
    catatan: item?.catatan ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (v.nama.trim().length < 3) return setError('Nama kegiatan wajib diisi (minimal 3 karakter).')
    if (!v.tanggalMulai && !item?.salinan) return setError('Tanggal mulai wajib diisi.')
    setBusy(true)
    setError('')
    try {
      const r = item
        ? await api<{ item: Kegiatan }>(`/diklat/${enc(item.id)}`, 'PATCH', { ...v, version: item.version })
        : await api<{ item: Kegiatan }>('/diklat', 'POST', v)
      onSaved(r.item)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={item ? 'Ubah kegiatan' : 'Tambah kegiatan'} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">DIKLAT &amp; KOMPETENSI</span>
          <h2>{item ? 'Ubah kegiatan' : 'Tambah kegiatan diklat'}</h2>
          {final && <p>Kegiatan sudah {item!.status.toLowerCase()}; hanya catatan yang bisa diubah.</p>}
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <label className="sdl-sumda__wide">
            <span>
              Nama kegiatan<b aria-hidden="true"> *</b>
            </span>
            <input value={v.nama} maxLength={200} disabled={final} autoFocus onChange={set('nama')} />
          </label>
          <label>
            <span>
              Jenis<b aria-hidden="true"> *</b>
            </span>
            <select value={v.jenis} required disabled={final} onChange={set('jenis')}>
              <option value="" disabled>
                Pilih jenis
              </option>
              <OpsiDaftar daftar={JENIS} lama={item?.jenis} />
            </select>
          </label>
          <label>
            <span>No. surat perintah</span>
            <input value={v.nomorSurat} maxLength={100} disabled={final} onChange={set('nomorSurat')} />
          </label>
          <label>
            <span>Penyelenggara</span>
            <input value={v.penyelenggara} maxLength={200} disabled={final} onChange={set('penyelenggara')} />
          </label>
          <label>
            <span>Lokasi</span>
            <input value={v.lokasi} maxLength={200} disabled={final} onChange={set('lokasi')} />
          </label>
          <label>
            <span>
              Tanggal mulai<b aria-hidden="true"> *</b>
            </span>
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.tanggalMulai}
              disabled={final}
              onChange={set('tanggalMulai')}
            />
          </label>
          <label>
            <span>Tanggal selesai</span>
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.tanggalSelesai}
              disabled={final}
              onChange={set('tanggalSelesai')}
            />
            <small>Wajib saat menandai Selesai.</small>
          </label>
          <label className="sdl-sumda__wide">
            <span>Catatan</span>
            <textarea rows={3} maxLength={2000} value={v.catatan} onChange={set('catatan')} />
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
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
