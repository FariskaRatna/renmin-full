import { makeApi, MAKS_PDF, ApiError, SUMDA_BASE } from '../SumdaBersama'
import { confirmDialog, showToast } from '../../umum/UIFeedback'
import type { JenisPemilihan, PaketMini, VersiPel, Dok } from './tipe'

export const TAHAP = ['Persiapan', 'Pemilihan / Proses', 'Kontrak / Pesanan', 'Pelaksanaan', 'Serah Terima']

export const TAHAP_PENDEK = ['Persiapan', 'Pemilihan', 'Kontrak', 'Pelaksanaan', 'Serah terima']

export const KURANG: Record<string, string> = {
  sph: 'SPH (minimal 3 ber-PDF)',
  spektek: 'spesifikasi teknis',
  hps: 'HPS (nilai dan PDF)',
  durasi: 'durasi pengadaan',
  kualif: 'dokumen kualifikasi',
  tawar: 'dokumen penawaran',
  dokumen: 'dokumen kontrak',
  tanggal: 'tanggal kontrak',
  nilai: 'nilai kontrak',
  termin: 'termin pembayaran (total 100%, semua bertanggal)',
  kickoff: 'kick off meeting (paparan dan dokumentasi)',
  pengendalian: 'rapat pengendalian kontrak (minimal satu, dengan paparan dan dokumentasi)',
  bast: 'BAST untuk semua termin',
}

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  version_conflict: 'Data sudah diubah orang lain. Muat ulang halaman, periksa, lalu ulangi.',
  status_tidak_sesuai: 'Tindakan ini tidak berlaku untuk status paket sekarang.',
  persiapan_belum_lengkap: 'Persiapan belum lengkap.',
  pemilihan_belum_lengkap: 'Pemilihan belum lengkap.',
  pemilihan_terkunci:
    'Pemilihan sudah ditandai selesai: minimal satu dokumen kualifikasi dan satu dokumen penawaran harus tetap ada.',
  kontrak_belum_lengkap: 'Kontrak belum lengkap.',
  kontrak_terkunci: 'Kontrak sudah ditandai selesai: dokumen, tanggal, nilai, dan termin 100% harus tetap terisi.',
  termin_lebih_100: 'Total persen termin melebihi 100%.',
  termin_ber_bast: 'Termin yang sudah punya BAST di tahap Pelaksanaan tidak bisa dihilangkan. Hapus BAST-nya dulu.',
  pelaksanaan_belum_lengkap: 'Pelaksanaan belum lengkap.',
  serah_terima_belum_lengkap: 'Unggah BAST serah terima dulu.',
  pelaksanaan_terkunci:
    'Pelaksanaan sudah ditandai selesai: kick off, minimal satu rapat pengendalian, dan BAST semua termin harus tetap ada.',
  kickoff_sudah_ada: 'Kick off meeting sudah dicatat. Ubah yang ada saja.',
  batas_rapat: 'Batas 24 rapat pengendalian per paket tercapai.',
  batas_adendum: 'Batas 20 addendum per paket tercapai.',
  tahap_belum_dimulai: 'Tahap ini dimulai setelah tahap sebelumnya ditandai selesai.',
  persiapan_terkunci:
    'Persiapan sudah ditandai selesai: isiannya harus tetap lengkap (minimal 3 SPH ber-PDF, spesifikasi teknis, PDF HPS).',
  tahap_tidak_sesuai: 'Tahap ini bukan tahap aktif. Muat ulang halaman.',
  durasi_terbalik: 'Tanggal selesai tidak boleh sebelum tanggal mulai.',
  batas_sph: 'Batas 50 SPH per paket tercapai.',
  batas_berkas: 'Batas 200 berkas per paket tercapai.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  invalid_file_type: 'Berkas harus PDF yang sah dan tidak terkunci kata sandi (nama berakhiran .pdf).',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  not_found: 'Data tidak ditemukan. Muat ulang halaman.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export const api = makeApi(ERRORS, 'Modul Pengadaan tidak tersedia di server saat ini.')

export const enc = encodeURIComponent

export const rupiah = (n: string) => {
  try {
    return `Rp ${BigInt(n).toLocaleString('id-ID')}`
  } catch {
    return 'Rp 0'
  }
}

export const hariDurasi = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000) + 1

export async function unggahButir(
  paketId: string,
  butir: 'sph' | 'spektek' | 'hps' | JenisPemilihan | 'kontrak' | 'adendum',
  f: File,
  sphId?: string,
  keterangan?: string,
  adendumId?: string,
  gantiId?: string,
) {
  if (f.size > MAKS_PDF) throw new Error('Berkas lebih dari 5 MB.')
  const fd = new FormData()
  fd.append('butir', butir)
  if (sphId) fd.append('sphId', sphId)
  if (keterangan) fd.append('keterangan', keterangan)
  if (adendumId) fd.append('adendumId', adendumId)
  if (gantiId) fd.append('gantiId', gantiId)
  fd.append('file', f, f.name.replace(/[^\x20-\x7e]/g, '_'))
  await api(`/pengadaan/${enc(paketId)}/berkas`, 'POST', fd)
}

export async function tandaiSelesai(p: PaketMini, tahap: number, onChanged: () => void) {
  const pesan =
    tahap === 4
      ? 'Tandai Serah Terima selesai? Paket menjadi Selesai (100%) dengan tanggal serah terima hari ini.'
      : tahap === 3
        ? 'Tandai Pelaksanaan selesai? Setelah itu hasil dan serah terima bisa dicatat. Tahap tidak bisa dibuka kembali.'
        : `Tandai ${TAHAP[tahap]} selesai? Tahap ${TAHAP[tahap + 1]} dimulai. Tahap tidak bisa dibuka kembali, tetapi isiannya tetap bisa diubah.`
  if (!(await confirmDialog(pesan, { confirmLabel: 'Tandai selesai' }))) return
  try {
    await api(`/pengadaan/${enc(p.id)}/tahap-selesai`, 'POST', { tahap, version: p.version })
    showToast(tahap === 4 ? 'Serah terima selesai: paket Selesai.' : `${TAHAP[tahap]} ditandai selesai.`)
    onChanged()
  } catch (e) {
    const kurang =
      e instanceof ApiError && Array.isArray(e.data.kurang)
        ? (e.data.kurang as string[])
            .map((k) => (tahap === 4 && k === 'bast' ? 'BAST serah terima' : (KURANG[k] ?? k)))
            .join(', ')
        : ''
    showToast(kurang ? `${TAHAP[tahap].split(' ')[0]} belum lengkap: ${kurang}.` : (e as Error).message, 'error')
    onChanged()
  }
}

export const MAKS_PEL = 10 * 1024 * 1024

export const TERIMA_PEL = '.pdf,.jpg,.jpeg,.png,.docx,.xlsx,.pptx'

export async function unggahPel(paketId: string, fields: Record<string, string>, f: File, rute = 'pelaksanaan/berkas') {
  if (f.size > MAKS_PEL) throw new Error('Berkas lebih dari 10 MB.')
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.append(k, v)
  fd.append('file', f, f.name.replace(/[^\x20-\x7e]/g, '_'))
  try {
    await api(`/pengadaan/${enc(paketId)}/${rute}`, 'POST', fd)
  } catch (e) {
    if (e instanceof ApiError && e.code === 'invalid_file_type')
      throw new Error(
        `${f.name}: harus PDF, JPG, PNG, DOCX, XLSX, atau PPTX yang sah (tanpa makro, tidak terkunci kata sandi).`,
      )
    if (e instanceof ApiError && e.code === 'file_too_large') throw new Error(`${f.name}: lebih dari 10 MB.`)
    throw e
  }
}

export async function unduhBerkas(paketId: string, v: VersiPel) {
  const r = await fetch(`${SUMDA_BASE}/pengadaan/${enc(paketId)}/berkas/${enc(v.id)}`, {
    credentials: 'same-origin',
    cache: 'no-store',
  })
  if (!r.ok) throw new Error(`Unduhan gagal (HTTP ${r.status}).`)
  const href = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = href
  a.download = v.filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

export async function unggahSemua(files: File[], kirim: (f: File) => Promise<unknown>, onChanged: () => void) {
  let ok = 0
  for (const f of files) {
    try {
      await kirim(f)
      ok++
    } catch (e) {
      showToast(`${f.name}: ${(e as Error).message}`, 'error')
    }
  }
  if (ok) showToast(ok === 1 ? 'Berkas diunggah.' : `${ok} berkas diunggah.`)
  onChanged()
}

export async function hapusDokumen(p: PaketMini, x: Dok, nama: string, onChanged: () => void) {
  if (
    !(await confirmDialog(
      `Hapus ${nama} "${x.versi[0]?.filename ?? ''}"${x.versi.length > 1 ? ` beserta ${x.versi.length} versinya` : ''}? Berkasnya tetap tersimpan di riwayat.`,
      { confirmLabel: 'Hapus', danger: true },
    ))
  )
    return
  try {
    await api(`/pengadaan/${enc(p.id)}/berkas/${enc(x.id)}`, 'DELETE')
    showToast('Dokumen dihapus.')
    onChanged()
  } catch (e) {
    showToast((e as Error).message, 'error')
  }
}
