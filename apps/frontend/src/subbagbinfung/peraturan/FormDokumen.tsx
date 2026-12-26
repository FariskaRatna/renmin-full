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
import type { Caps, Detail, Lampiran, Dok } from './tipe'
import { useMenu } from './menu'
import { enc, MUAT_ULANG, kode } from './format'

export function FormDokumen({
  caps,
  id,
  onClose,
  onSaved,
  onGagal,
}: {
  caps: Caps
  id: string | null
  onClose: () => void
  onSaved: (id: string) => void
  onGagal: (e: unknown) => void
}) {
  const m = useMenu()
  const [awal, setAwal] = useState<Detail | null>(null)
  const [v, setV] = useState({ judul: '', tentang: '', materi: '' })
  const [baru, setBaru] = useState<BerkasBaru[]>([])
  const [ganti, setGanti] = useState<Record<string, GantiBerkas>>({})
  const [hapus, setHapus] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!id) return
    m.api<Detail>(`/${m.path}/${enc(id)}?dihapus=1`)
      .then((r) => {
        setAwal(r)
        setV({ judul: r.item.judul, tentang: r.item.tentang, materi: r.item.materiPokok ?? '' })
      })
      .catch((e) => {
        if (MUAT_ULANG.includes(kode(e))) onGagal(e)
        else setError((e as Error).message)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const mb = Math.round(caps.maksUkuran / 1048576)
  const ada = awal ? awal.lampiran.filter((l) => !l.dihapus) : []
  const nHapus = Object.keys(hapus).length
  const sisa = Math.max(
    0,
    Math.min(
      caps.maksLampiran - (ada.length - nHapus + baru.length),
      caps.maksLampiranTotal - (awal?.lampiran.length ?? 0) - baru.length,
    ),
  )
  const tanpaKey = <T,>(o: Record<string, T>, k: string) => {
    const n = { ...o }
    delete n[k]
    return n
  }

  function tambah(files: File[]) {
    const ambil = files.slice(0, sisa)
    setBaru((s) => [...s, ...keBerkasBaru(ambil, 'umum')])
    setError(
      files.length > ambil.length
        ? `Hanya ${sisa} berkas lagi yang dapat ditambahkan ke dokumen ini; sisanya diabaikan.`
        : '',
    )
  }

  const barisLama = (l: Lampiran) => {
    const lv = l.versiTerbaru
    const g = ganti[l.id]
    const hp = Object.hasOwn(hapus, l.id)
    const penuh = l.jumlahVersi >= caps.maksVersi
    return (
      <li key={l.id} className={hp ? 'is-tarik' : g ? 'is-ubah' : ''}>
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
                onChange={(e) => setGanti((s) => ({ ...s, [l.id]: { ...g, catatan: e.target.value } }))}
              />
            </>
          )}
          {hp && (
            <>
              <span className="sdl-r5h38__alasan">
                Dihapus saat disimpan. Berkas tetap tersimpan dan bisa dilihat lewat "Tampilkan yang dihapus".
              </span>
              <input
                value={hapus[l.id]}
                maxLength={500}
                placeholder="Alasan hapus (opsional)"
                aria-label={`Alasan hapus ${lv.filename}`}
                onChange={(e) => setHapus((s) => ({ ...s, [l.id]: e.target.value }))}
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
              onPick={(f) => setGanti((s) => ({ ...s, [l.id]: { file: f[0], catatan: '' } }))}
            />
          )}
          {!g && !hp && (
            <button
              type="button"
              className="btn sdl-progar__danger"
              aria-label={`Hapus ${lv.filename}`}
              onClick={() => setHapus((s) => ({ ...s, [l.id]: '' }))}
            >
              Hapus
            </button>
          )}
          {g && (
            <button type="button" className="btn" onClick={() => setGanti((s) => tanpaKey(s, l.id))}>
              Batal ganti
            </button>
          )}
          {hp && (
            <button type="button" className="btn" onClick={() => setHapus((s) => tanpaKey(s, l.id))}>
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
    const judul = v.judul.trim()
    const tentang = v.tentang.trim()
    const materi = v.materi.trim()
    if (panjang(judul) < 3 || panjang(judul) > caps.maksJudul)
      return setError(`Judul wajib diisi, 3–${caps.maksJudul} karakter.`)
    if (panjang(tentang) < 3 || panjang(tentang) > caps.maksTentang)
      return setError(`Tentang wajib diisi, 3–${caps.maksTentang} karakter.`)
    if (panjang(materi) > caps.maksMateri)
      return setError(`Materi pokok paling banyak ${caps.maksMateri.toLocaleString('id-ID')} karakter.`)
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
    let dokId = id ?? ''
    try {
      if (awal) {
        const p = awal.item
        const ubah: Record<string, unknown> = {}
        if (judul !== p.judul) ubah.judul = judul
        if (tentang !== p.tentang) ubah.tentang = tentang
        if (materi !== (p.materiPokok ?? '')) ubah.materiPokok = materi
        if (Object.keys(ubah).length === 0 && !adaBerkas) {
          onClose()
          return
        }
        if (Object.keys(ubah).length > 0)
          await m.api(`/${m.path}/${enc(p.id)}`, 'PATCH', { ...ubah, version: p.version })
      } else {
        const r = await m.api<{ item: Dok }>(`/${m.path}`, 'POST', {
          judul,
          tentang,
          ...(materi ? { materiPokok: materi } : {}),
        })
        dokId = r.item.id
      }
    } catch (err) {
      setBusy(false)
      if (MUAT_ULANG.includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
      return
    }
    const base = `/${m.path}/${enc(dokId)}/lampiran`
    const gagal: string[] = []
    const coba = async (label: string, f: () => Promise<unknown>) => {
      try {
        await f()
      } catch (err) {
        gagal.push(`${label}: ${(err as Error).message.replace(/\.$/, '')}`)
      }
    }
    for (const l of ada)
      if (Object.hasOwn(hapus, l.id)) {
        const a = hapus[l.id].trim()
        await coba(`Hapus ${l.versiTerbaru.filename}`, () =>
          m.api(`${base}/${enc(l.id)}/hapus`, 'POST', a ? { alasan: a } : {}),
        )
      }
    for (const l of ada)
      if (ganti[l.id]) {
        const g = ganti[l.id]
        const fd = new FormData()
        if (g.catatan.trim()) fd.append('catatan', g.catatan.trim())
        fd.append('file', g.file, namaAman(g.file))
        await coba(`Ganti ${l.versiTerbaru.filename}`, () => m.api(`${base}/${enc(l.id)}/versi`, 'POST', fd))
      }
    for (const b of baru) {
      const fd = new FormData()
      fd.append('file', b.file, namaAman(b.file))
      await coba(`Unggah ${b.file.name}`, () => m.api(base, 'POST', fd))
    }
    setBusy(false)
    if (gagal.length)
      showToast(
        `Dokumen tersimpan, tetapi ${gagal.length} perubahan berkas gagal — ${gagal.join('; ')}. Ulangi lewat Edit.`,
        'error',
      )
    else showToast(id ? `${m.nama} diperbarui.` : `${m.nama} ditambahkan.`)
    onSaved(dokId)
  }

  return (
    <Shade onClose={onClose} label={id ? `Edit ${m.nama}` : `Tambah ${m.nama}`} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{m.nama}</span>
          <h2>{id ? `Edit ${m.nama}` : `Tambah ${m.nama}`}</h2>
          {id && <p>Perubahan tercatat di Riwayat revisi dengan nilai lama dan baru.</p>}
        </header>
        {id && !awal && !error ? (
          <p className="sdl-sumda__muted" aria-live="polite">
            Memuat…
          </p>
        ) : (
          <div className="sdl-progar__fields sdl-sumda__grid">
            <Field
              label="Judul"
              wajib
              wide
              hint={`Nomor dan tahun ditulis di judul, mis. "${m.contohJudul}". ${panjang(v.judul.trim())}/${caps.maksJudul}`}
            >
              <textarea rows={2} maxLength={caps.maksJudul} value={v.judul} autoFocus onChange={set('judul')} />
            </Field>
            <Field label="Tentang" wajib wide hint={`${panjang(v.tentang.trim())}/${caps.maksTentang}`}>
              <textarea
                rows={2}
                maxLength={caps.maksTentang}
                value={v.tentang}
                placeholder={`mis. ${m.contohTentang}`}
                onChange={set('tentang')}
              />
            </Field>
            <Field
              label="Materi pokok peraturan"
              wide
              hint={`Opsional. Satu pokok per baris. ${panjang(v.materi).toLocaleString('id-ID')}/${caps.maksMateri.toLocaleString('id-ID')}`}
            >
              <textarea rows={8} value={v.materi} onChange={set('materi')} />
            </Field>
            <fieldset className="sdl-r5h38__lampform">
              <legend>Berkas</legend>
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
                    sr={`Pilih berkas ${m.nama}`}
                    multiple
                    accept={acceptTipe(caps.tipe)}
                    onPick={tambah}
                  />
                </span>
              )}
              <small className="sdl-sumda__muted">
                {sisa > 0
                  ? `Opsional. ${labelTipe(caps.tipe)}, maks. ${mb} MB per berkas; boleh pilih beberapa berkas sekaligus.`
                  : `Batas ${caps.maksLampiran} berkas aktif (total ${caps.maksLampiranTotal}) tercapai. Ganti berkas yang ada, atau hapus yang tidak dipakai.`}
              </small>
            </fieldset>
          </div>
        )}
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <Kaki busy={busy} onClose={onClose} label={id ? 'Simpan perubahan' : `Tambah ${m.nama}`} />
      </form>
    </Shade>
  )
}
