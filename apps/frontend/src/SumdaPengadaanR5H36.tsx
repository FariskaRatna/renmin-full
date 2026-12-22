import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { LampiranPreviewR5F15 } from './LampiranPreviewR5F15'
import { Pager, type PagerState } from './PaginationR5H5'
import { MAKS_PDF, OpsiDaftar, SUMDA_BASE, Shade, TidakTersedia, UUID_RE, makeApi, tgl, waktu } from './SumdaBersama'
import { hariIniWib } from './SumdaCutiR5H30'
import { BlokBelanjaRutin } from './SumdaBelanjaRutinR5H50'
import {
  TahapPaket,
  type Kontrak,
  type Pelaksanaan,
  type Pemilihan,
  type Persiapan,
  type SerahTerima,
  type TahapSelesai,
} from './SumdaAlmatsusPersiapanR5H51'
import { confirmDialog, showToast } from './UIFeedback'
import './ProgarR5H11.css'
import './SumdaPersonelR5H27.css'
import './SumdaKarierR5H28.css'
import './SumdaR5H31.css'
import './SumdaR5H36.css'

export type ViewPengadaan = 'dashboard' | 'paket' | 'rekap' | 'rutin'
type Status = 'Persiapan' | 'Berjalan' | 'Tertunda' | 'Selesai' | 'Dibatalkan'
type Paket = {
  id: string
  nomor: string
  nama: string
  jenis: string
  referensiRen: string
  nilai: string
  penanggungJawab: string
  penyedia: string
  tanggalMulai: string
  targetSelesai: string
  catatan: string
  tahap: number
  tahapLabel: string
  fisik: number
  status: Status
  tanggalSerahTerima: string
  sisaHari: number
  perhatian: boolean
  jumlahDokumen: number
  adaBast: boolean
  version: number
  createdByName: string
  updatedAt: string
  updatedByName: string
}
type Dokumen = {
  id: string
  nama: string
  nomor: string
  jenis: string
  jenisLabel: string
  tanggal: string
  createdByName: string
  berkas: { filename: string; size: number; uploadedAt: string; uploadedByName: string } | null
}
type Detail = {
  item: Paket
  persiapan: Persiapan
  pemilihan: Pemilihan
  kontrak: Kontrak
  pelaksanaan: Pelaksanaan
  serahTerima: SerahTerima
  tahapSelesai: TahapSelesai[]
  dokumen: Dokumen[]
  riwayat: { peristiwa: string; ringkasan: string; catatan: string; oleh: string; pada: string }[]
  riwayatTerpotong: boolean
}
type Caps = {
  canRead: boolean
  canManage: boolean
  canExport: boolean
  ambangHari: number
  maksLampiran: number
  opsi: {
    jenis: string[]
    status: Status[]
    tahap: { kode: number; label: string }[]
    jenisDokumen: { kode: string; label: string }[]
  }
}
type Ringkasan = {
  hariIni: string
  total: { paket: number; nilai: string }
  aktif: number
  perluPerhatian: number
  mendekati: number
  selesai: { jumlah: number; persen: number }
  perStatus: { status: Status; jumlah: number; nilai: string }[]
  perTahap: { tahap: number; label: string; jumlah: number }[]
  tenggat: { lewat: number; h7: number; h14: number; lebih: number }
  ketepatan: { tepat: number; terlambat: number }
  tren: { bulan: string; jumlah: number; nilai: string }[]
  tindakLanjut: {
    id: string
    nomor: string
    nama: string
    status: Status
    tahapLabel: string
    fisik: number
    targetSelesai: string
    sisaHari: number
    alasan: 'lewat_target' | 'mendekati' | 'tertunda'
  }[]
}
type Halaman<T> = { items: T[]; total: number; page: number; size: number }
export type NavPengadaan = (view: ViewPengadaan, o?: { recordID?: string; tab?: string }) => void

const TAHAP = ['Persiapan', 'Pemilihan / Proses', 'Kontrak / Pesanan', 'Pelaksanaan', 'Serah Terima']
const STATUS: Status[] = ['Persiapan', 'Berjalan', 'Tertunda', 'Selesai', 'Dibatalkan']
const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  target_sebelum_mulai: 'Target penyelesaian tidak boleh sebelum tanggal mulai.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  selesai_wajib_serah_terima: 'Paket hanya bisa Selesai lewat "Catat Hasil / Serah Terima".',
  alasan_wajib: 'Pembatalan harus disertai alasan (minimal 3 karakter).',
  tahap_belum_selesai: 'Tandai tahap Pelaksanaan selesai (Ringkasan) sebelum serah terima.',
  bast_wajib: 'Unggah PDF Berita Acara Serah Terima (dokumen berjenis "Serah terima") lebih dulu.',
  tanggal_masa_depan: 'Tanggal serah terima tidak boleh di masa depan.',
  status_tidak_sesuai: 'Tindakan ini tidak berlaku untuk status paket sekarang.',
  berkas_sudah_ada: 'Dokumen ini sudah punya berkas PDF.',
  batas_dokumen: 'Batas 50 dokumen per paket tercapai.',
  batas_lampiran: 'Batas 10 berkas PDF per paket tercapai.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  invalid_file_type: 'Berkas harus PDF yang sah dan tidak terkunci kata sandi (nama berakhiran .pdf).',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  nomor_ganda: 'Nomor paket bentrok. Coba simpan sekali lagi.',
  not_found: 'Data tidak ditemukan.',
  pilihan_tidak_dikenal:
    'Jenis paket tidak ada di daftar (mungkin baru diganti Superadmin). Muat ulang lalu pilih lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Modul Pengadaan tidak tersedia di server saat ini.')
const enc = encodeURIComponent

export function rupiah(n: string | number) {
  try {
    return `Rp ${BigInt(n).toLocaleString('id-ID')}`
  } catch {
    return 'Rp 0'
  }
}
function rupiahRingkas(n: string) {
  const x = Number(n)
  if (x >= 1e9) return `Rp ${(x / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 })} M`
  if (x >= 1e6) return `Rp ${(x / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`
  return rupiah(n)
}
const labelBulan = (k: string) => `${BULAN_PENDEK[Number(k.slice(5, 7)) - 1]} ${k.slice(2, 4)}`
const sisaTeks = (n: number) => (n < 0 ? `lewat ${-n} hari` : n === 0 ? 'hari ini' : `${n} hari lagi`)

export function StatusPaket({ s }: { s: Status }) {
  return <span className={`sdl-r5h36__status is-${s.toLowerCase()}`}>{s}</span>
}
function Fisik({ n }: { n: number }) {
  return (
    <span className="sdl-r5h36__fisik" role="img" aria-label={`Progres ${n}%`}>
      <span>
        <i style={{ width: `${n}%` }} />
      </span>
      <b>{n}%</b>
    </span>
  )
}

function filterDariTab(tab?: string) {
  const f = { status: '', tahap: '', bulan: '', perhatian: false }
  if (!tab) return f
  if (tab === 'perhatian') f.perhatian = true
  else if (tab.startsWith('status-') && STATUS.includes(tab.slice(7) as Status)) f.status = tab.slice(7)
  else if (/^tahap-[0-4]$/.test(tab)) f.tahap = tab.slice(6)
  else if (/^bulan-\d{4}-\d{2}$/.test(tab)) f.bulan = tab.slice(6)
  return f
}

export default function SumdaPengadaanR5H36({
  view,
  tab,
  initialID,
  onNavigate,
}: {
  view: ViewPengadaan
  tab?: string
  initialID?: string
  onNavigate: NavPengadaan
}) {
  const [caps, setCaps] = useState<Caps | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    api<Caps>('/pengadaan/capabilities')
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
      })
  }, [lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Modul Pengadaan tidak tersedia di server saat ini.</strong>
          <p>Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.</p>
        </div>
      </section>
    )
  if (caps && !caps.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Akun ini tidak memegang hak baca Pengadaan.</strong>
          <p>Persuratan &amp; Arsip tetap bisa dibuka dari menu samping.</p>
        </div>
      </section>
    )
  if (!caps)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat…
      </p>
    )
  const id = initialID && UUID_RE.test(initialID) ? initialID : undefined
  if (view === 'paket' && id)
    return <DetailPaket key={id} id={id} caps={caps} tab={tab} onNavigate={onNavigate} onLost={lost} />
  if (view === 'paket')
    return <DaftarPaket key={tab ?? ''} caps={caps} tab={tab} onNavigate={onNavigate} onLost={lost} />
  if (view === 'rekap') return <Rekap caps={caps} onNavigate={onNavigate} onLost={lost} />
  return <Dashboard caps={caps} onNavigate={onNavigate} onLost={lost} />
}

function Batang({
  label,
  n,
  max,
  sub,
  onClick,
}: {
  label: string
  n: number
  max: number
  sub?: ReactNode
  onClick?: () => void
}) {
  return (
    <tr
      className={onClick ? 'is-click' : ''}
      onClick={onClick}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          onClick()
        }
      }}
    >
      <th scope="row">
        {label}
        {sub && <span className="sdl-r5h36__nilai">{sub}</span>}
      </th>
      <td>
        <span className="sdl-sumda__bar" style={{ width: `${(n / Math.max(1, max)) * 100}%` }} />
      </td>
      <td className="is-num sdl-sumda__mono">{n}</td>
    </tr>
  )
}

function useRingkasan(onLost: () => void) {
  const [data, setData] = useState<Ringkasan | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<Ringkasan>('/pengadaan/ringkasan')
      .then(setData)
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [onLost])
  return { data, error }
}

function Ringkas4({ r, onNavigate }: { r: Ringkasan; onNavigate: NavPengadaan }) {
  return (
    <dl className="sdl-sumda__summary" aria-label="Ringkasan pengadaan">
      <div>
        <dt>Total pengadaan</dt>
        <dd>{r.total.paket}</dd>
        <small>{rupiahRingkas(r.total.nilai)} nilai paket</small>
      </div>
      <div>
        <dt>Sedang berjalan</dt>
        <dd>{r.aktif}</dd>
        <small>Termasuk tahap persiapan</small>
      </div>
      <div className={r.perluPerhatian ? 'is-attention' : ''}>
        <dt>Perlu perhatian</dt>
        <dd>{r.perluPerhatian}</dd>
        <small>
          <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('paket', { tab: 'perhatian' })}>
            Tertunda / lewat target
          </button>
        </small>
      </div>
      <div>
        <dt>Selesai</dt>
        <dd>{r.selesai.jumlah}</dd>
        <small>{r.selesai.persen}% dari seluruh paket</small>
      </div>
    </dl>
  )
}

function Dashboard({ caps, onNavigate, onLost }: { caps: Caps; onNavigate: NavPengadaan; onLost: () => void }) {
  const { data: r, error } = useRingkasan(onLost)
  if (error)
    return (
      <p className="sdl-progar__error" role="alert">
        {error}
      </p>
    )
  if (!r)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat ringkasan pengadaan…
      </p>
    )
  const maxS = Math.max(...r.perStatus.map((x) => x.jumlah))
  const maxT = Math.max(...r.perTahap.map((x) => x.jumlah))
  const tg = [
    ['Lewat target', r.tenggat.lewat],
    ['≤ 7 hari', r.tenggat.h7],
    ['8–14 hari', r.tenggat.h14],
    ['> 14 hari', r.tenggat.lebih],
  ] as const
  const maxG = Math.max(...tg.map((x) => x[1]))
  const maxB = Math.max(...r.tren.map((x) => x.jumlah))
  const keadaan = r.perluPerhatian
    ? `${r.perluPerhatian} paket membutuhkan perhatian.`
    : r.mendekati
      ? `${r.mendekati} paket mendekati batas waktu.`
      : 'Tidak ada paket terlambat atau tertunda yang tercatat.'
  return (
    <section className="sdl-sumda">
      <BlokBelanjaRutin onBuka={() => onNavigate('rutin')} />
      <h2 className="sdl-r5h50__grup">
        Belanja Modal Almatsus <small>akun 532111 · paket pengadaan</small>
      </h2>
      <div className="sdl-sumda__toolbar">
        <p className="sdl-sumda__rule">
          <strong>{keadaan}</strong> Data per {tgl(r.hariIni)} (WIB).
        </p>
        <span className="sdl-sumda__grow" />
        {caps.canManage && (
          <button type="button" className="btn primary" onClick={() => onNavigate('paket', { tab: 'baru' })}>
            Registrasi paket Almatsus
          </button>
        )}
      </div>
      <Ringkas4 r={r} onNavigate={onNavigate} />
      <section className="panel sdl-sumda__block" aria-labelledby="ada-tl-h">
        <header>
          <h2 id="ada-tl-h">Yang perlu ditindaklanjuti</h2>
          <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('paket')}>
            Semua paket
          </button>
        </header>
        {r.tindakLanjut.length === 0 ? (
          <p className="sdl-sumda__muted">
            Tidak ada paket tertunda, terlambat, atau mendekati target dalam {caps.ambangHari} hari.
          </p>
        ) : (
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table">
              <thead>
                <tr>
                  <th>Paket</th>
                  <th>Tahap</th>
                  <th>Progres</th>
                  <th className="is-num">Target</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {r.tindakLanjut.map((p) => (
                  <tr key={p.id} className="sdl-sumda__click" onClick={() => onNavigate('paket', { recordID: p.id })}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{p.nama}</strong>
                        <span className="sdl-sumda__mono">{p.nomor}</span>
                      </div>
                    </td>
                    <td>{p.tahapLabel}</td>
                    <td>
                      <Fisik n={p.fisik} />
                    </td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">{tgl(p.targetSelesai)}</span>
                      <small className="sdl-sumda__sub">
                        <span className={`sdl-r5h36__alasan ${p.alasan === 'mendekati' ? 'is-mendekati' : ''}`}>
                          {p.alasan === 'tertunda' ? 'Tertunda' : sisaTeks(p.sisaHari)}
                        </span>
                      </small>
                    </td>
                    <td>
                      <StatusPaket s={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <div className="sdl-r5h36__grafik">
        <section className="panel sdl-sumda__block" aria-labelledby="ada-st-h">
          <header>
            <h2 id="ada-st-h">Paket per status</h2>
          </header>
          <table className="sdl-sumda__bars">
            <caption className="sdl-sumda__sr">Jumlah dan nilai paket per status</caption>
            <tbody>
              {r.perStatus.map((x) => (
                <Batang
                  key={x.status}
                  label={x.status}
                  n={x.jumlah}
                  max={maxS}
                  sub={rupiahRingkas(x.nilai)}
                  onClick={() => onNavigate('paket', { tab: `status-${x.status}` })}
                />
              ))}
            </tbody>
          </table>
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="ada-th-h">
          <header>
            <h2 id="ada-th-h">Sebaran tahapan</h2>
          </header>
          <table className="sdl-sumda__bars">
            <caption className="sdl-sumda__sr">Jumlah paket per tahap</caption>
            <tbody>
              {r.perTahap.map((x) => (
                <Batang
                  key={x.tahap}
                  label={`${x.tahap + 1}. ${x.label}`}
                  n={x.jumlah}
                  max={maxT}
                  onClick={() => onNavigate('paket', { tab: `tahap-${x.tahap}` })}
                />
              ))}
            </tbody>
          </table>
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="ada-tg-h">
          <header>
            <h2 id="ada-tg-h">Risiko tenggat</h2>
            <span className="sdl-sumda__muted">Paket aktif menurut sisa waktu</span>
          </header>
          <table className="sdl-sumda__bars">
            <caption className="sdl-sumda__sr">Paket aktif menurut sisa waktu ke target</caption>
            <tbody>
              {tg.map(([l, n]) => (
                <Batang key={l} label={l} n={n} max={maxG} />
              ))}
            </tbody>
          </table>
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="ada-tr-h">
          <header>
            <h2 id="ada-tr-h">Tren paket 6 bulan</h2>
            <span className="sdl-sumda__muted">Menurut bulan mulai</span>
          </header>
          <table className="sdl-sumda__bars">
            <caption className="sdl-sumda__sr">Jumlah paket per bulan mulai</caption>
            <tbody>
              {r.tren.map((x) => (
                <Batang
                  key={x.bulan}
                  label={labelBulan(x.bulan)}
                  n={x.jumlah}
                  max={maxB}
                  sub={x.jumlah ? rupiahRingkas(x.nilai) : undefined}
                  onClick={() => onNavigate('paket', { tab: `bulan-${x.bulan}` })}
                />
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <section className="panel sdl-sumda__block" aria-labelledby="ada-kt-h">
        <header>
          <h2 id="ada-kt-h">Ketepatan waktu paket selesai</h2>
          <span className="sdl-sumda__muted">Tanggal serah terima dibanding target</span>
        </header>
        <dl className="sdl-r5h36__dua">
          <div>
            <dt>Tepat waktu</dt>
            <dd>{r.ketepatan.tepat}</dd>
          </div>
          <div>
            <dt>Terlambat</dt>
            <dd>{r.ketepatan.terlambat}</dd>
          </div>
        </dl>
      </section>
    </section>
  )
}

function DaftarPaket({
  caps,
  tab,
  onNavigate,
  onLost,
}: {
  caps: Caps
  tab?: string
  onNavigate: NavPengadaan
  onLost: () => void
}) {
  const awal = useMemo(() => filterDariTab(tab), [tab])
  const [qLive, setQLive] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState(awal.status)
  const [jenis, setJenis] = useState('')
  const [tahap, setTahap] = useState(awal.tahap)
  const [bulan, setBulan] = useState(awal.bulan)
  const [perhatian, setPerhatian] = useState(awal.perhatian)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<Halaman<Paket> | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(tab === 'baru' && caps.canManage)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, status, jenis, tahap, bulan, perhatian, size])
  const filter = useMemo(() => {
    const p = new URLSearchParams()
    if (q) p.set('q', q)
    if (status) p.set('status', status)
    if (jenis) p.set('jenis', jenis)
    if (tahap) p.set('tahap', tahap)
    if (bulan) p.set('bulan', bulan)
    if (perhatian) p.set('perhatian', '1')
    return p
  }, [q, status, jenis, tahap, bulan, perhatian])
  const load = useCallback(async () => {
    const p = new URLSearchParams(filter)
    p.set('page', String(page))
    p.set('size', String(size))
    try {
      setData(await api(`/pengadaan?${p}`))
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
  const filterDashboard = tahap !== '' || bulan !== '' || perhatian
  return (
    <section className="sdl-sumda">
      <p className="sdl-sumda__rule">
        Paket Belanja Modal Almatsus (akun 532111). Kelola paket berdasarkan penugasan atau referensi REN. Pencatatan di
        sini bukan pengajuan kebutuhan baru.
      </p>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari paket</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari nomor, nama paket, referensi REN…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua status</option>
            {STATUS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Jenis</span>
          <select value={jenis} onChange={(e) => setJenis(e.target.value)}>
            <option value="">Semua jenis</option>
            <OpsiDaftar daftar={caps.opsi.jenis} />
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Tahap</span>
          <select value={tahap} onChange={(e) => setTahap(e.target.value)}>
            <option value="">Semua tahap</option>
            {TAHAP.map((t, i) => (
              <option key={t} value={String(i)}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        {caps.canExport && (
          <a className="btn" href={`${SUMDA_BASE}/pengadaan/ekspor.csv${filter.size ? `?${filter}` : ''}`} download>
            Ekspor CSV
          </a>
        )}
        {caps.canManage && (
          <button type="button" className="btn primary" onClick={() => setForm(true)}>
            Registrasi paket Almatsus
          </button>
        )}
      </div>
      {filterDashboard && (
        <p className="sdl-sumda__notice">
          Filter dari dashboard aktif:{' '}
          {[
            perhatian && 'perlu perhatian',
            bulan && `mulai ${labelBulan(bulan)}`,
            tahap !== '' && `tahap ${TAHAP[Number(tahap)]}`,
          ]
            .filter(Boolean)
            .join(' · ')}
          .{' '}
          <button
            type="button"
            className="sdl-sumda__link"
            onClick={() => {
              setTahap('')
              setBulan('')
              setPerhatian(false)
            }}
          >
            Hapus filter
          </button>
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
                <th>Paket pengadaan</th>
                <th>Referensi REN</th>
                <th className="is-num">Nilai</th>
                <th>Tahap aktif</th>
                <th>Progres</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={6} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="sdl-sumda__empty">
                    <strong>Tidak ada paket.</strong> Coba filter atau kata kunci lain.
                  </td>
                </tr>
              ) : (
                data.items.map((p) => (
                  <tr key={p.id} className="sdl-sumda__click" onClick={() => onNavigate('paket', { recordID: p.id })}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{p.nama}</strong>
                        <span className="sdl-sumda__mono">
                          {p.nomor} · {p.jenis}
                        </span>
                      </div>
                    </td>
                    <td className="sdl-sumda__mono">{p.referensiRen || <span className="sdl-sumda__muted">—</span>}</td>
                    <td className="is-num sdl-sumda__mono">{rupiah(p.nilai)}</td>
                    <td>
                      {p.tahapLabel}
                      <small className="sdl-sumda__sub">
                        Target {tgl(p.targetSelesai)}
                        {p.perhatian && (
                          <>
                            {' '}
                            ·{' '}
                            <span className="sdl-r5h36__alasan">
                              {p.status === 'Tertunda' ? 'tertunda' : sisaTeks(p.sisaHari)}
                            </span>
                          </>
                        )}
                      </small>
                    </td>
                    <td>
                      <Fisik n={p.fisik} />
                    </td>
                    <td>
                      <StatusPaket s={p.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="paket" />
      </div>
      {form && (
        <FormPaket
          caps={caps}
          item={null}
          onClose={() => setForm(false)}
          onSaved={(p) => {
            setForm(false)
            onNavigate('paket', { recordID: p.id })
          }}
        />
      )}
    </section>
  )
}

const TAB_DETAIL = [
  ['ringkasan', 'Ringkasan'],
  ['dokumen', 'Dokumen'],
  ['hasil', 'Hasil & Serah Terima'],
  ['riwayat', 'Riwayat Aktivitas'],
] as const
type TabDetail = (typeof TAB_DETAIL)[number][0]

function DetailPaket({
  id,
  caps,
  tab,
  onNavigate,
  onLost,
}: {
  id: string
  caps: Caps
  tab?: string
  onNavigate: NavPengadaan
  onLost: () => void
}) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<null | 'ubah' | 'progres' | 'dokumen'>(null)
  const [preview, setPreview] = useState<Dokumen | null>(null)
  const aktif: TabDetail = TAB_DETAIL.some(([k]) => k === tab) ? (tab as TabDetail) : 'ringkasan'
  const muat = useCallback(async () => {
    try {
      setD(await api<Detail>(`/pengadaan/${enc(id)}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [id, onLost])
  useEffect(() => {
    void muat()
  }, [muat])
  const kembali = (
    <button type="button" className="sdl-r5h36__kembali" onClick={() => onNavigate('paket')}>
      ← Kembali ke Belanja Modal Almatsus
    </button>
  )
  if (!d)
    return (
      <section className="sdl-sumda">
        {kembali}
        <p className={error ? 'sdl-progar__error' : 'sdl-sumda__muted'} role={error ? 'alert' : undefined}>
          {error || 'Memuat…'}
        </p>
      </section>
    )
  const p = d.item
  const kelola = caps.canManage
  const ke = (t: TabDetail) => onNavigate('paket', { recordID: p.id, tab: t === 'ringkasan' ? undefined : t })
  const selesai = () => {
    setDialog(null)
    void muat()
  }
  async function hapusDok(x: Dokumen) {
    if (
      !(await confirmDialog(`Hapus dokumen "${x.nama}"${x.berkas ? ' beserta berkas PDF-nya' : ''}?`, {
        confirmLabel: 'Hapus',
        danger: true,
      }))
    )
      return
    try {
      await api(`/pengadaan/${enc(p.id)}/dokumen/${enc(x.id)}`, 'DELETE')
      showToast('Dokumen dihapus.')
      void muat()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  async function unggahKe(x: Dokumen, f: File) {
    try {
      await unggahPdf(p.id, x.id, f)
      showToast('Berkas PDF diunggah.')
      void muat()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  return (
    <section className="sdl-sumda">
      {kembali}
      <div className="sdl-r5h36__head">
        <div>
          <h2>{p.nama}</h2>
          <p>
            <StatusPaket s={p.status} />
            <span>{p.jenis}</span>
            <span>
              · diperbarui {waktu(p.updatedAt)}
              {p.updatedByName && ` oleh ${p.updatedByName}`}
            </span>
          </p>
        </div>
        {kelola && (
          <div className="sdl-r5h36__aksi">
            <button type="button" className="btn" onClick={() => setDialog('ubah')}>
              Edit paket
            </button>
            <button type="button" className="btn primary" onClick={() => setDialog('progres')}>
              Update progres
            </button>
          </div>
        )}
      </div>
      <dl className="sdl-sumda__summary" aria-label="Ringkasan paket">
        <div>
          <dt>Nilai paket</dt>
          <dd className="sdl-sumda__mono" style={{ fontSize: 18 }}>
            {rupiah(p.nilai)}
          </dd>
        </div>
        <div className={p.perhatian ? 'is-attention' : ''}>
          <dt>Target selesai</dt>
          <dd style={{ fontSize: 18 }}>{tgl(p.targetSelesai)}</dd>
          {!['Selesai', 'Dibatalkan'].includes(p.status) && <small>{sisaTeks(p.sisaHari)}</small>}
        </div>
        <div>
          <dt>Progres</dt>
          <dd>{p.fisik}%</dd>
        </div>
      </dl>
      <nav className="sdl-sumda__tabs" aria-label="Bagian paket">
        {TAB_DETAIL.map(([k, l]) => (
          <button
            key={k}
            type="button"
            className={aktif === k ? 'is-on' : ''}
            aria-pressed={aktif === k}
            onClick={() => ke(k)}
          >
            {l}
            {k === 'dokumen' && <span>{d.dokumen.length}</span>}
          </button>
        ))}
      </nav>
      {aktif === 'ringkasan' && (
        <>
          <TahapPaket
            key={p.id}
            p={p}
            persiapan={d.persiapan}
            pemilihan={d.pemilihan}
            kontrak={d.kontrak}
            pelaksanaan={d.pelaksanaan}
            serahTerima={d.serahTerima}
            tahapSelesai={d.tahapSelesai}
            kelola={kelola}
            onChanged={() => void muat()}
          />
        </>
      )}
      {aktif === 'dokumen' && (
        <section className="panel sdl-sumda__block" aria-label="Dokumen paket">
          <header>
            <h2>Dokumen paket</h2>
            {kelola && (
              <button type="button" className="btn primary" onClick={() => setDialog('dokumen')}>
                Tambah dokumen
              </button>
            )}
          </header>
          {d.dokumen.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada dokumen. Tambahkan dokumen yang terkait paket ini.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table sdl-sumda__table">
                <thead>
                  <tr>
                    <th>Dokumen</th>
                    <th>Jenis</th>
                    <th className="is-num">Tanggal</th>
                    <th>Berkas</th>
                    <th>
                      <span className="sdl-sumda__sr">Aksi</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {d.dokumen.map((x) => (
                    <tr key={x.id}>
                      <td>
                        <div className="sdl-sumda__who">
                          <strong>{x.nama}</strong>
                          <span className="sdl-sumda__mono">{x.nomor || 'Tanpa nomor'}</span>
                        </div>
                      </td>
                      <td>{x.jenisLabel}</td>
                      <td className="is-num sdl-sumda__mono">{tgl(x.tanggal)}</td>
                      <td>
                        {x.berkas ? (
                          <button type="button" className="sdl-sumda__link" onClick={() => setPreview(x)}>
                            {x.berkas.filename}
                          </button>
                        ) : kelola && p.status !== 'Selesai' ? (
                          <PilihPdf label="Unggah PDF" onPilih={(f) => void unggahKe(x, f)} />
                        ) : (
                          <span className="sdl-sumda__muted">Metadata saja</span>
                        )}
                      </td>
                      <td>
                        {kelola && p.status !== 'Selesai' && (
                          <button type="button" className="btn sdl-progar__danger" onClick={() => void hapusDok(x)}>
                            Hapus
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="sdl-sumda__rule">
            Berkas PDF maks. 5 MB, paling banyak {caps.maksLampiran} berkas per paket. Berkas disimpan terenkripsi.
          </p>
        </section>
      )}
      {aktif === 'hasil' && (
        <section className="panel sdl-sumda__block" aria-label="Hasil dan serah terima">
          <header>
            <h2>Hasil pengadaan</h2>
          </header>
          <dl className="sdl-sumda__detail">
            <div>
              <dt>Status paket</dt>
              <dd>{p.status}</dd>
            </div>
            <div>
              <dt>Progres</dt>
              <dd>{p.fisik}%</dd>
            </div>
            <div>
              <dt>Tanggal serah terima</dt>
              <dd>{p.tanggalSerahTerima ? tgl(p.tanggalSerahTerima) : '—'}</dd>
            </div>
            {p.tanggalSerahTerima && (
              <div>
                <dt>Ketepatan</dt>
                <dd>{p.tanggalSerahTerima <= p.targetSelesai ? 'Tepat waktu' : 'Terlambat'}</dd>
              </div>
            )}
          </dl>
          {p.catatan && (
            <div className="sdl-sumda__catatan">
              <strong>Catatan</strong>
              <p>{p.catatan}</p>
            </div>
          )}
          {p.status !== 'Selesai' && p.status !== 'Dibatalkan' && (
            <p className="sdl-sumda__muted">
              Serah terima dicatat di tab Ringkasan, tahap <strong>Serah Terima</strong>: unggah BAST lalu tandai
              selesai (sekarang: {p.tahapLabel}).
            </p>
          )}
          {p.status === 'Dibatalkan' && (
            <p className="sdl-sumda__notice">
              Paket dibatalkan. Untuk melanjutkan, ubah status lewat "Update progres".
            </p>
          )}
        </section>
      )}
      {aktif === 'riwayat' && (
        <section className="panel sdl-sumda__block" aria-label="Riwayat aktivitas">
          <header>
            <h2>Riwayat aktivitas paket{d.riwayatTerpotong ? ' (200 terbaru)' : ''}</h2>
          </header>
          <ol className="sdl-sumda__riwayat" style={{ margin: 0 }}>
            {d.riwayat.map((h, i) => (
              <li key={i}>
                <span className="sdl-sumda__mono">{waktu(h.pada)}</span>
                <span>
                  {h.ringkasan}
                  {h.catatan && ` — ${h.catatan}`}
                </span>
                <span className="sdl-sumda__muted">{h.oleh}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {dialog === 'ubah' && <FormPaket caps={caps} item={p} onClose={() => setDialog(null)} onSaved={selesai} />}
      {dialog === 'progres' && <FormProgres p={p} onClose={() => setDialog(null)} onSaved={selesai} />}
      {dialog === 'dokumen' && (
        <FormDokumen
          caps={caps}
          p={p}
          onClose={() => setDialog(null)}
          onSaved={() => {
            selesai()
            if (aktif !== 'dokumen') ke('dokumen')
          }}
        />
      )}
      {preview?.berkas && (
        <LampiranPreviewR5F15
          stored={{
            url: `${SUMDA_BASE}/pengadaan/${enc(p.id)}/dokumen/${enc(preview.id)}/berkas`,
            name: preview.berkas.filename,
            mime: 'application/pdf',
          }}
          maxBytes={MAKS_PDF}
          title={preview.nama}
          note="Dokumen pengadaan."
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}

async function unggahPdf(paketId: string, dokId: string, f: File) {
  if (f.size > MAKS_PDF) throw new Error('Berkas lebih dari 5 MB.')
  const fd = new FormData()
  fd.append('file', f, f.name.replace(/[^\x20-\x7e]/g, '_'))
  await api(`/pengadaan/${enc(paketId)}/dokumen/${enc(dokId)}/berkas`, 'POST', fd)
}

function PilihPdf({ label, onPilih }: { label: string; onPilih: (f: File) => void }) {
  return (
    <label className="btn" style={{ cursor: 'pointer' }}>
      {label}
      <input
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onPilih(f)
        }}
      />
    </label>
  )
}

function Field({
  label,
  wajib,
  wide,
  children,
  hint,
}: {
  label: string
  wajib?: boolean
  wide?: boolean
  children: ReactNode
  hint?: ReactNode
}) {
  return (
    <label className={wide ? 'sdl-sumda__wide' : undefined}>
      <span>
        {label}
        {wajib && <b aria-hidden="true"> *</b>}
      </span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}

function FormPaket({
  caps,
  item,
  onClose,
  onSaved,
}: {
  caps: Caps
  item: Paket | null
  onClose: () => void
  onSaved: (p: Paket) => void
}) {
  const [v, setV] = useState({
    nama: item?.nama ?? '',
    referensiRen: item?.referensiRen ?? '',
    jenis: item?.jenis ?? '',
    nilai: item?.nilai ?? '',
    tanggalMulai: item ? item.tanggalMulai : hariIniWib(),
    targetSelesai: item?.targetSelesai ?? '',
    catatan: item?.catatan ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const nilai = v.nilai.replace(/\D/g, '')
    if (!nilai) return setError('Nilai paket wajib diisi (angka rupiah).')
    if (v.tanggalMulai && v.targetSelesai && v.targetSelesai < v.tanggalMulai)
      return setError('Target penyelesaian tidak boleh sebelum tanggal mulai.')
    setBusy(true)
    setError('')
    try {
      const isi = { ...v, nilai }
      const r = item
        ? await api<{ item: Paket }>(`/pengadaan/${enc(item.id)}`, 'PATCH', { ...isi, version: item.version })
        : await api<{ item: Paket }>('/pengadaan', 'POST', isi)
      showToast(item ? 'Perubahan paket disimpan.' : `Paket ${r.item.nomor} berhasil diregistrasi.`)
      onSaved(r.item)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={item ? 'Edit paket Almatsus' : 'Registrasi paket Almatsus'} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">BELANJA MODAL ALMATSUS · 532111</span>
          <h2>{item ? 'Edit paket Almatsus' : 'Registrasi paket Almatsus'}</h2>
          <p>Catat pelaksanaan paket. Referensi REN boleh dikosongkan.{!item && ' Nomor paket dibuat otomatis.'}</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Nama paket" wajib wide>
            <input value={v.nama} maxLength={200} autoFocus onChange={set('nama')} />
          </Field>
          <Field label="Referensi REN / penugasan" hint="Opsional.">
            <input
              value={v.referensiRen}
              maxLength={200}
              placeholder="mis. REN-2026-014"
              onChange={set('referensiRen')}
            />
          </Field>
          <Field label="Jenis" wajib>
            <select value={v.jenis} required onChange={set('jenis')}>
              <option value="" disabled>
                Pilih jenis
              </option>
              <OpsiDaftar daftar={caps.opsi.jenis} lama={item?.jenis} />
            </select>
          </Field>
          <Field
            label="Nilai paket (Rp)"
            wajib
            hint={v.nilai.replace(/\D/g, '') ? rupiah(v.nilai.replace(/\D/g, '')) : undefined}
          >
            <input inputMode="numeric" value={v.nilai} maxLength={20} placeholder="185000000" onChange={set('nilai')} />
          </Field>
          <Field label="Tanggal mulai">
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.tanggalMulai}
              onChange={set('tanggalMulai')}
            />
          </Field>
          <Field label="Target penyelesaian" wajib>
            <input
              type="date"
              min={v.tanggalMulai || '2000-01-01'}
              max="2100-12-31"
              value={v.targetSelesai}
              onChange={set('targetSelesai')}
            />
          </Field>
          <Field label="Catatan" wide>
            <textarea rows={3} maxLength={2000} value={v.catatan} onChange={set('catatan')} />
          </Field>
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
            {busy ? 'Menyimpan…' : item ? 'Simpan perubahan' : 'Registrasi paket'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

function FormProgres({ p, onClose, onSaved }: { p: Paket; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ status: p.status === 'Selesai' ? 'Berjalan' : p.status, catatan: p.catatan })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (v.status === 'Dibatalkan' && [...v.catatan.trim()].length < 3)
      return setError('Pembatalan harus disertai alasan di keterangan.')
    if (
      p.status === 'Selesai' &&
      !(await confirmDialog(
        'Paket ini sudah Selesai. Menyimpan status akan membuka kembali paket dan mengosongkan tanggal serah terima. Lanjutkan?',
        { confirmLabel: 'Buka kembali' },
      ))
    )
      return
    setBusy(true)
    setError('')
    try {
      await api(`/pengadaan/${enc(p.id)}/progres`, 'POST', { status: v.status, catatan: v.catatan, version: p.version })
      showToast('Status berhasil diperbarui.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Update status paket" busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{p.nomor}</span>
          <h2>Update status paket</h2>
          <p>
            Tahap maju lewat "Tandai … selesai" di Ringkasan dan progres dihitung otomatis. Status Selesai dicatat lewat
            "Catat hasil / serah terima".
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Status pekerjaan" wajib wide>
            <select value={v.status} onChange={set('status')}>
              {STATUS.filter((s) => s !== 'Selesai').map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field
            label={v.status === 'Dibatalkan' ? 'Alasan pembatalan' : 'Keterangan perkembangan'}
            wajib={v.status === 'Dibatalkan'}
            wide
          >
            <textarea rows={3} maxLength={2000} value={v.catatan} onChange={set('catatan')} />
          </Field>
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
            {busy ? 'Menyimpan…' : 'Simpan status'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

function FormDokumen({
  caps,
  p,
  onClose,
  onSaved,
}: {
  caps: Caps
  p: Paket
  onClose: () => void
  onSaved: () => void
}) {
  const [v, setV] = useState({ nama: '', nomor: '', jenis: 'PERSIAPAN', tanggal: hariIniWib() })
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (file && file.size > MAKS_PDF) return setError('Berkas lebih dari 5 MB.')
    setBusy(true)
    setError('')
    try {
      const r = await api<{ item: { id: string } }>(`/pengadaan/${enc(p.id)}/dokumen`, 'POST', v)
      if (file) {
        try {
          await unggahPdf(p.id, r.item.id, file)
        } catch (err) {
          showToast(
            `Dokumen dicatat, tetapi berkas gagal diunggah: ${(err as Error).message} Unggah ulang dari tab Dokumen.`,
            'error',
          )
          onSaved()
          return
        }
      }
      showToast('Dokumen berhasil dicatat.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Tambah dokumen pengadaan" busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{p.nomor}</span>
          <h2>Tambah dokumen pengadaan</h2>
          <p>Catat metadata dokumen dan, bila ada, unggah berkas PDF-nya. BAST dicatat dengan jenis "Serah terima".</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Nama dokumen" wajib wide>
            <input value={v.nama} maxLength={200} autoFocus onChange={set('nama')} />
          </Field>
          <Field label="Nomor dokumen">
            <input value={v.nomor} maxLength={100} onChange={set('nomor')} />
          </Field>
          <Field label="Jenis dokumen" wajib>
            <select value={v.jenis} onChange={set('jenis')}>
              {caps.opsi.jenisDokumen.map((j) => (
                <option key={j.kode} value={j.kode}>
                  {j.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tanggal dokumen" wajib>
            <input type="date" min="2000-01-01" max="2100-12-31" value={v.tanggal} onChange={set('tanggal')} />
          </Field>
          <Field
            label="Berkas PDF (opsional, maks. 5 MB)"
            wide
            hint={file ? `${file.name} · ${Math.max(1, Math.round(file.size / 1024))} KB` : undefined}
          >
            <input type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Field>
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
            {busy ? 'Menyimpan…' : 'Simpan dokumen'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

function Rekap({ caps, onNavigate, onLost }: { caps: Caps; onNavigate: NavPengadaan; onLost: () => void }) {
  const { data: r, error } = useRingkasan(onLost)
  const [selesai, setSelesai] = useState<Paket[] | null>(null)
  useEffect(() => {
    api<Halaman<Paket>>('/pengadaan?status=Selesai&size=100')
      .then((h) => setSelesai(h.items))
      .catch(() => setSelesai([]))
  }, [])
  if (error)
    return (
      <p className="sdl-progar__error" role="alert">
        {error}
      </p>
    )
  if (!r)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat rekap…
      </p>
    )
  const totalNilai = r.total.nilai
  return (
    <section className="sdl-sumda">
      <div className="sdl-sumda__toolbar">
        <p className="sdl-sumda__rule">
          Ringkasan administratif pelaksanaan pengadaan berdasarkan data yang tercatat, per {tgl(r.hariIni)}.
        </p>
        <span className="sdl-sumda__grow" />
        {caps.canExport && (
          <a className="btn primary" href={`${SUMDA_BASE}/pengadaan/ekspor.csv`} download>
            Ekspor register (CSV)
          </a>
        )}
      </div>
      <Ringkas4 r={r} onNavigate={onNavigate} />
      <div className="sdl-r5h36__grafik">
        <section className="panel sdl-sumda__block" aria-labelledby="rk-st-h">
          <header>
            <h2 id="rk-st-h">Rekap status</h2>
            <span className="sdl-sumda__muted">Klik status untuk membuka daftarnya</span>
          </header>
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th className="is-num">Paket</th>
                  <th className="is-num">Nilai paket</th>
                </tr>
              </thead>
              <tbody>
                {r.perStatus.map((x) => (
                  <tr
                    key={x.status}
                    className="sdl-sumda__click"
                    onClick={() => onNavigate('paket', { tab: `status-${x.status}` })}
                  >
                    <td>
                      <StatusPaket s={x.status} />
                    </td>
                    <td className="is-num sdl-sumda__mono">{x.jumlah}</td>
                    <td className="is-num sdl-sumda__mono">{rupiah(x.nilai)}</td>
                  </tr>
                ))}
                <tr>
                  <td>
                    <strong>Jumlah</strong>
                  </td>
                  <td className="is-num sdl-sumda__mono">
                    <strong>{r.total.paket}</strong>
                  </td>
                  <td className="is-num sdl-sumda__mono">
                    <strong>{rupiah(totalNilai)}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="sdl-sumda__rule">Nilai paket tercatat, bukan realisasi anggaran resmi REN.</p>
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="rk-tg-h">
          <header>
            <h2 id="rk-tg-h">Ketepatan & tenggat</h2>
          </header>
          <dl className="sdl-r5h36__dua">
            <div>
              <dt>Selesai tepat waktu</dt>
              <dd>{r.ketepatan.tepat}</dd>
            </div>
            <div>
              <dt>Selesai terlambat</dt>
              <dd>{r.ketepatan.terlambat}</dd>
            </div>
            <div>
              <dt>Aktif lewat target</dt>
              <dd>{r.tenggat.lewat}</dd>
            </div>
            <div>
              <dt>Target ≤ 14 hari</dt>
              <dd>{r.tenggat.h7 + r.tenggat.h14}</dd>
            </div>
          </dl>
        </section>
      </div>
      <section className="panel sdl-sumda__block" aria-labelledby="rk-sr-h">
        <header>
          <h2 id="rk-sr-h">Serah terima</h2>
          <span className="sdl-sumda__muted">Paket selesai beserta tanggal serah terima</span>
        </header>
        {selesai === null ? (
          <p className="sdl-sumda__muted">Memuat…</p>
        ) : selesai.length === 0 ? (
          <p className="sdl-sumda__muted">Belum ada paket selesai.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table">
              <thead>
                <tr>
                  <th>Paket</th>
                  <th className="is-num">Nilai</th>
                  <th className="is-num">Target</th>
                  <th className="is-num">Serah terima</th>
                  <th>Ketepatan</th>
                </tr>
              </thead>
              <tbody>
                {selesai.map((p) => (
                  <tr
                    key={p.id}
                    className="sdl-sumda__click"
                    onClick={() => onNavigate('paket', { recordID: p.id, tab: 'hasil' })}
                  >
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{p.nama}</strong>
                        <span className="sdl-sumda__mono">{p.nomor}</span>
                      </div>
                    </td>
                    <td className="is-num sdl-sumda__mono">{rupiah(p.nilai)}</td>
                    <td className="is-num sdl-sumda__mono">{tgl(p.targetSelesai)}</td>
                    <td className="is-num sdl-sumda__mono">{tgl(p.tanggalSerahTerima)}</td>
                    <td>
                      {p.tanggalSerahTerima <= p.targetSelesai ? (
                        'Tepat waktu'
                      ) : (
                        <span className="sdl-r5h36__alasan">Terlambat</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  )
}
