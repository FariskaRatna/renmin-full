import type { IconName } from './Icon'
import type { RouteSaringan } from './Route'

export type Screen = {
  view:
    | 'portal'
    | 'executive'
    | 'arahan'
    | 'executive'
    | 'inbox'
    | 'tasks'
    | 'workspace'
    | 'roadmap'
    | 'security'
    | 'roles'
    | 'users'
    | 'master'
    | 'delegations'
    | 'profile'
    | 'login-preview'
  unit?: UnitKey
  menu?: string
  tab?: string
  recordID?: string
  create?: boolean
  sub?: RenSub
  saringan?: RouteSaringan
}

export const SUMDA_TERSEMBUNYI = ['kesejahteraan', 'kinerja']

export type UnitKey = 'urmin' | 'ren' | 'sumda' | 'binfung'

export type RenSub = 'progar' | 'pagu' | 'sdm' | 'logistik' | 'pengadaan'

export type SubDef = { id: RenSub; title: string; name: string; description: string; icon: IconName; modules: string[] }

export const renSubs: SubDef[] = [
  {
    id: 'progar',
    title: 'PROGAR',
    name: 'Program & Perencanaan',
    description: 'Dokumen perancangan dan dokumen final beserta tahap pekerjaan dan estimasi anggarannya.',
    icon: 'file',
    modules: ['perencanaan', 'dokumen-final'],
  },
  {
    id: 'pagu',
    title: 'DALGAR',
    name: 'Pengendalian Anggaran',
    description: 'Data LRA resmi myinterest, laporan anggaran dan kinerja, serta revisi anggaran.',
    icon: 'layers',
    modules: ['myinterest', 'laporan', 'revisi-anggaran'],
  },
]

export const sumdaSubs: SubDef[] = [
  {
    id: 'sdm',
    title: 'SDM',
    name: 'Sumber Daya Manusia',
    description: 'Master personel, monitoring pensiun, karier dan mutasi, diklat, serta cuti dan perizinan.',
    icon: 'users',
    modules: [
      'personel',
      'pensiun',
      'absen',
      'karier',
      'kgb',
      'satyalancana',
      'ukp',
      'animo',
      'diklat',
      'cuti',
      'kesejahteraan',
      'kinerja',
      'arsip',
      'laporan',
    ],
  },
  {
    id: 'logistik',
    title: 'LOGISTIK',
    name: 'Logistik',
    description:
      'Inventaris/BMN dan kendaraan dinas: kondisi, penanggung jawab dan pemegang, jadwal pemeliharaan, pajak/STNK/servis, dan usulan penghapusan.',
    icon: 'package',
    modules: ['inventaris', 'kendaraan', 'arsip', 'laporan'],
  },
  {
    id: 'pengadaan',
    title: 'PENGADAAN',
    name: 'Pengadaan',
    description:
      'Belanja Rutin Pengadaan (RPD pemeliharaan, sewa, ATK, konsumsi tahanan, bahan) dan Belanja Modal Almatsus (paket: tahapan, progres, dokumen, serah terima).',
    icon: 'clipboard',
    modules: ['rutin', 'paket', 'rekap', 'arsip'],
  },
]

export const unitSubs: Partial<Record<UnitKey, SubDef[]>> = { ren: renSubs, sumda: sumdaSubs }

export function renSubOf(s: Screen): RenSub | undefined {
  const subs = s.unit ? unitSubs[s.unit] : undefined
  if (!subs) return undefined
  const kini = subs.find((g) => g.id === s.sub)
  if (kini && (!s.menu || s.menu.startsWith('__') || kini.modules.includes(s.menu))) return kini.id
  return (
    subs.find((g) => g.modules.includes(s.menu ?? ''))?.id ??
    kini?.id ??
    (s.unit === 'sumda' && s.menu ? 'sdm' : undefined)
  )
}

export type Module = { id: string; title: string; icon: IconName; description: string; columns: string[] }

export type Unit = {
  id: UnitKey
  title: string
  name: string
  subtitle: string
  description: string
  icon: IconName
  accent: string
  soft: string
  modules: Module[]
}

export const urminNav: { id: string; label: string; icon: IconName }[] = [
  { id: '', label: 'Dashboard', icon: 'grid' },
  { id: 'surat-masuk', label: 'Surat Masuk', icon: 'inbox' },
  { id: 'surat-keluar', label: 'Surat Keluar', icon: 'send' },
  { id: 'disposisi', label: 'Disposisi', icon: 'clipboard' },
  { id: '__unitwork', label: 'Berkas Kerja', icon: 'folder' },
  { id: 'agenda', label: 'Agenda & Rapat', icon: 'calendar' },
  { id: 'arsip', label: 'Arsip', icon: 'archive' },
]

export const urminTabs: Record<string, { id: string; label: string }[]> = {
  'surat-masuk': [
    { id: 'daftar', label: 'Daftar Surat' },
    { id: 'riwayat', label: 'Riwayat Penerimaan' },
    { id: 'antar-unit', label: 'Dari Unit Internal' },
  ],
  disposisi: [
    { id: 'mine', label: 'Tugas Saya' },
    { id: 'semua', label: 'Seluruh Disposisi' },
    { id: 'arahan-unit', label: 'Arahan Unit' },
    { id: 'review', label: 'Perlu Review' },
  ],
  __admin: [
    { id: 'users', label: 'Pengguna' },
    { id: 'roles', label: 'Role & Akses' },
    { id: 'security', label: 'Kewenangan' },
    { id: 'master', label: 'Master Data' },
  ],
}

/** R5H58: role pimpinan tiap unit; tab Arahan Unit hanya untuk mereka. Hak sebenarnya tetap diperiksa server. */
const PIMPINAN_UNIT: Record<UnitKey, string> = {
  urmin: 'br_ka_urmin',
  ren: 'br_kasubbagren',
  sumda: 'br_kasubbagsumda',
  binfung: 'br_kasubbagbinfung',
}
export const memimpin = (roles: string[], unit?: UnitKey) => Boolean(unit && roles.includes(PIMPINAN_UNIT[unit]))

export const tabUrmin = (menu: string, pimpinan: boolean) =>
  (urminTabs[menu] ?? []).filter((t) => pimpinan || t.id !== 'arahan-unit')

export const defaultUrminTab: Record<string, string> = { 'surat-masuk': 'daftar', disposisi: 'mine', __admin: 'users' }

export const units: Unit[] = [
  {
    id: 'urmin',
    title: 'URMIN',
    name: 'Urusan Administrasi',
    subtitle: 'Layanan administrasi umum dan tata persuratan internal',
    description: 'Persuratan, disposisi, dokumentasi, kearsipan, rapat dan dukungan administrasi umum.',
    icon: 'inbox',
    accent: '#2b9a80',
    soft: '#e7f7f1',
    modules: [
      {
        id: 'surat-masuk',
        title: 'Surat Masuk',
        icon: 'inbox',
        description: 'Register dan monitoring naskah dinas yang diterima.',
        columns: ['Nomor Agenda', 'Nomor Surat', 'Surat Dari', 'Tanggal', 'Status'],
      },
      {
        id: 'surat-keluar',
        title: 'Surat Keluar',
        icon: 'send',
        description: 'Draft, penelaahan, persetujuan dan pengiriman surat.',
        columns: ['Nomor Agenda', 'Nomor Surat', 'Tujuan', 'Tanggal', 'Status'],
      },
      {
        id: 'disposisi',
        title: 'Disposisi & Tindak Lanjut',
        icon: 'clipboard',
        description: 'Arahan pimpinan dan monitoring tindak lanjut.',
        columns: ['Referensi', 'Pemberi Arahan', 'Tujuan', 'Tenggat', 'Status'],
      },
      {
        id: 'agenda',
        title: 'Agenda & Rapat',
        icon: 'calendar',
        description: 'Rapat, undangan, notulen dan tindak lanjut.',
        columns: ['Agenda', 'Tanggal', 'Waktu', 'Lokasi', 'Status'],
      },
      {
        id: 'arsip',
        title: 'Arsip & Dokumentasi',
        icon: 'archive',
        description: 'Register arsip, retensi dan lokasi penyimpanan.',
        columns: ['Kode Arsip', 'Jenis', 'Lokasi', 'Tanggal', 'Akses'],
      },
    ],
  },
  {
    id: 'ren',
    title: 'SUBBAGREN',
    name: 'Subbagian Perencanaan',
    subtitle: 'Perencanaan, pagu dan realisasi anggaran',
    description: 'Dokumen perencanaan Renstra/Renja/RKKS, pagu dan realisasi anggaran.',
    icon: 'chart',
    accent: '#4b78ba',
    soft: '#edf3ff',
    modules: [
      {
        id: 'perencanaan',
        title: 'Dokumen Perancangan',
        icon: 'file',
        description:
          'Dokumen yang sedang disusun: draft, menunggu pengesahan, ditolak, atau sudah sah tetapi belum ditandai final.',
        columns: ['Dokumen', 'Tahun', 'Referensi', 'Koordinator', 'Status'],
      },
      {
        id: 'dokumen-final',
        title: 'Dokumen Final',
        icon: 'fileCheck',
        description: 'Dokumen yang sudah disahkan dan ditandai final, beserta tahap pekerjaan dan riwayat versinya.',
        columns: ['Dokumen', 'Tahun', 'Referensi', 'Koordinator', 'Status'],
      },
      {
        id: 'myinterest',
        title: 'Data myinterest (LRA)',
        icon: 'chart',
        description: 'Impor Realisasi Belanja per Jenis Kegiatan dari myinterest: acuan resmi LRA dan dashboard.',
        columns: ['Data s.d.', 'Berkas', 'Realisasi', 'Diimpor'],
      },
      {
        id: 'laporan',
        title: 'Laporan',
        icon: 'clipboard',
        description:
          'LRA, Penggunaan Anggaran, EKA PN, Capaian Kinerja, LKIP dan Hibah: langkah, bukti, dan status selesai.',
        columns: ['Jenis', 'Laporan', 'Tahap', 'Status'],
      },
      {
        id: 'revisi-anggaran',
        title: 'Revisi Anggaran',
        icon: 'refresh',
        description: 'Revisi DIPA, POK, dan RPD: dari permintaan subsatker sampai DIPA baru terbit.',
        columns: ['Jenis', 'Revisi', 'Tahap', 'Status'],
      },
      {
        id: 'realisasi',
        title: 'Realisasi Anggaran Dokumen',
        icon: 'chart',
        description:
          'Catatan internal: realisasi yang memotong anggaran dokumen final, dengan bukti bayar dan verifikasi. Angka resmi LRA ada di Data myinterest.',
        columns: ['Program', 'Periode', 'Pagu', 'Realisasi', 'Status'],
      },
    ],
  },
  {
    id: 'sumda',
    title: 'SUBBAGSUMDA',
    name: 'Subbagian Sumber Daya',
    subtitle: 'Administrasi personel dan pengelolaan logistik',
    description: 'Administrasi SDM, layanan kepegawaian, pendidikan, BMN dan pemeliharaan.',
    icon: 'users',
    accent: '#956db9',
    soft: '#f3effd',
    modules: [
      {
        id: 'personel',
        title: 'Master Personel',
        icon: 'users',
        description: 'Data dasar personel, status kepegawaian, dan tanggal pensiun.',
        columns: ['Personel', 'Pangkat / Jabatan', 'Bagian', 'Nivelering', 'Tanggal Pensiun', 'Status'],
      },
      {
        id: 'pensiun',
        title: 'Monitoring Pensiun',
        icon: 'clock',
        description: 'Alert otomatis H-60, H-30, H-14, H-7, dan jatuh tempo berdasarkan tanggal pensiun.',
        columns: ['Personel', 'Bagian', 'Tanggal Pensiun', 'Tahap', 'Tinjau'],
      },
      {
        id: 'absen',
        title: 'Absen',
        icon: 'users',
        description:
          'Nominatif personel per bagian dan Gabungan: slot jabatan menurut formasi (DSP), lowong, lebih, di luar formasi; lima rekap, tutup buku bulanan, unduh dan impor Excel absen bulanan.',
        columns: ['Jabatan', 'Nama', 'Pangkat', 'NRP / NIP', 'Status', 'Jabatan lama'],
      },
      {
        id: 'karier',
        title: 'Karier & Mutasi',
        icon: 'file',
        description: 'Usulan kenaikan pangkat (UKP), mutasi, dan penyesuaian jabatan. KGB dicatat di menu KGB.',
        columns: ['Personel', 'Jenis', 'Usulan', 'Tanggal', 'Status'],
      },
      {
        id: 'ukp',
        title: 'Prediksi & Rekap UKP',
        icon: 'chart',
        description:
          'Prediksi kenaikan pangkat perwira dan bintara dari Master Personel menurut Pedoman Cek UKP, rekap UKP per transisi pangkat, dan daftar periksa berkas calon per periode.',
        columns: ['Personel', 'Pangkat', 'MDP', 'MDDP', 'TMT berikutnya', 'Keterangan'],
      },
      {
        id: 'kgb',
        title: 'KGB',
        icon: 'calendar',
        description:
          'Jadwal kenaikan gaji berkala dari Master Personel, register KGB yang sudah selesai (SK gaji terbit), dan rekap per pangkat per tahun.',
        columns: ['Personel', 'Pangkat', 'TMT KGB', 'MKG', 'Sisa', 'Status'],
      },
      {
        id: 'satyalancana',
        title: 'Satyalancana',
        icon: 'shield',
        description:
          'Calon Satyalancana Pengabdian 8/16/24/32 tahun per 1 Juli dari Master Personel, register penerimaan (Kep), dan rekap per jenis per tahun.',
        columns: ['Personel', 'Pangkat', 'Jenis', 'Dasar hitung', 'Memenuhi', 'Kategori'],
      },
      {
        id: 'animo',
        title: 'Animo SIP',
        icon: 'target',
        description:
          'Daftar animo Dik SIP bintara dari sheet ANIMO SIP: tahun memenuhi syarat, kecocokan dengan Master Personel, dan rekap per pangkat 8 tahun.',
        columns: ['Personel', 'Pangkat', 'TMT pangkat', 'Dikum', 'Tahun animo', 'Master personel'],
      },
      {
        id: 'diklat',
        title: 'Diklat & Kompetensi',
        icon: 'graduation',
        description:
          'Kegiatan diklat, peserta dan hasilnya, serta kompetensi/sertifikat personel dengan alert masa berlaku.',
        columns: ['Kegiatan', 'Jenis', 'Tanggal', 'Peserta', 'Status'],
      },
      {
        id: 'cuti',
        title: 'Cuti & Perizinan',
        icon: 'calendar',
        description:
          'Pengajuan cuti dan izin personel, jatah cuti tahunan, persetujuan Kasubbag, dan kalender ketidakhadiran.',
        columns: ['Personel', 'Jenis', 'Tanggal', 'Hari', 'Status'],
      },
      {
        id: 'kesejahteraan',
        title: 'Kesejahteraan',
        icon: 'handshake',
        description:
          'Layanan persiapan pensiun, ASABRI, kartu/identitas, dan layanan personel lain beserta tindak lanjutnya.',
        columns: ['Personel', 'Layanan', 'Target', 'Status'],
      },
      {
        id: 'kinerja',
        title: 'Kinerja & Pembinaan',
        icon: 'clipboard',
        description: 'Penilaian kinerja personel per periode, persetujuan Kasubbag, dan tindak lanjut pembinaan.',
        columns: ['Personel', 'Periode', 'Hasil', 'Status'],
      },
      {
        id: 'inventaris',
        title: 'Inventaris & BMN',
        icon: 'package',
        description:
          'Barang milik negara: kode BMN, kondisi, penanggung jawab, jadwal & riwayat pemeliharaan, dan usulan penghapusan.',
        columns: ['Aset', 'Kategori', 'Lokasi', 'Kondisi', 'Pemeliharaan', 'Status'],
      },
      {
        id: 'kendaraan',
        title: 'Kendaraan',
        icon: 'truck',
        description:
          'Kendaraan dinas R2/R4: identitas, pemegang dan serah terima ber-BA, pajak/STNK, servis, rekap, dan impor DATA R4.',
        columns: [
          'Gol.',
          'Jenis / merek',
          'Nopol dinas',
          'Nomor rangka',
          'Kondisi',
          'Pemegang',
          'Subsatker',
          'Tanda',
          'Status',
        ],
      },
      {
        id: 'paket',
        title: 'Belanja Modal Almatsus',
        icon: 'clipboard',
        description: 'Paket Belanja Modal Almatsus (akun 532111): referensi REN, nilai, tahapan, progres, dan status.',
        columns: ['Paket', 'Referensi REN', 'Nilai', 'Tahap', 'Progres', 'Status'],
      },
      {
        id: 'rutin',
        title: 'Belanja Rutin Pengadaan',
        icon: 'list',
        description:
          'Rencana penarikan dana belanja rutin per item: pagu RKAKL, kontrak, rencana dan realisasi per bulan, sisa pagu, dan impor Excel RPD.',
        columns: ['No', 'Uraian', 'Pagu', 'Total RPD', 'Sisa pagu'],
      },
      {
        id: 'rekap',
        title: 'Laporan & Rekap',
        icon: 'chart',
        description: 'Rekap status, nilai paket, serah terima, dan ekspor register pengadaan (CSV).',
        columns: ['Status', 'Paket', 'Nilai'],
      },
      {
        id: 'arsip',
        title: 'Persuratan & Arsip',
        icon: 'archive',
        description:
          'Register arsip dokumen Subbagsumda (SK, nota dinas, surat eksternal, berita acara): lokasi simpan, retensi, dan tautan Surat Masuk/Keluar.',
        columns: ['Dokumen', 'Jenis', 'Tanggal', 'Lokasi', 'Retensi', 'Status'],
      },
      {
        id: 'laporan',
        title: 'Laporan & Analitik',
        icon: 'chart',
        description: 'Ringkasan dan grafik lintas modul Subbagsumda, ringkasan register, cetak, dan unduh data CSV.',
        columns: ['Modul', 'Jumlah', 'Diproses'],
      },
    ],
  },
  {
    id: 'binfung',
    title: 'SUBBAGBINFUNG',
    name: 'Subbagian Pembinaan Fungsi',
    subtitle: 'Tata kelola, sistem, metode dan evaluasi organisasi',
    description:
      'Dokumen Hukum, Perpol, Perkap, Perkasatfung (Perkadensus), SOP, Peta Proses Bisnis, SPIP serta Analisis Beban Kerja.',
    icon: 'book',
    accent: '#ca9250',
    soft: '#fcf4e9',
    modules: [
      {
        id: 'dokumen-hukum',
        title: 'Dokumen Hukum',
        icon: 'archive',
        description: 'Peraturan dan dokumen hukum: judul, tentang, materi pokok, dan berkas berversi.',
        columns: ['Judul', 'Tentang', 'Berkas', 'Diubah'],
      },
      {
        id: 'perpol',
        title: 'Perpol',
        icon: 'shield',
        description: 'Peraturan Kepolisian: judul, tentang, materi pokok, dan berkas berversi.',
        columns: ['Judul', 'Tentang', 'Berkas', 'Diubah'],
      },
      {
        id: 'perkap',
        title: 'Perkap',
        icon: 'fileCheck',
        description: 'Peraturan Kapolri: identitas, tahapan rapat/naskah, lampiran berversi, dan pengesahan.',
        columns: ['Nomor', 'Tahun', 'Tentang', 'Status', 'Tahapan'],
      },
      {
        id: 'perkasatfung',
        title: 'Perkasatfung',
        icon: 'book',
        description:
          'Peraturan Satuan Fungsi lingkup Densus (Perkadensus): identitas, tahapan rapat/naskah, lampiran berversi, dan pengesahan.',
        columns: ['Nomor', 'Tahun', 'Tentang', 'Status', 'Tahapan'],
      },
      {
        id: 'sop',
        title: 'SOP',
        icon: 'clipboard',
        description:
          'Standar Operasional Prosedur: identitas, tahapan rapat/naskah, lampiran berversi, dan pengesahan.',
        columns: ['Nomor', 'Tahun', 'Tentang', 'Status', 'Tahapan'],
      },
      {
        id: 'peta-proses',
        title: 'Peta Proses Bisnis',
        icon: 'flow',
        description:
          'Peta proses bisnis (flowchart): judul dan satu berkas PDF/PNG/JPG/WEBP berversi, pratinjau perbesar.',
        columns: ['Judul', 'Format', 'Versi', 'Diubah'],
      },
      {
        id: 'spip',
        title: 'SPIP',
        icon: 'target',
        description: 'Data dukung SPIP per tahun dan organisasi: uraian, butir, kegiatan, dan berkas berversi.',
        columns: ['Uraian', 'Butir', 'Kegiatan', 'Berkas'],
      },
      {
        id: 'abk',
        title: 'Analisis Beban Kerja (ABK)',
        icon: 'layers',
        description: 'Rekap ABK hasil impor SI ABK Presisi: total Densus 88, per kelompok, dan kesatuan di bawah 90%.',
        columns: ['Kesatuan', 'Beban kerja', 'Penginputan', 'DSP', 'Persentase'],
      },
    ],
  },
]
