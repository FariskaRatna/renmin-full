import { useState, useEffect, useMemo, useCallback } from 'react'
import { TidakTersedia, SUMDA_BASE } from '../SumdaBersama'
import type { Opsi, Tampil, Daftar, Item, Bulan } from './tipe'
import { api, R } from './api'
import { bulanIni, angka, rp, negatif, persen } from './format'
import { BLN } from './konstanta'
import { Sisa } from './Komponen'
import { DialogItem } from './DialogItem'

export function TabelRpd({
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
