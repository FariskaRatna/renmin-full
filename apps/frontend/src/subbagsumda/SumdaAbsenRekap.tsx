import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react'
import { ApiError, SUMDA_BASE, TidakTersedia, makeApi } from './SumdaBersama'
import { ERRORS_ABSEN } from './SumdaAbsenGalat'
import { showToast } from '../umum/UIFeedback'
import './SumdaAbsenRekap.css'

const api = makeApi(ERRORS_ABSEN, 'Rekap Absen tidak tersedia di server saat ini.')
const enc = encodeURIComponent
type Jenis = 'perbagian' | 'perpangkat' | 'detail' | 'jabatan' | 'polwan'
const JENIS: [Jenis, string][] = [
  ['perbagian', 'Per bagian'],
  ['perpangkat', 'Per pangkat'],
  ['detail', 'Detail'],
  ['jabatan', 'Jabatan'],
  ['polwan', 'Polwan / PNS wanita'],
]
type Kol = { bagDit: number; satgaswil: number; luarStruktur: number; tanpaFormasi: number }
type Arsip = {
  periode: string
  versi: number
  aktif: boolean
  ditutupAt: string
  ditutupOleh: { nama: string }
  baris: number
}
type Respons<T> = {
  jenis: Jenis
  sumber: 'hari_ini' | 'arsip'
  periode: string | null
  versi: number | null
  aktif: boolean | null
  dihitungAt: string
  data: T
}
type DspGol = { golongan: string; label: string; dsp: number | null; version: number }

const BULAN = [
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
export const labelPeriode = (p: string) => `${BULAN[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`
export const waktu = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
const n = (v: number | null | undefined) => (v === null || v === undefined ? '–' : v.toLocaleString('id-ID'))
const sel = (v: number | null | undefined) => (
  <td className={`is-num sdl-sumda__mono${v === 0 ? ' sdl-rekap__nol' : ''}`}>{n(v)}</td>
)
const beda = (v: number | null) => (
  <td className={`is-num sdl-sumda__mono${v !== null && v < 0 ? ' sdl-rekap__kurang' : ''}`}>
    {v === null ? '–' : v > 0 ? `+${n(v)}` : n(v)}
  </td>
)
const pct = (v: number | null) => (
  <td className="is-num sdl-sumda__mono">
    {v === null ? '–' : `${v.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`}
  </td>
)

async function unduh(periode: string, versi: number | null) {
  const q = periode ? `?periode=${enc(periode)}${versi ? `&versi=${versi}` : ''}` : ''
  const r = await fetch(`${SUMDA_BASE}/absen/rekap/unduh${q}`, { credentials: 'same-origin', cache: 'no-store' })
  if (!r.ok) {
    const e = (r.headers.get('content-type') ?? '').includes('application/json')
      ? ((await r.json().catch(() => ({}))) as { error?: string })
      : {}
    throw Error(ERRORS_ABSEN[e.error ?? ''] ?? `Unduhan gagal (HTTP ${r.status}).`)
  }
  const nama = /filename="?([^";]+)"?/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? 'absen-rekap.xlsx'
  const url = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = nama
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function SumdaAbsenRekap({
  kelola,
  periodeAwal,
  onLost,
}: {
  kelola: boolean
  periodeAwal: string
  onLost: () => void
}) {
  const [arsip, setArsip] = useState<Arsip[]>([])
  const [pilihan, setPilihan] = useState(periodeAwal)
  const [jenis, setJenis] = useState<Jenis>('perbagian')
  const [res, setRes] = useState<Respons<unknown> | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [muatUlang, setMuatUlang] = useState(0)
  const [periode, versiStr] = pilihan.split('@')
  const versi = versiStr ? Number(versiStr) : null
  const gagal = useCallback(
    (e: unknown) => {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    },
    [onLost],
  )
  useEffect(() => {
    api<{ items: Arsip[] }>('/absen/tutup-buku')
      .then((d) => setArsip(d.items))
      .catch(gagal)
  }, [gagal])
  useEffect(() => {
    let batal = false
    setRes(null)
    const q = new URLSearchParams({ jenis })
    if (periode) q.set('periode', periode)
    if (versi) q.set('versi', String(versi))
    api<Respons<unknown>>(`/absen/rekap?${q}`)
      .then((d) => {
        if (!batal) {
          setRes(d)
          setError('')
        }
      })
      .catch((e) => {
        if (!batal) {
          if (e instanceof ApiError && e.code === 'arsip_tidak_ada') setPilihan('')
          gagal(e)
        }
      })
    return () => {
      batal = true
    }
  }, [jenis, periode, versi, gagal, muatUlang])
  async function klikUnduh() {
    setBusy(true)
    try {
      await unduh(periode, versi)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const dariArsip = arsip.find((a) => a.periode === periode && (versi ? a.versi === versi : a.aktif))
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-absen__pilih">
          <span className="sdl-sumda__sr">Periode</span>
          <select value={pilihan} onChange={(e) => setPilihan(e.target.value)}>
            <option value="">Hari ini (data berjalan)</option>
            {arsip.map((a) => (
              <option key={`${a.periode}@${a.versi}`} value={a.aktif ? a.periode : `${a.periode}@${a.versi}`}>
                {labelPeriode(a.periode)} · v{a.versi}
                {a.aktif ? '' : ' (diganti)'}
              </option>
            ))}
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" disabled={busy} onClick={() => void klikUnduh()}>
          {busy ? 'Mengunduh…' : periode ? 'Unduh arsip (.xlsx)' : 'Unduh rekap (.xlsx)'}
        </button>
      </div>
      <nav className="sdl-rekap__jenis" aria-label="Jenis rekap">
        {JENIS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={jenis === k ? 'is-on' : ''}
            aria-pressed={jenis === k}
            onClick={() => setJenis(k)}
          >
            {label}
          </button>
        ))}
      </nav>
      <p className="sdl-absen__ringkas" aria-live="polite">
        {!res ? (
          <span>Memuat…</span>
        ) : res.sumber === 'hari_ini' ? (
          <span>
            Dihitung dari nominatif hari ini, <b>{waktu(res.dihitungAt)}</b>. Angka berubah mengikuti Master Personel
            dan formasi.
          </span>
        ) : (
          <span>
            Arsip <b>{labelPeriode(res.periode!)}</b> versi <b>{res.versi}</b>
            {res.aktif ? '' : ' (sudah diganti)'}, ditutup <b>{waktu(res.dihitungAt)}</b>
            {dariArsip && <> oleh {dariArsip.ditutupOleh.nama}</>}. Angka beku, tidak ikut berubah.
          </span>
        )}
      </p>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      {res && res.jenis === jenis && (
        <div className="panel table-panel">
          {jenis === 'perbagian' ? (
            <PerBagian d={res.data as DPerBagian} />
          ) : jenis === 'perpangkat' ? (
            <PerPangkat d={res.data as DPerPangkat} />
          ) : jenis === 'detail' ? (
            <Detail d={res.data as DDetail} />
          ) : jenis === 'jabatan' ? (
            <Jabatan d={res.data as DJabatan} />
          ) : (
            <Polwan d={res.data as DPolwan} />
          )}
        </div>
      )}
      {jenis === 'perpangkat' && !periode && (
        <DspGolongan kelola={kelola} onLost={onLost} onSaved={() => setMuatUlang((x) => x + 1)} />
      )}
      <p className="sdl-sumda__rule">{CATATAN[jenis]}</p>
    </>
  )
}

const CATATAN: Record<Jenis, ReactNode> = {
  perbagian: (
    <>
      Jumlah = personel terisi + lebih dari DSP + di luar formasi di bagian itu. Pinjam di dalam = slot berpersonel yang
      jabatannya memuat kata PENUGASAN; pinjam di luar = personel bagian lain yang ditugaskan ke bagian ini (dikenali
      dari nama, nama singkat, atau alias). Ril = Jumlah − pinjam di dalam. DSP = DSP resmi bagian (diisi di Formasi);
      tanda – berarti belum diisi.
    </>
  ),
  perpangkat: (
    <>
      Kolom kelompok mengikuti kelompok bagian (otomatis dari nama atau diisi di Formasi). DSP per golongan diisi di
      tabel di bawah; persen = ril ÷ DSP.
    </>
  ),
  detail: <>Jumlah personel per bagian menurut pangkat. "Lain" = pangkat di luar daftar Excel (mis. KOMJEN, IV/e).</>,
  jabatan: (
    <>
      Tersedia = slot jabatan bernivelering itu; sisa = slot lowong; pinjam = slot terisi oleh personel berjabatan
      PENUGASAN. Nivelering ditulis bebas di Formasi (III A 1 = IIIA1).
    </>
  ),
  polwan: <>Sumber: tanda Polwan / PNS wanita di Master Personel.</>,
}

type ItemPB = {
  bagianId: string
  nama: string
  kelompok: string
  jumlah: number
  dspResmi: number | null
  selisih: number | null
  pinjamDalam: number | null
  pinjamLuar: number | null
  ril: number | null
  slotFormasi: number | null
  lowong: number | null
}
type DPerBagian = {
  items: ItemPB[]
  tanpaFormasi: { jumlah: number }
  total: Omit<ItemPB, 'bagianId' | 'nama' | 'kelompok'> & { dspKosong: number }
  penugasan: {
    tanpaTujuan: { bagianId: string; jabatan: string; jumlah: number }[]
    tujuanGanda: { bagianId: string; jabatan: string; jumlah: number }[]
  }
}

function Tabel({ judul, children, kelas = '' }: { judul: string; children: ReactNode; kelas?: string }) {
  return (
    <div className="table-scroll">
      <table className={`data-table sdl-sumda__table sdl-rekap__tabel ${kelas}`}>
        <caption className="sdl-sumda__sr">{judul}</caption>
        {children}
      </table>
    </div>
  )
}

function PerBagian({ d }: { d: DPerBagian }) {
  const nama = new Map(d.items.map((i) => [i.bagianId, i.nama]))
  const masalah = [
    ...d.penugasan.tanpaTujuan.map((x) => ({ ...x, jenis: 'tujuan tidak dikenali' })),
    ...d.penugasan.tujuanGanda.map((x) => ({ ...x, jenis: 'tujuan dipakai dua bagian' })),
  ]
  return (
    <>
      <Tabel judul="Rekap per bagian">
        <thead>
          <tr>
            <th scope="col" className="is-num">
              No
            </th>
            <th scope="col" className="sdl-rekap__kepala">
              Bagian
            </th>
            <th scope="col">Kelompok</th>
            <th scope="col" className="is-num">
              Jumlah
            </th>
            <th scope="col" className="is-num">
              DSP
            </th>
            <th scope="col" className="is-num">
              +/−
            </th>
            <th scope="col" className="is-num">
              Pinjam di dalam
            </th>
            <th scope="col" className="is-num">
              Pinjam di luar
            </th>
            <th scope="col" className="is-num">
              Ril
            </th>
            <th scope="col" className="is-num">
              Slot formasi
            </th>
            <th scope="col" className="is-num">
              Lowong
            </th>
          </tr>
        </thead>
        <tbody>
          {d.items.map((i, k) => (
            <tr key={i.bagianId}>
              <td className="is-num sdl-sumda__mono">{k + 1}</td>
              <th scope="row" className="sdl-rekap__kepala">
                {i.nama}
              </th>
              <td>{i.kelompok}</td>
              {sel(i.jumlah)}
              {sel(i.dspResmi)}
              {beda(i.selisih)}
              {sel(i.pinjamDalam)}
              {sel(i.pinjamLuar)}
              {sel(i.ril)}
              {sel(i.slotFormasi)}
              {sel(i.lowong)}
            </tr>
          ))}
          {d.tanpaFormasi.jumlah > 0 && (
            <tr className="sdl-rekap__redup">
              <td />
              <th scope="row" className="sdl-rekap__kepala">
                Tanpa formasi
              </th>
              <td>–</td>
              {sel(d.tanpaFormasi.jumlah)}
              <td colSpan={7} className="sdl-sumda__muted">
                Bagian di Master Personel yang belum ada di formasi.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <td />
            <th scope="row" className="sdl-rekap__kepala">
              Jumlah
            </th>
            <td />
            {sel(d.total.jumlah)}
            {sel(d.total.dspResmi)}
            {beda(d.total.selisih)}
            {sel(d.total.pinjamDalam)}
            {sel(d.total.pinjamLuar)}
            {sel(d.total.ril)}
            {sel(d.total.slotFormasi)}
            {sel(d.total.lowong)}
          </tr>
        </tfoot>
      </Tabel>
      {(d.total.dspKosong > 0 || masalah.length > 0) && (
        <div className="sdl-rekap__catatan">
          {d.total.dspKosong > 0 && (
            <p>{d.total.dspKosong} bagian belum punya DSP resmi; DSP total hanya menjumlah yang sudah diisi.</p>
          )}
          {masalah.length > 0 && (
            <>
              <p>Jabatan penugasan yang tujuannya tidak bisa dipetakan (tambahkan alias di Formasi):</p>
              <ul>
                {masalah.map((m) => (
                  <li key={`${m.bagianId}${m.jabatan}${m.jenis}`}>
                    <b>{m.jabatan}</b> di {nama.get(m.bagianId) ?? '—'} · {m.jumlah} orang · {m.jenis}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </>
  )
}

type BarisPP = Kol & { kode: string; label: string; golongan: string; ril: number }
type GolPP = {
  kode: string
  label: string
  pangkat: string[]
  dsp: number | null
  ril: number
  selisih: number | null
  persen: number | null
}
type DPerPangkat = {
  baris: BarisPP[]
  subtotal: (Kol & { kode: string; label: string; ril: number })[]
  pnsBaris: BarisPP[]
  pns: (Kol & { kode: string; label: string; ril: number })[]
  golongan: GolPP[]
  jumlahPolri: Kol & { ril: number }
  jumlahPns: Kol & { ril: number }
  lain: { polri: Kol & { ril: number }; pns: Kol & { ril: number }; tanpaPangkat: Kol & { ril: number } }
  total: Kol & { ril: number; dsp: number | null; selisih: number | null; persen: number | null }
}

const kol = (x: Kol & { ril: number }) => (
  <>
    {sel(x.bagDit)}
    {sel(x.satgaswil)}
    {sel(x.luarStruktur)}
    {sel(x.tanpaFormasi)}
    {sel(x.ril)}
  </>
)

function PerPangkat({ d }: { d: DPerPangkat }) {
  const golDari = new Map(d.golongan.map((g) => [g.pangkat[0], g]))
  const jml = new Map(d.golongan.map((g) => [g.pangkat[0], g.pangkat.length]))
  const dspSel = (kode: string) => {
    const g = golDari.get(kode)
    if (!g) return null
    const r = jml.get(kode)
    return (
      <>
        {
          <td rowSpan={r} className="is-num sdl-sumda__mono sdl-rekap__gol">
            {n(g.dsp)}
          </td>
        }
        <td
          rowSpan={r}
          className={`is-num sdl-sumda__mono sdl-rekap__gol${g.selisih !== null && g.selisih < 0 ? ' sdl-rekap__kurang' : ''}`}
        >
          {g.selisih === null ? '–' : g.selisih > 0 ? `+${n(g.selisih)}` : n(g.selisih)}
        </td>
        <td rowSpan={r} className="is-num sdl-sumda__mono sdl-rekap__gol">
          {g.persen === null ? '–' : `${g.persen.toLocaleString('id-ID', { minimumFractionDigits: 1 })}%`}
        </td>
      </>
    )
  }
  const bagianGol = (
    subs: DPerPangkat['subtotal'],
    baris: BarisPP[],
    lain: Kol & { ril: number },
    labelLain: string,
    jumlah: Kol & { ril: number },
    labelJumlah: string,
  ) => (
    <>
      {subs.map((s) => (
        <Fragment key={s.kode}>
          <tr className="sdl-rekap__grup">
            <th scope="colgroup" colSpan={9}>
              {s.label}
            </th>
          </tr>
          {baris
            .filter((b) => b.golongan === s.kode)
            .map((b) => (
              <tr key={b.kode}>
                <th scope="row" className="sdl-rekap__kepala">
                  {b.label}
                </th>
                {kol(b)}
                {dspSel(b.kode)}
              </tr>
            ))}
          <tr className="sdl-rekap__sub">
            <th scope="row" className="sdl-rekap__kepala">
              Jumlah {s.label}
            </th>
            {kol(s)}
            <td colSpan={3} />
          </tr>
        </Fragment>
      ))}
      {lain.ril > 0 && (
        <tr className="sdl-rekap__redup">
          <th scope="row" className="sdl-rekap__kepala">
            {labelLain}
          </th>
          {kol(lain)}
          <td colSpan={3} />
        </tr>
      )}
      <tr className="sdl-rekap__sub is-kuat">
        <th scope="row" className="sdl-rekap__kepala">
          {labelJumlah}
        </th>
        {kol(jumlah)}
        <td colSpan={3} />
      </tr>
    </>
  )
  return (
    <Tabel judul="Rekap personel per pangkat">
      <thead>
        <tr>
          <th scope="col" className="sdl-rekap__kepala">
            Pangkat
          </th>
          <th scope="col" className="is-num">
            Bag/Dit
          </th>
          <th scope="col" className="is-num">
            Satgaswil
          </th>
          <th scope="col" className="is-num">
            Luar Struktur
          </th>
          <th scope="col" className="is-num">
            Tanpa formasi
          </th>
          <th scope="col" className="is-num">
            Jumlah ril
          </th>
          <th scope="col" className="is-num">
            DSP
          </th>
          <th scope="col" className="is-num">
            +/−
          </th>
          <th scope="col" className="is-num">
            %
          </th>
        </tr>
      </thead>
      <tbody>
        {bagianGol(d.subtotal, d.baris, d.lain.polri, 'Lain (Polri)', d.jumlahPolri, 'Jumlah Polri')}
        {bagianGol(d.pns, d.pnsBaris, d.lain.pns, 'Lain (PNS)', d.jumlahPns, 'Jumlah PNS')}
        {d.lain.tanpaPangkat.ril > 0 && (
          <tr className="sdl-rekap__redup">
            <th scope="row" className="sdl-rekap__kepala">
              Tanpa pangkat
            </th>
            {kol(d.lain.tanpaPangkat)}
            <td colSpan={3} />
          </tr>
        )}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row" className="sdl-rekap__kepala">
            Total
          </th>
          {kol(d.total)}
          {sel(d.total.dsp)}
          {beda(d.total.selisih)}
          {pct(d.total.persen)}
        </tr>
      </tfoot>
    </Tabel>
  )
}

function DspGolongan({ kelola, onLost, onSaved }: { kelola: boolean; onLost: () => void; onSaved: () => void }) {
  const [items, setItems] = useState<DspGol[] | null>(null)
  const [isi, setIsi] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const muat = useCallback(
    () =>
      api<{ items: DspGol[] }>('/absen/dsp-golongan')
        .then((d) => {
          setItems(d.items)
          setIsi(Object.fromEntries(d.items.map((i) => [i.golongan, i.dsp === null ? '' : String(i.dsp)])))
        })
        .catch((e) => {
          if (e instanceof TidakTersedia) onLost()
          else setError((e as Error).message)
        }),
    [onLost],
  )
  useEffect(() => {
    void muat()
  }, [muat])
  if (!items) return null
  const berubah = items.filter((i) => (isi[i.golongan] === '' ? null : Number(isi[i.golongan])) !== i.dsp)
  async function simpan() {
    setBusy(true)
    setError('')
    try {
      await api('/absen/dsp-golongan', 'PUT', {
        items: berubah.map((i) => ({
          golongan: i.golongan,
          dsp: isi[i.golongan] === '' ? null : Number(isi[i.golongan]),
          version: i.version,
        })),
      })
      showToast('DSP golongan disimpan.')
      await muat()
      onSaved()
    } catch (e) {
      if (e instanceof ApiError && e.code === 'version_conflict') {
        showToast(e.message)
        await muat()
      } else setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="panel sdl-rekap__dsp" aria-labelledby="dsp-gol-judul">
      <header>
        <h3 id="dsp-gol-judul">DSP per golongan</h3>
        <p>
          {kelola
            ? 'Angka DSP resmi per golongan. Kosongkan bila belum ada. Berlaku untuk rekap hari ini; arsip yang sudah ditutup tidak berubah.'
            : 'Angka DSP resmi per golongan (diisi pengelola Absen).'}
        </p>
      </header>
      <div className="sdl-rekap__dsp-isi">
        {items.map((i) => (
          <label key={i.golongan}>
            <span>{i.label}</span>
            {kelola ? (
              <input
                inputMode="numeric"
                autoComplete="off"
                name={`dsp-${i.golongan}`}
                maxLength={5}
                value={isi[i.golongan] ?? ''}
                disabled={busy}
                aria-label={`DSP ${i.label}`}
                onChange={(e) => setIsi((s) => ({ ...s, [i.golongan]: e.target.value.replace(/\D/g, '') }))}
              />
            ) : (
              <b className="sdl-sumda__mono">{n(i.dsp)}</b>
            )}
          </label>
        ))}
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      {kelola && (
        <footer>
          <button
            type="button"
            className="btn primary"
            disabled={busy || berubah.length === 0}
            onClick={() => void simpan()}
          >
            {busy ? 'Menyimpan…' : berubah.length ? `Simpan ${berubah.length} perubahan` : 'Simpan'}
          </button>
        </footer>
      )}
    </section>
  )
}

type IsiDetail = {
  n: Record<string, number>
  subtotal: Record<string, number>
  polri: number
  pns: number
  lainPolri: number
  lainPns: number
  tanpaPangkat: number
  total: number
}
type DDetail = {
  kolom: { kode: string; label: string; kelompok: string }[]
  items: (IsiDetail & { bagianId: string; nama: string })[]
  tanpaFormasi: IsiDetail
  total: IsiDetail
}
const SUB_POLRI = [
  ['TAMTAMA', 'Tamtama'],
  ['BINTARA', 'Bintara'],
  ['PAMA', 'Pama'],
  ['PAMEN', 'Pamen'],
  ['PATI', 'Pati'],
]
const SUB_PNS = [
  ['PNS_I', 'Gol I'],
  ['PNS_II', 'Gol II'],
  ['PNS_III', 'Gol III'],
  ['PNS_IV', 'Gol IV'],
]

function Detail({ d }: { d: DDetail }) {
  const [rinci, setRinci] = useState(false)
  const polri = d.kolom.filter((k) => !k.kelompok.startsWith('PNS'))
  const pns = d.kolom.filter((k) => k.kelompok.startsWith('PNS'))
  const baris = (nama: string, x: IsiDetail, kunci: string, kelas = '') => (
    <tr key={kunci} className={kelas}>
      <th scope="row" className="sdl-rekap__kepala">
        {nama}
      </th>
      {rinci
        ? polri.map((k) => <Fragment key={k.kode}>{sel(x.n[k.kode])}</Fragment>)
        : SUB_POLRI.map(([k]) => <Fragment key={k}>{sel(x.subtotal[k])}</Fragment>)}
      {sel(x.lainPolri)}
      <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(x.polri)}</td>
      {rinci
        ? pns.map((k) => <Fragment key={k.kode}>{sel(x.n[k.kode])}</Fragment>)
        : SUB_PNS.map(([k]) => <Fragment key={k}>{sel(x.subtotal[k])}</Fragment>)}
      {sel(x.lainPns)}
      <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(x.pns)}</td>
      {sel(x.tanpaPangkat)}
      <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(x.total)}</td>
    </tr>
  )
  return (
    <>
      <div className="sdl-rekap__alat">
        <label className="sdl-rekap__cek">
          <input type="checkbox" checked={rinci} onChange={(e) => setRinci(e.target.checked)} /> Tampilkan per pangkat
          (36 kolom)
        </label>
      </div>
      <Tabel judul="Rekap detail personel" kelas="is-lebar">
        <thead>
          <tr>
            <th scope="col" className="sdl-rekap__kepala">
              Bagian
            </th>
            {(rinci ? polri.map((k) => [k.kode, k.label]) : SUB_POLRI).map(([k, l]) => (
              <th key={k} scope="col" className="is-num">
                {l}
              </th>
            ))}
            <th scope="col" className="is-num">
              Lain
            </th>
            <th scope="col" className="is-num">
              Polri
            </th>
            {(rinci ? pns.map((k) => [k.kode, k.label.split(' / ')[1] ?? k.label]) : SUB_PNS).map(([k, l]) => (
              <th key={k} scope="col" className="is-num">
                {l}
              </th>
            ))}
            <th scope="col" className="is-num">
              Lain
            </th>
            <th scope="col" className="is-num">
              PNS
            </th>
            <th scope="col" className="is-num">
              Tanpa pangkat
            </th>
            <th scope="col" className="is-num">
              Polri + PNS
            </th>
          </tr>
        </thead>
        <tbody>
          {d.items.map((i) => baris(i.nama, i, i.bagianId))}
          {d.tanpaFormasi.total > 0 && baris('Tanpa formasi', d.tanpaFormasi, 'tanpa', 'sdl-rekap__redup')}
        </tbody>
        <tfoot>{baris('Jumlah', d.total, 'total')}</tfoot>
      </Tabel>
    </>
  )
}

type TSP = { tersedia: number; sisa: number; pinjam?: number }
type DJabatan = {
  nivelering: string[]
  grup: { label: string; nivelering: string[] }[]
  pinjamMulai: string
  items: { bagianId: string; nama: string; n: Record<string, TSP>; lain: TSP; total: TSP }[]
  total: { n: Record<string, TSP>; lain: TSP; total: TSP }
}

function Jabatan({ d }: { d: DJabatan }) {
  const mulai = d.nivelering.indexOf(d.pinjamMulai)
  const sub = (k: string) => (d.nivelering.indexOf(k) >= mulai ? ['T', 'S', 'P'] : ['T', 'S'])
  const baris = (nama: string, x: { n: Record<string, TSP>; lain: TSP; total: TSP }, kunci: string) => (
    <tr key={kunci}>
      <th scope="row" className="sdl-rekap__kepala">
        {nama}
      </th>
      {d.nivelering.map((k) => (
        <Fragment key={k}>
          {sel(x.n[k].tersedia)}
          {sel(x.n[k].sisa)}
          {sub(k).length === 3 && sel(x.n[k].pinjam)}
        </Fragment>
      ))}
      {sel(x.lain.tersedia)}
      {sel(x.lain.sisa)}
      <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(x.total.tersedia)}</td>
      <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(x.total.sisa)}</td>
    </tr>
  )
  return (
    <>
      {d.items.length === 0 && (
        <p className="sdl-sumda__empty">
          <strong>Belum ada slot bernivelering yang dikenali.</strong>
          <span>Isi kolom Nivelering jabatan di Formasi (mis. IIIA1, IVB).</span>
        </p>
      )}
      <Tabel judul="Rekap ketersediaan jabatan berdasarkan golongan" kelas="is-lebar">
        <thead>
          <tr>
            <th scope="col" rowSpan={3} className="sdl-rekap__kepala">
              Bagian
            </th>
            {d.grup.map((g) => (
              <th
                key={g.label}
                scope="colgroup"
                className="sdl-rekap__gruphead"
                colSpan={g.nivelering.reduce((s, k) => s + sub(k).length, 0)}
              >
                {g.label}
              </th>
            ))}
            <th scope="colgroup" colSpan={2} rowSpan={2} className="sdl-rekap__gruphead">
              Lain
            </th>
            <th scope="colgroup" colSpan={2} rowSpan={2} className="sdl-rekap__gruphead">
              Total
            </th>
          </tr>
          <tr>
            {d.nivelering.map((k) => (
              <th key={k} scope="colgroup" colSpan={sub(k).length} className="sdl-sumda__mono">
                {k}
              </th>
            ))}
          </tr>
          <tr>
            {d.nivelering.map((k) =>
              sub(k).map((s) => (
                <th
                  key={k + s}
                  scope="col"
                  className="is-num"
                  title={s === 'T' ? 'Tersedia' : s === 'S' ? 'Sisa (lowong)' : 'Pinjam jabatan'}
                >
                  {s}
                </th>
              )),
            )}
            <th scope="col" className="is-num" title="Tersedia">
              T
            </th>
            <th scope="col" className="is-num" title="Sisa (lowong)">
              S
            </th>
            <th scope="col" className="is-num" title="Tersedia">
              T
            </th>
            <th scope="col" className="is-num" title="Sisa (lowong)">
              S
            </th>
          </tr>
        </thead>
        <tbody>{d.items.map((i) => baris(i.nama, i, i.bagianId))}</tbody>
        <tfoot>{baris('Total', d.total, 'total')}</tfoot>
      </Tabel>
      <p className="sdl-rekap__legenda">
        T = tersedia · S = sisa (lowong) · P = pinjam jabatan (mulai {d.pinjamMulai})
      </p>
    </>
  )
}

type DPolwan = {
  pangkat: (Kol & { kode: string; label: string; jumlah: number })[]
  lain: Kol & { jumlah: number }
  items: {
    bagianId: string | null
    nama: string
    kelompok: string | null
    polwan: number
    pnsWanita: number
    jumlah: number
  }[]
  total: { polwan: number; pnsWanita: number; jumlah: number }
}

function Polwan({ d }: { d: DPolwan }) {
  const ada = d.pangkat.filter((p) => p.jumlah > 0)
  const kp = (x: Kol & { jumlah: number }) => (
    <>
      {sel(x.bagDit)}
      {sel(x.satgaswil)}
      {sel(x.luarStruktur)}
      {sel(x.tanpaFormasi)}
      <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(x.jumlah)}</td>
    </>
  )
  return (
    <div className="sdl-rekap__dua">
      <Tabel judul="Rekap Polwan dan PNS wanita per pangkat">
        <thead>
          <tr>
            <th scope="col" className="sdl-rekap__kepala">
              Pangkat
            </th>
            <th scope="col" className="is-num">
              Bag/Dit
            </th>
            <th scope="col" className="is-num">
              Satgaswil
            </th>
            <th scope="col" className="is-num">
              Luar Struktur
            </th>
            <th scope="col" className="is-num">
              Tanpa formasi
            </th>
            <th scope="col" className="is-num">
              Jumlah
            </th>
          </tr>
        </thead>
        <tbody>
          {ada.length === 0 && d.lain.jumlah === 0 ? (
            <tr>
              <td colSpan={6} className="sdl-sumda__muted">
                Tidak ada personel bertanda Polwan / PNS wanita.
              </td>
            </tr>
          ) : (
            <>
              {ada.map((p) => (
                <tr key={p.kode}>
                  <th scope="row" className="sdl-rekap__kepala">
                    {p.label}
                  </th>
                  {kp(p)}
                </tr>
              ))}
              {d.lain.jumlah > 0 && (
                <tr className="sdl-rekap__redup">
                  <th scope="row" className="sdl-rekap__kepala">
                    Lain
                  </th>
                  {kp(d.lain)}
                </tr>
              )}
            </>
          )}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="sdl-rekap__kepala">
              Total
            </th>
            <td colSpan={4} />
            <td className="is-num sdl-sumda__mono">{n(d.total.jumlah)}</td>
          </tr>
        </tfoot>
      </Tabel>
      <Tabel judul="Rekap Polwan dan PNS wanita per bagian">
        <thead>
          <tr>
            <th scope="col" className="sdl-rekap__kepala">
              Bagian
            </th>
            <th scope="col" className="is-num">
              Polwan
            </th>
            <th scope="col" className="is-num">
              PNS wanita
            </th>
            <th scope="col" className="is-num">
              Jumlah
            </th>
          </tr>
        </thead>
        <tbody>
          {d.items.map((i) => (
            <tr key={i.bagianId ?? 'tanpa'} className={i.bagianId ? '' : 'sdl-rekap__redup'}>
              <th scope="row" className="sdl-rekap__kepala">
                {i.nama}
              </th>
              {sel(i.polwan)}
              {sel(i.pnsWanita)}
              <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(i.jumlah)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="sdl-rekap__kepala">
              Jumlah
            </th>
            {sel(d.total.polwan)}
            {sel(d.total.pnsWanita)}
            {sel(d.total.jumlah)}
          </tr>
        </tfoot>
      </Tabel>
    </div>
  )
}
