import type { Dispatch, SetStateAction, ReactNode } from 'react'
import { periodeLabel } from '../DokumenTahap'
import { rupiah } from '../Progar'
import type { Doc } from './tipe'
import { tgl } from './format'
import { PINDAH_KE_REVISI } from './konstanta'

export function TabelDokumen({
  rows,
  mode,
  status,
  userId,
  setDetailId,
  draftRevisi,
  tahapRingkas,
  punyaTahap,
  canSahkan,
  tanpaSah,
  hasPdf,
  sahkan,
  tolak,
  canManage,
  semuaDiterima,
  tandaiFinal,
  bisaSelesai,
  siapSelesai,
  alasanBelumSelesai,
  final,
  revisi,
}: {
  rows: Doc[]
  mode: 'rancang' | 'final' | 'laporan' | 'revisi'
  status: (d: Doc) => { cls: string; label: string }
  userId: string
  setDetailId: Dispatch<SetStateAction<string | null>>
  draftRevisi: (d: Doc) => Doc | undefined
  tahapRingkas: (d: Doc) => ReactNode
  punyaTahap: (d: Doc) => boolean
  canSahkan: boolean
  tanpaSah: (d: Doc) => boolean
  hasPdf: (d: Doc) => boolean
  sahkan: (d: Doc) => Promise<void>
  tolak: (d: Doc) => void
  canManage: boolean
  semuaDiterima: (d: Doc) => boolean
  tandaiFinal: (d: Doc, jadi: boolean) => Promise<void>
  bisaSelesai: (d: Doc) => boolean
  siapSelesai: (d: Doc) => boolean
  alasanBelumSelesai: (d: Doc) => string
  final: boolean
  revisi: (d: Doc) => void
}) {
  return (
    <section className="panel sdl-progar__program sdl-progar__doclist" aria-label="Daftar dokumen">
      <p className="sdl-progar__count">
        {rows.length} {mode === 'laporan' ? 'laporan' : mode === 'revisi' ? 'revisi' : 'dokumen'}
      </p>
      <div className="table-scroll">
        <table className="data-table sdl-progar__table">
          <thead>
            <tr>
              <th>Jenis</th>
              <th>{mode === 'laporan' ? 'Laporan' : mode === 'revisi' ? 'Revisi' : 'Dokumen'}</th>
              <th>Tahap Pekerjaan</th>
              {mode !== 'rancang' && <th>Status</th>}
              <th scope="col">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => {
              const st = status(d)
              const mine = d.createdBy === userId
              const last = d.tahap.length ? d.tahap[d.tahap.length - 1] : null
              const lastDate = last
                ? last.isian.tanggal ||
                  last.isian.rapatTanggal ||
                  last.isian.sprinTanggal ||
                  last.isian.suratTanggal ||
                  last.isian.ttdTanggal ||
                  last.updatedAt.slice(0, 10)
                : ''
              return (
                <tr key={d.id}>
                  <td className="sdl-progar__jenis">
                    {d.jenisLabel}
                    {d.periode && (
                      <small className="sdl-progar__num">
                        {periodeLabel(d.periode)} {d.tahun}
                      </small>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="sdl-progar__open"
                      onClick={() => setDetailId(d.id)}
                      title="Buka detail dokumen"
                    >
                      {d.judul}
                    </button>
                    {d.penggantiDari && <span className="sdl-progar__tag">Revisi</span>}
                    <small className="sdl-progar__num">
                      <span className="sdl-progar__ta">TA {d.tahun}</span>{' '}
                      {[d.nomor, tgl(d.tanggal)].filter(Boolean).join(' · ') || 'Tanpa nomor'}
                    </small>
                    {mode !== 'rancang' && d.anggaran && (
                      <small className="sdl-progar__num">Estimasi {rupiah(d.anggaran)}</small>
                    )}
                    {d.status === 'ditolak' && (
                      <small className="sdl-progar__rejected">Ditolak: “{d.reviewNote}”</small>
                    )}
                    {d.status === 'disahkan' && draftRevisi(d) && (
                      <small className="sdl-progar__pending">✎ Ada revisi yang sedang dirancang</small>
                    )}
                  </td>
                  <td>
                    {last ? (
                      <>
                        <span className="sdl-progar__tahap-count">{d.tahap.length} tahap</span>
                        <small>
                          Terakhir: {last.pekerjaanLabel}
                          {lastDate && <span className="sdl-progar__num"> · {tgl(lastDate)}</span>}
                        </small>
                        {tahapRingkas(d)}
                      </>
                    ) : (
                      <span className="sdl-progar__muted">{punyaTahap(d) ? 'Belum ada' : '–'}</span>
                    )}
                  </td>
                  {mode !== 'rancang' && (
                    <td>
                      <span className={`sdl-progar__badge ${st.cls}`}>{st.label}</span>
                    </td>
                  )}
                  <td>
                    <div className="sdl-progar__row-actions">
                      <button type="button" className="btn" onClick={() => setDetailId(d.id)}>
                        Buka
                      </button>
                      {d.status === 'draft' && canSahkan && !mine && !tanpaSah(d) && (
                        <>
                          <button
                            type="button"
                            className="btn primary"
                            disabled={!hasPdf(d)}
                            title={
                              hasPdf(d)
                                ? undefined
                                : punyaTahap(d)
                                  ? 'Belum ada dokumen bertanda tangan di tahap pengesahan'
                                  : 'Belum ada PDF dokumen'
                            }
                            onClick={() => void sahkan(d)}
                          >
                            Sahkan
                          </button>
                          <button type="button" className="btn sdl-progar__danger" onClick={() => tolak(d)}>
                            Tolak
                          </button>
                        </>
                      )}
                      {canManage && d.status === 'disahkan' && !d.digantikan && !d.final && (
                        <button
                          type="button"
                          className="btn primary"
                          disabled={!semuaDiterima(d)}
                          title={semuaDiterima(d) ? undefined : 'Semua tahap harus diterima Kasubbagren dulu'}
                          onClick={() => void tandaiFinal(d, true)}
                        >
                          Tandai Final
                        </button>
                      )}
                      {canManage && bisaSelesai(d) && (
                        <button
                          type="button"
                          className="btn primary"
                          disabled={!siapSelesai(d)}
                          title={siapSelesai(d) ? undefined : alasanBelumSelesai(d)}
                          onClick={() => void tandaiFinal(d, true)}
                        >
                          Tandai Selesai
                        </button>
                      )}
                      {(final || PINDAH_KE_REVISI.includes(d.jenis)) &&
                        d.status === 'disahkan' &&
                        !d.digantikan &&
                        canManage &&
                        !draftRevisi(d) && (
                          <button type="button" className="btn" onClick={() => revisi(d)}>
                            Buat Revisi
                          </button>
                        )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
