import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { LampiranPreviewR5F15 } from './LampiranPreviewR5F15'
import { Pager, type PagerState } from './PaginationR5H5'
import { ApiError, Shade, TidakTersedia, UUID_RE, makeApi, tgl } from './SumdaBersama'
import { confirmDialog, showToast } from './UIFeedback'
import './ProgarR5H11.css'
import './SumdaPersonelR5H27.css'
import './SumdaKarierR5H28.css'
import './SumdaR5H36.css'
import './BinfungR5H38.css'

/**
 * R5H38: Subbagbinfung — Perkasatfung (Peraturan Satuan Fungsi, lingkup Densus = Perkadensus).
 * Backend /api/v1/subbagbinfung/perkasatfung (Express, migrasi 080). Menggantikan menu SOP/Regulasi (K1, K2).
 * Alamat: /subbagbinfung/perkasatfung?id=<uuid>, tab Riwayat di segmen ke-3 (D5, pola RouteR5H26).
 * Otorisasi diputus server; `canManage`/`canSahkan` hanya menyembunyikan tombol. Setiap mutasi tahapan/lampiran
 * menaikkan `version` dokumen (D4), jadi detail selalu dimuat ulang sesudah mutasi apa pun.
 */

type Status = 'konsep' | 'proses' | 'sah'
type Dok = {
  id: string; hierarki: string; hierarkiLabel: string; nomor: string; tahun: number | null; tentang: string; rujukan: string
  status: Status; statusLabel: string; disahkanAt: string | null; disahkanByName: string; jumlahTahapan: number; version: number
  createdAt: string; createdByName: string; updatedAt: string; updatedByName: string
}
type Versi = { versi: number; filename: string; tipe?: string; size: number; sha256?: string; catatan: string | null; uploadedAt: string; uploadedByName: string }
type Lampiran = { id: string; jenis: string; jenisLabel: string; ditarik: boolean; ditarikAt: string | null; ditarikAlasan: string | null; jumlahVersi: number; versiTerbaru: Versi }
type Tahap = {
  id: string; jenis: string; jenisLabel: string; nama: string; tanggal: string; catatan: string | null; isian: unknown
  ditarik: boolean; ditarikAt: string | null; ditarikAlasan: string | null; ditarikByName: string; version: number
  createdAt: string; createdByName: string; lampiran: Lampiran[]
}
type Detail = { item: Dok; tahapan: Tahap[] }
type Opsi = { kode: string; label: string }
type Caps = {
  canRead: boolean; canManage: boolean; canSahkan: boolean; maksLampiran: number; maksLampiranTotal: number; maksVersi: number; maksTahapan: number
  maksUkuran: number; tipePerJenis: Record<string, string[]>
  opsi: { hierarki: Opsi[]; jenisTahapan: Opsi[]; status: Opsi[]; jenisLampiran: Opsi[] }
}
type Peristiwa = {
  peristiwa: string; ringkasan: string; detail: Record<string, { lama: unknown; baru: unknown }> | null
  tahapId: string | null; lampiranId: string | null; oleh: string; pada: string
}
type Halaman<T> = { items: T[]; total: number; page: number; size: number }
export type NavPerkasatfung = (o?: { recordID?: string; tab?: string }) => void

const BASE = '/api/v1/subbagbinfung'
/** K18: label dan atribut `accept` per tipe berkas. Server memutus tipe dari ISI berkas; ini hanya bantuan pilih. */
const TIPE: Record<string, { label: string; ext: string[]; mime: string }> = {
  pdf: { label: 'PDF', ext: ['.pdf'], mime: 'application/pdf' },
  jpg: { label: 'JPG', ext: ['.jpg', '.jpeg'], mime: 'image/jpeg' },
  png: { label: 'PNG', ext: ['.png'], mime: 'image/png' },
  docx: { label: 'Word', ext: ['.docx'], mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  xlsx: { label: 'Excel', ext: ['.xlsx'], mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  pptx: { label: 'PowerPoint', ext: ['.pptx'], mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
}
const labelTipe = (tipe: string[]) => tipe.map(t => TIPE[t]?.label ?? t).join(', ')
const acceptTipe = (tipe: string[]) => tipe.flatMap(t => [TIPE[t]?.mime, ...(TIPE[t]?.ext ?? [])]).filter(Boolean).join(',')
const extCocok = (nama: string, tipe: string[]) => tipe.some(t => (TIPE[t]?.ext ?? []).some(e => nama.toLowerCase().endsWith(e)))
const UKURAN = [10, 25, 50, 100] as const

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  not_found: 'Data tidak ditemukan. Mungkin sudah dihapus.',
  perkasatfung_sah: 'Perkasatfung ini sudah Sah dan terkunci. Perubahan aturan dilakukan dengan membuat Perkasatfung baru.',
  nomor_sudah_dipakai: 'Nomor dan tahun tersebut sudah dipakai Perkasatfung lain.',
  nomor_tahun_wajib: 'Isi nomor dan tahun lebih dulu sebelum mengesahkan.',
  tahapan_wajib: 'Tambahkan minimal satu tahapan sebelum mengesahkan.',
  pernah_ada_tahapan: 'Perkasatfung yang pernah punya tahapan tidak dapat dihapus (termasuk tahapan yang sudah ditarik). Biarkan sebagai Konsep atau lanjutkan pengerjaannya.',
  batas_versi: 'Batas versi berkas untuk lampiran ini sudah tercapai.',
  batas_lampiran: 'Batas lampiran untuk tahapan ini sudah tercapai (lampiran aktif, atau total termasuk yang ditarik).',
  batas_tahapan: 'Batas jumlah tahapan untuk satu Perkasatfung sudah tercapai.',
  sudah_ditarik: 'Data ini sudah ditarik sebelumnya.',
  version_conflict: 'Data sudah berubah sejak terakhir dimuat (oleh Anda di bagian lain atau pengguna lain). Data dimuat ulang; periksa lalu ulangi.',
  invalid_file_type: 'Isi berkas tidak sesuai jenisnya atau rusak. Terima: PDF (tidak terkunci kata sandi), JPG, PNG, Word/Excel/PowerPoint tanpa makro (.docx/.xlsx/.pptx).',
  tipe_tidak_sesuai_jenis: 'Format berkas ini tidak diterima untuk jenis lampiran tersebut.',
  jenis_lampiran_wajib: 'Pilih jenis lampiran (Sprin, Undangan, Materi, Absen, Foto dokumentasi, Notulen, atau Rujukan).',
  file_too_large: 'Berkas lebih dari 10 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Modul Perkasatfung tidak tersedia di server saat ini.', BASE)
const enc = encodeURIComponent
const kode = (e: unknown) => (e instanceof ApiError ? e.code : '')

const hariIni = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
function waktu(iso: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(d)
}
const ukuran = (n: number) => (n < 1024 ? '< 1 KB' : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`)
const panjang = (s: string) => [...s].length
const urlBerkas = (id: string, tahapId: string, lampId: string, versi: number | 'terbaru') =>
  `${BASE}/perkasatfung/${enc(id)}/tahapan/${enc(tahapId)}/lampiran/${enc(lampId)}/versi/${versi}/berkas`

export function StatusPerkasatfung({ s, label }: { s: Status; label?: string }) {
  return <span className={`sdl-r5h38__status is-${s}`}>{label || { konsep: 'Konsep', proses: 'Dalam Proses', sah: 'Sah' }[s]}</span>
}

function usePagerServer(total: number, initial = 10) {
  const [page, setPage] = useState(1); const [size, setSize] = useState(initial)
  const pager = useMemo(() => ({ total, size, page, pageCount: Math.max(1, Math.ceil(total / size)), start: (page - 1) * size, setSize: (n: number) => { setSize(n); setPage(1) }, setPage } as PagerState), [total, size, page])
  return { page, size, setPage, pager }
}

export default function BinfungPerkasatfungR5H38({ tab, initialID, onNavigate }: { tab?: string; initialID?: string; onNavigate: NavPerkasatfung }) {
  const [caps, setCaps] = useState<Caps | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => { api<Caps>('/perkasatfung/capabilities').then(setCaps).catch(e => { if (e instanceof TidakTersedia) lost(); else showToast((e as Error).message, 'error') }) }, [lost])
  if (unavailable) return <section className="sdl-sumda"><div className="panel sdl-sumda__notice is-warn" role="alert">
    <strong>Modul Perkasatfung tidak tersedia di server saat ini.</strong><p>Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.</p></div></section>
  if (caps && !caps.canRead) return <section className="sdl-sumda"><div className="panel sdl-sumda__notice" role="note">
    <strong>Akun ini tidak memegang hak baca Perkasatfung.</strong><p>Menu Subbagbinfung lain tetap bisa dibuka dari menu samping.</p></div></section>
  if (!caps) return <p className="sdl-sumda__muted" aria-live="polite">Memuat…</p>
  const id = initialID && UUID_RE.test(initialID) ? initialID : undefined
  if (id) return <DetailPerkasatfung key={id} id={id} caps={caps} tab={tab} onNavigate={onNavigate} onLost={lost} />
  return <DaftarPerkasatfung caps={caps} onNavigate={onNavigate} onLost={lost} />
}

/* ------------------------------------------------------------------------------------- daftar */

function DaftarPerkasatfung({ caps, onNavigate, onLost }: { caps: Caps; onNavigate: NavPerkasatfung; onLost: () => void }) {
  const [qLive, setQLive] = useState(''); const [q, setQ] = useState('')
  const [status, setStatus] = useState(''); const [tahunLive, setTahunLive] = useState('')
  const [data, setData] = useState<Halaman<Dok> | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(false)
  const { page, size, setPage, pager } = usePagerServer(data?.total ?? 0)
  useEffect(() => { const t = setTimeout(() => setQ(qLive.trim()), 300); return () => clearTimeout(t) }, [qLive])
  const tahun = /^\d{4}$/.test(tahunLive) && Number(tahunLive) >= 2000 && Number(tahunLive) <= 2100 ? tahunLive : ''
  useEffect(() => { setPage(1) }, [q, status, tahun, setPage])
  const load = useCallback(async () => {
    const p = new URLSearchParams()
    if (q) p.set('q', q); if (status) p.set('status', status); if (tahun) p.set('tahun', tahun)
    p.set('page', String(page)); p.set('size', String(size))
    try { setData(await api(`/perkasatfung?${p}`)); setError('') } catch (e) { if (e instanceof TidakTersedia) onLost(); else setError((e as Error).message) }
  }, [q, status, tahun, page, size, onLost])
  useEffect(() => { void load() }, [load])
  const tahunSalah = tahunLive !== '' && tahun === ''
  return <section className="sdl-sumda">
    <p className="sdl-sumda__rule">Nomor dan tahun diisi menjelang sah, dari Stum. Perkasatfung yang sudah Sah terkunci permanen.</p>
    <div className="sdl-sumda__toolbar">
      <label className="sdl-sumda__search"><span className="sdl-sumda__sr">Cari Perkasatfung</span>
        <input type="search" value={qLive} maxLength={100} placeholder="Cari tentang atau nomor…" onChange={e => setQLive(e.target.value)} /></label>
      <label><span className="sdl-sumda__sr">Status</span><select value={status} onChange={e => setStatus(e.target.value)}>
        <option value="">Semua status</option>{caps.opsi.status.map(s => <option key={s.kode} value={s.kode}>{s.label}</option>)}</select></label>
      <label className="sdl-r5h38__tahun"><span className="sdl-sumda__sr">Tahun</span>
        <input type="search" inputMode="numeric" value={tahunLive} maxLength={4} placeholder="Tahun" aria-invalid={tahunSalah || undefined}
          title={tahunSalah ? 'Tahun 4 digit, 2000–2100' : undefined} onChange={e => setTahunLive(e.target.value.replace(/\D/g, ''))} /></label>
      <span className="sdl-sumda__grow" />
      {caps.canManage && <button type="button" className="btn primary" onClick={() => setForm(true)}>Buat Perkasatfung</button>}
    </div>
    {error && <p className="sdl-progar__error" role="alert">{error}</p>}
    <div className="panel table-panel">
      <div className="table-scroll"><table className="data-table sdl-sumda__table">
        <thead><tr><th>Nomor</th><th className="is-num">Tahun</th><th>Tentang</th><th>Status</th><th className="is-num">Tahapan</th><th className="is-num">Diubah</th></tr></thead>
        <tbody>{data === null ? <tr><td colSpan={6} className="sdl-sumda__muted">Memuat…</td></tr>
          : data.items.length === 0 ? <tr><td colSpan={6} className="sdl-sumda__empty">
            <strong>{q || status || tahun ? 'Tidak ada Perkasatfung yang cocok.' : 'Belum ada Perkasatfung.'}</strong>{' '}
            {q || status || tahun ? 'Coba filter atau kata kunci lain.' : caps.canManage ? 'Mulai dengan "Buat Perkasatfung".' : ''}</td></tr>
            : data.items.map(p => <tr key={p.id} className="sdl-sumda__click" onClick={() => onNavigate({ recordID: p.id })}>
              <td className="sdl-sumda__mono">{p.nomor || <span className="sdl-sumda__muted">Belum bernomor</span>}</td>
              <td className="is-num sdl-sumda__mono">{p.tahun ?? '—'}</td>
              <td><button type="button" className="sdl-sumda__rowlink" onClick={e => { e.stopPropagation(); onNavigate({ recordID: p.id }) }}>
                <span className="sdl-sumda__who"><strong>{p.tentang}</strong><span>{p.hierarkiLabel}</span></span></button></td>
              <td><StatusPerkasatfung s={p.status} label={p.statusLabel} /></td>
              <td className="is-num sdl-sumda__mono">{p.jumlahTahapan}</td>
              <td className="is-num"><span className="sdl-sumda__mono">{waktu(p.updatedAt)}</span>{p.updatedByName && <small className="sdl-sumda__sub">{p.updatedByName}</small>}</td>
            </tr>)}</tbody>
      </table></div>
      <Pager pager={pager} label="Perkasatfung" sizes={UKURAN} />
    </div>
    {form && <FormDok caps={caps} item={null} onClose={() => setForm(false)} onSaved={d => { setForm(false); onNavigate({ recordID: d.id }) }} />}
  </section>
}

/* ------------------------------------------------------------------------------------- detail */

type Dialog =
  | { k: 'ubah' } | { k: 'sahkan' } | { k: 'tahap'; t: Tahap | null }
  | { k: 'tarikTahap'; t: Tahap } | { k: 'versi'; t: Tahap; l: Lampiran }
type Pratinjau = { url: string; name: string; title: string }

function DetailPerkasatfung({ id, caps, tab, onNavigate, onLost }: { id: string; caps: Caps; tab?: string; onNavigate: NavPerkasatfung; onLost: () => void }) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [ditarik, setDitarik] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [preview, setPreview] = useState<Pratinjau | null>(null)
  const aktif = tab === 'riwayat' ? 'riwayat' : 'tahapan'
  const muat = useCallback(async () => {
    try { setD(await api<Detail>(`/perkasatfung/${enc(id)}${ditarik ? '?ditarik=1' : ''}`)); setError('') }
    catch (e) { if (e instanceof TidakTersedia) onLost(); else setError((e as Error).message) }
  }, [id, ditarik, onLost])
  useEffect(() => { void muat() }, [muat])
  const kembali = <button type="button" className="sdl-r5h36__kembali" onClick={() => onNavigate()}>← Kembali ke daftar Perkasatfung</button>
  if (!d) return <section className="sdl-sumda">{kembali}<p className={error ? 'sdl-progar__error' : 'sdl-sumda__muted'} role={error ? 'alert' : undefined}>{error || 'Memuat…'}</p></section>
  const p = d.item
  const sah = p.status === 'sah'
  const kelola = caps.canManage && !sah
  const syaratNomor = p.nomor !== '' && p.tahun !== null
  const syaratTahap = p.jumlahTahapan > 0
  const ke = (t: 'tahapan' | 'riwayat') => onNavigate({ recordID: p.id, tab: t === 'tahapan' ? undefined : t })
  /** Sesudah setiap mutasi: tutup dialog, muat ulang (version dokumen naik, D4). Konflik version juga memuat ulang. */
  const selesai = () => { setDialog(null); void muat() }
  const gagal = (e: unknown) => {
    showToast((e as Error).message, 'error')
    if (['version_conflict', 'perkasatfung_sah', 'sudah_ditarik', 'not_found'].includes(kode(e))) selesai()
  }
  async function hapus() {
    if (!(await confirmDialog(`Hapus Perkasatfung "${p.tentang}"? Hanya Perkasatfung Konsep yang belum pernah punya tahapan yang dapat dihapus. Tindakan ini tidak dapat dibatalkan.`, { confirmLabel: 'Hapus', danger: true }))) return
    try { await api(`/perkasatfung/${enc(p.id)}?version=${p.version}`, 'DELETE'); showToast('Perkasatfung dihapus.'); onNavigate() } catch (e) { gagal(e) }
  }
  const aktifTahap = d.tahapan.filter(t => !t.ditarik).length
  return <section className="sdl-sumda">
    {kembali}
    <div className="sdl-r5h36__head">
      <div><span className="sdl-progar__eyebrow">{p.hierarkiLabel}{p.nomor ? ` · Nomor ${p.nomor}` : ''}{p.tahun ? ` Tahun ${p.tahun}` : ''}</span><h2>{p.tentang}</h2>
        <p><StatusPerkasatfung s={p.status} label={p.statusLabel} /><span>diperbarui {waktu(p.updatedAt)}{p.updatedByName && ` oleh ${p.updatedByName}`}</span></p></div>
      {(kelola || (caps.canSahkan && !sah)) && <div className="sdl-r5h36__aksi">
        {kelola && p.status === 'konsep' && !(ditarik && d.tahapan.length > 0) && <button type="button" className="btn sdl-progar__danger" onClick={() => void hapus()}>Hapus</button>}
        {kelola && <button type="button" className="btn" onClick={() => setDialog({ k: 'ubah' })}>Ubah identitas</button>}
        {caps.canSahkan && !sah && <button type="button" className="btn primary" disabled={!syaratNomor || !syaratTahap}
          aria-describedby="ps-syarat" onClick={() => setDialog({ k: 'sahkan' })}>Sahkan</button>}
      </div>}
    </div>
    {sah && <div className="sdl-sumda__notice is-warn sdl-r5h38__kunci" role="status">
      <strong>Terkunci.</strong> Disahkan {p.disahkanByName ? `oleh ${p.disahkanByName} ` : ''}pada {waktu(p.disahkanAt)}. Identitas, tahapan, dan lampiran tidak dapat diubah lagi; perubahan aturan dilakukan dengan membuat Perkasatfung baru. Berkas tetap bisa dilihat dan diunduh.</div>}
    <section className="panel sdl-sumda__block" aria-labelledby="ps-id-h">
      <header><h2 id="ps-id-h">Identitas</h2></header>
      <dl className="sdl-sumda__detail">
        <div><dt>Hierarki</dt><dd>{p.hierarkiLabel}</dd></div>
        <div><dt>Status</dt><dd><StatusPerkasatfung s={p.status} label={p.statusLabel} /></dd></div>
        <div><dt>Nomor</dt><dd className="sdl-sumda__mono">{p.nomor || <span className="sdl-sumda__muted">Belum diisi</span>}</dd></div>
        <div><dt>Tahun</dt><dd className="sdl-sumda__mono">{p.tahun ?? <span className="sdl-sumda__muted">Belum diisi</span>}</dd></div>
        <div><dt>Dibuat</dt><dd>{waktu(p.createdAt)}{p.createdByName && ` · ${p.createdByName}`}</dd></div>
        <div><dt>{sah ? 'Disahkan' : 'Tahapan aktif'}</dt><dd>{sah ? `${waktu(p.disahkanAt)}${p.disahkanByName ? ` · ${p.disahkanByName}` : ''}` : <span className="sdl-sumda__mono">{p.jumlahTahapan}</span>}</dd></div>
      </dl>
      <div className="sdl-sumda__catatan"><strong>Tentang</strong><p>{p.tentang}</p></div>
      <div className="sdl-sumda__catatan"><strong>Rujukan</strong>{p.rujukan ? <p className="sdl-r5h38__pre">{p.rujukan}</p> : <p className="sdl-sumda__muted">Belum ada rujukan.</p>}</div>
    </section>
    {caps.canSahkan && !sah && <section className="panel sdl-sumda__block" aria-labelledby="ps-syarat-h">
      <header><h2 id="ps-syarat-h">Syarat pengesahan</h2></header>
      <ul className="sdl-r5h36__syarat" id="ps-syarat">
        <li className={syaratNomor ? 'is-ok' : ''}>Nomor dan tahun terisi{syaratNomor ? '' : ' (ubah lewat "Ubah identitas")'}</li>
        <li className={syaratTahap ? 'is-ok' : ''}>Minimal satu tahapan aktif (sekarang {p.jumlahTahapan})</li>
      </ul>
      {(!syaratNomor || !syaratTahap) && <p className="sdl-sumda__rule">Tombol Sahkan aktif setelah kedua syarat terpenuhi.</p>}
    </section>}
    <nav className="sdl-sumda__tabs" aria-label="Bagian Perkasatfung">
      <button type="button" className={aktif === 'tahapan' ? 'is-on' : ''} aria-pressed={aktif === 'tahapan'} onClick={() => ke('tahapan')}>Tahapan<span>{aktifTahap}</span></button>
      <button type="button" className={aktif === 'riwayat' ? 'is-on' : ''} aria-pressed={aktif === 'riwayat'} onClick={() => ke('riwayat')}>Riwayat</button>
    </nav>
    {aktif === 'tahapan' && <section className="panel sdl-sumda__block" aria-labelledby="ps-th-h">
      <header><h2 id="ps-th-h">Tahapan pekerjaan</h2>
        <span className="sdl-r5h38__alat">
          <label className="sdl-r5h38__sakelar"><input type="checkbox" checked={ditarik} onChange={e => setDitarik(e.target.checked)} /> Tampilkan yang ditarik</label>
          {kelola && <button type="button" className="btn primary" disabled={d.tahapan.length >= caps.maksTahapan} onClick={() => setDialog({ k: 'tahap', t: null })}>Tambah tahapan</button>}
        </span></header>
      {d.tahapan.length === 0 ? <p className="sdl-sumda__muted">{ditarik ? 'Belum ada tahapan, termasuk yang ditarik.' : kelola ? 'Belum ada tahapan. Tambahkan Rapat Pembahasan atau Penyusunan Naskah.' : 'Belum ada tahapan.'}</p>
        : <TabelTahapan tahapan={d.tahapan} p={p} caps={caps} kelola={kelola} onDialog={setDialog} onPreview={setPreview} />}
      <p className="sdl-sumda__rule">Urutan menurut tanggal kegiatan. Lampiran diunggah, diganti, atau ditarik lewat Tambah tahapan / Edit. Tahapan dan lampiran yang ditarik tidak dihapus: tetap tersimpan beserta berkasnya dan tercatat di Riwayat. Lampiran maks. {Math.round(caps.maksUkuran / 1048576)} MB per berkas, {caps.maksLampiran} lampiran aktif (total {caps.maksLampiranTotal} termasuk yang ditarik) per tahapan, {caps.maksVersi} versi per lampiran.</p>
    </section>}
    {aktif === 'riwayat' && <RiwayatDokumen key={p.version} id={p.id} onLost={onLost} />}
    {dialog?.k === 'ubah' && <FormDok caps={caps} item={p} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />}
    {dialog?.k === 'sahkan' && <SahkanDialog p={p} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />}
    {dialog?.k === 'tahap' && <FormTahap caps={caps} p={p} t={dialog.t} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />}
    {dialog?.k === 'tarikTahap' && <TarikDialog judul="Tarik tahapan" nama={`${dialog.t.jenisLabel}: ${dialog.t.nama}`}
      penjelasan={'Tahapan disembunyikan dari linimasa, tetapi tidak dihapus: data dan seluruh lampirannya tetap tersimpan, bisa dilihat lewat "Tampilkan yang ditarik", dan tercatat di Riwayat.'}
      onClose={() => setDialog(null)} onGagal={gagal}
      kirim={alasan => api(`/perkasatfung/${enc(p.id)}/tahapan/${enc(dialog.t.id)}/tarik`, 'POST', { ...(alasan ? { alasan } : {}), version: dialog.t.version })}
      onSaved={() => { showToast('Tahapan ditarik.'); selesai() }} />}
    {dialog?.k === 'versi' && <RiwayatVersi p={p} t={dialog.t} l={dialog.l} onClose={() => setDialog(null)} onPreview={setPreview} />}
    {preview && <LampiranPreviewR5F15 stored={{ url: preview.url, name: preview.name, mime: 'application/pdf' }} maxBytes={caps.maksUkuran}
      title={preview.title} note="Lampiran tahapan Perkasatfung." onClose={() => setPreview(null)} />}
  </section>
}

/** R5H38b: tahapan sebagai tabel; lampiran tampil langsung di barisnya, dan Edit membuka satu form untuk data + berkas. */
function urutLampiran(t: Tahap, caps: Caps) {
  if (t.jenis !== 'rapat') return t.lampiran
  const urutan = new Map(caps.opsi.jenisLampiran.map((o, i) => [o.kode, i]))
  return [...t.lampiran].sort((a, b) => (urutan.get(a.jenis) ?? 99) - (urutan.get(b.jenis) ?? 99))
}

function TabelTahapan({ tahapan, p, caps, kelola, onDialog, onPreview }: {
  tahapan: Tahap[]; p: Dok; caps: Caps; kelola: boolean; onDialog: (d: Dialog) => void; onPreview: (x: Pratinjau) => void
}) {
  return <div className="table-scroll"><table className="data-table sdl-sumda__table sdl-r5h38__tabel">
    <thead><tr><th>Tanggal</th><th>Tahapan</th><th>Lampiran</th>{kelola && <th><span className="sdl-sumda__sr">Aksi</span></th>}</tr></thead>
    <tbody>{tahapan.map(t => {
      const bisa = kelola && !t.ditarik
      // K16: penanda kelengkapan jenis untuk Rapat Pembahasan (tidak wajib).
      const kurang = t.jenis === 'rapat' ? caps.opsi.jenisLampiran.filter(o => !t.lampiran.some(l => !l.ditarik && l.jenis === o.kode)) : []
      const lamp = urutLampiran(t, caps)
      return <tr key={t.id} className={`is-${t.jenis}${t.ditarik ? ' is-ditarik' : ''}`}>
        <td className="sdl-sumda__mono sdl-r5h38__tgl">{tgl(t.tanggal)}</td>
        <td><div className="sdl-r5h38__sel">
          <span className="sdl-r5h38__jenis">{t.jenisLabel}</span>
          <strong className="sdl-r5h38__namatahap">{t.nama}</strong>
          {t.ditarik && <span className="sdl-r5h38__ditarik">Ditarik</span>}
          {t.catatan && <p className="sdl-r5h38__pre sdl-r5h38__catatan">{t.catatan}</p>}
          <small className="sdl-sumda__sub">Dicatat {waktu(t.createdAt)}{t.createdByName && ` oleh ${t.createdByName}`}</small>
          {t.ditarik && <p className="sdl-r5h38__alasan">Ditarik {waktu(t.ditarikAt)}{t.ditarikByName && ` oleh ${t.ditarikByName}`}{t.ditarikAlasan ? ` — ${t.ditarikAlasan}` : ' (tanpa alasan)'}</p>}
        </div></td>
        <td><div className="sdl-r5h38__sel">
          {lamp.length === 0 ? <span className="sdl-sumda__muted">Belum ada lampiran</span>
            : <ul className="sdl-r5h38__berkaslist" aria-label={`Lampiran ${t.nama}`}>{lamp.map(l => {
              const v = l.versiTerbaru
              const url = urlBerkas(p.id, t.id, l.id, v.versi)
              return <li key={l.id} className={l.ditarik ? 'is-ditarik' : ''}>
                {l.jenisLabel && <span className="sdl-r5h38__jenislamp">{l.jenisLabel}</span>}
                {bisaPratinjau(v) ? <button type="button" className="sdl-sumda__link" onClick={() => onPreview({ url, name: v.filename, title: `${v.filename} (v${v.versi})` })}>{v.filename}</button>
                  : <a className="sdl-sumda__link" href={url} download>{v.filename}</a>}
                {' '}<button type="button" className="sdl-r5h38__vbtn" title="Riwayat versi" aria-label={`Riwayat versi ${v.filename}, versi ${v.versi} dari ${l.jumlahVersi}`}
                  onClick={() => onDialog({ k: 'versi', t, l })}>v{v.versi}</button>
                <span className="sdl-sumda__muted"> · {TIPE[v.tipe ?? 'pdf']?.label ?? v.tipe} · {ukuran(v.size)}</span>
                {l.ditarik && <span className="sdl-r5h38__alasan"> · Ditarik {waktu(l.ditarikAt)}{l.ditarikAlasan ? ` — ${l.ditarikAlasan}` : ''}</span>}
              </li>
            })}</ul>}
          {t.jenis === 'rapat' && !t.ditarik && <small className="sdl-r5h38__kelengkapan">
            {kurang.length === 0 ? 'Semua jenis lampiran rapat sudah ada.' : `Belum ada: ${kurang.map(o => o.label).join(', ')}.`}</small>}
        </div></td>
        {kelola && <td className="sdl-r5h38__aksisel">{bisa && <span className="sdl-r5h38__aksi">
          <button type="button" className="btn" aria-label={`Edit tahapan ${t.nama}`} onClick={() => onDialog({ k: 'tahap', t })}>Edit</button>
          <button type="button" className="btn sdl-progar__danger" aria-label={`Tarik tahapan ${t.nama}`} onClick={() => onDialog({ k: 'tarikTahap', t })}>Tarik</button>
        </span>}</td>}
      </tr>
    })}</tbody>
  </table></div>
}

/* ------------------------------------------------------------------------------------ riwayat */

const LABEL_FIELD: Record<string, string> = { tentang: 'Tentang', nomor: 'Nomor', tahun: 'Tahun', rujukan: 'Rujukan', nama: 'Nama kegiatan', tanggal: 'Tanggal', catatan: 'Catatan', alasan: 'Alasan' }
function nilai(k: string, v: unknown) {
  if (v === null || v === undefined || v === '') return <em className="sdl-sumda__muted">kosong</em>
  if (k === 'tanggal' && typeof v === 'string') return tgl(v)
  return String(v)
}

function RiwayatDokumen({ id, onLost }: { id: string; onLost: () => void }) {
  const [data, setData] = useState<Halaman<Peristiwa> | null>(null)
  const [error, setError] = useState('')
  const { page, size, pager } = usePagerServer(data?.total ?? 0, 25)
  useEffect(() => {
    api<Halaman<Peristiwa>>(`/perkasatfung/${enc(id)}/riwayat?page=${page}&size=${size}`).then(r => { setData(r); setError('') })
      .catch(e => { if (e instanceof TidakTersedia) onLost(); else setError((e as Error).message) })
  }, [id, page, size, onLost])
  return <section className="panel sdl-sumda__block" aria-labelledby="ps-rw-h">
    <header><h2 id="ps-rw-h">Riwayat dokumen</h2><span className="sdl-sumda__muted">Terbaru di atas</span></header>
    {error && <p className="sdl-progar__error" role="alert">{error}</p>}
    {data === null ? <p className="sdl-sumda__muted">Memuat…</p> : data.items.length === 0 ? <p className="sdl-sumda__muted">Belum ada peristiwa.</p>
      : <ol className="sdl-r5h38__riwayat">{data.items.map((h, i) => {
        const det = Object.entries(h.detail ?? {})
        return <li key={`${h.pada}-${i}`}>
          <span className="sdl-sumda__mono">{waktu(h.pada)}</span>
          <div><strong>{h.ringkasan}</strong>
            {det.length > 0 && <dl>{det.map(([k, x]) => <div key={k}><dt>{LABEL_FIELD[k] ?? k}</dt>
              <dd>{k === 'alasan' ? nilai(k, x.baru) : <><span className="sdl-r5h38__lama">{nilai(k, x.lama)}</span><span aria-label="menjadi"> → </span><span>{nilai(k, x.baru)}</span></>}</dd></div>)}</dl>}
          </div>
          <span className="sdl-sumda__muted">{h.oleh || '—'}</span>
        </li>
      })}</ol>}
    {data && <Pager pager={pager} label="peristiwa" sizes={UKURAN} />}
  </section>
}

/* ----------------------------------------------------------------------------------- formulir */

function Field({ label, wajib, wide, children, hint }: { label: string; wajib?: boolean; wide?: boolean; children: ReactNode; hint?: ReactNode }) {
  return <label className={wide ? 'sdl-sumda__wide' : undefined}><span>{label}{wajib && <b aria-hidden="true"> *</b>}</span>{children}{hint && <small>{hint}</small>}</label>
}
function Kaki({ busy, onClose, label }: { busy: boolean; onClose: () => void; label: string }) {
  return <footer><button type="button" className="btn" disabled={busy} onClick={onClose}>Batal</button>
    <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Menyimpan…' : label}</button></footer>
}

function FormDok({ caps, item, onClose, onSaved, onGagal }: { caps: Caps; item: Dok | null; onClose: () => void; onSaved: (d: Dok) => void; onGagal?: (e: unknown) => void }) {
  const awal = { tentang: item?.tentang ?? '', nomor: item?.nomor ?? '', tahun: item?.tahun ? String(item.tahun) : '', rujukan: item?.rujukan ?? '' }
  const [v, setV] = useState(awal)
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV(s => ({ ...s, [k]: e.target.value }))
  const hierarki = caps.opsi.hierarki.find(h => h.kode === 'perkadensus')?.label ?? 'Perkadensus'
  // R5H38b: tahapan pertama + lampirannya, opsional, hanya saat Buat. Dikirim sesudah dokumen tersimpan.
  const [th, setTh] = useState({ jenis: '', nama: '', tanggal: hariIni() })
  const [baru, setBaru] = useState<BerkasBaru[]>([])
  const rapat = th.jenis === 'rapat'
  const isiTahap = !item && (th.jenis !== '' || th.nama.trim() !== '' || baru.length > 0)
  const sisa = Math.max(0, caps.maksLampiran - baru.length)
  function tambah(files: File[]) {
    const ambil = files.slice(0, sisa)
    setBaru(s => [...s, ...keBerkasBaru(ambil, rapat, caps)])
    setError(files.length > ambil.length ? `Hanya ${sisa} berkas lagi yang dapat ditambahkan; sisanya diabaikan.` : '')
  }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return
    const tentang = v.tentang.trim(); const nomor = v.nomor.trim(); const tahunT = v.tahun.trim()
    if (panjang(tentang) < 3 || panjang(tentang) > 300) return setError('Tentang wajib diisi, 3–300 karakter.')
    if (panjang(nomor) > 100) return setError('Nomor paling banyak 100 karakter.')
    if (tahunT && (!/^\d{4}$/.test(tahunT) || Number(tahunT) < 2000 || Number(tahunT) > 2100)) return setError('Tahun harus 4 digit antara 2000 dan 2100.')
    if (panjang(v.rujukan) > 4000) return setError('Rujukan paling banyak 4000 karakter.')
    const tahun = tahunT ? Number(tahunT) : null
    const rujukan = v.rujukan.trim() ? v.rujukan.replace(/\s+$/, '') : ''
    const namaTahap = th.nama.trim()
    if (isiTahap) {
      if (!th.jenis) return setError('Tahapan pertama: pilih jenis tahapan (atau kosongkan bagian ini).')
      if (panjang(namaTahap) < 3 || panjang(namaTahap) > 200) return setError('Tahapan pertama: nama kegiatan wajib diisi, 3–200 karakter.')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(th.tanggal)) return setError('Tahapan pertama: tanggal wajib diisi.')
      const salah = cekBerkasBaru(baru, rapat, caps)
      if (salah) return setError(salah)
    }
    setBusy(true); setError('')
    try {
      if (item) {
        // PATCH parsial: hanya kunci yang berubah; '' / null mengosongkan nomor, tahun, rujukan.
        const ubah: Record<string, unknown> = {}
        if (tentang !== item.tentang) ubah.tentang = tentang
        if (nomor !== item.nomor) ubah.nomor = nomor
        if (tahun !== item.tahun) ubah.tahun = tahun
        if (rujukan !== item.rujukan) ubah.rujukan = rujukan
        if (Object.keys(ubah).length === 0) { onClose(); return }
        const r = await api<{ item: Dok }>(`/perkasatfung/${enc(item.id)}`, 'PATCH', { ...ubah, version: item.version })
        showToast('Identitas Perkasatfung disimpan.'); onSaved(r.item)
      } else {
        const isi: Record<string, unknown> = { tentang }
        if (nomor) isi.nomor = nomor
        if (tahun !== null) isi.tahun = tahun
        if (rujukan) isi.rujukan = rujukan
        const r = await api<{ item: Dok }>('/perkasatfung', 'POST', isi)
        if (!isiTahap) { showToast('Perkasatfung dibuat (Konsep).'); onSaved(r.item); return }
        // Dokumen sudah tersimpan: kegagalan berikutnya dilaporkan, lalu tetap pindah ke dokumen baru.
        const gagal: string[] = []
        try {
          const t = await api<{ item: { id: string } }>(`/perkasatfung/${enc(r.item.id)}/tahapan`, 'POST', { jenis: th.jenis, nama: namaTahap, tanggal: th.tanggal })
          await unggahBerkasBaru(`/perkasatfung/${enc(r.item.id)}/tahapan/${enc(t.item.id)}/lampiran`, baru, rapat, gagal)
        } catch (err) { gagal.push(`Tahapan pertama: ${(err as Error).message.replace(/\.$/, '')}`) }
        if (gagal.length) showToast(`Perkasatfung dibuat, tetapi ${gagal.length} bagian gagal — ${gagal.join('; ')}. Lengkapi lewat Tambah tahapan / Edit.`, 'error')
        else showToast(baru.length ? 'Perkasatfung dibuat beserta tahapan pertama dan lampirannya.' : 'Perkasatfung dibuat beserta tahapan pertama.')
        onSaved(r.item)
      }
    } catch (err) {
      if (onGagal && ['version_conflict', 'perkasatfung_sah', 'not_found'].includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally { setBusy(false) }
  }
  return <Shade onClose={onClose} label={item ? 'Ubah identitas Perkasatfung' : 'Buat Perkasatfung'} busy={busy}>
    <form className="sdl-sumda__form" onSubmit={e => void submit(e)}>
      <header><span className="sdl-progar__eyebrow">PERKASATFUNG</span><h2>{item ? 'Ubah identitas' : 'Buat Perkasatfung'}</h2>
        <p>{item ? 'Perubahan tercatat di Riwayat dengan nilai lama dan baru.' : 'Dokumen dibuat berstatus Konsep. Tahapan pertama dan lampirannya boleh langsung diisi di bawah, atau ditambahkan nanti.'}</p></header>
      <div className="sdl-progar__fields sdl-sumda__grid">
        <Field label="Hierarki" hint="Otomatis untuk lingkup Densus; tidak dapat diubah."><input value={hierarki} readOnly aria-readonly="true" className="sdl-r5h38__terkunci" tabIndex={-1} /></Field>
        <Field label="Tahun" hint="4 digit, opsional."><input inputMode="numeric" value={v.tahun} maxLength={4} placeholder="mis. 2027" onChange={e => setV(s => ({ ...s, tahun: e.target.value.replace(/\D/g, '') }))} /></Field>
        <Field label="Nomor" wide hint="Diisi menjelang sah, dari Stum. Teks bebas, opsional."><input value={v.nomor} maxLength={100} onChange={set('nomor')} /></Field>
        <Field label="Tentang" wajib wide hint={`${panjang(v.tentang.trim())}/300`}><textarea rows={2} maxLength={300} value={v.tentang} autoFocus onChange={set('tentang')} /></Field>
        <Field label="Rujukan" wide hint={<>Dasar hukum (Perpol, Perkap, UU, UUD, catatan hukum lain), satu rujukan per baris. {panjang(v.rujukan)}/4000</>}>
          <textarea rows={5} maxLength={4000} value={v.rujukan} placeholder={'UU No. 2 Tahun 2002 tentang …\nPerpol No. … Tahun …'} onChange={set('rujukan')} /></Field>
        {!item && <fieldset className="sdl-r5h38__lampform sdl-r5h38__tahappertama">
          <legend>Tahapan pertama dan lampiran (opsional)</legend>
          <div className="sdl-r5h38__pilihjenis">
            {caps.opsi.jenisTahapan.map(j => <label key={j.kode} className={th.jenis === j.kode ? 'is-on' : ''}>
              <input type="radio" name="jenis-tahap-pertama" value={j.kode} checked={th.jenis === j.kode} onChange={e => setTh(s => ({ ...s, jenis: e.target.value }))} />
              <span><strong>{j.label}</strong><small>{j.kode === 'rapat' ? 'Rapat atau pertemuan pembahasan.' : j.kode === 'naskah' ? 'Proses penyusunan dokumen/naskah.' : ''}</small></span></label>)}
          </div>
          <Field label="Nama kegiatan" wide><input value={th.nama} maxLength={200} placeholder="mis. Rapat pembahasan ke-1" onChange={e => setTh(s => ({ ...s, nama: e.target.value }))} /></Field>
          <Field label="Tanggal"><input type="date" min="2000-01-01" max="2100-12-31" value={th.tanggal} onChange={e => setTh(s => ({ ...s, tanggal: e.target.value }))} /></Field>
          {baru.length > 0 && <ul className="sdl-r5h38__berkasform">{baru.map(b => <BarisBerkasBaru key={b.kunci} b={b} rapat={rapat} caps={caps} setBaru={setBaru} />)}</ul>}
          <div className="sdl-r5h38__tambahberkas">
            {sisa > 0 ? <PilihBerkas label="+ Tambah berkas" sr="Tambah berkas lampiran tahapan pertama" multiple accept={acceptTipe(tipeSemuaBaru(caps, rapat))}
              disabled={!th.jenis} title={th.jenis ? undefined : 'Pilih jenis tahapan lebih dulu'} onPick={tambah} />
              : <span className="sdl-sumda__muted">Batas {caps.maksLampiran} lampiran per tahapan tercapai.</span>}
            {th.jenis ? <PetunjukBerkas caps={caps} rapat={rapat} /> : <small className="sdl-sumda__muted">Pilih jenis tahapan lebih dulu untuk menambah berkas.</small>}
          </div>
        </fieldset>}
      </div>
      {error && <p className="sdl-progar__error" role="alert">{error}</p>}
      <Kaki busy={busy} onClose={onClose} label={item ? 'Simpan perubahan' : 'Buat Perkasatfung'} />
    </form>
  </Shade>
}

type BerkasBaru = { kunci: number; file: File; jenis: string }
type GantiBerkas = { file: File; catatan: string }
let kunciBerkas = 0
/** Tebakan jenis dari nama berkas (mis. "Sprin rapat.pdf" → Sprin); tetap bisa diubah sebelum disimpan. */
function tebakJenis(nama: string, opsi: Opsi[]) {
  const n = nama.toLowerCase()
  const k = opsi.find(o => n.includes(o.kode))?.kode
  return k ?? (/\.(jpe?g|png)$/.test(n) ? 'foto' : '')
}

/** Tombol pilih berkas: input file asli tetap ada (tersembunyi visual, bisa difokus keyboard) di dalam label bergaya tombol. */
function PilihBerkas({ label, sr, accept, multiple, disabled, title, onPick }: {
  label: string; sr: string; accept: string; multiple?: boolean; disabled?: boolean; title?: string; onPick: (f: File[]) => void
}) {
  return <label className={`btn sdl-r5h38__pilih${disabled ? ' is-off' : ''}`} title={title}>{label}
    <input type="file" className="sdl-sumda__sr" accept={accept} multiple={multiple} disabled={disabled} aria-label={sr}
      onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onPick(f) }} /></label>
}

const tipeBerkasBaru = (caps: Caps, rapat: boolean, jenis: string) => caps.tipePerJenis[rapat ? jenis : 'umum'] ?? []
/** Pilihan `accept` untuk tombol tambah: Rapat = gabungan semua jenis (jenis dipilih per berkas sesudahnya). */
const tipeSemuaBaru = (caps: Caps, rapat: boolean) =>
  rapat ? [...new Set(caps.opsi.jenisLampiran.flatMap(o => caps.tipePerJenis[o.kode] ?? []))] : tipeBerkasBaru(caps, false, '')
const keBerkasBaru = (files: File[], rapat: boolean, caps: Caps): BerkasBaru[] =>
  files.map(file => ({ kunci: ++kunciBerkas, file, jenis: rapat ? tebakJenis(file.name, caps.opsi.jenisLampiran) : '' }))
/** Validasi klien berkas baru; '' = lolos. Server tetap memutus tipe dari isi berkas. */
function cekBerkasBaru(baru: BerkasBaru[], rapat: boolean, caps: Caps) {
  const mb = Math.round(caps.maksUkuran / 1048576)
  for (const b of baru) {
    if (rapat && !b.jenis) return `Pilih jenis lampiran untuk "${b.file.name}".`
    const tipe = tipeBerkasBaru(caps, rapat, b.jenis)
    if (!extCocok(b.file.name, tipe)) return `"${b.file.name}": format untuk lampiran ini ${labelTipe(tipe)}.`
    if (b.file.size > caps.maksUkuran) return `"${b.file.name}" lebih dari ${mb} MB.`
  }
  return ''
}
/** Server membaca nama multipart sebagai Latin-1: karakter non-ASCII diganti '_' (pola Sumda). */
const namaAman = (f: File) => f.name.replace(/[^\x20-\x7e]/g, '_')
/** Unggah berkas baru satu per satu ke `base` (…/lampiran); kegagalan dikumpulkan ke `gagal`, tidak menghentikan sisanya. */
async function unggahBerkasBaru(base: string, baru: BerkasBaru[], rapat: boolean, gagal: string[]) {
  for (const b of baru) {
    const fd = new FormData()
    if (rapat) fd.append('jenis', b.jenis)
    fd.append('file', b.file, namaAman(b.file))
    try { await api(base, 'POST', fd) } catch (err) { gagal.push(`Unggah ${b.file.name}: ${(err as Error).message.replace(/\.$/, '')}`) }
  }
}
function BarisBerkasBaru({ b, rapat, caps, setBaru }: { b: BerkasBaru; rapat: boolean; caps: Caps; setBaru: (f: (s: BerkasBaru[]) => BerkasBaru[]) => void }) {
  return <li className="is-ubah">
    <div className="sdl-r5h38__berkas">
      <span><span className="sdl-r5h38__jenislamp">Baru</span><strong className="sdl-r5h38__nama">{b.file.name}</strong><span className="sdl-sumda__muted"> · {ukuran(b.file.size)}</span></span>
      {rapat && <select value={b.jenis} aria-label={`Jenis lampiran ${b.file.name}`} aria-invalid={!b.jenis || undefined}
        onChange={e => { const j = e.target.value; setBaru(s => s.map(x => x.kunci === b.kunci ? { ...x, jenis: j } : x)) }}>
        <option value="">Pilih jenis…</option>
        {caps.opsi.jenisLampiran.map(o => <option key={o.kode} value={o.kode}>{o.label}</option>)}</select>}
    </div>
    <span className="sdl-r5h38__aksi"><button type="button" className="btn" aria-label={`Batalkan ${b.file.name}`} onClick={() => setBaru(s => s.filter(x => x.kunci !== b.kunci))}>Batal</button></span>
  </li>
}
function PetunjukBerkas({ caps, rapat }: { caps: Caps; rapat: boolean }) {
  return <small className="sdl-sumda__muted">Maks. {Math.round(caps.maksUkuran / 1048576)} MB per berkas · {rapat ? 'Sprin/Undangan/Absen/Foto/Notulen: PDF, JPG, PNG; Materi/Rujukan: juga Word, Excel, PowerPoint' : `Format: ${labelTipe(tipeBerkasBaru(caps, false, ''))}`}. Boleh pilih beberapa berkas sekaligus.</small>
}

/**
 * R5H38b: satu form untuk data tahapan DAN lampirannya. Perubahan berkas ditampung dulu, lalu dikirim berurutan sesudah
 * tahapan tersimpan memakai endpoint yang sama (tarik → versi baru → lampiran baru, agar slot dari tarikan terpakai).
 * Tidak atomik: kegagalan per berkas dikumpulkan dan dilaporkan; yang sudah tersimpan tetap tersimpan.
 */
function FormTahap({ caps, p, t, onClose, onSaved, onGagal }: { caps: Caps; p: Dok; t: Tahap | null; onClose: () => void; onSaved: () => void; onGagal: (e: unknown) => void }) {
  const [v, setV] = useState({ jenis: t?.jenis ?? '', nama: t?.nama ?? '', tanggal: t?.tanggal ?? hariIni(), catatan: t?.catatan ?? '' })
  const [baru, setBaru] = useState<BerkasBaru[]>([])
  const [ganti, setGanti] = useState<Record<string, GantiBerkas>>({})
  const [tarik, setTarik] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV(s => ({ ...s, [k]: e.target.value }))
  const rapat = (t?.jenis ?? v.jenis) === 'rapat'
  const mb = Math.round(caps.maksUkuran / 1048576)
  const ada = t ? urutLampiran(t, caps).filter(l => !l.ditarik) : []
  const nTarik = Object.keys(tarik).length
  const sisa = Math.max(0, Math.min(caps.maksLampiran - (ada.length - nTarik + baru.length), caps.maksLampiranTotal - (t?.lampiran.length ?? 0) - baru.length))
  const tanpaKey = <T,>(o: Record<string, T>, k: string) => { const n = { ...o }; delete n[k]; return n }
  const adaJenis = (k: string) => ada.filter(l => l.jenis === k && !Object.hasOwn(tarik, l.id)).length + baru.filter(b => b.jenis === k).length

  function tambah(files: File[]) {
    const ambil = files.slice(0, sisa)
    setBaru(s => [...s, ...keBerkasBaru(ambil, rapat, caps)])
    setError(files.length > ambil.length ? `Hanya ${sisa} berkas lagi yang dapat ditambahkan ke tahapan ini; sisanya diabaikan.` : '')
  }

  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return
    const nama = v.nama.trim(); const catatan = v.catatan.replace(/\s+$/, '')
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
        if (!extCocok(g.file.name, tipe)) return setError(`"${g.file.name}": format pengganti ${l.versiTerbaru.filename} harus ${labelTipe(tipe)}.`)
        if (g.file.size > caps.maksUkuran) return setError(`"${g.file.name}" lebih dari ${mb} MB.`)
        if (panjang(g.catatan.trim()) > 500) return setError('Catatan revisi paling banyak 500 karakter.')
      }
      if (Object.hasOwn(tarik, l.id) && panjang(tarik[l.id].trim()) > 500) return setError('Alasan tarik paling banyak 500 karakter.')
    }
    const adaBerkas = baru.length + nTarik + Object.keys(ganti).length > 0
    setBusy(true); setError('')
    let tahapId = t?.id ?? ''
    try {
      if (t) {
        const ubah: Record<string, unknown> = {}
        if (nama !== t.nama) ubah.nama = nama
        if (v.tanggal !== t.tanggal) ubah.tanggal = v.tanggal
        if (catatan !== (t.catatan ?? '')) ubah.catatan = catatan
        if (Object.keys(ubah).length === 0 && !adaBerkas) { onClose(); return }
        if (Object.keys(ubah).length > 0) await api(`/perkasatfung/${enc(p.id)}/tahapan/${enc(t.id)}`, 'PATCH', { ...ubah, version: t.version })
      } else {
        const r = await api<{ item: { id: string } }>(`/perkasatfung/${enc(p.id)}/tahapan`, 'POST', { jenis: v.jenis, nama, tanggal: v.tanggal, ...(catatan ? { catatan } : {}) })
        tahapId = r.item.id
      }
    } catch (err) {
      setBusy(false)
      if (['version_conflict', 'perkasatfung_sah', 'sudah_ditarik', 'not_found'].includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
      return
    }
    const base = `/perkasatfung/${enc(p.id)}/tahapan/${enc(tahapId)}/lampiran`
    const gagal: string[] = []
    const coba = async (label: string, f: () => Promise<unknown>) => { try { await f() } catch (err) { gagal.push(`${label}: ${(err as Error).message.replace(/\.$/, '')}`) } }
    for (const l of ada) if (Object.hasOwn(tarik, l.id)) {
      const a = tarik[l.id].trim()
      await coba(`Tarik ${l.versiTerbaru.filename}`, () => api(`${base}/${enc(l.id)}/tarik`, 'POST', a ? { alasan: a } : {}))
    }
    for (const l of ada) if (ganti[l.id]) {
      const g = ganti[l.id]; const fd = new FormData()
      if (g.catatan.trim()) fd.append('catatan', g.catatan.trim())
      fd.append('file', g.file, namaAman(g.file))
      await coba(`Ganti ${l.versiTerbaru.filename}`, () => api(`${base}/${enc(l.id)}/versi`, 'POST', fd))
    }
    await unggahBerkasBaru(base, baru, rapat, gagal)
    setBusy(false)
    if (gagal.length) showToast(`Tahapan tersimpan, tetapi ${gagal.length} perubahan berkas gagal — ${gagal.join('; ')}. Ulangi lewat Edit.`, 'error')
    else showToast(t ? 'Tahapan diperbarui.' : adaBerkas ? 'Tahapan dan lampirannya ditambahkan.' : 'Tahapan ditambahkan.')
    onSaved()
  }

  return <Shade onClose={onClose} label={t ? 'Edit tahapan' : 'Tambah tahapan'} busy={busy}>
    <form className="sdl-sumda__form" onSubmit={e => void submit(e)}>
      <header><span className="sdl-progar__eyebrow">TAHAPAN</span><h2>{t ? 'Edit tahapan' : 'Tambah tahapan'}</h2>
        <p className="sdl-r5h38__clamp">{p.tentang}</p></header>
      <div className="sdl-progar__fields sdl-sumda__grid">
        {t ? <Field label="Jenis tahapan" wide hint="Jenis tidak dapat diubah. Bila keliru, tarik tahapan ini lalu tambah yang baru."><input value={t.jenisLabel} readOnly aria-readonly="true" className="sdl-r5h38__terkunci" tabIndex={-1} /></Field>
          : <fieldset className="sdl-r5h38__pilihjenis sdl-sumda__wide"><legend>Jenis tahapan<b aria-hidden="true"> *</b></legend>
            {caps.opsi.jenisTahapan.map(j => <label key={j.kode} className={v.jenis === j.kode ? 'is-on' : ''}>
              <input type="radio" name="jenis" value={j.kode} checked={v.jenis === j.kode} onChange={set('jenis')} />
              <span><strong>{j.label}</strong><small>{j.kode === 'rapat' ? 'Rapat atau pertemuan pembahasan.' : j.kode === 'naskah' ? 'Proses penyusunan dokumen/naskah.' : ''}</small></span></label>)}
          </fieldset>}
        <Field label="Nama kegiatan" wajib wide><input value={v.nama} maxLength={200} autoFocus={Boolean(t)} onChange={set('nama')} /></Field>
        <Field label="Tanggal" wajib><input type="date" min="2000-01-01" max="2100-12-31" value={v.tanggal} onChange={set('tanggal')} /></Field>
        <Field label="Catatan" wide hint={`${panjang(v.catatan)}/4000`}><textarea rows={3} maxLength={4000} value={v.catatan} onChange={set('catatan')} /></Field>
        <fieldset className="sdl-r5h38__lampform">
          <legend>Lampiran</legend>
          {rapat && <ul className="sdl-r5h38__periksa" aria-label="Kelengkapan lampiran rapat">{caps.opsi.jenisLampiran.map(o => {
            const n = adaJenis(o.kode)
            return <li key={o.kode} className={n > 0 ? 'is-ada' : ''}><span aria-hidden="true">{n > 0 ? '✓' : '○'}</span> {o.label}{n > 1 ? ` (${n})` : ''}
              <span className="sdl-sumda__sr">{n > 0 ? `, ${n} berkas` : ', belum ada'}</span></li>
          })}</ul>}
          {ada.length + baru.length === 0 ? <p className="sdl-sumda__muted">Belum ada berkas. {!t && !v.jenis ? 'Pilih jenis tahapan, lalu tambahkan berkas.' : ''}</p>
            : <ul className="sdl-r5h38__berkasform">
              {ada.map(l => {
                const lv = l.versiTerbaru; const g = ganti[l.id]; const tr = Object.hasOwn(tarik, l.id)
                const penuh = l.jumlahVersi >= caps.maksVersi
                return <li key={l.id} className={tr ? 'is-tarik' : g ? 'is-ubah' : ''}>
                  <div className="sdl-r5h38__berkas">
                    <span>{l.jenisLabel && <span className="sdl-r5h38__jenislamp">{l.jenisLabel}</span>}<strong className="sdl-r5h38__nama">{lv.filename}</strong>
                      <span className="sdl-sumda__muted"> · v{lv.versi} · {ukuran(lv.size)}</span></span>
                    {g && <>
                      <span>Diganti dengan <strong className="sdl-r5h38__nama">{g.file.name}</strong> ({ukuran(g.file.size)}), disimpan sebagai v{lv.versi + 1}. Versi lama tetap tersimpan.</span>
                      <input value={g.catatan} maxLength={500} placeholder="Catatan revisi (opsional)" aria-label={`Catatan revisi ${lv.filename}`}
                        onChange={e => setGanti(s => ({ ...s, [l.id]: { ...g, catatan: e.target.value } }))} /></>}
                    {tr && <>
                      <span className="sdl-r5h38__alasan">Ditarik saat disimpan. Berkas tetap tersimpan dan bisa dilihat lewat "Tampilkan yang ditarik".</span>
                      <input value={tarik[l.id]} maxLength={500} placeholder="Alasan tarik (opsional)" aria-label={`Alasan tarik ${lv.filename}`}
                        onChange={e => setTarik(s => ({ ...s, [l.id]: e.target.value }))} /></>}
                  </div>
                  <span className="sdl-r5h38__aksi">
                    {!g && !tr && <PilihBerkas label="Ganti…" sr={`Ganti berkas ${lv.filename}`} accept={acceptTipe(caps.tipePerJenis[l.jenis] ?? [])} disabled={penuh}
                      title={penuh ? `Batas ${caps.maksVersi} versi tercapai` : undefined} onPick={f => setGanti(s => ({ ...s, [l.id]: { file: f[0], catatan: '' } }))} />}
                    {!g && !tr && <button type="button" className="btn sdl-progar__danger" aria-label={`Tarik ${lv.filename}`} onClick={() => setTarik(s => ({ ...s, [l.id]: '' }))}>Tarik</button>}
                    {g && <button type="button" className="btn" onClick={() => setGanti(s => tanpaKey(s, l.id))}>Batal ganti</button>}
                    {tr && <button type="button" className="btn" onClick={() => setTarik(s => tanpaKey(s, l.id))}>Batal tarik</button>}
                  </span>
                </li>
              })}
              {baru.map(b => <BarisBerkasBaru key={b.kunci} b={b} rapat={rapat} caps={caps} setBaru={setBaru} />)}
            </ul>}
          <div className="sdl-r5h38__tambahberkas">
            {sisa > 0 ? <PilihBerkas label="+ Tambah berkas" sr="Tambah berkas lampiran" multiple accept={acceptTipe(tipeSemuaBaru(caps, rapat))} disabled={!t && !v.jenis} onPick={tambah} />
              : <span className="sdl-sumda__muted">Batas {caps.maksLampiran} lampiran aktif (total {caps.maksLampiranTotal}) tercapai. Ganti berkas yang ada, atau tarik yang tidak dipakai.</span>}
            <PetunjukBerkas caps={caps} rapat={rapat} />
          </div>
        </fieldset>
      </div>
      {error && <p className="sdl-progar__error" role="alert">{error}</p>}
      <Kaki busy={busy} onClose={onClose} label={t ? 'Simpan perubahan' : 'Tambah tahapan'} />
    </form>
  </Shade>
}

function TarikDialog({ judul, nama, penjelasan, kirim, onClose, onSaved, onGagal }: {
  judul: string; nama: string; penjelasan: string; kirim: (alasan: string) => Promise<unknown>; onClose: () => void; onSaved: () => void; onGagal: (e: unknown) => void
}) {
  const [alasan, setAlasan] = useState('')
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return
    const a = alasan.trim()
    if (panjang(a) > 500) return setError('Alasan paling banyak 500 karakter.')
    setBusy(true); setError('')
    try { await kirim(a); onSaved() } catch (err) {
      if (['version_conflict', 'perkasatfung_sah', 'sudah_ditarik', 'not_found'].includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally { setBusy(false) }
  }
  return <Shade onClose={onClose} label={judul} busy={busy}>
    <form className="sdl-sumda__form" onSubmit={e => void submit(e)}>
      <header><h2>{judul}</h2><p className="sdl-r5h38__clamp"><strong>{nama}</strong></p></header>
      <p className="sdl-sumda__notice">{penjelasan}</p>
      <div className="sdl-progar__fields"><Field label="Alasan (opsional)" hint={`${panjang(alasan)}/500`}>
        <textarea rows={3} maxLength={500} value={alasan} autoFocus onChange={e => setAlasan(e.target.value)} /></Field></div>
      {error && <p className="sdl-progar__error" role="alert">{error}</p>}
      <footer><button type="button" className="btn" disabled={busy} onClick={onClose}>Batal</button>
        <button type="submit" className="btn primary sdl-progar__danger-solid" disabled={busy}>{busy ? 'Menarik…' : 'Tarik'}</button></footer>
    </form>
  </Shade>
}

/** Pratinjau bawaan hanya untuk PDF; berkas lain langsung diunduh (pratinjau foto di luar cakupan K18). */
function bisaPratinjau(v: Versi) { return (v.tipe ?? 'pdf') === 'pdf' }

function RiwayatVersi({ p, t, l, onClose, onPreview }: { p: Dok; t: Tahap; l: Lampiran; onClose: () => void; onPreview: (x: Pratinjau) => void }) {
  const [items, setItems] = useState<Versi[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<{ items: Versi[] }>(`/perkasatfung/${enc(p.id)}/tahapan/${enc(t.id)}/lampiran/${enc(l.id)}/versi`).then(r => setItems(r.items)).catch(e => setError((e as Error).message))
  }, [p.id, t.id, l.id])
  return <Shade onClose={onClose} label="Riwayat versi lampiran">
    <div className="sdl-sumda__form sdl-r5h38__versi">
      <header><span className="sdl-progar__eyebrow">RIWAYAT VERSI</span><h2 className="sdl-r5h38__clamp">{l.versiTerbaru.filename}</h2>
        <p>{t.jenisLabel}: {t.nama}. Setiap versi tersimpan utuh; versi terbaru tampil di tabel tahapan.</p></header>
      {error && <p className="sdl-progar__error" role="alert">{error}</p>}
      {items === null && !error ? <p className="sdl-sumda__muted">Memuat…</p> : items && <ol className="sdl-r5h38__daftarversi">{items.map(v => {
        const url = urlBerkas(p.id, t.id, l.id, v.versi)
        return <li key={v.versi}>
          <b className="sdl-r5h38__v">v{v.versi}</b>
          <div><strong className="sdl-r5h38__nama">{v.filename}</strong>
            <span className="sdl-sumda__muted">{TIPE[v.tipe ?? 'pdf']?.label ?? v.tipe} · {ukuran(v.size)} · {v.uploadedByName || '—'} · {waktu(v.uploadedAt)}</span>
            {v.catatan && <span className="sdl-r5h38__pre">{v.catatan}</span>}</div>
          <span className="sdl-r5h38__aksi">
            {bisaPratinjau(v) && <button type="button" className="btn" onClick={() => onPreview({ url, name: v.filename, title: `${v.filename} (v${v.versi})` })}>Pratinjau</button>}
            <a className="btn" href={url} download>Unduh</a></span>
        </li>
      })}</ol>}
      <footer><button type="button" className="btn" onClick={onClose}>Tutup</button></footer>
    </div>
  </Shade>
}

function SahkanDialog({ p, onClose, onSaved, onGagal }: { p: Dok; onClose: () => void; onSaved: () => void; onGagal: (e: unknown) => void }) {
  const [paham, setPaham] = useState(false)
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy || !paham) return
    setBusy(true); setError('')
    try { await api(`/perkasatfung/${enc(p.id)}/sahkan`, 'POST', { version: p.version }); showToast('Perkasatfung disahkan dan kini terkunci.'); onSaved() }
    catch (err) {
      if (['version_conflict', 'perkasatfung_sah', 'not_found'].includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally { setBusy(false) }
  }
  return <Shade onClose={onClose} label="Sahkan Perkasatfung" busy={busy}>
    <form className="sdl-sumda__form" onSubmit={e => void submit(e)}>
      <header><span className="sdl-progar__eyebrow">PENGESAHAN</span><h2>Sahkan Perkasatfung</h2></header>
      <dl className="sdl-sumda__detail">
        <div><dt>Hierarki</dt><dd>{p.hierarkiLabel}</dd></div>
        <div><dt>Nomor / Tahun</dt><dd className="sdl-sumda__mono">{p.nomor} / {p.tahun}</dd></div>
        <div className="sdl-r5h38__penuh"><dt>Tentang</dt><dd>{p.tentang}</dd></div>
      </dl>
      <p className="sdl-sumda__notice is-warn" role="note"><strong>Perkasatfung yang sudah Sah tidak dapat diubah atau dibuka kembali. Perubahan aturan dilakukan dengan membuat Perkasatfung baru.</strong>{' '}
        Identitas, {p.jumlahTahapan} tahapan, dan seluruh lampirannya ikut terkunci.</p>
      <label className="sdl-r5h38__paham"><input type="checkbox" checked={paham} onChange={e => setPaham(e.target.checked)} /> Saya sudah memeriksa isi dan memahami bahwa pengesahan tidak dapat dibatalkan.</label>
      {error && <p className="sdl-progar__error" role="alert">{error}</p>}
      <footer><button type="button" className="btn" disabled={busy} onClick={onClose}>Batal</button>
        <button type="submit" className="btn primary" disabled={busy || !paham}>{busy ? 'Mengesahkan…' : 'Sahkan permanen'}</button></footer>
    </form>
  </Shade>
}
