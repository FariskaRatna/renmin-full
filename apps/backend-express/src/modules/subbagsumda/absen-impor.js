import { createHash } from 'node:crypto'

import { withTransaction } from '../../db.js'
import { readSingleFile } from '../../http/multipart.js'
import { BODY_LIMITS } from '../../http/payload.js'
import { respond } from '../subbagren/shared.js'
import { kunciNamaSql } from './absen-tempat.js'
import { bacaTerkunci } from './ukp.js'
import { MAKS_SPRIN_PERSONEL, kunciSprin, ringkasKejadian } from './absen-tahap3.js'
import { MAKS_BAGIAN, MAKS_BERKAS, MAKS_FORMASI, MAKS_SLOT, kunciNama, uraiBerkas } from './absen-urai.js'
import { HttpError, teks } from './umum.js'

/**
 * R5H52 K5–K9, K11: impor Excel nominatif Absen (pola R5H46 kendaraan-impor.js).
 *
 *   POST /api/v1/subbagsumda/absen/impor?mode=pratinjau[&sheet=]                R+M  multipart `file` (TIDAK menulis DB)
 *   POST /api/v1/subbagsumda/absen/impor?mode=simpan&sidik=&harap=[&sheet=]     R+M+U berkas yang sama, satu transaksi
 *
 * - Formasi (bagian/jabatan/DSP) dibentuk dari berkas: baru/berubah/sama. Yang tidak ada di berkas DILAPORKAN, tidak dihapus (R8).
 * - Master: HANYA status_penugasan dan jabatan_lama yang ditulis (K3); sel kosong tidak menghapus (R7). Bagian/jabatan/
 *   nivelering berkas yang berbeda dari Master dilaporkan sebagai selisih, Master tidak ditimpa (K2).
 * - Simpan selalu menuntut personel.update (R5), diperiksa SEBELUM body dibaca; berkas bergalat tidak bisa disimpan (R6).
 * - Satu impor/mutasi formasi pada satu waktu: advisory lock `sdl_sumda_absen_formasi` (K11).
 * - Audit tanpa nama, NRP/NIP, nama bagian/jabatan, atau nilai isian (K12).
 */

const SAFE_NAME = /^[\p{L}\p{N} ._()\-,]{1,150}\.xlsx$/iu
const KUERI = new Set(['mode', 'sheet', 'sidik', 'harap'])
const MAKS_DAFTAR = 1000
const MAKS_PERUBAHAN = 50
const MAKS_BAGIAN_TAMPIL = 200
export const KUNCI_FORMASI = "SELECT pg_advisory_xact_lock(hashtext('sdl_sumda_absen_formasi'))"
const ISIAN = Object.freeze({ statusPenugasan: 'status_penugasan', jabatanLama: 'jabatan_lama' })

// R5H55 R15: + kejadian Keluar-Masuk dan Sprin baru/sudah ada (13 angka), supaya simpan menolak pratinjau basi.
const harapDari = (r) => [r.bagianBaru, r.bagianBerubah, r.formasiBaru, r.formasiBerubah, r.formasiSama, r.personelBerubah,
  r.personelSama, r.peringatan, r.galat, r.kmBaru, r.kmSudahAda, r.sprinBaru, r.sprinSudahAda].join('.')
export const HARAP_RE = /^\d{1,5}(\.\d{1,5}){12}$/

/**
 * Bandingkan hasil urai dengan DB. `lock`: bagian FOR UPDATE → formasi FOR UPDATE → personel FOR UPDATE ORDER BY id.
 * Mengembalikan {bagian[], formasiBaru[], formasiUbah[], personel[], ringkasan, galat, peringatan, selisih, …}.
 */
export async function klasifikasi(db, h, { lock = false } = {}) {
  const kunci = lock ? ' ORDER BY id FOR UPDATE' : ''
  const dbBagian = (await db.query(`SELECT id::text, nama, nama_singkat, urutan, version, alias FROM sdl_sumda_absen_bagian${kunci}`)).rows
  const dbFormasi = (await db.query(
    `SELECT id::text, bagian_id::text, jabatan, nivelering, dsp, urutan, version FROM sdl_sumda_absen_formasi${kunci}`)).rows
  const galat = [...h.galat]
  const peringatan = [...h.peringatan]

  const bagianDb = new Map(dbBagian.map((b) => [kunciNama(b.nama), b]))
  const singkatDipakai = new Map(dbBagian.filter((b) => b.nama_singkat).map((b) => [b.nama_singkat.toLowerCase(), b.id]))
  // R5H54 D3 (review R5H53): bentrok alias R2 di jalur impor DILAPORKAN, impor tetap bisa disimpan (pemilik 2026-12-15: "impor excel
  // yang sekarang tuh bisa masuk"). Bagian baru bernama alias bagian lain → peringatan `nama_bagian_alias` (bagian tetap dibuat;
  // rekap memasukkan tujuan ganda ke `tujuanGanda`, tidak dipetakan diam-diam); nama singkat = alias → tidak dipakai + peringatan.
  const aliasMilik = new Map()
  for (const b of dbBagian) for (const al of b.alias ?? []) aliasMilik.set(kunciNama(al), b.id)
  // R9: urutan bagian baru tanpa nomor = sesudah nomor terbesar (berkas + DB), menurut urutan kemunculan.
  let maks = Math.max(0, ...dbBagian.map((b) => b.urutan), ...h.bagian.map((b) => b.urutan ?? 0))
  const bagian = h.bagian.map((b) => {
    const ada = bagianDb.get(b.kunci) ?? null
    let urutan = b.urutan ?? (ada ? ada.urutan : null)
    if (urutan === null) urutan = Math.min(9999, ++maks)
    if (!ada && aliasMilik.has(b.kunci)) peringatan.push({ kode: 'nama_bagian_alias', sheet: b.sheets[0], kolom: 'BAGIAN' })
    let namaSingkat = ada?.nama_singkat ?? ''
    if (b.namaSingkat && !namaSingkat) {
      const pemilik = singkatDipakai.get(b.namaSingkat.toLowerCase())
      const pemilikAlias = aliasMilik.get(kunciNama(b.namaSingkat))
      if (pemilik && pemilik !== ada?.id) peringatan.push({ kode: 'nama_singkat_dipakai', sheet: b.sheets[0] })
      else if (pemilikAlias && pemilikAlias !== ada?.id) peringatan.push({ kode: 'nama_singkat_alias', sheet: b.sheets[0] })
      else { namaSingkat = b.namaSingkat; singkatDipakai.set(namaSingkat.toLowerCase(), ada?.id ?? b.kunci) }
    }
    const status = !ada ? 'baru' : (ada.urutan !== urutan || (ada.nama_singkat ?? '') !== namaSingkat ? 'berubah' : 'sama')
    return { ...b, ada, urutan, namaSingkat, status }
  })

  // Formasi per bagian. Urutan jabatan: bila urutan relatif jabatan lama sama dan jabatan baru ada di belakang,
  // urutan tersimpan dipertahankan; selain itu seluruh jabatan bagian itu dinomori ulang (ke × 10).
  const formasiBaru = []
  const formasiUbah = []
  const formasiTidakAdaDiBerkas = []
  let formasiSama = 0
  const dbPerBagian = new Map()
  for (const f of dbFormasi) {
    if (!dbPerBagian.has(f.bagian_id)) dbPerBagian.set(f.bagian_id, [])
    dbPerBagian.get(f.bagian_id).push(f)
  }
  for (const b of bagian) {
    const lama = (b.ada ? dbPerBagian.get(b.ada.id) ?? [] : [])
      .sort((x, y) => x.urutan - y.urutan || kunciNama(x.jabatan).localeCompare(kunciNama(y.jabatan)) || x.id.localeCompare(y.id))
    const lamaPeta = new Map(lama.map((f) => [kunciNama(f.jabatan), f]))
    const urutBerkas = b.jabatan.filter((j) => lamaPeta.has(j.kunci)).map((j) => j.kunci)
    const urutLama = lama.filter((f) => b.jabatan.some((j) => j.kunci === kunciNama(f.jabatan))).map((f) => kunciNama(f.jabatan))
    const pertamaBaru = b.jabatan.findIndex((j) => !lamaPeta.has(j.kunci))
    const terakhirLama = b.jabatan.reduce((n, j, i) => (lamaPeta.has(j.kunci) ? i : n), -1)
    const pertahankan = urutBerkas.join('\u0000') === urutLama.join('\u0000') && (pertamaBaru === -1 || pertamaBaru > terakhirLama)
    let ekor = Math.max(0, ...lama.map((f) => f.urutan))
    b.jumlahJabatan = b.jabatan.length
    b.dsp = b.jabatan.reduce((n, j) => n + j.dsp, 0)
    for (const j of b.jabatan) {
      const ada = lamaPeta.get(j.kunci)
      const urutan = Math.min(99999, pertahankan ? (ada ? ada.urutan : (ekor += 10)) : j.ke * 10)
      if (!ada) { formasiBaru.push({ bagian: b, jabatan: j.jabatan, nivelering: j.nivelering, dsp: j.dsp, urutan }); continue }
      const nivelering = j.nivelering === '' ? ada.nivelering : j.nivelering
      if (ada.dsp !== j.dsp || ada.nivelering !== nivelering || ada.urutan !== urutan) {
        formasiUbah.push({ id: ada.id, version: ada.version, dsp: j.dsp, nivelering, urutan })
      } else formasiSama++
    }
    for (const f of lama) if (!b.jabatan.some((j) => j.kunci === kunciNama(f.jabatan))) formasiTidakAdaDiBerkas.push({ bagian: b.ada.nama, jabatan: f.jabatan, dsp: f.dsp })
  }
  const kunciBerkas = new Set(bagian.map((b) => b.kunci))
  const bagianTidakAdaDiBerkas = dbBagian.filter((b) => !kunciBerkas.has(kunciNama(b.nama))).map((b) => b.nama)

  // Kecocokan nama bagian dengan Master (risiko penamaan): jumlah personel Aktif yang unit_kerja-nya cocok.
  const cocok = new Map((await db.query(
    `SELECT k, count(*)::int AS n FROM (SELECT ${kunciNamaSql('unit_kerja')} AS k FROM sdl_sumda_personel
      WHERE deleted_at IS NULL AND status='Aktif') x WHERE k = ANY($1::text[]) GROUP BY k`, [bagian.map((b) => b.kunci)])).rows.map((r) => [r.k, r.n]))
  for (const b of bagian) {
    b.cocokMaster = cocok.get(b.kunci) ?? 0
    if (b.cocokMaster === 0) peringatan.push({ kode: 'bagian_tanpa_personel_master', sheet: b.sheets[0] })
  }

  // Master: nomor → personel (nrp atau nip, belum terarsip).
  const nomor = [...new Set(h.orang.map((o) => o.kunci))]
  const dbOrang = nomor.length === 0 ? [] : (await db.query(
    `SELECT id::text, lower(btrim(nrp)) AS knrp, lower(btrim(nip)) AS knip, status, status_penugasan, jabatan_lama, version,
            unit_kerja, jabatan, nivelering
       FROM sdl_sumda_personel
      WHERE deleted_at IS NULL AND (lower(btrim(nrp)) = ANY($1::text[]) OR lower(btrim(nip)) = ANY($1::text[]))
      ORDER BY id${lock ? ' FOR UPDATE' : ''}`, [nomor])).rows
  const perNomor = new Map()
  for (const p of dbOrang) {
    for (const k of new Set([p.knrp, p.knip].filter(Boolean))) {
      if (!perNomor.has(k)) perNomor.set(k, [])
      perNomor.get(k).push(p)
    }
  }
  const kelompok = new Map()
  for (const o of h.orang) {
    if (!kelompok.has(o.kunci)) kelompok.set(o.kunci, [])
    kelompok.get(o.kunci).push(o)
  }
  const personel = []
  const selisih = []
  let personelSama = 0
  const sudah = new Set()
  for (const [k, rows] of kelompok) {
    const w = (kode) => peringatan.push({ kode, sheet: rows[0].sheet, baris: rows[0].baris, kolom: 'NRP', nomor: rows[0].nomor })
    const cocokP = perNomor.get(k) ?? []
    if (cocokP.length === 0) { w('nomor_tidak_dikenal'); continue }
    if (cocokP.length > 1) { w('nomor_ambigu'); continue }
    const p = cocokP[0]
    // Review R5H52 D2: personel tidak Aktif dijawab SAMA dengan nomor tak dikenal, dan TANPA selisih kolom Master — pratinjau
    // hanya menuntut hak Absen, dan nominatif sengaja hanya memuat personel Aktif (T33). Tidak bisa dipakai menebak NRP.
    if (p.status !== 'Aktif') { w('nomor_tidak_dikenal'); continue }
    // K2: selisih bagian/jabatan/nivelering berkas ↔ Master (dilaporkan, Master tidak ditimpa).
    for (const o of rows) {
      for (const [kolom, berkas, master] of [['BAGIAN', o.bagian, p.unit_kerja], ['JABATAN', o.jabatan, p.jabatan], ['NIVELERING', o.nivelering, p.nivelering]]) {
        if (kunciNama(berkas) !== kunciNama(master)) selisih.push({ sheet: o.sheet, baris: o.baris, nomor: o.nomor, kolom, berkas, master: master ?? '' })
      }
    }
    if (sudah.has(p.id)) continue // nrp seseorang = nip orang lain sudah ditolak sebagai ambigu; ini nomor ganda nrp/nip orang yang sama
    if (rows.some((o) => o.isian === null)) continue // isian_master_tidak_sah sudah diperingatkan
    // R16: beberapa baris bernomor sama — nilai tidak kosong yang berbeda untuk isian yang sama → tidak diterapkan.
    const baru = { statusPenugasan: p.status_penugasan, jabatanLama: p.jabatan_lama }
    let beda = false
    for (const f of Object.keys(ISIAN)) {
      const nilai = new Set(rows.map((o) => o.isian[f]).filter((v) => v !== undefined))
      if (nilai.size > 1) beda = true
      else if (nilai.size === 1) baru[f] = [...nilai][0]
    }
    if (beda) { w('nomor_ganda_beda_isi'); continue }
    sudah.add(p.id)
    const fields = Object.keys(ISIAN).filter((f) => baru[f] !== (f === 'statusPenugasan' ? p.status_penugasan : p.jabatan_lama))
    if (fields.length === 0) { personelSama++; continue }
    personel.push({ id: p.id, version: p.version, fields, ...baru, sheet: rows[0].sheet, baris: rows[0].baris, nomor: rows[0].nomor })
  }

  const tahap3 = await klasifikasiTahap3(db, h, peringatan, { lock })

  const ringkasan = {
    ...h.hitung,
    bagianBaru: bagian.filter((b) => b.status === 'baru').length,
    bagianBerubah: bagian.filter((b) => b.status === 'berubah').length,
    formasiBaru: formasiBaru.length, formasiBerubah: formasiUbah.length, formasiSama,
    formasiTidakAdaDiBerkas: formasiTidakAdaDiBerkas.length, bagianTidakAdaDiBerkas: bagianTidakAdaDiBerkas.length,
    personelBerubah: personel.length, personelSama, selisih: selisih.length,
    ...tahap3.ringkasan,
    peringatan: peringatan.length, galat: galat.length,
  }
  return { bagian, formasiBaru, formasiUbah, formasiTidakAdaDiBerkas, bagianTidakAdaDiBerkas, personel, selisih, galat, peringatan, ringkasan,
    kmBaru: tahap3.kmBaru, sprinBaru: tahap3.sprinBaru }
}

/**
 * R5H55: kejadian Keluar-Masuk dan Sprin Luar Struktur dari berkas ↔ DB. Semua masalah = peringatan (R5H54 K1).
 * - Kejadian: kunci aktif → sudah ada (isi beda → peringatan, TIDAK ditimpa, R13); kunci hanya pada baris terhapus → tidak
 *   dibangkitkan (R2); selainnya baru.
 * - Sprin: nomor personel → personel Aktif yang unik (R8; tidak Aktif dijawab sama dengan tak dikenal, T19); kunci per personel.
 * Dipanggil di bawah KUNCI_FORMASI saat simpan (R16), jadi indeks unik parsial cukup sebagai jaring terakhir.
 */
async function klasifikasiTahap3(db, h, peringatan, { lock }) {
  const km = h.keluarMasuk ?? { kejadian: [], peringatan: [], hitung: { baris: 0, dilewati: 0, gandaDiBerkas: 0 } }
  peringatan.push(...km.peringatan)
  const r = { kmBaris: km.hitung.baris, kmBaru: 0, kmSudahAda: 0, kmSudahAdaBeda: 0, kmDihapus: 0, kmGandaDiBerkas: km.hitung.gandaDiBerkas,
    kmDilewati: km.hitung.dilewati, sprinBaru: 0, sprinSudahAda: 0, sprinSudahAdaBeda: 0, sprinDihapus: 0, sprinDilewati: 0 }
  const kmBaru = []
  if (km.kejadian.length) {
    const ada = new Map()
    for (const x of (await db.query(
      `SELECT kunci, dihapus_at IS NULL AS aktif, nama, pangkat, jabatan, keterangan FROM sdl_sumda_absen_mutasi WHERE kunci = ANY($1::text[])`,
      [km.kejadian.map((k) => k.kunci)])).rows) {
      const l = ada.get(x.kunci)
      if (!l || x.aktif) ada.set(x.kunci, x)
    }
    for (const k of km.kejadian) {
      const x = ada.get(k.kunci)
      if (!x) { kmBaru.push(k); continue }
      if (!x.aktif) { r.kmDihapus++; continue }
      r.kmSudahAda++
      if (['nama', 'pangkat', 'jabatan', 'keterangan'].some((f) => x[f] !== k[f])) {
        r.kmSudahAdaBeda++
        peringatan.push({ kode: 'kejadian_sudah_ada_beda', sheet: k.sheet, baris: k.baris })
      }
    }
  }
  r.kmBaru = kmBaru.length

  const sprinBaru = []
  const daftar = h.sprin ?? []
  if (daftar.length) {
    const nomor = [...new Set(daftar.map((s) => s.kunciNomor))]
    const orang = (await db.query(
      `SELECT id::text, lower(btrim(nrp)) AS knrp, lower(btrim(nip)) AS knip, status FROM sdl_sumda_personel
        WHERE deleted_at IS NULL AND (lower(btrim(nrp)) = ANY($1::text[]) OR lower(btrim(nip)) = ANY($1::text[]))
        ORDER BY id${lock ? ' FOR SHARE' : ''}`, [nomor])).rows
    const perNomor = new Map()
    for (const p of orang) for (const k of new Set([p.knrp, p.knip].filter(Boolean))) perNomor.set(k, [...(perNomor.get(k) ?? []), p])
    const calon = []
    for (const s of daftar) {
      const p = perNomor.get(s.kunciNomor) ?? []
      if (p.length !== 1 || p[0].status !== 'Aktif') {
        r.sprinDilewati++
        peringatan.push({ kode: 'sprin_nomor_tidak_dikenal', sheet: s.sheet, baris: s.baris, kolom: 'NRP', nomor: s.nomorPersonel })
        continue
      }
      calon.push({ ...s, personelId: p[0].id, kunci: kunciSprin({ personelId: p[0].id, nomor: s.nomor, tmtMulai: s.tmtMulai }) })
    }
    const ada = new Map()
    const jumlah = new Map()
    if (calon.length) {
      for (const x of (await db.query(
        `SELECT kunci, dihapus_at IS NULL AS aktif, nomor, tmt_mulai::text, tmt_berakhir::text FROM sdl_sumda_absen_sprin WHERE kunci = ANY($1::text[])`,
        [calon.map((c) => c.kunci)])).rows) {
        const l = ada.get(x.kunci)
        if (!l || x.aktif) ada.set(x.kunci, x)
      }
      for (const x of (await db.query(
        `SELECT personel_id::text AS id, count(*)::int AS n FROM sdl_sumda_absen_sprin WHERE dihapus_at IS NULL AND personel_id = ANY($1::uuid[])
          GROUP BY personel_id`, [[...new Set(calon.map((c) => c.personelId))]])).rows) jumlah.set(x.id, x.n)
    }
    const dilihat = new Set()
    for (const c of calon) {
      if (dilihat.has(c.kunci)) continue // baris berulang di berkas (mis. dua sheet) = satu Sprin
      dilihat.add(c.kunci)
      const x = ada.get(c.kunci)
      if (x && !x.aktif) { r.sprinDihapus++; continue }
      if (x) {
        r.sprinSudahAda++
        if (x.nomor !== c.nomor || x.tmt_mulai !== c.tmtMulai || x.tmt_berakhir !== c.tmtBerakhir) {
          r.sprinSudahAdaBeda++
          peringatan.push({ kode: 'sprin_sudah_ada_beda', sheet: c.sheet, baris: c.baris })
        }
        continue
      }
      const n = (jumlah.get(c.personelId) ?? 0) + 1
      if (n > MAKS_SPRIN_PERSONEL) {
        r.sprinDilewati++
        peringatan.push({ kode: 'sprin_batas', sheet: c.sheet, baris: c.baris })
        continue
      }
      jumlah.set(c.personelId, n)
      sprinBaru.push(c)
    }
  }
  r.sprinBaru = sprinBaru.length
  return { ringkasan: r, kmBaru, sprinBaru }
}

async function simpanTahap3(c, k, actor) {
  if (k.kmBaru.length) {
    const m = k.kmBaru
    await c.query(
      `INSERT INTO sdl_sumda_absen_mutasi(jenis,tmt,nama,pangkat,nomor,jabatan,keterangan,no_tr,kunci,sumber,created_by,updated_by)
       SELECT x.j, x.t, x.n, x.p, x.o, x.b, x.k, x.r, x.u, 'impor', $10::uuid, $10::uuid
         FROM unnest($1::text[],$2::date[],$3::text[],$4::text[],$5::text[],$6::text[],$7::text[],$8::text[],$9::text[]) AS x(j,t,n,p,o,b,k,r,u)`,
      [m.map((x) => x.jenis), m.map((x) => x.tmt), m.map((x) => x.nama), m.map((x) => x.pangkat), m.map((x) => x.nomor),
        m.map((x) => x.jabatan), m.map((x) => x.keterangan), m.map((x) => x.noTr), m.map((x) => x.kunci), actor])
  }
  if (k.sprinBaru.length) {
    const s = k.sprinBaru
    await c.query(
      `INSERT INTO sdl_sumda_absen_sprin(personel_id,nomor,tmt_mulai,tmt_berakhir,kunci,sumber,created_by,updated_by)
       SELECT x.p, x.n, x.m, x.b, x.k, 'impor', $6::uuid, $6::uuid
         FROM unnest($1::uuid[],$2::text[],$3::date[],$4::date[],$5::text[]) AS x(p,n,m,b,k)`,
      [s.map((x) => x.personelId), s.map((x) => x.nomor), s.map((x) => x.tmtMulai), s.map((x) => x.tmtBerakhir), s.map((x) => x.kunci), actor])
  }
}

async function simpan(c, k, actor) {
  await simpanTahap3(c, k, actor)
  const id = new Map(k.bagian.filter((b) => b.ada).map((b) => [b.kunci, b.ada.id]))
  const baru = k.bagian.filter((b) => b.status === 'baru')
  if (baru.length) {
    const r = await c.query(
      `INSERT INTO sdl_sumda_absen_bagian(nama,nama_singkat,urutan,created_by,updated_by)
       SELECT x.nama, x.singkat, x.urutan, $4::uuid, $4::uuid FROM unnest($1::text[],$2::text[],$3::int[]) AS x(nama,singkat,urutan)
       RETURNING id::text, nama`, [baru.map((b) => b.nama), baru.map((b) => b.namaSingkat), baru.map((b) => b.urutan), actor])
    for (const row of r.rows) id.set(kunciNama(row.nama), row.id)
  }
  const ubahB = k.bagian.filter((b) => b.status === 'berubah')
  if (ubahB.length) {
    const r = await c.query(
      `UPDATE sdl_sumda_absen_bagian b SET urutan=x.urutan, nama_singkat=x.singkat, version=b.version+1, updated_by=$5, updated_at=now()
         FROM unnest($1::uuid[],$2::int[],$3::int[],$4::text[]) AS x(id,v,urutan,singkat)
        WHERE b.id=x.id AND b.version=x.v`,
      [ubahB.map((b) => b.ada.id), ubahB.map((b) => b.ada.version), ubahB.map((b) => b.urutan), ubahB.map((b) => b.namaSingkat), actor])
    if (r.rowCount !== ubahB.length) throw new HttpError(409, 'pratinjau_kedaluwarsa')
  }
  if (k.formasiBaru.length) {
    const f = k.formasiBaru
    await c.query(
      `INSERT INTO sdl_sumda_absen_formasi(bagian_id,jabatan,nivelering,dsp,urutan,created_by,updated_by)
       SELECT x.b, x.j, x.n, x.d, x.u, $6::uuid, $6::uuid FROM unnest($1::uuid[],$2::text[],$3::text[],$4::int[],$5::int[]) AS x(b,j,n,d,u)`,
      [f.map((x) => id.get(x.bagian.kunci)), f.map((x) => x.jabatan), f.map((x) => x.nivelering), f.map((x) => x.dsp), f.map((x) => x.urutan), actor])
  }
  if (k.formasiUbah.length) {
    const f = k.formasiUbah
    const r = await c.query(
      `UPDATE sdl_sumda_absen_formasi t SET dsp=x.d, nivelering=x.n, urutan=x.u, version=t.version+1, updated_by=$6, updated_at=now()
         FROM unnest($1::uuid[],$2::int[],$3::int[],$4::text[],$5::int[]) AS x(id,v,d,n,u)
        WHERE t.id=x.id AND t.version=x.v`,
      [f.map((x) => x.id), f.map((x) => x.version), f.map((x) => x.dsp), f.map((x) => x.nivelering), f.map((x) => x.urutan), actor])
    if (r.rowCount !== f.length) throw new HttpError(409, 'pratinjau_kedaluwarsa')
  }
  if (k.personel.length) {
    const p = k.personel
    const r = await c.query(
      `UPDATE sdl_sumda_personel t SET status_penugasan=x.s, jabatan_lama=x.j, version=t.version+1, updated_by=$5, updated_at=now()
         FROM unnest($1::uuid[],$2::int[],$3::text[],$4::text[]) AS x(id,v,s,j)
        WHERE t.id=x.id AND t.version=x.v AND t.deleted_at IS NULL`,
      [p.map((x) => x.id), p.map((x) => x.version), p.map((x) => x.statusPenugasan), p.map((x) => x.jabatanLama), actor])
    if (r.rowCount !== p.length) throw new HttpError(409, 'pratinjau_kedaluwarsa')
    // Audit per personel: nama field + versi saja (K12). Tidak masuk AKTIVITAS_EVENT dashboard.
    await c.query(
      `INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata)
       SELECT $1::uuid, 'subbagsumda.personel.absen_impor', 'subbagsumda.personel', x.id, x.m
         FROM unnest($2::text[],$3::jsonb[]) AS x(id,m)`,
      [actor, p.map((x) => x.id), p.map((x) => JSON.stringify({ fields: x.fields, version: x.version + 1 }))])
  }
}

export function pasangImporAbsen(router, { pool, need, handle, P }) {
  router.post('/impor', handle(async (req, res) => {
    // Hak dulu, SEBELUM body multipart dibaca (R5). Pratinjau memperlihatkan data tersimpan → R juga.
    const mode = req.query.mode
    await need(req, P.read)
    await need(req, P.manage)
    if (mode === 'simpan') await need(req, P.personelUpdate)
    for (const [k, v] of Object.entries(req.query)) if (!KUERI.has(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
    if (mode !== 'pratinjau' && mode !== 'simpan') throw new HttpError(400, 'invalid_input')
    const sheet = teks(req.query.sheet ?? '', 0, 31)
    if (mode === 'simpan' && (!/^[0-9a-f]{64}$/.test(req.query.sidik ?? '') || !HARAP_RE.test(req.query.harap ?? ''))) {
      throw new HttpError(400, 'invalid_input')
    }
    const up = await readSingleFile(req, { fieldName: 'file', maxBodyBytes: BODY_LIMITS.SUMDA_ABSEN_IMPOR, maxFileBytes: MAKS_BERKAS, maxFiles: 2 })
    if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
    if (up.unparsable) throw new HttpError(400, 'one_file_required')
    // Bentuk strict (pola R5H50): hanya satu bagian berkas `file`, tanpa field teks apa pun.
    if (up.kelebihan || (up.jumlahField?.size ?? 0) > 0) throw new HttpError(400, 'invalid_body')
    if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
    if (!SAFE_NAME.test(up.file.filename.trim())) throw new HttpError(400, 'invalid_file_type')
    const buf = up.file.buffer
    const sidik = createHash('sha256').update(buf).digest('hex')
    if (mode === 'simpan' && sidik !== req.query.sidik) throw new HttpError(409, 'berkas_berubah')
    const hasil = uraiBerkas(buf, { sheet })
    if (mode === 'simpan' && hasil.galat.length > 0) throw new HttpError(409, 'impor_bergalat') // R6

    if (mode === 'pratinjau') {
      // Review R5H52 D3: snapshot READ ONLY + statement_timeout 5 s (dulu langsung di pool, tanpa batas waktu).
      const k = await bacaTerkunci(pool, (c) => klasifikasi(c, hasil))
      const r = k.ringkasan
      const potong = (a, n) => a.slice(0, n)
      respond(res, 200, {
        sidik, harap: harapDari(r), sheets: hasil.sheets, kolom: hasil.kolom, ringkasan: r,
        keluarMasuk: ringkasKejadian(hasil.keluarMasuk.kejadian),
        bagian: potong(k.bagian, MAKS_BAGIAN_TAMPIL).map((b) => ({
          nama: b.nama, namaSingkat: b.namaSingkat, urutan: b.urutan, dsp: b.dsp, jabatan: b.jumlahJabatan, status: b.status, cocokMaster: b.cocokMaster,
        })),
        bagianTidakAdaDiBerkas: potong(k.bagianTidakAdaDiBerkas, MAKS_BAGIAN_TAMPIL),
        formasiTidakAdaDiBerkas: potong(k.formasiTidakAdaDiBerkas, MAKS_BAGIAN_TAMPIL),
        perubahanMaster: potong(k.personel, MAKS_PERUBAHAN).map((p) => ({ sheet: p.sheet, baris: p.baris, nomor: p.nomor, kolom: p.fields })),
        selisih: potong(k.selisih, MAKS_DAFTAR), selisihTerpotong: k.selisih.length > MAKS_DAFTAR,
        galat: potong(k.galat, MAKS_DAFTAR), galatTerpotong: k.galat.length > MAKS_DAFTAR,
        peringatan: potong(k.peringatan, MAKS_DAFTAR), peringatanTerpotong: k.peringatan.length > MAKS_DAFTAR,
      })
      return
    }

    const out = await withTransaction(pool, async (c) => {
      await c.query("SET LOCAL statement_timeout = '10s'")
      await c.query(KUNCI_FORMASI) // satu impor/mutasi formasi pada satu waktu (K11)
      const k = await klasifikasi(c, hasil, { lock: true })
      const r = k.ringkasan
      if (harapDari(r) !== req.query.harap) throw new HttpError(409, 'pratinjau_kedaluwarsa')
      if (r.galat > 0) throw new HttpError(409, 'impor_bergalat')
      await simpan(c, k, req.actor)
      // Review R5H52 D1: batas total SESUDAH digabung dengan formasi tersimpan (di dalam kunci; lewat → seluruh simpan batal).
      const t = (await c.query(`SELECT (SELECT count(*) FROM sdl_sumda_absen_bagian)::int AS bagian, count(*)::int AS jabatan,
        coalesce(sum(dsp),0)::int AS slot FROM sdl_sumda_absen_formasi`)).rows[0]
      if (t.bagian > MAKS_BAGIAN || t.jabatan > MAKS_FORMASI || t.slot > MAKS_SLOT) throw new HttpError(409, 'batas_formasi')
      const angka = ['baris', 'slot', 'terisi', 'lowong', 'bagianBaru', 'bagianBerubah', 'formasiBaru', 'formasiBerubah', 'formasiSama',
        'personelBerubah', 'personelSama', 'selisih', 'peringatan',
        'kmBaris', 'kmBaru', 'kmSudahAda', 'kmSudahAdaBeda', 'kmDihapus', 'kmGandaDiBerkas', 'kmDilewati',
        'sprinBaru', 'sprinSudahAda', 'sprinSudahAdaBeda', 'sprinDihapus', 'sprinDilewati']
      await c.query('INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
        [req.actor, 'subbagsumda.absen.impor', 'subbagsumda.absen', sidik, Object.fromEntries(angka.map((a) => [a, r[a]]))])
      return r
    })
    respond(res, 200, { ringkasan: out })
  }))
}
