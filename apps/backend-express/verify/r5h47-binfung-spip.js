import { createHash } from 'node:crypto'
import { crc32 } from 'node:zlib'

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
const B = '/api/v1/subbagbinfung/spip'
const SUBJ = 'subbagbinfung.spip'
const PREFIX = 'UJI-R5H47-'
const KODE = '9947'

const pdf = (tag) =>
  Buffer.from(
    '%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
      `3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\n% ${tag}\ntrailer <</Root 1 0 R>>\n%%EOF\n`,
    'latin1',
  )
function zip(files) {
  const lokal = []
  const pusat = []
  let off = 0
  for (const { name, text } of files) {
    const data = Buffer.from(text, 'utf8')
    const nm = Buffer.from(name)
    const crc = crc32(data)
    const h = Buffer.alloc(30)
    h.writeUInt32LE(0x04034b50, 0)
    h.writeUInt16LE(20, 4)
    h.writeUInt32LE(crc, 14)
    h.writeUInt32LE(data.length, 18)
    h.writeUInt32LE(data.length, 22)
    h.writeUInt16LE(nm.length, 26)
    lokal.push(h, nm, data)
    const c = Buffer.alloc(46)
    c.writeUInt32LE(0x02014b50, 0)
    c.writeUInt16LE(20, 4)
    c.writeUInt16LE(20, 6)
    c.writeUInt32LE(crc, 16)
    c.writeUInt32LE(data.length, 20)
    c.writeUInt32LE(data.length, 24)
    c.writeUInt16LE(nm.length, 28)
    c.writeUInt32LE(off, 42)
    pusat.push(c, nm)
    off += 30 + nm.length + data.length
  }
  const cd = Buffer.concat(pusat)
  const e = Buffer.alloc(22)
  e.writeUInt32LE(0x06054b50, 0)
  e.writeUInt16LE(files.length, 8)
  e.writeUInt16LE(files.length, 10)
  e.writeUInt32LE(cd.length, 12)
  e.writeUInt32LE(off, 16)
  return Buffer.concat([...lokal, cd, e])
}
const CT = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'
const office = (inti, tag, ...lain) =>
  zip([
    { name: '[Content_Types].xml', text: CT },
    { name: inti, text: `<x>${tag}</x>` },
    ...lain.map((name) => ({ name, text: 'x' })),
  ])
const docx = (tag, ...lain) => office('word/document.xml', tag, ...lain)
const xlsx = (tag, ...lain) => office('xl/workbook.xml', tag, ...lain)
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32, 1)])
const sha = (b) => createHash('sha256').update(b).digest('hex')

async function actorFor(username) {
  const id = username === 'superadmin' ? await db.superadminUserId() : await db.userIdByUsername(username)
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
const unggah = (a, path, bytes, { filename = 'data-dukung.pdf', catatan, lain } = {}) =>
  call(a, 'POST', path, undefined, {
    multipart: [
      { name: 'file', filename, contentType: 'application/octet-stream', bytes },
      ...(catatan !== undefined ? [{ name: 'catatan', value: catatan }] : []),
      ...(lain ? [{ name: lain, value: 'x' }] : []),
    ],
  })
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 180)}`

async function bersihkan() {
  const org = (
    await sql.query(`SELECT id::text FROM sdl_binfung_spip_organisasi WHERE nama LIKE '${PREFIX}%'`)
  ).rows.map((r) => r.id)
  const ur = (await sql.query(`SELECT id::text FROM sdl_binfung_spip_uraian WHERE judul LIKE '${PREFIX}%'`)).rows.map(
    (r) => r.id,
  )
  const bt = (
    await sql.query('SELECT id::text FROM sdl_binfung_spip_butir WHERE uraian_id = ANY($1::uuid[])', [ur])
  ).rows.map((r) => r.id)
  const kg = (
    await sql.query(
      'SELECT id::text FROM sdl_binfung_spip_kegiatan WHERE organisasi_id = ANY($1::uuid[]) OR butir_id = ANY($2::uuid[])',
      [org, bt],
    )
  ).rows.map((r) => r.id)
  const berkas = 'SELECT id FROM sdl_binfung_spip_berkas WHERE kegiatan_id = ANY($1::uuid[])'
  await sql.query('DELETE FROM sdl_binfung_spip_riwayat WHERE kegiatan_id = ANY($1::uuid[])', [kg])
  await sql.query(`DELETE FROM sdl_binfung_spip_berkas_versi WHERE berkas_id IN (${berkas})`, [kg])
  await sql.query('DELETE FROM sdl_binfung_spip_berkas WHERE kegiatan_id = ANY($1::uuid[])', [kg])
  await sql.query('DELETE FROM sdl_binfung_spip_kegiatan WHERE id = ANY($1::uuid[])', [kg])
  await sql.query('DELETE FROM sdl_binfung_spip_butir WHERE id = ANY($1::uuid[])', [bt])
  await sql.query('DELETE FROM sdl_binfung_spip_uraian WHERE id = ANY($1::uuid[])', [ur])
  await sql.query('DELETE FROM sdl_binfung_spip_organisasi WHERE id = ANY($1::uuid[])', [org])
  await sql.query(`DELETE FROM sdl_audit_events WHERE subject_type='${SUBJ}' AND subject_id = ANY($1::text[])`, [
    [...org, ...ur, ...bt, ...kg, ...dihapus],
  ])
}
/** Id master yang dihapus lewat API (D1) — auditnya ikut dibersihkan. */
const dihapus = []

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const nama = ['op-subbagbinfung', 'staf-subbagbinfung', 'kasubbagbinfung', 'kabagrenmin', 'kasubbagsumda']
  const mcp = (
    await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])
  ).rows
  if (mcp.length) throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}`)
  const [op, staf, ka, kabag, sumda] = await Promise.all(nama.map(actorFor))
  const sa = await actorFor('superadmin')
  await bersihkan()
  const hitung = async () =>
    (
      await sql.query(`SELECT
      (SELECT count(*) FROM sdl_binfung_spip_kegiatan)::int AS k, (SELECT count(*) FROM sdl_binfung_spip_berkas)::int AS b,
      (SELECT count(*) FROM sdl_binfung_spip_berkas_versi)::int AS v`)
    ).rows[0]

  log('\nA. Capabilities per akun')
  const cap = async (a) => (await call(a, 'GET', `${B}/capabilities`)).body
  const [cOp, cStaf, cKa, cKab, cSumda] = await Promise.all([op, staf, ka, kabag, sumda].map(cap))
  check('op: read + manage, tanpa master', cOp?.canRead && cOp.canManage && !cOp.canMaster, JSON.stringify(cOp))
  check('staf: read + manage, tanpa master', cStaf?.canRead && cStaf.canManage && !cStaf.canMaster)
  check('kasubbagbinfung: read + manage + master', cKa?.canRead && cKa.canManage && cKa.canMaster)
  check('kabagrenmin: read saja', cKab?.canRead && !cKab.canManage && !cKab.canMaster)
  check('kasubbagsumda (unit lain): tanpa hak', cSumda && !cSumda.canRead && !cSumda.canManage && !cSumda.canMaster)
  check(
    'capabilities: 7 klasifikasi, 3 jenis, 6 tipe, batas D2',
    cOp.klasifikasi.map((k) => k.kode).join(',') === 'undangan,sprin,notulen,absen,foto,laporan,lainnya' &&
      cOp.jenisOrganisasi.map((k) => k.kode).join(',') === 'bag,dit,profos' &&
      cOp.tipe.join(',') === 'pdf,jpg,png,docx,xlsx,pptx' &&
      cOp.maksBerkas === 20 &&
      cOp.maksBerkasTotal === 60 &&
      cOp.maksVersi === 20 &&
      cOp.maksUkuran === 10 << 20 &&
      Number.isInteger(cOp.tahunBerjalan),
  )
  check(
    'superadmin → 403',
    (await call(sa, 'GET', `${B}/capabilities`)).status === 403 &&
      (await call(sa, 'GET', `${B}/uraian`)).status === 403,
  )
  check('kasubbagsumda daftar → 403', (await call(sumda, 'GET', `${B}/kegiatan?tahun=2026`)).status === 403)

  log('\nB. Master: organisasi, uraian, butir')
  const buatOrg = (a, o) => call(a, 'POST', `${B}/organisasi`, o)
  const r1 = await buatOrg(ka, { nama: `${PREFIX}Bagian Renmin`, jenis: 'bag', urutan: 1 })
  check('kasubbag tambah organisasi → 201', r1.status === 201 && r1.body?.item?.jenisLabel === 'Bag', short(r1))
  const org1 = r1.body?.item
  const org2 = (await buatOrg(ka, { nama: `${PREFIX}Dit Samapta`, jenis: 'dit' })).body?.item
  check(
    'nama ganda (huruf/spasi beda) → 409 nama_sudah_dipakai',
    (await buatOrg(ka, { nama: `  ${PREFIX.toLowerCase()}bagian   renmin `, jenis: 'bag' })).body?.error ===
      'nama_sudah_dipakai',
  )
  check('jenis tak dikenal → 400', (await buatOrg(ka, { nama: `${PREFIX}X`, jenis: 'polres' })).status === 400)
  check(
    'kunci asing di body → 400',
    (await buatOrg(ka, { nama: `${PREFIX}Y`, jenis: 'bag', aktif: true })).status === 400,
  )
  check('operator tambah organisasi → 403', (await buatOrg(op, { nama: `${PREFIX}Z`, jenis: 'bag' })).status === 403)
  check('kabag tambah organisasi → 403', (await buatOrg(kabag, { nama: `${PREFIX}Z`, jenis: 'bag' })).status === 403)
  check(
    'PATCH organisasi version lama → 409',
    (await call(ka, 'PATCH', `${B}/organisasi/${org1.id}`, { urutan: 2, version: 9 })).body?.error ===
      'version_conflict',
  )
  const p1 = await call(ka, 'PATCH', `${B}/organisasi/${org1.id}`, { urutan: 2, version: 1 })
  check('PATCH organisasi → version 2', p1.body?.item?.version === 2 && p1.body.item.urutan === 2, short(p1))
  org1.version = 2

  const buatUr = (a, o) => call(a, 'POST', `${B}/uraian`, o)
  const uA = (await buatUr(ka, { kode: `${KODE}.10`, judul: `${PREFIX}Uraian sepuluh` })).body?.item
  const uB = (await buatUr(ka, { kode: `${KODE}.2`, judul: `${PREFIX}Uraian dua` })).body?.item
  check('tambah uraian → id', Boolean(uA?.id && uB?.id))
  check(
    'kode uraian ganda → 409 kode_sudah_dipakai',
    (await buatUr(ka, { kode: `${KODE}.2`, judul: `${PREFIX}Lain` })).body?.error === 'kode_sudah_dipakai',
  )
  check('kode berspasi → 400', (await buatUr(ka, { kode: '1 1', judul: `${PREFIX}Lain` })).status === 400)
  check(
    'operator tambah uraian → 403',
    (await buatUr(op, { kode: `${KODE}.3`, judul: `${PREFIX}Lain` })).status === 403,
  )
  const buatBt = (a, u, o) => call(a, 'POST', `${B}/uraian/${u}/butir`, o)
  const bA1 = (await buatBt(ka, uA.id, { nomor: 1, teks: 'Butir satu uraian sepuluh' })).body?.item
  const bA2 = (await buatBt(ka, uA.id, { nomor: 2, teks: 'Butir dua uraian sepuluh' })).body?.item
  const bB1 = (await buatBt(ka, uB.id, { nomor: 1, teks: 'Butir satu uraian dua' })).body?.item
  check('tambah butir → id', Boolean(bA1?.id && bA2?.id && bB1?.id))
  check(
    'nomor butir ganda → 409 nomor_sudah_dipakai',
    (await buatBt(ka, uA.id, { nomor: 1, teks: 'Ganda' })).body?.error === 'nomor_sudah_dipakai',
  )
  check('nomor butir pecahan → 400', (await buatBt(ka, uA.id, { nomor: 1.5, teks: 'Pecahan' })).status === 400)
  check('operator tambah butir → 403', (await buatBt(op, uA.id, { nomor: 9, teks: 'Operator' })).status === 403)
  const daftarUr = (await call(op, 'GET', `${B}/uraian`)).body?.items ?? []
  const uji = daftarUr.filter((u) => u.kode.startsWith(`${KODE}.`)).map((u) => u.kode)
  check(
    'urutan uraian: 9947.2 sebelum 9947.10 (angka, bukan teks)',
    uji.join(',') === `${KODE}.2,${KODE}.10`,
    uji.join(','),
  )
  check(
    'butir terurut di bawah uraian',
    daftarUr
      .find((u) => u.id === uA.id)
      ?.butir.map((b) => b.nomor)
      .join(',') === '1,2',
  )
  check(
    'operator boleh membaca daftar organisasi',
    (await call(op, 'GET', `${B}/organisasi`)).body?.items?.some((o) => o.id === org1.id),
  )

  log('\nC. Alur lengkap: kegiatan → berkas → ganti versi → tarik')
  const buatKeg = (a, o) =>
    call(a, 'POST', `${B}/kegiatan`, {
      tahun: 2026,
      organisasiId: org1.id,
      butirId: bA1.id,
      nama: `${PREFIX}Rapat koordinasi SPIP`,
      klasifikasi: 'undangan',
      ...o,
    })
  const rk = await buatKeg(op)
  check(
    'operator catat kegiatan → 201',
    rk.status === 201 && rk.body?.item?.klasifikasiLabel === 'Undangan' && rk.body.item.uraianKode === `${KODE}.10`,
    short(rk),
  )
  const k1 = rk.body?.item
  check('klasifikasi tak dikenal → 400', (await buatKeg(op, { klasifikasi: 'memo' })).status === 400)
  check(
    'organisasi tidak ada → 400',
    (await buatKeg(op, { organisasiId: '00000000-0000-4000-8000-000000000000' })).status === 400,
  )
  check('tahun di luar rentang → 400', (await buatKeg(op, { tahun: 1999 })).status === 400)
  const KB = `${B}/kegiatan/${k1.id}/berkas`
  const pdf1 = pdf('v1')
  const u1 = await unggah(op, KB, pdf1, { filename: 'undangan rapat.pdf', catatan: 'Undangan resmi' })
  check(
    'unggah PDF → 201 v1',
    u1.status === 201 && u1.body?.versi === 1 && u1.body.tipe === 'pdf' && u1.body.sha256 === sha(pdf1),
    short(u1),
  )
  const u2 = await unggah(op, KB, JPG, { filename: 'foto.jpg' })
  check('unggah JPG → 201', u2.body?.tipe === 'jpg', short(u2))
  const u3 = await unggah(staf, KB, xlsx('absen'), { filename: 'absen.xlsx' })
  check('staf unggah XLSX → 201', u3.body?.tipe === 'xlsx', short(u3))
  const pdf2 = pdf('v2')
  const v2 = await unggah(op, `${KB}/${u1.body.id}/versi`, pdf2, { filename: 'undangan rapat revisi.pdf' })
  check('ganti versi → v2', v2.status === 201 && v2.body?.versi === 2, short(v2))
  const d1 = await call(op, 'GET', `${KB}/${u1.body.id}/versi/1/berkas`)
  check('unduh v1 byte-identik', d1.status === 200 && d1.bytes.equals(pdf1) && sha(d1.bytes) === u1.body.sha256)
  check(
    'unduh: attachment + nosniff',
    /attachment/.test(d1.headers.get?.('content-disposition') ?? d1.headers['content-disposition'] ?? '') &&
      (d1.headers.get?.('x-content-type-options') ?? d1.headers['x-content-type-options']) === 'nosniff',
  )
  check('unduh terbaru = v2', (await call(op, 'GET', `${KB}/${u1.body.id}/versi/terbaru/berkas`)).bytes.equals(pdf2))
  const dv = (await call(op, 'GET', `${KB}/${u1.body.id}/versi`)).body?.items ?? []
  check(
    'daftar versi: 2,1 dengan catatan v1',
    dv.map((v) => v.versi).join(',') === '2,1' && dv[1].catatan === 'Undangan resmi',
  )
  check(
    'tarik berkas JPG → 200',
    (await call(op, 'POST', `${KB}/${u2.body.id}/tarik`, { alasan: 'Salah foto' })).status === 200,
  )
  check(
    'tarik berkas lagi → 409 sudah_ditarik',
    (await call(op, 'POST', `${KB}/${u2.body.id}/tarik`, {})).body?.error === 'sudah_ditarik',
  )
  check(
    'berkas ditarik tetap terunduh',
    (await call(kabag, 'GET', `${KB}/${u2.body.id}/versi/1/berkas`)).bytes?.equals(JPG),
  )
  const det = (await call(op, 'GET', `${B}/kegiatan/${k1.id}`)).body
  const detSemua = (await call(op, 'GET', `${B}/kegiatan/${k1.id}?ditarik=1`)).body
  check(
    'detail: 2 berkas aktif, 3 dengan ditarik=1',
    det?.berkas?.length === 2 && detSemua?.berkas?.length === 3 && det.item.jumlahBerkas === 2,
  )
  check(
    'version kegiatan naik per mutasi berkas (1 + 3 unggah + 1 versi + 1 tarik)',
    det?.item?.version === 6,
    String(det?.item?.version),
  )

  log('\nD. Ringkasan per tahun dan organisasi')
  const k2 = (await buatKeg(staf, { nama: `${PREFIX}Sprin tim SPIP`, klasifikasi: 'sprin' })).body?.item
  await unggah(staf, `${B}/kegiatan/${k2.id}/berkas`, pdf('k2'))
  const ring = async (tahun, org) => (await call(kabag, 'GET', `${B}/ringkasan?tahun=${tahun}&organisasi=${org}`)).body
  const cariButir = (r, id) => r?.uraian?.flatMap((u) => u.butir).find((b) => b.id === id)
  let rr = await ring(2026, org1.id)
  check(
    'ringkasan 2026: butir 1 = 2 kegiatan, 3 berkas aktif',
    cariButir(rr, bA1.id)?.jumlahKegiatan === 2 && cariButir(rr, bA1.id)?.jumlahBerkas === 3,
    JSON.stringify(cariButir(rr, bA1.id)),
  )
  check(
    'ringkasan: uraian 9947.2 sebelum 9947.10',
    rr?.uraian?.findIndex((u) => u.id === uB.id) < rr?.uraian?.findIndex((u) => u.id === uA.id),
  )
  check('ringkasan tahun lain = 0', cariButir(await ring(2025, org1.id), bA1.id)?.jumlahKegiatan === 0)
  check('ringkasan organisasi lain = 0', cariButir(await ring(2026, org2.id), bA1.id)?.jumlahKegiatan === 0)
  check(
    'ringkasan organisasi tidak ada → 404',
    (await call(op, 'GET', `${B}/ringkasan?tahun=2026&organisasi=00000000-0000-4000-8000-000000000000`)).status === 404,
  )
  check('ringkasan tanpa tahun → 400', (await call(op, 'GET', `${B}/ringkasan?organisasi=${org1.id}`)).status === 400)
  check('/tahun memuat 2026', (await call(op, 'GET', `${B}/tahun`)).body?.items?.includes(2026))
  const dk = (await call(op, 'GET', `${B}/kegiatan?tahun=2026&organisasi=${org1.id}`)).body
  check('daftar kegiatan per organisasi: 2', dk?.total === 2, JSON.stringify(dk?.total))
  check(
    'daftar kegiatan cari nama',
    (await call(op, 'GET', `${B}/kegiatan?tahun=2026&q=${encodeURIComponent('Sprin tim')}`)).body?.items?.[0]?.id ===
      k2.id,
  )
  check('daftar kegiatan query asing → 400', (await call(op, 'GET', `${B}/kegiatan?tahun=2026&x=1`)).status === 400)
  check(
    'daftar kegiatan filter id bukan UUID → 400',
    (await call(op, 'GET', `${B}/kegiatan?tahun=2026&butir=abc`)).status === 400,
  )

  log('\nE. Master nonaktif')
  const k3 = (await buatKeg(op, { butirId: bA2.id, nama: `${PREFIX}Notulen evaluasi`, klasifikasi: 'notulen' })).body
    ?.item
  check(
    'PATCH butir 2 aktif=false',
    (await call(ka, 'PATCH', `${B}/butir/${bA2.id}`, { aktif: false, version: 1 })).body?.item?.aktif === false,
  )
  check(
    'kegiatan baru di butir nonaktif → 409 master_nonaktif',
    (await buatKeg(op, { butirId: bA2.id })).body?.error === 'master_nonaktif',
  )
  rr = await ring(2026, org1.id)
  check(
    'butir nonaktif dengan kegiatan tetap tampil (aktif:false)',
    cariButir(rr, bA2.id)?.aktif === false && cariButir(rr, bA2.id)?.jumlahKegiatan === 1,
  )
  check('butir nonaktif tidak tampil di organisasi tanpa kegiatan', !cariButir(await ring(2026, org2.id), bA2.id))
  check(
    'daftar uraian bawaan menyembunyikan butir nonaktif',
    !(await call(op, 'GET', `${B}/uraian`)).body?.items
      ?.find((u) => u.id === uA.id)
      ?.butir.some((b) => b.id === bA2.id),
  )
  check(
    'daftar uraian nonaktif=1 menampilkannya',
    (await call(op, 'GET', `${B}/uraian?nonaktif=1`)).body?.items
      ?.find((u) => u.id === uA.id)
      ?.butir.some((b) => b.id === bA2.id),
  )
  await call(ka, 'PATCH', `${B}/organisasi/${org2.id}`, { aktif: false, version: 1 })
  check(
    'kegiatan baru di organisasi nonaktif → 409',
    (await buatKeg(op, { organisasiId: org2.id })).body?.error === 'master_nonaktif',
  )
  await call(ka, 'PATCH', `${B}/organisasi/${org2.id}`, { aktif: true, version: 2 })

  log('\nF. Master terpakai (D1)')
  check(
    'hapus butir terpakai → 409 master_terpakai',
    (await call(ka, 'DELETE', `${B}/butir/${bA2.id}?version=2`)).body?.error === 'master_terpakai',
  )
  const bA3 = (await buatBt(ka, uA.id, { nomor: 3, teks: 'Butir salah ketik' })).body?.item
  check('hapus butir belum terpakai → 200', (await call(ka, 'DELETE', `${B}/butir/${bA3.id}?version=1`)).status === 200)
  dihapus.push(bA3.id)
  check(
    'hapus uraian yang punya butir → 409',
    (await call(ka, 'DELETE', `${B}/uraian/${uA.id}?version=1`)).body?.error === 'master_terpakai',
  )
  const uC = (await buatUr(ka, { kode: `${KODE}.3`, judul: `${PREFIX}Uraian salah` })).body?.item
  check('hapus uraian kosong → 200', (await call(ka, 'DELETE', `${B}/uraian/${uC.id}?version=1`)).status === 200)
  dihapus.push(uC.id)
  check(
    'hapus organisasi terpakai → 409',
    (await call(ka, 'DELETE', `${B}/organisasi/${org1.id}?version=${org1.version}`)).body?.error === 'master_terpakai',
  )
  const org3 = (await buatOrg(ka, { nama: `${PREFIX}Profos salah`, jenis: 'profos' })).body?.item
  check(
    'hapus organisasi version salah → 409',
    (await call(ka, 'DELETE', `${B}/organisasi/${org3.id}?version=7`)).body?.error === 'version_conflict',
  )
  check(
    'hapus organisasi belum terpakai → 200',
    (await call(ka, 'DELETE', `${B}/organisasi/${org3.id}?version=1`)).status === 200,
  )
  dihapus.push(org3.id)
  check(
    'operator hapus master → 403',
    (await call(op, 'DELETE', `${B}/organisasi/${org2.id}?version=3`)).status === 403,
  )

  log('\nG. Ubah dan pindah kegiatan (D3)')
  const g1 = await call(op, 'PATCH', `${B}/kegiatan/${k2.id}`, {
    nama: `${PREFIX}Sprin tim SPIP 2026`,
    klasifikasi: 'laporan',
    version: k2.version + 1,
  })
  check('ubah nama + klasifikasi → 200', g1.status === 200 && g1.body?.item?.klasifikasi === 'laporan', short(g1))
  const g2 = await call(op, 'PATCH', `${B}/kegiatan/${k2.id}`, {
    butirId: bB1.id,
    organisasiId: org2.id,
    tahun: 2025,
    version: g1.body.item.version,
  })
  check(
    'pindah butir+organisasi+tahun → 200',
    g2.status === 200 && g2.body?.item?.uraianKode === `${KODE}.2` && g2.body.item.tahun === 2025,
    short(g2),
  )
  check('berkas ikut pindah', g2.body?.item?.jumlahBerkas === 1)
  check(
    'ringkasan 2025 organisasi 2: butir uraian 9947.2 = 1',
    cariButir(await ring(2025, org2.id), bB1.id)?.jumlahKegiatan === 1,
  )
  check(
    'pindah ke butir nonaktif → 409',
    (await call(op, 'PATCH', `${B}/kegiatan/${k2.id}`, { butirId: bA2.id, version: g2.body.item.version })).body
      ?.error === 'master_nonaktif',
  )
  check(
    'tanpa perubahan → 200, version tetap',
    (await call(op, 'PATCH', `${B}/kegiatan/${k2.id}`, { tahun: 2025, version: g2.body.item.version })).body?.item
      ?.version === g2.body.item.version,
  )
  const rw2 = (await call(op, 'GET', `${B}/kegiatan/${k2.id}/riwayat`)).body?.items ?? []
  const pindah = rw2.find((h) => h.peristiwa === 'ubah' && h.detail?.butir)
  check(
    'riwayat pindah: lama → baru (tahun, organisasi, butir)',
    pindah?.detail?.tahun?.lama === 2026 &&
      pindah.detail.tahun.baru === 2025 &&
      pindah.detail.organisasi?.baru === `${PREFIX}Dit Samapta` &&
      pindah.detail.butir?.lama === `${KODE}.10 butir 1`,
    JSON.stringify(pindah?.detail),
  )
  check(
    'kabag ubah kegiatan → 403',
    (await call(kabag, 'PATCH', `${B}/kegiatan/${k2.id}`, { nama: 'Kabag', version: 1 })).status === 403,
  )

  log('\nH. Batas (D2) dan urutan galat')
  const besar = Buffer.concat([pdf('besar'), Buffer.alloc((10 << 20) + 10, 0x20)])
  check('kabag unggah 10 MB+ → 403 (hak sebelum ukuran)', (await unggah(kabag, KB, besar)).status === 403)
  check('unggah 10 MB+ → 413', (await unggah(op, `${B}/kegiatan/${k3.id}/berkas`, besar)).status === 413)
  const k3b = (await unggah(op, `${B}/kegiatan/${k3.id}/berkas`, pdf('k3-1'))).body
  for (let i = 2; i <= 20; i++) await unggah(op, `${B}/kegiatan/${k3.id}/berkas/${k3b.id}/versi`, pdf(`k3-${i}`))
  check(
    'versi ke-21 → 409 batas_versi',
    (await unggah(op, `${B}/kegiatan/${k3.id}/berkas/${k3b.id}/versi`, pdf('k3-21'))).body?.error === 'batas_versi',
  )
  check(
    'versi ke-21 berukuran 10 MB+ → 409 (sebelum body dibaca)',
    (await unggah(op, `${B}/kegiatan/${k3.id}/berkas/${k3b.id}/versi`, besar)).status === 409,
  )
  for (let i = 2; i <= 20; i++) await unggah(op, `${B}/kegiatan/${k3.id}/berkas`, pdf(`k3-berkas-${i}`))
  check(
    'berkas aktif ke-21 → 409 batas_berkas',
    (await unggah(op, `${B}/kegiatan/${k3.id}/berkas`, pdf('k3-21b'))).body?.error === 'batas_berkas',
  )
  check(
    'berkas aktif ke-21 berukuran 10 MB+ → 409',
    (await unggah(op, `${B}/kegiatan/${k3.id}/berkas`, besar)).status === 409,
  )

  log('\nI. Riwayat dan tarik kegiatan')
  const sebelum = (await call(op, 'GET', `${B}/kegiatan/${k1.id}`)).body?.item
  check(
    'tarik kegiatan version lama → 409',
    (await call(op, 'POST', `${B}/kegiatan/${k1.id}/tarik`, { version: 1 })).body?.error === 'version_conflict',
  )
  check(
    'tarik kegiatan → 200',
    (await call(op, 'POST', `${B}/kegiatan/${k1.id}/tarik`, { alasan: 'Duplikat', version: sebelum.version }))
      .status === 200,
  )
  check(
    'kegiatan ditarik: detail tetap 200 (ditarik:true)',
    (await call(kabag, 'GET', `${B}/kegiatan/${k1.id}`)).body?.item?.ditarik === true,
  )
  check(
    'ubah kegiatan ditarik → 409 sudah_ditarik',
    (await call(op, 'PATCH', `${B}/kegiatan/${k1.id}`, { nama: 'x y z', version: sebelum.version + 1 })).body?.error ===
      'sudah_ditarik',
  )
  check('unggah ke kegiatan ditarik → 409', (await unggah(op, KB, pdf('x'))).body?.error === 'sudah_ditarik')
  check(
    'berkas kegiatan ditarik tetap terunduh',
    (await call(kabag, 'GET', `${KB}/${u1.body.id}/versi/1/berkas`)).bytes?.equals(pdf1),
  )
  rr = await ring(2026, org1.id)
  check(
    'ringkasan tidak menghitung kegiatan ditarik (D4)',
    cariButir(rr, bA1.id)?.jumlahKegiatan === 0,
    JSON.stringify(cariButir(rr, bA1.id)),
  )
  check(
    'daftar bawaan tanpa ditarik; ditarik=1 memuatnya',
    !(await call(op, 'GET', `${B}/kegiatan?tahun=2026&organisasi=${org1.id}`)).body?.items?.some(
      (k) => k.id === k1.id,
    ) &&
      (await call(op, 'GET', `${B}/kegiatan?tahun=2026&organisasi=${org1.id}&ditarik=1`)).body?.items?.some(
        (k) => k.id === k1.id,
      ),
  )
  const rw1 = (await call(kabag, 'GET', `${B}/kegiatan/${k1.id}/riwayat?size=50`)).body?.items ?? []
  const peristiwa = new Set(rw1.map((h) => h.peristiwa))
  check(
    'riwayat lengkap: buat, berkas_tambah, berkas_versi, berkas_tarik, tarik',
    ['buat', 'berkas_tambah', 'berkas_versi', 'berkas_tarik', 'tarik'].every((p) => peristiwa.has(p)) &&
      rw1.length === 7,
    [...peristiwa].join(','),
  )

  log('\nJ. Audit daftar putih')
  const ids = [org1.id, org2.id, uA.id, uB.id, bA1.id, bA2.id, bB1.id, k1.id, k2.id, k3.id, ...dihapus]
  const au = (
    await sql.query(
      `SELECT event_key,metadata FROM sdl_audit_events WHERE subject_type='${SUBJ}' AND subject_id = ANY($1::text[])`,
      [ids],
    )
  ).rows
  const kunciBoleh = new Set(['tahun', 'klasifikasi', 'jenis', 'aktif', 'versi', 'version', 'tipe', 'berkas'])
  check(
    'audit tercatat untuk master, kegiatan, berkas, unduh',
    [
      'organisasi.create',
      'organisasi.update',
      'organisasi.delete',
      'uraian.create',
      'uraian.delete',
      'butir.create',
      'butir.update',
      'butir.delete',
      'kegiatan.create',
      'kegiatan.update',
      'kegiatan.tarik',
      'berkas.add',
      'versi.add',
      'berkas.tarik',
      'berkas.download',
    ].every((e) => au.some((a) => a.event_key === `${SUBJ}.${e}`)),
  )
  check(
    'metadata audit hanya kunci daftar putih',
    au.every((a) => Object.keys(a.metadata).every((k) => kunciBoleh.has(k))),
  )
  check(
    'audit tanpa teks bebas (nama, judul, catatan, alasan)',
    !JSON.stringify(au).includes(PREFIX) &&
      !JSON.stringify(au).includes('Duplikat') &&
      !JSON.stringify(au).includes('Undangan resmi'),
  )

  log('\nK. Kabag: baca saja')
  check(
    'kabag ringkasan/daftar/detail → 200',
    (await call(kabag, 'GET', `${B}/ringkasan?tahun=2026&organisasi=${org1.id}`)).status === 200 &&
      (await call(kabag, 'GET', `${B}/kegiatan?tahun=2025`)).status === 200 &&
      (await call(kabag, 'GET', `${B}/kegiatan/${k2.id}`)).status === 200,
  )
  check('kabag catat kegiatan → 403', (await buatKeg(kabag)).status === 403)
  check('kabag tarik berkas → 403', (await call(kabag, 'POST', `${KB}/${u3.body.id}/tarik`, {})).status === 403)
  check(
    'kabag ubah master → 403',
    (await call(kabag, 'PATCH', `${B}/uraian/${uB.id}`, { judul: 'Kabag', version: 1 })).status === 403,
  )

  log('\nL. Berkas berbahaya, strict, IDOR')
  const n0 = await hitung()
  const K2B = `${B}/kegiatan/${k2.id}/berkas`
  for (const [label, bytes, filename] of [
    ['DOCX bermakro', docx('m', 'word/vbaProject.bin'), 'makro.docx'],
    ['XLSX bermakro', xlsx('m', 'xl/vbaProject.bin'), 'makro.xlsx'],
    ['.docm', docx('m'), 'a.docm'],
    ['.xlsm', xlsx('m'), 'a.xlsm'],
    ['.pdf.exe', pdf('x'), 'a.pdf.exe'],
    ['PDF palsu', Buffer.from('bukan pdf'), 'x.pdf'],
    ['JPG berekstensi PNG', JPG, 'a.png'],
    ['HTML', Buffer.from('<html></html>'), 'a.html'],
  ])
    check(`${label} → 400`, (await unggah(op, K2B, bytes, { filename })).status === 400)
  check('field multipart asing → 400', (await unggah(op, K2B, pdf('x'), { lain: 'jenis' })).status === 400)
  check(
    'dua berkas sekaligus → 400',
    (
      await call(op, 'POST', K2B, undefined, {
        multipart: [
          { name: 'file', filename: 'a.pdf', contentType: 'application/pdf', bytes: pdf('a') },
          { name: 'file', filename: 'b.pdf', contentType: 'application/pdf', bytes: pdf('b') },
        ],
      })
    ).status === 400,
  )
  const n1 = await hitung()
  check(
    'tanpa baris baru setelah semua penolakan',
    JSON.stringify(n0) === JSON.stringify(n1),
    `${JSON.stringify(n0)} vs ${JSON.stringify(n1)}`,
  )
  const k2berkas = (await call(op, 'GET', `${B}/kegiatan/${k2.id}`)).body?.berkas?.[0]
  const unduhSebelum = (
    await sql.query(`SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='${SUBJ}.berkas.download'`)
  ).rows[0].n
  check(
    'IDOR: berkas k2 lewat id k3 → 404 (versi, unduh, ganti, tarik)',
    (await call(op, 'GET', `${B}/kegiatan/${k3.id}/berkas/${k2berkas.id}/versi`)).status === 404 &&
      (await call(op, 'GET', `${B}/kegiatan/${k3.id}/berkas/${k2berkas.id}/versi/1/berkas`)).status === 404 &&
      (await unggah(op, `${B}/kegiatan/${k3.id}/berkas/${k2berkas.id}/versi`, pdf('idor'))).status === 404 &&
      (await call(op, 'POST', `${B}/kegiatan/${k3.id}/berkas/${k2berkas.id}/tarik`, {})).status === 404,
  )
  check(
    'IDOR: tanpa audit unduh',
    (await sql.query(`SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='${SUBJ}.berkas.download'`))
      .rows[0].n === unduhSebelum,
  )
  check(
    'versi 21 / 0 / abc → 404',
    (await call(op, 'GET', `${K2B}/${k2berkas.id}/versi/21/berkas`)).status === 404 &&
      (await call(op, 'GET', `${K2B}/${k2berkas.id}/versi/0/berkas`)).status === 404 &&
      (await call(op, 'GET', `${K2B}/${k2berkas.id}/versi/abc/berkas`)).status === 404,
  )
  check('id bukan UUID → 404', (await call(op, 'GET', `${B}/kegiatan/bukan-uuid`)).status === 404)

  log('\nM. Penyimpanan berkas')
  const rows = (
    await sql.query(
      `SELECT (body IS NULL) AS tanpa_body, storage_key FROM sdl_binfung_spip_berkas_versi v
    JOIN sdl_binfung_spip_berkas f ON f.id=v.berkas_id WHERE f.kegiatan_id = ANY($1::uuid[])`,
      [[k1.id, k2.id, k3.id]],
    )
  ).rows
  const s3 = rows.filter((r) => r.storage_key !== null)
  check(
    'body XOR storage_key; objek berprefix bf-sp/',
    rows.length > 0 &&
      rows.every((r) => r.tanpa_body === (r.storage_key !== null)) &&
      s3.every((r) => /^bf-sp\/[0-9a-f-]{36}$/.test(r.storage_key)),
    `${rows.length} versi, ${s3.length} di object storage`,
  )

  await bersihkan()
  log(fail ? `\nGAGAL: ${fail} pemeriksaan.` : '\nLULUS: semua pemeriksaan R5H47.')
}

main()
  .catch(async (e) => {
    console.error(e)
    fail++
  })
  .finally(async () => {
    await bersihkan().catch(() => {})
    await sql.end()
    await db.close?.()
    process.exit(fail ? 1 : 0)
  })
