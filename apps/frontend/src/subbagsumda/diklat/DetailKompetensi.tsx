import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, Shade, labelNomor, tgl, LampiranPdf } from '../SumdaBersama'
import { confirmDialog, showToast } from '../../umum/UIFeedback'
import type { Caps, Kompetensi, Lampiran } from './tipe'
import { api, enc } from './api'
import { TahapBadge, sisaTeks } from './Komponen'

export function DetailKompetensi({
  id,
  caps,
  userId,
  onClose,
  onChanged,
  onEdit,
  onLost,
}: {
  id: string
  caps: Caps | null
  userId: string
  onClose: () => void
  onChanged: () => void
  onEdit: (k: Kompetensi) => void
  onLost: () => void
}) {
  const [d, setD] = useState<{
    item: Kompetensi
    lampiran: Lampiran[]
    sertifikatPeserta: { id: string; filename: string; size: number }[]
  } | null>(null)
  const [error, setError] = useState('')
  const muat = useCallback(async () => {
    try {
      setD(await api(`/kompetensi/${enc(id)}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [id, onLost])
  useEffect(() => {
    void muat()
  }, [muat])
  if (!d)
    return (
      <Shade onClose={onClose} label="Detail kompetensi">
        <p className="sdl-sumda__muted">{error || 'Memuat…'}</p>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </Shade>
    )
  const x = d.item
  const arsip = async () => {
    if (!(await confirmDialog(`Arsipkan kompetensi ${x.nama}?`, { confirmLabel: 'Arsipkan', danger: true }))) return
    try {
      await api(`/kompetensi/${enc(x.id)}?version=${x.version}`, 'DELETE')
      showToast('Kompetensi diarsipkan.')
      onChanged()
      onClose()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  const bolehUbah = Boolean(caps?.canManage) && !x.personel.terarsip
  return (
    <Shade onClose={onClose} label={`Kompetensi ${x.nama}`}>
      <header>
        <span className="sdl-progar__eyebrow">DIKLAT &amp; KOMPETENSI</span>
        <h2>{x.nama}</h2>
        <p>
          {x.personel.nama} · <span className="sdl-sumda__mono">{labelNomor(x.personel)}</span>{' '}
          {x.tahap && <TahapBadge tahap={x.tahap} />}
        </p>
      </header>
      {x.personel.terarsip && (
        <p className="sdl-sumda__notice is-warn">Personel sudah diarsipkan; kompetensi ini tidak bisa diubah lagi.</p>
      )}
      <dl className="sdl-sumda__detail">
        <div>
          <dt>Kategori</dt>
          <dd>{x.kategori}</dd>
        </div>
        <div>
          <dt>Nomor</dt>
          <dd className="sdl-sumda__mono">{x.nomor || '—'}</dd>
        </div>
        <div>
          <dt>Penerbit</dt>
          <dd>{x.penerbit || '—'}</dd>
        </div>
        <div>
          <dt>Terbit</dt>
          <dd className="sdl-sumda__mono">{tgl(x.tanggalTerbit)}</dd>
        </div>
        <div>
          <dt>Berlaku sampai</dt>
          <dd className="sdl-sumda__mono">
            {x.berlakuSampai ? `${tgl(x.berlakuSampai)} (${sisaTeks(x.sisaHari)})` : 'Tanpa batas'}
          </dd>
        </div>
        <div>
          <dt>Asal</dt>
          <dd>
            {x.dariDiklat
              ? `Diklat: ${x.dariDiklat.nama}`
              : x.dariPesertaId
                ? 'Diklat (kegiatan sudah diarsipkan)'
                : 'Dicatat langsung'}
          </dd>
        </div>
      </dl>
      {x.catatan && (
        <div className="sdl-sumda__catatan">
          <strong>Catatan</strong>
          <p>{x.catatan}</p>
        </div>
      )}
      {d.sertifikatPeserta.length > 0 && x.dariDiklat && (
        <LampiranPdf
          judul="Sertifikat dari diklat (tautan)"
          items={d.sertifikatPeserta}
          maks={d.sertifikatPeserta.length}
          urlUnduh={(l) =>
            `/api/v1/subbagsumda/diklat/${enc(x.dariDiklat!.id)}/peserta/${enc(x.dariPesertaId!)}/lampiran/${enc(l.id)}`
          }
          unggah={async () => undefined}
          hapus={async () => undefined}
          bisaUnggah={false}
          bisaHapus={() => false}
        />
      )}
      <LampiranPdf
        judul="Lampiran kompetensi"
        items={d.lampiran}
        urlUnduh={(l) => `/api/v1/subbagsumda/kompetensi/${enc(x.id)}/lampiran/${enc(l.id)}`}
        unggah={async (fd) => {
          await api(`/kompetensi/${enc(x.id)}/lampiran`, 'POST', fd)
          void muat()
        }}
        hapus={async (l) => {
          await api(`/kompetensi/${enc(x.id)}/lampiran/${enc(l.id)}`, 'DELETE')
          void muat()
        }}
        bisaUnggah={bolehUbah}
        bisaHapus={(l) => bolehUbah && (l.uploadedBy === userId || Boolean(caps?.canArchive))}
      />
      <footer>
        {caps?.canArchive && !x.personel.terarsip && (
          <button type="button" className="btn sdl-progar__danger" onClick={() => void arsip()}>
            Arsipkan
          </button>
        )}
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" onClick={onClose}>
          Tutup
        </button>
        {bolehUbah && (
          <button type="button" className="btn primary" onClick={() => onEdit(x)}>
            Ubah
          </button>
        )}
      </footer>
    </Shade>
  )
}
