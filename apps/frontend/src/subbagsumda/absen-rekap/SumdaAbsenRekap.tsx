import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, ApiError } from '../SumdaBersama'
import type { Arsip, Jenis, Respons } from './tipe'
import { api, unduh } from './api'
import { labelPeriode, waktu } from './format'
import { JENIS } from './konstanta'
import { PerBagian, type DPerBagian } from './PerBagian'
import { PerPangkat, type DPerPangkat, DspGolongan } from './PerPangkat'
import { Detail, type DDetail } from './Detail'
import { Jabatan, type DJabatan } from './Jabatan'
import { Polwan, type DPolwan } from './Polwan'
import { CATATAN } from './Tabel'
import '../SumdaAbsenRekap.css'

export default function SumdaAbsenRekap({
  kelola,
  periodeAwal,
  onLost,
}: {
  kelola: boolean
  periodeAwal: string
  onLost: () => void
}) {
  const [arsip, setArsip] = useState<Arsip[]>([])
  const [pilihan, setPilihan] = useState(periodeAwal)
  const [jenis, setJenis] = useState<Jenis>('perbagian')
  const [res, setRes] = useState<Respons<unknown> | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [muatUlang, setMuatUlang] = useState(0)
  const [periode, versiStr] = pilihan.split('@')
  const versi = versiStr ? Number(versiStr) : null
  const gagal = useCallback(
    (e: unknown) => {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    },
    [onLost],
  )
  useEffect(() => {
    api<{ items: Arsip[] }>('/absen/tutup-buku')
      .then((d) => setArsip(d.items))
      .catch(gagal)
  }, [gagal])
  useEffect(() => {
    let batal = false
    setRes(null)
    const q = new URLSearchParams({ jenis })
    if (periode) q.set('periode', periode)
    if (versi) q.set('versi', String(versi))
    api<Respons<unknown>>(`/absen/rekap?${q}`)
      .then((d) => {
        if (!batal) {
          setRes(d)
          setError('')
        }
      })
      .catch((e) => {
        if (!batal) {
          if (e instanceof ApiError && e.code === 'arsip_tidak_ada') setPilihan('')
          gagal(e)
        }
      })
    return () => {
      batal = true
    }
  }, [jenis, periode, versi, gagal, muatUlang])
  async function klikUnduh() {
    setBusy(true)
    try {
      await unduh(periode, versi)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const dariArsip = arsip.find((a) => a.periode === periode && (versi ? a.versi === versi : a.aktif))
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-absen__pilih">
          <span className="sdl-sumda__sr">Periode</span>
          <select value={pilihan} onChange={(e) => setPilihan(e.target.value)}>
            <option value="">Hari ini (data berjalan)</option>
            {arsip.map((a) => (
              <option key={`${a.periode}@${a.versi}`} value={a.aktif ? a.periode : `${a.periode}@${a.versi}`}>
                {labelPeriode(a.periode)} · v{a.versi}
                {a.aktif ? '' : ' (diganti)'}
              </option>
            ))}
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" disabled={busy} onClick={() => void klikUnduh()}>
          {busy ? 'Mengunduh…' : periode ? 'Unduh arsip (.xlsx)' : 'Unduh rekap (.xlsx)'}
        </button>
      </div>
      <nav className="sdl-rekap__jenis" aria-label="Jenis rekap">
        {JENIS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={jenis === k ? 'is-on' : ''}
            aria-pressed={jenis === k}
            onClick={() => setJenis(k)}
          >
            {label}
          </button>
        ))}
      </nav>
      <p className="sdl-absen__ringkas" aria-live="polite">
        {!res ? (
          <span>Memuat…</span>
        ) : res.sumber === 'hari_ini' ? (
          <span>
            Dihitung dari nominatif hari ini, <b>{waktu(res.dihitungAt)}</b>. Angka berubah mengikuti Master Personel
            dan formasi.
          </span>
        ) : (
          <span>
            Arsip <b>{labelPeriode(res.periode!)}</b> versi <b>{res.versi}</b>
            {res.aktif ? '' : ' (sudah diganti)'}, ditutup <b>{waktu(res.dihitungAt)}</b>
            {dariArsip && <> oleh {dariArsip.ditutupOleh.nama}</>}. Angka beku, tidak ikut berubah.
          </span>
        )}
      </p>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      {res && res.jenis === jenis && (
        <div className="panel table-panel">
          {jenis === 'perbagian' ? (
            <PerBagian d={res.data as DPerBagian} />
          ) : jenis === 'perpangkat' ? (
            <PerPangkat d={res.data as DPerPangkat} />
          ) : jenis === 'detail' ? (
            <Detail d={res.data as DDetail} />
          ) : jenis === 'jabatan' ? (
            <Jabatan d={res.data as DJabatan} />
          ) : (
            <Polwan d={res.data as DPolwan} />
          )}
        </div>
      )}
      {jenis === 'perpangkat' && !periode && (
        <DspGolongan kelola={kelola} onLost={onLost} onSaved={() => setMuatUlang((x) => x + 1)} />
      )}
      <p className="sdl-sumda__rule">{CATATAN[jenis]}</p>
    </>
  )
}
