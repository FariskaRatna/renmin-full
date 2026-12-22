import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Pager, type PagerState } from '../umum/Pagination'
import { ApiError, Shade, TidakTersedia, makeApi, tgl, unduhCsv as unduhCsvSumda, labelNomor } from './SumdaBersama'
import { showToast } from '../umum/UIFeedback'
import '../subbagren/Progar.css'
import './SumdaPersonel.css'
import './SumdaAnimoUkp.css'

type Keterangan = 'ok' | 'tidak_bisa' | 'data_kurang'
type Prediksi = {
  id: string
  nrp: string
  nip?: string
  nama: string
  pangkat: string
  pangkatLabel: string
  pangkatTujuan: string | null
  bagian: string
  dikbangAkhir: string
  dikum: string
  cabang: string | null
  dasarMdp: string | null
  mdp: string | null
  mddp: string | null
  tmtBerikutnya: string | null
  tahunBerikutnya: number | null
  keterangan: Keterangan
  kurang: string[]
  dikumStatus: string
  dikumAkreditasi: string
  nivelering: string
  kurangPendidikan: string[]
  eselon: string | null
  eselonMinimal: string | null
  syaratEselon: SyaratEselon | null
}
type SyaratEselon = 'memenuhi' | 'belum' | 'kosong' | 'tidak_dikenal'
type Daftar = {
  items: Prediksi[]
  total: number
  ringkasan: { ok: number; tidakBisa: number; dataKurang: number; pendidikanKurang?: number }
  tahunIni: number
}
type KetBintara = 'ok' | 'data_kurang'
type PrediksiBintara = {
  id: string
  nrp: string
  nip?: string
  nama: string
  pangkat: string
  pangkatLabel: string
  pangkatTujuan: string | null
  bagian: string
  dikum: string
  dikumAkreditasi: string
  dikjur: string
  mddp: string | null
  tmtReguler: string | null
  percepatan: { dikjur: boolean; ijazah: boolean; bulan: number }
  tmtPercepatan: string | null
  keterangan: KetBintara
  kurang: string[]
}
type DaftarBintara = {
  items: PrediksiBintara[]
  total: number
  ringkasan: { ok: number; dataKurang: number; berhakPercepatan: number }
  tahunIni: number
}
type BarisRekap = {
  transisi: string
  asal: string
  tujuan: string
  tujuanLabel: string
  rill: number
  dsp: number | null
  dspVersion: number
  selisih: number | null
  perTahun: { tahun: number; ukp: number; pensiun: number; selisih: number | null }[]
}
type Rekap = {
  dari: number
  tahun: number[]
  baris: BarisRekap[]
  tahunIni: number
  aturan: { kode: string; teks: string }[]
  catatan: {
    tanpaTanggalLahir: number
    lewatUsiaPensiun: number
    pensiunBedaKoreksi: number
    dataKurangUkp: number
    tidakBisaUkp: number
  }
}

const PANGKAT = ['IPDA', 'IPTU', 'AKP', 'KOMPOL', 'AKBP']
const PANGKAT_BINTARA = ['BRIPDA', 'BRIPTU', 'BRIGPOL', 'BRIPKA', 'AIPDA']
const KET: Record<Keterangan, string> = { ok: 'Bisa', tidak_bisa: 'Tidak bisa', data_kurang: 'Data kurang' }
const CABANG: Record<string, string> = {
  sespim: 'Sespimmen',
  s2_s3: 'S2/S3 Dinas',
  ptik: 'PTIK/STIK',
  s2_non_dinas: 'S2 Non Dinas',
  lain: 'Non Dikbang',
  semua: '',
}
const KURANG: Record<string, string> = {
  tmtPangkatPerwira: 'TMT pangkat perwira',
  tmtPangkatTerakhir: 'TMT pangkat terakhir',
}
const KURANG_PENDIDIKAN: Record<string, string> = { dikumStatus: 'status dikum', dikumAkreditasi: 'akreditasi dikum' }
const ESELON: Record<SyaratEselon, string> = {
  memenuhi: 'Memenuhi',
  belum: 'Belum memenuhi',
  kosong: 'Nivelering kosong',
  tidak_dikenal: 'Nivelering tidak dikenal',
}
const KET_BINTARA: Record<KetBintara, string> = { ok: 'Bisa', data_kurang: 'Data kurang' }
type Tab = 'prediksi' | 'bintara' | 'rekap' | 'berkas'
type RekapBintara = {
  dari: number
  tahun: number[]
  catatan: { dataKurang: number }
  aturan: { kode: string; teks: string }[]
  baris: {
    transisi: string
    asal: string
    tujuan: string
    asalLabel: string
    tujuanLabel: string
    perTahun: { tahun: number; reguler: number; percepatan: number }[]
  }[]
}
type Golongan = 'perwira' | 'bintara'
type Ringkas = { ada: number; belum: number; tidakPerlu: number; kosong: number; lengkap: boolean }
type CalonBerkas = {
  personel: {
    id: string
    nrp: string
    nip: string
    nama: string
    pangkat: string
    pangkatLabel: string
    bagian: string
  }
  golongan: Golongan
  sumber: 'prediksi' | 'manual'
  tmtPrediksi: string | null
  ringkas: Ringkas
  berkasVersion: number
}
type DaftarBerkas = {
  periode: string
  items: CalonBerkas[]
  total: number
  ringkasan: { calon: number; lengkap: number; belum: number; terlewat: number }
}
type StatusBerkas = '' | 'ada' | 'belum' | 'tidak_perlu'
type DetailBerkas = {
  personel: CalonBerkas['personel']
  periode: string
  golongan: Golongan
  pangkat: string
  version: number
  items: { kode: string; label: string; terkunci: boolean; status: StatusBerkas; catatan: string }[]
  karierUkp: { id: string; status: string }[]
}
const STATUS_BERKAS: [Exclude<StatusBerkas, ''>, string][] = [
  ['ada', 'Ada'],
  ['belum', 'Belum'],
  ['tidak_perlu', 'Tidak perlu'],
]
const PANGKAT_CALON = [...PANGKAT, ...PANGKAT_BINTARA]
const geserPeriode = (p: string, n: number) => {
  const y = Number(p.slice(0, 4)),
    h = p.slice(5, 7) === '07' ? 1 : 0,
    i = y * 2 + h + n
  return `${Math.floor(i / 2)}-${i % 2 ? '07' : '01'}-01`
}
const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  bukan_calon_ukp: 'Personel ini bukan calon UKP (harus Polri Aktif IPDA–AKBP atau BRIPDA–AIPDA).',
  not_found: 'Personel tidak ditemukan atau sudah diarsipkan.',
  terlalu_banyak: 'Data terlalu banyak untuk diunduh sekaligus.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Prediksi & Rekap UKP tidak tersedia di server saat ini.')
const angka = (n: number) => n.toLocaleString('id-ID')
const unduhCsv = (modul: string, qs: string) => unduhCsvSumda(modul, qs, ERRORS)
const tanda = (n: number | null) => (n === null ? '—' : n > 0 ? `+${angka(n)}` : n < 0 ? `−${angka(-n)}` : '0')

type Hak = { dsp: boolean; ekspor: boolean; eksporBintara: boolean; eksporBerkas: boolean; ubahBerkas: boolean }

function useHak(onLost: () => void) {
  const [hak, setHak] = useState<Hak | null>(null)
  useEffect(() => {
    Promise.all([
      api<{ canEditDsp?: boolean; canUpdate?: boolean }>('/personel/capabilities'),
      api<{ modul: Record<string, boolean> }>('/laporan/capabilities').catch(() => ({
        modul: {} as Record<string, boolean>,
      })),
    ])
      .then(([p, l]) =>
        setHak({
          dsp: p.canEditDsp === true,
          ekspor: l.modul['ukp-rekap'] === true,
          eksporBintara: l.modul['ukp-bintara'] === true,
          eksporBerkas: l.modul['ukp-berkas'] === true,
          ubahBerkas: p.canUpdate === true,
        }),
      )
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
      })
  }, [onLost])
  return hak
}

export default function SumdaUkp({ tab, onTab }: { tab?: string; onTab: (t: Tab) => void }) {
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  const hak = useHak(lost)
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Prediksi &amp; Rekap UKP tidak tersedia di server saat ini.</strong>
          <p>Layanan ini sedang dialihkan. Data Master Personel tidak terpengaruh; coba lagi beberapa saat lagi.</p>
        </div>
      </section>
    )
  const aktif: Tab = tab === 'rekap' || tab === 'bintara' || tab === 'berkas' ? tab : 'prediksi'
  const TABS: [Tab, string][] = [
    ['prediksi', 'Perwira'],
    ['bintara', 'Bintara'],
    ['rekap', 'Rekap UKP'],
    ['berkas', 'Berkas UKP'],
  ]
  return (
    <section className="sdl-sumda">
      <nav className="sdl-sumda__tabs" aria-label="Bagian UKP">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={aktif === id ? 'is-on' : ''}
            aria-pressed={aktif === id}
            onClick={() => onTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>
      {aktif === 'prediksi' ? (
        <PrediksiView onLost={lost} ekspor={hak?.ekspor === true} />
      ) : aktif === 'bintara' ? (
        <BintaraView onLost={lost} ekspor={hak?.eksporBintara === true} />
      ) : aktif === 'berkas' ? (
        <BerkasView onLost={lost} hak={hak} />
      ) : (
        <RekapView onLost={lost} hak={hak} />
      )}
    </section>
  )
}

function PrediksiView({ onLost, ekspor }: { onLost: () => void; ekspor: boolean }) {
  const [pangkat, setPangkat] = useState('')
  const [tahun, setTahun] = useState('')
  const [ket, setKet] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<Daftar | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setPage(1)
  }, [pangkat, tahun, ket, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (pangkat) p.set('pangkat', pangkat)
    if (tahun) p.set('tahun', tahun)
    if (ket) p.set('keterangan', ket)
    try {
      setData(await api<Daftar>(`/ukp?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [pangkat, tahun, ket, page, size, onLost])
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
  const t0 = data?.tahunIni ?? new Date().getFullYear()
  async function unduh() {
    setBusy(true)
    const p = new URLSearchParams()
    if (pangkat) p.set('pangkat', pangkat)
    if (tahun) p.set('tahun', tahun)
    if (ket) p.set('keterangan', ket)
    try {
      await unduhCsv('ukp', p.size ? `?${p}` : '')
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
          <span className="sdl-sumda__sr">Pangkat</span>
          <select value={pangkat} onChange={(e) => setPangkat(e.target.value)}>
            <option value="">Semua pangkat</option>
            {PANGKAT.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Tahun naik pangkat</span>
          <select value={tahun} onChange={(e) => setTahun(e.target.value)}>
            <option value="">Semua tahun</option>
            {Array.from({ length: 6 }, (_, i) => t0 + i).map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Keterangan</span>
          <select value={ket} onChange={(e) => setKet(e.target.value)}>
            <option value="">Semua keterangan</option>
            {(Object.keys(KET) as Keterangan[]).map((k) => (
              <option key={k} value={k}>
                {KET[k]}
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
      {r && (
        <p className="sdl-ukp__ringkas">
          Perwira Aktif IPDA–AKBP: <strong>{angka(r.ok)}</strong> bisa diprediksi ·{' '}
          <strong>{angka(r.tidakBisa)}</strong> tidak bisa
          {r.dataKurang > 0 && (
            <>
              {' '}
              · <strong className="is-perhatian">{angka(r.dataKurang)}</strong> data kurang (lengkapi TMT di Master
              Personel)
            </>
          )}
          {(r.pendidikanKurang ?? 0) > 0 && (
            <>
              {' '}
              · <strong className="is-perhatian">{angka(r.pendidikanKurang!)}</strong> data pendidikan kurang
              (status/akreditasi S2–S3)
            </>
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
                <th>Dikbang / Dikum</th>
                <th>Eselon</th>
                <th className="is-num">MDP</th>
                <th className="is-num">MDDP</th>
                <th className="is-num">TMT berikutnya</th>
                <th>Keterangan</th>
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
                    <strong>Tidak ada perwira yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{p.nama}</strong>
                        <span className="sdl-sumda__mono">
                          {labelNomor(p)}
                          {p.bagian ? ` · ${p.bagian}` : ''}
                        </span>
                      </div>
                    </td>
                    <td>
                      {p.pangkatLabel}
                      {p.pangkatTujuan && <small className="sdl-sumda__muted"> → {p.pangkatTujuan}</small>}
                    </td>
                    <td>
                      {p.dikbangAkhir || '—'}
                      <small className="sdl-sumda__muted">
                        {p.dikum
                          ? ` · ${[p.dikum, p.dikumStatus, p.dikumAkreditasi && `akreditasi ${p.dikumAkreditasi}`].filter(Boolean).join(' ')}`
                          : ''}
                        {p.cabang && CABANG[p.cabang] ? ` · aturan ${CABANG[p.cabang]}` : ''}
                      </small>
                      {p.kurangPendidikan.length > 0 && (
                        <small className="sdl-ukp__kurang">
                          Lengkapi {p.kurangPendidikan.map((k) => KURANG_PENDIDIKAN[k] ?? k).join(' dan ')}
                        </small>
                      )}
                    </td>
                    <td>
                      {p.syaratEselon === null ? (
                        <span className="sdl-sumda__muted">—</span>
                      ) : (
                        <>
                          <span className="sdl-sumda__mono">{p.eselon ?? (p.nivelering || '—')}</span>
                          <small className={`sdl-ukp__eselon${p.syaratEselon === 'memenuhi' ? '' : ' is-perhatian'}`}>
                            {ESELON[p.syaratEselon]} · min. <span className="sdl-sumda__mono">{p.eselonMinimal}</span>
                          </small>
                        </>
                      )}
                    </td>
                    <td className="is-num sdl-sumda__mono">{p.mdp ? tgl(p.mdp) : '—'}</td>
                    <td className="is-num sdl-sumda__mono">{p.mddp ? tgl(p.mddp) : '—'}</td>
                    <td className="is-num sdl-sumda__mono">
                      <strong>{p.tmtBerikutnya ? tgl(p.tmtBerikutnya) : '—'}</strong>
                    </td>
                    <td className={p.keterangan === 'ok' ? '' : 'sdl-ukp__ket'}>
                      {KET[p.keterangan]}
                      {p.kurang.length > 0 && <small> ({p.kurang.map((k) => KURANG[k] ?? k).join(', ')})</small>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="perwira" />
      </div>
      <p className="sdl-sumda__rule">
        Aturan mengikuti Pedoman Cek UKP. MDP dihitung dari TMT MDS (bila ada) atau TMT pangkat perwira; MDDP dari TMT
        pangkat terakhir. TMT berikutnya = periode UKP 1 Januari atau 1 Juli pada atau setelah MDP dan MDDP terpenuhi.
        Syarat eselon dibaca dari Nivelering dan tidak menggeser tanggal. Aturan lengkap ada di tab Rekap UKP.
      </p>
    </>
  )
}

function teksPercepatan(c: PrediksiBintara['percepatan']) {
  if (c.bulan === 0) return null
  return `${c.bulan} bulan (${[c.dikjur && 'Dikjur', c.ijazah && 'ijazah'].filter(Boolean).join(' + ')})`
}

function BintaraView({ onLost, ekspor }: { onLost: () => void; ekspor: boolean }) {
  const [pangkat, setPangkat] = useState('')
  const [tahun, setTahun] = useState('')
  const [ket, setKet] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<DaftarBintara | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setPage(1)
  }, [pangkat, tahun, ket, size])
  const filter = useMemo(() => {
    const p = new URLSearchParams()
    if (pangkat) p.set('pangkat', pangkat)
    if (tahun) p.set('tahun', tahun)
    if (ket) p.set('keterangan', ket)
    return p
  }, [pangkat, tahun, ket])
  const load = useCallback(async () => {
    const p = new URLSearchParams(filter)
    p.set('page', String(page))
    p.set('size', String(size))
    try {
      setData(await api<DaftarBintara>(`/ukp/bintara?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [filter, page, size, onLost])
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
  const t0 = data?.tahunIni ?? new Date().getFullYear()
  async function unduh() {
    setBusy(true)
    try {
      await unduhCsv('ukp-bintara', filter.size ? `?${filter}` : '')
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
          <span className="sdl-sumda__sr">Pangkat</span>
          <select value={pangkat} onChange={(e) => setPangkat(e.target.value)}>
            <option value="">Semua pangkat</option>
            {PANGKAT_BINTARA.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Tahun naik pangkat</span>
          <select value={tahun} onChange={(e) => setTahun(e.target.value)}>
            <option value="">Semua tahun</option>
            {Array.from({ length: 6 }, (_, i) => t0 + i).map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Keterangan</span>
          <select value={ket} onChange={(e) => setKet(e.target.value)}>
            <option value="">Semua keterangan</option>
            {(Object.keys(KET_BINTARA) as KetBintara[]).map((k) => (
              <option key={k} value={k}>
                {KET_BINTARA[k]}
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
      {r && (
        <p className="sdl-ukp__ringkas">
          Bintara Aktif BRIPDA–AIPDA: <strong>{angka(r.ok)}</strong> bisa diprediksi ·{' '}
          <strong>{angka(r.berhakPercepatan)}</strong> berhak percepatan
          {r.dataKurang > 0 && (
            <>
              {' '}
              · <strong className="is-perhatian">{angka(r.dataKurang)}</strong> data kurang (lengkapi TMT pangkat
              terakhir di Master Personel)
            </>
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
                <th>Dikum / Dikjur</th>
                <th className="is-num">MDDP</th>
                <th className="is-num">TMT reguler</th>
                <th>Percepatan</th>
                <th className="is-num">TMT dengan percepatan</th>
                <th>Keterangan</th>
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
                    <strong>Tidak ada bintara yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((p) => {
                  const cepat = teksPercepatan(p.percepatan)
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="sdl-sumda__who">
                          <strong>{p.nama}</strong>
                          <span className="sdl-sumda__mono">
                            {labelNomor(p)}
                            {p.bagian ? ` · ${p.bagian}` : ''}
                          </span>
                        </div>
                      </td>
                      <td>
                        {p.pangkatLabel}
                        {p.pangkatTujuan && <small className="sdl-sumda__muted"> → {p.pangkatTujuan}</small>}
                      </td>
                      <td>
                        {[p.dikum, p.dikumAkreditasi && `akreditasi ${p.dikumAkreditasi}`].filter(Boolean).join(' ') ||
                          '—'}
                        {p.dikjur && <small className="sdl-sumda__muted"> · {p.dikjur}</small>}
                      </td>
                      <td className="is-num sdl-sumda__mono">{p.mddp ? tgl(p.mddp) : '—'}</td>
                      <td className="is-num sdl-sumda__mono">
                        {p.tmtReguler ? (
                          p.tmtPercepatan ? (
                            tgl(p.tmtReguler)
                          ) : (
                            <strong>{tgl(p.tmtReguler)}</strong>
                          )
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>{cepat ?? <span className="sdl-sumda__muted">—</span>}</td>
                      <td className="is-num sdl-sumda__mono">
                        {p.tmtPercepatan ? (
                          <strong>{tgl(p.tmtPercepatan)}</strong>
                        ) : (
                          <span className="sdl-sumda__muted">—</span>
                        )}
                      </td>
                      <td className={p.keterangan === 'ok' ? '' : 'sdl-ukp__ket'}>
                        {KET_BINTARA[p.keterangan]}
                        {p.kurang.length > 0 && <small> ({p.kurang.map((k) => KURANG[k] ?? k).join(', ')})</small>}
                      </td>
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
        MDDP dihitung dari TMT pangkat terakhir (BRIPDA, BRIPTU, AIPDA 5 tahun; BRIGPOL, BRIPKA 6 tahun). Tanggal UKP =
        periode 1 Januari atau 1 Juli pada atau setelahnya. Percepatan berlaku sekali dalam golongan bintara: Dikjur 6
        bulan, ijazah S1–S3 akreditasi minimal B 12 bulan, paling banyak 18 bulan. Percepatan yang sudah dipakai
        ditandai di Master Personel.
      </p>
    </>
  )
}

function RekapView({ onLost, hak }: { onLost: () => void; hak: Hak | null }) {
  const [dari, setDari] = useState<number | null>(null)
  const [data, setData] = useState<Rekap | null>(null)
  const [error, setError] = useState('')
  const [dsp, setDsp] = useState(false)
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    try {
      const d = await api<Rekap>(`/ukp/rekap${dari ? `?dari=${dari}` : ''}`)
      setData(d)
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
      await unduhCsv('ukp-rekap', data ? `?dari=${data.dari}` : '')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const c = data?.catatan
  const catatan = c
    ? ([
        c.dataKurangUkp > 0 && `${angka(c.dataKurangUkp)} perwira data kurang (tidak dihitung UKP)`,
        c.tidakBisaUkp > 0 && `${angka(c.tidakBisaUkp)} perwira tidak memenuhi aturan UKP`,
        c.tanpaTanggalLahir > 0 && `${angka(c.tanpaTanggalLahir)} perwira tanpa tanggal lahir (tidak dihitung PENSIUN)`,
        c.lewatUsiaPensiun > 0 && `${angka(c.lewatUsiaPensiun)} perwira Aktif sudah lewat usia 60`,
        c.pensiunBedaKoreksi > 0 &&
          `${angka(c.pensiunBedaKoreksi)} perwira tanggal pensiunnya dikoreksi (PENSIUN rekap tetap lahir + 60)`,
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
        {hak?.dsp && (
          <button type="button" className="btn" disabled={!data} onClick={() => setDsp(true)}>
            Ubah DSP
          </button>
        )}
        {hak?.ekspor && (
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
          <table className="data-table sdl-sumda__table sdl-ukp__rekap">
            <caption className="sdl-sumda__sr">
              Rekap jumlah UKP per transisi pangkat, {data?.tahun[0]}–{data?.tahun.at(-1)}
            </caption>
            <thead>
              <tr>
                <th rowSpan={2} scope="col">
                  Transisi
                </th>
                <th rowSpan={2} scope="col" className="is-num">
                  RILL
                </th>
                <th rowSpan={2} scope="col" className="is-num">
                  DSP
                </th>
                <th rowSpan={2} scope="col" className="is-num">
                  +/−
                </th>
                {data?.tahun.map((y) => (
                  <th key={y} colSpan={3} scope="colgroup" className="sdl-ukp__tahun">
                    {y}
                  </th>
                ))}
              </tr>
              <tr>
                {data?.tahun.map((y) => [
                  <th key={`${y}u`} scope="col" className="is-num sdl-ukp__awal">
                    UKP
                  </th>,
                  <th key={`${y}p`} scope="col" className="is-num">
                    Pensiun
                  </th>,
                  <th key={`${y}s`} scope="col" className="is-num">
                    +/−
                  </th>,
                ])}
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={16} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : (
                data.baris.map((b) => (
                  <tr key={b.transisi}>
                    <th scope="row">
                      {b.asal}{' '}
                      <span className="sdl-sumda__muted" aria-label="ke">
                        →
                      </span>{' '}
                      {b.tujuanLabel.toUpperCase()}
                    </th>
                    <td className="is-num sdl-sumda__mono">{angka(b.rill)}</td>
                    <td className="is-num sdl-sumda__mono">
                      {b.dsp === null ? (
                        <span className="sdl-sumda__muted" title="DSP belum diisi">
                          —
                        </span>
                      ) : (
                        angka(b.dsp)
                      )}
                    </td>
                    <td className="is-num sdl-sumda__mono">{tanda(b.selisih)}</td>
                    {b.perTahun.map((t) => [
                      <td key={`${t.tahun}u`} className="is-num sdl-sumda__mono sdl-ukp__awal">
                        {angka(t.ukp)}
                      </td>,
                      <td key={`${t.tahun}p`} className="is-num sdl-sumda__mono">
                        {angka(t.pensiun)}
                      </td>,
                      <td key={`${t.tahun}s`} className="is-num sdl-sumda__mono">
                        <strong>{tanda(t.selisih)}</strong>
                      </td>,
                    ])}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {data && (
        <div className="sdl-ukp__catatan">
          <p className="sdl-sumda__rule">
            RILL = perwira Aktif berpangkat tujuan. UKP = perwira pangkat asal yang TMT berikutnya jatuh di tahun itu.
            PENSIUN = perwira pangkat tujuan yang genap 60 tahun di tahun itu. +/− = +/− tahun sebelumnya + UKP −
            PENSIUN
            <em> (rumus baris ini masih menunggu konfirmasi pengguna)</em>. DSP yang belum diisi membuat +/− kosong.
          </p>
          {catatan.length > 0 && (
            <ul className="sdl-ukp__daftar">
              {catatan.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
          <details className="sdl-sumda__lipat">
            <summary>Aturan prediksi yang dipakai (dari rumus Excel)</summary>
            <ul className="sdl-ukp__aturan">
              {data.aturan.map((a) => (
                <li key={a.kode}>
                  <span className="sdl-sumda__mono">{a.kode}.</span> {a.teks}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
      {data && <RekapBintaraView dari={data.dari} onLost={onLost} />}
      {dsp && data && (
        <DspDialog
          baris={data.baris}
          onClose={() => setDsp(false)}
          onSaved={() => {
            setDsp(false)
            showToast('DSP disimpan.')
            void load()
          }}
          onConflict={() => void load()}
        />
      )}
    </>
  )
}

function DspDialog({
  baris,
  onClose,
  onSaved,
  onConflict,
}: {
  baris: BarisRekap[]
  onClose: () => void
  onSaved: () => void
  onConflict: () => void
}) {
  const [v, setV] = useState<Record<string, string>>(() =>
    Object.fromEntries(baris.map((b) => [b.tujuan, b.dsp === null ? '' : String(b.dsp)])),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ubah = baris.filter((b) => v[b.tujuan] !== (b.dsp === null ? '' : String(b.dsp)))
  const salah = ubah.some((b) => !/^\d{1,6}$/.test(v[b.tujuan]) || Number(v[b.tujuan]) > 100000)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || ubah.length === 0 || salah) return
    setBusy(true)
    setError('')
    try {
      await api('/ukp/dsp', 'PUT', {
        items: ubah.map((b) => ({ pangkat: b.tujuan, jumlah: Number(v[b.tujuan]), version: b.dspVersion })),
      })
      onSaved()
    } catch (err) {
      setError((err as Error).message)
      if (err instanceof ApiError && err.code === 'version_conflict') onConflict()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Ubah DSP" busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">REKAP UKP</span>
          <h2>Ubah DSP</h2>
          <p>Daftar susunan personel per pangkat tujuan. Berlaku sampai diubah lagi; kosong = belum diisi.</p>
        </header>
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-ukp__dsp">
            <thead>
              <tr>
                <th>Pangkat</th>
                <th className="is-num">RILL</th>
                <th className="is-num">DSP</th>
              </tr>
            </thead>
            <tbody>
              {baris.map((b, i) => (
                <tr key={b.tujuan}>
                  <th scope="row">
                    <label htmlFor={`dsp-${b.tujuan}`}>{b.tujuanLabel.toUpperCase()}</label>
                  </th>
                  <td className="is-num sdl-sumda__mono">{angka(b.rill)}</td>
                  <td className="is-num">
                    <input
                      id={`dsp-${b.tujuan}`}
                      className="sdl-ukp__angka"
                      inputMode="numeric"
                      value={v[b.tujuan]}
                      maxLength={6}
                      autoFocus={i === 0}
                      onChange={(e) => setV((o) => ({ ...o, [b.tujuan]: e.target.value.trim() }))}
                      aria-invalid={ubah.includes(b) && !/^\d{1,6}$/.test(v[b.tujuan])}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {salah && (
          <p className="sdl-progar__error" role="alert">
            DSP harus bilangan bulat 0–100.000. Isian yang sudah tersimpan tidak bisa dikosongkan kembali.
          </p>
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
          <button type="submit" className="btn primary" disabled={busy || ubah.length === 0 || salah}>
            {busy ? 'Menyimpan…' : 'Simpan DSP'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

function RekapBintaraView({ dari, onLost }: { dari: number; onLost: () => void }) {
  const [data, setData] = useState<RekapBintara | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<RekapBintara>(`/ukp/bintara/rekap?dari=${dari}`)
      .then((d) => {
        setData(d)
        setError('')
      })
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [dari, onLost])
  return (
    <section className="sdl-ukp__bagian" aria-labelledby="ukp-rekap-bintara">
      <h3 id="ukp-rekap-bintara">Rekap UKP bintara</h3>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-ukp__rekap">
            <caption className="sdl-sumda__sr">
              Jumlah UKP bintara per transisi pangkat, reguler dan dengan percepatan
            </caption>
            <thead>
              <tr>
                <th rowSpan={2} scope="col">
                  Transisi
                </th>
                {data?.tahun.map((y) => (
                  <th key={y} colSpan={2} scope="colgroup" className="sdl-ukp__tahun">
                    {y}
                  </th>
                ))}
              </tr>
              <tr>
                {data?.tahun.map((y) => [
                  <th key={`${y}r`} scope="col" className="is-num sdl-ukp__awal">
                    Reguler
                  </th>,
                  <th key={`${y}p`} scope="col" className="is-num">
                    Dengan percepatan
                  </th>,
                ])}
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={9} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : (
                data.baris.map((b) => (
                  <tr key={b.transisi}>
                    <th scope="row">
                      {b.asal}{' '}
                      <span className="sdl-sumda__muted" aria-label="ke">
                        →
                      </span>{' '}
                      {b.tujuan}
                    </th>
                    {b.perTahun.map((t) => [
                      <td key={`${t.tahun}r`} className="is-num sdl-sumda__mono sdl-ukp__awal">
                        {angka(t.reguler)}
                      </td>,
                      <td key={`${t.tahun}p`} className="is-num sdl-sumda__mono">
                        <strong>{angka(t.percepatan)}</strong>
                      </td>,
                    ])}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {data && (
        <div className="sdl-ukp__catatan">
          <p className="sdl-sumda__rule">
            Reguler = bintara yang TMT reguler jatuh di tahun itu. Dengan percepatan = memakai tanggal percepatan bila
            berhak (sama dengan reguler bila tidak). Tanpa RILL/DSP untuk bintara.
            {data.catatan.dataKurang > 0 && ` ${angka(data.catatan.dataKurang)} bintara data kurang (tidak dihitung).`}
          </p>
          <details className="sdl-sumda__lipat">
            <summary>Aturan UKP bintara</summary>
            <ul className="sdl-ukp__aturan">
              {data.aturan.map((a) => (
                <li key={a.kode}>
                  <span className="sdl-sumda__mono">{a.kode}.</span> {a.teks}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </section>
  )
}

function BerkasView({ onLost, hak }: { onLost: () => void; hak: Hak | null }) {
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

function BerkasDialog({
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

function BukaManual({
  periode,
  onClose,
  onPilih,
}: {
  periode: string
  onClose: () => void
  onPilih: (p: { id: string; nama: string }) => void
}) {
  const [q, setQ] = useState('')
  const [hasil, setHasil] = useState<
    | {
        id: string
        nama: string
        nrp: string
        nip: string
        pangkat: string
        pangkatLabel: string
        jenis: string
        status: string
      }[]
    | null
  >(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const kata = q.trim()
    if (kata.length < 3) {
      setHasil(null)
      return
    }
    const t = setTimeout(() => {
      api<{ items: NonNullable<typeof hasil> }>(
        `/personel?${new URLSearchParams({ q: kata, status: 'Aktif', size: '10' })}`,
      )
        .then((r) => {
          setHasil(r.items.filter((p) => p.jenis === 'Polri' && PANGKAT_CALON.includes(p.pangkat)))
          setError('')
        })
        .catch((e) => setError((e as Error).message))
    }, 300)
    return () => clearTimeout(t)
  }, [q])
  return (
    <Shade onClose={onClose} label="Buka checklist berkas">
      <div className="sdl-sumda__form">
        <header>
          <span className="sdl-progar__eyebrow">BERKAS UKP · PERIODE {tgl(periode).toUpperCase()}</span>
          <h2>Buka checklist personel lain</h2>
          <p>
            Untuk personel yang tidak muncul sebagai calon (mis. tanggal prediksi berbeda dari keputusan). Hanya Polri
            Aktif IPDA–AKBP atau BRIPDA–AIPDA.
          </p>
        </header>
        <label>
          <span>Cari nama, NRP, atau NIP (minimal 3 huruf)</span>
          <input type="search" autoFocus value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} />
        </label>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        {hasil &&
          (hasil.length === 0 ? (
            <p className="sdl-sumda__muted">Tidak ada personel yang memenuhi.</p>
          ) : (
            <ul className="sdl-ukp__pilih">
              {hasil.map((p) => (
                <li key={p.id}>
                  <button type="button" className="sdl-sumda__link" onClick={() => onPilih({ id: p.id, nama: p.nama })}>
                    {p.nama}
                  </button>{' '}
                  <span className="sdl-sumda__mono sdl-sumda__muted">
                    {labelNomor(p)} · {p.pangkatLabel}
                  </span>
                </li>
              ))}
            </ul>
          ))}
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Batal
          </button>
        </footer>
      </div>
    </Shade>
  )
}
