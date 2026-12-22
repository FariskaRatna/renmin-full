import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Pager, type PagerState } from './PaginationR5H5'
import { ApiError, SUMDA_BASE, Shade, TidakTersedia, makeApi, labelNomor } from './SumdaBersama'
import SumdaAbsenImporR5H52 from './SumdaAbsenImporR5H52'
import SumdaAbsenKeluarMasukR5H55 from './SumdaAbsenKeluarMasukR5H55'
import SumdaAbsenLuarStrukturR5H55 from './SumdaAbsenLuarStrukturR5H55'
import SumdaAbsenRekapR5H53 from './SumdaAbsenRekapR5H53'
import SumdaAbsenTutupBukuR5H53 from './SumdaAbsenTutupBukuR5H53'
import { ERRORS_ABSEN } from './SumdaAbsenGalat'
import { confirmDialog, showToast } from './UIFeedback'
import './ProgarR5H11.css'
import './SumdaPersonelR5H27.css'
import './SumdaR5H34.css'
import './SumdaR5H39.css'
import './SumdaR5H52.css'

export type TabAbsen =
  'bagian' | 'gabungan' | 'rekap' | 'keluar-masuk' | 'luar-struktur' | 'tutup-buku' | 'formasi' | 'impor'
type Hak = { canRead: boolean; canManage: boolean; canImport: boolean }
type Ringkas = { dsp: number; terisi: number; lowong: number; lebih: number; diLuarFormasi: number }
type Bagian = { id: string; nama: string; namaSingkat: string; urutan: number; version: number } & Ringkas
type DaftarBagian = { items: Bagian[]; tanpaFormasi: { nama: string; jumlah: number }[]; total: Ringkas }
type Keadaan = 'terisi' | 'lowong' | 'lebih' | 'luar'
type Baris = {
  keadaan: Keadaan
  slot: number | null
  bagian: { id: string | null; nama: string }
  formasiId: string | null
  jabatan: string
  nivelering: string
  personel: {
    id: string
    nama: string
    jenis: string
    pangkat: string
    pangkatLabel: string
    nrp: string
    nip: string
    tanda: string
    statusPenugasan: string
    jabatanLama: string
  } | null
}
type Nominatif = { items: Baris[]; total: number; page: number; size: number; ringkasan: Ringkas }
export type Kelompok = 'Bag/Dit' | 'Satgaswil' | 'Luar Struktur'
type BagianFormasi = {
  id: string
  nama: string
  namaSingkat: string
  urutan: number
  version: number
  jumlahJabatan: number
  dsp: number
  dspResmi: number | null
  kelompok: Kelompok
  kelompokOtomatis: boolean
  alias: string[]
}
type Jabatan = {
  id: string
  bagianId: string
  jabatan: string
  nivelering: string
  dsp: number
  urutan: number
  version: number
}
type Formasi = { bagian: BagianFormasi[]; jabatan: Jabatan[]; saran: { jabatan: string[] } }

const TANPA_FORMASI = 'tanpa-formasi'
const SIZES = [10, 50, 100] as const
export { ERRORS_ABSEN }
const api = makeApi(ERRORS_ABSEN, 'Absen tidak tersedia di server saat ini.')
const enc = encodeURIComponent
const angka = (n: number) => n.toLocaleString('id-ID')
const KEADAAN: Record<Keadaan, string> = {
  terisi: 'Terisi',
  lowong: 'Lowong',
  lebih: 'Lebih dari DSP',
  luar: 'Di luar formasi',
}

export default function SumdaAbsenR5H52({ tab, onTab }: { tab?: string; onTab: (t: TabAbsen) => void }) {
  const [unavailable, setUnavailable] = useState(false)
  const [hak, setHak] = useState<Hak | null>(null)
  const lost = useCallback(() => setUnavailable(true), [])
  const [periodeRekap, setPeriodeRekap] = useState('')
  useEffect(() => {
    api<Hak>('/absen/capabilities')
      .then(setHak)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
      })
  }, [lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Absen tidak tersedia di server saat ini.</strong>
          <p>Layanan ini sedang dialihkan. Data Master Personel tidak terpengaruh; coba lagi beberapa saat lagi.</p>
        </div>
      </section>
    )
  if (hak && !hak.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="status">
          <strong>Akun ini belum memiliki akses Absen.</strong>
          <p>Hubungi administrator untuk hak baca Absen Subbagsumda.</p>
        </div>
      </section>
    )
  const kelola = hak?.canManage === true
  const aktif: TabAbsen =
    tab === 'gabungan' || tab === 'rekap' || tab === 'keluar-masuk' || tab === 'luar-struktur' || tab === 'tutup-buku'
      ? tab
      : kelola && tab === 'formasi'
        ? 'formasi'
        : kelola && tab === 'impor'
          ? 'impor'
          : 'bagian'
  const tombol = (t: TabAbsen, label: string) => (
    <button type="button" className={aktif === t ? 'is-on' : ''} aria-pressed={aktif === t} onClick={() => onTab(t)}>
      {label}
    </button>
  )
  return (
    <section className="sdl-sumda sdl-absen">
      <nav className="sdl-sumda__tabs" aria-label="Bagian Absen">
        {tombol('bagian', 'Per bagian')}
        {tombol('gabungan', 'Gabungan')}
        {tombol('rekap', 'Rekap')}
        {tombol('keluar-masuk', 'Keluar-Masuk')}
        {tombol('luar-struktur', 'Luar Struktur')}
        {tombol('tutup-buku', 'Tutup buku')}
        {kelola && (
          <>
            {tombol('formasi', 'Formasi (DSP)')}
            {tombol('impor', 'Impor Excel')}
          </>
        )}
      </nav>
      {aktif === 'keluar-masuk' ? (
        <SumdaAbsenKeluarMasukR5H55 kelola={kelola} onLost={lost} />
      ) : aktif === 'luar-struktur' ? (
        <SumdaAbsenLuarStrukturR5H55 kelola={kelola} onLost={lost} />
      ) : aktif === 'rekap' ? (
        <SumdaAbsenRekapR5H53 kelola={kelola} periodeAwal={periodeRekap} onLost={lost} />
      ) : aktif === 'tutup-buku' ? (
        <SumdaAbsenTutupBukuR5H53
          kelola={kelola}
          onLost={lost}
          onRekap={(p) => {
            setPeriodeRekap(p)
            onTab('rekap')
          }}
        />
      ) : aktif === 'formasi' ? (
        <FormasiView onLost={lost} />
      ) : aktif === 'impor' ? (
        <SumdaAbsenImporR5H52 bisaSimpan={hak?.canImport === true} onLost={lost} onSelesai={() => onTab('bagian')} />
      ) : (
        <NominatifView
          key={aktif}
          gabungan={aktif === 'gabungan'}
          onLost={lost}
          kelola={kelola}
          onFormasi={() => onTab('formasi')}
        />
      )}
    </section>
  )
}

async function unduhXlsx(bagian: string) {
  const r = await fetch(`${SUMDA_BASE}/absen/unduh${bagian ? `?bagian=${enc(bagian)}` : ''}`, {
    credentials: 'same-origin',
    cache: 'no-store',
  })
  if (!r.ok) {
    const e = (r.headers.get('content-type') ?? '').includes('application/json')
      ? ((await r.json().catch(() => ({}))) as { error?: string })
      : {}
    throw Error(ERRORS_ABSEN[e.error ?? ''] ?? `Unduhan gagal (HTTP ${r.status}).`)
  }
  const nama = /filename="?([^";]+)"?/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? 'absen-nominatif.xlsx'
  const url = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = nama
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function NominatifView({
  gabungan,
  onLost,
  kelola,
  onFormasi,
}: {
  gabungan: boolean
  onLost: () => void
  kelola: boolean
  onFormasi: () => void
}) {
  const [daftar, setDaftar] = useState<DaftarBagian | null>(null)
  const [bagian, setBagian] = useState('')
  const [keadaan, setKeadaan] = useState<Keadaan | ''>('')
  const [tanda, setTanda] = useState('')
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [cari, setCari] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(gabungan ? 50 : 100)
  const [data, setData] = useState<Nominatif | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    api<DaftarBagian>('/absen/bagian')
      .then((d) => {
        setDaftar(d)
        if (!gabungan) setBagian((b) => b || d.items[0]?.id || (d.tanpaFormasi.length ? TANPA_FORMASI : ''))
      })
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [gabungan, onLost])
  useEffect(() => {
    const h = setTimeout(() => setCari(q.trim()), 300)
    return () => clearTimeout(h)
  }, [q])
  useEffect(() => {
    setPage(1)
  }, [bagian, keadaan, tanda, status, cari, size])
  const siap = gabungan || bagian !== ''
  const load = useCallback(async () => {
    if (!siap) return
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (!gabungan) p.set('bagian', bagian)
    if (keadaan) p.set('keadaan', keadaan)
    if (tanda) p.set('tanda', tanda)
    if (status) p.set('status', status)
    if (cari) p.set('q', cari)
    try {
      setData(await api<Nominatif>(`/absen?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [siap, gabungan, bagian, keadaan, tanda, status, cari, page, size, onLost])
  useEffect(() => {
    void load()
  }, [load])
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
  async function unduh() {
    setBusy(true)
    try {
      await unduhXlsx(gabungan ? '' : bagian === TANPA_FORMASI ? '' : bagian)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const r = data?.ringkasan
  const kosong = daftar !== null && daftar.items.length === 0 && daftar.tanpaFormasi.length === 0
  const nKolom = gabungan ? 9 : 8
  const saring = keadaan || tanda || status || cari
  return (
    <>
      <div className="sdl-sumda__toolbar">
        {!gabungan && (
          <label className="sdl-absen__pilih">
            <span className="sdl-sumda__sr">Bagian</span>
            <select value={bagian} onChange={(e) => setBagian(e.target.value)} disabled={!daftar}>
              {!bagian && <option value="">— Pilih bagian —</option>}
              {daftar?.items.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nama}
                </option>
              ))}
              {(daftar?.tanpaFormasi.length ?? 0) > 0 && (
                <option value={TANPA_FORMASI}>
                  Tanpa formasi ({angka(daftar!.tanpaFormasi.reduce((s, x) => s + x.jumlah, 0))} personel)
                </option>
              )}
            </select>
          </label>
        )}
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari</span>
          <input
            type="search"
            value={q}
            maxLength={100}
            placeholder="Cari nama, NRP/NIP, atau jabatan"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Keadaan slot</span>
          <select value={keadaan} onChange={(e) => setKeadaan(e.target.value as Keadaan | '')}>
            <option value="">Semua keadaan</option>
            {(Object.keys(KEADAAN) as Keadaan[]).map((k) => (
              <option key={k} value={k}>
                {KEADAAN[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Tanda</span>
          <select value={tanda} onChange={(e) => setTanda(e.target.value)}>
            <option value="">Semua (Polki/Polwan/PNS)</option>
            <option value="Polwan">Polwan</option>
            <option value="PNS Wanita">PNS wanita</option>
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Status penugasan</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua status</option>
            <option value="ada">Status terisi</option>
            <option value="kosong">Status kosong</option>
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" disabled={busy || !siap} onClick={() => void unduh()}>
          {busy ? 'Mengunduh…' : gabungan || bagian === TANPA_FORMASI ? 'Unduh Excel (semua bagian)' : 'Unduh Excel'}
        </button>
      </div>
      {r && (
        <p className="sdl-absen__ringkas" aria-live="polite">
          <span>
            DSP <b>{angka(r.dsp)}</b>
          </span>
          <span>
            terisi <b>{angka(r.terisi)}</b>
          </span>
          <span className={r.lowong ? 'is-lowong' : ''}>
            lowong <b>{angka(r.lowong)}</b>
          </span>
          <span className={r.lebih ? 'is-perhatian' : ''}>
            lebih <b>{angka(r.lebih)}</b>
          </span>
          <span className={r.diLuarFormasi ? 'is-perhatian' : ''}>
            di luar formasi <b>{angka(r.diLuarFormasi)}</b>
          </span>
          {saring && <span className="sdl-sumda__muted">· {angka(data!.total)} baris cocok saringan</span>}
        </p>
      )}
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      {kosong ? (
        <div className="panel sdl-sumda__notice" role="status">
          <strong>Formasi belum ada.</strong>
          <p>
            Isi bagian dan jabatan beserta DSP-nya
            {kelola ? (
              <>
                {' '}
                di tab{' '}
                <button type="button" className="sdl-sumda__link" onClick={onFormasi}>
                  Formasi (DSP)
                </button>
                , atau impor berkas Excel absen bulanan
              </>
            ) : (
              ' (butuh hak kelola Absen)'
            )}
            .
          </p>
        </div>
      ) : (
        <div className="panel table-panel">
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table sdl-absen__tabel">
              <caption className="sdl-sumda__sr">
                {gabungan ? 'Nominatif gabungan semua bagian' : 'Nominatif per bagian'}
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="is-num">
                    No
                  </th>
                  {gabungan && <th scope="col">Bagian</th>}
                  <th scope="col" className="sdl-absen__jab">
                    Jabatan
                  </th>
                  <th scope="col" className="sdl-absen__nama">
                    Nama
                  </th>
                  <th scope="col">Pangkat</th>
                  <th scope="col">NRP / NIP</th>
                  <th scope="col">Nivelering</th>
                  <th scope="col">Status</th>
                  <th scope="col">Jabatan lama</th>
                </tr>
              </thead>
              <tbody>
                {!siap || data === null ? (
                  <tr>
                    <td colSpan={nKolom} className="sdl-sumda__muted">
                      Memuat…
                    </td>
                  </tr>
                ) : data.items.length === 0 ? (
                  <tr>
                    <td colSpan={nKolom} className="sdl-sumda__empty">
                      <strong>Tidak ada baris yang cocok.</strong>
                      {saring && <span>Longgarkan saringan atau kosongkan pencarian.</span>}
                    </td>
                  </tr>
                ) : (
                  data.items.map((x, i) => {
                    const p = x.personel
                    return (
                      <tr
                        key={`${x.formasiId ?? x.bagian.nama}-${x.slot ?? ''}-${p?.id ?? i}`}
                        className={`is-${x.keadaan}`}
                      >
                        <td className="is-num sdl-sumda__mono">{(page - 1) * size + i + 1}</td>
                        {gabungan && <td>{x.bagian.nama || '—'}</td>}
                        <td className="sdl-absen__jab">
                          {x.jabatan || <span className="sdl-sumda__muted">—</span>}
                          {x.keadaan === 'lebih' && <span className="sdl-absen__keadaan is-lebih">Lebih dari DSP</span>}
                          {x.keadaan === 'luar' && <span className="sdl-absen__keadaan is-luar">Di luar formasi</span>}
                        </td>
                        <td className="sdl-absen__nama">
                          {p ? <strong>{p.nama}</strong> : <span className="sdl-absen__keadaan is-lowong">Lowong</span>}
                          {p?.tanda && p.tanda !== 'Polki' && (
                            <small>{p.tanda === 'PNS Wanita' ? 'PNS wanita' : p.tanda}</small>
                          )}
                        </td>
                        <td>{p ? p.pangkatLabel || p.pangkat || '—' : ''}</td>
                        <td className="sdl-sumda__mono">{p ? labelNomor(p) || '—' : ''}</td>
                        <td>{x.nivelering}</td>
                        <td className="sdl-sumda__mono">{p?.statusPenugasan ?? ''}</td>
                        <td>{p?.jabatanLama ?? ''}</td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
          <Pager pager={pager} label="baris" sizes={SIZES} />
        </div>
      )}
      <p className="sdl-sumda__rule">
        Slot dihitung dari formasi (DSP per jabatan) dan Master Personel Aktif: personel menempati slot jabatan di
        bagiannya menurut pangkat (Polri sebelum PNS, lalu nama). Slot yang tidak terisi tampil sebagai{' '}
        <strong>Lowong</strong>; personel melebihi DSP ditandai <strong>Lebih dari DSP</strong>; jabatan Master yang
        tidak ada di formasi ditandai <strong>Di luar formasi</strong>. Ubah nama, pangkat, jabatan, atau bagian
        personel di Master Personel.
      </p>
    </>
  )
}

function FormasiView({ onLost }: { onLost: () => void }) {
  const [bagianId, setBagianId] = useState('')
  const [data, setData] = useState<Formasi | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [formBagian, setFormBagian] = useState<{ item: BagianFormasi | null } | null>(null)
  const [formJabatan, setFormJabatan] = useState<{ item: Jabatan | null } | null>(null)
  const [aturUrutan, setAturUrutan] = useState(false)
  const load = useCallback(
    async (id: string) => {
      try {
        const d = await api<Formasi>(`/absen/formasi${id ? `?bagian=${enc(id)}` : ''}`)
        const pilih = id && d.bagian.some((b) => b.id === id) ? id : (d.bagian[0]?.id ?? '')
        setData(pilih === id ? d : await api<Formasi>(`/absen/formasi${pilih ? `?bagian=${enc(pilih)}` : ''}`))
        setBagianId(pilih)
        setError('')
      } catch (e) {
        if (e instanceof TidakTersedia) onLost()
        else if (e instanceof ApiError && e.code === 'not_found') void load('')
        else setError((e as Error).message)
      }
    },
    [onLost],
  )
  useEffect(() => {
    void load('')
  }, [load])
  const bagian = data?.bagian.find((b) => b.id === bagianId) ?? null
  const jabatan = data?.jabatan ?? []
  const gagal = (e: unknown) => {
    if (e instanceof TidakTersedia) {
      onLost()
      return
    }
    setError((e as Error).message)
    if (e instanceof ApiError && ['version_conflict', 'urutan_tidak_lengkap', 'not_found'].includes(e.code))
      void load(bagianId)
  }
  async function geser(i: number, arah: -1 | 1) {
    const j = i + arah
    if (busy || j < 0 || j >= jabatan.length) return
    const ids = jabatan.map((x) => x.id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    setBusy(true)
    try {
      await api('/absen/formasi/urutan', 'POST', { bagianId, ids })
      await load(bagianId)
    } catch (e) {
      gagal(e)
    } finally {
      setBusy(false)
    }
  }
  async function hapusJabatan(x: Jabatan) {
    if (
      busy ||
      !(await confirmDialog(
        `Hapus jabatan "${x.jabatan}" (DSP ${x.dsp}) dari formasi ${bagian?.nama ?? ''}? Personel Master tidak berubah; yang menjabatnya akan tampil "Di luar formasi".`,
        { confirmLabel: 'Hapus', danger: true },
      ))
    )
      return
    setBusy(true)
    try {
      await api(`/absen/formasi/jabatan/${enc(x.id)}?version=${x.version}`, 'DELETE')
      showToast('Jabatan dihapus.')
      await load(bagianId)
    } catch (e) {
      gagal(e)
    } finally {
      setBusy(false)
    }
  }
  async function hapusBagian() {
    if (!bagian || busy) return
    if (bagian.jumlahJabatan > 0) {
      setError(ERRORS_ABSEN.bagian_berisi)
      return
    }
    if (!(await confirmDialog(`Hapus bagian "${bagian.nama}" dari formasi?`, { confirmLabel: 'Hapus', danger: true })))
      return
    setBusy(true)
    try {
      await api(`/absen/formasi/bagian/${enc(bagian.id)}?version=${bagian.version}`, 'DELETE')
      showToast('Bagian dihapus.')
      await load('')
    } catch (e) {
      gagal(e)
    } finally {
      setBusy(false)
    }
  }
  const totalDsp = jabatan.reduce((s, x) => s + x.dsp, 0)
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-absen__pilih">
          <span className="sdl-sumda__sr">Bagian</span>
          <select
            value={bagianId}
            disabled={!data || data.bagian.length === 0}
            onChange={(e) => void load(e.target.value)}
          >
            {data?.bagian.length === 0 && <option value="">Belum ada bagian</option>}
            {data?.bagian.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nama}
              </option>
            ))}
          </select>
        </label>
        {bagian && (
          <>
            <button type="button" className="btn" disabled={busy} onClick={() => setFormBagian({ item: bagian })}>
              Ubah bagian
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => void hapusBagian()}>
              Hapus bagian
            </button>
          </>
        )}
        <span className="sdl-sumda__grow" />
        {(data?.bagian.length ?? 0) > 1 && (
          <button type="button" className="btn" disabled={busy} onClick={() => setAturUrutan(true)}>
            Urutan bagian
          </button>
        )}
        <button type="button" className="btn" disabled={busy || !data} onClick={() => setFormBagian({ item: null })}>
          Tambah bagian
        </button>
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      {data && data.bagian.length === 0 ? (
        <div className="panel sdl-sumda__notice" role="status">
          <strong>Belum ada bagian.</strong>
          <p>
            Tambah bagian satu per satu, atau impor berkas Excel absen bulanan di tab Impor Excel untuk membangun
            formasi sekaligus.
          </p>
        </div>
      ) : (
        bagian && (
          <>
            <p className="sdl-absen__ringkas">
              <span>
                {bagian.namaSingkat ? (
                  <>
                    Nama sheet <b className="sdl-sumda__mono">{bagian.namaSingkat}</b>
                  </>
                ) : (
                  'Nama sheet mengikuti nama bagian'
                )}
              </span>
              <span>
                urutan <b>{bagian.urutan || '—'}</b>
              </span>
              <span>
                jabatan <b>{angka(jabatan.length)}</b>
              </span>
              <span>
                slot DSP jabatan <b>{angka(totalDsp)}</b>
              </span>
              <span>
                kelompok <b>{bagian.kelompok}</b>
                {bagian.kelompokOtomatis && ' (otomatis)'}
              </span>
              <span>
                DSP resmi <b>{bagian.dspResmi === null ? '—' : angka(bagian.dspResmi)}</b>
              </span>
              {bagian.alias.length > 0 && (
                <span>
                  alias <b>{bagian.alias.join(', ')}</b>
                </span>
              )}
            </p>
            <div className="panel table-panel">
              <div className="table-scroll">
                <table className="data-table sdl-sumda__table sdl-absen__formasi">
                  <caption className="sdl-sumda__sr">Formasi jabatan {bagian.nama}</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="is-num">
                        No
                      </th>
                      <th scope="col">Jabatan</th>
                      <th scope="col">Nivelering</th>
                      <th scope="col" className="is-num">
                        DSP
                      </th>
                      <th scope="col">
                        <span className="sdl-sumda__sr">Aksi</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {jabatan.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="sdl-sumda__empty">
                          <strong>Bagian ini belum punya jabatan.</strong>
                          <span>Tambah jabatan beserta DSP-nya.</span>
                        </td>
                      </tr>
                    ) : (
                      jabatan.map((x, i) => (
                        <tr key={x.id}>
                          <td className="is-num sdl-sumda__mono">{i + 1}</td>
                          <td>{x.jabatan}</td>
                          <td>{x.nivelering || <span className="sdl-sumda__muted">—</span>}</td>
                          <td className="is-num sdl-sumda__mono">{x.dsp}</td>
                          <td className="sdl-kgb__aksi sdl-absen__aksi">
                            <button
                              type="button"
                              className="btn"
                              disabled={busy || i === 0}
                              aria-label={`Naikkan ${x.jabatan}`}
                              onClick={() => void geser(i, -1)}
                            >
                              Naik
                            </button>
                            <button
                              type="button"
                              className="btn"
                              disabled={busy || i === jabatan.length - 1}
                              aria-label={`Turunkan ${x.jabatan}`}
                              onClick={() => void geser(i, 1)}
                            >
                              Turun
                            </button>
                            <button
                              type="button"
                              className="btn"
                              disabled={busy}
                              aria-label={`Ubah ${x.jabatan}`}
                              onClick={() => setFormJabatan({ item: x })}
                            >
                              Ubah
                            </button>
                            <button
                              type="button"
                              className="btn"
                              disabled={busy}
                              aria-label={`Hapus ${x.jabatan}`}
                              onClick={() => void hapusJabatan(x)}
                            >
                              Hapus
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div className="sdl-absen__kaki">
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy}
                  onClick={() => setFormJabatan({ item: null })}
                >
                  Tambah jabatan
                </button>
              </div>
            </div>
          </>
        )
      )}
      <p className="sdl-sumda__rule">
        DSP = jumlah slot jabatan. Urutan jabatan menentukan urutan slot di nominatif dan unduhan. Nama jabatan dan
        bagian harus sama dengan isian Master Personel agar personel ditempatkan (huruf besar/kecil dan spasi tidak
        dibedakan).
      </p>
      {formBagian && (
        <FormBagian
          item={formBagian.item}
          onClose={() => setFormBagian(null)}
          onSaved={(id) => {
            setFormBagian(null)
            void load(id)
          }}
          onConflict={() => {
            setFormBagian(null)
            void load(bagianId)
          }}
        />
      )}
      {formJabatan && bagian && (
        <FormJabatan
          bagian={bagian}
          item={formJabatan.item}
          saran={data?.saran.jabatan ?? []}
          onClose={() => setFormJabatan(null)}
          onSaved={() => {
            setFormJabatan(null)
            void load(bagianId)
          }}
          onConflict={() => {
            setFormJabatan(null)
            void load(bagianId)
          }}
        />
      )}
      {aturUrutan && data && (
        <UrutanBagian
          bagian={data.bagian}
          onClose={() => setAturUrutan(false)}
          onSaved={() => {
            setAturUrutan(false)
            void load(bagianId)
          }}
          onConflict={() => {
            setAturUrutan(false)
            void load(bagianId)
          }}
        />
      )}
    </>
  )
}

function useKirim(onConflict: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function kirim(fn: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      if (e instanceof ApiError && ['version_conflict', 'urutan_tidak_lengkap', 'not_found'].includes(e.code)) {
        showToast(e.message)
        onConflict()
        return
      }
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, kirim }
}

function FormBagian({
  item,
  onClose,
  onSaved,
  onConflict,
}: {
  item: BagianFormasi | null
  onClose: () => void
  onSaved: (id: string) => void
  onConflict: () => void
}) {
  const [nama, setNama] = useState(item?.nama ?? '')
  const [singkat, setSingkat] = useState(item?.namaSingkat ?? '')
  const [urutan, setUrutan] = useState(item ? String(item.urutan) : '')
  const [dspResmi, setDspResmi] = useState(item?.dspResmi == null ? '' : String(item.dspResmi))
  const [kelompok, setKelompok] = useState<Kelompok | ''>(item && !item.kelompokOtomatis ? item.kelompok : '')
  const [alias, setAlias] = useState((item?.alias ?? []).join('\n'))
  const { busy, error, kirim } = useKirim(onConflict)
  const daftarAlias = alias
    .split('\n')
    .map((a) => a.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
  const aliasSah =
    daftarAlias.length <= 5 &&
    daftarAlias.every((a) => a.length >= 2 && a.length <= 60) &&
    new Set(daftarAlias.map((a) => a.toLowerCase())).size === daftarAlias.length
  const dspSah = /^\d{0,5}$/.test(dspResmi)
  const urutanSah = urutan === '' ? !item : /^\d{1,4}$/.test(urutan)
  const sheetSah = !/[\\/?*[\]:]/.test(singkat) && !/^'|'$/.test(singkat)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || nama.trim().length < 2 || !urutanSah || !sheetSah || !aliasSah || !dspSah) return
    const isi = {
      nama: nama.trim(),
      namaSingkat: singkat.trim(),
      ...(urutan !== '' ? { urutan: Number(urutan) } : {}),
      dspResmi: dspResmi === '' ? null : Number(dspResmi),
      kelompok: kelompok || null,
      alias: daftarAlias,
    }
    void kirim(async () => {
      const r = item
        ? await api<{ item: BagianFormasi }>(`/absen/formasi/bagian/${enc(item.id)}`, 'PATCH', {
            ...isi,
            urutan: Number(urutan),
            version: item.version,
          })
        : await api<{ item: BagianFormasi }>('/absen/formasi/bagian', 'POST', isi)
      showToast(item ? 'Bagian diperbarui.' : 'Bagian ditambahkan.')
      onSaved(r.item.id)
    })
  }
  const judul = item ? 'Ubah bagian' : 'Tambah bagian'
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={submit}>
        <header>
          <span className="sdl-progar__eyebrow">FORMASI ABSEN</span>
          <h2>{judul}</h2>
          <p>Nama bagian harus sama dengan isian Bagian di Master Personel.</p>
        </header>
        <div className="sdl-progar__fields">
          <label>
            <span>
              Nama bagian<b aria-hidden="true"> *</b>
            </span>
            <input value={nama} maxLength={200} required minLength={2} onChange={(e) => setNama(e.target.value)} />
          </label>
          <label>
            <span>Nama singkat (nama sheet Excel)</span>
            <input
              value={singkat}
              maxLength={31}
              placeholder="kosong = nama bagian"
              onChange={(e) => setSingkat(e.target.value)}
            />
            {!sheetSah && (
              <small className="sdl-sumda__galat">
                Nama sheet tidak boleh memuat \ / ? * [ ] : atau diawali/diakhiri tanda petik.
              </small>
            )}
          </label>
          <label>
            <span>Urutan{item && <b aria-hidden="true"> *</b>}</span>
            <input
              inputMode="numeric"
              value={urutan}
              maxLength={4}
              placeholder={item ? '' : 'kosong = paling akhir'}
              onChange={(e) => setUrutan(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <label>
            <span>DSP resmi bagian</span>
            <input
              inputMode="numeric"
              value={dspResmi}
              maxLength={5}
              placeholder="kosong = belum diisi"
              onChange={(e) => setDspResmi(e.target.value.replace(/\D/g, ''))}
            />
            <small>
              Angka DSP dari dokumen resmi, pembanding kolom DSP di Rekap per bagian. Berbeda dari jumlah slot jabatan.
            </small>
          </label>
          <label>
            <span>Kelompok rekap</span>
            <select value={kelompok} onChange={(e) => setKelompok(e.target.value as Kelompok | '')}>
              <option value="">Otomatis dari nama</option>
              <option value="Bag/Dit">Bag/Dit</option>
              <option value="Satgaswil">Satgaswil</option>
              <option value="Luar Struktur">Luar Struktur</option>
            </select>
            <small>
              Otomatis: nama diawali SATGASWIL → Satgaswil; LUAR STRUKTUR → Luar Struktur; selain itu Bag/Dit.
            </small>
          </label>
          <label>
            <span>Alias tujuan penugasan</span>
            <textarea
              rows={3}
              value={alias}
              placeholder={'Satu alias per baris, mis.\nSPRI'}
              onChange={(e) => setAlias(e.target.value)}
            />
            <small>
              Nama lain bagian ini di jabatan "… (PENUGASAN PD …)". Maksimal 5, masing-masing 2–60 karakter.
            </small>
            {!aliasSah && (
              <small className="sdl-sumda__galat">Alias maksimal 5, masing-masing 2–60 karakter, tanpa duplikat.</small>
            )}
          </label>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button
            type="submit"
            className="btn primary"
            disabled={busy || nama.trim().length < 2 || !urutanSah || !sheetSah || !aliasSah || !dspSah}
          >
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

function FormJabatan({
  bagian,
  item,
  saran,
  onClose,
  onSaved,
  onConflict,
}: {
  bagian: BagianFormasi
  item: Jabatan | null
  saran: string[]
  onClose: () => void
  onSaved: () => void
  onConflict: () => void
}) {
  const [jabatan, setJabatan] = useState(item?.jabatan ?? '')
  const [nivelering, setNivelering] = useState(item?.nivelering ?? '')
  const [dsp, setDsp] = useState(item ? String(item.dsp) : '1')
  const { busy, error, kirim } = useKirim(onConflict)
  const dspSah = /^\d{1,3}$/.test(dsp)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !jabatan.trim() || !dspSah) return
    const isi = { jabatan: jabatan.trim(), nivelering: nivelering.trim(), dsp: Number(dsp) }
    void kirim(async () => {
      if (item)
        await api(`/absen/formasi/jabatan/${enc(item.id)}`, 'PATCH', {
          ...isi,
          urutan: item.urutan,
          version: item.version,
        })
      else await api('/absen/formasi/jabatan', 'POST', { ...isi, bagianId: bagian.id })
      showToast(item ? 'Jabatan diperbarui.' : 'Jabatan ditambahkan.')
      onSaved()
    })
  }
  const judul = item ? 'Ubah jabatan' : 'Tambah jabatan'
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={submit}>
        <header>
          <span className="sdl-progar__eyebrow">FORMASI ABSEN</span>
          <h2>{judul}</h2>
          <p>{bagian.nama}</p>
        </header>
        <div className="sdl-progar__fields">
          <label>
            <span>
              Jabatan<b aria-hidden="true"> *</b>
            </span>
            <input
              value={jabatan}
              maxLength={200}
              required
              list="absen-saran-jabatan"
              onChange={(e) => setJabatan(e.target.value)}
            />
            <datalist id="absen-saran-jabatan">
              {saran.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
          <label>
            <span>Nivelering</span>
            <input
              value={nivelering}
              maxLength={100}
              placeholder="mis. IV.a"
              onChange={(e) => setNivelering(e.target.value)}
            />
          </label>
          <label>
            <span>
              DSP (jumlah slot)<b aria-hidden="true"> *</b>
            </span>
            <input
              inputMode="numeric"
              value={dsp}
              maxLength={3}
              required
              onChange={(e) => setDsp(e.target.value.replace(/\D/g, ''))}
            />
            <small>0–999. DSP 0 = jabatan tercatat tanpa slot; pemegangnya tampil "Lebih dari DSP".</small>
          </label>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={busy || !jabatan.trim() || !dspSah}>
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

function UrutanBagian({
  bagian,
  onClose,
  onSaved,
  onConflict,
}: {
  bagian: BagianFormasi[]
  onClose: () => void
  onSaved: () => void
  onConflict: () => void
}) {
  const [urut, setUrut] = useState(bagian)
  const { busy, error, kirim } = useKirim(onConflict)
  const geser = (i: number, arah: -1 | 1) =>
    setUrut((u) => {
      const v = [...u]
      ;[v[i], v[i + arah]] = [v[i + arah], v[i]]
      return v
    })
  const berubah = urut.some((b, i) => b.id !== bagian[i].id)
  return (
    <Shade onClose={onClose} label="Urutan bagian" busy={busy}>
      <div className="sdl-sumda__form">
        <header>
          <span className="sdl-progar__eyebrow">FORMASI ABSEN</span>
          <h2>Urutan bagian</h2>
          <p>Urutan ini dipakai untuk Gabungan, unduhan, dan kolom URUTAN BAGIAN (1, 2, 3, …).</p>
        </header>
        <ol className="sdl-absen__urutan">
          {urut.map((b, i) => (
            <li key={b.id}>
              <span className="sdl-sumda__mono">{i + 1}</span>
              <span>{b.nama}</span>
              <button
                type="button"
                className="btn"
                disabled={busy || i === 0}
                aria-label={`Naikkan ${b.nama}`}
                onClick={() => geser(i, -1)}
              >
                Naik
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy || i === urut.length - 1}
                aria-label={`Turunkan ${b.nama}`}
                onClick={() => geser(i, 1)}
              >
                Turun
              </button>
            </li>
          ))}
        </ol>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={busy || !berubah}
            onClick={() =>
              void kirim(async () => {
                await api('/absen/formasi/urutan', 'POST', { ids: urut.map((b) => b.id) })
                showToast('Urutan bagian disimpan.')
                onSaved()
              })
            }
          >
            {busy ? 'Menyimpan…' : 'Simpan urutan'}
          </button>
        </footer>
      </div>
    </Shade>
  )
}
