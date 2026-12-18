import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { BODY_LIMITS, parsePayload, rawBody } from '../../http/payload.js'
import { OPSI_DROPDOWN, gantiNamaSql, hitungGantiSql, opsiDropdownInUse } from './opsi-dropdown.js'
import { SURAT_OPSI, suratOpsiInUse } from './surat-opsi.js'

/**
 * Pengelolaan master data persuratan oleh Superadmin, port dari
 * apps/backend/internal/unitwork/master_data.go.
 *
 * Himpunan yang dikelola (R5H2 menambah yang ketiga, disposisi):
 *
 *   jenis-surat  -> sdl_surat_jenis       (ND = Nota Dinas, dst.)
 *   kode-arsip   -> sdl_surat_kode_arsip  (HUM.1.2. = BUKU TAMU, dst.)
 *   disposisi    -> sdl_disposisi_opsi    (MONITOR = Monitor, dst.)
 *
 * Derajat dan klasifikasi TIDAK ada di sini, atas keputusan pemilik sistem dan
 * dengan alasan berbeda untuk masing-masing. Derajat terikat CHECK constraint
 * di `sdl_urmin_incoming` (migrasi 034), sehingga "bisa dikelola" hanya akan
 * jadi ilusi: menambah nilai ketiga tetap menuntut migrasi. Klasifikasi lebih
 * serius — ia yang dibaca permit() untuk memutuskan siapa boleh membuka
 * dokumen, jadi menjadikannya data yang bisa disunting berarti satu salah klik
 * di Settings menggeser hak akses di empat unit sekaligus.
 */

/**
 * Padanan registryUse (master_data.go): kode jenis surat dan kode arsip
 * tersimpan sebagai teks di JSONB surat.
 */
function registryUse(field) {
  return `SELECT EXISTS(SELECT 1 FROM sdl_urmin_registry WHERE deleted_at IS NULL AND fields->>'${field}'=$1)`
}

/**
 * inUseSQL: query EXISTS satu parameter ($1 = kode), padanan masterSet.inUseSQL
 * (R5H2 menggantikan usedAs). Nilainya konstanta di sini, tidak pernah berasal
 * dari request. Dibaca dengan rowMode 'array' karena kolomnya tidak beralias,
 * sama persis dengan Go.
 */
const SETS = {
  'jenis-surat': {
    table: 'sdl_surat_jenis',
    codeRe: /^[A-Z0-9][A-Z0-9/-]{0,11}$/,
    nameMax: 120,
    inUseSQL: registryUse('jenisSurat'),
  },
  'kode-arsip': {
    table: 'sdl_surat_kode_arsip',
    codeRe: /^[A-Z]{2,5}(\.[0-9]+)+\.$/,
    nameMax: 250,
    inUseSQL: registryUse('kodeArsip'),
  },
  // R5H2: pilihan centang "Disposisi Kabagrenmin" pada arahan (migrasi 041).
  // Kodenya tersimpan di larik `dispositions` dalam JSONB `sheet`. Hanya arahan
  // TERKIRIM yang menahan penghapusan: draf yang ditinggalkan tidak boleh
  // mengunci opsi selamanya (padanan master_data.go).
  disposisi: {
    table: 'sdl_disposisi_opsi',
    codeRe: /^[A-Z][A-Z0-9_]{1,23}$/,
    nameMax: 120,
    inUseSQL: `SELECT EXISTS(SELECT 1 FROM sdl_leadership_directives WHERE sheet->'dispositions' ? $1)`,
  },
}

// R5H3: enam pilihan dropdown Surat Keluar, padanan init() di surat_opsi.go.
// noComma: nama di daftar pilih-banyak tidak boleh memuat koma.
for (const o of SURAT_OPSI) {
  SETS[o.set] = { table: o.table, codeRe: /^[A-Z][A-Z0-9_]{1,23}$/, nameMax: 120, inUseSQL: suratOpsiInUse(o), noComma: o.multi }
}

// R5H8: sepuluh pilihan dropdown umum (migrasi 047). Berbagi SATU tabel,
// dibedakan `scope` (= set_key); setiap query di bawah menambahkan
// `AND set_key=...` untuk himpunan berskop. EXPRESS SAJA.
for (const o of OPSI_DROPDOWN) {
  // R5H56 R5: `nameMax` per set (lebar kolom personel); bawaan 120 = CHECK name 047.
  // R5H57: `berantai`/`pakai` (ganti nama ikut mengganti data, K3/K10) dan `huruf` (Jenis Kendaraan HURUF BESAR, K9).
  SETS[o.set] = {
    table: 'sdl_opsi_dropdown', scope: o.set, codeRe: /^[A-Z][A-Z0-9_]{1,23}$/, nameMax: o.nameMax ?? 120, inUseSQL: opsiDropdownInUse(o),
    noComma: Boolean(o.multi), berantai: Boolean(o.berantai), pakai: o.pakai ?? [], huruf: o.huruf ?? '',
  }
}

/** R5H57 K10/R5: batas baris yang ikut diganti nama dalam satu PATCH (lebih -> 409, tanpa perubahan apa pun). */
export const MAKS_BERANTAI = 10000
class Ditolak extends Error {
  constructor(code) { super(code); this.kode = code }
}

// R5H56 K11: karakter kendali, format tak terlihat (zero-width, pembalik arah U+202E, soft hyphen), dan surrogate
// tunggal ditolak di nama SEMUA set — supaya dua pilihan tidak tampil sama padahal berbeda, atau tampil terbalik.
// Pengecualian: BOM (U+FEFF) sudah dibuang perapatan spasi (`\s` JavaScript mencakupnya) sebelum pemeriksaan ini -> nama
// tersimpan tanpa BOM, bukan 400 (dokumen R5H56 § Menyimpang dari rencana).
// eslint-disable-next-line no-control-regex
const NAMA_TERLARANG = /[\u0000-\u001F\u007F-\u009F]|\p{Cf}/u
export const namaTerlarang = (name) => NAMA_TERLARANG.test(name) || !name.isWellFormed()
/** Untuk test: batas nama set (undefined bila set tidak dikenal). */
export const nameMaxSet = (key) => (Object.hasOwn(SETS, key) ? SETS[key].nameMax : undefined)

/**
 * R5H56 K12: jejak audit perubahan Master Data (sebelumnya tidak ada). Metadata hanya {set, code} — tanpa nama.
 * Ditulis di transaksi yang sama dengan perubahannya.
 */
async function audit(c, actor, event, set, code, jumlah) {
  // R5H57 K10: ganti nama berantai menambah `jumlah` (baris data yang ikut diganti) — tetap tanpa nama lama/baru.
  const meta = jumlah === undefined ? { set, code } : { set, code, jumlah }
  await c.query('INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
    [actor, `master_data.${event}`, 'master_data', `${set}:${code}`, meta])
}

/** Padanan kodeArsipParts (master_data.go). "HUM.1.2." -> ["HUM", 2] */
function kodeArsipParts(code) {
  const parts = code.replace(/\.$/, '').split('.')
  return [parts[0], parts.slice(1).filter(Boolean).length]
}

function deny(res, status, code) {
  res.set('Cache-Control', 'no-store')
  res.status(status).json({ error: code })
}

function pickSet(req, res) {
  // R5H56 (x34): hanya kunci milik SETS sendiri — `__proto__`/`constructor` dulu jatuh ke Object.prototype → 500.
  const set = Object.hasOwn(SETS, req.params.set) ? SETS[req.params.set] : undefined
  if (!set) {
    deny(res, 404, 'not_found')
    return undefined
  }
  return set
}

/**
 * Validasi payload {code,name}. Mengembalikan undefined kalau sudah menjawab.
 *
 * `code` dinormalkan ke huruf besar dan `name` dirapatkan spasinya sebelum
 * diperiksa, supaya "  Nota   Dinas " dan "Nota Dinas" tidak menjadi dua baris
 * yang berbeda.
 */
function readBody(req, res, set) {
  // parsePayload sekaligus menolak field asing, padanan DisallowUnknownFields
  // di Go. Tanpa itu, salah ketik nama field akan diam-diam diabaikan.
  const payload = parsePayload(req, ['code', 'name'])
  if (!payload.ok) {
    deny(res, 400, 'invalid_request')
    return undefined
  }
  const raw = payload.value
  const code = String(raw.code ?? '').trim().toUpperCase()
  let name = String(raw.name ?? '').split(/\s+/).filter(Boolean).join(' ')
  if (set.huruf === 'besar') name = name.toUpperCase() // R5H57 K9; panjang diperiksa sesudahnya
  if (!set.codeRe.test(code)) {
    deny(res, 400, 'invalid_code')
    return undefined
  }
  const n = [...name].length
  if (n < 2 || n > set.nameMax || (set.noComma && name.includes(',')) || namaTerlarang(name)) {
    deny(res, 400, 'invalid_name')
    return undefined
  }
  return { code, name }
}

export function createMasterDataRouter({ pool }) {
  const router = Router()
  // 4096 B, batas yang sama dengan readPayload di Go (master_data.go).
  const json = rawBody(BODY_LIMITS.AUTH)

  const handle = (fn) => async (req, res, next) => {
    try { await fn(req, res) } catch (error) { next(error) }
  }

  router.get('/master/:set', handle(async (req, res) => {
    const set = pickSet(req, res)
    if (!set) return
    const q = String(req.query.q ?? '').trim()
    if ([...q].length > 100) {
      deny(res, 400, 'invalid_search')
      return
    }
    let rows
    try {
      const result = set.scope
        ? await pool.query(
          `SELECT code,name FROM sdl_opsi_dropdown
            WHERE set_key=$2 AND ($1='' OR name ILIKE '%'||$1||'%' OR code ILIKE '%'||$1||'%')
            ORDER BY seq LIMIT 201`,
          [q, set.scope],
        )
        : await pool.query(
          `SELECT code,name FROM ${set.table}
            WHERE ($1='' OR name ILIKE '%'||$1||'%' OR code ILIKE '%'||$1||'%')
            ORDER BY code LIMIT 201`,
          [q],
        )
      rows = result.rows
    } catch {
      deny(res, 503, 'database_unavailable')
      return
    }
    const limited = rows.length > 200
    const items = (limited ? rows.slice(0, 200) : rows).map((r) => ({ code: r.code, name: r.name }))
    res.set('Cache-Control', 'no-store')
    res.status(200).json({ items, limited })
  }))

  router.post('/master/:set', json, handle(async (req, res) => {
    const set = pickSet(req, res)
    if (!set) return
    const v = readBody(req, res, set)
    if (!v) return
    try {
      await withTransaction(pool, async (c) => {
        if (set.table === 'sdl_surat_kode_arsip') {
          // prefix dan depth diturunkan dari kodenya, bukan diminta ke pemanggil:
          // keduanya selalu bisa dihitung, dan memintanya hanya membuka peluang
          // mereka tidak cocok dengan kodenya.
          const [prefix, depth] = kodeArsipParts(v.code)
          await c.query(
            'INSERT INTO sdl_surat_kode_arsip(code,name,prefix,depth) VALUES($1,$2,$3,$4)',
            [v.code, v.name, prefix, depth],
          )
        } else if (set.scope) {
          await c.query('INSERT INTO sdl_opsi_dropdown(set_key,code,name) VALUES($3,$1,$2)', [v.code, v.name, set.scope])
        } else {
          await c.query(`INSERT INTO ${set.table}(code,name) VALUES($1,$2)`, [v.code, v.name])
        }
        await audit(c, req.actor, 'create', req.params.set, v.code)
      })
    } catch (error) {
      if (error?.code === '23505') { deny(res, 409, 'duplicate'); return }
      deny(res, 503, 'database_unavailable')
      return
    }
    res.set('Cache-Control', 'no-store')
    res.status(201).json(v)
  }))

  router.patch('/master/:set/:code', json, handle(async (req, res) => {
    const set = pickSet(req, res)
    if (!set) return
    const code = String(req.params.code ?? '').trim().toUpperCase()
    if (!set.codeRe.test(code)) {
      deny(res, 404, 'not_found')
      return
    }
    const v = readBody(req, res, set)
    if (!v) return
    // Kodenya tidak bisa diubah lewat PATCH; ia kunci primer dan sudah
    // tercetak di nomor surat yang terlanjur terbit. Mengganti nama cukup.
    if (v.code !== code) {
      deny(res, 400, 'code_immutable')
      return
    }
    let found
    let diperbarui
    try {
      found = await withTransaction(pool, async (c) => {
        if (set.berantai) {
          // Review R5H57 D5: batas waktu kunci dipasang SEBELUM kunci pertama, supaya PATCH tidak menunggu tanpa batas di
          // belakang impor/transaksi panjang yang memegang FOR SHARE (habis waktu -> 503).
          await c.query("SET LOCAL lock_timeout = '5s'")
          await c.query("SET LOCAL statement_timeout = '15s'")
          // R5H57 K3/K10/K17: kunci pilihan dulu (urutan pilihan -> baris), lalu nama, lalu data yang memakai nama lama.
          const lama = (await c.query('SELECT name FROM sdl_opsi_dropdown WHERE code=$1 AND set_key=$2 FOR UPDATE', [code, set.scope])).rows[0]
          if (!lama) return false
          await c.query('UPDATE sdl_opsi_dropdown SET name=$2,updated_at=now() WHERE code=$1 AND set_key=$3', [code, v.name, set.scope])
          diperbarui = 0
          if (lama.name !== v.name) {
            let n = 0
            for (const p of set.pakai) n += (await c.query(hitungGantiSql(p), [v.name, lama.name])).rows[0].n
            if (n > MAKS_BERANTAI) throw new Ditolak('terlalu_banyak_dipakai')
            for (const p of set.pakai) diperbarui += (await c.query(gantiNamaSql(p), [v.name, lama.name])).rowCount ?? 0
          }
          await audit(c, req.actor, 'update', req.params.set, code, diperbarui)
          return true
        }
        const result = set.table === 'sdl_surat_kode_arsip'
          ? await c.query('UPDATE sdl_surat_kode_arsip SET name=$2 WHERE code=$1', [code, v.name])
          : set.scope
            ? await c.query('UPDATE sdl_opsi_dropdown SET name=$2,updated_at=now() WHERE code=$1 AND set_key=$3', [code, v.name, set.scope])
            : await c.query(`UPDATE ${set.table} SET name=$2,updated_at=now() WHERE code=$1`, [code, v.name])
        if ((result.rowCount ?? 0) !== 1) return false
        await audit(c, req.actor, 'update', req.params.set, code)
        return true
      })
    } catch (error) {
      if (error instanceof Ditolak) { deny(res, 409, error.kode); return }
      if (error?.code === '23505') { deny(res, 409, 'duplicate'); return }
      deny(res, 503, 'database_unavailable')
      return
    }
    if (!found) {
      deny(res, 404, 'not_found')
      return
    }
    res.set('Cache-Control', 'no-store')
    // R5H57: set berantai menambah `diperbarui` (jumlah baris data yang ikut diganti nama).
    res.status(200).json(set.berantai ? { code, name: v.name, diperbarui } : { code, name: v.name })
  }))

  router.delete('/master/:set/:code', handle(async (req, res) => {
    const set = pickSet(req, res)
    if (!set) return
    const code = String(req.params.code ?? '').trim().toUpperCase()
    if (!set.codeRe.test(code)) {
      deny(res, 404, 'not_found')
      return
    }
    let hasil
    try {
      hasil = await withTransaction(pool, async (c) => {
        // Tidak ada foreign key dari surat ke master ini — kodenya tersimpan
        // sebagai teks di JSONB. Penghapusan karena itu tidak merusak surat yang
        // sudah ada, TAPI membuat kodenya yatim: tercetak di nomor surat tanpa
        // keterangan apa pun di master. Ditolak selama masih terpakai.
        // R5H57 K17: kunci pilihan sebelum cek dipakai — formulir yang mencari pilihan FOR SHARE menunggu, jadi tidak ada
        // data yang tersimpan dengan nama yang barusan dihapus (Catatan review R5H56).
        if (set.scope && (await c.query('SELECT 1 FROM sdl_opsi_dropdown WHERE code=$1 AND set_key=$2 FOR UPDATE', [code, set.scope])).rowCount !== 1) return 'not_found'
        const used = await c.query({ text: set.inUseSQL, values: [code], rowMode: 'array' })
        if (used.rows[0][0] === true) return 'code_in_use'
        const result = set.scope
          ? await c.query('DELETE FROM sdl_opsi_dropdown WHERE code=$1 AND set_key=$2', [code, set.scope])
          : await c.query(`DELETE FROM ${set.table} WHERE code=$1`, [code])
        if ((result.rowCount ?? 0) !== 1) return 'not_found'
        await audit(c, req.actor, 'delete', req.params.set, code)
        return 'ok'
      })
    } catch {
      deny(res, 503, 'database_unavailable')
      return
    }
    if (hasil === 'code_in_use') { deny(res, 409, 'code_in_use'); return }
    if (hasil === 'not_found') { deny(res, 404, 'not_found'); return }
    res.set('Cache-Control', 'no-store')
    res.status(200).json({ deleted: true })
  }))

  return router
}
