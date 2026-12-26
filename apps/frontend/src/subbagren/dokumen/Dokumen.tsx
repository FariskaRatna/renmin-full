import { useState, useRef, useCallback, useEffect, useMemo, type ReactNode } from 'react'
import type { Sumber } from '../SumberSurat'
import { type Dialog, rupiah, FormDialog } from '../Progar'
import { type Katalog, type Tahap, periodeLabel, DokumenDialog } from '../DokumenTahap'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import { REVISI_ANGGARAN, RINGKASAN_JENIS, RingkasanRealisasi, RevisiAnggaran } from '../Dalgar'
import { LampiranPreview } from '../../umum/LampiranPreview'
import {
  LAPORAN,
  REVISI,
  PINDAH_KE_REVISI,
  DALGAR,
  JENIS,
  ERRORS,
  LAMPIRAN_DOK_ACCEPT,
  alurDokumen,
  labelJenis,
  BASE,
} from './konstanta'
import type { Doc, Tree, Caps, LampiranDok } from './tipe'
import { api } from './api'
import { buildChains, tgl } from './format'
import { DetailDialog } from './DetailDialog'
import { RiwayatDialog } from './RiwayatDialog'
import '../Progar.css'

export default function Dokumen({
  userId,
  mode = 'rancang',
  onOpenRancang,
  onOpenFinal,
  onOpenSumber,
}: {
  userId: string
  mode?: 'rancang' | 'final' | 'laporan' | 'revisi'
  onOpenRancang?: () => void
  onOpenFinal?: () => void
  onOpenSumber?: (s: Sumber) => void
}) {
  const final = mode === 'final'
  const dalgar = mode === 'laporan' || mode === 'revisi'
  const kind =
    mode === 'laporan' ? ('laporan' as const) : mode === 'revisi' ? ('revisi' as const) : ('dokumen' as const)
  const groupJenis = mode === 'laporan' ? LAPORAN : mode === 'revisi' ? [...REVISI, ...PINDAH_KE_REVISI] : null
  const inGroup = (d: { jenis: string }) =>
    groupJenis ? groupJenis.includes(d.jenis) : !DALGAR.includes(d.jenis) && !PINDAH_KE_REVISI.includes(d.jenis)
  const jenisOptions = JENIS.filter(([k]) => inGroup({ jenis: k }))
  const [jenisF, setJenisF] = useState('')
  const [statusF, setStatusF] = useState<'' | 'proses' | 'selesai'>('')
  const thisYear = new Date().getFullYear()
  const [tahun, setTahun] = useState<number | 'semua'>('semua')
  const [docs, setDocs] = useState<Doc[] | null>(null)
  const [tree, setTree] = useState<Tree | null>(null)
  const [caps, setCaps] = useState<Caps | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [dokDialog, setDokDialog] = useState<{ mode: 'create' | 'edit' | 'tahap'; doc?: Doc; tahapId?: string } | null>(
    null,
  )
  const [detailId, setDetailId] = useState<string | null>(null)
  const [katalog, setKatalog] = useState<Katalog | null>(null)
  const [riwayat, setRiwayat] = useState<Doc[] | null>(null)
  const [uploading, setUploading] = useState('')
  const [preview, setPreview] = useState<{ url: string; name: string; mime: string } | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const lampRef = useRef<HTMLInputElement | null>(null)
  const target = useRef<Doc | null>(null)

  const loadSeq = useRef(0)
  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    setLoading(true)
    setError('')
    try {
      const c = caps ?? (await api<Caps>('/capabilities'))
      if (seq !== loadSeq.current) return
      setCaps(c)
      if (!c.canRead) return
      const [d, t, k] = await Promise.all([
        api<{ items: Doc[] }>('/dokumen?tahun=semua'),
        Promise.resolve<Tree | null>(null),
        katalog ? Promise.resolve(katalog) : api<Katalog>('/tahap-katalog').catch(() => null),
      ])
      if (seq !== loadSeq.current) return
      setDocs(d.items)
      setTree(t)
      setKatalog(k)
    } catch (e) {
      if (seq === loadSeq.current) setError(e instanceof Error ? e.message : 'Data tidak dapat dimuat.')
    } finally {
      if (seq === loadSeq.current) setLoading(false)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    void load()
  }, [load])

  const years = useMemo(
    () => [...new Set([...(docs ?? []).map((d) => d.tahun), thisYear])].sort((a, b) => b - a),
    [docs, thisYear],
  )
  const canManage = Boolean(caps?.canManage)
  const canSahkan = Boolean(caps?.canSahkan)
  const linkOptions = useMemo(
    () => [
      { value: '', label: '— Tidak dikaitkan —' },
      ...(tree?.programs ?? []).flatMap((p) => [
        { value: `p:${p.id}`, label: `Program ${p.kode} — ${p.nama}` },
        ...p.kegiatan.map((k) => ({ value: `k:${k.id}`, label: `    Kegiatan ${p.kode} · ${k.kode} — ${k.nama}` })),
      ]),
    ],
    [tree],
  )
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    await fn()
    showToast(ok, 'success')
    await load()
  }
  const guard = async (fn: () => Promise<void>) => {
    try {
      await fn()
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal.', 'error')
    }
  }
  const payload = (v: Record<string, string>) => ({
    jenis: v.jenis,
    judul: v.judul,
    nomor: v.nomor,
    tanggal: v.tanggal,
    keterangan: v.keterangan,
    programId: v.link.startsWith('p:') ? v.link.slice(2) : '',
    kegiatanId: v.link.startsWith('k:') ? v.link.slice(2) : '',
  })
  const fields = (): Dialog['fields'] => [
    {
      key: 'jenis',
      label: 'Jenis Dokumen',
      type: 'select',
      required: true,
      max: 20,
      options: JENIS.map(([value, label]) => ({ value, label })),
    },
    {
      key: 'judul',
      label: 'Judul Dokumen',
      required: true,
      max: 240,
      placeholder: 'mis. DIPA Satker Densus 88 AT Polri TA 2026',
    },
    { key: 'nomor', label: 'Nomor Dokumen', max: 120, half: true, placeholder: 'mis. SP DIPA-060.01.1.xxxxx/2026' },
    { key: 'tanggal', label: 'Tanggal Dokumen', type: 'date', max: 10, half: true },
    { key: 'keterangan', label: 'Keterangan', type: 'textarea', max: 1000 },
  ]
  const chains = useMemo(() => buildChains(docs ?? []), [docs])
  const chainOf = useMemo(() => {
    const m = new Map<string, Doc[]>()
    for (const list of chains.values()) for (const d of list) m.set(d.id, list)
    return m
  }, [chains])
  const linkOf = (d: Doc) => (d.kegiatan ? `k:${d.kegiatan.id}` : d.program ? `p:${d.program.id}` : '')

  const add = () => setDokDialog({ mode: 'create' })
  const edit = (d: Doc) => setDokDialog({ mode: 'edit', doc: d })
  const tambahTahap = (d: Doc) => setDokDialog({ mode: 'tahap', doc: d })
  const ubahTahap = (d: Doc, t: Tahap) => setDokDialog({ mode: 'tahap', doc: d, tahapId: t.id })
  const punyaTahap = (d: Doc) => (katalog?.jenis[d.jenis] ?? []).length > 0
  const tanpaSah = (d: Doc) => Boolean(katalog?.tanpaSah?.includes(d.jenis))
  const bisaSelesai = (d: Doc) => tanpaSah(d) && d.status === 'draft' && !d.final
  const dipaTerbit = (d: Doc) =>
    d.tahap.find(
      (t) => t.pekerjaan === 'dipa_baru' && t.cekStatus === 'diterima' && t.berkas.some((b) => b.slot === 'dipa'),
    )
  const syaratDipa = (d: Doc) => d.jenis !== 'revisi_rpd' || (Boolean(dipaTerbit(d)) && Boolean(d.dipaId))
  const siapSelesai = (d: Doc) => d.tahap.length > 0 && semuaDiterima(d) && syaratDipa(d)
  const alasanBelumSelesai = (d: Doc) =>
    d.tahap.length === 0
      ? 'Catat minimal satu tahap pekerjaan dulu'
      : !semuaDiterima(d)
        ? 'Tunggu semua tahap diterima Kasubbagren'
        : !dipaTerbit(d)
          ? 'Tahap "DIPA baru terbit" (dengan PDF DIPA) harus dicatat dan diterima dulu'
          : 'Tautkan dokumen DIPA terkait dulu'
  const dipaOptions = (d: Doc) =>
    (docs ?? []).filter(
      (x) =>
        (x.jenis === 'dipa' || x.jenis === 'revisi_dipa') &&
        x.tahun === d.tahun &&
        x.status !== 'ditolak' &&
        !x.digantikan,
    )
  const pilihDipa = (d: Doc) => {
    const nomorTahap =
      d.tahap
        .filter((t) => t.pekerjaan === 'dipa_baru')
        .map((t) => t.isian.nomor)
        .filter(Boolean)
        .pop() ?? ''
    const opts = dipaOptions(d)
    const cocok = opts.find((x) => nomorTahap && x.nomor.trim() === nomorTahap.trim())
    setDialog({
      title: 'DIPA Terkait',
      eyebrow: `REVISI RPD · TA ${d.tahun}`,
      context: d.judul,
      fields: [
        {
          key: 'dipaId',
          label: 'Dokumen DIPA hasil revisi ini',
          type: 'select',
          max: 40,
          options: [
            { value: '', label: '— Belum ditautkan —' },
            ...opts.map((x) => ({
              value: x.id,
              label: `${x.jenisLabel} — ${x.judul}${x.nomor ? ` (${x.nomor})` : ''} · ${x.status === 'disahkan' ? 'Sah' : 'Draf'}`,
            })),
          ],
          hint: opts.length
            ? nomorTahap
              ? `Nomor di tahap "DIPA baru terbit": ${nomorTahap}${cocok ? ' (cocok dengan salah satu dokumen)' : ''}.`
              : 'Catat Revisi DIPA di menu Revisi Anggaran bila belum ada di daftar.'
            : `Belum ada DIPA TA ${d.tahun}. Unggah DIPA di Dokumen Perancangan atau Revisi DIPA di menu Revisi Anggaran.`,
        },
      ],
      values: { dipaId: d.dipaId ?? cocok?.id ?? '' },
      submitLabel: 'Simpan',
      onSubmit: (v) =>
        run(
          () => api(`/dokumen/${d.id}/dipa`, 'PUT', { dipaId: v.dipaId, version: d.version }),
          v.dipaId ? 'DIPA terkait disimpan.' : 'Tautan DIPA dilepas.',
        ),
    })
  }
  const tautanDipa = (d: Doc): ReactNode => {
    const buka = (x: Doc) => (
      <button
        key={x.id}
        type="button"
        className="sdl-progar__file is-full"
        onClick={() => setDetailId(x.id)}
        title="Buka dokumen"
      >
        {x.jenisLabel} — {x.judul}
        {x.nomor ? ` (${x.nomor})` : ''}
      </button>
    )
    if (d.jenis === 'revisi_rpd') {
      const x = (docs ?? []).find((y) => y.id === d.dipaId)
      return (
        <>
          <dt>DIPA terkait</dt>
          <dd className="sdl-progar__anggaran">
            <span>
              {x ? buka(x) : <span className="sdl-progar__muted">Belum ditautkan</span>}
              {canManage && !d.final && (
                <button type="button" className="sdl-progar__mini" onClick={() => pilihDipa(d)}>
                  {x ? 'Ganti' : 'Pilih DIPA'}
                </button>
              )}
            </span>
          </dd>
        </>
      )
    }
    if (d.jenis === 'dipa' || d.jenis === 'revisi_dipa') {
      const rs = (docs ?? []).filter((y) => y.jenis === 'revisi_rpd' && y.dipaId === d.id)
      return rs.length ? (
        <>
          <dt>Revisi RPD terkait</dt>
          <dd>{rs.map(buka)}</dd>
        </>
      ) : null
    }
    return null
  }
  const signedOf = (d: Doc) =>
    d.tahap.flatMap((t) => t.berkas.filter((b) => b.slot === 'dokumen_sah').map((b) => ({ t, b })))
  const hasPdf = (d: Doc) => Boolean(d.berkas) || signedOf(d).length > 0
  const semuaDiterima = (d: Doc) => d.tahap.every((t) => t.cekStatus === 'diterima')
  const perluDicek = (d: Doc) =>
    canSahkan && tahapTerbukaRaw(d)
      ? d.tahap.filter((t) => t.cekStatus === 'menunggu' && t.updatedBy !== userId).length
      : 0
  const tahapTerbukaRaw = (d: Doc) => !d.final && (d.status === 'draft' || (d.status === 'disahkan' && !d.digantikan))
  async function cek(d: Doc, t: Tahap, keputusan: 'diterima' | 'dikembalikan', catatan = '') {
    await run(
      () => api(`/dokumen/${d.id}/tahap/${t.id}/cek`, 'POST', { keputusan, catatan, version: t.version }),
      keputusan === 'diterima' ? 'Tahap diterima.' : 'Tahap dikembalikan ke operator.',
    )
  }
  const kembalikan = (d: Doc, t: Tahap) =>
    setDialog({
      title: 'Kembalikan Tahap',
      eyebrow: 'PEMERIKSAAN TAHAP',
      danger: true,
      context: `${t.pekerjaanLabel} — ${d.judul}`,
      fields: [
        {
          key: 'catatan',
          label: 'Apa yang perlu diperbaiki?',
          type: 'textarea',
          required: true,
          max: 500,
          hint: 'Minimal 8 karakter.',
        },
      ],
      values: { catatan: '' },
      submitLabel: 'Kembalikan',
      onSubmit: (v) => cek(d, t, 'dikembalikan', v.catatan),
    })
  const [hanyaCek, setHanyaCek] = useState(false)
  const tahapTerbuka = tahapTerbukaRaw
  const ubahAnggaran = (d: Doc) =>
    setDialog({
      title: 'Anggaran (estimasi)',
      eyebrow: `${d.jenisLabel.toUpperCase()} · TA ${d.tahun}`,
      context: d.judul,
      fields: [
        {
          key: 'anggaran',
          label: 'Estimasi anggaran (Rp)',
          type: 'rupiah',
          max: 16,
          hint: 'Kosongkan untuk menghapus estimasi.',
        },
        {
          key: 'hibah',
          label: 'Sumber dana',
          type: 'select',
          max: 5,
          options: [
            { value: 'tidak', label: 'Rupiah murni / bukan hibah' },
            { value: 'ya', label: 'Dana hibah' },
          ],
          hint: 'Dokumen dana hibah masuk ke Laporan Hibah.',
        },
        {
          key: 'catatan',
          label: 'Catatan',
          type: 'textarea',
          max: 500,
          placeholder: 'mis. berdasarkan pagu indikatif TA 2028',
        },
      ],
      values: { anggaran: d.anggaran ?? '', hibah: d.hibah ? 'ya' : 'tidak', catatan: d.anggaranNote },
      submitLabel: 'Simpan',
      onSubmit: (v) =>
        run(
          () =>
            api(`/dokumen/${d.id}/anggaran`, 'PUT', {
              anggaran: v.anggaran.replace(/\D/g, '').replace(/^0+(?=\d)/, ''),
              catatan: v.catatan.trim(),
              hibah: v.hibah === 'ya',
              version: d.version,
            }),
          'Estimasi anggaran disimpan.',
        ),
    })
  const revisi = (d: Doc) =>
    setDialog({
      title: 'Buat Revisi',
      eyebrow: `REVISI ${d.jenisLabel.toUpperCase()}`,
      context: `Menggantikan: ${d.judul}${d.nomor ? ` (${d.nomor})` : ''}`,
      fields: fields(),
      values: { jenis: d.jenis, judul: d.judul, nomor: '', tanggal: '', link: linkOf(d), keterangan: '' },
      submitLabel: 'Simpan Revisi (lalu lampirkan PDF)',
      onSubmit: (v) =>
        run(
          () => api('/dokumen', 'POST', { tahun: d.tahun, ...payload({ ...v, jenis: d.jenis }), penggantiDari: d.id }),
          'Revisi disimpan sebagai draft di Dokumen Perancangan. Lampirkan PDF-nya di sana lalu ajukan pengesahan.',
        ),
    })
  const tolak = (d: Doc) =>
    setDialog({
      title: 'Tolak Dokumen',
      eyebrow: 'PENGESAHAN DOKUMEN',
      danger: true,
      context: d.judul,
      fields: [
        {
          key: 'catatan',
          label: 'Alasan penolakan',
          type: 'textarea',
          required: true,
          max: 500,
          hint: 'Minimal 8 karakter.',
        },
      ],
      values: { catatan: '' },
      submitLabel: 'Tolak',
      onSubmit: (v) =>
        run(
          () =>
            api(`/dokumen/${d.id}/review`, 'POST', { keputusan: 'ditolak', catatan: v.catatan, version: d.version }),
          'Dokumen ditolak.',
        ),
    })
  async function sahkan(d: Doc) {
    if (
      !(await confirmDialog(
        `Sahkan ${d.jenisLabel} "${d.judul}"? Data dan PDF utama dokumen terkunci; tahap pekerjaan masih bisa ditambah sampai dokumen ditandai final.`,
        { confirmLabel: 'Sahkan' },
      ))
    )
      return
    await guard(() =>
      run(
        () => api(`/dokumen/${d.id}/review`, 'POST', { keputusan: 'disahkan', catatan: '', version: d.version }),
        'Dokumen disahkan. Ia tetap di Dokumen Perancangan sampai ditandai final.',
      ),
    )
  }
  async function tandaiFinal(d: Doc, jadi: boolean) {
    const kata = tanpaSah(d) ? 'SELESAI' : 'FINAL'
    const efek = REVISI_ANGGARAN.includes(d.jenis)
      ? ` Perubahan ${d.jenis === 'revisi_pok' ? 'anggaran' : 'RPD'} di daftar langsung diterapkan ke dokumen terkait, dan revisi ini tidak bisa dibuka kembali.`
      : RINGKASAN_JENIS.includes(d.jenis)
        ? ' Angka ringkasan realisasi dibekukan per hari ini.'
        : ''
    const msg = jadi
      ? `Tandai "${d.judul}" sebagai ${kata}? ${dalgar ? 'Tahap pekerjaannya' : 'Dokumen pindah ke Dokumen Final dan tahap pekerjaannya'} tidak bisa diubah lagi.${efek}`
      : `${dalgar ? 'Buka kembali' : 'Kembalikan'} "${d.judul}"${dalgar ? '' : ' ke Dokumen Perancangan'}? Tahap pekerjaannya bisa ditambah lagi.`
    if (
      !(await confirmDialog(msg, {
        confirmLabel: jadi ? (tanpaSah(d) ? 'Tandai Selesai' : 'Tandai Final') : 'Kembalikan',
      }))
    )
      return
    await guard(() =>
      run(
        () => api(`/dokumen/${d.id}/final`, 'POST', { final: jadi, version: d.version }),
        jadi
          ? dalgar
            ? `Ditandai ${kata.toLowerCase()}.`
            : `Dokumen ditandai ${kata.toLowerCase()} dan pindah ke Dokumen Final.`
          : dalgar
            ? 'Dibuka kembali.'
            : 'Dokumen dikembalikan ke Dokumen Perancangan.',
      ),
    )
  }
  function pick(d: Doc) {
    target.current = d
    fileRef.current?.click()
  }
  const lampiranTerbuka = (d: Doc) =>
    canManage && !d.final && (d.status === 'draft' || (d.status === 'disahkan' && !d.digantikan))
  function pickLampiran(d: Doc) {
    target.current = d
    lampRef.current?.click()
  }
  async function onLampiran(list: FileList | null) {
    const d = target.current
    const files = list ? [...list] : []
    if (lampRef.current) lampRef.current.value = ''
    if (!files.length || !d) return
    const salah = files.find((f) => !/\.(pdf|xlsx|docx)$/i.test(f.name))
    if (salah) {
      showToast(`"${salah.name}" bukan PDF, Excel (.xlsx), atau Word (.docx).`, 'error')
      return
    }
    const besar = files.find((f) => f.size > 20 * 1024 * 1024)
    if (besar) {
      showToast(`"${besar.name}" melebihi 20 MB.`, 'error')
      return
    }
    setUploading(`lamp:${d.id}`)
    let ok = 0
    try {
      for (const f of files) {
        const form = new FormData()
        form.append('file', f)
        await api(`/dokumen/${d.id}/lampiran`, 'POST', form)
        ok++
      }
      showToast(`${ok} lampiran ditambahkan.`, 'success')
    } catch (e) {
      showToast(
        `${ok ? `${ok} lampiran tersimpan; ` : ''}${e instanceof Error ? e.message : 'Gagal mengunggah.'}`,
        'error',
      )
    } finally {
      setUploading('')
      void load()
    }
  }
  async function hapusLampiran(d: Doc, l: LampiranDok) {
    if (!(await confirmDialog(`Hapus lampiran "${l.filename}" dari dokumen ini?`, { confirmLabel: 'Hapus' }))) return
    await guard(() => run(() => api(`/dokumen/${d.id}/lampiran/${l.id}`, 'DELETE'), 'Lampiran dihapus.'))
  }
  async function onFile(file: File | undefined) {
    const d = target.current
    if (fileRef.current) fileRef.current.value = ''
    if (!file || !d) return
    if (file.size > 20 * 1024 * 1024) {
      showToast(ERRORS.file_too_large, 'error')
      return
    }
    const form = new FormData()
    form.append('file', file)
    setUploading(d.id)
    await guard(() => run(() => api(`/dokumen/${d.id}/berkas`, 'POST', form), 'Berkas PDF dilampirkan.'))
    setUploading('')
  }

  if (caps && !caps.canRead)
    return (
      <div className="sdl-progar">
        <div className="panel sdl-progar__empty">
          <strong>Tidak ada akses</strong>
          <p>Akun ini belum diberi kewenangan membaca dokumen perencanaan Subbagren.</p>
        </div>
      </div>
    )

  const inYear = (d: Doc) => tahun === 'semua' || d.tahun === tahun
  const isFinal = (d: Doc) => d.final
  const visible = (docs ?? []).filter(
    (d) =>
      inYear(d) &&
      !d.digantikan &&
      inGroup(d) &&
      (dalgar
        ? (!jenisF || d.jenis === jenisF) && (!statusF || (statusF === 'selesai') === d.final)
        : final
          ? isFinal(d)
          : !isFinal(d)),
  )
  const draftRevisi = (d: Doc) => (docs ?? []).find((x) => x.penggantiDari === d.id && x.status === 'draft')
  const otherCount = dalgar
    ? 0
    : (docs ?? []).filter((d) => inYear(d) && !d.digantikan && inGroup(d) && (final ? !isFinal(d) : isFinal(d))).length
  const thn = tahun === 'semua' ? '' : ` tahun ${tahun}`
  const tahapRingkas = (d: Doc) => {
    if (!d.tahap.length) return null
    const n = d.tahap.filter((t) => t.cekStatus === 'menunggu').length,
      k = d.tahap.filter((t) => t.cekStatus === 'dikembalikan').length
    if (!n && !k) return <small className="sdl-progar__ok">✓ Semua diterima</small>
    return (
      <small>
        {n > 0 && <span className="sdl-progar__pending">{n} menunggu dicek</span>}
        {n > 0 && k > 0 && ' · '}
        {k > 0 && <span className="sdl-progar__rejected-inline">{k} dikembalikan</span>}
      </small>
    )
  }
  const jenisRank = (j: string) => JENIS.findIndex(([k]) => k === j)
  const antreCek = visible.filter(
    (d) =>
      perluDicek(d) > 0 || (canSahkan && d.status === 'draft' && !tanpaSah(d) && hasPdf(d) && d.createdBy !== userId),
  )
  const rows = [...(hanyaCek ? antreCek : visible)].sort(
    (a, b) =>
      (dalgar ? 0 : jenisRank(a.jenis) - jenisRank(b.jenis)) ||
      b.tahun - a.tahun ||
      b.periode.localeCompare(a.periode) ||
      b.createdAt.localeCompare(a.createdAt),
  )
  const status = (d: Doc) =>
    tanpaSah(d)
      ? d.final
        ? { cls: 'is-disetujui', label: 'Selesai' }
        : { cls: 'is-draft', label: 'Dalam proses' }
      : d.digantikan
        ? { cls: 'is-kosong', label: 'Digantikan revisi' }
        : d.status === 'disahkan'
          ? d.final
            ? { cls: 'is-disetujui', label: 'Final' }
            : { cls: 'is-disetujui', label: 'Sah · belum final' }
          : d.status === 'ditolak'
            ? { cls: 'is-ditolak', label: 'Ditolak' }
            : hasPdf(d)
              ? { cls: 'is-draft', label: 'Menunggu pengesahan' }
              : { cls: 'is-draft', label: punyaTahap(d) ? 'Draf' : 'Draf · PDF belum dilampirkan' }

  return (
    <div className="sdl-progar">
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      <input
        ref={lampRef}
        type="file"
        accept={LAMPIRAN_DOK_ACCEPT}
        multiple
        hidden
        onChange={(e) => void onLampiran(e.target.files)}
      />
      <div className="sdl-progar__toolbar">
        <label className="sdl-progar__year">
          Filter Tahun Anggaran
          <select
            value={tahun}
            onChange={(e) => setTahun(e.target.value === 'semua' ? 'semua' : Number(e.target.value))}
          >
            <option value="semua">Semua tahun</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        {dalgar && jenisOptions.length > 1 && (
          <label className="sdl-progar__year">
            Jenis
            <select value={jenisF} onChange={(e) => setJenisF(e.target.value)}>
              <option value="">Semua jenis</option>
              {jenisOptions.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        )}
        {dalgar && (
          <label className="sdl-progar__year">
            Status
            <select value={statusF} onChange={(e) => setStatusF(e.target.value as '' | 'proses' | 'selesai')}>
              <option value="">Semua</option>
              <option value="proses">Dalam proses</option>
              <option value="selesai">Selesai</option>
            </select>
          </label>
        )}
        {canSahkan && !final && (
          <label className="sdl-progar__check">
            <input type="checkbox" checked={hanyaCek} onChange={(e) => setHanyaCek(e.target.checked)} /> Perlu dicek
            saya <b>{antreCek.length}</b>
          </label>
        )}
        <span className="sdl-progar__grow" />
        <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
          Muat ulang
        </button>
        {canManage && !final && (
          <button type="button" className="btn primary" onClick={add}>
            {mode === 'laporan' ? '＋ Laporan Baru' : mode === 'revisi' ? '＋ Revisi Baru' : '＋ Unggah Dokumen'}
          </button>
        )}
      </div>
      <p className="sdl-progar__hint">
        {mode === 'laporan' ? (
          <>
            Laporan anggaran dan kinerja{thn}: LRA, Penggunaan Anggaran, EKA PN, Capaian Kinerja, LKIP, dan Hibah. Catat
            tiap langkah beserta buktinya, lalu tandai <strong>Selesai</strong> setelah semua langkah diterima
            Kasubbagren. Angka <strong>LRA</strong> diambil dari menu <strong>Data myinterest (LRA)</strong>.
          </>
        ) : mode === 'revisi' ? (
          <>
            Revisi DIPA, POK, dan RPD{thn}. Revisi DIPA diunggah lalu disahkan Kasubbagren (menjadi dasar pagu); revisi
            POK selesai setelah ditandatangani Kadensus; revisi RPD berlanjut ke Eselon 1 dan Kanwil DJPB sampai DIPA
            baru terbit.
          </>
        ) : final ? (
          <>
            Dokumen yang sudah disahkan dan ditandai final, serta dokumen RKKS/pagu yang sudah selesai{thn}. Perubahan
            dokumen sah dibuat lewat <strong>Buat Revisi</strong>.
          </>
        ) : (
          <>
            Dokumen yang sedang disusun{thn}. Tekan <strong>Buka</strong> untuk melihat detail, PDF, dan tahap
            pekerjaan.
          </>
        )}
        {otherCount > 0 && (final ? onOpenRancang : onOpenFinal) && (
          <>
            {' '}
            <button type="button" className="sdl-progar__link" onClick={final ? onOpenRancang : onOpenFinal}>
              {final ? `${otherCount} dokumen sedang dirancang →` : `${otherCount} dokumen final →`}
            </button>
          </>
        )}
      </p>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}

      {loading && !docs ? (
        <div className="panel sdl-progar__empty">
          <p>Memuat…</p>
        </div>
      ) : docs && rows.length === 0 ? (
        dalgar ? (
          <div className="panel sdl-progar__empty">
            <strong>
              Belum ada {mode === 'laporan' ? 'laporan' : 'revisi anggaran'}
              {thn}
            </strong>
            <p>
              {canManage
                ? `Tekan ${mode === 'laporan' ? '＋ Laporan Baru' : '＋ Revisi Baru'} untuk mulai mencatat.`
                : 'Akan tampil di sini setelah dicatat.'}
            </p>
          </div>
        ) : final ? (
          <div className="panel sdl-progar__empty">
            <strong>Belum ada dokumen final{thn}</strong>
            <p>Dokumen tampil di sini setelah disahkan lalu ditandai final di Dokumen Perancangan.</p>
          </div>
        ) : (
          <div className="panel sdl-progar__empty">
            <strong>Tidak ada dokumen yang sedang dirancang{thn}</strong>
            <p>
              {canManage
                ? 'Unggah Renstra, Renja, RKA-K/L, DIPA, POK, TOR/KAK, atau RAB. Dokumen berlaku setelah disahkan Kasubbagren.'
                : 'Dokumen akan tampil di sini setelah diunggah.'}
            </p>
          </div>
        )
      ) : (
        <section className="panel sdl-progar__program sdl-progar__doclist" aria-label="Daftar dokumen">
          <p className="sdl-progar__count">
            {rows.length} {mode === 'laporan' ? 'laporan' : mode === 'revisi' ? 'revisi' : 'dokumen'}
          </p>
          <div className="table-scroll">
            <table className="data-table sdl-progar__table">
              <thead>
                <tr>
                  <th>Jenis</th>
                  <th>{mode === 'laporan' ? 'Laporan' : mode === 'revisi' ? 'Revisi' : 'Dokumen'}</th>
                  <th>Tahap Pekerjaan</th>
                  {mode !== 'rancang' && <th>Status</th>}
                  <th scope="col">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => {
                  const st = status(d)
                  const mine = d.createdBy === userId
                  const last = d.tahap.length ? d.tahap[d.tahap.length - 1] : null
                  const lastDate = last
                    ? last.isian.tanggal ||
                      last.isian.rapatTanggal ||
                      last.isian.sprinTanggal ||
                      last.isian.suratTanggal ||
                      last.isian.ttdTanggal ||
                      last.updatedAt.slice(0, 10)
                    : ''
                  return (
                    <tr key={d.id}>
                      <td className="sdl-progar__jenis">
                        {d.jenisLabel}
                        {d.periode && (
                          <small className="sdl-progar__num">
                            {periodeLabel(d.periode)} {d.tahun}
                          </small>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="sdl-progar__open"
                          onClick={() => setDetailId(d.id)}
                          title="Buka detail dokumen"
                        >
                          {d.judul}
                        </button>
                        {d.penggantiDari && <span className="sdl-progar__tag">Revisi</span>}
                        <small className="sdl-progar__num">
                          <span className="sdl-progar__ta">TA {d.tahun}</span>{' '}
                          {[d.nomor, tgl(d.tanggal)].filter(Boolean).join(' · ') || 'Tanpa nomor'}
                        </small>
                        {mode !== 'rancang' && d.anggaran && (
                          <small className="sdl-progar__num">Estimasi {rupiah(d.anggaran)}</small>
                        )}
                        {d.status === 'ditolak' && (
                          <small className="sdl-progar__rejected">Ditolak: “{d.reviewNote}”</small>
                        )}
                        {d.status === 'disahkan' && draftRevisi(d) && (
                          <small className="sdl-progar__pending">✎ Ada revisi yang sedang dirancang</small>
                        )}
                      </td>
                      <td>
                        {last ? (
                          <>
                            <span className="sdl-progar__tahap-count">{d.tahap.length} tahap</span>
                            <small>
                              Terakhir: {last.pekerjaanLabel}
                              {lastDate && <span className="sdl-progar__num"> · {tgl(lastDate)}</span>}
                            </small>
                            {tahapRingkas(d)}
                          </>
                        ) : (
                          <span className="sdl-progar__muted">{punyaTahap(d) ? 'Belum ada' : '–'}</span>
                        )}
                      </td>
                      {mode !== 'rancang' && (
                        <td>
                          <span className={`sdl-progar__badge ${st.cls}`}>{st.label}</span>
                        </td>
                      )}
                      <td>
                        <div className="sdl-progar__row-actions">
                          <button type="button" className="btn" onClick={() => setDetailId(d.id)}>
                            Buka
                          </button>
                          {d.status === 'draft' && canSahkan && !mine && !tanpaSah(d) && (
                            <>
                              <button
                                type="button"
                                className="btn primary"
                                disabled={!hasPdf(d)}
                                title={
                                  hasPdf(d)
                                    ? undefined
                                    : punyaTahap(d)
                                      ? 'Belum ada dokumen bertanda tangan di tahap pengesahan'
                                      : 'Belum ada PDF dokumen'
                                }
                                onClick={() => void sahkan(d)}
                              >
                                Sahkan
                              </button>
                              <button type="button" className="btn sdl-progar__danger" onClick={() => tolak(d)}>
                                Tolak
                              </button>
                            </>
                          )}
                          {canManage && d.status === 'disahkan' && !d.digantikan && !d.final && (
                            <button
                              type="button"
                              className="btn primary"
                              disabled={!semuaDiterima(d)}
                              title={semuaDiterima(d) ? undefined : 'Semua tahap harus diterima Kasubbagren dulu'}
                              onClick={() => void tandaiFinal(d, true)}
                            >
                              Tandai Final
                            </button>
                          )}
                          {canManage && bisaSelesai(d) && (
                            <button
                              type="button"
                              className="btn primary"
                              disabled={!siapSelesai(d)}
                              title={siapSelesai(d) ? undefined : alasanBelumSelesai(d)}
                              onClick={() => void tandaiFinal(d, true)}
                            >
                              Tandai Selesai
                            </button>
                          )}
                          {(final || PINDAH_KE_REVISI.includes(d.jenis)) &&
                            d.status === 'disahkan' &&
                            !d.digantikan &&
                            canManage &&
                            !draftRevisi(d) && (
                              <button type="button" className="btn" onClick={() => revisi(d)}>
                                Buat Revisi
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {detailId &&
        (docs ?? []).some((d) => d.id === detailId) &&
        (() => {
          const d = docs!.find((x) => x.id === detailId)!
          const showExtras = mode !== 'rancang' && alurDokumen(d)
          return (
            <DetailDialog
              key={d.id}
              tautan={tautanDipa(d)}
              doc={d}
              tanpaSah={tanpaSah(d)}
              showAnggaran={showExtras}
              onAnggaran={showExtras && canManage && !d.final && !d.digantikan ? () => ubahAnggaran(d) : undefined}
              katalog={katalog}
              blocked={Boolean(dialog || dokDialog || riwayat || preview)}
              statusOf={status}
              onClose={() => setDetailId(null)}
              showApprovalDetails={mode !== 'rancang'}
              signed={signedOf(d)}
              onOpenSumber={onOpenSumber}
              onUbahTahap={canManage && tahapTerbuka(d) ? (t) => ubahTahap(d, t) : undefined}
              tahapActions={(t) =>
                canSahkan && tahapTerbukaRaw(d) && t.cekStatus === 'menunggu' ? (
                  t.updatedBy === userId ? (
                    <span className="sdl-progar__muted">Diubah oleh Anda</span>
                  ) : (
                    <span className="sdl-progar__cek-btns">
                      <button
                        type="button"
                        className="sdl-progar__mini is-ok"
                        onClick={() => void guard(() => cek(d, t, 'diterima'))}
                      >
                        Terima
                      </button>
                      <button type="button" className="sdl-progar__mini" onClick={() => kembalikan(d, t)}>
                        Kembalikan
                      </button>
                    </span>
                  )
                ) : null
              }
              extra={
                RINGKASAN_JENIS.includes(d.jenis) ? (
                  <RingkasanRealisasi docId={d.id} stamp={d.version} jenisLabel={labelJenis} />
                ) : REVISI_ANGGARAN.includes(d.jenis) ? (
                  <RevisiAnggaran
                    doc={d}
                    canEdit={canManage}
                    jenisLabel={labelJenis}
                    onChanged={() => {
                      showToast('Daftar perubahan disimpan.', 'success')
                      void load()
                    }}
                  />
                ) : null
              }
              lampiranDok={
                showExtras
                  ? {
                      canEdit: lampiranTerbuka(d),
                      busy: uploading === `lamp:${d.id}`,
                      onAdd: () => pickLampiran(d),
                      onDelete: (l) => void hapusLampiran(d, l),
                    }
                  : undefined
              }
              onPreview={(url, name) => {
                if (/\.(xlsx|docx)$/i.test(name)) {
                  const a = document.createElement('a')
                  a.href = url
                  a.download = name
                  a.click()
                } else setPreview({ url, name, mime: 'application/pdf' })
              }}
              onRiwayat={(chainOf.get(d.id)?.length ?? 0) > 1 ? () => setRiwayat(chainOf.get(d.id)!) : undefined}
              actions={
                <>
                  {canManage && tahapTerbuka(d) && punyaTahap(d) && (
                    <>
                      <button type="button" className="btn" disabled={!semuaDiterima(d)} onClick={() => tambahTahap(d)}>
                        ＋ Tambah Tahap Pekerjaan
                      </button>
                      {!semuaDiterima(d) && (
                        <span className="sdl-progar__muted">
                          Semua tahap sebelumnya harus diterima Kasubbagren sebelum menambah tahap.
                        </span>
                      )}
                    </>
                  )}
                  {canManage && d.status === 'draft' && !punyaTahap(d) && (
                    <button type="button" className="btn" disabled={uploading === d.id} onClick={() => pick(d)}>
                      {uploading === d.id ? 'Mengunggah…' : d.berkas ? 'Ganti PDF Dokumen' : 'Lampirkan PDF Dokumen'}
                    </button>
                  )}
                  {canManage && d.status === 'draft' && !d.final && (
                    <button type="button" className="btn" onClick={() => edit(d)}>
                      Ubah Dokumen
                    </button>
                  )}
                  {d.status === 'draft' && canSahkan && d.createdBy !== userId && !tanpaSah(d) && (
                    <>
                      <button
                        type="button"
                        className="btn primary"
                        disabled={!hasPdf(d)}
                        title={
                          hasPdf(d)
                            ? undefined
                            : punyaTahap(d)
                              ? 'Belum ada dokumen bertanda tangan di tahap pengesahan'
                              : 'Belum ada PDF dokumen'
                        }
                        onClick={() => void sahkan(d)}
                      >
                        Sahkan
                      </button>
                      <button type="button" className="btn sdl-progar__danger" onClick={() => tolak(d)}>
                        Tolak
                      </button>
                    </>
                  )}
                  {(final || PINDAH_KE_REVISI.includes(d.jenis)) &&
                    d.status === 'disahkan' &&
                    !d.digantikan &&
                    canManage &&
                    !draftRevisi(d) && (
                      <button type="button" className="btn" onClick={() => revisi(d)}>
                        Buat Revisi
                      </button>
                    )}
                  {canManage && d.status === 'disahkan' && !d.digantikan && !d.final && (
                    <button
                      type="button"
                      className="btn primary"
                      disabled={!semuaDiterima(d)}
                      title={semuaDiterima(d) ? undefined : 'Semua tahap harus diterima Kasubbagren dulu'}
                      onClick={() => void tandaiFinal(d, true)}
                    >
                      Tandai Final
                    </button>
                  )}
                  {canManage && bisaSelesai(d) && (
                    <button
                      type="button"
                      className="btn primary"
                      disabled={!siapSelesai(d)}
                      title={siapSelesai(d) ? undefined : alasanBelumSelesai(d)}
                      onClick={() => void tandaiFinal(d, true)}
                    >
                      Tandai Selesai
                    </button>
                  )}
                  {canManage && tanpaSah(d) && d.final && !REVISI_ANGGARAN.includes(d.jenis) && (
                    <button type="button" className="btn" onClick={() => void tandaiFinal(d, false)}>
                      {dalgar ? 'Buka Kembali' : 'Kembalikan ke Perancangan'}
                    </button>
                  )}
                  {canManage && d.status === 'disahkan' && !d.digantikan && d.final && (
                    <button type="button" className="btn" onClick={() => void tandaiFinal(d, false)}>
                      {dalgar ? 'Batalkan Final' : 'Kembalikan ke Perancangan'}
                    </button>
                  )}
                </>
              }
            />
          )
        })()}
      {dialog && <FormDialog dialog={dialog} onClose={() => setDialog(null)} />}
      {dokDialog && (
        <DokumenDialog
          key={`${dokDialog.mode}:${dokDialog.tahapId ?? ''}`}
          mode={dokDialog.mode}
          kind={kind}
          tahun={dokDialog.doc?.tahun ?? (tahun === 'semua' ? thisYear : tahun)}
          doc={dokDialog.doc}
          tahapId={dokDialog.tahapId}
          katalog={katalog}
          jenisOptions={jenisOptions}
          api={api}
          onClose={() => setDokDialog(null)}
          onDone={(msg, ok) => {
            setDokDialog(null)
            showToast(msg, ok ? 'success' : 'error')
            void load()
          }}
        />
      )}
      {riwayat && (
        <RiwayatDialog
          versions={riwayat}
          previewOpen={Boolean(preview)}
          onClose={() => setRiwayat(null)}
          onPreview={(d) =>
            setPreview({ url: `${BASE}/dokumen/${d.id}/berkas`, name: d.berkas!.filename, mime: 'application/pdf' })
          }
        />
      )}
      {preview && (
        <LampiranPreview
          stored={preview}
          maxBytes={20 * 1024 * 1024}
          title={
            mode === 'laporan'
              ? 'Laporan'
              : mode === 'revisi'
                ? 'Revisi Anggaran'
                : final
                  ? 'Dokumen Final'
                  : 'Dokumen Perancangan'
          }
          note={final ? 'Dokumen yang berlaku.' : 'Periksa isi dokumen sebelum mengesahkan.'}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  )
}
