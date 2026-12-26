import type { Kol } from './tipe'
import { sel, n } from './format'
import { Tabel } from './Tabel'

export type DPolwan = {
  pangkat: (Kol & { kode: string; label: string; jumlah: number })[]
  lain: Kol & { jumlah: number }
  items: {
    bagianId: string | null
    nama: string
    kelompok: string | null
    polwan: number
    pnsWanita: number
    jumlah: number
  }[]
  total: { polwan: number; pnsWanita: number; jumlah: number }
}

export function Polwan({ d }: { d: DPolwan }) {
  const ada = d.pangkat.filter((p) => p.jumlah > 0)
  const kp = (x: Kol & { jumlah: number }) => (
    <>
      {sel(x.bagDit)}
      {sel(x.satgaswil)}
      {sel(x.luarStruktur)}
      {sel(x.tanpaFormasi)}
      <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(x.jumlah)}</td>
    </>
  )
  return (
    <div className="sdl-rekap__dua">
      <Tabel judul="Rekap Polwan dan PNS wanita per pangkat">
        <thead>
          <tr>
            <th scope="col" className="sdl-rekap__kepala">
              Pangkat
            </th>
            <th scope="col" className="is-num">
              Bag/Dit
            </th>
            <th scope="col" className="is-num">
              Satgaswil
            </th>
            <th scope="col" className="is-num">
              Luar Struktur
            </th>
            <th scope="col" className="is-num">
              Tanpa formasi
            </th>
            <th scope="col" className="is-num">
              Jumlah
            </th>
          </tr>
        </thead>
        <tbody>
          {ada.length === 0 && d.lain.jumlah === 0 ? (
            <tr>
              <td colSpan={6} className="sdl-sumda__muted">
                Tidak ada personel bertanda Polwan / PNS wanita.
              </td>
            </tr>
          ) : (
            <>
              {ada.map((p) => (
                <tr key={p.kode}>
                  <th scope="row" className="sdl-rekap__kepala">
                    {p.label}
                  </th>
                  {kp(p)}
                </tr>
              ))}
              {d.lain.jumlah > 0 && (
                <tr className="sdl-rekap__redup">
                  <th scope="row" className="sdl-rekap__kepala">
                    Lain
                  </th>
                  {kp(d.lain)}
                </tr>
              )}
            </>
          )}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="sdl-rekap__kepala">
              Total
            </th>
            <td colSpan={4} />
            <td className="is-num sdl-sumda__mono">{n(d.total.jumlah)}</td>
          </tr>
        </tfoot>
      </Tabel>
      <Tabel judul="Rekap Polwan dan PNS wanita per bagian">
        <thead>
          <tr>
            <th scope="col" className="sdl-rekap__kepala">
              Bagian
            </th>
            <th scope="col" className="is-num">
              Polwan
            </th>
            <th scope="col" className="is-num">
              PNS wanita
            </th>
            <th scope="col" className="is-num">
              Jumlah
            </th>
          </tr>
        </thead>
        <tbody>
          {d.items.map((i) => (
            <tr key={i.bagianId ?? 'tanpa'} className={i.bagianId ? '' : 'sdl-rekap__redup'}>
              <th scope="row" className="sdl-rekap__kepala">
                {i.nama}
              </th>
              {sel(i.polwan)}
              {sel(i.pnsWanita)}
              <td className="is-num sdl-sumda__mono sdl-rekap__jml">{n(i.jumlah)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="sdl-rekap__kepala">
              Jumlah
            </th>
            {sel(d.total.polwan)}
            {sel(d.total.pnsWanita)}
            {sel(d.total.jumlah)}
          </tr>
        </tfoot>
      </Tabel>
    </div>
  )
}
