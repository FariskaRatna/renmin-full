import { useState, type FormEvent } from 'react'
import { showToast } from '../../umum/UIFeedback'
import { Shade } from '../SumdaBersama'
import type { BagianFormasi, Kelompok } from './tipe'
import { useKirim, api, enc } from './api'

export function FormBagian({
  item,
  onClose,
  onSaved,
  onConflict,
}: {
  item: BagianFormasi | null
  onClose: () => void
  onSaved: (id: string) => void
  onConflict: () => void
}) {
  const [nama, setNama] = useState(item?.nama ?? '')
  const [singkat, setSingkat] = useState(item?.namaSingkat ?? '')
  const [urutan, setUrutan] = useState(item ? String(item.urutan) : '')
  const [dspResmi, setDspResmi] = useState(item?.dspResmi == null ? '' : String(item.dspResmi))
  const [kelompok, setKelompok] = useState<Kelompok | ''>(item && !item.kelompokOtomatis ? item.kelompok : '')
  const [alias, setAlias] = useState((item?.alias ?? []).join('\n'))
  const { busy, error, kirim } = useKirim(onConflict)
  const daftarAlias = alias
    .split('\n')
    .map((a) => a.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
  const aliasSah =
    daftarAlias.length <= 5 &&
    daftarAlias.every((a) => a.length >= 2 && a.length <= 60) &&
    new Set(daftarAlias.map((a) => a.toLowerCase())).size === daftarAlias.length
  const dspSah = /^\d{0,5}$/.test(dspResmi)
  const urutanSah = urutan === '' ? !item : /^\d{1,4}$/.test(urutan)
  const sheetSah = !/[\\/?*[\]:]/.test(singkat) && !/^'|'$/.test(singkat)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || nama.trim().length < 2 || !urutanSah || !sheetSah || !aliasSah || !dspSah) return
    const isi = {
      nama: nama.trim(),
      namaSingkat: singkat.trim(),
      ...(urutan !== '' ? { urutan: Number(urutan) } : {}),
      dspResmi: dspResmi === '' ? null : Number(dspResmi),
      kelompok: kelompok || null,
      alias: daftarAlias,
    }
    void kirim(async () => {
      const r = item
        ? await api<{ item: BagianFormasi }>(`/absen/formasi/bagian/${enc(item.id)}`, 'PATCH', {
            ...isi,
            urutan: Number(urutan),
            version: item.version,
          })
        : await api<{ item: BagianFormasi }>('/absen/formasi/bagian', 'POST', isi)
      showToast(item ? 'Bagian diperbarui.' : 'Bagian ditambahkan.')
      onSaved(r.item.id)
    })
  }
  const judul = item ? 'Ubah bagian' : 'Tambah bagian'
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={submit}>
        <header>
          <span className="sdl-progar__eyebrow">FORMASI ABSEN</span>
          <h2>{judul}</h2>
          <p>Nama bagian harus sama dengan isian Bagian di Master Personel.</p>
        </header>
        <div className="sdl-progar__fields">
          <label>
            <span>
              Nama bagian<b aria-hidden="true"> *</b>
            </span>
            <input value={nama} maxLength={200} required minLength={2} onChange={(e) => setNama(e.target.value)} />
          </label>
          <label>
            <span>Nama singkat (nama sheet Excel)</span>
            <input
              value={singkat}
              maxLength={31}
              placeholder="kosong = nama bagian"
              onChange={(e) => setSingkat(e.target.value)}
            />
            {!sheetSah && (
              <small className="sdl-sumda__galat">
                Nama sheet tidak boleh memuat \ / ? * [ ] : atau diawali/diakhiri tanda petik.
              </small>
            )}
          </label>
          <label>
            <span>Urutan{item && <b aria-hidden="true"> *</b>}</span>
            <input
              inputMode="numeric"
              value={urutan}
              maxLength={4}
              placeholder={item ? '' : 'kosong = paling akhir'}
              onChange={(e) => setUrutan(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <label>
            <span>DSP resmi bagian</span>
            <input
              inputMode="numeric"
              value={dspResmi}
              maxLength={5}
              placeholder="kosong = belum diisi"
              onChange={(e) => setDspResmi(e.target.value.replace(/\D/g, ''))}
            />
            <small>
              Angka DSP dari dokumen resmi, pembanding kolom DSP di Rekap per bagian. Berbeda dari jumlah slot jabatan.
            </small>
          </label>
          <label>
            <span>Kelompok rekap</span>
            <select value={kelompok} onChange={(e) => setKelompok(e.target.value as Kelompok | '')}>
              <option value="">Otomatis dari nama</option>
              <option value="Bag/Dit">Bag/Dit</option>
              <option value="Satgaswil">Satgaswil</option>
              <option value="Luar Struktur">Luar Struktur</option>
            </select>
            <small>
              Otomatis: nama diawali SATGASWIL → Satgaswil; LUAR STRUKTUR → Luar Struktur; selain itu Bag/Dit.
            </small>
          </label>
          <label>
            <span>Alias tujuan penugasan</span>
            <textarea
              rows={3}
              value={alias}
              placeholder={'Satu alias per baris, mis.\nSPRI'}
              onChange={(e) => setAlias(e.target.value)}
            />
            <small>
              Nama lain bagian ini di jabatan "… (PENUGASAN PD …)". Maksimal 5, masing-masing 2–60 karakter.
            </small>
            {!aliasSah && (
              <small className="sdl-sumda__galat">Alias maksimal 5, masing-masing 2–60 karakter, tanpa duplikat.</small>
            )}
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
          <button
            type="submit"
            className="btn primary"
            disabled={busy || nama.trim().length < 2 || !urutanSah || !sheetSah || !aliasSah || !dspSah}
          >
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
