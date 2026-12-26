import { useState, Fragment } from 'react'
import { sel, n } from './format'
import { Tabel } from './Tabel'

type IsiDetail = {
  n: Record<string, number>
  subtotal: Record<string, number>
  polri: number
  pns: number
  lainPolri: number
  lainPns: number
  tanpaPangkat: number
  total: number
}

export type DDetail = {
  kolom: { kode: string; label: string; kelompok: string }[]
  items: (IsiDetail & { bagianId: string; nama: string })[]
  tanpaFormasi: IsiDetail
  total: IsiDetail
}

const SUB_POLRI = [
  ['TAMTAMA', 'Tamtama'],
  ['BINTARA', 'Bintara'],
  ['PAMA', 'Pama'],
  ['PAMEN', 'Pamen'],
  ['PATI', 'Pati'],
]

const SUB_PNS = [
  ['PNS_I', 'Gol I'],
  ['PNS_II', 'Gol II'],
  ['PNS_III', 'Gol III'],
  ['PNS_IV', 'Gol IV'],
]

export function Detail({ d }: { d: DDetail }) {
  const [rinci, setRinci] = useState(false)
  const polri = d.kolom.filter((k) => !k.kelompok.startsWith('PNS'))
  const pns = d.kolom.filter((k) => k.kelompok.startsWith('PNS'))
  const baris = (nama: string, x: IsiDetail, kunci: string, kelas = '') => (
    <tr key={kunci} className={kelas}>
      <th scope="row" className="sdl-rekap__kepala">
        {nama}
      </th>
      {rinci
        ? polri.map((k) => <Fragment key={k.kode}>{sel(x.n[k.kode])}</Fragment>)
        : SUB_POLRI.map(([k]) => <Fragment key={k}>{sel(x.subtotal[k])}</Fragment>)}
      {sel(x.lainPolri)}
      <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(x.polri)}</td>
      {rinci
        ? pns.map((k) => <Fragment key={k.kode}>{sel(x.n[k.kode])}</Fragment>)
        : SUB_PNS.map(([k]) => <Fragment key={k}>{sel(x.subtotal[k])}</Fragment>)}
      {sel(x.lainPns)}
      <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(x.pns)}</td>
      {sel(x.tanpaPangkat)}
      <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(x.total)}</td>
    </tr>
  )
  return (
    <>
      <div className="sdl-rekap__alat">
        <label className="sdl-rekap__cek">
          <input type="checkbox" checked={rinci} onChange={(e) => setRinci(e.target.checked)} /> Tampilkan per pangkat
          (36 kolom)
        </label>
      </div>
      <Tabel judul="Rekap detail personel" kelas="is-lebar">
        <thead>
          <tr>
            <th scope="col" className="sdl-rekap__kepala">
              Bagian
            </th>
            {(rinci ? polri.map((k) => [k.kode, k.label]) : SUB_POLRI).map(([k, l]) => (
              <th key={k} scope="col" className="is-num">
                {l}
              </th>
            ))}
            <th scope="col" className="is-num">
              Lain
            </th>
            <th scope="col" className="is-num">
              Polri
            </th>
            {(rinci ? pns.map((k) => [k.kode, k.label.split(' / ')[1] ?? k.label]) : SUB_PNS).map(([k, l]) => (
              <th key={k} scope="col" className="is-num">
                {l}
              </th>
            ))}
            <th scope="col" className="is-num">
              Lain
            </th>
            <th scope="col" className="is-num">
              PNS
            </th>
            <th scope="col" className="is-num">
              Tanpa pangkat
            </th>
            <th scope="col" className="is-num">
              Polri + PNS
            </th>
          </tr>
        </thead>
        <tbody>
          {d.items.map((i) => baris(i.nama, i, i.bagianId))}
          {d.tanpaFormasi.total > 0 && baris('Tanpa formasi', d.tanpaFormasi, 'tanpa', 'sdl-rekap__redup')}
        </tbody>
        <tfoot>{baris('Jumlah', d.total, 'total')}</tfoot>
      </Tabel>
    </>
  )
}
