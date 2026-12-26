import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, waktu, tgl, SUMDA_BASE, MAKS_PDF } from '../SumdaBersama'
import { confirmDialog, showToast } from '../../umum/UIFeedback'
import { TahapPaket } from '../almatsus'
import { LampiranPreview } from '../../umum/LampiranPreview'
import type { Caps, NavPengadaan, Detail, Dokumen } from './tipe'
import { api, enc, unggahPdf } from './api'
import { StatusPaket, PilihPdf } from './Komponen'
import { rupiah, sisaTeks } from './format'
import { FormPaket } from './FormPaket'
import { FormProgres } from './FormProgres'
import { FormDokumen } from './FormDokumen'

const TAB_DETAIL = [
  ['ringkasan', 'Ringkasan'],
  ['dokumen', 'Dokumen'],
  ['hasil', 'Hasil & Serah Terima'],
  ['riwayat', 'Riwayat Aktivitas'],
] as const

type TabDetail = (typeof TAB_DETAIL)[number][0]

export function DetailPaket({
  id,
  caps,
  tab,
  onNavigate,
  onLost,
}: {
  id: string
  caps: Caps
  tab?: string
  onNavigate: NavPengadaan
  onLost: () => void
}) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<null | 'ubah' | 'progres' | 'dokumen'>(null)
  const [preview, setPreview] = useState<Dokumen | null>(null)
  const aktif: TabDetail = TAB_DETAIL.some(([k]) => k === tab) ? (tab as TabDetail) : 'ringkasan'
  const muat = useCallback(async () => {
    try {
      setD(await api<Detail>(`/pengadaan/${enc(id)}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [id, onLost])
  useEffect(() => {
    void muat()
  }, [muat])
  const kembali = (
    <button type="button" className="sdl-r5h36__kembali" onClick={() => onNavigate('paket')}>
      ← Kembali ke Belanja Modal Almatsus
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
  const kelola = caps.canManage
  const ke = (t: TabDetail) => onNavigate('paket', { recordID: p.id, tab: t === 'ringkasan' ? undefined : t })
  const selesai = () => {
    setDialog(null)
    void muat()
  }
  async function hapusDok(x: Dokumen) {
    if (
      !(await confirmDialog(`Hapus dokumen "${x.nama}"${x.berkas ? ' beserta berkas PDF-nya' : ''}?`, {
        confirmLabel: 'Hapus',
        danger: true,
      }))
    )
      return
    try {
      await api(`/pengadaan/${enc(p.id)}/dokumen/${enc(x.id)}`, 'DELETE')
      showToast('Dokumen dihapus.')
      void muat()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  async function unggahKe(x: Dokumen, f: File) {
    try {
      await unggahPdf(p.id, x.id, f)
      showToast('Berkas PDF diunggah.')
      void muat()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  return (
    <section className="sdl-sumda">
      {kembali}
      <div className="sdl-r5h36__head">
        <div>
          <h2>{p.nama}</h2>
          <p>
            <StatusPaket s={p.status} />
            <span>{p.jenis}</span>
            <span>
              · diperbarui {waktu(p.updatedAt)}
              {p.updatedByName && ` oleh ${p.updatedByName}`}
            </span>
          </p>
        </div>
        {kelola && (
          <div className="sdl-r5h36__aksi">
            <button type="button" className="btn" onClick={() => setDialog('ubah')}>
              Edit paket
            </button>
            <button type="button" className="btn primary" onClick={() => setDialog('progres')}>
              Update progres
            </button>
          </div>
        )}
      </div>
      <dl className="sdl-sumda__summary" aria-label="Ringkasan paket">
        <div>
          <dt>Nilai paket</dt>
          <dd className="sdl-sumda__mono" style={{ fontSize: 18 }}>
            {rupiah(p.nilai)}
          </dd>
        </div>
        <div className={p.perhatian ? 'is-attention' : ''}>
          <dt>Target selesai</dt>
          <dd style={{ fontSize: 18 }}>{tgl(p.targetSelesai)}</dd>
          {!['Selesai', 'Dibatalkan'].includes(p.status) && <small>{sisaTeks(p.sisaHari)}</small>}
        </div>
        <div>
          <dt>Progres</dt>
          <dd>{p.fisik}%</dd>
        </div>
      </dl>
      <nav className="sdl-sumda__tabs" aria-label="Bagian paket">
        {TAB_DETAIL.map(([k, l]) => (
          <button
            key={k}
            type="button"
            className={aktif === k ? 'is-on' : ''}
            aria-pressed={aktif === k}
            onClick={() => ke(k)}
          >
            {l}
            {k === 'dokumen' && <span>{d.dokumen.length}</span>}
          </button>
        ))}
      </nav>
      {aktif === 'ringkasan' && (
        <>
          <TahapPaket
            key={p.id}
            p={p}
            persiapan={d.persiapan}
            pemilihan={d.pemilihan}
            kontrak={d.kontrak}
            pelaksanaan={d.pelaksanaan}
            serahTerima={d.serahTerima}
            tahapSelesai={d.tahapSelesai}
            kelola={kelola}
            onChanged={() => void muat()}
          />
        </>
      )}
      {aktif === 'dokumen' && (
        <section className="panel sdl-sumda__block" aria-label="Dokumen paket">
          <header>
            <h2>Dokumen paket</h2>
            {kelola && (
              <button type="button" className="btn primary" onClick={() => setDialog('dokumen')}>
                Tambah dokumen
              </button>
            )}
          </header>
          {d.dokumen.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada dokumen. Tambahkan dokumen yang terkait paket ini.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table sdl-sumda__table">
                <thead>
                  <tr>
                    <th>Dokumen</th>
                    <th>Jenis</th>
                    <th className="is-num">Tanggal</th>
                    <th>Berkas</th>
                    <th>
                      <span className="sdl-sumda__sr">Aksi</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {d.dokumen.map((x) => (
                    <tr key={x.id}>
                      <td>
                        <div className="sdl-sumda__who">
                          <strong>{x.nama}</strong>
                          <span className="sdl-sumda__mono">{x.nomor || 'Tanpa nomor'}</span>
                        </div>
                      </td>
                      <td>{x.jenisLabel}</td>
                      <td className="is-num sdl-sumda__mono">{tgl(x.tanggal)}</td>
                      <td>
                        {x.berkas ? (
                          <button type="button" className="sdl-sumda__link" onClick={() => setPreview(x)}>
                            {x.berkas.filename}
                          </button>
                        ) : kelola && p.status !== 'Selesai' ? (
                          <PilihPdf label="Unggah PDF" onPilih={(f) => void unggahKe(x, f)} />
                        ) : (
                          <span className="sdl-sumda__muted">Metadata saja</span>
                        )}
                      </td>
                      <td>
                        {kelola && p.status !== 'Selesai' && (
                          <button type="button" className="btn sdl-progar__danger" onClick={() => void hapusDok(x)}>
                            Hapus
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="sdl-sumda__rule">
            Berkas PDF maks. 5 MB, paling banyak {caps.maksLampiran} berkas per paket. Berkas disimpan terenkripsi.
          </p>
        </section>
      )}
      {aktif === 'hasil' && (
        <section className="panel sdl-sumda__block" aria-label="Hasil dan serah terima">
          <header>
            <h2>Hasil pengadaan</h2>
          </header>
          <dl className="sdl-sumda__detail">
            <div>
              <dt>Status paket</dt>
              <dd>{p.status}</dd>
            </div>
            <div>
              <dt>Progres</dt>
              <dd>{p.fisik}%</dd>
            </div>
            <div>
              <dt>Tanggal serah terima</dt>
              <dd>{p.tanggalSerahTerima ? tgl(p.tanggalSerahTerima) : '—'}</dd>
            </div>
            {p.tanggalSerahTerima && (
              <div>
                <dt>Ketepatan</dt>
                <dd>{p.tanggalSerahTerima <= p.targetSelesai ? 'Tepat waktu' : 'Terlambat'}</dd>
              </div>
            )}
          </dl>
          {p.catatan && (
            <div className="sdl-sumda__catatan">
              <strong>Catatan</strong>
              <p>{p.catatan}</p>
            </div>
          )}
          {p.status !== 'Selesai' && p.status !== 'Dibatalkan' && (
            <p className="sdl-sumda__muted">
              Serah terima dicatat di tab Ringkasan, tahap <strong>Serah Terima</strong>: unggah BAST lalu tandai
              selesai (sekarang: {p.tahapLabel}).
            </p>
          )}
          {p.status === 'Dibatalkan' && (
            <p className="sdl-sumda__notice">
              Paket dibatalkan. Untuk melanjutkan, ubah status lewat "Update progres".
            </p>
          )}
        </section>
      )}
      {aktif === 'riwayat' && (
        <section className="panel sdl-sumda__block" aria-label="Riwayat aktivitas">
          <header>
            <h2>Riwayat aktivitas paket{d.riwayatTerpotong ? ' (200 terbaru)' : ''}</h2>
          </header>
          <ol className="sdl-sumda__riwayat" style={{ margin: 0 }}>
            {d.riwayat.map((h, i) => (
              <li key={i}>
                <span className="sdl-sumda__mono">{waktu(h.pada)}</span>
                <span>
                  {h.ringkasan}
                  {h.catatan && ` — ${h.catatan}`}
                </span>
                <span className="sdl-sumda__muted">{h.oleh}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {dialog === 'ubah' && <FormPaket caps={caps} item={p} onClose={() => setDialog(null)} onSaved={selesai} />}
      {dialog === 'progres' && <FormProgres p={p} onClose={() => setDialog(null)} onSaved={selesai} />}
      {dialog === 'dokumen' && (
        <FormDokumen
          caps={caps}
          p={p}
          onClose={() => setDialog(null)}
          onSaved={() => {
            selesai()
            if (aktif !== 'dokumen') ke('dokumen')
          }}
        />
      )}
      {preview?.berkas && (
        <LampiranPreview
          stored={{
            url: `${SUMDA_BASE}/pengadaan/${enc(p.id)}/dokumen/${enc(preview.id)}/berkas`,
            name: preview.berkas.filename,
            mime: 'application/pdf',
          }}
          maxBytes={MAKS_PDF}
          title={preview.nama}
          note="Dokumen pengadaan."
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}
