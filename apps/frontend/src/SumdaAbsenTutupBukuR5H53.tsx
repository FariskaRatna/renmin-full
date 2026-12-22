import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Pager, type PagerState } from './PaginationR5H5'
import { ApiError, Shade, TidakTersedia, labelNomor, makeApi } from './SumdaBersama'
import { ERRORS_ABSEN } from './SumdaAbsenGalat'
import { JENIS_KM, TabelKejadian, type JenisKm, type Kejadian, type RingkasJenis } from './SumdaAbsenKeluarMasukR5H55'
import { labelPeriode, waktu } from './SumdaAbsenRekapR5H53'
import { showToast } from './UIFeedback'
import './SumdaR5H53.css'

const api = makeApi(ERRORS_ABSEN, 'Tutup buku Absen tidak tersedia di server saat ini.')
const enc = encodeURIComponent
type Arsip = {
  periode: string
  versi: number
  aktif: boolean
  ditutupAt: string
  ditutupOleh: { id: string; nama: string }
  diganti: { at: string; oleh: { nama: string } } | null
  baris: number
  alasan: string
  keluarMasuk?: { jumlah: number; perJenis: Record<JenisKm, number> } | null
}
type Register = {
  items: Arsip[]
  bulanIni: string
  bulanLalu: string
  terakhir: { periode: string; versi: number } | null
}

export default function SumdaAbsenTutupBukuR5H53({
  kelola,
  onLost,
  onRekap,
}: {
  kelola: boolean
  onLost: () => void
  onRekap: (periode: string) => void
}) {
  const [reg, setReg] = useState<Register | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState<{ periode: string; ulang: boolean } | null>(null)
  const [lihat, setLihat] = useState<Arsip | null>(null)
  const [lihatKm, setLihatKm] = useState<Arsip | null>(null)
  const muat = useCallback(
    () =>
      api<Register>('/absen/tutup-buku')
        .then((d) => {
          setReg(d)
          setError('')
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
  if (lihat) return <NominatifArsip arsip={lihat} onKembali={() => setLihat(null)} onLost={onLost} />
  if (lihatKm) return <KeluarMasukArsip arsip={lihatKm} onKembali={() => setLihatKm(null)} onLost={onLost} />
  const t = reg?.terakhir ?? null
  const baru = reg ? [reg.bulanLalu, reg.bulanIni].filter((p) => !t || p > t.periode) : []
  const sudahIni = t?.periode === reg?.bulanIni
  return (
    <>
      {reg && (
        <div className="sdl-tutup__status" aria-live="polite">
          <p>
            {sudahIni ? (
              <>
                <b>{labelPeriode(reg.bulanIni)}</b> sudah ditutup (versi {t!.versi}).{' '}
              </>
            ) : (
              <>
                <b>{labelPeriode(reg.bulanIni)}</b> belum ditutup.{' '}
              </>
            )}
            {t && !sudahIni && (
              <span className="sdl-sumda__muted">
                Terakhir ditutup: {labelPeriode(t.periode)} v{t.versi}.
              </span>
            )}
          </p>
          {kelola && (
            <div className="sdl-tutup__aksi">
              {baru.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`btn${p === reg.bulanIni ? ' primary' : ''}`}
                  onClick={() => setForm({ periode: p, ulang: false })}
                >
                  Tutup buku {labelPeriode(p)}
                </button>
              ))}
              {t && (
                <button type="button" className="btn" onClick={() => setForm({ periode: t.periode, ulang: true })}>
                  Tutup ulang {labelPeriode(t.periode)}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-tutup__tabel">
            <caption className="sdl-sumda__sr">Register tutup buku Absen</caption>
            <thead>
              <tr>
                <th scope="col">Periode</th>
                <th scope="col" className="is-num">
                  Versi
                </th>
                <th scope="col" className="is-num">
                  Baris
                </th>
                <th scope="col" className="is-num">
                  Keluar-Masuk
                </th>
                <th scope="col">Ditutup</th>
                <th scope="col">Oleh</th>
                <th scope="col">Keterangan</th>
                <th scope="col">
                  <span className="sdl-sumda__sr">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {!reg ? (
                <tr>
                  <td colSpan={8} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : reg.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="sdl-sumda__empty">
                    <strong>Belum ada periode yang ditutup.</strong>
                    <span>Tutup buku membekukan nominatif dan lima rekap hari ini sebagai arsip bulan itu.</span>
                  </td>
                </tr>
              ) : (
                reg.items.map((a) => (
                  <tr key={`${a.periode}-${a.versi}`} className={a.aktif ? '' : 'sdl-rekap__redup'}>
                    <th scope="row">{labelPeriode(a.periode)}</th>
                    <td className="is-num sdl-sumda__mono">
                      v{a.versi}
                      {a.aktif && <span className="sdl-tutup__aktif">berlaku</span>}
                    </td>
                    <td className="is-num sdl-sumda__mono">{a.baris.toLocaleString('id-ID')}</td>
                    <td className="is-num sdl-sumda__mono">
                      {a.keluarMasuk ? (
                        a.keluarMasuk.jumlah.toLocaleString('id-ID')
                      ) : (
                        <span className="sdl-sumda__muted" title="Ditutup sebelum register Keluar-Masuk ada">
                          —
                        </span>
                      )}
                    </td>
                    <td className="sdl-sumda__mono sdl-tutup__waktu">{waktu(a.ditutupAt)}</td>
                    <td>{a.ditutupOleh.nama || '—'}</td>
                    <td className="sdl-tutup__ket">
                      {a.alasan && <span>{a.alasan}</span>}
                      {a.diganti && (
                        <small>
                          Diganti {waktu(a.diganti.at)} oleh {a.diganti.oleh.nama || '—'}
                        </small>
                      )}
                    </td>
                    <td className="sdl-absen__aksi">
                      <button
                        type="button"
                        className="btn"
                        aria-label={`Nominatif ${labelPeriode(a.periode)} versi ${a.versi}`}
                        onClick={() => setLihat(a)}
                      >
                        Nominatif
                      </button>
                      {a.keluarMasuk && (
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Keluar-Masuk ${labelPeriode(a.periode)} versi ${a.versi}`}
                          onClick={() => setLihatKm(a)}
                        >
                          Keluar-Masuk
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn"
                        aria-label={`Rekap ${labelPeriode(a.periode)} versi ${a.versi}`}
                        onClick={() => onRekap(a.aktif ? a.periode : `${a.periode}@${a.versi}`)}
                      >
                        Rekap
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="sdl-sumda__rule">
        Tutup buku menyimpan nominatif, lima rekap, dan kejadian Keluar-Masuk bulan itu (menurut TMT) saat itu sebagai
        arsip bulan tersebut; perubahan Master Personel, formasi, DSP, atau register Keluar-Masuk sesudahnya tidak
        mengubah arsip. Hanya bulan berjalan atau bulan lalu yang bisa ditutup, dan periode yang lebih lama dari yang
        terakhir ditutup terkunci. Tutup ulang membuat versi baru dengan alasan; versi lama tetap tersimpan.
      </p>
      {form && reg && (
        <FormTutup
          periode={form.periode}
          ulang={form.ulang}
          versi={form.ulang ? t!.versi : 0}
          onClose={() => setForm(null)}
          onSelesai={() => {
            setForm(null)
            void muat()
          }}
        />
      )}
    </>
  )
}

function FormTutup({
  periode,
  ulang,
  versi,
  onClose,
  onSelesai,
}: {
  periode: string
  ulang: boolean
  versi: number
  onClose: () => void
  onSelesai: () => void
}) {
  const [alasan, setAlasan] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const panjang = [...alasan.trim()].length
  const sah = ulang ? panjang >= 10 && panjang <= 500 : panjang <= 500
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !sah) return
    setBusy(true)
    setError('')
    try {
      const r = await api<{ item: Arsip }>('/absen/tutup-buku', 'POST', {
        periode,
        versi,
        ...(alasan.trim() ? { alasan: alasan.trim() } : {}),
      })
      showToast(
        `${labelPeriode(periode)} ditutup (versi ${r.item.versi}, ${r.item.baris.toLocaleString('id-ID')} baris).`,
      )
      onSelesai()
    } catch (err) {
      if (err instanceof ApiError && ['version_conflict', 'periode_terkunci'].includes(err.code)) {
        showToast(err.message)
        onSelesai()
        return
      }
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const judul = ulang ? `Tutup ulang ${labelPeriode(periode)}` : `Tutup buku ${labelPeriode(periode)}`
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">TUTUP BUKU ABSEN</span>
          <h2>{judul}</h2>
          <p>
            {ulang
              ? `Nominatif dan rekap hari ini disimpan sebagai versi ${versi + 1}. Versi ${versi} tetap tersimpan sebagai riwayat.`
              : 'Nominatif dan lima rekap hari ini dibekukan sebagai arsip periode ini. Sesudahnya periode yang lebih lama tidak bisa ditutup lagi.'}
          </p>
        </header>
        <div className="sdl-progar__fields">
          <label>
            <span>Alasan{ulang && <b aria-hidden="true"> *</b>}</span>
            <textarea
              rows={3}
              maxLength={500}
              value={alasan}
              required={ulang}
              placeholder={ulang ? 'mis. Koreksi jabatan 3 personel BAGOPS…' : 'Opsional…'}
              onChange={(e) => setAlasan(e.target.value)}
            />
            <small>
              {ulang ? '10–500 karakter. ' : ''}Alasan terlihat oleh semua yang bisa membuka Absen; tidak dicatat di log
              audit.
            </small>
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
          <button type="submit" className="btn primary" disabled={busy || !sah}>
            {busy ? 'Menyimpan…' : ulang ? 'Tutup ulang' : 'Tutup buku'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

type Baris = {
  keadaan: 'terisi' | 'lowong' | 'lebih' | 'luar'
  slot: number | null
  bagian: { id: string | null; nama: string }
  formasiId: string | null
  jabatan: string
  nivelering: string
  personel: {
    id: string
    nama: string
    pangkat: string
    pangkatLabel: string
    nrp: string
    nip: string
    tanda: string
    statusPenugasan: string
    jabatanLama: string
  } | null
}
type Hasil = {
  items: Baris[]
  total: number
  page: number
  size: number
  ringkasan: { dsp: number; terisi: number; lowong: number; lebih: number; diLuarFormasi: number }
}
const SIZES = [10, 50, 100] as const

function NominatifArsip({ arsip, onKembali, onLost }: { arsip: Arsip; onKembali: () => void; onLost: () => void }) {
  const [bagianList, setBagianList] = useState<{ id: string; nama: string }[]>([])
  const [bagian, setBagian] = useState('')
  const [q, setQ] = useState('')
  const [cari, setCari] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(50)
  const [data, setData] = useState<Hasil | null>(null)
  const [error, setError] = useState('')
  const vq = arsip.aktif ? '' : `versi=${arsip.versi}`
  useEffect(() => {
    api<{ parameter: { bagian: { id: string; nama: string }[] } }>(
      `/absen/rekap?jenis=perbagian&periode=${enc(arsip.periode)}${vq ? `&${vq}` : ''}`,
    )
      .then((d) => setBagianList(d.parameter.bagian))
      .catch(() => {})
  }, [arsip.periode, vq])
  useEffect(() => {
    const h = setTimeout(() => setCari(q.trim()), 300)
    return () => clearTimeout(h)
  }, [q])
  useEffect(() => {
    setPage(1)
  }, [bagian, cari, size])
  useEffect(() => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (!arsip.aktif) p.set('versi', String(arsip.versi))
    if (bagian) p.set('bagian', bagian)
    if (cari) p.set('q', cari)
    api<Hasil>(`/absen/tutup-buku/${enc(arsip.periode)}?${p}`)
      .then((d) => {
        setData(d)
        setError('')
      })
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [arsip, bagian, cari, page, size, onLost])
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
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <button type="button" className="btn" onClick={onKembali}>
          Kembali ke register
        </button>
        <h3 className="sdl-tutup__judul">
          Nominatif beku {labelPeriode(arsip.periode)} · v{arsip.versi}
          {arsip.aktif ? '' : ' (diganti)'}
        </h3>
        <span className="sdl-sumda__grow" />
        <label className="sdl-absen__pilih">
          <span className="sdl-sumda__sr">Bagian</span>
          <select value={bagian} onChange={(e) => setBagian(e.target.value)}>
            <option value="">Semua bagian</option>
            {bagianList.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nama}
              </option>
            ))}
            <option value="tanpa-formasi">Tanpa formasi</option>
          </select>
        </label>
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari</span>
          <input
            type="search"
            value={q}
            maxLength={100}
            placeholder="Cari nama, NRP/NIP, atau jabatan…"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </div>
      {r && (
        <p className="sdl-absen__ringkas">
          <span>
            DSP <b>{r.dsp.toLocaleString('id-ID')}</b>
          </span>
          <span>
            terisi <b>{r.terisi.toLocaleString('id-ID')}</b>
          </span>
          <span>
            lowong <b>{r.lowong.toLocaleString('id-ID')}</b>
          </span>
          <span>
            lebih <b>{r.lebih.toLocaleString('id-ID')}</b>
          </span>
          <span>
            di luar formasi <b>{r.diLuarFormasi.toLocaleString('id-ID')}</b>
          </span>
          <span className="sdl-sumda__muted">
            ditutup {waktu(arsip.ditutupAt)} oleh {arsip.ditutupOleh.nama}
          </span>
        </p>
      )}
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-absen__tabel">
            <caption className="sdl-sumda__sr">Nominatif beku</caption>
            <thead>
              <tr>
                <th scope="col" className="is-num">
                  No
                </th>
                <th scope="col">Bagian</th>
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
              {!data ? (
                <tr>
                  <td colSpan={9} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="sdl-sumda__empty">
                    <strong>Tidak ada baris yang cocok.</strong>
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
                      <td>{x.bagian.nama || '—'}</td>
                      <td className="sdl-absen__jab">
                        {x.jabatan || '—'}
                        {x.keadaan === 'lebih' && <span className="sdl-absen__keadaan is-lebih">Lebih dari DSP</span>}
                        {x.keadaan === 'luar' && <span className="sdl-absen__keadaan is-luar">Di luar formasi</span>}
                      </td>
                      <td className="sdl-absen__nama">
                        {p ? <strong>{p.nama}</strong> : <span className="sdl-absen__keadaan is-lowong">Lowong</span>}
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
    </>
  )
}

type HasilKm = {
  arsip: { periode: string; versi: number; aktif: boolean }
  tersedia: boolean
  items: Kejadian[]
  total: number
  page: number
  size: number
  ringkasan: RingkasJenis
}

function KeluarMasukArsip({ arsip, onKembali, onLost }: { arsip: Arsip; onKembali: () => void; onLost: () => void }) {
  const [jenis, setJenis] = useState<JenisKm | ''>('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(50)
  const [data, setData] = useState<HasilKm | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    setPage(1)
  }, [jenis, size])
  useEffect(() => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (!arsip.aktif) p.set('versi', String(arsip.versi))
    if (jenis) p.set('jenis', jenis)
    api<HasilKm>(`/absen/tutup-buku/${enc(arsip.periode)}/keluar-masuk?${p}`)
      .then((d) => {
        setData(d)
        setError('')
      })
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [arsip, jenis, page, size, onLost])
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
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <button type="button" className="btn" onClick={onKembali}>
          Kembali ke register
        </button>
        <h3 className="sdl-tutup__judul">
          Keluar-Masuk beku {labelPeriode(arsip.periode)} · v{arsip.versi}
          {arsip.aktif ? '' : ' (diganti)'}
        </h3>
        <span className="sdl-sumda__grow" />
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
      </div>
      {r && (
        <p className="sdl-absen__ringkas">
          {JENIS_KM.map((j) => (
            <span key={j}>
              {j.toLowerCase()} <b>{r[j].toLocaleString('id-ID')}</b>
            </span>
          ))}
          <span>
            jumlah <b>{r.jumlah.toLocaleString('id-ID')}</b>
          </span>
          <span className="sdl-sumda__muted">
            ditutup {waktu(arsip.ditutupAt)} oleh {arsip.ditutupOleh.nama}
          </span>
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
          judul="Kejadian Keluar-Masuk beku"
          kosong={
            <strong>
              {data && !data.tersedia
                ? 'Arsip ini ditutup sebelum register Keluar-Masuk ada.'
                : 'Tidak ada kejadian di bulan ini.'}
            </strong>
          }
        />
        <Pager pager={pager} label="kejadian" sizes={SIZES} />
      </div>
      <p className="sdl-sumda__rule">
        Kolom Master menunjukkan kecocokan dengan Master Personel <strong>saat tutup buku</strong>. Koreksi register
        sesudahnya tidak mengubah arsip ini; tutup ulang bila arsip perlu diperbarui.
      </p>
    </>
  )
}
