import { useState, useEffect, useCallback, useMemo } from 'react'
import { TidakTersedia, unduhCsv as unduhCsvSumda, BULAN, labelNomor, tgl } from '../SumdaBersama'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { Hak, Status, Jadwal, Awal, BarisJadwal } from './tipe'
import { api, ERRORS } from './api'
import { STATUS, KELAS, LABEL } from './konstanta'
import { angka, sisa } from './format'
import { FormKgb } from './FormKgb'

export function JadwalView({ onLost, hak }: { onLost: () => void; hak: Hak | null }) {
  const [status, setStatus] = useState<Status | ''>('')
  const [q, setQ] = useState('')
  const [cari, setCari] = useState('')
  const [bulan, setBulan] = useState('')
  const [tanda, setTanda] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(25)
  const [data, setData] = useState<Jadwal | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [catat, setCatat] = useState<Awal | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setCari(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])
  useEffect(() => {
    setPage(1)
  }, [status, cari, bulan, tanda, size])
  const saring = useCallback(
    (denganHalaman: boolean) => {
      const p = new URLSearchParams()
      if (denganHalaman) {
        p.set('page', String(page))
        p.set('size', String(size))
      }
      if (status) p.set('status', status)
      if (cari) p.set('q', cari)
      if (bulan) p.set('bulan', bulan)
      if (tanda) p.set('tanda', tanda)
      return p
    },
    [status, cari, bulan, tanda, page, size],
  )
  const load = useCallback(async () => {
    try {
      setData(await api<Jadwal>(`/kgb/jadwal?${saring(true)}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [saring, onLost])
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
    const p = new URLSearchParams()
    if (status) p.set('status', status)
    if (tanda === 'menjelang_pensiun') p.set('tanda', tanda)
    try {
      await unduhCsvSumda('kgb-jadwal', p.size ? `?${p}` : '', ERRORS)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const r = data?.ringkas
  const ambang = hak?.ambangHari ?? 90
  const kelola = hak?.canManage === true
  const kolom = kelola ? 8 : 7
  const bisaCatat = (x: BarisJadwal) =>
    kelola && x.usulan !== null && (x.status === 'terlewat' || x.status === 'jatuh_tempo')
  const pilihanBulan = useMemo(() => {
    const k = new Date()
    const out: { v: string; l: string }[] = []
    for (let i = -6; i <= 18; i++) {
      const d = new Date(k.getFullYear(), k.getMonth() + i, 1)
      out.push({
        v: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        l: `${BULAN[d.getMonth()]} ${d.getFullYear()}`,
      })
    }
    return out
  }, [])
  return (
    <>
      <div className="sdl-sumda__tabs sdl-kgb__status" role="group" aria-label="Saring status KGB">
        <button
          type="button"
          className={status === '' ? 'is-on' : ''}
          aria-pressed={status === ''}
          onClick={() => setStatus('')}
        >
          Semua
        </button>
        {STATUS.map((s) => (
          <button
            key={s.kode}
            type="button"
            className={status === s.kode ? 'is-on' : ''}
            aria-pressed={status === s.kode}
            onClick={() => setStatus(s.kode)}
          >
            {s.kode === 'jatuh_tempo' ? `Jatuh tempo ≤ ${ambang} hari` : s.label}
            <span>{r ? angka(r[s.kode]) : '–'}</span>
          </button>
        ))}
      </div>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari personel</span>
          <input
            type="search"
            value={q}
            maxLength={100}
            placeholder="Cari nama, NRP, atau NIP"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Bulan TMT KGB</span>
          <select value={bulan} onChange={(e) => setBulan(e.target.value)}>
            <option value="">Semua bulan</option>
            {pilihanBulan.map((b) => (
              <option key={b.v} value={b.v}>
                {b.l}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Tanda pensiun</span>
          <select value={tanda} onChange={(e) => setTanda(e.target.value)}>
            <option value="">Semua personel</option>
            <option value="menjelang_pensiun">KGB menjelang pensiun</option>
            <option value="setelah_pensiun">KGB setelah pensiun</option>
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        {hak?.canExport && (
          <button type="button" className="btn" disabled={busy} onClick={() => void unduh()}>
            {busy ? 'Mengunduh…' : 'Unduh CSV'}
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
          <table className="data-table sdl-sumda__table sdl-kgb__jadwal">
            <thead>
              <tr>
                <th>Personel</th>
                <th>Pangkat</th>
                <th className="is-num">TMT KGB</th>
                <th className="is-num">MKG</th>
                <th className="is-num">Sisa</th>
                <th>Status</th>
                <th className="is-num">Berikutnya</th>
                {kelola && (
                  <th>
                    <span className="sdl-sumda__sr">Aksi</span>
                  </th>
                )}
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
                    <strong>Tidak ada personel yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((x) => (
                  <tr key={x.personel.id}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{x.personel.nama}</strong>
                        <span className="sdl-sumda__mono">
                          {labelNomor(x.personel)}
                          {x.personel.bagian ? ` · ${x.personel.bagian}` : ''}
                        </span>
                      </div>
                    </td>
                    <td>{x.personel.pangkatLabel || x.personel.pangkat || '—'}</td>
                    <td className="is-num sdl-sumda__mono">
                      <strong>{x.tmtKgb ? tgl(x.tmtKgb) : '—'}</strong>
                    </td>
                    <td className="is-num sdl-sumda__mono">{x.mkg ?? (x.kgb || '—')}</td>
                    <td className={`is-num sdl-sumda__mono${x.status === 'terlewat' ? ' sdl-kgb__lewat' : ''}`}>
                      {x.status === 'tercatat' || x.status === 'belum_ada_tmt' ? '—' : sisa(x.sisaHari)}
                    </td>
                    <td>
                      <span className={KELAS[x.status]}>{LABEL[x.status]}</span>
                      {x.menjelangPensiun && (
                        <span className="sdl-sumda__flag" title={`Pensiun ${tgl(x.tanggalPensiun)}`}>
                          Menjelang pensiun
                        </span>
                      )}
                      {x.setelahPensiun && (
                        <span className="sdl-sumda__flag" title={`Pensiun ${tgl(x.tanggalPensiun)}`}>
                          Setelah pensiun
                        </span>
                      )}
                    </td>
                    <td className="is-num sdl-sumda__mono sdl-sumda__muted">
                      {x.usulan ? (
                        <>
                          {tgl(x.usulan.berikutnya)}
                          {x.usulan.mkgBerikutnya !== null && (
                            <small className="sdl-kgb__mkg">MKG {x.usulan.mkgBerikutnya}</small>
                          )}
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    {kelola && (
                      <td className="sdl-kgb__aksi">
                        {bisaCatat(x) && (
                          <button
                            type="button"
                            className="btn"
                            aria-label={`Catat KGB selesai ${x.personel.nama}`}
                            onClick={() =>
                              setCatat({ personel: x.personel, tmtKgb: x.tmtKgb, kgb: x.kgb, usulan: x.usulan })
                            }
                          >
                            Catat selesai
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="personel" />
      </div>
      <p className="sdl-sumda__rule">
        Jadwal dihitung dari kolom TMT KGB dan KGB (MKG) di Master Personel, untuk personel Aktif yang belum mencapai
        batas MKG. "Jatuh tempo" = TMT KGB dalam {ambang} hari ke depan; "Sudah tercatat" = KGB pada TMT itu sudah ada
        di register. KGB berikutnya = TMT + 2 tahun, MKG + 2. Tanda menjelang pensiun: TMT KGB jatuh dalam{' '}
        {hak?.bulanPensiun ?? 6} bulan terakhir sebelum tanggal pensiun.
      </p>
      {catat && (
        <FormKgb
          awal={catat}
          onClose={() => setCatat(null)}
          onSaved={() => {
            setCatat(null)
            void load()
          }}
          onReload={() => {
            setCatat(null)
            void load()
          }}
        />
      )}
    </>
  )
}
