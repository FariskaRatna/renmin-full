import { REVISI_ANGGARAN } from '../Dalgar'
import type { Doc } from './tipe'
import { PINDAH_KE_REVISI } from './konstanta'

export function AksiDokumen({
  canManage,
  tahapTerbuka,
  d,
  punyaTahap,
  semuaDiterima,
  tambahTahap,
  uploading,
  pick,
  edit,
  canSahkan,
  userId,
  tanpaSah,
  hasPdf,
  sahkan,
  tolak,
  final,
  draftRevisi,
  revisi,
  tandaiFinal,
  bisaSelesai,
  siapSelesai,
  alasanBelumSelesai,
  dalgar,
}: {
  canManage: boolean
  tahapTerbuka: (d: Doc) => boolean
  d: Doc
  punyaTahap: (d: Doc) => boolean
  semuaDiterima: (d: Doc) => boolean
  tambahTahap: (d: Doc) => void
  uploading: string
  pick: (d: Doc) => void
  edit: (d: Doc) => void
  canSahkan: boolean
  userId: string
  tanpaSah: (d: Doc) => boolean
  hasPdf: (d: Doc) => boolean
  sahkan: (d: Doc) => Promise<void>
  tolak: (d: Doc) => void
  final: boolean
  draftRevisi: (d: Doc) => Doc | undefined
  revisi: (d: Doc) => void
  tandaiFinal: (d: Doc, jadi: boolean) => Promise<void>
  bisaSelesai: (d: Doc) => boolean
  siapSelesai: (d: Doc) => boolean
  alasanBelumSelesai: (d: Doc) => string
  dalgar: boolean
}) {
  return (
    <>
      {canManage && tahapTerbuka(d) && punyaTahap(d) && (
        <>
          <button type="button" className="btn" disabled={!semuaDiterima(d)} onClick={() => tambahTahap(d)}>
            ＋ Tambah Tahap Pekerjaan
          </button>
          {!semuaDiterima(d) && (
            <span className="sdl-progar__muted">
              Semua tahap sebelumnya harus diterima Kasubbagren sebelum menambah tahap.
            </span>
          )}
        </>
      )}
      {canManage && d.status === 'draft' && !punyaTahap(d) && (
        <button type="button" className="btn" disabled={uploading === d.id} onClick={() => pick(d)}>
          {uploading === d.id ? 'Mengunggah…' : d.berkas ? 'Ganti PDF Dokumen' : 'Lampirkan PDF Dokumen'}
        </button>
      )}
      {canManage && d.status === 'draft' && !d.final && (
        <button type="button" className="btn" onClick={() => edit(d)}>
          Ubah Dokumen
        </button>
      )}
      {d.status === 'draft' && canSahkan && d.createdBy !== userId && !tanpaSah(d) && (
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
      {(final || PINDAH_KE_REVISI.includes(d.jenis)) &&
        d.status === 'disahkan' &&
        !d.digantikan &&
        canManage &&
        !draftRevisi(d) && (
          <button type="button" className="btn" onClick={() => revisi(d)}>
            Buat Revisi
          </button>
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
      {canManage && tanpaSah(d) && d.final && !REVISI_ANGGARAN.includes(d.jenis) && (
        <button type="button" className="btn" onClick={() => void tandaiFinal(d, false)}>
          {dalgar ? 'Buka Kembali' : 'Kembalikan ke Perancangan'}
        </button>
      )}
      {canManage && d.status === 'disahkan' && !d.digantikan && d.final && (
        <button type="button" className="btn" onClick={() => void tandaiFinal(d, false)}>
          {dalgar ? 'Batalkan Final' : 'Kembalikan ke Perancangan'}
        </button>
      )}
    </>
  )
}
