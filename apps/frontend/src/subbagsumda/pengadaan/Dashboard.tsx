import { BlokBelanjaRutin } from '../SumdaBelanjaRutin'
import { tgl } from '../SumdaBersama'
import type { Caps, NavPengadaan } from './tipe'
import { useRingkasan } from './api'
import { Ringkas4, Fisik, StatusPaket, Batang } from './Komponen'
import { sisaTeks, rupiahRingkas, labelBulan } from './format'

export function Dashboard({ caps, onNavigate, onLost }: { caps: Caps; onNavigate: NavPengadaan; onLost: () => void }) {
  const { data: r, error } = useRingkasan(onLost)
  if (error)
    return (
      <p className="sdl-progar__error" role="alert">
        {error}
      </p>
    )
  if (!r)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat ringkasan pengadaan…
      </p>
    )
  const maxS = Math.max(...r.perStatus.map((x) => x.jumlah))
  const maxT = Math.max(...r.perTahap.map((x) => x.jumlah))
  const tg = [
    ['Lewat target', r.tenggat.lewat],
    ['≤ 7 hari', r.tenggat.h7],
    ['8–14 hari', r.tenggat.h14],
    ['> 14 hari', r.tenggat.lebih],
  ] as const
  const maxG = Math.max(...tg.map((x) => x[1]))
  const maxB = Math.max(...r.tren.map((x) => x.jumlah))
  const keadaan = r.perluPerhatian
    ? `${r.perluPerhatian} paket membutuhkan perhatian.`
    : r.mendekati
      ? `${r.mendekati} paket mendekati batas waktu.`
      : 'Tidak ada paket terlambat atau tertunda yang tercatat.'
  return (
    <section className="sdl-sumda">
      <BlokBelanjaRutin onBuka={() => onNavigate('rutin')} />
      <h2 className="sdl-r5h50__grup">
        Belanja Modal Almatsus <small>akun 532111 · paket pengadaan</small>
      </h2>
      <div className="sdl-sumda__toolbar">
        <p className="sdl-sumda__rule">
          <strong>{keadaan}</strong> Data per {tgl(r.hariIni)} (WIB).
        </p>
        <span className="sdl-sumda__grow" />
        {caps.canManage && (
          <button type="button" className="btn primary" onClick={() => onNavigate('paket', { tab: 'baru' })}>
            Registrasi paket Almatsus
          </button>
        )}
      </div>
      <Ringkas4 r={r} onNavigate={onNavigate} />
      <section className="panel sdl-sumda__block" aria-labelledby="ada-tl-h">
        <header>
          <h2 id="ada-tl-h">Yang perlu ditindaklanjuti</h2>
          <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('paket')}>
            Semua paket
          </button>
        </header>
        {r.tindakLanjut.length === 0 ? (
          <p className="sdl-sumda__muted">
            Tidak ada paket tertunda, terlambat, atau mendekati target dalam {caps.ambangHari} hari.
          </p>
        ) : (
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table">
              <thead>
                <tr>
                  <th>Paket</th>
                  <th>Tahap</th>
                  <th>Progres</th>
                  <th className="is-num">Target</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {r.tindakLanjut.map((p) => (
                  <tr key={p.id} className="sdl-sumda__click" onClick={() => onNavigate('paket', { recordID: p.id })}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{p.nama}</strong>
                        <span className="sdl-sumda__mono">{p.nomor}</span>
                      </div>
                    </td>
                    <td>{p.tahapLabel}</td>
                    <td>
                      <Fisik n={p.fisik} />
                    </td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">{tgl(p.targetSelesai)}</span>
                      <small className="sdl-sumda__sub">
                        <span className={`sdl-r5h36__alasan ${p.alasan === 'mendekati' ? 'is-mendekati' : ''}`}>
                          {p.alasan === 'tertunda' ? 'Tertunda' : sisaTeks(p.sisaHari)}
                        </span>
                      </small>
                    </td>
                    <td>
                      <StatusPaket s={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <div className="sdl-r5h36__grafik">
        <section className="panel sdl-sumda__block" aria-labelledby="ada-st-h">
          <header>
            <h2 id="ada-st-h">Paket per status</h2>
          </header>
          <table className="sdl-sumda__bars">
            <caption className="sdl-sumda__sr">Jumlah dan nilai paket per status</caption>
            <tbody>
              {r.perStatus.map((x) => (
                <Batang
                  key={x.status}
                  label={x.status}
                  n={x.jumlah}
                  max={maxS}
                  sub={rupiahRingkas(x.nilai)}
                  onClick={() => onNavigate('paket', { tab: `status-${x.status}` })}
                />
              ))}
            </tbody>
          </table>
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="ada-th-h">
          <header>
            <h2 id="ada-th-h">Sebaran tahapan</h2>
          </header>
          <table className="sdl-sumda__bars">
            <caption className="sdl-sumda__sr">Jumlah paket per tahap</caption>
            <tbody>
              {r.perTahap.map((x) => (
                <Batang
                  key={x.tahap}
                  label={`${x.tahap + 1}. ${x.label}`}
                  n={x.jumlah}
                  max={maxT}
                  onClick={() => onNavigate('paket', { tab: `tahap-${x.tahap}` })}
                />
              ))}
            </tbody>
          </table>
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="ada-tg-h">
          <header>
            <h2 id="ada-tg-h">Risiko tenggat</h2>
            <span className="sdl-sumda__muted">Paket aktif menurut sisa waktu</span>
          </header>
          <table className="sdl-sumda__bars">
            <caption className="sdl-sumda__sr">Paket aktif menurut sisa waktu ke target</caption>
            <tbody>
              {tg.map(([l, n]) => (
                <Batang key={l} label={l} n={n} max={maxG} />
              ))}
            </tbody>
          </table>
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="ada-tr-h">
          <header>
            <h2 id="ada-tr-h">Tren paket 6 bulan</h2>
            <span className="sdl-sumda__muted">Menurut bulan mulai</span>
          </header>
          <table className="sdl-sumda__bars">
            <caption className="sdl-sumda__sr">Jumlah paket per bulan mulai</caption>
            <tbody>
              {r.tren.map((x) => (
                <Batang
                  key={x.bulan}
                  label={labelBulan(x.bulan)}
                  n={x.jumlah}
                  max={maxB}
                  sub={x.jumlah ? rupiahRingkas(x.nilai) : undefined}
                  onClick={() => onNavigate('paket', { tab: `bulan-${x.bulan}` })}
                />
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <section className="panel sdl-sumda__block" aria-labelledby="ada-kt-h">
        <header>
          <h2 id="ada-kt-h">Ketepatan waktu paket selesai</h2>
          <span className="sdl-sumda__muted">Tanggal serah terima dibanding target</span>
        </header>
        <dl className="sdl-r5h36__dua">
          <div>
            <dt>Tepat waktu</dt>
            <dd>{r.ketepatan.tepat}</dd>
          </div>
          <div>
            <dt>Terlambat</dt>
            <dd>{r.ketepatan.terlambat}</dd>
          </div>
        </dl>
      </section>
    </section>
  )
}
