import { useState, type FormEvent } from 'react'
import { hariIniWib } from '../cuti'
import { showToast } from '../../umum/UIFeedback'
import { Shade, OpsiDaftar, tgl } from '../SumdaBersama'
import type { Aset, Entri } from './tipe'
import { useOpsiAset, api, enc } from './api'
import { JENIS } from './konstanta'

export function FormEntri({
  a,
  entri,
  onClose,
  onSaved,
}: {
  a: Aset
  entri: Entri[]
  onClose: () => void
  onSaved: () => void
}) {
  const opsi = useOpsiAset()
  const [v, setV] = useState({
    tanggal: hariIniWib(),
    jenis: 'RUTIN',
    uraian: '',
    pelaksana: '',
    kondisi: a.kondisi,
    jadwalBerikutnya: '',
    koreksiDari: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (v.jenis === 'RUTIN' && !v.jadwalBerikutnya) return setError('Pemeliharaan rutin wajib punya jadwal berikutnya.')
    setBusy(true)
    setError('')
    try {
      await api(`/aset/${enc(a.id)}/pemeliharaan`, 'POST', {
        ...v,
        koreksiDari: v.koreksiDari || null,
        version: a.version,
      })
      showToast('Pemeliharaan dicatat.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Catat pemeliharaan" busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">INVENTARIS &amp; BMN</span>
          <h2>Catat pemeliharaan</h2>
          <p>Kondisi dan jadwal aset ikut diperbarui. Entri tidak bisa diubah; salah catat → buat entri koreksi.</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <label>
            <span>
              Tanggal<b aria-hidden="true"> *</b>
            </span>
            <input type="date" min="2000-01-01" max={hariIniWib()} value={v.tanggal} onChange={set('tanggal')} />
          </label>
          <label>
            <span>
              Jenis<b aria-hidden="true"> *</b>
            </span>
            <select value={v.jenis} onChange={set('jenis')}>
              {Object.entries(JENIS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="sdl-sumda__wide">
            <span>
              Uraian<b aria-hidden="true"> *</b>
            </span>
            <textarea rows={2} maxLength={1000} value={v.uraian} onChange={set('uraian')} />
          </label>
          <label>
            <span>Pelaksana</span>
            <input value={v.pelaksana} maxLength={200} onChange={set('pelaksana')} />
          </label>
          <label>
            <span>
              Kondisi sesudahnya<b aria-hidden="true"> *</b>
            </span>
            <select value={v.kondisi} required onChange={set('kondisi')}>
              <OpsiDaftar daftar={opsi.kondisi} lama={a.kondisi} />
            </select>
          </label>
          <label>
            <span>Jadwal berikutnya{v.jenis === 'RUTIN' && <b aria-hidden="true"> *</b>}</span>
            <input
              type="date"
              min={v.tanggal}
              max="2100-12-31"
              value={v.jadwalBerikutnya}
              onChange={set('jadwalBerikutnya')}
            />
          </label>
          {entri.length > 0 && (
            <label>
              <span>Koreksi atas entri</span>
              <select value={v.koreksiDari} onChange={set('koreksiDari')}>
                <option value="">— bukan koreksi —</option>
                {entri.map((e) => (
                  <option key={e.id} value={e.id}>
                    {tgl(e.tanggal)} · {JENIS[e.jenis]} · {e.uraian.slice(0, 30)}
                  </option>
                ))}
              </select>
            </label>
          )}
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
            Simpan
          </button>
        </footer>
      </form>
    </Shade>
  )
}
