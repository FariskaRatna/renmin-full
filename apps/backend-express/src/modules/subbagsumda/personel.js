import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { PEMELIHARAAN_14_SQL } from './aset.js'
import { arsipPersonel, arsipRetensi30Sql } from './arsip.js'
import { CUTI_HARI_INI_SQL, cutiTahunIni } from './cuti.js'
import { riwayatDiklatPersonel } from './diklat.js'
import { LAYANAN_MENUNGGU_SQL, kesejahteraanPersonel } from './kesejahteraan.js'
import { PEMBINAAN_LEWAT_TENGGAT_SQL, kinerjaPersonel } from './kinerja.js'
import { KOMPETENSI_60_SQL, kompetensiPersonel } from './kompetensi.js'
import { pasangImporPersonel } from './personel-impor.js'
import { SET_PILIHAN, namaRapat, pasangOpsiPersonel } from './personel-opsi.js'
import { rekapAnimoData } from './animo.js'
import { bacaTerkunci, prediksiDaftar } from './ukp.js'
import { calonBerkas, periodeIni } from './ukp-berkas.js'
import { AKREDITASI, STATUS_DIKUM } from './ukp-aturan.js'
import { normalKgb } from './kgb-aturan.js'
import { RINGKAS_JADWAL_SQL } from './kgb.js'
import { jumlahCalonSl } from './satyalancana.js'
import { GOLONGAN_PNS, HARI_INI, HttpError, USIA_PENSIUN, UUID_RE, hariDari, body, cekPangkat, idParam, makeHandle, pensiunDariLahir, permit, pilihan, tanggal, teks, NRP_BARU_RE, NIP_RE, cariNomorSql } from './umum.js'

/**
 * R5H27: Subbagsumda — Master Personel, Monitoring Pensiun, Dashboard.
 * Migrasi 068. EXPRESS SAJA; Go tidak mengenal tabel ini.
 * Dokumen: docs/R5H27-SUMDA-PERSONEL-PENSIUN.md (K1–K21).
 *
 *   GET    /api/v1/subbagsumda/personel/capabilities
 *   GET    /api/v1/subbagsumda/personel?q=&status=&unitKerja=&page=&size=
 *   POST   /api/v1/subbagsumda/personel                {nrp|nip,nama,jenis,pangkat,…} (R5H37: tepat satu nomor)
 *   GET    /api/v1/subbagsumda/personel/:id
 *   PATCH  /api/v1/subbagsumda/personel/:id            badan penuh + version (K18)
 *   DELETE /api/v1/subbagsumda/personel/:id?version=   arsip (soft delete)
 *   GET    /api/v1/subbagsumda/pensiun/alert?tahap=
 *   POST   /api/v1/subbagsumda/pensiun/alert/tinjau    {items:[{personelId,tahap,tanggalPensiun}]}
 *   GET    /api/v1/subbagsumda/dashboard
 *
 * OTORISASI: bukan Engine A dan bukan Engine B. Pola R5H11 (subbagren/progar.js:71):
 * grant aktif di unit 'subbagsumda' + permission role, diputuskan seluruhnya di SQL.
 * Scope dan classification_limit sengaja TIDAK dipakai (K2: semua pemegang grant
 * Sumda melihat seluruh master; master personel bukan berkas yang didisposisikan).
 *
 *   read    subbagsumda.personel.read      op, staf, kasubbag, kabagrenmin
 *   create  subbagsumda.personel.create    op, staf, kasubbag
 *   update  subbagsumda.personel.update    op, staf, kasubbag
 *   archive subbagsumda.personel.archive   kasubbag
 *   review  subbagsumda.pensiun.review     op, staf, kasubbag
 *
 * TANGGAL: pool Express memaksa sesi UTC (db.js:45), jadi CURRENT_DATE adalah
 * tanggal UTC dan meleset sehari pukul 00:00–06:59 WIB. "Hari ini" SELALU
 * HARI_INI di bawah. Kolom DATE dibaca sebagai ::text supaya `pg` tidak
 * mengubahnya menjadi Date lokal.
 */

// R5H37 K4: nomor BARU wajib NRP_BARU_RE/NIP_RE (umum.js). Nomor lama yang sudah tersimpan (mis. salinan registry,
// NIP lama hasil migrasi 078) boleh dipertahankan selama tidak diubah.

// R5H33 K2 (migrasi 075): Aktif / Tidak aktif murni. MPP -> Aktif, Pensiun/Nonaktif -> Tidak aktif (satu arah).
export const STATUS = Object.freeze(['Aktif', 'Tidak aktif'])
export const STATUS_DIPANTAU = Object.freeze(['Aktif']) // K7 R5H27
// R5H33 K12/K35 (sementara): nilai enumerasi kolom kepegawaian; '' = belum diisi.
export const TANDA = Object.freeze(['', 'Polki', 'Polwan', 'PNS Wanita'])
// R5H56: hanya isi awal daftar `sumda-agama` (migrasi 105) — validasi kini memakai daftar Superadmin, bukan konstanta ini.
export const AGAMA = Object.freeze(['', 'Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'])
export const SL = Object.freeze(['', 'Ada', 'Sudah'])
export const STATUS_PERNIKAHAN = Object.freeze(['', 'Menikah', 'Belum menikah'])
export { USIA_PENSIUN } // K32 (pemilik 2026-12-03): tanggal pensiun = tanggal lahir + 60 tahun, otomatis tetapi bisa dikoreksi
export const JENIS = Object.freeze(['Polri', 'PNS'])
export const TAHAP = Object.freeze(['H-60', 'H-30', 'H-14', 'H-7', 'JATUH_TEMPO'])
export { GOLONGAN_PNS }
const UKURAN_HALAMAN = new Set([5, 10, 50, 100])
const MAKS_TINJAU = 200

// HARI_INI/hariDari kini tinggal di umum.js (R5H29); di-re-export supaya verify R5H27 tetap utuh.
export { HARI_INI, hariDari }

/**
 * SATU-SATUNYA rumus tahap (K6/K7): dipakai daftar, alert, dashboard, dan tinjau.
 * H-60 (31–60 hari) · H-30 (15–30) · H-14 (8–14) · H-7 (1–7) · JATUH_TEMPO (≤ 0).
 * Hanya status Aktif bertanggal pensiun (R5H33 K2); selainnya NULL.
 */
export function tahapSql(alias = 'p', hari = HARI_INI) {
  const sisa = `(${alias}.tanggal_pensiun - ${hari})`
  return `CASE WHEN ${alias}.status='Aktif' AND ${alias}.tanggal_pensiun IS NOT NULL THEN
    CASE WHEN ${sisa} <= 0 THEN 'JATUH_TEMPO' WHEN ${sisa} <= 7 THEN 'H-7' WHEN ${sisa} <= 14 THEN 'H-14'
         WHEN ${sisa} <= 30 THEN 'H-30' WHEN ${sisa} <= 60 THEN 'H-60' END END`
}
export const sisaSql = (alias = 'p', hari = HARI_INI) => `(${alias}.tanggal_pensiun - ${hari})`

/**
 * K19 R5H27 / K37 R5H32: proyeksi pensiun per bulan mulai bulan berjalan (WIB). Dashboard memakai 6 bulan,
 * Laporan & Analitik 12 bulan. Sejak R5H33 hanya personel berstatus Aktif.
 */
export const proyeksiPensiunSql = (bulan, hari = HARI_INI) => `
      SELECT to_char(b.m,'YYYY-MM') AS bulan, count(p.id)::int AS jumlah
        FROM generate_series(date_trunc('month', ${hari}), date_trunc('month', ${hari}) + interval '${bulan - 1} months', interval '1 month') AS b(m)
        LEFT JOIN sdl_sumda_personel p ON p.deleted_at IS NULL AND p.status='Aktif'
             AND p.tanggal_pensiun >= b.m::date AND p.tanggal_pensiun < (b.m + interval '1 month')::date
       GROUP BY b.m ORDER BY b.m`

const P = {
  read: 'subbagsumda.personel.read',
  create: 'subbagsumda.personel.create',
  update: 'subbagsumda.personel.update',
  archive: 'subbagsumda.personel.archive',
  review: 'subbagsumda.pensiun.review',
}

const handle = makeHandle({ sdl_sumda_personel_nrp_aktif_idx: 'duplicate_nrp', sdl_sumda_personel_nip_aktif_idx: 'duplicate_nip' })

// R5H33: isian notulen (K12). `unitKerja`/`tmtDinas`/`catatan` tidak lagi diterima (400 invalid_body, K15/K25).
// Kolom DB tetap (K24): bagian -> unit_kerja, tmtPangkatPertama -> tmt_dinas.
const FIELD_TANGGAL = ['tanggalLahir', 'tmtPangkatTerakhir', 'tmtMds', 'tmtPangkatPerwira', 'tmtKgb']
const FIELD_INPUT = ['nrp', 'nip', 'nama', 'jenis', 'pangkat', 'jabatan', 'nivelering', 'bagian', 'tmtPangkatPertama', 'tanggalPensiun', 'status',
  'pangkatPertama', 'tanda', 'agama', 'dikpolPertama', 'dikbangAkhir', 'dikum', 'kgb', 'tandaKehormatan',
  'sl8', 'sl16', 'sl24', 'sl25', 'sl32', 'statusPernikahan', ...FIELD_TANGGAL,
  // R5H42 K2/K4 (aditif). R12: pada PATCH kunci yang ABSEN berarti nilai lama dipertahankan.
  'dikumStatus', 'dikumAkreditasi', 'dikjur', 'percepatanDikjurDipakai', 'percepatanIjazahDipakai',
  // R5H52 K3 (aditif): status penugasan ("NKRI 7") dan jabatan lama, teks bebas. Kunci yang absen = nilai lama.
  'statusPenugasan', 'jabatanLama']
/** Nama kolom DB untuk tiap isian (urutan = urutan parameter INSERT/UPDATE). */
export const KOLOM_ISIAN = Object.freeze({
  nrp: 'nrp', nip: 'nip', nama: 'nama', jenis: 'jenis', pangkat: 'pangkat', jabatan: 'jabatan', nivelering: 'nivelering', bagian: 'unit_kerja',
  tmtPangkatPertama: 'tmt_dinas', tanggalPensiun: 'tanggal_pensiun', status: 'status', pangkatPertama: 'pangkat_pertama',
  tanda: 'tanda', agama: 'agama', dikpolPertama: 'dikpol_pertama', dikbangAkhir: 'dikbang_akhir', dikum: 'dikum', kgb: 'kgb',
  tandaKehormatan: 'tanda_kehormatan', sl8: 'sl_8', sl16: 'sl_16', sl24: 'sl_24', sl25: 'sl_25', sl32: 'sl_32',
  statusPernikahan: 'status_pernikahan', tanggalLahir: 'tanggal_lahir', tmtPangkatTerakhir: 'tmt_pangkat_terakhir', tmtMds: 'tmt_mds',
  tmtPangkatPerwira: 'tmt_pangkat_perwira', tmtKgb: 'tmt_kgb',
  dikumStatus: 'dikum_status', dikumAkreditasi: 'dikum_akreditasi', dikjur: 'dikjur', // R5H42 K2/K4 (085)
})
/**
 * R5H42 R13: penanda percepatan bintara (BOOLEAN) sengaja DI LUAR KOLOM_ISIAN — impor menulis KOLOM_ISIAN lewat
 * unnest(text[]) dan tidak pernah menyentuh penanda (K10). Hanya formulir (POST/PATCH).
 */
const KOLOM_PENANDA = Object.freeze({ percepatanDikjurDipakai: 'percepatan_dikjur_dipakai', percepatanIjazahDipakai: 'percepatan_ijazah_dipakai' })
/**
 * R5H52 T18: dua kolom Absen sengaja DI LUAR KOLOM_ISIAN — impor Master R5H33 menulis KOLOM_ISIAN dan judul STATUS di sana
 * berarti status pernikahan (T11), jadi impor R5H33 tidak pernah menyentuh kolom ini. Diisi formulir dan impor Absen.
 */
const KOLOM_ABSEN = Object.freeze({ statusPenugasan: 'status_penugasan', jabatanLama: 'jabatan_lama' })
const KOLOM_TULIS = Object.freeze({ ...KOLOM_ISIAN, ...KOLOM_PENANDA, ...KOLOM_ABSEN })
/** R12: kunci R5H42 yang absen -> nilai lama (PATCH) atau bawaan kolom (POST). */
const FIELD_R5H42 = Object.freeze({ dikumStatus: '', dikumAkreditasi: '', dikjur: '', percepatanDikjurDipakai: false, percepatanIjazahDipakai: false })
/** R5H52 (pola R12 R5H42): kunci Absen yang absen -> nilai lama (PATCH) atau '' (POST). */
const FIELD_R5H52 = Object.freeze({ statusPenugasan: '', jabatanLama: '' })
export const BATAS_ABSEN = Object.freeze({ statusPenugasan: 30, jabatanLama: 200 })
const KOLOM_TANGGAL_DB = new Set(['tmt_dinas', 'tanggal_pensiun', 'tanggal_lahir', 'tmt_pangkat_terakhir', 'tmt_mds', 'tmt_pangkat_perwira', 'tmt_kgb'])

/**
 * K28: Jabatan/Bagian wajib nama dari master (`sumda-jabatan`/`sumda-bagian`), kecuali kosong atau SAMA dengan nilai
 * lama (data salinan/lama boleh dipertahankan). Mengembalikan nama kanonik dari master.
 */
export async function namaMaster(c, set, nilai, lama = null) {
  if (nilai === '' || nilai === lama) return nilai
  const rapat = nilai.split(/\s+/).filter(Boolean).join(' ')
  // R5H57 K17: FOR SHARE — hapus pilihan di Master Data mengunci FOR UPDATE dulu, jadi tidak ada nilai yatim (review R5H56).
  const r = (await c.query('SELECT name FROM sdl_opsi_dropdown WHERE set_key=$1 AND lower(name)=lower($2) FOR SHARE', [set, rapat])).rows[0]
  if (!r) throw new HttpError(400, 'pilihan_tidak_dikenal')
  return r.name
}

/**
 * Validasi badan penuh (POST dan PATCH, K18). `lama` = baris yang sudah tersimpan (PATCH):
 * NRP/NIP lama di luar format baru (R5H37 K4) boleh dipertahankan, begitu pula pangkat lama yang sudah tidak aktif
 * atau tidak dikenal — tetapi pangkat hanya selama `jenis` tidak diganti.
 */
async function validasi(c, b, lama = null, id = null) {
  const v = {
    nrp: teks(b.nrp, 0, 64),
    nip: teks(b.nip, 0, 64),
    nama: teks(b.nama, 3, 200),
    jenis: pilihan(b.jenis, JENIS),
    pangkat: teks(b.pangkat, 0, 200),
    jabatan: teks(b.jabatan, 0, 200),
    nivelering: teks(b.nivelering, 0, 100),
    bagian: teks(b.bagian, 0, 200),
    tmtPangkatPertama: tanggal(b.tmtPangkatPertama, 1940, 2100),
    tanggalPensiun: tanggal(b.tanggalPensiun, 2000, 2100),
    status: pilihan(b.status, STATUS),
    pangkatPertama: teks(b.pangkatPertama, 0, 40),
    tanda: pilihan(b.tanda ?? '', TANDA),
    agama: teks(b.agama, 0, 40), // R5H56: nama dari daftar `sumda-agama` (di bawah), bukan enumerasi tetap
    dikpolPertama: teks(b.dikpolPertama, 0, 100),
    dikbangAkhir: teks(b.dikbangAkhir, 0, 100),
    dikum: teks(b.dikum, 0, 60),
    kgb: teks(b.kgb, 0, 20),
    tandaKehormatan: teks(b.tandaKehormatan, 0, 300),
    sl8: pilihan(b.sl8 ?? '', SL), sl16: pilihan(b.sl16 ?? '', SL), sl24: pilihan(b.sl24 ?? '', SL),
    sl25: pilihan(b.sl25 ?? '', SL), sl32: pilihan(b.sl32 ?? '', SL),
    statusPernikahan: pilihan(b.statusPernikahan ?? '', STATUS_PERNIKAHAN),
  }
  // R5H42 K2/K4. R12: kunci yang absen -> nilai lama, supaya formulir lama yang masih ter-cache tidak menghapus isian baru.
  const r42 = (k) => (Object.hasOwn(b, k) ? b[k] : (lama?.[k] ?? FIELD_R5H42[k]))
  v.dikumStatus = pilihan(r42('dikumStatus') ?? '', ['', ...STATUS_DIKUM])
  v.dikumAkreditasi = pilihan(r42('dikumAkreditasi') ?? '', ['', ...AKREDITASI])
  v.dikjur = teks(r42('dikjur'), 0, 100)
  for (const k of Object.keys(KOLOM_PENANDA)) {
    v[k] = r42(k)
    if (typeof v[k] !== 'boolean') throw new HttpError(400, 'invalid_input')
  }
  // R5H52 K3: teks bebas dirapatkan (spasi tunggal), batas sama dengan kolom 102.
  for (const k of Object.keys(FIELD_R5H52)) {
    v[k] = namaRapat(teks(Object.hasOwn(b, k) ? b[k] : (lama?.[k] ?? FIELD_R5H52[k]), 0, BATAS_ABSEN[k]))
  }
  for (const f of FIELD_TANGGAL) v[f] = tanggal(b[f], 1940, 2100)
  // R5H39 K6: kgb = MKG 0–40 atau SUDAH MAKSIMAL (kanonik). Nilai lama tidak standar boleh dipertahankan bila tidak diubah.
  const kgbKanon = normalKgb(v.kgb)
  if (kgbKanon !== null) v.kgb = kgbKanon
  else if (v.kgb !== (lama?.kgb ?? null)) throw new HttpError(400, 'invalid_input')
  v.jabatan = await namaMaster(c, 'sumda-jabatan', v.jabatan, lama?.jabatan ?? null)
  v.bagian = await namaMaster(c, 'sumda-bagian', v.bagian, lama?.bagian ?? null)
  // R5H56 K1/R2: Agama dan Dik* wajib nama dari daftar Superadmin, kosong, atau sama persis dengan nilai lama.
  for (const x of [SET_PILIHAN.agama, SET_PILIHAN.dikpol, SET_PILIHAN.dikbang, SET_PILIHAN.dikum]) {
    v[x.isian] = await namaMaster(c, x.key, v[x.isian], lama?.[x.isian] ?? null)
  }
  // K32 (pemilik 2026-12-03): tanggal pensiun kosong + tanggal lahir ada -> lahir + 60 tahun. Nilai yang dikirim
  // (koreksi manual, mis. sesuai SK) selalu dihormati.
  if (!v.tanggalPensiun && v.tanggalLahir) v.tanggalPensiun = pensiunDariLahir(v.tanggalLahir)
  // K1: tanggal pensiun wajib bagi personel yang masih dipantau.
  if (STATUS_DIPANTAU.includes(v.status) && !v.tanggalPensiun) throw new HttpError(400, 'invalid_input')
  // R5H37 K1/K4/K10: tepat satu nomor; nomor baru wajib format standar, nomor lama yang tidak diubah boleh tetap.
  if ((v.nrp === '') === (v.nip === '')) throw new HttpError(400, 'invalid_input')
  if (v.nrp !== '' && !NRP_BARU_RE.test(v.nrp) && v.nrp !== lama?.nrp) throw new HttpError(400, 'invalid_input')
  if (v.nip !== '' && !NIP_RE.test(v.nip) && v.nip !== lama?.nip) throw new HttpError(400, 'invalid_input')
  v.nrp = v.nrp || null // CHECK 078: kolom yang tidak dipakai = NULL
  v.nip = v.nip || null
  // R5H37 (pemilik 2026-12-06, review D1): nomor yang sama tersimpan di KOLOM LAIN milik personel aktif lain -> 409,
  // selaras dengan galat impor `nomor_beda_kolom` (R7). Tanpa indeks DB (R5 tetap): dua permintaan serentak masih bisa lolos.
  const bentrok = await c.query(
    `SELECT 1 FROM sdl_sumda_personel WHERE deleted_at IS NULL AND id IS DISTINCT FROM $1::uuid
        AND (lower(btrim(nip)) = lower(btrim($2::text)) OR lower(btrim(nrp)) = lower(btrim($3::text))) LIMIT 1`,
    [id, v.nrp, v.nip])
  if (bentrok.rowCount) throw new HttpError(409, 'nomor_beda_kolom')
  const pangkatTetap = lama !== null && v.pangkat === lama.pangkat && v.jenis === lama.jenis
  if (v.pangkat !== '' && !pangkatTetap) await cekPangkat(c, v.jenis, v.pangkat)
  const pangkatPertamaTetap = lama !== null && v.pangkatPertama === lama.pangkatPertama && v.jenis === lama.jenis
  if (v.pangkatPertama !== '' && !pangkatPertamaTetap) {
    // R5H56 K2/R3: PNS boleh golongan ATAU nama dari daftar tambahan Superadmin (mis. CAPEG); Polri tetap rank master.
    if (v.jenis === 'PNS' && !GOLONGAN_PNS.includes(v.pangkatPertama)) {
      const r = (await c.query("SELECT name FROM sdl_opsi_dropdown WHERE set_key=$1 AND lower(name)=lower($2)",
        [SET_PILIHAN.pangkatPertamaTambahan.key, namaRapat(v.pangkatPertama)])).rows[0]
      if (!r) throw new HttpError(400, 'invalid_rank')
      v.pangkatPertama = r.name
    } else await cekPangkat(c, v.jenis, v.pangkatPertama)
  }
  return v
}

const KOLOM = `p.id::text,p.nrp,p.nip,p.nama,p.jenis,p.pangkat,coalesce(rm.short_name,p.pangkat) AS pangkat_label,
  p.jabatan,p.nivelering,p.unit_kerja,p.tmt_dinas::text AS tmt_dinas,p.tanggal_pensiun::text AS tanggal_pensiun,
  p.status,p.version,p.source_registry_id IS NOT NULL AS salinan,p.created_at,p.updated_at,
  ${sisaSql()} AS sisa_hari,${tahapSql()} AS tahap`
/**
 * K12/K40: kolom kepegawaian lengkap HANYA untuk detail (GET /:id dan respons tulis). Tanggal lahir, agama, dan status
 * pernikahan tidak pernah dipilih di daftar, pencarian, alert, atau ekspor.
 */
const KOLOM_DETAIL = `${KOLOM},p.tanggal_lahir::text AS tanggal_lahir,p.tanda,p.agama,p.pangkat_pertama,
  coalesce(rp.short_name,p.pangkat_pertama) AS pangkat_pertama_label,p.tmt_pangkat_terakhir::text AS tmt_pangkat_terakhir,
  p.tmt_mds::text AS tmt_mds,p.tmt_pangkat_perwira::text AS tmt_pangkat_perwira,p.dikpol_pertama,p.dikbang_akhir,p.dikum,
  p.tmt_kgb::text AS tmt_kgb,p.kgb,p.tanda_kehormatan,p.sl_8,p.sl_16,p.sl_24,p.sl_25,p.sl_32,p.status_pernikahan,
  p.dikum_status,p.dikum_akreditasi,p.dikjur,p.percepatan_dikjur_dipakai,p.percepatan_ijazah_dipakai,
  p.status_penugasan,p.jabatan_lama,
  extract(year FROM p.tmt_dinas)::int AS tahun_dikpol,
  CASE WHEN p.tmt_dinas IS NOT NULL THEN extract(year FROM age(${HARI_INI}, p.tmt_dinas))::int END AS lama_dinas,
  (p.tanggal_lahir + interval '${USIA_PENSIUN} years')::date::text AS saran_pensiun`
/** R5H52 T17: dua kolom Absen hanya di daftar (GET /) dan detail — BUKAN di alert pensiun dan dashboard (yang memakai KOLOM). */
const KOLOM_DAFTAR = `${KOLOM},p.status_penugasan,p.jabatan_lama`
const DARI = `FROM sdl_sumda_personel p
  LEFT JOIN sdl_polri_rank_master rm ON p.jenis IS DISTINCT FROM 'PNS' AND rm.code=p.pangkat`
const DARI_DETAIL = `${DARI}
  LEFT JOIN sdl_polri_rank_master rp ON p.jenis IS DISTINCT FROM 'PNS' AND rp.code=p.pangkat_pertama`
const BELUM_LENGKAP = `(p.status='Aktif' AND (p.tanggal_pensiun IS NULL OR p.jenis IS NULL))`

export function mapPersonel(r) {
  const out = {
    id: r.id, nrp: r.nrp ?? '', nip: r.nip ?? '', nama: r.nama, jenis: r.jenis ?? '', pangkat: r.pangkat, pangkatLabel: r.pangkat_label,
    jabatan: r.jabatan, nivelering: r.nivelering ?? '', bagian: r.unit_kerja, tmtPangkatPertama: r.tmt_dinas ?? '',
    tanggalPensiun: r.tanggal_pensiun ?? '', status: r.status, version: r.version, salinan: r.salinan,
    perluDilengkapi: STATUS_DIPANTAU.includes(r.status) && (!r.tanggal_pensiun || !r.jenis),
    sisaHari: r.sisa_hari ?? null, tahap: r.tahap ?? null, createdAt: r.created_at, updatedAt: r.updated_at,
  }
  if (Object.hasOwn(r, 'tanda')) {
    Object.assign(out, {
      tanggalLahir: r.tanggal_lahir ?? '', tanda: r.tanda, agama: r.agama, pangkatPertama: r.pangkat_pertama,
      pangkatPertamaLabel: r.pangkat_pertama_label, tmtPangkatTerakhir: r.tmt_pangkat_terakhir ?? '', tmtMds: r.tmt_mds ?? '',
      tmtPangkatPerwira: r.tmt_pangkat_perwira ?? '', dikpolPertama: r.dikpol_pertama, dikbangAkhir: r.dikbang_akhir, dikum: r.dikum,
      tmtKgb: r.tmt_kgb ?? '', kgb: r.kgb, tandaKehormatan: r.tanda_kehormatan, sl8: r.sl_8, sl16: r.sl_16, sl24: r.sl_24,
      sl25: r.sl_25, sl32: r.sl_32, statusPernikahan: r.status_pernikahan, tahunDikpol: r.tahun_dikpol ?? null,
      lamaDinas: r.lama_dinas ?? null, saranTanggalPensiun: r.saran_pensiun ?? '',
      dikumStatus: r.dikum_status, dikumAkreditasi: r.dikum_akreditasi, dikjur: r.dikjur, // R5H42
      percepatanDikjurDipakai: r.percepatan_dikjur_dipakai, percepatanIjazahDipakai: r.percepatan_ijazah_dipakai,
    })
  }
  // R5H52 (aditif): hanya bila kolomnya dipilih (daftar/detail), sehingga alert dan dashboard tidak berubah.
  if (Object.hasOwn(r, 'status_penugasan')) Object.assign(out, { statusPenugasan: r.status_penugasan, jabatanLama: r.jabatan_lama })
  return out
}

async function audit(c, actor, event, subject, metadata = {}) {
  await c.query(
    'INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
    [actor, event, 'subbagsumda.personel', subject, metadata],
  )
}

async function ambil(c, id) {
  const r = await c.query(`SELECT ${KOLOM_DETAIL} ${DARI_DETAIL} WHERE p.id=$1::uuid AND p.deleted_at IS NULL`, [id])
  if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
  return mapPersonel(r.rows[0])
}

/** K17: [kunci query, kolom DB, panjang maks]. */
const FILTER_KOLOM = [['bagian', 'unit_kerja', 200], ['pangkat', 'pangkat', 200], ['jenis', 'jenis', 8], ['jabatan', 'jabatan', 200],
  ['nivelering', 'nivelering', 100], ['tanda', 'tanda', 12], ['agama', 'agama', 40], ['dikum', 'dikum', 60], ['dikbang', 'dikbang_akhir', 100]]
const FILTER_DITERIMA = new Set(['q', 'status', 'lengkap', 'page', 'size', ...FILTER_KOLOM.map(([k]) => k)])

export function createSumdaPersonelRouter({ pool, config }) {
  const router = Router()
  const json = rawBody(BODY_LIMITS.SUMDA)
  const { can, need } = permit(pool)

  // Didaftarkan SEBELUM /:id — Express mencocokkan berurutan.
  router.get('/capabilities', handle(async (req, res) => {
    const [read, create, update, archive, review] = await Promise.all(
      [P.read, P.create, P.update, P.archive, P.review].map((k) => can(req.actor, k)))
    respond(res, 200, {
      canRead: read, canCreate: create, canUpdate: update, canArchive: archive, canReview: review,
      canImport: read && create && update, canManageOpsi: update, // R5H33 K1/K27; read: review R5H34 D1
      canImportAnimo: read && create && update, canEditDsp: create && update, // R5H34 (aditif)
    })
  }))

  // R5H33 K26/K27: master Jabatan/Bagian (sebelum /:id).
  pasangOpsiPersonel(router, { pool, need, json, P, TANDA, USIA_PENSIUN })
  // R5H33 K1/K5–K9: impor Excel (sebelum /:id).
  pasangImporPersonel(router, { pool, need, P, KOLOM_ISIAN })

  router.get('/', handle(async (req, res) => {
    await need(req, P.read)
    const q = teks(req.query.q ?? '', 0, 100)
    const status = String(req.query.status ?? '')
    if (status !== '' && !STATUS.includes(status)) throw new HttpError(400, 'invalid_input')
    // R5H33 K17: filter per kolom (nilai dicocokkan persis); `unitKerja` diganti `bagian`.
    const filter = {}
    for (const [k, kol, maks] of FILTER_KOLOM) filter[kol] = [k, teks(req.query[k] ?? '', 0, maks)]
    for (const k of Object.keys(req.query)) if (!FILTER_DITERIMA.has(k)) throw new HttpError(400, 'invalid_input')
    const lengkap = String(req.query.lengkap ?? '')
    if (lengkap !== '' && lengkap !== 'belum') throw new HttpError(400, 'invalid_input')
    const page = req.query.page === undefined ? 1 : parseGoInt(String(req.query.page))
    const size = req.query.size === undefined ? 10 : parseGoInt(String(req.query.size))
    if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size)) throw new HttpError(400, 'invalid_input')

    const where = ['p.deleted_at IS NULL']
    const args = []
    if (q !== '') {
      args.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`)
      const n = `$${args.length}`
      where.push(`(p.nama ILIKE ${n} OR ${cariNomorSql('p', n)} OR p.pangkat ILIKE ${n} OR coalesce(rm.short_name,'') ILIKE ${n}
        OR p.jabatan ILIKE ${n} OR p.unit_kerja ILIKE ${n} OR p.nivelering ILIKE ${n})`)
    }
    if (status !== '') { args.push(status); where.push(`p.status=$${args.length}`) }
    for (const [kol, [, nilai]] of Object.entries(filter)) {
      if (nilai === '') continue
      args.push(nilai)
      where.push(kol === 'pangkat' ? `(p.pangkat=$${args.length} OR rm.short_name=$${args.length})` : `p.${kol}=$${args.length}`)
    }
    if (lengkap === 'belum') where.push(BELUM_LENGKAP)
    const w = where.join(' AND ')

    const total = Number((await pool.query(`SELECT count(*) ${DARI} WHERE ${w}`, args)).rows[0].count)
    const rows = (await pool.query(
      `SELECT ${KOLOM_DAFTAR} ${DARI} WHERE ${w} ORDER BY lower(p.nama), p.id LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
    respond(res, 200, { items: rows.map(mapPersonel), total, page, size })
  }))

  router.post('/', json, handle(async (req, res) => {
    await need(req, P.create)
    const b = body(req, FIELD_INPUT)
    const item = await withTransaction(pool, async (c) => {
      const v = await validasi(c, b)
      const isian = Object.keys(KOLOM_TULIS)
      const r = await c.query(
        `INSERT INTO sdl_sumda_personel(${isian.map((k) => KOLOM_TULIS[k]).join(',')},created_by,updated_by)
         VALUES(${isian.map((_, i) => `$${i + 1}`).join(',')},$${isian.length + 1},$${isian.length + 1}) RETURNING id::text`,
        [...isian.map((k) => v[k]), req.actor])
      const id = r.rows[0].id
      await audit(c, req.actor, 'subbagsumda.personel.create', id, { status: v.status })
      return ambil(c, id)
    })
    respond(res, 201, { item })
  }))

  router.get('/:id', handle(async (req, res) => {
    await need(req, P.read)
    const id = idParam(req.params.id)
    const item = await ambil(pool, id)
    // R5H28 K13/K28 (aditif, hanya di GET ini): riwayat karier & mutasi personel, terbaru di atas.
    const rk = (await pool.query(
      `SELECT k.id::text,k.jenis,k.status,k.tanggal_usulan::text AS tanggal_usulan,k.tanggal_efektif::text AS tanggal_efektif,
              k.usulan_pangkat,coalesce(ur.short_name,k.usulan_pangkat) AS usulan_pangkat_label,k.usulan_jabatan,k.usulan_unit_kerja
         FROM sdl_sumda_karier k
         JOIN sdl_sumda_personel p ON p.id=k.personel_id
         LEFT JOIN sdl_polri_rank_master ur ON p.jenis IS DISTINCT FROM 'PNS' AND ur.code=k.usulan_pangkat
        WHERE k.personel_id=$1::uuid ORDER BY k.created_at DESC, k.id LIMIT 50`, [id])).rows
    item.riwayatKarier = rk.map((r) => ({
      id: r.id, jenis: r.jenis, status: r.status, tanggalUsulan: r.tanggal_usulan, tanggalEfektif: r.tanggal_efektif ?? '',
      ringkas: r.jenis === 'UKP' ? `Pangkat → ${r.usulan_pangkat_label}` : r.jenis === 'MUTASI' ? [r.usulan_jabatan, r.usulan_unit_kerja].filter(Boolean).join(' · ')
        : r.jenis === 'PENYESUAIAN_JABATAN' ? `Jabatan → ${r.usulan_jabatan}` : 'Kenaikan gaji berkala',
    }))
    // R5H29 K18 (aditif, hanya di GET ini): riwayat diklat dan kompetensi personel.
    item.riwayatDiklat = await riwayatDiklatPersonel(pool, id)
    item.kompetensi = await kompetensiPersonel(pool, id)
    item.cutiTahunIni = await cutiTahunIni(pool, id) // R5H30 K20/K41 (aditif)
    item.riwayatKesejahteraan = await kesejahteraanPersonel(pool, id)
    // R5H31 K16 (aditif): isi kinerja hanya untuk pencatat/kinerja.read — disamarkan di SQL.
    item.kinerja = await kinerjaPersonel(pool, id, req.actor, await can(req.actor, 'subbagsumda.kinerja.read'))
    // R5H32 K24/K45 (aditif): arsip yang menautkan personel ini — hanya baris terlihat (Terbatas K29), null tanpa arsip.read.
    item.arsip = (await can(req.actor, 'subbagsumda.arsip.read'))
      ? await arsipPersonel(pool, id, req.actor, await can(req.actor, 'subbagsumda.arsip.restricted')) : null
    respond(res, 200, { item })
  }))

  router.patch('/:id', json, handle(async (req, res) => {
    await need(req, P.update)
    const id = idParam(req.params.id)
    const b = body(req, [...FIELD_INPUT, 'version'])
    if (!Number.isSafeInteger(b.version) || b.version < 1) throw new HttpError(400, 'invalid_input')
    const item = await withTransaction(pool, async (c) => {
      const isian = Object.keys(KOLOM_TULIS)
      const cur = (await c.query(
        `SELECT ${isian.map((k) => `${KOLOM_TULIS[k]}${KOLOM_TANGGAL_DB.has(KOLOM_TULIS[k]) ? '::text' : ''} AS "${k}"`).join(',')},version
           FROM sdl_sumda_personel WHERE id=$1::uuid AND deleted_at IS NULL FOR UPDATE`, [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== b.version) throw new HttpError(409, 'version_conflict')
      const v = await validasi(c, b, cur, id)
      // Audit hanya NAMA field yang berubah, tanpa nilainya (R4: data pribadi tidak masuk audit).
      const berubah = isian.filter((k) => (cur[k] ?? null) !== (v[k] ?? null))
      // K15: kolom catatan TIDAK disentuh.
      await c.query(
        `UPDATE sdl_sumda_personel SET ${isian.map((k, i) => `${KOLOM_TULIS[k]}=$${i + 2}`).join(',')},
                updated_by=$${isian.length + 2},updated_at=now(),version=version+1 WHERE id=$1::uuid`,
        [id, ...isian.map((k) => v[k]), req.actor])
      await audit(c, req.actor, 'subbagsumda.personel.update', id, { fields: berubah, version: cur.version + 1 })
      return ambil(c, id)
    })
    respond(res, 200, { item })
  }))

  router.delete('/:id', handle(async (req, res) => {
    await need(req, P.archive)
    const id = idParam(req.params.id)
    const version = parseGoInt(String(req.query.version ?? ''))
    if (version === undefined || version < 1) throw new HttpError(400, 'invalid_input')
    await withTransaction(pool, async (c) => {
      const cur = (await c.query(
        'SELECT version FROM sdl_sumda_personel WHERE id=$1::uuid AND deleted_at IS NULL FOR UPDATE', [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== version) throw new HttpError(409, 'version_conflict')
      await c.query(
        'UPDATE sdl_sumda_personel SET deleted_at=now(),updated_by=$2,updated_at=now(),version=version+1 WHERE id=$1::uuid',
        [id, req.actor])
      await audit(c, req.actor, 'subbagsumda.personel.archive', id, { version: version + 1 })
    })
    res.set('Cache-Control', 'no-store')
    res.status(204).end()
  }))

  return router
}

const ALERT_SQL = `
  SELECT ${KOLOM}, t.reviewed_at, ru.display_name AS reviewed_name
    ${DARI}
    LEFT JOIN sdl_sumda_pensiun_tinjau t ON t.personel_id=p.id AND t.tahap=${tahapSql()} AND t.tanggal_pensiun=p.tanggal_pensiun
    LEFT JOIN sdl_users ru ON ru.id=t.reviewed_by
   WHERE p.deleted_at IS NULL AND ${tahapSql()} IS NOT NULL`

function mapAlert(r) {
  return {
    personel: mapPersonel(r), sisaHari: r.sisa_hari, tahap: r.tahap,
    ditinjau: r.reviewed_at ? { oleh: r.reviewed_name ?? '', pada: r.reviewed_at } : null,
  }
}

export function createSumdaPensiunRouter({ pool }) {
  const router = Router()
  const json = rawBody(BODY_LIMITS.SUMDA)
  const { need } = permit(pool)

  router.get('/alert', handle(async (req, res) => {
    await need(req, P.read)
    const tahap = String(req.query.tahap ?? '')
    if (tahap !== '' && !TAHAP.includes(tahap)) throw new HttpError(400, 'invalid_input')
    const rows = (await pool.query(`${ALERT_SQL} ORDER BY sisa_hari, lower(p.nama), p.id`)).rows.map(mapAlert)
    const ringkas = Object.fromEntries(TAHAP.map((k) => [k, rows.filter((a) => a.tahap === k).length]))
    respond(res, 200, {
      ringkas,
      belumDitinjau: rows.filter((a) => !a.ditinjau).length,
      items: tahap === '' ? rows : rows.filter((a) => a.tahap === tahap),
    })
  }))

  router.post('/alert/tinjau', json, handle(async (req, res) => {
    await need(req, P.review)
    const { items } = body(req, ['items'])
    if (!Array.isArray(items) || items.length < 1 || items.length > MAKS_TINJAU) throw new HttpError(400, 'invalid_input')
    const kunci = ['personelId', 'tahap', 'tanggalPensiun']
    for (const it of items) {
      if (it === null || typeof it !== 'object' || Array.isArray(it)) throw new HttpError(400, 'invalid_input')
      const keys = Object.keys(it)
      if (keys.length !== kunci.length || !kunci.every((k) => Object.hasOwn(it, k))) throw new HttpError(400, 'invalid_input')
      if (typeof it.personelId !== 'string' || !UUID_RE.test(it.personelId)) throw new HttpError(400, 'invalid_input')
      pilihan(it.tahap, TAHAP)
      if (tanggal(it.tanggalPensiun, 2000, 2100) === null) throw new HttpError(400, 'invalid_input')
    }
    const ids = [...new Set(items.map((it) => it.personelId.toLowerCase()))]
    const n = await withTransaction(pool, async (c) => {
      // Kunci baris lalu hitung ulang tahap SEKARANG; satu saja yang berubah -> batal semua.
      const now = new Map((await c.query(
        `SELECT p.id::text, p.tanggal_pensiun::text AS tanggal_pensiun, ${tahapSql()} AS tahap
           FROM sdl_sumda_personel p WHERE p.id = ANY($1::uuid[]) AND p.deleted_at IS NULL FOR SHARE`, [ids])).rows
        .map((r) => [r.id, r]))
      for (const it of items) {
        const cur = now.get(it.personelId.toLowerCase())
        if (!cur || cur.tahap !== it.tahap || cur.tanggal_pensiun !== it.tanggalPensiun) throw new HttpError(409, 'alert_berubah')
      }
      const baru = (await c.query(
        `INSERT INTO sdl_sumda_pensiun_tinjau(personel_id,tahap,tanggal_pensiun,reviewed_by)
         SELECT x.id::uuid, x.tahap, x.tgl::date, $4 FROM unnest($1::text[],$2::text[],$3::text[]) AS x(id,tahap,tgl)
         ON CONFLICT DO NOTHING RETURNING personel_id::text, tahap`,
        [items.map((i) => i.personelId.toLowerCase()), items.map((i) => i.tahap), items.map((i) => i.tanggalPensiun), req.actor])).rows
      for (const r of baru) await audit(c, req.actor, 'subbagsumda.pensiun.review', r.personel_id, { tahap: r.tahap })
      return baru.length
    })
    respond(res, 200, { ditinjau: n })
  }))

  return router
}

/** Hanya kunci metadata tanpa data pribadi yang diteruskan ke klien (termasuk Kabagrenmin). */
const RINCIAN_KUNCI = ['fields', 'status', 'tahap', 'version', 'sumber', 'disalin', 'baru', 'berubah', 'sama', 'galat', 'baris', 'mpp', 'pensiun', 'nonaktif', 'set', 'pindah', 'tidakStandar']
function rincianAman(m) {
  const out = {}
  for (const k of RINCIAN_KUNCI) if (m && Object.hasOwn(m, k)) out[k] = m[k]
  return out
}

const AKTIVITAS_EVENT = [
  'subbagsumda.personel.create', 'subbagsumda.personel.update', 'subbagsumda.personel.archive',
  'subbagsumda.pensiun.review', 'subbagsumda.personel.salin_registry',
  'subbagsumda.personel.impor', 'subbagsumda.personel.konversi_status', // R5H33 K39: bukan event per baris impor
  'subbagsumda.personel.pisah_nip', // R5H37: jejak migrasi 078 (hitungan saja)
]

export function createSumdaDashboardRouter({ pool }) {
  const router = Router()
  const { can, need } = permit(pool)

  router.get('/', handle(async (req, res) => {
    await need(req, P.read)
    const tot = (await pool.query(`
      WITH a AS (${ALERT_SQL})
      SELECT (SELECT count(*) FROM sdl_sumda_personel WHERE deleted_at IS NULL) AS personel,
             (SELECT count(*) FROM sdl_sumda_personel WHERE deleted_at IS NULL AND status='Aktif') AS aktif,
             (SELECT count(*) FROM sdl_sumda_personel WHERE deleted_at IS NULL AND status='Tidak aktif') AS tidak_aktif,
             (SELECT count(*) FROM sdl_sumda_cuti c JOIN sdl_sumda_personel cp ON cp.id=c.personel_id
               WHERE c.status='Diproses' AND cp.deleted_at IS NULL) AS cuti_menunggu,
             (SELECT count(*) FROM sdl_sumda_personel p WHERE p.deleted_at IS NULL AND ${BELUM_LENGKAP}) AS belum_lengkap,
             (SELECT count(*) FROM a) AS alert,
             (SELECT count(*) FROM a WHERE reviewed_at IS NULL) AS belum_ditinjau,
             (SELECT count(*) FROM sdl_sumda_karier k JOIN sdl_sumda_personel kp ON kp.id=k.personel_id
               WHERE k.status='Diproses' AND kp.deleted_at IS NULL) AS karier_menunggu`)).rows[0]
    const tahunIni = (await pool.query(`SELECT extract(year FROM ${HARI_INI})::int AS t`)).rows[0].t // R5H34
    // K19: kartu "Pensiun 6 bulan" = jumlah grafik proyeksi (bulan berjalan s.d. +5).
    const proyeksi = (await pool.query(proyeksiPensiunSql(6))).rows
    const alertTerdekat = (await pool.query(`${ALERT_SQL} ORDER BY sisa_hari, lower(p.nama), p.id LIMIT 5`)).rows.map(mapAlert)
    const terdekat = (await pool.query(
      `SELECT ${KOLOM} ${DARI} WHERE p.deleted_at IS NULL AND p.status='Aktif' AND ${sisaSql()} >= 0
        ORDER BY p.tanggal_pensiun, lower(p.nama), p.id LIMIT 5`)).rows.map(mapPersonel)
    const aktivitas = (await pool.query(`
      SELECT e.event_key, e.subject_id, e.metadata, e.created_at, u.display_name, p.nama
        FROM sdl_audit_events e
        LEFT JOIN sdl_users u ON u.id=e.actor_id
        LEFT JOIN sdl_sumda_personel p ON p.id::text=e.subject_id AND p.deleted_at IS NULL
       WHERE e.subject_type='subbagsumda.personel' AND e.event_key = ANY($1::text[])
       ORDER BY e.created_at DESC, e.id DESC LIMIT 5`, [AKTIVITAS_EVENT])).rows
    // R5H42 R22: prediksi UKP perwira + calon berkas dibaca sekali dalam transaksi READ ONLY bertimeout (dulu di luar
    // transaksi). Angka berkas = ringkasan.belum tab Berkas untuk periode berikutnya.
    const ukp = await bacaTerkunci(pool, async (c) => {
      const tahunDepan = (await prediksiDaftar(c)).filter((x) => x.keterangan === 'ok' && x.tahunBerikutnya === tahunIni + 1).length
      const berkas = await calonBerkas(c, await periodeIni(c))
      return { tahunDepan, berkasBelum: berkas.items.filter((i) => !i.ringkas.lengkap).length }
    })
    respond(res, 200, {
      totals: {
        personel: Number(tot.personel), aktif: Number(tot.aktif), tidakAktif: Number(tot.tidak_aktif), // R5H33 K25
        alert: Number(tot.alert), belumDitinjau: Number(tot.belum_ditinjau), belumLengkap: Number(tot.belum_lengkap),
        enamBulan: proyeksi.reduce((s, b) => s + b.jumlah, 0),
        karierMenunggu: Number(tot.karier_menunggu), // R5H28 K14 (aditif)
        cutiMenunggu: Number(tot.cuti_menunggu), // R5H33 K41 (aditif): pengganti kartu layanan saat Kesejahteraan disembunyikan
        kompetensiKedaluwarsa60: (await pool.query(KOMPETENSI_60_SQL)).rows[0].n, // R5H29 K18/K31 (aditif)
        cutiHariIni: (await pool.query(CUTI_HARI_INI_SQL)).rows[0].n, // R5H30 K21/K40 (aditif)
        layananMenunggu: Number((await pool.query(LAYANAN_MENUNGGU_SQL)).rows[0].n),
        // R5H31 K33 + review S1: angka ini bisa dikorelasikan dengan perubahan status ringkas (menebak siapa Perlu
        // Pembinaan), jadi hanya untuk pemegang kinerja.read; lainnya null.
        pembinaanLewatTenggat: (await can(req.actor, 'subbagsumda.kinerja.read')) ? (await pool.query(PEMBINAAN_LEWAT_TENGGAT_SQL)).rows[0].n : null,
        // R5H31 K47: angka aset hanya bagi pemegang inventaris.read (dashboard sendiri memakai personel.read).
        pemeliharaanJatuhTempo14: (await can(req.actor, 'subbagsumda.inventaris.read')) ? (await pool.query(PEMELIHARAAN_14_SQL)).rows[0].n : null,
        // R5H32 K25/K36: dihitung atas arsip TERLIHAT (Terbatas milik orang lain tidak menggerakkan angka); null tanpa arsip.read.
        arsipRetensi30: (await can(req.actor, 'subbagsumda.arsip.read'))
          ? (await pool.query(arsipRetensi30Sql(), [req.actor, await can(req.actor, 'subbagsumda.arsip.restricted')])).rows[0].n : null,
        // R5H34 K23/K40 (aditif): hak tetap P.read (di atas). UKP = perwira dengan TMT berikutnya di tahun depan;
        // animo = kolom pertama rekap tahun depan (kumulatif seperti Excel).
        ukpTahunDepan: ukp.tahunDepan,
        ukpBerkasBelumLengkap: ukp.berkasBelum, // R5H42 K9 (aditif); hak P.read, sama dengan tab Berkas
        animoTahunDepan: (await rekapAnimoData(pool, tahunIni + 1)).total.perTahun[0],
        // R5H39 K14 (aditif): rumus jadwal yang sama dengan tab Jadwal KGB; null tanpa kgb.read.
        ...(await can(req.actor, 'subbagsumda.kgb.read')
          ? await pool.query(RINGKAS_JADWAL_SQL).then((r) => ({ kgbJatuhTempo90: r.rows[0].jatuh_tempo, kgbTerlewat: r.rows[0].terlewat }))
          : { kgbJatuhTempo90: null, kgbTerlewat: null }),
        // R5H40 K14/R4 (aditif): rumus calon yang sama dengan tab Calon; null tanpa sl.read.
        slCalon: (await can(req.actor, 'subbagsumda.sl.read')) ? await jumlahCalonSl(pool) : null,
      },
      proyeksi,
      alertTerdekat,
      terdekat,
      aktivitas: aktivitas.map((a) => ({
        jenis: a.event_key.replace(/^subbagsumda\./, ''),
        personelId: /salin_registry|impor|konversi_status|pisah_nip/.test(a.event_key) ? null : a.subject_id,
        personelNama: a.nama ?? null,
        oleh: a.display_name ?? 'Sistem (migrasi)',
        pada: a.created_at,
        rincian: rincianAman(a.metadata),
      })),
    })
  }))

  return router
}
