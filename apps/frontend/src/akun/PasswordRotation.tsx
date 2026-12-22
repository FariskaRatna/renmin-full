import { useState, type FormEvent } from 'react'
import type { Account } from '../app/tipe'
import { Brand, Label } from '../app/KomponenKecil'

export default function PasswordRotation({ onComplete }: { onComplete: (a: Account) => void }) {
  const [current, setCurrent] = useState(''),
    [next, setNext] = useState(''),
    [confirm, setConfirm] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    if (next !== confirm) {
      setError('Konfirmasi password belum sama.')
      return
    }
    if (next.length < 14 || next.length > 256) {
      setError('Password baru harus 14–256 karakter.')
      return
    }
    setBusy(true)
    try {
      const csrf = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
      if (!csrf.ok) throw Error('Token CSRF tidak tersedia')
      const data: { csrfToken: string } = await csrf.json()
      const changed = await fetch('/api/v1/auth/change-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': data.csrfToken },
        body: JSON.stringify({ current, new: next }),
      })
      if (!changed.ok) throw Error('Password lama salah atau gagal mengubah password.')
      setCurrent('')
      setNext('')
      setConfirm('')
      const me = await fetch('/api/v1/auth/me', { cache: 'no-store', credentials: 'same-origin' })
      if (!me.ok) throw Error('Tidak bisa memverifikasi sesi baru.')
      onComplete(await me.json())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengubah password')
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
            Ruang kerja
            <br />
            <em>siap digunakan.</em>
          </h1>
          <p>Perbarui kata sandi Anda untuk melanjutkan.</p>
        </div>
        <div className="auth-hero-foot">
          <span>SIERA DELTA LIMA</span>
          <span>BagRenmin Densus 88 AT Polri</span>
        </div>
      </section>
      <section className="auth-pane">
        <div className="auth-form">
          <Label tone="amber">WAJIB · PERGANTIAN PASSWORD</Label>
          <h2>Amankan akun Anda</h2>
          <p>Buat kata sandi pribadi baru dengan minimal 14 karakter untuk melanjutkan.</p>
          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}
          <form onSubmit={submit}>
            <label>Password sementara</label>
            <input
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              required
            />
            <label>Password baru</label>
            <input
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              required
              minLength={14}
              maxLength={256}
            />
            <label>Konfirmasi password baru</label>
            <input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
            <button className="btn primary full" type="submit" disabled={busy}>
              {busy ? 'Memproses...' : 'Ganti Password & Lanjutkan'}
            </button>
          </form>
        </div>
      </section>
    </div>
  )
}
