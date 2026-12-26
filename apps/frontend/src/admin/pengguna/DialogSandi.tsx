import type { RefObject, Dispatch, SetStateAction } from 'react'

export function DialogSandi({
  secretRef,
  secret,
  setSecret,
  setMessage,
}: {
  secretRef: RefObject<HTMLDivElement | null>
  secret: { username: string; password: string }
  setSecret: Dispatch<SetStateAction<{ username: string; password: string } | null>>
  setMessage: Dispatch<SetStateAction<string>>
}) {
  return (
    <div className="r2d3-backdrop">
      <div
        ref={secretRef}
        className="r2d3-dialog r2d3-secret-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="r2d3-secret-title"
        tabIndex={-1}
      >
        <div className="r2d3-dialog-head">
          <div>
            <span className="eyebrow">AKUN BERHASIL DIBUAT</span>
            <h2 id="r2d3-secret-title">Password sementara</h2>
            <p>
              Username: <b>{secret.username}</b>
            </p>
          </div>
        </div>
        <div className="r2d3-dialog-body">
          <div className="rm-notice">
            <strong>Rahasia — hanya sekali tampil.</strong> Serahkan password melalui kanal yang aman. Pengguna wajib
            menggantinya setelah login pertama dan OTP.
          </div>
          <code className="r2d3-secret-value">{secret.password}</code>
          <p className="r2d3-helper">
            Password tidak disimpan di localStorage/browser storage. Menutup dialog akan menghilangkan password dari
            tampilan.
          </p>
        </div>
        <div className="r2d3-dialog-foot">
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              setSecret(null)
              setMessage('Akun dibuat. Tetapkan role dan unit melalui Edit untuk mengaktifkan akses operasional.')
            }}
          >
            Saya sudah mencatat — Tutup
          </button>
        </div>
      </div>
    </div>
  )
}
