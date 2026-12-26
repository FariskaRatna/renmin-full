export function PetunjukDokumen({
  mode,
  thn,
  final,
  otherCount,
  onOpenRancang,
  onOpenFinal,
}: {
  mode: 'rancang' | 'final' | 'laporan' | 'revisi'
  thn: string
  final: boolean
  otherCount: number
  onOpenRancang: (() => void) | undefined
  onOpenFinal: (() => void) | undefined
}) {
  return (
    <p className="sdl-progar__hint">
      {mode === 'laporan' ? (
        <>
          Laporan anggaran dan kinerja{thn}: LRA, Penggunaan Anggaran, EKA PN, Capaian Kinerja, LKIP, dan Hibah. Catat
          tiap langkah beserta buktinya, lalu tandai <strong>Selesai</strong> setelah semua langkah diterima
          Kasubbagren. Angka <strong>LRA</strong> diambil dari menu <strong>Data myinterest (LRA)</strong>.
        </>
      ) : mode === 'revisi' ? (
        <>
          Revisi DIPA, POK, dan RPD{thn}. Revisi DIPA diunggah lalu disahkan Kasubbagren (menjadi dasar pagu); revisi
          POK selesai setelah ditandatangani Kadensus; revisi RPD berlanjut ke Eselon 1 dan Kanwil DJPB sampai DIPA baru
          terbit.
        </>
      ) : final ? (
        <>
          Dokumen yang sudah disahkan dan ditandai final, serta dokumen RKKS/pagu yang sudah selesai{thn}. Perubahan
          dokumen sah dibuat lewat <strong>Buat Revisi</strong>.
        </>
      ) : (
        <>
          Dokumen yang sedang disusun{thn}. Tekan <strong>Buka</strong> untuk melihat detail, PDF, dan tahap pekerjaan.
        </>
      )}
      {otherCount > 0 && (final ? onOpenRancang : onOpenFinal) && (
        <>
          {' '}
          <button type="button" className="sdl-progar__link" onClick={final ? onOpenRancang : onOpenFinal}>
            {final ? `${otherCount} dokumen sedang dirancang →` : `${otherCount} dokumen final →`}
          </button>
        </>
      )}
    </p>
  )
}
