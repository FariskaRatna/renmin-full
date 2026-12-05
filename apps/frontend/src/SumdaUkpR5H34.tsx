import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Pager, type PagerState } from './PaginationR5H5'
import { ApiError, SUMDA_BASE, Shade, TidakTersedia, makeApi, tgl } from './SumdaBersama'
import { showToast } from './UIFeedback'
import './ProgarR5H11.css'
import './SumdaPersonelR5H27.css'
import './SumdaR5H34.css'

/**
 * R5H34: Prediksi & Rekap UKP perwira (arah tampilan A "register persis Excel", pemilik 2026-12-04).
 * Tab Prediksi perwira: MDP, MDDP, TMT pangkat berikutnya per perwira Aktif (dihitung server dari Master Personel).
 * Tab Rekap UKP: susunan REKAP JUMLAH UKP — RILL, DSP, ± lalu UKP/PENSIUN/± per tahun; DSP diubah lewat dialog.
 * Backend: /api/v1/subbagsumda/ukp (Express saja, migrasi 077). Rumus baris rekap K17 menunggu konfirmasi pengguna.
 */

type Keterangan = 'ok' | 'tidak_bisa' | 'data_kurang'
type Prediksi = {
  id: string; nrp: string; nama: string; pangkat: string; pangkatLabel: string; pangkatTujuan: string | null; bagian: string
  dikbangAkhir: string; dikum: string; cabang: string | null; dasarMdp: string | null; mdp: string | null; mddp: string | null
  tmtBerikutnya: string | null; tahunBerikutnya: number | null; keterangan: Keterangan; kurang: string[]
}
type Daftar = { items: Prediksi[]; total: number; ringkasan: { ok: number; tidakBisa: number; dataKurang: number }; tahunIni: number }
type BarisRekap = {
  transisi: string; asal: string; tujuan: string; tujuanLabel: string; rill: number; dsp: number | null; dspVersion: number
  selisih: number | null; perTahun: { tahun: number; ukp: number; pensiun: number; selisih: number | null }[]
}
type Rekap = {
  dari: number; tahun: number[]; baris: BarisRekap[]; tahunIni: number; aturan: { kode: string; teks: string }[]
  catatan: { tanpaTanggalLahir: number; lewatUsiaPensiun: number; pensiunBedaKoreksi: number; dataKurangUkp: number; tidakBisaUkp: number }
}

const PANGKAT = ['IPDA', 'IPTU', 'AKP', 'KOMPOL', 'AKBP']
const KET: Record<Keterangan, string> = { ok: 'Bisa', tidak_bisa: 'Tidak bisa', data_kurang: 'Data kurang' }
const CABANG: Record<string, string> = { sespim: 'SESPIM', s2_s3: 'S2 STIK/S3', ptik: 'PTIK/SESPIMMA', dikum_s2: 'Dikum S2', lain: 'Lainnya', semua: '' }
const KURANG: Record<string, string> = { tmtPangkatPerwira: 'TMT pangkat perwira', tmtPangkatTerakhir: 'TMT pangkat terakhir' }
const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  version_conflict: 'DSP sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  terlalu_banyak: 'Data terlalu banyak untuk diunduh sekaligus.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Prediksi & Rekap UKP tidak tersedia di server saat ini.')
const angka = (n: number) => n.toLocaleString('id-ID')
const tanda = (n: number | null) => (n === null ? '—' : n > 0 ? `+${angka(n)}` : n < 0 ? `−${angka(-n)}` : '0')

/** Unduh CSV lewat route ekspor Laporan Sumda (hak laporan.export). */
async function unduhCsv(modul: string, qs: string) {
  const r = await fetch(`${SUMDA_BASE}/laporan/ekspor/${modul}${qs}`, { credentials: 'same-origin', cache: 'no-store' })
  if (!r.ok) {
    const e = (r.headers.get('content-type') ?? '').includes('application/json') ? await r.json().catch(() => ({})) as { error?: string } : {}
    throw Error(ERRORS[e.error ?? ''] ?? `Unduhan gagal (HTTP ${r.status}).`)
  }
  const nama = /filename=([^;]+)/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? `sumda-${modul}.csv`
  const url = URL.createObjectURL(await r.blob())
  const a = document.createElement('a'); a.href = url; a.download = nama; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function useHak(onLost: () => void) {
  const [hak, setHak] = useState<{ dsp: boolean; ekspor: boolean } | null>(null)
  useEffect(() => {
    Promise.all([api<{ canEditDsp?: boolean }>('/personel/capabilities'), api<{ modul: Record<string, boolean> }>('/laporan/capabilities').catch(() => ({ modul: {} as Record<string, boolean> }))])
      .then(([p, l]) => setHak({ dsp: p.canEditDsp === true, ekspor: l.modul['ukp-rekap'] === true }))
      .catch(e => { if (e instanceof TidakTersedia) onLost() })
  }, [onLost])
  return hak
}

export default function SumdaUkpR5H34({ tab, onTab }: { tab?: string; onTab: (t: 'prediksi' | 'rekap') => void }) {
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  const hak = useHak(lost)
  if (unavailable) return <section className="sdl-sumda"><div className="panel sdl-sumda__notice is-warn" role="alert">
    <strong>Prediksi &amp; Rekap UKP tidak tersedia di server saat ini.</strong>
    <p>Layanan ini sedang dialihkan. Data Master Personel tidak terpengaruh; coba lagi beberapa saat lagi.</p>
  </div></section>
  const aktif = tab === 'rekap' ? 'rekap' : 'prediksi'
  return <section className="sdl-sumda">
    <nav className="sdl-sumda__tabs" aria-label="Bagian UKP">
      <button type="button" className={aktif === 'prediksi' ? 'is-on' : ''} aria-pressed={aktif === 'prediksi'} onClick={() => onTab('prediksi')}>Prediksi perwira</button>
      <button type="button" className={aktif === 'rekap' ? 'is-on' : ''} aria-pressed={aktif === 'rekap'} onClick={() => onTab('rekap')}>Rekap UKP</button>
    </nav>
    {aktif === 'prediksi' ? <PrediksiView onLost={lost} ekspor={hak?.ekspor === true} /> : <RekapView onLost={lost} hak={hak} />}
  </section>
}

/* ------------------------------------------------------------- Prediksi */

function PrediksiView({ onLost, ekspor }: { onLost: () => void; ekspor: boolean }) {
  const [pangkat, setPangkat] = useState(''); const [tahun, setTahun] = useState(''); const [ket, setKet] = useState('')
  const [page, setPage] = useState(1); const [size, setSize] = useState(10)
  const [data, setData] = useState<Daftar | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setPage(1) }, [pangkat, tahun, ket, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (pangkat) p.set('pangkat', pangkat); if (tahun) p.set('tahun', tahun); if (ket) p.set('keterangan', ket)
    try { setData(await api<Daftar>(`/ukp?${p}`)); setError('') } catch (e) { if (e instanceof TidakTersedia) onLost(); else setError((e as Error).message) }
  }, [pangkat, tahun, ket, page, size, onLost])
  useEffect(() => { void load() }, [load])
  const pager = useMemo(() => ({ total: data?.total ?? 0, size, page, pageCount: Math.max(1, Math.ceil((data?.total ?? 0) / size)), start: (page - 1) * size, setSize, setPage } as PagerState), [data, size, page])
  const t0 = data?.tahunIni ?? new Date().getFullYear()
  async function unduh() {
    setBusy(true)
    const p = new URLSearchParams(); if (pangkat) p.set('pangkat', pangkat); if (tahun) p.set('tahun', tahun); if (ket) p.set('keterangan', ket)
    try { await unduhCsv('ukp', p.size ? `?${p}` : '') } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const r = data?.ringkasan
  return <>
    <div className="sdl-sumda__toolbar">
      <label><span className="sdl-sumda__sr">Pangkat</span><select value={pangkat} onChange={e => setPangkat(e.target.value)}><option value="">Semua pangkat</option>{PANGKAT.map(x => <option key={x}>{x}</option>)}</select></label>
      <label><span className="sdl-sumda__sr">Tahun naik pangkat</span><select value={tahun} onChange={e => setTahun(e.target.value)}><option value="">Semua tahun</option>{Array.from({ length: 6 }, (_, i) => t0 + i).map(y => <option key={y}>{y}</option>)}</select></label>
      <label><span className="sdl-sumda__sr">Keterangan</span><select value={ket} onChange={e => setKet(e.target.value)}><option value="">Semua keterangan</option>{(Object.keys(KET) as Keterangan[]).map(k => <option key={k} value={k}>{KET[k]}</option>)}</select></label>
      <span className="sdl-sumda__grow" />
      {ekspor && <button type="button" className="btn" disabled={busy} onClick={() => void unduh()}>{busy ? 'Mengunduh…' : 'Unduh CSV'}</button>}
    </div>
    {r && <p className="sdl-ukp__ringkas">Perwira Aktif IPDA–AKBP: <strong>{angka(r.ok)}</strong> bisa diprediksi · <strong>{angka(r.tidakBisa)}</strong> tidak bisa
      {r.dataKurang > 0 && <> · <strong className="is-perhatian">{angka(r.dataKurang)}</strong> data kurang (lengkapi TMT di Master Personel)</>}</p>}
    {error && <p className="sdl-progar__error" role="alert">{error}</p>}
    <div className="panel table-panel">
      <div className="table-scroll"><table className="data-table sdl-sumda__table">
        <thead><tr><th>Personel</th><th>Pangkat</th><th>Dikbang / Dikum</th><th className="is-num">MDP</th><th className="is-num">MDDP</th><th className="is-num">TMT berikutnya</th><th>Keterangan</th></tr></thead>
        <tbody>
          {data === null ? <tr><td colSpan={7} className="sdl-sumda__muted">Memuat…</td></tr>
            : data.items.length === 0 ? <tr><td colSpan={7} className="sdl-sumda__empty"><strong>Tidak ada perwira yang cocok.</strong></td></tr>
              : data.items.map(p => <tr key={p.id}>
                <td><div className="sdl-sumda__who"><strong>{p.nama}</strong><span className="sdl-sumda__mono">{p.nrp}{p.bagian ? ` · ${p.bagian}` : ''}</span></div></td>
                <td>{p.pangkatLabel}{p.pangkatTujuan && <small className="sdl-sumda__muted"> → {p.pangkatTujuan}</small>}</td>
                <td>{p.dikbangAkhir || '—'}<small className="sdl-sumda__muted">{p.dikum ? ` · ${p.dikum}` : ''}{p.cabang && CABANG[p.cabang] ? ` · aturan ${CABANG[p.cabang]}` : ''}</small></td>
                <td className="is-num sdl-sumda__mono">{p.mdp ? tgl(p.mdp) : '—'}</td>
                <td className="is-num sdl-sumda__mono">{p.mddp ? tgl(p.mddp) : '—'}</td>
                <td className="is-num sdl-sumda__mono"><strong>{p.tmtBerikutnya ? tgl(p.tmtBerikutnya) : '—'}</strong></td>
                <td className={p.keterangan === 'ok' ? '' : 'sdl-ukp__ket'}>{KET[p.keterangan]}{p.kurang.length > 0 && <small> ({p.kurang.map(k => KURANG[k] ?? k).join(', ')})</small>}</td>
              </tr>)}
        </tbody>
      </table></div>
      <Pager pager={pager} label="perwira" />
    </div>
    <p className="sdl-sumda__rule">MDP dihitung dari TMT MDS (bila ada) atau TMT pangkat perwira; MDDP dari TMT pangkat terakhir. TMT berikutnya
      mengikuti rumus Excel: Jan–Feb → 1 Januari, Mar–Agu → 1 Juli, Sep–Des → 1 Januari tahun berikutnya. Aturan lengkap ada di tab Rekap UKP.</p>
  </>
}

/* ------------------------------------------------------------- Rekap */

function RekapView({ onLost, hak }: { onLost: () => void; hak: { dsp: boolean; ekspor: boolean } | null }) {
  const [dari, setDari] = useState<number | null>(null)
  const [data, setData] = useState<Rekap | null>(null)
  const [error, setError] = useState('')
  const [dsp, setDsp] = useState(false)
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    try { const d = await api<Rekap>(`/ukp/rekap${dari ? `?dari=${dari}` : ''}`); setData(d); setError('') }
    catch (e) { if (e instanceof TidakTersedia) onLost(); else setError((e as Error).message) }
  }, [dari, onLost])
  useEffect(() => { void load() }, [load])
  async function unduh() {
    setBusy(true)
    try { await unduhCsv('ukp-rekap', data ? `?dari=${data.dari}` : '') } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const c = data?.catatan
  const catatan = c ? [
    c.dataKurangUkp > 0 && `${angka(c.dataKurangUkp)} perwira data kurang (tidak dihitung UKP)`,
    c.tidakBisaUkp > 0 && `${angka(c.tidakBisaUkp)} perwira tidak memenuhi aturan UKP`,
    c.tanpaTanggalLahir > 0 && `${angka(c.tanpaTanggalLahir)} perwira tanpa tanggal lahir (tidak dihitung PENSIUN)`,
    c.lewatUsiaPensiun > 0 && `${angka(c.lewatUsiaPensiun)} perwira Aktif sudah lewat usia 60`,
    c.pensiunBedaKoreksi > 0 && `${angka(c.pensiunBedaKoreksi)} perwira tanggal pensiunnya dikoreksi (PENSIUN rekap tetap lahir + 60)`,
  ].filter(Boolean) as string[] : []
  return <>
    <div className="sdl-sumda__toolbar">
      <label><span>Mulai tahun</span>
        <select value={data?.dari ?? ''} onChange={e => setDari(Number(e.target.value))} disabled={!data}>
          {data && Array.from({ length: 11 }, (_, i) => data.tahunIni + i).map(y => <option key={y}>{y}</option>)}</select></label>
      <span className="sdl-sumda__grow" />
      {hak?.dsp && <button type="button" className="btn" disabled={!data} onClick={() => setDsp(true)}>Ubah DSP</button>}
      {hak?.ekspor && <button type="button" className="btn" disabled={!data || busy} onClick={() => void unduh()}>{busy ? 'Mengunduh…' : 'Unduh CSV'}</button>}
    </div>
    {error && <p className="sdl-progar__error" role="alert">{error}</p>}
    <div className="panel table-panel">
      <div className="table-scroll"><table className="data-table sdl-sumda__table sdl-ukp__rekap">
        <caption className="sdl-sumda__sr">Rekap jumlah UKP per transisi pangkat, {data?.tahun[0]}–{data?.tahun.at(-1)}</caption>
        <thead>
          <tr><th rowSpan={2} scope="col">Transisi</th><th rowSpan={2} scope="col" className="is-num">RILL</th><th rowSpan={2} scope="col" className="is-num">DSP</th><th rowSpan={2} scope="col" className="is-num">+/−</th>
            {data?.tahun.map(y => <th key={y} colSpan={3} scope="colgroup" className="sdl-ukp__tahun">{y}</th>)}</tr>
          <tr>{data?.tahun.map(y => [<th key={`${y}u`} scope="col" className="is-num sdl-ukp__awal">UKP</th>, <th key={`${y}p`} scope="col" className="is-num">Pensiun</th>, <th key={`${y}s`} scope="col" className="is-num">+/−</th>])}</tr>
        </thead>
        <tbody>
          {data === null ? <tr><td colSpan={16} className="sdl-sumda__muted">Memuat…</td></tr>
            : data.baris.map(b => <tr key={b.transisi}>
              <th scope="row">{b.asal} <span className="sdl-sumda__muted" aria-label="ke">→</span> {b.tujuanLabel.toUpperCase()}</th>
              <td className="is-num sdl-sumda__mono">{angka(b.rill)}</td>
              <td className="is-num sdl-sumda__mono">{b.dsp === null ? <span className="sdl-sumda__muted" title="DSP belum diisi">—</span> : angka(b.dsp)}</td>
              <td className="is-num sdl-sumda__mono">{tanda(b.selisih)}</td>
              {b.perTahun.map(t => [
                <td key={`${t.tahun}u`} className="is-num sdl-sumda__mono sdl-ukp__awal">{angka(t.ukp)}</td>,
                <td key={`${t.tahun}p`} className="is-num sdl-sumda__mono">{angka(t.pensiun)}</td>,
                <td key={`${t.tahun}s`} className="is-num sdl-sumda__mono"><strong>{tanda(t.selisih)}</strong></td>,
              ])}
            </tr>)}
        </tbody>
      </table></div>
    </div>
    {data && <div className="sdl-ukp__catatan">
      <p className="sdl-sumda__rule">RILL = perwira Aktif berpangkat tujuan. UKP = perwira pangkat asal yang TMT berikutnya jatuh di tahun itu.
        PENSIUN = perwira pangkat tujuan yang genap 60 tahun di tahun itu. +/− = +/− tahun sebelumnya + UKP − PENSIUN
        <em> (rumus baris ini masih menunggu konfirmasi pengguna)</em>. DSP yang belum diisi membuat +/− kosong.</p>
      {catatan.length > 0 && <ul className="sdl-ukp__daftar">{catatan.map(t => <li key={t}>{t}</li>)}</ul>}
      <details className="sdl-sumda__lipat"><summary>Aturan prediksi yang dipakai (dari rumus Excel)</summary>
        <ul className="sdl-ukp__aturan">{data.aturan.map(a => <li key={a.kode}><span className="sdl-sumda__mono">{a.kode}.</span> {a.teks}</li>)}</ul>
      </details>
    </div>}
    {dsp && data && <DspDialog baris={data.baris} onClose={() => setDsp(false)} onSaved={() => { setDsp(false); showToast('DSP disimpan.'); void load() }} onConflict={() => void load()} />}
  </>
}

function DspDialog({ baris, onClose, onSaved, onConflict }: { baris: BarisRekap[]; onClose: () => void; onSaved: () => void; onConflict: () => void }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(baris.map(b => [b.tujuan, b.dsp === null ? '' : String(b.dsp)])))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ubah = baris.filter(b => v[b.tujuan] !== (b.dsp === null ? '' : String(b.dsp)))
  const salah = ubah.some(b => !/^\d{1,6}$/.test(v[b.tujuan]) || Number(v[b.tujuan]) > 100000)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || ubah.length === 0 || salah) return
    setBusy(true); setError('')
    try {
      await api('/ukp/dsp', 'PUT', { items: ubah.map(b => ({ pangkat: b.tujuan, jumlah: Number(v[b.tujuan]), version: b.dspVersion })) })
      onSaved()
    } catch (err) {
      setError((err as Error).message)
      if (err instanceof ApiError && err.code === 'version_conflict') onConflict()
    } finally { setBusy(false) }
  }
  return <Shade onClose={onClose} label="Ubah DSP" busy={busy}>
    <form className="sdl-sumda__form" onSubmit={e => void submit(e)}>
      <header><span className="sdl-progar__eyebrow">REKAP UKP</span><h2>Ubah DSP</h2>
        <p>Daftar susunan personel per pangkat tujuan. Berlaku sampai diubah lagi; kosong = belum diisi.</p></header>
      <div className="table-scroll"><table className="data-table sdl-sumda__table sdl-ukp__dsp">
        <thead><tr><th>Pangkat</th><th className="is-num">RILL</th><th className="is-num">DSP</th></tr></thead>
        <tbody>{baris.map((b, i) => <tr key={b.tujuan}>
          <th scope="row"><label htmlFor={`dsp-${b.tujuan}`}>{b.tujuanLabel.toUpperCase()}</label></th>
          <td className="is-num sdl-sumda__mono">{angka(b.rill)}</td>
          <td className="is-num"><input id={`dsp-${b.tujuan}`} className="sdl-ukp__angka" inputMode="numeric" value={v[b.tujuan]} maxLength={6} autoFocus={i === 0}
            onChange={e => setV(o => ({ ...o, [b.tujuan]: e.target.value.trim() }))} aria-invalid={ubah.includes(b) && !/^\d{1,6}$/.test(v[b.tujuan])} /></td>
        </tr>)}</tbody>
      </table></div>
      {salah && <p className="sdl-progar__error" role="alert">DSP harus bilangan bulat 0–100.000. Isian yang sudah tersimpan tidak bisa dikosongkan kembali.</p>}
      {error && <p className="sdl-progar__error" role="alert">{error}</p>}
      <footer><button type="button" className="btn" disabled={busy} onClick={onClose}>Batal</button>
        <button type="submit" className="btn primary" disabled={busy || ubah.length === 0 || salah}>{busy ? 'Menyimpan…' : 'Simpan DSP'}</button></footer>
    </form>
  </Shade>
}
