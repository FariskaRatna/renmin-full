import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { TarikDialog, waktu, ukuran } from './BinfungBersama'
import { ApiError, Shade, TidakTersedia, UUID_RE, makeApi } from '../subbagsumda/SumdaBersama'
import { showToast } from '../umum/UIFeedback'
import '../subbagren/Progar.css'
import '../subbagsumda/SumdaPersonel.css'
import '../subbagsumda/SumdaPengadaan.css'
import './BinfungPerkasatfung.css'
import './BinfungAbk.css'

type Caps = { canRead: boolean; canImpor: boolean; maksUkuran: number; maksKesatuan: number; ambang: number }
type Total = {
  kesatuan?: string
  bebanKerja: number
  jumlahWaktu: number
  jumlahInput: number
  dsp: number
  persentase: number | null
}
type Snapshot = {
  id: string
  judul: string
  sheet: string
  periodeTeks: string
  periodeAwal: string
  periodeAkhir: string
  tahun: number
  jumlahBaris: number
  jumlahKelompok: number
  jumlahPeringatan: number
  jumlahKurang90: number
  total: Total
  filename: string
  size: number
  createdAt: string
  createdByName: string
  ditarik: boolean
  ditarikAt: string | null
  ditarikByName: string
  ditarikAlasan: string
  version: number
}
type Baris = {
  urut: number
  nomor: number | null
  kesatuan: string
  bebanKerja: number
  jumlahWaktu: number
  jumlahInput: number
  dsp: number
  persentase: number | null
  kurang90: boolean
}
type Kurang = { kesatuan: string; kelompok: string; persentase: number; jumlahInput: number; dsp: number }
type Detail = {
  item: Snapshot
  ambang: number
  kelompok: { urut: number; nama: string; subtotal: Total; baris: Baris[] }[]
  kurang90: Kurang[]
}
type Masalah = {
  baris?: number
  kolom?: string
  kode: string
  nilai?: string
  kesatuan?: string
  total?: number
  jumlah?: number
  [k: string]: unknown
}
type Pratinjau = {
  sidik: string
  harap: string
  berkas: { filename: string; size: number }
  sheet: string
  judul: string
  periode: { teks: string; awal: string; akhir: string; tahun: number } | null
  total: Total | null
  kelompok: { urut: number; nama: string; jumlah: number }[]
  baris: unknown[]
  kurang90: Kurang[]
  galat: Masalah[]
  galatTerpotong: boolean
  peringatan: Masalah[]
  peringatanTerpotong: boolean
  pembanding: { id: string; periodeTeks: string } | null
  kesatuanBaru: string[]
  kesatuanHilang: string[]
  duplikat: { id: string; periodeTeks: string; createdAt: string } | null
  bisaDisimpan: boolean
}
export type NavAbk = (o?: { tab?: string; recordID?: string }) => void

const BASE = '/api/v1/subbagbinfung/abk'
const TIDAK_TERSEDIA = 'Modul ABK tidak tersedia di server saat ini.'
const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Permintaan tidak sah. Muat ulang halaman lalu coba lagi.',
  invalid_body: 'Kirim satu berkas saja, tanpa isian lain.',
  not_found: 'Data tidak ditemukan.',
  bukan_xlsx:
    'Berkas tidak bisa dibaca sebagai Excel (.xlsx). Simpan ulang dari Excel sebagai "Excel Workbook" lalu coba lagi.',
  sheet_tidak_ditemukan: 'Sheet yang dipilih tidak ada di berkas ini.',
  kolom_wajib_hilang:
    'Tabel rekap SI ABK tidak ditemukan. Kolom TANGGAL, KESATUAN, JUMLAH BEBAN KERJA, JUMLAH WAKTU, Jumlah penginputan Personil, DSP, dan PERSENTASE harus ada.',
  kolom_ganda: 'Ada judul kolom yang muncul dua kali. Hapus salah satunya lalu coba lagi.',
  terlalu_banyak: 'Berkas berisi terlalu banyak baris (maks. 300 kesatuan).',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Pilih tepat satu berkas.',
  invalid_file_type:
    'Berkas harus Excel .xlsx tanpa makro dan tanpa tautan ke workbook lain (simpan ulang tanpa tautan eksternal). Nama berkas hanya huruf, angka, spasi, titik, koma, tanda hubung, atau kurung.',
  berkas_berubah: 'Berkas berbeda dari yang dipratinjau. Pratinjau ulang sebelum menyimpan.',
  pratinjau_kedaluwarsa: 'Data ABK berubah sejak pratinjau. Pratinjau ulang sebelum menyimpan.',
  berkas_bergalat: 'Berkas masih bergalat. Perbaiki di Excel lalu impor ulang.',
  sudah_diimpor: 'Berkas yang sama persis sudah diimpor.',
  batas_snapshot: 'Batas jumlah impor ABK sudah tercapai. Hubungi admin sistem.',
  sudah_ditarik: 'Hasil impor ini sudah dihapus sebelumnya.',
  version_conflict: 'Data sudah berubah sejak terakhir dimuat. Muat ulang lalu ulangi.',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const MASALAH: Record<string, string> = {
  sel_kosong: 'Sel kosong',
  sel_galat_excel: 'Sel berisi galat Excel (#VALUE!, #N/A, …)',
  angka_tidak_sah: 'Bukan angka yang sah',
  angka_ambigu: 'Angka ambigu (pemisah ribuan?) — tulis tanpa titik ribuan',
  angka_negatif: 'Angka negatif',
  bukan_bulat: 'Harus bilangan bulat',
  teks_tidak_sah: 'Teks diawali =, + atau @ (rumus) tidak diterima',
  teks_terlalu_panjang: 'Teks terlalu panjang',
  kesatuan_ganda: 'Kesatuan muncul lebih dari sekali',
  total_ganda: 'Baris total DENSUS 88 muncul lebih dari sekali',
  total_tidak_ada: 'Baris total DENSUS 88 AT POLRI tidak ditemukan',
  tidak_ada_baris: 'Tidak ada baris kesatuan',
  periode_kosong: 'Kolom TANGGAL (periode) kosong',
  periode_berbeda: 'Periode berbeda antarbaris',
  periode_tidak_sah: 'Periode tidak dikenali (contoh: 2026/1 - 2026/11)',
  skala_persentase: 'Persentase tampaknya berskala 0–100; harus pecahan (0,87)',
  terlalu_banyak_kelompok: 'Terlalu banyak kelompok (maks. 20)',
  persentase_tidak_cocok: 'Persentase berbeda dari penginputan ÷ DSP',
  persentase_kosong: 'Persentase kosong — dihitung dari penginputan ÷ DSP',
  dsp_nol: 'DSP 0 — persentase dikosongkan dan tidak masuk daftar < 90%',
  total_tidak_cocok: 'Total DENSUS 88 berbeda dari jumlah baris',
  periode_lintas_tahun: 'Periode melewati pergantian tahun',
  tahun_judul_berbeda: 'Tahun di judul berbeda dengan tahun periode',
  tanpa_kelompok: 'Ada baris sebelum judul kelompok pertama',
  kelompok_kosong: 'Judul kelompok tanpa baris diabaikan',
  periode_sudah_ada: 'Sudah ada hasil impor dengan periode yang sama (koreksi? hapus yang lama setelah menyimpan)',
}
const KOLOM: Record<string, string> = {
  bebanKerja: 'Jumlah beban kerja',
  jumlahWaktu: 'Jumlah waktu',
  jumlahInput: 'Penginputan',
  dsp: 'DSP',
  persentase: 'Persentase',
  kesatuan: 'Kesatuan',
  tanggal: 'Tanggal',
  kelompok: 'Kelompok',
}
const api = makeApi(ERRORS, TIDAK_TERSEDIA, BASE)
const enc = encodeURIComponent
const kode = (e: unknown) => (e instanceof ApiError ? e.code : '')
const angka = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : n.toLocaleString('id-ID', { maximumFractionDigits: 2 })
const persen = (p: number | null | undefined) =>
  p === null || p === undefined
    ? '—'
    : `${(Math.floor(p * 10000 + 1e-7) / 100).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`

export default function BinfungAbk({
  tab,
  initialID,
  onNavigate,
}: {
  tab?: string
  initialID?: string
  onNavigate: NavAbk
}) {
  const [caps, setCaps] = useState<Caps | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    api<Caps>('/capabilities')
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
        else showToast((e as Error).message, 'error')
      })
  }, [lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>{TIDAK_TERSEDIA}</strong>
          <p>Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.</p>
        </div>
      </section>
    )
  if (!caps)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat…
      </p>
    )
  if (!caps.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Akun ini tidak memegang hak baca ABK.</strong>
          <p>Menu Subbagbinfung lain tetap bisa dibuka dari menu samping.</p>
        </div>
      </section>
    )
  const riwayat = tab === 'riwayat'
  const id = initialID && UUID_RE.test(initialID) ? initialID.toLowerCase() : undefined
  return (
    <section className="sdl-sumda sdl-abk">
      <div className="sdl-abk__tabs" role="tablist" aria-label="Bagian ABK">
        <button
          type="button"
          role="tab"
          aria-selected={!riwayat}
          className={!riwayat ? 'is-aktif' : undefined}
          onClick={() => onNavigate({ recordID: id })}
        >
          Rekap
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={riwayat}
          className={riwayat ? 'is-aktif' : undefined}
          onClick={() => onNavigate({ tab: 'riwayat' })}
        >
          Riwayat impor
        </button>
      </div>
      {riwayat ? (
        <Riwayat caps={caps} onNavigate={onNavigate} onLost={lost} />
      ) : (
        <Rekap caps={caps} id={id} onNavigate={onNavigate} onLost={lost} />
      )}
    </section>
  )
}

function Rekap({ caps, id, onNavigate, onLost }: { caps: Caps; id?: string; onNavigate: NavAbk; onLost: () => void }) {
  const [daftar, setDaftar] = useState<Snapshot[] | null>(null)
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [impor, setImpor] = useState(false)
  const gagal = useCallback(
    (e: unknown) => {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    },
    [onLost],
  )
  const muatDaftar = useCallback(
    () =>
      api<{ items: Snapshot[] }>('/impor?size=100')
        .then((r) => setDaftar(r.items))
        .catch(gagal),
    [gagal],
  )
  useEffect(() => {
    void muatDaftar()
  }, [muatDaftar])
  const pilih = id ?? daftar?.[0]?.id
  useEffect(() => {
    if (!pilih) {
      setD(null)
      return
    }
    setD(null)
    api<Detail>(`/impor/${enc(pilih)}`)
      .then((r) => {
        setD(r)
        setError('')
      })
      .catch(gagal)
  }, [pilih, gagal])
  const perTahun = useMemo(() => {
    const m = new Map<number, Snapshot[]>()
    for (const s of daftar ?? []) m.set(s.tahun, [...(m.get(s.tahun) ?? []), s])
    return [...m.entries()]
  }, [daftar])
  const tombolImpor = caps.canImpor && (
    <button type="button" className="btn primary" onClick={() => setImpor(true)}>
      Impor Excel SI ABK
    </button>
  )
  const dialog = impor && (
    <ImporDialog
      caps={caps}
      onClose={() => setImpor(false)}
      onSaved={(sid) => {
        setImpor(false)
        void muatDaftar()
        onNavigate({ recordID: sid })
      }}
    />
  )
  if (daftar === null)
    return (
      <p className={error ? 'sdl-progar__error' : 'sdl-sumda__muted'} role={error ? 'alert' : undefined}>
        {error || 'Memuat…'}
      </p>
    )
  if (daftar.length === 0 && !id)
    return (
      <>
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Belum ada rekap ABK.</strong>
          <p>
            {caps.canImpor
              ? 'Impor berkas "Rekapitulasi SI ABK" (.xlsx) hasil ekspor SI ABK Presisi.'
              : 'Rekap ABK diimpor oleh Subbagbinfung.'}
          </p>
          {tombolImpor && <p>{tombolImpor}</p>}
        </div>
        {dialog}
      </>
    )
  const s = d?.item
  return (
    <>
      <div className="sdl-sumda__toolbar sdl-abk__pemilih">
        <label>
          <span>Hasil impor</span>
          <select value={pilih ?? ''} onChange={(e) => onNavigate({ recordID: e.target.value })}>
            {s?.ditarik && <option value={s.id}>{s.periodeTeks} (dihapus)</option>}
            {perTahun.map(([th, xs]) => (
              <optgroup key={th} label={String(th)}>
                {xs.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.periodeTeks} · diimpor {waktu(x.createdAt)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        {tombolImpor}
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      {!d || !s ? (
        <p className="sdl-sumda__muted">Memuat…</p>
      ) : (
        <>
          <p className="sdl-abk__meta">
            <strong>{s.judul || 'Rekap ABK'}</strong> · periode <span className="sdl-sumda__mono">{s.periodeTeks}</span>{' '}
            · {s.jumlahBaris} kesatuan · diimpor {waktu(s.createdAt)}
            {s.createdByName && ` oleh ${s.createdByName}`}
            {s.ditarik && <span className="sdl-r5h38__ditarik"> Dihapus</span>}
          </p>
          <div className="panel table-panel">
            <div className="table-scroll">
              <table className="data-table sdl-sumda__table sdl-abk__tabel">
                <caption className="sdl-sumda__sr">Rekap ABK {s.periodeTeks} per kelompok</caption>
                <thead>
                  <tr>
                    <th className="is-num">No</th>
                    <th>Kesatuan</th>
                    <th className="is-num">Jumlah beban kerja</th>
                    <th className="is-num">Jumlah waktu</th>
                    <th className="is-num">Penginputan</th>
                    <th className="is-num">DSP</th>
                    <th className="is-num">Persentase</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="sdl-abk__total">
                    <td />
                    <th scope="row">{s.total.kesatuan || 'DENSUS 88 AT POLRI'}</th>
                    <td className="is-num">{angka(s.total.bebanKerja)}</td>
                    <td className="is-num">{angka(s.total.jumlahWaktu)}</td>
                    <td className="is-num">{angka(s.total.jumlahInput)}</td>
                    <td className="is-num">{angka(s.total.dsp)}</td>
                    <td className="is-num">{persen(s.total.persentase)}</td>
                  </tr>
                </tbody>
                {d.kelompok.map((k) => (
                  <tbody key={k.urut}>
                    <tr className="sdl-abk__kelompok">
                      <th scope="rowgroup" colSpan={2}>
                        {k.nama || 'Tanpa kelompok'}{' '}
                        <span className="sdl-sumda__muted">· {k.baris.length} kesatuan</span>
                      </th>
                      <td className="is-num">{angka(k.subtotal.bebanKerja)}</td>
                      <td className="is-num">{angka(k.subtotal.jumlahWaktu)}</td>
                      <td className="is-num">{angka(k.subtotal.jumlahInput)}</td>
                      <td className="is-num">{angka(k.subtotal.dsp)}</td>
                      <td className="is-num">{persen(k.subtotal.persentase)}</td>
                    </tr>
                    {k.baris.map((b) => (
                      <tr key={b.urut} className={b.kurang90 ? 'is-kurang' : undefined}>
                        <td className="is-num sdl-sumda__mono">{b.nomor ?? ''}</td>
                        <td>{b.kesatuan}</td>
                        <td className="is-num">{angka(b.bebanKerja)}</td>
                        <td className="is-num">{angka(b.jumlahWaktu)}</td>
                        <td className="is-num">{angka(b.jumlahInput)}</td>
                        <td className="is-num">{angka(b.dsp)}</td>
                        <td className="is-num">
                          {persen(b.persentase)}
                          {b.kurang90 && <span className="sdl-sumda__sr"> (di bawah 90%)</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          </div>
          <section className="panel sdl-sumda__block" aria-labelledby="abk-kurang-h">
            <header>
              <h2 id="abk-kurang-h">Kesatuan di bawah 90%</h2>
              <span className="sdl-sumda__muted">{d.kurang90.length} kesatuan · persentase = penginputan ÷ DSP</span>
            </header>
            {d.kurang90.length === 0 ? (
              <p className="sdl-sumda__muted">Semua kesatuan mencapai 90% atau lebih.</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table sdl-sumda__table sdl-abk__tabel">
                  <thead>
                    <tr>
                      <th className="is-num">#</th>
                      <th>Kesatuan</th>
                      <th>Kelompok</th>
                      <th className="is-num">Penginputan / DSP</th>
                      <th className="is-num">Persentase</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.kurang90.map((x, i) => (
                      <tr key={x.kesatuan}>
                        <td className="is-num sdl-sumda__mono">{i + 1}</td>
                        <td>{x.kesatuan}</td>
                        <td>{x.kelompok || '—'}</td>
                        <td className="is-num">
                          {angka(x.jumlahInput)} / {angka(x.dsp)}
                        </td>
                        <td className="is-num">{persen(x.persentase)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
      {dialog}
    </>
  )
}

function Riwayat({ caps, onNavigate, onLost }: { caps: Caps; onNavigate: NavAbk; onLost: () => void }) {
  const [ditarik, setDitarik] = useState(false)
  const [items, setItems] = useState<Snapshot[] | null>(null)
  const [error, setError] = useState('')
  const [hapus, setHapus] = useState<Snapshot | null>(null)
  const [impor, setImpor] = useState(false)
  const load = useCallback(async () => {
    try {
      setItems((await api<{ items: Snapshot[] }>(`/impor?size=100${ditarik ? '&ditarik=1' : ''}`)).items)
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [ditarik, onLost])
  useEffect(() => {
    void load()
  }, [load])
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-r5h38__sakelar">
          <input type="checkbox" checked={ditarik} onChange={(e) => setDitarik(e.target.checked)} /> Tampilkan yang
          dihapus
        </label>
        <span className="sdl-sumda__grow" />
        {caps.canImpor && (
          <button type="button" className="btn primary" onClick={() => setImpor(true)}>
            Impor Excel SI ABK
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
                <th>Periode</th>
                <th>Judul</th>
                <th className="is-num">Kesatuan</th>
                <th className="is-num">&lt; 90%</th>
                <th className="is-num">Diimpor</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items === null ? (
                <tr>
                  <td colSpan={6} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="sdl-sumda__empty">
                    <strong>Belum ada hasil impor.</strong>
                  </td>
                </tr>
              ) : (
                items.map((s) => (
                  <tr key={s.id} className={s.ditarik ? 'is-ditarik' : undefined}>
                    <td>
                      <div className="sdl-r5h38__sel">
                        <span className="sdl-sumda__mono">{s.periodeTeks}</span>
                        {s.ditarik && <span className="sdl-r5h38__ditarik">Dihapus</span>}
                        {s.ditarik && (
                          <p className="sdl-r5h38__alasan">
                            Dihapus {waktu(s.ditarikAt)}
                            {s.ditarikByName && ` oleh ${s.ditarikByName}`}
                            {s.ditarikAlasan ? ` — ${s.ditarikAlasan}` : ''}
                          </p>
                        )}
                      </div>
                    </td>
                    <td>
                      {s.judul || '—'}
                      <small className="sdl-sumda__sub">
                        {s.filename} · {ukuran(s.size)}
                      </small>
                    </td>
                    <td className="is-num sdl-sumda__mono">{s.jumlahBaris}</td>
                    <td className="is-num sdl-sumda__mono">{s.jumlahKurang90}</td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">{waktu(s.createdAt)}</span>
                      {s.createdByName && <small className="sdl-sumda__sub">{s.createdByName}</small>}
                    </td>
                    <td className="sdl-r5h38__aksisel">
                      <span className="sdl-r5h38__aksi">
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Lihat rekap ${s.periodeTeks}`}
                          onClick={() => onNavigate({ recordID: s.id })}
                        >
                          Lihat
                        </button>
                        <a
                          className="btn"
                          href={`${BASE}/impor/${enc(s.id)}/berkas`}
                          download
                          aria-label={`Unduh Excel asli ${s.periodeTeks}`}
                        >
                          Unduh Excel
                        </a>
                        {caps.canImpor && !s.ditarik && (
                          <button
                            type="button"
                            className="btn sdl-progar__danger"
                            aria-label={`Hapus hasil impor ${s.periodeTeks}`}
                            onClick={() => setHapus(s)}
                          >
                            Hapus
                          </button>
                        )}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {hapus && (
        <TarikDialog
          judul="Hapus hasil impor ABK"
          nama={`${hapus.periodeTeks} · diimpor ${waktu(hapus.createdAt)}`}
          kodeMuatUlang={['version_conflict', 'sudah_ditarik', 'not_found']}
          penjelasan={
            'Hasil impor hilang dari rekap, tetapi tidak dimusnahkan: angka dan Excel aslinya tetap tersimpan dan bisa dilihat lewat "Tampilkan yang dihapus".'
          }
          onClose={() => setHapus(null)}
          onGagal={(e) => {
            showToast((e as Error).message, 'error')
            setHapus(null)
            void load()
          }}
          kirim={(alasan) =>
            api(`/impor/${enc(hapus.id)}/hapus`, 'POST', { ...(alasan ? { alasan } : {}), version: hapus.version })
          }
          onSaved={() => {
            showToast('Hasil impor dihapus.')
            setHapus(null)
            void load()
          }}
        />
      )}
      {impor && (
        <ImporDialog
          caps={caps}
          onClose={() => setImpor(false)}
          onSaved={(sid) => {
            setImpor(false)
            onNavigate({ recordID: sid })
          }}
        />
      )}
    </>
  )
}

function ImporDialog({ caps, onClose, onSaved }: { caps: Caps; onClose: () => void; onSaved: (id: string) => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [p, setP] = useState<Pratinjau | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const kirim = async (mode: string) => {
    const fd = new FormData()
    fd.append('file', file!, file!.name.replace(/[^\x20-\x7e]/g, '_'))
    return api<Pratinjau & { item?: Snapshot }>(`/impor?${mode}`, 'POST', fd)
  }
  async function pratinjau(e: FormEvent) {
    e.preventDefault()
    if (busy || !file) return
    if (!/\.xlsx$/i.test(file.name)) return setError('Pilih berkas Excel .xlsx.')
    if (file.size > caps.maksUkuran) return setError('Berkas lebih dari 5 MB.')
    setBusy(true)
    setError('')
    setP(null)
    try {
      setP(await kirim('mode=pratinjau'))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function simpan() {
    if (busy || !p || !file) return
    setBusy(true)
    setError('')
    try {
      const r = await kirim(`mode=simpan&sidik=${p.sidik}&harap=${enc(p.harap)}`)
      showToast(`Rekap ABK ${p.periode?.teks ?? ''} disimpan.`)
      onSaved(r.item!.id)
    } catch (err) {
      setError((err as Error).message)
      if (['pratinjau_kedaluwarsa', 'berkas_berubah'].includes(kode(err))) setP(null)
    } finally {
      setBusy(false)
    }
  }
  const jelas = (m: Masalah) =>
    `${m.baris ? `Baris ${m.baris}` : 'Berkas'}${m.kolom ? ` · ${KOLOM[m.kolom] ?? m.kolom}` : ''}: ${MASALAH[m.kode] ?? m.kode}${m.kesatuan ? ` (${m.kesatuan})` : ''}${m.nilai ? ` — "${m.nilai}"` : ''}${m.total !== undefined ? ` — total ${angka(m.total)}, jumlah baris ${angka(m.jumlah)}` : ''}`
  return (
    <Shade onClose={onClose} label="Impor Excel SI ABK" busy={busy}>
      <form className="sdl-sumda__form sdl-abk__impor" onSubmit={(e) => void pratinjau(e)}>
        <header>
          <span className="sdl-progar__eyebrow">ABK</span>
          <h2>Impor Excel SI ABK</h2>
          <p>
            Berkas "Rekapitulasi SI ABK" (.xlsx, maks. 5 MB) hasil ekspor SI ABK Presisi. Setiap impor disimpan sebagai
            rekap tersendiri.
          </p>
        </header>
        <div className="sdl-progar__fields">
          <label className="sdl-sumda__wide">
            <span>Berkas Excel</span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null)
                setP(null)
                setError('')
              }}
            />
          </label>
        </div>
        {p && (
          <div className="sdl-abk__pratinjau" aria-live="polite">
            <dl className="sdl-sumda__detail">
              <div>
                <dt>Judul</dt>
                <dd>{p.judul || '—'}</dd>
              </div>
              <div>
                <dt>Periode</dt>
                <dd className="sdl-sumda__mono">{p.periode?.teks ?? '—'}</dd>
              </div>
              <div>
                <dt>Sheet</dt>
                <dd>{p.sheet}</dd>
              </div>
              <div>
                <dt>Kesatuan</dt>
                <dd>
                  {p.baris.length} dalam {p.kelompok.length} kelompok (
                  {p.kelompok.map((k) => `${k.nama || 'tanpa kelompok'} ${k.jumlah}`).join(', ')})
                </dd>
              </div>
              {p.total && (
                <div>
                  <dt>Total Densus 88</dt>
                  <dd>
                    {angka(p.total.jumlahInput)} / {angka(p.total.dsp)} · {persen(p.total.persentase)}
                  </dd>
                </div>
              )}
              <div>
                <dt>Di bawah 90%</dt>
                <dd>{p.kurang90.length} kesatuan</dd>
              </div>
            </dl>
            {p.duplikat && (
              <p className="sdl-sumda__notice is-warn">
                Berkas yang sama persis sudah diimpor ({p.duplikat.periodeTeks}, {waktu(p.duplikat.createdAt)}).
              </p>
            )}
            {p.galat.length > 0 && (
              <div className="sdl-abk__masalah is-galat">
                <strong>
                  {p.galat.length}
                  {p.galatTerpotong ? '+' : ''} galat — perbaiki di Excel lalu pratinjau ulang
                </strong>
                <ul>
                  {p.galat.map((m, i) => (
                    <li key={i}>{jelas(m)}</li>
                  ))}
                </ul>
              </div>
            )}
            {p.peringatan.length > 0 && (
              <details className="sdl-abk__masalah">
                <summary>
                  {p.peringatan.length}
                  {p.peringatanTerpotong ? '+' : ''} peringatan (tidak menghalangi simpan)
                </summary>
                <ul>
                  {p.peringatan.map((m, i) => (
                    <li key={i}>{jelas(m)}</li>
                  ))}
                </ul>
              </details>
            )}
            {(p.kesatuanBaru.length > 0 || p.kesatuanHilang.length > 0) && (
              <details className="sdl-abk__masalah">
                <summary>
                  Dibanding rekap {p.pembanding?.periodeTeks}: {p.kesatuanBaru.length} kesatuan baru,{' '}
                  {p.kesatuanHilang.length} tidak ada lagi
                </summary>
                {p.kesatuanBaru.length > 0 && (
                  <p>
                    <b>Baru:</b> {p.kesatuanBaru.join(', ')}
                  </p>
                )}
                {p.kesatuanHilang.length > 0 && (
                  <p>
                    <b>Tidak ada lagi:</b> {p.kesatuanHilang.join(', ')}
                  </p>
                )}
              </details>
            )}
          </div>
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
          {!p || !p.bisaDisimpan ? (
            <button type="submit" className="btn primary" disabled={busy || !file}>
              {busy ? 'Membaca…' : p ? 'Pratinjau ulang' : 'Pratinjau'}
            </button>
          ) : (
            <Fragment>
              <button type="submit" className="btn" disabled={busy}>
                Pratinjau ulang
              </button>
              <button type="button" className="btn primary" disabled={busy} onClick={() => void simpan()}>
                {busy ? 'Menyimpan…' : 'Simpan rekap'}
              </button>
            </Fragment>
          )}
        </footer>
      </form>
    </Shade>
  )
}
