import { useState, useEffect, useMemo, useCallback } from 'react'
import { TidakTersedia, tgl, labelNomor } from '../SumdaBersama'
import { type PagerState, Pager } from '../../umum/Pagination'
import { showToast } from '../../umum/UIFeedback'
import type { Hak, DaftarBerkas } from './tipe'
import { api, unduhCsv } from './api'
import { geserPeriode, angka } from './format'
import { BerkasDialog } from './BerkasDialog'
import { BukaManual } from './BukaManual'

export function BerkasView({ onLost, hak }: { onLost: () => void; hak: Hak | null }) {
  const [periode, setPeriode] = useState('')
  const [golongan, setGolongan] = useState('')
  const [kelengkapan, setKelengkapan] = useState('')
  const [q, setQ] = useState('')
  const [cari, setCari] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<DaftarBerkas | null>(null)
  const [bawaan, setBawaan] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [buka, setBuka] = useState<{ id: string; nama: string } | null>(null)
  const [manual, setManual] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setCari(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])
  useEffect(() => {
    setPage(1)
  }, [periode, golongan, kelengkapan, cari, size])
  const filter = useMemo(() => {
    const p = new URLSearchParams()
    if (periode) p.set('periode', periode)
    if (golongan) p.set('golongan', golongan)
    if (kelengkapan) p.set('kelengkapan', kelengkapan)
    return p
  }, [periode, golongan, kelengkapan])
  const load = useCallback(async () => {
    const p = new URLSearchParams(filter)
    if (cari) p.set('q', cari)
    p.set('page', String(page))
    p.set('size', String(size))
    try {
      const d = await api<DaftarBerkas>(`/ukp/berkas?${p}`)
      setData(d)
      setError('')
      if (!periode) setBawaan(d.periode)
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [filter, cari, page, size, periode, onLost])
  useEffect(() => {
    void load()
  }, [load])
  const pager = useMemo(
    () =>
      ({
        total: data?.total ?? 0,
        size,
        page,
        pageCount: Math.max(1, Math.ceil((data?.total ?? 0) / size)),
        start: (page - 1) * size,
        setSize,
        setPage,
      }) as PagerState,
    [data, size, page],
  )
  const aktif = periode || bawaan
  const pilihan = bawaan ? [-2, -1, 0, 1, 2, 3].map((n) => geserPeriode(bawaan, n)) : []
  async function unduh() {
    setBusy(true)
    const p = new URLSearchParams(filter)
    if (!periode && aktif) p.set('periode', aktif)
    try {
      await unduhCsv('ukp-berkas', p.size ? `?${p}` : '')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const r = data?.ringkasan
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label>
          <span className="sdl-sumda__sr">Periode UKP</span>
          <select
            value={aktif}
            onChange={(e) => setPeriode(e.target.value === bawaan ? '' : e.target.value)}
            disabled={!bawaan}
          >
            {pilihan.map((p) => (
              <option key={p} value={p}>
                Periode {tgl(p)}
                {p === bawaan ? ' (berikutnya)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Golongan</span>
          <select value={golongan} onChange={(e) => setGolongan(e.target.value)}>
            <option value="">Perwira dan bintara</option>
            <option value="perwira">Perwira</option>
            <option value="bintara">Bintara</option>
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Kelengkapan</span>
          <select value={kelengkapan} onChange={(e) => setKelengkapan(e.target.value)}>
            <option value="">Semua kelengkapan</option>
            <option value="belum">Belum lengkap</option>
            <option value="lengkap">Lengkap</option>
          </select>
        </label>
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari nama, NRP, atau NIP</span>
          <input
            type="search"
            value={q}
            maxLength={100}
            placeholder="Cari nama, NRP, atau NIP"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <span className="sdl-sumda__grow" />
        {hak?.ubahBerkas && (
          <button type="button" className="btn" disabled={!aktif} onClick={() => setManual(true)}>
            Buka checklist lain
          </button>
        )}
        {hak?.eksporBerkas && (
          <button type="button" className="btn" disabled={busy || !aktif} onClick={() => void unduh()}>
            {busy ? 'Mengunduh…' : 'Unduh CSV'}
          </button>
        )}
      </div>
      {r && (
        <p className="sdl-ukp__ringkas">
          Periode <span className="sdl-sumda__mono">{tgl(data!.periode)}</span>: <strong>{angka(r.calon)}</strong> calon
          · <strong>{angka(r.lengkap)}</strong> berkas lengkap ·{' '}
          <strong className={r.belum ? 'is-perhatian' : ''}>{angka(r.belum)}</strong> belum lengkap
          {r.terlewat > 0 && (
            <> · {angka(r.terlewat)} calon dari periode sebelumnya yang belum naik pangkat tidak ikut daftar ini</>
          )}
        </p>
      )}
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table">
            <thead>
              <tr>
                <th>Personel</th>
                <th>Pangkat</th>
                <th>Dasar</th>
                <th className="is-num">Ada</th>
                <th className="is-num">Belum</th>
                <th className="is-num">Belum diisi</th>
                <th>Kelengkapan</th>
                <th>
                  <span className="sdl-sumda__sr">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={8} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="sdl-sumda__empty">
                    <strong>Tidak ada calon UKP untuk periode ini.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((c) => (
                  <tr key={c.personel.id}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{c.personel.nama}</strong>
                        <span className="sdl-sumda__mono">
                          {labelNomor(c.personel)}
                          {c.personel.bagian ? ` · ${c.personel.bagian}` : ''}
                        </span>
                      </div>
                    </td>
                    <td>
                      {c.personel.pangkatLabel}
                      <small className="sdl-sumda__muted"> · {c.golongan === 'perwira' ? 'Perwira' : 'Bintara'}</small>
                    </td>
                    <td>
                      {c.sumber === 'manual' ? (
                        'Dibuka manual'
                      ) : (
                        <>
                          Prediksi <span className="sdl-sumda__mono">{c.tmtPrediksi ? tgl(c.tmtPrediksi) : ''}</span>
                        </>
                      )}
                    </td>
                    <td className="is-num sdl-sumda__mono">{c.ringkas.ada}</td>
                    <td className="is-num sdl-sumda__mono">
                      {c.ringkas.belum || <span className="sdl-sumda__muted">0</span>}
                    </td>
                    <td className="is-num sdl-sumda__mono">
                      {c.ringkas.kosong || <span className="sdl-sumda__muted">0</span>}
                    </td>
                    <td className={c.ringkas.lengkap ? '' : 'sdl-ukp__ket'}>
                      {c.ringkas.lengkap ? 'Lengkap' : 'Belum lengkap'}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setBuka({ id: c.personel.id, nama: c.personel.nama })}
                      >
                        {hak?.ubahBerkas ? 'Periksa' : 'Lihat'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="calon" />
      </div>
      <p className="sdl-sumda__rule">
        Calon = perwira dan bintara Polri Aktif yang tanggal UKP prediksinya jatuh di periode ini (bintara: reguler atau
        dengan percepatan), ditambah checklist yang dibuka manual. Daftar ini hanya mencatat kelengkapan; berkasnya
        tetap di SIPP. Butir 12 (beladiri) hanya untuk PAMA.
      </p>
      {buka && aktif && (
        <BerkasDialog
          id={buka.id}
          nama={buka.nama}
          periode={aktif}
          bolehUbah={hak?.ubahBerkas === true}
          onClose={() => setBuka(null)}
          onSaved={() => {
            setBuka(null)
            showToast('Checklist berkas disimpan.')
            void load()
          }}
          onConflict={() => void load()}
        />
      )}
      {manual && aktif && (
        <BukaManual
          periode={aktif}
          onClose={() => setManual(false)}
          onPilih={(p) => {
            setManual(false)
            setBuka(p)
          }}
        />
      )}
    </>
  )
}
