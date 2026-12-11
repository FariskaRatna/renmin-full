import { useState, type FormEvent, type ReactNode } from 'react'
import { LampiranPreviewR5F15 } from './LampiranPreviewR5F15'
import { ApiError, MAKS_PDF, SUMDA_BASE, Shade, makeApi, tgl, waktu } from './SumdaBersama'
import { hariIniWib } from './SumdaCutiR5H30'
import { confirmDialog, showToast } from './UIFeedback'
import './SumdaR5H51.css'

/**
 * R5H51 bagian B: tahapan Paket Almatsus yang bisa diklik + lembar isian tahap (arah A, pemilik 2026-12-10).
 * Persiapan: SPH (daftar bebas), spesifikasi teknis, HPS, durasi. Pemilihan (bagian C, 2026-12-11): dokumen kualifikasi
 * dan dokumen penawaran. Tiap PDF berversi.
 * Tahap maju hanya lewat "Tandai … selesai" (K-P8/K-P10); setelah selesai isian tetap bisa diubah (K-P11).
 * Backend: docs/R5H51-SUMDA-ALMATSUS-PERSIAPAN.md. Otorisasi diputus server; `kelola` hanya menyembunyikan tombol.
 */

export type Versi = { id: string; versi: number; filename: string; size: number; uploadedAt: string; uploadedByName: string }
export type Sph = { id: string; penyedia: string; nomor: string; tanggal: string; nilai: string; versi: Versi[] }
type Butir = 'sph' | 'spektek' | 'hps' | 'durasi'
export type Persiapan = {
  minSph: number; sph: Sph[]; spektek: { versi: Versi[] }; hps: { nilai: string | null; versi: Versi[] }
  durasi: { mulai: string; selesai: string } | null; lengkap: Record<Butir, boolean>; jumlahLengkap: number; jumlahButir: number; bisaSelesai: boolean
}
type JenisPemilihan = 'kualif' | 'tawar'
export type DokumenPemilihan = Versi & { jenis: JenisPemilihan; keterangan: string }
export type Pemilihan = {
  dokumen: DokumenPemilihan[]; lengkap: Record<JenisPemilihan, boolean>
  jumlahLengkap: number; jumlahButir: number; bisaSelesai: boolean
}
export type TahapSelesai = { tahap: number; selesai: boolean; pada: string | null; oleh: string; dataLama: boolean }
type PaketMini = { id: string; nomor: string; tahap: number; status: string; version: number; fisik: number; tanggalSerahTerima: string }

const TAHAP = ['Persiapan', 'Pemilihan / Proses', 'Kontrak / Pesanan', 'Pelaksanaan', 'Serah Terima']
const KURANG: Record<string, string> = { sph: 'SPH (minimal 3 ber-PDF)', spektek: 'spesifikasi teknis', hps: 'HPS (nilai dan PDF)', durasi: 'durasi pengadaan',
  kualif: 'dokumen kualifikasi', tawar: 'dokumen penawaran' }

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  version_conflict: 'Data sudah diubah orang lain. Muat ulang halaman, periksa, lalu ulangi.',
  status_tidak_sesuai: 'Tindakan ini tidak berlaku untuk status paket sekarang.',
  persiapan_belum_lengkap: 'Persiapan belum lengkap.',
  pemilihan_belum_lengkap: 'Pemilihan belum lengkap.',
  pemilihan_terkunci: 'Pemilihan sudah ditandai selesai: minimal satu dokumen kualifikasi dan satu dokumen penawaran harus tetap ada.',
  tahap_belum_dimulai: 'Tahap ini dimulai setelah tahap sebelumnya ditandai selesai.',
  persiapan_terkunci: 'Persiapan sudah ditandai selesai: minimal 3 SPH ber-PDF harus tetap ada.',
  tahap_tidak_sesuai: 'Tahap ini bukan tahap aktif. Muat ulang halaman.',
  durasi_terbalik: 'Tanggal selesai tidak boleh sebelum tanggal mulai.',
  batas_sph: 'Batas 50 SPH per paket tercapai.',
  batas_berkas: 'Batas 200 berkas per paket tercapai.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  invalid_file_type: 'Berkas harus PDF yang sah dan tidak terkunci kata sandi (nama berakhiran .pdf).',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  not_found: 'Data tidak ditemukan. Muat ulang halaman.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Modul Pengadaan tidak tersedia di server saat ini.')
const enc = encodeURIComponent
const rupiah = (n: string) => { try { return `Rp ${BigInt(n).toLocaleString('id-ID')}` } catch { return 'Rp 0' } }
const hariDurasi = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000) + 1

async function unggahButir(paketId: string, butir: 'sph' | 'spektek' | 'hps' | JenisPemilihan, f: File, sphId?: string, keterangan?: string) {
  if (f.size > MAKS_PDF) throw new Error('Berkas lebih dari 5 MB.')
  const fd = new FormData()
  fd.append('butir', butir)
  if (sphId) fd.append('sphId', sphId)
  if (keterangan) fd.append('keterangan', keterangan)
  fd.append('file', f, f.name.replace(/[^\x20-\x7e]/g, '_'))
  await api(`/pengadaan/${enc(paketId)}/berkas`, 'POST', fd)
}

function PilihPdf({ label, onPilih }: { label: string; onPilih: (f: File) => void }) {
  return <label className="sdl-r5h51__tautan">{label}
    <input type="file" accept="application/pdf,.pdf" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPilih(f) }} /></label>
}

function Field({ label, wajib, wide, children, hint }: { label: string; wajib?: boolean; wide?: boolean; children: ReactNode; hint?: ReactNode }) {
  return <label className={wide ? 'sdl-sumda__wide' : undefined}><span>{label}{wajib && <b aria-hidden="true"> *</b>}</span>{children}{hint && <small>{hint}</small>}</label>
}

/** Berkas terkini + versi sebelumnya (K-P6). */
function Berkas({ versi, onBuka }: { versi: Versi[]; onBuka: (v: Versi) => void }) {
  if (versi.length === 0) return <span className="sdl-sumda__muted">Belum ada PDF</span>
  const [baru, ...lama] = versi
  return <div className="sdl-r5h51__berkas">
    <span><button type="button" className="sdl-sumda__link" onClick={() => onBuka(baru)}>{baru.filename}</button>
      <small className="sdl-r5h51__versi">v{baru.versi}</small></span>
    {lama.length > 0 && <details><summary>{lama.length} versi lama</summary>
      <ul>{lama.map(v => <li key={v.id}><button type="button" className="sdl-sumda__link" onClick={() => onBuka(v)}>v{v.versi} · {v.filename}</button>
        <span className="sdl-sumda__muted"> {waktu(v.uploadedAt)}{v.uploadedByName && ` · ${v.uploadedByName}`}</span></li>)}</ul></details>}
  </div>
}

function Tanda({ ok, label }: { ok: boolean; label?: string }) {
  return <span className={`sdl-r5h51__tanda${ok ? ' is-ok' : ''}`}>{label ? `${label}: ${ok ? 'ada' : 'belum ada'}` : ok ? 'Lengkap' : 'Belum lengkap'}</span>
}

/** Satu butir Persiapan: kolom label bernomor (nama + status) | isi | aksi — sejajar untuk keempat butir. */
function Baris({ no, judul, sub, ok, children, aksi, lebar }: { no: number; judul: string; sub?: string; ok: boolean; children: ReactNode; aksi?: ReactNode; lebar?: boolean }) {
  return <div className={`sdl-r5h51__baris${lebar ? ' is-lebar' : ''}`}>
    <div className="sdl-r5h51__label"><span className="sdl-r5h51__no">{no}</span>
      <div><strong>{judul}</strong>{sub && <small>{sub}</small>}<Tanda ok={ok} /></div></div>
    <div className="sdl-r5h51__isi">{children}</div>
    {!lebar && <div className="sdl-r5h51__aksi">{aksi}</div>}
  </div>
}

export function TahapPaket({ p, persiapan, pemilihan, tahapSelesai, kelola, onChanged, onKeHasil }: {
  p: PaketMini; persiapan: Persiapan; pemilihan: Pemilihan; tahapSelesai: TahapSelesai[]; kelola: boolean; onChanged: () => void; onKeHasil: () => void
}) {
  const selesaiPaket = p.status === 'Selesai'
  const [pilih, setPilih] = useState(selesaiPaket ? 4 : p.tahap)
  const boleh = kelola && p.status !== 'Dibatalkan'
  const lewat = (i: number) => selesaiPaket || i < p.tahap
  return <>
    <ol className="sdl-r5h51__tahap" aria-label="Tahapan paket — pilih untuk melihat isiannya">{TAHAP.map((t, i) => {
      const s = lewat(i) ? 'lewat' : i === p.tahap ? 'aktif' : ''
      return <li key={t}><button type="button" aria-pressed={pilih === i} aria-current={s === 'aktif' ? 'step' : undefined}
        className={[s && `is-${s}`, pilih === i && 'is-pilih'].filter(Boolean).join(' ')} onClick={() => setPilih(i)}>
        <small>{String(i + 1).padStart(2, '0')} / 05</small><strong>{t}</strong>
        <em>{lewat(i) ? 'Selesai' : i === p.tahap ? 'Aktif' : 'Belum'}{i === 0 && !lewat(0) && ` · ${persiapan.jumlahLengkap}/${persiapan.jumlahButir}`}{i === 1 && p.tahap === 1 && !lewat(1) && ` · ${pemilihan.jumlahLengkap}/${pemilihan.jumlahButir}`}</em></button></li>
    })}</ol>
    <p className="sdl-sumda__rule">Progres dihitung otomatis: 20% per tahap yang selesai; di Persiapan 5% per butir yang lengkap, di Pemilihan 10% per jenis dokumen (kualifikasi, penawaran). Sekarang {p.fisik}%.</p>
    {p.status === 'Dibatalkan' && <p className="sdl-sumda__notice">Paket dibatalkan: isian tahap tidak bisa diubah.</p>}
    {pilih === 0
      ? <LembarPersiapan p={p} d={persiapan} ts={tahapSelesai[0]} boleh={boleh} onChanged={onChanged} />
      : pilih === 1
        ? <LembarPemilihan p={p} d={pemilihan} ts={tahapSelesai[1]} boleh={boleh} onChanged={onChanged} />
        : <LembarLain p={p} tahap={pilih} ts={tahapSelesai[pilih]} boleh={boleh} onChanged={onChanged} onKeHasil={onKeHasil} />}
  </>
}

function StatusTahap({ ts }: { ts?: TahapSelesai }) {
  if (!ts?.selesai) return null
  return <span className="sdl-r5h51__selesai">Selesai{ts.dataLama ? ' (data lama)' : ` · ${waktu(ts.pada ?? '')}${ts.oleh && ` · ${ts.oleh}`}`}</span>
}

async function tandaiSelesai(p: PaketMini, tahap: number, onChanged: () => void) {
  const pesan = tahap === 3
    ? 'Tandai Pelaksanaan selesai? Setelah itu hasil dan serah terima bisa dicatat. Tahap tidak bisa dibuka kembali.'
    : `Tandai ${TAHAP[tahap]} selesai? Tahap ${TAHAP[tahap + 1]} dimulai. Tahap tidak bisa dibuka kembali, tetapi isiannya tetap bisa diubah.`
  if (!(await confirmDialog(pesan, { confirmLabel: 'Tandai selesai' }))) return
  try { await api(`/pengadaan/${enc(p.id)}/tahap-selesai`, 'POST', { tahap, version: p.version }); showToast(`${TAHAP[tahap]} ditandai selesai.`); onChanged() }
  catch (e) {
    const kurang = e instanceof ApiError && Array.isArray(e.data.kurang) ? (e.data.kurang as string[]).map(k => KURANG[k] ?? k).join(', ') : ''
    showToast(kurang ? `${TAHAP[tahap].split(' ')[0]} belum lengkap: ${kurang}.` : (e as Error).message, 'error'); onChanged()
  }
}

function LembarLain({ p, tahap, ts, boleh, onChanged, onKeHasil }: { p: PaketMini; tahap: number; ts?: TahapSelesai; boleh: boolean; onChanged: () => void; onKeHasil: () => void }) {
  const aktif = tahap === p.tahap && p.status !== 'Selesai'
  return <section className="panel sdl-sumda__block sdl-r5h51__lembar" aria-labelledby="r5h51-lembar-h">
    <header><h2 id="r5h51-lembar-h">{TAHAP[tahap]}</h2><StatusTahap ts={ts} /></header>
    {tahap === 4
      ? p.status === 'Selesai'
        ? <p className="sdl-sumda__muted">Serah terima dicatat {tgl(p.tanggalSerahTerima)}.</p>
        : aktif
          ? <><p className="sdl-sumda__muted">Pelaksanaan sudah selesai. Catat hasil dan BAST di tab Hasil &amp; Serah Terima.</p>
            <div><button type="button" className="btn primary" onClick={onKeHasil}>Buka Hasil &amp; Serah Terima</button></div></>
          : <p className="sdl-sumda__muted">Dimulai setelah tahap Pelaksanaan ditandai selesai.</p>
      : <>
        <p className="sdl-sumda__muted">{tahap > p.tahap && p.status !== 'Selesai' ? `Dimulai setelah tahap ${TAHAP[tahap - 1]} ditandai selesai.` : 'Belum ada isian untuk tahap ini.'}</p>
        {aktif && boleh && <div><button type="button" className="btn primary" onClick={() => void tandaiSelesai(p, tahap, onChanged)}>Tandai {TAHAP[tahap]} selesai</button></div>}
      </>}
  </section>
}

const JENIS: Record<JenisPemilihan, string> = { kualif: 'Dokumen kualifikasi', tawar: 'Dokumen penawaran' }

/** Bagian C/C2 (pemilik 2026-12-11): tahap Pemilihan = daftar dokumen bebas (kualifikasi/penawaran), tambah lewat form, bisa lebih dari satu. */
function LembarPemilihan({ p, d, ts, boleh, onChanged }: { p: PaketMini; d: Pemilihan; ts?: TahapSelesai; boleh: boolean; onChanged: () => void }) {
  const [preview, setPreview] = useState<Versi | null>(null)
  const [tambah, setTambah] = useState(false)
  const mulai = p.tahap >= 1 || p.status === 'Selesai'
  const bisaUbah = boleh && p.tahap >= 1
  async function hapus(x: DokumenPemilihan) {
    if (!(await confirmDialog(`Hapus ${JENIS[x.jenis].toLowerCase()} "${x.filename}"? Berkasnya tetap tersimpan di riwayat.`, { confirmLabel: 'Hapus', danger: true }))) return
    try { await api(`/pengadaan/${enc(p.id)}/berkas/${enc(x.id)}`, 'DELETE'); showToast('Dokumen dihapus.'); onChanged() } catch (e) { showToast((e as Error).message, 'error') }
  }
  return <section className="panel sdl-sumda__block sdl-r5h51__lembar" aria-labelledby="r5h51-pemilihan-h">
    <header>
      <div><h2 id="r5h51-pemilihan-h">Pemilihan / Proses</h2>
        {mulai && <span className="sdl-r5h51__syarat"><Tanda ok={d.lengkap.kualif} label="Kualifikasi" /><Tanda ok={d.lengkap.tawar} label="Penawaran" /></span>}</div>
      {ts?.selesai ? <StatusTahap ts={ts} />
        : boleh && p.tahap === 1 && p.status !== 'Selesai' && <div className="sdl-r5h51__tandai">
          {!d.bisaSelesai && <small id="r5h51-kurang-pm">Minimal satu dokumen kualifikasi dan satu dokumen penawaran</small>}
          <button type="button" className="btn primary" disabled={!d.bisaSelesai} aria-describedby={d.bisaSelesai ? undefined : 'r5h51-kurang-pm'}
            onClick={() => void tandaiSelesai(p, 1, onChanged)}>Tandai Pemilihan selesai</button></div>}
    </header>
    {!mulai
      ? <p className="sdl-sumda__muted">Dimulai setelah tahap Persiapan ditandai selesai.</p>
      : <div className="sdl-r5h51__gulir"><table className="sdl-r5h51__sph sdl-r5h51__dok">
        {d.dokumen.length > 0 && <thead><tr><th>Jenis</th><th>Dokumen</th><th>Keterangan</th><th>Diunggah</th>
          {bisaUbah && <th><span className="sdl-sumda__sr">Aksi</span></th>}</tr></thead>}
        <tbody>
          {d.dokumen.map(x => <tr key={x.id}>
            <td><strong>{JENIS[x.jenis]}</strong></td>
            <td><button type="button" className="sdl-sumda__link" onClick={() => setPreview(x)}>{x.filename}</button></td>
            <td>{x.keterangan || <span className="sdl-sumda__muted">—</span>}</td>
            <td className="sdl-sumda__muted">{waktu(x.uploadedAt)}{x.uploadedByName && ` · ${x.uploadedByName}`}</td>
            {bisaUbah && <td><div className="sdl-r5h51__aksi">
              <button type="button" className="sdl-r5h51__tautan is-bahaya" onClick={() => void hapus(x)}>Hapus</button></div></td>}
          </tr>)}
          {d.dokumen.length === 0 && <tr className="sdl-r5h51__kosong"><td><span>Belum ada dokumen</span></td></tr>}
        </tbody></table></div>}
    {bisaUbah && <button type="button" className="sdl-r5h51__tambah" onClick={() => setTambah(true)}>+ Tambah dokumen</button>}
    <p className="sdl-sumda__rule">PDF maks. 5 MB. Dokumen yang dihapus tetap tersimpan di riwayat.</p>
    {tambah && <DialogDokumen p={p} onClose={() => setTambah(false)} onSaved={() => { setTambah(false); onChanged() }} />}
    {preview && <LampiranPreviewR5F15 stored={{ url: `${SUMDA_BASE}/pengadaan/${enc(p.id)}/berkas/${enc(preview.id)}`, name: preview.filename, mime: 'application/pdf' }}
      maxBytes={MAKS_PDF} title={preview.filename} note="Dokumen Pemilihan paket." onClose={() => setPreview(null)} />}
  </section>
}

function DialogDokumen({ p, onClose, onSaved }: { p: PaketMini; onClose: () => void; onSaved: () => void }) {
  const [jenis, setJenis] = useState<JenisPemilihan>('kualif')
  const [keterangan, setKeterangan] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return
    if (!file) return setError('Pilih berkas PDF.')
    setBusy(true); setError('')
    try { await unggahButir(p.id, jenis, file, undefined, keterangan.trim()); showToast('Dokumen ditambahkan.'); onSaved() }
    catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }
  return <Shade onClose={onClose} label="Tambah dokumen Pemilihan" busy={busy}>
    <form className="sdl-sumda__form" onSubmit={e => void submit(e)}>
      <header><span className="sdl-progar__eyebrow">{p.nomor}</span><h2>Tambah dokumen</h2><p>Tahap Pemilihan / Proses.</p></header>
      <div className="sdl-progar__fields sdl-sumda__grid">
        <Field label="Jenis dokumen" wajib wide><select value={jenis} onChange={e => setJenis(e.target.value as JenisPemilihan)}>
          <option value="kualif">Dokumen kualifikasi</option><option value="tawar">Dokumen penawaran</option></select></Field>
        <Field label="Keterangan" wide hint="Opsional, mis. nama penyedia."><input value={keterangan} maxLength={200} onChange={e => setKeterangan(e.target.value)} /></Field>
        <Field label="Berkas PDF" wajib wide hint="Maks. 5 MB."><input type="file" accept="application/pdf,.pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} /></Field>
      </div>
      {error && <p className="sdl-progar__error" role="alert">{error}</p>}
      <footer><button type="button" className="btn" disabled={busy} onClick={onClose}>Batal</button><button type="submit" className="btn primary" disabled={busy}>{busy ? 'Mengunggah…' : 'Tambah'}</button></footer>
    </form>
  </Shade>
}

function LembarPersiapan({ p, d, ts, boleh, onChanged }: { p: PaketMini; d: Persiapan; ts?: TahapSelesai; boleh: boolean; onChanged: () => void }) {
  const [dialog, setDialog] = useState<null | { jenis: 'sph'; sph: Sph | null } | { jenis: 'hps' } | { jenis: 'durasi' }>(null)
  const [preview, setPreview] = useState<Versi | null>(null)
  const kurang = (Object.keys(d.lengkap) as Butir[]).filter(k => !d.lengkap[k])
  const ok = () => { setDialog(null); onChanged() }
  async function unggah(butir: 'sph' | 'spektek' | 'hps', f: File, sphId?: string) {
    try { await unggahButir(p.id, butir, f, sphId); showToast('PDF diunggah sebagai versi baru.'); onChanged() } catch (e) { showToast((e as Error).message, 'error') }
  }
  async function hapus(s: Sph) {
    if (!(await confirmDialog(`Hapus SPH ${s.penyedia}? Berkas PDF-nya tetap tersimpan di riwayat.`, { confirmLabel: 'Hapus', danger: true }))) return
    try { await api(`/pengadaan/${enc(p.id)}/sph/${enc(s.id)}`, 'DELETE'); showToast('SPH dihapus.'); onChanged() } catch (e) { showToast((e as Error).message, 'error') }
  }
  // Pemilik 2026-12-11: mulai dengan satu baris kosong saja (bukan langsung 3); aturan minimal 3 SPH tetap.
  const kosong = d.sph.length === 0 ? 1 : 0
  return <section className="panel sdl-sumda__block sdl-r5h51__lembar" aria-labelledby="r5h51-persiapan-h">
    <header>
      <div><h2 id="r5h51-persiapan-h">Persiapan</h2><span className="sdl-sumda__muted">{d.jumlahLengkap} dari {d.jumlahButir} butir lengkap</span></div>
      {ts?.selesai ? <StatusTahap ts={ts} />
        : boleh && p.tahap === 0 && <div className="sdl-r5h51__tandai">
          {!d.bisaSelesai && <small id="r5h51-kurang">Lengkapi keempat butir untuk menandai selesai</small>}
          <button type="button" className="btn primary" disabled={!d.bisaSelesai} aria-describedby={kurang.length ? 'r5h51-kurang' : undefined}
            onClick={() => void tandaiSelesai(p, 0, onChanged)}>Tandai Persiapan selesai</button></div>}
    </header>

    <div className="sdl-r5h51__register">
      <Baris no={1} judul="SPH" sub={`Surat penawaran harga · minimal ${d.minSph} ber-PDF`} ok={d.lengkap.sph} lebar>
        <div className="sdl-r5h51__gulir"><table className="sdl-r5h51__sph">
          {d.sph.length > 0 && <thead><tr><th>Penyedia</th><th>No. surat</th><th className="is-num">Tanggal</th><th className="is-num">Nilai penawaran</th><th>PDF</th>
            {boleh && <th><span className="sdl-sumda__sr">Aksi</span></th>}</tr></thead>}
          <tbody>
            {d.sph.map(s => <tr key={s.id}>
              <td><strong>{s.penyedia}</strong></td>
              <td className="sdl-sumda__mono">{s.nomor || <span className="sdl-sumda__muted">—</span>}</td><td className="is-num sdl-sumda__mono">{tgl(s.tanggal)}</td>
              <td className="is-num sdl-sumda__mono">{rupiah(s.nilai)}</td>
              <td><Berkas versi={s.versi} onBuka={setPreview} /></td>
              {boleh && <td><div className="sdl-r5h51__aksi">
                <PilihPdf label={s.versi.length ? 'Ganti PDF' : 'Unggah PDF'} onPilih={f => void unggah('sph', f, s.id)} />
                <button type="button" className="sdl-r5h51__tautan" onClick={() => setDialog({ jenis: 'sph', sph: s })}>Ubah</button>
                <button type="button" className="sdl-r5h51__tautan is-bahaya" onClick={() => void hapus(s)}>Hapus</button></div></td>}
            </tr>)}
            {Array.from({ length: kosong }, (_, i) => <tr key={`kosong-${i}`} className="sdl-r5h51__kosong">
              <td colSpan={boleh ? 6 : 5}><span>SPH {d.sph.length + i + 1} belum diisi</span></td>
            </tr>)}
          </tbody></table></div>
        {boleh && <button type="button" className="sdl-r5h51__tambah" onClick={() => setDialog({ jenis: 'sph', sph: null })}>+ Tambah SPH</button>}
      </Baris>
      <Baris no={2} judul="Spesifikasi teknis" sub="Dokumen PDF" ok={d.lengkap.spektek}
        aksi={boleh && <PilihPdf label={d.spektek.versi.length ? 'Ganti PDF' : 'Unggah PDF'} onPilih={f => void unggah('spektek', f)} />}>
        <Berkas versi={d.spektek.versi} onBuka={setPreview} />
      </Baris>
      <Baris no={3} judul="HPS" sub="Harga perkiraan sendiri · nilai dan PDF" ok={d.lengkap.hps}
        aksi={boleh && <><button type="button" className="sdl-r5h51__tautan" onClick={() => setDialog({ jenis: 'hps' })}>{d.hps.nilai !== null ? 'Ubah nilai' : 'Isi nilai'}</button>
          <PilihPdf label={d.hps.versi.length ? 'Ganti PDF' : 'Unggah PDF'} onPilih={f => void unggah('hps', f)} /></>}>
        <div className="sdl-r5h51__duo">
          <span className="sdl-sumda__mono">{d.hps.nilai !== null ? <strong>{rupiah(d.hps.nilai)}</strong> : <span className="sdl-sumda__muted">Nilai belum diisi</span>}</span>
          <Berkas versi={d.hps.versi} onBuka={setPreview} /></div>
      </Baris>
      <Baris no={4} judul="Durasi pengadaan" sub="Tanggal mulai – selesai" ok={d.lengkap.durasi}
        aksi={boleh && <button type="button" className="sdl-r5h51__tautan" onClick={() => setDialog({ jenis: 'durasi' })}>{d.durasi ? 'Ubah' : 'Isi tanggal'}</button>}>
        {d.durasi ? <span className="sdl-sumda__mono"><strong>{tgl(d.durasi.mulai)} – {tgl(d.durasi.selesai)}</strong>
          <span className="sdl-sumda__muted"> · {hariDurasi(d.durasi.mulai, d.durasi.selesai)} hari kalender</span></span>
          : <span className="sdl-sumda__muted">Belum diisi</span>}
      </Baris>
    </div>
    <p className="sdl-sumda__rule">PDF maks. 5 MB. Mengganti PDF menyimpan versi baru; versi lama tetap bisa dibuka.</p>

    {dialog?.jenis === 'sph' && <DialogSph p={p} sph={dialog.sph} onClose={() => setDialog(null)} onSaved={ok} />}
    {dialog?.jenis === 'hps' && <DialogHps p={p} nilai={d.hps.nilai} onClose={() => setDialog(null)} onSaved={ok} />}
    {dialog?.jenis === 'durasi' && <DialogDurasi p={p} durasi={d.durasi} onClose={() => setDialog(null)} onSaved={ok} />}
    {preview && <LampiranPreviewR5F15 stored={{ url: `${SUMDA_BASE}/pengadaan/${enc(p.id)}/berkas/${enc(preview.id)}`, name: preview.filename, mime: 'application/pdf' }}
      maxBytes={MAKS_PDF} title={`${preview.filename} (versi ${preview.versi})`} note="Berkas Persiapan paket." onClose={() => setPreview(null)} />}
  </section>
}

function DialogSph({ p, sph, onClose, onSaved }: { p: PaketMini; sph: Sph | null; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ penyedia: sph?.penyedia ?? '', nomor: sph?.nomor ?? '', tanggal: sph?.tanggal ?? hariIniWib(), nilai: sph?.nilai ?? '' })
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV(s => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return
    const nilai = v.nilai.replace(/\D/g, '')
    if ([...v.penyedia.trim()].length < 2) return setError('Nama penyedia wajib diisi.')
    if (!nilai) return setError('Nilai penawaran wajib diisi (angka rupiah).')
    if (file && file.size > MAKS_PDF) return setError('Berkas lebih dari 5 MB.')
    setBusy(true); setError('')
    try {
      const isi = { ...v, nilai }
      if (sph) { await api(`/pengadaan/${enc(p.id)}/sph/${enc(sph.id)}`, 'PATCH', { ...isi, version: p.version }); showToast('SPH diperbarui.'); onSaved(); return }
      const r = await api<{ id: string }>(`/pengadaan/${enc(p.id)}/sph`, 'POST', isi)
      if (file) {
        try { await unggahButir(p.id, 'sph', file, r.id) } catch (err) { showToast(`SPH dicatat, tetapi PDF gagal diunggah: ${(err as Error).message}`, 'error'); onSaved(); return }
      }
      showToast('SPH dicatat.'); onSaved()
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }
  return <Shade onClose={onClose} label={sph ? 'Ubah SPH' : 'Tambah SPH'} busy={busy}>
    <form className="sdl-sumda__form" onSubmit={e => void submit(e)}>
      <header><span className="sdl-progar__eyebrow">{p.nomor}</span><h2>{sph ? 'Ubah SPH' : 'Tambah SPH'}</h2><p>Surat penawaran harga dari satu penyedia.</p></header>
      <div className="sdl-progar__fields sdl-sumda__grid">
        <Field label="Penyedia" wajib wide><input value={v.penyedia} maxLength={200} autoFocus onChange={set('penyedia')} /></Field>
        <Field label="No. surat"><input value={v.nomor} maxLength={100} onChange={set('nomor')} /></Field>
        <Field label="Tanggal surat" wajib><input type="date" min="2000-01-01" max="2100-12-31" value={v.tanggal} onChange={set('tanggal')} /></Field>
        <Field label="Nilai penawaran (Rp)" wajib wide hint={v.nilai.replace(/\D/g, '') ? rupiah(v.nilai.replace(/\D/g, '')) : undefined}>
          <input inputMode="numeric" value={v.nilai} maxLength={20} placeholder="95000000" onChange={set('nilai')} /></Field>
        {!sph && <Field label="PDF SPH (opsional, maks. 5 MB)" wide hint={file ? `${file.name} · ${Math.max(1, Math.round(file.size / 1024))} KB` : 'Bisa diunggah nanti dari tabel.'}>
          <input type="file" accept="application/pdf,.pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} /></Field>}
      </div>
      {error && <p className="sdl-progar__error" role="alert">{error}</p>}
      <footer><button type="button" className="btn" disabled={busy} onClick={onClose}>Batal</button>
        <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Menyimpan…' : sph ? 'Simpan perubahan' : 'Simpan SPH'}</button></footer>
    </form>
  </Shade>
}

function DialogHps({ p, nilai: awal, onClose, onSaved }: { p: PaketMini; nilai: string | null; onClose: () => void; onSaved: () => void }) {
  const [nilai, setNilai] = useState(awal ?? '')
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return
    const n = nilai.replace(/\D/g, '')
    if (!n) return setError('Nilai HPS wajib diisi (angka rupiah).')
    setBusy(true); setError('')
    try { await api(`/pengadaan/${enc(p.id)}/hps`, 'PUT', { nilai: n, version: p.version }); showToast('Nilai HPS disimpan.'); onSaved() }
    catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }
  return <Shade onClose={onClose} label="Nilai HPS" busy={busy}>
    <form className="sdl-sumda__form" onSubmit={e => void submit(e)}>
      <header><span className="sdl-progar__eyebrow">{p.nomor}</span><h2>Nilai HPS</h2><p>Harga perkiraan sendiri. PDF HPS diunggah dari tabel.</p></header>
      <div className="sdl-progar__fields sdl-sumda__grid">
        <Field label="Nilai HPS (Rp)" wajib wide hint={nilai.replace(/\D/g, '') ? rupiah(nilai.replace(/\D/g, '')) : undefined}>
          <input inputMode="numeric" value={nilai} maxLength={20} autoFocus placeholder="96000000" onChange={e => setNilai(e.target.value)} /></Field>
      </div>
      {error && <p className="sdl-progar__error" role="alert">{error}</p>}
      <footer><button type="button" className="btn" disabled={busy} onClick={onClose}>Batal</button><button type="submit" className="btn primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button></footer>
    </form>
  </Shade>
}

function DialogDurasi({ p, durasi, onClose, onSaved }: { p: PaketMini; durasi: { mulai: string; selesai: string } | null; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ mulai: durasi?.mulai ?? hariIniWib(), selesai: durasi?.selesai ?? '' })
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return
    if (!v.mulai || !v.selesai) return setError('Tanggal mulai dan selesai wajib diisi.')
    if (v.selesai < v.mulai) return setError('Tanggal selesai tidak boleh sebelum tanggal mulai.')
    setBusy(true); setError('')
    try { await api(`/pengadaan/${enc(p.id)}/durasi`, 'PUT', { ...v, version: p.version }); showToast('Durasi pengadaan disimpan.'); onSaved() }
    catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }
  return <Shade onClose={onClose} label="Durasi pengadaan" busy={busy}>
    <form className="sdl-sumda__form" onSubmit={e => void submit(e)}>
      <header><span className="sdl-progar__eyebrow">{p.nomor}</span><h2>Durasi pengadaan</h2><p>Rentang tanggal pelaksanaan pengadaan.</p></header>
      <div className="sdl-progar__fields sdl-sumda__grid">
        <Field label="Tanggal mulai" wajib><input type="date" min="2000-01-01" max="2100-12-31" value={v.mulai} autoFocus onChange={e => setV(s => ({ ...s, mulai: e.target.value }))} /></Field>
        <Field label="Tanggal selesai" wajib hint={v.mulai && v.selesai && v.selesai >= v.mulai ? `${hariDurasi(v.mulai, v.selesai)} hari kalender` : undefined}>
          <input type="date" min={v.mulai || '2000-01-01'} max="2100-12-31" value={v.selesai} onChange={e => setV(s => ({ ...s, selesai: e.target.value }))} /></Field>
      </div>
      {error && <p className="sdl-progar__error" role="alert">{error}</p>}
      <footer><button type="button" className="btn" disabled={busy} onClick={onClose}>Batal</button><button type="submit" className="btn primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button></footer>
    </form>
  </Shade>
}
