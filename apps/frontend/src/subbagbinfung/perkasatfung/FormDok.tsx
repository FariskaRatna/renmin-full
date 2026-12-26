import { useState, useCallback, type FormEvent } from 'react'
import { type ButirEdit, dariServer, type HasilCari, keBody, KotakRujukan } from '../BinfungRujukan'
import { panjang, Field, Kaki } from '../BinfungBersama'
import { showToast } from '../../umum/UIFeedback'
import { Shade } from '../../subbagsumda/SumdaBersama'
import type { Caps, Dok } from './tipe'
import { useMenu, BASE } from './menu'
import { enc, kode } from './format'

export function FormDok({
  caps,
  item,
  onClose,
  onSaved,
  onGagal,
}: {
  caps: Caps
  item: Dok | null
  onClose: () => void
  onSaved: (d: Dok) => void
  onGagal?: (e: unknown) => void
}) {
  const m = useMenu()
  const awal = { tentang: item?.tentang ?? '', nomor: item?.nomor ?? '', tahun: item?.tahun ? String(item.tahun) : '' }
  const [v, setV] = useState(awal)
  const [rujukan, setRujukan] = useState<ButirEdit[]>(() => dariServer(item?.rujukan))
  const [basis, setBasis] = useState(item)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const hierarki = caps.opsi.hierarki[0]?.label ?? m.hierarki
  const cari = useCallback(
    async (q: string, signal: AbortSignal) => {
      const r = await fetch(`${BASE}${m.path}/rujukan/cari?q=${enc(q)}`, {
        credentials: 'same-origin',
        cache: 'no-store',
        signal,
      })
      if (!r.ok) throw new Error(`cari_${r.status}`)
      return ((await r.json()) as { items: HasilCari[] }).items
    },
    [m.path],
  )
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const tentang = v.tentang.trim()
    const nomor = v.nomor.trim()
    const tahunT = v.tahun.trim()
    if (panjang(tentang) < 3 || panjang(tentang) > 300) return setError('Tentang wajib diisi, 3–300 karakter.')
    if (panjang(nomor) > 100) return setError('Nomor paling banyak 100 karakter.')
    if (tahunT && (!/^\d{4}$/.test(tahunT) || Number(tahunT) < 2000 || Number(tahunT) > 2100))
      return setError('Tahun harus 4 digit antara 2000 dan 2100.')
    const tahun = tahunT ? Number(tahunT) : null
    const body = keBody(rujukan)
    setBusy(true)
    setError('')
    try {
      if (basis) {
        let d = basis
        const ubah: Record<string, unknown> = {}
        if (tentang !== d.tentang) ubah.tentang = tentang
        if (nomor !== d.nomor) ubah.nomor = nomor
        if (tahun !== d.tahun) ubah.tahun = tahun
        const rujukanBerubah = JSON.stringify(body) !== JSON.stringify(keBody(dariServer(d.rujukan)))
        if (Object.keys(ubah).length === 0 && !rujukanBerubah) {
          onClose()
          return
        }
        if (Object.keys(ubah).length > 0) {
          d = (await m.api<{ item: Dok }>(`${m.path}/${enc(d.id)}`, 'PATCH', { ...ubah, version: d.version })).item
          setBasis(d)
        }
        if (rujukanBerubah) {
          try {
            d = (
              await m.api<{ item: Dok }>(`${m.path}/${enc(d.id)}/rujukan`, 'PUT', { rujukan: body, version: d.version })
            ).item
          } catch (err) {
            if (
              Object.keys(ubah).length > 0 &&
              !['version_conflict', 'perkasatfung_sah', 'not_found'].includes(kode(err))
            ) {
              setError(
                `Identitas sudah tersimpan, tetapi rujukan belum: ${(err as Error).message} Perbaiki lalu tekan Simpan lagi.`,
              )
              return
            }
            throw err
          }
        }
        showToast(`Identitas ${m.label} disimpan.`)
        onSaved(d)
      } else {
        const isi: Record<string, unknown> = { tentang }
        if (nomor) isi.nomor = nomor
        if (tahun !== null) isi.tahun = tahun
        if (body.length > 0) isi.rujukan = body
        const r = await m.api<{ item: Dok }>(m.path, 'POST', isi)
        showToast(`${m.label} dibuat (Konsep).`)
        onSaved(r.item)
      }
    } catch (err) {
      if (onGagal && ['version_conflict', 'perkasatfung_sah', 'not_found'].includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={item ? `Ubah identitas ${m.label}` : `Buat ${m.label}`} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{m.label.toUpperCase()}</span>
          <h2>{item ? 'Ubah identitas' : `Buat ${m.label}`}</h2>
          <p>
            {item
              ? 'Perubahan tercatat di Riwayat dengan nilai lama dan baru.'
              : 'Dokumen dibuat berstatus Konsep. Sesudah disimpan, tambahkan tahapan beserta lampirannya.'}
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Hierarki" hint={m.hintHierarki}>
            <input value={hierarki} readOnly aria-readonly="true" className="sdl-r5h38__terkunci" tabIndex={-1} />
          </Field>
          <Field label="Tahun" hint="4 digit, opsional.">
            <input
              inputMode="numeric"
              value={v.tahun}
              maxLength={4}
              placeholder="mis. 2027"
              onChange={(e) => setV((s) => ({ ...s, tahun: e.target.value.replace(/\D/g, '') }))}
            />
          </Field>
          <Field label="Nomor" wide hint="Diisi menjelang sah, dari Stum. Teks bebas, opsional.">
            <input value={v.nomor} maxLength={100} onChange={set('nomor')} />
          </Field>
          <Field label="Tentang" wajib wide hint={`${panjang(v.tentang.trim())}/300`}>
            <textarea rows={2} maxLength={300} value={v.tentang} autoFocus onChange={set('tentang')} />
          </Field>
          <div className="sdl-sumda__wide sdl-r5h44__field" role="group" aria-labelledby="ps-rujukan-l">
            <span id="ps-rujukan-l">Rujukan</span>
            <KotakRujukan
              value={rujukan}
              onChange={setRujukan}
              cari={cari}
              maks={caps.maksRujukan ?? 30}
              maksTeks={caps.maksTeksRujukan ?? 500}
            />
          </div>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <Kaki busy={busy} onClose={onClose} label={item ? 'Simpan perubahan' : `Buat ${m.label}`} />
      </form>
    </Shade>
  )
}
