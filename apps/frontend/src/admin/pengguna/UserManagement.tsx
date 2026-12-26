import { useState, useRef, useCallback, useEffect, useMemo, type FormEvent } from 'react'
import { FloatingToast } from '../../umum/UIFeedback'
import type { User, Unit, Role, Audit, Mode, Tab, Draft, Paur, PaurMember, Grant } from './tipe'
import { emptyCreate, PAGE_SIZE } from './konstanta'
import { request, apiPath } from './api'
import { useModalFocus } from './useModalFocus'
import { draftOf } from './format'
import { DaftarPengguna } from './DaftarPengguna'
import { RiwayatAudit } from './RiwayatAudit'
import { DialogPengguna } from './DialogPengguna'
import { DialogSandi } from './DialogSandi'

export default function UserManagement() {
  const [users, setUsers] = useState<User[]>([]),
    [units, setUnits] = useState<Unit[]>([]),
    [roles, setRoles] = useState<Role[]>([]),
    [audit, setAudit] = useState<Audit[]>([])
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('')
  const [query, setQuery] = useState(''),
    [unitFilter, setUnitFilter] = useState('all'),
    [statusFilter, setStatusFilter] = useState('all'),
    [otpFilter, setOtpFilter] = useState('all'),
    [page, setPage] = useState(1)
  const [mode, setMode] = useState<Mode | null>(null),
    [tab, setTab] = useState<Tab>('profile')
  const [create, setCreate] = useState(emptyCreate),
    [draft, setDraft] = useState<Draft | null>(null),
    [reason, setReason] = useState('')
  const [otpSetting, setOtpSetting] = useState(true),
    [otpReason, setOtpReason] = useState(''),
    [adminConfirm, setAdminConfirm] = useState('')
  const [secret, setSecret] = useState<{ username: string; password: string } | null>(null)
  const [auditOpen, setAuditOpen] = useState(false)
  const [paurs, setPaurs] = useState<Paur[]>([]),
    [paurMembers, setPaurMembers] = useState<PaurMember[]>([])
  const [paurDraft, setPaurDraft] = useState<{ paurKey: string; isHead: boolean }>({ paurKey: '', isHead: false })
  const latestMode = useRef<Mode | null>(null)
  latestMode.current = mode
  const refresh = useCallback(async () => {
    const [ud, unitData, roleData, ad] = await Promise.all([
      request<{ users: User[] }>(`${apiPath}/users`),
      request<{ units: Unit[] }>(`${apiPath}/units`),
      request<{ roles: Role[] }>(`${apiPath}/roles`),
      request<{ events: Audit[] }>(`${apiPath}/audit`),
    ])
    setUsers(ud.users)
    setUnits(unitData.units)
    setRoles(roleData.roles)
    setAudit(ad.events)
    try {
      const pd = await request<{ items: Paur[]; members: PaurMember[] }>(`${apiPath}/paur`)
      setPaurs(pd.items)
      setPaurMembers(pd.members)
    } catch {
      setPaurs([])
      setPaurMembers([])
    }
    return ud.users
  }, [])
  useEffect(() => {
    let mounted = true
    void refresh()
      .catch((e) => {
        if (mounted) setError(e instanceof Error ? e.message : 'Gagal memuat pengguna')
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [refresh])
  const current = mode?.kind === 'edit' ? users.find((u) => u.id === mode.id) : undefined
  const safeRoles = useMemo(
    () =>
      roles.filter(
        (r) =>
          r.active &&
          r.key !== 'superadmin' &&
          !r.permissions.some((p) => p.startsWith('identity.') || p.startsWith('audit.')),
      ),
    [roles],
  )
  const filtered = useMemo(
    () =>
      users.filter((u) => {
        const haystack =
          `${u.username} ${u.displayName} ${u.email} ${u.grants.map((g) => g.roleKey).join(' ')}`.toLocaleLowerCase(
            'id-ID',
          )
        if (!haystack.includes(query.trim().toLocaleLowerCase('id-ID'))) return false
        if (unitFilter !== 'all' && !u.grants.some((g) => g.unitKey === unitFilter) && u.primaryUnit !== unitFilter)
          return false
        if ((statusFilter === 'active' && !u.active) || (statusFilter === 'inactive' && u.active)) return false
        if (
          (otpFilter === 'on' && !(u.protected || u.otpEnabled)) ||
          (otpFilter === 'off' && (u.protected || u.otpEnabled))
        )
          return false
        return true
      }),
    [users, query, unitFilter, statusFilter, otpFilter],
  )
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)),
    safePage = Math.min(page, totalPages)
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  const closeModal = useCallback(() => {
    if (busy) return
    setMode(null)
    setDraft(null)
    setCreate(emptyCreate)
    setReason('')
    setOtpReason('')
    setAdminConfirm('')
    setError('')
  }, [busy])
  const modalRef = useModalFocus(mode !== null, closeModal)
  const secretRef = useModalFocus(secret !== null, () => setSecret(null))
  function openCreate() {
    setError('')
    setMessage('')
    setCreate(emptyCreate)
    setReason('')
    setMode({ kind: 'create' })
    setTab('profile')
  }
  const paurOf = (id: string) => paurMembers.find((m) => m.userId === id)
  const paurChoices = (u: User) =>
    paurs.filter((p) => u.primaryUnit === p.unit || u.grants.some((g) => g.unitKey === p.unit))
  function openEdit(u: User, t: Tab = 'profile') {
    setError('')
    setMessage('')
    setMode({ kind: 'edit', id: u.id })
    setTab(t)
    setDraft(draftOf(u))
    {
      const m = paurMembers.find((x) => x.userId === u.id)
      setPaurDraft({ paurKey: m?.paurKey ?? '', isHead: m?.isHead ?? false })
    }
    setOtpSetting(u.protected ? true : u.otpEnabled)
    setReason('')
    setOtpReason('')
    setAdminConfirm('')
  }
  function updateGrant(i: number, next: Partial<Grant>) {
    setDraft((d) => (d ? { ...d, grants: d.grants.map((g, j) => (i === j ? { ...g, ...next } : g)) } : d))
  }
  async function afterUpdate(id: string, notify: string) {
    const all = await refresh()
    const changed = all.find((u) => u.id === id)
    if (changed && latestMode.current?.kind === 'edit' && latestMode.current.id === id) {
      setDraft(draftOf(changed))
      setOtpSetting(changed.protected ? true : changed.otpEnabled)
    }
    setReason('')
    setOtpReason('')
    setAdminConfirm('')
    setMessage(notify)
  }
  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const payload = {
        ...create,
        username: create.username.trim().toLowerCase(),
        email: create.email.trim().toLowerCase(),
        displayName: create.displayName.trim(),
        reason: create.reason.trim(),
      }
      const res = await request<{ id: string; temporaryPassword: string }>(`${apiPath}/users`, 'POST', payload)
      await refresh().catch(() => {})
      setMode(null)
      setDraft(null)
      setCreate(emptyCreate)
      setSecret({ username: payload.username, password: res.temporaryPassword })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal membuat user')
    } finally {
      setBusy(false)
    }
  }
  async function saveProfile() {
    if (!current || !draft || current.protected || busy) return
    if (reason.trim().length < 8) {
      setError('Alasan perubahan minimal 8 karakter.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await request(`${apiPath}/users/${current.id}`, 'PATCH', {
        email: draft.email.trim().toLowerCase(),
        displayName: draft.displayName.trim(),
        active: draft.active,
        version: draft.version,
        reason: reason.trim(),
      })
      await afterUpdate(current.id, 'Profil tersimpan. Sesi pengguna terdampak telah dicabut.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan profil')
    } finally {
      setBusy(false)
    }
  }
  async function saveAccess() {
    if (!current || !draft || current.protected || busy) return
    if (reason.trim().length < 8) {
      setError('Alasan perubahan minimal 8 karakter.')
      return
    }
    if (draft.grants.some((g) => !g.roleKey || !g.unitKey)) {
      setError('Role dan unit pada setiap assignment wajib diisi.')
      return
    }
    if (draft.grants.length > 30) {
      setError('Maksimum 30 assignment per pengguna.')
      return
    }
    if (draft.grants.length > 0 && !draft.primaryUnit) {
      setError('Pilih unit utama dari assignment yang ada.')
      return
    }
    if (draft.grants.length === 0 && draft.primaryUnit) {
      setError('Kosongkan unit utama jika tidak memiliki assignment.')
      return
    }
    if (draft.grants.length > 0 && !draft.grants.some((g) => g.unitKey === draft.primaryUnit)) {
      setError('Unit utama harus cocok dengan salah satu assignment.')
      return
    }
    if (new Set(draft.grants.map((g) => `${g.unitKey}:${g.roleKey}`)).size !== draft.grants.length) {
      setError('Role yang sama pada unit yang sama tidak boleh diduplikasi.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await request(`${apiPath}/users/${current.id}/access`, 'PUT', {
        version: draft.version,
        reason: reason.trim(),
        primaryUnit: draft.primaryUnit,
        grants: draft.grants,
      })
      await afterUpdate(current.id, 'Role dan cakupan akses berhasil disimpan. Sesi lama dicabut.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan assignment')
    } finally {
      setBusy(false)
    }
  }
  async function saveOTP() {
    if (!current || current.protected || busy) return
    if (current.otpEnabled === otpSetting) return
    if (otpReason.trim().length < 8 || adminConfirm.length < 14) {
      setError('Alasan minimal 8 karakter dan konfirmasi password Superadmin wajib.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await request(`${apiPath}/users/${current.id}/otp`, 'PATCH', {
        enabled: otpSetting,
        version: current.version,
        reason: otpReason.trim(),
        confirmPassword: adminConfirm,
      })
      await afterUpdate(current.id, 'Kebijakan OTP tersimpan, session dan challenge pengguna dicabut.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan OTP')
    } finally {
      setBusy(false)
    }
  }
  async function savePaur() {
    if (!current || current.protected || busy) return
    if (reason.trim().length < 8) {
      setError('Alasan perubahan minimal 8 karakter.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await request(`${apiPath}/users/${current.id}/paur`, 'PUT', {
        paurKey: paurDraft.paurKey || null,
        isHead: paurDraft.paurKey ? paurDraft.isHead : false,
        reason: reason.trim(),
      })
      await afterUpdate(
        current.id,
        paurDraft.paurKey ? 'Keanggotaan Paur tersimpan.' : 'Pengguna dikeluarkan dari Paur.',
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan Paur')
    } finally {
      setBusy(false)
    }
  }
  const verifiedUnitCount = users.filter((u) => u.grants.length > 0).length
  return (
    <div className="rm-root um-root r2d3-root">
      <div className="r2d3-title-row">
        <div className="page-heading">
          <span className="eyebrow">IDENTITY & ACCESS · R2D3</span>
          <h1>User Management</h1>
          <p>Kelola akun, role per unit, dan kebijakan OTP melalui tabel dan modal. Semua data berasal dari Go API.</p>
        </div>
        <button type="button" className="btn primary r2d3-add" disabled={loading} onClick={openCreate}>
          ＋ Tambah Pengguna
        </button>
      </div>
      <div className="r2d3-stats" aria-label="Ringkasan pengguna">
        <div className="panel r2d3-stat">
          <small>Akun dalam daftar (maks. 500)</small>
          <strong>{users.length}</strong>
        </div>
        <div className="panel r2d3-stat">
          <small>Akun aktif</small>
          <strong>{users.filter((u) => u.active).length}</strong>
        </div>
        <div className="panel r2d3-stat">
          <small>Sudah punya role unit</small>
          <strong>{verifiedUnitCount}</strong>
        </div>
        <div className="panel r2d3-stat">
          <small>OTP aktif</small>
          <strong>{users.filter((u) => u.protected || u.otpEnabled).length}</strong>
        </div>
      </div>
      <div className="rm-notice">
        <strong>Keamanan:</strong> Superadmin hanya mengelola pengguna dan role. Akun Superadmin dilindungi dan OTP
        selalu ON. Unit dan role tidak otomatis membuka dokumen; Go API menerapkan RBAC + ABAC per objek.
      </div>
      {message && <FloatingToast message={message} kind="success" />}
      {error && !mode && (
        <div className="rm-alert" role="alert">
          {error}
        </div>
      )}
      <DaftarPengguna
        filtered={filtered}
        users={users}
        loading={loading}
        busy={busy}
        setLoading={setLoading}
        setError={setError}
        refresh={refresh}
        query={query}
        setQuery={setQuery}
        setPage={setPage}
        unitFilter={unitFilter}
        setUnitFilter={setUnitFilter}
        units={units}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        otpFilter={otpFilter}
        setOtpFilter={setOtpFilter}
        visible={visible}
        roles={roles}
        paurOf={paurOf}
        paurs={paurs}
        openEdit={openEdit}
        safePage={safePage}
        totalPages={totalPages}
      />
      <RiwayatAudit auditOpen={auditOpen} setAuditOpen={setAuditOpen} audit={audit} />
      {mode && (
        <DialogPengguna
          modalRef={modalRef}
          mode={mode}
          current={current}
          busy={busy}
          closeModal={closeModal}
          paurChoices={paurChoices}
          paurOf={paurOf}
          tab={tab}
          setTab={setTab}
          setError={setError}
          setMessage={setMessage}
          setReason={setReason}
          setOtpReason={setOtpReason}
          setAdminConfirm={setAdminConfirm}
          error={error}
          message={message}
          createUser={createUser}
          create={create}
          setCreate={setCreate}
          draft={draft}
          setDraft={setDraft}
          reason={reason}
          updateGrant={updateGrant}
          safeRoles={safeRoles}
          units={units}
          paurDraft={paurDraft}
          setPaurDraft={setPaurDraft}
          otpSetting={otpSetting}
          setOtpSetting={setOtpSetting}
          otpReason={otpReason}
          adminConfirm={adminConfirm}
          saveProfile={saveProfile}
          saveAccess={saveAccess}
          savePaur={savePaur}
          saveOTP={saveOTP}
        />
      )}
      {secret && <DialogSandi secretRef={secretRef} secret={secret} setSecret={setSecret} setMessage={setMessage} />}
    </div>
  )
}
