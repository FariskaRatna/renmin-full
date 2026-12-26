import { makeApi } from '../SumdaBersama'

export const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  invalid_rank:
    'Pangkat/golongan tidak dikenali untuk jenis personel ini (Polri: mis. AKP, BRIPKA; PNS: mis. III/b atau Penata Muda Tk.I III/b).',
  duplicate_kgb: 'KGB personel ini pada TMT tersebut sudah ada di register.',
  personel_terarsip: 'Personel sudah diarsipkan di Master Personel.',
  personel_berubah:
    'Master Personel orang ini baru saja diubah orang lain. Data dimuat ulang; periksa lalu simpan lagi. Tidak ada yang tersimpan.',
  master_lebih_baru:
    'TMT KGB di Master Personel sudah lebih baru dari yang akan diisikan. Matikan "Perbarui Master Personel" atau periksa Master.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  tmt_lebih_tua_dari_master:
    'TMT yang dicatat lebih tua dari TMT KGB di Master Personel. Untuk KGB lama, matikan "Perbarui Master Personel".',
  master_terlalu_jauh: 'TMT KGB baru di Master paling jauh 3 tahun setelah TMT yang dicatat.',
  maksimal_terlalu_dini:
    'KGB baru bisa ditandai sudah maksimal mulai MKG 26. Untuk MKG lebih kecil, isi KGB berikutnya.',
  not_found: 'Data tidak ditemukan (mungkin sudah diarsipkan).',
  terlalu_banyak: 'Data terlalu banyak untuk diunduh sekaligus.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export const api = makeApi(ERRORS, 'KGB tidak tersedia di server saat ini.')

export const enc = encodeURIComponent
