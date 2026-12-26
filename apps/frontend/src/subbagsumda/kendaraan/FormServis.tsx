import { useState, type FormEvent } from 'react'
import { hariIniWib } from '../SumdaCuti'
import { showToast } from '../../umum/UIFeedback'
import { Shade, tgl } from '../SumdaBersama'
import type { Kendaraan, Servis } from './tipe'
import { api, enc } from './api'
import { JENIS_SERVIS, KONDISI } from './konstanta'

export function FormServis({
  k,
  servis,
  onClose,
  onSaved,
  onReload,
}: {
  k: Kendaraan
  servis: Servis[]
  onClose: () => void
  onSaved: () => void
  onReload: () => void
}) {
  const hari = hariIniWib()
  const [v, setV] = useState({
    tanggal: hari,
    jenis: 'RUTIN',
    uraian: '',
    pelaksana: '',
    km: '',
    kondisi: k.kondisi,
    jadwalBerikutnya: '',
    koreksiDari: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (key: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((s) => ({ ...s, [key]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!v.tanggal || v.tanggal > hari) return setError('Tanggal servis wajib diisi dan tidak boleh di masa depan.')
    if ([...v.uraian.trim()].length < 3) return setError('Uraian minimal 3 karakter.')
    if (v.jenis === 'RUTIN' && !v.jadwalBerikutnya)
      return setError('Servis rutin wajib punya jadwal servis berikutnya.')
    if (v.jadwalBerikutnya && v.jadwalBerikutnya <= v.tanggal)
      return setError('Jadwal berikutnya harus setelah tanggal servis.')
    setBusy(true)
    setError('')
    try {
      await api(`/kendaraan/${enc(k.id)}/servis`, 'POST', {
        ...v,
        km: v.km.trim() ? Number(v.km) : null,
        jadwalBerikutnya: v.jadwalBerikutnya || null,
        koreksiDari: v.koreksiDari || null,
        version: k.version,
      })
      showToast('Servis dicatat.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
      onReload()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Catat servis" busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">KENDARAAN DINAS</span>
          <h2>Catat servis</h2>
          <p>
            Kondisi dan jadwal servis kendaraan ikut diperbarui. Entri tidak bisa diubah; salah catat → buat entri
            koreksi.
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <label>
            <span>
              Tanggal<b aria-hidden="true"> *</b>
            </span>
            <input type="date" min="2000-01-01" max={hari} value={v.tanggal} onChange={set('tanggal')} />
          </label>
          <label>
            <span>
              Jenis<b aria-hidden="true"> *</b>
            </span>
            <select value={v.jenis} onChange={set('jenis')}>
              {Object.entries(JENIS_SERVIS).map(([key, l]) => (
                <option key={key} value={key}>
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
            <span>Bengkel / pelaksana</span>
            <input value={v.pelaksana} maxLength={200} onChange={set('pelaksana')} />
          </label>
          <label>
            <span>Kilometer</span>
            <input type="number" min={0} max={9999999} value={v.km} onChange={set('km')} />
          </label>
          <label>
            <span>
              Kondisi sesudahnya<b aria-hidden="true"> *</b>
            </span>
            <select value={v.kondisi} onChange={set('kondisi')}>
              {KONDISI.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Jadwal servis berikutnya{v.jenis === 'RUTIN' && <b aria-hidden="true"> *</b>}</span>
            <input
              type="date"
              min={v.tanggal}
              max="2100-12-31"
              value={v.jadwalBerikutnya}
              onChange={set('jadwalBerikutnya')}
            />
          </label>
          {servis.length > 0 && (
            <label>
              <span>Koreksi atas entri</span>
              <select value={v.koreksiDari} onChange={set('koreksiDari')}>
                <option value="">— bukan koreksi —</option>
                {servis.map((e) => (
                  <option key={e.id} value={e.id}>
                    {tgl(e.tanggal)} · {JENIS_SERVIS[e.jenis] ?? e.jenis} · {e.uraian.slice(0, 30)}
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
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
