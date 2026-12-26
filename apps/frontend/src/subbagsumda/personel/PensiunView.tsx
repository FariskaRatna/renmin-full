import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, tgl, waktu } from '../SumdaBersama'
import { confirmDialog, showToast } from '../../umum/UIFeedback'
import type { SumdaNav, Tahap, AlertResp, Alert } from './tipe'
import { useCaps, api } from './api'
import { TAHAP } from './konstanta'
import { NamaSel, TahapBadge, sisaTeks } from './Komponen'

export function PensiunView({ onNavigate, onLost }: { onNavigate: SumdaNav; onLost: () => void }) {
  const caps = useCaps()
  const [filter, setFilter] = useState<Tahap | ''>('')
  const [data, setData] = useState<AlertResp | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await api<AlertResp>(`/pensiun/alert${filter ? `?tahap=${filter}` : ''}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [filter, onLost])
  useEffect(() => {
    void load()
  }, [load])

  const belum = (data?.items ?? []).filter((a) => !a.ditinjau)
  async function tinjau(list: Alert[]) {
    if (!list.length || busy) return
    if (
      list.length > 1 &&
      !(await confirmDialog(
        `Tandai ${list.length} alert yang tampil sebagai sudah ditinjau? Tanda ini berlaku untuk seluruh Subbagsumda.`,
        { confirmLabel: 'Tandai ditinjau' },
      ))
    )
      return
    setBusy(true)
    try {
      for (let i = 0; i < list.length; i += 200) {
        await api('/pensiun/alert/tinjau', 'POST', {
          items: list
            .slice(i, i + 200)
            .map((a) => ({ personelId: a.personel.id, tahap: a.tahap, tanggalPensiun: a.personel.tanggalPensiun })),
        })
      }
      showToast(list.length > 1 ? `${list.length} alert ditandai ditinjau.` : 'Alert ditandai ditinjau.')
    } catch (e) {
      showToast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      void load()
    }
  }

  return (
    <section className="sdl-sumda">
      <nav className="sdl-sumda__tabs" aria-label="Saring tahap">
        <button
          type="button"
          className={filter === '' ? 'is-on' : ''}
          aria-pressed={filter === ''}
          onClick={() => setFilter('')}
        >
          Semua <span>{data ? Object.values(data.ringkas).reduce((s, n) => s + n, 0) : '–'}</span>
        </button>
        {TAHAP.map((t) => (
          <button
            key={t.key}
            type="button"
            className={filter === t.key ? 'is-on' : ''}
            aria-pressed={filter === t.key}
            title={t.rentang}
            onClick={() => setFilter(t.key)}
          >
            {t.key === 'JATUH_TEMPO' ? 'Jatuh tempo' : `${t.key} · ${t.label}`}{' '}
            <span>{data?.ringkas[t.key] ?? '–'}</span>
          </button>
        ))}
      </nav>
      <p className="sdl-sumda__rule">
        Tahap dihitung otomatis dari tanggal pensiun personel Aktif: H-60 (31–60 hari), H-30 (15–30), H-14 (8–14), H-7
        (1–7), Jatuh tempo (hari ini atau terlewat). Tahap baru menggantikan tahap sebelumnya dan muncul lagi sebagai
        belum ditinjau.
      </p>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="sdl-sumda__panelhead">
          <span>{data ? `${data.items.length} alert ditampilkan · ${belum.length} belum ditinjau` : 'Memuat…'}</span>
          {caps?.canReview && belum.length > 0 && (
            <button type="button" className="btn" disabled={busy} onClick={() => void tinjau(belum)}>
              Tinjau semua yang tampil ({belum.length})
            </button>
          )}
        </div>
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table">
            <thead>
              <tr>
                <th>Personel</th>
                <th>Bagian</th>
                <th className="is-num">Tanggal pensiun</th>
                <th>Tahap</th>
                <th className="is-num">Hitung mundur</th>
                <th>Tinjau</th>
              </tr>
            </thead>
            <tbody>
              {data && data.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="sdl-sumda__empty">
                    <strong>Tidak ada alert{filter ? ' pada tahap ini' : ''}.</strong> Personel yang pensiun lebih dari
                    60 hari lagi belum masuk daftar.
                  </td>
                </tr>
              )}
              {data?.items.map((a) => (
                <tr key={a.personel.id}>
                  <td>
                    <button
                      type="button"
                      className="sdl-sumda__rowlink"
                      onClick={() => onNavigate('personel', { recordID: a.personel.id })}
                    >
                      <NamaSel p={a.personel} />
                    </button>
                  </td>
                  <td>{a.personel.bagian || <span className="sdl-sumda__muted">—</span>}</td>
                  <td className="is-num sdl-sumda__mono">{tgl(a.personel.tanggalPensiun)}</td>
                  <td>
                    <TahapBadge tahap={a.tahap} />
                  </td>
                  <td className="is-num sdl-sumda__mono">{sisaTeks(a.sisaHari)}</td>
                  <td>
                    {a.ditinjau ? (
                      <span className="sdl-sumda__done">
                        Ditinjau
                        <small>
                          {a.ditinjau.oleh} · {waktu(a.ditinjau.pada)}
                        </small>
                      </span>
                    ) : caps?.canReview ? (
                      <button type="button" className="btn" disabled={busy} onClick={() => void tinjau([a])}>
                        Tandai tinjau
                      </button>
                    ) : (
                      <span className="sdl-sumda__flag">Belum</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
