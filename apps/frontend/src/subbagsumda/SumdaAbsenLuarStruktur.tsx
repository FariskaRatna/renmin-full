import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Pager, type PagerState } from '../umum/Pagination'
import { ApiError, Shade, TidakTersedia, labelNomor, makeApi } from './SumdaBersama'
import { ERRORS_ABSEN } from './SumdaAbsenGalat'
import { SIZES, tglExcel } from './SumdaAbsenKeluarMasuk'
import { confirmDialog, showToast } from '../umum/UIFeedback'
import './SumdaAbsenKeluarMasuk.css'

type Status = 'berakhir' | 'segera_berakhir' | 'periksa' | 'tanpa_sprin' | 'belum_mulai' | 'berlaku'
const URUTAN: Status[] = ['berakhir', 'segera_berakhir', 'periksa', 'tanpa_sprin', 'belum_mulai', 'berlaku']
const LABEL: Record<Status, string> = {
  berakhir: 'Sprin berakhir',
  segera_berakhir: 'Berakhir ≤ 60 hari',
  periksa: 'Periksa tanggal (berakhir sebelum mulai)',
  tanpa_sprin: 'Tanpa Sprin',
  belum_mulai: 'Sprin belum mulai',
  berlaku: 'Sprin berlaku',
}
const SINGKAT: Record<Status, string> = {
  berakhir: 'Berakhir',
  segera_berakhir: '≤ 60 hari',
  periksa: 'Periksa',
  tanpa_sprin: 'Tanpa Sprin',
  belum_mulai: 'Belum mulai',
  berlaku: 'Berlaku',
}
type Personel = {
  id: string
  nama: string
  pangkat: string
  pangkatLabel: string
  nrp: string
  nip: string
  jabatan: string
}
type SprinRingkas = {
  id: string
  nomor: string
  instansi: string
  instansiOtomatis: boolean
  tmtMulai: string | null
  tmtBerakhir: string | null
  sisaHari: number | null
}
type Baris = { personel: Personel; bagian: { id: string; nama: string }; sprin: SprinRingkas | null; status: Status }
type Daftar = {
  items: Baris[]
  total: number
  page: number
  size: number
  ringkasan: Record<Status, number>
  ambangHari: number
}
type Sprin = SprinRingkas & { tanggalTerbalik: boolean; status: Status; sumber: 'manual' | 'impor'; version: number }

const api = makeApi(ERRORS_ABSEN, 'Luar Struktur Absen tidak tersedia di server saat ini.')
const enc = encodeURIComponent
const angka = (n: number) => n.toLocaleString('id-ID')
const sisa = (n: number | null) =>
  n === null ? '' : n < 0 ? `lewat ${angka(-n)} hari` : n === 0 ? 'hari ini' : `${angka(n)} hari`

export default function SumdaAbsenLuarStruktur({ kelola, onLost }: { kelola: boolean; onLost: () => void }) {
  const [status, setStatus] = useState<Status | ''>('')
  const [q, setQ] = useState('')
  const [cari, setCari] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(100)
  const [data, setData] = useState<Daftar | null>(null)
  const [error, setError] = useState('')
  const [riwayat, setRiwayat] = useState<Personel | null>(null)
  useEffect(() => {
    const h = setTimeout(() => setCari(q.trim()), 300)
    return () => clearTimeout(h)
  }, [q])
  useEffect(() => {
    setPage(1)
  }, [status, cari, size])
  const muat = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (status) p.set('status', status)
    if (cari) p.set('q', cari)
    try {
      setData(await api<Daftar>(`/absen/luar-struktur?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [status, cari, page, size, onLost])
  useEffect(() => {
    void muat()
  }, [muat])
  const pager = useMemo(
    () =>
      ({
        total: data?.total ?? 0,
        size,
        page,
        pageCount: Math.max(1, Math.ceil((data?.total ?? 0) / size)),
        start: (page - 1) * size,
        setSize,
        setPage,
      }) as PagerState,
    [data, size, page],
  )
  const r = data?.ringkasan
  const semua = r ? URUTAN.reduce((n, s) => n + r[s], 0) : 0
  const N = 10
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label>
          <span className="sdl-sumda__sr">Status Sprin</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as Status | '')}>
            <option value="">Semua status{r ? ` (${angka(semua)})` : ''}</option>
            {URUTAN.map((s) => (
              <option key={s} value={s}>
                {SINGKAT[s]}
                {r ? ` (${angka(r[s])})` : ''}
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
            placeholder="Cari nama atau NRP/NIP…"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </div>
      {r && (
        <p className="sdl-absen__ringkas" aria-live="polite">
          <span>
            personel <b>{angka(semua)}</b>
          </span>
          {URUTAN.map((s) => (
            <span
              key={s}
              className={
                (s === 'berakhir' || s === 'periksa') && r[s]
                  ? 'is-perhatian'
                  : s === 'segera_berakhir' && r[s]
                    ? 'is-lowong'
                    : ''
              }
            >
              {SINGKAT[s].toLowerCase()} <b>{angka(r[s])}</b>
            </span>
          ))}
        </p>
      )}
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-km__tabel sdl-ls__tabel">
            <caption className="sdl-sumda__sr">
              Personel Luar Struktur dan Sprin terkini, dikelompokkan per status
            </caption>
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
                <th scope="col">Instansi</th>
                <th scope="col" className="sdl-km__tr">
                  No. Sprin
                </th>
                <th scope="col">TMT mulai</th>
                <th scope="col">TMT berakhir</th>
                <th scope="col" className="is-num">
                  Sisa
                </th>
                <th scope="col">
                  <span className="sdl-sumda__sr">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={N + 1} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={N + 1} className="sdl-sumda__empty">
                    <strong>Tidak ada personel Luar Struktur{status || cari ? ' yang cocok saringan' : ''}.</strong>
                    {!status && !cari && (
                      <span>
                        Daftar diambil dari personel Aktif yang menempati bagian berkelompok Luar Struktur (atur
                        kelompok di tab Formasi).
                      </span>
                    )}
                  </td>
                </tr>
              ) : (
                data.items.map((x, i) => {
                  const grup = i === 0 || data.items[i - 1].status !== x.status
                  const s = x.sprin
                  return (
                    <Fragment key={x.personel.id}>
                      {grup && (
                        <tr className={`sdl-ls__grup is-${x.status}`}>
                          <th scope="rowgroup" colSpan={N + 1}>
                            {LABEL[x.status]}
                            {r && <span> · {angka(r[x.status])} orang</span>}
                          </th>
                        </tr>
                      )}
                      <tr>
                        <td className="is-num sdl-sumda__mono">{(page - 1) * size + i + 1}</td>
                        <td className="sdl-km__nama">{x.personel.nama}</td>
                        <td>{x.personel.pangkatLabel || x.personel.pangkat}</td>
                        <td className="sdl-sumda__mono">{x.personel.nrp || x.personel.nip}</td>
                        <td className="sdl-km__jab">{x.personel.jabatan}</td>
                        <td
                          className={s?.instansiOtomatis ? 'sdl-ls__otomatis' : ''}
                          title={s?.instansiOtomatis && s.instansi ? 'Diambil dari jabatan' : undefined}
                        >
                          {s?.instansi}
                        </td>
                        <td className="sdl-sumda__mono sdl-km__tr">{s?.nomor || (s ? '—' : '')}</td>
                        <td className="sdl-sumda__mono">{tglExcel(s?.tmtMulai ?? null)}</td>
                        <td className="sdl-sumda__mono">{tglExcel(s?.tmtBerakhir ?? null)}</td>
                        <td className={`is-num sdl-sumda__mono${x.status === 'berakhir' ? ' sdl-ls__lewat' : ''}`}>
                          {sisa(s?.sisaHari ?? null)}
                        </td>
                        <td className="sdl-absen__aksi">
                          <button
                            type="button"
                            className="btn"
                            aria-label={`Riwayat Sprin ${x.personel.nama}`}
                            onClick={() => setRiwayat(x.personel)}
                          >
                            Riwayat
                          </button>
                        </td>
                      </tr>
                    </Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="personel" sizes={SIZES} />
      </div>
      <p className="sdl-sumda__rule">
        Daftar = personel Aktif yang menempati bagian berkelompok <strong>Luar Struktur</strong> (jumlahnya sama dengan
        rekap per bagian). Sprin yang ditampilkan adalah yang sedang berjalan; perpanjangan yang belum mulai tidak
        menutupinya. <strong>Berakhir ≤ 60 hari</strong> dihitung dari TMT berakhir. Instansi berwarna redup diambil
        otomatis dari jabatan ("PENUGASAN PD …"). Riwayat lengkap ada di tombol Riwayat.
      </p>
      {riwayat && (
        <RiwayatSprin
          personel={riwayat}
          kelola={kelola}
          onClose={() => setRiwayat(null)}
          onBerubah={() => void muat()}
          onLost={onLost}
        />
      )}
    </>
  )
}

function RiwayatSprin({
  personel,
  kelola,
  onClose,
  onBerubah,
  onLost,
}: {
  personel: Personel
  kelola: boolean
  onClose: () => void
  onBerubah: () => void
  onLost: () => void
}) {
  const [items, setItems] = useState<Sprin[] | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState<{ item: Sprin | null } | null>(null)
  const muat = useCallback(
    () =>
      api<{ items: Sprin[] }>(`/absen/luar-struktur/${enc(personel.id)}/sprin`)
        .then((d) => {
          setItems(d.items)
          setError('')
        })
        .catch((e) => {
          if (e instanceof TidakTersedia) onLost()
          else setError((e as Error).message)
        }),
    [personel.id, onLost],
  )
  useEffect(() => {
    void muat()
  }, [muat])
  const berubah = () => {
    setForm(null)
    void muat()
    onBerubah()
  }
  async function hapus(s: Sprin) {
    if (
      !(await confirmDialog(`Hapus Sprin ${s.nomor || tglExcel(s.tmtMulai)} dari riwayat ${personel.nama}?`, {
        confirmLabel: 'Hapus',
        danger: true,
      }))
    )
      return
    try {
      await api(`/absen/luar-struktur/sprin/${enc(s.id)}?version=${s.version}`, 'DELETE')
      showToast('Sprin dihapus.')
    } catch (e) {
      setError((e as Error).message)
    }
    berubah()
  }
  if (form) return <FormSprin personel={personel} item={form.item} onClose={() => setForm(null)} onSaved={berubah} />
  return (
    <Shade onClose={onClose} label={`Riwayat Sprin ${personel.nama}`}>
      <div className="sdl-sumda__form sdl-ls__riwayat">
        <header>
          <span className="sdl-progar__eyebrow">LUAR STRUKTUR</span>
          <h2>Riwayat Sprin</h2>
          <p>
            <strong>{personel.nama}</strong> · {personel.pangkatLabel || personel.pangkat} ·{' '}
            <span className="sdl-sumda__mono">{labelNomor(personel)}</span>
            <br />
            {personel.jabatan}
          </p>
        </header>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-km__tabel">
            <caption className="sdl-sumda__sr">Riwayat Sprin, terbaru di atas</caption>
            <thead>
              <tr>
                <th scope="col">No. Sprin</th>
                <th scope="col">Instansi</th>
                <th scope="col">TMT mulai</th>
                <th scope="col">TMT berakhir</th>
                <th scope="col">Status</th>
                {kelola && (
                  <th scope="col">
                    <span className="sdl-sumda__sr">Aksi</span>
                  </th>
                )}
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
                    <strong>Belum ada Sprin.</strong>
                  </td>
                </tr>
              ) : (
                items.map((s) => (
                  <tr key={s.id}>
                    <td className="sdl-sumda__mono">{s.nomor || '—'}</td>
                    <td
                      className={s.instansiOtomatis ? 'sdl-ls__otomatis' : ''}
                      title={s.instansiOtomatis && s.instansi ? 'Diambil dari jabatan' : undefined}
                    >
                      {s.instansi}
                    </td>
                    <td className="sdl-sumda__mono">{tglExcel(s.tmtMulai)}</td>
                    <td className="sdl-sumda__mono">{tglExcel(s.tmtBerakhir)}</td>
                    <td>
                      <span className={`sdl-ls__status is-${s.status}`}>{SINGKAT[s.status]}</span>
                      {s.sumber === 'impor' && <small className="sdl-sumda__muted"> · impor</small>}
                    </td>
                    {kelola && (
                      <td className="sdl-absen__aksi">
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Ubah Sprin ${s.nomor}`}
                          onClick={() => setForm({ item: s })}
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Hapus Sprin ${s.nomor}`}
                          onClick={() => void hapus(s)}
                        >
                          Hapus
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
          {kelola && (
            <button type="button" className="btn primary" onClick={() => setForm({ item: null })}>
              Tambah Sprin
            </button>
          )}
        </footer>
      </div>
    </Shade>
  )
}

function FormSprin({
  personel,
  item,
  onClose,
  onSaved,
}: {
  personel: Personel
  item: Sprin | null
  onClose: () => void
  onSaved: () => void
}) {
  const [nomor, setNomor] = useState(item?.nomor ?? '')
  const [instansi, setInstansi] = useState(item && !item.instansiOtomatis ? item.instansi : '')
  const [mulai, setMulai] = useState(item?.tmtMulai ?? '')
  const [akhir, setAkhir] = useState(item?.tmtBerakhir ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const terbalik = Boolean(mulai && akhir && akhir < mulai)
  const sah = (nomor.trim() !== '' || mulai !== '') && !terbalik
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !sah) return
    setBusy(true)
    setError('')
    const isi = { nomor: nomor.trim(), instansi: instansi.trim(), tmtMulai: mulai || null, tmtBerakhir: akhir || null }
    try {
      if (item) await api(`/absen/luar-struktur/sprin/${enc(item.id)}`, 'PATCH', { ...isi, version: item.version })
      else await api('/absen/luar-struktur/sprin', 'POST', { ...isi, personelId: personel.id })
      showToast(item ? 'Sprin diperbarui.' : 'Sprin ditambahkan.')
      onSaved()
    } catch (err) {
      if (err instanceof ApiError && ['version_conflict', 'not_found'].includes(err.code)) {
        showToast(err.message)
        onSaved()
        return
      }
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const judul = item ? 'Ubah Sprin' : 'Tambah Sprin'
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">LUAR STRUKTUR</span>
          <h2>{judul}</h2>
          <p>
            {personel.nama} · <span className="sdl-sumda__mono">{labelNomor(personel)}</span>
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid sdl-km__form">
          <label className="sdl-km__lebar">
            <span>No. Sprin</span>
            <input
              value={nomor}
              maxLength={100}
              placeholder="mis. SPRIN/478/II/KEP./2026…"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setNomor(e.target.value)}
            />
          </label>
          <label className="sdl-km__lebar">
            <span>Instansi</span>
            <input
              value={instansi}
              maxLength={100}
              placeholder="kosong = diambil dari jabatan…"
              autoComplete="off"
              onChange={(e) => setInstansi(e.target.value)}
            />
          </label>
          <label>
            <span>TMT mulai</span>
            <input
              type="date"
              min="1940-01-01"
              max="2100-12-31"
              value={mulai}
              onChange={(e) => setMulai(e.target.value)}
            />
          </label>
          <label>
            <span>TMT berakhir</span>
            <input
              type="date"
              min="1940-01-01"
              max="2100-12-31"
              value={akhir}
              onChange={(e) => setAkhir(e.target.value)}
            />
            {terbalik && <small className="sdl-sumda__galat">TMT berakhir tidak boleh sebelum TMT mulai.</small>}
          </label>
        </div>
        <p className="sdl-sumda__muted sdl-ls__catatan">
          No. Sprin atau TMT mulai wajib diisi. TMT berakhir kosong = berlaku tanpa batas.
        </p>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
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
