import { useState, useEffect, type FormEvent } from 'react'
import { Shade, labelNomor } from '../SumdaBersama'
import type { Karier, PersonelRingkas, Jenis, Nilai } from './tipe'
import { useRanks, useOpsiMaster, api } from './api'
import { FIELD, JENIS_BARU, JENIS } from './konstanta'
import { NilaiFields } from './Komponen'

export function FormPengajuan({ onClose, onSaved }: { onClose: () => void; onSaved: (k: Karier) => void }) {
  const ranks = useRanks()
  const opsi = useOpsiMaster()
  const [cari, setCari] = useState('')
  const [hasil, setHasil] = useState<PersonelRingkas[]>([])
  const [personel, setPersonel] = useState<PersonelRingkas | null>(null)
  const [jenis, setJenis] = useState<Jenis>('UKP')
  const [v, setV] = useState({ nomorReferensi: '', tanggalUsulan: '', tanggalEfektif: '', catatan: '' })
  const [nilai, setNilai] = useState<Nilai>({ pangkat: '', jabatan: '', bagian: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const t = setTimeout(() => {
      const term = cari.trim()
      if (term.length < 2) {
        setHasil([])
        return
      }
      api<{ items: PersonelRingkas[] }>(`/personel?${new URLSearchParams({ q: term, status: 'Aktif', size: '10' })}`)
        .then((r) => setHasil(r.items.slice(0, 10)))
        .catch(() => setHasil([]))
    }, 300)
    return () => clearTimeout(t)
  }, [cari])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!personel) return setError('Pilih personel lebih dulu.')
    if (!v.tanggalUsulan) return setError('Tanggal usulan wajib diisi.')
    setBusy(true)
    setError('')
    try {
      const usulan = Object.fromEntries(FIELD[jenis].map((f) => [f, nilai[f]]))
      const r = await api<{ item: Karier }>('/karier', 'POST', { personelId: personel.id, jenis, ...v, usulan })
      onSaved(r.item)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shade onClose={onClose} label="Buat pengajuan karier" busy={busy}>
      <form onSubmit={(e) => void submit(e)} className="sdl-sumda__form">
        <header>
          <span className="sdl-progar__eyebrow">KARIER &amp; MUTASI</span>
          <h2>Buat pengajuan</h2>
          <p>
            Pengajuan diputuskan Kasubbagsumda. Sebaiknya dicatat operator/staf: pencatat tidak bisa memutus
            pengajuannya sendiri.
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <label className="sdl-sumda__wide">
            <span>
              Personel<b aria-hidden="true"> *</b>
            </span>
            {personel ? (
              <div className="sdl-karier__picked">
                <span>
                  <strong>{personel.nama}</strong> <span className="sdl-sumda__mono">{labelNomor(personel)}</span>
                  <small className="sdl-sumda__sub">
                    {personel.pangkatLabel || '—'} · {personel.jabatan || '—'} · {personel.bagian || '—'}
                  </small>
                </span>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setPersonel(null)
                    setCari('')
                  }}
                >
                  Ganti
                </button>
              </div>
            ) : (
              <>
                <input
                  type="search"
                  value={cari}
                  autoFocus
                  placeholder="Ketik nama, NRP, atau NIP (min. 2 huruf)…"
                  onChange={(e) => setCari(e.target.value)}
                />
                {hasil.length > 0 && (
                  <ul className="sdl-karier__hasil" role="listbox" aria-label="Hasil pencarian personel">
                    {hasil.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected="false"
                          onClick={() => {
                            setPersonel(p)
                            setHasil([])
                          }}
                        >
                          <strong>{p.nama}</strong> <span className="sdl-sumda__mono">{labelNomor(p)}</span>
                          <small>{p.status}</small>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <small>Hanya personel berstatus Aktif.</small>
              </>
            )}
          </label>
          <label>
            <span>
              Jenis pengajuan<b aria-hidden="true"> *</b>
            </span>
            <select
              value={jenis}
              onChange={(e) => {
                setJenis(e.target.value as Jenis)
                setNilai({ pangkat: '', jabatan: '', bagian: '' })
              }}
            >
              {JENIS_BARU.map((j) => (
                <option key={j.key} value={j.key}>
                  {j.label}
                </option>
              ))}
            </select>
            <small>{JENIS.find((j) => j.key === jenis)?.bantuan}</small>
          </label>
          <label>
            <span>No. referensi / SK</span>
            <input
              value={v.nomorReferensi}
              maxLength={100}
              onChange={(e) => setV((s) => ({ ...s, nomorReferensi: e.target.value }))}
            />
          </label>
          <label>
            <span>
              Tanggal usulan<b aria-hidden="true"> *</b>
            </span>
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.tanggalUsulan}
              onChange={(e) => setV((s) => ({ ...s, tanggalUsulan: e.target.value }))}
            />
          </label>
          <label>
            <span>Tanggal efektif (TMT)</span>
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.tanggalEfektif}
              onChange={(e) => setV((s) => ({ ...s, tanggalEfektif: e.target.value }))}
            />
            <small>Wajib saat menandai Selesai.</small>
          </label>
          {personel && (
            <NilaiFields
              jenis={jenis}
              jenisPersonel={personel.jenis}
              v={nilai}
              set={(k, x) => setNilai((s) => ({ ...s, [k]: x }))}
              ranks={ranks}
              opsi={opsi}
            />
          )}
          <label className="sdl-sumda__wide">
            <span>Catatan</span>
            <textarea
              rows={3}
              maxLength={1000}
              value={v.catatan}
              onChange={(e) => setV((s) => ({ ...s, catatan: e.target.value }))}
            />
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
            {busy ? 'Menyimpan…' : 'Simpan pengajuan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
