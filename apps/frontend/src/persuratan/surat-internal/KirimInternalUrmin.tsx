import { useState, useCallback, useEffect } from 'react'
import { showToast } from '../../umum/UIFeedback'
import type { Surat, UnitKey, Caps } from './tipe'
import { unitDariKepada, tgl } from './format'
import { api } from './api'
import { KEPADA_UNIT } from './konstanta'

export function KirimInternalUrmin({
  registerId,
  approved,
  rahasia,
  kepada,
}: {
  registerId: string
  approved: boolean
  rahasia: boolean
  kepada?: string
}) {
  const [item, setItem] = useState<Surat | null | undefined>(undefined)
  const [can, setCan] = useState(false)
  const [pilih, setPilih] = useState<UnitKey[]>(() => unitDariKepada(kepada).filter((u) => u !== 'urmin'))
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    try {
      const [c, d] = await Promise.all([
        api<Caps>('/capabilities'),
        api<{ item: Surat | null }>(`/dari-urmin/${registerId}`),
      ])
      setCan(Boolean(c.units.urmin?.manage))
      setItem(d.item)
    } catch {
      setItem(null)
      setCan(false)
    }
  }, [registerId])
  useEffect(() => {
    if (approved) void load()
  }, [approved, load])
  if (!approved || item === undefined) return null
  if (item)
    return (
      <div className="sdl-surat-urmin">
        <h3 className="sdl-outgoing-workflow-subtitle">Dikirim ke Unit Internal</h3>
        <ul className="sdl-surat__tujuan-list">
          {item.tujuan.map((t) => (
            <li key={t.unit}>
              <span className={`sdl-surat__unit is-${t.unit}`}>{KEPADA_UNIT[t.unit]}</span>
              {t.diterimaAt ? (
                <small className="sdl-progar__ok">
                  ✓ diterima {t.diterimaByName}, {tgl(t.diterimaAt)}
                </small>
              ) : (
                <small className="sdl-progar__muted">belum diterima</small>
              )}
            </li>
          ))}
        </ul>
        <p className="urmin-file-hint">
          Dikirim {item.sentByName}, {tgl(item.sentAt)}.
        </p>
      </div>
    )
  if (!can) return null
  if (rahasia)
    return <p className="urmin-file-hint">Surat berklasifikasi Rahasia tidak dikirim ke Surat Masuk unit lain.</p>
  async function kirim() {
    if (!pilih.length) {
      showToast('Pilih minimal satu unit tujuan.', 'error')
      return
    }
    setBusy(true)
    try {
      await api(`/dari-urmin/${registerId}`, 'POST', { tujuanUnit: pilih })
      showToast('Surat dikirim ke Surat Masuk unit tujuan.', 'success')
      setOpen(false)
      await load()
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal mengirim.', 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="sdl-surat-urmin">
      <h3 className="sdl-outgoing-workflow-subtitle">Kirim ke Unit Internal</h3>
      {!open ? (
        <>
          <p className="urmin-file-hint">
            Surat sudah disetujui. Kirim salinannya (naskah bertanda tangan) ke Surat Masuk subbag yang dituju.
          </p>
          <button type="button" className="sumda-button sumda-button-primary" onClick={() => setOpen(true)}>
            {pilih.length ? `Kirim ke ${pilih.map((u) => KEPADA_UNIT[u]).join(', ')}` : 'Kirim ke unit internal'}
          </button>
        </>
      ) : (
        <>
          <fieldset className="sdl-surat__units">
            <legend>Unit tujuan</legend>
            {(['subbagren', 'subbagsumda', 'subbagbinfung'] as UnitKey[]).map((u) => (
              <label key={u} className="sdl-progar__check">
                <input
                  type="checkbox"
                  checked={pilih.includes(u)}
                  onChange={(e) => setPilih((x) => (e.target.checked ? [...x, u] : x.filter((y) => y !== u)))}
                />{' '}
                {KEPADA_UNIT[u]}
              </label>
            ))}
          </fieldset>
          {kepada && unitDariKepada(kepada).length === 0 && (
            <p className="urmin-file-hint">
              “Kepada” surat ini bukan tujuan internal standar ({kepada}); pilih unitnya sendiri.
            </p>
          )}
          <div className="sdl-surat-urmin__aksi">
            <button
              type="button"
              className="sumda-button sumda-button-cancel"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Batal
            </button>
            <button
              type="button"
              className="sumda-button sumda-button-primary"
              disabled={busy}
              onClick={() => void kirim()}
            >
              {busy ? 'Mengirim…' : 'Kirim'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
