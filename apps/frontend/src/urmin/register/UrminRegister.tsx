import { useMemo, useState, useRef, useEffect, type FormEvent } from 'react'
import { useOpsiDropdown, withOpsi } from '../../umum/OpsiDropdown'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import { usePaged } from '../../umum/Pagination'
import { TtdNaskah } from '../../persuratan/TtdNaskah'
import type {
  Kind,
  Entry,
  Draft,
  ArsipSource,
  OutgoingStatus,
  WorkflowDetail,
  QueuedFile,
  StoredFile,
  FilePreview,
  LinkedFile,
} from './tipe'
import { outgoingStatus, blank, validFileName } from './format'
import { schema, MAX_FILE_SIZE } from './skema'
import { useSuratKeluarChoices } from './useSuratKeluarChoices'
import { call, url, workURL, uploadAttachment } from './api'
import { RingkasanRegister } from './RingkasanRegister'
import { DaftarRegister } from './DaftarRegister'
import { DialogBerkasArsip } from './DialogBerkasArsip'
import { DialogBerkasSurat } from './DialogBerkasSurat'
import { DialogAlurSurat } from './DialogAlurSurat'
import { DialogFormulir } from './DialogFormulir'
import { DialogPratinjau } from './DialogPratinjau'
import '../../subbagsumda/SumdaRegister.css'
import '../UrminRegister.css'
import '../SuratKeluar.css'
import '../SuratMasukStatus.css'

export default function UrminRegister({
  kind,
  openFiles,
  initialID,
  initialCreate,
  isKabagrenmin = false,
}: {
  kind: Kind
  openFiles: (id: string) => void
  initialID?: string
  initialCreate?: boolean
  isKabagrenmin?: boolean
}) {
  const kabagOutgoing = isKabagrenmin && kind === 'surat_keluar'
  const sudahKeKabag = (items: Entry[]) =>
    kabagOutgoing ? items.filter((item) => ['submitted', 'approved', 'rejected'].includes(outgoingStatus(item))) : items
  const def = schema[kind]
  const { choices: dynamicChoices, suratOfArahan, arahanIdOf } = useSuratKeluarChoices(kind === 'surat_keluar')
  const opsiDropdown = useOpsiDropdown('urmin', kind === 'arsip' || kind === 'agenda')
  const formFields = useMemo(
    () =>
      withOpsi(
        def.fields.map((f) => (dynamicChoices[f.key] ? { ...f, choices: dynamicChoices[f.key] } : f)),
        kind,
        opsiDropdown,
      ),
    [def, dynamicChoices, kind, opsiDropdown],
  )
  const [records, setRecords] = useState<Entry[]>([])
  const [selected, setSelected] = useState<Entry | null>(null)
  const [form, setForm] = useState<Draft>(() => blank(kind))
  const [tanpaRujukan, setTanpaRujukan] = useState(false)
  const [pesanan, setPesanan] = useState<{ id: string; urut: number } | null>(null)
  const [editing, setEditing] = useState(false)
  const [search, setSearch] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [limited, setLimited] = useState(false)
  const [sort, setSort] = useState<'latest' | 'az'>('latest')
  const [source, setSource] = useState<ArsipSource>('')
  const [outgoingFilter, setOutgoingFilter] = useState<OutgoingStatus>('all')
  const [workflowRecord, setWorkflowRecord] = useState<Entry | null>(null)
  const [naskahPdf, setNaskahPdf] = useState<number | null>(null)
  const [naskahFiles, setNaskahFiles] = useState<{ id: string; name: string }[]>([])
  const [ttdOpen, setTtdOpen] = useState(false)
  const [naskahAsliOpen, setNaskahAsliOpen] = useState(false)
  const [signedFiles, setSignedFiles] = useState<
    { id: string; name: string; size: number; signedAt: string; signer: string; marks: number }[]
  >([])
  const [berkasRecord, setBerkasRecord] = useState<Entry | null>(null)
  const [arsipRecord, setArsipRecord] = useState<Entry | null>(null)
  const [workflowDetail, setWorkflowDetail] = useState<WorkflowDetail | null>(null)
  const [workflowNote, setWorkflowNote] = useState('')
  const [workflowBusy, setWorkflowBusy] = useState(false)
  const [queued, setQueued] = useState<QueuedFile[]>([])
  const queuedRef = useRef<QueuedFile[]>([])
  const [savedFiles, setSavedFiles] = useState<StoredFile[]>([])
  const [filesLoading, setFilesLoading] = useState(false)
  const [preview, setPreview] = useState<FilePreview | null>(null)
  const previewRef = useRef<FilePreview | null>(null)
  const [progress, setProgress] = useState('')
  const [inlineError, setInlineError] = useState('')
  useEffect(() => {
    queuedRef.current = queued
  }, [queued])
  useEffect(() => {
    previewRef.current = preview
  }, [preview])
  useEffect(
    () => () => {
      queuedRef.current.forEach((q) => URL.revokeObjectURL(q.url))
      if (previewRef.current?.temporary) URL.revokeObjectURL(previewRef.current.url)
    },
    [],
  )

  useEffect(() => {
    if (!workflowRecord) return
    const k = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        !ttdOpen &&
        !preview &&
        !workflowBusy &&
        !berkasRecord &&
        !document.querySelector('.sdl-confirm-shade')
      )
        setWorkflowRecord(null)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [workflowRecord, ttdOpen, preview, workflowBusy, berkasRecord])
  async function load(q = '', src = source) {
    const data = await call<{ items: Entry[]; limited: boolean }>(
      `${url}?kind=${kind}&q=${encodeURIComponent(q)}${src ? `&source=${src}` : ''}`,
    )
    setRecords(sudahKeKabag(data.items))
    setLimited(data.limited)
    setAppliedSearch(q)
  }
  useEffect(() => {
    if (kind !== 'arsip') return
    let alive = true
    setLoading(true)
    call<{ items: Entry[]; limited: boolean }>(
      `${url}?kind=${kind}&q=${encodeURIComponent(appliedSearch)}${source ? `&source=${source}` : ''}`,
    )
      .then((data) => {
        if (alive) {
          setRecords(sudahKeKabag(data.items))
          setLimited(data.limited)
        }
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : 'Gagal memuat data')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, kind])
  useEffect(() => {
    let alive = true
    setRecords([])
    setSelected(null)
    setForm(blank(kind))
    setEditing(false)
    setSearch('')
    setAppliedSearch('')
    setError('')
    setNotice('')
    setLimited(false)
    setLoading(true)
    setSource('')
    call<{ items: Entry[]; limited: boolean }>(`${url}?kind=${kind}`)
      .then((data) => {
        if (alive) {
          setRecords(sudahKeKabag(data.items))
          setLimited(data.limited)
        }
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : 'Tidak bisa memuat data')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [kind])
  useEffect(() => {
    if (!editing) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy && !preview) closeEditor()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [editing, busy, preview, queued])

  useEffect(() => {
    if (notice) showToast(notice, 'success')
  }, [notice])
  useEffect(() => {
    if (error) showToast(error, 'error')
  }, [error])
  const sorted = useMemo(
    () =>
      [...records].sort((a, b) =>
        sort === 'az'
          ? a.title.localeCompare(b.title, 'id')
          : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    [records, sort],
  )
  const displayed = useMemo(
    () =>
      kind !== 'surat_keluar' || outgoingFilter === 'all'
        ? sorted
        : sorted.filter((item) => outgoingStatus(item) === outgoingFilter),
    [kind, outgoingFilter, sorted],
  )
  const { pageItems: pagedRows, pager } = usePaged(displayed, [kind, outgoingFilter, source, records.length])
  const countStatus = (status: OutgoingStatus) =>
    status === 'all' ? records.length : records.filter((item) => outgoingStatus(item) === status).length
  const deepLinkOpened = useRef('')
  useEffect(() => {
    if (initialID) {
      const item = records.find((p) => p.id === initialID)
      if (item) {
        setSelected(item)
        if (kind === 'surat_keluar' && deepLinkOpened.current !== initialID) {
          deepLinkOpened.current = initialID
          void openWorkflow(item)
        }
      }
    }
  }, [initialID, records])
  useEffect(() => {
    if (initialCreate && !kabagOutgoing) {
      newRecord()
    }
  }, [initialCreate])
  const flagged = records.filter((p) => p.classification === 'penting').length
  const detail = (p: Entry) =>
    schema[kind].fields
      .slice(0, 2)
      .map((f) => p.fields[f.key])
      .filter(Boolean)
      .join(' · ')

  function clearQueued() {
    queuedRef.current.forEach((q) => URL.revokeObjectURL(q.url))
    queuedRef.current = []
    setQueued([])
  }
  function dismissPreview() {
    if (previewRef.current?.temporary) URL.revokeObjectURL(previewRef.current.url)
    previewRef.current = null
    setPreview(null)
  }
  useEffect(() => {
    if (!preview) return
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault()
        dismissPreview()
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [preview])
  async function closeEditor() {
    if (busy) return
    if (
      queuedRef.current.length &&
      !(await confirmDialog('Batalkan lampiran yang belum disimpan?', { confirmLabel: 'Tutup Form', danger: true }))
    )
      return
    dismissPreview()
    clearQueued()
    setSavedFiles([])
    setEditing(false)
    setProgress('')
    setInlineError('')
  }
  async function refreshSavedFiles(workRecordID: string) {
    const result = await call<{ files: StoredFile[] }>(`${workURL}${encodeURIComponent(workRecordID)}`)
    setSavedFiles(result.files.filter((f) => f.purpose !== 'pendukung'))
  }
  function newRecord() {
    dismissPreview()
    clearQueued()
    setSavedFiles([])
    setSelected(null)
    setForm(blank(kind))
    setTanpaRujukan(false)
    setPesanan(null)
    if (kind === 'surat_keluar')
      void call<{ id: string; urut: number }>(`${url}nomor-urut`, 'POST', {})
        .then((p) => setPesanan({ id: p.id, urut: p.urut }))
        .catch((e) =>
          showToast(
            `Kode register belum bisa dipesan; nomor akan terbit saat disimpan. ${e instanceof Error ? e.message : ''}`,
            'error',
          ),
        )
    setEditing(true)
    setError('')
    setNotice('')
    setInlineError('')
    setProgress('')
  }
  function edit(p: Entry) {
    if (kind === 'surat_keluar' && !['draft', 'rejected'].includes(outgoingStatus(p))) {
      showToast('Surat yang diajukan tidak dapat diedit sampai dikembalikan untuk revisi.', 'error')
      return
    }
    dismissPreview()
    clearQueued()
    setSavedFiles([])
    setSelected(p)
    setForm({
      kind,
      code: p.code,
      title: p.title,
      classification: p.classification,
      fields: { ...p.fields },
      version: p.version,
    })
    setTanpaRujukan(kind === 'surat_keluar' && !p.fields.rujukanArahan && !p.fields.rujukanSurat)
    setEditing(true)
    setError('')
    setNotice('')
    setInlineError('')
    setProgress('')
    if (kind === 'surat_keluar') {
      setFilesLoading(true)
      void refreshSavedFiles(p.workRecordId)
        .catch((e) => setInlineError(e instanceof Error ? e.message : 'Lampiran tidak bisa dimuat'))
        .finally(() => setFilesLoading(false))
    }
  }
  function stageFiles(files: FileList | null) {
    if (!files) return
    setInlineError('')
    const accepted: QueuedFile[] = []
    let issue = ''
    const available = 10 - savedFiles.length - queuedRef.current.length
    for (const file of Array.from(files)) {
      if (accepted.length >= available) {
        issue = 'Maksimal 10 lampiran aktif per surat.'
        break
      }
      if (!validFileName(file.name) || !['application/pdf', 'image/jpeg', 'image/png', ''].includes(file.type)) {
        issue = `Format tidak didukung: ${file.name}`
        continue
      }
      if (file.size === 0 || file.size > MAX_FILE_SIZE) {
        issue = `${file.name}: ukuran harus 1 byte–5 MiB.`
        continue
      }
      accepted.push({ id: `${Date.now()}-${Math.random()}`, file, url: URL.createObjectURL(file) })
    }
    if (accepted.length) {
      queuedRef.current = [...queuedRef.current, ...accepted]
      setQueued(queuedRef.current)
    }
    if (issue) {
      setInlineError(issue)
      showToast(issue, 'error')
    }
  }
  function unstage(id: string) {
    const item = queuedRef.current.find((q) => q.id === id)
    if (!item) return
    if (previewRef.current?.url === item.url) dismissPreview()
    URL.revokeObjectURL(item.url)
    queuedRef.current = queuedRef.current.filter((q) => q.id !== id)
    setQueued(queuedRef.current)
  }
  function showStaged(file: QueuedFile) {
    dismissPreview()
    setPreview({
      name: file.file.name,
      mime: file.file.type || (/\.pdf$/i.test(file.file.name) ? 'application/pdf' : 'image/jpeg'),
      url: file.url,
      temporary: false,
    })
  }
  async function showSaved(file: StoredFile, recordID: string) {
    setInlineError('')
    try {
      const response = await fetch(`${workURL}${encodeURIComponent(recordID)}/files/${encodeURIComponent(file.id)}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!response.ok) throw Error(`Gagal membuka lampiran (HTTP ${response.status})`)
      const blob = new Blob([await response.arrayBuffer()], { type: file.mediaType })
      const objectURL = URL.createObjectURL(blob)
      dismissPreview()
      setPreview({ name: file.name, mime: file.mediaType, url: objectURL, temporary: true })
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Gagal membuka lampiran'
      setInlineError(msg)
      showToast(msg, 'error')
    }
  }
  async function showSigned(recordID: string, file: { id: string; name: string }) {
    try {
      const response = await fetch(
        `${url}${encodeURIComponent(recordID)}/signed-files/${encodeURIComponent(file.id)}`,
        { credentials: 'same-origin', cache: 'no-store' },
      )
      if (!response.ok) throw Error(`Gagal membuka naskah bertanda tangan (HTTP ${response.status})`)
      const objectURL = URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: 'application/pdf' }))
      dismissPreview()
      setPreview({ name: file.name, mime: 'application/pdf', url: objectURL, temporary: true })
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal membuka naskah bertanda tangan', 'error')
    }
  }
  async function showLinked(file: LinkedFile) {
    try {
      const response = await fetch(file.url, { credentials: 'same-origin', cache: 'no-store' })
      if (!response.ok) throw Error(`Gagal membuka berkas (HTTP ${response.status})`)
      const blob = new Blob([await response.arrayBuffer()], { type: file.mime })
      dismissPreview()
      setPreview({ name: file.name, mime: file.mime, url: URL.createObjectURL(blob), temporary: true })
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal membuka berkas', 'error')
    }
  }
  async function deleteSaved(file: StoredFile, recordID: string) {
    if (!(await confirmDialog(`Hapus lampiran ${file.name}?`, { confirmLabel: 'Hapus', danger: true }))) return
    if (busy) return
    setBusy(true)
    setInlineError('')
    try {
      await call(`${workURL}${encodeURIComponent(recordID)}/files/${encodeURIComponent(file.id)}`, 'DELETE', {})
      await refreshSavedFiles(recordID)
      setNotice('Lampiran berhasil dihapus.')
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Gagal menghapus lampiran'
      setInlineError(msg)
      showToast(msg, 'error')
    } finally {
      setBusy(false)
    }
  }
  async function run(action: () => Promise<void>, message: string) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    setInlineError('')
    try {
      await action()
      setNotice(message)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Gagal menghubungi API'
      setError(msg)
      setInlineError(msg)
    } finally {
      setProgress('')
      setBusy(false)
    }
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void run(async () => {
      let row: Entry
      if (kind === 'surat_keluar') form.fields.statusAdministrasi = 'Draft'
      if (selected) {
        const changed =
          selected.code !== form.code ||
          selected.title !== form.title ||
          selected.classification !== form.classification ||
          JSON.stringify(selected.fields) !== JSON.stringify(form.fields)
        if (changed) await call(`${url}${selected.id}`, 'PATCH', form)
        row = changed ? await call<Entry>(`${url}${selected.id}`) : selected
      } else {
        const created = await call<{ id: string; workRecordId: string }>(
          kind === 'surat_keluar' && pesanan ? `${url}?reservasi=${encodeURIComponent(pesanan.id)}` : url,
          'POST',
          form,
        )
        setPesanan(null)
        row = {
          id: created.id,
          workRecordId: created.workRecordId,
          kind,
          code: form.code,
          title: form.title,
          classification: form.classification,
          fields: { ...form.fields },
          version: 1,
          createdAt: new Date().toISOString(),
        }
        setSelected(row)
        row = await call<Entry>(`${url}${created.id}`).catch(() => row)
      }
      setSelected(row)
      setForm({
        kind,
        code: row.code,
        title: row.title,
        classification: row.classification,
        fields: { ...row.fields },
        version: row.version,
      })
      let uploaded = 0
      const filesToUpload = [...queuedRef.current]
      for (const item of filesToUpload) {
        setProgress(`Mengunggah lampiran ${uploaded + 1} dari ${filesToUpload.length}: ${item.file.name}`)
        try {
          await uploadAttachment(row.workRecordId, item.file)
        } catch (e) {
          await refreshSavedFiles(row.workRecordId).catch(() => undefined)
          throw Error(
            `Data surat sudah tersimpan. ${uploaded} lampiran berhasil diunggah; ${item.file.name} gagal: ${e instanceof Error ? e.message : 'Upload gagal'}. Klik Simpan lagi untuk mengulang lampiran yang tersisa.`,
          )
        }
        uploaded++
        unstage(item.id)
      }
      await refreshSavedFiles(row.workRecordId).catch(() => undefined)
      await load(appliedSearch)
      setEditing(false)
      setSelected(null)
    }, 'Surat dan lampiran berhasil disimpan.')
  }
  async function loadSigned(id: string) {
    try {
      const r = await call<{
        items: { id: string; name: string; size: number; signedAt: string; signer: string; marks: number }[]
      }>(`${url}${encodeURIComponent(id)}/signed-files`)
      setSignedFiles(r.items || [])
    } catch {
      setSignedFiles([])
    }
  }
  async function afterSigned(message: string) {
    setTtdOpen(false)
    if (!workflowRecord) return
    try {
      setWorkflowDetail(await call<WorkflowDetail>(`${url}${encodeURIComponent(workflowRecord.id)}/workflow`))
      await loadSigned(workflowRecord.id)
      await load(appliedSearch)
    } catch {}
    showToast(message, 'success')
  }
  async function openWorkflow(p: Entry) {
    setWorkflowRecord(p)
    setWorkflowDetail(null)
    setWorkflowNote('')
    setNaskahPdf(null)
    setNaskahFiles([])
    setSignedFiles([])
    setTtdOpen(false)
    setNaskahAsliOpen(false)
    setWorkflowBusy(true)
    try {
      const item = await call<WorkflowDetail>(`${url}${encodeURIComponent(p.id)}/workflow`)
      setWorkflowDetail(item)
      if (item.status === 'approved') void loadSigned(p.id)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal memuat alur persetujuan', 'error')
      setWorkflowRecord(null)
    } finally {
      setWorkflowBusy(false)
    }
  }
  async function workflowAction(action: 'submit' | 'approve' | 'reject') {
    if (!workflowRecord || !workflowDetail || workflowBusy) return
    if (action === 'reject' && workflowNote.trim().length < 8) {
      showToast('Alasan pengembalian minimal 8 karakter.', 'error')
      return
    }
    const message =
      action === 'submit'
        ? 'Ajukan surat ini kepada Kabagrenmin? Setelah diajukan, berkas tidak dapat diubah.'
        : action === 'approve'
          ? 'Setujui pengajuan surat ini? Persetujuan bukan tanda tangan elektronik.'
          : 'Kembalikan surat ini untuk diperbaiki?'
    if (
      !(await confirmDialog(message, {
        confirmLabel: action === 'submit' ? 'Ajukan' : action === 'approve' ? 'Setujui' : 'Kembalikan',
        danger: action === 'reject',
      }))
    )
      return
    setWorkflowBusy(true)
    try {
      await call(`${url}${encodeURIComponent(workflowRecord.id)}/${action}`, 'POST', {
        version: workflowDetail.version,
        note: workflowNote.trim(),
      })
      const updated = await call<WorkflowDetail>(`${url}${encodeURIComponent(workflowRecord.id)}/workflow`)
      setWorkflowDetail(updated)
      setWorkflowNote('')
      await load(appliedSearch)
      showToast(
        action === 'submit'
          ? 'Surat diajukan ke Kabagrenmin.'
          : action === 'approve'
            ? 'Surat disetujui; menunggu proses tanda tangan elektronik.'
            : 'Surat dikembalikan untuk revisi.',
        'success',
      )
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Proses surat gagal', 'error')
    } finally {
      setWorkflowBusy(false)
    }
  }
  async function remove(p: Entry) {
    if (kind === 'surat_keluar' && !['draft', 'rejected'].includes(outgoingStatus(p))) {
      showToast('Surat yang sudah diajukan tidak bisa diarsipkan dari daftar ini.', 'error')
      return
    }
    if (
      !(await confirmDialog(`Arsipkan ${p.title}? Riwayat tetap tersimpan.`, {
        confirmLabel: 'Arsipkan',
        danger: true,
      }))
    )
      return
    void run(async () => {
      await call(`${url}${p.id}`, 'DELETE', {})
      setSelected(null)
      setEditing(false)
      await load(appliedSearch)
    }, 'Data berhasil diarsipkan.')
  }
  function searchRecords(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void run(() => load(search.trim()), '')
  }
  function resetSearch() {
    setSearch('')
    void run(() => load(''), '')
  }
  function changeField(key: string, value: string) {
    setForm((v) => {
      const fields = { ...v.fields, [key]: value }
      if (kind === 'surat_keluar' && key === 'rujukanArahan' && suratOfArahan[value])
        fields.rujukanSurat = suratOfArahan[value]
      if (kind === 'surat_keluar' && key === 'rujukanArahan') fields.rujukanArahanId = arahanIdOf[value] ?? ''
      return { ...v, fields }
    })
  }
  const rujukanSuratLocked = kind === 'surat_keluar' && Boolean(suratOfArahan[form.fields.rujukanArahan || ''])
  function chooseRujukan(tanpa: boolean) {
    setTanpaRujukan(tanpa)
    if (tanpa)
      setForm((v) => ({ ...v, fields: { ...v.fields, rujukanArahan: '', rujukanSurat: '', rujukanArahanId: '' } }))
  }
  const RUJUKAN_KEYS = ['rujukanArahan', 'rujukanSurat']

  return (
    <div className="sumda-r5b urmin-r5d">
      {kind !== 'surat_keluar' && <RingkasanRegister def={def} loading={loading} records={records} flagged={flagged} />}

      <DaftarRegister
        def={def}
        kind={kind}
        kabagOutgoing={kabagOutgoing}
        newRecord={newRecord}
        searchRecords={searchRecords}
        search={search}
        setSearch={setSearch}
        busy={busy}
        source={source}
        setSource={setSource}
        sort={sort}
        setSort={setSort}
        run={run}
        load={load}
        appliedSearch={appliedSearch}
        resetSearch={resetSearch}
        records={records}
        outgoingFilter={outgoingFilter}
        setOutgoingFilter={setOutgoingFilter}
        loading={loading}
        countStatus={countStatus}
        limited={limited}
        displayed={displayed}
        pagedRows={pagedRows}
        selected={selected}
        workflowRecord={workflowRecord}
        openWorkflow={openWorkflow}
        detail={detail}
        edit={edit}
        setBerkasRecord={setBerkasRecord}
        setArsipRecord={setArsipRecord}
        openFiles={openFiles}
        remove={remove}
        pager={pager}
      />

      {arsipRecord && (
        <DialogBerkasArsip
          setArsipRecord={setArsipRecord}
          arsipRecord={arsipRecord}
          showLinked={showLinked}
          openFiles={openFiles}
        />
      )}
      {berkasRecord && (
        <DialogBerkasSurat
          setBerkasRecord={setBerkasRecord}
          berkasRecord={berkasRecord}
          showSaved={showSaved}
          openFiles={openFiles}
        />
      )}
      {workflowRecord && (
        <DialogAlurSurat
          workflowBusy={workflowBusy}
          setWorkflowRecord={setWorkflowRecord}
          workflowRecord={workflowRecord}
          workflowDetail={workflowDetail}
          signedFiles={signedFiles}
          kabagOutgoing={kabagOutgoing}
          workflowNote={workflowNote}
          setWorkflowNote={setWorkflowNote}
          naskahPdf={naskahPdf}
          workflowAction={workflowAction}
          naskahFiles={naskahFiles}
          setTtdOpen={setTtdOpen}
          showSigned={showSigned}
          naskahAsliOpen={naskahAsliOpen}
          setNaskahAsliOpen={setNaskahAsliOpen}
          showSaved={showSaved}
          setNaskahPdf={setNaskahPdf}
          setNaskahFiles={setNaskahFiles}
        />
      )}
      {editing && (
        <DialogFormulir
          busy={busy}
          closeEditor={closeEditor}
          def={def}
          selected={selected}
          kind={kind}
          save={save}
          form={form}
          pesanan={pesanan}
          setForm={setForm}
          tanpaRujukan={tanpaRujukan}
          chooseRujukan={chooseRujukan}
          formFields={formFields}
          RUJUKAN_KEYS={RUJUKAN_KEYS}
          changeField={changeField}
          rujukanSuratLocked={rujukanSuratLocked}
          suratOfArahan={suratOfArahan}
          stageFiles={stageFiles}
          queued={queued}
          savedFiles={savedFiles}
          filesLoading={filesLoading}
          showSaved={showSaved}
          deleteSaved={deleteSaved}
          showStaged={showStaged}
          unstage={unstage}
          inlineError={inlineError}
          progress={progress}
        />
      )}
      {preview && <DialogPratinjau dismissPreview={dismissPreview} preview={preview} />}
      {ttdOpen && workflowRecord && workflowDetail && (
        <TtdNaskah
          registerId={workflowRecord.id}
          workRecordId={workflowRecord.workRecordId}
          version={workflowDetail.version}
          title={workflowRecord.title}
          files={naskahFiles}
          onClose={() => setTtdOpen(false)}
          onDone={(m) => void afterSigned(m)}
        />
      )}
    </div>
  )
}
