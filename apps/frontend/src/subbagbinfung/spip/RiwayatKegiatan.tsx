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
import type { Kegiatan, BerkasK, Detail } from './tipe'
import { api, enc, urlBerkas } from './api'
import { LABEL_FIELD } from './format'

export function RiwayatKegiatan({
  g,
  onClose,
  onPreview,
}: {
  g: Kegiatan
  onClose: () => void
  onPreview: (x: Pratinjau) => void
}) {
  const [berkas, setBerkas] = useState<BerkasK[] | null>(null)
  const [versi, setVersi] = useState<Record<string, Versi[]> | null>(null)
  const [peristiwa, setPeristiwa] = useState<Peristiwa[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let batal = false
    void (async () => {
      try {
        const det = await api<Detail>(`/kegiatan/${enc(g.id)}?ditarik=1`)
        if (batal) return
        setBerkas(det.berkas)
        const v: Record<string, Versi[]> = {}
        await Promise.all(
          det.berkas.map(async (f) => {
            v[f.id] = (await api<{ items: Versi[] }>(`/kegiatan/${enc(g.id)}/berkas/${enc(f.id)}/versi`)).items
          }),
        )
        if (!batal) setVersi(v)
        const semua: Peristiwa[] = []
        for (let page = 1; page <= 20; page++) {
          const r = await api<Halaman<Peristiwa>>(`/kegiatan/${enc(g.id)}/riwayat?page=${page}&size=100`)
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
  }, [g.id])
  return (
    <Shade onClose={onClose} label="Riwayat kegiatan">
      <div className="sdl-sumda__form sdl-r5h38__versi">
        <header>
          <span className="sdl-progar__eyebrow">Riwayat</span>
          <h2 className="sdl-r5h38__clamp">{g.nama}</h2>
          <p>Setiap versi berkas tersimpan utuh dan bisa diunduh.</p>
        </header>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <section className="sdl-r5h38__revbagian" aria-labelledby="spip-rv-berkas-h">
          <h3 id="spip-rv-berkas-h">Berkas dan versinya</h3>
          {(berkas === null || versi === null) && !error ? (
            <p className="sdl-sumda__muted">Memuat…</p>
          ) : berkas && berkas.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada berkas.</p>
          ) : (
            berkas && (
              <ul className="sdl-r5h38__revberkas">
                {berkas.map((f) => (
                  <li key={f.id}>
                    <div className="sdl-r5h38__revkepala">
                      <strong className="sdl-r5h38__nama">{f.versiTerbaru.filename}</strong>
                      <span className="sdl-sumda__muted">{f.jumlahVersi} versi</span>
                      {f.ditarik && <span className="sdl-r5h38__ditarik">Dihapus</span>}
                    </div>
                    <ol className="sdl-r5h38__daftarversi">
                      {(versi?.[f.id] ?? []).map((x) => (
                        <BarisVersi key={x.versi} v={x} url={urlBerkas(g.id, f.id, x.versi)} onPreview={onPreview} />
                      ))}
                    </ol>
                  </li>
                ))}
              </ul>
            )
          )}
        </section>
        <section className="sdl-r5h38__revbagian" aria-labelledby="spip-rv-ubah-h">
          <h3 id="spip-rv-ubah-h">Catatan perubahan</h3>
          {peristiwa === null && !error ? (
            <p className="sdl-sumda__muted">Memuat…</p>
          ) : (
            peristiwa &&
            (peristiwa.length === 0 ? (
              <p className="sdl-sumda__muted">Belum ada perubahan.</p>
            ) : (
              <DaftarPeristiwa items={peristiwa} labelField={LABEL_FIELD} />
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
