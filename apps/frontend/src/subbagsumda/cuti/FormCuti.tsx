import { useState, useEffect, type FormEvent } from 'react'
import { type PersonelCari, Shade, labelNomor, CariPersonel } from '../SumdaBersama'
import { confirmDialog, showToast } from '../../umum/UIFeedback'
import type { Cuti, Jatah } from './tipe'
import { hariKerja } from './format'
import { api, enc } from './api'
import { JENIS_CUTI } from './konstanta'

export function FormCuti({
  item,
  onClose,
  onSaved,
}: {
  item: Cuti | null
  onClose: () => void
  onSaved: (c: Cuti) => void
}) {
  const [personel, setPersonel] = useState<PersonelCari | null>(
    item
      ? {
          id: item.personel.id,
          nrp: item.personel.nrp,
          nip: item.personel.nip,
          nama: item.personel.nama,
          status: item.personel.status,
        }
      : null,
  )
  const catatanTersamar = item !== null && item.catatan === null
  const [v, setV] = useState({
    jenis: item?.jenis ?? 'TAHUNAN',
    tanggalMulai: item?.tanggalMulai ?? '',
    tanggalSelesai: item?.tanggalSelesai ?? '',
    catatan: item?.catatan ?? '',
  })
  const [manual, setManual] = useState<string>(item?.hariDisesuaikan ? String(item.jumlahHari) : '')
  const [jatah, setJatah] = useState<Jatah | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const kerja = hariKerja(v.tanggalMulai, v.tanggalSelesai)
  const jumlah = manual !== '' ? Number(manual) : kerja
  const tahun = v.tanggalMulai.slice(0, 4)
  useEffect(() => {
    if (!personel || v.jenis !== 'TAHUNAN' || !/^\d{4}$/.test(tahun)) {
      setJatah(null)
      return
    }
    api<Jatah>(`/cuti/jatah?personelId=${enc(personel.id)}&tahun=${tahun}`)
      .then(setJatah)
      .catch(() => setJatah(null))
  }, [personel, v.jenis, tahun])
  const lainProses = jatah
    ? jatah.dalamProses -
      (item && item.jenis === 'TAHUNAN' && item.tanggalMulai.slice(0, 4) === tahun ? item.jumlahHari : 0)
    : 0
  const tersedia = jatah ? jatah.jatah - jatah.terpakai - lainProses : null
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!personel) return setError('Pilih personel.')
    if (!v.tanggalMulai || !v.tanggalSelesai || v.tanggalSelesai < v.tanggalMulai)
      return setError('Isi tanggal mulai dan selesai (selesai tidak boleh sebelum mulai).')
    if (v.jenis === 'TAHUNAN' && v.tanggalMulai.slice(0, 4) !== v.tanggalSelesai.slice(0, 4))
      return setError('Cuti tahunan tidak boleh melewati pergantian tahun; catat sebagai dua pengajuan.')
    if (jumlah < 1)
      return setError('Rentang ini tidak memuat hari kerja. Isi "jumlah hari" secara manual bila memang perlu dicatat.')
    if (
      tersedia !== null &&
      jumlah > tersedia &&
      !(await confirmDialog(
        `Cuti ${jumlah} hari melebihi sisa jatah tahunan (${Math.max(0, tersedia)} hari, termasuk pengajuan yang masih diproses). Tetap simpan?`,
        { confirmLabel: 'Tetap simpan' },
      ))
    )
      return
    setBusy(true)
    setError('')
    try {
      const isi = {
        tanggalMulai: v.tanggalMulai,
        tanggalSelesai: v.tanggalSelesai,
        catatan: catatanTersamar ? null : v.catatan,
        ...(manual !== '' ? { jumlahHari: Number(manual) } : {}),
      }
      const r = item
        ? await api<{ item: Cuti; peringatan: string[] }>(`/cuti/${enc(item.id)}`, 'PATCH', {
            ...isi,
            version: item.version,
          })
        : await api<{ item: Cuti; peringatan: string[] }>('/cuti', 'POST', {
            personelId: personel.id,
            jenis: v.jenis,
            ...isi,
          })
      showToast(
        r.peringatan.includes('melebihi_jatah') ? 'Cuti disimpan — melebihi jatah tahunan.' : 'Cuti disimpan.',
        r.peringatan.length ? 'error' : undefined,
      )
      onSaved(r.item)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={item ? 'Ubah cuti' : 'Catat cuti'} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">CUTI &amp; PERIZINAN</span>
          <h2>{item ? 'Ubah pengajuan cuti' : 'Catat pengajuan cuti'}</h2>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <label className="sdl-sumda__wide">
            <span>
              Personel<b aria-hidden="true"> *</b>
            </span>
            {item ? (
              <input value={`${item.personel.nama} · ${labelNomor(item.personel)}`} disabled />
            ) : personel ? (
              <div className="sdl-karier__picked">
                <span>
                  <strong>{personel.nama}</strong> <span className="sdl-sumda__mono">{labelNomor(personel)}</span>
                </span>
                <button type="button" className="btn" onClick={() => setPersonel(null)}>
                  Ganti
                </button>
              </div>
            ) : (
              <CariPersonel statusAktif onPilih={setPersonel} />
            )}
          </label>
          <label>
            <span>
              Jenis cuti<b aria-hidden="true"> *</b>
            </span>
            <select value={v.jenis} disabled={Boolean(item)} onChange={set('jenis')}>
              {Object.entries(JENIS_CUTI).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
            {item && <small>Jenis tidak bisa diubah; batalkan lalu catat baru.</small>}
          </label>
          <label>
            <span>Jumlah hari (opsional)</span>
            <input
              type="number"
              min={1}
              max={366}
              inputMode="numeric"
              placeholder={`Otomatis: ${kerja} hari kerja`}
              value={manual}
              onChange={(e) => setManual(e.target.value.replace(/\D/g, ''))}
            />
            <small>Kosongkan untuk hitungan Senin–Jumat; isi bila ada hari libur.</small>
          </label>
          <label>
            <span>
              Tanggal mulai<b aria-hidden="true"> *</b>
            </span>
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.tanggalMulai}
              onChange={set('tanggalMulai')}
            />
          </label>
          <label>
            <span>
              Tanggal selesai<b aria-hidden="true"> *</b>
            </span>
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.tanggalSelesai}
              onChange={set('tanggalSelesai')}
            />
          </label>
          <div className="sdl-sumda__wide sdl-layanan__ringkas" aria-live="polite">
            <span>
              <strong>{jumlah || 0}</strong> hari {manual !== '' ? '(disesuaikan)' : 'kerja'}
            </span>
            {jatah && (
              <span>
                Jatah {jatah.tahun}: terpakai <strong>{jatah.terpakai}</strong> · dalam proses{' '}
                <strong>{lainProses}</strong> · sisa{' '}
                <strong className={tersedia !== null && jumlah > tersedia ? 'is-lewat' : ''}>{tersedia}</strong> dari{' '}
                {jatah.jatah}
              </span>
            )}
          </div>
          <label className="sdl-sumda__wide">
            <span>Catatan</span>
            <textarea
              rows={2}
              maxLength={1000}
              value={v.catatan}
              disabled={catatanTersamar}
              placeholder={
                catatanTersamar ? 'Catatan cuti sakit hanya untuk pencatat dan Kasubbag; tidak diubah.' : undefined
              }
              onChange={set('catatan')}
            />
            {v.jenis === 'SAKIT' && (
              <small className="sdl-layanan__peringatan">
                Jangan menulis diagnosis atau keterangan medis. Surat dokter diunggah sebagai lampiran (hanya Kasubbag
                dan pengunggah yang bisa membukanya).
              </small>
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
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
