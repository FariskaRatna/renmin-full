import { useState, useRef, useCallback, useEffect, type FormEvent } from 'react'
import { usePaged } from '../../umum/Pagination'
import { FloatingToast } from '../../umum/UIFeedback'
import { LampiranPreview } from '../../umum/LampiranPreview'
import type { Item, History, Draft, IntakeExtra, IntakeRecord, FileSummary } from './tipe'
import { blank, blankExtra, AUTO_RECEIVE_REASON } from './konstanta'
import { api, submitIntake, postAttachment } from './api'
import { formOf, fileError } from './format'
import { DaftarSurat } from './DaftarSurat'
import { DialogDetail } from './DialogDetail'
import { DialogFormulir } from './DialogFormulir'
import { DialogKonfirmasi } from './DialogKonfirmasi'
import { DialogUpload } from './DialogUpload'
import '../SuratMasuk.css'
import '../SuratMasukDetail.css'
import '../SuratMasukStatus.css'

export default function SuratMasuk({
  initialID,
  initialCreate,
  isKabagrenmin = false,
}: {
  initialID?: string
  initialCreate?: boolean
  isKabagrenmin?: boolean
}) {
  const [list, setList] = useState<Item[]>([]),
    [search, setSearch] = useState(''),
    [filter, setFilter] = useState(''),
    [limited, setLimited] = useState(false),
    [workflowStatuses, setWorkflowStatuses] = useState<Record<string, string>>({})
  const [workflowSince, setWorkflowSince] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string | null>(null),
    [detail, setDetail] = useState<Item | null>(null),
    [history, setHistory] = useState<History[]>([])
  const [canEdit, setCanEdit] = useState(false),
    [canCreate, setCanCreate] = useState(false),
    [editing, setEditing] = useState(false),
    [creating, setCreating] = useState(false)
  const [form, setForm] = useState<Draft>({ ...blank }),
    [extra, setExtra] = useState<IntakeExtra>({ ...blankExtra }),
    [intakeRecord, setIntakeRecord] = useState<IntakeRecord | null>(null)
  const [intakeFiles, setIntakeFiles] = useState<File[]>([]),
    [intakeError, setIntakeError] = useState(''),
    [submitConfirm, setSubmitConfirm] = useState(false)
  const [intakeSurat, setIntakeSurat] = useState<File[]>([])
  const [awaitingIds, setAwaitingIds] = useState<Set<string>>(new Set())
  const awaitingDist = useRef(new Map<string, string>()),
    receiving = useRef(new Set<string>())
  const [previewFile, setPreviewFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [message, setMessage] = useState('')
  const [uploadOpen, setUploadOpen] = useState(false),
    [uploadTarget, setUploadTarget] = useState(''),
    [fileQueue, setFileQueue] = useState<File[]>([])
  const [uploadReason, setUploadReason] = useState(''),
    [uploadAccess, setUploadAccess] = useState<FileSummary | null>(null)
  const [uploadChecking, setUploadChecking] = useState(false),
    [uploadBusy, setUploadBusy] = useState(false),
    [uploadProgress, setUploadProgress] = useState(0),
    [uploadError, setUploadError] = useState('')
  const [attachmentRevision, setAttachmentRevision] = useState(0)
  const openSeq = useRef(0),
    uploadSeq = useRef(0)
  const registeredList = list.filter((i) => i.status === 'registered')
  const { pageItems: pagedList, pager } = usePaged(list, [filter])
  const uploadOptions =
    detail?.status === 'registered' && !registeredList.some((i) => i.id === detail.id)
      ? [detail, ...registeredList]
      : registeredList
  const uploadDoc = uploadOptions.find((i) => i.id === uploadTarget)
  const modalOpen = creating || editing || uploadOpen || submitConfirm
  const reload = useCallback(async () => {
    const [items, caps] = await Promise.all([
      api<{
        items: Item[]
        limited: boolean
        workflowStatuses?: Record<string, string>
        workflowSince?: Record<string, string>
      }>(`/api/v1/urmin/surat-masuk/?q=${encodeURIComponent(filter)}`),
      api<{ canCreate: boolean }>('/api/v1/urmin/surat-masuk/capabilities'),
    ])
    const kabagStatuses = new Set([
      'awaiting_kabag',
      'read_kabag',
      'directive_issued',
      'dispatched',
      'in_progress',
      'awaiting_review',
    ])
    setList(
      isKabagrenmin
        ? items.items.filter((i) => kabagStatuses.has((items.workflowStatuses || {})[i.id] || ''))
        : items.items,
    )
    setLimited(items.limited)
    setWorkflowStatuses(items.workflowStatuses || {})
    setWorkflowSince(items.workflowSince || {})
    setCanCreate(caps.canCreate)
    try {
      const inbox = await api<{ items: { id: string; incomingId: string; status: string }[] }>(
        '/api/v1/urmin/distribution-inbox/',
      )
      const sent = inbox.items.filter((d) => d.status === 'sent')
      awaitingDist.current = new Map(sent.map((d) => [d.incomingId, d.id]))
      setAwaitingIds(new Set(sent.map((d) => d.incomingId)))
    } catch {
      awaitingDist.current = new Map()
      setAwaitingIds(new Set())
    }
  }, [filter, isKabagrenmin])
  const reloadRef = useRef(reload)
  reloadRef.current = reload
  const open = useCallback(async (id: string) => {
    const seq = ++openSeq.current
    const [data, metadata] = await Promise.all([
      api<{ item: Item; history: History[]; canEdit: boolean }>(`/api/v1/urmin/surat-masuk/${id}`),
      api<{ intake: IntakeRecord | null }>(`/api/v1/urmin/surat-masuk/${id}/intake`),
    ])
    if (seq !== openSeq.current) return
    setSelected(id)
    setDetail(data.item)
    setHistory(data.history)
    setCanEdit(data.canEdit)
    setEditing(false)
    setIntakeRecord(metadata.intake)
    setExtra(
      metadata.intake
        ? {
            ...blankExtra,
            ...metadata.intake,
            eventStart: (metadata.intake.eventStart || '').replace(' ', 'T').slice(0, 16),
            eventEnd: (metadata.intake.eventEnd || '').replace(' ', 'T').slice(0, 16),
            responseDue: metadata.intake.responseDue || '',
          }
        : { ...blankExtra },
    )
    const distributionId = awaitingDist.current.get(id)
    if (distributionId && !receiving.current.has(distributionId)) {
      receiving.current.add(distributionId)
      try {
        await api(`/api/v1/urmin/distribution-inbox/${encodeURIComponent(distributionId)}/receive`, 'POST', {
          reason: AUTO_RECEIVE_REASON,
        })
        window.dispatchEvent(new Event('sdl:inbox-changed'))
        setMessage('Surat dicatat diterima.')
      } catch (e) {
        if (!(e instanceof Error && e.message.startsWith('Data berubah')))
          setError(`Penerimaan belum tercatat. ${e instanceof Error ? e.message : ''}`)
      } finally {
        receiving.current.delete(distributionId)
      }
      await reloadRef.current().catch(() => {})
      if (seq === openSeq.current) {
        const fresh = await api<{ item: Item; history: History[]; canEdit: boolean }>(
          `/api/v1/urmin/surat-masuk/${id}`,
        ).catch(() => null)
        if (fresh && seq === openSeq.current) {
          setDetail(fresh.item)
          setHistory(fresh.history)
        }
      }
    }
  }, [])
  useEffect(() => {
    setLoading(true)
    reload()
      .catch((e) => setError(e instanceof Error ? e.message : 'Tidak bisa memuat surat'))
      .finally(() => setLoading(false))
  }, [reload])
  useEffect(() => {
    if (initialID) void open(initialID).catch(() => setError('Surat tidak dapat dibuka.'))
  }, [initialID, open])
  useEffect(() => {
    if (initialCreate && !isKabagrenmin) setCreating(true)
  }, [initialCreate, isKabagrenmin])
  useEffect(() => {
    if (!modalOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy && !uploadBusy) {
        e.preventDefault()
        if (submitConfirm) setSubmitConfirm(false)
        else {
          setCreating(false)
          setEditing(false)
          setUploadOpen(false)
        }
      }
    }
    document.addEventListener('keydown', onKey)
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = before
    }
  }, [modalOpen, busy, uploadBusy, submitConfirm])
  useEffect(() => {
    if (!uploadOpen || !uploadTarget) {
      setUploadAccess(null)
      setUploadChecking(false)
      return
    }
    const seq = ++uploadSeq.current
    setUploadAccess(null)
    setUploadChecking(true)
    void api<FileSummary>(`/api/v1/urmin/surat-masuk/${uploadTarget}/attachments`)
      .then((data) => {
        if (seq === uploadSeq.current) setUploadAccess(data)
      })
      .catch((e) => {
        if (seq === uploadSeq.current) setUploadError(e instanceof Error ? e.message : 'Tidak bisa memeriksa lampiran.')
      })
      .finally(() => {
        if (seq === uploadSeq.current) setUploadChecking(false)
      })
    return () => {
      uploadSeq.current++
    }
  }, [uploadOpen, uploadTarget, attachmentRevision])
  function beginCreate() {
    setCreating(true)
    setEditing(false)
    setMessage('')
    setError('')
    setIntakeError('')
    setIntakeFiles([])
    setPreviewFile(null)
    setExtra({ ...blankExtra })
    setForm({ ...blank })
  }
  function beginEdit() {
    if (!detail || !canEdit) return
    setEditing(true)
    setCreating(false)
    setForm(formOf(detail))
    setIntakeFiles([])
    setIntakeError('')
    setError('')
  }
  function change<K extends keyof Draft>(key: K, val: Draft[K]) {
    setForm((prev) => ({ ...prev, [key]: val }))
  }
  function closeForm() {
    if (busy) return
    setCreating(false)
    setEditing(false)
    setSubmitConfirm(false)
    setIntakeFiles([])
    setPreviewFile(null)
  }
  function closeDetail() {
    setDetail(null)
    setSelected(null)
  }
  useEffect(() => {
    if (!detail || modalOpen || previewFile) return
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        !document.querySelector('.sdl-confirm-shade, .sdl-sm-r5f6__backdrop:not(.sdl-sm-detail-shade)')
      )
        closeDetail()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [detail, modalOpen, previewFile])
  function beginUpload(id?: string) {
    setPreviewFile(null)
    setUploadTarget(id || '')
    setFileQueue([])
    setUploadReason('')
    setUploadProgress(0)
    setUploadError('')
    setUploadAccess(null)
    setUploadOpen(true)
  }
  function closeUpload() {
    if (uploadBusy) return
    setUploadOpen(false)
    setFileQueue([])
    setPreviewFile(null)
  }
  function enqueue(files: FileList | File[]) {
    const incoming = Array.from(files)
    if (incoming.length === 0) return
    const invalid = incoming.map(fileError).find(Boolean)
    if (invalid) {
      setUploadError(invalid)
      return
    }
    const combined = [...fileQueue]
    for (const f of incoming) {
      if (!combined.some((x) => x.name === f.name && x.size === f.size && x.lastModified === f.lastModified))
        combined.push(f)
    }
    if (combined.length + (uploadAccess?.items.length || 0) > 10) {
      setUploadError('Maksimal 10 lampiran per surat, termasuk yang sudah tersimpan.')
      return
    }
    setFileQueue(combined)
    setUploadError('')
  }
  function queueIntake(files: FileList | File[]) {
    const incoming = Array.from(files)
    const invalid = incoming.map(fileError).find(Boolean)
    if (invalid) {
      setIntakeError(invalid)
      return
    }
    const combined = [...intakeFiles]
    incoming.forEach((f) => {
      if (!combined.some((x) => x.name === f.name && x.size === f.size && x.lastModified === f.lastModified))
        combined.push(f)
    })
    if (combined.length + intakeSurat.length > 10) {
      setIntakeError('Maksimal 10 berkas, termasuk naskah surat.')
      return
    }
    setIntakeFiles(combined)
    setIntakeError('')
  }
  function queueSurat(files: FileList | File[]) {
    const incoming = Array.from(files)
    const invalid = incoming.map(fileError).find(Boolean)
    if (invalid) {
      setIntakeError(invalid)
      return
    }
    if (incoming.length !== 1) {
      setIntakeError('Pilih tepat satu berkas naskah surat.')
      return
    }
    if (intakeFiles.length + 1 > 10) {
      setIntakeError('Maksimal 10 berkas, termasuk naskah surat.')
      return
    }
    setIntakeSurat([incoming[0]])
    setIntakeError('')
  }
  function validateIntake(mode: 'draft' | 'submit' = 'submit') {
    if (mode === 'submit' && extra.letterKind === 'undangan' && !extra.eventStart) {
      setIntakeError('Tanggal dan waktu kegiatan wajib untuk undangan.')
      return false
    }
    if (mode === 'submit' && extra.letterKind === 'permintaan' && !extra.responseDue) {
      setIntakeError('Batas waktu respons wajib untuk permintaan.')
      return false
    }
    if (extra.eventEnd && extra.eventStart && extra.eventEnd < extra.eventStart) {
      setIntakeError('Waktu selesai tidak boleh sebelum waktu kegiatan.')
      return false
    }
    setIntakeError('')
    return true
  }
  async function sendIntake(mode: 'draft' | 'submit') {
    if (busy || !validateIntake(mode)) return
    if (mode === 'draft' && intakeFiles.length + intakeSurat.length > 0) {
      setIntakeError('Untuk menyimpan berkas, gunakan Ajukan Surat. Berkas belum tersimpan sebagai draft.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    setSubmitConfirm(false)
    try {
      const payload = {
        ...form,
        ...extra,
        mode,
        ...(!creating && detail ? { id: detail.id, version: detail.version } : {}),
      }
      const result = await submitIntake(
        payload,
        mode === 'submit' ? intakeFiles : [],
        mode === 'submit' ? intakeSurat : [],
      )
      setCreating(false)
      setEditing(false)
      setIntakeFiles([])
      setIntakeSurat([])
      setPreviewFile(null)
      await reload()
      await open(result.item.id)
      setMessage(
        mode === 'draft'
          ? 'Draft surat masuk tersimpan.'
          : result.routeStatus === 'awaiting_kabag'
            ? 'Surat dan lampiran tersimpan. Menunggu disposisi Kabagrenmin.'
            : 'Surat dan lampiran tersimpan tanpa disposisi.',
      )
    } catch (e) {
      setIntakeError(e instanceof Error ? e.message : 'Gagal menyimpan surat masuk')
    } finally {
      setBusy(false)
    }
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void sendIntake('draft')
  }
  function requestSubmit() {
    if (
      !form.letterNumber.trim() ||
      !form.sender.trim() ||
      !form.letterDate ||
      !form.receivedDate ||
      !form.subject.trim()
    ) {
      setIntakeError('Lengkapi informasi surat terlebih dahulu.')
      return
    }
    if (validateIntake()) setSubmitConfirm(true)
  }
  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (uploadBusy || !uploadTarget || !uploadAccess?.canUpload || !fileQueue.length) return
    if (uploadReason.trim().length < 8) {
      setUploadError('Keterangan upload minimal 8 karakter.')
      return
    }
    if (fileQueue.length + uploadAccess.items.length > 10) {
      setUploadError('Batas lampiran per surat terlampaui.')
      return
    }
    setUploadBusy(true)
    setUploadError('')
    setUploadProgress(0)
    let completed = 0
    try {
      for (const file of fileQueue) {
        await postAttachment(uploadTarget, file, uploadReason.trim())
        completed++
        setUploadProgress(completed)
      }
      setUploadOpen(false)
      setFileQueue([])
      setUploadReason('')
      setAttachmentRevision((x) => x + 1)
      setMessage(`${completed} lampiran berhasil diunggah.`)
      try {
        await reload()
        if (detail?.id === uploadTarget) await open(uploadTarget)
      } catch {
        setError('Lampiran tersimpan, tetapi tampilan belum diperbarui. Muat ulang halaman.')
      }
    } catch (e) {
      setFileQueue((prev) => prev.slice(completed))
      setAttachmentRevision((x) => x + 1)
      if (completed) {
        try {
          await reload()
          if (detail?.id === uploadTarget) await open(uploadTarget)
        } catch {}
      }
      setUploadError(
        `${completed ? `${completed} file berhasil, namun upload terhenti. ` : ''}${e instanceof Error ? e.message : 'Gagal mengunggah lampiran.'}`,
      )
    } finally {
      setUploadBusy(false)
    }
  }
  return (
    <div className="sm-root sdl-sm-r5f6">
      {error && <FloatingToast message={error} kind="error" />}
      {message && <FloatingToast message={message} kind="success" />}
      <DaftarSurat
        setFilter={setFilter}
        search={search}
        setSearch={setSearch}
        beginUpload={beginUpload}
        detail={detail}
        isKabagrenmin={isKabagrenmin}
        canCreate={canCreate}
        busy={busy}
        beginCreate={beginCreate}
        limited={limited}
        pagedList={pagedList}
        open={open}
        setError={setError}
        selected={selected}
        workflowStatuses={workflowStatuses}
        workflowSince={workflowSince}
        awaitingIds={awaitingIds}
        pager={pager}
        loading={loading}
        list={list}
      />
      {detail && (
        <DialogDetail
          closeDetail={closeDetail}
          detail={detail}
          intakeRecord={intakeRecord}
          canEdit={canEdit}
          beginEdit={beginEdit}
          beginUpload={beginUpload}
          awaitingIds={awaitingIds}
          reload={reload}
          open={open}
          attachmentRevision={attachmentRevision}
          history={history}
        />
      )}

      {previewFile && <LampiranPreview file={previewFile} onClose={() => setPreviewFile(null)} />}
      {(creating || editing) && (
        <DialogFormulir
          closeForm={closeForm}
          creating={creating}
          busy={busy}
          save={save}
          form={form}
          change={change}
          extra={extra}
          setExtra={setExtra}
          queueSurat={queueSurat}
          intakeSurat={intakeSurat}
          setPreviewFile={setPreviewFile}
          previewFile={previewFile}
          setIntakeSurat={setIntakeSurat}
          queueIntake={queueIntake}
          intakeFiles={intakeFiles}
          setIntakeFiles={setIntakeFiles}
          intakeError={intakeError}
          requestSubmit={requestSubmit}
        />
      )}
      {submitConfirm && (creating || editing) && (
        <DialogKonfirmasi
          intakeFiles={intakeFiles}
          form={form}
          extra={extra}
          busy={busy}
          setSubmitConfirm={setSubmitConfirm}
          sendIntake={sendIntake}
        />
      )}

      {uploadOpen && (
        <DialogUpload
          closeUpload={closeUpload}
          uploadBusy={uploadBusy}
          upload={upload}
          uploadTarget={uploadTarget}
          setUploadTarget={setUploadTarget}
          setFileQueue={setFileQueue}
          setUploadProgress={setUploadProgress}
          setUploadError={setUploadError}
          uploadOptions={uploadOptions}
          limited={limited}
          uploadDoc={uploadDoc}
          uploadChecking={uploadChecking}
          uploadAccess={uploadAccess}
          enqueue={enqueue}
          fileQueue={fileQueue}
          setPreviewFile={setPreviewFile}
          previewFile={previewFile}
          uploadReason={uploadReason}
          setUploadReason={setUploadReason}
          uploadProgress={uploadProgress}
          uploadError={uploadError}
        />
      )}
    </div>
  )
}
