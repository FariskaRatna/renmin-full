import { useState, useEffect } from 'react'
import {
  type Halaman,
  type Peristiwa,
  usePagerServer,
  DaftarPeristiwa,
  UKURAN,
  type Pratinjau,
  type Versi,
  BarisVersi,
} from '../BinfungBersama'
import { TidakTersedia, Shade, tgl } from '../../subbagsumda/SumdaBersama'
import { Pager } from '../../umum/Pagination'
import { useMenu } from './menu'
import { enc, LABEL_FIELD, urlBerkas, urutLampiran } from './format'
import type { Dok, Tahap, Lampiran, Caps } from './tipe'

export function RiwayatDokumen({ id, onLost }: { id: string; onLost: () => void }) {
  const m = useMenu()
  const [data, setData] = useState<Halaman<Peristiwa> | null>(null)
  const [error, setError] = useState('')
  const { page, size, pager } = usePagerServer(data?.total ?? 0, 25)
  useEffect(() => {
    m.api<Halaman<Peristiwa>>(`${m.path}/${enc(id)}/riwayat?page=${page}&size=${size}`)
      .then((r) => {
        setData(r)
        setError('')
      })
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [id, page, size, onLost])
  return (
    <section className="panel sdl-sumda__block" aria-labelledby="ps-rw-h">
      <header>
        <h2 id="ps-rw-h">Riwayat dokumen</h2>
        <span className="sdl-sumda__muted">Terbaru di atas</span>
      </header>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      {data === null ? (
        <p className="sdl-sumda__muted">Memuat…</p>
      ) : data.items.length === 0 ? (
        <p className="sdl-sumda__muted">Belum ada peristiwa.</p>
      ) : (
        <DaftarPeristiwa items={data.items} labelField={LABEL_FIELD} lipat={['rujukan']} />
      )}
      {data && <Pager pager={pager} label="peristiwa" sizes={UKURAN} />}
    </section>
  )
}

export function RiwayatVersi({
  p,
  t,
  l,
  onClose,
  onPreview,
}: {
  p: Dok
  t: Tahap
  l: Lampiran
  onClose: () => void
  onPreview: (x: Pratinjau) => void
}) {
  const m = useMenu()
  const [items, setItems] = useState<Versi[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    m.api<{ items: Versi[] }>(`${m.path}/${enc(p.id)}/tahapan/${enc(t.id)}/lampiran/${enc(l.id)}/versi`)
      .then((r) => setItems(r.items))
      .catch((e) => setError((e as Error).message))
  }, [p.id, t.id, l.id])
  return (
    <Shade onClose={onClose} label="Riwayat versi lampiran">
      <div className="sdl-sumda__form sdl-r5h38__versi">
        <header>
          <span className="sdl-progar__eyebrow">RIWAYAT VERSI</span>
          <h2 className="sdl-r5h38__clamp">{l.versiTerbaru.filename}</h2>
          <p>
            {t.jenisLabel}: {t.nama}. Setiap versi tersimpan utuh; versi terbaru tampil di tabel tahapan.
          </p>
        </header>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        {items === null && !error ? (
          <p className="sdl-sumda__muted">Memuat…</p>
        ) : (
          items && (
            <ol className="sdl-r5h38__daftarversi">
              {items.map((v) => (
                <BarisVersi
                  key={v.versi}
                  v={v}
                  url={urlBerkas(m.path, p.id, t.id, l.id, v.versi)}
                  onPreview={onPreview}
                />
              ))}
            </ol>
          )
        )}
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </div>
    </Shade>
  )
}

export function RiwayatRevisi({
  caps,
  p,
  t,
  onClose,
  onPreview,
}: {
  caps: Caps
  p: Dok
  t: Tahap
  onClose: () => void
  onPreview: (x: Pratinjau) => void
}) {
  const m = useMenu()
  const [versi, setVersi] = useState<Record<string, Versi[]> | null>(null)
  const [peristiwa, setPeristiwa] = useState<Peristiwa[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let batal = false
    void (async () => {
      try {
        const v: Record<string, Versi[]> = {}
        await Promise.all(
          t.lampiran.map(async (l) => {
            v[l.id] = (
              await m.api<{ items: Versi[] }>(`${m.path}/${enc(p.id)}/tahapan/${enc(t.id)}/lampiran/${enc(l.id)}/versi`)
            ).items
          }),
        )
        if (!batal) setVersi(v)
        const semua: Peristiwa[] = []
        for (let page = 1; page <= 20; page++) {
          const r = await m.api<Halaman<Peristiwa>>(`${m.path}/${enc(p.id)}/riwayat?page=${page}&size=100`)
          semua.push(...r.items.filter((h) => h.tahapId === t.id))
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
  }, [p.id, t])
  const lamp = urutLampiran(t, caps)
  return (
    <Shade onClose={onClose} label="Riwayat revisi tahapan">
      <div className="sdl-sumda__form sdl-r5h38__versi">
        <header>
          <span className="sdl-progar__eyebrow">RIWAYAT REVISI</span>
          <h2 className="sdl-r5h38__clamp">{t.nama}</h2>
          <p>
            {t.jenisLabel} · {tgl(t.tanggal)}. Setiap versi berkas tersimpan utuh dan bisa diunduh.
          </p>
        </header>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <section className="sdl-r5h38__revbagian" aria-labelledby="rv-berkas-h">
          <h3 id="rv-berkas-h">Berkas dan versinya</h3>
          {versi === null && !error ? (
            <p className="sdl-sumda__muted">Memuat…</p>
          ) : lamp.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada lampiran.</p>
          ) : (
            <ul className="sdl-r5h38__revberkas">
              {lamp.map((l) => (
                <li key={l.id}>
                  <div className="sdl-r5h38__revkepala">
                    {l.jenisLabel && <span className="sdl-r5h38__jenislamp">{l.jenisLabel}</span>}
                    <strong className="sdl-r5h38__nama">{l.versiTerbaru.filename}</strong>
                    <span className="sdl-sumda__muted">{l.jumlahVersi} versi</span>
                    {l.ditarik && <span className="sdl-r5h38__ditarik">Dihapus</span>}
                  </div>
                  <ol className="sdl-r5h38__daftarversi">
                    {(versi?.[l.id] ?? []).map((v) => (
                      <BarisVersi
                        key={v.versi}
                        v={v}
                        url={urlBerkas(m.path, p.id, t.id, l.id, v.versi)}
                        onPreview={onPreview}
                      />
                    ))}
                  </ol>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="sdl-r5h38__revbagian" aria-labelledby="rv-ubah-h">
          <h3 id="rv-ubah-h">Catatan perubahan</h3>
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
