import { useState, type FormEvent } from 'react'
import { type PersonelCari, ApiError, labelNomor, Shade, tgl, CariPersonel } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Awal, Kgb, Isian } from './tipe'
import { isianDariItem, isianDariAwal, awalDariPersonel, tanggalSah, mkgSah } from './isian'
import { MKG_MAKS, MKG_MIN_MAKSIMAL, MAJU_MAKS_TAHUN, KGB_MAKS } from './konstanta'
import { bacaGaji, tambahTahun, rupiah } from './format'
import { ERRORS, api, enc } from './api'

export function FormKgb({
  awal: awalProp,
  item,
  onClose,
  onSaved,
  onReload,
}: {
  awal?: Awal
  item?: Kgb | null
  onClose: () => void
  onSaved: (id: string) => void
  onReload: () => void
}) {
  const [awal, setAwal] = useState<Awal | null>(awalProp ?? null)
  const [v, setV] = useState<Isian | null>(item ? isianDariItem(item) : awalProp ? isianDariAwal(awalProp) : null)
  const [perbarui, setPerbarui] = useState(true)
  const [mkgMaster, setMkgMaster] = useState(
    awalProp?.usulan?.mkgBerikutnya === null || awalProp?.usulan?.mkgBerikutnya === undefined
      ? ''
      : String(awalProp.usulan.mkgBerikutnya),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const koreksi = Boolean(item)
  const set = (k: keyof Isian) => (e: { target: { value: string } }) =>
    setV((s) => (s ? { ...s, [k]: e.target.value } : s))
  async function pilih(p: PersonelCari) {
    setError('')
    try {
      const a = await awalDariPersonel(p)
      setAwal(a)
      setV(isianDariAwal(a))
      setMkgMaster(
        a.usulan?.mkgBerikutnya === null || a.usulan?.mkgBerikutnya === undefined ? '' : String(a.usulan.mkgBerikutnya),
      )
    } catch (e) {
      setError((e as Error).message)
    }
  }
  function periksa(x: Isian): string {
    if (!koreksi && !awal) return 'Pilih personel.'
    if (x.pangkatGolongan.trim().length < 2) return 'Isi pangkat/golongan.'
    if (!tanggalSah(x.tmt) || !x.tmt.endsWith('-01')) return 'TMT KGB wajib tanggal 1.'
    if (!mkgSah(x.mkg)) return `MKG harus bilangan bulat 0–${MKG_MAKS}.`
    const lama = bacaGaji(x.gajiLama)
    const baru = bacaGaji(x.gajiBaru)
    if (lama === null || baru === null) return 'Gaji lama dan gaji baru wajib angka rupiah bulat (mis. 3.123.400).'
    if (baru < lama) return 'Gaji baru tidak boleh lebih kecil dari gaji lama.'
    if (!x.sudahMaksimal) {
      if (!tanggalSah(x.berikutnya) || !x.berikutnya.endsWith('-01'))
        return 'KGB berikutnya wajib tanggal 1 (atau centang "Sudah maksimal").'
      if (x.berikutnya <= x.tmt) return 'KGB berikutnya harus sesudah TMT.'
    }
    for (const d of [x.kepTanggal, x.kepTmt, x.skGajiTanggal]) if (d && !tanggalSah(d)) return 'Tanggal tidak sah.'
    if (!koreksi && perbarui && !x.sudahMaksimal && !mkgSah(mkgMaster))
      return `MKG baru di Master harus bilangan bulat 0–${MKG_MAKS}.`
    if (!koreksi && perbarui && awal?.tmtKgb && x.tmt < awal.tmtKgb) return ERRORS.tmt_lebih_tua_dari_master
    if (!koreksi && perbarui && x.sudahMaksimal && Number(x.mkg) < MKG_MIN_MAKSIMAL) return ERRORS.maksimal_terlalu_dini
    if (!koreksi && perbarui && !x.sudahMaksimal && x.berikutnya > tambahTahun(x.tmt, MAJU_MAKS_TAHUN))
      return ERRORS.master_terlalu_jauh
    return ''
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !v) return
    const salah = periksa(v)
    if (salah) {
      setError(salah)
      return
    }
    const isi = {
      pangkatGolongan: v.pangkatGolongan.trim(),
      bagian: v.bagian.trim(),
      tmt: v.tmt,
      mkg: Number(v.mkg),
      gajiLama: bacaGaji(v.gajiLama),
      gajiBaru: bacaGaji(v.gajiBaru),
      kepDari: v.kepDari.trim(),
      kepNomor: v.kepNomor.trim(),
      kepTanggal: v.kepTanggal,
      kepTmt: v.kepTmt,
      kepMkg: v.kepMkg.trim(),
      berikutnya: v.sudahMaksimal ? '' : v.berikutnya,
      sudahMaksimal: v.sudahMaksimal,
      skGajiNomor: v.skGajiNomor.trim(),
      skGajiTanggal: v.skGajiTanggal,
      keterangan: v.keterangan.trim(),
    }
    setBusy(true)
    setError('')
    try {
      if (item) {
        const r = await api<{ item: Kgb }>(`/kgb/${enc(item.id)}`, 'PATCH', { ...isi, version: item.version })
        showToast('Koreksi KGB disimpan.')
        onSaved(r.item.id)
      } else {
        const master = perbarui
          ? {
              tmtKgb: v.sudahMaksimal ? '' : v.berikutnya,
              kgb: v.sudahMaksimal ? KGB_MAKS : mkgMaster.trim(),
              personelVersion: awal!.personel.version,
            }
          : undefined
        const r = await api<{ item: Kgb; master: unknown }>('/kgb', 'POST', {
          personelId: awal!.personel.id,
          ...isi,
          ...(master ? { perbaruiMaster: master } : {}),
        })
        showToast(r.master ? 'KGB dicatat dan Master Personel diperbarui.' : 'KGB dicatat.')
        onSaved(r.item.id)
      }
    } catch (err) {
      if (err instanceof ApiError && ['personel_berubah', 'version_conflict', 'not_found'].includes(err.code)) {
        showToast(err.message, 'error')
        onReload()
        return
      }
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const nama = item ? item.nama : awal?.personel.nama
  const nomor = item ? labelNomor(item) : awal ? labelNomor(awal.personel) : ''
  const lama = v ? bacaGaji(v.gajiLama) : null
  const baru = v ? bacaGaji(v.gajiBaru) : null
  return (
    <Shade onClose={onClose} label={koreksi ? 'Koreksi KGB' : 'Catat KGB selesai'} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">KGB</span>
          <h2>{koreksi ? 'Koreksi KGB' : 'Catat KGB selesai'}</h2>
          {nama ? (
            <p>
              <strong>{nama}</strong> <span className="sdl-sumda__mono">{nomor}</span>
              {awal && !koreksi && (
                <>
                  {' '}
                  · Master: TMT KGB <span className="sdl-sumda__mono">{awal.tmtKgb ? tgl(awal.tmtKgb) : '—'}</span>, KGB{' '}
                  {awal.kgb || '—'}
                </>
              )}
            </p>
          ) : (
            <p>Pilih personel dari Master Personel. Untuk personel Aktif, lebih mudah mencatat dari tab Jadwal.</p>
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
        {v && (
          <>
            <div className="sdl-progar__fields sdl-sumda__grid">
              <label>
                <span>
                  TMT KGB<b aria-hidden="true"> *</b>
                </span>
                <input type="date" min="1970-01-01" max="2100-12-01" value={v.tmt} onChange={set('tmt')} />
                <small className="sdl-sumda__sub">Selalu tanggal 1.</small>
              </label>
              <label>
                <span>
                  MKG (tahun)<b aria-hidden="true"> *</b>
                </span>
                <input inputMode="numeric" maxLength={2} value={v.mkg} onChange={set('mkg')} />
              </label>
              <label>
                <span>
                  Pangkat/golongan<b aria-hidden="true"> *</b>
                </span>
                <input value={v.pangkatGolongan} maxLength={40} onChange={set('pangkatGolongan')} />
                <small className="sdl-sumda__sub">Seperti tertulis di SK, mis. AKP atau Penata Muda III/a.</small>
              </label>
              <label>
                <span>Bagian</span>
                <input value={v.bagian} maxLength={200} onChange={set('bagian')} />
              </label>
              <label>
                <span>
                  Gaji lama<b aria-hidden="true"> *</b>
                </span>
                <input
                  inputMode="numeric"
                  className="sdl-kgb__uang"
                  value={v.gajiLama}
                  maxLength={16}
                  placeholder="3.123.400"
                  onChange={set('gajiLama')}
                />
                {lama !== null && <small className="sdl-sumda__sub sdl-sumda__mono">{rupiah(lama)}</small>}
              </label>
              <label>
                <span>
                  Gaji baru<b aria-hidden="true"> *</b>
                </span>
                <input
                  inputMode="numeric"
                  className="sdl-kgb__uang"
                  value={v.gajiBaru}
                  maxLength={16}
                  placeholder="3.221.600"
                  onChange={set('gajiBaru')}
                />
                {baru !== null && (
                  <small className="sdl-sumda__sub sdl-sumda__mono">
                    {rupiah(baru)}
                    {lama !== null && baru >= lama ? ` (+${rupiah(baru - lama)})` : ''}
                  </small>
                )}
              </label>
              <label>
                <span>Nomor SK gaji</span>
                <input value={v.skGajiNomor} maxLength={100} onChange={set('skGajiNomor')} />
              </label>
              <label>
                <span>Tanggal SK gaji</span>
                <input
                  type="date"
                  min="1970-01-01"
                  max="2100-12-31"
                  value={v.skGajiTanggal}
                  onChange={set('skGajiTanggal')}
                />
              </label>
              <label>
                <span>KGB berikutnya{!v.sudahMaksimal && <b aria-hidden="true"> *</b>}</span>
                <input
                  type="date"
                  min="1970-01-01"
                  max="2100-12-01"
                  value={v.sudahMaksimal ? '' : v.berikutnya}
                  disabled={v.sudahMaksimal}
                  onChange={set('berikutnya')}
                />
                <small className="sdl-sumda__sub">Biasanya TMT + 2 tahun.</small>
              </label>
              <label className="sdl-layanan__cek sdl-kgb__maks">
                <input
                  type="checkbox"
                  checked={v.sudahMaksimal}
                  onChange={(e) => setV((s) => (s ? { ...s, sudahMaksimal: e.target.checked } : s))}
                />{' '}
                Sudah maksimal (tidak ada KGB berikutnya)
              </label>
              <label className="sdl-sumda__wide">
                <span>Keterangan</span>
                <input value={v.keterangan} maxLength={100} onChange={set('keterangan')} />
              </label>
            </div>
            <details className="sdl-sumda__lipat" open={koreksi && Boolean(v.kepNomor || v.kepDari)}>
              <summary>Keputusan dasar (KEP) — opsional</summary>
              <div className="sdl-progar__fields sdl-sumda__grid">
                <label>
                  <span>KEP dari</span>
                  <input value={v.kepDari} maxLength={100} onChange={set('kepDari')} />
                </label>
                <label>
                  <span>Nomor KEP</span>
                  <input value={v.kepNomor} maxLength={100} onChange={set('kepNomor')} />
                </label>
                <label>
                  <span>Tanggal KEP</span>
                  <input
                    type="date"
                    min="1960-01-01"
                    max="2100-12-31"
                    value={v.kepTanggal}
                    onChange={set('kepTanggal')}
                  />
                </label>
                <label>
                  <span>TMT KEP</span>
                  <input type="date" min="1960-01-01" max="2100-12-31" value={v.kepTmt} onChange={set('kepTmt')} />
                </label>
                <label className="sdl-sumda__wide">
                  <span>Masa kerja golongan</span>
                  <input
                    value={v.kepMkg}
                    maxLength={40}
                    placeholder="mis. 12 tahun 00 bulan"
                    onChange={set('kepMkg')}
                  />
                </label>
              </div>
            </details>
            {!koreksi && awal && (
              <fieldset className="sdl-kgb__master">
                <legend>
                  <label className="sdl-layanan__cek">
                    <input type="checkbox" checked={perbarui} onChange={(e) => setPerbarui(e.target.checked)} />{' '}
                    Perbarui Master Personel
                  </label>
                </legend>
                {perbarui ? (
                  v.sudahMaksimal ? (
                    <p>
                      KGB di Master diisi <strong>SUDAH MAKSIMAL</strong>; TMT KGB Master tidak diubah. Personel keluar
                      dari Jadwal.
                    </p>
                  ) : (
                    <div className="sdl-kgb__maju">
                      <span>
                        TMT KGB <span className="sdl-sumda__mono">{awal.tmtKgb ? tgl(awal.tmtKgb) : '—'}</span> →{' '}
                        <strong className="sdl-sumda__mono">
                          {tanggalSah(v.berikutnya) ? tgl(v.berikutnya) : '—'}
                        </strong>{' '}
                        <small>(= KGB berikutnya)</small>
                      </span>
                      <label>
                        <span>KGB (MKG) {awal.kgb || '—'} →</span>
                        <input
                          inputMode="numeric"
                          maxLength={2}
                          value={mkgMaster}
                          onChange={(e) => setMkgMaster(e.target.value)}
                          aria-label="MKG baru di Master"
                        />
                      </label>
                    </div>
                  )
                ) : (
                  <p className="sdl-sumda__muted">
                    Master Personel tidak diubah; Jadwal personel ini tetap menunjuk TMT KGB lama sampai Master
                    diperbarui.
                  </p>
                )}
              </fieldset>
            )}
            {koreksi && (
              <p className="sdl-sumda__rule">Koreksi hanya mengubah register; Master Personel tidak disentuh.</p>
            )}
          </>
        )}
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={busy || !v}>
            {busy ? 'Menyimpan…' : koreksi ? 'Simpan koreksi' : 'Catat'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
