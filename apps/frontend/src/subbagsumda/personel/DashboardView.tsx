import { useState, useEffect } from 'react'
import { TidakTersedia, BULAN, tgl, waktu } from '../SumdaBersama'
import type { SumdaNav, Dashboard, Aktivitas } from './tipe'
import { api } from './api'
import { NamaSel, TahapBadge, sisaTeks } from './Komponen'

export function DashboardView({ onNavigate, onLost }: { onNavigate: SumdaNav; onLost: () => void }) {
  const [data, setData] = useState<Dashboard | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<Dashboard>('/dashboard')
      .then(setData)
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError(e.message)
      })
  }, [onLost])
  if (error)
    return (
      <p className="sdl-progar__error" role="alert">
        {error}
      </p>
    )
  if (!data)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat ringkasan…
      </p>
    )
  const t = data.totals
  const max = Math.max(1, ...data.proyeksi.map((b) => b.jumlah))
  return (
    <section className="sdl-sumda">
      <dl className="sdl-sumda__summary" aria-label="Ringkasan personel">
        <div>
          <dt>Personel terdata</dt>
          <dd>{t.personel}</dd>
          <small>
            {t.aktif} aktif · {t.tidakAktif} tidak aktif
          </small>
        </div>
        <div className={t.belumDitinjau ? 'is-attention' : ''}>
          <dt>Alert pensiun ≤ 60 hari</dt>
          <dd>{t.alert}</dd>
          <small>{t.belumDitinjau} belum ditinjau</small>
        </div>
        <div>
          <dt>Data belum lengkap</dt>
          <dd>{t.belumLengkap}</dd>
          <small>Aktif tanpa tanggal pensiun atau jenis</small>
        </div>
        <div>
          <dt>Pensiun 6 bulan</dt>
          <dd>{t.enamBulan}</dd>
          <small>Bulan ini s.d. 5 bulan ke depan</small>
        </div>
        {t.karierMenunggu !== undefined && (
          <div className={t.karierMenunggu ? 'is-attention' : ''}>
            <dt>Karier menunggu keputusan</dt>
            <dd>{t.karierMenunggu}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('karier')}>
                Karier &amp; Mutasi
              </button>
            </small>
          </div>
        )}
        {t.kompetensiKedaluwarsa60 !== undefined && (
          <div className={t.kompetensiKedaluwarsa60 ? 'is-attention' : ''}>
            <dt>Kompetensi kedaluwarsa ≤ 60 hari</dt>
            <dd>{t.kompetensiKedaluwarsa60}</dd>
            <small>
              <button
                type="button"
                className="sdl-sumda__link"
                onClick={() => onNavigate('diklat', { tab: 'kompetensi' })}
              >
                Diklat &amp; Kompetensi
              </button>
            </small>
          </div>
        )}
        {t.cutiHariIni !== undefined && (
          <div>
            <dt>Sedang cuti hari ini</dt>
            <dd>{t.cutiHariIni}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('cuti', { tab: 'kalender' })}>
                Kalender cuti
              </button>
            </small>
          </div>
        )}
        {t.ukpTahunDepan !== undefined && (
          <div>
            <dt>UKP perwira tahun depan</dt>
            <dd>{t.ukpTahunDepan}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('ukp', { tab: 'rekap' })}>
                Prediksi &amp; Rekap UKP
              </button>
            </small>
          </div>
        )}
        {t.ukpBerkasBelumLengkap !== undefined && (
          <div className={t.ukpBerkasBelumLengkap ? 'is-attention' : ''}>
            <dt>Berkas UKP belum lengkap</dt>
            <dd>{t.ukpBerkasBelumLengkap}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('ukp', { tab: 'berkas' })}>
                Berkas UKP
              </button>{' '}
              · periode berikutnya
            </small>
          </div>
        )}
        {t.animoTahunDepan !== undefined && (
          <div>
            <dt>Animo SIP tahun depan</dt>
            <dd>{t.animoTahunDepan}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('animo', { tab: 'rekap' })}>
                Animo SIP
              </button>{' '}
              · kumulatif
            </small>
          </div>
        )}
        {typeof t.kgbJatuhTempo90 === 'number' && (
          <div>
            <dt>KGB jatuh tempo ≤ 90 hari</dt>
            <dd>{t.kgbJatuhTempo90}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('kgb', { tab: 'jadwal' })}>
                Jadwal KGB
              </button>
            </small>
          </div>
        )}
        {typeof t.kgbTerlewat === 'number' && (
          <div className={t.kgbTerlewat ? 'is-attention' : ''}>
            <dt>KGB terlewat</dt>
            <dd>{t.kgbTerlewat}</dd>
            <small>TMT KGB lewat, belum tercatat selesai</small>
          </div>
        )}
        {typeof t.slCalon === 'number' && (
          <div>
            <dt>Calon Satyalancana tahun ini</dt>
            <dd>{t.slCalon}</dd>
            <small>
              <button
                type="button"
                className="sdl-sumda__link"
                onClick={() => onNavigate('satyalancana', { tab: 'calon' })}
              >
                Satyalancana
              </button>{' '}
              · baru + tertunggak
            </small>
          </div>
        )}
        {t.cutiMenunggu !== undefined && (
          <div className={t.cutiMenunggu ? 'is-attention' : ''}>
            <dt>Cuti menunggu keputusan</dt>
            <dd>{t.cutiMenunggu}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('cuti')}>
                Cuti &amp; Perizinan
              </button>
            </small>
          </div>
        )}
        {typeof t.arsipRetensi30 === 'number' && (
          <div className={t.arsipRetensi30 ? 'is-attention' : ''}>
            <dt>Arsip retensi ≤ 30 hari</dt>
            <dd>{t.arsipRetensi30}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('arsip')}>
                Persuratan &amp; Arsip
              </button>{' '}
              ·{' '}
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('laporan')}>
                Laporan &amp; Analitik
              </button>
            </small>
          </div>
        )}
      </dl>

      <div className="sdl-sumda__split">
        <section className="panel sdl-sumda__block" aria-labelledby="sumda-alert-h">
          <header>
            <h2 id="sumda-alert-h">Alert terdekat</h2>
            <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('pensiun')}>
              Monitoring Pensiun
            </button>
          </header>
          {data.alertTerdekat.length === 0 ? (
            <p className="sdl-sumda__muted">Tidak ada personel yang pensiun dalam 60 hari.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table sdl-sumda__table">
                <thead>
                  <tr>
                    <th>Personel</th>
                    <th>Tahap</th>
                    <th className="is-num">Hitung mundur</th>
                    <th>Tinjau</th>
                  </tr>
                </thead>
                <tbody>
                  {data.alertTerdekat.map((a) => (
                    <tr
                      key={a.personel.id}
                      className="sdl-sumda__click"
                      onClick={() => onNavigate('personel', { recordID: a.personel.id })}
                    >
                      <td>
                        <NamaSel p={a.personel} />
                      </td>
                      <td>
                        <TahapBadge tahap={a.tahap} />
                      </td>
                      <td className="is-num sdl-sumda__mono">{sisaTeks(a.sisaHari)}</td>
                      <td>
                        {a.ditinjau ? (
                          <span className="sdl-sumda__muted">Sudah</span>
                        ) : (
                          <span className="sdl-sumda__flag">Belum</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="sumda-proj-h">
          <header>
            <h2 id="sumda-proj-h">Proyeksi pensiun 6 bulan</h2>
          </header>
          <table className="sdl-sumda__bars">
            <caption className="sdl-sumda__sr">Jumlah personel Aktif yang pensiun per bulan</caption>
            <tbody>
              {data.proyeksi.map((b) => (
                <tr key={b.bulan}>
                  <th scope="row">
                    {BULAN[Number(b.bulan.slice(5, 7)) - 1]} {b.bulan.slice(2, 4)}
                  </th>
                  <td>
                    <span className="sdl-sumda__bar" style={{ width: `${(b.jumlah / max) * 100}%` }} />
                  </td>
                  <td className="is-num sdl-sumda__mono">{b.jumlah}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <div className="sdl-sumda__split">
        <section className="panel sdl-sumda__block" aria-labelledby="sumda-near-h">
          <header>
            <h2 id="sumda-near-h">Terdekat pensiun</h2>
            <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('personel')}>
              Master Personel
            </button>
          </header>
          {data.terdekat.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada tanggal pensiun yang tercatat.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table sdl-sumda__table">
                <thead>
                  <tr>
                    <th>Personel</th>
                    <th>Bagian</th>
                    <th className="is-num">Tanggal pensiun</th>
                  </tr>
                </thead>
                <tbody>
                  {data.terdekat.map((p) => (
                    <tr
                      key={p.id}
                      className="sdl-sumda__click"
                      onClick={() => onNavigate('personel', { recordID: p.id })}
                    >
                      <td>
                        <NamaSel p={p} />
                      </td>
                      <td>{p.bagian || <span className="sdl-sumda__muted">—</span>}</td>
                      <td className="is-num sdl-sumda__mono">
                        {tgl(p.tanggalPensiun)}
                        <small>{sisaTeks(p.sisaHari)}</small>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="sumda-act-h">
          <header>
            <h2 id="sumda-act-h">Aktivitas terakhir</h2>
          </header>
          {data.aktivitas.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada aktivitas.</p>
          ) : (
            <ol className="sdl-sumda__log">
              {data.aktivitas.map((a, i) => (
                <li key={i}>
                  <span className="sdl-sumda__mono">{waktu(a.pada)}</span>
                  <span>
                    <strong>{aktivitasTeks(a)}</strong>
                    <small>{a.oleh}</small>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </section>
  )
}

function aktivitasTeks(a: Aktivitas) {
  const siapa = a.personelNama ?? 'personel (terarsip)'
  switch (a.jenis) {
    case 'personel.create':
      return `Menambah ${siapa}`
    case 'personel.update':
      return `Mengubah data ${siapa}`
    case 'personel.archive':
      return `Mengarsipkan ${siapa}`
    case 'pensiun.review':
      return `Meninjau alert ${String(a.rincian.tahap ?? '').replace('JATUH_TEMPO', 'jatuh tempo')} ${siapa}`
    case 'personel.salin_registry':
      return `Menyalin ${String(a.rincian.disalin ?? 0)} personel dari registry lama`
    case 'personel.impor':
      return `Mengimpor Excel: ${String(a.rincian.baru ?? 0)} baru, ${String(a.rincian.berubah ?? 0)} diperbarui`
    case 'personel.konversi_status':
      return 'Status personel disederhanakan menjadi Aktif / Tidak aktif'
    default:
      return a.jenis
  }
}
