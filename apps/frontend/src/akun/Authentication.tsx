import { useEffect, useState, type FormEvent } from 'react'
import LocalCaptcha, { solveCaptcha, type CaptchaProof } from './LocalCaptcha'
import { Icon } from '../app/Icon'
import type { Account } from '../app/tipe'
import { Brand } from '../app/KomponenKecil'

class CaptchaRejected extends Error {
  constructor() {
    super('CAPTCHA kedaluwarsa atau sudah dipakai. Verifikasi lagi.')
  }
}

export default function Authentication({ onAuthenticated }: { onAuthenticated: (account: Account) => void }) {
  const [stage, setStage] = useState<'loading' | 'credentials' | 'otp'>('loading')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [otp, setOtp] = useState('')
  const [challenge, setChallenge] = useState('')
  const [captchaProof, setCaptchaProof] = useState<CaptchaProof | null>(null)
  const [captchaKey, setCaptchaKey] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [setup, setSetup] = useState<{ hasSuperadmin: boolean; smtpConfigured: boolean } | null>(null)
  useEffect(() => {
    fetch('/api/v1/auth/bootstrap-status', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw Error('Service unavailable')
        return r.json()
      })
      .then(setSetup)
      .catch(() => setError('Layanan belum tersedia. Silakan coba kembali.'))
    fetch('/api/v1/auth/me', { cache: 'no-store', credentials: 'same-origin' })
      .then(async (r) => {
        if (r.ok) {
          onAuthenticated(await r.json())
        } else {
          setStage('credentials')
        }
      })
      .catch(() => setStage('credentials'))
  }, [onAuthenticated])
  async function post(path: string, payload: unknown) {
    const csrfRes = await fetch('/api/v1/auth/csrf', { cache: 'no-store', credentials: 'same-origin' })
    if (!csrfRes.ok) throw new Error('Tidak dapat memulai sesi aman.')
    const csrf: { csrfToken: string } = await csrfRes.json()
    const response = await fetch(`/api/v1/auth/${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf.csrfToken },
      body: JSON.stringify(payload),
    })
    if (!response.ok) {
      if (response.status === 429) throw new Error('Terlalu banyak percobaan. Coba lagi setelah 15 menit.')
      if (response.status === 503)
        throw new Error('Layanan email OTP belum siap. Hubungi administrator untuk konfigurasi SMTP.')
      if (response.status === 403) {
        const code = await response
          .json()
          .then((b: { error?: string }) => b.error ?? '')
          .catch(() => '')
        if (code === 'csrf_invalid')
          throw new Error('Sesi keamanan ditolak server. Muat ulang halaman (F5) lalu coba lagi.')
        if (path === 'login' && code === 'captcha_invalid') throw new CaptchaRejected()
        throw new Error(
          path === 'login'
            ? 'Verifikasi keamanan ditolak. Muat ulang halaman lalu coba lagi.'
            : 'Sesi verifikasi kedaluwarsa. Ulangi login.',
        )
      }
      throw new Error(
        path === 'login' ? 'Username atau password tidak sesuai.' : 'Kode OTP tidak valid atau kedaluwarsa.',
      )
    }
    return response.json()
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (stage === 'credentials') {
        if (!captchaProof) throw new Error('Selesaikan verifikasi sebelum masuk.')
        type LoginResult = { challenge?: string; otpRequired?: boolean; authenticated?: boolean }
        let res: LoginResult
        try {
          res = await post('login', { username, password, captcha: captchaProof })
        } catch (err) {
          if (!(err instanceof CaptchaRejected)) throw err
          const fresh = await solveCaptcha()
          if (!fresh) throw new Error('Verifikasi keamanan gagal. Coba lagi.')
          res = await post('login', { username, password, captcha: fresh.proof }).catch((e) => {
            throw e instanceof CaptchaRejected
              ? new Error('Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.')
              : e
          })
        }
        setPassword('')
        setCaptchaProof(null)
        setCaptchaKey((k) => k + 1)
        if (res.authenticated && res.otpRequired === false) {
          const me = await fetch('/api/v1/auth/me', { cache: 'no-store', credentials: 'same-origin' })
          if (!me.ok) throw new Error('Sesi belum dapat diverifikasi.')
          onAuthenticated(await me.json())
          return
        }
        if (!res.challenge) throw new Error('Server tidak mengembalikan challenge OTP.')
        setChallenge(res.challenge)
        setStage('otp')
        setOtp('')
      } else if (stage === 'otp') {
        await post('verify-otp', { challenge, code: otp })
        const who = await fetch('/api/v1/auth/me', { credentials: 'same-origin', cache: 'no-store' })
        if (!who.ok) throw new Error('Sesi belum dapat diverifikasi.')
        onAuthenticated(await who.json())
      }
    } catch (e) {
      if (stage === 'credentials') {
        setCaptchaProof(null)
        setCaptchaKey((k) => k + 1)
      }
      setError(e instanceof Error ? e.message : 'Permintaan gagal. Silakan coba lagi.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="auth-shell" style={{ minHeight: '100vh' }}>
      <section className="auth-hero">
        <div className="auth-hero-top">
          <Brand />
          <span className="auth-unit-mark">PORTAL INTERNAL</span>
        </div>
        <div className="auth-hero-content">
          <span className="hero-eyebrow">BAGRENMIN DENSUS 88 AT POLRI</span>
          <h1>
            One Workspace.
            <br />
            <em>Full Visibility.</em>
          </h1>
        </div>
        <div className="auth-hero-foot">
          <span>SIERA DELTA LIMA</span>
          <span>BagRenmin Densus 88 AT Polri</span>
        </div>
      </section>
      <section className="auth-pane">
        <div className="auth-form">
          <span className="auth-form-eyebrow">PORTAL PERSONEL</span>
          <h2>{stage === 'otp' ? 'Verifikasi akun' : 'Selamat datang'}</h2>
          <p>
            {stage === 'otp'
              ? 'Masukkan kode enam digit yang dikirim ke email Anda. Kode berlaku lima menit.'
              : 'Masuk untuk mengakses ruang kerja BagRenmin.'}
          </p>
          {setup && !setup.hasSuperadmin && (
            <div className="auth-preview-info">
              <Icon name="info" size={17} />
              <span>Akun pengelola belum tersedia. Hubungi administrator.</span>
            </div>
          )}
          {setup && !setup.smtpConfigured && (
            <div className="auth-preview-info">
              <Icon name="mail" size={17} />
              <span>Verifikasi email belum tersedia. Hubungi administrator.</span>
            </div>
          )}
          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}
          {stage === 'loading' ? (
            <p>Menyiapkan halaman masuk...</p>
          ) : (
            <form onSubmit={submit}>
              {stage === 'credentials' ? (
                <>
                  <label htmlFor="sdl-username">Username atau email</label>
                  <input
                    id="sdl-username"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    maxLength={254}
                    placeholder="Username atau email"
                  />
                  <label htmlFor="sdl-password">Password</label>
                  <input
                    id="sdl-password"
                    autoComplete="current-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    maxLength={256}
                    placeholder="Masukkan password"
                  />
                  <LocalCaptcha key={captchaKey} onVerified={setCaptchaProof} />
                </>
              ) : (
                <>
                  <label htmlFor="sdl-otp">Kode OTP 6 digit</label>
                  <input
                    id="sdl-otp"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    autoComplete="one-time-code"
                    required
                    placeholder="000000"
                    maxLength={6}
                    className="otp-code"
                  />
                </>
              )}
              <button
                className="btn primary full"
                type="submit"
                disabled={busy || (stage === 'otp' && otp.length !== 6) || (stage === 'credentials' && !captchaProof)}
              >
                <Icon name={stage === 'credentials' ? 'lock' : 'mail'} size={16} />
                {busy ? 'Memproses...' : stage === 'credentials' ? 'Masuk' : 'Verifikasi & Masuk'}
              </button>
            </form>
          )}
          {stage === 'otp' && (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                setStage('credentials')
                setChallenge('')
                setOtp('')
                setError('')
              }}
            >
              <Icon name="back" size={16} /> Kembali ke login
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
