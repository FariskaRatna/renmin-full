import { TarikDialog } from '../BinfungBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Dok } from './tipe'
import { useMenu } from './menu'
import { MUAT_ULANG, enc } from './format'

export function HapusDialog({
  d,
  onClose,
  onSaved,
  onGagal,
}: {
  d: Dok
  onClose: () => void
  onSaved: () => void
  onGagal: (e: unknown) => void
}) {
  const m = useMenu()
  return (
    <TarikDialog
      judul={`Hapus ${m.nama}`}
      nama={d.judul}
      kodeMuatUlang={MUAT_ULANG}
      penjelasan={
        'Dokumen hilang dari daftar, tetapi tidak dimusnahkan: isi dan seluruh berkasnya tetap tersimpan, bisa dilihat lewat "Tampilkan yang dihapus", dan tercatat di Riwayat revisi.'
      }
      onClose={onClose}
      onGagal={onGagal}
      kirim={(alasan) =>
        m.api(`/${m.path}/${enc(d.id)}/hapus`, 'POST', { ...(alasan ? { alasan } : {}), version: d.version })
      }
      onSaved={() => {
        showToast(`${m.nama} dihapus.`)
        onSaved()
      }}
    />
  )
}
