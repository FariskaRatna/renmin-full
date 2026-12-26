import type { Dispatch, SetStateAction } from 'react'

export function DialogHapusDraft({
  setDeleteConfirm,
  clearDraft,
}: {
  setDeleteConfirm: Dispatch<SetStateAction<boolean>>
  clearDraft: () => Promise<void>
}) {
  return (
    <div className="sdl-arahan__overlay" role="presentation">
      <section className="sdl-arahan__confirm-dialog" role="dialog" aria-modal="true" aria-label="Hapus draft">
        <h3>Hapus draft arahan?</h3>
        <p>Isi arahan yang belum dikirim akan dikosongkan dari draft akun Anda.</p>
        <div>
          <button type="button" onClick={() => setDeleteConfirm(false)}>
            Batal
          </button>
          <button
            type="button"
            className="sdl-arahan__danger"
            onClick={() => {
              void clearDraft()
            }}
          >
            Ya, hapus draft
          </button>
        </div>
      </section>
    </div>
  )
}
