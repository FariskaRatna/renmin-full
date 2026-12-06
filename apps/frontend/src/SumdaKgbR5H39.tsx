import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pager, type PagerState } from './PaginationR5H5'
import { BULAN, TidakTersedia, makeApi, tgl, unduhCsv as unduhCsvSumda, labelNomor } from './SumdaBersama'
import './ProgarR5H11.css'
import './SumdaPersonelR5H27.css'
import './SumdaR5H34.css'
import './SumdaR5H39.css'

/**
 * R5H39: KGB (kenaikan gaji berkala) Subbagsumda. Backend /api/v1/subbagsumda/kgb (Express saja, migrasi 081).
 * Tab Jadwal: KGB berikutnya per personel Aktif, dihitung server dari Master Personel (TMT KGB + MKG); status terlewat /
 * jatuh tempo ≤ 90 hari / akan datang / sudah tercatat / belum ada TMT; tanda notulen: KGB 6 bulan sebelum pensiun.
 * Tab Register (KGB selesai) dan Rekap menyusul setelah tampilan Jadwal disetujui pemilik.
 */

type Status = 'terlewat' | 'jatuh_tempo' | 'akan_datang' | 'tercatat' | 'belum_ada_tmt'
type BarisJadwal = {
  personel: { id: string; nrp: string; nip: string; nama: string; jenis: string; pangkat: string; pangkatLabel: string; bagian: string; version: number }
  tmtKgb: string; mkg: number | null; kgb: string; sisaHari: number | null; status: Status; sudahTercatat: boolean
  menjelangPensiun: boolean; setelahPensiun: boolean; tanggalPensiun: string
  usulan: { tmt: string; mkg: number | null; berikutnya: string; mkgBerikutnya: number | null } | null
}
type Jadwal = { ringkas: Record<Status, number>; items: BarisJadwal[]; total: number; page: number; size: number }
type Hak = { canRead: boolean; canManage: boolean; canImport: boolean; canExport: boolean; ambangHari: number; bulanPensiun: number }

const STATUS: { kode: Status; label: string }[] = [
  { kode: 'terlewat', label: 'Terlewat' }, { kode: 'jatuh_tempo', label: 'Jatuh tempo' }, { kode: 'akan_datang', label: 'Akan datang' },
  { kode: 'tercatat', label: 'Sudah tercatat' }, { kode: 'belum_ada_tmt', label: 'Belum ada TMT' },
]
const LABEL: Record<Status, string> = Object.fromEntries(STATUS.map(s => [s.kode, s.label])) as Record<Status, string>
const KELAS: Record<Status, string> = {
  terlewat: 'sdl-sumda__tahap is-due', jatuh_tempo: 'sdl-sumda__tahap is-h-30', akan_datang: 'sdl-sumda__tahap is-h-60',
  tercatat: 'sdl-sumda__status is-aktif', belum_ada_tmt: 'sdl-sumda__status is-nonaktif',
}
const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  terlalu_banyak: 'Data terlalu banyak untuk diunduh sekaligus.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'KGB tidak tersedia di server saat ini.')
const angka = (n: number) => n.toLocaleString('id-ID')

/** Sisa hari dalam kata: "12 hari lagi", "hari ini", "lewat 30 hari". */
function sisa(n: number | null) {
  if (n === null) return '—'
  if (n === 0) return 'hari ini'
  return n > 0 ? `${angka(n)} hari lagi` : `lewat ${angka(-n)} hari`
}

export default function SumdaKgbR5H39({ tab, onTab }: { tab?: string; onTab: (t: 'jadwal' | 'register' | 'rekap') => void }) {
  const [unavailable, setUnavailable] = useState(false)
  const [hak, setHak] = useState<Hak | null>(null)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    api<Hak>('/kgb/capabilities').then(setHak).catch(e => { if (e instanceof TidakTersedia) lost() })
  }, [lost])
  if (unavailable) return <section className="sdl-sumda"><div className="panel sdl-sumda__notice is-warn" role="alert">
    <strong>KGB tidak tersedia di server saat ini.</strong>
    <p>Layanan ini sedang dialihkan. Data Master Personel tidak terpengaruh; coba lagi beberapa saat lagi.</p>
  </div></section>
  if (hak && !hak.canRead) return <section className="sdl-sumda"><div className="panel sdl-sumda__notice" role="status">
    <strong>Akun ini belum memiliki akses KGB.</strong><p>Hubungi administrator untuk hak baca KGB Subbagsumda.</p>
  </div></section>
  const aktif = tab === 'register' ? 'register' : tab === 'rekap' ? 'rekap' : 'jadwal'
  return <section className="sdl-sumda">
    <nav className="sdl-sumda__tabs" aria-label="Bagian KGB">
      <button type="button" className={aktif === 'jadwal' ? 'is-on' : ''} aria-pressed={aktif === 'jadwal'} onClick={() => onTab('jadwal')}>Jadwal</button>
      <button type="button" className={aktif === 'register' ? 'is-on' : ''} aria-pressed={aktif === 'register'} onClick={() => onTab('register')}>Register KGB selesai</button>
      <button type="button" className={aktif === 'rekap' ? 'is-on' : ''} aria-pressed={aktif === 'rekap'} onClick={() => onTab('rekap')}>Rekap</button>
    </nav>
    {aktif === 'jadwal' ? <JadwalView onLost={lost} hak={hak} />
      : <div className="panel sdl-sumda__notice" role="status"><strong>Bagian ini sedang disiapkan.</strong><p>Tampilan Jadwal ditinjau lebih dulu.</p></div>}
  </section>
}

/* ------------------------------------------------------------- Jadwal */

function JadwalView({ onLost, hak }: { onLost: () => void; hak: Hak | null }) {
  const [status, setStatus] = useState<Status | ''>('')
  const [q, setQ] = useState(''); const [cari, setCari] = useState('')
  const [bulan, setBulan] = useState(''); const [tanda, setTanda] = useState('')
  const [page, setPage] = useState(1); const [size, setSize] = useState(25)
  const [data, setData] = useState<Jadwal | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { const t = setTimeout(() => setCari(q.trim()), 300); return () => clearTimeout(t) }, [q])
  useEffect(() => { setPage(1) }, [status, cari, bulan, tanda, size])
  const saring = useCallback((denganHalaman: boolean) => {
    const p = new URLSearchParams()
    if (denganHalaman) { p.set('page', String(page)); p.set('size', String(size)) }
    if (status) p.set('status', status); if (cari) p.set('q', cari); if (bulan) p.set('bulan', bulan); if (tanda) p.set('tanda', tanda)
    return p
  }, [status, cari, bulan, tanda, page, size])
  const load = useCallback(async () => {
    try { setData(await api<Jadwal>(`/kgb/jadwal?${saring(true)}`)); setError('') }
    catch (e) { if (e instanceof TidakTersedia) onLost(); else setError((e as Error).message) }
  }, [saring, onLost])
  useEffect(() => { void load() }, [load])
  const pager = useMemo(() => ({ total: data?.total ?? 0, size, page, pageCount: Math.max(1, Math.ceil((data?.total ?? 0) / size)), start: (page - 1) * size, setSize, setPage } as PagerState), [data, size, page])
  // Ekspor kgb-jadwal hanya menerima status dan tanda menjelang pensiun (filter lain tidak dikirim).
  async function unduh() {
    setBusy(true)
    const p = new URLSearchParams(); if (status) p.set('status', status); if (tanda === 'menjelang_pensiun') p.set('tanda', tanda)
    try { await unduhCsvSumda('kgb-jadwal', p.size ? `?${p}` : '', ERRORS) } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const r = data?.ringkas
  const ambang = hak?.ambangHari ?? 90
  // Bulan TMT KGB: 6 bulan ke belakang s.d. 18 bulan ke depan (input type=month tidak punya tampilan kosong yang terbaca di Edge).
  const pilihanBulan = useMemo(() => {
    const k = new Date(); const out: { v: string; l: string }[] = []
    for (let i = -6; i <= 18; i++) {
      const d = new Date(k.getFullYear(), k.getMonth() + i, 1)
      out.push({ v: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, l: `${BULAN[d.getMonth()]} ${d.getFullYear()}` })
    }
    return out
  }, [])
  return <>
    <div className="sdl-sumda__tabs sdl-kgb__status" role="group" aria-label="Saring status KGB">
      <button type="button" className={status === '' ? 'is-on' : ''} aria-pressed={status === ''} onClick={() => setStatus('')}>Semua</button>
      {STATUS.map(s => <button key={s.kode} type="button" className={status === s.kode ? 'is-on' : ''} aria-pressed={status === s.kode} onClick={() => setStatus(s.kode)}>
        {s.kode === 'jatuh_tempo' ? `Jatuh tempo ≤ ${ambang} hari` : s.label}<span>{r ? angka(r[s.kode]) : '–'}</span>
      </button>)}
    </div>
    <div className="sdl-sumda__toolbar">
      <label className="sdl-sumda__search"><span className="sdl-sumda__sr">Cari personel</span>
        <input type="search" value={q} maxLength={100} placeholder="Cari nama, NRP, atau NIP" onChange={e => setQ(e.target.value)} /></label>
      <label><span className="sdl-sumda__sr">Bulan TMT KGB</span><select value={bulan} onChange={e => setBulan(e.target.value)}>
        <option value="">Semua bulan</option>{pilihanBulan.map(b => <option key={b.v} value={b.v}>{b.l}</option>)}
      </select></label>
      <label><span className="sdl-sumda__sr">Tanda pensiun</span><select value={tanda} onChange={e => setTanda(e.target.value)}>
        <option value="">Semua personel</option><option value="menjelang_pensiun">KGB menjelang pensiun</option><option value="setelah_pensiun">KGB setelah pensiun</option>
      </select></label>
      <span className="sdl-sumda__grow" />
      {hak?.canExport && <button type="button" className="btn" disabled={busy} onClick={() => void unduh()}>{busy ? 'Mengunduh…' : 'Unduh CSV'}</button>}
    </div>
    {error && <p className="sdl-progar__error" role="alert">{error}</p>}
    <div className="panel table-panel">
      <div className="table-scroll"><table className="data-table sdl-sumda__table sdl-kgb__jadwal">
        <thead><tr><th>Personel</th><th>Pangkat</th><th className="is-num">TMT KGB</th><th className="is-num">MKG</th><th className="is-num">Sisa</th><th>Status</th><th className="is-num">Berikutnya</th></tr></thead>
        <tbody>
          {data === null ? <tr><td colSpan={7} className="sdl-sumda__muted">Memuat…</td></tr>
            : data.items.length === 0 ? <tr><td colSpan={7} className="sdl-sumda__empty"><strong>Tidak ada personel yang cocok.</strong></td></tr>
              : data.items.map(x => <tr key={x.personel.id}>
                <td><div className="sdl-sumda__who"><strong>{x.personel.nama}</strong><span className="sdl-sumda__mono">{labelNomor(x.personel)}{x.personel.bagian ? ` · ${x.personel.bagian}` : ''}</span></div></td>
                <td>{x.personel.pangkatLabel || x.personel.pangkat || '—'}</td>
                <td className="is-num sdl-sumda__mono"><strong>{x.tmtKgb ? tgl(x.tmtKgb) : '—'}</strong></td>
                <td className="is-num sdl-sumda__mono">{x.mkg ?? (x.kgb || '—')}</td>
                <td className={`is-num sdl-sumda__mono${x.status === 'terlewat' ? ' sdl-kgb__lewat' : ''}`}>{x.status === 'tercatat' || x.status === 'belum_ada_tmt' ? '—' : sisa(x.sisaHari)}</td>
                <td><span className={KELAS[x.status]}>{LABEL[x.status]}</span>
                  {x.menjelangPensiun && <span className="sdl-sumda__flag" title={`Pensiun ${tgl(x.tanggalPensiun)}`}>Menjelang pensiun</span>}
                  {x.setelahPensiun && <span className="sdl-sumda__flag" title={`Pensiun ${tgl(x.tanggalPensiun)}`}>Setelah pensiun</span>}</td>
                <td className="is-num sdl-sumda__mono sdl-sumda__muted">{x.usulan ? <>{tgl(x.usulan.berikutnya)}{x.usulan.mkgBerikutnya !== null && <small className="sdl-kgb__mkg">MKG {x.usulan.mkgBerikutnya}</small>}</> : '—'}</td>
              </tr>)}
        </tbody>
      </table></div>
      <Pager pager={pager} label="personel" />
    </div>
    <p className="sdl-sumda__rule">Jadwal dihitung dari kolom TMT KGB dan KGB (MKG) di Master Personel, untuk personel Aktif yang belum mencapai batas
      MKG. "Jatuh tempo" = TMT KGB dalam {ambang} hari ke depan; "Sudah tercatat" = KGB pada TMT itu sudah ada di register.
      KGB berikutnya = TMT + 2 tahun, MKG + 2. Tanda menjelang pensiun: TMT KGB jatuh dalam {hak?.bulanPensiun ?? 6} bulan terakhir sebelum tanggal pensiun.</p>
  </>
}
