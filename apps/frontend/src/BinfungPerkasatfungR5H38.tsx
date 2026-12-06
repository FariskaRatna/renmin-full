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
  | { k: 'tarikTahap'; t: Tahap } | { k: 'tarikLamp'; t: Tahap; l: Lampiran }
  | { k: 'unggah'; t: Tahap; l: Lampiran | null } | { k: 'versi'; t: Tahap; l: Lampiran }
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
        : <ol className="sdl-r5h38__linimasa">{d.tahapan.map(t => <TahapItem key={t.id} t={t} p={p} caps={caps} kelola={kelola}
          onDialog={setDialog} onPreview={setPreview} />)}</ol>}
      <p className="sdl-sumda__rule">Urutan menurut tanggal kegiatan. Tahapan dan lampiran yang ditarik tidak dihapus: tetap tersimpan beserta berkasnya dan tercatat di Riwayat. Lampiran maks. {Math.round(caps.maksUkuran / 1048576)} MB per berkas, {caps.maksLampiran} lampiran aktif (total {caps.maksLampiranTotal} termasuk yang ditarik) per tahapan, {caps.maksVersi} versi per lampiran.</p>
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
    {dialog?.k === 'tarikLamp' && <TarikDialog judul="Tarik lampiran" nama={dialog.l.versiTerbaru.filename}
      penjelasan={'Lampiran disembunyikan dari tahapan, tetapi tidak dihapus: semua versinya tetap tersimpan, bisa diunduh lewat "Tampilkan yang ditarik", dan tercatat di Riwayat.'}
      onClose={() => setDialog(null)} onGagal={gagal}
      kirim={alasan => api(`/perkasatfung/${enc(p.id)}/tahapan/${enc(dialog.t.id)}/lampiran/${enc(dialog.l.id)}/tarik`, 'POST', alasan ? { alasan } : {})}
      onSaved={() => { showToast('Lampiran ditarik.'); selesai() }} />}
    {dialog?.k === 'unggah' && <UnggahDialog caps={caps} p={p} t={dialog.t} l={dialog.l} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />}
    {dialog?.k === 'versi' && <RiwayatVersi p={p} t={dialog.t} l={dialog.l} onClose={() => setDialog(null)} onPreview={setPreview} />}
    {preview && <LampiranPreviewR5F15 stored={{ url: preview.url, name: preview.name, mime: 'application/pdf' }} maxBytes={caps.maksUkuran}
      title={preview.title} note="Lampiran tahapan Perkasatfung." onClose={() => setPreview(null)} />}
  </section>
}

function TahapItem({ t, p, caps, kelola, onDialog, onPreview }: {
  t: Tahap; p: Dok; caps: Caps; kelola: boolean; onDialog: (d: Dialog) => void; onPreview: (x: Pratinjau) => void
}) {
  const bisa = kelola && !t.ditarik
  const lampAktif = t.lampiran.filter(l => !l.ditarik).length
  const rapat = t.jenis === 'rapat'
  // K16: daftar periksa jenis untuk Rapat Pembahasan (tidak wajib; hanya penanda yang sudah ada).
  const urutan = new Map(caps.opsi.jenisLampiran.map((o, i) => [o.kode, i]))
  const lampiran = rapat ? [...t.lampiran].sort((a, b) => (urutan.get(a.jenis) ?? 99) - (urutan.get(b.jenis) ?? 99)) : t.lampiran
  const adaJenis = (k: string) => t.lampiran.filter(l => !l.ditarik && l.jenis === k).length
  return <li className={`sdl-r5h38__tahap is-${t.jenis}${t.ditarik ? ' is-ditarik' : ''}`}>
    <span className="sdl-r5h38__tgl sdl-sumda__mono">{tgl(t.tanggal)}</span>
    <div className="sdl-r5h38__isi">
      <div className="sdl-r5h38__judul">
        <div><span className="sdl-r5h38__jenis">{t.jenisLabel}</span><strong>{t.nama}</strong>
          {t.ditarik && <span className="sdl-r5h38__ditarik">Ditarik</span>}</div>
        {bisa && <span className="sdl-r5h38__aksi">
          <button type="button" className="btn" onClick={() => onDialog({ k: 'tahap', t })}>Ubah</button>
          <button type="button" className="btn sdl-progar__danger" onClick={() => onDialog({ k: 'tarikTahap', t })}>Tarik</button></span>}
      </div>
      {t.catatan && <p className="sdl-r5h38__pre sdl-r5h38__catatan">{t.catatan}</p>}
      <small className="sdl-sumda__sub">Dicatat {waktu(t.createdAt)}{t.createdByName && ` oleh ${t.createdByName}`}</small>
      {t.ditarik && <p className="sdl-r5h38__alasan">Ditarik {waktu(t.ditarikAt)}{t.ditarikByName && ` oleh ${t.ditarikByName}`}{t.ditarikAlasan ? ` — ${t.ditarikAlasan}` : ' (tanpa alasan)'}</p>}
      {rapat && <ul className="sdl-r5h38__periksa" aria-label={`Kelengkapan lampiran ${t.nama}`}>{caps.opsi.jenisLampiran.map(o => {
        const n = adaJenis(o.kode)
        return <li key={o.kode} className={n > 0 ? 'is-ada' : ''}><span aria-hidden="true">{n > 0 ? '✓' : '○'}</span> {o.label}{n > 1 ? ` (${n})` : ''}
          <span className="sdl-sumda__sr">{n > 0 ? `, ${n} berkas` : ', belum ada'}</span></li>
      })}</ul>}
      {(t.lampiran.length > 0 || bisa) && <div className="sdl-r5h38__lampiran" aria-label={`Lampiran ${t.nama}`}>
        {t.lampiran.length > 0 && <ul>{lampiran.map(l => {
          const v = l.versiTerbaru
          const bisaL = bisa && !l.ditarik
          return <li key={l.id} className={l.ditarik ? 'is-ditarik' : ''}>
            <div className="sdl-r5h38__berkas">
              {l.jenisLabel && <span className="sdl-r5h38__jenislamp">{l.jenisLabel}</span>}
              {bisaPratinjau(v) ? <button type="button" className="sdl-sumda__link" onClick={() => onPreview({ url: urlBerkas(p.id, t.id, l.id, v.versi), name: v.filename, title: `${v.filename} (v${v.versi})` })}>{v.filename}</button>
                : <a className="sdl-sumda__link" href={urlBerkas(p.id, t.id, l.id, v.versi)} download>{v.filename}</a>}
              <span className="sdl-sumda__muted"><b className="sdl-r5h38__v">v{v.versi}</b> · {TIPE[v.tipe ?? 'pdf']?.label ?? v.tipe} · {ukuran(v.size)} · {v.uploadedByName || '—'} · {waktu(v.uploadedAt)}</span>
              {v.catatan && <span className="sdl-sumda__muted sdl-r5h38__pre">Catatan: {v.catatan}</span>}
              {l.ditarik && <span className="sdl-r5h38__alasan">Lampiran ditarik {waktu(l.ditarikAt)}{l.ditarikAlasan ? ` — ${l.ditarikAlasan}` : ''}</span>}
            </div>
            <span className="sdl-r5h38__aksi">
              <a className="btn" href={urlBerkas(p.id, t.id, l.id, v.versi)} download>Unduh</a>
              {bisaL && <button type="button" className="btn" disabled={l.jumlahVersi >= caps.maksVersi} title={l.jumlahVersi >= caps.maksVersi ? `Batas ${caps.maksVersi} versi tercapai` : undefined}
                onClick={() => onDialog({ k: 'unggah', t, l })}>Ganti berkas</button>}
              <button type="button" className="btn" onClick={() => onDialog({ k: 'versi', t, l })}>Riwayat · {l.jumlahVersi} versi</button>
              {bisaL && <button type="button" className="btn sdl-progar__danger" onClick={() => onDialog({ k: 'tarikLamp', t, l })}>Tarik</button>}
            </span>
          </li>
        })}</ul>}
        {bisa && (lampAktif < caps.maksLampiran
          ? <button type="button" className="btn" onClick={() => onDialog({ k: 'unggah', t, l: null })}>Unggah lampiran</button>
          : <p className="sdl-sumda__muted">Batas {caps.maksLampiran} lampiran aktif tercapai. Gunakan "Ganti berkas" untuk memperbarui lampiran yang ada.</p>)}
      </div>}
    </div>
  </li>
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
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return
    const tentang = v.tentang.trim(); const nomor = v.nomor.trim(); const tahunT = v.tahun.trim()
    if (panjang(tentang) < 3 || panjang(tentang) > 300) return setError('Tentang wajib diisi, 3–300 karakter.')
    if (panjang(nomor) > 100) return setError('Nomor paling banyak 100 karakter.')
    if (tahunT && (!/^\d{4}$/.test(tahunT) || Number(tahunT) < 2000 || Number(tahunT) > 2100)) return setError('Tahun harus 4 digit antara 2000 dan 2100.')
    if (panjang(v.rujukan) > 4000) return setError('Rujukan paling banyak 4000 karakter.')
    const tahun = tahunT ? Number(tahunT) : null
    const rujukan = v.rujukan.trim() ? v.rujukan.replace(/\s+$/, '') : ''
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
        showToast('Perkasatfung dibuat (Konsep).'); onSaved(r.item)
      }
    } catch (err) {
      if (onGagal && ['version_conflict', 'perkasatfung_sah', 'not_found'].includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally { setBusy(false) }
  }
  return <Shade onClose={onClose} label={item ? 'Ubah identitas Perkasatfung' : 'Buat Perkasatfung'} busy={busy}>
    <form className="sdl-sumda__form" onSubmit={e => void submit(e)}>
      <header><span className="sdl-progar__eyebrow">PERKASATFUNG</span><h2>{item ? 'Ubah identitas' : 'Buat Perkasatfung'}</h2>
        <p>{item ? 'Perubahan tercatat di Riwayat dengan nilai lama dan baru.' : 'Dokumen dibuat berstatus Konsep. Tahapan pekerjaan ditambahkan sesudahnya.'}</p></header>
      <div className="sdl-progar__fields sdl-sumda__grid">
        <Field label="Hierarki" hint="Otomatis untuk lingkup Densus; tidak dapat diubah."><input value={hierarki} readOnly aria-readonly="true" className="sdl-r5h38__terkunci" tabIndex={-1} /></Field>
        <Field label="Tahun" hint="4 digit, opsional."><input inputMode="numeric" value={v.tahun} maxLength={4} placeholder="mis. 2027" onChange={e => setV(s => ({ ...s, tahun: e.target.value.replace(/\D/g, '') }))} /></Field>
        <Field label="Nomor" wide hint="Diisi menjelang sah, dari Stum. Teks bebas, opsional."><input value={v.nomor} maxLength={100} onChange={set('nomor')} /></Field>
        <Field label="Tentang" wajib wide hint={`${panjang(v.tentang.trim())}/300`}><textarea rows={2} maxLength={300} value={v.tentang} autoFocus onChange={set('tentang')} /></Field>
        <Field label="Rujukan" wide hint={<>Dasar hukum (Perpol, Perkap, UU, UUD, catatan hukum lain), satu rujukan per baris. {panjang(v.rujukan)}/4000</>}>
          <textarea rows={5} maxLength={4000} value={v.rujukan} placeholder={'UU No. 2 Tahun 2002 tentang …\nPerpol No. … Tahun …'} onChange={set('rujukan')} /></Field>
      </div>
      {error && <p className="sdl-progar__error" role="alert">{error}</p>}
      <Kaki busy={busy} onClose={onClose} label={item ? 'Simpan perubahan' : 'Buat Perkasatfung'} />
    </form>
  </Shade>
}

function FormTahap({ caps, p, t, onClose, onSaved, onGagal }: { caps: Caps; p: Dok; t: Tahap | null; onClose: () => void; onSaved: () => void; onGagal: (e: unknown) => void }) {
  const [v, setV] = useState({ jenis: t?.jenis ?? '', nama: t?.nama ?? '', tanggal: t?.tanggal ?? hariIni(), catatan: t?.catatan ?? '' })
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV(s => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return
    const nama = v.nama.trim(); const catatan = v.catatan.replace(/\s+$/, '')
    if (!t && !v.jenis) return setError('Pilih jenis tahapan.')
    if (panjang(nama) < 3 || panjang(nama) > 200) return setError('Nama kegiatan wajib diisi, 3–200 karakter.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.tanggal)) return setError('Tanggal wajib diisi.')
    if (panjang(catatan) > 4000) return setError('Catatan paling banyak 4000 karakter.')
    setBusy(true); setError('')
    try {
      if (t) {
        const ubah: Record<string, unknown> = {}
        if (nama !== t.nama) ubah.nama = nama
        if (v.tanggal !== t.tanggal) ubah.tanggal = v.tanggal
        if (catatan !== (t.catatan ?? '')) ubah.catatan = catatan
        if (Object.keys(ubah).length === 0) { onClose(); return }
        await api(`/perkasatfung/${enc(p.id)}/tahapan/${enc(t.id)}`, 'PATCH', { ...ubah, version: t.version })
        showToast('Tahapan diperbarui.')
      } else {
        await api(`/perkasatfung/${enc(p.id)}/tahapan`, 'POST', { jenis: v.jenis, nama, tanggal: v.tanggal, ...(catatan ? { catatan } : {}) })
        showToast('Tahapan ditambahkan.')
      }
      onSaved()
    } catch (err) {
      if (['version_conflict', 'perkasatfung_sah', 'sudah_ditarik', 'not_found'].includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally { setBusy(false) }
  }
  return <Shade onClose={onClose} label={t ? 'Ubah tahapan' : 'Tambah tahapan'} busy={busy}>
    <form className="sdl-sumda__form" onSubmit={e => void submit(e)}>
      <header><span className="sdl-progar__eyebrow">TAHAPAN</span><h2>{t ? 'Ubah tahapan' : 'Tambah tahapan'}</h2>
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
        <Field label="Catatan" wide hint={`${panjang(v.catatan)}/4000`}><textarea rows={4} maxLength={4000} value={v.catatan} onChange={set('catatan')} /></Field>
      </div>
      {!t && <p className="sdl-sumda__rule">Lampiran PDF diunggah sesudah tahapan tersimpan, dari linimasa.</p>}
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

function UnggahDialog({ caps, p, t, l, onClose, onSaved, onGagal }: {
  caps: Caps; p: Dok; t: Tahap; l: Lampiran | null; onClose: () => void; onSaved: () => void; onGagal: (e: unknown) => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [catatan, setCatatan] = useState('')
  // K15: lampiran baru di Rapat Pembahasan wajib memilih jenis; versi baru mewarisi jenis lampirannya.
  const pilihJenis = !l && t.jenis === 'rapat'
  const [jenis, setJenis] = useState('')
  const jenisEfektif = l ? l.jenis : pilihJenis ? jenis : 'umum'
  const tipe = caps.tipePerJenis[jenisEfektif] ?? []
  const mb = Math.round(caps.maksUkuran / 1048576)
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return
    if (pilihJenis && !jenis) return setError('Pilih jenis lampiran.')
    if (!file) return setError('Pilih berkas.')
    if (!extCocok(file.name, tipe)) return setError(`Format berkas untuk lampiran ini: ${labelTipe(tipe)}.`)
    if (file.size > caps.maksUkuran) return setError(`Berkas lebih dari ${mb} MB.`)
    const c = catatan.trim()
    if (panjang(c) > 500) return setError('Catatan paling banyak 500 karakter.')
    const fd = new FormData()
    if (pilihJenis) fd.append('jenis', jenis)
    if (c) fd.append('catatan', c)
    // Server membaca nama multipart sebagai Latin-1: karakter non-ASCII diganti '_' (pola Sumda).
    fd.append('file', file, file.name.replace(/[^\x20-\x7e]/g, '_'))
    setBusy(true); setError('')
    try {
      const base = `/perkasatfung/${enc(p.id)}/tahapan/${enc(t.id)}/lampiran`
      if (l) { const r = await api<{ versi: number }>(`${base}/${enc(l.id)}/versi`, 'POST', fd); showToast(`Berkas diganti (v${r.versi}). Versi lama tetap tersimpan.`) }
      else { await api(base, 'POST', fd); showToast('Lampiran diunggah.') }
      onSaved()
    } catch (err) {
      if (['perkasatfung_sah', 'sudah_ditarik', 'not_found'].includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally { setBusy(false) }
  }
  return <Shade onClose={onClose} label={l ? 'Ganti berkas' : 'Unggah lampiran'} busy={busy}>
    <form className="sdl-sumda__form" onSubmit={e => void submit(e)}>
      <header><span className="sdl-progar__eyebrow">{t.jenisLabel.toUpperCase()}{l?.jenisLabel ? ` · ${l.jenisLabel.toUpperCase()}` : ''}</span><h2>{l ? 'Ganti berkas' : 'Unggah lampiran'}</h2>
        <p className="sdl-r5h38__clamp">{l ? <>Menambah versi baru untuk <strong>{l.versiTerbaru.filename}</strong> (sekarang v{l.versiTerbaru.versi}). Versi lama tidak ditimpa dan tetap bisa diunduh lewat Riwayat.</> : t.nama}</p></header>
      <div className="sdl-progar__fields">
        {pilihJenis && <Field label="Jenis lampiran" wajib>
          <select value={jenis} autoFocus onChange={e => { setJenis(e.target.value); setError('') }}>
            <option value="">Pilih jenis…</option>
            {caps.opsi.jenisLampiran.map(o => <option key={o.kode} value={o.kode}>{o.label}</option>)}
          </select></Field>}
        <Field label={`Berkas (maks. ${mb} MB)`} wajib
          hint={file ? `${file.name} · ${ukuran(file.size)}` : tipe.length ? `Format: ${labelTipe(tipe)}.` : 'Pilih jenis lampiran lebih dulu.'}>
          <input type="file" accept={acceptTipe(tipe)} disabled={tipe.length === 0} autoFocus={!pilihJenis}
            onChange={e => setFile(e.target.files?.[0] ?? null)} /></Field>
        <Field label="Catatan versi (opsional)" hint={`Mis. "revisi sesudah rapat kedua". ${panjang(catatan)}/500`}>
          <textarea rows={2} maxLength={500} value={catatan} onChange={e => setCatatan(e.target.value)} /></Field>
      </div>
      {error && <p className="sdl-progar__error" role="alert">{error}</p>}
      <footer><button type="button" className="btn" disabled={busy} onClick={onClose}>Batal</button>
        <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Mengunggah…' : l ? 'Simpan sebagai versi baru' : 'Unggah'}</button></footer>
    </form>
  </Shade>
}

function RiwayatVersi({ p, t, l, onClose, onPreview }: { p: Dok; t: Tahap; l: Lampiran; onClose: () => void; onPreview: (x: Pratinjau) => void }) {
  const [items, setItems] = useState<Versi[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<{ items: Versi[] }>(`/perkasatfung/${enc(p.id)}/tahapan/${enc(t.id)}/lampiran/${enc(l.id)}/versi`).then(r => setItems(r.items)).catch(e => setError((e as Error).message))
  }, [p.id, t.id, l.id])
  return <Shade onClose={onClose} label="Riwayat versi lampiran">
    <div className="sdl-sumda__form sdl-r5h38__versi">
      <header><span className="sdl-progar__eyebrow">RIWAYAT VERSI</span><h2 className="sdl-r5h38__clamp">{l.versiTerbaru.filename}</h2>
        <p>{t.jenisLabel}: {t.nama}. Setiap versi tersimpan utuh; versi terbaru tampil di linimasa.</p></header>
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
