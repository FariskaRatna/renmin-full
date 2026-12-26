import type { OutgoingStatus, Kind, Glyph, Field } from './tipe'

export const outgoingTabs: { id: OutgoingStatus; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'draft', label: 'Draft' },
  { id: 'submitted', label: 'Menunggu Approval' },
  { id: 'approved', label: 'Disetujui' },
  { id: 'rejected', label: 'Perlu Revisi' },
  { id: 'legacy', label: 'Perlu Verifikasi' },
]

export const workflowLabel: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Menunggu Approval',
  approved: 'Disetujui · Menunggu TTE',
  rejected: 'Perlu Revisi',
  legacy: 'Perlu Verifikasi',
}

export const workflowListLabel: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Menunggu Approval',
  approved: 'Disetujui',
  rejected: 'Perlu Revisi',
  legacy: 'Perlu Verifikasi',
}

export const workflowTone: Record<string, string> = {
  draft: 'neutral',
  submitted: 'warn',
  approved: 'ok',
  rejected: 'danger',
  legacy: 'info',
}

const JABATAN_HADIR = ['Kabagrenmin', 'Urmin', 'Subbagren', 'Subbagsumda', 'Subbagbinfung']

export const SEARCHABLE_URMIN = new Set([
  'rujukanArahan',
  'rujukanSurat',
  'jalurSurat',
  'penandatangan',
  'pemberiNomor',
  'tipeSurat',
  'jenisArsip',
  'statusArsip',
])

export const schema: Record<
  Kind,
  { title: string; singular: string; code: string; name: string; icon: Glyph; helper: string; fields: Field[] }
> = {
  surat_keluar: {
    title: 'Surat Keluar',
    singular: 'Surat Keluar',
    code: 'Kode Register Internal',
    name: 'Hal / Tentang Surat',
    icon: 'surat_keluar',
    helper: '',
    fields: [
      { key: 'rujukanArahan', label: 'Rujukan Disposisi', input: 'select', choices: [] },
      { key: 'rujukanSurat', label: 'Rujukan Surat', input: 'select', choices: [] },
      { key: 'tanggalSurat', label: 'Tanggal Naskah Dinas', input: 'date' },
      { key: 'jalurSurat', label: 'Jalur Surat', input: 'select', choices: [] },
      { key: 'penandatangan', label: 'Pemberi Tanda Tangan', input: 'select', choices: [] },
      { key: 'pemberiNomor', label: 'Pemberi Nomor', input: 'select', choices: [] },
      { key: 'verifikator', label: 'Verifikator Tambahan', input: 'multi', choices: [] },
      { key: 'tembusan', label: 'Tembusan', input: 'multi', choices: [] },
      {
        key: 'kodeArsip',
        label: 'KKA (Kode Klasifikasi Arsip)',
        input: 'kodearsip',
        placeholder: 'Ketik nama perkara, contoh: buku tamu',
      },
      { key: 'tipeSurat', label: 'Tipe Surat', input: 'select', choices: [] },
      { key: 'jenisSurat', label: 'Jenis Surat', input: 'jenissurat' },
      { key: 'nomorSurat', label: 'Nomor Surat', input: 'nomorsurat' },
      { key: 'tujuan', label: 'Kepada', input: 'kepada', placeholder: 'Nama tujuan surat' },
      {
        key: 'perihal',
        label: 'Perihal Resmi (jika berbeda)',
        placeholder: 'Opsional, isi bila berbeda dari Hal / Tentang',
      },
      { key: 'sifatSurat', label: 'Derajat Surat', input: 'select', choices: ['Biasa', 'Kilat'] },
      {
        key: 'unitNomor',
        label: 'Lingkup Surat',
        input: 'select',
        choices: ['Bagrenmin', 'Urmin', 'Subbagren', 'Subbagsumda', 'Subbagbinfung'],
      },
    ],
  },
  agenda: {
    title: 'Agenda & Rapat',
    singular: 'Agenda',
    code: 'Kode Agenda',
    name: 'Nama Agenda / Rapat',
    icon: 'agenda',
    helper: 'Register kegiatan, rapat, undangan, notulen, dan tindak lanjut.',
    fields: [
      { key: 'tanggal', label: 'Tanggal', input: 'date' },
      { key: 'waktu', label: 'Jam', placeholder: 'Contoh: 09:30' },
      { key: 'lokasi', label: 'Lokasi', placeholder: 'Ruangan atau tempat' },
      { key: 'pimpinan', label: 'Pimpinan', placeholder: 'Nama pimpinan rapat' },
      { key: 'penyelenggara', label: 'Penyelenggara / PIC', placeholder: 'Nama koordinator' },
      { key: 'yangMenghadiri', label: 'Yang Menghadiri', input: 'multi', choices: JABATAN_HADIR },
    ],
  },
  arsip: {
    title: 'Arsip & Dokumentasi',
    singular: 'Arsip',
    code: 'Kode Arsip Internal',
    name: 'Judul / Nama Arsip',
    icon: 'arsip',
    helper: 'Register metadata arsip dan lampiran PDF/foto; tanpa mengubah aturan retensi atau pemusnahan arsip resmi.',
    fields: [
      {
        key: 'jenisArsip',
        label: 'Jenis Arsip',
        input: 'select',
        choices: ['Surat Masuk', 'Surat Keluar', 'Administrasi', 'Rapat', 'Laporan', 'Lainnya'],
      },
      { key: 'tanggalDokumen', label: 'Tanggal Dokumen', input: 'date' },
      { key: 'lokasiSimpan', label: 'Lokasi Penyimpanan', placeholder: 'Contoh: Rak A / Folder Internal' },
      { key: 'retensi', label: 'Informasi Retensi (catatan)', placeholder: 'Mengacu pada jadwal retensi yang berlaku' },
      { key: 'penanggungJawab', label: 'Penanggung Jawab', placeholder: 'Nama PIC' },
      { key: 'statusArsip', label: 'Status', input: 'select', choices: ['Aktif', 'Inaktif', 'Tinjau Retensi'] },
      { key: 'keterangan', label: 'Keterangan', input: 'textarea' },
    ],
  },
}

export const MAX_FILE_SIZE = 5 * 1024 * 1024

export const ACCEPTED = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png'
