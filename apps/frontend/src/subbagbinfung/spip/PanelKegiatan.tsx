import { useState, useCallback, useEffect } from 'react'
import { type Halaman, type Pratinjau, waktu, TarikDialog, bisaPratinjau, TIPE, ukuran } from '../BinfungBersama'
import { TidakTersedia } from '../../subbagsumda/SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import { LampiranPreview } from '../../umum/LampiranPreview'
import type { Kegiatan, Caps, Ringkasan, Pilihan, Detail } from './tipe'
import { api, MUAT_ULANG, enc, urlBerkas } from './api'
import { kode, labelButir } from './format'
import { FormKegiatan } from './FormKegiatan'
import { RiwayatKegiatan } from './RiwayatKegiatan'

type DialogKeg = { k: 'form'; id: string | null } | { k: 'riwayat'; g: Kegiatan } | { k: 'hapus'; g: Kegiatan }

export function PanelKegiatan({
  caps,
  ring,
  pilih,
  onTutup,
  onBerubah,
  onLost,
}: {
  caps: Caps
  ring: Ringkasan
  pilih: Pilihan
  onTutup: () => void
  onBerubah: () => void
  onLost: () => void
}) {
  const [ditarik, setDitarik] = useState(false)
  const [data, setData] = useState<Halaman<Kegiatan> | null>(null)
  const [error, setError] = useState('')
  const [buka, setBuka] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogKeg | null>(null)
  const [preview, setPreview] = useState<Pratinjau | null>(null)
  const load = useCallback(async () => {
    const p = new URLSearchParams({
      tahun: String(ring.tahun),
      organisasi: ring.organisasi.id,
      butir: pilih.butir.id,
      size: '100',
    })
    if (ditarik) p.set('ditarik', '1')
    try {
      setData(await api(`/kegiatan?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [ring.tahun, ring.organisasi.id, pilih.butir.id, ditarik, onLost])
  useEffect(() => {
    void load()
  }, [load])
  const selesai = () => {
    setDialog(null)
    void load()
    onBerubah()
  }
  const gagal = (e: unknown) => {
    showToast((e as Error).message, 'error')
    if (MUAT_ULANG.includes(kode(e))) selesai()
  }
  const bisaTambah = caps.canManage && ring.organisasi.aktif && pilih.butir.aktif && pilih.uraian.aktif
  return (
    <section className="panel sdl-spip__panel" aria-labelledby="spip-panel-h">
      <header className="sdl-spip__panelkepala">
        <button type="button" className="sdl-r5h36__kembali sdl-spip__kembali" onClick={onTutup}>
          ← Kembali ke daftar uraian
        </button>
        <span className="sdl-progar__eyebrow">
          {ring.organisasi.nama} · <span className="sdl-sumda__mono">{ring.tahun}</span>
        </span>
        <h2 id="spip-panel-h">
          <span className="sdl-spip__kode">{labelButir(pilih.uraian.kode, pilih.butir.nomor)}</span>
        </h2>
        <p className="sdl-r5h38__clamp">{pilih.butir.teks}</p>
        <div className="sdl-r5h38__alat">
          <label className="sdl-r5h38__sakelar">
            <input type="checkbox" checked={ditarik} onChange={(e) => setDitarik(e.target.checked)} /> Tampilkan yang
            dihapus
          </label>
          <span className="sdl-sumda__grow" />
          {bisaTambah && (
            <button type="button" className="btn primary" onClick={() => setDialog({ k: 'form', id: null })}>
              Unggah data dukung
            </button>
          )}
          <button type="button" className="btn sdl-spip__tutup" aria-label="Tutup panel kegiatan" onClick={onTutup}>
            Tutup
          </button>
        </div>
        {caps.canManage && !bisaTambah && (
          <p className="sdl-sumda__muted">
            Organisasi, uraian, atau butir ini nonaktif; kegiatan baru tidak bisa dicatat di sini.
          </p>
        )}
      </header>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="table-scroll">
        <table className="data-table sdl-sumda__table sdl-spip__kegiatan">
          <thead>
            <tr>
              <th>Nama kegiatan</th>
              <th>Klasifikasi</th>
              <th className="is-num">Berkas</th>
              <th className="is-num">Diubah</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {data === null ? (
              <tr>
                <td colSpan={5} className="sdl-sumda__muted">
                  Memuat…
                </td>
              </tr>
            ) : data.items.length === 0 ? (
              <tr>
                <td colSpan={5} className="sdl-sumda__empty">
                  <strong>Belum ada kegiatan.</strong> {bisaTambah ? 'Mulai dengan "Unggah data dukung".' : ''}
                </td>
              </tr>
            ) : (
              data.items.flatMap((g) => {
                const kelola = caps.canManage && !g.ditarik
                const terbuka = buka === g.id
                const baris = (
                  <tr key={g.id} className={g.ditarik ? 'is-ditarik' : undefined}>
                    <td>
                      <div className="sdl-r5h38__sel">
                        <button
                          type="button"
                          className="sdl-sumda__rowlink"
                          aria-expanded={terbuka}
                          onClick={() => setBuka(terbuka ? null : g.id)}
                        >
                          {g.nama}
                        </button>
                        {g.ditarik && <span className="sdl-r5h38__ditarik">Dihapus</span>}
                        {g.ditarik && (
                          <p className="sdl-r5h38__alasan">
                            Dihapus {waktu(g.ditarikAt)}
                            {g.ditarikByName && ` oleh ${g.ditarikByName}`}
                            {g.ditarikAlasan ? ` — ${g.ditarikAlasan}` : ''}
                          </p>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="sdl-spip__klas">{g.klasifikasiLabel}</span>
                    </td>
                    <td className="is-num sdl-sumda__mono">{g.jumlahBerkas}</td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">{waktu(g.updatedAt)}</span>
                      {g.updatedByName && <small className="sdl-sumda__sub">{g.updatedByName}</small>}
                    </td>
                    <td className="sdl-r5h38__aksisel">
                      <span className="sdl-r5h38__aksi">
                        {kelola && (
                          <button
                            type="button"
                            className="btn"
                            aria-label={`Edit ${g.nama}`}
                            onClick={() => setDialog({ k: 'form', id: g.id })}
                          >
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Riwayat ${g.nama}`}
                          onClick={() => setDialog({ k: 'riwayat', g })}
                        >
                          Riwayat
                        </button>
                        {kelola && (
                          <button
                            type="button"
                            className="btn sdl-progar__danger"
                            aria-label={`Hapus ${g.nama}`}
                            onClick={() => setDialog({ k: 'hapus', g })}
                          >
                            Hapus
                          </button>
                        )}
                      </span>
                    </td>
                  </tr>
                )
                return terbuka
                  ? [
                      baris,
                      <tr key={`${g.id}-berkas`} className="sdl-spip__bukaan">
                        <td colSpan={5}>
                          <BerkasKegiatan g={g} onPreview={setPreview} />
                        </td>
                      </tr>,
                    ]
                  : [baris]
              })
            )}
          </tbody>
        </table>
      </div>
      {dialog?.k === 'form' && (
        <FormKegiatan
          caps={caps}
          ring={ring}
          pilih={pilih}
          id={dialog.id}
          onClose={() => setDialog(null)}
          onGagal={gagal}
          onSaved={(id) => {
            setBuka(id)
            selesai()
          }}
        />
      )}
      {dialog?.k === 'riwayat' && (
        <RiwayatKegiatan g={dialog.g} onClose={() => setDialog(null)} onPreview={setPreview} />
      )}
      {dialog?.k === 'hapus' && (
        <TarikDialog
          judul="Hapus kegiatan"
          nama={dialog.g.nama}
          kodeMuatUlang={MUAT_ULANG}
          penjelasan={
            'Kegiatan hilang dari daftar dan tidak dihitung lagi, tetapi tidak dimusnahkan: seluruh berkasnya tetap tersimpan, bisa dilihat lewat "Tampilkan yang dihapus", dan tercatat di Riwayat.'
          }
          onClose={() => setDialog(null)}
          onGagal={gagal}
          kirim={(alasan) =>
            api(`/kegiatan/${enc(dialog.g.id)}/tarik`, 'POST', {
              ...(alasan ? { alasan } : {}),
              version: dialog.g.version,
            })
          }
          onSaved={() => {
            showToast('Kegiatan dihapus.')
            selesai()
          }}
        />
      )}
      {preview && (
        <LampiranPreview
          stored={{ url: preview.url, name: preview.name, mime: 'application/pdf' }}
          maxBytes={caps.maksUkuran}
          title={preview.title}
          note="Data dukung SPIP."
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}

function BerkasKegiatan({ g, onPreview }: { g: Kegiatan; onPreview: (x: Pratinjau) => void }) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<Detail>(`/kegiatan/${enc(g.id)}${g.ditarik ? '?ditarik=1' : ''}`)
      .then(setD)
      .catch((e) => setError((e as Error).message))
  }, [g.id, g.ditarik, g.version])
  if (!d) return <p className={error ? 'sdl-progar__error' : 'sdl-sumda__muted'}>{error || 'Memuat…'}</p>
  if (d.berkas.length === 0) return <p className="sdl-sumda__muted">Belum ada berkas.</p>
  return (
    <ul className="sdl-r5h38__berkaslist sdl-spip__berkas">
      {d.berkas.map((f) => {
        const v = f.versiTerbaru
        const url = urlBerkas(g.id, f.id, v.versi)
        return (
          <li key={f.id} className={f.ditarik ? 'is-ditarik' : ''}>
            {bisaPratinjau(v) ? (
              <button
                type="button"
                className="sdl-sumda__link"
                onClick={() => onPreview({ url, name: v.filename, title: `${v.filename} (v${v.versi})` })}
              >
                {v.filename}
              </button>
            ) : (
              <a className="sdl-sumda__link" href={url} download>
                {v.filename}
              </a>
            )}
            <span className="sdl-sumda__muted">
              {' '}
              · v{v.versi}
              {f.jumlahVersi > 1 ? ` dari ${f.jumlahVersi}` : ''} · {TIPE[v.tipe ?? 'pdf']?.label ?? v.tipe} ·{' '}
              {ukuran(v.size)} · {waktu(v.uploadedAt)}
            </span>
            {v.catatan && <span className="sdl-sumda__muted"> · {v.catatan}</span>}
          </li>
        )
      })}
    </ul>
  )
}
