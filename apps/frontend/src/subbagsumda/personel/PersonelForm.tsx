import { useState, useEffect, type FormEvent } from 'react'
import { ApiError, Shade, tgl } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Status, Personel, OpsiPersonel, Rank } from './tipe'
import { api } from './api'
import { GOLONGAN_PNS, STATUS, TANDA, AGAMA, PERNIKAHAN, SL_KOLOM, SL } from './konstanta'
import { isi } from './Komponen'
import { PilihMaster } from './PilihMaster'

function saranPensiun(lahir: string, usia: number) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(lahir)
  if (!m) return ''
  const th = Number(m[1]) + usia
  if (th < 2000 || th > 2100) return ''
  const kabisat = (th % 4 === 0 && th % 100 !== 0) || th % 400 === 0
  const hari = m[2] === '02' && m[3] === '29' && !kabisat ? '28' : m[3]
  return `${th}-${m[2]}-${hari}`
}

const ISIAN_KOSONG = {
  nrp: '',
  nip: '',
  nama: '',
  jenis: 'Polri' as '' | 'Polri' | 'PNS',
  pangkat: '',
  jabatan: '',
  nivelering: '',
  bagian: '',
  tmtPangkatPertama: '',
  tanggalPensiun: '',
  status: 'Aktif' as Status,
  tanggalLahir: '',
  tanda: '',
  agama: '',
  pangkatPertama: '',
  tmtPangkatTerakhir: '',
  tmtMds: '',
  tmtPangkatPerwira: '',
  dikpolPertama: '',
  dikbangAkhir: '',
  dikum: '',
  tmtKgb: '',
  kgb: '',
  tandaKehormatan: '',
  sl8: '',
  sl16: '',
  sl24: '',
  sl25: '',
  sl32: '',
  statusPernikahan: '',
  dikumStatus: '',
  dikumAkreditasi: '',
  dikjur: '',
  percepatanDikjurDipakai: false,
  percepatanIjazahDipakai: false,
  statusPenugasan: '',
  jabatanLama: '',
}

type Isian = typeof ISIAN_KOSONG

type KunciTeks = { [K in keyof Isian]: Isian[K] extends string ? K : never }[keyof Isian]

type KunciPenanda = 'percepatanDikjurDipakai' | 'percepatanIjazahDipakai'

const STATUS_DIKUM = ['Dinas', 'Non Dinas']

const AKREDITASI = ['A', 'B', 'C']

function isianDari(p: Personel): Isian {
  const out = { ...ISIAN_KOSONG }
  for (const k of Object.keys(out) as (keyof Isian)[]) {
    const v = (p as Record<string, unknown>)[k]
    if (typeof v === 'string' && typeof out[k] === 'string') (out as unknown as Record<string, string>)[k] = v
    else if (typeof v === 'boolean' && typeof out[k] === 'boolean') (out as unknown as Record<string, boolean>)[k] = v
  }
  if (!out.jenis) out.jenis = 'Polri'
  return out
}

export function PersonelForm({
  item,
  opsi,
  ranks,
  bolehTambahOpsi,
  onOpsiBerubah,
  onClose,
  onSaved,
}: {
  item: Personel | null
  opsi: OpsiPersonel | null
  ranks: Rank[]
  bolehTambahOpsi: boolean
  onOpsiBerubah: () => void
  onClose: () => void
  onSaved: (p: Personel | null, conflict?: boolean) => void
}) {
  const [asal, setAsal] = useState<Personel | null>(item && item.tanda !== undefined ? item : null)
  const [v, setV] = useState<Isian>(() => (asal ? isianDari(asal) : ISIAN_KOSONG))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [jenisNomor, setJenisNomor] = useState<'NRP' | 'NIP'>(() => (asal?.nip ? 'NIP' : 'NRP'))
  useEffect(() => {
    if (!item || asal) return
    api<{ item: Personel }>(`/personel/${encodeURIComponent(item.id)}`)
      .then((r) => {
        setAsal(r.item)
        setV(isianDari(r.item))
        setJenisNomor(r.item.nip ? 'NIP' : 'NRP')
      })
      .catch((e) => setError((e as Error).message))
  }, [item, asal])
  const siap = !item || asal !== null
  const set = (k: KunciTeks) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const dipantau = v.status === 'Aktif'
  const opsiPangkat =
    v.jenis === 'PNS'
      ? GOLONGAN_PNS.map((g) => ({ value: g, label: `Golongan ${g}` }))
      : ranks.map((r) => ({ value: r.code, label: `${r.shortName} — ${r.fullName}` }))
  const tambahanPP =
    v.jenis === 'PNS' ? (opsi?.pangkatPertamaTambahan ?? []).map((o) => ({ value: o.name, label: o.name })) : []
  const opsiDari = (k: 'pangkat' | 'pangkatPertama') =>
    k === 'pangkatPertama' ? [...opsiPangkat, ...tambahanPP] : opsiPangkat
  const lamaTetap = (k: 'pangkat' | 'pangkatPertama') =>
    asal && asal[k] && !opsiDari(k).some((o) => o.value === asal[k]) && v[k] === asal[k] && v.jenis === asal.jenis
  const usia = opsi?.usiaPensiun ?? 60
  const saran = saranPensiun(v.tanggalLahir, usia)
  const kunciNomor = jenisNomor === 'NIP' ? 'nip' : 'nrp'
  const nomor = v[kunciNomor].trim()
  const nomorLama = asal ? asal[kunciNomor] : ''
  const formatNomor = jenisNomor === 'NIP' ? /^\d{18}$/ : /^\d{8,18}$/
  const nomorLamaTetap = nomor !== '' && nomor === nomorLama && !formatNomor.test(nomor)
  const gantiJenisNomor = (j: 'NRP' | 'NIP') => {
    if (j === jenisNomor) return
    setJenisNomor(j)
    setV((s) => ({ ...s, nrp: '', nip: '' }))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !siap) return
    if (!nomor) return setError(`${jenisNomor} wajib diisi.`)
    if (!nomorLamaTetap && !formatNomor.test(nomor))
      return setError(jenisNomor === 'NIP' ? 'NIP harus tepat 18 angka.' : 'NRP harus angka saja, 8 sampai 18 digit.')
    if (v.nama.trim().length < 3) return setError('Nama lengkap wajib diisi (minimal 3 karakter).')
    if (dipantau && !v.tanggalPensiun) return setError('Tanggal pensiun wajib diisi untuk personel Aktif.')
    setBusy(true)
    setError('')
    const isi = { ...v, nrp: jenisNomor === 'NRP' ? nomor : '', nip: jenisNomor === 'NIP' ? nomor : '' }
    try {
      const r = item
        ? await api<{ item: Personel }>(`/personel/${item.id}`, 'PATCH', { ...isi, version: asal!.version })
        : await api<{ item: Personel }>('/personel', 'POST', isi)
      onSaved(r.item)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'version_conflict') {
        showToast(err.message, 'error')
        onSaved(null, true)
        return
      }
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const pangkatSelect = (k: 'pangkat' | 'pangkatPertama', label: string) => (
    <label>
      <span>{label}</span>
      <select value={v[k]} onChange={set(k)}>
        <option value="">— Belum dipilih —</option>
        {lamaTetap(k) && (
          <option value={asal![k]}>
            {(k === 'pangkat' ? asal!.pangkatLabel : asal!.pangkatPertamaLabel) || asal![k]} (data lama)
          </option>
        )}
        {k === 'pangkatPertama' && tambahanPP.length > 0 ? (
          <>
            <optgroup label="Golongan">
              {opsiPangkat.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Tambahan (Master Data)">
              {tambahanPP.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          </>
        ) : (
          opsiPangkat.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))
        )}
      </select>
    </label>
  )
  const pilih = (k: KunciTeks, label: string, nilai: string[]) => (
    <label>
      <span>{label}</span>
      <select value={v[k]} onChange={set(k)}>
        <option value="">— Kosong —</option>
        {nilai.map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
    </label>
  )
  const tanggal = (k: KunciTeks, label: string) => (
    <label>
      <span>{label}</span>
      <input type="date" min="1940-01-01" max="2100-12-31" value={v[k]} onChange={set(k)} />
    </label>
  )
  const teks = (k: KunciTeks, label: string, max: number) => (
    <label>
      <span>{label}</span>
      <input value={v[k]} maxLength={max} onChange={set(k)} />
    </label>
  )
  const penanda = (k: KunciPenanda, label: string) => (
    <label className="sdl-sumda__check">
      <input type="checkbox" checked={v[k]} onChange={(e) => setV((s) => ({ ...s, [k]: e.target.checked }))} /> {label}
    </label>
  )
  const saranNivelering = [...new Set([...(opsi?.ukp?.eselon ?? []), ...(opsi?.filter.nivelering ?? [])])]
  const pilihLama = (k: 'dikumStatus' | 'dikumAkreditasi', label: string, nilai: string[]) =>
    pilih(k, label, asal?.[k] && !nilai.includes(asal[k]!) ? [asal[k]!, ...nilai] : nilai)
  const kgbMaks = v.kgb.trim().toUpperCase().replace(/\s+/g, ' ') === 'SUDAH MAKSIMAL'
  const kgbSah =
    v.kgb.trim() === '' ||
    kgbMaks ||
    (/^\d{1,2}( ?(TAHUN|THN|TH))?$/i.test(v.kgb.trim()) && Number(v.kgb.trim().match(/^\d+/)![0]) <= 40)
  const kgbIsian = (
    <>
      <label>
        <span>KGB (MKG, tahun)</span>
        <input
          inputMode="numeric"
          value={kgbMaks ? '' : v.kgb}
          disabled={kgbMaks}
          maxLength={20}
          placeholder={kgbMaks ? 'Sudah maksimal' : 'mis. 8'}
          onChange={set('kgb')}
          aria-invalid={!kgbSah && v.kgb !== (asal?.kgb ?? '')}
        />
        {!kgbSah &&
          (v.kgb === (asal?.kgb ?? '') ? (
            <small>Format lama, boleh dipertahankan. Bila diubah, isi angka MKG 0–40.</small>
          ) : (
            <small className="sdl-kgb__salah" role="alert">
              Isi angka MKG 0–40 (mis. 8) atau centang "KGB sudah maksimal".
            </small>
          ))}
      </label>
      <label className="sdl-sumda__check sdl-kgb__maks-personel">
        <input
          type="checkbox"
          checked={kgbMaks}
          onChange={(e) => setV((s) => ({ ...s, kgb: e.target.checked ? 'SUDAH MAKSIMAL' : '' }))}
        />{' '}
        KGB sudah maksimal
      </label>
    </>
  )

  return (
    <Shade onClose={onClose} label={item ? 'Ubah personel' : 'Tambah personel'} busy={busy}>
      <form onSubmit={(e) => void submit(e)} className="sdl-sumda__form">
        <header>
          <span className="sdl-progar__eyebrow">MASTER PERSONEL</span>
          <h2>{item ? 'Ubah data personel' : 'Tambah personel'}</h2>
          <p>Isian bertanda * wajib. Tanggal pensiun dipakai untuk alert H-60 sampai jatuh tempo.</p>
        </header>
        {!siap ? (
          <p className="sdl-sumda__muted" aria-live="polite">
            Memuat data personel…
          </p>
        ) : (
          <>
            <div className="sdl-progar__fields sdl-sumda__grid">
              <fieldset className="sdl-sumda__nomor">
                <legend>
                  Nomor identitas<b aria-hidden="true"> *</b>
                </legend>
                <div className="sdl-sumber__modes" role="radiogroup" aria-label="Jenis nomor identitas">
                  {(['NRP', 'NIP'] as const).map((j) => (
                    <label key={j} className={jenisNomor === j ? 'is-on' : undefined}>
                      <input
                        type="radio"
                        name="sumda-jenis-nomor"
                        checked={jenisNomor === j}
                        onChange={() => gantiJenisNomor(j)}
                      />
                      {j}
                    </label>
                  ))}
                </div>
                <input
                  aria-label={jenisNomor}
                  className="sdl-sumda__mono"
                  value={v[kunciNomor]}
                  maxLength={64}
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  onChange={set(kunciNomor)}
                />
                <small>
                  {nomorLamaTetap
                    ? 'Format lama, boleh dipertahankan selama tidak diubah.'
                    : jenisNomor === 'NIP'
                      ? 'Tepat 18 angka.'
                      : 'Angka saja, 8–18 digit.'}
                </small>
              </fieldset>
              <label>
                <span>
                  Nama lengkap dan gelar<b aria-hidden="true"> *</b>
                </span>
                <input value={v.nama} maxLength={200} onChange={set('nama')} />
              </label>
              <label>
                <span>
                  Jenis personel<b aria-hidden="true"> *</b>
                </span>
                <select
                  value={v.jenis}
                  onChange={(e) =>
                    setV((s) => ({ ...s, jenis: e.target.value as 'Polri' | 'PNS', pangkat: '', pangkatPertama: '' }))
                  }
                >
                  <option>Polri</option>
                  <option>PNS</option>
                </select>
              </label>
              {pangkatSelect('pangkat', v.jenis === 'PNS' ? 'Golongan' : 'Pangkat')}
              <PilihMaster
                set="jabatan"
                label="Jabatan"
                nilai={v.jabatan}
                lama={asal?.jabatan ?? ''}
                opsi={opsi?.jabatan ?? []}
                bolehTambah={bolehTambahOpsi}
                onOpsiBerubah={onOpsiBerubah}
                onChange={(n) => setV((s) => ({ ...s, jabatan: n }))}
              />
              <label>
                <span>Nivelering</span>
                <input value={v.nivelering} maxLength={100} list="sumda-nivelering" onChange={set('nivelering')} />
                <datalist id="sumda-nivelering">
                  {saranNivelering.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
                <small>Eselon jabatan, mis. III.B.1 — dipakai cek syarat eselon UKP perwira.</small>
              </label>
              <PilihMaster
                set="bagian"
                label="Bagian"
                nilai={v.bagian}
                lama={asal?.bagian ?? ''}
                opsi={opsi?.bagian ?? []}
                bolehTambah={bolehTambahOpsi}
                onOpsiBerubah={onOpsiBerubah}
                onChange={(n) => setV((s) => ({ ...s, bagian: n }))}
              />
              <label>
                <span>
                  Status<b aria-hidden="true"> *</b>
                </span>
                <select value={v.status} onChange={set('status')}>
                  {STATUS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <small>Hanya personel Aktif yang dipantau alert pensiun.</small>
              </label>
              {tanggal('tmtPangkatPertama', 'TMT pangkat pertama')}
              <label>
                <span>Tanggal lahir</span>
                <input
                  type="date"
                  min="1940-01-01"
                  max="2100-12-31"
                  value={v.tanggalLahir}
                  onChange={(e) => {
                    const lahir = e.target.value
                    const otomatis = saranPensiun(lahir, usia)
                    setV((s) => ({ ...s, tanggalLahir: lahir, tanggalPensiun: otomatis || s.tanggalPensiun }))
                  }}
                />
              </label>
              <label>
                <span>Tanggal pensiun{dipantau && <b aria-hidden="true"> *</b>}</span>
                <input
                  type="date"
                  min="2000-01-01"
                  max="2100-12-31"
                  value={v.tanggalPensiun}
                  onChange={set('tanggalPensiun')}
                />
                {saran && saran === v.tanggalPensiun && (
                  <small>Otomatis: tanggal lahir + {usia} tahun. Bisa dikoreksi bila SK berbeda.</small>
                )}
                {saran && saran !== v.tanggalPensiun && (
                  <small>
                    Dikoreksi manual (hitungan otomatis <span className="sdl-sumda__mono">{tgl(saran)}</span>).{' '}
                    <button
                      type="button"
                      className="sdl-sumda__link"
                      onClick={() => setV((s) => ({ ...s, tanggalPensiun: saran }))}
                    >
                      Kembalikan ke otomatis
                    </button>
                  </small>
                )}
              </label>
            </div>
            <details className="sdl-sumda__lipat" open={Boolean(item)}>
              <summary>Data kepegawaian lainnya</summary>
              <div className="sdl-progar__fields sdl-sumda__grid">
                {pangkatSelect('pangkatPertama', 'Pangkat pertama')}
                {tanggal('tmtPangkatTerakhir', 'TMT pangkat terakhir')}
                {tanggal('tmtMds', 'TMT MDS')}
                {tanggal('tmtPangkatPerwira', 'TMT pangkat perwira')}
                <PilihMaster
                  label="Dikpol pertama"
                  nilai={v.dikpolPertama}
                  lama={asal?.dikpolPertama ?? ''}
                  opsi={opsi?.dikpol ?? []}
                  onChange={(n) => setV((s) => ({ ...s, dikpolPertama: n }))}
                />
                <PilihMaster
                  label="Dikbang akhir"
                  nilai={v.dikbangAkhir}
                  lama={asal?.dikbangAkhir ?? ''}
                  opsi={opsi?.dikbang ?? []}
                  onChange={(n) => setV((s) => ({ ...s, dikbangAkhir: n }))}
                />
                <PilihMaster
                  label="Dikum"
                  nilai={v.dikum}
                  lama={asal?.dikum ?? ''}
                  opsi={opsi?.dikum ?? []}
                  onChange={(n) => setV((s) => ({ ...s, dikum: n }))}
                />
                {pilihLama('dikumStatus', 'Status dikum (S2/S3)', opsi?.ukp?.statusDikum ?? STATUS_DIKUM)}
                {pilihLama('dikumAkreditasi', 'Akreditasi dikum', opsi?.ukp?.akreditasi ?? AKREDITASI)}
                {teks('dikjur', 'Dikjur', 100)}
                {teks('statusPenugasan', 'Status (penugasan, mis. NKRI 12)', 30)}
                {teks('jabatanLama', 'Jabatan lama', 200)}
                {v.jenis !== 'PNS' && (
                  <div className="sdl-sumda__wide sdl-sumda__penanda" role="group" aria-labelledby="sumda-cepat-h">
                    <span id="sumda-cepat-h" className="sdl-sumda__sl-judul">
                      Percepatan UKP bintara sudah dipakai
                    </span>
                    {penanda('percepatanDikjurDipakai', 'Percepatan Dikjur (6 bulan)')}
                    {penanda('percepatanIjazahDipakai', 'Percepatan ijazah (12 bulan)')}
                    <small>
                      Centang bila percepatan sudah dipakai pada kenaikan pangkat sebelumnya; prediksi tidak lagi
                      memakainya.
                    </small>
                  </div>
                )}
                {tanggal('tmtKgb', 'TMT KGB')}
                {kgbIsian}
                {pilih('tanda', 'Polwan / PNS wanita', TANDA)}
                <PilihMaster
                  label="Agama"
                  nilai={v.agama}
                  lama={asal?.agama ?? ''}
                  opsi={opsi?.agama ?? AGAMA.map((n) => ({ code: n, name: n }))}
                  onChange={(n) => setV((s) => ({ ...s, agama: n }))}
                />
                <small className="sdl-sumda__wide sdl-sumda__petunjuk">
                  Pilihan Agama, Dikpol, Dikbang, Dikum, dan pangkat pertama tambahan (PNS) dikelola Superadmin di
                  Master Data.
                </small>
                {pilih('statusPernikahan', 'Status pernikahan', PERNIKAHAN)}
                <label className="sdl-sumda__wide">
                  <span>Tanda kehormatan</span>
                  <input value={v.tandaKehormatan} maxLength={300} onChange={set('tandaKehormatan')} />
                </label>
                <div className="sdl-sumda__wide sdl-sumda__sl" role="group" aria-labelledby="sumda-sl-h">
                  <span id="sumda-sl-h" className="sdl-sumda__sl-judul">
                    Satyalancana
                  </span>
                  {SL_KOLOM.map(([k, label]) => (
                    <label key={k}>
                      <span>{label}</span>
                      <select value={v[k]} onChange={set(k)}>
                        <option value="">—</option>
                        {SL.map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            </details>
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
          <button type="submit" className="btn primary" disabled={busy || !siap}>
            {busy ? 'Menyimpan…' : item ? 'Simpan perubahan' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
