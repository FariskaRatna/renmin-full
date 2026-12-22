import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Pager, type PagerState } from '../umum/Pagination'
import {
  ApiError,
  CariPersonel,
  Shade,
  TidakTersedia,
  makeApi,
  tgl,
  waktu,
  unduhCsv as unduhCsvSumda,
  labelNomor,
  type PersonelCari,
} from './SumdaBersama'
import { confirmDialog, showToast } from '../umum/UIFeedback'
import '../subbagren/Progar.css'
import './SumdaPersonel.css'
import './SumdaKarier.css'
import './SumdaLayanan.css'
import './SumdaAnimoUkp.css'
import './SumdaKgb.css'
import './SumdaSatyalancana.css'

type Kategori = 'baru' | 'tertunggak'
type Personel = {
  id: string
  nrp: string
  nip: string
  nama: string
  pangkat: string
  pangkatLabel: string
  bagian: string
  version: number
}
type BarisCalon = {
  personel: Personel
  jenis: number
  dasar: 'tmt_mds' | 'tmt_pangkat_pertama'
  tanggalDasar: string
  tanggalMemenuhi: string
  kategori: Kategori
  masaDinasTahun: number
  tandaKehormatan: string
  jenisLebihTinggiAda: boolean
  pensiunSebelumPatokan: boolean
  tanggalPensiun: string
}
type Ringkas = Record<string, { baru: number; tertunggak: number }> & { belumAdaTmt?: number }
type Calon = { tahun: number; ringkas: Ringkas; items: BarisCalon[]; total: number; page: number; size: number }
type Hak = {
  canRead: boolean
  canManage: boolean
  canExport: boolean
  jenis: number[]
  patokan: string
  tahunIni: number
}
type Sl = {
  id: string
  personelId: string
  jenis: number
  nama: string
  nrp: string
  nip: string
  pangkat: string
  pangkatLabel: string
  bagian: string
  kepNomor: string
  kepTanggal: string
  keterangan: string
  version: number
  createdAt: string
  createdByName: string
  updatedAt: string
  updatedByName: string
}
type Riwayat = {
  peristiwa: 'catat' | 'koreksi' | 'arsip'
  fields: string[]
  masterDiisi: boolean
  oleh: string
  pada: string
}
type Detail = {
  item: Sl
  personel: { sl: string; version: number } | null
  riwayat: Riwayat[]
  riwayatTerpotong: boolean
}
type Rekap = {
  tahun: number[]
  perJenis: { jenis: number; perTahun: number[]; total: number }[]
  total: { perTahun: number[]; total: number }
  calon: Record<string, { baru: number; tertunggak: number }>
  belumAdaTmt: number
  tanpaCatatanKep: Record<string, number>
  registerTanpaMaster: Record<string, number>
}
type Awal = {
  personel: { id: string; nrp: string; nip?: string; nama: string }
  jenis: number | null
  tanggalDasar: string
}
export type TabSl = 'calon' | 'register' | 'rekap'

const JENIS = [8, 16, 24, 32]
const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  duplicate_sl: 'Penerimaan Satyalancana jenis ini untuk personel tersebut sudah ada di register.',
  belum_memenuhi:
    'Masa dinas personel ini belum cukup untuk jenis tersebut per 1 Juli tahun Kep. Periksa tanggal Kep, jenis, atau TMT di Master Personel.',
  bukan_polri: 'Satyalancana Pengabdian hanya untuk personel Polri. PNS tidak dihitung.',
  kep_masa_depan: 'Tanggal Kep tidak boleh lebih dari 30 hari setelah hari ini. Periksa kembali tanggal Kep.',
  personel_terarsip: 'Personel sudah diarsipkan di Master Personel.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  not_found: 'Data tidak ditemukan (mungkin sudah diarsipkan).',
  terlalu_banyak: 'Data terlalu banyak untuk diunduh sekaligus.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Satyalancana tidak tersedia di server saat ini.')
const enc = encodeURIComponent
const angka = (n: number) => n.toLocaleString('id-ID')
const batasKep = () => new Date(Date.now() + 7 * 3600e3 + 30 * 86400e3).toISOString().slice(0, 10)
const LABEL_FIELD: Record<string, string> = {
  kepNomor: 'nomor Kep',
  kepTanggal: 'tanggal Kep',
  keterangan: 'keterangan',
}
const PERISTIWA: Record<string, string> = { catat: 'Dicatat', koreksi: 'Dikoreksi', arsip: 'Diarsipkan' }
const DASAR: Record<BarisCalon['dasar'], string> = { tmt_mds: 'TMT MDS', tmt_pangkat_pertama: 'TMT pangkat pertama' }
const tanggalSah = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`))
const belumMemenuhi = (dasar: string, jenis: number, kep: string) =>
  Boolean(dasar && tanggalSah(kep)) &&
  `${Number(dasar.slice(0, 4)) + jenis}${dasar.slice(4)}` > `${kep.slice(0, 4)}-07-01`

export default function SumdaSatyalancana({ tab, onTab }: { tab?: string; onTab: (t: TabSl) => void }) {
  const [unavailable, setUnavailable] = useState(false)
  const [hak, setHak] = useState<Hak | null>(null)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    api<Hak>('/satyalancana/capabilities')
      .then(setHak)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
      })
  }, [lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Satyalancana tidak tersedia di server saat ini.</strong>
          <p>Layanan ini sedang dialihkan. Data Master Personel tidak terpengaruh; coba lagi beberapa saat lagi.</p>
        </div>
      </section>
    )
  if (hak && !hak.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="status">
          <strong>Akun ini belum memiliki akses Satyalancana.</strong>
          <p>Hubungi administrator untuk hak baca Satyalancana Subbagsumda.</p>
        </div>
      </section>
    )
  const aktif: TabSl = tab === 'register' ? 'register' : tab === 'rekap' ? 'rekap' : 'calon'
  const tombol = (t: TabSl, label: string) => (
    <button type="button" className={aktif === t ? 'is-on' : ''} aria-pressed={aktif === t} onClick={() => onTab(t)}>
      {label}
    </button>
  )
  return (
    <section className="sdl-sumda">
      <nav className="sdl-sumda__tabs" aria-label="Bagian Satyalancana">
        {tombol('calon', 'Calon')}
        {tombol('register', 'Register penerimaan')}
        {tombol('rekap', 'Rekap')}
      </nav>
      {aktif === 'calon' ? (
        <CalonView onLost={lost} hak={hak} />
      ) : aktif === 'register' ? (
        <RegisterView onLost={lost} hak={hak} />
      ) : (
        <RekapView onLost={lost} hak={hak} />
      )}
    </section>
  )
}

function CalonView({ onLost, hak }: { onLost: () => void; hak: Hak | null }) {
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

function RegisterView({ onLost, hak }: { onLost: () => void; hak: Hak | null }) {
  const thn = hak?.tahunIni ?? new Date().getFullYear()
  const [q, setQ] = useState('')
  const [cari, setCari] = useState('')
  const [tahun, setTahun] = useState('')
  const [jenis, setJenis] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(25)
  const [data, setData] = useState<{ items: Sl[]; total: number } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState<{ item: Sl | null } | null>(null)
  useEffect(() => {
    const h = setTimeout(() => setCari(q.trim()), 300)
    return () => clearTimeout(h)
  }, [q])
  useEffect(() => {
    setPage(1)
  }, [cari, tahun, jenis, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (cari) p.set('q', cari)
    if (tahun) p.set('tahun', tahun)
    if (jenis) p.set('jenis', jenis)
    try {
      setData(await api(`/satyalancana?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [cari, tahun, jenis, page, size, onLost])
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
  async function unduh() {
    setBusy(true)
    const p = new URLSearchParams()
    if (tahun) p.set('tahun', tahun)
    if (jenis) p.set('jenis', jenis)
    try {
      await unduhCsvSumda('satyalancana', p.size ? `?${p}` : '', ERRORS)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari</span>
          <input
            type="search"
            value={q}
            maxLength={100}
            placeholder="Cari nama, NRP, NIP, atau nomor Kep"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Tahun Kep</span>
          <select value={tahun} onChange={(e) => setTahun(e.target.value)}>
            <option value="">Semua tahun</option>
            {Array.from({ length: 8 }, (_, i) => thn + 1 - i).map((y) => (
              <option key={y}>{y}</option>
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
        <span className="sdl-sumda__grow" />
        {hak?.canExport && (
          <button type="button" className="btn" disabled={busy} onClick={() => void unduh()}>
            {busy ? 'Mengunduh…' : 'Unduh CSV'}
          </button>
        )}
        {hak?.canManage && (
          <button type="button" className="btn primary" onClick={() => setForm({ item: null })}>
            Catat penerimaan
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
          <table className="data-table sdl-sumda__table sdl-sl__register">
            <thead>
              <tr>
                <th>Personel</th>
                <th>Pangkat</th>
                <th>Jenis</th>
                <th>Nomor Kep</th>
                <th className="is-num">Tanggal Kep</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__empty">
                    <strong>Belum ada penerimaan yang cocok.</strong>
                    <span>Penerimaan dicatat dari tab Calon atau tombol "Catat penerimaan".</span>
                  </td>
                </tr>
              ) : (
                data.items.map((x) => (
                  <tr key={x.id} className="sdl-sumda__click" onClick={() => setOpenId(x.id)}>
                    <td>
                      <div className="sdl-sumda__who">
                        <button
                          type="button"
                          className="sdl-sumda__link"
                          onClick={(e) => {
                            e.stopPropagation()
                            setOpenId(x.id)
                          }}
                        >
                          <strong>{x.nama}</strong>
                        </button>
                        <span className="sdl-sumda__mono">
                          {labelNomor(x)}
                          {x.bagian ? ` · ${x.bagian}` : ''}
                        </span>
                      </div>
                    </td>
                    <td>{x.pangkatLabel || x.pangkat || '—'}</td>
                    <td className="sdl-sl__jenis">
                      <strong>SL {x.jenis}</strong>
                    </td>
                    <td className="sdl-sumda__mono">{x.kepNomor}</td>
                    <td className="is-num sdl-sumda__mono">{tgl(x.kepTanggal)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="penerimaan" />
      </div>
      <p className="sdl-sumda__rule">
        Register berisi penerimaan Satyalancana yang Kep-nya sudah terbit. Mencatat penerimaan sekaligus mengisi kolom
        SL jenis itu di Master Personel dengan "Ada" bila masih kosong. Koreksi dan arsip di sini tidak mengubah Master.
      </p>
      {form && (
        <FormSl
          item={form.item}
          onClose={() => setForm(null)}
          onSaved={(id) => {
            setForm(null)
            setOpenId(id)
            void load()
          }}
        />
      )}
      {openId && (
        <DetailSl
          id={openId}
          hak={hak}
          onClose={() => setOpenId(null)}
          onChanged={() => void load()}
          onLost={onLost}
          onEdit={(k) => {
            setOpenId(null)
            setForm({ item: k })
          }}
        />
      )}
    </>
  )
}

function DetailSl({
  id,
  hak,
  onClose,
  onChanged,
  onLost,
  onEdit,
}: {
  id: string
  hak: Hak | null
  onClose: () => void
  onChanged: () => void
  onLost: () => void
  onEdit: (k: Sl) => void
}) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const muat = useCallback(async () => {
    try {
      setD(await api<Detail>(`/satyalancana/${enc(id)}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [id, onLost])
  useEffect(() => {
    void muat()
  }, [muat])
  if (!d)
    return (
      <Shade onClose={onClose} label="Detail Satyalancana">
        <p className="sdl-sumda__muted">{error || 'Memuat…'}</p>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </Shade>
    )
  const x = d.item
  async function arsip() {
    const ok = await confirmDialog(
      `Arsipkan catatan SL ${x.jenis} ${x.nama}? Kolom SL ${x.jenis} di Master Personel TIDAK dikosongkan otomatis: bila penerimaan ini memang keliru, ubah Master secara manual.`,
      { confirmLabel: 'Arsipkan', danger: true },
    )
    if (!ok) return
    setBusy(true)
    try {
      await api(`/satyalancana/${enc(x.id)}?version=${x.version}`, 'DELETE')
      showToast('Catatan diarsipkan.')
      onChanged()
      onClose()
    } catch (e) {
      showToast((e as Error).message, 'error')
      void muat()
    } finally {
      setBusy(false)
    }
  }
  const baris = (dt: string, dd: string, mono = false) => (
    <div>
      <dt>{dt}</dt>
      <dd className={mono ? 'sdl-sumda__mono' : undefined}>{dd === '' ? '—' : dd}</dd>
    </div>
  )
  return (
    <Shade onClose={onClose} label={`Satyalancana ${x.nama}`} busy={busy}>
      <header>
        <span className="sdl-progar__eyebrow">SATYALANCANA PENGABDIAN {x.jenis} TAHUN</span>
        <h2>{x.nama}</h2>
        <p>
          <span className="sdl-sumda__mono">{labelNomor(x)}</span>
          {x.pangkatLabel ? ` · ${x.pangkatLabel}` : ''}
          {x.bagian ? ` · ${x.bagian}` : ''}
        </p>
      </header>
      <dl className="sdl-sumda__detail">
        {baris('Nomor Kep', x.kepNomor, true)}
        {baris('Tanggal Kep', tgl(x.kepTanggal), true)}
        {baris('Dicatat oleh', x.createdByName)}
        {baris('Dicatat pada', waktu(x.createdAt), true)}
      </dl>
      {x.keterangan && (
        <div className="sdl-sumda__catatan">
          <strong>Keterangan</strong>
          <p>{x.keterangan}</p>
        </div>
      )}
      {d.personel && (
        <p className="sdl-sumda__rule">
          Kolom SL {x.jenis} di Master Personel sekarang: <strong>{d.personel.sl || 'kosong'}</strong>.
        </p>
      )}
      <section className="sdl-sumda__riwayat" aria-label="Riwayat">
        <strong>Riwayat{d.riwayatTerpotong ? ' (200 terbaru)' : ''}</strong>
        <ol>
          {d.riwayat.map((h, i) => (
            <li key={i}>
              <span className="sdl-sumda__mono">{waktu(h.pada)}</span>
              <span>
                {PERISTIWA[h.peristiwa] ?? h.peristiwa}
                {h.masterDiisi && ` · kolom SL ${x.jenis} Master diisi "Ada"`}
                {h.fields.length > 0 && ` — ${h.fields.map((f) => LABEL_FIELD[f] ?? f).join(', ')}`}
              </span>
              <span className="sdl-sumda__muted">{h.oleh}</span>
            </li>
          ))}
        </ol>
      </section>
      <footer>
        {hak?.canManage && (
          <button type="button" className="btn sdl-progar__danger" disabled={busy} onClick={() => void arsip()}>
            Arsipkan
          </button>
        )}
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" onClick={onClose}>
          Tutup
        </button>
        {hak?.canManage && (
          <button type="button" className="btn primary" disabled={busy} onClick={() => onEdit(x)}>
            Koreksi
          </button>
        )}
      </footer>
    </Shade>
  )
}

function FormSl({
  awal: awalProp,
  item,
  onClose,
  onSaved,
}: {
  awal?: Awal
  item?: Sl | null
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const [awal, setAwal] = useState<Awal | null>(awalProp ?? null)
  const [jenis, setJenis] = useState<string>(awalProp?.jenis ? String(awalProp.jenis) : '8')
  const [kepNomor, setKepNomor] = useState(item?.kepNomor ?? '')
  const [kepTanggal, setKepTanggal] = useState(item?.kepTanggal ?? '')
  const [keterangan, setKeterangan] = useState(item?.keterangan ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const koreksi = Boolean(item)
  const jenisTetap = koreksi || Boolean(awalProp?.jenis)
  const j = item ? item.jenis : Number(jenis)
  async function pilih(p: PersonelCari) {
    setError('')
    try {
      const m = (await api<{ item: { tmtMds: string; tmtPangkatPertama: string } }>(`/personel/${enc(p.id)}`)).item
      setAwal({ personel: p, jenis: null, tanggalDasar: m.tmtMds || m.tmtPangkatPertama || '' })
    } catch (e) {
      setError((e as Error).message)
    }
  }
  function periksa(): string {
    if (!koreksi && !awal) return 'Pilih personel.'
    if (!kepNomor.trim()) return 'Isi nomor Kep.'
    if (!tanggalSah(kepTanggal)) return 'Isi tanggal Kep.'
    if (kepTanggal > batasKep()) return ERRORS.kep_masa_depan
    if (!koreksi && awal && belumMemenuhi(awal.tanggalDasar, j, kepTanggal)) return ERRORS.belum_memenuhi
    return ''
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const salah = periksa()
    if (salah) {
      setError(salah)
      return
    }
    const isi = { kepNomor: kepNomor.trim(), kepTanggal, keterangan: keterangan.trim() }
    setBusy(true)
    setError('')
    try {
      if (item) {
        const r = await api<{ item: Sl }>(`/satyalancana/${enc(item.id)}`, 'PATCH', { ...isi, version: item.version })
        showToast('Koreksi disimpan.')
        onSaved(r.item.id)
      } else {
        const r = await api<{ item: Sl; master: { sl: string } | null }>('/satyalancana', 'POST', {
          personelId: awal!.personel.id,
          jenis: j,
          ...isi,
        })
        showToast(r.master ? `Penerimaan dicatat; kolom SL ${j} Master Personel diisi "Ada".` : 'Penerimaan dicatat.')
        onSaved(r.item.id)
      }
    } catch (err) {
      if (err instanceof ApiError && ['version_conflict', 'not_found'].includes(err.code)) {
        showToast(err.message, 'error')
        onClose()
        return
      }
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const nama = item ? item.nama : awal?.personel.nama
  const nomor = item ? labelNomor(item) : awal ? labelNomor(awal.personel) : ''
  const judul = koreksi ? 'Koreksi penerimaan' : 'Catat penerimaan Satyalancana'
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">SATYALANCANA</span>
          <h2>{judul}</h2>
          {nama ? (
            <p>
              <strong>{nama}</strong> <span className="sdl-sumda__mono">{nomor}</span>
              {awal?.tanggalDasar && !koreksi && (
                <>
                  {' '}
                  · dasar hitung <span className="sdl-sumda__mono">{tgl(awal.tanggalDasar)}</span>
                </>
              )}
            </p>
          ) : (
            <p>Pilih personel dari Master Personel. Untuk calon tahun ini, lebih mudah mencatat dari tab Calon.</p>
          )}
        </header>
        {!koreksi && !awal && (
          <div className="sdl-progar__fields">
            <label>
              <span>
                Personel<b aria-hidden="true"> *</b>
              </span>
              <CariPersonel statusAktif={false} onPilih={(p) => void pilih(p)} />
            </label>
          </div>
        )}
        {(koreksi || awal) && (
          <div className="sdl-progar__fields sdl-sumda__grid">
            <label>
              <span>
                Jenis<b aria-hidden="true"> *</b>
              </span>
              <select value={j} disabled={jenisTetap} onChange={(e) => setJenis(e.target.value)}>
                {JENIS.map((n) => (
                  <option key={n} value={n}>
                    Satyalancana Pengabdian {n} tahun
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>
                Tanggal Kep<b aria-hidden="true"> *</b>
              </span>
              <input
                type="date"
                min="1960-01-01"
                max={batasKep()}
                value={kepTanggal}
                onChange={(e) => setKepTanggal(e.target.value)}
              />
            </label>
            <label className="sdl-sumda__wide">
              <span>
                Nomor Kep<b aria-hidden="true"> *</b>
              </span>
              <input
                value={kepNomor}
                maxLength={100}
                placeholder="mis. Kep/123/VII/2026"
                onChange={(e) => setKepNomor(e.target.value)}
              />
            </label>
            <label className="sdl-sumda__wide">
              <span>Keterangan</span>
              <input value={keterangan} maxLength={200} onChange={(e) => setKeterangan(e.target.value)} />
            </label>
          </div>
        )}
        {!koreksi && awal && (
          <p className="sdl-sumda__rule">
            Menyimpan sekaligus mengisi kolom SL {j} di Master Personel dengan "Ada" bila masih kosong (nilai
            "Ada"/"Sudah" yang sudah ada tidak ditimpa), sehingga personel ini keluar dari daftar Calon.
          </p>
        )}
        {koreksi && <p className="sdl-sumda__rule">Koreksi hanya mengubah register; Master Personel tidak disentuh.</p>}
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={busy || (!koreksi && !awal)}>
            {busy ? 'Menyimpan…' : koreksi ? 'Simpan koreksi' : 'Catat'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

function RekapView({ onLost, hak }: { onLost: () => void; hak: Hak | null }) {
  const tahunIni = hak?.tahunIni ?? new Date().getFullYear()
  const [tahun, setTahun] = useState<number | null>(null)
  const [data, setData] = useState<Rekap | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      setData(await api<Rekap>(`/satyalancana/rekap${tahun ? `?tahun=${tahun}` : ''}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [tahun, onLost])
  useEffect(() => {
    void load()
  }, [load])
  const tengah = data?.tahun[1] ?? tahunIni
  const sel = (n: number) => (n === 0 ? <span className="sdl-sumda__muted">–</span> : angka(n))
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label>
          <span>Tahun tengah</span>
          <select value={tengah} disabled={!data} onChange={(e) => setTahun(Number(e.target.value))}>
            {Array.from({ length: 9 }, (_, i) => tahunIni + 2 - i).map((y) => (
              <option key={y} value={y}>
                {y - 1}–{y + 1}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="sdl-sl__rekap">
        <div className="panel table-panel">
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table sdl-kgb__rekap">
              <caption>Penerimaan per tahun Kep</caption>
              <thead>
                <tr>
                  <th scope="col">Jenis</th>
                  {data?.tahun.map((y) => (
                    <th key={y} scope="col" className="is-num">
                      {y}
                    </th>
                  ))}
                  <th scope="col" className="is-num">
                    Jumlah
                  </th>
                </tr>
              </thead>
              <tbody>
                {data === null ? (
                  <tr>
                    <td colSpan={5} className="sdl-sumda__muted">
                      Memuat…
                    </td>
                  </tr>
                ) : (
                  data.perJenis.map((b) => (
                    <tr key={b.jenis}>
                      <th scope="row">SL {b.jenis} tahun</th>
                      {b.perTahun.map((n, i) => (
                        <td key={i} className="is-num sdl-sumda__mono">
                          {sel(n)}
                        </td>
                      ))}
                      <td className="is-num sdl-sumda__mono">
                        <strong>{angka(b.total)}</strong>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {data && (
                <tfoot>
                  <tr className="sdl-kgb__total">
                    <th scope="row">Jumlah</th>
                    {data.total.perTahun.map((n, i) => (
                      <td key={i} className="is-num sdl-sumda__mono">
                        {angka(n)}
                      </td>
                    ))}
                    <td className="is-num sdl-sumda__mono">{angka(data.total.total)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
        <div className="panel table-panel">
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table sdl-kgb__rekap">
              <caption>Calon per 1 Juli {tengah} dan selisih data</caption>
              <thead>
                <tr>
                  <th scope="col">Jenis</th>
                  <th scope="col" className="is-num">
                    Calon baru
                  </th>
                  <th scope="col" className="is-num">
                    Tertunggak
                  </th>
                  <th
                    scope="col"
                    className="is-num"
                    title="Kolom SL di Master terisi, tetapi belum ada catatan Kep di register"
                  >
                    Tanpa catatan Kep
                  </th>
                  <th
                    scope="col"
                    className="is-num"
                    title="Ada catatan Kep di register, tetapi kolom SL di Master kosong lagi"
                  >
                    Master kosong
                  </th>
                </tr>
              </thead>
              <tbody>
                {data === null ? (
                  <tr>
                    <td colSpan={5} className="sdl-sumda__muted">
                      Memuat…
                    </td>
                  </tr>
                ) : (
                  JENIS.map((j) => (
                    <tr key={j}>
                      <th scope="row">SL {j} tahun</th>
                      <td className="is-num sdl-sumda__mono">{sel(data.calon[j]?.baru ?? 0)}</td>
                      <td className="is-num sdl-sumda__mono">{sel(data.calon[j]?.tertunggak ?? 0)}</td>
                      <td className="is-num sdl-sumda__mono">{sel(data.tanpaCatatanKep[j] ?? 0)}</td>
                      <td
                        className={`is-num sdl-sumda__mono${(data.registerTanpaMaster[j] ?? 0) > 0 ? ' sdl-kgb__lewat' : ''}`}
                      >
                        {sel(data.registerTanpaMaster[j] ?? 0)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <p className="sdl-sumda__rule">
        Penerimaan dihitung per tahun tanggal Kep dari register (catatan yang diarsipkan tidak dihitung). "Tanpa catatan
        Kep" = kolom SL di Master Personel sudah terisi (mis. dari impor Excel) tetapi Kep-nya belum dicatat di
        register. "Master kosong" = sudah ada catatan Kep tetapi kolom SL di Master dikosongkan lagi; periksa Master
        Personel.
        {data && data.belumAdaTmt > 0
          ? ` ${angka(data.belumAdaTmt)} personel Polri Aktif belum punya TMT untuk dihitung.`
          : ''}
      </p>
    </>
  )
}
