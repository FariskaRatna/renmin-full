import { useEffect, useRef, useState } from 'react'
import { api } from '../pimpinan/arahan/api'
import { fmt, sizeFmt } from '../pimpinan/arahan/format'
import { displayKind, fallbackSectionLabel } from '../pimpinan/arahan/konstanta'
import { LembarDisposisi } from '../pimpinan/arahan/LembarDisposisi'
import type { Attachment, Directive, DispositionOption } from '../pimpinan/arahan/tipe'
import { TindakLanjut } from './TindakLanjut'

type DetailPantau = Omit<Directive, 'recipients' | 'body'> & {
  /** Tidak dikirim server untuk hak lembar. */
  body?: string
  akses?: 'unit' | 'lembar'
  recipients?: (NonNullable<Directive['recipients']>[number] & { tindakLanjut?: boolean })[]
}

const statusTerima = (r: { readAt: string | null; acknowledgedAt: string | null }) =>
  r.acknowledgedAt ? `Diterima ${fmt(r.acknowledgedAt)}` : r.readAt ? 'Dibaca, belum diterima' : 'Belum dibaca'

/** R5H58: baca-saja. Sengaja tidak pernah mengirim /read atau /acknowledge, supaya status staf tidak berubah (K11). */
export function DialogPantauArahan({ id, onClose }: { id: string; onClose: () => void }) {
  const [detail, setDetail] = useState<DetailPantau | null>(null)
  const [berkas, setBerkas] = useState<Attachment[]>([])
  const [opsi, setOpsi] = useState<Record<string, string>>({})
  const [galat, setGalat] = useState('')
  const [galatBerkas, setGalatBerkas] = useState(false)
  const tutupRef = useRef<HTMLButtonElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    let aktif = true
    setDetail(null)
    setBerkas([])
    setGalat('')
    setGalatBerkas(false)
    void (async () => {
      try {
        const d = await api<DetailPantau>(`/${id}`)
        if (!aktif) return
        setDetail(d)
        if (d.sheet)
          api<{ items: DispositionOption[] }>('/disposition-options')
            .then((x) => aktif && setOpsi(Object.fromEntries((x.items ?? []).map((o) => [o.code, o.name]))))
            .catch(() => {})
        // Kaurmin boleh membuka lampiran arahan yang juga menuju anggota Urmin, kecuali Rahasia (K14).
        if (
          d.akses === 'lembar' &&
          (d.sheet?.classification === 'penting' || !d.recipients?.some((r) => r.unit === 'urmin'))
        )
          return
        try {
          const f = await api<{ items: Attachment[] }>(`/${id}/attachments`)
          if (aktif) setBerkas(f.items ?? [])
        } catch {
          if (aktif && d.akses !== 'lembar') setGalatBerkas(true)
        }
      } catch (e) {
        if (aktif) setGalat(e instanceof Error ? e.message : 'Detail belum dapat dimuat.')
      }
    })()
    return () => {
      aktif = false
    }
  }, [id])

  useEffect(() => {
    const sebelumnya = document.activeElement as HTMLElement | null
    tutupRef.current?.focus()
    const tekan = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', tekan)
    return () => {
      window.removeEventListener('keydown', tekan)
      sebelumnya?.focus?.()
    }
  }, [])

  const orang = detail?.recipients ?? []
  return (
    <div className="sdl-arahan sdl-pantau__bingkai">
      <div
        className="sdl-arahan__overlay"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
      >
        <article className="sdl-arahan__dialog" role="dialog" aria-modal="true" aria-labelledby="pantau-judul">
          <header>
            <div>
              <h2 id="pantau-judul">{detail ? detail.sheet?.subject || detail.title : 'Detail arahan'}</h2>
              <small>
                {detail
                  ? `Dari ${detail.issuerName} · ${fmt(detail.createdAt)}`
                  : galat
                    ? 'Tidak dapat dibuka'
                    : 'Memuat…'}
              </small>
            </div>
            <button type="button" ref={tutupRef} onClick={onClose} aria-label="Tutup">
              ×
            </button>
          </header>
          {galat && (
            <p className="sdl-pantau__kosong" role="alert">
              {galat}
            </p>
          )}
          {detail && (
            <>
              <p className="sdl-pantau__catatan">
                {detail.myReadAt !== undefined || !detail.akses
                  ? 'Anda juga penerima. Terima dan isi tindak lanjutnya dari Tugas Saya.'
                  : detail.akses === 'lembar'
                    ? 'Hanya untuk dipantau: lembar disposisi dan statusnya.'
                    : 'Hanya untuk dipantau. Yang tampil hanya penerima dari unit Anda.'}
              </p>
              {detail.sheet ? (
                <LembarDisposisi sheet={detail.sheet} detail={detail as Directive} dispositionName={opsi} />
              ) : null}
              {detail.body && <p className="sdl-arahan__body">{detail.body}</p>}
              <div className="sdl-arahan__facts">
                {!detail.incomingId && <span>Jenis: {displayKind[detail.kind] || detail.kind}</span>}
                <span>Tenggat: {detail.dueAt ? fmt(detail.dueAt) : 'tanpa tenggat'}</span>
              </div>
              {galatBerkas && <p className="sdl-pantau__catatan">Lampiran belum dapat dimuat.</p>}
              {berkas.length > 0 && (
                <div className="sdl-arahan__attachments-detail">
                  <h3>Lampiran</h3>
                  <ul className="sdl-pantau__berkas">
                    {berkas.map((f) => (
                      <li key={f.id}>
                        <a href={`/api/v1/leadership/directives/attachments/${f.id}/download`} download={f.name}>
                          {f.name}
                        </a>{' '}
                        <small>{sizeFmt(f.size)}</small>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {orang.length > 0 && (
                <>
                  <h3 className="sdl-pantau__subjudul">
                    Penerima ({detail.acknowledged} dari {detail.total} sudah menerima)
                  </h3>
                  <ul className="sdl-pantau__orang">
                    {orang.map((r) => (
                      <li key={r.id}>
                        <span>
                          <strong>{r.name}</strong>
                          {r.section && <small>{fallbackSectionLabel[r.section] || r.section}</small>}
                        </span>
                        <span>
                          {statusTerima(r)}
                          <small>
                            {r.tindakLanjut ? 'Sudah melapor tindak lanjut' : 'Belum melapor tindak lanjut'}
                          </small>
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <TindakLanjut
                directiveId={detail.id}
                bacaSaja
                kosong={
                  detail.akses === 'lembar'
                    ? 'Isi laporannya tidak terbuka untuk Kaurmin.'
                    : 'Belum ada tindak lanjut.'
                }
              />
            </>
          )}
        </article>
      </div>
    </div>
  )
}
