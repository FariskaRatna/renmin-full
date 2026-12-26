import type { FormEvent, Dispatch, SetStateAction } from 'react'

export function FormBuatPengguna({
  createUser,
  create,
  setCreate,
}: {
  createUser: (event: FormEvent<HTMLFormElement>) => Promise<void>
  create: { username: string; email: string; displayName: string; reason: string }
  setCreate: Dispatch<SetStateAction<{ username: string; email: string; displayName: string; reason: string }>>
}) {
  return (
    <form id="r2d3-create-form" onSubmit={createUser} className="r2d3-form">
      <div className="r2d3-fields">
        <label>
          Username *
          <input
            className="rm-input"
            autoComplete="off"
            required
            minLength={3}
            maxLength={64}
            pattern="[a-z][a-z0-9._-]{2,63}"
            value={create.username}
            onChange={(e) => setCreate((c) => ({ ...c, username: e.target.value.toLowerCase() }))}
            placeholder="contoh: operator_urmin"
          />
        </label>
        <label>
          Nama lengkap *
          <input
            className="rm-input"
            required
            minLength={3}
            maxLength={160}
            value={create.displayName}
            onChange={(e) => setCreate((c) => ({ ...c, displayName: e.target.value }))}
            placeholder="Nama petugas"
          />
        </label>
        <label className="r2d3-wide">
          Email untuk OTP *
          <input
            className="rm-input"
            type="email"
            required
            maxLength={254}
            value={create.email}
            onChange={(e) => setCreate((c) => ({ ...c, email: e.target.value.toLowerCase() }))}
            placeholder="alamat@email.id"
          />
        </label>
        <label className="r2d3-wide">
          Alasan pembuatan akun *
          <textarea
            className="rm-input"
            required
            minLength={8}
            maxLength={500}
            rows={3}
            value={create.reason}
            onChange={(e) => setCreate((c) => ({ ...c, reason: e.target.value }))}
            placeholder="Tuliskan dasar pembuatan akun..."
          />
        </label>
      </div>
      <div className="r2d3-helper">
        OTP default ON. Setelah akun dibuat, berikan role dan unit melalui tombol Edit. Tidak ada password default
        bersama.
      </div>
    </form>
  )
}
