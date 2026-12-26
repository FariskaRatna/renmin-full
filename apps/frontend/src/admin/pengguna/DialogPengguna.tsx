import type { RefObject, Dispatch, SetStateAction, FormEvent } from 'react'
import { FloatingToast } from '../../umum/UIFeedback'
import type { Mode, User, Paur, PaurMember, Tab, Draft, Grant, Role, Unit } from './tipe'
import { FormBuatPengguna } from './FormBuatPengguna'
import { TabProfil } from './TabProfil'
import { TabAkses } from './TabAkses'
import { TabPaur } from './TabPaur'
import { TabKeamanan } from './TabKeamanan'

export function DialogPengguna({
  modalRef,
  mode,
  current,
  busy,
  closeModal,
  paurChoices,
  paurOf,
  tab,
  setTab,
  setError,
  setMessage,
  setReason,
  setOtpReason,
  setAdminConfirm,
  error,
  message,
  createUser,
  create,
  setCreate,
  draft,
  setDraft,
  reason,
  updateGrant,
  safeRoles,
  units,
  paurDraft,
  setPaurDraft,
  otpSetting,
  setOtpSetting,
  otpReason,
  adminConfirm,
  saveProfile,
  saveAccess,
  savePaur,
  saveOTP,
}: {
  modalRef: RefObject<HTMLDivElement | null>
  mode: Mode
  current: User | undefined
  busy: boolean
  closeModal: () => void
  paurChoices: (u: User) => Paur[]
  paurOf: (id: string) => PaurMember | undefined
  tab: Tab
  setTab: Dispatch<SetStateAction<Tab>>
  setError: Dispatch<SetStateAction<string>>
  setMessage: Dispatch<SetStateAction<string>>
  setReason: Dispatch<SetStateAction<string>>
  setOtpReason: Dispatch<SetStateAction<string>>
  setAdminConfirm: Dispatch<SetStateAction<string>>
  error: string
  message: string
  createUser: (event: FormEvent<HTMLFormElement>) => Promise<void>
  create: { username: string; email: string; displayName: string; reason: string }
  setCreate: Dispatch<SetStateAction<{ username: string; email: string; displayName: string; reason: string }>>
  draft: Draft | null
  setDraft: Dispatch<SetStateAction<Draft | null>>
  reason: string
  updateGrant: (i: number, next: Partial<Grant>) => void
  safeRoles: Role[]
  units: Unit[]
  paurDraft: { paurKey: string; isHead: boolean }
  setPaurDraft: Dispatch<SetStateAction<{ paurKey: string; isHead: boolean }>>
  otpSetting: boolean
  setOtpSetting: Dispatch<SetStateAction<boolean>>
  otpReason: string
  adminConfirm: string
  saveProfile: () => Promise<void>
  saveAccess: () => Promise<void>
  savePaur: () => Promise<void>
  saveOTP: () => Promise<void>
}) {
  return (
    <div className="r2d3-backdrop">
      <div
        ref={modalRef}
        className="r2d3-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="r2d3-dialog-title"
        tabIndex={-1}
      >
        <header className="r2d3-dialog-head">
          <div>
            <span className="eyebrow">{mode.kind === 'create' ? 'AKUN BARU' : 'PENGATURAN AKUN'}</span>
            <h2 id="r2d3-dialog-title">
              {mode.kind === 'create' ? 'Tambah Pengguna' : current?.displayName || 'Edit Pengguna'}
            </h2>
            <p>
              {mode.kind === 'create'
                ? 'Password sementara hanya akan tampil satu kali.'
                : 'Simpan setiap bagian secara terpisah dengan alasan yang jelas.'}
            </p>
          </div>
          <button type="button" className="r2d3-close" aria-label="Tutup modal" disabled={busy} onClick={closeModal}>
            ✕
          </button>
        </header>
        {mode.kind === 'edit' && (
          <div className="r2d3-modal-tabs" role="tablist" aria-label="Pengaturan pengguna">
            {(
              [
                { key: 'profile', label: 'Informasi Akun' },
                { key: 'access', label: 'Role & Unit' },
                { key: 'security', label: 'Security & OTP' },
                ...(current && !current.protected && (paurChoices(current).length > 0 || paurOf(current.id))
                  ? [{ key: 'paur', label: 'Paur' }]
                  : []),
              ] as { key: Tab; label: string }[]
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                className={tab === t.key ? 'active' : ''}
                onClick={() => {
                  setTab(t.key)
                  setError('')
                  setMessage('')
                  setReason('')
                  setOtpReason('')
                  setAdminConfirm('')
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
        <div className="r2d3-dialog-body">
          {error && <FloatingToast message={error} kind="error" />}
          {message && <FloatingToast message={message} kind="success" />}
          {mode.kind === 'create' ? (
            <FormBuatPengguna createUser={createUser} create={create} setCreate={setCreate} />
          ) : current && draft ? (
            <>
              {current.protected && (
                <div className="rm-notice">
                  <strong>Superadmin terlindungi.</strong> Akun bootstrap tidak dapat diubah dari User Management. Nanti
                  data profil pribadi diatur dari My Profile (R2D4).
                </div>
              )}
              {tab === 'profile' && (
                <TabProfil
                  current={current}
                  busy={busy}
                  draft={draft}
                  setDraft={setDraft}
                  reason={reason}
                  setReason={setReason}
                />
              )}
              {tab === 'access' && (
                <TabAkses
                  current={current}
                  draft={draft}
                  busy={busy}
                  setDraft={setDraft}
                  updateGrant={updateGrant}
                  safeRoles={safeRoles}
                  units={units}
                  reason={reason}
                  setReason={setReason}
                />
              )}
              {tab === 'paur' && (
                <TabPaur
                  busy={busy}
                  paurDraft={paurDraft}
                  setPaurDraft={setPaurDraft}
                  paurChoices={paurChoices}
                  current={current}
                  units={units}
                  reason={reason}
                  setReason={setReason}
                />
              )}
              {tab === 'security' && (
                <TabKeamanan
                  current={current}
                  busy={busy}
                  otpSetting={otpSetting}
                  setOtpSetting={setOtpSetting}
                  otpReason={otpReason}
                  setOtpReason={setOtpReason}
                  adminConfirm={adminConfirm}
                  setAdminConfirm={setAdminConfirm}
                />
              )}
            </>
          ) : (
            <div className="r2d3-empty">Pengguna tidak ditemukan. Tutup modal dan muat ulang daftar.</div>
          )}
        </div>
        <footer className="r2d3-dialog-foot">
          <button type="button" className="btn" disabled={busy} onClick={closeModal}>
            Tutup
          </button>
          {mode.kind === 'create' ? (
            <button
              form="r2d3-create-form"
              type="submit"
              className="btn primary"
              disabled={busy || create.reason.trim().length < 8}
            >
              {busy ? 'Memproses...' : 'Buat Pengguna'}
            </button>
          ) : (
            current &&
            !current.protected && (
              <button
                type="button"
                className="btn primary"
                disabled={
                  busy ||
                  (tab === 'security'
                    ? current.otpEnabled === otpSetting || otpReason.trim().length < 8 || adminConfirm.length < 14
                    : reason.trim().length < 8)
                }
                onClick={() =>
                  void (tab === 'profile'
                    ? saveProfile()
                    : tab === 'access'
                      ? saveAccess()
                      : tab === 'paur'
                        ? savePaur()
                        : saveOTP())
                }
              >
                {busy
                  ? 'Menyimpan...'
                  : tab === 'profile'
                    ? 'Simpan Profil'
                    : tab === 'access'
                      ? 'Simpan Role & Unit'
                      : tab === 'paur'
                        ? 'Simpan Paur'
                        : 'Simpan Kebijakan OTP'}
              </button>
            )
          )}
        </footer>
      </div>
    </div>
  )
}
