import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, Shade, waktu, labelNomor, tgl, AlasanDialog, SUMDA_BASE, MAKS_PDF } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import { LampiranPreview } from '../../umum/LampiranPreview'
import type { Caps, Opsi, Detail, Lampiran } from './tipe'
import { api, enc } from './api'
import { BOLEH_UBAH, BBM, ASAL, JENIS_SERVIS, LAMPIRAN_JENIS } from './konstanta'
import { judulKendaraan, StatusBadge, TahapKendaraan, teksPemegang, sisaTeks, angka } from './Komponen'
import { LampiranKendaraan } from './LampiranKendaraan'
import { FormServis } from './FormServis'
import { FormSerahTerima } from './FormSerahTerima'
import { FormKendaraan } from './FormKendaraan'

export function DetailKendaraan({
  id,
  caps,
  opsi,
  userId,
  onClose,
  onChanged,
  onLost,
}: {
  id: string
  caps: Caps | null
  opsi: Opsi
  userId: string
  onClose: () => void
  onChanged: () => void
  onLost: () => void
}) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<null | 'usulkan' | 'tolak' | 'servis' | 'ubah' | 'serah'>(null)
  const [preview, setPreview] = useState<Lampiran | null>(null)
  const muat = useCallback(async () => {
    try {
      setD(await api<Detail>(`/kendaraan/${enc(id)}`))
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
      <Shade onClose={onClose} label="Detail kendaraan">
        <p className="sdl-sumda__muted">{error || 'Memuat…'}</p>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </Shade>
    )
  const k = d.item
  const kirim = async (aksi: string, extra: Record<string, unknown> = {}, pesan = 'Status diperbarui.') => {
    setBusy(true)
    try {
      await api(`/kendaraan/${enc(k.id)}/aksi`, 'POST', { aksi, catatan: '', version: k.version, ...extra })
      showToast(pesan)
      onChanged()
      setDialog(null)
    } catch (e) {
      showToast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      void muat()
    }
  }
  const selesai = () => {
    setDialog(null)
    onChanged()
    void muat()
  }
  const kelola = Boolean(caps?.canManage)
  const bisaUbah = kelola && BOLEH_UBAH.includes(k.status)
  const usulan = k.status === 'Usulan Penghapusan'
  const pengusul = k.usulan?.oleh === userId
  const lampiranById = new Map(d.lampiran.map((l) => [l.id, l]))
  const pakai = d.pemegang
  return (
    <Shade onClose={onClose} label={`Kendaraan ${judulKendaraan(k)}`} busy={busy}>
      <header>
        <span className="sdl-progar__eyebrow">KENDARAAN DINAS</span>
        <h2>{judulKendaraan(k)}</h2>
        <p>
          <StatusBadge s={k.status} /> <span className="sdl-sumda__mono">{k.golongan}</span> ·{' '}
          <span className="sdl-sumda__mono">{k.nopolDinas || 'tanpa nopol'}</span>{' '}
          <TahapKendaraan jenis="pajak" t={k.tahapPajak} /> <TahapKendaraan jenis="stnk" t={k.tahapStnk} />{' '}
          <TahapKendaraan jenis="servis" t={k.tahapServis} />
        </p>
      </header>
      {usulan && (
        <p className="sdl-sumda__notice is-warn">
          Diusulkan dihapus oleh {k.usulan?.olehNama} ({k.usulan ? waktu(k.usulan.pada) : ''}): {k.usulan?.alasan}.
          Unggah SK/BA penghapusan (PDF) sebelum Kasubbagsumda memutus. Selama usulan, data, servis, dan serah terima
          dibekukan.
        </p>
      )}
      {k.status === 'Dihapus' && (
        <p className="sdl-sumda__notice">
          Kendaraan sudah dihapus
          {k.decidedByName ? ` (diputus ${k.decidedByName}${k.decidedAt ? `, ${waktu(k.decidedAt)}` : ''})` : ''}; data
          hanya-baca.
        </p>
      )}
      <dl className="sdl-sumda__detail">
        <div>
          <dt>Nomor rangka</dt>
          <dd className="sdl-sumda__mono">{k.nomorRangka}</dd>
        </div>
        <div>
          <dt>Nomor mesin</dt>
          <dd className="sdl-sumda__mono">{k.nomorMesin || '—'}</dd>
        </div>
        <div>
          <dt>Tahun / CC</dt>
          <dd className="sdl-sumda__mono">
            {k.tahun ?? '—'} / {k.cc ?? '—'}
          </dd>
        </div>
        <div>
          <dt>Kondisi</dt>
          <dd>{k.kondisi}</dd>
        </div>
        <div>
          <dt>Jenis BBM</dt>
          <dd>{BBM[k.bbm] ?? (k.bbm || '—')}</dd>
        </div>
        <div>
          <dt>Kode Barang / NUP</dt>
          <dd className="sdl-sumda__mono">
            {k.tanpaNup ? <span className="sdl-sumda__flag">Belum ber-NUP</span> : `${k.kodeBarang} / ${k.nup}`}
          </dd>
        </div>
        <div>
          <dt>Pemegang</dt>
          <dd>
            {teksPemegang(k.pemegang) || '—'}
            {k.pemegang?.personelId && labelNomor(k.pemegang) && (
              <small className="sdl-sumda__sub sdl-sumda__mono">{labelNomor(k.pemegang)}</small>
            )}
            {k.pemegang?.jabatan && <small className="sdl-sumda__sub">{k.pemegang.jabatan}</small>}
          </dd>
        </div>
        <div>
          <dt>Subsatker</dt>
          <dd>
            {k.subsatker || '—'}
            {k.luarSatker && <span className="sdl-sumda__flag">Luar Satker</span>}
          </dd>
        </div>
        <div>
          <dt>Pajak tahunan</dt>
          <dd className="sdl-sumda__mono">
            {k.tanggalPajak ? tgl(k.tanggalPajak) : '—'}
            {k.tanggalPajak && <small className="sdl-sumda__sub">{sisaTeks(k.sisaHariPajak)}</small>}
          </dd>
        </div>
        <div>
          <dt>STNK</dt>
          <dd className="sdl-sumda__mono">
            {k.tanggalStnk ? tgl(k.tanggalStnk) : '—'}
            {k.tanggalStnk && <small className="sdl-sumda__sub">{sisaTeks(k.sisaHariStnk)}</small>}
          </dd>
        </div>
        <div>
          <dt>Servis berikutnya</dt>
          <dd className="sdl-sumda__mono">
            {k.jadwalServis ? tgl(k.jadwalServis) : '—'}
            {k.jadwalServis && <small className="sdl-sumda__sub">{sisaTeks(k.sisaHariServis)}</small>}
          </dd>
        </div>
      </dl>
      {k.catatan && (
        <div className="sdl-sumda__catatan">
          <strong>Catatan</strong>
          <p>{k.catatan}</p>
        </div>
      )}

      <section className="sdl-sumda__riwayat" aria-label="Riwayat pemegang">
        <strong>Riwayat pemegang</strong>
        {pakai.length === 0 ? (
          <p className="sdl-sumda__muted">Belum ada catatan pemegang.</p>
        ) : (
          <ol>
            {pakai.map((e) => {
              const ba = e.lampiranId ? lampiranById.get(e.lampiranId) : undefined
              return (
                <li key={e.id}>
                  <span className="sdl-sumda__mono">{e.tanggal ? tgl(e.tanggal) : waktu(e.pada)}</span>
                  <span>
                    {ASAL[e.asal] ?? e.asal}:{' '}
                    <strong>
                      {teksPemegang({
                        personelId: e.personelId,
                        nama: e.nama,
                        pangkatLabel: e.pangkatLabel,
                        teks: e.teks,
                      }) || '(tanpa pemegang)'}
                    </strong>
                    {e.jabatan && ` · ${e.jabatan}`}
                    {e.subsatker && ` · ${e.subsatker}`}
                    {e.luarSatker && ' · Luar Satker'}
                    {e.catatan && ` — ${e.catatan}`}
                    {ba && (
                      <>
                        {' '}
                        ·{' '}
                        <button type="button" className="sdl-sumda__link" onClick={() => setPreview(ba)}>
                          BA {ba.filename}
                        </button>
                      </>
                    )}
                  </span>
                  <span className="sdl-sumda__muted">{e.olehNama}</span>
                </li>
              )
            })}
          </ol>
        )}
        {bisaUbah && (
          <button type="button" className="btn" onClick={() => setDialog('serah')}>
            Serah terima
          </button>
        )}
      </section>

      <section className="sdl-sumda__riwayat" aria-label="Riwayat servis">
        <strong>Riwayat servis{d.servisTerpotong ? ' (200 terbaru)' : ''}</strong>
        {d.servis.length === 0 ? (
          <p className="sdl-sumda__muted">Belum ada catatan servis.</p>
        ) : (
          <ol>
            {d.servis.map((e) => (
              <li key={e.id}>
                <span className="sdl-sumda__mono">{tgl(e.tanggal)}</span>
                <span>
                  {JENIS_SERVIS[e.jenis] ?? e.jenis} · {e.uraian}
                  {e.pelaksana && ` (${e.pelaksana})`}
                  {e.km !== null && ` · ${angka(e.km)} km`}
                  {e.koreksiDari && ' · koreksi'}
                </span>
                <span className="sdl-sumda__muted">
                  {e.kondisi}
                  {e.jadwalBerikutnya && ` → ${tgl(e.jadwalBerikutnya)}`}
                </span>
              </li>
            ))}
          </ol>
        )}
        {bisaUbah && (
          <button type="button" className="btn" onClick={() => setDialog('servis')}>
            Catat servis
          </button>
        )}
      </section>

      <LampiranKendaraan
        k={k}
        items={d.lampiran}
        kelola={kelola}
        userId={userId}
        isApprover={Boolean(caps?.canApprove)}
        onPreview={setPreview}
        onChanged={() => {
          onChanged()
          void muat()
        }}
      />

      <section className="sdl-sumda__riwayat" aria-label="Riwayat status">
        <strong>Riwayat status</strong>
        <ol>
          {d.riwayat.map((h, i) => (
            <li key={i}>
              <span className="sdl-sumda__mono">{waktu(h.pada)}</span>
              <span>
                {h.dari ? `${h.dari} → ${h.ke}` : h.ke}
                {h.catatan && ` — ${h.catatan}`}
              </span>
              <span className="sdl-sumda__muted">{h.oleh}</span>
            </li>
          ))}
        </ol>
      </section>
      <footer>
        {bisaUbah && (
          <button type="button" className="btn sdl-progar__danger" disabled={busy} onClick={() => setDialog('usulkan')}>
            Usulkan penghapusan
          </button>
        )}
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" onClick={onClose}>
          Tutup
        </button>
        {bisaUbah && (
          <button type="button" className="btn" onClick={() => setDialog('ubah')}>
            Ubah data
          </button>
        )}
        {kelola && k.status === 'Aktif' && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void kirim('perbaikan', {}, 'Kendaraan ditandai dalam perbaikan.')}
          >
            Tandai perbaikan
          </button>
        )}
        {kelola && k.status === 'Perbaikan' && (
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => void kirim('aktifkan', {}, 'Kendaraan aktif kembali.')}
          >
            Aktifkan kembali
          </button>
        )}
        {caps?.canApprove &&
          usulan &&
          (pengusul ? (
            <span className="sdl-sumda__muted">Anda pengusul; penghapusan diputus Kasubbagsumda lain.</span>
          ) : (
            <>
              <button type="button" className="btn" disabled={busy} onClick={() => setDialog('tolak')}>
                Tolak usulan
              </button>
              <button
                type="button"
                className="btn primary sdl-progar__danger"
                disabled={busy}
                onClick={() => void kirim('setujui_hapus', {}, 'Kendaraan dihapus.')}
              >
                Setujui penghapusan
              </button>
            </>
          ))}
      </footer>
      {dialog === 'usulkan' && (
        <AlasanDialog
          judul="Usulkan penghapusan kendaraan"
          petunjuk="Setelah usulan dibuat, unggah SK/BA penghapusan (PDF). Data kendaraan dibekukan sampai diputus."
          onClose={() => setDialog(null)}
          onSubmit={(x) => kirim('usulkan_hapus', { catatan: x }, 'Usulan penghapusan dibuat.')}
        />
      )}
      {dialog === 'tolak' && (
        <AlasanDialog
          judul="Tolak usulan penghapusan"
          onClose={() => setDialog(null)}
          onSubmit={(x) => kirim('tolak_hapus', { catatan: x }, 'Usulan ditolak; status kendaraan dikembalikan.')}
        />
      )}
      {dialog === 'servis' && (
        <FormServis
          k={k}
          servis={d.servis}
          onClose={() => setDialog(null)}
          onSaved={selesai}
          onReload={() => void muat()}
        />
      )}
      {dialog === 'serah' && (
        <FormSerahTerima
          k={k}
          entri={d.pemegang}
          opsi={opsi}
          onClose={() => setDialog(null)}
          onSaved={selesai}
          onReload={() => void muat()}
        />
      )}
      {dialog === 'ubah' && <FormKendaraan item={k} opsi={opsi} onClose={() => setDialog(null)} onSaved={selesai} />}
      {preview && (
        <LampiranPreview
          stored={{
            url: `${SUMDA_BASE}/kendaraan/${enc(k.id)}/lampiran/${enc(preview.id)}`,
            name: preview.filename,
            mime: 'application/pdf',
          }}
          maxBytes={MAKS_PDF}
          title={LAMPIRAN_JENIS[preview.jenis] ?? 'Lampiran'}
          note="Pratinjau berkas kendaraan. Setiap unduhan dicatat di audit."
          onClose={() => setPreview(null)}
        />
      )}
    </Shade>
  )
}
