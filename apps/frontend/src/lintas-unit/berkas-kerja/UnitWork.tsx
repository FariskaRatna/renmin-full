import { useState, useRef, useEffect, useCallback, type FormEvent } from 'react'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import { usePaged } from '../../umum/Pagination'
import type { Unit, RecordItem, LoadState, Details, Person, FormDataItem, Preview, FileItem, TaskItem } from './tipe'
import { blank, MAX_FILES, MAX_SIZE } from './konstanta'
import { request, failText, checkFile } from './api'
import { DaftarBerkas } from './DaftarBerkas'
import { FormBerkas } from './FormBerkas'
import { DetailBerkas } from './DetailBerkas'
import { PratinjauBerkas } from './PratinjauBerkas'
import '../UnitWork.css'

export default function UnitWork({
  unit,
  userID,
  initialRecordID,
  demoAdmin = false,
}: {
  unit: Unit
  userID: string
  initialRecordID?: string
  demoAdmin?: boolean
}) {
  const base = `/api/v1/unit-work/${unit}`
  const [records, setRecords] = useState<RecordItem[]>([])
  const [limited, setLimited] = useState(false)
  const [listState, setListState] = useState<LoadState>('loading')
  const [query, setQuery] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [classFilter, setClassFilter] = useState('semua')
  const [current, setCurrent] = useState<Details | null>(null)
  const [selectedID, setSelectedID] = useState('')
  const [detailState, setDetailState] = useState<'idle' | LoadState>('idle')
  const [people, setPeople] = useState<Person[]>([])
  const [editor, setEditor] = useState(false)
  const [form, setForm] = useState<FormDataItem>(blank)
  const [busy, setBusy] = useState(false)
  const [uploadProgress, setUploadProgress] = useState('')
  const [dragging, setDragging] = useState(false)
  const [recipient, setRecipient] = useState('')
  const [instruction, setInstruction] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [replies, setReplies] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<Preview | null>(null)
  const [previewBusy, setPreviewBusy] = useState(false)
  const [detailTab, setDetailTab] = useState<'files' | 'tasks' | 'history'>('files')
  const previewRef = useRef<Preview | null>(null)
  const listSeq = useRef(0)
  const detailSeq = useRef(0)
  const previewSeq = useRef(0)
  const selectedRef = useRef('')
  const mounted = useRef(false)
  const handledDeepLink = useRef<string | undefined>(undefined)
  const fileInput = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      listSeq.current++
      detailSeq.current++
      previewSeq.current++
      if (previewRef.current) URL.revokeObjectURL(previewRef.current.url)
    }
  }, [])
  const closePreview = useCallback(() => {
    ++previewSeq.current
    if (previewRef.current) URL.revokeObjectURL(previewRef.current.url)
    previewRef.current = null
    setPreview(null)
    setPreviewBusy(false)
  }, [])
  const refreshRecords = useCallback(
    async (searchTerm: string) => {
      const seq = ++listSeq.current
      setListState('loading')
      try {
        const data = await request<{ items: RecordItem[]; limited?: boolean }>(
          `${base}/records?q=${encodeURIComponent(searchTerm)}`,
        )
        if (!mounted.current || seq !== listSeq.current) return
        setRecords(data.items ?? [])
        setLimited(Boolean(data.limited))
        setListState('ready')
      } catch (error) {
        if (!mounted.current || seq !== listSeq.current) return
        setListState('error')
        showToast(failText(error), 'error')
      }
    },
    [base],
  )
  const refreshDetail = useCallback(
    async (id: string) => {
      selectedRef.current = id
      setSelectedID(id)
      const seq = ++detailSeq.current
      setDetailState('loading')
      setCurrent(null)
      setReplies({})
      closePreview()
      try {
        const data = await request<Details>(`${base}/records/${encodeURIComponent(id)}`)
        if (!mounted.current || seq !== detailSeq.current || selectedRef.current !== id) return
        setCurrent(data)
        setDetailState('ready')
      } catch (error) {
        if (!mounted.current || seq !== detailSeq.current) return
        setDetailState('error')
        showToast(failText(error), 'error')
      }
    },
    [base, closePreview],
  )
  const reloadDetail = useCallback(
    async (id: string) => {
      if (!id || selectedRef.current !== id) return
      const seq = ++detailSeq.current
      try {
        const data = await request<Details>(`${base}/records/${encodeURIComponent(id)}`)
        if (!mounted.current || seq !== detailSeq.current || selectedRef.current !== id) return
        setCurrent(data)
        setDetailState('ready')
      } catch (error) {
        if (!mounted.current || seq !== detailSeq.current) return
        showToast(failText(error), 'error')
      }
    },
    [base],
  )
  useEffect(() => {
    setRecords([])
    setCurrent(null)
    setSelectedID('')
    selectedRef.current = ''
    ++detailSeq.current
    setDetailState('idle')
    setListState('loading')
    setClassFilter('semua')
    setQuery('')
    setSubmittedQuery('')
    setPeople([])
    setEditor(false)
    closePreview()
    let active = true
    void refreshRecords('')
    void request<{ items: Person[] }>(`${base}/people`)
      .then((data) => {
        if (active && mounted.current) setPeople(data.items ?? [])
      })
      .catch(() => {})
    return () => {
      active = false
      handledDeepLink.current = undefined
    }
  }, [base, refreshRecords, closePreview])
  useEffect(() => {
    if (!initialRecordID || handledDeepLink.current === initialRecordID) return
    handledDeepLink.current = initialRecordID
    setEditor(false)
    void refreshDetail(initialRecordID)
  }, [initialRecordID, refreshDetail])
  function closeDetail() {
    ++detailSeq.current
    selectedRef.current = ''
    setSelectedID('')
    setCurrent(null)
    setDetailState('idle')
    closePreview()
  }
  function showNew() {
    closeDetail()
    setForm({ ...blank })
    setEditor(true)
  }
  function editRecord() {
    if (!current) return
    setForm({
      category: current.record.category,
      title: current.record.title,
      description: current.record.description,
      classification: current.record.classification,
    })
    setEditor(true)
  }
  async function commit(fn: () => Promise<void>, success: string) {
    if (busy) return
    setBusy(true)
    try {
      await fn()
      showToast(success, 'success')
    } catch (error) {
      showToast(failText(error), 'error')
    } finally {
      if (mounted.current) setBusy(false)
    }
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!form.title.trim() || !form.category.trim()) return
    const active = current
    await commit(
      async () => {
        let id = active?.record.id || ''
        if (active) {
          await request(`${base}/records/${encodeURIComponent(id)}`, 'PATCH', {
            ...form,
            version: active.record.version,
          })
        } else {
          const result = await request<{ id: string }>(`${base}/records`, 'POST', form)
          id = result.id
        }
        setEditor(false)
        await refreshRecords(submittedQuery)
        await refreshDetail(id)
      },
      active ? 'Berkas diperbarui.' : 'Berkas ditambahkan.',
    )
  }
  async function archive() {
    if (!current || busy) return
    const id = current.record.id
    if (
      !(await confirmDialog('Arsipkan berkas ini? Berkas tidak lagi muncul di daftar aktif.', {
        confirmLabel: 'Arsipkan',
        danger: true,
      }))
    )
      return
    await commit(async () => {
      await request(`${base}/records/${encodeURIComponent(id)}`, 'DELETE', {})
      closeDetail()
      await refreshRecords(submittedQuery)
    }, 'Berkas diarsipkan.')
  }
  async function uploadFiles(selected: FileList | File[]) {
    if (!current || busy) return
    const id = current.record.id
    const files = Array.from(selected)
    if (!files.length) return
    const invalid = files.map(checkFile).find(Boolean)
    if (invalid) {
      showToast(invalid, 'error')
      return
    }
    const lampiranCount = current.files.filter((f) => f.purpose !== 'pendukung').length
    if (lampiranCount + files.length > MAX_FILES) {
      showToast(`Hanya tersedia ${MAX_FILES - lampiranCount} slot lampiran pada berkas ini.`, 'error')
      return
    }
    setBusy(true)
    let done = 0
    let failure = ''
    try {
      for (const file of files) {
        setUploadProgress(`Mengunggah ${done + 1} dari ${files.length}…`)
        try {
          const body = new FormData()
          body.append('file', file)
          await request(`${base}/records/${encodeURIComponent(id)}/files`, 'POST', body, true)
          done++
        } catch (error) {
          failure = failText(error)
          break
        }
      }
      await reloadDetail(id)
      if (done) showToast(`${done} lampiran berhasil diunggah.`, 'success')
      if (failure) showToast(`${failure} ${done ? `${files.length - done} lampiran belum selesai.` : ''}`, 'error')
    } finally {
      if (mounted.current) {
        setBusy(false)
        setUploadProgress('')
        setDragging(false)
      }
    }
  }
  async function deleteFile(fileID: string) {
    if (!current || busy) return
    const id = current.record.id
    if (!(await confirmDialog('Hapus lampiran dari berkas ini?', { confirmLabel: 'Hapus', danger: true }))) return
    await commit(async () => {
      await request(`${base}/records/${encodeURIComponent(id)}/files/${encodeURIComponent(fileID)}`, 'DELETE', {})
      await reloadDetail(id)
    }, 'Lampiran dihapus.')
  }
  async function fileBlob(file: FileItem, recordID: string): Promise<Blob> {
    const response = await fetch(
      `${base}/records/${encodeURIComponent(recordID)}/files/${encodeURIComponent(file.id)}`,
      { credentials: 'same-origin', cache: 'no-store' },
    )
    if (!response.ok) {
      if (response.status === 401) throw Error('Sesi berakhir. Silakan masuk kembali.')
      throw Error('Lampiran tidak tersedia atau Anda tidak memiliki akses.')
    }
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.mediaType))
      throw Error('Format lampiran tidak didukung.')
    const array = await response.arrayBuffer()
    if (!array.byteLength || array.byteLength > MAX_SIZE) throw Error('Ukuran lampiran tidak valid.')
    return new Blob([array], { type: file.mediaType })
  }
  async function openPreview(file: FileItem) {
    if (!current || previewBusy) return
    const id = current.record.id
    const seq = ++previewSeq.current
    if (previewRef.current) URL.revokeObjectURL(previewRef.current.url)
    previewRef.current = null
    setPreview(null)
    setPreviewBusy(true)
    try {
      const blob = await fileBlob(file, id)
      if (!mounted.current || seq !== previewSeq.current || selectedRef.current !== id) return
      const next = { name: file.name, type: file.mediaType, url: URL.createObjectURL(blob) }
      previewRef.current = next
      setPreview(next)
    } catch (error) {
      if (mounted.current && seq === previewSeq.current) showToast(failText(error), 'error')
    } finally {
      if (mounted.current && seq === previewSeq.current) setPreviewBusy(false)
    }
  }
  async function download(file: FileItem) {
    if (!current) return
    try {
      const blob = await fileBlob(file, current.record.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = file.name
      a.rel = 'noopener'
      document.body.append(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } catch (error) {
      showToast(failText(error), 'error')
    }
  }
  async function assign(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!current || busy || !recipient || instruction.trim().length < 5) return
    const id = current.record.id
    const target = people.find((p) => p.id === recipient)
    if (
      !(await confirmDialog(`Kirim disposisi kepada ${target?.name || 'penerima terpilih'}?`, {
        confirmLabel: 'Kirim Disposisi',
      }))
    )
      return
    await commit(async () => {
      await request(`${base}/records/${encodeURIComponent(id)}/tasks`, 'POST', {
        to: recipient,
        instruction: instruction.trim(),
        dueDate,
      })
      setRecipient('')
      setInstruction('')
      setDueDate('')
      await reloadDetail(id)
    }, 'Disposisi dikirim.')
  }
  async function taskAction(task: TaskItem, action: 'receive' | 'complete' | 'cancel') {
    if (!current || busy) return
    const id = current.record.id
    const response = action === 'complete' ? (replies[task.id] || '').trim() : ''
    if (action === 'complete' && response.length < 3) {
      showToast('Hasil tindak lanjut minimal 3 karakter.', 'error')
      return
    }
    const labels = {
      receive: 'Terima tugas ini?',
      complete: 'Selesaikan tugas ini?',
      cancel: 'Batalkan disposisi ini?',
    }
    if (
      !(await confirmDialog(labels[action], {
        confirmLabel: action === 'receive' ? 'Terima' : action === 'complete' ? 'Selesaikan' : 'Batalkan',
        ...(action === 'cancel' ? { danger: true } : {}),
      }))
    )
      return
    await commit(
      async () => {
        await request(
          `${base}/records/${encodeURIComponent(id)}/tasks/${encodeURIComponent(task.id)}/${action}`,
          'POST',
          { response },
        )
        setReplies((prev) => {
          const next = { ...prev }
          delete next[task.id]
          return next
        })
        await reloadDetail(id)
      },
      action === 'receive'
        ? 'Tugas diterima.'
        : action === 'complete'
          ? 'Tugas diselesaikan.'
          : 'Disposisi dibatalkan.',
    )
  }
  const visibleRecords = records.filter((item) => classFilter === 'semua' || item.classification === classFilter)

  const { pageItems: pagedRecords, pager } = usePaged(visibleRecords, [classFilter, visibleRecords.length])
  const activeTasks = current?.tasks.filter((t) => ['pending', 'received'].includes(t.status)).length || 0
  const isPreviewImage = preview?.type.startsWith('image/')
  useEffect(() => {
    if (!editor && !preview && !previewBusy) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        if (preview || previewBusy) closePreview()
        else setEditor(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editor, preview, previewBusy, busy, closePreview])
  return (
    <div className="unitwork-r5a sdl-unit-berkas sdl-work-r5f4">
      <section className="sdl-work-r5f4__summary" aria-label="Ringkasan berkas">
        <div>
          <small>Berkas Ditampilkan</small>
          <strong>{records.length}</strong>
          <span>Sesuai hak akses</span>
        </div>
        <div>
          <small>Berkas Penting</small>
          <strong>{records.filter((p) => p.classification === 'penting').length}</strong>
          <span>Dalam hasil daftar</span>
        </div>
        <div>
          <small>Disposisi Aktif</small>
          <strong>{current ? activeTasks : '—'}</strong>
          <span>{current ? 'Pada berkas terpilih' : 'Pilih berkas dahulu'}</span>
        </div>
      </section>
      <DaftarBerkas
        unit={unit}
        showNew={showNew}
        busy={busy}
        setSubmittedQuery={setSubmittedQuery}
        query={query}
        refreshRecords={refreshRecords}
        setQuery={setQuery}
        classFilter={classFilter}
        setClassFilter={setClassFilter}
        listState={listState}
        submittedQuery={submittedQuery}
        limited={limited}
        visibleRecords={visibleRecords}
        pagedRecords={pagedRecords}
        selectedID={selectedID}
        setEditor={setEditor}
        refreshDetail={refreshDetail}
        pager={pager}
      />
      {editor && (
        <FormBerkas busy={busy} setEditor={setEditor} current={current} save={save} form={form} setForm={setForm} />
      )}
      {selectedID && !editor && detailState === 'loading' && (
        <section className="panel sdl-work-details" role="status">
          Memuat detail berkas…
        </section>
      )}
      {selectedID && !editor && detailState === 'error' && (
        <section className="panel sdl-work-details">
          <p>Detail belum dapat dimuat.</p>
          <button className="btn" type="button" onClick={() => void refreshDetail(selectedID)}>
            Coba Lagi
          </button>
          <button className="btn" type="button" onClick={closeDetail}>
            Tutup
          </button>
        </section>
      )}
      {current && !editor && detailState === 'ready' && (
        <DetailBerkas
          current={current}
          busy={busy}
          reloadDetail={reloadDetail}
          editRecord={editRecord}
          archive={archive}
          closeDetail={closeDetail}
          detailTab={detailTab}
          setDetailTab={setDetailTab}
          dragging={dragging}
          setDragging={setDragging}
          uploadFiles={uploadFiles}
          fileInput={fileInput}
          uploadProgress={uploadProgress}
          previewBusy={previewBusy}
          openPreview={openPreview}
          download={download}
          deleteFile={deleteFile}
          activeTasks={activeTasks}
          assign={assign}
          recipient={recipient}
          setRecipient={setRecipient}
          people={people}
          dueDate={dueDate}
          setDueDate={setDueDate}
          instruction={instruction}
          setInstruction={setInstruction}
          userID={userID}
          demoAdmin={demoAdmin}
          taskAction={taskAction}
          replies={replies}
          setReplies={setReplies}
        />
      )}
      {(preview || previewBusy) && (
        <PratinjauBerkas
          closePreview={closePreview}
          preview={preview}
          previewBusy={previewBusy}
          isPreviewImage={isPreviewImage}
        />
      )}
    </div>
  )
}
