import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { LampiranPreviewR5F15 } from './LampiranPreviewR5F15'
import { Pager, type PagerState } from './PaginationR5H5'
import {
  AlasanDialog,
  CariPersonel,
  MAKS_PDF,
  OpsiDaftar,
  SUMDA_BASE,
  Shade,
  TidakTersedia,
  UUID_RE,
  labelNomor,
  makeApi,
  tgl,
  waktu,
  type PersonelCari,
} from './SumdaBersama'
import { hariIniWib } from './SumdaCutiR5H30'
import SumdaKendaraanImporR5H46 from './SumdaKendaraanImporR5H46'
import { confirmDialog, showToast } from './UIFeedback'
import './ProgarR5H11.css'
import './SumdaPersonelR5H27.css'
import './SumdaKarierR5H28.css'
import './SumdaLayananR5H30.css'
import './SumdaR5H31.css'
import './SumdaR5H32.css'

type Golongan = 'R2' | 'R4'
type StatusK = 'Aktif' | 'Perbaikan' | 'Usulan Penghapusan' | 'Dihapus'
type TahapPs = 'H-30' | 'JATUH_TEMPO'
type TahapServis = 'H-14' | 'JATUH_TEMPO'
type Pemegang = {
  personelId: string | null
  nama: string | null
  pangkatLabel: string
  nrp: string
  nip: string
  terarsip: boolean
  teks: string
  jabatan: string
} | null
export type Kendaraan = {
  id: string
  golongan: Golongan
  jenis: string
  merekTipe: string
  nopolDinas: string
  nomorMesin: string
  nomorRangka: string
  tahun: number | null
  cc: number | null
  kondisi: string
  bbm: string
  kodeBarang: string
  nup: number | null
  tanpaNup: boolean
  subsatker: string
  luarSatker: boolean
  pemegang: Pemegang
  tanggalPajak: string
  sisaHariPajak: number | null
  tahapPajak: TahapPs | null
  tanggalStnk: string
  sisaHariStnk: number | null
  tahapStnk: TahapPs | null
  jadwalServis: string
  sisaHariServis: number | null
  tahapServis: TahapServis | null
  catatan: string
  status: StatusK
  statusSebelum: string | null
  usulan: { alasan: string; oleh: string; olehNama: string; pada: string } | null
  decidedByName: string | null
  decidedAt: string | null
  version: number
}
type EntriPemegang = {
  id: string
  urutan: number
  asal: 'awal' | 'impor' | 'serah_terima' | 'koreksi'
  tanggal: string
  personelId: string | null
  nama: string | null
  pangkatLabel: string
  nrp: string
  nip: string
  teks: string
  jabatan: string
  subsatker: string
  luarSatker: boolean
  catatan: string
  lampiranId: string | null
  koreksiDari: string | null
  olehNama: string
  pada: string
}
type Servis = {
  id: string
  tanggal: string
  jenis: string
  uraian: string
  pelaksana: string
  km: number | null
  kondisi: string
  jadwalBerikutnya: string
  koreksiDari: string | null
  olehNama: string
  pada: string
}
type Lampiran = {
  id: string
  jenis: string
  filename: string
  size: number
  uploadedBy: string
  uploadedByName: string
  uploadedAt: string
}
type Detail = {
  item: Kendaraan
  pemegang: EntriPemegang[]
  servis: Servis[]
  servisTerpotong: boolean
  lampiran: Lampiran[]
  riwayat: { dari: string | null; ke: string; catatan: string; oleh: string; pada: string }[]
}
type Caps = { canRead: boolean; canManage: boolean; canApprove: boolean }
type Opsi = { jenis: string[]; jenisLama: string[]; subsatker: string[] }
type JenisJadwal = 'pajak' | 'stnk' | 'servis'
type Jadwal = {
  ringkas: { pajak: Record<TahapPs, number>; stnk: Record<TahapPs, number>; servis: Record<TahapServis, number> }
  items: {
    jenisJadwal: JenisJadwal
    tanggal: string
    sisaHari: number | null
    tahap: TahapPs | TahapServis
    kendaraan: Kendaraan
  }[]
}
type Rekap = {
  total: number
  perGolongan: Record<Golongan, number>
  luarSatker: number
  tanpaNup: number
  perSubsatker: { subsatker: string; R2: number; R4: number; total: number }[]
  perJenis: { golongan: Golongan; jenis: string; jumlah: number }[]
  perKondisi: { kondisi: string; jumlah: number }[]
}
export type TabKendaraan = 'daftar' | 'jadwal' | 'rekap' | 'impor'

const GOLONGAN: Golongan[] = ['R2', 'R4']
const LABEL_GOLONGAN: Record<Golongan, string> = { R2: 'R2 (roda dua)', R4: 'R4 (roda empat)' }
const KONDISI = ['Baik', 'Rusak Ringan', 'Rusak Berat']
const BBM: Record<string, string> = { PERTAMAX: 'Pertamax', SOLAR: 'Solar', LAINNYA: 'Lainnya' }
const STATUS: StatusK[] = ['Aktif', 'Perbaikan', 'Usulan Penghapusan', 'Dihapus']
const JENIS_SERVIS: Record<string, string> = { RUTIN: 'Rutin', PERBAIKAN: 'Perbaikan', PEMERIKSAAN: 'Pemeriksaan' }
const JADWAL_LABEL: Record<JenisJadwal, string> = { pajak: 'Pajak', stnk: 'STNK', servis: 'Servis' }
const ASAL: Record<string, string> = {
  awal: 'Pencatatan awal',
  impor: 'Impor DATA R4',
  serah_terima: 'Serah terima',
  koreksi: 'Koreksi serah terima',
}
const LAMPIRAN_JENIS: Record<string, string> = {
  BA_SERAH_TERIMA: 'BA serah terima',
  SK_PENGHAPUSAN: 'SK/BA penghapusan',
  STNK: 'STNK',
  BPKB: 'BPKB',
  LAINNYA: 'Lainnya',
}
const LAMPIRAN_BEBAS = ['STNK', 'BPKB', 'LAINNYA']
const BOLEH_UBAH: StatusK[] = ['Aktif', 'Perbaikan']
const MAKS_LAMPIRAN = 20

export const ERRORS_KENDARAAN: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  self_review_forbidden:
    'Pengusul, atau orang yang mengubah kendaraan ini (data, serah terima, servis, lampiran) sejak usulan dibuat, tidak boleh memutus penghapusan ini.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  status_tidak_sesuai:
    'Tindakan ini tidak berlaku untuk status kendaraan sekarang (selama usulan penghapusan data dibekukan, kendaraan Dihapus hanya-baca, dan SK penghapusan hanya diunggah saat usulan).',
  nomor_rangka_ganda: 'Nomor rangka sudah dipakai kendaraan lain yang belum dihapus.',
  nopol_ganda: 'Nopol dinas sudah dipakai kendaraan lain.',
  kode_nup_ganda: 'Pasangan Kode Barang dan NUP sudah dipakai kendaraan lain.',
  pakai_serah_terima: 'Pemegang tidak bisa diubah lewat formulir ini. Gunakan Serah terima (wajib BA PDF).',
  bukan_entri_terakhir:
    'Hanya entri serah terima terakhir yang bisa dikoreksi. Data dimuat ulang; periksa lalu ulangi.',
  personel_tidak_aktif:
    'Personel itu tidak berstatus Aktif atau sudah diarsipkan. Pilih personel lain atau tulis nama pemegang.',
  lampiran_wajib: 'Unggah SK/BA penghapusan (PDF) dulu. Lampiran itu harus diunggah setelah usulan penghapusan dibuat.',
  lampiran_tetap: 'BA serah terima dan SK penghapusan tidak bisa dihapus.',
  batas_lampiran: 'Batas 20 lampiran per kendaraan tercapai (BA serah terima tidak dihitung).',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  invalid_file_type: 'Berkas harus PDF yang sah dan tidak terkunci kata sandi (nama berakhiran .pdf).',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  not_found: 'Data tidak ditemukan.',
  pilihan_tidak_dikenal: 'Jenis tidak ada di daftar (mungkin baru diganti Superadmin). Muat ulang lalu pilih lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses atau unduhan tidak dapat dicatat. Coba beberapa saat lagi.',
}
const PESAN_404 = 'Kendaraan Dinas tidak tersedia di server saat ini.'
const api = makeApi(ERRORS_KENDARAAN, PESAN_404)
const enc = encodeURIComponent
const angka = (n: number) => n.toLocaleString('id-ID')
const sisaTeks = (n: number | null) =>
  n === null ? '' : n < 0 ? `lewat ${-n} hari` : n === 0 ? 'hari ini' : `${n} hari lagi`
const namaAman = (f: File) => f.name.replace(/[^\x20-\x7e]/g, '_')

export function TahapKendaraan({ jenis, t }: { jenis: JenisJadwal; t: TahapPs | TahapServis | null }) {
  if (!t) return null
  const due = t === 'JATUH_TEMPO'
  return (
    <span className={`sdl-sumda__tahap ${due ? 'is-due' : t === 'H-30' ? 'is-h-30' : 'is-h-14'}`}>
      {JADWAL_LABEL[jenis]} {due ? 'jatuh tempo' : t}
    </span>
  )
}
function StatusBadge({ s }: { s: StatusK }) {
  const kelas = s === 'Perbaikan' ? 'pemeliharaan' : s.split(' ')[0].toLowerCase()
  return <span className={`sdl-r5h31__aset is-${kelas}`}>{s}</span>
}
export function teksPemegang(
  p:
    | Pemegang
    | { personelId: string | null; nama: string | null; pangkatLabel: string; teks: string; terarsip?: boolean },
) {
  if (!p) return ''
  if (p.personelId)
    return `${p.pangkatLabel ? `${p.pangkatLabel} ` : ''}${p.nama ?? ''}${p.terarsip ? ' (terarsip)' : ''}`
  return p.teks
}
const judulKendaraan = (k: Kendaraan) => `${k.jenis}${k.merekTipe ? ` ${k.merekTipe}` : ''}`

async function unduhBlob(url: string, cadangan: string) {
  const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store' })
  if (!r.ok) {
    const j: { error?: string } = (r.headers.get('content-type') ?? '').includes('application/json')
      ? await r.json().catch(() => ({}))
      : {}
    throw new Error(ERRORS_KENDARAAN[j.error ?? ''] ?? `Unduhan gagal (HTTP ${r.status}).`)
  }
  const nama = /filename="?([^";]+)"?/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? cadangan
  const href = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = href
  a.download = nama
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
  return nama
}

export default function SumdaKendaraanR5H46({
  tab,
  onTab,
  initialID,
  userId,
}: {
  tab?: string
  onTab: (t: TabKendaraan) => void
  initialID?: string
  userId: string
}) {
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  const [caps, setCaps] = useState<Caps | null>(null)
  useEffect(() => {
    api<Caps>('/kendaraan/capabilities')
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
      })
  }, [lost])
  const [opsi, setOpsi] = useState<Opsi>({ jenis: [], jenisLama: [], subsatker: [] })
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    if (caps?.canRead)
      api<Opsi>('/kendaraan/opsi')
        .then(setOpsi)
        .catch(() => undefined)
  }, [caps, refresh])
  const [openId, setOpenId] = useState<string | null>(initialID && UUID_RE.test(initialID) ? initialID : null)
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>{PESAN_404}</strong>
          <p>
            Layanan ini sedang dialihkan. Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.
          </p>
        </div>
      </section>
    )
  if (caps && !caps.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Kendaraan Dinas tidak ditampilkan.</strong>
          <p>Akun ini tidak memegang hak baca Kendaraan Dinas.</p>
        </div>
      </section>
    )
  const tabs: [TabKendaraan, string][] = [
    ['daftar', 'Daftar kendaraan'],
    ['jadwal', 'Jadwal pajak, STNK & servis'],
    ['rekap', 'Rekap'],
    ...(caps?.canManage ? [['impor', 'Impor Excel'] as [TabKendaraan, string]] : []),
  ]
  const aktif: TabKendaraan =
    tab === 'jadwal' || tab === 'rekap' || (tab === 'impor' && caps?.canManage) ? (tab as TabKendaraan) : 'daftar'
  const changed = () => setRefresh((n) => n + 1)
  return (
    <section className="sdl-sumda">
      <nav className="sdl-sumda__tabs" aria-label="Bagian Kendaraan Dinas">
        {tabs.map(([id, label]) => (
          <button
            type="button"
            key={id}
            className={aktif === id ? 'is-on' : ''}
            aria-pressed={aktif === id}
            onClick={() => onTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>
      {aktif === 'daftar' ? (
        <DaftarKendaraan
          caps={caps}
          opsi={opsi}
          onLost={lost}
          onOpen={setOpenId}
          refresh={refresh}
          onChanged={changed}
        />
      ) : aktif === 'jadwal' ? (
        <JadwalKendaraan onLost={lost} onOpen={setOpenId} refresh={refresh} />
      ) : aktif === 'rekap' ? (
        <RekapKendaraan onLost={lost} refresh={refresh} />
      ) : (
        <SumdaKendaraanImporR5H46
          onLost={lost}
          onSelesai={() => {
            changed()
            onTab('daftar')
          }}
        />
      )}
      {openId && (
        <DetailKendaraan
          id={openId}
          caps={caps}
          opsi={opsi}
          userId={userId}
          onClose={() => setOpenId(null)}
          onChanged={changed}
          onLost={lost}
        />
      )}
    </section>
  )
}

function DaftarKendaraan({
  caps,
  opsi,
  onLost,
  onOpen,
  refresh,
  onChanged,
}: {
  caps: Caps | null
  opsi: Opsi
  onLost: () => void
  onOpen: (id: string) => void
  refresh: number
  onChanged: () => void
}) {
  const [q, setQ] = useState('')
  const [qLive, setQLive] = useState('')
  const [f, setF] = useState({
    golongan: '',
    kondisi: '',
    status: '',
    jenis: '',
    subsatker: '',
    luarSatker: '',
    jadwal: '',
    tahap: '',
  })
  const [tanpaNup, setTanpaNup] = useState(false)
  const [lainTerbuka, setLainTerbuka] = useState(false)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<{ items: Kendaraan[]; total: number } | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, f, tanpaNup, size])
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((s) => ({ ...s, [k]: e.target.value, ...(k === 'jadwal' ? { tahap: '' } : {}) }))
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (q) p.set('q', q)
    for (const [k, v] of Object.entries(f)) if (v) p.set(k, v)
    if (tanpaNup) p.set('tanpaNup', '1')
    try {
      setData(await api(`/kendaraan?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [q, f, tanpaNup, page, size, onLost])
  useEffect(() => {
    void load()
  }, [load, refresh])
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
  const jumlahLain = [f.jenis, f.subsatker, f.luarSatker, f.jadwal].filter(Boolean).length + (tanpaNup ? 1 : 0)
  const tahapPilihan = f.jadwal === 'servis' ? ['H-14', 'JATUH_TEMPO'] : f.jadwal ? ['H-30', 'JATUH_TEMPO'] : []
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari kendaraan</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari nopol, nomor rangka/mesin, merek, jenis, atau pemegang…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Golongan</span>
          <select value={f.golongan} onChange={set('golongan')}>
            <option value="">Semua golongan</option>
            {GOLONGAN.map((g) => (
              <option key={g} value={g}>
                {LABEL_GOLONGAN[g]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Kondisi</span>
          <select value={f.kondisi} onChange={set('kondisi')}>
            <option value="">Semua kondisi</option>
            {KONDISI.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Status</span>
          <select value={f.status} onChange={set('status')}>
            <option value="">Belum dihapus</option>
            {STATUS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={`btn sdl-sumda__more${jumlahLain ? ' is-on' : ''}`}
          aria-expanded={lainTerbuka}
          aria-controls="kendaraan-filter-lain"
          onClick={() => setLainTerbuka((v) => !v)}
        >
          Filter lain{jumlahLain ? <span className="sdl-sumda__mono"> ({jumlahLain})</span> : null}
        </button>
        <span className="sdl-sumda__grow" />
        {caps?.canManage && (
          <button type="button" className="btn primary" onClick={() => setForm(true)}>
            Tambah kendaraan
          </button>
        )}
      </div>
      {lainTerbuka && (
        <div id="kendaraan-filter-lain" className="sdl-sumda__filters" role="group" aria-label="Filter lain">
          <label>
            <span>Jenis</span>
            <select value={f.jenis} onChange={set('jenis')}>
              <option value="">Semua</option>
              {[...opsi.jenis, ...opsi.jenisLama].map((j) => (
                <option key={j}>{j}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Subsatker</span>
            <select value={f.subsatker} onChange={set('subsatker')}>
              <option value="">Semua</option>
              {opsi.subsatker.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Luar Satker</span>
            <select value={f.luarSatker} onChange={set('luarSatker')}>
              <option value="">Semua</option>
              <option value="1">Luar Satker saja</option>
              <option value="0">Dalam satker saja</option>
            </select>
          </label>
          <label>
            <span>Jadwal</span>
            <select value={f.jadwal} onChange={set('jadwal')}>
              <option value="">Semua</option>
              <option value="pajak">Pajak bertanda</option>
              <option value="stnk">STNK bertanda</option>
              <option value="servis">Servis bertanda</option>
            </select>
          </label>
          {f.jadwal && (
            <label>
              <span>Tahap</span>
              <select value={f.tahap} onChange={set('tahap')}>
                <option value="">H-{f.jadwal === 'servis' ? 14 : 30} dan jatuh tempo</option>
                {tahapPilihan.map((t) => (
                  <option key={t} value={t}>
                    {t === 'JATUH_TEMPO' ? 'Jatuh tempo' : t}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="sdl-sumda__check">
            <input type="checkbox" checked={tanpaNup} onChange={(e) => setTanpaNup(e.target.checked)} /> Belum ber-NUP
            saja
          </label>
          {jumlahLain > 0 && (
            <button
              type="button"
              className="sdl-sumda__link"
              onClick={() => {
                setF((s) => ({ ...s, jenis: '', subsatker: '', luarSatker: '', jadwal: '', tahap: '' }))
                setTanpaNup(false)
              }}
            >
              Hapus filter lain
            </button>
          )}
        </div>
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
                <th>Gol.</th>
                <th>Jenis / merek</th>
                <th>Nopol dinas</th>
                <th>Nomor rangka</th>
                <th>Kondisi</th>
                <th>Pemegang</th>
                <th>Subsatker</th>
                <th>Tanda</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={9} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="sdl-sumda__empty">
                    <strong>Belum ada kendaraan yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((k) => (
                  <tr key={k.id} className="sdl-sumda__click" onClick={() => onOpen(k.id)}>
                    <td className="sdl-sumda__mono">{k.golongan}</td>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{k.jenis}</strong>
                        {k.merekTipe && <span>{k.merekTipe}</span>}
                      </div>
                      {k.tanpaNup && <span className="sdl-sumda__flag">Belum ber-NUP</span>}
                    </td>
                    <td className="sdl-sumda__mono">{k.nopolDinas || '—'}</td>
                    <td className="sdl-sumda__mono">{k.nomorRangka}</td>
                    <td>{k.kondisi}</td>
                    <td>
                      {teksPemegang(k.pemegang) || <span className="sdl-sumda__muted">—</span>}
                      {k.pemegang?.jabatan && <small className="sdl-sumda__sub">{k.pemegang.jabatan}</small>}
                    </td>
                    <td>
                      {k.subsatker || <span className="sdl-sumda__muted">—</span>}
                      {k.luarSatker && <span className="sdl-sumda__flag">Luar Satker</span>}
                    </td>
                    <td>
                      <TahapKendaraan jenis="pajak" t={k.tahapPajak} /> <TahapKendaraan jenis="stnk" t={k.tahapStnk} />{' '}
                      <TahapKendaraan jenis="servis" t={k.tahapServis} />
                    </td>
                    <td>
                      <StatusBadge s={k.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="kendaraan" />
      </div>
      {form && (
        <FormKendaraan
          item={null}
          opsi={opsi}
          onClose={() => setForm(false)}
          onSaved={(id) => {
            setForm(false)
            onChanged()
            onOpen(id)
          }}
        />
      )}
    </>
  )
}

function JadwalKendaraan({
  onLost,
  onOpen,
  refresh,
}: {
  onLost: () => void
  onOpen: (id: string) => void
  refresh: number
}) {
  const [jenis, setJenis] = useState<JenisJadwal | ''>('')
  const [data, setData] = useState<Jadwal | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<Jadwal>('/kendaraan/jadwal')
      .then((d) => {
        setData(d)
        setError('')
      })
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [onLost, refresh])
  const jumlah = (j: JenisJadwal) => (data ? Object.values(data.ringkas[j]).reduce((a, b) => a + b, 0) : null)
  const items = (data?.items ?? []).filter((i) => !jenis || i.jenisJadwal === jenis)
  return (
    <>
      <nav className="sdl-sumda__tabs" aria-label="Saring jenis jadwal">
        <button
          type="button"
          className={jenis === '' ? 'is-on' : ''}
          aria-pressed={jenis === ''}
          onClick={() => setJenis('')}
        >
          Semua
        </button>
        {(['pajak', 'stnk', 'servis'] as JenisJadwal[]).map((j) => (
          <button
            type="button"
            key={j}
            className={jenis === j ? 'is-on' : ''}
            aria-pressed={jenis === j}
            onClick={() => setJenis(j)}
          >
            {JADWAL_LABEL[j]} <span>{jumlah(j) ?? '–'}</span>
          </button>
        ))}
      </nav>
      {data && (
        <p className="sdl-sumda__rule">
          Pajak: <strong className="sdl-sumda__mono">{data.ringkas.pajak.JATUH_TEMPO}</strong> jatuh tempo,{' '}
          <span className="sdl-sumda__mono">{data.ringkas.pajak['H-30']}</span> dalam 30 hari · STNK:{' '}
          <strong className="sdl-sumda__mono">{data.ringkas.stnk.JATUH_TEMPO}</strong> jatuh tempo,{' '}
          <span className="sdl-sumda__mono">{data.ringkas.stnk['H-30']}</span> dalam 30 hari · Servis:{' '}
          <strong className="sdl-sumda__mono">{data.ringkas.servis.JATUH_TEMPO}</strong> jatuh tempo,{' '}
          <span className="sdl-sumda__mono">{data.ringkas.servis['H-14']}</span> dalam 14 hari. Dihitung (WIB) untuk
          kendaraan Aktif/Perbaikan; tanggal yang kosong tidak diberi tanda.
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
                <th className="is-num">Tanggal</th>
                <th>Jadwal</th>
                <th>Kendaraan</th>
                <th>Nopol dinas</th>
                <th>Pemegang</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__muted">
                    {error ? '—' : 'Memuat…'}
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__empty">
                    <strong>Tidak ada jadwal yang mendekat.</strong>
                  </td>
                </tr>
              ) : (
                items.map((i) => (
                  <tr
                    key={`${i.jenisJadwal}:${i.kendaraan.id}`}
                    className="sdl-sumda__click"
                    onClick={() => onOpen(i.kendaraan.id)}
                  >
                    <td className="is-num sdl-sumda__mono">
                      {tgl(i.tanggal)}
                      <small className="sdl-sumda__sub">{sisaTeks(i.sisaHari)}</small>
                    </td>
                    <td>
                      <TahapKendaraan jenis={i.jenisJadwal} t={i.tahap} />
                    </td>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{judulKendaraan(i.kendaraan)}</strong>
                        <span className="sdl-sumda__mono">{i.kendaraan.golongan}</span>
                      </div>
                    </td>
                    <td className="sdl-sumda__mono">{i.kendaraan.nopolDinas || '—'}</td>
                    <td>{teksPemegang(i.kendaraan.pemegang) || <span className="sdl-sumda__muted">—</span>}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {data && data.items.length >= 500 && (
        <p className="sdl-sumda__muted">Hanya 500 jadwal terdekat yang ditampilkan.</p>
      )}
    </>
  )
}

function RekapKendaraan({ onLost, refresh }: { onLost: () => void; refresh: number }) {
  const [d, setD] = useState<Rekap | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    api<Rekap>('/kendaraan/rekap')
      .then((r) => {
        setD(r)
        setError('')
      })
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [onLost, refresh])
  async function unduh() {
    if (busy) return
    setBusy(true)
    try {
      showToast(
        `${await unduhBlob(`${SUMDA_BASE}/kendaraan/rekap?format=xlsx`, 'rekap-kendaraan-dinas.xlsx')} diunduh.`,
      )
    } catch (e) {
      showToast((e as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }
  if (error)
    return (
      <p className="sdl-progar__error" role="alert">
        {error}
      </p>
    )
  if (!d)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat rekap…
      </p>
    )
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <span className="sdl-sumda__muted">
          Kendaraan yang belum dihapus. Berkas Excel berisi sheet Rekap dan sheet Daftar R4/R2 berformat DATA R4 (bisa
          diimpor ulang); unduhan dicatat di audit.
        </span>
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" disabled={busy} onClick={() => void unduh()}>
          {busy ? 'Mengunduh…' : 'Unduh Excel'}
        </button>
      </div>
      <dl className="sdl-sumda__summary" aria-label="Ringkasan kendaraan">
        <div>
          <dt>Jumlah kendaraan</dt>
          <dd>{angka(d.total)}</dd>
          <small>
            R2 {angka(d.perGolongan.R2)} · R4 {angka(d.perGolongan.R4)}
          </small>
        </div>
        <div>
          <dt>Luar Satker</dt>
          <dd>{angka(d.luarSatker)}</dd>
          <small>Dipegang di luar satker</small>
        </div>
        <div className={d.tanpaNup ? 'is-attention' : ''}>
          <dt>Belum ber-NUP</dt>
          <dd>{angka(d.tanpaNup)}</dd>
          <small>Kode Barang/NUP kosong</small>
        </div>
      </dl>
      <div className="sdl-sumda__split">
        <section className="panel sdl-sumda__block" aria-labelledby="kendaraan-rekap-sub">
          <header>
            <h2 id="kendaraan-rekap-sub">Per subsatker</h2>
          </header>
          {d.perSubsatker.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada data.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table sdl-sumda__table">
                <thead>
                  <tr>
                    <th>Subsatker</th>
                    <th className="is-num">R2</th>
                    <th className="is-num">R4</th>
                    <th className="is-num">Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {d.perSubsatker.map((s) => (
                    <tr key={s.subsatker}>
                      <td>{s.subsatker || <span className="sdl-sumda__muted">(tanpa subsatker)</span>}</td>
                      <td className="is-num sdl-sumda__mono">{angka(s.R2)}</td>
                      <td className="is-num sdl-sumda__mono">{angka(s.R4)}</td>
                      <td className="is-num sdl-sumda__mono">
                        <strong>{angka(s.total)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="kendaraan-rekap-jenis">
          <header>
            <h2 id="kendaraan-rekap-jenis">Per jenis</h2>
          </header>
          {d.perJenis.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada data.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table sdl-sumda__table">
                <thead>
                  <tr>
                    <th>Gol.</th>
                    <th>Jenis</th>
                    <th className="is-num">Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {d.perJenis.map((j) => (
                    <tr key={`${j.golongan}:${j.jenis}`}>
                      <td className="sdl-sumda__mono">{j.golongan}</td>
                      <td>{j.jenis}</td>
                      <td className="is-num sdl-sumda__mono">{angka(j.jumlah)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <table className="sdl-sumda__bars sdl-r5h32__bars--label">
            <caption>Per kondisi</caption>
            <tbody>
              {d.perKondisi.map((k) => (
                <tr key={k.kondisi}>
                  <th scope="row">{k.kondisi}</th>
                  <td>
                    <span
                      className="sdl-sumda__bar"
                      style={{ width: `${(k.jumlah / Math.max(1, ...d.perKondisi.map((x) => x.jumlah))) * 100}%` }}
                    />
                  </td>
                  <td className="is-num sdl-sumda__mono">{angka(k.jumlah)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  )
}

function FormKendaraan({
  item,
  opsi,
  onClose,
  onSaved,
}: {
  item: Kendaraan | null
  opsi: Opsi
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const [v, setV] = useState({
    golongan: item?.golongan ?? '',
    jenis: item?.jenis ?? '',
    merekTipe: item?.merekTipe ?? '',
    nopolDinas: item?.nopolDinas ?? '',
    nomorRangka: item?.nomorRangka ?? '',
    nomorMesin: item?.nomorMesin ?? '',
    tahun: item?.tahun ? String(item.tahun) : '',
    cc: item?.cc ? String(item.cc) : '',
    kondisi: item?.kondisi ?? 'Baik',
    bbm: item?.bbm ?? '',
    kodeBarang: item?.kodeBarang ?? '',
    nup: item?.nup ? String(item.nup) : '',
    subsatker: item?.subsatker ?? '',
    tanggalPajak: item?.tanggalPajak ?? '',
    tanggalStnk: item?.tanggalStnk ?? '',
    jadwalServis: item?.jadwalServis ?? '',
    catatan: item?.catatan ?? '',
  })
  const [luar, setLuar] = useState(item?.luarSatker ?? false)
  const [pg, setPg] = useState<{ id: string; label: string } | null>(null)
  const [pgTeks, setPgTeks] = useState('')
  const [jabatan, setJabatan] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!v.golongan) return setError('Pilih golongan kendaraan.')
    if (!v.jenis.trim() || !v.nomorRangka.trim()) return setError('Jenis dan nomor rangka wajib diisi.')
    if (Boolean(v.kodeBarang.trim()) !== Boolean(v.nup.trim()))
      return setError('Kode Barang dan NUP diisi berpasangan, atau keduanya dikosongkan.')
    if (v.kodeBarang.trim() && !/^[0-9]{10}$/.test(v.kodeBarang.trim()))
      return setError('Kode Barang harus 10 digit angka (SIMAN).')
    if (!item && jabatan.trim() && !pg && !pgTeks.trim())
      return setError('Jabatan pemegang hanya diisi bila ada pemegang.')
    setBusy(true)
    setError('')
    const nomor = (s: string) => (s.trim() ? Number(s) : null)
    const isi: Record<string, unknown> = {
      ...v,
      tahun: nomor(v.tahun),
      cc: nomor(v.cc),
      nup: nomor(v.nup),
      luarSatker: luar,
    }
    try {
      const r = item
        ? await api<{ item: Kendaraan }>(`/kendaraan/${enc(item.id)}`, 'PATCH', { ...isi, version: item.version })
        : await api<{ item: Kendaraan }>('/kendaraan', 'POST', {
            ...isi,
            pemegangPersonelId: pg?.id ?? null,
            pemegangTeks: pg ? '' : pgTeks,
            pemegangJabatan: pg || pgTeks.trim() ? jabatan : '',
          })
      showToast('Kendaraan disimpan.')
      onSaved(r.item.id)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const judul = item ? 'Ubah data kendaraan' : 'Tambah kendaraan'
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">KENDARAAN DINAS</span>
          <h2>{judul}</h2>
          <p>
            Nomor rangka dan mesin disimpan huruf besar tanpa spasi. Tanggal pajak/STNK boleh kosong (tanpa tanda
            pengingat).
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <label>
            <span>
              Golongan<b aria-hidden="true"> *</b>
            </span>
            <select value={v.golongan} onChange={set('golongan')}>
              {!v.golongan && <option value="">— Pilih —</option>}
              {GOLONGAN.map((g) => (
                <option key={g} value={g}>
                  {LABEL_GOLONGAN[g]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>
              Jenis<b aria-hidden="true"> *</b>
            </span>
            <select value={v.jenis} required onChange={set('jenis')}>
              <option value="" disabled>
                Pilih jenis
              </option>
              <OpsiDaftar daftar={opsi.jenis} lama={item?.jenis} />
            </select>
            {opsi.jenis.length === 0 && (
              <small className="sdl-sumda__muted">
                Daftar Jenis Kendaraan masih kosong. Minta Superadmin mengisinya di Master Data, atau impor DATA R4.
              </small>
            )}
          </label>
          <label>
            <span>Merek / tipe</span>
            <input value={v.merekTipe} maxLength={120} onChange={set('merekTipe')} />
          </label>
          <label>
            <span>Nopol dinas</span>
            <input value={v.nopolDinas} maxLength={20} onChange={set('nopolDinas')} />
          </label>
          <label>
            <span>
              Nomor rangka<b aria-hidden="true"> *</b>
            </span>
            <input value={v.nomorRangka} maxLength={60} className="sdl-sumda__mono" onChange={set('nomorRangka')} />
          </label>
          <label>
            <span>Nomor mesin</span>
            <input value={v.nomorMesin} maxLength={60} className="sdl-sumda__mono" onChange={set('nomorMesin')} />
          </label>
          <label>
            <span>Tahun</span>
            <input type="number" min={1950} max={2100} value={v.tahun} onChange={set('tahun')} />
          </label>
          <label>
            <span>CC</span>
            <input type="number" min={1} max={20000} value={v.cc} onChange={set('cc')} />
          </label>
          <label>
            <span>
              Kondisi<b aria-hidden="true"> *</b>
            </span>
            <select value={v.kondisi} onChange={set('kondisi')}>
              {KONDISI.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Jenis BBM</span>
            <select value={v.bbm} onChange={set('bbm')}>
              <option value="">— Kosong —</option>
              {Object.entries(BBM).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Kode Barang</span>
            <input
              value={v.kodeBarang}
              maxLength={10}
              inputMode="numeric"
              className="sdl-sumda__mono"
              placeholder="10 digit SIMAN"
              onChange={set('kodeBarang')}
            />
          </label>
          <label>
            <span>NUP</span>
            <input type="number" min={1} max={999999} value={v.nup} onChange={set('nup')} />
            <small>Diisi berpasangan dengan Kode Barang.</small>
          </label>
          <label>
            <span>Subsatker</span>
            <input value={v.subsatker} maxLength={120} list="kendaraan-subsatker" onChange={set('subsatker')} />
            <datalist id="kendaraan-subsatker">
              {opsi.subsatker.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
          <label className="sdl-sumda__check">
            <input type="checkbox" checked={luar} onChange={(e) => setLuar(e.target.checked)} /> Dipegang di luar satker
            (Luar Satker)
          </label>
          <label>
            <span>Pajak tahunan</span>
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.tanggalPajak}
              onChange={set('tanggalPajak')}
            />
          </label>
          <label>
            <span>STNK (5 tahunan)</span>
            <input type="date" min="2000-01-01" max="2100-12-31" value={v.tanggalStnk} onChange={set('tanggalStnk')} />
          </label>
          <label>
            <span>Jadwal servis berikutnya</span>
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.jadwalServis}
              onChange={set('jadwalServis')}
            />
          </label>
          {item ? (
            <div className="sdl-sumda__wide">
              <span>Pemegang</span>
              <p>
                <strong>{teksPemegang(item.pemegang) || 'Belum ada pemegang'}</strong>
                {item.pemegang?.jabatan ? ` · ${item.pemegang.jabatan}` : ''}
              </p>
              <small className="sdl-layanan__peringatan">
                Pemegang hanya berpindah lewat <strong>Serah terima</strong> di halaman detail (wajib BA PDF).
              </small>
            </div>
          ) : (
            <label className="sdl-sumda__wide">
              <span>Pemegang</span>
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
              <small>Boleh kosong (kendaraan cadangan). Hanya personel berstatus Aktif yang bisa dipilih.</small>
            </label>
          )}
          {!item && (
            <label>
              <span>Jabatan pemegang</span>
              <input value={jabatan} maxLength={200} onChange={(e) => setJabatan(e.target.value)} />
            </label>
          )}
          <label className="sdl-sumda__wide">
            <span>Catatan</span>
            <textarea rows={2} maxLength={2000} value={v.catatan} onChange={set('catatan')} />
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
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

function DetailKendaraan({
  id,
  caps,
  opsi,
  userId,
  onClose,
  onChanged,
  onLost,
}: {
  id: string
  caps: Caps | null
  opsi: Opsi
  userId: string
  onClose: () => void
  onChanged: () => void
  onLost: () => void
}) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<null | 'usulkan' | 'tolak' | 'servis' | 'ubah' | 'serah'>(null)
  const [preview, setPreview] = useState<Lampiran | null>(null)
  const muat = useCallback(async () => {
    try {
      setD(await api<Detail>(`/kendaraan/${enc(id)}`))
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
      <Shade onClose={onClose} label="Detail kendaraan">
        <p className="sdl-sumda__muted">{error || 'Memuat…'}</p>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </Shade>
    )
  const k = d.item
  const kirim = async (aksi: string, extra: Record<string, unknown> = {}, pesan = 'Status diperbarui.') => {
    setBusy(true)
    try {
      await api(`/kendaraan/${enc(k.id)}/aksi`, 'POST', { aksi, catatan: '', version: k.version, ...extra })
      showToast(pesan)
      onChanged()
      setDialog(null)
    } catch (e) {
      showToast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      void muat()
    }
  }
  const selesai = () => {
    setDialog(null)
    onChanged()
    void muat()
  }
  const kelola = Boolean(caps?.canManage)
  const bisaUbah = kelola && BOLEH_UBAH.includes(k.status)
  const usulan = k.status === 'Usulan Penghapusan'
  const pengusul = k.usulan?.oleh === userId
  const lampiranById = new Map(d.lampiran.map((l) => [l.id, l]))
  const pakai = d.pemegang
  return (
    <Shade onClose={onClose} label={`Kendaraan ${judulKendaraan(k)}`} busy={busy}>
      <header>
        <span className="sdl-progar__eyebrow">KENDARAAN DINAS</span>
        <h2>{judulKendaraan(k)}</h2>
        <p>
          <StatusBadge s={k.status} /> <span className="sdl-sumda__mono">{k.golongan}</span> ·{' '}
          <span className="sdl-sumda__mono">{k.nopolDinas || 'tanpa nopol'}</span>{' '}
          <TahapKendaraan jenis="pajak" t={k.tahapPajak} /> <TahapKendaraan jenis="stnk" t={k.tahapStnk} />{' '}
          <TahapKendaraan jenis="servis" t={k.tahapServis} />
        </p>
      </header>
      {usulan && (
        <p className="sdl-sumda__notice is-warn">
          Diusulkan dihapus oleh {k.usulan?.olehNama} ({k.usulan ? waktu(k.usulan.pada) : ''}): {k.usulan?.alasan}.
          Unggah SK/BA penghapusan (PDF) sebelum Kasubbagsumda memutus. Selama usulan, data, servis, dan serah terima
          dibekukan.
        </p>
      )}
      {k.status === 'Dihapus' && (
        <p className="sdl-sumda__notice">
          Kendaraan sudah dihapus
          {k.decidedByName ? ` (diputus ${k.decidedByName}${k.decidedAt ? `, ${waktu(k.decidedAt)}` : ''})` : ''}; data
          hanya-baca.
        </p>
      )}
      <dl className="sdl-sumda__detail">
        <div>
          <dt>Nomor rangka</dt>
          <dd className="sdl-sumda__mono">{k.nomorRangka}</dd>
        </div>
        <div>
          <dt>Nomor mesin</dt>
          <dd className="sdl-sumda__mono">{k.nomorMesin || '—'}</dd>
        </div>
        <div>
          <dt>Tahun / CC</dt>
          <dd className="sdl-sumda__mono">
            {k.tahun ?? '—'} / {k.cc ?? '—'}
          </dd>
        </div>
        <div>
          <dt>Kondisi</dt>
          <dd>{k.kondisi}</dd>
        </div>
        <div>
          <dt>Jenis BBM</dt>
          <dd>{BBM[k.bbm] ?? (k.bbm || '—')}</dd>
        </div>
        <div>
          <dt>Kode Barang / NUP</dt>
          <dd className="sdl-sumda__mono">
            {k.tanpaNup ? <span className="sdl-sumda__flag">Belum ber-NUP</span> : `${k.kodeBarang} / ${k.nup}`}
          </dd>
        </div>
        <div>
          <dt>Pemegang</dt>
          <dd>
            {teksPemegang(k.pemegang) || '—'}
            {k.pemegang?.personelId && labelNomor(k.pemegang) && (
              <small className="sdl-sumda__sub sdl-sumda__mono">{labelNomor(k.pemegang)}</small>
            )}
            {k.pemegang?.jabatan && <small className="sdl-sumda__sub">{k.pemegang.jabatan}</small>}
          </dd>
        </div>
        <div>
          <dt>Subsatker</dt>
          <dd>
            {k.subsatker || '—'}
            {k.luarSatker && <span className="sdl-sumda__flag">Luar Satker</span>}
          </dd>
        </div>
        <div>
          <dt>Pajak tahunan</dt>
          <dd className="sdl-sumda__mono">
            {k.tanggalPajak ? tgl(k.tanggalPajak) : '—'}
            {k.tanggalPajak && <small className="sdl-sumda__sub">{sisaTeks(k.sisaHariPajak)}</small>}
          </dd>
        </div>
        <div>
          <dt>STNK</dt>
          <dd className="sdl-sumda__mono">
            {k.tanggalStnk ? tgl(k.tanggalStnk) : '—'}
            {k.tanggalStnk && <small className="sdl-sumda__sub">{sisaTeks(k.sisaHariStnk)}</small>}
          </dd>
        </div>
        <div>
          <dt>Servis berikutnya</dt>
          <dd className="sdl-sumda__mono">
            {k.jadwalServis ? tgl(k.jadwalServis) : '—'}
            {k.jadwalServis && <small className="sdl-sumda__sub">{sisaTeks(k.sisaHariServis)}</small>}
          </dd>
        </div>
      </dl>
      {k.catatan && (
        <div className="sdl-sumda__catatan">
          <strong>Catatan</strong>
          <p>{k.catatan}</p>
        </div>
      )}

      <section className="sdl-sumda__riwayat" aria-label="Riwayat pemegang">
        <strong>Riwayat pemegang</strong>
        {pakai.length === 0 ? (
          <p className="sdl-sumda__muted">Belum ada catatan pemegang.</p>
        ) : (
          <ol>
            {pakai.map((e) => {
              const ba = e.lampiranId ? lampiranById.get(e.lampiranId) : undefined
              return (
                <li key={e.id}>
                  <span className="sdl-sumda__mono">{e.tanggal ? tgl(e.tanggal) : waktu(e.pada)}</span>
                  <span>
                    {ASAL[e.asal] ?? e.asal}:{' '}
                    <strong>
                      {teksPemegang({
                        personelId: e.personelId,
                        nama: e.nama,
                        pangkatLabel: e.pangkatLabel,
                        teks: e.teks,
                      }) || '(tanpa pemegang)'}
                    </strong>
                    {e.jabatan && ` · ${e.jabatan}`}
                    {e.subsatker && ` · ${e.subsatker}`}
                    {e.luarSatker && ' · Luar Satker'}
                    {e.catatan && ` — ${e.catatan}`}
                    {ba && (
                      <>
                        {' '}
                        ·{' '}
                        <button type="button" className="sdl-sumda__link" onClick={() => setPreview(ba)}>
                          BA {ba.filename}
                        </button>
                      </>
                    )}
                  </span>
                  <span className="sdl-sumda__muted">{e.olehNama}</span>
                </li>
              )
            })}
          </ol>
        )}
        {bisaUbah && (
          <button type="button" className="btn" onClick={() => setDialog('serah')}>
            Serah terima
          </button>
        )}
      </section>

      <section className="sdl-sumda__riwayat" aria-label="Riwayat servis">
        <strong>Riwayat servis{d.servisTerpotong ? ' (200 terbaru)' : ''}</strong>
        {d.servis.length === 0 ? (
          <p className="sdl-sumda__muted">Belum ada catatan servis.</p>
        ) : (
          <ol>
            {d.servis.map((e) => (
              <li key={e.id}>
                <span className="sdl-sumda__mono">{tgl(e.tanggal)}</span>
                <span>
                  {JENIS_SERVIS[e.jenis] ?? e.jenis} · {e.uraian}
                  {e.pelaksana && ` (${e.pelaksana})`}
                  {e.km !== null && ` · ${angka(e.km)} km`}
                  {e.koreksiDari && ' · koreksi'}
                </span>
                <span className="sdl-sumda__muted">
                  {e.kondisi}
                  {e.jadwalBerikutnya && ` → ${tgl(e.jadwalBerikutnya)}`}
                </span>
              </li>
            ))}
          </ol>
        )}
        {bisaUbah && (
          <button type="button" className="btn" onClick={() => setDialog('servis')}>
            Catat servis
          </button>
        )}
      </section>

      <LampiranKendaraan
        k={k}
        items={d.lampiran}
        kelola={kelola}
        userId={userId}
        isApprover={Boolean(caps?.canApprove)}
        onPreview={setPreview}
        onChanged={() => {
          onChanged()
          void muat()
        }}
      />

      <section className="sdl-sumda__riwayat" aria-label="Riwayat status">
        <strong>Riwayat status</strong>
        <ol>
          {d.riwayat.map((h, i) => (
            <li key={i}>
              <span className="sdl-sumda__mono">{waktu(h.pada)}</span>
              <span>
                {h.dari ? `${h.dari} → ${h.ke}` : h.ke}
                {h.catatan && ` — ${h.catatan}`}
              </span>
              <span className="sdl-sumda__muted">{h.oleh}</span>
            </li>
          ))}
        </ol>
      </section>
      <footer>
        {bisaUbah && (
          <button type="button" className="btn sdl-progar__danger" disabled={busy} onClick={() => setDialog('usulkan')}>
            Usulkan penghapusan
          </button>
        )}
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" onClick={onClose}>
          Tutup
        </button>
        {bisaUbah && (
          <button type="button" className="btn" onClick={() => setDialog('ubah')}>
            Ubah data
          </button>
        )}
        {kelola && k.status === 'Aktif' && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void kirim('perbaikan', {}, 'Kendaraan ditandai dalam perbaikan.')}
          >
            Tandai perbaikan
          </button>
        )}
        {kelola && k.status === 'Perbaikan' && (
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => void kirim('aktifkan', {}, 'Kendaraan aktif kembali.')}
          >
            Aktifkan kembali
          </button>
        )}
        {caps?.canApprove &&
          usulan &&
          (pengusul ? (
            <span className="sdl-sumda__muted">Anda pengusul; penghapusan diputus Kasubbagsumda lain.</span>
          ) : (
            <>
              <button type="button" className="btn" disabled={busy} onClick={() => setDialog('tolak')}>
                Tolak usulan
              </button>
              <button
                type="button"
                className="btn primary sdl-progar__danger"
                disabled={busy}
                onClick={() => void kirim('setujui_hapus', {}, 'Kendaraan dihapus.')}
              >
                Setujui penghapusan
              </button>
            </>
          ))}
      </footer>
      {dialog === 'usulkan' && (
        <AlasanDialog
          judul="Usulkan penghapusan kendaraan"
          petunjuk="Setelah usulan dibuat, unggah SK/BA penghapusan (PDF). Data kendaraan dibekukan sampai diputus."
          onClose={() => setDialog(null)}
          onSubmit={(x) => kirim('usulkan_hapus', { catatan: x }, 'Usulan penghapusan dibuat.')}
        />
      )}
      {dialog === 'tolak' && (
        <AlasanDialog
          judul="Tolak usulan penghapusan"
          onClose={() => setDialog(null)}
          onSubmit={(x) => kirim('tolak_hapus', { catatan: x }, 'Usulan ditolak; status kendaraan dikembalikan.')}
        />
      )}
      {dialog === 'servis' && (
        <FormServis
          k={k}
          servis={d.servis}
          onClose={() => setDialog(null)}
          onSaved={selesai}
          onReload={() => void muat()}
        />
      )}
      {dialog === 'serah' && (
        <FormSerahTerima
          k={k}
          entri={d.pemegang}
          opsi={opsi}
          onClose={() => setDialog(null)}
          onSaved={selesai}
          onReload={() => void muat()}
        />
      )}
      {dialog === 'ubah' && <FormKendaraan item={k} opsi={opsi} onClose={() => setDialog(null)} onSaved={selesai} />}
      {preview && (
        <LampiranPreviewR5F15
          stored={{
            url: `${SUMDA_BASE}/kendaraan/${enc(k.id)}/lampiran/${enc(preview.id)}`,
            name: preview.filename,
            mime: 'application/pdf',
          }}
          maxBytes={MAKS_PDF}
          title={LAMPIRAN_JENIS[preview.jenis] ?? 'Lampiran'}
          note="Pratinjau berkas kendaraan. Setiap unduhan dicatat di audit."
          onClose={() => setPreview(null)}
        />
      )}
    </Shade>
  )
}

function LampiranKendaraan({
  k,
  items,
  kelola,
  userId,
  isApprover,
  onPreview,
  onChanged,
}: {
  k: Kendaraan
  items: Lampiran[]
  kelola: boolean
  userId: string
  isApprover: boolean
  onPreview: (l: Lampiran) => void
  onChanged: () => void
}) {
  const usulan = k.status === 'Usulan Penghapusan'
  const [jenis, setJenis] = useState(usulan ? 'SK_PENGHAPUSAN' : 'STNK')
  useEffect(() => {
    setJenis(usulan ? 'SK_PENGHAPUSAN' : 'STNK')
  }, [usulan])
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLInputElement | null>(null)
  const dihitung = items.filter((l) => l.jenis !== 'BA_SERAH_TERIMA').length
  const bisaUnggah = kelola && k.status !== 'Dihapus' && dihitung < MAKS_LAMPIRAN
  const bisaHapus = (l: Lampiran) =>
    kelola && k.status !== 'Dihapus' && LAMPIRAN_BEBAS.includes(l.jenis) && (l.uploadedBy === userId || isApprover)
  async function pilih(f: File) {
    if (f.size > MAKS_PDF) {
      showToast(ERRORS_KENDARAAN.file_too_large, 'error')
      return
    }
    const fd = new FormData()
    fd.append('jenis', jenis)
    fd.append('file', f, namaAman(f))
    setBusy(true)
    try {
      await api(`/kendaraan/${enc(k.id)}/lampiran`, 'POST', fd)
      showToast('Lampiran diunggah.')
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      if (ref.current) ref.current.value = ''
    }
  }
  async function buang(l: Lampiran) {
    if (!(await confirmDialog(`Hapus lampiran ${l.filename}?`, { confirmLabel: 'Hapus', danger: true }))) return
    try {
      await api(`/kendaraan/${enc(k.id)}/lampiran/${enc(l.id)}`, 'DELETE')
      showToast('Lampiran dihapus.')
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  const pilihanJenis = [...(usulan ? ['SK_PENGHAPUSAN'] : []), ...LAMPIRAN_BEBAS]
  return (
    <section className="sdl-sumda__riwayat" aria-label="Lampiran kendaraan">
      <strong>
        Lampiran ({dihitung}/{MAKS_LAMPIRAN}
        {items.length > dihitung ? ` + ${items.length - dihitung} BA serah terima` : ''})
      </strong>
      {items.length === 0 ? (
        <p className="sdl-sumda__muted">Belum ada lampiran.</p>
      ) : (
        <ol className="sdl-karier__lampiran">
          {items.map((l) => (
            <li key={l.id}>
              <span>
                <span className="sdl-sumda__muted">{LAMPIRAN_JENIS[l.jenis] ?? l.jenis}:</span>{' '}
                <button type="button" className="sdl-sumda__link" onClick={() => onPreview(l)}>
                  {l.filename}
                </button>
              </span>
              <span className="sdl-sumda__muted">
                {l.size < 1024 ? '< 1 KB' : `${Math.round(l.size / 1024)} KB`}
                {l.uploadedByName ? ` · ${l.uploadedByName}` : ''}
                {l.uploadedAt ? ` · ${waktu(l.uploadedAt)}` : ''}
              </span>
              {bisaHapus(l) ? (
                <button type="button" className="btn sdl-progar__danger" onClick={() => void buang(l)}>
                  Hapus
                </button>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ol>
      )}
      {usulan && (
        <p className="sdl-sumda__rule">
          Penghapusan hanya bisa disetujui bila ada SK/BA penghapusan yang diunggah setelah usulan dibuat.
        </p>
      )}
      {bisaUnggah && (
        <div className="sdl-sumda__toolbar">
          <label>
            <span className="sdl-sumda__sr">Jenis lampiran</span>
            <select value={jenis} onChange={(e) => setJenis(e.target.value)}>
              {pilihanJenis.map((j) => (
                <option key={j} value={j}>
                  {LAMPIRAN_JENIS[j]}
                </option>
              ))}
            </select>
          </label>
          <input
            ref={ref}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void pilih(f)
            }}
          />
          <button type="button" className="btn" disabled={busy} onClick={() => ref.current?.click()}>
            {busy ? 'Mengunggah…' : 'Unggah PDF (maks. 5 MB)'}
          </button>
          <span className="sdl-sumda__muted">
            BA serah terima diunggah lewat Serah terima; BA dan SK tidak bisa dihapus.
          </span>
        </div>
      )}
    </section>
  )
}

function FormServis({
  k,
  servis,
  onClose,
  onSaved,
  onReload,
}: {
  k: Kendaraan
  servis: Servis[]
  onClose: () => void
  onSaved: () => void
  onReload: () => void
}) {
  const hari = hariIniWib()
  const [v, setV] = useState({
    tanggal: hari,
    jenis: 'RUTIN',
    uraian: '',
    pelaksana: '',
    km: '',
    kondisi: k.kondisi,
    jadwalBerikutnya: '',
    koreksiDari: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (key: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((s) => ({ ...s, [key]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!v.tanggal || v.tanggal > hari) return setError('Tanggal servis wajib diisi dan tidak boleh di masa depan.')
    if ([...v.uraian.trim()].length < 3) return setError('Uraian minimal 3 karakter.')
    if (v.jenis === 'RUTIN' && !v.jadwalBerikutnya)
      return setError('Servis rutin wajib punya jadwal servis berikutnya.')
    if (v.jadwalBerikutnya && v.jadwalBerikutnya <= v.tanggal)
      return setError('Jadwal berikutnya harus setelah tanggal servis.')
    setBusy(true)
    setError('')
    try {
      await api(`/kendaraan/${enc(k.id)}/servis`, 'POST', {
        ...v,
        km: v.km.trim() ? Number(v.km) : null,
        jadwalBerikutnya: v.jadwalBerikutnya || null,
        koreksiDari: v.koreksiDari || null,
        version: k.version,
      })
      showToast('Servis dicatat.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
      onReload()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Catat servis" busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">KENDARAAN DINAS</span>
          <h2>Catat servis</h2>
          <p>
            Kondisi dan jadwal servis kendaraan ikut diperbarui. Entri tidak bisa diubah; salah catat → buat entri
            koreksi.
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <label>
            <span>
              Tanggal<b aria-hidden="true"> *</b>
            </span>
            <input type="date" min="2000-01-01" max={hari} value={v.tanggal} onChange={set('tanggal')} />
          </label>
          <label>
            <span>
              Jenis<b aria-hidden="true"> *</b>
            </span>
            <select value={v.jenis} onChange={set('jenis')}>
              {Object.entries(JENIS_SERVIS).map(([key, l]) => (
                <option key={key} value={key}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="sdl-sumda__wide">
            <span>
              Uraian<b aria-hidden="true"> *</b>
            </span>
            <textarea rows={2} maxLength={1000} value={v.uraian} onChange={set('uraian')} />
          </label>
          <label>
            <span>Bengkel / pelaksana</span>
            <input value={v.pelaksana} maxLength={200} onChange={set('pelaksana')} />
          </label>
          <label>
            <span>Kilometer</span>
            <input type="number" min={0} max={9999999} value={v.km} onChange={set('km')} />
          </label>
          <label>
            <span>
              Kondisi sesudahnya<b aria-hidden="true"> *</b>
            </span>
            <select value={v.kondisi} onChange={set('kondisi')}>
              {KONDISI.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Jadwal servis berikutnya{v.jenis === 'RUTIN' && <b aria-hidden="true"> *</b>}</span>
            <input
              type="date"
              min={v.tanggal}
              max="2100-12-31"
              value={v.jadwalBerikutnya}
              onChange={set('jadwalBerikutnya')}
            />
          </label>
          {servis.length > 0 && (
            <label>
              <span>Koreksi atas entri</span>
              <select value={v.koreksiDari} onChange={set('koreksiDari')}>
                <option value="">— bukan koreksi —</option>
                {servis.map((e) => (
                  <option key={e.id} value={e.id}>
                    {tgl(e.tanggal)} · {JENIS_SERVIS[e.jenis] ?? e.jenis} · {e.uraian.slice(0, 30)}
                  </option>
                ))}
              </select>
            </label>
          )}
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
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

function FormSerahTerima({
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
