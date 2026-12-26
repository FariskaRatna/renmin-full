import { useState, type FormEvent } from 'react'
import { Shade, ApiError, labelNomor, LampiranPdf } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Kegiatan, PersonelCari, Peserta, Caps, DetailK, Hasil } from './tipe'
import { api, enc } from './api'
import { CariPersonel } from './CariPersonel'
import { HASIL } from './konstanta'

export function SatuIsian({
  judul,
  label,
  tipe,
  awal = '',
  min = 0,
  wajib,
  onClose,
  onSubmit,
}: {
  judul: string
  label: string
  tipe: 'date' | 'textarea'
  awal?: string
  min?: number
  wajib?: boolean
  onClose: () => void
  onSubmit: (v: string) => Promise<void>
}) {
  const [v, setV] = useState(awal)
  const [error, setError] = useState('')
  return (
    <Shade onClose={onClose} label={judul}>
      <form
        className="sdl-sumda__form"
        onSubmit={(e) => {
          e.preventDefault()
          if (wajib && [...v.trim()].length < Math.max(1, min)) {
            setError(min ? `Minimal ${min} karakter.` : `${label} wajib diisi.`)
            return
          }
          void onSubmit(v.trim())
        }}
      >
        <header>
          <span className="sdl-progar__eyebrow">DIKLAT &amp; KOMPETENSI</span>
          <h2>{judul}</h2>
        </header>
        <div className="sdl-progar__fields">
          <label>
            <span>
              {label}
              {wajib && <b aria-hidden="true"> *</b>}
            </span>
            {tipe === 'date' ? (
              <input
                type="date"
                min="2000-01-01"
                max="2100-12-31"
                value={v}
                autoFocus
                onChange={(e) => setV(e.target.value)}
              />
            ) : (
              <textarea rows={3} maxLength={1000} value={v} autoFocus onChange={(e) => setV(e.target.value)} />
            )}
          </label>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Kembali
          </button>
          <button type="submit" className="btn primary">
            Simpan
          </button>
        </footer>
      </form>
    </Shade>
  )
}

export function TambahPeserta({
  k,
  terpilih,
  onClose,
  onDone,
}: {
  k: Kegiatan
  terpilih: string[]
  onClose: () => void
  onDone: () => void
}) {
  const [pilih, setPilih] = useState<PersonelCari[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function simpan() {
    if (!pilih.length) return setError('Pilih minimal satu personel.')
    setBusy(true)
    setError('')
    try {
      await api(`/diklat/${enc(k.id)}/peserta`, 'POST', { personelIds: pilih.map((p) => p.id), version: k.version })
      showToast(`${pilih.length} peserta ditambahkan.`)
      onDone()
    } catch (e) {
      setError((e as Error).message)
      if (e instanceof ApiError && e.code === 'version_conflict') onDone()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Tambah peserta" busy={busy}>
      <div className="sdl-sumda__form">
        <header>
          <span className="sdl-progar__eyebrow">DIKLAT &amp; KOMPETENSI</span>
          <h2>Tambah peserta</h2>
          <p>Hanya personel Aktif. Maks. 50 sekali simpan.</p>
        </header>
        <div className="sdl-progar__fields">
          <label>
            <span>Cari personel</span>
            <CariPersonel
              statusAktif
              multi
              terpilih={[...terpilih, ...pilih.map((p) => p.id)]}
              onPilih={(p) => setPilih((s) => (s.length >= 50 || s.some((x) => x.id === p.id) ? s : [...s, p]))}
            />
          </label>
        </div>
        {pilih.length > 0 && (
          <ul className="sdl-diklat__pilih">
            {pilih.map((p) => (
              <li key={p.id}>
                {p.nama} <span className="sdl-sumda__mono">{labelNomor(p)}</span>
                <button
                  type="button"
                  className="sdl-sumda__link"
                  onClick={() => setPilih((s) => s.filter((x) => x.id !== p.id))}
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => void simpan()}>
            Simpan {pilih.length || ''} peserta
          </button>
        </footer>
      </div>
    </Shade>
  )
}

export function HasilPeserta({
  k,
  p,
  caps,
  userId,
  onClose,
}: {
  k: Kegiatan
  p: Peserta
  caps: Caps | null
  userId: string
  onClose: () => void
}) {
  const [v, setV] = useState({ hasil: p.hasil, nomorSertifikat: p.nomorSertifikat, keterangan: p.keterangan })
  const [cur, setCur] = useState(p)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const muatUlang = async () => {
    const d = await api<DetailK>(`/diklat/${enc(k.id)}`)
    const x = d.peserta.find((y) => y.id === p.id)
    if (x) setCur(x)
  }
  async function simpan(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await api(`/diklat/${enc(k.id)}/peserta/${enc(p.id)}`, 'PATCH', {
        ...v,
        nomorSertifikat: v.hasil === 'Lulus' ? v.nomorSertifikat : '',
        version: cur.version,
      })
      showToast('Hasil disimpan.')
      onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={`Hasil ${p.nama}`} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void simpan(e)}>
        <header>
          <span className="sdl-progar__eyebrow">DIKLAT &amp; KOMPETENSI</span>
          <h2>Hasil · {p.nama}</h2>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <label>
            <span>Hasil</span>
            <select value={v.hasil} onChange={(e) => setV((s) => ({ ...s, hasil: e.target.value as Hasil }))}>
              {HASIL.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </label>
          <label>
            <span>No. sertifikat</span>
            <input
              value={v.hasil === 'Lulus' ? v.nomorSertifikat : ''}
              disabled={v.hasil !== 'Lulus'}
              maxLength={100}
              onChange={(e) => setV((s) => ({ ...s, nomorSertifikat: e.target.value }))}
            />
            <small>Hanya untuk hasil Lulus.</small>
          </label>
          <label className="sdl-sumda__wide">
            <span>Keterangan</span>
            <textarea
              rows={2}
              maxLength={500}
              value={v.keterangan}
              onChange={(e) => setV((s) => ({ ...s, keterangan: e.target.value }))}
            />
          </label>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <LampiranPdf
          judul="Sertifikat peserta"
          items={cur.lampiran}
          urlUnduh={(l) => `/api/v1/subbagsumda/diklat/${enc(k.id)}/peserta/${enc(p.id)}/lampiran/${enc(l.id)}`}
          unggah={async (fd) => {
            await api(`/diklat/${enc(k.id)}/peserta/${enc(p.id)}/lampiran`, 'POST', fd)
            await muatUlang()
          }}
          hapus={async (l) => {
            await api(`/diklat/${enc(k.id)}/peserta/${enc(p.id)}/lampiran/${enc(l.id)}`, 'DELETE')
            await muatUlang()
          }}
          bisaUnggah={Boolean(caps?.canManage)}
          bisaHapus={(l) => Boolean(caps?.canManage && (l.uploadedBy === userId || caps.canArchive))}
        />
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Tutup
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            Simpan hasil
          </button>
        </footer>
      </form>
    </Shade>
  )
}
