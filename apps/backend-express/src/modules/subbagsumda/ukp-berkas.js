import { withTransaction } from '../../db.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { POLRI_SQL } from './satyalancana.js'
import { bacaTerkunci, prediksiBintaraDaftar, prediksiDaftar } from './ukp.js'
import { PANGKAT_BINTARA, PANGKAT_UKP, STATUS_BERKAS, daftarBerkas, golonganUkp, periodeBerikut, periodeSah } from './ukp-aturan.js'
import { HARI_INI, HttpError, body, idParam, teks } from './umum.js'

/**
 * R5H42 K5/K7: daftar periksa berkas UKP per calon per periode (migrasi 085). Tanpa unggah berkas (SIPP tetap
 * sumbernya), tanpa alur persetujuan, tanpa permission baru.
 *
 *   GET /api/v1/subbagsumda/ukp/berkas?periode=&golongan=&kelengkapan=&q=&page=&size=   R
 *   GET /api/v1/subbagsumda/ukp/berkas/:personelId?periode=                             R
 *   PUT /api/v1/subbagsumda/ukp/berkas/:personelId?periode=  {items:[{kode,status,catatan?}], version}
 *                                                            U, diperiksa SEBELUM body dibaca; tanpa R → hanya {version} (R19)
 *
 * OTORISASI: pola R5H27/R5H34 (permit → PERMIT_SQL, keputusan di SQL sebelum data dibaca). Master Personel tidak punya
 * visibilitas per baris (R5H27 K2). Saringan golongan (pangkat), q, Polri Aktif (calon prediksi), terarsip, dan periode ada
 * di WHERE; di JS hanya pencocokan tanggal prediksi dan `kelengkapan` (filter tampilan, sama seperti R5H34). BILA KELAK ada
 * visibilitas per baris, predikatnya WAJIB masuk WHERE.
 * Checklist yang SUDAH dibuka untuk suatu periode tetap tampil dan tetap boleh diubah walau personelnya kemudian bukan calon
 * lagi (naik ke KOMBES, Tidak aktif, PNS), selama belum terarsip (review S2, pilihan a): daftar, CSV, dashboard, GET, dan PUT
 * memakai aturan yang sama.
 * DATA SENSITIF (K12): catatan tidak masuk audit, log, maupun galat; audit hanya {periode, golongan, kode[], version}.
 */

export const P_BERKAS = Object.freeze({ read: 'subbagsumda.personel.read', update: 'subbagsumda.personel.update' })
const KUERI_DAFTAR = new Set(['periode', 'golongan', 'kelengkapan', 'q', 'page', 'size'])
const UKURAN = new Set([5, 10, 50, 100])
const GOLONGAN = ['perwira', 'bintara']
const POLRI_AKTIF = `p.deleted_at IS NULL AND p.status='Aktif' AND ${POLRI_SQL('p')}`
const PANGKAT_CALON = [...PANGKAT_UKP, ...PANGKAT_BINTARA]
const MAKS_CATATAN = 200

/** Periode UKP berikutnya (pada atau setelah hari ini, WIB). */
export async function periodeIni(db) {
  return periodeBerikut((await db.query(`SELECT ${HARI_INI}::text AS d`)).rows[0].d)
}

/** `periode` kueri: kosong → bawaan; selainnya wajib 1 Jan / 1 Jul 2000–2100. */
async function periodeKueri(db, raw, { wajib = false } = {}) {
  if (raw === undefined || raw === '') {
    if (wajib) throw new HttpError(400, 'invalid_input')
    return periodeIni(db)
  }
  if (typeof raw !== 'string' || !periodeSah(raw)) throw new HttpError(400, 'invalid_input')
  return raw
}

/** Ringkasan status per butir: `kosong` = butir yang belum diisi; butir terkunci (p12 PAMEN) dihitung `tidakPerlu`. */
export function ringkasBerkas(pangkat, tersimpan) {
  const daftar = daftarBerkas(pangkat) ?? []
  const r = { ada: 0, belum: 0, tidakPerlu: 0, kosong: 0 }
  for (const b of daftar) {
    const s = b.terkunci ? 'tidak_perlu' : tersimpan.get(b.kode)
    if (s === 'ada') r.ada++
    else if (s === 'belum') r.belum++
    else if (s === 'tidak_perlu') r.tidakPerlu++
    else r.kosong++
  }
  return { ...r, lengkap: daftar.length > 0 && r.belum === 0 && r.kosong === 0 }
}

/**
 * Calon periode P (K7): perwira dengan tmtBerikutnya = P, bintara dengan tmtReguler = P atau tmtPercepatan = P, ditambah
 * personel yang checklist-nya sudah dibuka untuk P (`sumber: manual`). `terlewat` (R20): tanggal prediksi < P.
 * Dipakai daftar /berkas, ekspor ukp-berkas, dan kartu dashboard. Pemanggil menjalankannya di transaksi baca.
 */
export async function calonBerkas(c, periode, f = {}) {
  const perwira = f.golongan === 'bintara' ? [] : await prediksiDaftar(c, { q: f.q })
  const bintara = f.golongan === 'perwira' ? [] : await prediksiBintaraDaftar(c, { q: f.q })
  const calon = new Map()
  let terlewat = 0
  for (const p of perwira) {
    if (p.keterangan !== 'ok') continue
    if (p.tmtBerikutnya === periode) calon.set(p.id, { p, golongan: 'perwira', sumber: 'prediksi', tmtPrediksi: p.tmtBerikutnya })
    else if (p.tmtBerikutnya < periode) terlewat++
  }
  for (const p of bintara) {
    if (p.keterangan !== 'ok') continue
    const cocok = [p.tmtPercepatan, p.tmtReguler].find((t) => t === periode)
    if (cocok) calon.set(p.id, { p, golongan: 'bintara', sumber: 'prediksi', tmtPrediksi: cocok })
    else if ((p.tmtPercepatan ?? p.tmtReguler) < periode) terlewat++
  }
  // Checklist yang sudah ada untuk P (termasuk yang dibuka manual). Saringan golongan dan q tetap di WHERE.
  const args = [periode]
  const where = ['b.periode = $1', 'p.deleted_at IS NULL']
  if (f.golongan) { args.push(f.golongan); where.push(`b.golongan = $${args.length}`) }
  if (f.q) {
    args.push(`%${f.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`)
    where.push(`(p.nama ILIKE $${args.length} OR p.nrp ILIKE $${args.length} OR p.nip ILIKE $${args.length})`)
  }
  const tersimpan = (await c.query(
    `SELECT b.id::text, b.personel_id::text AS pid, b.golongan, b.pangkat AS pangkat_snap, b.version,
            p.nrp, p.nip, p.nama, p.pangkat, coalesce(rm.short_name, p.pangkat) AS pangkat_label, p.unit_kerja,
            coalesce(array_agg(i.kode || ':' || i.status) FILTER (WHERE i.kode IS NOT NULL), '{}') AS isi
       FROM sdl_sumda_ukp_berkas b
       JOIN sdl_sumda_personel p ON p.id = b.personel_id
       LEFT JOIN sdl_polri_rank_master rm ON rm.code = p.pangkat
       LEFT JOIN sdl_sumda_ukp_berkas_item i ON i.berkas_id = b.id
      WHERE ${where.join(' AND ')}
      GROUP BY b.id, p.id, rm.short_name`, args)).rows
  const simpan = new Map(tersimpan.map((r) => [r.pid, r]))
  for (const r of tersimpan) {
    if (calon.has(r.pid)) continue
    calon.set(r.pid, { p: { id: r.pid, nrp: r.nrp ?? '', nip: r.nip ?? '', nama: r.nama, pangkat: r.pangkat, pangkatLabel: r.pangkat_label,
      bagian: r.unit_kerja }, golongan: r.golongan, sumber: 'manual', tmtPrediksi: null })
  }
  const items = [...calon.values()].map(({ p, golongan, sumber, tmtPrediksi }) => {
    const s = simpan.get(p.id)
    const isi = new Map((s?.isi ?? []).map((x) => x.split(':')))
    return {
      personel: { id: p.id, nrp: p.nrp, nip: p.nip, nama: p.nama, pangkat: p.pangkat, pangkatLabel: p.pangkatLabel, bagian: p.bagian },
      golongan, sumber, tmtPrediksi, ringkas: ringkasBerkas(s?.pangkat_snap || p.pangkat, isi), berkasVersion: s?.version ?? 0,
    }
  }).sort((a, b) => a.golongan.localeCompare(b.golongan) || a.personel.nama.localeCompare(b.personel.nama, 'id') ||
    a.personel.id.localeCompare(b.personel.id))
  return { periode, items, terlewat }
}

/** Baris personel sasaran checklist. null bila tidak ada/terarsip. */
async function personelSasaran(c, id, kunci = false) {
  return (await c.query(
    `SELECT p.id::text, p.nrp, p.nip, p.nama, p.pangkat, coalesce(rm.short_name, p.pangkat) AS pangkat_label, p.unit_kerja,
            (${POLRI_AKTIF} AND p.pangkat = ANY($2)) AS calon
       FROM sdl_sumda_personel p LEFT JOIN sdl_polri_rank_master rm ON rm.code = p.pangkat
      WHERE p.id = $1::uuid AND p.deleted_at IS NULL${kunci ? ' FOR SHARE OF p' : ''}`, [id, PANGKAT_CALON])).rows[0] ?? null
}

async function detailBerkas(c, id, periode) {
  const p = await personelSasaran(c, id)
  if (!p) throw new HttpError(404, 'not_found')
  const b = (await c.query(
    'SELECT id::text, golongan, pangkat, version FROM sdl_sumda_ukp_berkas WHERE personel_id=$1::uuid AND periode=$2::date', [id, periode])).rows[0]
  if (!b && !p.calon) throw new HttpError(400, 'bukan_calon_ukp')
  const pangkat = b?.pangkat || p.pangkat
  const isi = new Map(b ? (await c.query('SELECT kode, status, catatan FROM sdl_sumda_ukp_berkas_item WHERE berkas_id=$1::uuid', [b.id])).rows
    .map((r) => [r.kode, r]) : [])
  const karier = (await c.query(
    `SELECT id::text, status FROM sdl_sumda_karier WHERE personel_id=$1::uuid AND jenis='UKP' ORDER BY created_at DESC, id LIMIT 10`, [id])).rows
  return {
    personel: { id: p.id, nrp: p.nrp ?? '', nip: p.nip ?? '', nama: p.nama, pangkat: p.pangkat, pangkatLabel: p.pangkat_label, bagian: p.unit_kerja },
    periode, golongan: b?.golongan ?? golonganUkp(p.pangkat), pangkat,
    items: (daftarBerkas(pangkat) ?? []).map((d) => ({ kode: d.kode, label: d.label, terkunci: d.terkunci,
      status: d.terkunci ? 'tidak_perlu' : (isi.get(d.kode)?.status ?? ''), catatan: isi.get(d.kode)?.catatan ?? '' })),
    version: b?.version ?? 0,
    karierUkp: karier.map((k) => ({ id: k.id, status: k.status })), // K11: tampil saja, tidak ditautkan
  }
}

/**
 * Validasi badan PUT (strict). Mengembalikan [{kode,status,catatan}]; `catatan` undefined bila kuncinya absen (R12/review S1:
 * catatan lama dipertahankan, bukan dikosongkan). Catatan tidak pernah ikut ke galat.
 */
function itemsDari(b, daftar) {
  if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > daftar.length) throw new HttpError(400, 'invalid_input')
  if (!Number.isSafeInteger(b.version) || b.version < 0) throw new HttpError(400, 'invalid_input')
  const boleh = new Map(daftar.map((d) => [d.kode, d]))
  const out = b.items.map((it) => {
    if (it === null || typeof it !== 'object' || Array.isArray(it) || Object.getPrototypeOf(it) !== Object.prototype) throw new HttpError(400, 'invalid_input')
    for (const k of Object.keys(it)) if (!['kode', 'status', 'catatan'].includes(k)) throw new HttpError(400, 'invalid_input')
    const d = typeof it.kode === 'string' ? boleh.get(it.kode) : undefined
    if (!d) throw new HttpError(400, 'invalid_input')
    if (typeof it.status !== 'string' || !STATUS_BERKAS.includes(it.status)) throw new HttpError(400, 'invalid_input')
    if (d.terkunci && it.status !== 'tidak_perlu') throw new HttpError(400, 'invalid_input') // R14
    return { kode: it.kode, status: it.status, catatan: it.catatan === undefined ? undefined : teks(it.catatan, 0, MAKS_CATATAN) }
  })
  if (new Set(out.map((i) => i.kode)).size !== out.length) throw new HttpError(400, 'invalid_input')
  return out
}

export function pasangBerkasUkp(router, { pool, need, can, json, handle }) {
  const hakU = (req, res, next) => { need(req, P_BERKAS.update).then(() => next(), (e) => handle(async () => { throw e })(req, res)) }

  router.get('/berkas', handle(async (req, res) => {
    await need(req, P_BERKAS.read)
    for (const k of Object.keys(req.query)) if (!KUERI_DAFTAR.has(k) || typeof req.query[k] !== 'string') throw new HttpError(400, 'invalid_input')
    const golongan = req.query.golongan ?? ''
    if (golongan !== '' && !GOLONGAN.includes(golongan)) throw new HttpError(400, 'invalid_input')
    const kelengkapan = req.query.kelengkapan ?? ''
    if (kelengkapan !== '' && !['lengkap', 'belum'].includes(kelengkapan)) throw new HttpError(400, 'invalid_input')
    const q = teks(req.query.q ?? '', 0, 100)
    const page = req.query.page === undefined ? 1 : parseGoInt(String(req.query.page))
    const size = req.query.size === undefined ? 10 : parseGoInt(String(req.query.size))
    if (page === undefined || page < 1 || page > 100000 || !UKURAN.has(size)) throw new HttpError(400, 'invalid_input')
    const out = await bacaTerkunci(pool, async (c) => {
      const periode = await periodeKueri(c, req.query.periode)
      return calonBerkas(c, periode, { golongan: golongan || undefined, q: q || undefined })
    })
    const ringkasan = { calon: out.items.length, lengkap: out.items.filter((i) => i.ringkas.lengkap).length,
      belum: out.items.filter((i) => !i.ringkas.lengkap).length, terlewat: out.terlewat }
    let items = out.items
    if (kelengkapan) items = items.filter((i) => i.ringkas.lengkap === (kelengkapan === 'lengkap'))
    respond(res, 200, { periode: out.periode, items: items.slice((page - 1) * size, page * size), total: items.length, page, size, ringkasan })
  }))

  router.get('/berkas/:personelId', handle(async (req, res) => {
    await need(req, P_BERKAS.read)
    const id = idParam(req.params.personelId)
    for (const k of Object.keys(req.query)) if (k !== 'periode' || typeof req.query[k] !== 'string') throw new HttpError(400, 'invalid_input')
    const item = await bacaTerkunci(pool, async (c) => detailBerkas(c, id, await periodeKueri(c, req.query.periode)))
    respond(res, 200, { item })
  }))

  router.put('/berkas/:personelId', hakU, json, handle(async (req, res) => {
    const id = idParam(req.params.personelId)
    for (const k of Object.keys(req.query)) if (k !== 'periode' || typeof req.query[k] !== 'string') throw new HttpError(400, 'invalid_input')
    const b = body(req, ['items', 'version'])
    const periodeRaw = req.query.periode
    if (typeof periodeRaw !== 'string' || !periodeSah(periodeRaw)) throw new HttpError(400, 'invalid_input')
    const version = await withTransaction(pool, async (c) => {
      const p = await personelSasaran(c, id, true)
      if (!p) throw new HttpError(404, 'not_found')
      // R16: checklist yang sudah ada memakai snapshot pangkat-nya (sama dengan yang ditampilkan GET).
      const snap = (await c.query('SELECT pangkat FROM sdl_sumda_ukp_berkas WHERE personel_id=$1::uuid AND periode=$2::date',
        [id, periodeRaw])).rows[0]?.pangkat
      // Review S2 (a): checklist yang sudah ada tetap boleh diubah walau personelnya bukan calon lagi (sama dengan GET/daftar).
      if (!p.calon && !snap) throw new HttpError(400, 'bukan_calon_ukp')
      const pangkat = snap || p.pangkat
      const golongan = golonganUkp(pangkat)
      if (!golongan) throw new HttpError(400, 'bukan_calon_ukp')
      const masukan = itemsDari(b, daftarBerkas(pangkat))
      let berkas
      if (b.version === 0) {
        berkas = (await c.query(
          `INSERT INTO sdl_sumda_ukp_berkas(personel_id, periode, golongan, pangkat, created_by, updated_by)
           VALUES($1::uuid, $2::date, $3, $4, $5, $5) ON CONFLICT (personel_id, periode) DO NOTHING RETURNING id::text, version`,
          [id, periodeRaw, golongan, pangkat, req.actor])).rows[0]
      } else {
        berkas = (await c.query(
          `UPDATE sdl_sumda_ukp_berkas SET version = version + 1, updated_by = $4, updated_at = now()
            WHERE personel_id = $1::uuid AND periode = $2::date AND version = $3 RETURNING id::text, version`,
          [id, periodeRaw, b.version, req.actor])).rows[0]
      }
      if (!berkas) throw new HttpError(409, 'version_conflict')
      const lama = new Map((await c.query('SELECT kode, status, catatan FROM sdl_sumda_ukp_berkas_item WHERE berkas_id=$1::uuid', [berkas.id])).rows
        .map((r) => [r.kode, r]))
      // Review S1: kunci `catatan` yang absen mempertahankan catatan lama (butir baru: kosong).
      const items = masukan.map((i) => ({ ...i, catatan: i.catatan ?? lama.get(i.kode)?.catatan ?? '' }))
      const berubah = items.filter((i) => lama.get(i.kode)?.status !== i.status || (lama.get(i.kode)?.catatan ?? '') !== i.catatan).map((i) => i.kode)
      await c.query(
        `INSERT INTO sdl_sumda_ukp_berkas_item(berkas_id, kode, status, catatan)
         SELECT $1::uuid, x.kode, x.status, x.catatan FROM unnest($2::text[], $3::text[], $4::text[]) AS x(kode, status, catatan)
         ON CONFLICT (berkas_id, kode) DO UPDATE SET status = EXCLUDED.status, catatan = EXCLUDED.catatan`,
        [berkas.id, items.map((i) => i.kode), items.map((i) => i.status), items.map((i) => i.catatan)])
      // K12: tanpa catatan.
      await c.query('INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
        [req.actor, 'subbagsumda.ukp.berkas', 'subbagsumda.ukp.berkas', berkas.id, { periode: periodeRaw, golongan, kode: berubah, version: berkas.version }])
      return berkas.version
    })
    // R19: pemegang U tanpa R hanya menerima versi.
    if (!(await can(req.actor, P_BERKAS.read))) { respond(res, 200, { version }); return }
    respond(res, 200, { item: await bacaTerkunci(pool, (c) => detailBerkas(c, id, periodeRaw)) })
  }))
}
