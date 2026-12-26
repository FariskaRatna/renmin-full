import { useState, useEffect, type FormEvent } from 'react'
import {
  type BerkasBaru,
  type GantiBerkas,
  keBerkasBaru,
  ukuran,
  PilihBerkas,
  acceptTipe,
  panjang,
  extCocok,
  labelTipe,
  namaAman,
  Field,
  BarisBerkasBaru,
  Kaki,
} from '../BinfungBersama'
import { showToast } from '../../umum/UIFeedback'
import { Shade } from '../../subbagsumda/SumdaBersama'
import type { Caps, Ringkasan, Pilihan, Detail, Org, Uraian, BerkasK, Kegiatan } from './tipe'
import { api, enc, MUAT_ULANG } from './api'
import { kode, labelButir } from './format'

export function FormKegiatan({
  caps,
  ring,
  pilih,
  id,
  onClose,
  onSaved,
  onGagal,
}: {
  caps: Caps
  ring: Ringkasan
  pilih: Pilihan
  id: string | null
  onClose: () => void
  onSaved: (id: string) => void
  onGagal: (e: unknown) => void
}) {
  const [awal, setAwal] = useState<Detail | null>(null)
  const [v, setV] = useState({
    nama: '',
    klasifikasi: '',
    tahun: String(ring.tahun),
    organisasiId: ring.organisasi.id,
    butirId: pilih.butir.id,
  })
  const [orgs, setOrgs] = useState<Org[]>([])
  const [uraian, setUraian] = useState<Uraian[]>([])
  const [baru, setBaru] = useState<BerkasBaru[]>([])
  const [ganti, setGanti] = useState<Record<string, GantiBerkas>>({})
  const [hapus, setHapus] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!id) return
    api<Detail>(`/kegiatan/${enc(id)}?ditarik=1`)
      .then((r) => {
        setAwal(r)
        setV({
          nama: r.item.nama,
          klasifikasi: r.item.klasifikasi,
          tahun: String(r.item.tahun),
          organisasiId: r.item.organisasiId,
          butirId: r.item.butirId,
        })
      })
      .catch((e) => {
        if (MUAT_ULANG.includes(kode(e))) onGagal(e)
        else setError((e as Error).message)
      })
    api<{ items: Org[] }>('/organisasi')
      .then((r) => setOrgs(r.items))
      .catch(() => undefined)
    api<{ items: Uraian[] }>('/uraian')
      .then((r) => setUraian(r.items))
      .catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const mb = Math.round(caps.maksUkuran / 1048576)
  const ada = awal ? awal.berkas.filter((f) => !f.ditarik) : []
  const nHapus = Object.keys(hapus).length
  const sisa = Math.max(
    0,
    Math.min(
      caps.maksBerkas - (ada.length - nHapus + baru.length),
      caps.maksBerkasTotal - (awal?.berkas.length ?? 0) - baru.length,
    ),
  )
  const tanpaKey = <T,>(o: Record<string, T>, k: string) => {
    const n = { ...o }
    delete n[k]
    return n
  }
  const pindah =
    awal !== null &&
    (v.tahun !== String(awal.item.tahun) ||
      v.organisasiId !== awal.item.organisasiId ||
      v.butirId !== awal.item.butirId)

  function tambah(files: File[]) {
    const ambil = files.slice(0, sisa)
    setBaru((s) => [...s, ...keBerkasBaru(ambil, '')])
    setError(
      files.length > ambil.length
        ? `Hanya ${sisa} berkas lagi yang dapat ditambahkan ke kegiatan ini; sisanya diabaikan.`
        : '',
    )
  }

  const barisLama = (f: BerkasK) => {
    const lv = f.versiTerbaru
    const g = ganti[f.id]
    const hp = Object.hasOwn(hapus, f.id)
    const penuh = f.jumlahVersi >= caps.maksVersi
    return (
      <li key={f.id} className={hp ? 'is-tarik' : g ? 'is-ubah' : ''}>
        <div className="sdl-r5h38__berkas">
          <span>
            <strong className="sdl-r5h38__nama">{lv.filename}</strong>
            <span className="sdl-sumda__muted">
              {' '}
              · v{lv.versi} · {ukuran(lv.size)}
            </span>
          </span>
          {g && (
            <>
              <span>
                Diganti dengan <strong className="sdl-r5h38__nama">{g.file.name}</strong> ({ukuran(g.file.size)}),
                disimpan sebagai v{lv.versi + 1}. Versi lama tetap tersimpan.
              </span>
              <input
                value={g.catatan}
                maxLength={500}
                placeholder="Catatan revisi (opsional)"
                aria-label={`Catatan revisi ${lv.filename}`}
                onChange={(e) => setGanti((s) => ({ ...s, [f.id]: { ...g, catatan: e.target.value } }))}
              />
            </>
          )}
          {hp && (
            <>
              <span className="sdl-r5h38__alasan">
                Dihapus saat disimpan. Berkas tetap tersimpan dan bisa dilihat lewat "Tampilkan yang dihapus".
              </span>
              <input
                value={hapus[f.id]}
                maxLength={500}
                placeholder="Alasan hapus (opsional)"
                aria-label={`Alasan hapus ${lv.filename}`}
                onChange={(e) => setHapus((s) => ({ ...s, [f.id]: e.target.value }))}
              />
            </>
          )}
        </div>
        <span className="sdl-r5h38__aksi">
          {!g && !hp && (
            <PilihBerkas
              label="Ganti…"
              sr={`Ganti berkas ${lv.filename}`}
              accept={acceptTipe(caps.tipe)}
              disabled={penuh}
              title={penuh ? `Batas ${caps.maksVersi} versi tercapai` : undefined}
              onPick={(x) => setGanti((s) => ({ ...s, [f.id]: { file: x[0], catatan: '' } }))}
            />
          )}
          {!g && !hp && (
            <button
              type="button"
              className="btn sdl-progar__danger"
              aria-label={`Hapus ${lv.filename}`}
              onClick={() => setHapus((s) => ({ ...s, [f.id]: '' }))}
            >
              Hapus
            </button>
          )}
          {g && (
            <button type="button" className="btn" onClick={() => setGanti((s) => tanpaKey(s, f.id))}>
              Batal ganti
            </button>
          )}
          {hp && (
            <button type="button" className="btn" onClick={() => setHapus((s) => tanpaKey(s, f.id))}>
              Batal hapus
            </button>
          )}
        </span>
      </li>
    )
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || (id && !awal)) return
    const nama = v.nama.trim()
    if (panjang(nama) < 3 || panjang(nama) > 300) return setError('Nama kegiatan wajib diisi, 3–300 karakter.')
    if (!caps.klasifikasi.some((k) => k.kode === v.klasifikasi)) return setError('Pilih klasifikasi.')
    const tahun = Number(v.tahun)
    if (!Number.isInteger(tahun) || tahun < caps.tahunMin || tahun > caps.tahunMax)
      return setError(`Tahun harus ${caps.tahunMin}–${caps.tahunMax}.`)
    for (const f of [...baru.map((b) => b.file), ...Object.values(ganti).map((g) => g.file)]) {
      if (!extCocok(f.name, caps.tipe)) return setError(`"${f.name}": format berkas harus ${labelTipe(caps.tipe)}.`)
      if (f.size > caps.maksUkuran) return setError(`"${f.name}" lebih dari ${mb} MB.`)
    }
    for (const g of Object.values(ganti))
      if (panjang(g.catatan.trim()) > 500) return setError('Catatan revisi paling banyak 500 karakter.')
    for (const a of Object.values(hapus))
      if (panjang(a.trim()) > 500) return setError('Alasan hapus paling banyak 500 karakter.')
    const adaBerkas = baru.length + nHapus + Object.keys(ganti).length > 0
    setBusy(true)
    setError('')
    let kegId = id ?? ''
    try {
      if (awal) {
        const p = awal.item
        const ubah: Record<string, unknown> = {}
        if (nama !== p.nama) ubah.nama = nama
        if (v.klasifikasi !== p.klasifikasi) ubah.klasifikasi = v.klasifikasi
        if (tahun !== p.tahun) ubah.tahun = tahun
        if (v.organisasiId !== p.organisasiId) ubah.organisasiId = v.organisasiId
        if (v.butirId !== p.butirId) ubah.butirId = v.butirId
        if (Object.keys(ubah).length === 0 && !adaBerkas) {
          setBusy(false)
          onClose()
          return
        }
        if (Object.keys(ubah).length > 0) await api(`/kegiatan/${enc(p.id)}`, 'PATCH', { ...ubah, version: p.version })
      } else {
        const r = await api<{ item: Kegiatan }>('/kegiatan', 'POST', {
          tahun,
          organisasiId: ring.organisasi.id,
          butirId: pilih.butir.id,
          nama,
          klasifikasi: v.klasifikasi,
        })
        kegId = r.item.id
      }
    } catch (err) {
      setBusy(false)
      if (MUAT_ULANG.includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
      return
    }
    const base = `/kegiatan/${enc(kegId)}/berkas`
    const gagal: string[] = []
    const coba = async (label: string, f: () => Promise<unknown>) => {
      try {
        await f()
      } catch (err) {
        gagal.push(`${label}: ${(err as Error).message.replace(/\.$/, '')}`)
      }
    }
    for (const f of ada)
      if (Object.hasOwn(hapus, f.id)) {
        const a = hapus[f.id].trim()
        await coba(`Hapus ${f.versiTerbaru.filename}`, () =>
          api(`${base}/${enc(f.id)}/tarik`, 'POST', a ? { alasan: a } : {}),
        )
      }
    for (const f of ada)
      if (ganti[f.id]) {
        const g = ganti[f.id]
        const fd = new FormData()
        if (g.catatan.trim()) fd.append('catatan', g.catatan.trim())
        fd.append('file', g.file, namaAman(g.file))
        await coba(`Ganti ${f.versiTerbaru.filename}`, () => api(`${base}/${enc(f.id)}/versi`, 'POST', fd))
      }
    for (const b of baru) {
      const fd = new FormData()
      fd.append('file', b.file, namaAman(b.file))
      await coba(`Unggah ${b.file.name}`, () => api(base, 'POST', fd))
    }
    setBusy(false)
    if (gagal.length)
      showToast(
        `Kegiatan tersimpan, tetapi ${gagal.length} berkas gagal — ${gagal.join('; ')}. Ulangi lewat Edit.`,
        'error',
      )
    else
      showToast(
        id ? (pindah ? 'Kegiatan diperbarui dan dipindahkan.' : 'Kegiatan diperbarui.') : 'Data dukung disimpan.',
      )
    onSaved(kegId)
  }

  const judul = id ? 'Edit kegiatan' : 'Unggah data dukung'
  const opsiButir = uraian.flatMap((u) =>
    u.butir.map((b) => ({ id: b.id, label: `${labelButir(u.kode, b.nomor)} — ${b.teks}` })),
  )
  if (awal && !opsiButir.some((o) => o.id === awal.item.butirId))
    opsiButir.unshift({ id: awal.item.butirId, label: labelButir(awal.item.uraianKode, awal.item.butirNomor) })
  const opsiOrg = orgs.map((o) => ({ id: o.id, label: o.nama }))
  if (awal && !opsiOrg.some((o) => o.id === awal.item.organisasiId))
    opsiOrg.unshift({ id: awal.item.organisasiId, label: awal.item.organisasiNama })
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">
            {ring.organisasi.nama} · {labelButir(pilih.uraian.kode, pilih.butir.nomor)}
          </span>
          <h2>{judul}</h2>
          {id ? (
            <p>Perubahan tercatat di Riwayat dengan nilai lama dan baru.</p>
          ) : (
            <p className="sdl-r5h38__clamp">{pilih.butir.teks}</p>
          )}
        </header>
        {id && !awal && !error ? (
          <p className="sdl-sumda__muted" aria-live="polite">
            Memuat…
          </p>
        ) : (
          <div className="sdl-progar__fields sdl-sumda__grid">
            <Field
              label="Nama kegiatan"
              wajib
              wide
              hint={`mis. "Rapat koordinasi penilaian risiko". ${panjang(v.nama.trim())}/300`}
            >
              <input value={v.nama} maxLength={300} autoFocus onChange={set('nama')} />
            </Field>
            <Field label="Klasifikasi" wajib>
              <select value={v.klasifikasi} onChange={set('klasifikasi')}>
                <option value="" disabled>
                  Pilih klasifikasi…
                </option>
                {caps.klasifikasi.map((k) => (
                  <option key={k.kode} value={k.kode}>
                    {k.label}
                  </option>
                ))}
              </select>
            </Field>
            {id && (
              <>
                <Field label="Tahun" hint="Ubah bila salah pilih tahun.">
                  <input
                    className="sdl-sumda__mono"
                    inputMode="numeric"
                    value={v.tahun}
                    maxLength={4}
                    onChange={set('tahun')}
                  />
                </Field>
                <Field label="Organisasi" wide>
                  <select value={v.organisasiId} onChange={set('organisasiId')}>
                    {opsiOrg.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="Uraian · butir"
                  wide
                  hint={pindah ? 'Kegiatan dan seluruh berkasnya akan dipindahkan; tercatat di Riwayat.' : undefined}
                >
                  <select value={v.butirId} onChange={set('butirId')}>
                    {opsiButir.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            )}
            <fieldset className="sdl-r5h38__lampform">
              <legend>Berkas data dukung</legend>
              {ada.length + baru.length > 0 && (
                <ul className="sdl-r5h38__berkasform">
                  {ada.map(barisLama)}
                  {baru.map((b) => (
                    <BarisBerkasBaru key={b.kunci} b={b} setBaru={setBaru} />
                  ))}
                </ul>
              )}
              {sisa > 0 && (
                <span>
                  <PilihBerkas
                    label={ada.length + baru.length > 0 ? '+ Tambah berkas' : 'Pilih berkas…'}
                    sr="Pilih berkas data dukung"
                    multiple
                    accept={acceptTipe(caps.tipe)}
                    onPick={tambah}
                  />
                </span>
              )}
              <small className="sdl-sumda__muted">
                {sisa > 0
                  ? `${labelTipe(caps.tipe)}, maks. ${mb} MB per berkas; boleh pilih beberapa berkas sekaligus.`
                  : `Batas ${caps.maksBerkas} berkas aktif (total ${caps.maksBerkasTotal}) tercapai. Ganti berkas yang ada, atau hapus yang tidak dipakai.`}
              </small>
            </fieldset>
          </div>
        )}
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <Kaki busy={busy} onClose={onClose} label={id ? 'Simpan perubahan' : 'Simpan'} />
      </form>
    </Shade>
  )
}
