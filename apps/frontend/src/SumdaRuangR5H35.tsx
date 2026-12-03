import { useEffect, useState } from 'react'
import { TidakTersedia, makeApi, tgl } from './SumdaBersama'
import './ProgarR5H11.css'
import './SumdaPersonelR5H27.css'
import './SumdaR5H31.css'
import './SumdaR5H32.css'

/**
 * R5H35 (pemilik 2026-12-03): SUBBAGSUMDA dibagi tiga ruang kerja seperti SUBBAGREN — SDM, Logistik, Pengadaan.
 * Berkas ini berisi dashboard ruang kerja Logistik dan Pengadaan. Dashboard SDM tetap SumdaPersonelR5H27.
 *
 * Logistik hanya membaca endpoint Inventaris & BMN yang sudah ada (`/aset`, `/aset/jadwal`, hak
 * subbagsumda.inventaris.read). Tidak ada endpoint atau permission baru; ini pengelompokan NAVIGASI.
 */

type Tahap = 'H-14' | 'JATUH_TEMPO'
type AsetRingkas = { id: string; kodeBmn: string; nama: string; lokasi: string; kondisi: string; jadwalPemeliharaan: string; sisaHari: number | null; tahap: Tahap | null }
type Halaman = { items: AsetRingkas[]; total: number }
type Jadwal = { ringkas: Record<Tahap, number>; items: AsetRingkas[] }
type Ringkas = { terdaftar: number; pemeliharaan: number; usulanHapus: number; kondisi: { label: string; jumlah: number }[]; jadwal: Jadwal }

type MenuLogistik = 'inventaris' | 'arsip' | 'laporan'
const KONDISI = ['Baik', 'Perlu Pemeriksaan', 'Rusak Ringan', 'Rusak Berat']
const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak memegang hak baca Inventaris & BMN.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Inventaris & BMN tidak tersedia di server saat ini.')
const enc = encodeURIComponent
const sisaTeks = (n: number | null) => n === null ? '' : n < 0 ? `lewat ${-n} hari` : n === 0 ? 'hari ini' : `${n} hari lagi`

export function SumdaLogistikR5H35({ onNavigate }: { onNavigate: (menu: MenuLogistik, o?: { tab?: string; recordID?: string }) => void }) {
  const [data, setData] = useState<Ringkas | null>(null)
  const [error, setError] = useState('')
  const [tanpaHak, setTanpaHak] = useState(false)
  useEffect(() => {
    let batal = false
    ;(async () => {
      const caps = await api<{ canRead: boolean }>('/aset/capabilities')
      if (!caps.canRead) { if (!batal) setTanpaHak(true); return }
      const total = (q: string) => api<Halaman>(`/aset?size=5${q}`).then(h => h.total)
      const [terdaftar, pemeliharaan, usulanHapus, perKondisi, jadwal] = await Promise.all([
        total(''), total(`&status=${enc('Pemeliharaan')}`), total(`&status=${enc('Usulan Penghapusan')}`),
        Promise.all(KONDISI.map(k => total(`&kondisi=${enc(k)}`))), api<Jadwal>('/aset/jadwal'),
      ])
      if (!batal) setData({ terdaftar, pemeliharaan, usulanHapus, kondisi: KONDISI.map((k, i) => ({ label: k, jumlah: perKondisi[i] })), jadwal })
    })().catch(e => { if (!batal) setError(e instanceof TidakTersedia ? 'Inventaris & BMN tidak tersedia di server saat ini.' : (e as Error).message) })
    return () => { batal = true }
  }, [])

  if (tanpaHak) return <section className="sdl-sumda"><div className="panel sdl-sumda__notice" role="note">
    <strong>Ringkasan Logistik tidak ditampilkan.</strong>
    <p>Akun ini tidak memegang hak baca Inventaris &amp; BMN. Persuratan &amp; Arsip tetap bisa dibuka dari menu samping.</p>
  </div></section>
  if (error) return <p className="sdl-progar__error" role="alert">{error}</p>
  if (!data) return <p className="sdl-sumda__muted" aria-live="polite">Memuat ringkasan logistik…</p>
  const j = data.jadwal
  const max = Math.max(1, ...data.kondisi.map(k => k.jumlah))
  return <section className="sdl-sumda">
    <dl className="sdl-sumda__summary" aria-label="Ringkasan logistik">
      <div><dt>Aset terdaftar</dt><dd>{data.terdaftar}</dd><small>Belum dihapus</small></div>
      <div className={j.ringkas.JATUH_TEMPO ? 'is-attention' : ''}><dt>Pemeliharaan jatuh tempo</dt><dd>{j.ringkas.JATUH_TEMPO}</dd>
        <small>{j.ringkas['H-14']} lagi dalam 14 hari</small></div>
      <div><dt>Sedang pemeliharaan</dt><dd>{data.pemeliharaan}</dd>
        <small><button type="button" className="sdl-sumda__link" onClick={() => onNavigate('inventaris')}>Inventaris &amp; BMN</button></small></div>
      <div className={data.usulanHapus ? 'is-attention' : ''}><dt>Usulan penghapusan</dt><dd>{data.usulanHapus}</dd><small>Menunggu keputusan Kasubbag</small></div>
    </dl>

    <div className="sdl-sumda__split">
      <section className="panel sdl-sumda__block" aria-labelledby="logistik-jadwal-h">
        <header><h2 id="logistik-jadwal-h">Jadwal pemeliharaan terdekat</h2>
          <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('inventaris', { tab: 'jadwal' })}>Semua jadwal</button></header>
        {j.items.length === 0 ? <p className="sdl-sumda__muted">Tidak ada pemeliharaan yang jatuh tempo dalam 14 hari.</p>
          : <div className="table-scroll"><table className="data-table sdl-sumda__table">
            <thead><tr><th>Aset</th><th>Lokasi</th><th className="is-num">Jadwal</th></tr></thead>
            <tbody>{j.items.slice(0, 8).map(a => <tr key={a.id} className="sdl-sumda__click" onClick={() => onNavigate('inventaris', { recordID: a.id })}>
              <td>{a.nama}<small className="sdl-sumda__sub sdl-sumda__mono">{a.kodeBmn}</small></td>
              <td>{a.lokasi || <span className="sdl-sumda__muted">—</span>}</td>
              <td className="is-num sdl-sumda__mono">{tgl(a.jadwalPemeliharaan)}<small>{sisaTeks(a.sisaHari)}</small></td>
            </tr>)}</tbody>
          </table></div>}
      </section>
      <section className="panel sdl-sumda__block" aria-labelledby="logistik-kondisi-h">
        <header><h2 id="logistik-kondisi-h">Aset per kondisi</h2></header>
        <table className="sdl-sumda__bars sdl-r5h32__bars--label">
          <caption className="sdl-sumda__sr">Jumlah aset belum dihapus per kondisi</caption>
          <tbody>{data.kondisi.map(k => <tr key={k.label}>
            <th scope="row">{k.label}</th>
            <td><span className="sdl-sumda__bar" style={{ width: `${(k.jumlah / max) * 100}%` }} /></td>
            <td className="is-num sdl-sumda__mono">{k.jumlah}</td>
          </tr>)}</tbody>
        </table>
      </section>
    </div>
  </section>
}

/** Ruang kerja Pengadaan: belum ada modul (keputusan pemilik: kartu tetap tampil, isinya "belum tersedia"). */
export function SumdaPengadaanR5H35({ onNavigate }: { onNavigate: (menu: 'arsip') => void }) {
  return <section className="sdl-sumda">
    <div className="panel sdl-sumda__notice" role="note">
      <strong>Modul Pengadaan belum tersedia.</strong>
      <p>Pencatatan pengadaan barang dan jasa akan dibuat pada rilis berikutnya. Surat masuk, surat keluar, dan arsip
        dokumen pengadaan sudah bisa dikelola di <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('arsip')}>Persuratan &amp; Arsip</button>.</p>
    </div>
  </section>
}
