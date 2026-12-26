import { useState, type FormEvent } from 'react'
import { type PersonelCari, ApiError, labelNomor, Shade, tgl, CariPersonel } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Awal, Sl } from './tipe'
import { api, enc, ERRORS } from './api'
import { tanggalSah, batasKep, belumMemenuhi } from './format'
import { JENIS } from './konstanta'

export function FormSl({
  awal: awalProp,
  item,
  onClose,
  onSaved,
}: {
  awal?: Awal
  item?: Sl | null
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const [awal, setAwal] = useState<Awal | null>(awalProp ?? null)
  const [jenis, setJenis] = useState<string>(awalProp?.jenis ? String(awalProp.jenis) : '8')
  const [kepNomor, setKepNomor] = useState(item?.kepNomor ?? '')
  const [kepTanggal, setKepTanggal] = useState(item?.kepTanggal ?? '')
  const [keterangan, setKeterangan] = useState(item?.keterangan ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const koreksi = Boolean(item)
  const jenisTetap = koreksi || Boolean(awalProp?.jenis)
  const j = item ? item.jenis : Number(jenis)
  async function pilih(p: PersonelCari) {
    setError('')
    try {
      const m = (await api<{ item: { tmtMds: string; tmtPangkatPertama: string } }>(`/personel/${enc(p.id)}`)).item
      setAwal({ personel: p, jenis: null, tanggalDasar: m.tmtMds || m.tmtPangkatPertama || '' })
    } catch (e) {
      setError((e as Error).message)
    }
  }
  function periksa(): string {
    if (!koreksi && !awal) return 'Pilih personel.'
    if (!kepNomor.trim()) return 'Isi nomor Kep.'
    if (!tanggalSah(kepTanggal)) return 'Isi tanggal Kep.'
    if (kepTanggal > batasKep()) return ERRORS.kep_masa_depan
    if (!koreksi && awal && belumMemenuhi(awal.tanggalDasar, j, kepTanggal)) return ERRORS.belum_memenuhi
    return ''
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const salah = periksa()
    if (salah) {
      setError(salah)
      return
    }
    const isi = { kepNomor: kepNomor.trim(), kepTanggal, keterangan: keterangan.trim() }
    setBusy(true)
    setError('')
    try {
      if (item) {
        const r = await api<{ item: Sl }>(`/satyalancana/${enc(item.id)}`, 'PATCH', { ...isi, version: item.version })
        showToast('Koreksi disimpan.')
        onSaved(r.item.id)
      } else {
        const r = await api<{ item: Sl; master: { sl: string } | null }>('/satyalancana', 'POST', {
          personelId: awal!.personel.id,
          jenis: j,
          ...isi,
        })
        showToast(r.master ? `Penerimaan dicatat; kolom SL ${j} Master Personel diisi "Ada".` : 'Penerimaan dicatat.')
        onSaved(r.item.id)
      }
    } catch (err) {
      if (err instanceof ApiError && ['version_conflict', 'not_found'].includes(err.code)) {
        showToast(err.message, 'error')
        onClose()
        return
      }
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const nama = item ? item.nama : awal?.personel.nama
  const nomor = item ? labelNomor(item) : awal ? labelNomor(awal.personel) : ''
  const judul = koreksi ? 'Koreksi penerimaan' : 'Catat penerimaan Satyalancana'
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">SATYALANCANA</span>
          <h2>{judul}</h2>
          {nama ? (
            <p>
              <strong>{nama}</strong> <span className="sdl-sumda__mono">{nomor}</span>
              {awal?.tanggalDasar && !koreksi && (
                <>
                  {' '}
                  · dasar hitung <span className="sdl-sumda__mono">{tgl(awal.tanggalDasar)}</span>
                </>
              )}
            </p>
          ) : (
            <p>Pilih personel dari Master Personel. Untuk calon tahun ini, lebih mudah mencatat dari tab Calon.</p>
          )}
        </header>
        {!koreksi && !awal && (
          <div className="sdl-progar__fields">
            <label>
              <span>
                Personel<b aria-hidden="true"> *</b>
              </span>
              <CariPersonel statusAktif={false} onPilih={(p) => void pilih(p)} />
            </label>
          </div>
        )}
        {(koreksi || awal) && (
          <div className="sdl-progar__fields sdl-sumda__grid">
            <label>
              <span>
                Jenis<b aria-hidden="true"> *</b>
              </span>
              <select value={j} disabled={jenisTetap} onChange={(e) => setJenis(e.target.value)}>
                {JENIS.map((n) => (
                  <option key={n} value={n}>
                    Satyalancana Pengabdian {n} tahun
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>
                Tanggal Kep<b aria-hidden="true"> *</b>
              </span>
              <input
                type="date"
                min="1960-01-01"
                max={batasKep()}
                value={kepTanggal}
                onChange={(e) => setKepTanggal(e.target.value)}
              />
            </label>
            <label className="sdl-sumda__wide">
              <span>
                Nomor Kep<b aria-hidden="true"> *</b>
              </span>
              <input
                value={kepNomor}
                maxLength={100}
                placeholder="mis. Kep/123/VII/2026"
                onChange={(e) => setKepNomor(e.target.value)}
              />
            </label>
            <label className="sdl-sumda__wide">
              <span>Keterangan</span>
              <input value={keterangan} maxLength={200} onChange={(e) => setKeterangan(e.target.value)} />
            </label>
          </div>
        )}
        {!koreksi && awal && (
          <p className="sdl-sumda__rule">
            Menyimpan sekaligus mengisi kolom SL {j} di Master Personel dengan "Ada" bila masih kosong (nilai
            "Ada"/"Sudah" yang sudah ada tidak ditimpa), sehingga personel ini keluar dari daftar Calon.
          </p>
        )}
        {koreksi && <p className="sdl-sumda__rule">Koreksi hanya mengubah register; Master Personel tidak disentuh.</p>}
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={busy || (!koreksi && !awal)}>
            {busy ? 'Menyimpan…' : koreksi ? 'Simpan koreksi' : 'Catat'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
