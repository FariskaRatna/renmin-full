import { useState, useCallback, useEffect, type FormEvent } from 'react'
import { ApiError, Shade, tgl } from '../SumdaBersama'
import type { DetailBerkas, StatusBerkas } from './tipe'
import { api } from './api'
import { STATUS_BERKAS } from './konstanta'

export function BerkasDialog({
  id,
  nama,
  periode,
  bolehUbah,
  onClose,
  onSaved,
  onConflict,
}: {
  id: string
  nama: string
  periode: string
  bolehUbah: boolean
  onClose: () => void
  onSaved: () => void
  onConflict: () => void
}) {
  const [d, setD] = useState<DetailBerkas | null>(null)
  const [v, setV] = useState<Record<string, { status: StatusBerkas; catatan: string }>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const muat = useCallback(() => {
    api<{ item: DetailBerkas }>(`/ukp/berkas/${encodeURIComponent(id)}?periode=${periode}`)
      .then((r) => {
        setD(r.item)
        setV(Object.fromEntries(r.item.items.map((i) => [i.kode, { status: i.status, catatan: i.catatan }])))
        setError('')
      })
      .catch((e) => setError((e as Error).message))
  }, [id, periode])
  useEffect(() => {
    muat()
  }, [muat])
  const ubah = d
    ? d.items.filter(
        (i) =>
          !i.terkunci &&
          v[i.kode] &&
          v[i.kode].status !== '' &&
          (v[i.kode].status !== i.status || v[i.kode].catatan.trim() !== i.catatan),
      )
    : []
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!d || busy || ubah.length === 0) return
    setBusy(true)
    setError('')
    try {
      await api(`/ukp/berkas/${encodeURIComponent(id)}?periode=${periode}`, 'PUT', {
        items: ubah.map((i) => ({ kode: i.kode, status: v[i.kode].status, catatan: v[i.kode].catatan.trim() })),
        version: d.version,
      })
      onSaved()
    } catch (err) {
      setError((err as Error).message)
      if (err instanceof ApiError && err.code === 'version_conflict') {
        muat()
        onConflict()
      }
    } finally {
      setBusy(false)
    }
  }
  const set = (kode: string, x: Partial<{ status: StatusBerkas; catatan: string }>) =>
    setV((o) => ({ ...o, [kode]: { ...o[kode], ...x } }))
  return (
    <Shade onClose={onClose} label={`Berkas UKP ${nama}`} busy={busy}>
      <form className="sdl-sumda__form sdl-ukp__berkas" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">BERKAS UKP · PERIODE {tgl(periode).toUpperCase()}</span>
          <h2>{nama}</h2>
          {d && (
            <p>
              {d.personel.pangkatLabel} · {d.golongan === 'perwira' ? 'Perwira' : 'Bintara'}
              {d.pangkat !== d.personel.pangkat && <> · checklist memakai pangkat saat dibuka ({d.pangkat})</>}.{' '}
              {d.items.length} butir
              {d.karierUkp.length > 0 && <> · {d.karierUkp.length} usulan UKP di Karier &amp; Mutasi</>}.
            </p>
          )}
        </header>
        {!d ? (
          <p className="sdl-sumda__muted" aria-live="polite">
            {error ? '' : 'Memuat checklist…'}
          </p>
        ) : (
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table sdl-ukp__checklist">
              <thead>
                <tr>
                  <th scope="col" className="is-num">
                    No
                  </th>
                  <th scope="col">Berkas</th>
                  <th scope="col">Status dan catatan</th>
                </tr>
              </thead>
              <tbody>
                {d.items.map((i, n) => (
                  <tr key={i.kode}>
                    <td className="is-num sdl-sumda__mono">{n + 1}</td>
                    <th scope="row" id={`b-${i.kode}`}>
                      {i.label}
                      {i.terkunci && <small className="sdl-sumda__muted"> Tidak berlaku untuk PAMEN.</small>}
                    </th>
                    <td>
                      {i.terkunci ? (
                        <span className="sdl-sumda__muted">Tidak perlu</span>
                      ) : (
                        <div className="sdl-ukp__status" role="radiogroup" aria-labelledby={`b-${i.kode}`}>
                          {STATUS_BERKAS.map(([s, label]) => (
                            <label key={s} className={v[i.kode]?.status === s ? 'is-on' : undefined}>
                              <input
                                type="radio"
                                name={`s-${i.kode}`}
                                disabled={!bolehUbah}
                                checked={v[i.kode]?.status === s}
                                onChange={() => set(i.kode, { status: s })}
                              />
                              {label}
                            </label>
                          ))}
                        </div>
                      )}
                      {!i.terkunci && (v[i.kode]?.status || v[i.kode]?.catatan) && (
                        <input
                          className="sdl-ukp__catatan-isi"
                          aria-label={`Catatan ${i.label}`}
                          placeholder="Catatan (opsional)"
                          value={v[i.kode]?.catatan ?? ''}
                          maxLength={200}
                          disabled={!bolehUbah}
                          onChange={(e) => set(i.kode, { catatan: e.target.value })}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            {bolehUbah ? 'Batal' : 'Tutup'}
          </button>
          {bolehUbah && (
            <button type="submit" className="btn primary" disabled={busy || ubah.length === 0}>
              {busy ? 'Menyimpan…' : 'Simpan checklist'}
            </button>
          )}
        </footer>
      </form>
    </Shade>
  )
}
