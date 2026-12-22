import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Pager, type PagerState } from '../umum/Pagination'
import { ApiError, SUMDA_BASE, Shade, TidakTersedia, makeApi } from './SumdaBersama'
import { ERRORS_ABSEN } from './SumdaAbsenGalat'
import { labelPeriode } from './SumdaAbsenRekap'
import { confirmDialog, showToast } from '../umum/UIFeedback'
import './SumdaAbsenKeluarMasuk.css'

export const JENIS_KM = ['MASUK', 'KELUAR', 'PENSIUN', 'MENINGGAL', 'PTDH'] as const
export type JenisKm = (typeof JENIS_KM)[number]
export type Cocok = 'aktif' | 'tidak_ada' | 'ambigu' | 'tanpa_nomor'
export type Kejadian = {
  id: string
  jenis: JenisKm
  tmt: string
  nama: string
  pangkat: string
  nomor: string
  jabatan: string
  keterangan: string
  noTr: string
  sumber?: 'manual' | 'impor'
  version?: number
  master: { cocok: Cocok; personelId: string | null }
  tindakLanjut?: boolean
  alasan?: 'masih_aktif' | 'belum_aktif'
}
export type RingkasJenis = Record<JenisKm | 'jumlah', number>
type Daftar = {
  bulan: string
  items: Kejadian[]
  total: number
  page: number
  size: number
  ringkasan: RingkasJenis
  tindakLanjut: number
  bulanDitutup: { versi: number } | null
}
type DaftarTL = {
  items: Kejadian[]
  total: number
  page: number
  size: number
  jumlah: { masihAktif: number; belumAktif: number }
}

const api = makeApi(ERRORS_ABSEN, 'Keluar-Masuk Absen tidak tersedia di server saat ini.')
const enc = encodeURIComponent
const angka = (n: number) => n.toLocaleString('id-ID')
export const SIZES = [10, 50, 100] as const
export const tglExcel = (t: string | null) => (t ? `${t.slice(8, 10)}-${t.slice(5, 7)}-${t.slice(0, 4)}` : '')
export const COCOK: Record<Cocok, string> = {
  aktif: 'Aktif',
  tidak_ada: 'Tidak ada',
  ambigu: 'Nomor ganda',
  tanpa_nomor: '—',
}
const ALASAN = { masih_aktif: 'Masih Aktif', belum_aktif: 'Belum ada di Master' }
const NOMOR_RE = /^[A-Za-z0-9 ._/()[\]-]{2,64}$/

async function unduh(bulan: string) {
  const r = await fetch(`${SUMDA_BASE}/absen/keluar-masuk/unduh?bulan=${enc(bulan)}`, {
    credentials: 'same-origin',
    cache: 'no-store',
  })
  if (!r.ok) {
    const e = (r.headers.get('content-type') ?? '').includes('application/json')
      ? ((await r.json().catch(() => ({}))) as { error?: string })
      : {}
    throw Error(ERRORS_ABSEN[e.error ?? ''] ?? `Unduhan gagal (HTTP ${r.status}).`)
  }
  const nama =
    /filename="?([^";]+)"?/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? `absen-keluar-masuk-${bulan}.xlsx`
  const url = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = nama
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function TabelKejadian({
  items,
  mulai,
  judul,
  kosong,
  aksi,
  kolomAlasan = false,
}: {
  items: Kejadian[] | null
  mulai: number
  judul: string
  kosong: ReactNode
  aksi?: (k: Kejadian) => ReactNode
  kolomAlasan?: boolean
}) {
  const nKolom = 10 + (aksi ? 1 : 0)
  return (
    <div className="table-scroll">
      <table className="data-table sdl-sumda__table sdl-km__tabel">
        <caption className="sdl-sumda__sr">{judul}</caption>
        <thead>
          <tr>
            <th scope="col" className="is-num">
              No
            </th>
            <th scope="col" className="sdl-km__nama">
              Nama
            </th>
            <th scope="col">Pangkat</th>
            <th scope="col">NRP / NIP</th>
            <th scope="col" className="sdl-km__jab">
              Jabatan
            </th>
            <th scope="col">Status</th>
            <th scope="col">TMT</th>
            <th scope="col" className="sdl-km__ket">
              Keterangan
            </th>
            <th scope="col" className="sdl-km__tr">
              No. TR
            </th>
            <th scope="col">{kolomAlasan ? 'Tindak lanjut' : 'Master'}</th>
            {aksi && (
              <th scope="col">
                <span className="sdl-sumda__sr">Aksi</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {items === null ? (
            <tr>
              <td colSpan={nKolom} className="sdl-sumda__muted">
                Memuat…
              </td>
            </tr>
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={nKolom} className="sdl-sumda__empty">
                {kosong}
              </td>
            </tr>
          ) : (
            items.map((k, i) => (
              <tr key={k.id}>
                <td className="is-num sdl-sumda__mono">{mulai + i + 1}</td>
                <td className="sdl-km__nama">{k.nama || '—'}</td>
                <td>{k.pangkat}</td>
                <td className="sdl-sumda__mono">{k.nomor}</td>
                <td className="sdl-km__jab">{k.jabatan}</td>
                <td>
                  <span className={`sdl-km__jenis is-${k.jenis.toLowerCase()}`}>{k.jenis}</span>
                </td>
                <td className="sdl-sumda__mono">{tglExcel(k.tmt)}</td>
                <td className="sdl-km__ket">{k.keterangan}</td>
                <td className="sdl-sumda__mono sdl-km__tr">{k.noTr}</td>
                <td className="sdl-km__master">
                  {kolomAlasan && k.alasan ? (
                    <span className="sdl-km__tl">{ALASAN[k.alasan]}</span>
                  ) : (
                    <>
                      <span className={k.master.cocok === 'aktif' ? '' : 'sdl-sumda__muted'}>
                        {COCOK[k.master.cocok]}
                      </span>
                      {k.tindakLanjut && <span className="sdl-km__tl">Tindak lanjut</span>}
                    </>
                  )}
                </td>
                {aksi && <td className="sdl-absen__aksi">{aksi(k)}</td>}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

export default function SumdaAbsenKeluarMasuk({ kelola, onLost }: { kelola: boolean; onLost: () => void }) {
  const [mode, setMode] = useState<'bulan' | 'tindak-lanjut'>('bulan')
  const [bulan, setBulan] = useState('')
  const [jenis, setJenis] = useState<JenisKm | ''>('')
  const [alasan, setAlasan] = useState<'' | 'masih_aktif' | 'belum_aktif'>('')
  const [q, setQ] = useState('')
  const [cari, setCari] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(50)
  const [data, setData] = useState<Daftar | null>(null)
  const [tl, setTl] = useState<DaftarTL | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState<{ item: Kejadian | null } | null>(null)
  useEffect(() => {
    const h = setTimeout(() => setCari(q.trim()), 300)
    return () => clearTimeout(h)
  }, [q])
  useEffect(() => {
    setPage(1)
  }, [mode, bulan, jenis, alasan, cari, size])
  const gagal = useCallback(
    (e: unknown) => {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    },
    [onLost],
  )
  const muat = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    try {
      if (mode === 'tindak-lanjut') {
        if (alasan) p.set('alasan', alasan)
        setTl(await api<DaftarTL>(`/absen/keluar-masuk/tindak-lanjut?${p}`))
      } else {
        if (bulan) p.set('bulan', bulan)
        if (jenis) p.set('jenis', jenis)
        if (cari) p.set('q', cari)
        const d = await api<Daftar>(`/absen/keluar-masuk?${p}`)
        setData(d)
        if (!bulan) setBulan(d.bulan)
      }
      setError('')
    } catch (e) {
      gagal(e)
    }
  }, [mode, bulan, jenis, alasan, cari, page, size, gagal])
  useEffect(() => {
    void muat()
  }, [muat])
  const total = mode === 'bulan' ? (data?.total ?? 0) : (tl?.total ?? 0)
  const pager = useMemo(
    () =>
      ({
        total,
        size,
        page,
        pageCount: Math.max(1, Math.ceil(total / size)),
        start: (page - 1) * size,
        setSize,
        setPage,
      }) as PagerState,
    [total, size, page],
  )

  async function hapus(k: Kejadian) {
    if (
      !(await confirmDialog(
        `Hapus kejadian ${k.jenis} ${k.nama || k.nomor} (TMT ${tglExcel(k.tmt)}) dari register? Impor berikutnya tidak akan memunculkannya lagi.`,
        { confirmLabel: 'Hapus', danger: true },
      ))
    )
      return
    try {
      await api(`/absen/keluar-masuk/${enc(k.id)}?version=${k.version}`, 'DELETE')
      showToast('Kejadian dihapus dari register.')
    } catch (e) {
      gagal(e)
    }
    void muat()
  }
  async function keUnduh() {
    setBusy(true)
    try {
      await unduh(bulan)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const aksi = kelola
    ? (k: Kejadian) => (
        <button
          type="button"
          className="btn"
          aria-label={`Ubah ${k.nama || k.nomor}`}
          onClick={() => setForm({ item: k })}
        >
          Ubah
        </button>
      )
    : undefined
  const r = data?.ringkasan

  if (mode === 'tindak-lanjut')
    return (
      <>
        <div className="sdl-sumda__toolbar">
          <button type="button" className="btn" onClick={() => setMode('bulan')}>
            Kembali ke register
          </button>
          <h3 className="sdl-km__judul">
            Perlu tindak lanjut <small>semua bulan · kejadian terakhir tiap NRP/NIP</small>
          </h3>
          <span className="sdl-sumda__grow" />
          <label>
            <span className="sdl-sumda__sr">Alasan</span>
            <select value={alasan} onChange={(e) => setAlasan(e.target.value as typeof alasan)}>
              <option value="">
                Semua alasan{tl ? ` (${angka(tl.jumlah.masihAktif + tl.jumlah.belumAktif)})` : ''}
              </option>
              <option value="masih_aktif">
                Keluar tetapi masih Aktif{tl ? ` (${angka(tl.jumlah.masihAktif)})` : ''}
              </option>
              <option value="belum_aktif">
                Masuk tetapi belum di Master{tl ? ` (${angka(tl.jumlah.belumAktif)})` : ''}
              </option>
            </select>
          </label>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <div className="panel table-panel">
          <TabelKejadian
            items={tl?.items ?? null}
            mulai={(page - 1) * size}
            judul="Kejadian yang perlu tindak lanjut"
            kolomAlasan
            aksi={aksi}
            kosong={<strong>Tidak ada yang perlu ditindaklanjuti.</strong>}
          />
          <Pager pager={pager} label="kejadian" sizes={SIZES} />
        </div>
        <p className="sdl-sumda__rule">
          Tindak lanjut dilakukan di <strong>Master Personel</strong> (mis. ubah status menjadi Tidak aktif, atau tambah
          personel baru). Register ini tidak mengubah Master. Hanya kejadian <strong>terakhir</strong> tiap NRP/NIP yang
          dinilai.
        </p>
        {form && (
          <FormKejadian
            item={form.item}
            bulan={bulan}
            onClose={() => setForm(null)}
            onSaved={() => {
              setForm(null)
              void muat()
            }}
            onConflict={() => {
              setForm(null)
              void muat()
            }}
            onHapus={(k) => {
              setForm(null)
              void hapus(k)
            }}
          />
        )}
      </>
    )

  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-km__bulan">
          <span>Bulan (TMT)</span>
          <input
            type="month"
            value={bulan}
            min="2020-01"
            max="2100-12"
            onChange={(e) => e.target.value && setBulan(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Status</span>
          <select value={jenis} onChange={(e) => setJenis(e.target.value as JenisKm | '')}>
            <option value="">Semua status</option>
            {JENIS_KM.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>
        </label>
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari</span>
          <input
            type="search"
            value={q}
            maxLength={100}
            placeholder="Cari nama, NRP/NIP, atau no. TR…"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" disabled={busy || !bulan} onClick={() => void keUnduh()}>
          {busy ? 'Mengunduh…' : 'Unduh Excel'}
        </button>
        {kelola && (
          <button type="button" className="btn primary" onClick={() => setForm({ item: null })}>
            Tambah kejadian
          </button>
        )}
      </div>
      {r && data && (
        <p className="sdl-absen__ringkas" aria-live="polite">
          <span>
            <b>{labelPeriode(data.bulan)}</b>
          </span>
          {JENIS_KM.map((j) => (
            <span key={j}>
              {j.toLowerCase()} <b>{angka(r[j])}</b>
            </span>
          ))}
          <span>
            jumlah <b>{angka(r.jumlah)}</b>
          </span>
          {data.tindakLanjut > 0 && (
            <button type="button" className="sdl-sumda__link sdl-km__tllink" onClick={() => setMode('tindak-lanjut')}>
              {angka(data.tindakLanjut)} perlu tindak lanjut (semua bulan)
            </button>
          )}
        </p>
      )}
      {data?.bulanDitutup && (
        <p className="sdl-km__ditutup" role="status">
          {labelPeriode(data.bulan)} sudah ditutup buku (versi {data.bulanDitutup.versi}). Koreksi di sini tidak
          mengubah arsip; tutup ulang bila arsip perlu ikut diperbarui.
        </p>
      )}
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <TabelKejadian
          items={data?.items ?? null}
          mulai={(page - 1) * size}
          judul={`Register Keluar-Masuk ${bulan ? labelPeriode(bulan) : ''}`}
          aksi={aksi}
          kosong={
            <>
              <strong>Belum ada kejadian di bulan ini.</strong>
              <span>
                {kelola
                  ? 'Tambah kejadian, atau impor berkas absen bulanan yang memuat sheet KELUAR-MASUK.'
                  : 'Kejadian dicatat oleh pengelola Absen.'}
              </span>
            </>
          }
        />
        <Pager pager={pager} label="kejadian" sizes={SIZES} />
      </div>
      <p className="sdl-sumda__rule">
        Register Keluar-Masuk dikelompokkan per bulan menurut TMT dan <strong>tidak mengubah Master Personel</strong>.
        Kolom Master menunjukkan apakah NRP/NIP cocok dengan personel Aktif saat ini. Kejadian kembar (status, TMT,
        NRP/NIP — atau nama dan pangkat — serta no. TR sama) hanya dicatat sekali. Tutup buku membekukan kejadian bulan
        itu ke arsip.
      </p>
      {form && (
        <FormKejadian
          item={form.item}
          bulan={bulan}
          onClose={() => setForm(null)}
          onSaved={(b) => {
            setForm(null)
            if (b !== bulan) setBulan(b)
            else void muat()
          }}
          onConflict={() => {
            setForm(null)
            void muat()
          }}
          onHapus={(k) => {
            setForm(null)
            void hapus(k)
          }}
        />
      )}
    </>
  )
}

function FormKejadian({
  item,
  bulan,
  onClose,
  onSaved,
  onConflict,
  onHapus,
}: {
  item: Kejadian | null
  bulan: string
  onClose: () => void
  onSaved: (bulan: string) => void
  onConflict: () => void
  onHapus: (k: Kejadian) => void
}) {
  const d = new Date()
  const hariIni = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const [v, setV] = useState({
    jenis: item?.jenis ?? 'MASUK',
    tmt: item?.tmt ?? (bulan && !hariIni.startsWith(bulan) ? `${bulan}-01` : hariIni),
    nama: item?.nama ?? '',
    pangkat: item?.pangkat ?? '',
    nomor: item?.nomor ?? '',
    jabatan: item?.jabatan ?? '',
    keterangan: item?.keterangan ?? '',
    noTr: item?.noTr ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ubah = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }))
  const nomor = v.nomor.trim()
  const nomorSah = nomor === '' || NOMOR_RE.test(nomor)
  const sah = Boolean(v.tmt) && (v.nama.trim() !== '' || nomor !== '') && nomorSah
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !sah) return
    setBusy(true)
    setError('')
    const isi = {
      jenis: v.jenis,
      tmt: v.tmt,
      nama: v.nama.trim(),
      pangkat: v.pangkat.trim(),
      nomor,
      jabatan: v.jabatan.trim(),
      keterangan: v.keterangan.trim(),
      noTr: v.noTr.trim(),
    }
    try {
      if (item) await api(`/absen/keluar-masuk/${enc(item.id)}`, 'PATCH', { ...isi, version: item.version })
      else await api('/absen/keluar-masuk', 'POST', isi)
      showToast(item ? 'Kejadian diperbarui.' : 'Kejadian ditambahkan.')
      onSaved(v.tmt.slice(0, 7))
    } catch (err) {
      if (err instanceof ApiError && ['version_conflict', 'not_found'].includes(err.code)) {
        showToast(err.message)
        onConflict()
        return
      }
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const judul = item ? 'Ubah kejadian' : 'Tambah kejadian'
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">KELUAR-MASUK</span>
          <h2>{judul}</h2>
          <p>Isian sama dengan satu baris sheet KELUAR-MASUK. Master Personel tidak ikut berubah.</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid sdl-km__form">
          <label>
            <span>
              Status<b aria-hidden="true"> *</b>
            </span>
            <select value={v.jenis} onChange={ubah('jenis')}>
              {JENIS_KM.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>
              TMT<b aria-hidden="true"> *</b>
            </span>
            <input type="date" required min="1940-01-01" max="2100-12-31" value={v.tmt} onChange={ubah('tmt')} />
          </label>
          <label>
            <span>Nama</span>
            <input value={v.nama} maxLength={200} autoComplete="off" onChange={ubah('nama')} />
          </label>
          <label>
            <span>Pangkat</span>
            <input
              value={v.pangkat}
              maxLength={60}
              placeholder="mis. AKP…"
              autoComplete="off"
              onChange={ubah('pangkat')}
            />
          </label>
          <label>
            <span>NRP / NIP</span>
            <input
              value={v.nomor}
              maxLength={64}
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              onChange={ubah('nomor')}
            />
            {!nomorSah ? (
              <small className="sdl-sumda__galat">
                2–64 karakter: angka, huruf, spasi, titik, garis miring, tanda hubung, atau kurung.
              </small>
            ) : (
              <small>Dipakai untuk mencocokkan dengan Master. Nama atau NRP/NIP wajib diisi.</small>
            )}
          </label>
          <label>
            <span>No. TR</span>
            <input
              value={v.noTr}
              maxLength={100}
              placeholder="mis. ST/1588/VI/KEP./2026…"
              autoComplete="off"
              spellCheck={false}
              onChange={ubah('noTr')}
            />
          </label>
          <label className="sdl-km__lebar">
            <span>Jabatan</span>
            <input value={v.jabatan} maxLength={200} autoComplete="off" onChange={ubah('jabatan')} />
          </label>
          <label className="sdl-km__lebar">
            <span>Keterangan</span>
            <textarea rows={2} value={v.keterangan} maxLength={1000} onChange={ubah('keterangan')} />
            <small>Tidak dicatat di log audit.</small>
          </label>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          {item && (
            <button type="button" className="btn sdl-km__hapus" disabled={busy} onClick={() => onHapus(item)}>
              Hapus kejadian
            </button>
          )}
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={busy || !sah}>
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
