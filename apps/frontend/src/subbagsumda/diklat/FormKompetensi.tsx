import { useState, type FormEvent } from 'react'
import { Shade, labelNomor, OpsiDaftar } from '../SumdaBersama'
import type { Kompetensi, Peserta, Kegiatan, PersonelCari } from './tipe'
import { useKategori, api, enc } from './api'
import { CariPersonel } from './CariPersonel'

export function FormKompetensi({
  item,
  dari,
  onClose,
  onSaved,
}: {
  item?: Kompetensi
  dari?: { peserta: Peserta; kegiatan: Kegiatan }
  onClose: () => void
  onSaved: (k: Kompetensi) => void
}) {
  const KATEGORI = useKategori()
  const [personel, setPersonel] = useState<PersonelCari | null>(
    dari
      ? {
          id: dari.peserta.personelId,
          nrp: dari.peserta.nrp,
          nip: dari.peserta.nip,
          nama: dari.peserta.nama,
          status: dari.peserta.personelStatus,
        }
      : null,
  )
  const [v, setV] = useState({
    nama: item?.nama ?? dari?.kegiatan.nama ?? '',
    kategori: item?.kategori ?? (dari?.kegiatan.jenis === 'Sertifikasi' ? 'Sertifikasi profesi' : 'Kursus'),
    nomor: item?.nomor ?? dari?.peserta.nomorSertifikat ?? '',
    penerbit: item?.penerbit ?? dari?.kegiatan.penyelenggara ?? '',
    tanggalTerbit: item?.tanggalTerbit ?? dari?.kegiatan.tanggalSelesai ?? '',
    berlakuSampai: item?.berlakuSampai ?? '',
    catatan: item?.catatan ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!item && !personel) return setError('Pilih personel.')
    if (v.nama.trim().length < 3) return setError('Nama kompetensi wajib diisi (minimal 3 karakter).')
    setBusy(true)
    setError('')
    try {
      const r = item
        ? await api<{ item: Kompetensi }>(`/kompetensi/${enc(item.id)}`, 'PATCH', { ...v, version: item.version })
        : await api<{ item: Kompetensi }>('/kompetensi', 'POST', {
            personelId: personel!.id,
            ...(dari ? { dariPesertaId: dari.peserta.id } : {}),
            ...v,
          })
      onSaved(r.item)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={item ? 'Ubah kompetensi' : 'Catat kompetensi'} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">DIKLAT &amp; KOMPETENSI</span>
          <h2>{item ? 'Ubah kompetensi' : dari ? 'Jadikan kompetensi' : 'Catat kompetensi'}</h2>
          {dari && (
            <p>
              Dari kegiatan "{dari.kegiatan.nama}". Isian terisi otomatis dan bisa dikoreksi; sertifikat peserta
              ditautkan, tidak disalin.
            </p>
          )}
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <label className="sdl-sumda__wide">
            <span>
              Personel<b aria-hidden="true"> *</b>
            </span>
            {item ? (
              <input value={`${item.personel.nama} · ${labelNomor(item.personel)}`} disabled />
            ) : personel ? (
              <div className="sdl-karier__picked">
                <span>
                  <strong>{personel.nama}</strong> <span className="sdl-sumda__mono">{labelNomor(personel)}</span>
                </span>
                {!dari && (
                  <button type="button" className="btn" onClick={() => setPersonel(null)}>
                    Ganti
                  </button>
                )}
              </div>
            ) : (
              <CariPersonel statusAktif={false} onPilih={setPersonel} />
            )}
          </label>
          <label className="sdl-sumda__wide">
            <span>
              Nama kompetensi / sertifikat<b aria-hidden="true"> *</b>
            </span>
            <input value={v.nama} maxLength={200} onChange={set('nama')} />
          </label>
          <label>
            <span>
              Kategori<b aria-hidden="true"> *</b>
            </span>
            <select value={v.kategori} required onChange={set('kategori')}>
              <option value="" disabled>
                Pilih kategori
              </option>
              <OpsiDaftar daftar={KATEGORI} lama={item?.kategori ?? v.kategori} />
            </select>
          </label>
          <label>
            <span>Nomor</span>
            <input value={v.nomor} maxLength={100} onChange={set('nomor')} />
          </label>
          <label>
            <span>Penerbit</span>
            <input value={v.penerbit} maxLength={200} onChange={set('penerbit')} />
          </label>
          <label>
            <span>Tanggal terbit</span>
            <input
              type="date"
              min="1950-01-01"
              max="2100-12-31"
              value={v.tanggalTerbit}
              onChange={set('tanggalTerbit')}
            />
          </label>
          <label>
            <span>Berlaku sampai</span>
            <input
              type="date"
              min="1950-01-01"
              max="2100-12-31"
              value={v.berlakuSampai}
              onChange={set('berlakuSampai')}
            />
            <small>Kosongkan bila tanpa batas.</small>
          </label>
          <label className="sdl-sumda__wide">
            <span>Catatan</span>
            <textarea rows={2} maxLength={1000} value={v.catatan} onChange={set('catatan')} />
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
