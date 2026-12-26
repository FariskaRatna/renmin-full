import { Fragment } from 'react'
import { sel, n } from './format'
import { Tabel } from './Tabel'

type TSP = { tersedia: number; sisa: number; pinjam?: number }

export type DJabatan = {
  nivelering: string[]
  grup: { label: string; nivelering: string[] }[]
  pinjamMulai: string
  items: { bagianId: string; nama: string; n: Record<string, TSP>; lain: TSP; total: TSP }[]
  total: { n: Record<string, TSP>; lain: TSP; total: TSP }
}

export function Jabatan({ d }: { d: DJabatan }) {
  const mulai = d.nivelering.indexOf(d.pinjamMulai)
  const sub = (k: string) => (d.nivelering.indexOf(k) >= mulai ? ['T', 'S', 'P'] : ['T', 'S'])
  const baris = (nama: string, x: { n: Record<string, TSP>; lain: TSP; total: TSP }, kunci: string) => (
    <tr key={kunci}>
      <th scope="row" className="sdl-rekap__kepala">
        {nama}
      </th>
      {d.nivelering.map((k) => (
        <Fragment key={k}>
          {sel(x.n[k].tersedia)}
          {sel(x.n[k].sisa)}
          {sub(k).length === 3 && sel(x.n[k].pinjam)}
        </Fragment>
      ))}
      {sel(x.lain.tersedia)}
      {sel(x.lain.sisa)}
      <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(x.total.tersedia)}</td>
      <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(x.total.sisa)}</td>
    </tr>
  )
  return (
    <>
      {d.items.length === 0 && (
        <p className="sdl-sumda__empty">
          <strong>Belum ada slot bernivelering yang dikenali.</strong>
          <span>Isi kolom Nivelering jabatan di Formasi (mis. IIIA1, IVB).</span>
        </p>
      )}
      <Tabel judul="Rekap ketersediaan jabatan berdasarkan golongan" kelas="is-lebar">
        <thead>
          <tr>
            <th scope="col" rowSpan={3} className="sdl-rekap__kepala">
              Bagian
            </th>
            {d.grup.map((g) => (
              <th
                key={g.label}
                scope="colgroup"
                className="sdl-rekap__gruphead"
                colSpan={g.nivelering.reduce((s, k) => s + sub(k).length, 0)}
              >
                {g.label}
              </th>
            ))}
            <th scope="colgroup" colSpan={2} rowSpan={2} className="sdl-rekap__gruphead">
              Lain
            </th>
            <th scope="colgroup" colSpan={2} rowSpan={2} className="sdl-rekap__gruphead">
              Total
            </th>
          </tr>
          <tr>
            {d.nivelering.map((k) => (
              <th key={k} scope="colgroup" colSpan={sub(k).length} className="sdl-sumda__mono">
                {k}
              </th>
            ))}
          </tr>
          <tr>
            {d.nivelering.map((k) =>
              sub(k).map((s) => (
                <th
                  key={k + s}
                  scope="col"
                  className="is-num"
                  title={s === 'T' ? 'Tersedia' : s === 'S' ? 'Sisa (lowong)' : 'Pinjam jabatan'}
                >
                  {s}
                </th>
              )),
            )}
            <th scope="col" className="is-num" title="Tersedia">
              T
            </th>
            <th scope="col" className="is-num" title="Sisa (lowong)">
              S
            </th>
            <th scope="col" className="is-num" title="Tersedia">
              T
            </th>
            <th scope="col" className="is-num" title="Sisa (lowong)">
              S
            </th>
          </tr>
        </thead>
        <tbody>{d.items.map((i) => baris(i.nama, i, i.bagianId))}</tbody>
        <tfoot>{baris('Total', d.total, 'total')}</tfoot>
      </Tabel>
      <p className="sdl-rekap__legenda">
        T = tersedia · S = sisa (lowong) · P = pinjam jabatan (mulai {d.pinjamMulai})
      </p>
    </>
  )
}
