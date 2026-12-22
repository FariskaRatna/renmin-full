import { useEffect, useState } from 'react'
import { TidakTersedia, makeApi, tgl } from './SumdaBersama'
import { ERRORS_KENDARAAN, TahapKendaraan, teksPemegang, type Kendaraan } from './SumdaKendaraan'
import '../subbagren/Progar.css'
import './SumdaPersonel.css'
import './SumdaKinerjaAset.css'
import './SumdaArsipLaporan.css'

type Tahap = 'H-14' | 'JATUH_TEMPO'
type AsetRingkas = {
  id: string
  kodeBmn: string
  nama: string
  lokasi: string
  kondisi: string
  jadwalPemeliharaan: string
  sisaHari: number | null
  tahap: Tahap | null
}
type Halaman = { items: AsetRingkas[]; total: number }
type Jadwal = { ringkas: Record<Tahap, number>; items: AsetRingkas[] }
type Ringkas = {
  terdaftar: number
  pemeliharaan: number
  usulanHapus: number
  kondisi: { label: string; jumlah: number }[]
  jadwal: Jadwal
}

type MenuLogistik = 'inventaris' | 'kendaraan' | 'arsip' | 'laporan'
const MAKS_KARTU = 8
const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak memegang hak baca Inventaris & BMN.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Inventaris & BMN tidak tersedia di server saat ini.')
const enc = encodeURIComponent
const sisaTeks = (n: number | null) =>
  n === null ? '' : n < 0 ? `lewat ${-n} hari` : n === 0 ? 'hari ini' : `${n} hari lagi`

type Nav = (menu: MenuLogistik, o?: { tab?: string; recordID?: string }) => void

export function SumdaLogistik({ onNavigate }: { onNavigate: Nav }) {
  return (
    <section className="sdl-sumda">
      <BlokInventaris onNavigate={onNavigate} />
      <BlokKendaraan onNavigate={onNavigate} />
    </section>
  )
}

function BlokInventaris({ onNavigate }: { onNavigate: Nav }) {
  const [data, setData] = useState<Ringkas | null>(null)
  const [error, setError] = useState('')
  const [tanpaHak, setTanpaHak] = useState(false)
  useEffect(() => {
    let batal = false
    ;(async () => {
      const caps = await api<{ canRead: boolean }>('/aset/capabilities')
      if (!caps.canRead) {
        if (!batal) setTanpaHak(true)
        return
      }
      const total = (q: string) => api<Halaman>(`/aset?size=5${q}`).then((h) => h.total)
      const [terdaftar, pemeliharaan, usulanHapus, opsi, jadwal] = await Promise.all([
        total(''),
        total(`&status=${enc('Pemeliharaan')}`),
        total(`&status=${enc('Usulan Penghapusan')}`),
        api<{ perKondisi: { label: string; jumlah: number }[] }>('/aset/opsi'),
        api<Jadwal>('/aset/jadwal'),
      ])
      const pk = opsi.perKondisi
      const kondisi =
        pk.length <= MAKS_KARTU
          ? pk
          : [
              ...pk.slice(0, MAKS_KARTU - 1),
              { label: 'Lainnya', jumlah: pk.slice(MAKS_KARTU - 1).reduce((n, k) => n + k.jumlah, 0) },
            ]
      if (!batal) setData({ terdaftar, pemeliharaan, usulanHapus, kondisi, jadwal })
    })().catch((e) => {
      if (!batal)
        setError(
          e instanceof TidakTersedia ? 'Inventaris & BMN tidak tersedia di server saat ini.' : (e as Error).message,
        )
    })
    return () => {
      batal = true
    }
  }, [])

  if (tanpaHak)
    return (
      <div className="panel sdl-sumda__notice" role="note">
        <strong>Ringkasan Inventaris &amp; BMN tidak ditampilkan.</strong>
        <p>
          Akun ini tidak memegang hak baca Inventaris &amp; BMN. Menu lain di samping tetap bisa dibuka sesuai hak akun.
        </p>
      </div>
    )
  if (error)
    return (
      <p className="sdl-progar__error" role="alert">
        {error}
      </p>
    )
  if (!data)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat ringkasan inventaris…
      </p>
    )
  const j = data.jadwal
  const max = Math.max(1, ...data.kondisi.map((k) => k.jumlah))
  return (
    <>
      <dl className="sdl-sumda__summary" aria-label="Ringkasan inventaris">
        <div>
          <dt>Aset terdaftar</dt>
          <dd>{data.terdaftar}</dd>
          <small>Belum dihapus</small>
        </div>
        <div className={j.ringkas.JATUH_TEMPO ? 'is-attention' : ''}>
          <dt>Pemeliharaan jatuh tempo</dt>
          <dd>{j.ringkas.JATUH_TEMPO}</dd>
          <small>{j.ringkas['H-14']} lagi dalam 14 hari</small>
        </div>
        <div>
          <dt>Sedang pemeliharaan</dt>
          <dd>{data.pemeliharaan}</dd>
          <small>
            <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('inventaris')}>
              Inventaris &amp; BMN
            </button>
          </small>
        </div>
        <div className={data.usulanHapus ? 'is-attention' : ''}>
          <dt>Usulan penghapusan</dt>
          <dd>{data.usulanHapus}</dd>
          <small>Menunggu keputusan Kasubbag</small>
        </div>
      </dl>

      <div className="sdl-sumda__split">
        <section className="panel sdl-sumda__block" aria-labelledby="logistik-jadwal-h">
          <header>
            <h2 id="logistik-jadwal-h">Jadwal pemeliharaan terdekat</h2>
            <button
              type="button"
              className="sdl-sumda__link"
              onClick={() => onNavigate('inventaris', { tab: 'jadwal' })}
            >
              Semua jadwal
            </button>
          </header>
          {j.items.length === 0 ? (
            <p className="sdl-sumda__muted">Tidak ada pemeliharaan yang jatuh tempo dalam 14 hari.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table sdl-sumda__table">
                <thead>
                  <tr>
                    <th>Aset</th>
                    <th>Lokasi</th>
                    <th className="is-num">Jadwal</th>
                  </tr>
                </thead>
                <tbody>
                  {j.items.slice(0, 8).map((a) => (
                    <tr
                      key={a.id}
                      className="sdl-sumda__click"
                      onClick={() => onNavigate('inventaris', { recordID: a.id })}
                    >
                      <td>
                        {a.nama}
                        <small className="sdl-sumda__sub sdl-sumda__mono">{a.kodeBmn}</small>
                      </td>
                      <td>{a.lokasi || <span className="sdl-sumda__muted">—</span>}</td>
                      <td className="is-num sdl-sumda__mono">
                        {tgl(a.jadwalPemeliharaan)}
                        <small>{sisaTeks(a.sisaHari)}</small>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="logistik-kondisi-h">
          <header>
            <h2 id="logistik-kondisi-h">Aset per kondisi</h2>
          </header>
          <table className="sdl-sumda__bars sdl-r5h32__bars--label">
            <caption className="sdl-sumda__sr">Jumlah aset belum dihapus per kondisi</caption>
            <tbody>
              {data.kondisi.map((k) => (
                <tr key={k.label}>
                  <th scope="row">{k.label}</th>
                  <td>
                    <span className="sdl-sumda__bar" style={{ width: `${(k.jumlah / max) * 100}%` }} />
                  </td>
                  <td className="is-num sdl-sumda__mono">{k.jumlah}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  )
}

type JadwalKendaraan = {
  ringkas: {
    pajak: Record<'H-30' | 'JATUH_TEMPO', number>
    stnk: Record<'H-30' | 'JATUH_TEMPO', number>
    servis: Record<'H-14' | 'JATUH_TEMPO', number>
  }
  items: {
    jenisJadwal: 'pajak' | 'stnk' | 'servis'
    tanggal: string
    sisaHari: number | null
    tahap: 'H-30' | 'H-14' | 'JATUH_TEMPO'
    kendaraan: Kendaraan
  }[]
}
const apiKendaraan = makeApi(ERRORS_KENDARAAN, 'Kendaraan Dinas tidak tersedia di server saat ini.')

function BlokKendaraan({ onNavigate }: { onNavigate: Nav }) {
  const [data, setData] = useState<{ total: number; jadwal: JadwalKendaraan } | null>(null)
  const [error, setError] = useState('')
  const [tanpaHak, setTanpaHak] = useState(false)
  useEffect(() => {
    let batal = false
    ;(async () => {
      const caps = await apiKendaraan<{ canRead: boolean }>('/kendaraan/capabilities')
      if (!caps.canRead) {
        if (!batal) setTanpaHak(true)
        return
      }
      const [h, jadwal] = await Promise.all([
        apiKendaraan<{ total: number }>('/kendaraan?size=5'),
        apiKendaraan<JadwalKendaraan>('/kendaraan/jadwal'),
      ])
      if (!batal) setData({ total: h.total, jadwal })
    })().catch((e) => {
      if (!batal)
        setError(
          e instanceof TidakTersedia ? 'Kendaraan Dinas tidak tersedia di server saat ini.' : (e as Error).message,
        )
    })
    return () => {
      batal = true
    }
  }, [])
  if (tanpaHak) return null
  const judul = (
    <header>
      <h2 id="logistik-kendaraan-h">Kendaraan dinas</h2>
      <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('kendaraan')}>
        Buka Kendaraan
      </button>
    </header>
  )
  if (error)
    return (
      <section className="panel sdl-sumda__block" aria-labelledby="logistik-kendaraan-h">
        {judul}
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      </section>
    )
  if (!data)
    return (
      <section className="panel sdl-sumda__block" aria-labelledby="logistik-kendaraan-h">
        {judul}
        <p className="sdl-sumda__muted" aria-live="polite">
          Memuat ringkasan kendaraan…
        </p>
      </section>
    )
  const r = data.jadwal.ringkas
  const pajak = r.pajak['H-30'] + r.pajak.JATUH_TEMPO
  const stnk = r.stnk['H-30'] + r.stnk.JATUH_TEMPO
  const servis = r.servis['H-14'] + r.servis.JATUH_TEMPO
  const jt = r.pajak.JATUH_TEMPO + r.stnk.JATUH_TEMPO
  return (
    <section className="panel sdl-sumda__block" aria-labelledby="logistik-kendaraan-h">
      {judul}
      <dl className="sdl-sumda__summary" aria-label="Ringkasan kendaraan">
        <div>
          <dt>Kendaraan terdaftar</dt>
          <dd>{data.total}</dd>
          <small>Belum dihapus</small>
        </div>
        <div className={jt ? 'is-attention' : ''}>
          <dt>Pajak/STNK ≤ 30 hari</dt>
          <dd>{pajak + stnk}</dd>
          <small>
            {pajak} pajak · {stnk} STNK{jt ? ` · ${jt} jatuh tempo` : ''}
          </small>
        </div>
        <div className={r.servis.JATUH_TEMPO ? 'is-attention' : ''}>
          <dt>Servis ≤ 14 hari</dt>
          <dd>{servis}</dd>
          <small>{r.servis.JATUH_TEMPO} jatuh tempo</small>
        </div>
      </dl>
      {data.jadwal.items.length === 0 ? (
        <p className="sdl-sumda__muted">Tidak ada pajak, STNK, atau servis yang mendekat.</p>
      ) : (
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table">
            <thead>
              <tr>
                <th>Kendaraan</th>
                <th>Pemegang</th>
                <th>Tahap</th>
                <th className="is-num">Tanggal</th>
              </tr>
            </thead>
            <tbody>
              {data.jadwal.items.slice(0, 8).map((i) => (
                <tr
                  key={`${i.jenisJadwal}:${i.kendaraan.id}`}
                  className="sdl-sumda__click"
                  onClick={() => onNavigate('kendaraan', { tab: 'jadwal', recordID: i.kendaraan.id })}
                >
                  <td>
                    {i.kendaraan.jenis}
                    {i.kendaraan.merekTipe ? ` ${i.kendaraan.merekTipe}` : ''}
                    <small className="sdl-sumda__sub sdl-sumda__mono">
                      {i.kendaraan.nopolDinas || i.kendaraan.golongan}
                    </small>
                  </td>
                  <td>{teksPemegang(i.kendaraan.pemegang) || <span className="sdl-sumda__muted">—</span>}</td>
                  <td>
                    <TahapKendaraan jenis={i.jenisJadwal} t={i.tahap} />
                  </td>
                  <td className="is-num sdl-sumda__mono">
                    {tgl(i.tanggal)}
                    <small>{sisaTeks(i.sisaHari)}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
