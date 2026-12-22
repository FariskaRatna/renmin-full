import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Pager, type PagerState } from './PaginationR5H5'
import SumdaKgbImporR5H39 from './SumdaKgbImporR5H39'
import {
  ApiError,
  BULAN,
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
import { confirmDialog, showToast } from './UIFeedback'
import './ProgarR5H11.css'
import './SumdaPersonelR5H27.css'
import './SumdaKarierR5H28.css'
import './SumdaLayananR5H30.css'
import './SumdaR5H34.css'
import './SumdaR5H39.css'

type Status = 'terlewat' | 'jatuh_tempo' | 'akan_datang' | 'tercatat' | 'belum_ada_tmt'
type BarisJadwal = {
  personel: {
    id: string
    nrp: string
    nip: string
    nama: string
    jenis: string
    pangkat: string
    pangkatLabel: string
    bagian: string
    version: number
  }
  tmtKgb: string
  mkg: number | null
  kgb: string
  sisaHari: number | null
  status: Status
  sudahTercatat: boolean
  menjelangPensiun: boolean
  setelahPensiun: boolean
  tanggalPensiun: string
  usulan: { tmt: string; mkg: number | null; berikutnya: string; mkgBerikutnya: number | null } | null
}
type Jadwal = { ringkas: Record<Status, number>; items: BarisJadwal[]; total: number; page: number; size: number }
type Hak = {
  canRead: boolean
  canManage: boolean
  canImport: boolean
  canExport: boolean
  ambangHari: number
  bulanPensiun: number
}
type Kgb = {
  id: string
  personelId: string
  nama: string
  nrp: string
  nip: string
  jenis: string
  pangkatKode: string
  pangkatLabel: string
  pangkatGolongan: string
  bagian: string
  tmt: string
  mkg: number
  gajiLama: number
  gajiBaru: number
  kepDari: string
  kepNomor: string
  kepTanggal: string
  kepTmt: string
  kepMkg: string
  berikutnya: string
  sudahMaksimal: boolean
  skGajiNomor: string
  skGajiTanggal: string
  keterangan: string
  sumber: 'manual' | 'impor'
  version: number
  createdAt: string
  createdByName: string
  updatedAt: string
  updatedByName: string
}
type Riwayat = {
  peristiwa: 'catat' | 'koreksi' | 'arsip' | 'impor'
  fields: string[]
  masterMaju: boolean
  oleh: string
  pada: string
}
type Detail = {
  item: Kgb
  personel: { tmtKgb: string; kgb: string; version: number } | null
  riwayat: Riwayat[]
  riwayatTerpotong: boolean
}
type Rekap = {
  tahun: number[]
  kelompok: {
    kode: string
    baris: { pangkatKode: string; label: string; perTahun: number[]; total: number }[]
    subtotal: { perTahun: number[]; total: number }
  }[]
  total: { perTahun: number[]; total: number }
  tanpaSkGaji: number
}
type Awal = {
  personel: {
    id: string
    nrp: string
    nip: string
    nama: string
    jenis: string
    pangkat: string
    pangkatLabel: string
    bagian: string
    version: number
  }
  tmtKgb: string
  kgb: string
  usulan: BarisJadwal['usulan']
}
export type TabKgb = 'jadwal' | 'register' | 'rekap' | 'impor'

const STATUS: { kode: Status; label: string }[] = [
  { kode: 'terlewat', label: 'Terlewat' },
  { kode: 'jatuh_tempo', label: 'Jatuh tempo' },
  { kode: 'akan_datang', label: 'Akan datang' },
  { kode: 'tercatat', label: 'Sudah tercatat' },
  { kode: 'belum_ada_tmt', label: 'Belum ada TMT' },
]
const LABEL: Record<Status, string> = Object.fromEntries(STATUS.map((s) => [s.kode, s.label])) as Record<Status, string>
const KELAS: Record<Status, string> = {
  terlewat: 'sdl-sumda__tahap is-due',
  jatuh_tempo: 'sdl-sumda__tahap is-h-30',
  akan_datang: 'sdl-sumda__tahap is-h-60',
  tercatat: 'sdl-sumda__status is-aktif',
  belum_ada_tmt: 'sdl-sumda__status is-nonaktif',
}
const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  invalid_rank:
    'Pangkat/golongan tidak dikenali untuk jenis personel ini (Polri: mis. AKP, BRIPKA; PNS: mis. III/b atau Penata Muda Tk.I III/b).',
  duplicate_kgb: 'KGB personel ini pada TMT tersebut sudah ada di register.',
  personel_terarsip: 'Personel sudah diarsipkan di Master Personel.',
  personel_berubah:
    'Master Personel orang ini baru saja diubah orang lain. Data dimuat ulang; periksa lalu simpan lagi. Tidak ada yang tersimpan.',
  master_lebih_baru:
    'TMT KGB di Master Personel sudah lebih baru dari yang akan diisikan. Matikan "Perbarui Master Personel" atau periksa Master.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  tmt_lebih_tua_dari_master:
    'TMT yang dicatat lebih tua dari TMT KGB di Master Personel. Untuk KGB lama, matikan "Perbarui Master Personel".',
  master_terlalu_jauh: 'TMT KGB baru di Master paling jauh 3 tahun setelah TMT yang dicatat.',
  maksimal_terlalu_dini:
    'KGB baru bisa ditandai sudah maksimal mulai MKG 26. Untuk MKG lebih kecil, isi KGB berikutnya.',
  not_found: 'Data tidak ditemukan (mungkin sudah diarsipkan).',
  terlalu_banyak: 'Data terlalu banyak untuk diunduh sekaligus.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'KGB tidak tersedia di server saat ini.')
const enc = encodeURIComponent
const angka = (n: number) => n.toLocaleString('id-ID')
const RUPIAH = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
const rupiah = (n: number) => RUPIAH.format(n)
const KGB_MAKS = 'SUDAH MAKSIMAL'
const MKG_MAKS = 40
const MKG_MIN_MAKSIMAL = 26
const MAJU_MAKS_TAHUN = 3
const tambahTahun = (d: string, n: number) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${Number(d.slice(0, 4)) + n}${d.slice(4)}` : ''
function bacaGaji(s: string): number | null {
  const t = s.replace(/^\s*Rp\.?\s*/i, '').replace(/[.\s]/g, '')
  if (!/^\d{1,10}$/.test(t)) return null
  const n = Number(t)
  return n >= 1 && n <= 1_000_000_000 ? n : null
}
const LABEL_FIELD: Record<string, string> = {
  pangkatGolongan: 'pangkat/golongan',
  bagian: 'bagian',
  tmt: 'TMT',
  mkg: 'MKG',
  gajiLama: 'gaji lama',
  gajiBaru: 'gaji baru',
  kepDari: 'KEP dari',
  kepNomor: 'nomor KEP',
  kepTanggal: 'tanggal KEP',
  kepTmt: 'TMT KEP',
  kepMkg: 'masa kerja golongan',
  berikutnya: 'KGB berikutnya',
  sudahMaksimal: 'sudah maksimal',
  skGajiNomor: 'nomor SK gaji',
  skGajiTanggal: 'tanggal SK gaji',
  keterangan: 'keterangan',
  masterDikoreksi: 'Master diisi berbeda dari usulan +2',
}
const PERISTIWA: Record<string, string> = {
  catat: 'Dicatat',
  koreksi: 'Dikoreksi',
  arsip: 'Diarsipkan',
  impor: 'Diimpor dari RAKAP',
}

function sisa(n: number | null) {
  if (n === null) return '—'
  if (n === 0) return 'hari ini'
  return n > 0 ? `${angka(n)} hari lagi` : `lewat ${angka(-n)} hari`
}

export default function SumdaKgbR5H39({ tab, onTab }: { tab?: string; onTab: (t: TabKgb) => void }) {
  const [unavailable, setUnavailable] = useState(false)
  const [hak, setHak] = useState<Hak | null>(null)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    api<Hak>('/kgb/capabilities')
      .then(setHak)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
      })
  }, [lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>KGB tidak tersedia di server saat ini.</strong>
          <p>Layanan ini sedang dialihkan. Data Master Personel tidak terpengaruh; coba lagi beberapa saat lagi.</p>
        </div>
      </section>
    )
  if (hak && !hak.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="status">
          <strong>Akun ini belum memiliki akses KGB.</strong>
          <p>Hubungi administrator untuk hak baca KGB Subbagsumda.</p>
        </div>
      </section>
    )
  const aktif: TabKgb =
    tab === 'register' ? 'register' : tab === 'rekap' ? 'rekap' : tab === 'impor' && hak?.canImport ? 'impor' : 'jadwal'
  const tombol = (t: TabKgb, label: string) => (
    <button type="button" className={aktif === t ? 'is-on' : ''} aria-pressed={aktif === t} onClick={() => onTab(t)}>
      {label}
    </button>
  )
  return (
    <section className="sdl-sumda">
      <nav className="sdl-sumda__tabs" aria-label="Bagian KGB">
        {tombol('jadwal', 'Jadwal')}
        {tombol('register', 'Register KGB selesai')}
        {tombol('rekap', 'Rekap')}
        {hak?.canImport && tombol('impor', 'Impor RAKAP')}
      </nav>
      {aktif === 'jadwal' ? (
        <JadwalView onLost={lost} hak={hak} />
      ) : aktif === 'register' ? (
        <RegisterView onLost={lost} hak={hak} onImpor={() => onTab('impor')} />
      ) : aktif === 'rekap' ? (
        <RekapView onLost={lost} />
      ) : (
        <SumdaKgbImporR5H39 onSelesai={() => onTab('register')} onLost={lost} />
      )}
    </section>
  )
}

function JadwalView({ onLost, hak }: { onLost: () => void; hak: Hak | null }) {
  const [status, setStatus] = useState<Status | ''>('')
  const [q, setQ] = useState('')
  const [cari, setCari] = useState('')
  const [bulan, setBulan] = useState('')
  const [tanda, setTanda] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(25)
  const [data, setData] = useState<Jadwal | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [catat, setCatat] = useState<Awal | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setCari(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])
  useEffect(() => {
    setPage(1)
  }, [status, cari, bulan, tanda, size])
  const saring = useCallback(
    (denganHalaman: boolean) => {
      const p = new URLSearchParams()
      if (denganHalaman) {
        p.set('page', String(page))
        p.set('size', String(size))
      }
      if (status) p.set('status', status)
      if (cari) p.set('q', cari)
      if (bulan) p.set('bulan', bulan)
      if (tanda) p.set('tanda', tanda)
      return p
    },
    [status, cari, bulan, tanda, page, size],
  )
  const load = useCallback(async () => {
    try {
      setData(await api<Jadwal>(`/kgb/jadwal?${saring(true)}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [saring, onLost])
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
    if (status) p.set('status', status)
    if (tanda === 'menjelang_pensiun') p.set('tanda', tanda)
    try {
      await unduhCsvSumda('kgb-jadwal', p.size ? `?${p}` : '', ERRORS)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const r = data?.ringkas
  const ambang = hak?.ambangHari ?? 90
  const kelola = hak?.canManage === true
  const kolom = kelola ? 8 : 7
  const bisaCatat = (x: BarisJadwal) =>
    kelola && x.usulan !== null && (x.status === 'terlewat' || x.status === 'jatuh_tempo')
  const pilihanBulan = useMemo(() => {
    const k = new Date()
    const out: { v: string; l: string }[] = []
    for (let i = -6; i <= 18; i++) {
      const d = new Date(k.getFullYear(), k.getMonth() + i, 1)
      out.push({
        v: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        l: `${BULAN[d.getMonth()]} ${d.getFullYear()}`,
      })
    }
    return out
  }, [])
  return (
    <>
      <div className="sdl-sumda__tabs sdl-kgb__status" role="group" aria-label="Saring status KGB">
        <button
          type="button"
          className={status === '' ? 'is-on' : ''}
          aria-pressed={status === ''}
          onClick={() => setStatus('')}
        >
          Semua
        </button>
        {STATUS.map((s) => (
          <button
            key={s.kode}
            type="button"
            className={status === s.kode ? 'is-on' : ''}
            aria-pressed={status === s.kode}
            onClick={() => setStatus(s.kode)}
          >
            {s.kode === 'jatuh_tempo' ? `Jatuh tempo ≤ ${ambang} hari` : s.label}
            <span>{r ? angka(r[s.kode]) : '–'}</span>
          </button>
        ))}
      </div>
      <div className="sdl-sumda__toolbar">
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
        <label>
          <span className="sdl-sumda__sr">Bulan TMT KGB</span>
          <select value={bulan} onChange={(e) => setBulan(e.target.value)}>
            <option value="">Semua bulan</option>
            {pilihanBulan.map((b) => (
              <option key={b.v} value={b.v}>
                {b.l}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Tanda pensiun</span>
          <select value={tanda} onChange={(e) => setTanda(e.target.value)}>
            <option value="">Semua personel</option>
            <option value="menjelang_pensiun">KGB menjelang pensiun</option>
            <option value="setelah_pensiun">KGB setelah pensiun</option>
          </select>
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
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-kgb__jadwal">
            <thead>
              <tr>
                <th>Personel</th>
                <th>Pangkat</th>
                <th className="is-num">TMT KGB</th>
                <th className="is-num">MKG</th>
                <th className="is-num">Sisa</th>
                <th>Status</th>
                <th className="is-num">Berikutnya</th>
                {kelola && (
                  <th>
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
                    <strong>Tidak ada personel yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((x) => (
                  <tr key={x.personel.id}>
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
                    <td className="is-num sdl-sumda__mono">
                      <strong>{x.tmtKgb ? tgl(x.tmtKgb) : '—'}</strong>
                    </td>
                    <td className="is-num sdl-sumda__mono">{x.mkg ?? (x.kgb || '—')}</td>
                    <td className={`is-num sdl-sumda__mono${x.status === 'terlewat' ? ' sdl-kgb__lewat' : ''}`}>
                      {x.status === 'tercatat' || x.status === 'belum_ada_tmt' ? '—' : sisa(x.sisaHari)}
                    </td>
                    <td>
                      <span className={KELAS[x.status]}>{LABEL[x.status]}</span>
                      {x.menjelangPensiun && (
                        <span className="sdl-sumda__flag" title={`Pensiun ${tgl(x.tanggalPensiun)}`}>
                          Menjelang pensiun
                        </span>
                      )}
                      {x.setelahPensiun && (
                        <span className="sdl-sumda__flag" title={`Pensiun ${tgl(x.tanggalPensiun)}`}>
                          Setelah pensiun
                        </span>
                      )}
                    </td>
                    <td className="is-num sdl-sumda__mono sdl-sumda__muted">
                      {x.usulan ? (
                        <>
                          {tgl(x.usulan.berikutnya)}
                          {x.usulan.mkgBerikutnya !== null && (
                            <small className="sdl-kgb__mkg">MKG {x.usulan.mkgBerikutnya}</small>
                          )}
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    {kelola && (
                      <td className="sdl-kgb__aksi">
                        {bisaCatat(x) && (
                          <button
                            type="button"
                            className="btn"
                            aria-label={`Catat KGB selesai ${x.personel.nama}`}
                            onClick={() =>
                              setCatat({ personel: x.personel, tmtKgb: x.tmtKgb, kgb: x.kgb, usulan: x.usulan })
                            }
                          >
                            Catat selesai
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="personel" />
      </div>
      <p className="sdl-sumda__rule">
        Jadwal dihitung dari kolom TMT KGB dan KGB (MKG) di Master Personel, untuk personel Aktif yang belum mencapai
        batas MKG. "Jatuh tempo" = TMT KGB dalam {ambang} hari ke depan; "Sudah tercatat" = KGB pada TMT itu sudah ada
        di register. KGB berikutnya = TMT + 2 tahun, MKG + 2. Tanda menjelang pensiun: TMT KGB jatuh dalam{' '}
        {hak?.bulanPensiun ?? 6} bulan terakhir sebelum tanggal pensiun.
      </p>
      {catat && (
        <FormKgb
          awal={catat}
          onClose={() => setCatat(null)}
          onSaved={() => {
            setCatat(null)
            void load()
          }}
          onReload={() => {
            setCatat(null)
            void load()
          }}
        />
      )}
    </>
  )
}

function RegisterView({ onLost, hak, onImpor }: { onLost: () => void; hak: Hak | null; onImpor: () => void }) {
  const thn = new Date().getFullYear()
  const [q, setQ] = useState('')
  const [cari, setCari] = useState('')
  const [tahun, setTahun] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(25)
  const [data, setData] = useState<{ items: Kgb[]; total: number } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState<{ item: Kgb | null } | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setCari(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])
  useEffect(() => {
    setPage(1)
  }, [cari, tahun, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (cari) p.set('q', cari)
    if (tahun) p.set('tahun', tahun)
    try {
      setData(await api(`/kgb?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [cari, tahun, page, size, onLost])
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
    try {
      await unduhCsvSumda('kgb', tahun ? `?tahun=${tahun}` : '', ERRORS)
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
            placeholder="Cari nama, NRP, NIP, atau nomor SK gaji"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Tahun SK gaji</span>
          <select value={tahun} onChange={(e) => setTahun(e.target.value)}>
            <option value="">Semua tahun</option>
            {Array.from({ length: 8 }, (_, i) => thn + 1 - i).map((y) => (
              <option key={y}>{y}</option>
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
            Catat KGB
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
          <table className="data-table sdl-sumda__table sdl-kgb__register">
            <thead>
              <tr>
                <th>Personel</th>
                <th>Pangkat/golongan</th>
                <th className="is-num">TMT</th>
                <th className="is-num">MKG</th>
                <th className="is-num">Gaji baru</th>
                <th>SK gaji</th>
                <th className="is-num">Berikutnya</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={7} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="sdl-sumda__empty">
                    <strong>Belum ada KGB yang cocok.</strong>
                    <span>
                      {hak?.canImport ? (
                        <>
                          Isi dari berkas RAKAP lewat{' '}
                          <button type="button" className="sdl-sumda__link" onClick={onImpor}>
                            Impor RAKAP
                          </button>
                          , atau catat dari tab Jadwal.
                        </>
                      ) : (
                        'KGB dicatat dari tab Jadwal atau impor RAKAP oleh operator yang berwenang.'
                      )}
                    </span>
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
                    <td>
                      {x.pangkatGolongan}
                      {x.sumber === 'impor' && <small>dari impor RAKAP</small>}
                    </td>
                    <td className="is-num sdl-sumda__mono">
                      <strong>{tgl(x.tmt)}</strong>
                    </td>
                    <td className="is-num sdl-sumda__mono">{x.mkg}</td>
                    <td className="is-num sdl-sumda__mono">
                      {rupiah(x.gajiBaru)}
                      <small>dari {rupiah(x.gajiLama)}</small>
                    </td>
                    <td>
                      {x.skGajiNomor ? (
                        <span className="sdl-sumda__mono">{x.skGajiNomor}</span>
                      ) : (
                        <span className="sdl-sumda__muted">—</span>
                      )}
                      {x.skGajiTanggal && <small className="sdl-sumda__mono">{tgl(x.skGajiTanggal)}</small>}
                    </td>
                    <td className="is-num sdl-sumda__mono sdl-sumda__muted">
                      {x.sudahMaksimal ? 'Sudah maksimal' : tgl(x.berikutnya)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="KGB" />
      </div>
      <p className="sdl-sumda__rule">
        Register berisi KGB yang sudah selesai (SK gaji terbit). Tahun = tahun SK gaji, atau tahun TMT bila SK gaji
        belum diisi. Mencatat dari tab Jadwal dapat sekaligus memajukan TMT KGB dan MKG di Master Personel; koreksi dan
        arsip di sini tidak mengubah Master.
      </p>
      {form && (
        <FormKgb
          item={form.item}
          onClose={() => setForm(null)}
          onReload={() => {
            setForm(null)
            void load()
          }}
          onSaved={(id) => {
            setForm(null)
            setOpenId(id)
            void load()
          }}
        />
      )}
      {openId && (
        <DetailKgb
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

function DetailKgb({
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
  onEdit: (k: Kgb) => void
}) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const muat = useCallback(async () => {
    try {
      setD(await api<Detail>(`/kgb/${enc(id)}`))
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
      <Shade onClose={onClose} label="Detail KGB">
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
      `Arsipkan KGB ${x.nama} TMT ${tgl(x.tmt)}? Master Personel TIDAK dikembalikan otomatis: bila TMT KGB/MKG Master ikut dimajukan saat dicatat, ubah Master secara manual.`,
      { confirmLabel: 'Arsipkan', danger: true },
    )
    if (!ok) return
    setBusy(true)
    try {
      await api(`/kgb/${enc(x.id)}?version=${x.version}`, 'DELETE')
      showToast('KGB diarsipkan.')
      onChanged()
      onClose()
    } catch (e) {
      showToast((e as Error).message, 'error')
      void muat()
    } finally {
      setBusy(false)
    }
  }
  const baris = (dt: string, dd: string | number, mono = false) => (
    <div>
      <dt>{dt}</dt>
      <dd className={mono ? 'sdl-sumda__mono' : undefined}>{dd === '' ? '—' : dd}</dd>
    </div>
  )
  return (
    <Shade onClose={onClose} label={`KGB ${x.nama}`} busy={busy}>
      <header>
        <span className="sdl-progar__eyebrow">KGB SELESAI</span>
        <h2>{x.nama}</h2>
        <p>
          <span className="sdl-sumda__mono">{labelNomor(x)}</span> · {x.pangkatGolongan}
          {x.bagian ? ` · ${x.bagian}` : ''}
        </p>
      </header>
      <dl className="sdl-sumda__detail">
        {baris('TMT', tgl(x.tmt), true)}
        {baris('MKG', `${x.mkg} tahun`, true)}
        {baris('Gaji lama', rupiah(x.gajiLama), true)}
        {baris('Gaji baru', rupiah(x.gajiBaru), true)}
        {baris('Nomor SK gaji', x.skGajiNomor, true)}
        {baris('Tanggal SK gaji', x.skGajiTanggal ? tgl(x.skGajiTanggal) : '', true)}
        {baris('KGB berikutnya', x.sudahMaksimal ? 'Sudah maksimal' : tgl(x.berikutnya), true)}
        {baris('Sumber', x.sumber === 'impor' ? 'Impor RAKAP' : 'Dicatat manual')}
        {baris('KEP dari', x.kepDari)}
        {baris('Nomor KEP', x.kepNomor, true)}
        {baris('Tanggal KEP', x.kepTanggal ? tgl(x.kepTanggal) : '', true)}
        {baris('TMT KEP', x.kepTmt ? tgl(x.kepTmt) : '', true)}
        {baris('Masa kerja golongan', x.kepMkg)}
        {baris('Dicatat oleh', x.createdByName)}
      </dl>
      {x.keterangan && (
        <div className="sdl-sumda__catatan">
          <strong>Keterangan</strong>
          <p>{x.keterangan}</p>
        </div>
      )}
      {d.personel && (
        <p className="sdl-sumda__rule">
          Master Personel sekarang: TMT KGB{' '}
          <strong className="sdl-sumda__mono">{d.personel.tmtKgb ? tgl(d.personel.tmtKgb) : '—'}</strong>, KGB (MKG){' '}
          <strong className="sdl-sumda__mono">{d.personel.kgb || '—'}</strong>.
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
                {h.masterMaju && ' · Master Personel dimajukan'}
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

type Isian = {
  pangkatGolongan: string
  bagian: string
  tmt: string
  mkg: string
  gajiLama: string
  gajiBaru: string
  kepDari: string
  kepNomor: string
  kepTanggal: string
  kepTmt: string
  kepMkg: string
  berikutnya: string
  sudahMaksimal: boolean
  skGajiNomor: string
  skGajiTanggal: string
  keterangan: string
}

function isianDariAwal(a: Awal): Isian {
  const u = a.usulan
  return {
    pangkatGolongan: a.personel.pangkatLabel || a.personel.pangkat || '',
    bagian: a.personel.bagian ?? '',
    tmt: u?.tmt ?? a.tmtKgb ?? '',
    mkg: u?.mkg === null || u?.mkg === undefined ? '' : String(u.mkg),
    gajiLama: '',
    gajiBaru: '',
    kepDari: '',
    kepNomor: '',
    kepTanggal: '',
    kepTmt: '',
    kepMkg: '',
    berikutnya: u?.berikutnya ?? '',
    sudahMaksimal: false,
    skGajiNomor: '',
    skGajiTanggal: '',
    keterangan: '',
  }
}
function isianDariItem(k: Kgb): Isian {
  return {
    pangkatGolongan: k.pangkatGolongan,
    bagian: k.bagian,
    tmt: k.tmt,
    mkg: String(k.mkg),
    gajiLama: String(k.gajiLama),
    gajiBaru: String(k.gajiBaru),
    kepDari: k.kepDari,
    kepNomor: k.kepNomor,
    kepTanggal: k.kepTanggal,
    kepTmt: k.kepTmt,
    kepMkg: k.kepMkg,
    berikutnya: k.berikutnya,
    sudahMaksimal: k.sudahMaksimal,
    skGajiNomor: k.skGajiNomor,
    skGajiTanggal: k.skGajiTanggal,
    keterangan: k.keterangan,
  }
}
const tanggalSah = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`))
const mkgSah = (s: string) => /^\d{1,2}$/.test(s.trim()) && Number(s) <= MKG_MAKS

async function awalDariPersonel(p: PersonelCari): Promise<Awal> {
  const m = (await api<{ item: Awal['personel'] & { tmtKgb: string; kgb: string } }>(`/personel/${enc(p.id)}`)).item
  const mkg = mkgSah(m.kgb ?? '') ? Number(m.kgb) : null
  return {
    personel: {
      id: m.id,
      nrp: m.nrp,
      nip: m.nip,
      nama: m.nama,
      jenis: m.jenis,
      pangkat: m.pangkat,
      pangkatLabel: m.pangkatLabel,
      bagian: m.bagian,
      version: m.version,
    },
    tmtKgb: m.tmtKgb,
    kgb: m.kgb ?? '',
    usulan: m.tmtKgb
      ? {
          tmt: m.tmtKgb,
          mkg,
          berikutnya: tambahTahun(m.tmtKgb, 2),
          mkgBerikutnya: mkg === null ? null : Math.min(mkg + 2, MKG_MAKS),
        }
      : null,
  }
}

function FormKgb({
  awal: awalProp,
  item,
  onClose,
  onSaved,
  onReload,
}: {
  awal?: Awal
  item?: Kgb | null
  onClose: () => void
  onSaved: (id: string) => void
  onReload: () => void
}) {
  const [awal, setAwal] = useState<Awal | null>(awalProp ?? null)
  const [v, setV] = useState<Isian | null>(item ? isianDariItem(item) : awalProp ? isianDariAwal(awalProp) : null)
  const [perbarui, setPerbarui] = useState(true)
  const [mkgMaster, setMkgMaster] = useState(
    awalProp?.usulan?.mkgBerikutnya === null || awalProp?.usulan?.mkgBerikutnya === undefined
      ? ''
      : String(awalProp.usulan.mkgBerikutnya),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const koreksi = Boolean(item)
  const set = (k: keyof Isian) => (e: { target: { value: string } }) =>
    setV((s) => (s ? { ...s, [k]: e.target.value } : s))
  async function pilih(p: PersonelCari) {
    setError('')
    try {
      const a = await awalDariPersonel(p)
      setAwal(a)
      setV(isianDariAwal(a))
      setMkgMaster(
        a.usulan?.mkgBerikutnya === null || a.usulan?.mkgBerikutnya === undefined ? '' : String(a.usulan.mkgBerikutnya),
      )
    } catch (e) {
      setError((e as Error).message)
    }
  }
  function periksa(x: Isian): string {
    if (!koreksi && !awal) return 'Pilih personel.'
    if (x.pangkatGolongan.trim().length < 2) return 'Isi pangkat/golongan.'
    if (!tanggalSah(x.tmt) || !x.tmt.endsWith('-01')) return 'TMT KGB wajib tanggal 1.'
    if (!mkgSah(x.mkg)) return `MKG harus bilangan bulat 0–${MKG_MAKS}.`
    const lama = bacaGaji(x.gajiLama)
    const baru = bacaGaji(x.gajiBaru)
    if (lama === null || baru === null) return 'Gaji lama dan gaji baru wajib angka rupiah bulat (mis. 3.123.400).'
    if (baru < lama) return 'Gaji baru tidak boleh lebih kecil dari gaji lama.'
    if (!x.sudahMaksimal) {
      if (!tanggalSah(x.berikutnya) || !x.berikutnya.endsWith('-01'))
        return 'KGB berikutnya wajib tanggal 1 (atau centang "Sudah maksimal").'
      if (x.berikutnya <= x.tmt) return 'KGB berikutnya harus sesudah TMT.'
    }
    for (const d of [x.kepTanggal, x.kepTmt, x.skGajiTanggal]) if (d && !tanggalSah(d)) return 'Tanggal tidak sah.'
    if (!koreksi && perbarui && !x.sudahMaksimal && !mkgSah(mkgMaster))
      return `MKG baru di Master harus bilangan bulat 0–${MKG_MAKS}.`
    if (!koreksi && perbarui && awal?.tmtKgb && x.tmt < awal.tmtKgb) return ERRORS.tmt_lebih_tua_dari_master
    if (!koreksi && perbarui && x.sudahMaksimal && Number(x.mkg) < MKG_MIN_MAKSIMAL) return ERRORS.maksimal_terlalu_dini
    if (!koreksi && perbarui && !x.sudahMaksimal && x.berikutnya > tambahTahun(x.tmt, MAJU_MAKS_TAHUN))
      return ERRORS.master_terlalu_jauh
    return ''
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !v) return
    const salah = periksa(v)
    if (salah) {
      setError(salah)
      return
    }
    const isi = {
      pangkatGolongan: v.pangkatGolongan.trim(),
      bagian: v.bagian.trim(),
      tmt: v.tmt,
      mkg: Number(v.mkg),
      gajiLama: bacaGaji(v.gajiLama),
      gajiBaru: bacaGaji(v.gajiBaru),
      kepDari: v.kepDari.trim(),
      kepNomor: v.kepNomor.trim(),
      kepTanggal: v.kepTanggal,
      kepTmt: v.kepTmt,
      kepMkg: v.kepMkg.trim(),
      berikutnya: v.sudahMaksimal ? '' : v.berikutnya,
      sudahMaksimal: v.sudahMaksimal,
      skGajiNomor: v.skGajiNomor.trim(),
      skGajiTanggal: v.skGajiTanggal,
      keterangan: v.keterangan.trim(),
    }
    setBusy(true)
    setError('')
    try {
      if (item) {
        const r = await api<{ item: Kgb }>(`/kgb/${enc(item.id)}`, 'PATCH', { ...isi, version: item.version })
        showToast('Koreksi KGB disimpan.')
        onSaved(r.item.id)
      } else {
        const master = perbarui
          ? {
              tmtKgb: v.sudahMaksimal ? '' : v.berikutnya,
              kgb: v.sudahMaksimal ? KGB_MAKS : mkgMaster.trim(),
              personelVersion: awal!.personel.version,
            }
          : undefined
        const r = await api<{ item: Kgb; master: unknown }>('/kgb', 'POST', {
          personelId: awal!.personel.id,
          ...isi,
          ...(master ? { perbaruiMaster: master } : {}),
        })
        showToast(r.master ? 'KGB dicatat dan Master Personel diperbarui.' : 'KGB dicatat.')
        onSaved(r.item.id)
      }
    } catch (err) {
      if (err instanceof ApiError && ['personel_berubah', 'version_conflict', 'not_found'].includes(err.code)) {
        showToast(err.message, 'error')
        onReload()
        return
      }
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const nama = item ? item.nama : awal?.personel.nama
  const nomor = item ? labelNomor(item) : awal ? labelNomor(awal.personel) : ''
  const lama = v ? bacaGaji(v.gajiLama) : null
  const baru = v ? bacaGaji(v.gajiBaru) : null
  return (
    <Shade onClose={onClose} label={koreksi ? 'Koreksi KGB' : 'Catat KGB selesai'} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">KGB</span>
          <h2>{koreksi ? 'Koreksi KGB' : 'Catat KGB selesai'}</h2>
          {nama ? (
            <p>
              <strong>{nama}</strong> <span className="sdl-sumda__mono">{nomor}</span>
              {awal && !koreksi && (
                <>
                  {' '}
                  · Master: TMT KGB <span className="sdl-sumda__mono">{awal.tmtKgb ? tgl(awal.tmtKgb) : '—'}</span>, KGB{' '}
                  {awal.kgb || '—'}
                </>
              )}
            </p>
          ) : (
            <p>Pilih personel dari Master Personel. Untuk personel Aktif, lebih mudah mencatat dari tab Jadwal.</p>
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
        {v && (
          <>
            <div className="sdl-progar__fields sdl-sumda__grid">
              <label>
                <span>
                  TMT KGB<b aria-hidden="true"> *</b>
                </span>
                <input type="date" min="1970-01-01" max="2100-12-01" value={v.tmt} onChange={set('tmt')} />
                <small className="sdl-sumda__sub">Selalu tanggal 1.</small>
              </label>
              <label>
                <span>
                  MKG (tahun)<b aria-hidden="true"> *</b>
                </span>
                <input inputMode="numeric" maxLength={2} value={v.mkg} onChange={set('mkg')} />
              </label>
              <label>
                <span>
                  Pangkat/golongan<b aria-hidden="true"> *</b>
                </span>
                <input value={v.pangkatGolongan} maxLength={40} onChange={set('pangkatGolongan')} />
                <small className="sdl-sumda__sub">Seperti tertulis di SK, mis. AKP atau Penata Muda III/a.</small>
              </label>
              <label>
                <span>Bagian</span>
                <input value={v.bagian} maxLength={200} onChange={set('bagian')} />
              </label>
              <label>
                <span>
                  Gaji lama<b aria-hidden="true"> *</b>
                </span>
                <input
                  inputMode="numeric"
                  className="sdl-kgb__uang"
                  value={v.gajiLama}
                  maxLength={16}
                  placeholder="3.123.400"
                  onChange={set('gajiLama')}
                />
                {lama !== null && <small className="sdl-sumda__sub sdl-sumda__mono">{rupiah(lama)}</small>}
              </label>
              <label>
                <span>
                  Gaji baru<b aria-hidden="true"> *</b>
                </span>
                <input
                  inputMode="numeric"
                  className="sdl-kgb__uang"
                  value={v.gajiBaru}
                  maxLength={16}
                  placeholder="3.221.600"
                  onChange={set('gajiBaru')}
                />
                {baru !== null && (
                  <small className="sdl-sumda__sub sdl-sumda__mono">
                    {rupiah(baru)}
                    {lama !== null && baru >= lama ? ` (+${rupiah(baru - lama)})` : ''}
                  </small>
                )}
              </label>
              <label>
                <span>Nomor SK gaji</span>
                <input value={v.skGajiNomor} maxLength={100} onChange={set('skGajiNomor')} />
              </label>
              <label>
                <span>Tanggal SK gaji</span>
                <input
                  type="date"
                  min="1970-01-01"
                  max="2100-12-31"
                  value={v.skGajiTanggal}
                  onChange={set('skGajiTanggal')}
                />
              </label>
              <label>
                <span>KGB berikutnya{!v.sudahMaksimal && <b aria-hidden="true"> *</b>}</span>
                <input
                  type="date"
                  min="1970-01-01"
                  max="2100-12-01"
                  value={v.sudahMaksimal ? '' : v.berikutnya}
                  disabled={v.sudahMaksimal}
                  onChange={set('berikutnya')}
                />
                <small className="sdl-sumda__sub">Biasanya TMT + 2 tahun.</small>
              </label>
              <label className="sdl-layanan__cek sdl-kgb__maks">
                <input
                  type="checkbox"
                  checked={v.sudahMaksimal}
                  onChange={(e) => setV((s) => (s ? { ...s, sudahMaksimal: e.target.checked } : s))}
                />{' '}
                Sudah maksimal (tidak ada KGB berikutnya)
              </label>
              <label className="sdl-sumda__wide">
                <span>Keterangan</span>
                <input value={v.keterangan} maxLength={100} onChange={set('keterangan')} />
              </label>
            </div>
            <details className="sdl-sumda__lipat" open={koreksi && Boolean(v.kepNomor || v.kepDari)}>
              <summary>Keputusan dasar (KEP) — opsional</summary>
              <div className="sdl-progar__fields sdl-sumda__grid">
                <label>
                  <span>KEP dari</span>
                  <input value={v.kepDari} maxLength={100} onChange={set('kepDari')} />
                </label>
                <label>
                  <span>Nomor KEP</span>
                  <input value={v.kepNomor} maxLength={100} onChange={set('kepNomor')} />
                </label>
                <label>
                  <span>Tanggal KEP</span>
                  <input
                    type="date"
                    min="1960-01-01"
                    max="2100-12-31"
                    value={v.kepTanggal}
                    onChange={set('kepTanggal')}
                  />
                </label>
                <label>
                  <span>TMT KEP</span>
                  <input type="date" min="1960-01-01" max="2100-12-31" value={v.kepTmt} onChange={set('kepTmt')} />
                </label>
                <label className="sdl-sumda__wide">
                  <span>Masa kerja golongan</span>
                  <input
                    value={v.kepMkg}
                    maxLength={40}
                    placeholder="mis. 12 tahun 00 bulan"
                    onChange={set('kepMkg')}
                  />
                </label>
              </div>
            </details>
            {!koreksi && awal && (
              <fieldset className="sdl-kgb__master">
                <legend>
                  <label className="sdl-layanan__cek">
                    <input type="checkbox" checked={perbarui} onChange={(e) => setPerbarui(e.target.checked)} />{' '}
                    Perbarui Master Personel
                  </label>
                </legend>
                {perbarui ? (
                  v.sudahMaksimal ? (
                    <p>
                      KGB di Master diisi <strong>SUDAH MAKSIMAL</strong>; TMT KGB Master tidak diubah. Personel keluar
                      dari Jadwal.
                    </p>
                  ) : (
                    <div className="sdl-kgb__maju">
                      <span>
                        TMT KGB <span className="sdl-sumda__mono">{awal.tmtKgb ? tgl(awal.tmtKgb) : '—'}</span> →{' '}
                        <strong className="sdl-sumda__mono">
                          {tanggalSah(v.berikutnya) ? tgl(v.berikutnya) : '—'}
                        </strong>{' '}
                        <small>(= KGB berikutnya)</small>
                      </span>
                      <label>
                        <span>KGB (MKG) {awal.kgb || '—'} →</span>
                        <input
                          inputMode="numeric"
                          maxLength={2}
                          value={mkgMaster}
                          onChange={(e) => setMkgMaster(e.target.value)}
                          aria-label="MKG baru di Master"
                        />
                      </label>
                    </div>
                  )
                ) : (
                  <p className="sdl-sumda__muted">
                    Master Personel tidak diubah; Jadwal personel ini tetap menunjuk TMT KGB lama sampai Master
                    diperbarui.
                  </p>
                )}
              </fieldset>
            )}
            {koreksi && (
              <p className="sdl-sumda__rule">Koreksi hanya mengubah register; Master Personel tidak disentuh.</p>
            )}
          </>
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
          <button type="submit" className="btn primary" disabled={busy || !v}>
            {busy ? 'Menyimpan…' : koreksi ? 'Simpan koreksi' : 'Catat'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

function RekapView({ onLost }: { onLost: () => void }) {
  const [tahun, setTahun] = useState<number | null>(null)
  const [data, setData] = useState<Rekap | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      setData(await api<Rekap>(`/kgb/rekap${tahun ? `?tahun=${tahun}` : ''}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [tahun, onLost])
  useEffect(() => {
    void load()
  }, [load])
  const tengah = data?.tahun[1] ?? new Date().getFullYear()
  const sel = (n: number) => (n === 0 ? <span className="sdl-sumda__muted">–</span> : angka(n))
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label>
          <span>Tahun tengah</span>
          <select value={tengah} disabled={!data} onChange={(e) => setTahun(Number(e.target.value))}>
            {Array.from({ length: 9 }, (_, i) => new Date().getFullYear() + 2 - i).map((y) => (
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
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-kgb__rekap">
            <caption className="sdl-sumda__sr">
              Rekap KGB selesai per pangkat, {data?.tahun[0]}–{data?.tahun[2]}
            </caption>
            <thead>
              <tr>
                <th scope="col">Pangkat/golongan</th>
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
              ) : data.kelompok.length === 0 ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__empty">
                    <strong>
                      Belum ada KGB di register untuk {data.tahun[0]}–{data.tahun[2]}.
                    </strong>
                  </td>
                </tr>
              ) : (
                data.kelompok.map((k) => [
                  <tr key={k.kode} className="sdl-kgb__kelompok">
                    <th scope="colgroup" colSpan={5}>
                      {k.kode}
                    </th>
                  </tr>,
                  ...k.baris.map((b) => (
                    <tr key={`${k.kode}-${b.pangkatKode}`}>
                      <th scope="row">{b.label}</th>
                      {b.perTahun.map((n, i) => (
                        <td key={i} className="is-num sdl-sumda__mono">
                          {sel(n)}
                        </td>
                      ))}
                      <td className="is-num sdl-sumda__mono">
                        <strong>{angka(b.total)}</strong>
                      </td>
                    </tr>
                  )),
                  <tr key={`${k.kode}-sub`} className="sdl-kgb__subtotal">
                    <th scope="row">Jumlah {k.kode}</th>
                    {k.subtotal.perTahun.map((n, i) => (
                      <td key={i} className="is-num sdl-sumda__mono">
                        {angka(n)}
                      </td>
                    ))}
                    <td className="is-num sdl-sumda__mono">{angka(k.subtotal.total)}</td>
                  </tr>,
                ])
              )}
            </tbody>
            {data && data.kelompok.length > 0 && (
              <tfoot>
                <tr className="sdl-kgb__total">
                  <th scope="row">Jumlah seluruhnya</th>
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
      <p className="sdl-sumda__rule">
        Jumlah KGB selesai di register per tahun SK gaji (atau tahun TMT bila SK gaji belum diisi
        {data && data.tanpaSkGaji > 0
          ? `; ${angka(data.tanpaSkGaji)} KGB di rentang ini belum punya tanggal SK gaji`
          : ''}
        ). Polri dikelompokkan PATI/PAMEN/PAMA/BINTARA/TAMTAMA, PNS menurut golongan (PEMBINA/PENATA/PENGATUR/JURU).
      </p>
    </>
  )
}
