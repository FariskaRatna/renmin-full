import { useEffect, useRef, useState } from 'react'
import { clickRow } from '../../umum/ClickableRow'
import { Pager, usePaged } from '../../umum/Pagination'
import { api } from './api'
import { fmt } from './format'
import { fallbackSectionLabel } from './konstanta'
import type { ArahanPantau, Pemantauan, Saringan } from './tipe'
import './PemantauanArahan.css'

const PILIHAN: { key: Saringan; label: string; jumlah: keyof Pemantauan['jumlah']; kosong: string }[] = [
  { key: 'semua', label: 'Semua', jumlah: 'semua', kosong: 'Belum ada disposisi atau arahan yang dikirim.' },
  {
    key: 'belum_diterima',
    label: 'Belum diterima',
    jumlah: 'belumDiterima',
    kosong: 'Semua penerima sudah menekan Terima.',
  },
  {
    key: 'belum_tindak_lanjut',
    label: 'Belum ditindaklanjuti',
    jumlah: 'belumTindakLanjut',
    kosong: 'Semua tujuan sudah melaporkan tindak lanjut.',
  },
  { key: 'terlambat', label: 'Lewat tenggat', jumlah: 'terlambat', kosong: 'Tidak ada yang melewati tenggat.' },
]

export const namaTujuan = (t: ArahanPantau['tujuan'][number]) =>
  t.section ? fallbackSectionLabel[t.section] || t.section : t.nama || '—'

/** `kunci` sudah huruf kecil. */
export const cocokPantau = (x: ArahanPantau, kunci: string) =>
  !kunci ||
  [x.title, x.nomorSurat ?? '', x.perihal ?? '', ...x.tujuan.map(namaTujuan)].some((v) =>
    v.toLocaleLowerCase('id-ID').includes(kunci),
  )

export function TabelPantau({
  items,
  resetKeys,
  onOpen,
}: {
  items: ArahanPantau[]
  resetKeys: unknown[]
  onOpen: (id: string) => void
}) {
  const { pageItems, pager } = usePaged(items, resetKeys)
  return (
    <>
      <div className="table-scroll">
        <table className="data-table sdl-pantau__tabel">
          <thead>
            <tr>
              <th>Disposisi / arahan</th>
              <th>Tujuan</th>
              <th>Diterima</th>
              <th>Ditindaklanjuti</th>
              <th>Tenggat</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((x) => {
              const belum = x.tujuan.filter((t) => !t.ditindaklanjuti).map(namaTujuan)
              return (
                <tr key={x.id} {...clickRow(() => onOpen(x.id), { label: `Buka ${x.perihal ?? x.title}` })}>
                  <td>
                    <strong>{x.incomingId ? (x.perihal ?? x.title) : x.title}</strong>
                    <small>
                      {x.incomingId ? `Surat ${x.nomorSurat ?? '—'}` : 'Arahan umum'}
                      {x.derajat === 'kilat' && ' · Kilat'}
                      {x.rahasia && ' · Rahasia'}
                    </small>
                    <small>Dikirim {fmt(x.createdAt)}</small>
                  </td>
                  <td data-label="Tujuan">
                    {x.tujuan.map(namaTujuan).join(', ')}
                    {belum.length > 0 && belum.length < x.tujuanTotal && (
                      <small>Belum melapor: {belum.join(', ')}</small>
                    )}
                  </td>
                  <td data-label="Diterima" className={x.diterima < x.penerima ? '' : 'is-lengkap'}>
                    {x.diterima} dari {x.penerima} orang
                  </td>
                  <td
                    data-label="Ditindaklanjuti"
                    className={x.tujuanDitindaklanjuti < x.tujuanTotal ? '' : 'is-lengkap'}
                  >
                    {x.tujuanDitindaklanjuti} dari {x.tujuanTotal} tujuan
                  </td>
                  <td data-label="Tenggat" className={x.terlambat ? 'is-terlambat' : ''}>
                    {x.dueAt ? fmt(x.dueAt) : 'Tanpa tenggat'}
                    {x.terlambat && <small>Lewat tenggat</small>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <Pager pager={pager} label="kiriman" />
    </>
  )
}

/** R5H58: disposisi surat dan arahan umum Kabagrenmin dalam satu daftar; angka saringan sama dengan dashboard. */
export function PemantauanArahan({
  saringan,
  onSaringan,
  onOpen,
  versi,
}: {
  saringan: Saringan
  onSaringan: (s: Saringan) => void
  onOpen: (id: string) => void
  versi: unknown
}) {
  const [data, setData] = useState<Pemantauan | null>(null)
  const [galat, setGalat] = useState('')
  const [cari, setCari] = useState('')
  const [ulang, setUlang] = useState(0)
  const urutan = useRef(0)
  useEffect(() => {
    const ini = ++urutan.current
    api<Pemantauan>(`/pemantauan${saringan === 'semua' ? '' : `?status=${saringan}`}`)
      .then((d) => {
        if (ini !== urutan.current) return
        setData(d)
        setGalat('')
      })
      .catch((e) => {
        if (ini === urutan.current) setGalat(e instanceof Error ? e.message : 'Pemantauan belum dapat dimuat.')
      })
    return () => {
      urutan.current++
    }
  }, [saringan, versi, ulang])

  const kunci = cari.trim().toLocaleLowerCase('id-ID')
  const tampil = (data?.items ?? []).filter((x) => cocokPantau(x, kunci))
  const pilihan = PILIHAN.find((p) => p.key === saringan) ?? PILIHAN[0]

  return (
    <section className="sdl-pantau" aria-label="Pemantauan disposisi dan arahan">
      <div className="sdl-pantau__alat">
        <div className="sdl-pantau__saringan" role="group" aria-label="Saring menurut status">
          {PILIHAN.map((p) => (
            <button
              type="button"
              key={p.key}
              className={p.key === saringan ? 'is-aktif' : ''}
              aria-pressed={p.key === saringan}
              onClick={() => onSaringan(p.key)}
            >
              {p.label} <b>{data ? data.jumlah[p.jumlah] : '—'}</b>
            </button>
          ))}
        </div>
        <input
          type="search"
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          placeholder="Cari perihal, nomor surat, atau tujuan"
          aria-label="Cari disposisi atau arahan"
        />
      </div>
      {galat && (
        <p className="sdl-pantau__kosong" role="alert">
          {galat}{' '}
          <button type="button" className="btn" onClick={() => setUlang((n) => n + 1)}>
            Coba lagi
          </button>
        </p>
      )}
      {data?.limited && (
        <p className="sdl-pantau__catatan">Menampilkan 500 kiriman terbaru. Angka di atas tetap menghitung semuanya.</p>
      )}
      {!data && !galat ? (
        <p className="sdl-pantau__kosong" role="status">
          Memuat pemantauan…
        </p>
      ) : data && tampil.length === 0 ? (
        <p className="sdl-pantau__kosong">{kunci ? 'Tidak ada yang cocok dengan pencarian.' : pilihan.kosong}</p>
      ) : data ? (
        <>
          <TabelPantau items={tampil} resetKeys={[saringan, kunci]} onOpen={onOpen} />
        </>
      ) : null}
    </section>
  )
}
