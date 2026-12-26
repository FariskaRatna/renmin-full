import { useState, useEffect } from 'react'
import {
  type Pratinjau,
  type Versi,
  type Peristiwa,
  type Halaman,
  BarisVersi,
  DaftarPeristiwa,
} from '../BinfungBersama'
import { Shade } from '../../subbagsumda/SumdaBersama'
import type { Dok, Lampiran, Detail } from './tipe'
import { useMenu } from './menu'
import { enc, urlBerkas, LABEL_FIELD } from './format'

export function RiwayatRevisi({
  d,
  onClose,
  onPreview,
}: {
  d: Dok
  onClose: () => void
  onPreview: (x: Pratinjau) => void
}) {
  const m = useMenu()
  const [lamp, setLamp] = useState<Lampiran[] | null>(null)
  const [versi, setVersi] = useState<Record<string, Versi[]> | null>(null)
  const [peristiwa, setPeristiwa] = useState<Peristiwa[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let batal = false
    void (async () => {
      try {
        const det = await m.api<Detail>(`/${m.path}/${enc(d.id)}?dihapus=1`)
        if (batal) return
        setLamp(det.lampiran)
        const v: Record<string, Versi[]> = {}
        await Promise.all(
          det.lampiran.map(async (l) => {
            v[l.id] = (await m.api<{ items: Versi[] }>(`/${m.path}/${enc(d.id)}/lampiran/${enc(l.id)}/versi`)).items
          }),
        )
        if (!batal) setVersi(v)
        const semua: Peristiwa[] = []
        for (let page = 1; page <= 20; page++) {
          const r = await m.api<Halaman<Peristiwa>>(`/${m.path}/${enc(d.id)}/riwayat?page=${page}&size=100`)
          semua.push(...r.items)
          if (page * 100 >= r.total) break
        }
        if (!batal) setPeristiwa(semua)
      } catch (e) {
        if (!batal) setError((e as Error).message)
      }
    })()
    return () => {
      batal = true
    }
  }, [d.id, m])
  return (
    <Shade onClose={onClose} label={`Riwayat revisi ${m.nama}`}>
      <div className="sdl-sumda__form sdl-r5h38__versi">
        <header>
          <span className="sdl-progar__eyebrow">Riwayat revisi</span>
          <h2 className="sdl-r5h38__clamp">{d.judul}</h2>
          <p>Setiap versi berkas tersimpan utuh dan bisa diunduh.</p>
        </header>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <section className="sdl-r5h38__revbagian" aria-labelledby={`${m.path}-rv-berkas-h`}>
          <h3 id={`${m.path}-rv-berkas-h`}>Berkas dan versinya</h3>
          {(lamp === null || versi === null) && !error ? (
            <p className="sdl-sumda__muted">Memuat…</p>
          ) : lamp && lamp.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada berkas.</p>
          ) : (
            lamp && (
              <ul className="sdl-r5h38__revberkas">
                {lamp.map((l) => (
                  <li key={l.id}>
                    <div className="sdl-r5h38__revkepala">
                      <strong className="sdl-r5h38__nama">{l.versiTerbaru.filename}</strong>
                      <span className="sdl-sumda__muted">{l.jumlahVersi} versi</span>
                      {l.dihapus && <span className="sdl-r5h38__ditarik">Dihapus</span>}
                    </div>
                    <ol className="sdl-r5h38__daftarversi">
                      {(versi?.[l.id] ?? []).map((v) => (
                        <BarisVersi key={v.versi} v={v} url={urlBerkas(m, d.id, l.id, v.versi)} onPreview={onPreview} />
                      ))}
                    </ol>
                  </li>
                ))}
              </ul>
            )
          )}
        </section>
        <section className="sdl-r5h38__revbagian" aria-labelledby={`${m.path}-rv-ubah-h`}>
          <h3 id={`${m.path}-rv-ubah-h`}>Catatan perubahan</h3>
          {peristiwa === null && !error ? (
            <p className="sdl-sumda__muted">Memuat…</p>
          ) : (
            peristiwa &&
            (peristiwa.length === 0 ? (
              <p className="sdl-sumda__muted">Belum ada perubahan.</p>
            ) : (
              <DaftarPeristiwa items={peristiwa} labelField={LABEL_FIELD} lipat={['materiPokok']} />
            ))
          )}
        </section>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </div>
    </Shade>
  )
}
