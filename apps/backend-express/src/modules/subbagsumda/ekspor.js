import { STATUS_ASET, tahapAsetSql } from './aset.js'
import { SET_TAHAP2 } from './pilihan-master.js'
import { JENIS_ARSIP, STATUS_ARSIP, bolehArsip, tahapRetensiSql } from './arsip.js'
import { JENIS_CUTI, STATUS_CUTI } from './cuti.js'
import { STATUS_DIKLAT } from './diklat.js'
import { GOLONGAN, KONDISI_KENDARAAN, STATUS_KENDARAAN } from './kendaraan-nilai.js'
import { JENIS_LAYANAN, STATUS_LAYANAN } from './kesejahteraan.js'
import { STATUS_KINERJA, boleh as bolehKinerja } from './kinerja.js'
import { TAHAP_KOMPETENSI, tahapKompetensiSql } from './kompetensi.js'
import { JENIS_KARIER, STATUS_KARIER } from './karier.js'
import { STATUS, TAHAP, sisaSql, tahapSql } from './personel.js'
import { PANGKAT_BINTARA } from './animo-aturan.js'
import { KECOCOKAN, dariSah, daftarAnimo, rekapAnimoData } from './animo.js'
import { PANGKAT_BINTARA as PANGKAT_BINTARA_UKP, PANGKAT_UKP } from './ukp-aturan.js'
import { KETERANGAN_BINTARA, KETERANGAN_UKP, prediksiBintaraDaftar, prediksiDaftar, rekapUkpData } from './ukp.js'
import { calonBerkas, periodeIni } from './ukp-berkas.js'
import { STATUS_JADWAL } from './kgb-aturan.js'
import { URUT_JADWAL, filterJadwal, jadwalWith } from './kgb.js'
import { KATEGORI_CALON, KOLOM_CALON, TAHUN_INI_SQL, URUT_CALON, calonWith, filterCalon } from './satyalancana.js'

export const BATAS_EKSPOR = 10000
const SYARAT_ESELON = {
  memenuhi: 'Memenuhi',
  belum: 'Belum',
  kosong: 'Nivelering kosong',
  tidak_dikenal: 'Nivelering tidak dikenal',
}
const KURANG_PENDIDIKAN = { dikumStatus: 'Status dikum', dikumAkreditasi: 'Akreditasi' }
const LIMIT = `LIMIT ${BATAS_EKSPOR + 1}`
const PANGKAT = `LEFT JOIN sdl_polri_rank_master rm ON p.jenis IS DISTINCT FROM 'PNS' AND rm.code=p.pangkat`
const PANGKAT_LABEL = 'coalesce(rm.short_name,p.pangkat) AS pangkat_label'
const WIB = (kol) => `(${kol} AT TIME ZONE 'Asia/Jakarta')::date`

/** Susun WHERE dari filter yang sudah divalidasi. `peta` = kunci filter → (nomorParam) => ekspresi SQL. */
function where(f, peta, args, dasar = []) {
  const w = [...dasar]
  for (const [k, expr] of Object.entries(peta)) {
    if (f[k] === undefined) continue
    args.push(f[k])
    w.push(expr(`$${args.length}`))
  }
  return w.length ? w.join(' AND ') : 'TRUE'
}

export const MODUL_EKSPOR = Object.freeze({
  personel: {
    hak: 'subbagsumda.personel.read',
    filter: { status: STATUS },
    // R5H33: kolom notulen. Tanggal lahir, agama, dan status pernikahan TIDAK diekspor (K40).
    header: [
      'NRP',
      'NIP',
      'Nama',
      'Jenis',
      'Pangkat/Golongan',
      'Jabatan',
      'Nivelering',
      'Bagian',
      'TMT pangkat pertama',
      'Pangkat pertama',
      'TMT pangkat terakhir',
      'Dikum',
      'Dikbang akhir',
      'Tanggal pensiun',
      'Status',
      'Status dikum',
      'Akreditasi',
      'Dikjur',
    ], // +R5H42 di akhir
    sql: (f) => {
      const args = []
      const w = where(f, { status: (n) => `p.status=${n}` }, args, ['p.deleted_at IS NULL'])
      return {
        text: `SELECT p.nrp,p.nip,p.nama,p.jenis,${PANGKAT_LABEL},p.jabatan,p.nivelering,p.unit_kerja,p.tmt_dinas::text AS tmt,
          coalesce(rp.short_name,p.pangkat_pertama) AS pangkat_pertama,p.tmt_pangkat_terakhir::text AS tpt,p.dikum,p.dikbang_akhir,
          p.tanggal_pensiun::text AS tp,p.status,p.dikum_status,p.dikum_akreditasi,p.dikjur
        FROM sdl_sumda_personel p ${PANGKAT}
        LEFT JOIN sdl_polri_rank_master rp ON p.jenis IS DISTINCT FROM 'PNS' AND rp.code=p.pangkat_pertama WHERE ${w} ORDER BY lower(p.nama), coalesce(p.nrp, p.nip), p.id ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [
      r.nrp ?? '',
      r.nip ?? '',
      r.nama,
      r.jenis ?? '',
      r.pangkat_label ?? '',
      r.jabatan,
      r.nivelering,
      r.unit_kerja,
      r.tmt ?? '',
      r.pangkat_pertama ?? '',
      r.tpt ?? '',
      r.dikum,
      r.dikbang_akhir,
      r.tp ?? '',
      r.status,
      r.dikum_status,
      r.dikum_akreditasi,
      r.dikjur,
    ],
  },
  pensiun: {
    hak: 'subbagsumda.personel.read',
    filter: { tahap: TAHAP },
    header: [
      'NRP',
      'NIP',
      'Nama',
      'Pangkat/Golongan',
      'Bagian',
      'Tanggal pensiun',
      'Sisa hari',
      'Tahap',
      'Sudah ditinjau',
    ],
    sql: (f) => {
      const args = []
      const w = where(f, { tahap: (n) => `${tahapSql()}=${n}` }, args, [
        'p.deleted_at IS NULL',
        `${tahapSql()} IS NOT NULL`,
      ])
      return {
        text: `SELECT p.nrp,p.nip,p.nama,${PANGKAT_LABEL},p.unit_kerja,p.tanggal_pensiun::text AS tp,${sisaSql()} AS sisa,${tahapSql()} AS tahap,
          t.reviewed_at IS NOT NULL AS ditinjau
        FROM sdl_sumda_personel p ${PANGKAT}
        LEFT JOIN sdl_sumda_pensiun_tinjau t ON t.personel_id=p.id AND t.tahap=${tahapSql()} AND t.tanggal_pensiun=p.tanggal_pensiun
        WHERE ${w} ORDER BY ${sisaSql()}, lower(p.nama), p.id ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [
      r.nrp ?? '',
      r.nip ?? '',
      r.nama,
      r.pangkat_label ?? '',
      r.unit_kerja,
      r.tp,
      r.sisa,
      r.tahap,
      r.ditinjau,
    ],
  },
  karier: {
    hak: 'subbagsumda.personel.read',
    filter: { tahun: 'tahun', status: STATUS_KARIER, jenis: JENIS_KARIER },
    header: [
      'NRP',
      'NIP',
      'Nama',
      'Jenis',
      'Nomor referensi',
      'Tanggal usulan',
      'Tanggal efektif',
      'Usulan pangkat',
      'Usulan jabatan',
      'Usulan bagian',
      'Status',
    ],
    sql: (f) => {
      const args = []
      const w = where(
        f,
        {
          tahun: (n) => `extract(year FROM k.tanggal_usulan)=${n}`,
          status: (n) => `k.status=${n}`,
          jenis: (n) => `k.jenis=${n}`,
        },
        args,
      )
      return {
        text: `SELECT p.nrp,p.nip,p.nama,k.jenis,k.nomor_referensi,k.tanggal_usulan::text AS tu,k.tanggal_efektif::text AS te,
          coalesce(ur.short_name,k.usulan_pangkat) AS up,k.usulan_jabatan,k.usulan_unit_kerja,k.status
        FROM sdl_sumda_karier k JOIN sdl_sumda_personel p ON p.id=k.personel_id
        LEFT JOIN sdl_polri_rank_master ur ON p.jenis IS DISTINCT FROM 'PNS' AND ur.code=k.usulan_pangkat
        WHERE ${w} ORDER BY k.tanggal_usulan DESC, lower(p.nama), k.id ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [
      r.nrp ?? '',
      r.nip ?? '',
      r.nama,
      r.jenis,
      r.nomor_referensi,
      r.tu,
      r.te ?? '',
      r.up ?? '',
      r.usulan_jabatan,
      r.usulan_unit_kerja,
      r.status,
    ],
  },
  diklat: {
    hak: 'subbagsumda.personel.read',
    filter: { tahun: 'tahun', status: STATUS_DIKLAT },
    header: [
      'Kegiatan',
      'Jenis',
      'Penyelenggara',
      'Lokasi',
      'Tanggal mulai',
      'Tanggal selesai',
      'Status',
      'NRP peserta',
      'NIP peserta',
      'Nama peserta',
      'Hasil',
      'Nomor sertifikat',
    ],
    sql: (f) => {
      const args = []
      const w = where(
        f,
        { tahun: (n) => `extract(year FROM d.tanggal_mulai)=${n}`, status: (n) => `d.status=${n}` },
        args,
        ['d.deleted_at IS NULL'],
      )
      return {
        text: `SELECT d.nama,d.jenis,d.penyelenggara,d.lokasi,d.tanggal_mulai::text AS tm,d.tanggal_selesai::text AS ts,d.status,
          p.nrp,p.nip,p.nama AS peserta,ps.hasil,ps.nomor_sertifikat
        FROM sdl_sumda_diklat d LEFT JOIN sdl_sumda_diklat_peserta ps ON ps.diklat_id=d.id LEFT JOIN sdl_sumda_personel p ON p.id=ps.personel_id
        WHERE ${w} ORDER BY d.tanggal_mulai DESC, lower(d.nama), d.id, lower(p.nama), ps.id ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [
      r.nama,
      r.jenis,
      r.penyelenggara,
      r.lokasi,
      r.tm ?? '',
      r.ts ?? '',
      r.status,
      r.nrp ?? '',
      r.nip ?? '',
      r.peserta ?? '',
      r.hasil ?? '',
      r.nomor_sertifikat ?? '',
    ],
  },
  kompetensi: {
    hak: 'subbagsumda.personel.read',
    filter: { tahap: TAHAP_KOMPETENSI },
    header: [
      'NRP',
      'NIP',
      'Nama',
      'Kompetensi',
      'Kategori',
      'Nomor',
      'Penerbit',
      'Tanggal terbit',
      'Berlaku sampai',
      'Tahap',
    ],
    sql: (f) => {
      const args = []
      const w = where(f, { tahap: (n) => `${tahapKompetensiSql()}=${n}` }, args, [
        'k.deleted_at IS NULL',
        'p.deleted_at IS NULL',
      ])
      return {
        text: `SELECT p.nrp,p.nip,p.nama,k.nama AS kompetensi,k.kategori,k.nomor,k.penerbit,k.tanggal_terbit::text AS tt,k.berlaku_sampai::text AS bs,
          ${tahapKompetensiSql()} AS tahap
        FROM sdl_sumda_kompetensi k JOIN sdl_sumda_personel p ON p.id=k.personel_id
        WHERE ${w} ORDER BY lower(p.nama), lower(k.nama), k.id ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [
      r.nrp ?? '',
      r.nip ?? '',
      r.nama,
      r.kompetensi,
      r.kategori,
      r.nomor,
      r.penerbit,
      r.tt ?? '',
      r.bs ?? '',
      r.tahap ?? '',
    ],
  },
  cuti: {
    hak: 'subbagsumda.personel.read',
    filter: { tahun: 'tahun', status: STATUS_CUTI, jenis: JENIS_CUTI },
    // K41: tanpa catatan (catatan Sakit, R5H30 S3, tidak pernah diekspor).
    header: [
      'NRP',
      'NIP',
      'Nama',
      'Jenis cuti',
      'Tanggal mulai',
      'Tanggal selesai',
      'Tanggal kembali',
      'Jumlah hari',
      'Status',
    ],
    sql: (f) => {
      const args = []
      const w = where(
        f,
        {
          tahun: (n) => `extract(year FROM c.tanggal_mulai)=${n}`,
          status: (n) => `c.status=${n}`,
          jenis: (n) => `c.jenis=${n}`,
        },
        args,
      )
      return {
        text: `SELECT p.nrp,p.nip,p.nama,c.jenis,c.tanggal_mulai::text AS tm,c.tanggal_selesai::text AS ts,c.tanggal_kembali::text AS tk,c.jumlah_hari,c.status
        FROM sdl_sumda_cuti c JOIN sdl_sumda_personel p ON p.id=c.personel_id
        WHERE ${w} ORDER BY c.tanggal_mulai DESC, lower(p.nama), c.id ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [r.nrp ?? '', r.nip ?? '', r.nama, r.jenis, r.tm, r.ts, r.tk ?? '', r.jumlah_hari, r.status],
  },
  kesejahteraan: {
    hak: 'subbagsumda.personel.read',
    filter: { tahun: 'tahun', status: STATUS_LAYANAN, jenis: JENIS_LAYANAN },
    header: ['NRP', 'NIP', 'Nama', 'Jenis layanan', 'Nomor referensi', 'Tanggal diajukan', 'Target selesai', 'Status'],
    sql: (f) => {
      const args = []
      const w = where(
        f,
        {
          tahun: (n) => `extract(year FROM ${WIB('k.created_at')})=${n}`,
          status: (n) => `k.status=${n}`,
          jenis: (n) => `k.jenis=${n}`,
        },
        args,
      )
      return {
        text: `SELECT p.nrp,p.nip,p.nama,k.jenis,k.nomor_referensi,${WIB('k.created_at')}::text AS diajukan,k.target_selesai::text AS target,k.status
        FROM sdl_sumda_kesejahteraan k JOIN sdl_sumda_personel p ON p.id=k.personel_id
        WHERE ${w} ORDER BY k.created_at DESC, k.id ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [r.nrp ?? '', r.nip ?? '', r.nama, r.jenis, r.nomor_referensi, r.diajukan, r.target ?? '', r.status],
  },
  kinerja: {
    hak: 'subbagsumda.personel.read',
    filter: { tahun: 'tahun', status: STATUS_KINERJA },
    header: ['NRP', 'NIP', 'Nama', 'Tahun', 'Periode', 'Kategori', 'Penilai', 'Tanggal penilaian', 'Status'],
    // K1/K42: hanya baris yang boleh dibaca isinya (pencatat atau kinerja.read) — fragmen `boleh` kinerja.js.
    sql: (f, { actor, rk }) => {
      const args = [actor, rk]
      const w = where(f, { tahun: (n) => `k.tahun=${n}`, status: (n) => `k.status=${n}` }, args, [
        bolehKinerja('$1', '$2'),
      ])
      return {
        text: `SELECT p.nrp,p.nip,p.nama,k.tahun,k.periode,k.kategori,k.penilai,k.tanggal_penilaian::text AS tp,k.status
        FROM sdl_sumda_kinerja k JOIN sdl_sumda_personel p ON p.id=k.personel_id
        WHERE ${w} ORDER BY k.tahun DESC, k.periode DESC, lower(p.nama), k.id ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [r.nrp ?? '', r.nip ?? '', r.nama, r.tahun, r.periode, r.kategori, r.penilai, r.tp ?? '', r.status],
  },
  aset: {
    hak: 'subbagsumda.inventaris.read',
    filter: { status: STATUS_ASET, kondisi: { opsi: SET_TAHAP2.kondisiAset.key } }, // R5H57: kondisi dari daftar Superadmin
    header: [
      'Kode BMN',
      'Nama',
      'Kategori',
      'Merek/tipe',
      'Tahun perolehan',
      'Jumlah',
      'Satuan',
      'Lokasi',
      'Kondisi',
      'Penanggung jawab',
      'Jadwal pemeliharaan',
      'Tahap pemeliharaan',
      'Status',
    ],
    sql: (f) => {
      const args = []
      // Sama dengan layar (K41 R5H31): tanpa filter status, aset Dihapus tidak ikut.
      const w = where(
        f,
        { status: (n) => `a.status=${n}`, kondisi: (n) => `a.kondisi=${n}` },
        args,
        f.status === undefined ? ["a.status<>'Dihapus'"] : [],
      )
      return {
        text: `SELECT a.kode_bmn,a.nama,a.kategori,a.merek_tipe,a.tahun_perolehan,a.jumlah,a.satuan,a.lokasi,a.kondisi,
          coalesce(pj.nama,a.penanggung_jawab_teks) AS pj,a.jadwal_pemeliharaan::text AS jadwal,${tahapAsetSql()} AS tahap,a.status
        FROM sdl_sumda_aset a LEFT JOIN sdl_sumda_personel pj ON pj.id=a.penanggung_jawab_id
        WHERE ${w} ORDER BY lower(a.nama), a.kode_bmn, a.id ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [
      r.kode_bmn,
      r.nama,
      r.kategori,
      r.merek_tipe,
      r.tahun_perolehan ?? '',
      r.jumlah,
      r.satuan,
      r.lokasi,
      r.kondisi,
      r.pj ?? '',
      r.jadwal ?? '',
      r.tahap ?? '',
      r.status,
    ],
  },
  kendaraan: {
    hak: 'subbagsumda.kendaraan.read',
    filter: { status: STATUS_KENDARAAN, kondisi: KONDISI_KENDARAAN, golongan: GOLONGAN },
    header: [
      'Golongan',
      'Jenis',
      'Merek/tipe',
      'Nopol dinas',
      'Nomor mesin',
      'Nomor rangka',
      'Tahun',
      'CC',
      'Kondisi',
      'Jenis BBM',
      'Kode barang',
      'NUP',
      'Pemegang',
      'Subsatker',
      'Luar satker',
      'Pajak',
      'STNK',
      'Jadwal servis',
      'Status',
    ],
    sql: (f) => {
      const args = []
      const w = where(
        f,
        { status: (n) => `k.status=${n}`, kondisi: (n) => `k.kondisi=${n}`, golongan: (n) => `k.golongan=${n}` },
        args,
        f.status === undefined ? ["k.status<>'Dihapus'"] : [],
      )
      return {
        text: `SELECT k.golongan,k.jenis,k.merek_tipe,k.nopol_dinas,k.nomor_mesin,k.nomor_rangka,k.tahun,k.cc,k.kondisi,k.bbm,k.kode_barang,k.nup,
          coalesce(p.nama,k.pemegang_teks) AS pemegang,k.subsatker,k.luar_satker,k.tanggal_pajak::text AS pajak,k.tanggal_stnk::text AS stnk,
          k.jadwal_servis::text AS servis,k.status
        FROM sdl_sumda_kendaraan k LEFT JOIN sdl_sumda_personel p ON p.id=k.pemegang_personel_id
        WHERE ${w} ORDER BY k.golongan DESC, lower(k.jenis), k.nomor_rangka, k.id ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [
      r.golongan,
      r.jenis,
      r.merek_tipe,
      r.nopol_dinas ?? '',
      r.nomor_mesin,
      r.nomor_rangka,
      r.tahun ?? '',
      r.cc ?? '',
      r.kondisi,
      r.bbm ?? '',
      r.kode_barang ?? '',
      r.nup ?? '',
      r.pemegang ?? '',
      r.subsatker,
      r.luar_satker ? 'Ya' : '',
      r.pajak ?? '',
      r.stnk ?? '',
      r.servis ?? '',
      r.status,
    ],
  },
  arsip: {
    hak: 'subbagsumda.arsip.read',
    filter: { tahun: 'tahun', status: STATUS_ARSIP, jenis: JENIS_ARSIP },
    header: [
      'Nomor',
      'Jenis',
      'Perihal',
      'Tanggal',
      'Asal/tujuan',
      'Kode klasifikasi',
      'Lokasi simpan',
      'Retensi sampai',
      'Tahap retensi',
      'Kerahasiaan',
      'Status',
      'NRP personel',
      'NIP personel',
      'Nama personel',
    ],
    // K29: hanya arsip TERLIHAT (TERBATAS ikut bila pengekspor pencatat atau pemegang arsip.restricted).
    sql: (f, { actor, xa }) => {
      const args = [actor, xa]
      const w = where(
        f,
        {
          tahun: (n) => `extract(year FROM a.tanggal)=${n}`,
          status: (n) => `a.status=${n}`,
          jenis: (n) => `a.jenis=${n}`,
        },
        args,
        [bolehArsip('$1', '$2')],
      )
      return {
        text: `SELECT a.nomor,a.jenis,a.perihal,a.tanggal::text AS tgl,a.asal_tujuan,a.kode_klasifikasi,a.lokasi_simpan,a.retensi_sampai::text AS retensi,
          ${tahapRetensiSql()} AS tahap,a.kerahasiaan,a.status,p.nrp,p.nip,p.nama
        FROM sdl_sumda_arsip a LEFT JOIN sdl_sumda_personel p ON p.id=a.personel_id
        WHERE ${w} ORDER BY a.tanggal DESC, a.created_at DESC, a.id ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [
      r.nomor,
      r.jenis,
      r.perihal,
      r.tgl,
      r.asal_tujuan,
      r.kode_klasifikasi,
      r.lokasi_simpan,
      r.retensi ?? '',
      r.tahap ?? '',
      r.kerahasiaan,
      r.status,
      r.nrp ?? '',
      r.nip ?? '',
      r.nama ?? '',
    ],
  },
  // R5H34 K25/K26: CSV lewat route yang sama; tanpa kolom pribadi (tanggal lahir/agama/status pernikahan).
  ukp: {
    hak: 'subbagsumda.personel.read',
    filter: { tahun: 'tahun', pangkat: PANGKAT_UKP, keterangan: KETERANGAN_UKP },
    header: [
      'NRP',
      'NIP',
      'Nama',
      'Pangkat',
      'Bagian',
      'Dikbang akhir',
      'Dikum',
      'MDP',
      'MDDP',
      'TMT pangkat berikutnya',
      'Keterangan',
      'Status dikum',
      'Akreditasi',
      'Nivelering',
      'Syarat eselon',
      'Kurang data pendidikan',
    ], // +R5H42 R18 di akhir
    ambil: async (c, f) =>
      (await prediksiDaftar(c, { pangkat: f.pangkat })).filter(
        (r) =>
          (f.keterangan === undefined || r.keterangan === f.keterangan) &&
          (f.tahun === undefined || r.tahunBerikutnya === f.tahun),
      ),
    baris: (r) => [
      r.nrp ?? '',
      r.nip ?? '',
      r.nama,
      r.pangkatLabel,
      r.bagian,
      r.dikbangAkhir,
      r.dikum,
      r.mdp ?? '',
      r.mddp ?? '',
      r.tmtBerikutnya ?? '',
      { ok: 'Bisa', tidak_bisa: 'Tidak bisa', data_kurang: 'Data kurang' }[r.keterangan],
      r.dikumStatus,
      r.dikumAkreditasi,
      r.nivelering,
      r.syaratEselon ? SYARAT_ESELON[r.syaratEselon] : '',
      r.kurangPendidikan.map((k) => KURANG_PENDIDIKAN[k]).join(', '),
    ],
  },
  // R5H42 K9: UKP bintara (K4). `tahun` cocok dengan tahun reguler ATAU tahun dengan percepatan, sama dengan layar.
  'ukp-bintara': {
    hak: 'subbagsumda.personel.read',
    filter: { tahun: 'tahun', pangkat: PANGKAT_BINTARA_UKP, keterangan: KETERANGAN_BINTARA },
    header: [
      'NRP',
      'NIP',
      'Nama',
      'Pangkat',
      'Bagian',
      'Dikum',
      'Akreditasi',
      'Dikjur',
      'Pangkat tujuan',
      'MDDP',
      'TMT reguler',
      'Percepatan (bulan)',
      'TMT dengan percepatan',
      'Keterangan',
    ],
    ambil: async (c, f) =>
      (await prediksiBintaraDaftar(c, { pangkat: f.pangkat })).filter(
        (r) =>
          (f.keterangan === undefined || r.keterangan === f.keterangan) &&
          (f.tahun === undefined || r.tahunReguler === f.tahun || r.tahunPercepatan === f.tahun),
      ),
    baris: (r) => [
      r.nrp,
      r.nip,
      r.nama,
      r.pangkatLabel,
      r.bagian,
      r.dikum,
      r.dikumAkreditasi,
      r.dikjur,
      r.pangkatTujuan ?? '',
      r.mddp ?? '',
      r.tmtReguler ?? '',
      r.percepatan.bulan,
      r.tmtPercepatan ?? '',
      { ok: 'Bisa', data_kurang: 'Data kurang' }[r.keterangan],
    ],
  },
  // R5H42 K9/R17: daftar periksa berkas per calon. Tanpa catatan (K41); `periode` kosong = periode berikutnya.
  'ukp-berkas': {
    hak: 'subbagsumda.personel.read',
    filter: { periode: 'periode', golongan: ['perwira', 'bintara'], kelengkapan: ['lengkap', 'belum'] },
    header: [
      'NRP',
      'NIP',
      'Nama',
      'Pangkat',
      'Bagian',
      'Golongan',
      'Periode',
      'Sumber',
      'TMT prediksi',
      'Ada',
      'Belum',
      'Tidak perlu',
      'Belum diisi',
      'Kelengkapan',
    ],
    ambil: async (c, f) => {
      const out = await calonBerkas(c, f.periode ?? (await periodeIni(c)), { golongan: f.golongan })
      return out.items
        .filter((i) => f.kelengkapan === undefined || i.ringkas.lengkap === (f.kelengkapan === 'lengkap'))
        .map((i) => ({ ...i, periode: out.periode }))
    },
    baris: (r) => [
      r.personel.nrp ?? '',
      r.personel.nip ?? '',
      r.personel.nama,
      r.personel.pangkatLabel,
      r.personel.bagian,
      r.golongan === 'perwira' ? 'Perwira' : 'Bintara',
      r.periode,
      r.sumber === 'manual' ? 'Dibuka manual' : 'Prediksi',
      r.tmtPrediksi ?? '',
      r.ringkas.ada,
      r.ringkas.belum,
      r.ringkas.tidakPerlu,
      r.ringkas.kosong,
      r.ringkas.lengkap ? 'Lengkap' : 'Belum lengkap',
    ],
  },
  'ukp-rekap': {
    hak: 'subbagsumda.personel.read',
    filter: { dari: 'tahun' },
    header: (f, ctx) => {
      const d = dariSah(f.dari, ctx.tahunIni)
      return [
        'Transisi',
        'RILL',
        'DSP',
        '+/-',
        ...[0, 1, 2, 3].flatMap((i) => [`UKP ${d + i}`, `PENSIUN ${d + i}`, `+/- ${d + i}`]),
      ]
    },
    ambil: async (c, f, ctx) => (await rekapUkpData(c, dariSah(f.dari, ctx.tahunIni))).baris,
    baris: (r) => [
      `${r.asal} > ${r.tujuanLabel}`,
      r.rill,
      r.dsp ?? '',
      r.selisih ?? '',
      ...r.perTahun.flatMap((t) => [t.ukp, t.pensiun, t.selisih ?? '']),
    ],
  },
  animo: {
    hak: 'subbagsumda.personel.read',
    filter: { pangkat: PANGKAT_BINTARA, kecocokan: KECOCOKAN },
    header: [
      'NRP',
      'Nama',
      'Pangkat',
      'Jabatan',
      'TMT pangkat',
      'Dikum akhir',
      'Riwayat dikum',
      'Tahun animo',
      'Kecocokan master',
    ],
    ambil: (c, f, ctx) => daftarAnimo(c, f, ctx.tahunIni + 1),
    baris: (r) => [
      r.nrp,
      r.nama,
      r.pangkatLabel,
      r.jabatan,
      r.tmtPangkat,
      r.dikumAkhir,
      r.riwayatDikum.join(', '),
      r.tahunAnimo ?? { tanpa_aturan: 'Tanpa aturan', data_kurang: 'Data kurang', ok: 'Setelah rentang' }[r.keterangan],
      { cocok: 'Cocok', belum_di_master: 'Belum di master', pangkat_berbeda: 'Pangkat berbeda' }[r.kecocokan],
    ],
  },
  'animo-rekap': {
    hak: 'subbagsumda.personel.read',
    filter: { dari: 'tahun' },
    header: (f, ctx) => {
      const d = dariSah(f.dari, ctx.tahunIni)
      return ['Pangkat', ...Array.from({ length: 8 }, (_, i) => String(d + i)), 'Total']
    },
    ambil: async (c, f, ctx) => {
      const r = await rekapAnimoData(c, dariSah(f.dari, ctx.tahunIni))
      return [...r.baris.map((b) => ({ label: b.pangkatLabel, ...b })), { label: 'TOTAL', ...r.total }]
    },
    baris: (r) => [r.label, ...r.perTahun, r.total],
  },
  // R5H39: register KGB selesai. Keterangan ikut diekspor (R7, pengecualian K41 disetujui pemilik); gaji terbuka bagi kgb.read (K5).
  kgb: {
    hak: 'subbagsumda.kgb.read',
    filter: { tahun: 'tahun' },
    header: [
      'NRP',
      'NIP',
      'Nama',
      'Pangkat/Golongan',
      'Bagian',
      'TMT',
      'MKG',
      'Gaji lama',
      'Gaji baru',
      'KGB berikutnya',
      'Nomor SK gaji',
      'Tanggal SK gaji',
      'Keterangan',
      'Sumber',
    ],
    sql: (f) => {
      const args = []
      const w = where(f, { tahun: (n) => `extract(year FROM coalesce(k.sk_gaji_tanggal, k.tmt))=${n}` }, args, [
        'k.deleted_at IS NULL',
      ])
      return {
        text: `SELECT k.nrp,k.nip,k.nama,k.pangkat_golongan,k.bagian,k.tmt::text AS tmt,k.mkg_tahun,k.gaji_lama,k.gaji_baru,
          k.berikutnya::text AS berikutnya,k.sudah_maksimal,k.sk_gaji_nomor,k.sk_gaji_tanggal::text AS skt,k.keterangan,k.sumber
        FROM sdl_sumda_kgb k WHERE ${w} ORDER BY coalesce(k.sk_gaji_tanggal, k.tmt) DESC, lower(k.nama), k.id ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [
      r.nrp ?? '',
      r.nip ?? '',
      r.nama,
      r.pangkat_golongan,
      r.bagian,
      r.tmt,
      r.mkg_tahun,
      Number(r.gaji_lama),
      Number(r.gaji_baru),
      r.sudah_maksimal ? 'SUDAH MAKSIMAL' : (r.berikutnya ?? ''),
      r.sk_gaji_nomor,
      r.skt ?? '',
      r.keterangan,
      r.sumber === 'impor' ? 'Impor' : 'Manual',
    ],
  },
  // R5H39 K7: jadwal dari Master, rumus yang sama dengan tab Jadwal (jadwalWith).
  'kgb-jadwal': {
    hak: 'subbagsumda.kgb.read',
    filter: { status: STATUS_JADWAL, tanda: ['menjelang_pensiun'] },
    header: [
      'NRP',
      'NIP',
      'Nama',
      'Pangkat',
      'Bagian',
      'TMT KGB berikutnya',
      'MKG',
      'Sisa hari',
      'Status',
      'Menjelang pensiun',
    ],
    sql: (f) => {
      const args = []
      const w = filterJadwal(f, args)
      return {
        text: `${jadwalWith()} SELECT j.nrp,j.nip,j.nama,j.pangkat_label,j.unit_kerja,j.tmt_kgb::text AS tmt,j.kgb,j.sisa_hari,j.status,
          j.menjelang_pensiun FROM j WHERE ${w} ${URUT_JADWAL} ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [
      r.nrp ?? '',
      r.nip ?? '',
      r.nama,
      r.pangkat_label ?? '',
      r.unit_kerja,
      r.tmt ?? '',
      r.kgb,
      r.sisa_hari ?? '',
      {
        terlewat: 'Terlewat',
        jatuh_tempo: 'Jatuh tempo',
        akan_datang: 'Akan datang',
        tercatat: 'Sudah tercatat',
        belum_ada_tmt: 'Belum ada TMT',
      }[r.status],
      r.menjelang_pensiun ? 'Ya' : '',
    ],
  },
  // R5H40 K14: register Satyalancana. Keterangan ikut diekspor (R6, pengecualian K41 mengikuti preseden R5H39 R7).
  satyalancana: {
    hak: 'subbagsumda.sl.read',
    filter: { tahun: 'tahun', jenis: ['8', '16', '24', '32'] },
    header: ['NRP', 'NIP', 'Nama', 'Pangkat', 'Bagian', 'Jenis', 'Nomor Kep', 'Tanggal Kep', 'Keterangan'],
    sql: (f) => {
      const args = []
      const w = where(
        f,
        { tahun: (n) => `extract(year FROM r.kep_tanggal)=${n}`, jenis: (n) => `r.jenis=${n}::int` },
        args,
        ['r.deleted_at IS NULL'],
      )
      return {
        text: `SELECT r.nrp,r.nip,r.nama,coalesce(rm.short_name,r.pangkat) AS pangkat_label,r.bagian,r.jenis,r.kep_nomor,
          r.kep_tanggal::text AS kt,r.keterangan
        FROM sdl_sumda_satyalancana r LEFT JOIN sdl_polri_rank_master rm ON rm.code=r.pangkat
        WHERE ${w} ORDER BY r.kep_tanggal DESC, lower(r.nama), r.jenis, r.id ${LIMIT}`,
        args,
      }
    },
    baris: (r) => [
      r.nrp ?? '',
      r.nip ?? '',
      r.nama,
      r.pangkat_label ?? '',
      r.bagian,
      `SL ${r.jenis}`,
      r.kep_nomor,
      r.kt,
      r.keterangan,
    ],
  },
  // R5H40 K14: calon per 1 Juli tahun T, rumus yang sama dengan tab Calon (calonWith). Tanpa tahun → tahun berjalan (WIB).
  'satyalancana-calon': {
    hak: 'subbagsumda.sl.read',
    filter: { tahun: 'tahun', jenis: ['8', '16', '24', '32'], kategori: KATEGORI_CALON },
    header: [
      'NRP',
      'NIP',
      'Nama',
      'Pangkat',
      'Bagian',
      'Jenis',
      'Dasar hitung',
      'Tanggal dasar',
      'Memenuhi syarat',
      'Masa dinas per 1 Juli (tahun)',
      'Kategori',
      'Jenis lebih tinggi sudah ada',
      'Pensiun sebelum 1 Juli',
    ],
    sql: (f) => {
      const args = []
      let t = TAHUN_INI_SQL
      if (f.tahun !== undefined) {
        args.push(f.tahun)
        t = '$1::int'
      }
      const w = filterCalon({ jenis: f.jenis, kategori: f.kategori }, args)
      return { text: `${calonWith(t)} SELECT ${KOLOM_CALON} FROM c WHERE ${w} ${URUT_CALON} ${LIMIT}`, args }
    },
    baris: (r) => [
      r.nrp ?? '',
      r.nip ?? '',
      r.nama,
      r.pangkat_label ?? '',
      r.unit_kerja,
      `SL ${r.jenis}`,
      r.dasar === 'tmt_mds' ? 'TMT MDS' : 'TMT pangkat pertama',
      r.tanggal_dasar,
      r.tanggal_memenuhi,
      r.masa_dinas_tahun,
      r.kategori === 'baru' ? 'Baru' : 'Tertunggak',
      r.lebih_tinggi_ada ? 'Ya' : '',
      r.pensiun_sebelum_patokan ? 'Ya' : '',
    ],
  },
})
