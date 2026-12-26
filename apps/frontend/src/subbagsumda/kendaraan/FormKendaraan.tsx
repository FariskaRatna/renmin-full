import { useState, type FormEvent } from 'react'
import { showToast } from '../../umum/UIFeedback'
import { Shade, OpsiDaftar, CariPersonel, type PersonelCari, labelNomor } from '../SumdaBersama'
import type { Kendaraan, Opsi } from './tipe'
import { api, enc } from './api'
import { GOLONGAN, LABEL_GOLONGAN, KONDISI, BBM } from './konstanta'
import { teksPemegang } from './Komponen'

export function FormKendaraan({
  item,
  opsi,
  onClose,
  onSaved,
}: {
  item: Kendaraan | null
  opsi: Opsi
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const [v, setV] = useState({
    golongan: item?.golongan ?? '',
    jenis: item?.jenis ?? '',
    merekTipe: item?.merekTipe ?? '',
    nopolDinas: item?.nopolDinas ?? '',
    nomorRangka: item?.nomorRangka ?? '',
    nomorMesin: item?.nomorMesin ?? '',
    tahun: item?.tahun ? String(item.tahun) : '',
    cc: item?.cc ? String(item.cc) : '',
    kondisi: item?.kondisi ?? 'Baik',
    bbm: item?.bbm ?? '',
    kodeBarang: item?.kodeBarang ?? '',
    nup: item?.nup ? String(item.nup) : '',
    subsatker: item?.subsatker ?? '',
    tanggalPajak: item?.tanggalPajak ?? '',
    tanggalStnk: item?.tanggalStnk ?? '',
    jadwalServis: item?.jadwalServis ?? '',
    catatan: item?.catatan ?? '',
  })
  const [luar, setLuar] = useState(item?.luarSatker ?? false)
  const [pg, setPg] = useState<{ id: string; label: string } | null>(null)
  const [pgTeks, setPgTeks] = useState('')
  const [jabatan, setJabatan] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!v.golongan) return setError('Pilih golongan kendaraan.')
    if (!v.jenis.trim() || !v.nomorRangka.trim()) return setError('Jenis dan nomor rangka wajib diisi.')
    if (Boolean(v.kodeBarang.trim()) !== Boolean(v.nup.trim()))
      return setError('Kode Barang dan NUP diisi berpasangan, atau keduanya dikosongkan.')
    if (v.kodeBarang.trim() && !/^[0-9]{10}$/.test(v.kodeBarang.trim()))
      return setError('Kode Barang harus 10 digit angka (SIMAN).')
    if (!item && jabatan.trim() && !pg && !pgTeks.trim())
      return setError('Jabatan pemegang hanya diisi bila ada pemegang.')
    setBusy(true)
    setError('')
    const nomor = (s: string) => (s.trim() ? Number(s) : null)
    const isi: Record<string, unknown> = {
      ...v,
      tahun: nomor(v.tahun),
      cc: nomor(v.cc),
      nup: nomor(v.nup),
      luarSatker: luar,
    }
    try {
      const r = item
        ? await api<{ item: Kendaraan }>(`/kendaraan/${enc(item.id)}`, 'PATCH', { ...isi, version: item.version })
        : await api<{ item: Kendaraan }>('/kendaraan', 'POST', {
            ...isi,
            pemegangPersonelId: pg?.id ?? null,
            pemegangTeks: pg ? '' : pgTeks,
            pemegangJabatan: pg || pgTeks.trim() ? jabatan : '',
          })
      showToast('Kendaraan disimpan.')
      onSaved(r.item.id)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const judul = item ? 'Ubah data kendaraan' : 'Tambah kendaraan'
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">KENDARAAN DINAS</span>
          <h2>{judul}</h2>
          <p>
            Nomor rangka dan mesin disimpan huruf besar tanpa spasi. Tanggal pajak/STNK boleh kosong (tanpa tanda
            pengingat).
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <label>
            <span>
              Golongan<b aria-hidden="true"> *</b>
            </span>
            <select value={v.golongan} onChange={set('golongan')}>
              {!v.golongan && <option value="">— Pilih —</option>}
              {GOLONGAN.map((g) => (
                <option key={g} value={g}>
                  {LABEL_GOLONGAN[g]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>
              Jenis<b aria-hidden="true"> *</b>
            </span>
            <select value={v.jenis} required onChange={set('jenis')}>
              <option value="" disabled>
                Pilih jenis
              </option>
              <OpsiDaftar daftar={opsi.jenis} lama={item?.jenis} />
            </select>
            {opsi.jenis.length === 0 && (
              <small className="sdl-sumda__muted">
                Daftar Jenis Kendaraan masih kosong. Minta Superadmin mengisinya di Master Data, atau impor DATA R4.
              </small>
            )}
          </label>
          <label>
            <span>Merek / tipe</span>
            <input value={v.merekTipe} maxLength={120} onChange={set('merekTipe')} />
          </label>
          <label>
            <span>Nopol dinas</span>
            <input value={v.nopolDinas} maxLength={20} onChange={set('nopolDinas')} />
          </label>
          <label>
            <span>
              Nomor rangka<b aria-hidden="true"> *</b>
            </span>
            <input value={v.nomorRangka} maxLength={60} className="sdl-sumda__mono" onChange={set('nomorRangka')} />
          </label>
          <label>
            <span>Nomor mesin</span>
            <input value={v.nomorMesin} maxLength={60} className="sdl-sumda__mono" onChange={set('nomorMesin')} />
          </label>
          <label>
            <span>Tahun</span>
            <input type="number" min={1950} max={2100} value={v.tahun} onChange={set('tahun')} />
          </label>
          <label>
            <span>CC</span>
            <input type="number" min={1} max={20000} value={v.cc} onChange={set('cc')} />
          </label>
          <label>
            <span>
              Kondisi<b aria-hidden="true"> *</b>
            </span>
            <select value={v.kondisi} onChange={set('kondisi')}>
              {KONDISI.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Jenis BBM</span>
            <select value={v.bbm} onChange={set('bbm')}>
              <option value="">— Kosong —</option>
              {Object.entries(BBM).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Kode Barang</span>
            <input
              value={v.kodeBarang}
              maxLength={10}
              inputMode="numeric"
              className="sdl-sumda__mono"
              placeholder="10 digit SIMAN"
              onChange={set('kodeBarang')}
            />
          </label>
          <label>
            <span>NUP</span>
            <input type="number" min={1} max={999999} value={v.nup} onChange={set('nup')} />
            <small>Diisi berpasangan dengan Kode Barang.</small>
          </label>
          <label>
            <span>Subsatker</span>
            <input value={v.subsatker} maxLength={120} list="kendaraan-subsatker" onChange={set('subsatker')} />
            <datalist id="kendaraan-subsatker">
              {opsi.subsatker.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
          <label className="sdl-sumda__check">
            <input type="checkbox" checked={luar} onChange={(e) => setLuar(e.target.checked)} /> Dipegang di luar satker
            (Luar Satker)
          </label>
          <label>
            <span>Pajak tahunan</span>
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.tanggalPajak}
              onChange={set('tanggalPajak')}
            />
          </label>
          <label>
            <span>STNK (5 tahunan)</span>
            <input type="date" min="2000-01-01" max="2100-12-31" value={v.tanggalStnk} onChange={set('tanggalStnk')} />
          </label>
          <label>
            <span>Jadwal servis berikutnya</span>
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.jadwalServis}
              onChange={set('jadwalServis')}
            />
          </label>
          {item ? (
            <div className="sdl-sumda__wide">
              <span>Pemegang</span>
              <p>
                <strong>{teksPemegang(item.pemegang) || 'Belum ada pemegang'}</strong>
                {item.pemegang?.jabatan ? ` · ${item.pemegang.jabatan}` : ''}
              </p>
              <small className="sdl-layanan__peringatan">
                Pemegang hanya berpindah lewat <strong>Serah terima</strong> di halaman detail (wajib BA PDF).
              </small>
            </div>
          ) : (
            <label className="sdl-sumda__wide">
              <span>Pemegang</span>
              {pg ? (
                <div className="sdl-karier__picked">
                  <span>
                    <strong>{pg.label}</strong>
                  </span>
                  <button type="button" className="btn" onClick={() => setPg(null)}>
                    Ganti
                  </button>
                </div>
              ) : (
                <>
                  <CariPersonel
                    statusAktif
                    onPilih={(p: PersonelCari) => {
                      setPg({ id: p.id, label: `${p.nama} · ${labelNomor(p)}` })
                      setPgTeks('')
                    }}
                  />
                  <input
                    value={pgTeks}
                    maxLength={200}
                    placeholder="…atau tulis nama bila di luar satker / belum ada di Master Personel"
                    onChange={(e) => setPgTeks(e.target.value)}
                  />
                </>
              )}
              <small>Boleh kosong (kendaraan cadangan). Hanya personel berstatus Aktif yang bisa dipilih.</small>
            </label>
          )}
          {!item && (
            <label>
              <span>Jabatan pemegang</span>
              <input value={jabatan} maxLength={200} onChange={(e) => setJabatan(e.target.value)} />
            </label>
          )}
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
