import { useState } from 'react'
import { api } from './api'

export function PilihMaster({
  set,
  label,
  nilai,
  lama,
  opsi,
  bolehTambah = false,
  onOpsiBerubah,
  onChange,
}: {
  set?: 'jabatan' | 'bagian'
  label: string
  nilai: string
  lama: string
  opsi: { code: string; name: string }[]
  bolehTambah?: boolean
  onOpsiBerubah?: () => void
  onChange: (nama: string) => void
}) {
  const [tambah, setTambah] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [galat, setGalat] = useState('')
  const lamaDiLuar = lama && !opsi.some((o) => o.name === lama)
  async function simpan() {
    const nama = (tambah ?? '').trim()
    if (!set) return
    if (nama.length < 2) {
      setGalat('Minimal 2 karakter.')
      return
    }
    setBusy(true)
    setGalat('')
    try {
      const r = await api<{ item: { code: string; name: string } }>(`/personel/opsi/${set}`, 'POST', { name: nama })
      onOpsiBerubah?.()
      onChange(r.item.name)
      setTambah(null)
    } catch (e) {
      setGalat((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <label>
      <span>{label}</span>
      {tambah === null ? (
        <>
          <select
            value={nilai}
            onChange={(e) => (e.target.value === '__tambah' ? setTambah('') : onChange(e.target.value))}
          >
            <option value="">— Belum dipilih —</option>
            {lamaDiLuar && <option value={lama}>{lama} (data lama)</option>}
            {opsi.map((o) => (
              <option key={o.code} value={o.name}>
                {o.name}
              </option>
            ))}
            {bolehTambah && set && <option value="__tambah">+ Tambah {label.toLowerCase()} baru…</option>}
          </select>
        </>
      ) : (
        <span className="sdl-sumda__tambah">
          <input
            value={tambah}
            maxLength={120}
            autoFocus
            aria-label={`Nama ${label.toLowerCase()} baru`}
            onChange={(e) => setTambah(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void simpan()
              }
              if (e.key === 'Escape') {
                e.stopPropagation()
                setTambah(null)
              }
            }}
          />
          <button type="button" className="btn" disabled={busy} onClick={() => void simpan()}>
            Tambah
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => {
              setTambah(null)
              setGalat('')
            }}
          >
            Batal
          </button>
        </span>
      )}
      {galat && (
        <small className="sdl-sumda__galat" role="alert">
          {galat}
        </small>
      )}
    </label>
  )
}
