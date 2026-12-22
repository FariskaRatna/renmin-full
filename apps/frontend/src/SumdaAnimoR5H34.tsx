import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pager, type PagerState } from './PaginationR5H5'
import SumdaAnimoImporR5H34 from './SumdaAnimoImporR5H34'
import { TidakTersedia, makeApi, tgl, unduhCsv as unduhCsvSumda } from './SumdaBersama'
import './ProgarR5H11.css'
import './SumdaPersonelR5H27.css'
import './SumdaR5H34.css'

type Keterangan = 'ok' | 'langsung' | 'tanpa_aturan' | 'data_kurang'
type Kecocokan = 'cocok' | 'belum_di_master' | 'pangkat_berbeda'
type Animo = {
  id: string
  nrp: string
  nama: string
  pangkat: string
  pangkatLabel: string
  jabatan: string
  tmtPangkat: string
  dikumAkhir: string
  riwayatDikum: string[]
  tahunMemenuhi: number | null
  tahunAnimo: number | null
  keterangan: Keterangan
  kecocokan: Kecocokan
}
type Daftar = { items: Animo[]; total: number; tahunIni: number; dari: number }
type Rekap = {
  dari: number
  tahun: number[]
  tahunIni: number
  catatan: string[]
  baris: { pangkat: string; pangkatLabel: string; perTahun: number[]; total: number }[]
  total: { perTahun: number[]; total: number }
  diLuar: { tanpaAturan: number; dataKurang: number; setelahRentang: number }
}
export type TabAnimo = 'daftar' | 'rekap' | 'impor'

const PANGKAT = ['BRIPDA', 'BRIPTU', 'BRIGPOL', 'BRIPKA', 'AIPDA', 'AIPTU']
const DIKUM = ['SD', 'SMP', 'SMA', 'D1', 'D2', 'D3', 'D4', 'S1', 'S2', 'S3']
const KECOCOKAN: Record<Kecocokan, string> = {
  cocok: 'Cocok',
  belum_di_master: 'Belum di master',
  pangkat_berbeda: 'Pangkat berbeda',
}
const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian tidak sesuai. Periksa kembali.',
  terlalu_banyak: 'Data terlalu banyak untuk diunduh sekaligus.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Animo SIP tidak tersedia di server saat ini.')
const angka = (n: number) => n.toLocaleString('id-ID')
const unduhCsv = (modul: string, qs: string) => unduhCsvSumda(modul, qs, ERRORS)

function useHak(onLost: () => void) {
  const [hak, setHak] = useState<{ impor: boolean; ekspor: boolean } | null>(null)
  useEffect(() => {
    Promise.all([
      api<{ canImportAnimo?: boolean }>('/personel/capabilities'),
      api<{ modul: Record<string, boolean> }>('/laporan/capabilities').catch(() => ({
        modul: {} as Record<string, boolean>,
      })),
    ])
      .then(([p, l]) => setHak({ impor: p.canImportAnimo === true, ekspor: l.modul.animo === true }))
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
      })
  }, [onLost])
  return hak
}

export default function SumdaAnimoR5H34({ tab, onTab }: { tab?: string; onTab: (t: TabAnimo) => void }) {
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  const hak = useHak(lost)
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Animo SIP tidak tersedia di server saat ini.</strong>
          <p>Layanan ini sedang dialihkan. Data Master Personel tidak terpengaruh; coba lagi beberapa saat lagi.</p>
        </div>
      </section>
    )
  const aktif: TabAnimo = tab === 'rekap' ? 'rekap' : tab === 'impor' && hak?.impor ? 'impor' : 'daftar'
  return (
    <section className="sdl-sumda">
      <nav className="sdl-sumda__tabs" aria-label="Bagian Animo SIP">
        <button
          type="button"
          className={aktif === 'daftar' ? 'is-on' : ''}
          aria-pressed={aktif === 'daftar'}
          onClick={() => onTab('daftar')}
        >
          Daftar bintara
        </button>
        <button
          type="button"
          className={aktif === 'rekap' ? 'is-on' : ''}
          aria-pressed={aktif === 'rekap'}
          onClick={() => onTab('rekap')}
        >
          Rekap animo
        </button>
        {hak?.impor && (
          <button
            type="button"
            className={aktif === 'impor' ? 'is-on' : ''}
            aria-pressed={aktif === 'impor'}
            onClick={() => onTab('impor')}
          >
            Impor Excel
          </button>
        )}
      </nav>
      {aktif === 'daftar' ? (
        <DaftarView
          onLost={lost}
          ekspor={hak?.ekspor === true}
          bisaImpor={hak?.impor === true}
          onImpor={() => onTab('impor')}
        />
      ) : aktif === 'rekap' ? (
        <RekapView onLost={lost} ekspor={hak?.ekspor === true} />
      ) : (
        <SumdaAnimoImporR5H34 onSelesai={() => onTab('daftar')} onLost={lost} />
      )}
    </section>
  )
}

function tahunTeks(a: Animo, dari: number) {
  if (a.keterangan === 'langsung') return { utama: String(dari), kecil: 'langsung (dihitung di kolom pertama)' }
  if (a.keterangan === 'tanpa_aturan') return { utama: '—', kecil: 'tanpa aturan animo' }
  if (a.keterangan === 'data_kurang') return { utama: '—', kecil: 'data kurang' }
  if (a.tahunAnimo === null) return { utama: '—', kecil: `memenuhi ${a.tahunMemenuhi}, setelah rentang rekap` }
  return {
    utama: String(a.tahunAnimo),
    kecil: a.tahunMemenuhi !== null && a.tahunMemenuhi < a.tahunAnimo ? `memenuhi sejak ${a.tahunMemenuhi}` : '',
  }
}

function DaftarView({
  onLost,
  ekspor,
  bisaImpor,
  onImpor,
}: {
  onLost: () => void
  ekspor: boolean
  bisaImpor: boolean
  onImpor: () => void
}) {
  const [qLive, setQLive] = useState('')
  const [q, setQ] = useState('')
  const [pangkat, setPangkat] = useState('')
  const [dikum, setDikum] = useState('')
  const [tahun, setTahun] = useState('')
  const [cocok, setCocok] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<Daftar | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, pangkat, dikum, tahun, cocok, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (q) p.set('q', q)
    if (pangkat) p.set('pangkat', pangkat)
    if (dikum) p.set('dikum', dikum)
    if (tahun) p.set('tahun', tahun)
    if (cocok) p.set('kecocokan', cocok)
    try {
      setData(await api<Daftar>(`/animo?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [q, pangkat, dikum, tahun, cocok, page, size, onLost])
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
  const dari = data?.dari ?? new Date().getFullYear() + 1
  async function unduh() {
    setBusy(true)
    const p = new URLSearchParams()
    if (pangkat) p.set('pangkat', pangkat)
    if (cocok) p.set('kecocokan', cocok)
    try {
      await unduhCsv('animo', p.size ? `?${p}` : '')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const kosongTotal = data !== null && data.total === 0 && !q && !pangkat && !dikum && !tahun && !cocok
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari bintara</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari nama, NRP, atau jabatan…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Pangkat</span>
          <select value={pangkat} onChange={(e) => setPangkat(e.target.value)}>
            <option value="">Semua pangkat</option>
            {PANGKAT.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Dikum akhir</span>
          <select value={dikum} onChange={(e) => setDikum(e.target.value)}>
            <option value="">Semua dikum</option>
            {DIKUM.map((x) => (
              <option key={x}>{x}</option>
            ))}
            <option value="kosong">Dikum kosong</option>
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Tahun animo</span>
          <select value={tahun} onChange={(e) => setTahun(e.target.value)}>
            <option value="">Semua tahun</option>
            {Array.from({ length: 8 }, (_, i) => dari + i).map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Kecocokan master</span>
          <select value={cocok} onChange={(e) => setCocok(e.target.value)}>
            <option value="">Semua kecocokan</option>
            {(Object.keys(KECOCOKAN) as Kecocokan[]).map((k) => (
              <option key={k} value={k}>
                {KECOCOKAN[k]}
              </option>
            ))}
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        {ekspor && (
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
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-animo__daftar">
            <thead>
              <tr>
                <th>Personel</th>
                <th>Pangkat</th>
                <th className="is-num">TMT pangkat</th>
                <th>Dikum</th>
                <th className="is-num">Tahun animo</th>
                <th>Master personel</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={6} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : kosongTotal ? (
                <tr>
                  <td colSpan={6} className="sdl-sumda__empty">
                    <strong>Belum ada data animo.</strong>{' '}
                    <span>
                      {bisaImpor ? (
                        <>
                          Data diisi dari sheet ANIMO SIP lewat{' '}
                          <button type="button" className="sdl-sumda__link" onClick={onImpor}>
                            Impor Excel
                          </button>
                          .
                        </>
                      ) : (
                        'Data diisi dari impor sheet ANIMO SIP oleh operator yang berwenang.'
                      )}
                    </span>
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="sdl-sumda__empty">
                    <strong>Tidak ada bintara yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((a) => {
                  const t = tahunTeks(a, data.dari)
                  return (
                    <tr key={a.id}>
                      <td>
                        <div className="sdl-sumda__who">
                          <strong>{a.nama}</strong>
                          <span className="sdl-sumda__mono">
                            {a.nrp}
                            {a.jabatan ? ` · ${a.jabatan}` : ''}
                          </span>
                        </div>
                      </td>
                      <td>{a.pangkatLabel}</td>
                      <td className="is-num sdl-sumda__mono">
                        {a.tmtPangkat ? tgl(a.tmtPangkat) : <span className="sdl-sumda__muted">—</span>}
                      </td>
                      <td>
                        {a.dikumAkhir || <span className="sdl-sumda__muted">—</span>}
                        {a.riwayatDikum.length > 0 && (
                          <small className="sdl-sumda__muted sdl-animo__riwayat">
                            riwayat {a.riwayatDikum.join(', ')}
                          </small>
                        )}
                      </td>
                      <td className="is-num sdl-sumda__mono">
                        <strong>{t.utama}</strong>
                        {t.kecil && <small className="sdl-animo__kecil">{t.kecil}</small>}
                      </td>
                      <td className={a.kecocokan === 'cocok' ? '' : 'sdl-animo__beda'}>{KECOCOKAN[a.kecocokan]}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="bintara" />
      </div>
      <p className="sdl-sumda__rule">
        Tahun animo = tahun pertama bintara memenuhi syarat Dik SIP, dibaca mulai {dari}. Yang sudah memenuhi syarat
        sebelum {dari} dihitung di kolom {dari} (kumulatif, sama dengan rumus Excel). Kolom Master personel mencocokkan
        NRP dengan Master Personel; data animo tidak mengubah master.
      </p>
    </>
  )
}

function RekapView({ onLost, ekspor }: { onLost: () => void; ekspor: boolean }) {
  const [dari, setDari] = useState<number | null>(null)
  const [data, setData] = useState<Rekap | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    try {
      setData(await api<Rekap>(`/animo/rekap${dari ? `?dari=${dari}` : ''}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [dari, onLost])
  useEffect(() => {
    void load()
  }, [load])
  async function unduh() {
    setBusy(true)
    try {
      await unduhCsv('animo-rekap', data ? `?dari=${data.dari}` : '')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const d = data?.diLuar
  const diLuar = d
    ? ([
        d.dataKurang > 0 && `${angka(d.dataKurang)} bintara data kurang (TMT pangkat atau dikum akhir kosong)`,
        d.tanpaAturan > 0 && `${angka(d.tanpaAturan)} bintara tanpa aturan animo (BRIPDA/BRIPTU)`,
        d.setelahRentang > 0 && `${angka(d.setelahRentang)} bintara memenuhi syarat setelah ${data!.tahun.at(-1)}`,
      ].filter(Boolean) as string[])
    : []
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label>
          <span>Mulai tahun</span>
          <select value={data?.dari ?? ''} onChange={(e) => setDari(Number(e.target.value))} disabled={!data}>
            {data && Array.from({ length: 11 }, (_, i) => data.tahunIni + i).map((y) => <option key={y}>{y}</option>)}
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        {ekspor && (
          <button type="button" className="btn" disabled={!data || busy} onClick={() => void unduh()}>
            {busy ? 'Mengunduh…' : 'Unduh CSV'}
          </button>
        )}
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-ukp__rekap sdl-animo__rekap">
            <caption className="sdl-sumda__sr">
              Rekap animo Dik SIP per pangkat, {data?.tahun[0]}–{data?.tahun.at(-1)}
            </caption>
            <thead>
              <tr>
                <th scope="col">Pangkat</th>
                {data?.tahun.map((y, i) => (
                  <th key={y} scope="col" className="is-num">
                    {y}
                    {i === 0 && <small className="sdl-animo__kumulatif">kumulatif</small>}
                  </th>
                ))}
                <th scope="col" className="is-num sdl-ukp__awal">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={10} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : (
                data.baris.map((b) => (
                  <tr key={b.pangkat}>
                    <th scope="row">{b.pangkatLabel.toUpperCase()}</th>
                    {b.perTahun.map((n, i) => (
                      <td key={i} className="is-num sdl-sumda__mono">
                        {angka(n)}
                      </td>
                    ))}
                    <td className="is-num sdl-sumda__mono sdl-ukp__awal">
                      <strong>{angka(b.total)}</strong>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {data && (
              <tfoot>
                <tr>
                  <th scope="row">TOTAL</th>
                  {data.total.perTahun.map((n, i) => (
                    <td key={i} className="is-num sdl-sumda__mono">
                      <strong>{angka(n)}</strong>
                    </td>
                  ))}
                  <td className="is-num sdl-sumda__mono sdl-ukp__awal">
                    <strong>{angka(data.total.total)}</strong>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
      {data && (
        <div className="sdl-ukp__catatan">
          <ul className="sdl-ukp__daftar">
            {data.catatan.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          {diLuar.length > 0 && <p className="sdl-sumda__rule">Tidak masuk rekap: {diLuar.join('; ')}.</p>}
        </div>
      )}
    </>
  )
}
