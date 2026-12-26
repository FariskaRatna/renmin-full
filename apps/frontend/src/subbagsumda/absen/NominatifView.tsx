import { useState, useEffect, useCallback, useMemo } from 'react'
import { TidakTersedia, labelNomor } from '../SumdaBersama'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { DaftarBagian, Keadaan, Nominatif } from './tipe'
import { api, unduhXlsx, angka } from './api'
import { TANPA_FORMASI, KEADAAN, SIZES } from './konstanta'

export function NominatifView({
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
