import { useState, type FormEvent } from 'react'
import { hariIniWib } from '../SumdaCuti'
import { MAKS_PDF, Shade, tgl, CariPersonel, type PersonelCari, labelNomor } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Kendaraan, EntriPemegang, Opsi } from './tipe'
import { ERRORS_KENDARAAN, namaAman, api, enc } from './api'
import { teksPemegang } from './Komponen'
import { ASAL } from './konstanta'

export function FormSerahTerima({
  k,
  entri,
  opsi,
  onClose,
  onSaved,
  onReload,
}: {
  k: Kendaraan
  entri: EntriPemegang[]
  opsi: Opsi
  onClose: () => void
  onSaved: () => void
  onReload: () => void
}) {
  const hari = hariIniWib()
  const terakhir = entri.length ? entri[entri.length - 1] : null
  const [koreksi, setKoreksi] = useState(false)
  const [tanggal, setTanggal] = useState(hari)
  const [pg, setPg] = useState<{ id: string; label: string } | null>(null)
  const [pgTeks, setPgTeks] = useState('')
  const [jabatan, setJabatan] = useState('')
  const [subsatker, setSubsatker] = useState(k.subsatker)
  const [luar, setLuar] = useState(k.luarSatker)
  const [catatan, setCatatan] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!tanggal || tanggal > hari) return setError('Tanggal serah terima wajib diisi dan tidak boleh di masa depan.')
    if (!pg && !pgTeks.trim()) return setError('Pilih personel pemegang baru atau tulis namanya.')
    if (!file) return setError('Lampirkan BA serah terima (PDF).')
    if (file.size > MAKS_PDF) return setError(ERRORS_KENDARAAN.file_too_large)
    const data = {
      tanggal,
      pemegangPersonelId: pg?.id ?? null,
      pemegangTeks: pg ? '' : pgTeks.trim(),
      pemegangJabatan: jabatan.trim(),
      subsatker,
      luarSatker: luar,
      catatan: catatan.trim(),
      koreksiDari: koreksi && terakhir ? terakhir.id : null,
      version: k.version,
    }
    const fd = new FormData()
    fd.append('data', JSON.stringify(data))
    fd.append('file', file, namaAman(file))
    setBusy(true)
    setError('')
    try {
      await api(`/kendaraan/${enc(k.id)}/serah-terima`, 'POST', fd)
      showToast(koreksi ? 'Koreksi serah terima dicatat.' : 'Serah terima dicatat.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
      onReload()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Serah terima kendaraan" busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">KENDARAAN DINAS</span>
          <h2>{koreksi ? 'Koreksi serah terima terakhir' : 'Serah terima kendaraan'}</h2>
          <p>
            Pemegang sekarang: <strong>{teksPemegang(k.pemegang) || 'belum ada'}</strong>. Entri tidak bisa diubah atau
            dihapus; salah catat → koreksi entri terakhir dengan BA koreksi.
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          {terakhir && (
            <label className="sdl-sumda__check sdl-sumda__wide">
              <input type="checkbox" checked={koreksi} onChange={(e) => setKoreksi(e.target.checked)} />
              Koreksi entri terakhir ({ASAL[terakhir.asal] ?? terakhir.asal}
              {terakhir.tanggal ? `, ${tgl(terakhir.tanggal)}` : ''}) — menggantikan pemegang sekarang
            </label>
          )}
          <label>
            <span>
              Tanggal serah terima<b aria-hidden="true"> *</b>
            </span>
            <input
              type="date"
              min="2000-01-01"
              max={hari}
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
            />
          </label>
          <label>
            <span>Jabatan pemegang baru</span>
            <input value={jabatan} maxLength={200} onChange={(e) => setJabatan(e.target.value)} />
          </label>
          <label className="sdl-sumda__wide">
            <span>
              Pemegang baru<b aria-hidden="true"> *</b>
            </span>
            {pg ? (
              <div className="sdl-karier__picked">
                <span>
                  <strong>{pg.label}</strong>
                </span>
                <button type="button" className="btn" onClick={() => setPg(null)}>
                  Ganti
                </button>
              </div>
            ) : (
              <>
                <CariPersonel
                  statusAktif
                  onPilih={(p: PersonelCari) => {
                    setPg({ id: p.id, label: `${p.nama} · ${labelNomor(p)}` })
                    setPgTeks('')
                  }}
                />
                <input
                  value={pgTeks}
                  maxLength={200}
                  placeholder="…atau tulis nama bila di luar satker / belum ada di Master Personel"
                  onChange={(e) => setPgTeks(e.target.value)}
                />
              </>
            )}
          </label>
          <label>
            <span>Subsatker</span>
            <input
              value={subsatker}
              maxLength={120}
              list="kendaraan-subsatker-st"
              onChange={(e) => setSubsatker(e.target.value)}
            />
            <datalist id="kendaraan-subsatker-st">
              {opsi.subsatker.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
          <label className="sdl-sumda__check">
            <input type="checkbox" checked={luar} onChange={(e) => setLuar(e.target.checked)} /> Luar Satker
          </label>
          <label className="sdl-sumda__wide">
            <span>Catatan</span>
            <textarea rows={2} maxLength={1000} value={catatan} onChange={(e) => setCatatan(e.target.value)} />
          </label>
          <label className="sdl-sumda__wide">
            <span>
              BA serah terima (PDF, maks. 5 MB)<b aria-hidden="true"> *</b>
            </span>
            <input type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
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
            {busy ? 'Menyimpan…' : 'Simpan serah terima'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
