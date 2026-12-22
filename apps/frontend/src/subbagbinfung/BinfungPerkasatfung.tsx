import { createContext, useCallback, useContext, useEffect, useState, type FormEvent } from 'react'
import {
  BarisBerkasBaru,
  BarisVersi,
  DaftarPeristiwa,
  Field,
  Kaki,
  PilihBerkas,
  TIPE,
  TarikDialog,
  UKURAN,
  acceptTipe,
  bisaPratinjau,
  extCocok,
  keBerkasBaru,
  labelTipe,
  namaAman,
  panjang,
  ukuran,
  usePagerServer,
  waktu,
  type BerkasBaru,
  type GantiBerkas,
  type Halaman,
  type Peristiwa,
  type Pratinjau,
  type Versi,
} from './BinfungBersama'
import { LampiranPreview } from '../umum/LampiranPreview'
import {
  DaftarRujukan,
  KotakRujukan,
  RUJUKAN_ERRORS,
  dariServer,
  keBody,
  type ButirEdit,
  type HasilCari,
  type Rujukan,
  type SumberArsip,
} from './BinfungRujukan'
import { Pager } from '../umum/Pagination'
import { ApiError, Shade, TidakTersedia, UUID_RE, makeApi, tgl } from '../subbagsumda/SumdaBersama'
import { confirmDialog, showToast } from '../umum/UIFeedback'
import '../subbagren/Progar.css'
import '../subbagsumda/SumdaPersonel.css'
import '../subbagsumda/SumdaKarier.css'
import '../subbagsumda/SumdaPengadaan.css'
import './BinfungPerkasatfung.css'

type Status = 'konsep' | 'proses' | 'sah'
type Dok = {
  id: string
  hierarki: string
  hierarkiLabel: string
  nomor: string
  tahun: number | null
  tentang: string
  rujukan?: Rujukan[]
  jumlahRujukan: number
  status: Status
  statusLabel: string
  disahkanAt: string | null
  disahkanByName: string
  jumlahTahapan: number
  version: number
  createdAt: string
  createdByName: string
  updatedAt: string
  updatedByName: string
}
type Lampiran = {
  id: string
  jenis: string
  jenisLabel: string
  ditarik: boolean
  ditarikAt: string | null
  ditarikAlasan: string | null
  jumlahVersi: number
  versiTerbaru: Versi
}
type Tahap = {
  id: string
  jenis: string
  jenisLabel: string
  nama: string
  tanggal: string
  catatan: string | null
  isian: unknown
  ditarik: boolean
  ditarikAt: string | null
  ditarikAlasan: string | null
  ditarikByName: string
  version: number
  createdAt: string
  createdByName: string
  lampiran: Lampiran[]
}
type Detail = { item: Dok; tahapan: Tahap[] }
type Opsi = { kode: string; label: string }
type Caps = {
  canRead: boolean
  canManage: boolean
  canSahkan: boolean
  maksLampiran: number
  maksLampiranTotal: number
  maksVersi: number
  maksTahapan: number
  maksUkuran: number
  tipePerJenis: Record<string, string[]>
  maksRujukan: number
  maksTeksRujukan: number
  opsi: { hierarki: Opsi[]; jenisTahapan: Opsi[]; status: Opsi[]; jenisLampiran: Opsi[] }
}
export type NavPerkasatfung = (o?: { recordID?: string; tab?: string }) => void
export type BukaArsip = (sumber: SumberArsip, id: string) => void

const BASE = '/api/v1/subbagbinfung'

const errorsFor = (L: string): Record<string, string> => ({
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  not_found: 'Data tidak ditemukan. Mungkin sudah dihapus.',
  perkasatfung_sah: `${L} ini sudah Sah dan terkunci. Perubahan aturan dilakukan dengan membuat ${L} baru.`,
  nomor_sudah_dipakai: `Nomor dan tahun tersebut sudah dipakai ${L} lain.`,
  nomor_tahun_wajib: 'Isi nomor dan tahun lebih dulu sebelum mengesahkan.',
  tahapan_wajib: 'Tambahkan minimal satu tahapan sebelum mengesahkan.',
  pernah_ada_tahapan: `${L} yang pernah punya tahapan tidak dapat dihapus (termasuk tahapan yang sudah dihapus). Biarkan sebagai Konsep atau lanjutkan pengerjaannya.`,
  batas_versi: 'Batas versi berkas untuk lampiran ini sudah tercapai.',
  batas_lampiran: 'Batas lampiran untuk tahapan ini sudah tercapai (lampiran aktif, atau total termasuk yang dihapus).',
  batas_tahapan: `Batas jumlah tahapan untuk satu ${L} sudah tercapai.`,
  sudah_ditarik: 'Data ini sudah dihapus sebelumnya.',
  version_conflict:
    'Data sudah berubah sejak terakhir dimuat (oleh Anda di bagian lain atau pengguna lain). Data dimuat ulang; periksa lalu ulangi.',
  invalid_file_type:
    'Isi berkas tidak sesuai jenisnya atau rusak. Terima: PDF (tidak terkunci kata sandi), JPG, PNG, Word/Excel/PowerPoint tanpa makro (.docx/.xlsx/.pptx).',
  tipe_tidak_sesuai_jenis: 'Format berkas ini tidak diterima untuk jenis lampiran tersebut.',
  jenis_lampiran_wajib:
    'Pilih jenis lampiran (Sprin, Undangan, Materi, Absen, Foto dokumentasi, Notulen, atau Rujukan).',
  file_too_large: 'Berkas lebih dari 10 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
  ...RUJUKAN_ERRORS,
})

export type MenuId = 'perkap' | 'perkasatfung' | 'sop'
export type MenuDokumen = {
  id: MenuId
  path: string
  label: string
  hierarki: string
  hintHierarki: string
  api: ReturnType<typeof makeApi>
}
const menuDokumen = (id: MenuId, label: string, hierarki: string, hintHierarki: string): MenuDokumen => ({
  id,
  path: `/${id}`,
  label,
  hierarki,
  hintHierarki,
  api: makeApi(errorsFor(label), `Modul ${label} tidak tersedia di server saat ini.`, BASE),
})
export const MENU_PERKAP = menuDokumen('perkap', 'Perkap', 'Perkap', 'Otomatis untuk menu Perkap; tidak dapat diubah.')
export const MENU_PERKASATFUNG = menuDokumen(
  'perkasatfung',
  'Perkasatfung',
  'Perkadensus',
  'Otomatis untuk lingkup Densus; tidak dapat diubah.',
)
export const MENU_SOP = menuDokumen('sop', 'SOP', 'SOP', 'Otomatis untuk menu SOP; tidak dapat diubah.')
const MenuCtx = createContext<MenuDokumen>(MENU_PERKASATFUNG)
const useMenu = () => useContext(MenuCtx)
const enc = encodeURIComponent
const kode = (e: unknown) => (e instanceof ApiError ? e.code : '')

const hariIni = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
const urlBerkas = (path: string, id: string, tahapId: string, lampId: string, versi: number | 'terbaru') =>
  `${BASE}${path}/${enc(id)}/tahapan/${enc(tahapId)}/lampiran/${enc(lampId)}/versi/${versi}/berkas`

export function StatusPerkasatfung({ s, label }: { s: Status; label?: string }) {
  return (
    <span className={`sdl-r5h38__status is-${s}`}>
      {label || { konsep: 'Konsep', proses: 'Dalam Proses', sah: 'Sah' }[s]}
    </span>
  )
}

export default function BinfungPerkasatfung({
  menu = MENU_PERKASATFUNG,
  tab,
  initialID,
  onNavigate,
  onBukaArsip,
}: {
  menu?: MenuDokumen
  tab?: string
  initialID?: string
  onNavigate: NavPerkasatfung
  onBukaArsip?: BukaArsip
}) {
  const m = menu
  const [caps, setCaps] = useState<Caps | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    m.api<Caps>(`${m.path}/capabilities`)
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
        else showToast((e as Error).message, 'error')
      })
  }, [m, lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Modul {m.label} tidak tersedia di server saat ini.</strong>
          <p>Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.</p>
        </div>
      </section>
    )
  if (caps && !caps.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Akun ini tidak memegang hak baca {m.label}.</strong>
          <p>Menu Subbagbinfung lain tetap bisa dibuka dari menu samping.</p>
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
  return (
    <MenuCtx.Provider value={m}>
      {id ? (
        <DetailPerkasatfung
          key={id}
          id={id}
          caps={caps}
          tab={tab}
          onNavigate={onNavigate}
          onBukaArsip={onBukaArsip}
          onLost={lost}
        />
      ) : (
        <DaftarPerkasatfung caps={caps} onNavigate={onNavigate} onLost={lost} />
      )}
    </MenuCtx.Provider>
  )
}

function DaftarPerkasatfung({
  caps,
  onNavigate,
  onLost,
}: {
  caps: Caps
  onNavigate: NavPerkasatfung
  onLost: () => void
}) {
  const m = useMenu()
  const [qLive, setQLive] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [tahunLive, setTahunLive] = useState('')
  const [data, setData] = useState<Halaman<Dok> | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(false)
  const { page, size, setPage, pager } = usePagerServer(data?.total ?? 0)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  const tahun = /^\d{4}$/.test(tahunLive) && Number(tahunLive) >= 2000 && Number(tahunLive) <= 2100 ? tahunLive : ''
  useEffect(() => {
    setPage(1)
  }, [q, status, tahun, setPage])
  const load = useCallback(async () => {
    const p = new URLSearchParams()
    if (q) p.set('q', q)
    if (status) p.set('status', status)
    if (tahun) p.set('tahun', tahun)
    p.set('page', String(page))
    p.set('size', String(size))
    try {
      setData(await m.api(`${m.path}?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [q, status, tahun, page, size, onLost])
  useEffect(() => {
    void load()
  }, [load])
  const tahunSalah = tahunLive !== '' && tahun === ''
  return (
    <section className="sdl-sumda">
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari {m.label}</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari tentang atau nomor…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua status</option>
            {caps.opsi.status.map((s) => (
              <option key={s.kode} value={s.kode}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="sdl-r5h38__tahun">
          <span className="sdl-sumda__sr">Tahun</span>
          <input
            type="search"
            inputMode="numeric"
            value={tahunLive}
            maxLength={4}
            placeholder="Tahun"
            aria-invalid={tahunSalah || undefined}
            title={tahunSalah ? 'Tahun 4 digit, 2000–2100' : undefined}
            onChange={(e) => setTahunLive(e.target.value.replace(/\D/g, ''))}
          />
        </label>
        <span className="sdl-sumda__grow" />
        {caps.canManage && (
          <button type="button" className="btn primary" onClick={() => setForm(true)}>
            Buat {m.label}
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
          <table className="data-table sdl-sumda__table">
            <thead>
              <tr>
                <th>Nomor</th>
                <th className="is-num">Tahun</th>
                <th>Tentang</th>
                <th>Status</th>
                <th className="is-num">Tahapan</th>
                <th className="is-num">Diubah</th>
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
                    <strong>
                      {q || status || tahun ? `Tidak ada ${m.label} yang cocok.` : `Belum ada ${m.label}.`}
                    </strong>{' '}
                    {q || status || tahun
                      ? 'Coba filter atau kata kunci lain.'
                      : caps.canManage
                        ? `Mulai dengan "Buat ${m.label}".`
                        : ''}
                  </td>
                </tr>
              ) : (
                data.items.map((p) => (
                  <tr key={p.id} className="sdl-sumda__click" onClick={() => onNavigate({ recordID: p.id })}>
                    <td className="sdl-sumda__mono">
                      {p.nomor || <span className="sdl-sumda__muted">Belum bernomor</span>}
                    </td>
                    <td className="is-num sdl-sumda__mono">{p.tahun ?? '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="sdl-sumda__rowlink"
                        onClick={(e) => {
                          e.stopPropagation()
                          onNavigate({ recordID: p.id })
                        }}
                      >
                        <span className="sdl-sumda__who">
                          <strong>{p.tentang}</strong>
                          <span>{p.hierarkiLabel}</span>
                        </span>
                      </button>
                    </td>
                    <td>
                      <StatusPerkasatfung s={p.status} label={p.statusLabel} />
                    </td>
                    <td className="is-num sdl-sumda__mono">{p.jumlahTahapan}</td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">{waktu(p.updatedAt)}</span>
                      {p.updatedByName && <small className="sdl-sumda__sub">{p.updatedByName}</small>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label={m.label} sizes={UKURAN} />
      </div>
      {form && (
        <FormDok
          caps={caps}
          item={null}
          onClose={() => setForm(false)}
          onSaved={(d) => {
            setForm(false)
            onNavigate({ recordID: d.id })
          }}
        />
      )}
    </section>
  )
}

type Dialog =
  | { k: 'ubah' }
  | { k: 'sahkan' }
  | { k: 'tahap'; t: Tahap | null }
  | { k: 'tarikTahap'; t: Tahap }
  | { k: 'versi'; t: Tahap; l: Lampiran }
  | { k: 'revisi'; t: Tahap }

function DetailPerkasatfung({
  id,
  caps,
  tab,
  onNavigate,
  onBukaArsip,
  onLost,
}: {
  id: string
  caps: Caps
  tab?: string
  onNavigate: NavPerkasatfung
  onBukaArsip?: BukaArsip
  onLost: () => void
}) {
  const m = useMenu()
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [ditarik, setDitarik] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [preview, setPreview] = useState<Pratinjau | null>(null)
  const aktif = tab === 'riwayat' ? 'riwayat' : 'tahapan'
  const muat = useCallback(async () => {
    try {
      setD(await m.api<Detail>(`${m.path}/${enc(id)}${ditarik ? '?ditarik=1' : ''}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [id, ditarik, onLost])
  useEffect(() => {
    void muat()
  }, [muat])
  const kembali = (
    <button type="button" className="sdl-r5h36__kembali" onClick={() => onNavigate()}>
      ← Kembali ke daftar {m.label}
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
  const sah = p.status === 'sah'
  const kelola = caps.canManage && !sah
  const syaratNomor = p.nomor !== '' && p.tahun !== null
  const syaratTahap = p.jumlahTahapan > 0
  const ke = (t: 'tahapan' | 'riwayat') => onNavigate({ recordID: p.id, tab: t === 'tahapan' ? undefined : t })
  const selesai = () => {
    setDialog(null)
    void muat()
  }
  const gagal = (e: unknown) => {
    showToast((e as Error).message, 'error')
    if (['version_conflict', 'perkasatfung_sah', 'sudah_ditarik', 'not_found'].includes(kode(e))) selesai()
  }
  async function hapus() {
    if (
      !(await confirmDialog(
        `Hapus ${m.label} "${p.tentang}"? Hanya ${m.label} Konsep yang belum pernah punya tahapan yang dapat dihapus. Tindakan ini tidak dapat dibatalkan.`,
        { confirmLabel: 'Hapus', danger: true },
      ))
    )
      return
    try {
      await m.api(`${m.path}/${enc(p.id)}?version=${p.version}`, 'DELETE')
      showToast(`${m.label} dihapus.`)
      onNavigate()
    } catch (e) {
      gagal(e)
    }
  }
  const aktifTahap = d.tahapan.filter((t) => !t.ditarik).length
  return (
    <section className="sdl-sumda">
      {kembali}
      <div className="sdl-r5h36__head">
        <div>
          <span className="sdl-progar__eyebrow">
            {p.hierarkiLabel}
            {p.nomor ? ` · Nomor ${p.nomor}` : ''}
            {p.tahun ? ` Tahun ${p.tahun}` : ''}
          </span>
          <h2>{p.tentang}</h2>
          <p>
            <StatusPerkasatfung s={p.status} label={p.statusLabel} />
            <span>
              diperbarui {waktu(p.updatedAt)}
              {p.updatedByName && ` oleh ${p.updatedByName}`}
            </span>
          </p>
        </div>
        {(kelola || (caps.canSahkan && !sah)) && (
          <div className="sdl-r5h36__aksi">
            {kelola && p.status === 'konsep' && !(ditarik && d.tahapan.length > 0) && (
              <button type="button" className="btn sdl-progar__danger" onClick={() => void hapus()}>
                Hapus
              </button>
            )}
            {kelola && (
              <button type="button" className="btn" onClick={() => setDialog({ k: 'ubah' })}>
                Ubah identitas
              </button>
            )}
            {caps.canSahkan && !sah && (
              <button
                type="button"
                className="btn primary"
                disabled={!syaratNomor || !syaratTahap}
                aria-describedby="ps-syarat"
                onClick={() => setDialog({ k: 'sahkan' })}
              >
                Sahkan
              </button>
            )}
          </div>
        )}
      </div>
      {sah && (
        <div className="sdl-sumda__notice is-warn sdl-r5h38__kunci" role="status">
          <strong>Terkunci.</strong> Disahkan {p.disahkanByName ? `oleh ${p.disahkanByName} ` : ''}pada{' '}
          {waktu(p.disahkanAt)}. Identitas, tahapan, dan lampiran tidak dapat diubah lagi; perubahan aturan dilakukan
          dengan membuat {m.label} baru. Berkas tetap bisa dilihat dan diunduh.
        </div>
      )}
      <section className="panel sdl-sumda__block" aria-labelledby="ps-id-h">
        <header>
          <h2 id="ps-id-h">Identitas</h2>
        </header>
        <dl className="sdl-sumda__detail">
          <div>
            <dt>Hierarki</dt>
            <dd>{p.hierarkiLabel}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <StatusPerkasatfung s={p.status} label={p.statusLabel} />
            </dd>
          </div>
          <div>
            <dt>Nomor</dt>
            <dd className="sdl-sumda__mono">{p.nomor || <span className="sdl-sumda__muted">Belum diisi</span>}</dd>
          </div>
          <div>
            <dt>Tahun</dt>
            <dd className="sdl-sumda__mono">{p.tahun ?? <span className="sdl-sumda__muted">Belum diisi</span>}</dd>
          </div>
          <div>
            <dt>Dibuat</dt>
            <dd>
              {waktu(p.createdAt)}
              {p.createdByName && ` · ${p.createdByName}`}
            </dd>
          </div>
          <div>
            <dt>{sah ? 'Disahkan' : 'Tahapan aktif'}</dt>
            <dd>
              {sah ? (
                `${waktu(p.disahkanAt)}${p.disahkanByName ? ` · ${p.disahkanByName}` : ''}`
              ) : (
                <span className="sdl-sumda__mono">{p.jumlahTahapan}</span>
              )}
            </dd>
          </div>
        </dl>
        <div className="sdl-sumda__catatan">
          <strong>Tentang</strong>
          <p>{p.tentang}</p>
        </div>
        <div className="sdl-sumda__catatan">
          <strong>Rujukan</strong>
          <DaftarRujukan rujukan={p.rujukan ?? []} onBuka={onBukaArsip} />
        </div>
      </section>
      {caps.canSahkan && !sah && (
        <section className="panel sdl-sumda__block" aria-labelledby="ps-syarat-h">
          <header>
            <h2 id="ps-syarat-h">Syarat pengesahan</h2>
          </header>
          <ul className="sdl-r5h36__syarat" id="ps-syarat">
            <li className={syaratNomor ? 'is-ok' : ''}>
              Nomor dan tahun terisi{syaratNomor ? '' : ' (ubah lewat "Ubah identitas")'}
            </li>
            <li className={syaratTahap ? 'is-ok' : ''}>Minimal satu tahapan aktif (sekarang {p.jumlahTahapan})</li>
          </ul>
        </section>
      )}
      <nav className="sdl-sumda__tabs" aria-label={`Bagian ${m.label}`}>
        <button
          type="button"
          className={aktif === 'tahapan' ? 'is-on' : ''}
          aria-pressed={aktif === 'tahapan'}
          onClick={() => ke('tahapan')}
        >
          Tahapan<span>{aktifTahap}</span>
        </button>
        <button
          type="button"
          className={aktif === 'riwayat' ? 'is-on' : ''}
          aria-pressed={aktif === 'riwayat'}
          onClick={() => ke('riwayat')}
        >
          Riwayat
        </button>
      </nav>
      {aktif === 'tahapan' && (
        <section className="panel sdl-sumda__block" aria-labelledby="ps-th-h">
          <header>
            <h2 id="ps-th-h">Tahapan pekerjaan</h2>
            <span className="sdl-r5h38__alat">
              <label className="sdl-r5h38__sakelar">
                <input type="checkbox" checked={ditarik} onChange={(e) => setDitarik(e.target.checked)} /> Tampilkan
                yang dihapus
              </label>
              {kelola && (
                <button
                  type="button"
                  className="btn primary"
                  disabled={d.tahapan.length >= caps.maksTahapan}
                  onClick={() => setDialog({ k: 'tahap', t: null })}
                >
                  Tambah tahapan
                </button>
              )}
            </span>
          </header>
          {d.tahapan.length === 0 ? (
            <p className="sdl-sumda__muted">
              {ditarik
                ? 'Belum ada tahapan, termasuk yang dihapus.'
                : kelola
                  ? 'Belum ada tahapan. Tambahkan Rapat Pembahasan atau Penyusunan Naskah.'
                  : 'Belum ada tahapan.'}
            </p>
          ) : (
            <TabelTahapan
              tahapan={d.tahapan}
              p={p}
              caps={caps}
              kelola={kelola}
              onDialog={setDialog}
              onPreview={setPreview}
            />
          )}
        </section>
      )}
      {aktif === 'riwayat' && <RiwayatDokumen key={p.version} id={p.id} onLost={onLost} />}
      {dialog?.k === 'ubah' && (
        <FormDok caps={caps} item={p} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />
      )}
      {dialog?.k === 'sahkan' && (
        <SahkanDialog p={p} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />
      )}
      {dialog?.k === 'tahap' && (
        <FormTahap caps={caps} p={p} t={dialog.t} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />
      )}
      {dialog?.k === 'tarikTahap' && (
        <TarikDialog
          judul="Hapus tahapan"
          nama={`${dialog.t.jenisLabel}: ${dialog.t.nama}`}
          penjelasan={
            'Tahapan hilang dari tabel, tetapi datanya tidak dimusnahkan: tahapan dan seluruh lampirannya tetap tersimpan, bisa dilihat lewat "Tampilkan yang dihapus", dan tercatat di Riwayat.'
          }
          onClose={() => setDialog(null)}
          onGagal={gagal}
          kodeMuatUlang={['version_conflict', 'perkasatfung_sah', 'sudah_ditarik', 'not_found']}
          kirim={(alasan) =>
            m.api(`${m.path}/${enc(p.id)}/tahapan/${enc(dialog.t.id)}/tarik`, 'POST', {
              ...(alasan ? { alasan } : {}),
              version: dialog.t.version,
            })
          }
          onSaved={() => {
            showToast('Tahapan dihapus.')
            selesai()
          }}
        />
      )}
      {dialog?.k === 'versi' && (
        <RiwayatVersi p={p} t={dialog.t} l={dialog.l} onClose={() => setDialog(null)} onPreview={setPreview} />
      )}
      {dialog?.k === 'revisi' && (
        <RiwayatRevisi caps={caps} p={p} t={dialog.t} onClose={() => setDialog(null)} onPreview={setPreview} />
      )}
      {preview && (
        <LampiranPreview
          stored={{ url: preview.url, name: preview.name, mime: 'application/pdf' }}
          maxBytes={caps.maksUkuran}
          title={preview.title}
          note={`Lampiran tahapan ${m.label}.`}
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}

function urutLampiran(t: Tahap, caps: Caps) {
  if (t.jenis !== 'rapat') return t.lampiran
  const urutan = new Map(caps.opsi.jenisLampiran.map((o, i) => [o.kode, i]))
  return [...t.lampiran].sort((a, b) => (urutan.get(a.jenis) ?? 99) - (urutan.get(b.jenis) ?? 99))
}

function TabelTahapan({
  tahapan,
  p,
  caps,
  kelola,
  onDialog,
  onPreview,
}: {
  tahapan: Tahap[]
  p: Dok
  caps: Caps
  kelola: boolean
  onDialog: (d: Dialog) => void
  onPreview: (x: Pratinjau) => void
}) {
  const m = useMenu()
  return (
    <div className="table-scroll">
      <table className="data-table sdl-sumda__table sdl-r5h38__tabel">
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Tahapan</th>
            <th>Lampiran</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          {tahapan.map((t) => {
            const bisa = kelola && !t.ditarik
            const kurang =
              t.jenis === 'rapat'
                ? caps.opsi.jenisLampiran.filter((o) => !t.lampiran.some((l) => !l.ditarik && l.jenis === o.kode))
                : []
            const lamp = urutLampiran(t, caps)
            return (
              <tr key={t.id} className={`is-${t.jenis}${t.ditarik ? ' is-ditarik' : ''}`}>
                <td className="sdl-sumda__mono sdl-r5h38__tgl">{tgl(t.tanggal)}</td>
                <td>
                  <div className="sdl-r5h38__sel">
                    <span className="sdl-r5h38__jenis">{t.jenisLabel}</span>
                    <strong className="sdl-r5h38__namatahap">{t.nama}</strong>
                    {t.ditarik && <span className="sdl-r5h38__ditarik">Dihapus</span>}
                    {t.catatan && <p className="sdl-r5h38__pre sdl-r5h38__catatan">{t.catatan}</p>}
                    <small className="sdl-sumda__sub">
                      Dicatat {waktu(t.createdAt)}
                      {t.createdByName && ` oleh ${t.createdByName}`}
                    </small>
                    {t.ditarik && (
                      <p className="sdl-r5h38__alasan">
                        Dihapus {waktu(t.ditarikAt)}
                        {t.ditarikByName && ` oleh ${t.ditarikByName}`}
                        {t.ditarikAlasan ? ` — ${t.ditarikAlasan}` : ' (tanpa alasan)'}
                      </p>
                    )}
                  </div>
                </td>
                <td>
                  <div className="sdl-r5h38__sel">
                    {lamp.length === 0 ? (
                      <span className="sdl-sumda__muted">Belum ada lampiran</span>
                    ) : (
                      <ul className="sdl-r5h38__berkaslist" aria-label={`Lampiran ${t.nama}`}>
                        {lamp.map((l) => {
                          const v = l.versiTerbaru
                          const url = urlBerkas(m.path, p.id, t.id, l.id, v.versi)
                          return (
                            <li key={l.id} className={l.ditarik ? 'is-ditarik' : ''}>
                              {l.jenisLabel && <span className="sdl-r5h38__jenislamp">{l.jenisLabel}</span>}
                              {bisaPratinjau(v) ? (
                                <button
                                  type="button"
                                  className="sdl-sumda__link"
                                  onClick={() =>
                                    onPreview({ url, name: v.filename, title: `${v.filename} (v${v.versi})` })
                                  }
                                >
                                  {v.filename}
                                </button>
                              ) : (
                                <a className="sdl-sumda__link" href={url} download>
                                  {v.filename}
                                </a>
                              )}{' '}
                              <button
                                type="button"
                                className="sdl-r5h38__vbtn"
                                title="Riwayat versi"
                                aria-label={`Riwayat versi ${v.filename}, versi ${v.versi} dari ${l.jumlahVersi}`}
                                onClick={() => onDialog({ k: 'versi', t, l })}
                              >
                                v{v.versi}
                              </button>
                              <span className="sdl-sumda__muted">
                                {' '}
                                · {TIPE[v.tipe ?? 'pdf']?.label ?? v.tipe} · {ukuran(v.size)}
                              </span>
                              {l.ditarik && (
                                <span className="sdl-r5h38__alasan">
                                  {' '}
                                  · Dihapus {waktu(l.ditarikAt)}
                                  {l.ditarikAlasan ? ` — ${l.ditarikAlasan}` : ''}
                                </span>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    )}
                    {t.jenis === 'rapat' && !t.ditarik && (
                      <small className="sdl-r5h38__kelengkapan">
                        {kurang.length === 0
                          ? 'Semua jenis lampiran rapat sudah ada.'
                          : `Belum ada: ${kurang.map((o) => o.label).join(', ')}.`}
                      </small>
                    )}
                  </div>
                </td>
                <td className="sdl-r5h38__aksisel">
                  <span className="sdl-r5h38__aksi">
                    {bisa && (
                      <button
                        type="button"
                        className="btn"
                        aria-label={`Edit tahapan ${t.nama}`}
                        onClick={() => onDialog({ k: 'tahap', t })}
                      >
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn"
                      aria-label={`Riwayat revisi tahapan ${t.nama}`}
                      onClick={() => onDialog({ k: 'revisi', t })}
                    >
                      Riwayat revisi
                    </button>
                    {bisa && (
                      <button
                        type="button"
                        className="btn sdl-progar__danger"
                        aria-label={`Hapus tahapan ${t.nama}`}
                        onClick={() => onDialog({ k: 'tarikTahap', t })}
                      >
                        Hapus
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const LABEL_FIELD: Record<string, string> = {
  tentang: 'Tentang',
  nomor: 'Nomor',
  tahun: 'Tahun',
  rujukan: 'Rujukan',
  nama: 'Nama kegiatan',
  tanggal: 'Tanggal',
  catatan: 'Catatan',
  alasan: 'Alasan',
}

function RiwayatDokumen({ id, onLost }: { id: string; onLost: () => void }) {
  const m = useMenu()
  const [data, setData] = useState<Halaman<Peristiwa> | null>(null)
  const [error, setError] = useState('')
  const { page, size, pager } = usePagerServer(data?.total ?? 0, 25)
  useEffect(() => {
    m.api<Halaman<Peristiwa>>(`${m.path}/${enc(id)}/riwayat?page=${page}&size=${size}`)
      .then((r) => {
        setData(r)
        setError('')
      })
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [id, page, size, onLost])
  return (
    <section className="panel sdl-sumda__block" aria-labelledby="ps-rw-h">
      <header>
        <h2 id="ps-rw-h">Riwayat dokumen</h2>
        <span className="sdl-sumda__muted">Terbaru di atas</span>
      </header>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      {data === null ? (
        <p className="sdl-sumda__muted">Memuat…</p>
      ) : data.items.length === 0 ? (
        <p className="sdl-sumda__muted">Belum ada peristiwa.</p>
      ) : (
        <DaftarPeristiwa items={data.items} labelField={LABEL_FIELD} lipat={['rujukan']} />
      )}
      {data && <Pager pager={pager} label="peristiwa" sizes={UKURAN} />}
    </section>
  )
}

function FormDok({
  caps,
  item,
  onClose,
  onSaved,
  onGagal,
}: {
  caps: Caps
  item: Dok | null
  onClose: () => void
  onSaved: (d: Dok) => void
  onGagal?: (e: unknown) => void
}) {
  const m = useMenu()
  const awal = { tentang: item?.tentang ?? '', nomor: item?.nomor ?? '', tahun: item?.tahun ? String(item.tahun) : '' }
  const [v, setV] = useState(awal)
  const [rujukan, setRujukan] = useState<ButirEdit[]>(() => dariServer(item?.rujukan))
  const [basis, setBasis] = useState(item)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const hierarki = caps.opsi.hierarki[0]?.label ?? m.hierarki
  const cari = useCallback(
    async (q: string, signal: AbortSignal) => {
      const r = await fetch(`${BASE}${m.path}/rujukan/cari?q=${enc(q)}`, {
        credentials: 'same-origin',
        cache: 'no-store',
        signal,
      })
      if (!r.ok) throw new Error(`cari_${r.status}`)
      return ((await r.json()) as { items: HasilCari[] }).items
    },
    [m.path],
  )
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const tentang = v.tentang.trim()
    const nomor = v.nomor.trim()
    const tahunT = v.tahun.trim()
    if (panjang(tentang) < 3 || panjang(tentang) > 300) return setError('Tentang wajib diisi, 3–300 karakter.')
    if (panjang(nomor) > 100) return setError('Nomor paling banyak 100 karakter.')
    if (tahunT && (!/^\d{4}$/.test(tahunT) || Number(tahunT) < 2000 || Number(tahunT) > 2100))
      return setError('Tahun harus 4 digit antara 2000 dan 2100.')
    const tahun = tahunT ? Number(tahunT) : null
    const body = keBody(rujukan)
    setBusy(true)
    setError('')
    try {
      if (basis) {
        let d = basis
        const ubah: Record<string, unknown> = {}
        if (tentang !== d.tentang) ubah.tentang = tentang
        if (nomor !== d.nomor) ubah.nomor = nomor
        if (tahun !== d.tahun) ubah.tahun = tahun
        const rujukanBerubah = JSON.stringify(body) !== JSON.stringify(keBody(dariServer(d.rujukan)))
        if (Object.keys(ubah).length === 0 && !rujukanBerubah) {
          onClose()
          return
        }
        if (Object.keys(ubah).length > 0) {
          d = (await m.api<{ item: Dok }>(`${m.path}/${enc(d.id)}`, 'PATCH', { ...ubah, version: d.version })).item
          setBasis(d)
        }
        if (rujukanBerubah) {
          try {
            d = (
              await m.api<{ item: Dok }>(`${m.path}/${enc(d.id)}/rujukan`, 'PUT', { rujukan: body, version: d.version })
            ).item
          } catch (err) {
            if (
              Object.keys(ubah).length > 0 &&
              !['version_conflict', 'perkasatfung_sah', 'not_found'].includes(kode(err))
            ) {
              setError(
                `Identitas sudah tersimpan, tetapi rujukan belum: ${(err as Error).message} Perbaiki lalu tekan Simpan lagi.`,
              )
              return
            }
            throw err
          }
        }
        showToast(`Identitas ${m.label} disimpan.`)
        onSaved(d)
      } else {
        const isi: Record<string, unknown> = { tentang }
        if (nomor) isi.nomor = nomor
        if (tahun !== null) isi.tahun = tahun
        if (body.length > 0) isi.rujukan = body
        const r = await m.api<{ item: Dok }>(m.path, 'POST', isi)
        showToast(`${m.label} dibuat (Konsep).`)
        onSaved(r.item)
      }
    } catch (err) {
      if (onGagal && ['version_conflict', 'perkasatfung_sah', 'not_found'].includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={item ? `Ubah identitas ${m.label}` : `Buat ${m.label}`} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{m.label.toUpperCase()}</span>
          <h2>{item ? 'Ubah identitas' : `Buat ${m.label}`}</h2>
          <p>
            {item
              ? 'Perubahan tercatat di Riwayat dengan nilai lama dan baru.'
              : 'Dokumen dibuat berstatus Konsep. Sesudah disimpan, tambahkan tahapan beserta lampirannya.'}
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Hierarki" hint={m.hintHierarki}>
            <input value={hierarki} readOnly aria-readonly="true" className="sdl-r5h38__terkunci" tabIndex={-1} />
          </Field>
          <Field label="Tahun" hint="4 digit, opsional.">
            <input
              inputMode="numeric"
              value={v.tahun}
              maxLength={4}
              placeholder="mis. 2027"
              onChange={(e) => setV((s) => ({ ...s, tahun: e.target.value.replace(/\D/g, '') }))}
            />
          </Field>
          <Field label="Nomor" wide hint="Diisi menjelang sah, dari Stum. Teks bebas, opsional.">
            <input value={v.nomor} maxLength={100} onChange={set('nomor')} />
          </Field>
          <Field label="Tentang" wajib wide hint={`${panjang(v.tentang.trim())}/300`}>
            <textarea rows={2} maxLength={300} value={v.tentang} autoFocus onChange={set('tentang')} />
          </Field>
          <div className="sdl-sumda__wide sdl-r5h44__field" role="group" aria-labelledby="ps-rujukan-l">
            <span id="ps-rujukan-l">Rujukan</span>
            <KotakRujukan
              value={rujukan}
              onChange={setRujukan}
              cari={cari}
              maks={caps.maksRujukan ?? 30}
              maksTeks={caps.maksTeksRujukan ?? 500}
            />
          </div>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <Kaki busy={busy} onClose={onClose} label={item ? 'Simpan perubahan' : `Buat ${m.label}`} />
      </form>
    </Shade>
  )
}

const tipeBerkasBaru = (caps: Caps, rapat: boolean, jenis: string) => caps.tipePerJenis[rapat ? jenis : 'umum'] ?? []
function cekBerkasBaru(baru: BerkasBaru[], rapat: boolean, caps: Caps) {
  const mb = Math.round(caps.maksUkuran / 1048576)
  for (const b of baru) {
    const tipe = tipeBerkasBaru(caps, rapat, b.jenis)
    if (!extCocok(b.file.name, tipe)) return `"${b.file.name}": format untuk lampiran ini ${labelTipe(tipe)}.`
    if (b.file.size > caps.maksUkuran) return `"${b.file.name}" lebih dari ${mb} MB.`
  }
  return ''
}
async function unggahBerkasBaru(m: MenuDokumen, base: string, baru: BerkasBaru[], rapat: boolean, gagal: string[]) {
  for (const b of baru) {
    const fd = new FormData()
    if (rapat) fd.append('jenis', b.jenis)
    fd.append('file', b.file, namaAman(b.file))
    try {
      await m.api(base, 'POST', fd)
    } catch (err) {
      gagal.push(`Unggah ${b.file.name}: ${(err as Error).message.replace(/\.$/, '')}`)
    }
  }
}

function FormTahap({
  caps,
  p,
  t,
  onClose,
  onSaved,
  onGagal,
}: {
  caps: Caps
  p: Dok
  t: Tahap | null
  onClose: () => void
  onSaved: () => void
  onGagal: (e: unknown) => void
}) {
  const m = useMenu()
  const [v, setV] = useState({
    jenis: t?.jenis ?? '',
    nama: t?.nama ?? '',
    tanggal: t?.tanggal ?? hariIni(),
    catatan: t?.catatan ?? '',
  })
  const [baru, setBaru] = useState<BerkasBaru[]>([])
  const [ganti, setGanti] = useState<Record<string, GantiBerkas>>({})
  const [tarik, setTarik] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const rapat = (t?.jenis ?? v.jenis) === 'rapat'
  const mb = Math.round(caps.maksUkuran / 1048576)
  const ada = t ? urutLampiran(t, caps).filter((l) => !l.ditarik) : []
  const nTarik = Object.keys(tarik).length
  const sisa = Math.max(
    0,
    Math.min(
      caps.maksLampiran - (ada.length - nTarik + baru.length),
      caps.maksLampiranTotal - (t?.lampiran.length ?? 0) - baru.length,
    ),
  )
  const tanpaKey = <T,>(o: Record<string, T>, k: string) => {
    const n = { ...o }
    delete n[k]
    return n
  }
  const kodeRapat = new Set(caps.opsi.jenisLampiran.map((o) => o.kode))
  const grup: Opsi[] = rapat
    ? [
        ...caps.opsi.jenisLampiran,
        ...(ada.some((l) => !kodeRapat.has(l.jenis)) ? [{ kode: 'umum', label: 'Lainnya' }] : []),
      ]
    : [{ kode: 'umum', label: 'Berkas naskah' }]
  const diGrup = (g: string, jenis: string) => !rapat || (g === 'umum' ? !kodeRapat.has(jenis) : jenis === g)

  function tambah(files: File[], jenis: string) {
    const ambil = files.slice(0, sisa)
    setBaru((s) => [...s, ...keBerkasBaru(ambil, jenis)])
    setError(
      files.length > ambil.length
        ? `Hanya ${sisa} berkas lagi yang dapat ditambahkan ke tahapan ini; sisanya diabaikan.`
        : '',
    )
  }

  const barisLama = (l: Lampiran) => {
    const lv = l.versiTerbaru
    const g = ganti[l.id]
    const tr = Object.hasOwn(tarik, l.id)
    const penuh = l.jumlahVersi >= caps.maksVersi
    return (
      <li key={l.id} className={tr ? 'is-tarik' : g ? 'is-ubah' : ''}>
        <div className="sdl-r5h38__berkas">
          <span>
            <strong className="sdl-r5h38__nama">{lv.filename}</strong>
            <span className="sdl-sumda__muted">
              {' '}
              · v{lv.versi} · {ukuran(lv.size)}
            </span>
          </span>
          {g && (
            <>
              <span>
                Diganti dengan <strong className="sdl-r5h38__nama">{g.file.name}</strong> ({ukuran(g.file.size)}),
                disimpan sebagai v{lv.versi + 1}. Versi lama tetap tersimpan.
              </span>
              <input
                value={g.catatan}
                maxLength={500}
                placeholder="Catatan revisi (opsional)"
                aria-label={`Catatan revisi ${lv.filename}`}
                onChange={(e) => setGanti((s) => ({ ...s, [l.id]: { ...g, catatan: e.target.value } }))}
              />
            </>
          )}
          {tr && (
            <>
              <span className="sdl-r5h38__alasan">
                Dihapus saat disimpan. Berkas tetap tersimpan dan bisa dilihat lewat "Tampilkan yang dihapus".
              </span>
              <input
                value={tarik[l.id]}
                maxLength={500}
                placeholder="Alasan hapus (opsional)"
                aria-label={`Alasan hapus ${lv.filename}`}
                onChange={(e) => setTarik((s) => ({ ...s, [l.id]: e.target.value }))}
              />
            </>
          )}
        </div>
        <span className="sdl-r5h38__aksi">
          {!g && !tr && (
            <PilihBerkas
              label="Ganti…"
              sr={`Ganti berkas ${lv.filename}`}
              accept={acceptTipe(caps.tipePerJenis[l.jenis] ?? [])}
              disabled={penuh}
              title={penuh ? `Batas ${caps.maksVersi} versi tercapai` : undefined}
              onPick={(f) => setGanti((s) => ({ ...s, [l.id]: { file: f[0], catatan: '' } }))}
            />
          )}
          {!g && !tr && (
            <button
              type="button"
              className="btn sdl-progar__danger"
              aria-label={`Hapus ${lv.filename}`}
              onClick={() => setTarik((s) => ({ ...s, [l.id]: '' }))}
            >
              Hapus
            </button>
          )}
          {g && (
            <button type="button" className="btn" onClick={() => setGanti((s) => tanpaKey(s, l.id))}>
              Batal ganti
            </button>
          )}
          {tr && (
            <button type="button" className="btn" onClick={() => setTarik((s) => tanpaKey(s, l.id))}>
              Batal hapus
            </button>
          )}
        </span>
      </li>
    )
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const nama = v.nama.trim()
    const catatan = v.catatan.replace(/\s+$/, '')
    if (!t && !v.jenis) return setError('Pilih jenis tahapan.')
    if (panjang(nama) < 3 || panjang(nama) > 200) return setError('Nama kegiatan wajib diisi, 3–200 karakter.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.tanggal)) return setError('Tanggal wajib diisi.')
    if (panjang(catatan) > 4000) return setError('Catatan paling banyak 4000 karakter.')
    const salahBaru = cekBerkasBaru(baru, rapat, caps)
    if (salahBaru) return setError(salahBaru)
    for (const l of ada) {
      const g = ganti[l.id]
      if (g) {
        const tipe = caps.tipePerJenis[l.jenis] ?? []
        if (!extCocok(g.file.name, tipe))
          return setError(`"${g.file.name}": format pengganti ${l.versiTerbaru.filename} harus ${labelTipe(tipe)}.`)
        if (g.file.size > caps.maksUkuran) return setError(`"${g.file.name}" lebih dari ${mb} MB.`)
        if (panjang(g.catatan.trim()) > 500) return setError('Catatan revisi paling banyak 500 karakter.')
      }
      if (Object.hasOwn(tarik, l.id) && panjang(tarik[l.id].trim()) > 500)
        return setError('Alasan hapus paling banyak 500 karakter.')
    }
    const adaBerkas = baru.length + nTarik + Object.keys(ganti).length > 0
    setBusy(true)
    setError('')
    let tahapId = t?.id ?? ''
    try {
      if (t) {
        const ubah: Record<string, unknown> = {}
        if (nama !== t.nama) ubah.nama = nama
        if (v.tanggal !== t.tanggal) ubah.tanggal = v.tanggal
        if (catatan !== (t.catatan ?? '')) ubah.catatan = catatan
        if (Object.keys(ubah).length === 0 && !adaBerkas) {
          onClose()
          return
        }
        if (Object.keys(ubah).length > 0)
          await m.api(`${m.path}/${enc(p.id)}/tahapan/${enc(t.id)}`, 'PATCH', { ...ubah, version: t.version })
      } else {
        const r = await m.api<{ item: { id: string } }>(`${m.path}/${enc(p.id)}/tahapan`, 'POST', {
          jenis: v.jenis,
          nama,
          tanggal: v.tanggal,
          ...(catatan ? { catatan } : {}),
        })
        tahapId = r.item.id
      }
    } catch (err) {
      setBusy(false)
      if (['version_conflict', 'perkasatfung_sah', 'sudah_ditarik', 'not_found'].includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
      return
    }
    const base = `${m.path}/${enc(p.id)}/tahapan/${enc(tahapId)}/lampiran`
    const gagal: string[] = []
    const coba = async (label: string, f: () => Promise<unknown>) => {
      try {
        await f()
      } catch (err) {
        gagal.push(`${label}: ${(err as Error).message.replace(/\.$/, '')}`)
      }
    }
    for (const l of ada)
      if (Object.hasOwn(tarik, l.id)) {
        const a = tarik[l.id].trim()
        await coba(`Hapus ${l.versiTerbaru.filename}`, () =>
          m.api(`${base}/${enc(l.id)}/tarik`, 'POST', a ? { alasan: a } : {}),
        )
      }
    for (const l of ada)
      if (ganti[l.id]) {
        const g = ganti[l.id]
        const fd = new FormData()
        if (g.catatan.trim()) fd.append('catatan', g.catatan.trim())
        fd.append('file', g.file, namaAman(g.file))
        await coba(`Ganti ${l.versiTerbaru.filename}`, () => m.api(`${base}/${enc(l.id)}/versi`, 'POST', fd))
      }
    await unggahBerkasBaru(m, base, baru, rapat, gagal)
    setBusy(false)
    if (gagal.length)
      showToast(
        `Tahapan tersimpan, tetapi ${gagal.length} perubahan berkas gagal — ${gagal.join('; ')}. Ulangi lewat Edit.`,
        'error',
      )
    else
      showToast(t ? 'Tahapan diperbarui.' : adaBerkas ? 'Tahapan dan lampirannya ditambahkan.' : 'Tahapan ditambahkan.')
    onSaved()
  }

  return (
    <Shade onClose={onClose} label={t ? 'Edit tahapan' : 'Tambah tahapan'} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">TAHAPAN</span>
          <h2>{t ? 'Edit tahapan' : 'Tambah tahapan'}</h2>
          <p className="sdl-r5h38__clamp">{p.tentang}</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          {t ? (
            <Field
              label="Jenis tahapan"
              wide
              hint="Jenis tidak dapat diubah. Bila keliru, hapus tahapan ini lalu tambah yang baru."
            >
              <input value={t.jenisLabel} readOnly aria-readonly="true" className="sdl-r5h38__terkunci" tabIndex={-1} />
            </Field>
          ) : (
            <fieldset className="sdl-r5h38__pilihjenis sdl-sumda__wide">
              <legend>
                Jenis tahapan<b aria-hidden="true"> *</b>
              </legend>
              {caps.opsi.jenisTahapan.map((j) => (
                <label key={j.kode} className={v.jenis === j.kode ? 'is-on' : ''}>
                  <input
                    type="radio"
                    name="jenis"
                    value={j.kode}
                    checked={v.jenis === j.kode}
                    onChange={(e) => {
                      set('jenis')(e)
                      setBaru([])
                    }}
                  />
                  <span>
                    <strong>{j.label}</strong>
                    <small>
                      {j.kode === 'rapat'
                        ? 'Rapat atau pertemuan pembahasan.'
                        : j.kode === 'naskah'
                          ? 'Proses penyusunan dokumen/naskah.'
                          : ''}
                    </small>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <Field label="Nama kegiatan" wajib wide>
            <input value={v.nama} maxLength={200} autoFocus={Boolean(t)} onChange={set('nama')} />
          </Field>
          <Field label="Tanggal" wajib>
            <input type="date" min="2000-01-01" max="2100-12-31" value={v.tanggal} onChange={set('tanggal')} />
          </Field>
          <Field label="Catatan" wide hint={`${panjang(v.catatan)}/4000`}>
            <textarea rows={3} maxLength={4000} value={v.catatan} onChange={set('catatan')} />
          </Field>
          <fieldset className="sdl-r5h38__lampform">
            <legend>Lampiran</legend>
            {!t && !v.jenis ? (
              <p className="sdl-sumda__muted">Pilih jenis tahapan lebih dulu; kolom lampiran menyesuaikan jenisnya.</p>
            ) : (
              grup.map((g) => {
                const lama = ada.filter((l) => diGrup(g.kode, l.jenis))
                const bar = baru.filter((b) => diGrup(g.kode, b.jenis))
                const tipe = tipeBerkasBaru(caps, rapat, g.kode)
                const bisaTambah = !(rapat && g.kode === 'umum')
                return (
                  <div key={g.kode} className="sdl-r5h38__grup" role="group" aria-label={`Lampiran ${g.label}`}>
                    <div className="sdl-r5h38__gruplabel">
                      <strong>{g.label}</strong>
                      {bisaTambah && <small>{labelTipe(tipe)}</small>}
                    </div>
                    <div className="sdl-r5h38__grupisi">
                      {lama.length + bar.length > 0 && (
                        <ul className="sdl-r5h38__berkasform">
                          {lama.map(barisLama)}
                          {bar.map((b) => (
                            <BarisBerkasBaru key={b.kunci} b={b} setBaru={setBaru} />
                          ))}
                        </ul>
                      )}
                      {bisaTambah && sisa > 0 && (
                        <PilihBerkas
                          label={lama.length + bar.length > 0 ? '+ Tambah' : 'Pilih berkas…'}
                          sr={`Pilih berkas ${g.label}`}
                          multiple
                          accept={acceptTipe(tipe)}
                          onPick={(f) => tambah(f, g.kode)}
                        />
                      )}
                    </div>
                  </div>
                )
              })
            )}
            <small className="sdl-sumda__muted">
              {sisa > 0
                ? `Semua kolom opsional. Maks. ${mb} MB per berkas; boleh pilih beberapa berkas sekaligus.`
                : `Batas ${caps.maksLampiran} lampiran aktif (total ${caps.maksLampiranTotal}) tercapai. Ganti berkas yang ada, atau hapus yang tidak dipakai.`}
            </small>
          </fieldset>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <Kaki busy={busy} onClose={onClose} label={t ? 'Simpan perubahan' : 'Tambah tahapan'} />
      </form>
    </Shade>
  )
}

function RiwayatVersi({
  p,
  t,
  l,
  onClose,
  onPreview,
}: {
  p: Dok
  t: Tahap
  l: Lampiran
  onClose: () => void
  onPreview: (x: Pratinjau) => void
}) {
  const m = useMenu()
  const [items, setItems] = useState<Versi[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    m.api<{ items: Versi[] }>(`${m.path}/${enc(p.id)}/tahapan/${enc(t.id)}/lampiran/${enc(l.id)}/versi`)
      .then((r) => setItems(r.items))
      .catch((e) => setError((e as Error).message))
  }, [p.id, t.id, l.id])
  return (
    <Shade onClose={onClose} label="Riwayat versi lampiran">
      <div className="sdl-sumda__form sdl-r5h38__versi">
        <header>
          <span className="sdl-progar__eyebrow">RIWAYAT VERSI</span>
          <h2 className="sdl-r5h38__clamp">{l.versiTerbaru.filename}</h2>
          <p>
            {t.jenisLabel}: {t.nama}. Setiap versi tersimpan utuh; versi terbaru tampil di tabel tahapan.
          </p>
        </header>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        {items === null && !error ? (
          <p className="sdl-sumda__muted">Memuat…</p>
        ) : (
          items && (
            <ol className="sdl-r5h38__daftarversi">
              {items.map((v) => (
                <BarisVersi
                  key={v.versi}
                  v={v}
                  url={urlBerkas(m.path, p.id, t.id, l.id, v.versi)}
                  onPreview={onPreview}
                />
              ))}
            </ol>
          )
        )}
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </div>
    </Shade>
  )
}

function RiwayatRevisi({
  caps,
  p,
  t,
  onClose,
  onPreview,
}: {
  caps: Caps
  p: Dok
  t: Tahap
  onClose: () => void
  onPreview: (x: Pratinjau) => void
}) {
  const m = useMenu()
  const [versi, setVersi] = useState<Record<string, Versi[]> | null>(null)
  const [peristiwa, setPeristiwa] = useState<Peristiwa[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let batal = false
    void (async () => {
      try {
        const v: Record<string, Versi[]> = {}
        await Promise.all(
          t.lampiran.map(async (l) => {
            v[l.id] = (
              await m.api<{ items: Versi[] }>(`${m.path}/${enc(p.id)}/tahapan/${enc(t.id)}/lampiran/${enc(l.id)}/versi`)
            ).items
          }),
        )
        if (!batal) setVersi(v)
        const semua: Peristiwa[] = []
        for (let page = 1; page <= 20; page++) {
          const r = await m.api<Halaman<Peristiwa>>(`${m.path}/${enc(p.id)}/riwayat?page=${page}&size=100`)
          semua.push(...r.items.filter((h) => h.tahapId === t.id))
          if (page * 100 >= r.total) break
        }
        if (!batal) setPeristiwa(semua)
      } catch (e) {
        if (!batal) setError((e as Error).message)
      }
    })()
    return () => {
      batal = true
    }
  }, [p.id, t])
  const lamp = urutLampiran(t, caps)
  return (
    <Shade onClose={onClose} label="Riwayat revisi tahapan">
      <div className="sdl-sumda__form sdl-r5h38__versi">
        <header>
          <span className="sdl-progar__eyebrow">RIWAYAT REVISI</span>
          <h2 className="sdl-r5h38__clamp">{t.nama}</h2>
          <p>
            {t.jenisLabel} · {tgl(t.tanggal)}. Setiap versi berkas tersimpan utuh dan bisa diunduh.
          </p>
        </header>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <section className="sdl-r5h38__revbagian" aria-labelledby="rv-berkas-h">
          <h3 id="rv-berkas-h">Berkas dan versinya</h3>
          {versi === null && !error ? (
            <p className="sdl-sumda__muted">Memuat…</p>
          ) : lamp.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada lampiran.</p>
          ) : (
            <ul className="sdl-r5h38__revberkas">
              {lamp.map((l) => (
                <li key={l.id}>
                  <div className="sdl-r5h38__revkepala">
                    {l.jenisLabel && <span className="sdl-r5h38__jenislamp">{l.jenisLabel}</span>}
                    <strong className="sdl-r5h38__nama">{l.versiTerbaru.filename}</strong>
                    <span className="sdl-sumda__muted">{l.jumlahVersi} versi</span>
                    {l.ditarik && <span className="sdl-r5h38__ditarik">Dihapus</span>}
                  </div>
                  <ol className="sdl-r5h38__daftarversi">
                    {(versi?.[l.id] ?? []).map((v) => (
                      <BarisVersi
                        key={v.versi}
                        v={v}
                        url={urlBerkas(m.path, p.id, t.id, l.id, v.versi)}
                        onPreview={onPreview}
                      />
                    ))}
                  </ol>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="sdl-r5h38__revbagian" aria-labelledby="rv-ubah-h">
          <h3 id="rv-ubah-h">Catatan perubahan</h3>
          {peristiwa === null && !error ? (
            <p className="sdl-sumda__muted">Memuat…</p>
          ) : (
            peristiwa &&
            (peristiwa.length === 0 ? (
              <p className="sdl-sumda__muted">Belum ada perubahan.</p>
            ) : (
              <DaftarPeristiwa items={peristiwa} labelField={LABEL_FIELD} />
            ))
          )}
        </section>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </div>
    </Shade>
  )
}

function SahkanDialog({
  p,
  onClose,
  onSaved,
  onGagal,
}: {
  p: Dok
  onClose: () => void
  onSaved: () => void
  onGagal: (e: unknown) => void
}) {
  const m = useMenu()
  const [paham, setPaham] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !paham) return
    setBusy(true)
    setError('')
    try {
      await m.api(`${m.path}/${enc(p.id)}/sahkan`, 'POST', { version: p.version })
      showToast(`${m.label} disahkan dan kini terkunci.`)
      onSaved()
    } catch (err) {
      if (['version_conflict', 'perkasatfung_sah', 'not_found'].includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={`Sahkan ${m.label}`} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">PENGESAHAN</span>
          <h2>Sahkan {m.label}</h2>
        </header>
        <dl className="sdl-sumda__detail">
          <div>
            <dt>Hierarki</dt>
            <dd>{p.hierarkiLabel}</dd>
          </div>
          <div>
            <dt>Nomor / Tahun</dt>
            <dd className="sdl-sumda__mono">
              {p.nomor} / {p.tahun}
            </dd>
          </div>
          <div className="sdl-r5h38__penuh">
            <dt>Tentang</dt>
            <dd>{p.tentang}</dd>
          </div>
        </dl>
        <p className="sdl-sumda__notice is-warn" role="note">
          <strong>
            {m.label} yang sudah Sah tidak dapat diubah atau dibuka kembali. Perubahan aturan dilakukan dengan membuat{' '}
            {m.label} baru.
          </strong>{' '}
          Identitas, {p.jumlahTahapan} tahapan, dan seluruh lampirannya ikut terkunci.
        </p>
        <label className="sdl-r5h38__paham">
          <input type="checkbox" checked={paham} onChange={(e) => setPaham(e.target.checked)} /> Saya sudah memeriksa
          isi dan memahami bahwa pengesahan tidak dapat dibatalkan.
        </label>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={busy || !paham}>
            {busy ? 'Mengesahkan…' : 'Sahkan permanen'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
