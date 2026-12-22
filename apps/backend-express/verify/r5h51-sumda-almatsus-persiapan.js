import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 2, options: '-c timezone=UTC' })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => {
  if (!ok) fail++
  log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`)
}
const B = '/api/v1/subbagsumda/pengadaan'
const PREFIX = 'UJI-R5H51-'
const pdf = (tag) =>
  Buffer.from(
    `%PDF-1.4\n% ${tag}\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n`,
    'latin1',
  )

async function actorFor(username) {
  const id = await db.userIdByUsername(username)
  const client = new HttpClient({ ...config })
  client.setCookie('sdl_session', await db.mintSession(id))
  await client.ensureCsrf()
  return { id, username, client }
}
async function call(a, method, path, body, extra = {}) {
  const res = await a.client.request(method, path, {
    withCsrf: method !== 'GET',
    ...(body !== undefined ? { body } : {}),
    ...extra,
  })
  const bytes = Buffer.from(res.bytes)
  const text = bytes.toString('utf8')
  let json = null
  try {
    json = JSON.parse(text)
  } catch {}
  return { status: res.status, body: json, text, bytes, headers: res.headers }
}
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 180)}`
const unggah = (a, id, butir, { sphId, bytes = pdf(butir), filename = `${butir}.pdf`, extra = [] } = {}) =>
  call(a, 'POST', `${B}/${id}/berkas`, undefined, {
    multipart: [
      { name: 'butir', value: butir },
      ...(sphId ? [{ name: 'sphId', value: sphId }] : []),
      ...extra,
      { name: 'file', filename, contentType: 'application/pdf', bytes },
    ],
  })

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)
const unggahPel = (
  a,
  id,
  fields,
  { bytes = pdf('pel'), filename = 'paparan.pdf', contentType = 'application/pdf' } = {},
) =>
  call(a, 'POST', `${B}/${id}/pelaksanaan/berkas`, undefined, {
    multipart: [
      ...Object.entries(fields).map(([name, value]) => ({ name, value })),
      { name: 'file', filename, contentType, bytes },
    ],
  })

const unggahST = (
  a,
  id,
  { bytes = pdf('bast-akhir'), filename = 'BAST serah terima.pdf', contentType = 'application/pdf', fields = {} } = {},
) =>
  call(a, 'POST', `${B}/${id}/serah-terima/berkas`, undefined, {
    multipart: [
      ...Object.entries(fields).map(([name, value]) => ({ name, value })),
      { name: 'file', filename, contentType, bytes },
    ],
  })

async function bersihkan() {
  const ids = (await sql.query(`SELECT id::text FROM sdl_sumda_pengadaan WHERE nama LIKE '${PREFIX}%'`)).rows.map(
    (r) => r.id,
  )
  for (const t of [
    'sdl_sumda_pengadaan_berkas',
    'sdl_sumda_pengadaan_rapat',
    'sdl_sumda_pengadaan_adendum',
    'sdl_sumda_pengadaan_termin',
    'sdl_sumda_pengadaan_kontrak',
    'sdl_sumda_pengadaan_sph',
    'sdl_sumda_pengadaan_persiapan',
    'sdl_sumda_pengadaan_tahap_selesai',
    'sdl_sumda_pengadaan_dokumen',
  ]) {
    await sql.query(`DELETE FROM ${t} WHERE paket_id = ANY($1::uuid[])`, [ids])
  }
  await sql.query('DELETE FROM sdl_sumda_pengadaan WHERE id = ANY($1::uuid[])', [ids])
  await sql.query(
    "DELETE FROM sdl_audit_events WHERE subject_type='subbagsumda.pengadaan' AND subject_id = ANY($1::text[])",
    [ids],
  )
}

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const [op, staf, kabag, kaur] = await Promise.all(
    ['op-subbagsumda', 'staf-subbagsumda', 'kabagrenmin', 'ka-urmin'].map(actorFor),
  )
  await bersihkan()
  const hari = (await sql.query("SELECT ((now() AT TIME ZONE 'Asia/Jakarta')::date)::text AS d")).rows[0].d
  const buat = async (nama) =>
    (await call(op, 'POST', B, { nama: `${PREFIX}${nama}`, jenis: 'Barang', nilai: '5000000', targetSelesai: hari }))
      .body.item
  const detail = async (id, a = kabag) => (await call(a, 'GET', `${B}/${id}`)).body
  const sph = (a, id, o = {}) =>
    call(a, 'POST', `${B}/${id}/sph`, {
      penyedia: 'CV Maju Jaya',
      nomor: '012/SPH/XII',
      tanggal: hari,
      nilai: '95000000',
      ...o,
    })

  log('\n1. Detail paket baru')
  let p = await buat('Persiapan')
  let d = await detail(p.id)
  check(
    'detail memuat persiapan kosong + 4 tahapSelesai',
    d.persiapan &&
      d.persiapan.sph.length === 0 &&
      d.persiapan.jumlahLengkap === 0 &&
      d.persiapan.minSph === 3 &&
      d.persiapan.bisaSelesai === false &&
      d.tahapSelesai.length === 4 &&
      d.tahapSelesai.every((t) => !t.selesai),
    JSON.stringify(d.persiapan ?? {}).slice(0, 160),
  )
  check('progres 0%', d.item.fisik === 0)

  log('\n2. SPH')
  const s1 = await sph(op, p.id)
  check('tambah SPH → 201', s1.status === 201 && s1.body.id, short(s1))
  check('SPH penyedia 1 huruf → 400', (await sph(op, p.id, { penyedia: 'X' })).status === 400)
  check('SPH tanpa tanggal → 400', (await sph(op, p.id, { tanggal: '' })).status === 400)
  check('SPH nilai pecahan → 400', (await sph(op, p.id, { nilai: '1.5' })).status === 400)
  check('SPH field asing → 400 invalid_body', (await sph(op, p.id, { pemenang: true })).body?.error === 'invalid_body')
  check('kabag tambah SPH → 403', (await sph(kabag, p.id)).status === 403)
  check('ka-urmin baca detail → 403', (await call(kaur, 'GET', `${B}/${p.id}`)).status === 403)
  const s2 = (await sph(staf, p.id, { penyedia: 'PT Sinar Abadi', nilai: '92500000' })).body
  const s3 = (await sph(op, p.id, { penyedia: 'CV Karya Mandiri', nomor: '', nilai: '98000000' })).body
  const s4 = (await sph(op, p.id, { penyedia: 'CV Keempat', nilai: '99000000' })).body
  p = (await detail(p.id)).item
  const ub = await call(op, 'PATCH', `${B}/${p.id}/sph/${s1.body.id}`, {
    penyedia: 'CV Maju Jaya Abadi',
    nomor: '012',
    tanggal: hari,
    nilai: '94000000',
    version: p.version,
  })
  check('ubah SPH → 200', ub.status === 200, short(ub))
  check(
    'ubah SPH versi usang → 409',
    (
      await call(op, 'PATCH', `${B}/${p.id}/sph/${s1.body.id}`, {
        penyedia: 'CV X',
        nomor: '',
        tanggal: hari,
        nilai: '1',
        version: p.version,
      })
    ).status === 409,
  )
  const lain = await buat('Lain')
  check(
    'IDOR: SPH paket lain lewat path paket lain → 404 (ubah/hapus/unggah)',
    (
      await call(op, 'PATCH', `${B}/${lain.id}/sph/${s1.body.id}`, {
        penyedia: 'CV X',
        nomor: '',
        tanggal: hari,
        nilai: '1',
        version: lain.version,
      })
    ).status === 404 &&
      (await call(op, 'DELETE', `${B}/${lain.id}/sph/${s1.body.id}`)).status === 404 &&
      (await unggah(op, lain.id, 'sph', { sphId: s1.body.id })).status === 404,
  )
  const hapus4 = await call(op, 'DELETE', `${B}/${p.id}/sph/${s4.id}`)
  check(
    'hapus SPH (sebelum selesai) → 200, hapus lunak',
    hapus4.status === 200 &&
      (await sql.query('SELECT dihapus_at IS NOT NULL AS h FROM sdl_sumda_pengadaan_sph WHERE id=$1::uuid', [s4.id]))
        .rows[0].h,
  )
  check('hapus SPH dua kali → 404', (await call(op, 'DELETE', `${B}/${p.id}/sph/${s4.id}`)).status === 404)
  d = await detail(p.id)
  check(
    'daftar SPH = 3 aktif, urut input, nilai string',
    d.persiapan.sph.map((x) => x.penyedia).join('|') === 'CV Maju Jaya Abadi|PT Sinar Abadi|CV Karya Mandiri' &&
      d.persiapan.sph[1].nilai === '92500000',
  )

  log('\n3. Berkas + versi')
  check('SPH tanpa PDF belum lengkap', d.persiapan.lengkap.sph === false && d.item.fisik === 0)
  const b1 = await unggah(op, p.id, 'sph', { sphId: s1.body.id, bytes: pdf('sph1-v1') })
  check('unggah PDF SPH → 201 versi 1', b1.status === 201 && b1.body.versi === 1, short(b1))
  const b1v2 = await unggah(staf, p.id, 'sph', { sphId: s1.body.id, bytes: pdf('sph1-v2') })
  check('unggah ulang → versi 2', b1v2.body?.versi === 2, short(b1v2))
  const v1 = await call(kabag, 'GET', `${B}/${p.id}/berkas/${b1.body.id}`)
  check(
    'versi lama tetap terunduh byte-identik (kabag)',
    v1.status === 200 &&
      v1.bytes.equals(pdf('sph1-v1')) &&
      /attachment/.test(v1.headers.get?.('content-disposition') ?? v1.headers['content-disposition'] ?? ''),
    short(v1),
  )
  const row = (
    await sql.query(
      "SELECT substring(body FROM 1 FOR 4) AS head, position('%PDF'::bytea IN body) AS pos, storage_key FROM sdl_sumda_pengadaan_berkas WHERE id=$1::uuid",
      [b1.body.id],
    )
  ).rows[0]
  check(
    'tersimpan tersegel (SDL1) atau objek RustFS',
    row.storage_key ? row.head === null : row.head?.toString('latin1') === 'SDL1' && row.pos === 0,
  )
  check(
    'IDOR unduh: berkas lewat paket lain → 404',
    (await call(kabag, 'GET', `${B}/${lain.id}/berkas/${b1.body.id}`)).status === 404,
  )
  check('butir asing → 400', (await unggah(op, p.id, 'bast')).status === 400)
  check('sph tanpa sphId → 400', (await unggah(op, p.id, 'sph')).status === 400)
  check('spektek dengan sphId → 400', (await unggah(op, p.id, 'spektek', { sphId: s1.body.id })).status === 400)
  check(
    'field multipart asing → 400',
    (await unggah(op, p.id, 'spektek', { extra: [{ name: 'versi', value: '9' }] })).status === 400,
  )
  check('PDF palsu → 400', (await unggah(op, p.id, 'spektek', { bytes: Buffer.from('bukan pdf') })).status === 400)
  check('nama .exe → 400', (await unggah(op, p.id, 'spektek', { filename: 'x.exe' })).status === 400)
  check('kabag unggah → 403', (await unggah(kabag, p.id, 'spektek')).status === 403)
  check(
    'unggah ke paket tidak ada → 404',
    (await unggah(op, '00000000-0000-4000-8000-000000000000', 'spektek')).status === 404,
  )
  await unggah(op, p.id, 'sph', { sphId: s2.id })
  d = await detail(p.id)
  check('2 SPH ber-PDF: SPH belum lengkap, progres 0%', d.persiapan.lengkap.sph === false && d.item.fisik === 0)
  await unggah(op, p.id, 'sph', { sphId: s3.id })
  d = await detail(p.id)
  check(
    '3 SPH ber-PDF: lengkap, progres 5%',
    d.persiapan.lengkap.sph === true && d.item.fisik === 5 && d.persiapan.jumlahLengkap === 1,
    `${d.item.fisik}`,
  )
  check('versi SPH 1 terkini = 2 di urutan pertama', d.persiapan.sph[0].versi.map((x) => x.versi).join(',') === '2,1')
  await unggah(op, p.id, 'spektek')
  await unggah(op, p.id, 'spektek')
  d = await detail(p.id)
  check('spektek 2 versi, progres 10%', d.persiapan.spektek.versi.length === 2 && d.item.fisik === 10)
  log('   hapus PDF spektek (pemilik 2026-12-12)')
  check('kabag hapus spektek → 403', (await call(kabag, 'DELETE', `${B}/${p.id}/spektek`)).status === 403)
  check('hapus spektek dengan query → 400', (await call(op, 'DELETE', `${B}/${p.id}/spektek?x=1`)).status === 400)
  let hs = await call(op, 'DELETE', `${B}/${p.id}/spektek`)
  d = await detail(p.id)
  check(
    'hapus spektek → 200, semua versi hilang dari lembar, progres 5%',
    hs.status === 200 && d.persiapan.spektek.versi.length === 0 && !d.persiapan.lengkap.spektek && d.item.fisik === 5,
    short(hs),
  )
  check(
    'PDF terhapus tetap tersimpan (2 baris dihapus lunak)',
    (
      await sql.query(
        "SELECT count(*)::int AS n FROM sdl_sumda_pengadaan_berkas WHERE paket_id=$1::uuid AND butir='spektek' AND dihapus_at IS NOT NULL",
        [p.id],
      )
    ).rows[0].n === 2,
  )
  check('hapus spektek ulang → 404', (await call(op, 'DELETE', `${B}/${p.id}/spektek`)).status === 404)
  check('hapus PDF HPS yang belum ada → 404', (await call(op, 'DELETE', `${B}/${p.id}/hps/dokumen`)).status === 404)
  await unggah(op, p.id, 'spektek')
  await unggah(op, p.id, 'spektek')
  d = await detail(p.id)
  check(
    'unggah lagi: versi tetap berjalan (v2, v1), progres 10%',
    d.persiapan.spektek.versi.map((x) => x.versi).join(',') === '2,1' && d.item.fisik === 10,
  )

  log('\n4. HPS & durasi')
  p = d.item
  await unggah(op, p.id, 'hps')
  d = await detail(p.id)
  check('PDF HPS tanpa nilai belum lengkap (10%)', d.persiapan.lengkap.hps === false && d.item.fisik === 10)
  p = d.item
  check(
    'HPS nilai negatif → 400',
    (await call(op, 'PUT', `${B}/${p.id}/hps`, { nilai: '-1', version: p.version })).status === 400,
  )
  check(
    'HPS kosong → 400',
    (await call(op, 'PUT', `${B}/${p.id}/hps`, { nilai: '', version: p.version })).status === 400,
  )
  let h = await call(op, 'PUT', `${B}/${p.id}/hps`, { nilai: '96000000', version: p.version })
  check('HPS → 200, progres 15%', h.status === 200 && h.body.item.fisik === 15, short(h))
  p = h.body.item
  hs = await call(op, 'DELETE', `${B}/${p.id}/hps/dokumen`)
  d = await detail(p.id)
  check(
    'hapus PDF HPS → 200, nilai HPS tetap, butir HPS belum lengkap (10%)',
    hs.status === 200 &&
      d.persiapan.hps.versi.length === 0 &&
      d.persiapan.hps.nilai === '96000000' &&
      d.item.fisik === 10,
    short(hs),
  )
  h = await unggah(op, p.id, 'hps')
  d = await detail(p.id)
  p = d.item
  check('unggah PDF HPS lagi → 15%', h.status === 201 && d.item.fisik === 15 && d.persiapan.hps.versi[0].versi === 1)
  check(
    'HPS versi usang → 409',
    (await call(op, 'PUT', `${B}/${p.id}/hps`, { nilai: '1', version: p.version - 1 })).status === 409,
  )
  check(
    'durasi selesai < mulai → 400 durasi_terbalik',
    (await call(op, 'PUT', `${B}/${p.id}/durasi`, { mulai: hari, selesai: '2000-01-01', version: p.version })).body
      ?.error === 'durasi_terbalik',
  )
  check(
    'durasi tanpa selesai → 400',
    (await call(op, 'PUT', `${B}/${p.id}/durasi`, { mulai: hari, selesai: '', version: p.version })).status === 400,
  )
  check(
    'kabag ubah HPS → 403',
    (await call(kabag, 'PUT', `${B}/${p.id}/hps`, { nilai: '1', version: p.version })).status === 403,
  )
  h = await call(op, 'PUT', `${B}/${p.id}/durasi`, { mulai: '2026-12-05', selesai: '2027-01-18', version: p.version })
  check('durasi → 200, progres 20%', h.status === 200 && h.body.item.fisik === 20, short(h))
  p = h.body.item
  d = await detail(p.id)
  check(
    'detail: HPS + durasi + bisaSelesai',
    d.persiapan.hps.nilai === '96000000' &&
      d.persiapan.durasi?.mulai === '2026-12-05' &&
      d.persiapan.durasi.selesai === '2027-01-18' &&
      d.persiapan.bisaSelesai === true,
  )

  log('\n5. Tandai selesai')
  const kosong = await buat('Kosong')
  const tk = await call(op, 'POST', `${B}/${kosong.id}/tahap-selesai`, { tahap: 0, version: kosong.version })
  check(
    'Persiapan belum lengkap → 409 + daftar kurang',
    tk.status === 409 &&
      tk.body?.error === 'persiapan_belum_lengkap' &&
      tk.body.kurang?.join(',') === 'sph,spektek,hps,durasi',
    short(tk),
  )
  check(
    'tahap ≠ tahap aktif → 409 tahap_tidak_sesuai',
    (await call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 1, version: p.version })).body?.error ===
      'tahap_tidak_sesuai',
  )
  check(
    'tahap 4 saat tahap aktif 0 → 409 tahap_tidak_sesuai; tahap 5 → 400',
    (await call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 4, version: p.version })).body?.error ===
      'tahap_tidak_sesuai' &&
      (await call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 5, version: p.version })).status === 400,
  )
  check(
    'kabag tandai selesai → 403',
    (await call(kabag, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 0, version: p.version })).status === 403,
  )
  const [r1, r2] = await Promise.all([
    call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 0, version: p.version }),
    call(staf, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 0, version: p.version }),
  ])
  check(
    'balapan tandai selesai ganda: tepat satu 200, satu 409',
    [r1.status, r2.status].sort().join(',') === '200,409',
    `${r1.status},${r2.status}`,
  )
  d = await detail(p.id)
  p = d.item
  check(
    'tahap 1, status Berjalan, progres 20%, tahap 0 selesai bertanda oleh/pada',
    p.tahap === 1 &&
      p.status === 'Berjalan' &&
      p.fisik === 20 &&
      d.tahapSelesai[0].selesai &&
      d.tahapSelesai[0].oleh !== '' &&
      d.tahapSelesai[0].pada &&
      !d.tahapSelesai[0].dataLama &&
      d.persiapan.bisaSelesai === false,
  )
  check(
    'riwayat memuat "Tahap Persiapan ditandai selesai"',
    d.riwayat.some((x) => x.ringkasan === 'Tahap Persiapan ditandai selesai'),
  )

  log('\n6. Setelah selesai: edit boleh, U1')
  const e = await call(op, 'PUT', `${B}/${p.id}/hps`, { nilai: '97000000', version: p.version })
  check('ubah HPS setelah selesai → 200, progres tetap 20%', e.status === 200 && e.body.item.fisik === 20, short(e))
  p = e.body.item
  check('PDF versi baru setelah selesai → 201', (await unggah(op, p.id, 'spektek')).status === 201)
  check(
    'setelah selesai, hapus spektek → 409 persiapan_terkunci',
    (await call(op, 'DELETE', `${B}/${p.id}/spektek`)).body?.error === 'persiapan_terkunci',
  )
  check(
    'setelah selesai, hapus PDF HPS → 409 persiapan_terkunci, PDF tetap',
    (await call(op, 'DELETE', `${B}/${p.id}/hps/dokumen`)).body?.error === 'persiapan_terkunci' &&
      (await detail(p.id)).persiapan.hps.versi.length === 1,
  )
  const s5 = (await sph(op, p.id, { penyedia: 'CV Kelima' })).body
  check(
    'SPH baru tanpa PDF setelah selesai → 201, tidak merusak kelengkapan',
    s5?.id && (await detail(p.id)).persiapan.lengkap.sph === true,
  )
  check(
    'hapus SPH tanpa PDF setelah selesai → 200',
    (await call(op, 'DELETE', `${B}/${p.id}/sph/${s5.id}`)).status === 200,
  )
  const u1 = await call(op, 'DELETE', `${B}/${p.id}/sph/${s3.id}`)
  check(
    'U1: hapus SPH ber-PDF sampai < 3 → 409 persiapan_terkunci, SPH tetap aktif',
    u1.body?.error === 'persiapan_terkunci' &&
      (await sql.query('SELECT dihapus_at IS NULL AS a FROM sdl_sumda_pengadaan_sph WHERE id=$1::uuid', [s3.id]))
        .rows[0].a,
    short(u1),
  )
  log('\n6b. Pemilihan (bagian C)')
  const awalPemilihan = await buat('Awal Pemilihan')
  const dini = await unggah(op, awalPemilihan.id, 'kualif')
  check(
    'dokumen Pemilihan sebelum Persiapan selesai → 409 tahap_belum_dimulai',
    dini.body?.error === 'tahap_belum_dimulai',
    short(dini),
  )
  check('kualif dengan sphId → 400', (await unggah(op, p.id, 'kualif', { sphId: s1.body.id })).status === 400)
  p = (await detail(p.id)).item
  let pm = await call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 1, version: p.version })
  check(
    'Pemilihan tanpa dokumen → 409 + daftar kurang',
    pm.body?.error === 'pemilihan_belum_lengkap' && pm.body.kurang?.join(',') === 'kualif,tawar',
    short(pm),
  )
  d = await detail(p.id)
  check(
    'detail pemilihan kosong, progres 20%',
    d.pemilihan?.jumlahLengkap === 0 &&
      d.pemilihan.jumlahButir === 2 &&
      d.pemilihan.bisaSelesai === false &&
      d.item.fisik === 20,
  )
  const ket = (v) => ({ extra: [{ name: 'keterangan', value: v }] })
  const k1 = await unggah(op, p.id, 'kualif', { bytes: pdf('kualif-1'), ...ket('CV Maju Jaya') })
  check(
    'tambah dokumen kualifikasi + keterangan → 201, progres 30%',
    k1.status === 201 && k1.body.item.fisik === 30,
    short(k1),
  )
  const k2 = await unggah(op, p.id, 'kualif', { bytes: pdf('kualif-2'), filename: 'kualif-b.pdf' })
  check('dokumen kualifikasi kedua tanpa keterangan → 201', k2.status === 201, short(k2))
  check('keterangan > 200 → 400', (await unggah(op, p.id, 'tawar', ket('x'.repeat(201)))).status === 400)
  check('keterangan pada butir Persiapan → 400', (await unggah(op, p.id, 'spektek', ket('a'))).status === 400)
  const t1 = await unggah(staf, p.id, 'tawar', ket('PT Sinar Abadi'))
  check('tambah dokumen penawaran → progres 40%', t1.body?.item?.fisik === 40, short(t1))
  d = await detail(p.id)
  const dk = d.pemilihan.dokumen
  check(
    'detail: daftar 3 dokumen urut unggah dengan jenis + keterangan, bisaSelesai',
    dk.length === 3 &&
      dk.map((x) => x.jenis).join(',') === 'kualif,kualif,tawar' &&
      dk[0].keterangan === 'CV Maju Jaya' &&
      dk[1].keterangan === '' &&
      dk[2].versi[0].filename === 'tawar.pdf' &&
      dk[0].id === k1.body.id &&
      d.pemilihan.bisaSelesai === true,
    JSON.stringify(dk.map((x) => [x.jenis, x.keterangan])),
  )
  check(
    'dokumen pertama terunduh byte-identik',
    (await call(kabag, 'GET', `${B}/${p.id}/berkas/${k1.body.id}`)).bytes.equals(pdf('kualif-1')),
  )
  log('   C3: ganti PDF + ubah keterangan dokumen Pemilihan (mig 099)')
  const ganti = (id, extra = []) => ({ extra: [{ name: 'gantiId', value: id }, ...extra] })
  check('gantiId bentuk salah → 400', (await unggah(op, p.id, 'kualif', ganti('bukan-uuid'))).status === 400)
  check(
    'gantiId + keterangan → 400',
    (await unggah(op, p.id, 'kualif', ganti(k1.body.id, [{ name: 'keterangan', value: 'x' }]))).status === 400,
  )
  check('gantiId pada butir Persiapan → 400', (await unggah(op, p.id, 'spektek', ganti(k1.body.id))).status === 400)
  check(
    'gantiId jenis berbeda (tawar → dokumen kualifikasi) → 400',
    (await unggah(op, p.id, 'tawar', ganti(k1.body.id))).status === 400,
  )
  check(
    'gantiId dokumen tidak ada → 404',
    (await unggah(op, p.id, 'kualif', ganti('00000000-0000-4000-8000-000000000000'))).status === 404,
  )
  check('kabag ganti PDF → 403', (await unggah(kabag, p.id, 'kualif', ganti(k1.body.id))).status === 403)
  const g1 = await unggah(op, p.id, 'kualif', {
    bytes: pdf('kualif-1b'),
    filename: 'kualif-revisi.pdf',
    ...ganti(k1.body.id),
  })
  d = await detail(p.id)
  check(
    'ganti PDF → 201, tetap 3 dokumen, dokumen 1 punya 2 versi (2,1), keterangan tetap',
    g1.status === 201 &&
      d.pemilihan.dokumen.length === 3 &&
      d.pemilihan.dokumen[0].versi.map((x) => x.versi).join(',') === '2,1' &&
      d.pemilihan.dokumen[0].versi[0].filename === 'kualif-revisi.pdf' &&
      d.pemilihan.dokumen[0].keterangan === 'CV Maju Jaya' &&
      d.item.fisik === 40,
    short(g1),
  )
  check(
    'versi lama tetap terunduh',
    (await call(kabag, 'GET', `${B}/${p.id}/berkas/${k1.body.id}`)).bytes.equals(pdf('kualif-1')),
  )
  check('gantiId ke id versi pengganti → 404', (await unggah(op, p.id, 'kualif', ganti(g1.body.id))).status === 404)
  check(
    'hapus lewat id versi pengganti → 409',
    (await call(op, 'DELETE', `${B}/${p.id}/berkas/${g1.body.id}`)).body?.error === 'status_tidak_sesuai',
  )
  let pk = await call(kabag, 'PATCH', `${B}/${p.id}/berkas/${k1.body.id}`, { keterangan: 'x', version: d.item.version })
  check('kabag ubah keterangan → 403', pk.status === 403)
  check(
    'keterangan > 200 → 400',
    (
      await call(op, 'PATCH', `${B}/${p.id}/berkas/${k1.body.id}`, {
        keterangan: 'x'.repeat(201),
        version: d.item.version,
      })
    ).status === 400,
  )
  check(
    'kunci asing → 400',
    (
      await call(op, 'PATCH', `${B}/${p.id}/berkas/${k1.body.id}`, {
        keterangan: 'x',
        jenis: 'tawar',
        version: d.item.version,
      })
    ).status === 400,
  )
  check(
    'ubah keterangan butir Persiapan → 409',
    (
      await call(op, 'PATCH', `${B}/${p.id}/berkas/${d.persiapan.spektek.versi[0].id}`, {
        keterangan: 'x',
        version: d.item.version,
      })
    ).body?.error === 'status_tidak_sesuai',
  )
  check(
    'ubah keterangan lewat id versi pengganti → 409',
    (await call(op, 'PATCH', `${B}/${p.id}/berkas/${g1.body.id}`, { keterangan: 'x', version: d.item.version })).body
      ?.error === 'status_tidak_sesuai',
  )
  pk = await call(op, 'PATCH', `${B}/${p.id}/berkas/${k1.body.id}`, {
    keterangan: 'CV Maju Jaya Sentosa',
    version: d.item.version,
  })
  check(
    'ubah keterangan → 200',
    pk.status === 200 && (await detail(p.id)).pemilihan.dokumen[0].keterangan === 'CV Maju Jaya Sentosa',
    short(pk),
  )
  check(
    'ubah keterangan versi usang → 409',
    (await call(op, 'PATCH', `${B}/${p.id}/berkas/${k1.body.id}`, { keterangan: '', version: d.item.version }))
      .status === 409,
  )
  const k3 = await unggah(op, p.id, 'kualif', { bytes: pdf('kualif-3'), filename: 'kualif-c.pdf' })
  await unggah(op, p.id, 'kualif', ganti(k3.body.id))
  check(
    'hapus dokumen 2 versi → 200, kedua versi dihapus lunak',
    (await call(op, 'DELETE', `${B}/${p.id}/berkas/${k3.body.id}`)).status === 200 &&
      (
        await sql.query(
          'SELECT count(*)::int AS n FROM sdl_sumda_pengadaan_berkas WHERE (id=$1::uuid OR induk_id=$1::uuid) AND dihapus_at IS NOT NULL',
          [k3.body.id],
        )
      ).rows[0].n === 2,
  )
  check(
    'hapus dokumen oleh baca saja → 403',
    (await call(kabag, 'DELETE', `${B}/${p.id}/berkas/${k2.body.id}`)).status === 403,
  )
  log('   bagian G: spektek/HPS berupa daftar dokumen')
  d = await detail(p.id)
  check(
    'spektek: tiap unggah tanpa gantiId = dokumen sendiri (3 dokumen)',
    d.persiapan.spektek.dokumen.length === 3 &&
      d.persiapan.spektek.dokumen.every((x) => x.versi.length === 1) &&
      d.persiapan.hps.dokumen.length >= 1,
    JSON.stringify(d.persiapan.spektek.dokumen.map((x) => x.versi.length)),
  )
  const sk0 = d.persiapan.spektek.dokumen[0].id
  const gs = await unggah(op, p.id, 'spektek', ganti(sk0))
  d = await detail(p.id)
  check(
    'ganti spektek (gantiId) → versi 2,1 dokumen pertama',
    gs.status === 201 && d.persiapan.spektek.dokumen[0].versi.map((x) => x.versi).join(',') === '2,1',
    short(gs),
  )
  check('gantiId spektek untuk butir HPS → 400', (await unggah(op, p.id, 'hps', ganti(sk0))).status === 400)
  check(
    'hapus spektek lewat id versi pengganti → 409',
    (await call(op, 'DELETE', `${B}/${p.id}/berkas/${gs.body.id}`)).body?.error === 'status_tidak_sesuai',
  )
  check(
    'hapus satu dokumen spektek (masih ada lainnya) setelah Persiapan selesai → 200',
    (await call(op, 'DELETE', `${B}/${p.id}/berkas/${sk0}`)).status === 200 &&
      (await detail(p.id)).persiapan.spektek.dokumen.length === 2,
  )
  d = await detail(p.id)
  check(
    'hapus spektek kedua → 200',
    (await call(op, 'DELETE', `${B}/${p.id}/berkas/${d.persiapan.spektek.dokumen[0].id}`)).status === 200,
  )
  d = await detail(p.id)
  check(
    'hapus spektek terakhir setelah Persiapan selesai → 409 persiapan_terkunci',
    (await call(op, 'DELETE', `${B}/${p.id}/berkas/${d.persiapan.spektek.dokumen[0].id}`)).body?.error ===
      'persiapan_terkunci',
  )
  const hk = await call(op, 'DELETE', `${B}/${p.id}/berkas/${k2.body.id}`)
  check(
    'hapus dokumen kualifikasi kedua → 200, progres tetap 40%',
    hk.status === 200 && hk.body.item.fisik === 40,
    short(hk),
  )
  check('hapus ulang → 404', (await call(op, 'DELETE', `${B}/${p.id}/berkas/${k2.body.id}`)).status === 404)
  d = await detail(p.id)
  check(
    'dokumen terhapus hilang dari daftar, PDF-nya tetap terunduh',
    d.pemilihan.dokumen.length === 2 &&
      (await call(kabag, 'GET', `${B}/${p.id}/berkas/${k2.body.id}`)).bytes.equals(pdf('kualif-2')),
  )
  pm = await call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 1, version: d.item.version })
  check(
    'Pemilihan lengkap → tahap 2, progres 40%',
    pm.status === 200 && pm.body.item.tahap === 2 && pm.body.item.fisik === 40,
    short(pm),
  )
  const tl = await call(op, 'DELETE', `${B}/${p.id}/berkas/${t1.body.id}`)
  check(
    'setelah selesai, hapus satu-satunya dokumen penawaran → 409 pemilihan_terkunci',
    tl.body?.error === 'pemilihan_terkunci',
    short(tl),
  )
  check('setelah selesai, tambah dokumen tetap bisa → 201', (await unggah(op, p.id, 'tawar')).status === 201)
  check(
    '…lalu dokumen penawaran pertama boleh dihapus → 200',
    (await call(op, 'DELETE', `${B}/${p.id}/berkas/${t1.body.id}`)).status === 200,
  )

  log('\n6c. Kontrak (bagian D)')
  const K = (pid) => `${B}/${pid}`
  let t = (await detail(awalPemilihan.id)).item
  check(
    'kontrak sebelum tahapnya → 409 tahap_belum_dimulai',
    (
      await call(op, 'PUT', `${K(awalPemilihan.id)}/kontrak`, {
        nomor: '',
        tanggal: null,
        nilai: null,
        version: t.version,
      })
    ).body?.error === 'tahap_belum_dimulai' &&
      (await unggah(op, awalPemilihan.id, 'kontrak')).body?.error === 'tahap_belum_dimulai' &&
      (await call(op, 'POST', `${K(awalPemilihan.id)}/adendum`, { tanggal: '2026-05-01' })).body?.error ===
        'tahap_belum_dimulai',
  )
  t = (await detail(p.id)).item
  let kt = await call(op, 'POST', `${K(p.id)}/tahap-selesai`, { tahap: 2, version: t.version })
  check(
    'Kontrak kosong → 409 + daftar kurang',
    kt.body?.error === 'kontrak_belum_lengkap' && kt.body.kurang?.join(',') === 'dokumen,tanggal,nilai,termin',
    short(kt),
  )
  d = await detail(p.id)
  check(
    'detail kontrak kosong, progres 40%',
    d.kontrak?.jumlahLengkap === 0 && d.kontrak.jumlahButir === 4 && d.kontrak.sisaPagu === null && d.item.fisik === 40,
  )
  check(
    'kabag ubah kontrak → 403',
    (await call(kabag, 'PUT', `${K(p.id)}/kontrak`, { nomor: '', tanggal: null, nilai: null, version: t.version }))
      .status === 403,
  )
  check(
    'kunci asing kontrak → 400',
    (
      await call(op, 'PUT', `${K(p.id)}/kontrak`, {
        nomor: '',
        tanggal: null,
        nilai: null,
        pagu: 1,
        version: t.version,
      })
    ).status === 400,
  )
  check(
    'nilai kontrak pecahan → 400',
    (await call(op, 'PUT', `${K(p.id)}/kontrak`, { nomor: '', tanggal: null, nilai: '1.5', version: t.version }))
      .status === 400,
  )
  let kr = await call(op, 'PUT', `${K(p.id)}/kontrak`, {
    nomor: 'SPK/01/XII/2026',
    tanggal: '2026-12-15',
    nilai: '90000000',
    version: t.version,
  })
  check('simpan tanggal + nilai kontrak → progres 50%', kr.status === 200 && kr.body.item.fisik === 50, short(kr))
  check(
    'versi lama → 409',
    (await call(op, 'PUT', `${K(p.id)}/kontrak`, { nomor: '', tanggal: null, nilai: null, version: t.version }))
      .status === 409,
  )
  t = kr.body.item
  for (const [nama, termin] of [
    ['termin kosong', []],
    ['13 termin', Array.from({ length: 13 }, () => ({ persen: 1 }))],
    ['persen 0', [{ persen: 0 }]],
    ['persen 3 desimal', [{ persen: '33.333' }]],
    ['kunci asing termin', [{ persen: 50, jumlah: '1' }]],
  ]) {
    check(`${nama} → 400`, (await call(op, 'PUT', `${K(p.id)}/termin`, { termin, version: t.version })).status === 400)
  }
  check(
    'total > 100% → 400 termin_lebih_100',
    (await call(op, 'PUT', `${K(p.id)}/termin`, { termin: [{ persen: 60 }, { persen: 50 }], version: t.version })).body
      ?.error === 'termin_lebih_100',
  )
  let tr = await call(op, 'PUT', `${K(p.id)}/termin`, {
    termin: [
      { persen: '33.33', tanggal: '2027-01-10' },
      { persen: 33.33, tanggal: null },
    ],
    version: t.version,
  })
  check('termin sebagian (66,66%) tersimpan, belum lengkap', tr.status === 200 && tr.body.item.fisik === 50, short(tr))
  tr = await call(op, 'PUT', `${K(p.id)}/termin`, {
    termin: [
      { persen: '33.33', tanggal: '2027-01-10' },
      { persen: '33.33', tanggal: '2027-02-10' },
      { persen: '33.34', tanggal: '2027-03-10' },
    ],
    version: tr.body.item.version,
  })
  check('3 termin 100% bertanggal → progres 55%', tr.body?.item?.fisik === 55, short(tr))
  d = await detail(p.id)
  check(
    'rupiah termin dihitung, sisa pembulatan di termin terakhir',
    d.kontrak.termin.map((x) => x.jumlah).join(',') === '29997000,29997000,30006000' &&
      d.kontrak.totalPersen === '100' &&
      d.kontrak.termin[1].persen === '33.33',
    JSON.stringify(d.kontrak.termin),
  )
  check(
    'sisa pagu = nilai paket − nilai kontrak',
    d.kontrak.sisaPagu === String(BigInt(d.item.nilai) - 90000000n),
    `${d.item.nilai} ${d.kontrak.sisaPagu}`,
  )
  const kd = await unggah(op, p.id, 'kontrak', { bytes: pdf('kontrak-v1') })
  check('PDF kontrak → 201, progres 60%, bisaSelesai', kd.status === 201 && kd.body.item.fisik === 60, short(kd))
  log('   addendum')
  check('addendum tanpa tanggal → 400', (await call(op, 'POST', `${K(p.id)}/adendum`, { nomor: 'A1' })).status === 400)
  check(
    'kabag tambah addendum → 403',
    (await call(kabag, 'POST', `${K(p.id)}/adendum`, { tanggal: '2027-01-05' })).status === 403,
  )
  const a1 = await call(op, 'POST', `${K(p.id)}/adendum`, {
    nomor: 'ADD/01',
    tanggal: '2027-01-05',
    uraian: 'Perpanjangan waktu',
    nilai: null,
  })
  check(
    'addendum tanpa nilai baru → 201, nilai berlaku tetap',
    a1.status === 201 && (await detail(p.id)).kontrak.nilaiBerlaku === '90000000',
    short(a1),
  )
  const a2 = await call(op, 'POST', `${K(p.id)}/adendum`, {
    nomor: 'ADD/02',
    tanggal: '2027-02-01',
    uraian: 'Tambah kuantitas',
    nilai: '95000000',
  })
  d = await detail(p.id)
  check(
    'addendum dengan nilai baru → nilai berlaku, sisa pagu, termin ikut berubah',
    a2.status === 201 &&
      d.kontrak.nilaiBerlaku === '95000000' &&
      d.kontrak.sisaPagu === String(BigInt(d.item.nilai) - 95000000n) &&
      d.kontrak.termin[0].jumlah === '31663500' &&
      d.kontrak.adendum.map((x) => x.ke).join(',') === '1,2',
    JSON.stringify([d.kontrak.nilaiBerlaku, d.kontrak.termin.map((x) => x.jumlah)]),
  )
  check('PDF addendum tanpa adendumId → 400', (await unggah(op, p.id, 'adendum')).status === 400)
  check(
    'adendumId pada butir kontrak → 400',
    (await unggah(op, p.id, 'kontrak', { extra: [{ name: 'adendumId', value: a1.body.id }] })).status === 400,
  )
  const ap = await unggah(op, p.id, 'adendum', { extra: [{ name: 'adendumId', value: a1.body.id }] })
  check('PDF addendum 1 → 201', ap.status === 201, short(ap))
  d = await detail(p.id)
  check(
    'PDF addendum tercantum di addendum 1 saja',
    d.kontrak.adendum[0].versi.length === 1 && d.kontrak.adendum[1].versi.length === 0,
  )
  await unggah(op, p.id, 'adendum', { extra: [{ name: 'adendumId', value: a2.body.id }] })
  d = await detail(p.id)
  check(
    'versi PDF addendum dihitung per addendum (addendum 2 mulai v1)',
    d.kontrak.adendum[1].versi.map((x) => x.versi).join(',') === '1',
  )
  const pa = await call(op, 'PATCH', `${K(p.id)}/adendum/${a2.body.id}`, {
    nomor: 'ADD/02',
    tanggal: '2027-02-01',
    uraian: 'Tambah kuantitas',
    nilai: '92000000',
    version: d.item.version,
  })
  check(
    'ubah addendum → nilai berlaku 92 jt',
    pa.status === 200 && (await detail(p.id)).kontrak.nilaiBerlaku === '92000000',
    short(pa),
  )
  check(
    'hapus addendum oleh kabag → 403',
    (await call(kabag, 'DELETE', `${K(p.id)}/adendum/${a2.body.id}`)).status === 403,
  )
  check(
    'hapus addendum 2 → nilai berlaku kembali 90 jt',
    (await call(op, 'DELETE', `${K(p.id)}/adendum/${a2.body.id}`)).status === 200 &&
      (await detail(p.id)).kontrak.nilaiBerlaku === '90000000',
  )
  check('hapus ulang → 404', (await call(op, 'DELETE', `${K(p.id)}/adendum/${a2.body.id}`)).status === 404)
  check(
    'PDF ke addendum terhapus → 404',
    (await unggah(op, p.id, 'adendum', { extra: [{ name: 'adendumId', value: a2.body.id }] })).status === 404,
  )
  const kx = await unggah(op, p.id, 'kontrak', { bytes: pdf('kontrak-x'), filename: 'kontrak-x.pdf' })
  check(
    'bagian G: dokumen kontrak tambahan dihapus per dokumen → 200, dokumen pertama tetap',
    kx.status === 201 &&
      (await call(op, 'DELETE', `${B}/${p.id}/berkas/${kx.body.id}`)).status === 200 &&
      (await detail(p.id)).kontrak.daftarDokumen.some((x) => x.id === kd.body.id),
  )
  log('   hapus isian Kontrak (pemilik 2026-12-12)')
  check(
    'hapus sebelum tahap Kontrak → 409 tahap_belum_dimulai',
    (await call(op, 'DELETE', `${K(awalPemilihan.id)}/termin`)).body?.error === 'tahap_belum_dimulai',
  )
  for (const r of ['kontrak', 'kontrak/dokumen', 'termin']) {
    check(`kabag hapus ${r} → 403`, (await call(kabag, 'DELETE', `${K(p.id)}/${r}`)).status === 403)
    check(`hapus ${r} dengan query → 400`, (await call(op, 'DELETE', `${K(p.id)}/${r}?x=1`)).status === 400)
  }
  await unggah(op, p.id, 'kontrak', { bytes: pdf('kontrak-v2') })
  let hz = await call(op, 'DELETE', `${K(p.id)}/kontrak/dokumen`)
  d = await detail(p.id)
  check(
    'hapus PDF kontrak (semua versi) → 200, progres 55%',
    hz.status === 200 && d.kontrak.dokumen.length === 0 && !d.kontrak.lengkap.dokumen && d.item.fisik === 55,
    short(hz),
  )
  check('hapus PDF kontrak ulang → 404', (await call(op, 'DELETE', `${K(p.id)}/kontrak/dokumen`)).status === 404)
  check(
    'tahap-selesai tanpa PDF kontrak → kurang dokumen',
    (await call(op, 'POST', `${K(p.id)}/tahap-selesai`, { tahap: 2, version: d.item.version })).body?.kurang?.join(
      ',',
    ) === 'dokumen',
  )
  await unggah(op, p.id, 'kontrak', { bytes: pdf('kontrak-v3') })
  d = await detail(p.id)
  check(
    'unggah lagi → versi tampil mulai v1, progres 60%',
    d.kontrak.dokumen.map((x) => x.versi).join(',') === '1' && d.item.fisik === 60,
    JSON.stringify(d.kontrak.dokumen.map((x) => x.versi)),
  )
  hz = await call(op, 'DELETE', `${K(p.id)}/termin`)
  d = await detail(p.id)
  check(
    'hapus termin → 200, termin kosong, progres 55%',
    hz.status === 200 && d.kontrak.termin.length === 0 && d.item.fisik === 55,
    short(hz),
  )
  check('hapus termin ulang → 404', (await call(op, 'DELETE', `${K(p.id)}/termin`)).status === 404)
  await call(op, 'PUT', `${K(p.id)}/termin`, {
    termin: [
      { persen: '33.33', tanggal: '2027-01-10' },
      { persen: '33.33', tanggal: '2027-02-10' },
      { persen: '33.34', tanggal: '2027-03-10' },
    ],
    version: d.item.version,
  })
  hz = await call(op, 'DELETE', `${K(p.id)}/kontrak`)
  d = await detail(p.id)
  check(
    'hapus data kontrak → 200, nomor/tanggal/nilai kosong, progres 50%',
    hz.status === 200 &&
      d.kontrak.nomor === '' &&
      d.kontrak.tanggal === null &&
      d.kontrak.nilai === null &&
      d.item.fisik === 50,
    short(hz),
  )
  check('hapus data kontrak ulang → 404', (await call(op, 'DELETE', `${K(p.id)}/kontrak`)).status === 404)
  kr = await call(op, 'PUT', `${K(p.id)}/kontrak`, {
    nomor: 'SPK/01/XII/2026',
    tanggal: '2026-12-15',
    nilai: '90000000',
    version: d.item.version,
  })
  check('isi lagi → progres 60%', kr.body?.item?.fisik === 60, short(kr))
  t = (await detail(p.id)).item
  kt = await call(op, 'POST', `${K(p.id)}/tahap-selesai`, { tahap: 2, version: t.version })
  check(
    'Kontrak lengkap → tahap 3, progres 60%',
    kt.status === 200 && kt.body.item.tahap === 3 && kt.body.item.fisik === 60,
    short(kt),
  )
  t = kt.body.item
  check(
    'setelah selesai, termin < 100% → 409 kontrak_terkunci',
    (
      await call(op, 'PUT', `${K(p.id)}/termin`, {
        termin: [{ persen: 50, tanggal: '2027-01-10' }],
        version: t.version,
      })
    ).body?.error === 'kontrak_terkunci',
  )
  for (const r of ['kontrak', 'kontrak/dokumen', 'termin']) {
    check(
      `setelah selesai, hapus ${r} → 409 kontrak_terkunci`,
      (await call(op, 'DELETE', `${K(p.id)}/${r}`)).body?.error === 'kontrak_terkunci',
    )
  }
  check(
    'setelah selesai, kosongkan nilai → 409 kontrak_terkunci',
    (await call(op, 'PUT', `${K(p.id)}/kontrak`, { nomor: '', tanggal: '2026-12-15', nilai: null, version: t.version }))
      .body?.error === 'kontrak_terkunci',
  )
  const tub = await call(op, 'PUT', `${K(p.id)}/termin`, {
    termin: [
      { persen: 50, tanggal: '2027-01-10' },
      { persen: 50, tanggal: '2027-03-10' },
    ],
    version: t.version,
  })
  check('setelah selesai, termin tetap lengkap boleh diubah → 200', tub.status === 200, short(tub))
  t = tub.body.item

  log('\n6d. Pelaksanaan (bagian E)')
  const P2 = (pid) => `${B}/${pid}`
  check(
    'rapat sebelum tahapnya → 409 tahap_belum_dimulai',
    (await call(op, 'POST', `${P2(awalPemilihan.id)}/rapat`, { jenis: 'kickoff', tanggal: '2027-01-02', uraian: '' }))
      .body?.error === 'tahap_belum_dimulai',
  )
  check(
    'BAST sebelum tahapnya → 409 tahap_belum_dimulai',
    (await unggahPel(op, awalPemilihan.id, { butir: 'bast', terminKe: '1' })).body?.error === 'tahap_belum_dimulai',
  )
  d = await detail(p.id)
  check(
    'detail pelaksanaan: termin dari Kontrak (2 × 45 jt), belum ada isian, progres 60%',
    d.pelaksanaan?.jumlahLengkap === 0 &&
      d.pelaksanaan.jumlahButir === 3 &&
      d.pelaksanaan.termin.map((x) => `${x.ke}:${x.jumlah}:${x.bast.length}`).join(',') ===
        '1:45000000:0,2:45000000:0' &&
      d.pelaksanaan.kickoff === null &&
      d.item.fisik === 60,
    JSON.stringify(d.pelaksanaan?.termin),
  )
  let ps = await call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 3, version: d.item.version })
  check(
    'Pelaksanaan kosong → 409 + daftar kurang',
    ps.body?.error === 'pelaksanaan_belum_lengkap' && ps.body.kurang?.join(',') === 'kickoff,pengendalian,bast',
    short(ps),
  )
  for (const [nama, b] of [
    ['jenis asing', { jenis: 'rapat', tanggal: '2027-01-02', uraian: '' }],
    ['tanpa tanggal', { jenis: 'kickoff', tanggal: '', uraian: '' }],
    ['kunci asing', { jenis: 'kickoff', tanggal: '2027-01-02', uraian: '', lokasi: 'x' }],
    ['uraian > 500', { jenis: 'kickoff', tanggal: '2027-01-02', uraian: 'x'.repeat(501) }],
  ]) {
    check(`rapat ${nama} → 400`, (await call(op, 'POST', `${P2(p.id)}/rapat`, b)).status === 400)
  }
  check(
    'kabag tambah rapat → 403',
    (await call(kabag, 'POST', `${P2(p.id)}/rapat`, { jenis: 'kickoff', tanggal: '2027-01-02', uraian: '' })).status ===
      403,
  )
  const ko = await call(op, 'POST', `${P2(p.id)}/rapat`, {
    jenis: 'kickoff',
    tanggal: '2027-01-02',
    uraian: 'Kick off di ruang rapat Densus',
  })
  check('kick off → 201', ko.status === 201 && ko.body.id, short(ko))
  check(
    'kick off kedua → 409 kickoff_sudah_ada',
    (await call(op, 'POST', `${P2(p.id)}/rapat`, { jenis: 'kickoff', tanggal: '2027-01-03', uraian: '' })).body
      ?.error === 'kickoff_sudah_ada',
  )
  log('   berkas rapat')
  check('paparan tanpa rapatId → 400', (await unggahPel(op, p.id, { butir: 'paparan' })).status === 400)
  check('rapatId bentuk salah → 400', (await unggahPel(op, p.id, { butir: 'paparan', rapatId: 'x' })).status === 400)
  check(
    'rapat tidak ada → 404',
    (await unggahPel(op, p.id, { butir: 'paparan', rapatId: '00000000-0000-4000-8000-000000000000' })).status === 404,
  )
  check(
    'terminKe pada paparan → 400',
    (await unggahPel(op, p.id, { butir: 'paparan', rapatId: ko.body.id, terminKe: '1' })).status === 400,
  )
  check(
    'butir Persiapan lewat rute Pelaksanaan → 400',
    (await unggahPel(op, p.id, { butir: 'spektek' })).status === 400,
  )
  check(
    'butir Pelaksanaan lewat rute Persiapan → 400',
    (await unggah(op, p.id, 'bast', { extra: [{ name: 'terminKe', value: '1' }] })).status === 400,
  )
  check(
    'nama .exe → 400',
    (await unggahPel(op, p.id, { butir: 'paparan', rapatId: ko.body.id }, { filename: 'x.exe' })).body?.error ===
      'invalid_file_type',
  )
  check(
    'isi PDF bernama .png → 400',
    (await unggahPel(op, p.id, { butir: 'dokumentasi', rapatId: ko.body.id }, { filename: 'foto.png' })).body?.error ===
      'invalid_file_type',
  )
  check('kabag unggah → 403', (await unggahPel(kabag, p.id, { butir: 'paparan', rapatId: ko.body.id })).status === 403)
  const pp1 = await unggahPel(
    op,
    p.id,
    { butir: 'paparan', rapatId: ko.body.id },
    { bytes: pdf('paparan-ko'), filename: 'Paparan Kick Off.pdf' },
  )
  check('paparan kick off (PDF) → 201, progres tetap 60%', pp1.status === 201 && pp1.body.item.fisik === 60, short(pp1))
  const dk1 = await unggahPel(
    op,
    p.id,
    { butir: 'dokumentasi', rapatId: ko.body.id },
    { bytes: PNG, filename: 'foto-1.png', contentType: 'image/png' },
  )
  check(
    'dokumentasi (PNG) → 201, kick off lengkap, progres 65%',
    dk1.status === 201 && dk1.body.item.fisik === 65,
    short(dk1),
  )
  await unggahPel(
    op,
    p.id,
    { butir: 'dokumentasi', rapatId: ko.body.id },
    { bytes: PNG, filename: 'foto-2.png', contentType: 'image/png' },
  )
  d = await detail(p.id)
  check(
    'detail kick off: 1 paparan, 2 dokumentasi, tipe berkas',
    d.pelaksanaan.kickoff?.lengkap === true &&
      d.pelaksanaan.kickoff.paparan.length === 1 &&
      d.pelaksanaan.kickoff.dokumentasi.length === 2 &&
      d.pelaksanaan.kickoff.dokumentasi[0].versi[0].tipe === 'png' &&
      d.pelaksanaan.kickoff.uraian === 'Kick off di ruang rapat Densus',
  )
  check(
    'foto terunduh byte-identik',
    (await call(kabag, 'GET', `${B}/${p.id}/berkas/${dk1.body.id}`)).bytes.equals(PNG),
  )
  const gp = await unggahPel(
    op,
    p.id,
    { butir: 'paparan', rapatId: ko.body.id, gantiId: pp1.body.id },
    { bytes: pdf('paparan-ko-2'), filename: 'Paparan Kick Off rev.pdf' },
  )
  d = await detail(p.id)
  check(
    'ganti paparan → versi 2,1 pada dokumen yang sama',
    gp.status === 201 &&
      d.pelaksanaan.kickoff.paparan.length === 1 &&
      d.pelaksanaan.kickoff.paparan[0].versi.map((x) => x.versi).join(',') === '2,1',
    short(gp),
  )
  check(
    'gantiId jenis berbeda → 400',
    (
      await unggahPel(
        op,
        p.id,
        { butir: 'dokumentasi', rapatId: ko.body.id, gantiId: pp1.body.id },
        { bytes: PNG, filename: 'f.png' },
      )
    ).status === 400,
  )
  check(
    'gantiId paparan pada BAST → 404',
    (await unggahPel(op, p.id, { butir: 'bast', terminKe: '1', gantiId: pp1.body.id })).status === 404,
  )
  log('   rapat pengendalian')
  const rp1 = await call(op, 'POST', `${P2(p.id)}/rapat`, {
    jenis: 'pengendalian',
    tanggal: '2027-02-01',
    uraian: 'Rapat pengendalian I',
  })
  const rp2 = await call(op, 'POST', `${P2(p.id)}/rapat`, { jenis: 'pengendalian', tanggal: '2027-01-15', uraian: '' })
  check(
    'dua rapat pengendalian → 201, bernomor urut tanggal',
    rp1.status === 201 &&
      rp2.status === 201 &&
      (await detail(p.id)).pelaksanaan.pengendalian.map((x) => `${x.ke}:${x.tanggal}`).join(',') ===
        '1:2027-01-15,2:2027-02-01',
  )
  check(
    'gantiId dari rapat lain → 404',
    (await unggahPel(op, p.id, { butir: 'paparan', rapatId: rp1.body.id, gantiId: pp1.body.id })).status === 404,
  )
  await unggahPel(op, p.id, { butir: 'paparan', rapatId: rp1.body.id })
  check('pengendalian baru paparan → belum lengkap (65%)', (await detail(p.id)).item.fisik === 65)
  const dp = await unggahPel(
    op,
    p.id,
    { butir: 'dokumentasi', rapatId: rp1.body.id },
    { bytes: PNG, filename: 'rapat.png' },
  )
  check('pengendalian lengkap → 70%', dp.body?.item?.fisik === 70, short(dp))
  log('   BAST termin')
  check('BAST tanpa terminKe → 400', (await unggahPel(op, p.id, { butir: 'bast' })).status === 400)
  check('BAST termin 13 → 400', (await unggahPel(op, p.id, { butir: 'bast', terminKe: '13' })).status === 400)
  check(
    'BAST termin 3 (tidak ada di Kontrak) → 404',
    (await unggahPel(op, p.id, { butir: 'bast', terminKe: '3' })).status === 404,
  )
  check(
    'rapatId pada BAST → 400',
    (await unggahPel(op, p.id, { butir: 'bast', terminKe: '1', rapatId: ko.body.id })).status === 400,
  )
  let bs = await unggahPel(op, p.id, { butir: 'bast', terminKe: '1' }, { bytes: PNG, filename: 'BAST termin 1.png' })
  check('BAST termin 1 (gambar) → 201, progres 75%', bs.status === 201 && bs.body.item.fisik === 75, short(bs))
  bs = await unggahPel(
    op,
    p.id,
    { butir: 'bast', terminKe: '2' },
    { bytes: pdf('bast-2'), filename: 'BAST termin 2.pdf' },
  )
  check(
    'BAST termin 2 → 80%, semua butir lengkap',
    bs.body?.item?.fisik === 80 && (await detail(p.id)).pelaksanaan.bisaSelesai === true,
    short(bs),
  )
  await unggahPel(
    op,
    p.id,
    { butir: 'bast', terminKe: '1' },
    { bytes: pdf('bast-1b'), filename: 'BAST termin 1 rev.pdf' },
  )
  d = await detail(p.id)
  check(
    'bagian G: BAST termin 1 kedua = dokumen sendiri (2 dokumen)',
    d.pelaksanaan.termin[0].bastDokumen.length === 2 && d.pelaksanaan.termin[1].bastDokumen.length === 1,
  )
  const gb = await unggahPel(
    op,
    p.id,
    { butir: 'bast', terminKe: '1', gantiId: d.pelaksanaan.termin[0].bastDokumen[0].id },
    { bytes: pdf('bast-1c') },
  )
  check(
    'ganti BAST termin 1 (gantiId) → versi baru dokumen itu',
    gb.status === 201 &&
      (await detail(p.id)).pelaksanaan.termin[0].bastDokumen[0].versi.map((x) => x.versi).join(',') === '2,1',
    short(gb),
  )
  check(
    'gantiId BAST termin 1 untuk termin 2 → 404',
    (await unggahPel(op, p.id, { butir: 'bast', terminKe: '2', gantiId: d.pelaksanaan.termin[0].bastDokumen[0].id }))
      .status === 404,
  )
  d = await detail(p.id)
  check(
    'BAST termin: semua versi aktif 3,2,1 (termin 1) dan 1 (termin 2)',
    d.pelaksanaan.termin[0].bast.map((x) => x.versi).join(',') === '3,2,1' &&
      d.pelaksanaan.termin[1].bast.map((x) => x.versi).join(',') === '1',
  )
  check(
    'termin Kontrak dikurangi padahal termin 2 ber-BAST → 409 termin_ber_bast',
    (
      await call(op, 'PUT', `${K(p.id)}/termin`, {
        termin: [{ persen: 100, tanggal: '2027-01-10' }],
        version: d.item.version,
      })
    ).body?.error === 'termin_ber_bast',
  )
  log('   hapus & ubah')
  check(
    'hapus lewat id versi pengganti → 409',
    (await call(op, 'DELETE', `${P2(p.id)}/pelaksanaan/berkas/${gp.body.id}`)).body?.error === 'status_tidak_sesuai',
  )
  check(
    'hapus berkas rapat oleh kabag → 403',
    (await call(kabag, 'DELETE', `${P2(p.id)}/pelaksanaan/berkas/${pp1.body.id}`)).status === 403,
  )
  check(
    'hapus BAST lewat rute dokumen Pemilihan → 409',
    (await call(op, 'DELETE', `${B}/${p.id}/berkas/${bs.body.id}`)).body?.error === 'status_tidak_sesuai',
  )
  let hp = await call(op, 'DELETE', `${P2(p.id)}/pelaksanaan/berkas/${pp1.body.id}`)
  check(
    'hapus paparan kick off (2 versi) → 200, kick off belum lengkap (75%)',
    hp.status === 200 &&
      hp.body.item.fisik === 75 &&
      (
        await sql.query(
          'SELECT count(*)::int AS n FROM sdl_sumda_pengadaan_berkas WHERE (id=$1::uuid OR induk_id=$1::uuid) AND dihapus_at IS NOT NULL',
          [pp1.body.id],
        )
      ).rows[0].n === 2,
    short(hp),
  )
  await unggahPel(op, p.id, { butir: 'paparan', rapatId: ko.body.id })
  hp = await call(op, 'DELETE', `${P2(p.id)}/pelaksanaan/bast/2`)
  check('hapus BAST termin 2 → 200, progres 75%', hp.status === 200 && hp.body.item.fisik === 75, short(hp))
  check('hapus BAST termin 2 ulang → 404', (await call(op, 'DELETE', `${P2(p.id)}/pelaksanaan/bast/2`)).status === 404)
  check('hapus BAST termin 13 → 404', (await call(op, 'DELETE', `${P2(p.id)}/pelaksanaan/bast/13`)).status === 404)
  await unggahPel(op, p.id, { butir: 'bast', terminKe: '2' })
  d = await detail(p.id)
  check(
    'ubah rapat versi usang → 409',
    (
      await call(op, 'PATCH', `${P2(p.id)}/rapat/${rp2.body.id}`, {
        tanggal: '2027-01-16',
        uraian: 'x',
        version: d.item.version - 1,
      })
    ).status === 409,
  )
  const ur = await call(op, 'PATCH', `${P2(p.id)}/rapat/${rp2.body.id}`, {
    tanggal: '2027-01-16',
    uraian: 'Rapat pengendalian awal',
    version: d.item.version,
  })
  check(
    'ubah rapat → 200',
    ur.status === 200 && (await detail(p.id)).pelaksanaan.pengendalian[0].uraian === 'Rapat pengendalian awal',
    short(ur),
  )
  check(
    'hapus rapat lewat paket lain yang belum Pelaksanaan → 409, rapat tetap',
    (await call(op, 'DELETE', `${P2(awalPemilihan.id)}/rapat/${rp2.body.id}`)).status === 409 &&
      (
        await sql.query('SELECT dihapus_at IS NULL AS a FROM sdl_sumda_pengadaan_rapat WHERE id=$1::uuid', [
          rp2.body.id,
        ])
      ).rows[0].a,
  )
  check(
    'hapus rapat pengendalian kosong → 200',
    (await call(op, 'DELETE', `${P2(p.id)}/rapat/${rp2.body.id}`)).status === 200,
  )
  log('   review D1: batas berkas rapat per paket (termasuk rapat/berkas yang sudah dihapus)')
  // 500 baris tiruan (salinan berkas dokumentasi rapat I, kunci storage unik) di rapat yang sudah dihapus → unggah ke rapat lain ditolak.
  await sql.query(
    `INSERT INTO sdl_sumda_pengadaan_berkas(paket_id,butir,versi,filename,size_bytes,sha256,body,storage_key,created_by,rapat_id,dihapus_at,dihapus_by)
     SELECT paket_id,butir,10000+g,filename,size_bytes,sha256,body,CASE WHEN storage_key IS NULL THEN NULL ELSE storage_key||'-uji-d1-'||g END,
            created_by,$2::uuid,now(),created_by
       FROM sdl_sumda_pengadaan_berkas, generate_series(1,500) g WHERE id=$1::uuid`,
    [dp.body.id, rp2.body.id],
  )
  const d1 = await unggahPel(
    op,
    p.id,
    { butir: 'dokumentasi', rapatId: ko.body.id },
    { bytes: PNG, filename: 'd1.png', contentType: 'image/png' },
  )
  check(
    'berkas rapat ke-501 per paket (siklus hapus rapat) → 409 batas_berkas',
    d1.body?.error === 'batas_berkas',
    short(d1),
  )
  await sql.query('DELETE FROM sdl_sumda_pengadaan_berkas WHERE rapat_id=$1::uuid AND versi > 10000', [rp2.body.id])
  d = await detail(p.id)
  ps = await call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 3, version: d.item.version })
  check(
    'Pelaksanaan lengkap → tahap 4, progres 80%',
    ps.status === 200 && ps.body.item.tahap === 4 && ps.body.item.fisik === 80,
    short(ps),
  )
  t = ps.body.item
  check(
    'setelah selesai, hapus paparan kick off satu-satunya → 409 pelaksanaan_terkunci',
    (
      await call(
        op,
        'DELETE',
        `${P2(p.id)}/pelaksanaan/berkas/${(await detail(p.id)).pelaksanaan.kickoff.paparan[0].id}`,
      )
    ).body?.error === 'pelaksanaan_terkunci',
  )
  check(
    'setelah selesai, hapus BAST → 409 pelaksanaan_terkunci',
    (await call(op, 'DELETE', `${P2(p.id)}/pelaksanaan/bast/1`)).body?.error === 'pelaksanaan_terkunci',
  )
  check(
    'setelah selesai, hapus satu-satunya rapat pengendalian → 409',
    (await call(op, 'DELETE', `${P2(p.id)}/rapat/${rp1.body.id}`)).body?.error === 'pelaksanaan_terkunci',
  )
  check(
    'setelah selesai, rapat pengendalian baru tetap boleh → 201',
    (await call(op, 'POST', `${P2(p.id)}/rapat`, { jenis: 'pengendalian', tanggal: '2027-03-01', uraian: '' }))
      .status === 201,
  )
  t = (await detail(p.id)).item

  log('\n6e. Serah Terima (bagian F): cukup BAST, lalu selesai')
  check(
    'BAST serah terima sebelum tahapnya → 409 tahap_belum_dimulai',
    (await unggahST(op, awalPemilihan.id)).body?.error === 'tahap_belum_dimulai',
  )
  d = await detail(p.id)
  check(
    'detail serahTerima kosong, progres 80%',
    d.serahTerima?.bast.length === 0 &&
      d.serahTerima.lengkap === false &&
      d.serahTerima.bisaSelesai === false &&
      d.item.fisik === 80,
    JSON.stringify(d.serahTerima),
  )
  let st = await call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 4, version: t.version })
  check(
    'Serah Terima tanpa BAST → 409 + kurang bast',
    st.body?.error === 'serah_terima_belum_lengkap' && st.body.kurang?.join(',') === 'bast',
    short(st),
  )
  check(
    'tahap-selesai tahap 5 → 400',
    (await call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 5, version: t.version })).status === 400,
  )
  check('kabag unggah BAST serah terima → 403', (await unggahST(kabag, p.id)).status === 403)
  check('field asing → 400', (await unggahST(op, p.id, { fields: { terminKe: '1' } })).status === 400)
  check('.exe → 400', (await unggahST(op, p.id, { filename: 'x.exe' })).body?.error === 'invalid_file_type')
  check('PDF bernama .png → 400', (await unggahST(op, p.id, { filename: 'x.png' })).body?.error === 'invalid_file_type')
  st = await unggahST(op, p.id, { bytes: PNG, filename: 'BAST serah terima.png', contentType: 'image/png' })
  check(
    'BAST serah terima (gambar) → 201, progres 90%',
    st.status === 201 && st.body.item.fisik === 90 && st.body.item.status !== 'Selesai',
    short(st),
  )
  st = await unggahST(op, p.id)
  d = await detail(p.id)
  check(
    'bagian G: BAST serah terima kedua = dokumen sendiri',
    d.serahTerima.dokumen.length === 2 && d.serahTerima.dokumen.every((x) => x.versi.length === 1),
  )
  const gst = await unggahST(op, p.id, { fields: { gantiId: d.serahTerima.dokumen[0].id } })
  check(
    'ganti BAST serah terima (gantiId) → versi 2,1',
    gst.status === 201 && (await detail(p.id)).serahTerima.dokumen[0].versi.map((x) => x.versi).join(',') === '2,1',
    short(gst),
  )
  check(
    'gantiId BAST termin untuk serah terima → 404',
    (await unggahST(op, p.id, { fields: { gantiId: d.pelaksanaan.termin[0].bastDokumen[0].id } })).status === 404,
  )
  check('gantiId bentuk salah → 400', (await unggahST(op, p.id, { fields: { gantiId: 'x' } })).status === 400)
  log('   bagian G: dokumen kontrak berupa daftar')
  const kb = await unggah(op, p.id, 'kontrak', { bytes: pdf('kontrak-2'), filename: 'kontrak-lampiran.pdf' })
  d = await detail(p.id)
  check('dokumen kontrak kedua = dokumen sendiri', kb.status === 201 && d.kontrak.daftarDokumen.length >= 2, short(kb))
  check(
    'hapus satu dokumen kontrak setelah Kontrak selesai (masih ada lainnya) → 200',
    (await call(op, 'DELETE', `${B}/${p.id}/berkas/${kb.body.id}`)).status === 200,
  )
  d = await detail(p.id)
  while (d.kontrak.daftarDokumen.length > 1) {
    await call(op, 'DELETE', `${B}/${p.id}/berkas/${d.kontrak.daftarDokumen[0].id}`)
    d = await detail(p.id)
  }
  check(
    'hapus dokumen kontrak terakhir setelah Kontrak selesai → 409 kontrak_terkunci',
    (await call(op, 'DELETE', `${B}/${p.id}/berkas/${d.kontrak.daftarDokumen[0].id}`)).body?.error ===
      'kontrak_terkunci',
  )
  d = await detail(p.id)
  check(
    'unggah ulang → versi 3,2,1; BAST termin tidak tercampur',
    d.serahTerima.bast.map((x) => x.versi).join(',') === '3,2,1' &&
      d.serahTerima.bast[0].tipe === 'pdf' &&
      d.serahTerima.bisaSelesai === true &&
      d.pelaksanaan.termin.every((x) => x.bast.every((v) => v.id !== st.body.id)),
  )
  check(
    'BAST serah terima tidak bisa dihapus lewat rute lain → 404/409',
    (await call(op, 'DELETE', `${P2(p.id)}/pelaksanaan/berkas/${st.body.id}`)).status === 404 &&
      (await call(op, 'DELETE', `${B}/${p.id}/berkas/${st.body.id}`)).status === 409,
  )
  check('BAST serah terima terunduh', (await call(kabag, 'GET', `${B}/${p.id}/berkas/${st.body.id}`)).status === 200)
  check(
    'tandai Serah Terima versi usang → 409',
    (await call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 4, version: d.item.version - 1 })).status === 409,
  )
  check(
    'kabag tandai Serah Terima → 403',
    (await call(kabag, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 4, version: d.item.version })).status === 403,
  )
  st = await call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 4, version: d.item.version })
  const hariWib = (await sql.query("SELECT ((now() AT TIME ZONE 'Asia/Jakarta')::date)::text AS d")).rows[0].d
  check(
    'Serah Terima selesai → paket Selesai, 100%, tanggal serah terima hari ini',
    st.status === 200 &&
      st.body.item.status === 'Selesai' &&
      st.body.item.fisik === 100 &&
      st.body.item.tanggalSerahTerima === hariWib,
    short(st),
  )
  t = st.body.item
  check(
    'tandai lagi setelah Selesai → 409',
    (await call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: 4, version: t.version })).status === 409,
  )
  st = await unggahST(op, p.id, { bytes: pdf('bast-akhir-3') })
  check(
    'setelah Selesai BAST tetap bisa diunggah ulang (versi 3), tetap 100%',
    st.status === 201 && st.body.item.fisik === 100 && st.body.item.status === 'Selesai',
    short(st),
  )
  check(
    'riwayat serah terima tercatat',
    (await detail(p.id)).riwayat.some((h) => h.ringkasan.includes('Serah Terima ditandai selesai')),
  )
  t = st.body.item

  log('\n7. Paket Dibatalkan & paket lama')
  const bt = await buat('Batal')
  const bb = (
    await call(op, 'POST', `${B}/${bt.id}/progres`, {
      status: 'Dibatalkan',
      catatan: 'Anggaran dialihkan',
      version: bt.version,
    })
  ).body.item
  check(
    'paket Dibatalkan: SPH/HPS/berkas/tahap-selesai → 409',
    (await sph(op, bt.id)).status === 409 &&
      (await call(op, 'PUT', `${B}/${bt.id}/hps`, { nilai: '1', version: bb.version })).status === 409 &&
      (await unggah(op, bt.id, 'spektek')).status === 409 &&
      (await call(op, 'POST', `${B}/${bt.id}/tahap-selesai`, { tahap: 0, version: bb.version })).status === 409,
  )
  const lama = await buat('Lama')
  await sql.query('UPDATE sdl_sumda_pengadaan SET tahap=2,fisik=73,status=$2 WHERE id=$1::uuid', [lama.id, 'Berjalan'])
  d = await detail(lama.id)
  check(
    'U2: paket lama tahap Kontrak → progres 40% (bukan 73), tahap 0–1 selesai data lama',
    d.item.fisik === 40 && d.tahapSelesai[0].dataLama && d.tahapSelesai[1].dataLama && !d.tahapSelesai[2].selesai,
    JSON.stringify(d.tahapSelesai),
  )
  const daftar = (await call(kabag, 'GET', `${B}?q=${encodeURIComponent(`${PREFIX}Lama`)}`)).body
  const rk = (await call(kabag, 'GET', `${B}/ringkasan`)).body
  check(
    'daftar + ringkasan memakai progres hitungan',
    daftar.items[0]?.fisik === 40 && rk.tindakLanjut.every((x) => x.id !== lama.id || x.fisik === 40),
  )

  log('\n8. Audit')
  const ids = (await sql.query(`SELECT id::text FROM sdl_sumda_pengadaan WHERE nama LIKE '${PREFIX}%'`)).rows.map(
    (r) => r.id,
  )
  const ev = (
    await sql.query(
      "SELECT event_key, metadata::text AS m FROM sdl_audit_events WHERE subject_type='subbagsumda.pengadaan' AND subject_id = ANY($1::text[])",
      [ids],
    )
  ).rows
  const keys = new Set(ev.map((x) => x.event_key.replace('subbagsumda.pengadaan.', '')))
  check(
    'audit unggah Pemilihan memuat butir',
    ev.some((x) => x.event_key.endsWith('persiapan.berkas.add') && x.m.includes('"kualif"')),
  )
  check(
    'audit Kontrak tercatat',
    [
      'kontrak.update',
      'kontrak.termin',
      'kontrak.adendum.add',
      'kontrak.adendum.delete',
      'kontrak.delete',
      'kontrak.dokumen.delete',
      'kontrak.termin.delete',
      'persiapan.berkas.update',
      'pelaksanaan.rapat.add',
      'pelaksanaan.rapat.update',
      'pelaksanaan.rapat.delete',
      'pelaksanaan.berkas.add',
      'pelaksanaan.berkas.delete',
      'pelaksanaan.bast.delete',
      'serah_terima.berkas.add',
      'serah_terima',
    ].every((k) => ev.some((x) => x.event_key.endsWith(k))),
  )
  check(
    'event audit Persiapan tercatat',
    [
      'persiapan.sph.add',
      'persiapan.sph.update',
      'persiapan.sph.delete',
      'persiapan.berkas.add',
      'persiapan.berkas.download',
      'persiapan.hps',
      'persiapan.durasi',
      'tahap_selesai',
    ].every((k) => keys.has(k)),
    [...keys].join(','),
  )
  check(
    'review C2: audit unggah BAST termin mencatat termin, ganti versi mencatat ganti',
    ev.some((x) => x.event_key === 'subbagsumda.pengadaan.pelaksanaan.berkas.add' && x.m.includes('"termin"')) &&
      ev.some((x) => x.event_key.endsWith('.berkas.add') && x.m.includes('"ganti": true')),
  )
  check(
    'metadata audit tanpa penyedia/nilai/nama berkas',
    ev.every((x) => !x.m.includes('CV ') && !x.m.includes('96000000') && !x.m.includes('.pdf')),
  )
  await bersihkan()
}

main()
  .catch((e) => {
    console.error(e)
    fail++
  })
  .finally(async () => {
    await sql.end()
    await db.close()
    process.exit(fail ? 1 : 0)
  })
