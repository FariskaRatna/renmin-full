export const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export const BLN_PANJANG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

export const GALAT: Record<string, string> = {
  uraian_tidak_sah: 'Uraian kosong, terlalu pendek, atau berisi karakter tidak sah',
  nilai_tidak_sah: 'Angka rupiah tidak sah',
  pagu_kosong: 'Pagu RKAKL kosong',
  volume_tidak_sah: 'Volume/satuan tidak terbaca (contoh benar: "18.540 M2", "1 TAHUN")',
  satuan_tidak_sah: 'Satuan tidak sah',
  uraian_ganda_berkas: 'Uraian yang sama muncul lebih dari sekali di berkas',
}

export const PERINGATAN: Record<string, string> = {
  tahun_judul_beda: 'Tahun yang dipilih berbeda dengan T.A. di judul berkas',
  subtotal_tidak_ditemukan: 'Baris SUBTOTAL tidak ditemukan; tabel dibaca sampai judul II atau akhir sheet',
  baris_tanpa_nilai: 'Baris tanpa angka dilewati',
  total_rpd_beda: 'TOTAL RPD di berkas berbeda dengan jumlah bulan; yang dipakai jumlah bulan',
  sisa_pagu_beda: 'SISA PAGU di berkas berbeda dengan pagu − Total RPD; yang dipakai hitungan sistem',
  melebihi_pagu: 'Total RPD melebihi pagu (tetap disimpan, ditandai)',
}

const LABEL_KOLOM: Record<string, string> = {
  noKontrak: 'No. kontrak',
  volume: 'Volume',
  satuan: 'Satuan',
  pagu: 'Pagu',
  nilaiKontrak: 'Nilai kontrak',
}

export const labelKolom = (k: string) =>
  LABEL_KOLOM[k] ?? (/^b\d+$/.test(k) ? `Rencana ${BLN[Number(k.slice(1)) - 1]}` : k)

export const STATUS_IMPOR = { baru: 'Baru', ubah: 'Berubah', sama: 'Sama', galat: 'Galat' } as const

export const MAKS_XLSX = 5 * 1024 * 1024
