import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Hak, Rekap } from './tipe'
import { api, unduhCsv } from './api'
import { angka, tanda } from './format'
import { RekapBintaraView } from './RekapBintaraView'
import { DspDialog } from './DspDialog'

export function RekapView({ onLost, hak }: { onLost: () => void; hak: Hak | null }) {
  const [dari, setDari] = useState<number | null>(null)
  const [data, setData] = useState<Rekap | null>(null)
  const [error, setError] = useState('')
  const [dsp, setDsp] = useState(false)
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    try {
      const d = await api<Rekap>(`/ukp/rekap${dari ? `?dari=${dari}` : ''}`)
      setData(d)
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [dari, onLost])
  useEffect(() => {
    void load()
  }, [load])
  async function unduh() {
    setBusy(true)
    try {
      await unduhCsv('ukp-rekap', data ? `?dari=${data.dari}` : '')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const c = data?.catatan
  const catatan = c
    ? ([
        c.dataKurangUkp > 0 && `${angka(c.dataKurangUkp)} perwira data kurang (tidak dihitung UKP)`,
        c.tidakBisaUkp > 0 && `${angka(c.tidakBisaUkp)} perwira tidak memenuhi aturan UKP`,
        c.tanpaTanggalLahir > 0 && `${angka(c.tanpaTanggalLahir)} perwira tanpa tanggal lahir (tidak dihitung PENSIUN)`,
        c.lewatUsiaPensiun > 0 && `${angka(c.lewatUsiaPensiun)} perwira Aktif sudah lewat usia 60`,
        c.pensiunBedaKoreksi > 0 &&
          `${angka(c.pensiunBedaKoreksi)} perwira tanggal pensiunnya dikoreksi (PENSIUN rekap tetap lahir + 60)`,
      ].filter(Boolean) as string[])
    : []
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label>
          <span>Mulai tahun</span>
          <select value={data?.dari ?? ''} onChange={(e) => setDari(Number(e.target.value))} disabled={!data}>
            {data && Array.from({ length: 11 }, (_, i) => data.tahunIni + i).map((y) => <option key={y}>{y}</option>)}
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        {hak?.dsp && (
          <button type="button" className="btn" disabled={!data} onClick={() => setDsp(true)}>
            Ubah DSP
          </button>
        )}
        {hak?.ekspor && (
          <button type="button" className="btn" disabled={!data || busy} onClick={() => void unduh()}>
            {busy ? 'Mengunduh…' : 'Unduh CSV'}
          </button>
        )}
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-ukp__rekap">
            <caption className="sdl-sumda__sr">
              Rekap jumlah UKP per transisi pangkat, {data?.tahun[0]}–{data?.tahun.at(-1)}
            </caption>
            <thead>
              <tr>
                <th rowSpan={2} scope="col">
                  Transisi
                </th>
                <th rowSpan={2} scope="col" className="is-num">
                  RILL
                </th>
                <th rowSpan={2} scope="col" className="is-num">
                  DSP
                </th>
                <th rowSpan={2} scope="col" className="is-num">
                  +/−
                </th>
                {data?.tahun.map((y) => (
                  <th key={y} colSpan={3} scope="colgroup" className="sdl-ukp__tahun">
                    {y}
                  </th>
                ))}
              </tr>
              <tr>
                {data?.tahun.map((y) => [
                  <th key={`${y}u`} scope="col" className="is-num sdl-ukp__awal">
                    UKP
                  </th>,
                  <th key={`${y}p`} scope="col" className="is-num">
                    Pensiun
                  </th>,
                  <th key={`${y}s`} scope="col" className="is-num">
                    +/−
                  </th>,
                ])}
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={16} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : (
                data.baris.map((b) => (
                  <tr key={b.transisi}>
                    <th scope="row">
                      {b.asal}{' '}
                      <span className="sdl-sumda__muted" aria-label="ke">
                        →
                      </span>{' '}
                      {b.tujuanLabel.toUpperCase()}
                    </th>
                    <td className="is-num sdl-sumda__mono">{angka(b.rill)}</td>
                    <td className="is-num sdl-sumda__mono">
                      {b.dsp === null ? (
                        <span className="sdl-sumda__muted" title="DSP belum diisi">
                          —
                        </span>
                      ) : (
                        angka(b.dsp)
                      )}
                    </td>
                    <td className="is-num sdl-sumda__mono">{tanda(b.selisih)}</td>
                    {b.perTahun.map((t) => [
                      <td key={`${t.tahun}u`} className="is-num sdl-sumda__mono sdl-ukp__awal">
                        {angka(t.ukp)}
                      </td>,
                      <td key={`${t.tahun}p`} className="is-num sdl-sumda__mono">
                        {angka(t.pensiun)}
                      </td>,
                      <td key={`${t.tahun}s`} className="is-num sdl-sumda__mono">
                        <strong>{tanda(t.selisih)}</strong>
                      </td>,
                    ])}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {data && (
        <div className="sdl-ukp__catatan">
          <p className="sdl-sumda__rule">
            RILL = perwira Aktif berpangkat tujuan. UKP = perwira pangkat asal yang TMT berikutnya jatuh di tahun itu.
            PENSIUN = perwira pangkat tujuan yang genap 60 tahun di tahun itu. +/− = +/− tahun sebelumnya + UKP −
            PENSIUN
            <em> (rumus baris ini masih menunggu konfirmasi pengguna)</em>. DSP yang belum diisi membuat +/− kosong.
          </p>
          {catatan.length > 0 && (
            <ul className="sdl-ukp__daftar">
              {catatan.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
          <details className="sdl-sumda__lipat">
            <summary>Aturan prediksi yang dipakai (dari rumus Excel)</summary>
            <ul className="sdl-ukp__aturan">
              {data.aturan.map((a) => (
                <li key={a.kode}>
                  <span className="sdl-sumda__mono">{a.kode}.</span> {a.teks}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
      {data && <RekapBintaraView dari={data.dari} onLost={onLost} />}
      {dsp && data && (
        <DspDialog
          baris={data.baris}
          onClose={() => setDsp(false)}
          onSaved={() => {
            setDsp(false)
            showToast('DSP disimpan.')
            void load()
          }}
          onConflict={() => void load()}
        />
      )}
    </>
  )
}
