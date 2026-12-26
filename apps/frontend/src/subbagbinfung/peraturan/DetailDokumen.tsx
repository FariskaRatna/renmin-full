import { useState, useCallback, useEffect } from 'react'
import { type Pratinjau, waktu, bisaPratinjau, TIPE, ukuran } from '../BinfungBersama'
import { TidakTersedia } from '../../subbagsumda/SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import { LampiranPreview } from '../../umum/LampiranPreview'
import type { Caps, NavPeraturan, Detail, Dialog, Lampiran } from './tipe'
import { useMenu } from './menu'
import { enc, MUAT_ULANG, kode, urlBerkas } from './format'
import { FormDokumen } from './FormDokumen'
import { RiwayatRevisi } from './RiwayatRevisi'
import { HapusDialog } from './HapusDialog'

export function DetailDokumen({
  id,
  caps,
  onNavigate,
  onLost,
}: {
  id: string
  caps: Caps
  onNavigate: NavPeraturan
  onLost: () => void
}) {
  const m = useMenu()
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [dihapus, setDihapus] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [preview, setPreview] = useState<Pratinjau | null>(null)
  const muat = useCallback(async () => {
    try {
      setD(await m.api<Detail>(`/${m.path}/${enc(id)}${dihapus ? '?dihapus=1' : ''}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [id, dihapus, onLost, m])
  useEffect(() => {
    void muat()
  }, [muat])
  const kembali = (
    <button type="button" className="sdl-r5h36__kembali" onClick={() => onNavigate()}>
      ← Kembali ke daftar {m.nama}
    </button>
  )
  if (!d)
    return (
      <section className="sdl-sumda">
        {kembali}
        <p className={error ? 'sdl-progar__error' : 'sdl-sumda__muted'} role={error ? 'alert' : undefined}>
          {error || 'Memuat…'}
        </p>
      </section>
    )
  const p = d.item
  const kelola = caps.canManage && !p.dihapus
  const selesai = () => {
    setDialog(null)
    void muat()
  }
  const gagal = (e: unknown) => {
    showToast((e as Error).message, 'error')
    if (MUAT_ULANG.includes(kode(e))) selesai()
  }
  return (
    <section className="sdl-sumda">
      {kembali}
      <div className="sdl-r5h36__head">
        <div>
          <span className="sdl-progar__eyebrow">{m.nama}</span>
          <h2 className="sdl-r5h38__clamp">{p.judul}</h2>
          <p>
            {p.dihapus && <span className="sdl-r5h38__ditarik">Dihapus</span>}
            <span>
              diperbarui {waktu(p.updatedAt)}
              {p.updatedByName && ` oleh ${p.updatedByName}`}
            </span>
          </p>
        </div>
        <div className="sdl-r5h36__aksi">
          {kelola && (
            <button type="button" className="btn sdl-progar__danger" onClick={() => setDialog({ k: 'hapus', d: p })}>
              Hapus
            </button>
          )}
          <button type="button" className="btn" onClick={() => setDialog({ k: 'revisi', d: p })}>
            Riwayat revisi
          </button>
          {kelola && (
            <button type="button" className="btn primary" onClick={() => setDialog({ k: 'form', id: p.id })}>
              Edit
            </button>
          )}
        </div>
      </div>
      {p.dihapus && (
        <div className="sdl-sumda__notice is-warn sdl-r5h38__kunci" role="status">
          <strong>Dihapus.</strong> {waktu(p.dihapusAt)}
          {p.dihapusByName ? ` oleh ${p.dihapusByName}` : ''}
          {p.dihapusAlasan ? ` — ${p.dihapusAlasan}` : ''}. Isi dan berkas tetap tersimpan dan bisa diunduh, tetapi
          tidak dapat diubah.
        </div>
      )}
      <section className="panel sdl-sumda__block" aria-labelledby={`${m.path}-isi-h`}>
        <header>
          <h2 id={`${m.path}-isi-h`}>Isi</h2>
        </header>
        <div className="sdl-sumda__catatan">
          <strong>Tentang</strong>
          <p className="sdl-r5h38__clamp">{p.tentang}</p>
        </div>
        <div className="sdl-sumda__catatan">
          <strong>Materi pokok peraturan</strong>
          {p.materiPokok ? (
            <p className="sdl-r5h38__pre">{p.materiPokok}</p>
          ) : (
            <p className="sdl-sumda__muted">Belum diisi.</p>
          )}
        </div>
        <dl className="sdl-sumda__detail">
          <div>
            <dt>Ditambahkan</dt>
            <dd>
              {waktu(p.createdAt)}
              {p.createdByName && ` · ${p.createdByName}`}
            </dd>
          </div>
          <div>
            <dt>Diubah</dt>
            <dd>
              {waktu(p.updatedAt)}
              {p.updatedByName && ` · ${p.updatedByName}`}
            </dd>
          </div>
        </dl>
      </section>
      <section className="panel sdl-sumda__block" aria-labelledby={`${m.path}-berkas-h`}>
        <header>
          <h2 id={`${m.path}-berkas-h`}>Berkas</h2>
          <span className="sdl-r5h38__alat">
            <label className="sdl-r5h38__sakelar">
              <input type="checkbox" checked={dihapus} onChange={(e) => setDihapus(e.target.checked)} /> Tampilkan yang
              dihapus
            </label>
          </span>
        </header>
        {d.lampiran.length === 0 ? (
          <p className="sdl-sumda__muted">
            {dihapus
              ? 'Belum ada berkas, termasuk yang dihapus.'
              : kelola
                ? 'Belum ada berkas. Tambahkan lewat Edit.'
                : 'Belum ada berkas.'}
          </p>
        ) : (
          <ul className="sdl-r5h38__berkaslist sdl-r5h41__berkas">
            {d.lampiran.map((l) => (
              <BarisBerkas key={l.id} id={p.id} l={l} onPreview={setPreview} />
            ))}
          </ul>
        )}
      </section>
      {dialog?.k === 'form' && (
        <FormDokumen caps={caps} id={p.id} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />
      )}
      {dialog?.k === 'revisi' && <RiwayatRevisi d={p} onClose={() => setDialog(null)} onPreview={setPreview} />}
      {dialog?.k === 'hapus' && <HapusDialog d={p} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />}
      {preview && (
        <LampiranPreview
          stored={{ url: preview.url, name: preview.name, mime: 'application/pdf' }}
          maxBytes={caps.maksUkuran}
          title={preview.title}
          note={`Berkas ${m.nama}.`}
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}

function BarisBerkas({ id, l, onPreview }: { id: string; l: Lampiran; onPreview: (x: Pratinjau) => void }) {
  const m = useMenu()
  const v = l.versiTerbaru
  const url = urlBerkas(m, id, l.id, v.versi)
  return (
    <li className={l.dihapus ? 'is-ditarik' : ''}>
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
        {l.jumlahVersi > 1 ? ` dari ${l.jumlahVersi}` : ''} · {TIPE[v.tipe ?? 'pdf']?.label ?? v.tipe} ·{' '}
        {ukuran(v.size)} · {waktu(v.uploadedAt)}
      </span>
      {l.dihapus && (
        <span className="sdl-r5h38__alasan">
          {' '}
          · Dihapus {waktu(l.dihapusAt)}
          {l.dihapusAlasan ? ` — ${l.dihapusAlasan}` : ''}
        </span>
      )}
    </li>
  )
}
