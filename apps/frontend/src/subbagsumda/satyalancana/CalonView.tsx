import { useState, useEffect, useCallback, useMemo } from 'react'
import { TidakTersedia, unduhCsv as unduhCsvSumda, labelNomor, tgl } from '../SumdaBersama'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { Hak, Kategori, Calon, Awal } from './tipe'
import { api, ERRORS } from './api'
import { JENIS, DASAR } from './konstanta'
import { angka } from './format'
import { FormSl } from './FormSl'

export function CalonView({ onLost, hak }: { onLost: () => void; hak: Hak | null }) {
  const tahunIni = hak?.tahunIni ?? new Date().getFullYear()
  const [tahun, setTahun] = useState<number | null>(null)
  const [kategori, setKategori] = useState<Kategori | ''>('baru')
  const [jenis, setJenis] = useState('')
  const [q, setQ] = useState('')
  const [cari, setCari] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(25)
  const [data, setData] = useState<Calon | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [catat, setCatat] = useState<Awal | null>(null)
  const t = tahun ?? tahunIni
  useEffect(() => {
    const h = setTimeout(() => setCari(q.trim()), 300)
    return () => clearTimeout(h)
  }, [q])
  useEffect(() => {
    setPage(1)
  }, [tahun, kategori, jenis, cari, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (tahun) p.set('tahun', String(tahun))
    if (kategori) p.set('kategori', kategori)
    if (jenis) p.set('jenis', jenis)
    if (cari) p.set('q', cari)
    try {
      setData(await api<Calon>(`/satyalancana/calon?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [tahun, kategori, jenis, cari, page, size, onLost])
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
  const hitung = (k: Kategori) =>
    data ? (jenis ? [Number(jenis)] : JENIS).reduce((s, j) => s + (data.ringkas[j]?.[k] ?? 0), 0) : null
  const nBaru = hitung('baru')
  const nTg = hitung('tertunggak')
  async function unduh() {
    setBusy(true)
    const p = new URLSearchParams()
    p.set('tahun', String(t))
    if (kategori) p.set('kategori', kategori)
    if (jenis) p.set('jenis', jenis)
    try {
      await unduhCsvSumda('satyalancana-calon', `?${p}`, ERRORS)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const kelola = hak?.canManage === true
  const kolom = kelola ? 7 : 6
  const pill = (k: Kategori | '', label: string, n: number | null) => (
    <button
      type="button"
      className={kategori === k ? 'is-on' : ''}
      aria-pressed={kategori === k}
      onClick={() => setKategori(k)}
    >
      {label}
      <span>{n === null ? '–' : angka(n)}</span>
    </button>
  )
  return (
    <>
      <div className="sdl-sumda__tabs sdl-kgb__status" role="group" aria-label="Saring kategori calon">
        {pill('baru', 'Baru', nBaru)}
        {pill('tertunggak', 'Tertunggak', nTg)}
        {pill('', 'Semua', nBaru === null || nTg === null ? null : nBaru + nTg)}
      </div>
      <div className="sdl-sumda__toolbar">
        <label>
          <span className="sdl-sumda__sr">Tahun penganugerahan</span>
          <select value={t} onChange={(e) => setTahun(Number(e.target.value))}>
            {Array.from({ length: 7 }, (_, i) => tahunIni - 1 + i).map((y) => (
              <option key={y} value={y}>
                Per 1 Juli {y}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Jenis</span>
          <select value={jenis} onChange={(e) => setJenis(e.target.value)}>
            <option value="">Semua jenis</option>
            {JENIS.map((j) => (
              <option key={j} value={j}>
                SL {j} tahun
              </option>
            ))}
          </select>
        </label>
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari personel</span>
          <input
            type="search"
            value={q}
            maxLength={100}
            placeholder="Cari nama, NRP, atau NIP"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <span className="sdl-sumda__grow" />
        {hak?.canExport && (
          <button type="button" className="btn" disabled={busy} onClick={() => void unduh()}>
            {busy ? 'Mengunduh…' : 'Unduh CSV'}
          </button>
        )}
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      {data && (data.ringkas.belumAdaTmt ?? 0) > 0 && (
        <p className="sdl-sumda__notice sdl-sl__catatan" role="status">
          <strong>{angka(data.ringkas.belumAdaTmt ?? 0)} personel Polri Aktif</strong> belum punya TMT pangkat pertama
          maupun TMT MDS di Master Personel, sehingga belum bisa dihitung. Lengkapi di Master Personel.
        </p>
      )}
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-sl__calon">
            <caption className="sdl-sumda__sr">Calon Satyalancana per 1 Juli {t}</caption>
            <thead>
              <tr>
                <th scope="col">Personel</th>
                <th scope="col">Pangkat</th>
                <th scope="col">Jenis</th>
                <th scope="col">Dasar hitung</th>
                <th scope="col" className="is-num">
                  Memenuhi
                </th>
                <th scope="col">Kategori</th>
                {kelola && (
                  <th scope="col">
                    <span className="sdl-sumda__sr">Aksi</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={kolom} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={kolom} className="sdl-sumda__empty">
                    <strong>Tidak ada calon yang cocok.</strong>
                    {kategori === 'baru' && <span>Coba kategori Tertunggak atau Semua.</span>}
                  </td>
                </tr>
              ) : (
                data.items.map((x) => (
                  <tr key={`${x.personel.id}-${x.jenis}`}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{x.personel.nama}</strong>
                        <span className="sdl-sumda__mono">
                          {labelNomor(x.personel)}
                          {x.personel.bagian ? ` · ${x.personel.bagian}` : ''}
                        </span>
                      </div>
                    </td>
                    <td>{x.personel.pangkatLabel || x.personel.pangkat || '—'}</td>
                    <td className="sdl-sl__jenis">
                      <strong>SL {x.jenis}</strong>
                    </td>
                    <td>
                      <span className="sdl-sumda__mono">{tgl(x.tanggalDasar)}</span>
                      <small>
                        {DASAR[x.dasar]} · {x.masaDinasTahun} th per 1 Juli
                      </small>
                    </td>
                    <td className="is-num sdl-sumda__mono">{tgl(x.tanggalMemenuhi)}</td>
                    <td>
                      <span
                        className={x.kategori === 'baru' ? 'sdl-sumda__status is-aktif' : 'sdl-sumda__tahap is-h-30'}
                      >
                        {x.kategori === 'baru' ? 'Baru' : 'Tertunggak'}
                      </span>
                      {x.jenisLebihTinggiAda && (
                        <span
                          className="sdl-sumda__flag"
                          title="Kolom SL jenis lebih tinggi sudah terisi di Master; periksa kolom SL Master."
                        >
                          SL lebih tinggi sudah ada
                        </span>
                      )}
                      {x.pensiunSebelumPatokan && (
                        <span className="sdl-sumda__flag" title={`Pensiun ${tgl(x.tanggalPensiun)}`}>
                          Pensiun sebelum 1 Juli
                        </span>
                      )}
                    </td>
                    {kelola && (
                      <td className="sdl-kgb__aksi">
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Catat penerimaan SL ${x.jenis} ${x.personel.nama}`}
                          onClick={() =>
                            setCatat({ personel: x.personel, jenis: x.jenis, tanggalDasar: x.tanggalDasar })
                          }
                        >
                          Catat penerimaan
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="calon" />
      </div>
      <p className="sdl-sumda__rule">
        Calon dihitung dari Master Personel untuk personel Polri Aktif: dasar hitung = TMT MDS bila terisi, selain itu
        TMT pangkat pertama. Memenuhi jenis N bila dasar + N tahun jatuh paling lambat 1 Juli {t}, kolom SL N di Master
        masih kosong, dan belum ada catatan Kep di register. "Baru" = baru memenuhi tahun ini; "Tertunggak" = sudah
        memenuhi sejak tahun sebelumnya. Syarat lain (mis. bebas hukuman disiplin) dinilai petugas.
      </p>
      {catat && (
        <FormSl
          awal={catat}
          onClose={() => setCatat(null)}
          onSaved={() => {
            setCatat(null)
            void load()
          }}
        />
      )}
    </>
  )
}
