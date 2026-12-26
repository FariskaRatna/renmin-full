import { useState, useCallback, useEffect } from 'react'
import { type Pratinjau, waktu, TarikDialog } from '../BinfungBersama'
import { TidakTersedia } from '../../subbagsumda/SumdaBersama'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import { DaftarRujukan } from '../BinfungRujukan'
import { LampiranPreview } from '../../umum/LampiranPreview'
import type { Caps, NavPerkasatfung, BukaArsip, Detail, Dialog } from './tipe'
import { useMenu } from './menu'
import { enc, kode } from './format'
import { StatusPerkasatfung } from './StatusPerkasatfung'
import { TabelTahapan } from './TabelTahapan'
import { RiwayatDokumen, RiwayatVersi, RiwayatRevisi } from './Riwayat'
import { FormDok } from './FormDok'
import { SahkanDialog } from './SahkanDialog'
import { FormTahap } from './FormTahap'

export function DetailPerkasatfung({
  id,
  caps,
  tab,
  onNavigate,
  onBukaArsip,
  onLost,
}: {
  id: string
  caps: Caps
  tab?: string
  onNavigate: NavPerkasatfung
  onBukaArsip?: BukaArsip
  onLost: () => void
}) {
  const m = useMenu()
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [ditarik, setDitarik] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [preview, setPreview] = useState<Pratinjau | null>(null)
  const aktif = tab === 'riwayat' ? 'riwayat' : 'tahapan'
  const muat = useCallback(async () => {
    try {
      setD(await m.api<Detail>(`${m.path}/${enc(id)}${ditarik ? '?ditarik=1' : ''}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [id, ditarik, onLost])
  useEffect(() => {
    void muat()
  }, [muat])
  const kembali = (
    <button type="button" className="sdl-r5h36__kembali" onClick={() => onNavigate()}>
      ← Kembali ke daftar {m.label}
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
  const sah = p.status === 'sah'
  const kelola = caps.canManage && !sah
  const syaratNomor = p.nomor !== '' && p.tahun !== null
  const syaratTahap = p.jumlahTahapan > 0
  const ke = (t: 'tahapan' | 'riwayat') => onNavigate({ recordID: p.id, tab: t === 'tahapan' ? undefined : t })
  const selesai = () => {
    setDialog(null)
    void muat()
  }
  const gagal = (e: unknown) => {
    showToast((e as Error).message, 'error')
    if (['version_conflict', 'perkasatfung_sah', 'sudah_ditarik', 'not_found'].includes(kode(e))) selesai()
  }
  async function hapus() {
    if (
      !(await confirmDialog(
        `Hapus ${m.label} "${p.tentang}"? Hanya ${m.label} Konsep yang belum pernah punya tahapan yang dapat dihapus. Tindakan ini tidak dapat dibatalkan.`,
        { confirmLabel: 'Hapus', danger: true },
      ))
    )
      return
    try {
      await m.api(`${m.path}/${enc(p.id)}?version=${p.version}`, 'DELETE')
      showToast(`${m.label} dihapus.`)
      onNavigate()
    } catch (e) {
      gagal(e)
    }
  }
  const aktifTahap = d.tahapan.filter((t) => !t.ditarik).length
  return (
    <section className="sdl-sumda">
      {kembali}
      <div className="sdl-r5h36__head">
        <div>
          <span className="sdl-progar__eyebrow">
            {p.hierarkiLabel}
            {p.nomor ? ` · Nomor ${p.nomor}` : ''}
            {p.tahun ? ` Tahun ${p.tahun}` : ''}
          </span>
          <h2>{p.tentang}</h2>
          <p>
            <StatusPerkasatfung s={p.status} label={p.statusLabel} />
            <span>
              diperbarui {waktu(p.updatedAt)}
              {p.updatedByName && ` oleh ${p.updatedByName}`}
            </span>
          </p>
        </div>
        {(kelola || (caps.canSahkan && !sah)) && (
          <div className="sdl-r5h36__aksi">
            {kelola && p.status === 'konsep' && !(ditarik && d.tahapan.length > 0) && (
              <button type="button" className="btn sdl-progar__danger" onClick={() => void hapus()}>
                Hapus
              </button>
            )}
            {kelola && (
              <button type="button" className="btn" onClick={() => setDialog({ k: 'ubah' })}>
                Ubah identitas
              </button>
            )}
            {caps.canSahkan && !sah && (
              <button
                type="button"
                className="btn primary"
                disabled={!syaratNomor || !syaratTahap}
                aria-describedby="ps-syarat"
                onClick={() => setDialog({ k: 'sahkan' })}
              >
                Sahkan
              </button>
            )}
          </div>
        )}
      </div>
      {sah && (
        <div className="sdl-sumda__notice is-warn sdl-r5h38__kunci" role="status">
          <strong>Terkunci.</strong> Disahkan {p.disahkanByName ? `oleh ${p.disahkanByName} ` : ''}pada{' '}
          {waktu(p.disahkanAt)}. Identitas, tahapan, dan lampiran tidak dapat diubah lagi; perubahan aturan dilakukan
          dengan membuat {m.label} baru. Berkas tetap bisa dilihat dan diunduh.
        </div>
      )}
      <section className="panel sdl-sumda__block" aria-labelledby="ps-id-h">
        <header>
          <h2 id="ps-id-h">Identitas</h2>
        </header>
        <dl className="sdl-sumda__detail">
          <div>
            <dt>Hierarki</dt>
            <dd>{p.hierarkiLabel}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <StatusPerkasatfung s={p.status} label={p.statusLabel} />
            </dd>
          </div>
          <div>
            <dt>Nomor</dt>
            <dd className="sdl-sumda__mono">{p.nomor || <span className="sdl-sumda__muted">Belum diisi</span>}</dd>
          </div>
          <div>
            <dt>Tahun</dt>
            <dd className="sdl-sumda__mono">{p.tahun ?? <span className="sdl-sumda__muted">Belum diisi</span>}</dd>
          </div>
          <div>
            <dt>Dibuat</dt>
            <dd>
              {waktu(p.createdAt)}
              {p.createdByName && ` · ${p.createdByName}`}
            </dd>
          </div>
          <div>
            <dt>{sah ? 'Disahkan' : 'Tahapan aktif'}</dt>
            <dd>
              {sah ? (
                `${waktu(p.disahkanAt)}${p.disahkanByName ? ` · ${p.disahkanByName}` : ''}`
              ) : (
                <span className="sdl-sumda__mono">{p.jumlahTahapan}</span>
              )}
            </dd>
          </div>
        </dl>
        <div className="sdl-sumda__catatan">
          <strong>Tentang</strong>
          <p>{p.tentang}</p>
        </div>
        <div className="sdl-sumda__catatan">
          <strong>Rujukan</strong>
          <DaftarRujukan rujukan={p.rujukan ?? []} onBuka={onBukaArsip} />
        </div>
      </section>
      {caps.canSahkan && !sah && (
        <section className="panel sdl-sumda__block" aria-labelledby="ps-syarat-h">
          <header>
            <h2 id="ps-syarat-h">Syarat pengesahan</h2>
          </header>
          <ul className="sdl-r5h36__syarat" id="ps-syarat">
            <li className={syaratNomor ? 'is-ok' : ''}>
              Nomor dan tahun terisi{syaratNomor ? '' : ' (ubah lewat "Ubah identitas")'}
            </li>
            <li className={syaratTahap ? 'is-ok' : ''}>Minimal satu tahapan aktif (sekarang {p.jumlahTahapan})</li>
          </ul>
        </section>
      )}
      <nav className="sdl-sumda__tabs" aria-label={`Bagian ${m.label}`}>
        <button
          type="button"
          className={aktif === 'tahapan' ? 'is-on' : ''}
          aria-pressed={aktif === 'tahapan'}
          onClick={() => ke('tahapan')}
        >
          Tahapan<span>{aktifTahap}</span>
        </button>
        <button
          type="button"
          className={aktif === 'riwayat' ? 'is-on' : ''}
          aria-pressed={aktif === 'riwayat'}
          onClick={() => ke('riwayat')}
        >
          Riwayat
        </button>
      </nav>
      {aktif === 'tahapan' && (
        <section className="panel sdl-sumda__block" aria-labelledby="ps-th-h">
          <header>
            <h2 id="ps-th-h">Tahapan pekerjaan</h2>
            <span className="sdl-r5h38__alat">
              <label className="sdl-r5h38__sakelar">
                <input type="checkbox" checked={ditarik} onChange={(e) => setDitarik(e.target.checked)} /> Tampilkan
                yang dihapus
              </label>
              {kelola && (
                <button
                  type="button"
                  className="btn primary"
                  disabled={d.tahapan.length >= caps.maksTahapan}
                  onClick={() => setDialog({ k: 'tahap', t: null })}
                >
                  Tambah tahapan
                </button>
              )}
            </span>
          </header>
          {d.tahapan.length === 0 ? (
            <p className="sdl-sumda__muted">
              {ditarik
                ? 'Belum ada tahapan, termasuk yang dihapus.'
                : kelola
                  ? 'Belum ada tahapan. Tambahkan Rapat Pembahasan atau Penyusunan Naskah.'
                  : 'Belum ada tahapan.'}
            </p>
          ) : (
            <TabelTahapan
              tahapan={d.tahapan}
              p={p}
              caps={caps}
              kelola={kelola}
              onDialog={setDialog}
              onPreview={setPreview}
            />
          )}
        </section>
      )}
      {aktif === 'riwayat' && <RiwayatDokumen key={p.version} id={p.id} onLost={onLost} />}
      {dialog?.k === 'ubah' && (
        <FormDok caps={caps} item={p} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />
      )}
      {dialog?.k === 'sahkan' && (
        <SahkanDialog p={p} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />
      )}
      {dialog?.k === 'tahap' && (
        <FormTahap caps={caps} p={p} t={dialog.t} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />
      )}
      {dialog?.k === 'tarikTahap' && (
        <TarikDialog
          judul="Hapus tahapan"
          nama={`${dialog.t.jenisLabel}: ${dialog.t.nama}`}
          penjelasan={
            'Tahapan hilang dari tabel, tetapi datanya tidak dimusnahkan: tahapan dan seluruh lampirannya tetap tersimpan, bisa dilihat lewat "Tampilkan yang dihapus", dan tercatat di Riwayat.'
          }
          onClose={() => setDialog(null)}
          onGagal={gagal}
          kodeMuatUlang={['version_conflict', 'perkasatfung_sah', 'sudah_ditarik', 'not_found']}
          kirim={(alasan) =>
            m.api(`${m.path}/${enc(p.id)}/tahapan/${enc(dialog.t.id)}/tarik`, 'POST', {
              ...(alasan ? { alasan } : {}),
              version: dialog.t.version,
            })
          }
          onSaved={() => {
            showToast('Tahapan dihapus.')
            selesai()
          }}
        />
      )}
      {dialog?.k === 'versi' && (
        <RiwayatVersi p={p} t={dialog.t} l={dialog.l} onClose={() => setDialog(null)} onPreview={setPreview} />
      )}
      {dialog?.k === 'revisi' && (
        <RiwayatRevisi caps={caps} p={p} t={dialog.t} onClose={() => setDialog(null)} onPreview={setPreview} />
      )}
      {preview && (
        <LampiranPreview
          stored={{ url: preview.url, name: preview.name, mime: 'application/pdf' }}
          maxBytes={caps.maksUkuran}
          title={preview.title}
          note={`Lampiran tahapan ${m.label}.`}
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}
