import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, MAKS_PDF, SUMDA_BASE, Shade, TidakTersedia, makeApi, waktu } from './SumdaBersama'
import { confirmDialog, showToast } from '../umum/UIFeedback'
import '../subbagren/Progar.css'
import './SumdaPersonel.css'
import './SumdaAnimoUkp.css'
import './SumdaBelanjaRutin.css'

type Kategori = { kode: string; label: string }
type Opsi = {
  canRead: boolean
  canManage: boolean
  canExport: boolean
  kategori: Kategori[]
  tahun: number[]
  tahunBerjalan: number
  tahunBawaan: number
  maksItem: number
  maksPdf: number
}
type Bulan = { bulan: number; rencana: string; realisasi: string }
type Item = {
  id: string
  tahun: number
  urut: number
  kategori: string
  kategoriLabel: string
  uraian: string
  noKontrak: string
  volume: string | null
  satuan: string
  pagu: string
  nilaiKontrak: string | null
  catatan: string
  bulan: Bulan[]
  totalRpd: string
  totalRealisasi: string
  sisaPagu: string
  melebihiPagu: boolean
  penyerapan: string | null
  kontrak: { filename: string; size: number; uploadedAt: string; uploadedByName: string } | null
  version: number
  createdAt: string
  createdByName: string
  updatedAt: string
  updatedByName: string
}
type Subtotal = {
  jumlah: number
  pagu: string
  nilaiKontrak: string
  totalRpd: string
  totalRealisasi: string
  sisaPagu: string
  penyerapan: string | null
  melebihiPagu: number
  bulan: Bulan[]
}
type Daftar = { tahun: number; items: Item[]; subtotal: Subtotal; jumlah: number }
type Ringkasan = {
  tahun: number
  tahunTersedia: number[]
  tahunBerjalan: number
  jumlahItem: number
  pagu: string
  totalRpd: string
  totalRealisasi: string
  sisaPagu: string
  penyerapan: string | null
  melebihiPagu: number
  perBulan: Bulan[]
  perKategori: { kode: string; label: string; jumlah: number; pagu: string; totalRpd: string; totalRealisasi: string }[]
}
type Tampil = 'rencana' | 'realisasi' | 'keduanya'

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  uraian_ganda: 'Uraian ini sudah ada di tahun yang sama. Gunakan uraian lain atau ubah item yang sudah ada.',
  ada_realisasi:
    'Item yang sudah punya realisasi tidak bisa dihapus. Kosongkan realisasinya lebih dulu bila memang salah catat.',
  batas_item: 'Batas 500 item per tahun tercapai.',
  tahun_wajib: 'Tahun anggaran tidak terbaca dari judul berkas (T.A. NNNN). Pilih tahun lalu periksa ulang.',
  kategori_wajib: 'Pilih kategori untuk setiap item baru sebelum menyimpan.',
  berkas_bergalat: 'Masih ada baris galat. Perbaiki di Excel lalu periksa ulang.',
  tabel_rutin_tidak_ditemukan: 'Tabel "I. BELANJA RUTIN" tidak ditemukan di sheet ini.',
  sheet_tidak_ditemukan: 'Sheet RPD tidak ditemukan. Pilih sheet yang berisi tabel I. BELANJA RUTIN.',
  kolom_wajib_hilang: 'Kolom URAIAN dan PAGU harus ada di baris judul tabel I.',
  kolom_ganda: 'Ada judul kolom yang muncul dua kali. Hapus salah satunya lalu coba lagi.',
  kolom_terlalu_banyak: 'Baris judul berisi terlalu banyak kolom (maks. 64).',
  terlalu_banyak: 'Berkas berisi terlalu banyak baris. Bagi menjadi beberapa berkas.',
  bukan_xlsx: 'Berkas tidak bisa dibaca sebagai Excel (.xlsx). Simpan ulang sebagai "Excel Workbook" lalu coba lagi.',
  berkas_berubah: 'Berkas berbeda dari yang dipratinjau. Periksa ulang berkas sebelum menyimpan.',
  pratinjau_kedaluwarsa: 'Data RPD berubah sejak pratinjau. Periksa ulang berkas sebelum menyimpan.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Pilih tepat satu berkas.',
  invalid_file_type: 'Jenis atau nama berkas tidak sah.',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  not_found: 'Data tidak ditemukan.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Modul Belanja Rutin tidak tersedia di server saat ini.')
const R = '/pengadaan/rutin'
const enc = encodeURIComponent
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const BLN_PANJANG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

function angka(s: string | null | undefined) {
  if (s === null || s === undefined || s === '') return '—'
  try {
    return BigInt(s).toLocaleString('id-ID')
  } catch {
    return '—'
  }
}
const rp = (s: string | null | undefined) => (s === null || s === undefined || s === '' ? '—' : `Rp ${angka(s)}`)
const digit = (s: string) => s.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
const jumlah = (xs: string[]) => xs.reduce((a, x) => a + BigInt(x || '0'), 0n)
const negatif = (s: string) => s.startsWith('-')
const persen = (s: string | null) =>
  s === null ? '—' : `${Number(s).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`
const bulanIni = () =>
  Number(new Intl.DateTimeFormat('en-CA', { month: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date()))

function Sisa({ s }: { s: string }) {
  return negatif(s) ? (
    <span className="sdl-r5h50__lebih">
      {angka(s)}
      <small>melebihi pagu</small>
    </span>
  ) : (
    <>{angka(s)}</>
  )
}

export default function SumdaBelanjaRutin() {
  const [opsi, setOpsi] = useState<Opsi | null>(null)
  const [lost, setLost] = useState(false)
  const onLost = useCallback(() => setLost(true), [])
  const [layar, setLayar] = useState<'rpd' | 'impor'>('rpd')
  const [tahun, setTahun] = useState<number | null>(null)
  const muatOpsi = useCallback(
    () =>
      api<Opsi>(`${R}/opsi`)
        .then((o) => {
          setOpsi(o)
          setTahun((t) => t ?? o.tahunBawaan)
        })
        .catch((e) => {
          if (e instanceof TidakTersedia) onLost()
          else showToast((e as Error).message, 'error')
        }),
    [onLost],
  )
  useEffect(() => {
    void muatOpsi()
  }, [muatOpsi])
  if (lost)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Modul Belanja Rutin tidak tersedia di server saat ini.</strong>
          <p>Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.</p>
        </div>
      </section>
    )
  if (opsi && !opsi.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Akun ini tidak memegang hak baca Pengadaan.</strong>
          <p>Belanja Rutin Pengadaan memakai hak yang sama dengan menu Pengadaan.</p>
        </div>
      </section>
    )
  if (!opsi || tahun === null)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat…
      </p>
    )
  if (layar === 'impor' && opsi.canManage)
    return (
      <ImporRutin
        opsi={opsi}
        tahunAwal={tahun}
        onLost={onLost}
        onBatal={() => setLayar('rpd')}
        onSelesai={(t) => {
          setTahun(t)
          setLayar('rpd')
          void muatOpsi()
        }}
      />
    )
  return (
    <TabelRpd
      opsi={opsi}
      tahun={tahun}
      setTahun={setTahun}
      onLost={onLost}
      onImpor={() => setLayar('impor')}
      onTahunBaru={() => void muatOpsi()}
    />
  )
}

function TabelRpd({
  opsi,
  tahun,
  setTahun,
  onLost,
  onImpor,
  onTahunBaru,
}: {
  opsi: Opsi
  tahun: number
  setTahun: (t: number) => void
  onLost: () => void
  onImpor: () => void
  onTahunBaru: () => void
}) {
  const [kategori, setKategori] = useState('')
  const [qLive, setQLive] = useState('')
  const [q, setQ] = useState('')
  const [tampil, setTampil] = useState<Tampil>('rencana')
  const [data, setData] = useState<Daftar | null>(null)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<Item | 'baru' | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  const filter = useMemo(() => {
    const p = new URLSearchParams({ tahun: String(tahun) })
    if (kategori) p.set('kategori', kategori)
    if (q) p.set('q', q)
    return p
  }, [tahun, kategori, q])
  const muat = useCallback(async () => {
    try {
      setData(await api<Daftar>(`${R}?${filter}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [filter, onLost])
  useEffect(() => {
    void muat()
  }, [muat])

  const daftarTahun = useMemo(
    () => [...new Set([...opsi.tahun, opsi.tahunBerjalan, opsi.tahunBerjalan + 1, tahun])].sort((a, b) => b - a),
    [opsi, tahun],
  )
  const kini = tahun === opsi.tahunBerjalan ? bulanIni() : 0
  const s = data?.subtotal
  const realisasi = tampil !== 'rencana'
  const kolom = 7 + 12 + 1 + (realisasi ? 1 : 0) + 1

  function sel(b: Bulan) {
    if (tampil === 'rencana') return angka(b.rencana)
    if (tampil === 'realisasi') return angka(b.realisasi)
    return (
      <>
        <span>{angka(b.rencana)}</span>
        <span className="sdl-r5h50__z">{angka(b.realisasi)}</span>
      </>
    )
  }

  return (
    <section className="sdl-sumda sdl-r5h50">
      <p className="sdl-sumda__rule">
        <strong>Total RPD</strong> = jumlah rencana 12 bulan · <strong>Sisa pagu</strong> = pagu RKAKL − Total RPD. Item
        yang melebihi pagu tetap disimpan dan ditandai.
      </p>
      <div className="sdl-sumda__toolbar">
        <label>
          <span className="sdl-sumda__sr">Tahun anggaran</span>
          <select value={tahun} onChange={(e) => setTahun(Number(e.target.value))}>
            {daftarTahun.map((t) => (
              <option key={t} value={t}>
                T.A. {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Kategori</span>
          <select value={kategori} onChange={(e) => setKategori(e.target.value)}>
            <option value="">Semua kategori</option>
            {opsi.kategori.map((k) => (
              <option key={k.kode} value={k.kode}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari uraian atau nomor kontrak</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari uraian atau kontrak…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <div className="sdl-r5h50__sakelar" role="group" aria-label="Isi kolom bulan">
          {(['rencana', 'realisasi', 'keduanya'] as Tampil[]).map((t) => (
            <button key={t} type="button" aria-pressed={tampil === t} onClick={() => setTampil(t)}>
              {t === 'rencana' ? 'Rencana' : t === 'realisasi' ? 'Realisasi' : 'Keduanya'}
            </button>
          ))}
        </div>
        <span className="sdl-sumda__grow" />
        {opsi.canExport && (
          <a className="btn" href={`${SUMDA_BASE}${R}/ekspor.csv?${filter}`} download>
            Ekspor CSV
          </a>
        )}
        {opsi.canManage && (
          <button type="button" className="btn" onClick={onImpor}>
            Impor Excel RPD
          </button>
        )}
        {opsi.canManage && (
          <button type="button" className="btn primary" onClick={() => setDialog('baru')}>
            Tambah item
          </button>
        )}
      </div>

      {s && (
        <dl className="sdl-sumda__summary" aria-label={`Ringkasan RPD T.A. ${tahun}`}>
          <div>
            <dt>Pagu RKAKL</dt>
            <dd className="sdl-r5h50__rp">{rp(s.pagu)}</dd>
            <small>
              {s.jumlah} item{kategori || q ? ' sesuai filter' : ''}
            </small>
          </div>
          <div>
            <dt>Total RPD</dt>
            <dd className="sdl-r5h50__rp">{rp(s.totalRpd)}</dd>
            <small>Rencana 12 bulan</small>
          </div>
          <div className={negatif(s.sisaPagu) || s.melebihiPagu ? 'is-attention' : ''}>
            <dt>Sisa pagu</dt>
            <dd className="sdl-r5h50__rp">{rp(s.sisaPagu)}</dd>
            <small>{s.melebihiPagu ? `${s.melebihiPagu} item melebihi pagu` : 'Tidak ada item melebihi pagu'}</small>
          </div>
          <div>
            <dt>Realisasi</dt>
            <dd className="sdl-r5h50__rp">{rp(s.totalRealisasi)}</dd>
            <small>Penyerapan {persen(s.penyerapan)} dari pagu</small>
          </div>
        </dl>
      )}

      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        {tampil === 'keduanya' && (
          <p className="sdl-r5h50__legenda">
            Setiap sel bulan: baris atas <strong>rencana</strong>, baris bawah{' '}
            <span className="sdl-r5h50__z">realisasi</span>.
          </p>
        )}
        <div
          className="table-scroll sdl-r5h50__gulir"
          tabIndex={0}
          aria-label={`Tabel RPD belanja rutin T.A. ${tahun}`}
        >
          <table className="data-table sdl-r5h50__tabel">
            <thead>
              <tr>
                <th scope="col" className="is-no">
                  No
                </th>
                <th scope="col" className="is-uraian">
                  Uraian pengadaan / belanja rutin
                </th>
                <th scope="col">No. kontrak</th>
                <th scope="col" className="is-num">
                  Volume
                </th>
                <th scope="col" className="is-num">
                  Pagu RKAKL (Rp)
                </th>
                <th scope="col" className="is-num">
                  Nilai kontrak (Rp)
                </th>
                <th scope="col">PDF</th>
                {BLN.map((b, i) => (
                  <th
                    key={b}
                    scope="col"
                    className={`is-num${kini === i + 1 ? ' is-kini' : ''}`}
                    aria-current={kini === i + 1 ? 'date' : undefined}
                  >
                    {b}
                  </th>
                ))}
                <th scope="col" className="is-num">
                  Total RPD
                </th>
                {realisasi && (
                  <th scope="col" className="is-num">
                    Total realisasi
                  </th>
                )}
                <th scope="col" className="is-num">
                  Sisa pagu
                </th>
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
                    <strong>
                      {kategori || q ? 'Tidak ada item yang cocok.' : `Belum ada item RPD untuk T.A. ${tahun}.`}
                    </strong>
                    {!kategori && !q && opsi.canManage && <> Tambah item satu per satu atau impor dari Excel RPD.</>}
                  </td>
                </tr>
              ) : (
                data.items.map((it) => (
                  <tr
                    key={it.id}
                    className={`sdl-sumda__click${it.melebihiPagu ? ' is-lebih' : ''}`}
                    tabIndex={0}
                    onClick={() => setDialog(it)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setDialog(it)
                    }}
                  >
                    <td className="is-no sdl-sumda__mono">{it.urut}</td>
                    <th scope="row" className="is-uraian">
                      <strong>{it.uraian}</strong>
                      <small>{it.kategoriLabel}</small>
                    </th>
                    <td className="sdl-sumda__mono">{it.noKontrak || <span className="sdl-sumda__muted">—</span>}</td>
                    <td className="is-num sdl-sumda__mono">
                      {it.volume === null
                        ? '—'
                        : `${Number(it.volume).toLocaleString('id-ID', { maximumFractionDigits: 3 })} ${it.satuan}`}
                    </td>
                    <td className="is-num sdl-sumda__mono">{angka(it.pagu)}</td>
                    <td className="is-num sdl-sumda__mono">{angka(it.nilaiKontrak)}</td>
                    <td>
                      {it.kontrak ? (
                        <span className="sdl-r5h50__pdf" title={it.kontrak.filename}>
                          PDF
                        </span>
                      ) : (
                        <span className="sdl-sumda__muted">—</span>
                      )}
                    </td>
                    {it.bulan.map((b) => (
                      <td
                        key={b.bulan}
                        className={`is-num sdl-sumda__mono${tampil === 'keduanya' ? ' is-dua' : ''}${kini === b.bulan ? ' is-kini' : ''}`}
                      >
                        {sel(b)}
                      </td>
                    ))}
                    <td className="is-num sdl-sumda__mono is-total">{angka(it.totalRpd)}</td>
                    {realisasi && <td className="is-num sdl-sumda__mono is-total">{angka(it.totalRealisasi)}</td>}
                    <td className="is-num sdl-sumda__mono is-total">
                      <Sisa s={it.sisaPagu} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {s && data && data.items.length > 0 && (
              <tfoot>
                <tr>
                  <td className="is-no" />
                  <th scope="row" className="is-uraian">
                    Subtotal
                  </th>
                  <td />
                  <td />
                  <td className="is-num sdl-sumda__mono">{angka(s.pagu)}</td>
                  <td className="is-num sdl-sumda__mono">{angka(s.nilaiKontrak)}</td>
                  <td />
                  {s.bulan.map((b) => (
                    <td
                      key={b.bulan}
                      className={`is-num sdl-sumda__mono${tampil === 'keduanya' ? ' is-dua' : ''}${kini === b.bulan ? ' is-kini' : ''}`}
                    >
                      {sel(b)}
                    </td>
                  ))}
                  <td className="is-num sdl-sumda__mono">{angka(s.totalRpd)}</td>
                  {realisasi && <td className="is-num sdl-sumda__mono">{angka(s.totalRealisasi)}</td>}
                  <td className="is-num sdl-sumda__mono">
                    <Sisa s={s.sisaPagu} />
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
      {dialog && (
        <DialogItem
          opsi={opsi}
          tahun={tahun}
          awal={dialog === 'baru' ? null : dialog}
          onClose={() => setDialog(null)}
          onChanged={() => {
            void muat()
            onTahunBaru()
          }}
        />
      )}
    </section>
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

function isiAwal(it: Item | null) {
  return {
    kategori: it?.kategori ?? '',
    uraian: it?.uraian ?? '',
    noKontrak: it?.noKontrak ?? '',
    volume: it?.volume ?? '',
    satuan: it?.satuan ?? '',
    pagu: it?.pagu ?? '',
    nilaiKontrak: it?.nilaiKontrak ?? '',
    catatan: it?.catatan ?? '',
    urut: it ? String(it.urut) : '',
  }
}
const bulanAwal = (it: Item | null) =>
  (it?.bulan ?? Array.from({ length: 12 }, (_, i) => ({ bulan: i + 1, rencana: '0', realisasi: '0' }))).map((b) => ({
    rencana: b.rencana === '0' ? '' : b.rencana,
    realisasi: b.realisasi === '0' ? '' : b.realisasi,
  }))

function DialogItem({
  opsi,
  tahun,
  awal,
  onClose,
  onChanged,
}: {
  opsi: Opsi
  tahun: number
  awal: Item | null
  onClose: () => void
  onChanged: () => void
}) {
  const [it, setIt] = useState<Item | null>(awal)
  const [v, setV] = useState(() => isiAwal(awal))
  const [bl, setBl] = useState(() => bulanAwal(awal))
  const [busy, setBusy] = useState<'' | 'data' | 'bulan' | 'kontrak' | 'hapus'>('')
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const kelola = opsi.canManage
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const setBulan = (i: number, k: 'rencana' | 'realisasi', x: string) =>
    setBl((s) => s.map((b, j) => (j === i ? { ...b, [k]: digit(x) } : b)))
  const totalR = jumlah(bl.map((b) => b.rencana))
  const totalZ = jumlah(bl.map((b) => b.realisasi))
  const pagu = BigInt(digit(v.pagu) || '0')
  const sisa = pagu - totalR

  function terima(baru: Item) {
    setIt(baru)
    setV(isiAwal(baru))
    setBl(bulanAwal(baru))
    onChanged()
  }
  async function gagal(err: unknown) {
    setError((err as Error).message)
    if (err instanceof ApiError && err.code === 'version_conflict' && it) {
      try {
        const r = await api<{ item: Item }>(`${R}/${enc(it.id)}`)
        setIt(r.item)
        setV(isiAwal(r.item))
        setBl(bulanAwal(r.item))
        onChanged()
      } catch {}
    }
  }
  async function simpanData(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!v.kategori) return setError('Pilih kategori.')
    if ([...v.uraian.trim()].length < 3) return setError('Uraian minimal 3 karakter.')
    if (!digit(v.pagu)) return setError('Pagu RKAKL wajib diisi (angka rupiah).')
    const volume = v.volume.trim().replace(',', '.')
    if (volume && !/^\d{1,11}(\.\d{1,3})?$/.test(volume))
      return setError('Volume berupa angka, paling banyak 3 angka di belakang koma.')
    const urut = v.urut.trim() ? Number(v.urut) : null
    if (urut !== null && (!Number.isInteger(urut) || urut < 1 || urut > 9999)) return setError('Nomor urut 1–9999.')
    setBusy('data')
    setError('')
    const isi = {
      kategori: v.kategori,
      uraian: v.uraian.trim(),
      noKontrak: v.noKontrak.trim(),
      volume: volume || null,
      satuan: v.satuan.trim(),
      pagu: digit(v.pagu),
      nilaiKontrak: digit(v.nilaiKontrak) || null,
      catatan: v.catatan,
      urut,
    }
    try {
      const r = it
        ? await api<{ item: Item }>(`${R}/${enc(it.id)}`, 'PATCH', { ...isi, version: it.version })
        : await api<{ item: Item }>(R, 'POST', { tahun, ...isi })
      showToast(it ? 'Data item disimpan.' : 'Item ditambahkan. Isi rencana per bulan di bawah.')
      terima(r.item)
    } catch (err) {
      await gagal(err)
    } finally {
      setBusy('')
    }
  }
  async function simpanBulan(e: FormEvent) {
    e.preventDefault()
    if (busy || !it) return
    setBusy('bulan')
    setError('')
    try {
      const r = await api<{ item: Item }>(`${R}/${enc(it.id)}/bulan`, 'PUT', {
        version: it.version,
        bulan: bl.map((b, i) => ({ bulan: i + 1, rencana: b.rencana || '0', realisasi: b.realisasi || '0' })),
      })
      showToast('Rencana dan realisasi bulanan disimpan.')
      terima(r.item)
    } catch (err) {
      await gagal(err)
    } finally {
      setBusy('')
    }
  }
  async function unggah(f: File) {
    if (!it || busy) return
    if (f.size > MAKS_PDF) {
      setError('Berkas lebih dari 5 MB.')
      return
    }
    if (
      it.kontrak &&
      !(await confirmDialog(`Ganti kontrak ${it.kontrak.filename} dengan ${f.name}?`, { confirmLabel: 'Ganti' }))
    )
      return
    setBusy('kontrak')
    setError('')
    const fd = new FormData()
    fd.append('file', f, f.name.replace(/[^\x20-\x7e]/g, '_'))
    try {
      const r = await api<{ item: Item }>(`${R}/${enc(it.id)}/kontrak`, 'POST', fd)
      showToast('PDF kontrak diunggah.')
      terima(r.item)
    } catch (err) {
      await gagal(err)
    } finally {
      setBusy('')
      if (fileRef.current) fileRef.current.value = ''
    }
  }
  async function hapusKontrak() {
    if (!it?.kontrak || busy) return
    if (!(await confirmDialog(`Hapus PDF kontrak ${it.kontrak.filename}?`, { confirmLabel: 'Hapus', danger: true })))
      return
    setBusy('kontrak')
    setError('')
    try {
      const r = await api<{ item: Item }>(`${R}/${enc(it.id)}/kontrak`, 'DELETE')
      showToast('PDF kontrak dihapus.')
      terima(r.item)
    } catch (err) {
      await gagal(err)
    } finally {
      setBusy('')
    }
  }
  async function hapusItem() {
    if (!it || busy) return
    if (
      !(await confirmDialog(`Hapus item "${it.uraian}" dari RPD T.A. ${it.tahun}?`, {
        confirmLabel: 'Hapus item',
        danger: true,
      }))
    )
      return
    setBusy('hapus')
    setError('')
    try {
      await api(`${R}/${enc(it.id)}?version=${it.version}`, 'DELETE')
      showToast('Item dihapus.')
      onChanged()
      onClose()
    } catch (err) {
      await gagal(err)
    } finally {
      setBusy('')
    }
  }

  const judul = it ? it.uraian : `Tambah item RPD T.A. ${tahun}`
  const adaRealisasi = it ? it.totalRealisasi !== '0' : false
  return (
    <Shade onClose={onClose} label={judul} busy={Boolean(busy)}>
      <div className="sdl-sumda__form sdl-r5h50__dialog">
        <header>
          <span className="sdl-progar__eyebrow">BELANJA RUTIN · T.A. {it?.tahun ?? tahun}</span>
          <h2>{judul}</h2>
          {it && (
            <p>
              Diperbarui {waktu(it.updatedAt)}
              {it.updatedByName && ` oleh ${it.updatedByName}`}.
            </p>
          )}
        </header>

        <form onSubmit={(e) => void simpanData(e)} aria-label="Data item">
          <fieldset disabled={!kelola} className="sdl-r5h50__set">
            <legend>Data item</legend>
            <div className="sdl-progar__fields sdl-sumda__grid">
              <Field label="Uraian pengadaan / belanja rutin" wajib wide>
                <input value={v.uraian} maxLength={300} autoFocus={!it} onChange={set('uraian')} />
              </Field>
              <Field label="Kategori" wajib>
                <select value={v.kategori} onChange={set('kategori')}>
                  <option value="">— Pilih —</option>
                  {opsi.kategori.map((k) => (
                    <option key={k.kode} value={k.kode}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="No. urut" hint={it ? undefined : 'Kosongkan untuk nomor berikutnya.'}>
                <input inputMode="numeric" value={v.urut} maxLength={4} onChange={set('urut')} />
              </Field>
              <Field label="Pagu RKAKL (Rp)" wajib hint={digit(v.pagu) ? rp(digit(v.pagu)) : undefined}>
                <input inputMode="numeric" value={v.pagu} maxLength={20} onChange={set('pagu')} />
              </Field>
              <Field
                label="Nilai kontrak (Rp)"
                hint={digit(v.nilaiKontrak) ? rp(digit(v.nilaiKontrak)) : 'Kosongkan bila belum berkontrak.'}
              >
                <input inputMode="numeric" value={v.nilaiKontrak} maxLength={20} onChange={set('nilaiKontrak')} />
              </Field>
              <Field label="Volume">
                <input
                  inputMode="decimal"
                  value={v.volume}
                  maxLength={16}
                  placeholder="mis. 18540"
                  onChange={set('volume')}
                />
              </Field>
              <Field label="Satuan">
                <input value={v.satuan} maxLength={20} placeholder="mis. M2, UNIT, OH" onChange={set('satuan')} />
              </Field>
              <Field label="No. kontrak" wide>
                <input value={v.noKontrak} maxLength={100} onChange={set('noKontrak')} />
              </Field>
              <Field label="Catatan" wide>
                <textarea rows={2} maxLength={1000} value={v.catatan} onChange={set('catatan')} />
              </Field>
            </div>
            {kelola && (
              <div className="sdl-r5h50__aksi">
                <button type="submit" className="btn primary" disabled={Boolean(busy)}>
                  {busy === 'data' ? 'Menyimpan…' : it ? 'Simpan data item' : 'Tambah item'}
                </button>
              </div>
            )}
          </fieldset>
        </form>

        {it && (
          <form onSubmit={(e) => void simpanBulan(e)} aria-label="Rencana dan realisasi per bulan">
            <fieldset disabled={!kelola} className="sdl-r5h50__set">
              <legend>Rencana &amp; realisasi per bulan (Rp)</legend>
              <div className="table-scroll">
                <table className="data-table sdl-r5h50__bulan">
                  <thead>
                    <tr>
                      <th scope="col">Bulan</th>
                      <th scope="col" className="is-num">
                        Rencana
                      </th>
                      <th scope="col" className="is-num">
                        Realisasi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {bl.map((b, i) => (
                      <tr key={i}>
                        <th scope="row">{BLN_PANJANG[i]}</th>
                        <td>
                          <input
                            inputMode="numeric"
                            aria-label={`Rencana ${BLN_PANJANG[i]}`}
                            value={b.rencana ? BigInt(b.rencana).toLocaleString('id-ID') : ''}
                            placeholder="0"
                            maxLength={22}
                            onChange={(e) => setBulan(i, 'rencana', e.target.value)}
                          />
                        </td>
                        <td>
                          <input
                            inputMode="numeric"
                            aria-label={`Realisasi ${BLN_PANJANG[i]}`}
                            value={b.realisasi ? BigInt(b.realisasi).toLocaleString('id-ID') : ''}
                            placeholder="0"
                            maxLength={22}
                            onChange={(e) => setBulan(i, 'realisasi', e.target.value)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Total</th>
                      <td className="is-num sdl-sumda__mono">{totalR.toLocaleString('id-ID')}</td>
                      <td className="is-num sdl-sumda__mono">{totalZ.toLocaleString('id-ID')}</td>
                    </tr>
                    <tr>
                      <th scope="row">Sisa pagu</th>
                      <td className="is-num sdl-sumda__mono" colSpan={2}>
                        <Sisa s={sisa.toString()} />
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {kelola && (
                <div className="sdl-r5h50__aksi">
                  <button type="submit" className="btn primary" disabled={Boolean(busy)}>
                    {busy === 'bulan' ? 'Menyimpan…' : 'Simpan per bulan'}
                  </button>
                  <span className="sdl-sumda__muted">Total RPD dan sisa pagu dihitung ulang server saat disimpan.</span>
                </div>
              )}
            </fieldset>
          </form>
        )}

        {it && (
          <section className="sdl-r5h50__set" aria-label="PDF kontrak">
            <h3>
              PDF kontrak <small>opsional, satu per item, maks. 5 MB</small>
            </h3>
            {it.kontrak ? (
              <p className="sdl-r5h50__berkas">
                <a className="sdl-sumda__link" href={`${SUMDA_BASE}${R}/${enc(it.id)}/kontrak`} download>
                  {it.kontrak.filename}
                </a>
                <span className="sdl-sumda__muted">
                  {Math.max(1, Math.round(it.kontrak.size / 1024))} KB · {waktu(it.kontrak.uploadedAt)}
                  {it.kontrak.uploadedByName && ` · ${it.kontrak.uploadedByName}`}
                </span>
              </p>
            ) : (
              <p className="sdl-sumda__muted">Belum ada PDF kontrak.</p>
            )}
            {kelola && (
              <div className="sdl-r5h50__aksi">
                <label className="btn" aria-disabled={Boolean(busy)}>
                  {busy === 'kontrak' ? 'Memproses…' : it.kontrak ? 'Ganti PDF' : 'Unggah PDF'}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    hidden
                    disabled={Boolean(busy)}
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void unggah(f)
                    }}
                  />
                </label>
                {it.kontrak && (
                  <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => void hapusKontrak()}>
                    Hapus PDF
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          {it && kelola && (
            <button
              type="button"
              className="btn danger"
              disabled={Boolean(busy) || adaRealisasi}
              onClick={() => void hapusItem()}
              title={adaRealisasi ? 'Item yang sudah punya realisasi tidak bisa dihapus.' : undefined}
            >
              {busy === 'hapus' ? 'Menghapus…' : 'Hapus item'}
            </button>
          )}
          {it && kelola && adaRealisasi && (
            <span className="sdl-sumda__muted">Tidak bisa dihapus: sudah ada realisasi.</span>
          )}
          <span className="sdl-sumda__grow" />
          <button type="button" className="btn" disabled={Boolean(busy)} onClick={onClose}>
            Tutup
          </button>
        </footer>
      </div>
    </Shade>
  )
}

type BarisImpor = {
  barisExcel: number
  status: 'baru' | 'ubah' | 'sama' | 'galat'
  uraian: string
  kategori: string | null
  kategoriTebakan: string | null
  volumeTeks: string
  volume: string | null
  satuan: string
  pagu: string | null
  nilaiKontrak: string | null
  noKontrak: string
  rencana: string[] | null
  perubahan?: { kolom: string; lama: unknown; baru: unknown }[]
  galat?: { kode: string; kolom?: string }
}
type Pratinjau = {
  sidik: string
  harap: string
  tahun: number
  tahunJudul: number | null
  sheet: string
  sheets: string[]
  kolom: { dikenali: string[]; diabaikan: string[] }
  ringkasan: { baris: number; baru: number; ubah: number; sama: number; galat: number; peringatan: number }
  itemTersimpan: number
  baris: BarisImpor[]
  peringatan: { barisExcel: number | null; kode: string }[]
}
const GALAT: Record<string, string> = {
  uraian_tidak_sah: 'Uraian kosong, terlalu pendek, atau berisi karakter tidak sah',
  nilai_tidak_sah: 'Angka rupiah tidak sah',
  pagu_kosong: 'Pagu RKAKL kosong',
  volume_tidak_sah: 'Volume/satuan tidak terbaca (contoh benar: "18.540 M2", "1 TAHUN")',
  satuan_tidak_sah: 'Satuan tidak sah',
  uraian_ganda_berkas: 'Uraian yang sama muncul lebih dari sekali di berkas',
}
const PERINGATAN: Record<string, string> = {
  tahun_judul_beda: 'Tahun yang dipilih berbeda dengan T.A. di judul berkas',
  subtotal_tidak_ditemukan: 'Baris SUBTOTAL tidak ditemukan; tabel dibaca sampai judul II atau akhir sheet',
  baris_tanpa_nilai: 'Baris tanpa angka dilewati',
  total_rpd_beda: 'TOTAL RPD di berkas berbeda dengan jumlah bulan; yang dipakai jumlah bulan',
  sisa_pagu_beda: 'SISA PAGU di berkas berbeda dengan pagu − Total RPD; yang dipakai hitungan sistem',
  melebihi_pagu: 'Total RPD melebihi pagu (tetap disimpan, ditandai)',
}
const LABEL_KOLOM: Record<string, string> = {
  noKontrak: 'No. kontrak',
  volume: 'Volume',
  satuan: 'Satuan',
  pagu: 'Pagu',
  nilaiKontrak: 'Nilai kontrak',
}
const labelKolom = (k: string) => LABEL_KOLOM[k] ?? (/^b\d+$/.test(k) ? `Rencana ${BLN[Number(k.slice(1)) - 1]}` : k)
const STATUS_IMPOR = { baru: 'Baru', ubah: 'Berubah', sama: 'Sama', galat: 'Galat' } as const
const MAKS_XLSX = 5 * 1024 * 1024

function ImporRutin({
  opsi,
  tahunAwal,
  onSelesai,
  onBatal,
  onLost,
}: {
  opsi: Opsi
  tahunAwal: number
  onSelesai: (tahun: number) => void
  onBatal: () => void
  onLost: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [tahun, setTahun] = useState('')
  const [sheet, setSheet] = useState('')
  const [sheets, setSheets] = useState<string[]>([])
  const [p, setP] = useState<Pratinjau | null>(null)
  const [kat, setKat] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<'' | 'periksa' | 'simpan'>('')
  const [error, setError] = useState('')
  const pilihanTahun = useMemo(
    () => [...new Set([tahunAwal, opsi.tahunBerjalan, opsi.tahunBerjalan + 1, ...opsi.tahun])].sort((a, b) => b - a),
    [opsi, tahunAwal],
  )

  function reset(f: File | null) {
    setFile(f)
    setP(null)
    setError('')
    setKat({})
    if (f && f.size > MAKS_XLSX) setError(ERRORS.file_too_large)
  }
  function gagal(e: unknown) {
    if (e instanceof TidakTersedia) {
      onLost()
      return
    }
    if (e instanceof ApiError && e.code === 'sheet_tidak_ditemukan' && Array.isArray(e.data.sheets)) {
      setSheets(e.data.sheets as string[])
      setSheet('')
    }
    if (e instanceof ApiError && ['berkas_berubah', 'pratinjau_kedaluwarsa'].includes(e.code)) setP(null)
    setError((e as Error).message)
  }
  async function periksa(e: FormEvent) {
    e.preventDefault()
    if (!file || busy || file.size > MAKS_XLSX) return
    setBusy('periksa')
    setError('')
    setP(null)
    const q = new URLSearchParams()
    if (tahun) q.set('tahun', tahun)
    if (sheet) q.set('sheet', sheet)
    const fd = new FormData()
    fd.append('file', file)
    try {
      const r = await api<Pratinjau>(`${R}/impor/pratinjau?${q}`, 'POST', fd)
      setP(r)
      setSheets(r.sheets)
      setSheet(r.sheet)
      setKat(
        Object.fromEntries(
          r.baris.filter((b) => b.status === 'baru').map((b) => [String(b.barisExcel), b.kategori ?? '']),
        ),
      )
    } catch (err) {
      gagal(err)
    } finally {
      setBusy('')
    }
  }
  const tanpaKategori = p ? p.baris.filter((b) => b.status === 'baru' && !kat[String(b.barisExcel)]).length : 0
  const ditulis = p ? p.ringkasan.baru + p.ringkasan.ubah : 0
  async function terapkan() {
    if (!file || !p || busy || tanpaKategori || p.ringkasan.galat) return
    setBusy('simpan')
    setError('')
    const q = new URLSearchParams({ tahun: String(p.tahun), sheet: p.sheet, sidik: p.sidik, harap: p.harap })
    const fd = new FormData()
    fd.append('file', file)
    if (Object.keys(kat).length) fd.append('koreksi', JSON.stringify(kat))
    try {
      const h = await api<{ tahun: number; baru: number; ubah: number; sama: number }>(
        `${R}/impor/terapkan?${q}`,
        'POST',
        fd,
      )
      showToast(`RPD T.A. ${h.tahun} diperbarui: ${h.baru} item baru, ${h.ubah} diperbarui, ${h.sama} sama.`)
      onSelesai(h.tahun)
    } catch (err) {
      gagal(err)
    } finally {
      setBusy('')
    }
  }

  const r = p?.ringkasan
  return (
    <section className="sdl-sumda sdl-impor">
      <div className="sdl-impor__head">
        <button type="button" className="sdl-r5h36__kembali" onClick={onBatal}>
          ← Kembali ke Belanja Rutin Pengadaan
        </button>
      </div>
      <ol className="sdl-impor__steps">
        <li className="panel">
          <h3>
            <span className="sdl-impor__no">1</span> Berkas
          </h3>
          <form className="sdl-impor__berkas" onSubmit={(e) => void periksa(e)}>
            <label>
              <span>Berkas Excel RPD (.xlsx, maks. 5 MB)</span>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => reset(e.target.files?.[0] ?? null)}
              />
            </label>
            <label>
              <span>Tahun anggaran</span>
              <select
                value={tahun}
                onChange={(e) => {
                  setTahun(e.target.value)
                  setP(null)
                }}
              >
                <option value="">Ikuti judul berkas (T.A.)</option>
                {pilihanTahun.map((t) => (
                  <option key={t} value={t}>
                    T.A. {t}
                  </option>
                ))}
              </select>
            </label>
            {sheets.length > 1 && (
              <label>
                <span>Sheet</span>
                <select
                  value={sheet}
                  onChange={(e) => {
                    setSheet(e.target.value)
                    setP(null)
                  }}
                >
                  {!sheet && <option value="">— Pilih sheet —</option>}
                  {sheets.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="submit"
              className="btn primary"
              disabled={!file || Boolean(busy) || (file?.size ?? 0) > MAKS_XLSX}
            >
              {busy === 'periksa' ? 'Memeriksa…' : 'Periksa berkas'}
            </button>
          </form>
          <p className="sdl-sumda__rule">
            Hanya tabel <strong>I. BELANJA RUTIN</strong> yang dibaca (berhenti di SUBTOTAL atau judul II). Kolom bulan
            di berkas dicatat sebagai <strong>rencana</strong>. Item dicocokkan lewat tahun + uraian: yang belum ada
            ditambahkan, yang sudah ada diperbarui (sel kosong tidak menghapus isi lama).{' '}
            <strong>Realisasi yang sudah dicatat tidak pernah diubah oleh impor.</strong>
          </p>
        </li>

        <li className={`panel${p ? '' : ' is-idle'}`}>
          <h3>
            <span className="sdl-impor__no">2</span> Pratinjau {p && <small>belum ada yang tersimpan</small>}
          </h3>
          {error && (
            <p className="sdl-progar__error" role="alert">
              {error}
            </p>
          )}
          {!p && !error && (
            <p className="sdl-sumda__muted">
              Pilih berkas lalu tekan <em>Periksa berkas</em>.
            </p>
          )}
          {p && r && (
            <>
              <dl className="sdl-impor__ringkas" aria-label="Ringkasan pratinjau">
                <div>
                  <dt>Baris item</dt>
                  <dd>{r.baris}</dd>
                </div>
                <div>
                  <dt>Baru</dt>
                  <dd>{r.baru}</dd>
                </div>
                <div>
                  <dt>Berubah</dt>
                  <dd>{r.ubah}</dd>
                </div>
                <div>
                  <dt>Sama</dt>
                  <dd>{r.sama}</dd>
                </div>
                <div className={r.galat ? 'is-attention' : ''}>
                  <dt>Galat</dt>
                  <dd>{r.galat}</dd>
                </div>
                <div className={r.peringatan ? 'is-attention' : ''}>
                  <dt>Peringatan</dt>
                  <dd>{r.peringatan}</dd>
                </div>
              </dl>
              <ul className="sdl-impor__catatan">
                <li>
                  T.A. <strong>{p.tahun}</strong>
                  {p.tahunJudul && p.tahunJudul !== p.tahun ? ` (judul berkas: T.A. ${p.tahunJudul})` : ''}, sheet “
                  {p.sheet}”. Sudah tersimpan untuk tahun ini: {p.itemTersimpan} item.
                </li>
                {p.kolom.diabaikan.length > 0 && <li>Kolom diabaikan: {p.kolom.diabaikan.join(', ')}.</li>}
                {tanpaKategori > 0 && (
                  <li>
                    <strong>{tanpaKategori} item baru belum berkategori</strong> — kategori tidak bisa ditebak dari
                    uraiannya; pilih di tabel.
                  </li>
                )}
              </ul>
              <div className="table-scroll sdl-impor__tabel">
                <table className="data-table sdl-sumda__table sdl-r5h50__pratinjau">
                  <thead>
                    <tr>
                      <th className="is-num">Baris</th>
                      <th>Status</th>
                      <th>Uraian</th>
                      <th>Kategori</th>
                      <th className="is-num">Pagu (Rp)</th>
                      <th className="is-num">Total rencana (Rp)</th>
                      <th>Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.baris.map((b) => {
                      const k = String(b.barisExcel)
                      return (
                        <tr key={k} className={b.status === 'galat' ? 'is-galat' : undefined}>
                          <td className="is-num sdl-sumda__mono">{b.barisExcel}</td>
                          <td>
                            <span className={`sdl-r5h50__st is-${b.status}`}>{STATUS_IMPOR[b.status]}</span>
                          </td>
                          <td>
                            {b.uraian || <span className="sdl-sumda__muted">—</span>}
                            {b.volumeTeks && <small className="sdl-sumda__sub">{b.volumeTeks}</small>}
                          </td>
                          <td>
                            {b.status === 'baru' ? (
                              <select
                                aria-label={`Kategori baris ${k}`}
                                value={kat[k] ?? ''}
                                className={kat[k] ? '' : 'is-kosong'}
                                onChange={(e) => setKat((s) => ({ ...s, [k]: e.target.value }))}
                              >
                                <option value="">— Pilih —</option>
                                {opsi.kategori.map((x) => (
                                  <option key={x.kode} value={x.kode}>
                                    {x.label}
                                  </option>
                                ))}
                              </select>
                            ) : b.kategori ? (
                              (opsi.kategori.find((x) => x.kode === b.kategori)?.label ?? b.kategori)
                            ) : (
                              <span className="sdl-sumda__muted">—</span>
                            )}
                          </td>
                          <td className="is-num sdl-sumda__mono">{angka(b.pagu)}</td>
                          <td className="is-num sdl-sumda__mono">
                            {b.rencana ? jumlah(b.rencana).toLocaleString('id-ID') : '—'}
                          </td>
                          <td className="sdl-r5h50__ket">
                            {b.galat ? (
                              (GALAT[b.galat.kode] ?? b.galat.kode)
                            ) : b.status === 'ubah' && b.perubahan ? (
                              b.perubahan.map((x) => labelKolom(x.kolom)).join(', ')
                            ) : b.status === 'sama' ? (
                              <span className="sdl-sumda__muted">Tidak ada perubahan</span>
                            ) : (
                              ''
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {p.peringatan.length > 0 && (
                <details className="sdl-sumda__lipat">
                  <summary>Peringatan ({p.peringatan.length}) — tidak menghalangi penyimpanan</summary>
                  <ul className="sdl-impor__catatan">
                    {p.peringatan.map((w, i) => (
                      <li key={i}>
                        {w.barisExcel ? (
                          <>
                            Baris <span className="sdl-sumda__mono">{w.barisExcel}</span>:{' '}
                          </>
                        ) : null}
                        {PERINGATAN[w.kode] ?? w.kode}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </li>

        <li className={`panel${p ? '' : ' is-idle'}`}>
          <h3>
            <span className="sdl-impor__no">3</span> Simpan
          </h3>
          <div className="sdl-impor__aksi">
            <button
              type="button"
              className="btn primary"
              disabled={!p || Boolean(busy) || ditulis === 0 || tanpaKategori > 0 || (r?.galat ?? 0) > 0}
              onClick={() => void terapkan()}
            >
              {busy === 'simpan' ? 'Menyimpan…' : `Simpan ${ditulis} item`}
            </button>
            <span className="sdl-sumda__muted">
              {!p
                ? 'Tersedia setelah pratinjau.'
                : r!.galat
                  ? 'Perbaiki baris galat di Excel lalu periksa ulang; berkas bergalat tidak disimpan sebagian.'
                  : tanpaKategori
                    ? 'Pilih kategori untuk semua item baru lebih dulu.'
                    : ditulis === 0
                      ? 'Tidak ada item baru atau berubah.'
                      : 'Semua perubahan disimpan sekaligus, atau tidak sama sekali.'}
            </span>
          </div>
        </li>
      </ol>
    </section>
  )
}

export function BlokBelanjaRutin({ onBuka }: { onBuka: () => void }) {
  const [r, setR] = useState<Ringkasan | null>(null)
  const [keadaan, setKeadaan] = useState<'muat' | 'ok' | 'sembunyi' | 'galat'>('muat')
  useEffect(() => {
    api<Ringkasan>(`${R}/ringkasan`)
      .then((x) => {
        setR(x)
        setKeadaan('ok')
      })
      .catch((e) => {
        setKeadaan(
          e instanceof TidakTersedia || (e instanceof ApiError && e.code === 'access_denied') ? 'sembunyi' : 'galat',
        )
      })
  }, [])
  if (keadaan === 'sembunyi') return null
  const kepala = (
    <header>
      <h2 id="rutin-h">Belanja Rutin Pengadaan{r ? ` · T.A. ${r.tahun}` : ''}</h2>
      <button type="button" className="sdl-sumda__link" onClick={onBuka}>
        Buka Belanja Rutin Pengadaan
      </button>
    </header>
  )
  if (keadaan !== 'ok' || !r)
    return (
      <section className="panel sdl-sumda__block" aria-labelledby="rutin-h">
        {kepala}
        <p
          className={keadaan === 'galat' ? 'sdl-progar__error' : 'sdl-sumda__muted'}
          role={keadaan === 'galat' ? 'alert' : undefined}
        >
          {keadaan === 'galat'
            ? 'Ringkasan Belanja Rutin gagal dimuat. Bagian lain dashboard tidak terpengaruh.'
            : 'Memuat ringkasan Belanja Rutin…'}
        </p>
      </section>
    )
  return (
    <section className="panel sdl-sumda__block" aria-labelledby="rutin-h">
      {kepala}
      {r.jumlahItem === 0 ? (
        <p className="sdl-sumda__muted">Belum ada item RPD untuk T.A. {r.tahun}.</p>
      ) : (
        <>
          <p className="sdl-sumda__rule">
            {r.jumlahItem} item · pagu <strong>{rp(r.pagu)}</strong> · Total RPD {rp(r.totalRpd)} · realisasi{' '}
            {rp(r.totalRealisasi)} (penyerapan {persen(r.penyerapan)})
            {r.melebihiPagu > 0 && (
              <>
                {' '}
                · <span className="sdl-r5h36__alasan">{r.melebihiPagu} item melebihi pagu</span>
              </>
            )}
          </p>
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table sdl-r5h50__ringkas">
              <thead>
                <tr>
                  <th scope="col">Kategori</th>
                  <th scope="col" className="is-num">
                    Item
                  </th>
                  <th scope="col" className="is-num">
                    Pagu (Rp)
                  </th>
                  <th scope="col" className="is-num">
                    Total RPD (Rp)
                  </th>
                  <th scope="col" className="is-num">
                    Realisasi (Rp)
                  </th>
                </tr>
              </thead>
              <tbody>
                {r.perKategori
                  .filter((k) => k.jumlah > 0)
                  .map((k) => (
                    <tr key={k.kode}>
                      <th scope="row">{k.label}</th>
                      <td className="is-num sdl-sumda__mono">{k.jumlah}</td>
                      <td className="is-num sdl-sumda__mono">{angka(k.pagu)}</td>
                      <td className="is-num sdl-sumda__mono">{angka(k.totalRpd)}</td>
                      <td className="is-num sdl-sumda__mono">{angka(k.totalRealisasi)}</td>
                    </tr>
                  ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Jumlah</th>
                  <td className="is-num sdl-sumda__mono">{r.jumlahItem}</td>
                  <td className="is-num sdl-sumda__mono">{angka(r.pagu)}</td>
                  <td className="is-num sdl-sumda__mono">{angka(r.totalRpd)}</td>
                  <td className="is-num sdl-sumda__mono">{angka(r.totalRealisasi)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
