import { Fragment, useState, useCallback, useEffect } from 'react'
import { TidakTersedia, ApiError } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Kol, DspGol } from './tipe'
import { sel, n, beda, pct } from './format'
import { Tabel } from './Tabel'
import { api } from './api'

type BarisPP = Kol & { kode: string; label: string; golongan: string; ril: number }

type GolPP = {
  kode: string
  label: string
  pangkat: string[]
  dsp: number | null
  ril: number
  selisih: number | null
  persen: number | null
}

export type DPerPangkat = {
  baris: BarisPP[]
  subtotal: (Kol & { kode: string; label: string; ril: number })[]
  pnsBaris: BarisPP[]
  pns: (Kol & { kode: string; label: string; ril: number })[]
  golongan: GolPP[]
  jumlahPolri: Kol & { ril: number }
  jumlahPns: Kol & { ril: number }
  lain: { polri: Kol & { ril: number }; pns: Kol & { ril: number }; tanpaPangkat: Kol & { ril: number } }
  total: Kol & { ril: number; dsp: number | null; selisih: number | null; persen: number | null }
}

const kol = (x: Kol & { ril: number }) => (
  <>
    {sel(x.bagDit)}
    {sel(x.satgaswil)}
    {sel(x.luarStruktur)}
    {sel(x.tanpaFormasi)}
    {sel(x.ril)}
  </>
)

export function PerPangkat({ d }: { d: DPerPangkat }) {
  const golDari = new Map(d.golongan.map((g) => [g.pangkat[0], g]))
  const jml = new Map(d.golongan.map((g) => [g.pangkat[0], g.pangkat.length]))
  const dspSel = (kode: string) => {
    const g = golDari.get(kode)
    if (!g) return null
    const r = jml.get(kode)
    return (
      <>
        {
          <td rowSpan={r} className="is-num sdl-sumda__mono sdl-rekap__gol">
            {n(g.dsp)}
          </td>
        }
        <td
          rowSpan={r}
          className={`is-num sdl-sumda__mono sdl-rekap__gol${g.selisih !== null && g.selisih < 0 ? ' sdl-rekap__kurang' : ''}`}
        >
          {g.selisih === null ? '–' : g.selisih > 0 ? `+${n(g.selisih)}` : n(g.selisih)}
        </td>
        <td rowSpan={r} className="is-num sdl-sumda__mono sdl-rekap__gol">
          {g.persen === null ? '–' : `${g.persen.toLocaleString('id-ID', { minimumFractionDigits: 1 })}%`}
        </td>
      </>
    )
  }
  const bagianGol = (
    subs: DPerPangkat['subtotal'],
    baris: BarisPP[],
    lain: Kol & { ril: number },
    labelLain: string,
    jumlah: Kol & { ril: number },
    labelJumlah: string,
  ) => (
    <>
      {subs.map((s) => (
        <Fragment key={s.kode}>
          <tr className="sdl-rekap__grup">
            <th scope="colgroup" colSpan={9}>
              {s.label}
            </th>
          </tr>
          {baris
            .filter((b) => b.golongan === s.kode)
            .map((b) => (
              <tr key={b.kode}>
                <th scope="row" className="sdl-rekap__kepala">
                  {b.label}
                </th>
                {kol(b)}
                {dspSel(b.kode)}
              </tr>
            ))}
          <tr className="sdl-rekap__sub">
            <th scope="row" className="sdl-rekap__kepala">
              Jumlah {s.label}
            </th>
            {kol(s)}
            <td colSpan={3} />
          </tr>
        </Fragment>
      ))}
      {lain.ril > 0 && (
        <tr className="sdl-rekap__redup">
          <th scope="row" className="sdl-rekap__kepala">
            {labelLain}
          </th>
          {kol(lain)}
          <td colSpan={3} />
        </tr>
      )}
      <tr className="sdl-rekap__sub is-kuat">
        <th scope="row" className="sdl-rekap__kepala">
          {labelJumlah}
        </th>
        {kol(jumlah)}
        <td colSpan={3} />
      </tr>
    </>
  )
  return (
    <Tabel judul="Rekap personel per pangkat">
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
            Jumlah ril
          </th>
          <th scope="col" className="is-num">
            DSP
          </th>
          <th scope="col" className="is-num">
            +/−
          </th>
          <th scope="col" className="is-num">
            %
          </th>
        </tr>
      </thead>
      <tbody>
        {bagianGol(d.subtotal, d.baris, d.lain.polri, 'Lain (Polri)', d.jumlahPolri, 'Jumlah Polri')}
        {bagianGol(d.pns, d.pnsBaris, d.lain.pns, 'Lain (PNS)', d.jumlahPns, 'Jumlah PNS')}
        {d.lain.tanpaPangkat.ril > 0 && (
          <tr className="sdl-rekap__redup">
            <th scope="row" className="sdl-rekap__kepala">
              Tanpa pangkat
            </th>
            {kol(d.lain.tanpaPangkat)}
            <td colSpan={3} />
          </tr>
        )}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row" className="sdl-rekap__kepala">
            Total
          </th>
          {kol(d.total)}
          {sel(d.total.dsp)}
          {beda(d.total.selisih)}
          {pct(d.total.persen)}
        </tr>
      </tfoot>
    </Tabel>
  )
}

export function DspGolongan({ kelola, onLost, onSaved }: { kelola: boolean; onLost: () => void; onSaved: () => void }) {
  const [items, setItems] = useState<DspGol[] | null>(null)
  const [isi, setIsi] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const muat = useCallback(
    () =>
      api<{ items: DspGol[] }>('/absen/dsp-golongan')
        .then((d) => {
          setItems(d.items)
          setIsi(Object.fromEntries(d.items.map((i) => [i.golongan, i.dsp === null ? '' : String(i.dsp)])))
        })
        .catch((e) => {
          if (e instanceof TidakTersedia) onLost()
          else setError((e as Error).message)
        }),
    [onLost],
  )
  useEffect(() => {
    void muat()
  }, [muat])
  if (!items) return null
  const berubah = items.filter((i) => (isi[i.golongan] === '' ? null : Number(isi[i.golongan])) !== i.dsp)
  async function simpan() {
    setBusy(true)
    setError('')
    try {
      await api('/absen/dsp-golongan', 'PUT', {
        items: berubah.map((i) => ({
          golongan: i.golongan,
          dsp: isi[i.golongan] === '' ? null : Number(isi[i.golongan]),
          version: i.version,
        })),
      })
      showToast('DSP golongan disimpan.')
      await muat()
      onSaved()
    } catch (e) {
      if (e instanceof ApiError && e.code === 'version_conflict') {
        showToast(e.message)
        await muat()
      } else setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="panel sdl-rekap__dsp" aria-labelledby="dsp-gol-judul">
      <header>
        <h3 id="dsp-gol-judul">DSP per golongan</h3>
        <p>
          {kelola
            ? 'Angka DSP resmi per golongan. Kosongkan bila belum ada. Berlaku untuk rekap hari ini; arsip yang sudah ditutup tidak berubah.'
            : 'Angka DSP resmi per golongan (diisi pengelola Absen).'}
        </p>
      </header>
      <div className="sdl-rekap__dsp-isi">
        {items.map((i) => (
          <label key={i.golongan}>
            <span>{i.label}</span>
            {kelola ? (
              <input
                inputMode="numeric"
                autoComplete="off"
                name={`dsp-${i.golongan}`}
                maxLength={5}
                value={isi[i.golongan] ?? ''}
                disabled={busy}
                aria-label={`DSP ${i.label}`}
                onChange={(e) => setIsi((s) => ({ ...s, [i.golongan]: e.target.value.replace(/\D/g, '') }))}
              />
            ) : (
              <b className="sdl-sumda__mono">{n(i.dsp)}</b>
            )}
          </label>
        ))}
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      {kelola && (
        <footer>
          <button
            type="button"
            className="btn primary"
            disabled={busy || berubah.length === 0}
            onClick={() => void simpan()}
          >
            {busy ? 'Menyimpan…' : berubah.length ? `Simpan ${berubah.length} perubahan` : 'Simpan'}
          </button>
        </footer>
      )}
    </section>
  )
}
