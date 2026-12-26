import { useState, useEffect, type FormEvent } from 'react'
import type { UnitKey, Surat } from './tipe'
import { api, changed } from './api'
import { UNIT_LABEL, UNITS, KEPADA_UNIT } from './konstanta'

export function EditorSurat({
  unit,
  surat,
  onClose,
  onSaved,
}: {
  unit: UnitKey
  surat?: Surat
  onClose: () => void
  onSaved: (id: string, msg: string) => Promise<void>
}) {
  const [v, setV] = useState({
    perihal: surat?.perihal ?? '',
    tanggal: surat?.tanggal ?? new Date().toISOString().slice(0, 10),
    sifat: surat?.sifat ?? 'Biasa',
    jenisSurat: surat?.jenisSurat ?? '',
    kodeArsip: surat?.kodeArsip ?? '',
    ringkasan: surat?.ringkasan ?? '',
    tujuanEksternal: surat?.tujuanEksternal ?? '',
  })
  const [tujuan, setTujuan] = useState<UnitKey[]>(surat?.tujuan.map((t) => t.unit) ?? [])
  const [jenis, setJenis] = useState<{ code: string; name: string }[]>([])
  const [arsip, setArsip] = useState<{ code: string; name: string }[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!surat)
      api<{ items: { code: string; name: string }[] }>('/api/v1/urmin/jenis-surat')
        .then((d) => setJenis(d.items))
        .catch(() => setJenis([]))
  }, [surat])
  useEffect(() => {
    if (surat) return
    const q = v.kodeArsip.trim()
    const h = setTimeout(() => {
      api<{ items: { code: string; name: string }[] }>(`/api/v1/urmin/kode-arsip?q=${encodeURIComponent(q)}`)
        .then((d) => setArsip(d.items))
        .catch(() => setArsip([]))
    }, 200)
    return () => clearTimeout(h)
  }, [v.kodeArsip, surat])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy && !e.defaultPrevented) {
        e.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [busy, onClose])
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (v.perihal.trim().length < 3) {
      setError('Perihal wajib diisi (minimal 3 karakter).')
      return
    }
    if (!surat && !v.jenisSurat) {
      setError('Pilih jenis surat.')
      return
    }
    if (!surat && !v.kodeArsip.trim()) {
      setError('Pilih kode arsip.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const common = {
        perihal: v.perihal.trim(),
        tanggal: v.tanggal,
        ringkasan: v.ringkasan.trim(),
        tujuanUnit: tujuan,
        tujuanEksternal: v.tujuanEksternal.trim(),
      }
      if (surat) {
        await api(`/${unit}/keluar/${surat.id}`, 'PUT', { ...common, version: surat.version })
        await onSaved(surat.id, 'Surat diperbarui.')
      } else {
        const r = await api<{ id: string; nomor: string }>(`/${unit}/keluar`, 'POST', {
          ...common,
          sifat: v.sifat,
          jenisSurat: v.jenisSurat,
          kodeArsip: v.kodeArsip.trim(),
        })
        changed()
        await onSaved(r.id, `Draf disimpan dengan nomor ${r.nomor}. Unggah naskah PDF-nya.`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="sdl-progar__shade"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose()
      }}
    >
      <form
        className="sdl-progar__dialog sdl-surat__editor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sdl-surat-editor-title"
        onSubmit={(e) => void submit(e)}
      >
        <header>
          <span className="sdl-progar__eyebrow">Surat keluar {UNIT_LABEL[unit]}</span>
          <h2 id="sdl-surat-editor-title">{surat ? 'Ubah Surat' : 'Surat Keluar Baru'}</h2>
          {surat ? (
            <p>
              Nomor <span className="sdl-progar__num">{surat.nomor}</span> · jenis, kode arsip, dan sifat tidak berubah.
            </p>
          ) : (
            <p>Nomor surat dibuat otomatis saat draf disimpan.</p>
          )}
        </header>
        <div className="sdl-progar__fields">
          <label>
            <span>
              Perihal<b aria-hidden="true"> *</b>
            </span>
            <input maxLength={240} value={v.perihal} autoFocus onChange={set('perihal')} />
          </label>
          <label className="is-half">
            <span>Tanggal surat</span>
            <input type="date" value={v.tanggal ?? ''} onChange={set('tanggal')} />
          </label>
          {!surat && (
            <>
              <label className="is-half">
                <span>Sifat</span>
                <select value={v.sifat} onChange={set('sifat')}>
                  <option value="Biasa">Biasa</option>
                  <option value="Kilat">Kilat</option>
                </select>
              </label>
              <label className="is-half">
                <span>
                  Jenis surat<b aria-hidden="true"> *</b>
                </span>
                <select value={v.jenisSurat} onChange={set('jenisSurat')}>
                  <option value="">— Pilih —</option>
                  {jenis.map((j) => (
                    <option key={j.code} value={j.code}>
                      {j.code} — {j.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="is-half">
                <span>
                  Kode arsip<b aria-hidden="true"> *</b>
                </span>
                <input
                  list="sdl-surat-arsip"
                  maxLength={16}
                  value={v.kodeArsip}
                  placeholder="Ketik kode atau nama"
                  onChange={(e) =>
                    setV((x) => ({ ...x, kodeArsip: e.target.value.toUpperCase().replace(/\s.*$/, '') }))
                  }
                />
                <datalist id="sdl-surat-arsip">
                  {arsip.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.name}
                    </option>
                  ))}
                </datalist>
              </label>
            </>
          )}
          <fieldset className="sdl-surat__units">
            <legend>Kepada (internal Bagrenmin)</legend>
            {UNITS.filter((u) => u !== unit).map((u) => (
              <label key={u} className="sdl-progar__check">
                <input
                  type="checkbox"
                  checked={tujuan.includes(u)}
                  onChange={(e) => setTujuan((t) => (e.target.checked ? [...t, u] : t.filter((x) => x !== u)))}
                />{' '}
                {KEPADA_UNIT[u]}
              </label>
            ))}
            {unit !== 'urmin' && (
              <button
                type="button"
                className="sdl-progar__mini"
                onClick={() => setTujuan(UNITS.filter((u) => u !== unit && u !== 'urmin'))}
              >
                Seluruh Subbag
              </button>
            )}
          </fieldset>
          <label>
            <span>Kepada (eksternal)</span>
            <input
              maxLength={500}
              value={v.tujuanEksternal}
              placeholder="mis. Biro Renmin Polri (kosongkan bila tidak ada)"
              onChange={set('tujuanEksternal')}
            />
            <small>Dikirim di luar sistem; di aplikasi hanya dicatat.</small>
          </label>
          <label>
            <span>Ringkasan isi</span>
            <textarea rows={3} maxLength={2000} value={v.ringkasan} onChange={set('ringkasan')} />
          </label>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Menyimpan…' : surat ? 'Simpan' : 'Simpan Draf'}
          </button>
        </footer>
      </form>
    </div>
  )
}
