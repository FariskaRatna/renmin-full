import { withTransaction } from '../../db.js'
import { respond } from '../subbagren/shared.js'
import { UUID_RE } from '../subbagsumda/umum.js'
import { JENIS as JENIS_DOKUMEN_HUKUM } from './dokumen-hukum.js'
import { hakBaca } from './peraturan.js'
import { JENIS as JENIS_PERPOL } from './perpol.js'
import { MENU } from './perkasatfung-menu.js'
import { handle, riwayat, versiBody } from './perkasatfung.js'
import { HttpError, body, idParam, teks } from './umum.js'

/**
 * R5H44: rujukan Perkasatfung multi-entri (migrasi 087). Dokumen: docs/R5H44-PERKASATFUNG-RUJUKAN.md, API-CONTRACT § R5H44.
 *
 *   GET /api/v1/subbagbinfung/perkasatfung/rujukan/cari?q=
 *   PUT /api/v1/subbagbinfung/perkasatfung/:id/rujukan
 *   (POST / dan GET /:id memakai bacaDaftarRujukan, siapkanDaftar, tulisDaftar, dan muatRujukan dari berkas ini)
 *
 * OTORISASI: PERMIT_SQL Binfung. Cari dan simpan = `perkasatfung.manage`. Setiap sumber arsip (hasil cari, penyalinan
 * judul, dan tautan/berubah/dihapus di detail) memakai `hakBaca` menu sumber itu sendiri DI DALAM query yang membaca
 * sumber, sehingga pengisi atau pembaca tanpa hak tidak pernah menerima baris atau id sumber (J6, J10). Tidak ada
 * penyaringan di JS setelah SELECT.
 *
 * KUNCI: dokumen Perkasatfung (FOR UPDATE, kunciDok) lebih dulu, lalu baris sumber (FOR SHARE, urut id). Modul
 * Perpol/Dokumen Hukum tidak pernah mengunci Perkasatfung, jadi urutan ini tidak bisa deadlock.
 *
 * R5H45: rute dipasang per menu (Perkap, Perkasatfung, SOP; `dok` = alatDokumen(M)), dan **Perkap Sah** menjadi sumber
 * ketiga (L7): hanya baris `hierarki='perkap' AND status='sah'` yang boleh dibaca pengisi lewat hak `perkap.*`, diputus di
 * SQL. Perkap Sah terkunci (tidak bisa diubah atau dihapus), jadi yang menguncinya FOR UPDATE langsung berhenti 409 tanpa
 * mengunci baris lain: urutan kunci di atas tetap bebas deadlock. Perkap tidak bisa merujuk dirinya (L8, + CHECK 088).
 */

export const MAKS_RUJUKAN = 30
export const MAKS_TEKS_RUJUKAN = 500
/** Batas kolom lama `rujukan` (CHECK 080); tulisan ulang J12 dipotong (R1). */
const MAKS_TEKS_LAMA = 4000
const MAKS_KATA_CARI = 8
const HASIL_PER_SUMBER = 10

/** Sumber peraturan arsip (R5H41/R5H43): judul + tentang + soft delete. */
function sumberPeraturan(J, kolom, label) {
  return Object.freeze({
    T: J.T, kolom, label, argHak: J.argHak,
    judul: (a) => `${a}.judul`,
    /** Boleh disalin / dicari. */
    aktif: (a) => `${a}.dihapus_at IS NULL`,
    /** Syarat JOIN detail (yang terhapus tetap di-JOIN untuk tanda sumberDihapus). */
    cocok: () => 'TRUE',
    dihapus: (a) => `${a}.dihapus_at IS NOT NULL`,
    urut: (a) => `${a}.updated_at DESC, ${a}.id`,
  })
}

/**
 * Sumber arsip. Nama tabel, kolom, dan potongan SQL hanya dari konstanta ini, tidak pernah dari masukan. Urutan entri =
 * urutan bagian UNION di cari.
 */
export const SUMBER = Object.freeze({
  perpol: sumberPeraturan(JENIS_PERPOL, 'perpol_id', 'Perpol'),
  dokumen_hukum: sumberPeraturan(JENIS_DOKUMEN_HUKUM, 'dokumen_hukum_id', 'Dokumen Hukum'),
  // R5H45 L7: Perkap Sah. Judul salinan disusun dari nomor + tahun (wajib terisi saat Sah, CHECK sah_nomor 080).
  perkap: Object.freeze({
    T: 'sdl_binfung_perkasatfung', kolom: 'perkap_id', label: 'Perkap', argHak: MENU.perkap.argHak,
    judul: (a) => `('Perkap No. ' || ${a}.nomor || ' Tahun ' || ${a}.tahun)`,
    aktif: (a) => `${a}.hierarki='perkap' AND ${a}.status='sah'`,
    cocok: (a) => `${a}.hierarki='perkap' AND ${a}.status='sah'`,
    // Perkap Sah tidak bisa dihapus; dihitung generik (R8).
    dihapus: () => 'FALSE',
    urut: (a) => `${a}.disahkan_at DESC, ${a}.id`,
  }),
})
const LABEL_TEKS = 'Diketik sendiri'

const galatTidakDitemukan = () => new HttpError(400, 'rujukan_tidak_ditemukan')
const galatGanda = () => new HttpError(400, 'rujukan_ganda')

function objekPolos(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype
}

function uuid(v) {
  if (typeof v !== 'string' || !UUID_RE.test(v)) throw new HttpError(400, 'invalid_input')
  return v.toLowerCase()
}

/**
 * Validator murni body `rujukan` (J1, J11). Hasil: [{jenis:'teks',teks} | {jenis:'arsip',sumber,id} | {jenis:'butir',id}].
 * `{butir}` hanya di PUT (R2). Bentuk lain, kunci asing, > 30 butir, atau teks di luar 1–500 satu baris → 400.
 */
export function bacaDaftarRujukan(v, { bolehButir = false } = {}) {
  if (!Array.isArray(v) || v.length > MAKS_RUJUKAN) throw new HttpError(400, 'invalid_input')
  const hasil = []
  const kunci = new Set()
  for (const x of v) {
    if (!objekPolos(x)) throw new HttpError(400, 'invalid_input')
    const k = Object.keys(x).sort().join(',')
    let b
    if (k === 'teks') b = { jenis: 'teks', teks: teks(x.teks, 1, MAKS_TEKS_RUJUKAN) }
    else if (k === 'id,sumber') {
      if (typeof x.sumber !== 'string' || !Object.hasOwn(SUMBER, x.sumber)) throw new HttpError(400, 'invalid_input')
      b = { jenis: 'arsip', sumber: x.sumber, id: uuid(x.id) }
    } else if (k === 'butir' && bolehButir) b = { jenis: 'butir', id: uuid(x.butir) }
    else throw new HttpError(400, 'invalid_input')
    if (b.jenis !== 'teks') {
      const kk = b.jenis === 'arsip' ? `${b.sumber}:${b.id}` : `butir:${b.id}`
      if (kunci.has(kk)) throw galatGanda()
      kunci.add(kk)
    }
    hasil.push(b)
  }
  return hasil
}

/** Butir yang tersimpan, urut tampil. Dipanggil di bawah kunci dokumen. */
export async function bacaButir(c, perkasatfungId) {
  const r = await c.query(
    `SELECT id::text,sumber,teks,perpol_id::text,dokumen_hukum_id::text,perkap_id::text,judul_salin,tentang_salin,created_by::text,created_at
       FROM sdl_binfung_perkasatfung_rujukan WHERE perkasatfung_id=$1::uuid ORDER BY urutan`, [perkasatfungId])
  return r.rows.map((x) => ({
    id: x.id, sumber: x.sumber, teks: x.teks, sumberId: x.perpol_id ?? x.dokumen_hukum_id ?? x.perkap_id ?? null,
    judul: x.judul_salin, tentang: x.tentang_salin, createdBy: x.created_by, createdAt: x.created_at,
  }))
}

/**
 * Ubah daftar tervalidasi menjadi butir siap tulis (J4). `{butir}` harus ada di `lama` (milik dokumen ini, R2).
 * `{sumber,id}` disalin dari sumber yang belum dihapus DAN boleh dibaca aktor, diputus di SQL (FOR SHARE: salinan =
 * keadaan saat commit). Satu kode galat untuk tidak ada / terhapus / tidak berhak.
 */
export async function siapkanDaftar(c, actor, daftar, lama = [], { diriId = null } = {}) {
  const perSumber = new Map()
  for (const b of daftar) {
    if (b.jenis !== 'arsip') continue
    if (!perSumber.has(b.sumber)) perSumber.set(b.sumber, [])
    perSumber.get(b.sumber).push(b.id)
  }
  const salinan = new Map()
  for (const [sumber, ids] of perSumber) {
    const S = SUMBER[sumber]
    // L8: dokumen yang sedang diedit tidak bisa menjadi sumbernya sendiri (lapis kode; CHECK 088 lapis DB).
    const diri = diriId === null ? '' : ' AND d.id <> $4::uuid'
    const r = await c.query(
      `SELECT d.id::text,${S.judul('d')} AS judul,d.tentang FROM ${S.T} d
        WHERE d.id = ANY($1::uuid[]) AND ${S.aktif('d')} AND ${hakBaca('$2', '$3')}${diri}
        ORDER BY d.id FOR SHARE OF d`, [ids, ...S.argHak(actor), ...(diriId === null ? [] : [diriId])])
    if (r.rowCount !== ids.length) throw galatTidakDitemukan()
    for (const x of r.rows) salinan.set(`${sumber}:${x.id}`, x)
  }
  const lamaPerId = new Map(lama.map((x) => [x.id, x]))
  const hasil = []
  const sumberDipakai = new Set()
  for (const b of daftar) {
    let x
    if (b.jenis === 'teks') x = { sumber: 'teks', teks: b.teks, sumberId: null, judul: null, tentang: null }
    else if (b.jenis === 'butir') {
      const l = lamaPerId.get(b.id)
      if (!l) throw galatTidakDitemukan()
      x = { ...l }
    } else {
      const s = salinan.get(`${b.sumber}:${b.id}`)
      x = { sumber: b.sumber, teks: null, sumberId: b.id, judul: s.judul, tentang: s.tentang }
    }
    if (x.sumber !== 'teks') {
      const kk = `${x.sumber}:${x.sumberId}`
      if (sumberDipakai.has(kk)) throw galatGanda()
      sumberDipakai.add(kk)
    }
    hasil.push(x)
  }
  return hasil
}

/** Label satu butir untuk riwayat dan kolom lama. */
function labelButir(b, { lengkap = false } = {}) {
  if (b.sumber === 'teks') return b.teks.replace(/\s+/g, ' ')
  return lengkap ? `${b.judul} tentang ${b.tentang}` : b.judul
}

/** J12/R1/R11: isi kolom lama `rujukan` — satu butir per baris, ≤ 4000 karakter; null bila kosong. */
export function teksLama(daftar) {
  const s = daftar.map((b) => (b.sumber === 'teks' ? b.teks : labelButir(b, { lengkap: true }))).join('\n')
  if (s === '') return null
  const t = [...s]
  return t.length <= MAKS_TEKS_LAMA ? s : `${t.slice(0, MAKS_TEKS_LAMA - 1).join('')}…`
}

function bernomor(daftar) {
  return daftar.map((b, i) => `${i + 1}. ${labelButir(b, { lengkap: true })}`).join('\n')
}

/**
 * J9: perbedaan dua daftar. Identitas butir = id tersimpan; butir baru (tanpa id) selalu "ditambahkan", termasuk sumber
 * yang dipilih ulang (R3: lama "dihapus" + baru "ditambahkan"). `urutan` = urutan relatif butir yang dipertahankan berubah.
 */
export function diffRujukan(lama, baru) {
  const idBaru = new Set(baru.filter((b) => b.id).map((b) => b.id))
  const dihapus = lama.filter((l) => !idBaru.has(l.id))
  const ditambah = baru.filter((b) => !b.id)
  const tetapLama = lama.filter((l) => idBaru.has(l.id)).map((l) => l.id)
  const tetapBaru = baru.filter((b) => b.id).map((b) => b.id)
  const urutan = tetapLama.some((id, i) => id !== tetapBaru[i])
  return { dihapus, ditambah, urutan, berubah: dihapus.length > 0 || ditambah.length > 0 || urutan }
}

/** Hapus lalu tulis ulang seluruh daftar (butir yang dipertahankan memakai id/pembuat/waktu aslinya). */
export async function tulisDaftar(c, perkasatfungId, daftar, actor) {
  await c.query('DELETE FROM sdl_binfung_perkasatfung_rujukan WHERE perkasatfung_id=$1::uuid', [perkasatfungId])
  for (const [i, b] of daftar.entries()) {
    await c.query(
      `INSERT INTO sdl_binfung_perkasatfung_rujukan(id,perkasatfung_id,urutan,sumber,teks,perpol_id,dokumen_hukum_id,perkap_id,
                                                    judul_salin,tentang_salin,created_by,created_at)
       VALUES(COALESCE($1::uuid, gen_random_uuid()),$2::uuid,$3,$4,$5,$6::uuid,$7::uuid,$8::uuid,$9,$10,$11,COALESCE($12::timestamptz, now()))`,
      [b.id ?? null, perkasatfungId, i + 1, b.sumber, b.teks, b.sumber === 'perpol' ? b.sumberId : null,
        b.sumber === 'dokumen_hukum' ? b.sumberId : null, b.sumber === 'perkap' ? b.sumberId : null,
        b.judul, b.tentang, b.createdBy ?? actor, b.createdAt ?? null])
  }
}

const MAKS_RINGKASAN = 300

/**
 * J9/R10/R12, review R5H44 D4: SATU baris riwayat per simpan (bukan per butir), agar satu simpan tidak menulis sampai
 * 61 baris. Ringkasan menyebut butir yang dihapus/ditambahkan (dipotong ≤ 300 karakter); daftar bernomor lama/baru
 * lengkap selalu ada di `detail`. Satu perubahan tetap berbunyi "Rujukan ditambahkan: X" / "Rujukan dihapus: X".
 */
export function ringkasanRujukan(d) {
  const bagian = []
  if (d.dihapus.length) bagian.push(`dihapus: ${d.dihapus.map((b) => labelButir(b)).join('; ')}`)
  if (d.ditambah.length) bagian.push(`ditambahkan: ${d.ditambah.map((b) => labelButir(b)).join('; ')}`)
  const s = bagian.length === 0 ? 'Urutan rujukan diubah' : `Rujukan ${bagian.join(' · ')}${d.urutan ? ' · urutan diubah' : ''}`
  const t = [...s]
  return t.length <= MAKS_RINGKASAN ? s : `${t.slice(0, MAKS_RINGKASAN - 1).join('')}…`
}

export async function catatRiwayatRujukan(c, perkasatfungId, lama, baru, d, actor) {
  await riwayat(c, perkasatfungId, 'ubah', ringkasanRujukan(d), actor,
    { detail: { rujukan: { lama: bernomor(lama) || null, baru: bernomor(baru) || null } } })
}

/** Audit tanpa teks bebas: hanya hitungan (R13 kontrak). */
export function metaAudit(daftar) {
  const sumber = { teks: 0, perpol: 0, dokumen_hukum: 0, perkap: 0 }
  for (const b of daftar) sumber[b.sumber] += 1
  return { jumlah: daftar.length, sumber }
}

/**
 * Daftar butir untuk respons (J5, J6). Hak baca tiap menu sumber dihitung di CTE; JOIN ke sumber hanya terjadi bila hak
 * itu ada, sehingga id, judul terkini, dan status hapus sumber tidak keluar dari database bagi pembaca tanpa hak.
 */
export async function muatRujukan(c, perkasatfungId, actor) {
  const ents = Object.values(SUMBER)
  const args = [perkasatfungId, String(actor)]
  const hak = ents.map((S, i) => { args.push(S.argHak(actor)[1]); return `${hakBaca('$2', `$${args.length}`)} AS h${i}` })
  const join = ents.map((S, i) => `LEFT JOIN ${S.T} s${i} ON hak.h${i} AND s${i}.id=b.${S.kolom} AND ${S.cocok(`s${i}`)}`)
  const pilih = (f) => `CASE ${ents.map((S, i) => `WHEN s${i}.id IS NOT NULL THEN ${f(S, `s${i}`)}`).join(' ')} END`
  const r = await c.query(
    `WITH hak AS (SELECT ${hak.join(', ')})
     SELECT b.id::text,b.urutan,b.sumber,b.teks,b.judul_salin,b.tentang_salin,
            ${pilih((S, a) => `${a}.id::text`)} AS s_id, ${pilih((S, a) => S.judul(a))} AS s_judul,
            ${pilih((S, a) => `${a}.tentang`)} AS s_tentang, ${pilih((S, a) => S.dihapus(a))} AS s_dihapus
       FROM sdl_binfung_perkasatfung_rujukan b
      CROSS JOIN hak
      ${join.join('\n      ')}
      WHERE b.perkasatfung_id=$1::uuid
      ORDER BY b.urutan`, args)
  return r.rows.map((x) => {
    const arsip = x.sumber !== 'teks'
    const out = {
      id: x.id, urutan: x.urutan, sumber: x.sumber, sumberLabel: arsip ? SUMBER[x.sumber].label : LABEL_TEKS,
      teks: x.teks ?? '', judul: x.judul_salin ?? '', tentang: x.tentang_salin ?? '',
    }
    if (arsip && x.s_id !== null) {
      out.sumberDihapus = x.s_dihapus
      out.berubah = !x.s_dihapus && (x.s_judul !== x.judul_salin || x.s_tentang !== x.tentang_salin)
      if (!x.s_dihapus) out.tautan = { id: x.s_id }
    }
    return out
  })
}

function escapeLike(s) {
  return s.replace(/[\\%_]/g, (m) => `\\${m}`)
}

/* ------------------------------------------------------------------------------------- rute */

export function pasangRuteRujukan(router, { pool, need, json, dok }) {
  const { M, ambilDok, audit, kunciDok } = dok
  const P = M.P
  /** J2/R9: cari lintas sumber per kata; tiap sumber hanya bila pengisi boleh membacanya (di SQL). */
  router.get('/rujukan/cari', handle(async (req, res) => {
    await need(req, P.manage)
    for (const k of Object.keys(req.query)) {
      if (k !== 'q' || typeof req.query[k] !== 'string') throw new HttpError(400, 'invalid_input')
    }
    const q = teks(req.query.q ?? '', 2, 100)
    const kata = q.split(/\s+/).filter(Boolean).slice(0, MAKS_KATA_CARI)
    const args = [String(req.actor)]
    const pola = kata.map((k) => { args.push(`%${escapeLike(k)}%`); return `$${args.length}` })
    const bagian = Object.entries(SUMBER).map(([kode, S]) => {
      args.push(S.argHak(req.actor)[1])
      const hak = hakBaca('$1', `$${args.length}`)
      const cocok = pola.map((p) => `(${S.judul('d')} || ' ' || d.tentang) ILIKE ${p}`).join(' AND ')
      return `(SELECT '${kode}'::text AS sumber,d.id::text,${S.judul('d')} AS judul,d.tentang FROM ${S.T} d
                WHERE ${S.aktif('d')} AND ${hak} AND ${cocok}
                ORDER BY ${S.urut('d')} LIMIT ${HASIL_PER_SUMBER})`
    })
    const rows = (await pool.query(bagian.join(' UNION ALL '), args)).rows
    respond(res, 200, {
      items: rows.map((x) => ({ sumber: x.sumber, sumberLabel: SUMBER[x.sumber].label, id: x.id, judul: x.judul, tentang: x.tentang })),
    })
  }))

  /** J1/J8/J9: ganti seluruh daftar. Sah → 409; tanpa perubahan → tanpa riwayat dan version tetap. */
  router.put('/:id/rujukan', json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, ['rujukan', 'version'])
    const version = versiBody(b.version)
    const daftar = bacaDaftarRujukan(b.rujukan, { bolehButir: true })
    const item = await withTransaction(pool, async (c) => {
      await kunciDok(c, id, { version })
      const lama = await bacaButir(c, id)
      const baru = await siapkanDaftar(c, req.actor, daftar, lama, { diriId: id })
      const d = diffRujukan(lama, baru)
      if (!d.berubah) return ambilDok(c, id, req.actor)
      await tulisDaftar(c, id, baru, req.actor)
      const u = await c.query(
        `UPDATE sdl_binfung_perkasatfung SET rujukan=$2,updated_by=$3,updated_at=now(),version=version+1
          WHERE id=$1::uuid AND hierarki=$5 AND status<>'sah' AND version=$4`, [id, teksLama(baru), req.actor, version, M.hierarki])
      if (u.rowCount !== 1) throw new HttpError(409, 'perkasatfung_sah')
      await catatRiwayatRujukan(c, id, lama, baru, d, req.actor)
      await audit(c, req.actor, 'rujukan.update', id, { ...metaAudit(baru), version: version + 1 })
      return ambilDok(c, id, req.actor)
    })
    respond(res, 200, { item })
  }))
}
