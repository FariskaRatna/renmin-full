import { useState, type FormEvent } from 'react'
import { showToast } from '../../umum/UIFeedback'
import { Shade } from '../SumdaBersama'
import type { BagianFormasi, Jabatan } from './tipe'
import { useKirim, api, enc } from './api'

export function FormJabatan({
  bagian,
  item,
  saran,
  onClose,
  onSaved,
  onConflict,
}: {
  bagian: BagianFormasi
  item: Jabatan | null
  saran: string[]
  onClose: () => void
  onSaved: () => void
  onConflict: () => void
}) {
  const [jabatan, setJabatan] = useState(item?.jabatan ?? '')
  const [nivelering, setNivelering] = useState(item?.nivelering ?? '')
  const [dsp, setDsp] = useState(item ? String(item.dsp) : '1')
  const { busy, error, kirim } = useKirim(onConflict)
  const dspSah = /^\d{1,3}$/.test(dsp)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !jabatan.trim() || !dspSah) return
    const isi = { jabatan: jabatan.trim(), nivelering: nivelering.trim(), dsp: Number(dsp) }
    void kirim(async () => {
      if (item)
        await api(`/absen/formasi/jabatan/${enc(item.id)}`, 'PATCH', {
          ...isi,
          urutan: item.urutan,
          version: item.version,
        })
      else await api('/absen/formasi/jabatan', 'POST', { ...isi, bagianId: bagian.id })
      showToast(item ? 'Jabatan diperbarui.' : 'Jabatan ditambahkan.')
      onSaved()
    })
  }
  const judul = item ? 'Ubah jabatan' : 'Tambah jabatan'
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={submit}>
        <header>
          <span className="sdl-progar__eyebrow">FORMASI ABSEN</span>
          <h2>{judul}</h2>
          <p>{bagian.nama}</p>
        </header>
        <div className="sdl-progar__fields">
          <label>
            <span>
              Jabatan<b aria-hidden="true"> *</b>
            </span>
            <input
              value={jabatan}
              maxLength={200}
              required
              list="absen-saran-jabatan"
              onChange={(e) => setJabatan(e.target.value)}
            />
            <datalist id="absen-saran-jabatan">
              {saran.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
          <label>
            <span>Nivelering</span>
            <input
              value={nivelering}
              maxLength={100}
              placeholder="mis. IV.a"
              onChange={(e) => setNivelering(e.target.value)}
            />
          </label>
          <label>
            <span>
              DSP (jumlah slot)<b aria-hidden="true"> *</b>
            </span>
            <input
              inputMode="numeric"
              value={dsp}
              maxLength={3}
              required
              onChange={(e) => setDsp(e.target.value.replace(/\D/g, ''))}
            />
            <small>0–999. DSP 0 = jabatan tercatat tanpa slot; pemegangnya tampil "Lebih dari DSP".</small>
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
          <button type="submit" className="btn primary" disabled={busy || !jabatan.trim() || !dspSah}>
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
