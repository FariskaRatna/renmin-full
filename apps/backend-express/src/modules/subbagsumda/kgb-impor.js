import { createHash } from 'node:crypto'

import { withTransaction } from '../../db.js'
import { contentDisposition, readSingleFile } from '../../http/multipart.js'
import { BODY_LIMITS } from '../../http/payload.js'
import { buildXlsx } from '../../http/xlsx.js'
import { BacaError, bacaXlsx } from '../../http/xlsx-baca.js'
import { respond } from '../subbagren/shared.js'
import { JUDUL_DIABAIKAN_KGB, KOLOM_KGB, WAJIB_KGB, normalisasiBarisKgb } from './kgb-normalisasi.js'
import { cariJudul, normJudul } from './personel-normalisasi.js'
import { HttpError, makeHandle, teks } from './umum.js'

export const SHEET_BAWAAN_KGB = '2025-2026'
const MAKS_BERKAS = 5 << 20
const MAKS_BARIS = 5000
const MAKS_GALAT = 1000
const MAKS_PERINGATAN = 1000
const MAKS_PERUBAHAN = 50
const SAFE_NAME = /^[\p{L}\p{N} ._()\-,]{1,150}\.xlsx$/iu
const KUERI = new Set(['mode', 'sheet', 'sidik', 'harap'])
const kunciNomor = (s) => s.trim().toLowerCase()

const handle = makeHandle({ sdl_sumda_kgb_aktif_uq: 'duplicate_kgb' })

/** Isian berkas yang dibandingkan dengan register tersimpan (nama = kunci API register; tmt = kunci). */
const BANDING = [
  'pangkatGolongan',
  'bagian',
  'mkg',
  'gajiLama',
  'gajiBaru',
  'kepDari',
  'kepNomor',
  'kepTanggal',
  'kepTmt',
  'kepMkg',
  'berikutnya',
  'sudahMaksimal',
  'skGajiNomor',
  'skGajiTanggal',
  'keterangan',
]
/** Isian -> [kolom DB, tipe cast]. Urutan = urutan kolom UPDATE/INSERT. */
const KOLOM = {
  pangkatKode: ['pangkat_kode', 'text'],
  pangkatGolongan: ['pangkat_golongan', 'text'],
  bagian: ['bagian', 'text'],
  mkg: ['mkg_tahun', 'smallint'],
  gajiLama: ['gaji_lama', 'bigint'],
  gajiBaru: ['gaji_baru', 'bigint'],
  kepDari: ['kep_dari', 'text'],
  kepNomor: ['kep_nomor', 'text'],
  kepTanggal: ['kep_tanggal', 'date'],
  kepTmt: ['kep_tmt', 'date'],
  kepMkg: ['kep_mkg', 'text'],
  berikutnya: ['berikutnya', 'date'],
  sudahMaksimal: ['sudah_maksimal', 'boolean'],
  skGajiNomor: ['sk_gaji_nomor', 'text'],
  skGajiTanggal: ['sk_gaji_tanggal', 'date'],
  keterangan: ['keterangan', 'text'],
}
const ISIAN = Object.keys(KOLOM)
/** Isian yang selalu terisi bila baris sah (wajib / turunan): selalu dibandingkan dan ditimpa. */
const SELALU = new Set(['pangkatKode', 'pangkatGolongan', 'mkg', 'gajiLama', 'gajiBaru', 'berikutnya', 'sudahMaksimal'])
/** Isian dari kolom berkas mana (untuk K30: kolom yang tidak ada di berkas tidak disentuh). */
const ASAL = { pangkatKode: 'pangkat', pangkatGolongan: 'pangkat', sudahMaksimal: 'berikutnya' }

/** Berkas -> {sheet, sheets, kolom, baris:[{baris,nilai,ada,peringatan}], galat:[], jumlahBaris}. Tanpa menulis DB. */
async function urai(db, buf, namaSheet) {
  let x
  try {
    x = bacaXlsx(buf, { sheet: namaSheet, maxBaris: MAKS_BARIS + 11 })
  } catch (e) {
    if (e instanceof BacaError) {
      if (e.code === 'terlalu_banyak') throw new HttpError(413, 'terlalu_banyak')
      throw new HttpError(400, e.code, e.extra)
    }
    throw new HttpError(400, 'bukan_xlsx')
  }
  const judul = cariJudul(x.rows, { kolom: KOLOM_KGB, wajib: WAJIB_KGB, diabaikan: JUDUL_DIABAIKAN_KGB })
  const judulKolom = new Map([...x.rows.get(judul.barisJudul).entries()].map(([c, s]) => [c, normJudul(s.v)]))
  const kodePolri = new Set(
    (await db.query('SELECT code FROM sdl_polri_rank_master WHERE is_active')).rows.map((r) => r.code),
  )
  const ctx = { peta: judul.peta, judulKolom, kodePolri, date1904: x.date1904 }
  const kolomNomor = [...judul.peta].filter(([, f]) => f === 'nomor' || f === 'nip').map(([c]) => c)
  const baris = []
  const galat = []
  for (const r of [...x.rows.keys()].filter((n) => n > judul.barisJudul).sort((a, b) => a - b)) {
    const sel = x.rows.get(r)
    if (![...judul.peta.keys()].some((c) => sel.has(c))) continue
    if (baris.length + galat.length >= MAKS_BARIS) throw new HttpError(413, 'terlalu_banyak')
    const h = normalisasiBarisKgb(sel, ctx)
    if (h.galat)
      galat.push({ baris: r, nrp: kolomNomor.map((c) => sel.get(c)?.v).find(Boolean) || undefined, ...h.galat })
    else baris.push({ baris: r, nilai: h.nilai, ada: h.ada, peringatan: h.peringatan })
  }
  return {
    sheet: x.sheet,
    sheets: x.sheets,
    baris,
    galat,
    jumlahBaris: baris.length + galat.length,
    kolom: {
      dikenali: judul.dikenali,
      diabaikan: judul.diabaikan,
      opsionalHilang: judul.opsionalHilang.filter((f) => f !== 'nomor' && f !== 'nip'),
    },
  }
}

const tglTeks = (kol) =>
  ['tmt', 'kep_tanggal', 'kep_tmt', 'berikutnya', 'sk_gaji_tanggal'].includes(kol) ? '::text' : ''
const sama = (f, a, b) =>
  f === 'gajiLama' || f === 'gajiBaru' || f === 'mkg' ? Number(a) === Number(b) : (a ?? null) === (b ?? null)

async function klasifikasi(db, hasil, { lock = false } = {}) {
  const g = []
  const tambahGalat = (b, kode, kolom) =>
    g.push({ baris: b.baris, nrp: b.nilai.nomor, nomorJenis: b.nilai.nomorJenis, kode, kolom })
  const nomor = [...new Set(hasil.baris.map((b) => kunciNomor(b.nilai.nomor)))]
  const personel = (
    await db.query(
      `SELECT id::text, nama, nrp, nip, jenis, unit_kerja, deleted_at IS NOT NULL AS arsip,
            lower(btrim(coalesce(nip, ''))) AS knip, lower(btrim(coalesce(nrp, ''))) AS knrp
       FROM sdl_sumda_personel WHERE lower(btrim(nrp)) = ANY($1) OR lower(btrim(nip)) = ANY($1)
      ORDER BY (deleted_at IS NULL) DESC, id${lock ? ' FOR SHARE' : ''}`,
      [nomor],
    )
  ).rows
  const aktif = new Map()
  const terarsip = new Set()
  const pemilik = new Map() // kunci nomor -> id personel aktif yang memakainya (NRP atau NIP)
  for (const p of personel) {
    for (const k of [p.knip, p.knrp]) {
      if (!k) continue
      if (p.arsip) {
        terarsip.add(k)
        continue
      }
      if (!aktif.has(k)) aktif.set(k, p)
      if (!pemilik.has(k)) pemilik.set(k, new Set())
      pemilik.get(k).add(p.id)
    }
  }
  // Langkah 1: personel + jenis (R9).
  const cocok = []
  for (const b of hasil.baris) {
    const k = kunciNomor(b.nilai.nomor)
    // Review D2: nomor yang sama dipakai dua personel aktif (NRP X = NIP Y, data lama) -> jangan menebak pemiliknya.
    if ((pemilik.get(k)?.size ?? 0) > 1) {
      tambahGalat(b, 'nomor_ambigu', b.nilai.nomorJenis)
      continue
    }
    const p = aktif.get(k)
    if (!p) {
      tambahGalat(b, terarsip.has(k) ? 'personel_terarsip' : 'belum_di_master', b.nilai.nomorJenis)
      continue
    }
    const jenisMaster = p.jenis ?? (p.nip ? 'PNS' : 'Polri')
    if (jenisMaster !== b.nilai.jenis) {
      tambahGalat(b, 'jenis_tidak_konsisten', 'PANGKAT')
      continue
    }
    cocok.push({ ...b, p })
  }
  // Langkah 2: (personel, TMT) ganda di berkas -> semua barisnya galat (pola K9).
  const kelompok = new Map()
  for (const b of cocok) {
    const k = `${b.p.id}|${b.nilai.tmt}`
    kelompok.set(k, [...(kelompok.get(k) ?? []), b])
  }
  const sah = []
  for (const [, grup] of kelompok) {
    if (grup.length === 1) {
      sah.push(grup[0])
      continue
    }
    for (const b of grup) {
      const lain = grup.map((o) => o.baris).filter((n) => n !== b.baris)
      g.push({
        baris: b.baris,
        nrp: b.nilai.nomor,
        nomorJenis: b.nilai.nomorJenis,
        kode: 'kgb_ganda',
        kolom: 'TMT',
        barisLain: lain.slice(0, 5),
        barisLainJumlah: lain.length,
      })
    }
  }
  sah.sort((a, b) => a.baris - b.baris)
  // Langkah 3: register tersimpan untuk kunci yang sah.
  const ada = new Map()
  if (sah.length) {
    const rows = (
      await db.query(
        `SELECT k.id::text, k.personel_id::text AS pid, k.tmt::text AS tmt, k.version,
              ${ISIAN.map((f) => `k.${KOLOM[f][0]}${tglTeks(KOLOM[f][0])} AS "${f}"`).join(',')}
         FROM sdl_sumda_kgb k JOIN unnest($1::uuid[], $2::date[]) AS x(pid, tmt) ON k.personel_id=x.pid AND k.tmt=x.tmt
        WHERE k.deleted_at IS NULL ORDER BY k.id${lock ? ' FOR UPDATE OF k' : ''}`,
        [sah.map((b) => b.p.id), sah.map((b) => b.nilai.tmt)],
      )
    ).rows
    for (const r of rows) ada.set(`${r.pid}|${r.tmt}`, r)
  }
  const out = { baru: [], berubah: [], sama: 0, samaKunci: [], galat: [...hasil.galat, ...g], peringatan: [] }
  for (const b of sah) {
    if (b.peringatan)
      out.peringatan.push({ baris: b.baris, nrp: b.nilai.nomor, nomorJenis: b.nilai.nomorJenis, ...b.peringatan })
    const cur = ada.get(`${b.p.id}|${b.nilai.tmt}`)
    if (!cur) {
      out.baru.push(b)
      continue
    }
    const gabung = Object.fromEntries(ISIAN.map((f) => [f, cur[f]]))
    const fields = []
    for (const f of ISIAN) {
      if (!b.ada.has(ASAL[f] ?? f)) continue // kolom tidak ada di berkas: tidak disentuh
      const v = b.nilai[f]
      if (!SELALU.has(f) && (v === '' || v === null || v === undefined)) continue // K30: sel kosong tidak menghapus
      if (!sama(f, cur[f], v)) {
        gabung[f] = v
        if (f !== 'pangkatKode')
          fields.push({
            kolom: f,
            lama: f === 'gajiLama' || f === 'gajiBaru' ? Number(cur[f]) : (cur[f] ?? ''),
            baru: v ?? '',
          })
      }
    }
    if (
      !sama('pangkatKode', cur.pangkatKode, gabung.pangkatKode) &&
      !fields.some((x) => x.kolom === 'pangkatGolongan')
    ) {
      fields.push({ kolom: 'pangkatGolongan', lama: cur.pangkatGolongan, baru: gabung.pangkatGolongan })
    }
    if (fields.length)
      out.berubah.push({
        baris: b.baris,
        id: cur.id,
        version: cur.version,
        nrp: b.nilai.nomor,
        nomorJenis: b.nilai.nomorJenis,
        gabung,
        fields,
      })
    else {
      out.sama++
      out.samaKunci.push(`s:${cur.id}:${cur.version}`)
    }
  }
  out.galat.sort((a, b) => a.baris - b.baris)
  return out
}

const ringkasan = (k, jumlahBaris) => ({
  baris: jumlahBaris,
  baru: k.baru.length,
  berubah: k.berubah.length,
  sama: k.sama,
  galat: k.galat.length,
  peringatan: k.peringatan.length,
})
function harapDari(r, k) {
  const isi = [
    ...k.baru.map((b) => `b:${b.p.id}|${b.nilai.tmt}`).sort(),
    ...k.berubah.map((b) => `u:${b.id}:${b.version}`).sort(),
    ...k.samaKunci.sort(),
  ].join(String.fromCharCode(10))
  return `${r.baru}.${r.berubah}.${r.sama}.${r.galat}.${createHash('sha256').update(isi).digest('hex').slice(0, 16)}`
}
const kolomArr = (rows, f) => rows.map((x) => (x[f] === null || x[f] === undefined ? null : String(x[f])))

async function simpan(c, k, actor) {
  const riwayat = []
  if (k.baru.length) {
    // Snapshot nama/nomor/jenis dari Master (K8), bukan dari berkas; bagian kosong -> unit kerja Master.
    const baris = k.baru.map((b) => ({
      ...b.nilai,
      pid: b.p.id,
      namaM: b.p.nama,
      nrpM: b.p.nrp,
      nipM: b.p.nip,
      jenisM: b.p.jenis ?? (b.p.nip ? 'PNS' : 'Polri'),
      bagian: b.nilai.bagian || b.p.unit_kerja || '',
    }))
    const r = await c.query(
      `INSERT INTO sdl_sumda_kgb(personel_id,nama,nrp,nip,jenis,tmt,${ISIAN.map((f) => KOLOM[f][0]).join(',')},sumber,created_by,updated_by)
       SELECT x.pid, x.nama, x.nrp, x.nip, x.jenis, x.tmt::date, ${ISIAN.map((f, i) => `x.c${i}::${KOLOM[f][1]}`).join(',')}, 'impor', $${ISIAN.length + 7}::uuid, $${ISIAN.length + 7}::uuid
         FROM unnest($1::uuid[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], ${ISIAN.map((_, i) => `$${i + 7}::text[]`).join(',')})
              AS x(pid, nama, nrp, nip, jenis, tmt, ${ISIAN.map((_, i) => `c${i}`).join(',')})
       RETURNING id::text`,
      [
        baris.map((b) => b.pid),
        kolomArr(baris, 'namaM'),
        kolomArr(baris, 'nrpM'),
        kolomArr(baris, 'nipM'),
        kolomArr(baris, 'jenisM'),
        kolomArr(baris, 'tmt'),
        ...ISIAN.map((f) => kolomArr(baris, f)),
        actor,
      ],
    )
    if (r.rowCount !== k.baru.length) throw new HttpError(409, 'pratinjau_kedaluwarsa')
    for (const row of r.rows) riwayat.push([row.id, ''])
  }
  if (k.berubah.length) {
    const g = k.berubah.map((b) => b.gabung)
    const r = await c.query(
      `UPDATE sdl_sumda_kgb k SET ${ISIAN.map((f, i) => `${KOLOM[f][0]}=x.c${i}::${KOLOM[f][1]}`).join(',')},
              version=k.version+1, updated_by=$${ISIAN.length + 3}::uuid, updated_at=now()
         FROM unnest($1::uuid[], $2::int[], ${ISIAN.map((_, i) => `$${i + 3}::text[]`).join(',')}) AS x(id, v, ${ISIAN.map((_, i) => `c${i}`).join(',')})
        WHERE k.id=x.id AND k.version=x.v AND k.deleted_at IS NULL`,
      [k.berubah.map((b) => b.id), k.berubah.map((b) => b.version), ...ISIAN.map((f) => kolomArr(g, f)), actor],
    )
    if (r.rowCount !== k.berubah.length) throw new HttpError(409, 'pratinjau_kedaluwarsa')
    for (const b of k.berubah) riwayat.push([b.id, b.fields.map((f) => f.kolom).join(',')])
  }
  if (riwayat.length) {
    // Riwayat per baris: NAMA field saja (tanpa nilai, K5).
    await c.query(
      `INSERT INTO sdl_sumda_kgb_riwayat(kgb_id,peristiwa,fields,master_maju,oleh)
       SELECT x.id, 'impor', CASE WHEN x.f = '' THEN '{}'::text[] ELSE string_to_array(x.f, ',') END, FALSE, $3::uuid
         FROM unnest($1::uuid[], $2::text[]) AS x(id, f)`,
      [riwayat.map((x) => x[0]), riwayat.map((x) => x[1]), actor],
    )
  }
}

export function pasangImporKgb(router, { pool, need, P }) {
  router.get(
    '/impor/contoh',
    handle(async (req, res) => {
      await need(req, P.impor)
      const judul = [
        'NO',
        'NAMA',
        'PANGKAT',
        'NRP',
        'NIP',
        'GAJI POKOK',
        'GAJI TERBARU',
        'KGB',
        'TMT',
        'KEP DARI',
        'NOMOR KEP',
        'TANGGAL KEP',
        'TMT KEP',
        'MASA KERJA GOLONGAN',
        'KGB BERIKUTNYA',
        'BAGIAN',
        'NO KEP GAJI',
        'TGL KEP GAJI',
        'KET',
      ]
      const xlsx = buildXlsx([
        {
          name: SHEET_BAWAAN_KGB,
          widths: judul.map((j) => Math.max(10, j.length + 2)),
          rows: [judul.map((j) => ({ v: j, bold: true }))],
        },
        {
          name: 'Petunjuk',
          widths: [28, 90],
          rows: [
            [
              { v: 'Kolom', bold: true },
              { v: 'Isian', bold: true },
            ],
            [
              'NAMA, PANGKAT',
              'Wajib. Polri: singkatan (BRIPKA, KOMPOL). PNS: golongan (III/c) atau nama pangkat (PENATA).',
            ],
            [
              'NRP, NIP',
              'Wajib salah satu per baris. Personel harus sudah ada di Master Personel (dicocokkan lewat NRP atau NIP). Kolom NRP berisi 18 digit dibaca sebagai NIP. Format sel sebagai TEKS.',
            ],
            [
              'GAJI POKOK, GAJI TERBARU',
              'Wajib. Angka bulat atau teks "Rp 3.123.400". Gaji terbaru tidak boleh lebih kecil dari gaji pokok.',
            ],
            ['KGB', 'Wajib. Masa kerja golongan (tahun) saat KGB ini: 0–40, mis. 8 atau "8 TAHUN".'],
            ['TMT', 'Wajib. TMT KGB, harus tanggal 1.'],
            [
              'KGB BERIKUTNYA',
              'Wajib. Tanggal KGB berikutnya, atau SUDAH MAKSIMAL. Selisih selain 24 bulan diberi peringatan, tetap disimpan.',
            ],
            ['Tanggal', 'Tanggal Excel, atau teks dd-mm-yyyy, dd/mm/yyyy, yyyy-mm-dd, "20 MARET 2023".'],
            ['NO, TANGGAL LAHIR, WAKTU PENGAJUAN', 'Diabaikan.'],
            [
              'Catatan yang sudah ada',
              'Personel + TMT yang sama diperbarui, bukan dibuat ganda. Sel kosong tidak menghapus data tersimpan.',
            ],
            [
              'Master Personel',
              'Tidak diubah oleh impor ini. KGB berikutnya di Master dimajukan lewat formulir Catat KGB.',
            ],
          ],
        },
      ])
      res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.set('Content-Disposition', contentDisposition('attachment', 'contoh-impor-kgb.xlsx'))
      res.set('X-Content-Type-Options', 'nosniff')
      res.set('Cache-Control', 'no-store')
      res.status(200).end(xlsx)
    }),
  )

  router.post(
    '/impor',
    handle(async (req, res) => {
      // Hak dulu, sebelum body multipart dibaca. Pratinjau memperlihatkan register tersimpan -> butuh read juga.
      await need(req, P.read)
      await need(req, P.impor)
      for (const [k, v] of Object.entries(req.query))
        if (!KUERI.has(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
      const mode = req.query.mode
      if (mode !== 'pratinjau' && mode !== 'simpan') throw new HttpError(400, 'invalid_input')
      const sheet = teks(req.query.sheet ?? '', 0, 31) || SHEET_BAWAAN_KGB
      if (
        mode === 'simpan' &&
        (!/^[0-9a-f]{64}$/.test(req.query.sidik ?? '') ||
          !/^\d{1,5}\.\d{1,5}\.\d{1,5}\.\d{1,5}\.[0-9a-f]{16}$/.test(req.query.harap ?? ''))
      ) {
        throw new HttpError(400, 'invalid_input')
      }
      const up = await readSingleFile(req, {
        fieldName: 'file',
        maxBodyBytes: BODY_LIMITS.SUMDA_IMPOR,
        maxFileBytes: MAKS_BERKAS,
        maxFiles: 2,
      })
      if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
      if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
      if (!SAFE_NAME.test(up.file.filename.trim())) throw new HttpError(400, 'invalid_file_type')
      const buf = up.file.buffer
      const sidik = createHash('sha256').update(buf).digest('hex')
      if (mode === 'simpan' && sidik !== req.query.sidik) throw new HttpError(409, 'berkas_berubah')
      const hasil = await urai(pool, buf, sheet)

      if (mode === 'pratinjau') {
        // Review D4: pratinjau juga dibatasi waktu (simpan sudah 10 s), baca-saja.
        const k = await withTransaction(pool, async (c) => {
          await c.query('SET TRANSACTION READ ONLY')
          await c.query("SET LOCAL statement_timeout = '10s'")
          return klasifikasi(c, hasil)
        })
        const r = ringkasan(k, hasil.jumlahBaris)
        respond(res, 200, {
          sidik,
          harap: harapDari(r, k),
          sheet: hasil.sheet,
          sheets: hasil.sheets,
          kolom: hasil.kolom,
          ringkasan: r,
          galat: k.galat.slice(0, MAKS_GALAT),
          galatTerpotong: k.galat.length > MAKS_GALAT,
          peringatan: k.peringatan.slice(0, MAKS_PERINGATAN),
          peringatanTerpotong: k.peringatan.length > MAKS_PERINGATAN,
          perubahan: k.berubah
            .slice(0, MAKS_PERUBAHAN)
            .map((b) => ({ baris: b.baris, nrp: b.nrp, nomorJenis: b.nomorJenis, kolom: b.fields })),
        })
        return
      }

      const out = await withTransaction(pool, async (c) => {
        await c.query("SET LOCAL statement_timeout = '10s'")
        await c.query("SELECT pg_advisory_xact_lock(hashtext('sdl_sumda_kgb_impor'))")
        const k = await klasifikasi(c, hasil, { lock: true })
        const r = ringkasan(k, hasil.jumlahBaris)
        if (harapDari(r, k) !== req.query.harap) throw new HttpError(409, 'pratinjau_kedaluwarsa')
        if (r.baru + r.berubah + r.sama === 0) throw new HttpError(400, 'tidak_ada_baris_sah')
        await simpan(c, k, req.actor)
        // Satu audit per impor, hanya hitungan (K5).
        await c.query(
          'INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
          [
            req.actor,
            'subbagsumda.kgb.impor',
            'subbagsumda.kgb',
            sidik,
            { baru: r.baru, berubah: r.berubah, sama: r.sama, galat: r.galat, baris: r.baris },
          ],
        )
        return r
      })
      respond(res, 200, out)
    }),
  )
}
