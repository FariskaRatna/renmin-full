import { useState, useRef, useCallback, useEffect, type FormEvent, useMemo } from 'react'
import { usePaged, Pager } from '../../umum/Pagination'
import type {
  Tab,
  ViewItem,
  Section,
  LinkableLetter,
  DispositionOption,
  Attachment,
  Directive,
  SendForm,
  DraftStatus,
  Sheet,
  Saringan,
} from './tipe'
import { initialForm, formKey, sheetPayload, blankSheet } from './format'
import { api } from './api'
import { maxUpload, fallbackSectionLabel, sectionKindCap } from './konstanta'
import { FormArahan } from './FormArahan'
import { DaftarArahan } from './DaftarArahan'
import { DialogHapusDraft } from './DialogHapusDraft'
import { DialogDetailArahan } from './DialogDetailArahan'
import { DialogPratinjau } from './DialogPratinjau'
import { PemantauanArahan } from './PemantauanArahan'
import '../Directives.css'

export default function Directives({
  onNotificationChange,
  initialID,
  saringan,
  onSaringan,
}: {
  onNotificationChange?: () => void
  initialID?: string
  saringan?: Saringan
  onSaringan?: (s?: Saringan) => void
}) {
  const [canIssue, setCanIssue] = useState(false),
    [tab, setTab] = useState<Tab>(saringan ? 'pantau' : 'list')
  const [items, setItems] = useState<ViewItem[]>([]),
    [sectionList, setSectionList] = useState<Section[]>([]),
    [letters, setLetters] = useState<LinkableLetter[]>([]),
    [dispositionOptions, setDispositionOptions] = useState<DispositionOption[]>([])
  const [draftFiles, setDraftFiles] = useState<Attachment[]>([]),
    [detailFiles, setDetailFiles] = useState<Attachment[]>([])
  const [uploadPercent, setUploadPercent] = useState<number | null>(null),
    [uploadBusy, setUploadBusy] = useState(false),
    [preview, setPreview] = useState<{ url: string; name: string; mime: string } | null>(null)
  const [detailDirection, setDetailDirection] = useState<'received' | 'sent'>('received')
  const previewRef = useRef<string | null>(null)
  const [detail, setDetail] = useState<Directive | null>(null),
    [form, setForm] = useState<SendForm>(initialForm)
  const [letterPickerOpen, setLetterPickerOpen] = useState(false),
    [letterQuery, setLetterQuery] = useState('')
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true)
  const [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [deleteConfirm, setDeleteConfirm] = useState(false)
  const [draftReady, setDraftReady] = useState(false),
    [draftStatus, setDraftStatus] = useState<DraftStatus>('loading'),
    [savedAt, setSavedAt] = useState<string | null>(null)
  const formRef = useRef<SendForm>(form),
    revisionRef = useRef(0),
    savedKeyRef = useRef(formKey(form)),
    savePendingRef = useRef<Promise<boolean> | null>(null)
  const flash = (s: string) => {
    setMessage(s)
    setError('')
  }
  const reload = useCallback(async (_mode: Tab = 'list', withSpinner = true) => {
    if (withSpinner) setLoading(true)
    try {
      const [meta, received] = await Promise.all([
        api<{ canIssue: boolean }>('/meta'),
        api<{ items: Directive[] }>('/inbox'),
      ])
      const sent = meta.canIssue ? await api<{ items: Directive[] }>('/sent') : { items: [] as Directive[] }
      const plain = (x: Directive) => !x.incomingId
      const all: ViewItem[] = [
        ...(received.items || []).filter(plain).map((x) => ({ ...x, direction: 'received' as const })),
        ...(sent.items || []).filter(plain).map((x) => ({ ...x, direction: 'sent' as const })),
      ]
      all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      setCanIssue(meta.canIssue)
      setItems(all)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat data.')
      if (withSpinner) setItems([])
    } finally {
      if (withSpinner) setLoading(false)
    }
  }, [])
  useEffect(() => {
    void reload('list')
  }, [tab, reload])
  useEffect(() => {
    if (tab !== 'list') return
    const timer = window.setInterval(() => {
      void reload('list', false)
    }, 30000)
    return () => window.clearInterval(timer)
  }, [tab, reload])
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    },
    [],
  )
  // URL menentukan tab Pemantauan, supaya tombol Kembali browser bekerja.
  useEffect(() => {
    setTab((t) => (saringan ? 'pantau' : t === 'pantau' ? 'list' : t))
  }, [saringan])
  const openedInitial = useRef(false)
  useEffect(() => {
    if (!initialID || openedInitial.current) return
    const item = items.find((x) => x.id === initialID)
    if (!item) return
    openedInitial.current = true
    void open(item)
  }, [initialID, items])
  async function loadDraftFiles() {
    const result = await api<{ items: Attachment[] }>('/draft/attachments')
    setDraftFiles(result.items || [])
  }
  async function getDetailFiles(id: string) {
    const result = await api<{ items: Attachment[] }>(`/${id}/attachments`)
    setDetailFiles(result.items || [])
  }
  async function showFile(file: Attachment) {
    try {
      setBusy(true)
      const response = await fetch(`/api/v1/leadership/directives/attachments/${file.id}/download`, {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!response.ok) throw new Error('Lampiran tidak tersedia atau akses ditolak.')
      const blob = await response.blob(),
        url = URL.createObjectURL(blob)
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
      previewRef.current = url
      setPreview({ url, name: file.name, mime: file.mime })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal membuka lampiran.')
    } finally {
      setBusy(false)
    }
  }
  async function uploadFile(file: File) {
    if (uploadBusy || busy) return
    if (draftFiles.length >= 5) {
      setError('Maksimal 5 lampiran untuk satu arahan.')
      return
    }
    if (!file.size || file.size > maxUpload) {
      setError('Ukuran maksimal setiap file 100 MB.')
      return
    }
    const ext = file.name.toLowerCase().split('.').pop()
    if (!['jpg', 'jpeg', 'png', 'pdf'].includes(ext || '')) {
      setError('Lampiran hanya JPG, PNG, atau PDF.')
      return
    }
    setUploadBusy(true)
    setUploadPercent(0)
    setError('')
    try {
      if (!(await flushDraft(true))) return
      const csrf = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
      if (!csrf.ok) throw new Error('Sesi keamanan tidak tersedia.')
      const token: { csrfToken: string } = await csrf.json()
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('POST', '/api/v1/leadership/directives/draft/attachments')
        xhr.withCredentials = true
        xhr.setRequestHeader('X-CSRF-Token', token.csrfToken)
        xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name))
        xhr.setRequestHeader('Content-Type', 'application/octet-stream')
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) setUploadPercent(Math.min(99, Math.round((ev.loaded / ev.total) * 100)))
        }
        xhr.onload = () =>
          xhr.status === 201
            ? resolve()
            : reject(
                new Error(
                  xhr.status === 413
                    ? 'File melebihi 100 MB.'
                    : xhr.status === 409
                      ? 'Draft berubah atau sudah mencapai batas lampiran.'
                      : 'Upload gagal. Periksa format berkas.',
                ),
              )
        xhr.onerror = () => reject(new Error('Koneksi terputus saat upload.'))
        xhr.send(file)
      })
      await loadDraftFiles()
      setUploadPercent(100)
      flash('Lampiran berhasil disimpan ke draft.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan lampiran.')
    } finally {
      setUploadBusy(false)
      setUploadPercent(null)
    }
  }
  async function removeFile(id: string) {
    if (busy || uploadBusy) return
    try {
      setBusy(true)
      await api(`/draft/attachments/${id}`, 'DELETE')
      await loadDraftFiles()
      flash('Lampiran dihapus dari draft.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menghapus lampiran.')
    } finally {
      setBusy(false)
    }
  }

  async function loadDraft() {
    setDraftReady(false)
    setDraftStatus('loading')
    try {
      const [sectionRes, letterRes, draftRes, optionRes] = await Promise.all([
        api<{ items: Section[] }>('/sections'),
        api<{ items: LinkableLetter[] }>('/letters'),
        api<{ draft: (Omit<SendForm, 'sheet'> & { sheet?: Sheet }) | null; revision?: number; updatedAt?: string }>(
          '/draft',
        ),
        api<{ items: DispositionOption[] }>('/disposition-options'),
      ])
      const bagian = sectionRes.items || []
      setSectionList(bagian)
      const opsi = optionRes.items || []
      setDispositionOptions(opsi)
      const knownOption = new Set(opsi.map((o) => o.code))
      const suratList = letterRes.items || []
      setLetters(suratList)
      const old = draftRes.draft
      const known = new Set(bagian.map((s) => s.key))
      const restore: SendForm = old
        ? {
            title: old.title || '',
            body: old.body || '',
            kind: old.kind || 'umum',
            priority: ['biasa', 'penting', 'kilat'].includes(old.priority) ? old.priority : 'biasa',
            dueAt: old.dueAt || '',
            recipients: [],
            sections: Array.isArray(old.sections) ? old.sections.filter((k) => known.has(k)) : [],
            incomingId: null,
            sheet: old.sheet
              ? {
                  ...sheetPayload({ ...blankSheet(), ...old.sheet }),
                  dispositions: (old.sheet.dispositions || []).filter((c) => knownOption.has(c)),
                }
              : blankSheet(),
          }
        : initialForm()
      const droppedPeople = old && Array.isArray(old.recipients) ? old.recipients.length : 0
      formRef.current = restore
      setForm(restore)
      savedKeyRef.current = formKey(restore)
      revisionRef.current = draftRes.revision || 0
      setSavedAt(draftRes.updatedAt || null)
      await loadDraftFiles()
      setDraftStatus(old ? 'saved' : 'empty')
      setDraftReady(true)
      setLetterPickerOpen(false)
      if (droppedPeople > 0)
        flash(
          `Draft terakhir dipulihkan. ${droppedPeople} staf yang dipilih per orang dilepas — arahan kini ditujukan ke bagian.`,
        )
      else if (old) flash('Draft terakhir dipulihkan.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat draft.')
      setDraftStatus('error')
    }
  }
  function changeForm(patch: Partial<SendForm>) {
    const next = { ...formRef.current, ...patch }
    formRef.current = next
    setForm(next)
    setDraftStatus('dirty')
    setMessage('')
  }
  async function flushDraft(force = false): Promise<boolean> {
    if (!draftReady) return false
    if (savePendingRef.current) {
      await savePendingRef.current
    }
    if (formKey(formRef.current) === savedKeyRef.current && (!force || revisionRef.current > 0)) return true
    const snapshot = {
      ...formRef.current,
      recipients: [...formRef.current.recipients],
      sections: [...formRef.current.sections],
      sheet: sheetPayload(formRef.current.sheet),
    }
    const signature = formKey(snapshot)
    const work = (async () => {
      try {
        setDraftStatus('saving')
        const response = await api<{ revision: number; updatedAt: string }>('/draft', 'PUT', {
          ...snapshot,
          incomingId: null,
          sheet: undefined,
          revision: revisionRef.current,
        })
        revisionRef.current = response.revision
        savedKeyRef.current = signature
        setSavedAt(response.updatedAt)
        setDraftStatus(formKey(formRef.current) === signature ? 'saved' : 'dirty')
        return true
      } catch (e) {
        setDraftStatus(e instanceof Error && e.message.includes('sesi lain') ? 'conflict' : 'error')
        setError(e instanceof Error ? e.message : 'Draft belum tersimpan.')
        return false
      }
    })()
    savePendingRef.current = work
    const ok = await work
    if (savePendingRef.current === work) savePendingRef.current = null
    if (!ok) return false
    if (formKey(formRef.current) !== savedKeyRef.current) return flushDraft()
    return true
  }
  useEffect(() => {
    if (tab !== 'create' || !draftReady || busy || formKey(form) === savedKeyRef.current) return
    const timer = window.setTimeout(() => {
      void flushDraft()
    }, 800)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, tab, draftReady, busy])
  useEffect(() => {
    if (tab !== 'create' || !draftReady) return
    const warn = (event: BeforeUnloadEvent) => {
      if (formKey(formRef.current) !== savedKeyRef.current) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    const background = () => {
      if (document.visibilityState === 'hidden' && formKey(formRef.current) !== savedKeyRef.current) {
        void flushDraft()
      }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('visibilitychange', background)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('visibilitychange', background)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, draftReady])

  async function switchTo(next: Tab) {
    if (busy || uploadBusy || next === tab) return
    if (
      tab === 'create' &&
      draftReady &&
      draftStatus !== 'conflict' &&
      formKey(formRef.current) !== savedKeyRef.current
    ) {
      const ok = await flushDraft()
      if (!ok) return
    }
    setMessage('')
    setError('')
    setDetail(null)
    setDeleteConfirm(false)
    if (next === 'create') {
      if (!canIssue) return
      setTab(next)
      await loadDraft()
    } else setTab(next)
  }
  async function pilihTab(next: Tab) {
    if (next === 'pantau') {
      if (tab === 'create') await switchTo('list')
      if (formKey(formRef.current) !== savedKeyRef.current) return
      onSaringan?.('semua')
      return
    }
    await switchTo(next)
    if (saringan) onSaringan?.(undefined)
  }
  async function open(item: Pick<ViewItem, 'id' | 'direction'>) {
    try {
      setBusy(true)
      setDetailDirection(item.direction)
      setDetailFiles([])
      let record = await api<Directive>('/' + item.id)
      setDetail(record)
      await getDetailFiles(item.id)
      if (item.direction === 'received' && !record.myReadAt) {
        await api('/' + item.id + '/read', 'POST')
        record = await api<Directive>('/' + item.id)
        setDetail(record)
        onNotificationChange?.()
        void reload('list', false)
      }
      if (item.direction === 'sent' && canIssue) {
        await api('/' + item.id + '/ack-seen', 'POST')
        onNotificationChange?.()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal membuka arahan.')
    } finally {
      setBusy(false)
    }
  }
  async function confirm() {
    if (!detail || busy) return
    try {
      setBusy(true)
      await api('/' + detail.id + '/acknowledge', 'POST')
      setDetail(await api<Directive>('/' + detail.id))
      flash('Penerimaan arahan berhasil dikonfirmasi.')
      onNotificationChange?.()
      await reload('list', false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengonfirmasi.')
    } finally {
      setBusy(false)
    }
  }
  async function send(e: FormEvent) {
    e.preventDefault()
    if (busy || uploadBusy || !draftReady) return
    const p = formRef.current
    if (p.title.trim().length < 3 || p.body.trim().length < 8) {
      setError('Lengkapi judul dan isi arahan.')
      return
    }
    if (p.sections.length < 1) {
      setError('Pilih minimal satu bagian tujuan.')
      return
    }
    try {
      setBusy(true)
      if (!(await flushDraft())) return
      await api<{ id: string }>('/', 'POST', {
        title: p.title.trim(),
        body: p.body.trim(),
        kind: p.kind,
        priority: p.priority,
        dueAt: p.dueAt ? new Date(p.dueAt).toISOString() : null,
        sections: p.sections,
        draftRevision: revisionRef.current,
      })
      const cleared = initialForm()
      formRef.current = cleared
      setForm(cleared)
      savedKeyRef.current = formKey(cleared)
      revisionRef.current = 0
      setSavedAt(null)
      setDraftReady(false)
      setDraftFiles([])
      setTab('list')
      flash('Arahan berhasil dikirim ke bagian yang ditunjuk.')
      onNotificationChange?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengirim arahan.')
    } finally {
      setBusy(false)
    }
  }
  async function clearDraft() {
    setDeleteConfirm(false)
    if (busy || uploadBusy || !draftReady) return
    setBusy(true)
    try {
      if (savePendingRef.current) await savePendingRef.current
      if (revisionRef.current > 0) await api('/draft', 'DELETE', { revision: revisionRef.current })
      const cleared = initialForm()
      formRef.current = cleared
      setForm(cleared)
      savedKeyRef.current = formKey(cleared)
      revisionRef.current = 0
      setSavedAt(null)
      setDraftFiles([])
      setDraftStatus('empty')
      flash('Draft dikosongkan.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menghapus draft.')
    } finally {
      setBusy(false)
    }
  }
  const sectionLabel = useMemo(
    () =>
      ({ ...fallbackSectionLabel, ...Object.fromEntries(sectionList.map((s) => [s.key, s.label])) }) as Record<
        string,
        string
      >,
    [sectionList],
  )
  const detailSections = useMemo(() => {
    const keys = (detail?.recipients || []).map((r) => r.section).filter((k): k is string => Boolean(k))
    return [...new Set(keys)].map((k) => sectionLabel[k] || k)
  }, [detail, sectionLabel])
  const chosenLetter = useMemo(() => letters.find((l) => l.id === form.incomingId) || null, [letters, form.incomingId])
  const recipientCount = useMemo(
    () =>
      new Set(form.sections.flatMap((k) => sectionList.find((x) => x.key === k)?.holders.map((h) => h.id) ?? [])).size,
    [form.sections, sectionList],
  )
  const blockReason = useCallback(
    (s: Section): string =>
      s.holders.length === 0 ? (s.kind === 'paur' ? 'Belum ada anggota Paur ini.' : 'Belum ada anggota aktif.') : '',
    [],
  )
  const sectionDetail = useCallback(
    (s: Section): string => {
      const n = s.holders.length
      const who = s.kind === 'jabatan' && n === 1 ? s.holders[0].name : `${n} orang`
      let text = `${sectionKindCap[s.kind] || s.unit.toUpperCase()} · ${who}`
      if (chosenLetter && n > 0) {
        const can = s.holders.filter((h) =>
          chosenLetter.classification === 'penting' ? h.canReceivePenting : h.canReceiveBiasa,
        ).length
        if (can < n) text += ` · naskah surat hanya untuk ${can}/${n}`
      }
      return text
    },
    [chosenLetter],
  )
  function toggleSection(key: string) {
    const current = formRef.current.sections
    changeForm({ sections: current.includes(key) ? current.filter((x) => x !== key) : [...current, key] })
  }
  const dispositionName = useMemo(
    () => Object.fromEntries(dispositionOptions.map((o) => [o.code, o.name])) as Record<string, string>,
    [dispositionOptions],
  )
  useEffect(() => {
    if (!detail?.sheet?.dispositions.length || dispositionOptions.length > 0) return
    api<{ items: DispositionOption[] }>('/disposition-options')
      .then((r) => setDispositionOptions(r.items || []))
      .catch(() => {})
  }, [detail, dispositionOptions.length])
  const hasContent = Boolean(
    form.title ||
    form.body ||
    form.dueAt ||
    form.sections.length ||
    form.priority !== 'biasa' ||
    form.kind !== 'umum' ||
    draftFiles.length > 0,
  )
  const statusText: Record<DraftStatus, string> = {
    loading: 'Memuat draft…',
    empty: 'Siap menulis arahan',
    dirty: 'Ada perubahan belum tersimpan',
    saving: 'Menyimpan draft…',
    saved: 'Draft tersimpan otomatis',
    error: 'Draft belum tersimpan',
    conflict: 'Draft berubah di sesi lain',
  }
  const outstanding = items.filter((item) =>
    item.direction === 'received' ? !item.myAcknowledgedAt : item.acknowledged < item.total,
  ).length

  const { pageItems: pagedItems, pager } = usePaged(items, [items.length])
  const statusInfo = (item: ViewItem) => {
    if (item.direction === 'received')
      return item.myAcknowledgedAt
        ? { text: 'Diterima', kind: 'accepted' }
        : item.myReadAt
          ? { text: 'Dibaca', kind: 'read' }
          : { text: 'Dikirim', kind: 'sent' }
    if (item.total > 0 && item.acknowledged === item.total)
      return { text: `${item.acknowledged}/${item.total} Diterima`, kind: 'accepted' }
    if (item.acknowledged > 0) return { text: `${item.acknowledged}/${item.total} Diterima`, kind: 'sent' }
    if (item.read > 0) return { text: `${item.read}/${item.total} Dibaca`, kind: 'read' }
    return { text: 'Dikirim', kind: 'sent' }
  }
  return (
    <div className="sdl-arahan">
      <header className="sdl-arahan__hero">
        <div>
          <small>SIERA DELTA LIMA · LAYANAN LINTAS UNIT</small>
          <h1>Arahan Pimpinan</h1>
          <p>Instruksi langsung Kabagrenmin kepada staf renmin</p>
        </div>
        <span className="sdl-arahan__hero-icon" aria-hidden="true">
          ↗
        </span>
      </header>
      <nav className="sdl-arahan__tabs" aria-label="Menu arahan">
        <button type="button" className={tab === 'list' ? 'active' : ''} onClick={() => void pilihTab('list')}>
          Arahan
        </button>
        {canIssue && (
          <button type="button" className={tab === 'pantau' ? 'active' : ''} onClick={() => void pilihTab('pantau')}>
            Pemantauan
          </button>
        )}
        {canIssue && (
          <button type="button" className={tab === 'create' ? 'active' : ''} onClick={() => void pilihTab('create')}>
            ＋ Buat Arahan
          </button>
        )}
      </nav>
      {error && (
        <div className="sdl-arahan__toast sdl-arahan__error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Tutup pesan">
            ×
          </button>
        </div>
      )}
      {message && (
        <div className="sdl-arahan__toast" role="status">
          <span>{message}</span>
          <button type="button" onClick={() => setMessage('')} aria-label="Tutup pesan">
            ×
          </button>
        </div>
      )}
      {tab === 'create' && canIssue ? (
        <FormArahan
          draftStatus={draftStatus}
          statusText={statusText}
          send={send}
          form={form}
          sectionList={sectionList}
          sectionDetail={sectionDetail}
          blockReason={blockReason}
          sectionLabel={sectionLabel}
          draftReady={draftReady}
          busy={busy}
          toggleSection={toggleSection}
          changeForm={changeForm}
          flushDraft={flushDraft}
          draftFiles={draftFiles}
          showFile={showFile}
          uploadBusy={uploadBusy}
          removeFile={removeFile}
          uploadPercent={uploadPercent}
          uploadFile={uploadFile}
          savedAt={savedAt}
          recipientCount={recipientCount}
          loadDraft={loadDraft}
          hasContent={hasContent}
          setDeleteConfirm={setDeleteConfirm}
        />
      ) : tab === 'pantau' && canIssue ? (
        <PemantauanArahan
          saringan={saringan ?? 'semua'}
          onSaringan={(s) => onSaringan?.(s)}
          onOpen={(id) => void open({ id, direction: 'sent' })}
          versi={detail?.id}
        />
      ) : (
        <DaftarArahan
          loading={loading}
          items={items}
          outstanding={outstanding}
          pagedItems={pagedItems}
          statusInfo={statusInfo}
          open={open}
        />
      )}
      {tab !== 'pantau' && <Pager pager={pager} label="arahan" />}
      {deleteConfirm && <DialogHapusDraft setDeleteConfirm={setDeleteConfirm} clearDraft={clearDraft} />}
      {detail && (
        <DialogDetailArahan
          setDetail={setDetail}
          detail={detail}
          detailDirection={detailDirection}
          detailSections={detailSections}
          dispositionName={dispositionName}
          detailFiles={detailFiles}
          showFile={showFile}
          busy={busy}
          sectionLabel={sectionLabel}
          confirm={confirm}
        />
      )}
      {preview && <DialogPratinjau setPreview={setPreview} preview={preview} />}
    </div>
  )
}
