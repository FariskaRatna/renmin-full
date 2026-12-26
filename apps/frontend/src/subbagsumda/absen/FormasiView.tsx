import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, ApiError } from '../SumdaBersama'
import { confirmDialog, showToast } from '../../umum/UIFeedback'
import { ERRORS_ABSEN } from '../SumdaAbsenGalat'
import type { Formasi, BagianFormasi, Jabatan } from './tipe'
import { api, enc, angka } from './api'
import { FormBagian } from './FormBagian'
import { FormJabatan } from './FormJabatan'
import { UrutanBagian } from './UrutanBagian'

export function FormasiView({ onLost }: { onLost: () => void }) {
  const [bagianId, setBagianId] = useState('')
  const [data, setData] = useState<Formasi | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [formBagian, setFormBagian] = useState<{ item: BagianFormasi | null } | null>(null)
  const [formJabatan, setFormJabatan] = useState<{ item: Jabatan | null } | null>(null)
  const [aturUrutan, setAturUrutan] = useState(false)
  const load = useCallback(
    async (id: string) => {
      try {
        const d = await api<Formasi>(`/absen/formasi${id ? `?bagian=${enc(id)}` : ''}`)
        const pilih = id && d.bagian.some((b) => b.id === id) ? id : (d.bagian[0]?.id ?? '')
        setData(pilih === id ? d : await api<Formasi>(`/absen/formasi${pilih ? `?bagian=${enc(pilih)}` : ''}`))
        setBagianId(pilih)
        setError('')
      } catch (e) {
        if (e instanceof TidakTersedia) onLost()
        else if (e instanceof ApiError && e.code === 'not_found') void load('')
        else setError((e as Error).message)
      }
    },
    [onLost],
  )
  useEffect(() => {
    void load('')
  }, [load])
  const bagian = data?.bagian.find((b) => b.id === bagianId) ?? null
  const jabatan = data?.jabatan ?? []
  const gagal = (e: unknown) => {
    if (e instanceof TidakTersedia) {
      onLost()
      return
    }
    setError((e as Error).message)
    if (e instanceof ApiError && ['version_conflict', 'urutan_tidak_lengkap', 'not_found'].includes(e.code))
      void load(bagianId)
  }
  async function geser(i: number, arah: -1 | 1) {
    const j = i + arah
    if (busy || j < 0 || j >= jabatan.length) return
    const ids = jabatan.map((x) => x.id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    setBusy(true)
    try {
      await api('/absen/formasi/urutan', 'POST', { bagianId, ids })
      await load(bagianId)
    } catch (e) {
      gagal(e)
    } finally {
      setBusy(false)
    }
  }
  async function hapusJabatan(x: Jabatan) {
    if (
      busy ||
      !(await confirmDialog(
        `Hapus jabatan "${x.jabatan}" (DSP ${x.dsp}) dari formasi ${bagian?.nama ?? ''}? Personel Master tidak berubah; yang menjabatnya akan tampil "Di luar formasi".`,
        { confirmLabel: 'Hapus', danger: true },
      ))
    )
      return
    setBusy(true)
    try {
      await api(`/absen/formasi/jabatan/${enc(x.id)}?version=${x.version}`, 'DELETE')
      showToast('Jabatan dihapus.')
      await load(bagianId)
    } catch (e) {
      gagal(e)
    } finally {
      setBusy(false)
    }
  }
  async function hapusBagian() {
    if (!bagian || busy) return
    if (bagian.jumlahJabatan > 0) {
      setError(ERRORS_ABSEN.bagian_berisi)
      return
    }
    if (!(await confirmDialog(`Hapus bagian "${bagian.nama}" dari formasi?`, { confirmLabel: 'Hapus', danger: true })))
      return
    setBusy(true)
    try {
      await api(`/absen/formasi/bagian/${enc(bagian.id)}?version=${bagian.version}`, 'DELETE')
      showToast('Bagian dihapus.')
      await load('')
    } catch (e) {
      gagal(e)
    } finally {
      setBusy(false)
    }
  }
  const totalDsp = jabatan.reduce((s, x) => s + x.dsp, 0)
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-absen__pilih">
          <span className="sdl-sumda__sr">Bagian</span>
          <select
            value={bagianId}
            disabled={!data || data.bagian.length === 0}
            onChange={(e) => void load(e.target.value)}
          >
            {data?.bagian.length === 0 && <option value="">Belum ada bagian</option>}
            {data?.bagian.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nama}
              </option>
            ))}
          </select>
        </label>
        {bagian && (
          <>
            <button type="button" className="btn" disabled={busy} onClick={() => setFormBagian({ item: bagian })}>
              Ubah bagian
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => void hapusBagian()}>
              Hapus bagian
            </button>
          </>
        )}
        <span className="sdl-sumda__grow" />
        {(data?.bagian.length ?? 0) > 1 && (
          <button type="button" className="btn" disabled={busy} onClick={() => setAturUrutan(true)}>
            Urutan bagian
          </button>
        )}
        <button type="button" className="btn" disabled={busy || !data} onClick={() => setFormBagian({ item: null })}>
          Tambah bagian
        </button>
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      {data && data.bagian.length === 0 ? (
        <div className="panel sdl-sumda__notice" role="status">
          <strong>Belum ada bagian.</strong>
          <p>
            Tambah bagian satu per satu, atau impor berkas Excel absen bulanan di tab Impor Excel untuk membangun
            formasi sekaligus.
          </p>
        </div>
      ) : (
        bagian && (
          <>
            <p className="sdl-absen__ringkas">
              <span>
                {bagian.namaSingkat ? (
                  <>
                    Nama sheet <b className="sdl-sumda__mono">{bagian.namaSingkat}</b>
                  </>
                ) : (
                  'Nama sheet mengikuti nama bagian'
                )}
              </span>
              <span>
                urutan <b>{bagian.urutan || '—'}</b>
              </span>
              <span>
                jabatan <b>{angka(jabatan.length)}</b>
              </span>
              <span>
                slot DSP jabatan <b>{angka(totalDsp)}</b>
              </span>
              <span>
                kelompok <b>{bagian.kelompok}</b>
                {bagian.kelompokOtomatis && ' (otomatis)'}
              </span>
              <span>
                DSP resmi <b>{bagian.dspResmi === null ? '—' : angka(bagian.dspResmi)}</b>
              </span>
              {bagian.alias.length > 0 && (
                <span>
                  alias <b>{bagian.alias.join(', ')}</b>
                </span>
              )}
            </p>
            <div className="panel table-panel">
              <div className="table-scroll">
                <table className="data-table sdl-sumda__table sdl-absen__formasi">
                  <caption className="sdl-sumda__sr">Formasi jabatan {bagian.nama}</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="is-num">
                        No
                      </th>
                      <th scope="col">Jabatan</th>
                      <th scope="col">Nivelering</th>
                      <th scope="col" className="is-num">
                        DSP
                      </th>
                      <th scope="col">
                        <span className="sdl-sumda__sr">Aksi</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {jabatan.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="sdl-sumda__empty">
                          <strong>Bagian ini belum punya jabatan.</strong>
                          <span>Tambah jabatan beserta DSP-nya.</span>
                        </td>
                      </tr>
                    ) : (
                      jabatan.map((x, i) => (
                        <tr key={x.id}>
                          <td className="is-num sdl-sumda__mono">{i + 1}</td>
                          <td>{x.jabatan}</td>
                          <td>{x.nivelering || <span className="sdl-sumda__muted">—</span>}</td>
                          <td className="is-num sdl-sumda__mono">{x.dsp}</td>
                          <td className="sdl-kgb__aksi sdl-absen__aksi">
                            <button
                              type="button"
                              className="btn"
                              disabled={busy || i === 0}
                              aria-label={`Naikkan ${x.jabatan}`}
                              onClick={() => void geser(i, -1)}
                            >
                              Naik
                            </button>
                            <button
                              type="button"
                              className="btn"
                              disabled={busy || i === jabatan.length - 1}
                              aria-label={`Turunkan ${x.jabatan}`}
                              onClick={() => void geser(i, 1)}
                            >
                              Turun
                            </button>
                            <button
                              type="button"
                              className="btn"
                              disabled={busy}
                              aria-label={`Ubah ${x.jabatan}`}
                              onClick={() => setFormJabatan({ item: x })}
                            >
                              Ubah
                            </button>
                            <button
                              type="button"
                              className="btn"
                              disabled={busy}
                              aria-label={`Hapus ${x.jabatan}`}
                              onClick={() => void hapusJabatan(x)}
                            >
                              Hapus
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div className="sdl-absen__kaki">
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy}
                  onClick={() => setFormJabatan({ item: null })}
                >
                  Tambah jabatan
                </button>
              </div>
            </div>
          </>
        )
      )}
      <p className="sdl-sumda__rule">
        DSP = jumlah slot jabatan. Urutan jabatan menentukan urutan slot di nominatif dan unduhan. Nama jabatan dan
        bagian harus sama dengan isian Master Personel agar personel ditempatkan (huruf besar/kecil dan spasi tidak
        dibedakan).
      </p>
      {formBagian && (
        <FormBagian
          item={formBagian.item}
          onClose={() => setFormBagian(null)}
          onSaved={(id) => {
            setFormBagian(null)
            void load(id)
          }}
          onConflict={() => {
            setFormBagian(null)
            void load(bagianId)
          }}
        />
      )}
      {formJabatan && bagian && (
        <FormJabatan
          bagian={bagian}
          item={formJabatan.item}
          saran={data?.saran.jabatan ?? []}
          onClose={() => setFormJabatan(null)}
          onSaved={() => {
            setFormJabatan(null)
            void load(bagianId)
          }}
          onConflict={() => {
            setFormJabatan(null)
            void load(bagianId)
          }}
        />
      )}
      {aturUrutan && data && (
        <UrutanBagian
          bagian={data.bagian}
          onClose={() => setAturUrutan(false)}
          onSaved={() => {
            setAturUrutan(false)
            void load(bagianId)
          }}
          onConflict={() => {
            setAturUrutan(false)
            void load(bagianId)
          }}
        />
      )}
    </>
  )
}
