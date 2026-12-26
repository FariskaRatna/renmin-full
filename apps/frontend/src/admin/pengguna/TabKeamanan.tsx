import type { Dispatch, SetStateAction } from 'react'
import type { User } from './tipe'

export function TabKeamanan({
  current,
  busy,
  otpSetting,
  setOtpSetting,
  otpReason,
  setOtpReason,
  adminConfirm,
  setAdminConfirm,
}: {
  current: User
  busy: boolean
  otpSetting: boolean
  setOtpSetting: Dispatch<SetStateAction<boolean>>
  otpReason: string
  setOtpReason: Dispatch<SetStateAction<string>>
  adminConfirm: string
  setAdminConfirm: Dispatch<SetStateAction<string>>
}) {
  return (
    <div className="r2d3-form">
      <label className="r2d3-account-switch">
        <span>
          <strong>OTP saat login</strong>
          <small>
            {current.protected
              ? 'Superadmin selalu wajib OTP'
              : 'Default ON. Superadmin dapat mengubah kebijakan pengguna lain.'}
          </small>
        </span>
        <input
          role="switch"
          type="checkbox"
          disabled={busy || current.protected}
          checked={current.protected ? true : otpSetting}
          onChange={(e) => setOtpSetting(e.target.checked)}
        />
      </label>
      {!current.protected && (
        <>
          <label className="r2d3-reason">
            Alasan perubahan OTP *
            <textarea
              className="rm-input"
              rows={2}
              minLength={8}
              maxLength={500}
              value={otpReason}
              onChange={(e) => setOtpReason(e.target.value)}
            />
          </label>
          <label>
            Password Superadmin untuk konfirmasi *
            <input
              className="rm-input"
              type="password"
              autoComplete="current-password"
              value={adminConfirm}
              onChange={(e) => setAdminConfirm(e.target.value)}
            />
          </label>
          <p className="r2d3-helper">
            Mengubah OTP mencabut session dan challenge login pengguna yang terdampak. CAPTCHA tetap wajib.
          </p>
        </>
      )}
    </div>
  )
}
