import { useState, type FormEvent } from 'react'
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
import type { Caps, Dok, Tahap, Opsi, Lampiran } from './tipe'
import { useMenu } from './menu'
import { hariIni, urutLampiran, enc, kode } from './format'
import { cekBerkasBaru, unggahBerkasBaru, tipeBerkasBaru } from './berkas'

export function FormTahap({
  caps,
  p,
  t,
  onClose,
  onSaved,
  onGagal,
}: {
  caps: Caps
  p: Dok
  t: Tahap | null
  onClose: () => void
  onSaved: () => void
  onGagal: (e: unknown) => void
}) {
  const m = useMenu()
  const [v, setV] = useState({
    jenis: t?.jenis ?? '',
    nama: t?.nama ?? '',
    tanggal: t?.tanggal ?? hariIni(),
    catatan: t?.catatan ?? '',
  })
  const [baru, setBaru] = useState<BerkasBaru[]>([])
  const [ganti, setGanti] = useState<Record<string, GantiBerkas>>({})
  const [tarik, setTarik] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const rapat = (t?.jenis ?? v.jenis) === 'rapat'
  const mb = Math.round(caps.maksUkuran / 1048576)
  const ada = t ? urutLampiran(t, caps).filter((l) => !l.ditarik) : []
  const nTarik = Object.keys(tarik).length
  const sisa = Math.max(
    0,
    Math.min(
      caps.maksLampiran - (ada.length - nTarik + baru.length),
      caps.maksLampiranTotal - (t?.lampiran.length ?? 0) - baru.length,
    ),
  )
  const tanpaKey = <T,>(o: Record<string, T>, k: string) => {
    const n = { ...o }
    delete n[k]
    return n
  }
  const kodeRapat = new Set(caps.opsi.jenisLampiran.map((o) => o.kode))
  const grup: Opsi[] = rapat
    ? [
        ...caps.opsi.jenisLampiran,
        ...(ada.some((l) => !kodeRapat.has(l.jenis)) ? [{ kode: 'umum', label: 'Lainnya' }] : []),
      ]
    : [{ kode: 'umum', label: 'Berkas naskah' }]
  const diGrup = (g: string, jenis: string) => !rapat || (g === 'umum' ? !kodeRapat.has(jenis) : jenis === g)

  function tambah(files: File[], jenis: string) {
    const ambil = files.slice(0, sisa)
    setBaru((s) => [...s, ...keBerkasBaru(ambil, jenis)])
    setError(
      files.length > ambil.length
        ? `Hanya ${sisa} berkas lagi yang dapat ditambahkan ke tahapan ini; sisanya diabaikan.`
        : '',
    )
  }

  const barisLama = (l: Lampiran) => {
    const lv = l.versiTerbaru
    const g = ganti[l.id]
    const tr = Object.hasOwn(tarik, l.id)
    const penuh = l.jumlahVersi >= caps.maksVersi
    return (
      <li key={l.id} className={tr ? 'is-tarik' : g ? 'is-ubah' : ''}>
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
          {tr && (
            <>
              <span className="sdl-r5h38__alasan">
                Dihapus saat disimpan. Berkas tetap tersimpan dan bisa dilihat lewat "Tampilkan yang dihapus".
              </span>
              <input
                value={tarik[l.id]}
                maxLength={500}
                placeholder="Alasan hapus (opsional)"
                aria-label={`Alasan hapus ${lv.filename}`}
                onChange={(e) => setTarik((s) => ({ ...s, [l.id]: e.target.value }))}
              />
            </>
          )}
        </div>
        <span className="sdl-r5h38__aksi">
          {!g && !tr && (
            <PilihBerkas
              label="Ganti…"
              sr={`Ganti berkas ${lv.filename}`}
              accept={acceptTipe(caps.tipePerJenis[l.jenis] ?? [])}
              disabled={penuh}
              title={penuh ? `Batas ${caps.maksVersi} versi tercapai` : undefined}
              onPick={(f) => setGanti((s) => ({ ...s, [l.id]: { file: f[0], catatan: '' } }))}
            />
          )}
          {!g && !tr && (
            <button
              type="button"
              className="btn sdl-progar__danger"
              aria-label={`Hapus ${lv.filename}`}
              onClick={() => setTarik((s) => ({ ...s, [l.id]: '' }))}
            >
              Hapus
            </button>
          )}
          {g && (
            <button type="button" className="btn" onClick={() => setGanti((s) => tanpaKey(s, l.id))}>
              Batal ganti
            </button>
          )}
          {tr && (
            <button type="button" className="btn" onClick={() => setTarik((s) => tanpaKey(s, l.id))}>
              Batal hapus
            </button>
          )}
        </span>
      </li>
    )
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const nama = v.nama.trim()
    const catatan = v.catatan.replace(/\s+$/, '')
    if (!t && !v.jenis) return setError('Pilih jenis tahapan.')
    if (panjang(nama) < 3 || panjang(nama) > 200) return setError('Nama kegiatan wajib diisi, 3–200 karakter.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.tanggal)) return setError('Tanggal wajib diisi.')
    if (panjang(catatan) > 4000) return setError('Catatan paling banyak 4000 karakter.')
    const salahBaru = cekBerkasBaru(baru, rapat, caps)
    if (salahBaru) return setError(salahBaru)
    for (const l of ada) {
      const g = ganti[l.id]
      if (g) {
        const tipe = caps.tipePerJenis[l.jenis] ?? []
        if (!extCocok(g.file.name, tipe))
          return setError(`"${g.file.name}": format pengganti ${l.versiTerbaru.filename} harus ${labelTipe(tipe)}.`)
        if (g.file.size > caps.maksUkuran) return setError(`"${g.file.name}" lebih dari ${mb} MB.`)
        if (panjang(g.catatan.trim()) > 500) return setError('Catatan revisi paling banyak 500 karakter.')
      }
      if (Object.hasOwn(tarik, l.id) && panjang(tarik[l.id].trim()) > 500)
        return setError('Alasan hapus paling banyak 500 karakter.')
    }
    const adaBerkas = baru.length + nTarik + Object.keys(ganti).length > 0
    setBusy(true)
    setError('')
    let tahapId = t?.id ?? ''
    try {
      if (t) {
        const ubah: Record<string, unknown> = {}
        if (nama !== t.nama) ubah.nama = nama
        if (v.tanggal !== t.tanggal) ubah.tanggal = v.tanggal
        if (catatan !== (t.catatan ?? '')) ubah.catatan = catatan
        if (Object.keys(ubah).length === 0 && !adaBerkas) {
          onClose()
          return
        }
        if (Object.keys(ubah).length > 0)
          await m.api(`${m.path}/${enc(p.id)}/tahapan/${enc(t.id)}`, 'PATCH', { ...ubah, version: t.version })
      } else {
        const r = await m.api<{ item: { id: string } }>(`${m.path}/${enc(p.id)}/tahapan`, 'POST', {
          jenis: v.jenis,
          nama,
          tanggal: v.tanggal,
          ...(catatan ? { catatan } : {}),
        })
        tahapId = r.item.id
      }
    } catch (err) {
      setBusy(false)
      if (['version_conflict', 'perkasatfung_sah', 'sudah_ditarik', 'not_found'].includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
      return
    }
    const base = `${m.path}/${enc(p.id)}/tahapan/${enc(tahapId)}/lampiran`
    const gagal: string[] = []
    const coba = async (label: string, f: () => Promise<unknown>) => {
      try {
        await f()
      } catch (err) {
        gagal.push(`${label}: ${(err as Error).message.replace(/\.$/, '')}`)
      }
    }
    for (const l of ada)
      if (Object.hasOwn(tarik, l.id)) {
        const a = tarik[l.id].trim()
        await coba(`Hapus ${l.versiTerbaru.filename}`, () =>
          m.api(`${base}/${enc(l.id)}/tarik`, 'POST', a ? { alasan: a } : {}),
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
    await unggahBerkasBaru(m, base, baru, rapat, gagal)
    setBusy(false)
    if (gagal.length)
      showToast(
        `Tahapan tersimpan, tetapi ${gagal.length} perubahan berkas gagal — ${gagal.join('; ')}. Ulangi lewat Edit.`,
        'error',
      )
    else
      showToast(t ? 'Tahapan diperbarui.' : adaBerkas ? 'Tahapan dan lampirannya ditambahkan.' : 'Tahapan ditambahkan.')
    onSaved()
  }

  return (
    <Shade onClose={onClose} label={t ? 'Edit tahapan' : 'Tambah tahapan'} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">TAHAPAN</span>
          <h2>{t ? 'Edit tahapan' : 'Tambah tahapan'}</h2>
          <p className="sdl-r5h38__clamp">{p.tentang}</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          {t ? (
            <Field
              label="Jenis tahapan"
              wide
              hint="Jenis tidak dapat diubah. Bila keliru, hapus tahapan ini lalu tambah yang baru."
            >
              <input value={t.jenisLabel} readOnly aria-readonly="true" className="sdl-r5h38__terkunci" tabIndex={-1} />
            </Field>
          ) : (
            <fieldset className="sdl-r5h38__pilihjenis sdl-sumda__wide">
              <legend>
                Jenis tahapan<b aria-hidden="true"> *</b>
              </legend>
              {caps.opsi.jenisTahapan.map((j) => (
                <label key={j.kode} className={v.jenis === j.kode ? 'is-on' : ''}>
                  <input
                    type="radio"
                    name="jenis"
                    value={j.kode}
                    checked={v.jenis === j.kode}
                    onChange={(e) => {
                      set('jenis')(e)
                      setBaru([])
                    }}
                  />
                  <span>
                    <strong>{j.label}</strong>
                    <small>
                      {j.kode === 'rapat'
                        ? 'Rapat atau pertemuan pembahasan.'
                        : j.kode === 'naskah'
                          ? 'Proses penyusunan dokumen/naskah.'
                          : ''}
                    </small>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <Field label="Nama kegiatan" wajib wide>
            <input value={v.nama} maxLength={200} autoFocus={Boolean(t)} onChange={set('nama')} />
          </Field>
          <Field label="Tanggal" wajib>
            <input type="date" min="2000-01-01" max="2100-12-31" value={v.tanggal} onChange={set('tanggal')} />
          </Field>
          <Field label="Catatan" wide hint={`${panjang(v.catatan)}/4000`}>
            <textarea rows={3} maxLength={4000} value={v.catatan} onChange={set('catatan')} />
          </Field>
          <fieldset className="sdl-r5h38__lampform">
            <legend>Lampiran</legend>
            {!t && !v.jenis ? (
              <p className="sdl-sumda__muted">Pilih jenis tahapan lebih dulu; kolom lampiran menyesuaikan jenisnya.</p>
            ) : (
              grup.map((g) => {
                const lama = ada.filter((l) => diGrup(g.kode, l.jenis))
                const bar = baru.filter((b) => diGrup(g.kode, b.jenis))
                const tipe = tipeBerkasBaru(caps, rapat, g.kode)
                const bisaTambah = !(rapat && g.kode === 'umum')
                return (
                  <div key={g.kode} className="sdl-r5h38__grup" role="group" aria-label={`Lampiran ${g.label}`}>
                    <div className="sdl-r5h38__gruplabel">
                      <strong>{g.label}</strong>
                      {bisaTambah && <small>{labelTipe(tipe)}</small>}
                    </div>
                    <div className="sdl-r5h38__grupisi">
                      {lama.length + bar.length > 0 && (
                        <ul className="sdl-r5h38__berkasform">
                          {lama.map(barisLama)}
                          {bar.map((b) => (
                            <BarisBerkasBaru key={b.kunci} b={b} setBaru={setBaru} />
                          ))}
                        </ul>
                      )}
                      {bisaTambah && sisa > 0 && (
                        <PilihBerkas
                          label={lama.length + bar.length > 0 ? '+ Tambah' : 'Pilih berkas…'}
                          sr={`Pilih berkas ${g.label}`}
                          multiple
                          accept={acceptTipe(tipe)}
                          onPick={(f) => tambah(f, g.kode)}
                        />
                      )}
                    </div>
                  </div>
                )
              })
            )}
            <small className="sdl-sumda__muted">
              {sisa > 0
                ? `Semua kolom opsional. Maks. ${mb} MB per berkas; boleh pilih beberapa berkas sekaligus.`
                : `Batas ${caps.maksLampiran} lampiran aktif (total ${caps.maksLampiranTotal}) tercapai. Ganti berkas yang ada, atau hapus yang tidak dipakai.`}
            </small>
          </fieldset>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <Kaki busy={busy} onClose={onClose} label={t ? 'Simpan perubahan' : 'Tambah tahapan'} />
      </form>
    </Shade>
  )
}
