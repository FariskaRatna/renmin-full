import { useState, type FormEvent } from 'react'
import { showToast } from '../../umum/UIFeedback'
import { Shade, OpsiDaftar, CariPersonel, type PersonelCari, labelNomor } from '../SumdaBersama'
import type { Aset } from './tipe'
import { useOpsiAset, api, enc } from './api'
import { pjTeks } from './Komponen'

export function FormAset({
  item,
  onClose,
  onSaved,
}: {
  item: Aset | null
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const opsi = useOpsiAset()
  const [v, setV] = useState({
    kodeBmn: item?.kodeBmn ?? '',
    nama: item?.nama ?? '',
    kategori: item?.kategori ?? '',
    merekTipe: item?.merekTipe ?? '',
    tahunPerolehan: item?.tahunPerolehan ? String(item.tahunPerolehan) : '',
    jumlah: String(item?.jumlah ?? 1),
    satuan: item?.satuan ?? 'unit',
    lokasi: item?.lokasi ?? '',
    kondisi: item?.kondisi ?? '',
    jadwalPemeliharaan: item?.jadwalPemeliharaan ?? '',
    catatan: item?.catatan ?? '',
  })
  const [pj, setPj] = useState<{ id: string; label: string } | null>(
    item?.penanggungJawab.id ? { id: item.penanggungJawab.id, label: pjTeks(item) } : null,
  )
  const [pjTeksV, setPjTeks] = useState(item?.penanggungJawab.teks ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const isi = {
      ...v,
      tahunPerolehan: v.tahunPerolehan ? Number(v.tahunPerolehan) : null,
      jumlah: Number(v.jumlah),
      penanggungJawabId: pj?.id ?? null,
      penanggungJawabTeks: pj ? '' : pjTeksV,
    }
    try {
      const r = item
        ? await api<{ item: Aset }>(`/aset/${enc(item.id)}`, 'PATCH', { ...isi, version: item.version })
        : await api<{ item: Aset }>('/aset', 'POST', isi)
      showToast('Aset disimpan.')
      onSaved(r.item.id)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={item ? 'Ubah aset' : 'Tambah aset'} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">INVENTARIS &amp; BMN</span>
          <h2>{item ? 'Ubah aset' : 'Tambah aset'}</h2>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <label>
            <span>
              Kode BMN<b aria-hidden="true"> *</b>
            </span>
            <input value={v.kodeBmn} maxLength={64} onChange={set('kodeBmn')} />
            <small>Huruf, angka, spasi, titik, garis miring, tanda hubung, kurung.</small>
          </label>
          <label>
            <span>
              Nama aset<b aria-hidden="true"> *</b>
            </span>
            <input value={v.nama} maxLength={200} onChange={set('nama')} />
          </label>
          <label>
            <span>
              Kategori<b aria-hidden="true"> *</b>
            </span>
            <select value={v.kategori} required onChange={set('kategori')}>
              <option value="" disabled>
                Pilih kategori
              </option>
              <OpsiDaftar daftar={opsi.kategori} lama={item?.kategori} />
            </select>
          </label>
          <label>
            <span>Merek / tipe</span>
            <input value={v.merekTipe} maxLength={200} onChange={set('merekTipe')} />
          </label>
          <label>
            <span>Tahun perolehan</span>
            <input type="number" min={1900} max={2100} value={v.tahunPerolehan} onChange={set('tahunPerolehan')} />
          </label>
          <label>
            <span>
              Jumlah<b aria-hidden="true"> *</b>
            </span>
            <span className="sdl-r5h31__jumlah">
              <input type="number" min={1} value={v.jumlah} onChange={set('jumlah')} />
              <input aria-label="Satuan" value={v.satuan} maxLength={32} onChange={set('satuan')} />
            </span>
          </label>
          <label>
            <span>Lokasi umum</span>
            <input
              value={v.lokasi}
              maxLength={200}
              placeholder="Ruangan/gudang (bukan lokasi operasional)"
              onChange={set('lokasi')}
            />
          </label>
          <label>
            <span>
              Kondisi<b aria-hidden="true"> *</b>
            </span>
            <select value={v.kondisi} required onChange={set('kondisi')}>
              <option value="" disabled>
                Pilih kondisi
              </option>
              <OpsiDaftar daftar={opsi.kondisi} lama={item?.kondisi} />
            </select>
          </label>
          <label>
            <span>Jadwal pemeliharaan</span>
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.jadwalPemeliharaan}
              onChange={set('jadwalPemeliharaan')}
            />
          </label>
          <label className="sdl-sumda__wide">
            <span>Penanggung jawab</span>
            {pj ? (
              <div className="sdl-karier__picked">
                <span>
                  <strong>{pj.label}</strong>
                </span>
                <button type="button" className="btn" onClick={() => setPj(null)}>
                  Ganti
                </button>
              </div>
            ) : (
              <>
                <CariPersonel
                  statusAktif={false}
                  onPilih={(p: PersonelCari) => {
                    setPj({ id: p.id, label: `${p.nama} · ${labelNomor(p)}` })
                    setPjTeks('')
                  }}
                />
                <input
                  value={pjTeksV}
                  maxLength={200}
                  placeholder="…atau tulis nama bila bukan personel terdata"
                  onChange={(e) => setPjTeks(e.target.value)}
                />
              </>
            )}
          </label>
          <label className="sdl-sumda__wide">
            <span>Catatan</span>
            <textarea rows={2} maxLength={2000} value={v.catatan} onChange={set('catatan')} />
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
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
