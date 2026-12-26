import { useState, useRef, useEffect, useCallback, type FormEvent } from 'react'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import { DISPO_DEEPLINK } from '../../persuratan/InboxSaya'
import type {
  Task,
  IncomingLetter,
  DirectiveRow,
  DispoLetter,
  OwnerFilter,
  StatusFilter,
  Detail,
  Candidate,
  FileList,
  TaskList,
  Event,
} from './tipe'
import { api, BASE, errText } from './api'
import { DaftarTugas } from './DaftarTugas'
import { DialogDisposisi } from './DialogDisposisi'
import { DialogTugas } from './DialogTugas'
import '../TugasDisposisi.css'

export default function TugasDisposisi({
  currentUserId,
  initialID,
  workspaceTab,
  onOpenLetter,
  onOpenInbox,
  onOpenDirective,
}: {
  currentUserId: string
  initialID?: string
  workspaceTab?: 'mine' | 'review'
  onOpenLetter?: (incomingID: string) => void
  onOpenInbox?: () => void
  onOpenDirective?: (directiveID: string) => void
}) {
  const [items, setItems] = useState<Task[]>([])
  const [incomingLetters, setIncomingLetters] = useState<IncomingLetter[]>([])
  const [directives, setDirectives] = useState<DirectiveRow[]>([])
  const [openDispo, setOpenDispo] = useState<DirectiveRow | null>(null)
  const [dispoLetter, setDispoLetter] = useState<DispoLetter | null>(null)
  const [summary, setSummary] = useState({ pending: 0, overdue: 0, limited: false })
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [query, setQuery] = useState('')
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [sortOrder, setSortOrder] = useState<'latest' | 'due'>('latest')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [pageSize, setPageSize] = useState(10)
  const [page, setPage] = useState(1)
  const [selectedID, setSelectedID] = useState('')
  const [detail, setDetail] = useState<Detail | null>(null)
  const [detailState, setDetailState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [reason, setReason] = useState('')
  const [forwardPeople, setForwardPeople] = useState<Candidate[] | null>(null)
  const [files, setFiles] = useState<FileList>({ items: [], canUpload: false })
  const [forwardTo, setForwardTo] = useState('')
  const [forwardInstruction, setForwardInstruction] = useState('')
  const [forwardDue, setForwardDue] = useState('')
  const [busy, setBusy] = useState(false)
  const listSeq = useRef(0)
  const detailSeq = useRef(0)
  const selectedRef = useRef('')
  const deepLinkHandled = useRef<string | undefined>(undefined)
  const mounted = useRef(true)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const dialogRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      listSeq.current += 1
      detailSeq.current += 1
    }
  }, [])

  const refreshList = useCallback(async () => {
    const seq = ++listSeq.current
    setLoadState('loading')
    try {
      const params = new URLSearchParams()
      if (fromDate && toDate) {
        params.set('from', fromDate)
        params.set('to', toDate)
      } else {
        params.set('window', 'active')
      }
      const result = await api<TaskList>(`${BASE}/?${params.toString()}`)
      if (!mounted.current || seq !== listSeq.current) return
      setItems(result.items ?? [])
      setSummary({ pending: result.pending ?? 0, overdue: result.overdue ?? 0, limited: Boolean(result.limited) })
      setLoadState('ready')
      try {
        const inbox = await api<{ items: IncomingLetter[] }>('/api/v1/urmin/distribution-inbox/')
        if (!mounted.current || seq !== listSeq.current) return
        setIncomingLetters(inbox.items ?? [])
      } catch {
        if (mounted.current && seq === listSeq.current) setIncomingLetters([])
      }
      try {
        const inbox = await api<{ items: DirectiveRow[] }>('/api/v1/leadership/directives/inbox')
        if (!mounted.current || seq !== listSeq.current) return
        setDirectives((inbox.items ?? []).filter((d) => Boolean(d.incomingId)))
      } catch {
        if (mounted.current && seq === listSeq.current) setDirectives([])
      }
    } catch (error) {
      if (!mounted.current || seq !== listSeq.current) return
      setLoadState('error')
      showToast(errText(error), 'error')
    }
  }, [workspaceTab, fromDate, toDate])

  const clearDetail = useCallback(() => {
    ++detailSeq.current
    selectedRef.current = ''
    setSelectedID('')
    setDetail(null)
    setDetailState('idle')
    setForwardPeople(null)
    setReason('')
    setForwardTo('')
    setForwardDue('')
    setForwardInstruction('')
  }, [])

  async function openDisposition(d: DirectiveRow) {
    setOpenDispo(d)
    setDispoLetter(null)
    const pending = incomingLetters.find((l) => l.incomingId === d.incomingId && l.status === 'sent')
    if (pending) {
      try {
        await api(`/api/v1/urmin/distribution-inbox/${encodeURIComponent(pending.id)}/receive`, 'POST', {
          reason: 'Diterima saat membuka disposisi',
        })
        window.dispatchEvent(new Event('sdl:inbox-changed'))
      } catch {}
    }
    if (!d.incomingId || !incomingLetters.some((l) => l.incomingId === d.incomingId)) return
    try {
      const [main, meta] = await Promise.all([
        api<{ item: DispoLetter['item'] }>(`/api/v1/urmin/surat-masuk/${d.incomingId}`),
        api<{ intake: DispoLetter['intake'] }>(`/api/v1/urmin/surat-masuk/${d.incomingId}/intake`).catch(() => ({
          intake: null,
        })),
      ])
      setDispoLetter({ item: main.item, intake: meta.intake })
    } catch {
      setDispoLetter(null)
    }
  }
  const openDetail = useCallback(
    async (id: string, resetForm = true) => {
      if (!id) return
      const seq = ++detailSeq.current
      selectedRef.current = id
      setSelectedID(id)
      setDetailState('loading')
      setDetail(null)
      setForwardPeople(null)
      if (resetForm) {
        setReason('')
        setForwardTo('')
        setForwardDue('')
        setForwardInstruction('')
      }
      try {
        const loaded = await api<Detail>(`${BASE}/${encodeURIComponent(id)}/history`)
        if (!mounted.current || seq !== detailSeq.current || selectedRef.current !== id) return
        setDetail(loaded)
        setDetailState('ready')
        const task = loaded.item
        try {
          const files = await api<FileList>(`${BASE}/${encodeURIComponent(id)}/attachments`)
          if (mounted.current && seq === detailSeq.current && selectedRef.current === id) setFiles(files)
        } catch {
          if (mounted.current && seq === detailSeq.current) setFiles({ items: [], canUpload: false })
        }
        if (task.assigneeId === currentUserId && task.status === 'in_progress' && task.depth < 2) {
          try {
            const people = await api<{ items: Candidate[] }>(`${BASE}/${encodeURIComponent(id)}/forward-candidates`)
            if (mounted.current && seq === detailSeq.current && selectedRef.current === id)
              setForwardPeople(people.items ?? [])
          } catch {}
        }
      } catch (error) {
        if (!mounted.current || seq !== detailSeq.current || selectedRef.current !== id) return
        setDetailState('error')
        showToast(errText(error), 'error')
      }
    },
    [currentUserId],
  )

  useEffect(() => {
    if (!selectedID) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [selectedID])
  useEffect(() => {
    if (!selectedID || busy) return
    const handleModalKey = (event: KeyboardEvent) => {
      if (document.querySelectorAll('[aria-modal="true"]').length > 1) return
      if (event.key === 'Escape') {
        event.preventDefault()
        clearDetail()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.getClientRects().length > 0)
      if (!focusable.length) {
        event.preventDefault()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || !dialogRef.current.contains(document.activeElement))
      ) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleModalKey)
    return () => document.removeEventListener('keydown', handleModalKey)
  }, [selectedID, busy, clearDetail])

  useEffect(() => {
    void refreshList()
  }, [refreshList])
  useEffect(() => {
    setPage(1)
  }, [workspaceTab, fromDate, toDate, query, statusFilter, ownerFilter, pageSize])
  useEffect(() => {
    if (!initialID || initialID.startsWith(DISPO_DEEPLINK) || deepLinkHandled.current === initialID) return
    deepLinkHandled.current = initialID
    void openDetail(initialID)
  }, [initialID, openDetail])
  useEffect(() => {
    if (!initialID?.startsWith(DISPO_DEEPLINK) || deepLinkHandled.current === initialID) return
    const d = directives.find((x) => x.id === initialID.slice(DISPO_DEEPLINK.length))
    if (!d) return
    deepLinkHandled.current = initialID
    void openDisposition(d)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialID, directives])

  async function refresh() {
    await refreshList()
    if (selectedRef.current) await openDetail(selectedRef.current, false)
  }
  async function action(task: Task, choice: 'accept' | 'complete' | 'approved' | 'revision_requested') {
    const note = reason.trim()
    if (busy || note.length < 8 || note.length > 1000 || selectedRef.current !== task.id) return
    const labels: Record<typeof choice, string> = {
      accept: 'Terima Tugas',
      complete: 'Selesaikan Tugas',
      approved: 'Setujui Hasil',
      revision_requested: 'Perlu Tindak Lanjut',
    }
    const label = labels[choice]
    const ok = await confirmDialog(`${label} untuk surat ${task.letterNumber}?`, { confirmLabel: label })
    if (!ok || selectedRef.current !== task.id || !mounted.current) return
    setBusy(true)
    try {
      if (choice === 'accept' || choice === 'complete')
        await api(`${BASE}/${task.id}/${choice}`, 'POST', { reason: note, version: task.version })
      else await api(`${BASE}/${task.id}/review`, 'POST', { decision: choice, reason: note, version: task.version })
      showToast(
        choice === 'accept'
          ? 'Tugas berhasil diterima.'
          : choice === 'complete'
            ? 'Hasil tugas berhasil dicatat.'
            : choice === 'approved'
              ? 'Hasil tugas disetujui.'
              : 'Review berhasil dicatat.',
        'success',
      )
      setReason('')
      await refreshList()
      if (selectedRef.current === task.id) await openDetail(task.id)
    } catch (error) {
      showToast(errText(error), 'error')
      if (selectedRef.current === task.id) await openDetail(task.id, false)
    } finally {
      if (mounted.current) setBusy(false)
    }
  }
  async function uploadFile(task: Task, file: File) {
    if (busy) return
    setBusy(true)
    try {
      const csrf = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
      if (!csrf.ok) throw new Error('Sesi berakhir. Silakan masuk kembali.')
      const { csrfToken } = (await csrf.json()) as { csrfToken: string }
      const body = new FormData()
      body.append('file', file)
      body.append('reason', reason.trim().length >= 8 ? reason.trim() : `Lampiran hasil tindak lanjut: ${file.name}`)
      const response = await fetch(`${BASE}/${encodeURIComponent(task.id)}/attachments`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'X-CSRF-Token': csrfToken },
        body,
      })
      if (!response.ok) {
        const e: { error?: string } = await response.json().catch(() => ({}))
        throw new Error(
          e.error === 'invalid_file_type'
            ? 'Hanya PDF, PNG, atau JPG yang dapat diunggah.'
            : e.error === 'file_too_large' || e.error === 'invalid_attachment'
              ? 'Ukuran berkas melebihi 10 MB.'
              : e.error === 'attachment_limit'
                ? 'Lampiran sudah mencapai batas 10 berkas.'
                : e.error === 'already_completed'
                  ? 'Tugas sudah selesai; lampiran tidak dapat ditambah lagi.'
                  : 'Unggah lampiran belum berhasil. Silakan coba lagi.',
        )
      }
      showToast('Lampiran berhasil diunggah.', 'success')
      const next = await api<FileList>(`${BASE}/${encodeURIComponent(task.id)}/attachments`)
      if (mounted.current && selectedRef.current === task.id) setFiles(next)
    } catch (error) {
      showToast(errText(error), 'error')
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  async function forward(event: FormEvent, task: Task) {
    event.preventDefault()
    if (
      busy ||
      !forwardTo ||
      forwardInstruction.trim().length < 8 ||
      forwardInstruction.trim().length > 1000 ||
      !forwardDue ||
      forwardDue > task.dueDate ||
      selectedRef.current !== task.id
    )
      return
    const ok = await confirmDialog(`Teruskan disposisi ${task.letterNumber} kepada petugas terpilih?`, {
      confirmLabel: 'Teruskan Tugas',
    })
    if (!ok || selectedRef.current !== task.id || !mounted.current) return
    setBusy(true)
    try {
      await api(`${BASE}/${task.id}/forward`, 'POST', {
        assigneeId: forwardTo,
        instruction: forwardInstruction.trim(),
        dueDate: forwardDue,
        version: task.version,
      })
      showToast('Disposisi berhasil diteruskan.', 'success')
      setForwardTo('')
      setForwardDue('')
      setForwardInstruction('')
      await refreshList()
      if (selectedRef.current === task.id) await openDetail(task.id)
    } catch (error) {
      showToast(errText(error), 'error')
      if (selectedRef.current === task.id) await openDetail(task.id, false)
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  const normalQuery = query.trim().toLocaleLowerCase('id-ID')
  const visible = items.filter((task) => {
    if (workspaceTab === 'mine' && task.assigneeId !== currentUserId) return false
    if (workspaceTab === 'review' && (task.issuerId !== currentUserId || task.reviewStatus !== 'awaiting_review'))
      return false
    if (!workspaceTab && ownerFilter === 'mine' && task.assigneeId !== currentUserId) return false
    if (!workspaceTab && ownerFilter === 'issued' && task.issuerId !== currentUserId) return false
    if (
      workspaceTab !== 'review' &&
      (statusFilter === 'awaiting_review'
        ? task.reviewStatus !== 'awaiting_review'
        : statusFilter !== 'all' && task.status !== statusFilter)
    )
      return false
    if (!normalQuery) return true
    return [task.letterNumber, task.subject, task.issuerName, task.assigneeName, task.instruction, task.unit].some(
      (value) => value.toLocaleLowerCase('id-ID').includes(normalQuery),
    )
  })
  const sorted = [...visible].sort((a, b) => {
    if (sortOrder === 'due') return a.dueDate.localeCompare(b.dueDate) || b.createdAt.localeCompare(a.createdAt)
    return b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)
  })
  const letterQuery = query.trim().toLowerCase()
  const letterRows =
    workspaceTab === 'mine' || !workspaceTab
      ? incomingLetters
          .filter((l) => l.status === 'sent')
          .filter((l) => !directives.some((d) => d.incomingId === l.incomingId))
          .filter(() => statusFilter === 'all' || statusFilter === 'pending')
          .filter(
            (l) =>
              !letterQuery || [l.letterNumber, l.subject, l.unit].some((v) => v.toLowerCase().includes(letterQuery)),
          )
          .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
      : []
  const directiveRows =
    workspaceTab === 'mine' || !workspaceTab
      ? directives
          .filter(
            (d) =>
              statusFilter === 'all' ||
              (statusFilter === 'pending' && !d.myAcknowledgedAt) ||
              (statusFilter === 'completed' && Boolean(d.myAcknowledgedAt)),
          )
          .filter(
            (d) =>
              !letterQuery ||
              [d.title, d.issuerName, d.sheet?.letterNumber ?? '', d.sheet?.subject ?? ''].some((v) =>
                v.toLowerCase().includes(letterQuery),
              ),
          )
          .sort(
            (a, b) =>
              Number(Boolean(a.myAcknowledgedAt)) - Number(Boolean(b.myAcknowledgedAt)) ||
              b.createdAt.localeCompare(a.createdAt),
          )
      : []
  const totalRows = letterRows.length + directiveRows.length + sorted.length
  const hasAnyRow =
    items.length > 0 ||
    ((workspaceTab === 'mine' || !workspaceTab) &&
      (incomingLetters.some((l) => l.status === 'sent') || directives.length > 0))
  const pageCount = Math.max(1, Math.ceil(totalRows / pageSize))
  const safePage = Math.min(page, pageCount)
  const pageStart = (safePage - 1) * pageSize
  const pageEnd = pageStart + pageSize
  const lettersShown = letterRows.slice(pageStart, pageEnd)
  const directivesOffset = letterRows.length
  const directivesShown = directiveRows.slice(
    Math.max(0, pageStart - directivesOffset),
    Math.max(0, pageEnd - directivesOffset),
  )
  const tasksOffset = directivesOffset + directiveRows.length
  const displayed = sorted.slice(Math.max(0, pageStart - tasksOffset), Math.max(0, pageEnd - tasksOffset))
  const reviewCount = items.filter((t) => t.issuerId === currentUserId && t.reviewStatus === 'awaiting_review').length
  const nowISO = new Date().toISOString()
  const openLetters = incomingLetters.filter((l) => l.status === 'sent').length
  const openDirectives = directives.filter((d) => !d.myAcknowledgedAt)
  const lateDirectives = openDirectives.filter((d) => d.dueAt && d.dueAt < nowISO).length
  const activeCount = summary.pending + openLetters + openDirectives.length
  const lateCount = summary.overdue + lateDirectives
  const task = detail?.item ?? null
  const canAct = task?.assigneeId === currentUserId && (task.status === 'pending' || task.status === 'in_progress')
  const canReview =
    task?.issuerId === currentUserId && task.status === 'completed' && task.reviewStatus === 'awaiting_review'
  const noteValid = reason.trim().length >= 8 && reason.trim().length <= 1000

  return (
    <div className="sdl-tasks-r5f3">
      <div className="sdl-tasks-r5f11__overview" aria-label="Ringkasan disposisi">
        <span>
          <strong>{loadState === 'ready' ? activeCount : '—'}</strong> Tugas Aktif
        </span>
        <span className={lateCount > 0 ? 'is-warning' : undefined}>
          <strong>{loadState === 'ready' ? lateCount : '—'}</strong> Terlambat
        </span>
        <span>
          <strong>{loadState === 'ready' ? reviewCount : '—'}</strong> Perlu Review
        </span>
      </div>
      <DaftarTugas
        loadState={loadState}
        totalRows={totalRows}
        workspaceTab={workspaceTab}
        busy={busy}
        refresh={refresh}
        fromDate={fromDate}
        toDate={toDate}
        summary={summary}
        query={query}
        setQuery={setQuery}
        ownerFilter={ownerFilter}
        setOwnerFilter={setOwnerFilter}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        sortOrder={sortOrder}
        setSortOrder={setSortOrder}
        setFromDate={setFromDate}
        setToDate={setToDate}
        pageSize={pageSize}
        setPageSize={setPageSize}
        items={items}
        hasAnyRow={hasAnyRow}
        lettersShown={lettersShown}
        onOpenLetter={onOpenLetter}
        directivesShown={directivesShown}
        openDisposition={openDisposition}
        openDispo={openDispo}
        displayed={displayed}
        openDetail={openDetail}
        selectedID={selectedID}
        pageStart={pageStart}
        pageEnd={pageEnd}
        safePage={safePage}
        setPage={setPage}
        pageCount={pageCount}
      />
      {openDispo && openDispo.incomingId && (
        <DialogDisposisi
          setOpenDispo={setOpenDispo}
          refresh={refresh}
          openDispo={openDispo}
          dispoLetter={dispoLetter}
          incomingLetters={incomingLetters}
          incomingId={openDispo.incomingId}
        />
      )}
      {selectedID && (
        <DialogTugas
          dialogRef={dialogRef}
          task={task}
          closeButtonRef={closeButtonRef}
          clearDetail={clearDetail}
          busy={busy}
          detailState={detailState}
          openDetail={openDetail}
          selectedID={selectedID}
          detail={detail}
          onOpenLetter={onOpenLetter}
          canAct={canAct}
          reason={reason}
          setReason={setReason}
          files={files}
          uploadFile={uploadFile}
          noteValid={noteValid}
          action={action}
          currentUserId={currentUserId}
          forwardPeople={forwardPeople}
          forward={forward}
          forwardTo={forwardTo}
          setForwardTo={setForwardTo}
          forwardDue={forwardDue}
          setForwardDue={setForwardDue}
          forwardInstruction={forwardInstruction}
          setForwardInstruction={setForwardInstruction}
          canReview={canReview}
        />
      )}
    </div>
  )
}
