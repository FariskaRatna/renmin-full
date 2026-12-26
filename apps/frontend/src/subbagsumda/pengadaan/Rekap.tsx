import { useState, useEffect } from 'react'
import { tgl, SUMDA_BASE } from '../SumdaBersama'
import type { Caps, NavPengadaan, Paket, Halaman } from './tipe'
import { useRingkasan, api } from './api'
import { Ringkas4, StatusPaket } from './Komponen'
import { rupiah } from './format'

export function Rekap({ caps, onNavigate, onLost }: { caps: Caps; onNavigate: NavPengadaan; onLost: () => void }) {
  const { data: r, error } = useRingkasan(onLost)
  const [selesai, setSelesai] = useState<Paket[] | null>(null)
  useEffect(() => {
    api<Halaman<Paket>>('/pengadaan?status=Selesai&size=100')
      .then((h) => setSelesai(h.items))
      .catch(() => setSelesai([]))
  }, [])
  if (error)
    return (
      <p className="sdl-progar__error" role="alert">
        {error}
      </p>
    )
  if (!r)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat rekap…
      </p>
    )
  const totalNilai = r.total.nilai
  return (
    <section className="sdl-sumda">
      <div className="sdl-sumda__toolbar">
        <p className="sdl-sumda__rule">
          Ringkasan administratif pelaksanaan pengadaan berdasarkan data yang tercatat, per {tgl(r.hariIni)}.
        </p>
        <span className="sdl-sumda__grow" />
        {caps.canExport && (
          <a className="btn primary" href={`${SUMDA_BASE}/pengadaan/ekspor.csv`} download>
            Ekspor register (CSV)
          </a>
        )}
      </div>
      <Ringkas4 r={r} onNavigate={onNavigate} />
      <div className="sdl-r5h36__grafik">
        <section className="panel sdl-sumda__block" aria-labelledby="rk-st-h">
          <header>
            <h2 id="rk-st-h">Rekap status</h2>
            <span className="sdl-sumda__muted">Klik status untuk membuka daftarnya</span>
          </header>
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th className="is-num">Paket</th>
                  <th className="is-num">Nilai paket</th>
                </tr>
              </thead>
              <tbody>
                {r.perStatus.map((x) => (
                  <tr
                    key={x.status}
                    className="sdl-sumda__click"
                    onClick={() => onNavigate('paket', { tab: `status-${x.status}` })}
                  >
                    <td>
                      <StatusPaket s={x.status} />
                    </td>
                    <td className="is-num sdl-sumda__mono">{x.jumlah}</td>
                    <td className="is-num sdl-sumda__mono">{rupiah(x.nilai)}</td>
                  </tr>
                ))}
                <tr>
                  <td>
                    <strong>Jumlah</strong>
                  </td>
                  <td className="is-num sdl-sumda__mono">
                    <strong>{r.total.paket}</strong>
                  </td>
                  <td className="is-num sdl-sumda__mono">
                    <strong>{rupiah(totalNilai)}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="sdl-sumda__rule">Nilai paket tercatat, bukan realisasi anggaran resmi REN.</p>
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="rk-tg-h">
          <header>
            <h2 id="rk-tg-h">Ketepatan & tenggat</h2>
          </header>
          <dl className="sdl-r5h36__dua">
            <div>
              <dt>Selesai tepat waktu</dt>
              <dd>{r.ketepatan.tepat}</dd>
            </div>
            <div>
              <dt>Selesai terlambat</dt>
              <dd>{r.ketepatan.terlambat}</dd>
            </div>
            <div>
              <dt>Aktif lewat target</dt>
              <dd>{r.tenggat.lewat}</dd>
            </div>
            <div>
              <dt>Target ≤ 14 hari</dt>
              <dd>{r.tenggat.h7 + r.tenggat.h14}</dd>
            </div>
          </dl>
        </section>
      </div>
      <section className="panel sdl-sumda__block" aria-labelledby="rk-sr-h">
        <header>
          <h2 id="rk-sr-h">Serah terima</h2>
          <span className="sdl-sumda__muted">Paket selesai beserta tanggal serah terima</span>
        </header>
        {selesai === null ? (
          <p className="sdl-sumda__muted">Memuat…</p>
        ) : selesai.length === 0 ? (
          <p className="sdl-sumda__muted">Belum ada paket selesai.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table">
              <thead>
                <tr>
                  <th>Paket</th>
                  <th className="is-num">Nilai</th>
                  <th className="is-num">Target</th>
                  <th className="is-num">Serah terima</th>
                  <th>Ketepatan</th>
                </tr>
              </thead>
              <tbody>
                {selesai.map((p) => (
                  <tr
                    key={p.id}
                    className="sdl-sumda__click"
                    onClick={() => onNavigate('paket', { recordID: p.id, tab: 'hasil' })}
                  >
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{p.nama}</strong>
                        <span className="sdl-sumda__mono">{p.nomor}</span>
                      </div>
                    </td>
                    <td className="is-num sdl-sumda__mono">{rupiah(p.nilai)}</td>
                    <td className="is-num sdl-sumda__mono">{tgl(p.targetSelesai)}</td>
                    <td className="is-num sdl-sumda__mono">{tgl(p.tanggalSerahTerima)}</td>
                    <td>
                      {p.tanggalSerahTerima <= p.targetSelesai ? (
                        'Tepat waktu'
                      ) : (
                        <span className="sdl-r5h36__alasan">Terlambat</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  )
}
