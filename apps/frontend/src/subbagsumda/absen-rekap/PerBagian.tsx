import { Tabel } from './Tabel'
import { sel, beda } from './format'

type ItemPB = {
  bagianId: string
  nama: string
  kelompok: string
  jumlah: number
  dspResmi: number | null
  selisih: number | null
  pinjamDalam: number | null
  pinjamLuar: number | null
  ril: number | null
  slotFormasi: number | null
  lowong: number | null
}

export type DPerBagian = {
  items: ItemPB[]
  tanpaFormasi: { jumlah: number }
  total: Omit<ItemPB, 'bagianId' | 'nama' | 'kelompok'> & { dspKosong: number }
  penugasan: {
    tanpaTujuan: { bagianId: string; jabatan: string; jumlah: number }[]
    tujuanGanda: { bagianId: string; jabatan: string; jumlah: number }[]
  }
}

export function PerBagian({ d }: { d: DPerBagian }) {
  const nama = new Map(d.items.map((i) => [i.bagianId, i.nama]))
  const masalah = [
    ...d.penugasan.tanpaTujuan.map((x) => ({ ...x, jenis: 'tujuan tidak dikenali' })),
    ...d.penugasan.tujuanGanda.map((x) => ({ ...x, jenis: 'tujuan dipakai dua bagian' })),
  ]
  return (
    <>
      <Tabel judul="Rekap per bagian">
        <thead>
          <tr>
            <th scope="col" className="is-num">
              No
            </th>
            <th scope="col" className="sdl-rekap__kepala">
              Bagian
            </th>
            <th scope="col">Kelompok</th>
            <th scope="col" className="is-num">
              Jumlah
            </th>
            <th scope="col" className="is-num">
              DSP
            </th>
            <th scope="col" className="is-num">
              +/−
            </th>
            <th scope="col" className="is-num">
              Pinjam di dalam
            </th>
            <th scope="col" className="is-num">
              Pinjam di luar
            </th>
            <th scope="col" className="is-num">
              Ril
            </th>
            <th scope="col" className="is-num">
              Slot formasi
            </th>
            <th scope="col" className="is-num">
              Lowong
            </th>
          </tr>
        </thead>
        <tbody>
          {d.items.map((i, k) => (
            <tr key={i.bagianId}>
              <td className="is-num sdl-sumda__mono">{k + 1}</td>
              <th scope="row" className="sdl-rekap__kepala">
                {i.nama}
              </th>
              <td>{i.kelompok}</td>
              {sel(i.jumlah)}
              {sel(i.dspResmi)}
              {beda(i.selisih)}
              {sel(i.pinjamDalam)}
              {sel(i.pinjamLuar)}
              {sel(i.ril)}
              {sel(i.slotFormasi)}
              {sel(i.lowong)}
            </tr>
          ))}
          {d.tanpaFormasi.jumlah > 0 && (
            <tr className="sdl-rekap__redup">
              <td />
              <th scope="row" className="sdl-rekap__kepala">
                Tanpa formasi
              </th>
              <td>–</td>
              {sel(d.tanpaFormasi.jumlah)}
              <td colSpan={7} className="sdl-sumda__muted">
                Bagian di Master Personel yang belum ada di formasi.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <td />
            <th scope="row" className="sdl-rekap__kepala">
              Jumlah
            </th>
            <td />
            {sel(d.total.jumlah)}
            {sel(d.total.dspResmi)}
            {beda(d.total.selisih)}
            {sel(d.total.pinjamDalam)}
            {sel(d.total.pinjamLuar)}
            {sel(d.total.ril)}
            {sel(d.total.slotFormasi)}
            {sel(d.total.lowong)}
          </tr>
        </tfoot>
      </Tabel>
      {(d.total.dspKosong > 0 || masalah.length > 0) && (
        <div className="sdl-rekap__catatan">
          {d.total.dspKosong > 0 && (
            <p>{d.total.dspKosong} bagian belum punya DSP resmi; DSP total hanya menjumlah yang sudah diisi.</p>
          )}
          {masalah.length > 0 && (
            <>
              <p>Jabatan penugasan yang tujuannya tidak bisa dipetakan (tambahkan alias di Formasi):</p>
              <ul>
                {masalah.map((m) => (
                  <li key={`${m.bagianId}${m.jabatan}${m.jenis}`}>
                    <b>{m.jabatan}</b> di {nama.get(m.bagianId) ?? '—'} · {m.jumlah} orang · {m.jenis}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </>
  )
}
