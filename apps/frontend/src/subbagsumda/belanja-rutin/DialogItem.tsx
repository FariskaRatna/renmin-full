import { useState, useRef, type FormEvent } from 'react'
import { ApiError, MAKS_PDF, Shade, waktu, SUMDA_BASE } from '../SumdaBersama'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import type { Opsi, Item } from './tipe'
import { isiAwal, bulanAwal, digit, jumlah, rp } from './format'
import { api, R, enc } from './api'
import { Field, Sisa } from './Komponen'
import { BLN_PANJANG } from './konstanta'

export function DialogItem({
  opsi,
  tahun,
  awal,
  onClose,
  onChanged,
}: {
  opsi: Opsi
  tahun: number
  awal: Item | null
  onClose: () => void
  onChanged: () => void
}) {
  const [it, setIt] = useState<Item | null>(awal)
  const [v, setV] = useState(() => isiAwal(awal))
  const [bl, setBl] = useState(() => bulanAwal(awal))
  const [busy, setBusy] = useState<'' | 'data' | 'bulan' | 'kontrak' | 'hapus'>('')
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const kelola = opsi.canManage
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const setBulan = (i: number, k: 'rencana' | 'realisasi', x: string) =>
    setBl((s) => s.map((b, j) => (j === i ? { ...b, [k]: digit(x) } : b)))
  const totalR = jumlah(bl.map((b) => b.rencana))
  const totalZ = jumlah(bl.map((b) => b.realisasi))
  const pagu = BigInt(digit(v.pagu) || '0')
  const sisa = pagu - totalR

  function terima(baru: Item) {
    setIt(baru)
    setV(isiAwal(baru))
    setBl(bulanAwal(baru))
    onChanged()
  }
  async function gagal(err: unknown) {
    setError((err as Error).message)
    if (err instanceof ApiError && err.code === 'version_conflict' && it) {
      try {
        const r = await api<{ item: Item }>(`${R}/${enc(it.id)}`)
        setIt(r.item)
        setV(isiAwal(r.item))
        setBl(bulanAwal(r.item))
        onChanged()
      } catch {}
    }
  }
  async function simpanData(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!v.kategori) return setError('Pilih kategori.')
    if ([...v.uraian.trim()].length < 3) return setError('Uraian minimal 3 karakter.')
    if (!digit(v.pagu)) return setError('Pagu RKAKL wajib diisi (angka rupiah).')
    const volume = v.volume.trim().replace(',', '.')
    if (volume && !/^\d{1,11}(\.\d{1,3})?$/.test(volume))
      return setError('Volume berupa angka, paling banyak 3 angka di belakang koma.')
    const urut = v.urut.trim() ? Number(v.urut) : null
    if (urut !== null && (!Number.isInteger(urut) || urut < 1 || urut > 9999)) return setError('Nomor urut 1–9999.')
    setBusy('data')
    setError('')
    const isi = {
      kategori: v.kategori,
      uraian: v.uraian.trim(),
      noKontrak: v.noKontrak.trim(),
      volume: volume || null,
      satuan: v.satuan.trim(),
      pagu: digit(v.pagu),
      nilaiKontrak: digit(v.nilaiKontrak) || null,
      catatan: v.catatan,
      urut,
    }
    try {
      const r = it
        ? await api<{ item: Item }>(`${R}/${enc(it.id)}`, 'PATCH', { ...isi, version: it.version })
        : await api<{ item: Item }>(R, 'POST', { tahun, ...isi })
      showToast(it ? 'Data item disimpan.' : 'Item ditambahkan. Isi rencana per bulan di bawah.')
      terima(r.item)
    } catch (err) {
      await gagal(err)
    } finally {
      setBusy('')
    }
  }
  async function simpanBulan(e: FormEvent) {
    e.preventDefault()
    if (busy || !it) return
    setBusy('bulan')
    setError('')
    try {
      const r = await api<{ item: Item }>(`${R}/${enc(it.id)}/bulan`, 'PUT', {
        version: it.version,
        bulan: bl.map((b, i) => ({ bulan: i + 1, rencana: b.rencana || '0', realisasi: b.realisasi || '0' })),
      })
      showToast('Rencana dan realisasi bulanan disimpan.')
      terima(r.item)
    } catch (err) {
      await gagal(err)
    } finally {
      setBusy('')
    }
  }
  async function unggah(f: File) {
    if (!it || busy) return
    if (f.size > MAKS_PDF) {
      setError('Berkas lebih dari 5 MB.')
      return
    }
    if (
      it.kontrak &&
      !(await confirmDialog(`Ganti kontrak ${it.kontrak.filename} dengan ${f.name}?`, { confirmLabel: 'Ganti' }))
    )
      return
    setBusy('kontrak')
    setError('')
    const fd = new FormData()
    fd.append('file', f, f.name.replace(/[^\x20-\x7e]/g, '_'))
    try {
      const r = await api<{ item: Item }>(`${R}/${enc(it.id)}/kontrak`, 'POST', fd)
      showToast('PDF kontrak diunggah.')
      terima(r.item)
    } catch (err) {
      await gagal(err)
    } finally {
      setBusy('')
      if (fileRef.current) fileRef.current.value = ''
    }
  }
  async function hapusKontrak() {
    if (!it?.kontrak || busy) return
    if (!(await confirmDialog(`Hapus PDF kontrak ${it.kontrak.filename}?`, { confirmLabel: 'Hapus', danger: true })))
      return
    setBusy('kontrak')
    setError('')
    try {
      const r = await api<{ item: Item }>(`${R}/${enc(it.id)}/kontrak`, 'DELETE')
      showToast('PDF kontrak dihapus.')
      terima(r.item)
    } catch (err) {
      await gagal(err)
    } finally {
      setBusy('')
    }
  }
  async function hapusItem() {
    if (!it || busy) return
    if (
      !(await confirmDialog(`Hapus item "${it.uraian}" dari RPD T.A. ${it.tahun}?`, {
        confirmLabel: 'Hapus item',
        danger: true,
      }))
    )
      return
    setBusy('hapus')
    setError('')
    try {
      await api(`${R}/${enc(it.id)}?version=${it.version}`, 'DELETE')
      showToast('Item dihapus.')
      onChanged()
      onClose()
    } catch (err) {
      await gagal(err)
    } finally {
      setBusy('')
    }
  }

  const judul = it ? it.uraian : `Tambah item RPD T.A. ${tahun}`
  const adaRealisasi = it ? it.totalRealisasi !== '0' : false
  return (
    <Shade onClose={onClose} label={judul} busy={Boolean(busy)}>
      <div className="sdl-sumda__form sdl-r5h50__dialog">
        <header>
          <span className="sdl-progar__eyebrow">BELANJA RUTIN · T.A. {it?.tahun ?? tahun}</span>
          <h2>{judul}</h2>
          {it && (
            <p>
              Diperbarui {waktu(it.updatedAt)}
              {it.updatedByName && ` oleh ${it.updatedByName}`}.
            </p>
          )}
        </header>

        <form onSubmit={(e) => void simpanData(e)} aria-label="Data item">
          <fieldset disabled={!kelola} className="sdl-r5h50__set">
            <legend>Data item</legend>
            <div className="sdl-progar__fields sdl-sumda__grid">
              <Field label="Uraian pengadaan / belanja rutin" wajib wide>
                <input value={v.uraian} maxLength={300} autoFocus={!it} onChange={set('uraian')} />
              </Field>
              <Field label="Kategori" wajib>
                <select value={v.kategori} onChange={set('kategori')}>
                  <option value="">— Pilih —</option>
                  {opsi.kategori.map((k) => (
                    <option key={k.kode} value={k.kode}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="No. urut" hint={it ? undefined : 'Kosongkan untuk nomor berikutnya.'}>
                <input inputMode="numeric" value={v.urut} maxLength={4} onChange={set('urut')} />
              </Field>
              <Field label="Pagu RKAKL (Rp)" wajib hint={digit(v.pagu) ? rp(digit(v.pagu)) : undefined}>
                <input inputMode="numeric" value={v.pagu} maxLength={20} onChange={set('pagu')} />
              </Field>
              <Field
                label="Nilai kontrak (Rp)"
                hint={digit(v.nilaiKontrak) ? rp(digit(v.nilaiKontrak)) : 'Kosongkan bila belum berkontrak.'}
              >
                <input inputMode="numeric" value={v.nilaiKontrak} maxLength={20} onChange={set('nilaiKontrak')} />
              </Field>
              <Field label="Volume">
                <input
                  inputMode="decimal"
                  value={v.volume}
                  maxLength={16}
                  placeholder="mis. 18540"
                  onChange={set('volume')}
                />
              </Field>
              <Field label="Satuan">
                <input value={v.satuan} maxLength={20} placeholder="mis. M2, UNIT, OH" onChange={set('satuan')} />
              </Field>
              <Field label="No. kontrak" wide>
                <input value={v.noKontrak} maxLength={100} onChange={set('noKontrak')} />
              </Field>
              <Field label="Catatan" wide>
                <textarea rows={2} maxLength={1000} value={v.catatan} onChange={set('catatan')} />
              </Field>
            </div>
            {kelola && (
              <div className="sdl-r5h50__aksi">
                <button type="submit" className="btn primary" disabled={Boolean(busy)}>
                  {busy === 'data' ? 'Menyimpan…' : it ? 'Simpan data item' : 'Tambah item'}
                </button>
              </div>
            )}
          </fieldset>
        </form>

        {it && (
          <form onSubmit={(e) => void simpanBulan(e)} aria-label="Rencana dan realisasi per bulan">
            <fieldset disabled={!kelola} className="sdl-r5h50__set">
              <legend>Rencana &amp; realisasi per bulan (Rp)</legend>
              <div className="table-scroll">
                <table className="data-table sdl-r5h50__bulan">
                  <thead>
                    <tr>
                      <th scope="col">Bulan</th>
                      <th scope="col" className="is-num">
                        Rencana
                      </th>
                      <th scope="col" className="is-num">
                        Realisasi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {bl.map((b, i) => (
                      <tr key={i}>
                        <th scope="row">{BLN_PANJANG[i]}</th>
                        <td>
                          <input
                            inputMode="numeric"
                            aria-label={`Rencana ${BLN_PANJANG[i]}`}
                            value={b.rencana ? BigInt(b.rencana).toLocaleString('id-ID') : ''}
                            placeholder="0"
                            maxLength={22}
                            onChange={(e) => setBulan(i, 'rencana', e.target.value)}
                          />
                        </td>
                        <td>
                          <input
                            inputMode="numeric"
                            aria-label={`Realisasi ${BLN_PANJANG[i]}`}
                            value={b.realisasi ? BigInt(b.realisasi).toLocaleString('id-ID') : ''}
                            placeholder="0"
                            maxLength={22}
                            onChange={(e) => setBulan(i, 'realisasi', e.target.value)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Total</th>
                      <td className="is-num sdl-sumda__mono">{totalR.toLocaleString('id-ID')}</td>
                      <td className="is-num sdl-sumda__mono">{totalZ.toLocaleString('id-ID')}</td>
                    </tr>
                    <tr>
                      <th scope="row">Sisa pagu</th>
                      <td className="is-num sdl-sumda__mono" colSpan={2}>
                        <Sisa s={sisa.toString()} />
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {kelola && (
                <div className="sdl-r5h50__aksi">
                  <button type="submit" className="btn primary" disabled={Boolean(busy)}>
                    {busy === 'bulan' ? 'Menyimpan…' : 'Simpan per bulan'}
                  </button>
                  <span className="sdl-sumda__muted">Total RPD dan sisa pagu dihitung ulang server saat disimpan.</span>
                </div>
              )}
            </fieldset>
          </form>
        )}

        {it && (
          <section className="sdl-r5h50__set" aria-label="PDF kontrak">
            <h3>
              PDF kontrak <small>opsional, satu per item, maks. 5 MB</small>
            </h3>
            {it.kontrak ? (
              <p className="sdl-r5h50__berkas">
                <a className="sdl-sumda__link" href={`${SUMDA_BASE}${R}/${enc(it.id)}/kontrak`} download>
                  {it.kontrak.filename}
                </a>
                <span className="sdl-sumda__muted">
                  {Math.max(1, Math.round(it.kontrak.size / 1024))} KB · {waktu(it.kontrak.uploadedAt)}
                  {it.kontrak.uploadedByName && ` · ${it.kontrak.uploadedByName}`}
                </span>
              </p>
            ) : (
              <p className="sdl-sumda__muted">Belum ada PDF kontrak.</p>
            )}
            {kelola && (
              <div className="sdl-r5h50__aksi">
                <label className="btn" aria-disabled={Boolean(busy)}>
                  {busy === 'kontrak' ? 'Memproses…' : it.kontrak ? 'Ganti PDF' : 'Unggah PDF'}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    hidden
                    disabled={Boolean(busy)}
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void unggah(f)
                    }}
                  />
                </label>
                {it.kontrak && (
                  <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => void hapusKontrak()}>
                    Hapus PDF
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          {it && kelola && (
            <button
              type="button"
              className="btn danger"
              disabled={Boolean(busy) || adaRealisasi}
              onClick={() => void hapusItem()}
              title={adaRealisasi ? 'Item yang sudah punya realisasi tidak bisa dihapus.' : undefined}
            >
              {busy === 'hapus' ? 'Menghapus…' : 'Hapus item'}
            </button>
          )}
          {it && kelola && adaRealisasi && (
            <span className="sdl-sumda__muted">Tidak bisa dihapus: sudah ada realisasi.</span>
          )}
          <span className="sdl-sumda__grow" />
          <button type="button" className="btn" disabled={Boolean(busy)} onClick={onClose}>
            Tutup
          </button>
        </footer>
      </div>
    </Shade>
  )
}
