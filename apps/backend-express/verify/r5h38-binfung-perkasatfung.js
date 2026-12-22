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
const B = '/api/v1/subbagbinfung/perkasatfung'
const PREFIX = 'UJI-R5H38-'
const pdf = (tag) =>
  Buffer.from(
    '%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
      `3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\n% ${tag}\ntrailer <</Root 1 0 R>>\n%%EOF\n`,
    'latin1',
  )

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
// K15: lampiran baru di Rapat Pembahasan wajib ber-jenis; bawaan 'notulen' untuk jalur .../lampiran, `jenis: null` = tanpa jenis.
const unggah = (
  a,
  path,
  bytes,
  { filename = 'notulen.pdf', catatan, lain, jenis = path.endsWith('/lampiran') ? 'notulen' : null } = {},
) =>
  call(a, 'POST', path, undefined, {
    multipart: [
      { name: 'file', filename, contentType: 'application/octet-stream', bytes },
      ...(jenis !== null ? [{ name: 'jenis', value: jenis }] : []),
      ...(catatan !== undefined ? [{ name: 'catatan', value: catatan }] : []),
      ...(lain ? [{ name: lain, value: 'x' }] : []),
    ],
  })
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 180)}`

async function bersihkan() {
  const ids = (
    await sql.query(`SELECT id::text FROM sdl_binfung_perkasatfung WHERE tentang LIKE '${PREFIX}%'`)
  ).rows.map((r) => r.id)
  const tahap = 'SELECT id FROM sdl_binfung_perkasatfung_tahap WHERE perkasatfung_id = ANY($1::uuid[])'
  const lamp = `SELECT id FROM sdl_binfung_perkasatfung_lampiran WHERE tahap_id IN (${tahap})`
  await sql.query('DELETE FROM sdl_binfung_perkasatfung_riwayat WHERE perkasatfung_id = ANY($1::uuid[])', [ids])
  await sql.query(`DELETE FROM sdl_binfung_perkasatfung_lampiran_versi WHERE lampiran_id IN (${lamp})`, [ids])
  await sql.query(`DELETE FROM sdl_binfung_perkasatfung_lampiran WHERE id IN (${lamp})`, [ids])
  await sql.query('DELETE FROM sdl_binfung_perkasatfung_tahap WHERE perkasatfung_id = ANY($1::uuid[])', [ids])
  await sql.query('DELETE FROM sdl_binfung_perkasatfung_rujukan WHERE perkasatfung_id = ANY($1::uuid[])', [ids])
  await sql.query('DELETE FROM sdl_binfung_perkasatfung WHERE id = ANY($1::uuid[])', [ids])
  await sql.query(
    "DELETE FROM sdl_audit_events WHERE subject_type='subbagbinfung.perkasatfung' AND subject_id = ANY($1::text[])",
    [ids],
  )
}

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
  const sopSebelum = (
    await sql.query(
      "SELECT count(*)::int AS n, coalesce(max(updated_at)::text,'') AS t FROM sdl_binfung_registry WHERE kind='sop'",
    )
  ).rows[0]

  const buat = (a, o = {}) => call(a, 'POST', B, { tentang: `${PREFIX}Tata Cara Penyusunan`, ...o })
  const detail = async (id, q = '') => (await call(kabag, 'GET', `${B}/${id}${q}`)).body
  const tambahTahap = (a, id, o = {}) =>
    call(a, 'POST', `${B}/${id}/tahapan`, { jenis: 'rapat', nama: 'Rapat pembahasan', tanggal: '2026-03-01', ...o })
  const auditN = async (id) =>
    (
      await sql.query(
        "SELECT count(*)::int AS n FROM sdl_audit_events WHERE subject_type='subbagbinfung.perkasatfung' AND subject_id=$1",
        [id],
      )
    ).rows[0].n

  log('\n1. Hak & capabilities')
  const cap = async (a) => (await call(a, 'GET', `${B}/capabilities`)).body
  const [cOp, cStaf, cKa, cKab, cSumda] = await Promise.all([op, staf, ka, kabag, sumda].map(cap))
  check('op: read + manage, tanpa sahkan', cOp?.canRead && cOp.canManage && !cOp.canSahkan, JSON.stringify(cOp))
  check('staf: read + manage, tanpa sahkan', cStaf?.canRead && cStaf.canManage && !cStaf.canSahkan)
  check('kasubbagbinfung: read + manage + sahkan', cKa?.canRead && cKa.canManage && cKa.canSahkan)
  check('kabagrenmin: read saja', cKab?.canRead && !cKab.canManage && !cKab.canSahkan)
  check('kasubbagsumda (unit lain): tanpa hak', cSumda && !cSumda.canRead && !cSumda.canManage && !cSumda.canSahkan)
  check(
    'opsi: hierarki Perkadensus, 2 jenis tahapan, 3 status',
    cOp.opsi.hierarki.length === 1 &&
      cOp.opsi.hierarki[0].label === 'Perkadensus' &&
      cOp.opsi.jenisTahapan.map((x) => x.label).join('|') === 'Rapat Pembahasan|Penyusunan Naskah' &&
      cOp.opsi.status.length === 3,
  )
  check(
    'superadmin capabilities/daftar → 403',
    (await call(sa, 'GET', `${B}/capabilities`)).status === 403 && (await call(sa, 'GET', B)).status === 403,
  )
  check('kasubbagsumda daftar → 403', (await call(sumda, 'GET', B)).status === 403)
  check('kabag buat → 403', (await buat(kabag)).status === 403)
  check('superadmin buat → 403', (await buat(sa)).status === 403)

  log('\n2. Buat & validasi')
  const r1 = await buat(op, {
    nomor: '  01 /  VI / 2026 / Densus  ',
    rujukan: [
      { teks: 'UU No. 2 Tahun 2002 tentang Kepolisian' },
      { teks: 'Perpol No. 7 Tahun 2023' },
      { teks: 'Catatan hukum: lihat juga Perkap 14/2018' },
    ],
  })
  check('op buat → 201', r1.status === 201, short(r1))
  let d1 = r1.body.item
  check(
    'hierarki perkadensus, status konsep, version 1',
    d1.hierarki === 'perkadensus' && d1.hierarkiLabel === 'Perkadensus' && d1.status === 'konsep' && d1.version === 1,
  )
  check('nomor teks bebas, spasi dirapikan', d1.nomor === '01 / VI / 2026 / Densus', JSON.stringify(d1.nomor))
  // R5H44: rujukan = daftar butir (rincian di verify r5h44).
  check(
    'rujukan 3 butir teks tersimpan berurutan',
    d1.rujukan.length === 3 &&
      d1.jumlahRujukan === 3 &&
      d1.rujukan[0].sumber === 'teks' &&
      d1.rujukan[0].teks.startsWith('UU No. 2'),
  )
  for (const [lbl, o] of [
    ['hierarki dari klien', { hierarki: 'perpol' }],
    ['field asing', { x: 1 }],
    ['tentang 2 huruf', { tentang: 'ab' }],
    ['tentang > 300', { tentang: `${PREFIX}${'x'.repeat(300)}` }],
    ['tahun 1999', { tahun: 1999 }],
    ['tahun 2101', { tahun: 2101 }],
    ['tahun teks', { tahun: '2026' }],
    ['nomor > 100', { nomor: 'n'.repeat(101) }],
    ['rujukan teks 501', { rujukan: [{ teks: 'r'.repeat(501) }] }],
    ['rujukan string (bentuk lama)', { rujukan: 'UU No. 2' }],
    ['karakter kendali', { tentang: `${PREFIX}a\u0007b` }],
    ['RTL override', { tentang: `${PREFIX}‮abc` }],
  ])
    check(`${lbl} → 400`, (await buat(op, o)).status === 400)
  for (const qs of ['size=7', 'page=0', 'status=draft', 'tahun=99', 'x=1'])
    check(`query daftar ${qs} → 400`, (await call(op, 'GET', `${B}?${qs}`)).status === 400)

  log('\n3. Status turunan & 4. Tahapan')
  const t1r = await tambahTahap(staf, d1.id, { tanggal: '2026-03-10', nama: 'Rapat kedua' })
  check('staf tambah tahapan → 201', t1r.status === 201, short(t1r))
  d1 = (await detail(d1.id)).item
  check('Konsep → Dalam Proses', d1.status === 'proses')
  const t0 = (await tambahTahap(op, d1.id, { tanggal: '2026-03-01', nama: 'Rapat pertama' })).body.item
  const tN = (await tambahTahap(op, d1.id, { jenis: 'naskah', tanggal: '2026-03-10', nama: 'Penyusunan naskah awal' }))
    .body.item
  const urutan = (await detail(d1.id)).tahapan.map((t) => t.nama)
  check(
    'urutan menurut tanggal lalu waktu dibuat',
    urutan.join('|') === 'Rapat pertama|Rapat kedua|Penyusunan naskah awal',
    urutan.join('|'),
  )
  check('jenis asing → 400', (await tambahTahap(op, d1.id, { jenis: 'lain' })).status === 400)
  check('tanggal tidak sah → 400', (await tambahTahap(op, d1.id, { tanggal: '2026-02-30' })).status === 400)
  check('isian dari klien → 400', (await tambahTahap(op, d1.id, { isian: {} })).status === 400)
  check(
    'PATCH jenis → 400',
    (await call(op, 'PATCH', `${B}/${d1.id}/tahapan/${t0.id}`, { jenis: 'naskah', version: 1 })).status === 400,
  )
  const pt = await call(op, 'PATCH', `${B}/${d1.id}/tahapan/${t0.id}`, {
    nama: 'Rapat pertama (koreksi)',
    catatan: 'Dihadiri 12 orang',
    version: 1,
  })
  check('PATCH tahapan → 200, version 2', pt.status === 200 && pt.body.item.version === 2, short(pt))
  check(
    'PATCH tahapan version usang → 409',
    (await call(op, 'PATCH', `${B}/${d1.id}/tahapan/${t0.id}`, { nama: 'Lagi', version: 1 })).status === 409,
  )
  // Dokumen terpisah untuk status turunan dan batas.
  let d2 = (await buat(op, { tentang: `${PREFIX}Dokumen batas` })).body.item
  const banyak = []
  for (let i = 0; i < 30; i++)
    banyak.push((await tambahTahap(op, d2.id, { nama: `Tahap ke-${i + 1}`, tanggal: '2026-04-01' })).status)
  check(
    '30 tahapan diterima',
    banyak.every((s) => s === 201),
  )
  await sql.query(
    `INSERT INTO sdl_binfung_perkasatfung_tahap(perkasatfung_id,jenis,nama,tanggal,created_by,updated_by)
    SELECT $1::uuid,'naskah','Isi batas '||g,'2026-04-02',$2,$2 FROM generate_series(1,170) g`,
    [d2.id, op.id],
  )
  check('tahapan ke-201 → 409 batas_tahapan', (await tambahTahap(op, d2.id)).body?.error === 'batas_tahapan')
  let d3 = (await buat(op, { tentang: `${PREFIX}Dokumen tarik` })).body.item
  const t3 = (await tambahTahap(op, d3.id)).body.item
  check(
    'tarik tahapan → 200',
    (await call(op, 'POST', `${B}/${d3.id}/tahapan/${t3.id}/tarik`, { alasan: 'Salah input', version: 1 })).status ===
      200,
  )
  d3 = (await detail(d3.id)).item
  check('tahapan aktif terakhir ditarik → kembali Konsep', d3.status === 'konsep')
  check('tahapan ditarik tersembunyi', (await detail(d3.id)).tahapan.length === 0)
  const dt = await detail(d3.id, '?ditarik=1')
  check(
    'ditarik=1 menampilkan tahapan ditarik + alasan',
    dt.tahapan.length === 1 && dt.tahapan[0].ditarik && dt.tahapan[0].ditarikAlasan === 'Salah input',
  )
  check(
    'ubah tahapan ditarik → 409 sudah_ditarik',
    (await call(op, 'PATCH', `${B}/${d3.id}/tahapan/${t3.id}`, { nama: 'Lagi', version: 2 })).body?.error ===
      'sudah_ditarik',
  )
  check(
    'tarik ulang → 409 sudah_ditarik',
    (await call(op, 'POST', `${B}/${d3.id}/tahapan/${t3.id}/tarik`, { version: 2 })).body?.error === 'sudah_ditarik',
  )

  log('\n5. Lampiran berversi')
  const LP = `${B}/${d1.id}/tahapan/${t0.id}/lampiran`
  const u1 = await unggah(op, LP, pdf('v1'), { catatan: 'Versi awal notulen' })
  check('unggah → 201 v1', u1.status === 201 && u1.body.versi === 1, short(u1))
  const lId = u1.body.id
  const u2 = await unggah(staf, `${LP}/${lId}/versi`, pdf('v2'), {
    filename: 'notulen-revisi.pdf',
    catatan: 'Setelah koreksi peserta',
  })
  const u3 = await unggah(op, `${LP}/${lId}/versi`, pdf('v3'))
  check('ganti berkas 2× → v2, v3', u2.body?.versi === 2 && u3.body?.versi === 3, `${short(u2)} ${short(u3)}`)
  const vs = (await call(kabag, 'GET', `${LP}/${lId}/versi`)).body.items
  check(
    'daftar versi v3,v2,v1 + catatan',
    vs.map((v) => v.versi).join(',') === '3,2,1' &&
      vs[1].catatan === 'Setelah koreksi peserta' &&
      vs[1].filename === 'notulen-revisi.pdf',
  )
  for (const [n, tag] of [
    [1, 'v1'],
    [2, 'v2'],
    [3, 'v3'],
    ['terbaru', 'v3'],
  ]) {
    const r = await call(kabag, 'GET', `${LP}/${lId}/versi/${n}/berkas`)
    check(`unduh versi ${n} byte-identik`, r.status === 200 && r.bytes.equals(pdf(tag)), short(r))
  }
  const lt = (await detail(d1.id)).tahapan.find((t) => t.id === t0.id).lampiran[0]
  check('detail: versi terbaru + jumlah versi', lt.versiTerbaru.versi === 3 && lt.jumlahVersi === 3)
  check('field multipart asing → 400', (await unggah(op, LP, pdf('x'), { lain: 'judul' })).status === 400)
  check('catatan > 500 → 400', (await unggah(op, LP, pdf('x'), { catatan: 'c'.repeat(501) })).status === 400)
  for (const [lbl, bytes, fn] of [
    ['bukan PDF', Buffer.from('halo'), 'a.pdf'],
    ['PDF terenkripsi/rusak', Buffer.from('%PDF-1.4\n%%EOF\n'), 'a.pdf'],
    ['ekstensi bukan .pdf', pdf('x'), 'a.exe'],
  ])
    check(`${lbl} → 400`, (await unggah(op, LP, bytes, { filename: fn })).status === 400)
  check('> 10 MB → 413', (await unggah(op, LP, Buffer.alloc(11 * 1024 * 1024, 0x41))).status === 413)
  await sql.query(
    `INSERT INTO sdl_binfung_perkasatfung_lampiran_versi(lampiran_id,versi,filename,size_bytes,sha256,body,uploaded_by)
    SELECT $1::uuid, g, 'isi.pdf', 1, repeat('0',64), decode('53444c3100','hex'), $2 FROM generate_series(4,20) g`,
    [lId, op.id],
  )
  check(
    'versi ke-21 → 409 batas_versi',
    (await unggah(op, `${LP}/${lId}/versi`, pdf('x'))).body?.error === 'batas_versi',
  )
  const TN = `${B}/${d1.id}/tahapan/${tN.id}/lampiran`
  const aktif = []
  for (let i = 0; i < 10; i++) aktif.push((await unggah(op, TN, pdf(`n${i}`), { jenis: null })).status)
  check(
    '10 lampiran aktif per tahapan diterima (K20/S4)',
    aktif.every((s) => s === 201),
  )
  check(
    'lampiran aktif ke-11 → 409 batas_lampiran',
    (await unggah(op, TN, pdf('n10'), { jenis: null })).body?.error === 'batas_lampiran',
  )
  const lN = (await detail(d1.id)).tahapan.find((t) => t.id === tN.id).lampiran[0]
  check('tarik lampiran → 200', (await call(op, 'POST', `${TN}/${lN.id}/tarik`, { alasan: 'Duplikat' })).status === 200)
  check('setelah tarik, lampiran ke-11 diterima', (await unggah(op, TN, pdf('n11'), { jenis: null })).status === 201)
  check(
    'lampiran ditarik tersembunyi, muncul dengan ditarik=1',
    !(await detail(d1.id)).tahapan.find((t) => t.id === tN.id).lampiran.some((l) => l.id === lN.id) &&
      (await detail(d1.id, '?ditarik=1')).tahapan
        .find((t) => t.id === tN.id)
        .lampiran.some((l) => l.id === lN.id && l.ditarik),
  )
  check(
    'lampiran ditarik tetap terunduh',
    (await call(kabag, 'GET', `${TN}/${lN.id}/versi/1/berkas`)).bytes.equals(pdf('n0')),
  )
  check(
    'versi ke lampiran ditarik → 409',
    (await unggah(op, `${TN}/${lN.id}/versi`, pdf('y'))).body?.error === 'sudah_ditarik',
  )
  // Lampiran di tahapan yang ditarik tetap terunduh.
  const u3d = await unggah(op, `${B}/${d2.id}/tahapan/${(await detail(d2.id)).tahapan[0].id}/lampiran`, pdf('d2'))
  check('unggah ke tahapan d2', u3d.status === 201)

  log('\n5b. Jenis lampiran Rapat Pembahasan (K15–K19)')
  const caps = (await call(op, 'GET', `${B}/capabilities`)).body
  check(
    'capabilities: 7 jenis lampiran, 10 MB, 10/30',
    caps.opsi.jenisLampiran.map((j) => j.kode).join(',') === 'sprin,undangan,materi,absen,foto,notulen,rujukan' &&
      caps.maksUkuran === 10 * 1024 * 1024 &&
      caps.maksLampiran === 10 &&
      caps.maksLampiranTotal === 30,
    JSON.stringify(caps).slice(0, 200),
  )
  const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32, 1)])
  for (const jenis of ['sprin', 'undangan', 'materi', 'absen', 'foto', 'notulen', 'rujukan']) {
    const r = await unggah(op, LP, jenis === 'foto' ? JPG : pdf(`j-${jenis}`), {
      jenis,
      filename: jenis === 'foto' ? 'foto-rapat.jpg' : `${jenis}.pdf`,
    })
    check(`unggah jenis ${jenis} → 201`, r.status === 201 && r.body.jenis === jenis, short(r))
  }
  const lr = (await detail(d1.id)).tahapan.find((t) => t.id === t0.id).lampiran
  check(
    'detail: jenis + label + tipe',
    lr.some((l) => l.jenis === 'foto' && l.jenisLabel === 'Foto dokumentasi' && l.versiTerbaru.tipe === 'jpg'),
  )
  check(
    'rapat tanpa jenis → 400 jenis_lampiran_wajib',
    (await unggah(op, LP, pdf('x'), { jenis: null })).body?.error === 'jenis_lampiran_wajib',
  )
  check(
    'notulen berupa JPG diterima (pindaian)',
    (await unggah(op, LP, JPG, { jenis: 'notulen', filename: 'notulen.jpg' })).status === 201,
  )
  const rwj = (await call(op, 'GET', `${B}/${d1.id}/riwayat?size=100`)).body.items
  check(
    'riwayat menyebut jenis lampiran',
    rwj.some((x) => /Lampiran Foto dokumentasi diunggah/.test(x.ringkasan)),
    JSON.stringify(rwj.slice(0, 2)),
  )

  log('\n6. Riwayat')
  const pr = await call(op, 'PATCH', `${B}/${d1.id}`, {
    tentang: `${PREFIX}Tata Cara Penyusunan (revisi)`,
    tahun: 2026,
    version: (await detail(d1.id)).item.version,
  })
  check('PATCH identitas → 200', pr.status === 200, short(pr))
  // K20: uji batas 50 lampiran membuat riwayat > 100 baris; kumpulkan semua halaman.
  const rw = (await call(kabag, 'GET', `${B}/${d1.id}/riwayat?size=100`)).body
  for (let pg = 2; rw.items.length < rw.total; pg++)
    rw.items.push(...(await call(kabag, 'GET', `${B}/${d1.id}/riwayat?size=100&page=${pg}`)).body.items)
  const per = rw.items.map((h) => h.peristiwa)
  for (const p of ['buat', 'tahap_tambah', 'tahap_ubah', 'lamp_tambah', 'lamp_versi', 'lamp_tarik', 'ubah'])
    check(`riwayat memuat ${p}`, per.includes(p))
  const ubah = rw.items.find((h) => h.peristiwa === 'ubah')
  check(
    'riwayat ubah: lama → baru',
    ubah.detail.tentang?.lama === `${PREFIX}Tata Cara Penyusunan` &&
      ubah.detail.tahun?.lama === null &&
      ubah.detail.tahun?.baru === 2026,
    JSON.stringify(ubah.detail),
  )
  const tu = rw.items.find((h) => h.peristiwa === 'tahap_ubah')
  check(
    'riwayat tahap_ubah: lama → baru',
    tu.detail.nama?.baru === 'Rapat pertama (koreksi)' && tu.detail.catatan?.lama === '',
  )
  check('riwayat terbaru dulu', rw.items[0].peristiwa === 'ubah')
  const hal = (await call(kabag, 'GET', `${B}/${d1.id}/riwayat?size=10&page=2`)).body
  check('riwayat berpaginasi', hal.page === 2 && hal.items.length === 10 && hal.total === rw.total)

  log('\n7. Nomor unik')
  const nA = await buat(op, { nomor: 'A/1', tahun: 2026 })
  check('A/1 2026 → 201', nA.status === 201)
  check(
    '" a/1 " 2026 → 409 nomor_sudah_dipakai',
    (await buat(op, { nomor: ' a/1 ', tahun: 2026 })).body?.error === 'nomor_sudah_dipakai',
  )
  check('A/1 2025 → 201 (tahun beda)', (await buat(op, { nomor: 'A/1', tahun: 2025 })).status === 201)
  check('A/1 tanpa tahun → 201 (tidak terkena unik)', (await buat(op, { nomor: 'A/1' })).status === 201)
  check(
    'PATCH ke nomor terpakai → 409',
    (await call(op, 'PATCH', `${B}/${d3.id}`, { nomor: 'A/1', tahun: 2026, version: d3.version })).body?.error ===
      'nomor_sudah_dipakai',
  )

  log('\n8. Sahkan')
  d1 = (await detail(d1.id)).item
  check(
    'tanpa nomor → 409 nomor_tahun_wajib',
    (await buat(op, { tentang: `${PREFIX}x` })).status === 201 &&
      (await call(ka, 'POST', `${B}/${d3.id}/sahkan`, { version: (await detail(d3.id)).item.version })).body?.error ===
        'nomor_tahun_wajib',
  )
  let d4 = (await buat(op, { tentang: `${PREFIX}Tanpa tahapan`, nomor: 'B/9', tahun: 2026 })).body.item
  check(
    'tanpa tahapan aktif → 409 tahapan_wajib',
    (await call(ka, 'POST', `${B}/${d4.id}/sahkan`, { version: d4.version })).body?.error === 'tahapan_wajib',
  )
  for (const [lbl, a] of [
    ['op', op],
    ['staf', staf],
    ['kabag', kabag],
    ['superadmin', sa],
  ]) {
    check(
      `${lbl} sahkan → 403`,
      (await call(a, 'POST', `${B}/${d1.id}/sahkan`, { version: d1.version })).status === 403,
    )
  }
  check(
    'version usang → 409',
    (await call(ka, 'POST', `${B}/${d1.id}/sahkan`, { version: d1.version - 1 })).body?.error === 'version_conflict',
  )
  const sah = await call(ka, 'POST', `${B}/${d1.id}/sahkan`, { version: d1.version })
  check(
    'kasubbag sahkan → 200 sah',
    sah.status === 200 && sah.body.item.status === 'sah' && sah.body.item.disahkanAt && sah.body.item.disahkanByName,
    short(sah),
  )
  d1 = sah.body.item

  log('\n9. Terkunci')
  const snap = async () =>
    JSON.stringify(
      (
        await sql.query(
          `SELECT
    (SELECT row_to_json(p) FROM sdl_binfung_perkasatfung p WHERE id=$1) AS d,
    (SELECT json_agg(t ORDER BY t.id) FROM sdl_binfung_perkasatfung_tahap t WHERE perkasatfung_id=$1) AS t,
    (SELECT count(*) FROM sdl_binfung_perkasatfung_lampiran_versi v JOIN sdl_binfung_perkasatfung_lampiran l ON l.id=v.lampiran_id
       JOIN sdl_binfung_perkasatfung_tahap t ON t.id=l.tahap_id WHERE t.perkasatfung_id=$1) AS v,
    (SELECT count(*) FROM sdl_binfung_perkasatfung_lampiran l JOIN sdl_binfung_perkasatfung_tahap t ON t.id=l.tahap_id
       WHERE t.perkasatfung_id=$1 AND l.ditarik_at IS NOT NULL) AS lt,
    (SELECT count(*) FROM sdl_binfung_perkasatfung_riwayat WHERE perkasatfung_id=$1) AS r`,
          [d1.id],
        )
      ).rows[0],
    )
  const s0 = await snap()
  for (const [lbl, r] of [
    ['PATCH dokumen', await call(op, 'PATCH', `${B}/${d1.id}`, { tentang: `${PREFIX}ubah`, version: d1.version })],
    ['tambah tahapan', await tambahTahap(op, d1.id)],
    ['PATCH tahapan', await call(op, 'PATCH', `${B}/${d1.id}/tahapan/${t0.id}`, { nama: 'Ubah', version: 2 })],
    ['tarik tahapan', await call(op, 'POST', `${B}/${d1.id}/tahapan/${t0.id}/tarik`, { version: 2 })],
    ['lampiran baru', await unggah(op, LP, pdf('z'))],
    [
      'versi baru',
      await unggah(
        op,
        `${TN}/${(await detail(d1.id)).tahapan.find((t) => t.id === tN.id).lampiran[0].id}/versi`,
        pdf('z'),
      ),
    ],
    ['tarik lampiran', await call(op, 'POST', `${LP}/${lId}/tarik`, {})],
    ['DELETE', await call(op, 'DELETE', `${B}/${d1.id}?version=${d1.version}`)],
    ['sahkan ulang', await call(ka, 'POST', `${B}/${d1.id}/sahkan`, { version: d1.version })],
  ])
    check(
      `setelah Sah ${lbl} → 409 perkasatfung_sah`,
      r.status === 409 && r.body?.error === 'perkasatfung_sah',
      short(r),
    )
  check('baris DB tidak berubah', (await snap()) === s0)
  check(
    'GET dan unduh tetap 200',
    (await call(kabag, 'GET', `${B}/${d1.id}`)).status === 200 &&
      (await call(kabag, 'GET', `${LP}/${lId}/versi/1/berkas`)).status === 200,
  )

  log('\n10. Hapus')
  const dk = (await buat(op, { tentang: `${PREFIX}Salah buat` })).body.item
  const aud = await auditN(dk.id)
  check('hapus Konsep kosong → 200', (await call(op, 'DELETE', `${B}/${dk.id}?version=${dk.version}`)).status === 200)
  check(
    'baris + riwayat hilang, audit delete tetap',
    (await sql.query('SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung WHERE id=$1', [dk.id])).rows[0].n === 0 &&
      (
        await sql.query('SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung_riwayat WHERE perkasatfung_id=$1', [
          dk.id,
        ])
      ).rows[0].n === 0 &&
      (await auditN(dk.id)) === aud + 1,
  )
  d3 = (await detail(d3.id)).item
  check(
    'pernah punya tahapan (semua ditarik) → 409 pernah_ada_tahapan',
    (await call(op, 'DELETE', `${B}/${d3.id}?version=${d3.version}`)).body?.error === 'pernah_ada_tahapan',
  )
  check('kabag hapus → 403', (await call(kabag, 'DELETE', `${B}/${d4.id}?version=${d4.version}`)).status === 403)

  log('\n11. IDOR')
  d2 = (await detail(d2.id)).item
  const t2 = (await detail(d2.id)).tahapan[0]
  const l2 = t2.lampiran[0]
  for (const [lbl, r] of [
    [
      'PATCH tahapan lewat dokumen lain',
      await call(op, 'PATCH', `${B}/${d2.id}/tahapan/${t0.id}`, { nama: 'Bajak tahapan', version: 2 }),
    ],
    [
      'tarik tahapan lewat dokumen lain',
      await call(op, 'POST', `${B}/${d2.id}/tahapan/${t0.id}/tarik`, { version: 2 }),
    ],
    ['unggah ke tahapan dokumen lain', await unggah(op, `${B}/${d2.id}/tahapan/${t0.id}/lampiran`, pdf('i'))],
    [
      'versi lampiran lewat tahapan lain',
      await unggah(op, `${B}/${d2.id}/tahapan/${t2.id}/lampiran/${lId}/versi`, pdf('i')),
    ],
    [
      'daftar versi lewat dokumen lain',
      await call(kabag, 'GET', `${B}/${d2.id}/tahapan/${t0.id}/lampiran/${lId}/versi`),
    ],
    [
      'unduh lewat dokumen lain',
      await call(kabag, 'GET', `${B}/${d2.id}/tahapan/${t0.id}/lampiran/${lId}/versi/1/berkas`),
    ],
    ['unduh lampiran dari tahapan lain', await call(kabag, 'GET', `${LP}/${l2.id}/versi/1/berkas`)],
    [
      'tarik lampiran lewat tahapan lain',
      await call(op, 'POST', `${B}/${d2.id}/tahapan/${t2.id}/lampiran/${lId}/tarik`, {}),
    ],
    ['id bukan UUID', await call(kabag, 'GET', `${B}/bukan-uuid`)],
  ])
    check(`${lbl} → 404`, r.status === 404, short(r))

  log('\n12. Balapan sahkan ‖ tambah tahapan / unggah versi')
  let bentrok = 0
  for (let i = 0; i < 20; i++) {
    const d = (await buat(op, { tentang: `${PREFIX}Balapan ${i}`, nomor: `RACE/${i}`, tahun: 2026 })).body.item
    const t = (await tambahTahap(op, d.id)).body.item
    const l = (await unggah(op, `${B}/${d.id}/tahapan/${t.id}/lampiran`, pdf(`r${i}`))).body
    const v = (await detail(d.id)).item.version
    const [s, x, y] = await Promise.all([
      call(ka, 'POST', `${B}/${d.id}/sahkan`, { version: v }),
      tambahTahap(staf, d.id, { nama: 'Tahap balapan' }),
      unggah(op, `${B}/${d.id}/tahapan/${t.id}/lampiran/${l.id}/versi`, pdf(`r${i}b`)),
    ])
    if (s.status === 200 && (x.status === 201 || y.status === 201)) bentrok++
  }
  const inv = (
    await sql.query(`SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung p
     WHERE p.status='sah' AND p.tentang LIKE '${PREFIX}%' AND (
       EXISTS(SELECT 1 FROM sdl_binfung_perkasatfung_tahap t WHERE t.perkasatfung_id=p.id AND (t.created_at > p.disahkan_at OR t.updated_at > p.disahkan_at))
       OR EXISTS(SELECT 1 FROM sdl_binfung_perkasatfung_lampiran_versi v JOIN sdl_binfung_perkasatfung_lampiran l ON l.id=v.lampiran_id
                 JOIN sdl_binfung_perkasatfung_tahap t ON t.id=l.tahap_id WHERE t.perkasatfung_id=p.id AND v.uploaded_at > p.disahkan_at))`)
  ).rows[0].n
  check('tidak ada perubahan isi setelah disahkan (invarian SQL)', inv === 0, `${inv}`)
  check(
    'sahkan yang sukses tidak pernah berbarengan dengan mutasi sukses pada version yang sama',
    bentrok === 0,
    `${bentrok}`,
  )

  log('\n13. Audit')
  const meta = (
    await sql.query(
      `SELECT event_key, metadata FROM sdl_audit_events WHERE subject_type='subbagbinfung.perkasatfung' AND subject_id=$1`,
      [d1.id],
    )
  ).rows
  // R5H44: jumlah/sumber = hitungan butir rujukan (tanpa teks).
  check(
    'audit: hanya kunci daftar putih',
    meta.every((r) =>
      Object.keys(r.metadata).every((k) => ['status', 'jenis', 'versi', 'version', 'jumlah', 'sumber'].includes(k)),
    ),
  )
  check('audit: tanpa teks bebas', !JSON.stringify(meta).includes(PREFIX) && !JSON.stringify(meta).includes('Perpol'))
  check(
    'audit: unduhan tercatat',
    meta.some((r) => r.event_key === 'subbagbinfung.perkasatfung.berkas.download'),
  )
  const a0 = await auditN(d1.id)
  await call(op, 'PATCH', `${B}/${d1.id}`, { tentang: `${PREFIX}x`, version: d1.version })
  check('respons 4xx tidak menulis audit', (await auditN(d1.id)) === a0)

  log('\n14. Regresi K2: registry SOP lama')
  const sopKa = await call(ka, 'GET', '/api/v1/subbagbinfung/registry/?kind=sop')
  check('registry ?kind=sop tetap 200', sopKa.status === 200, short(sopKa))
  const sopSesudah = (
    await sql.query(
      "SELECT count(*)::int AS n, coalesce(max(updated_at)::text,'') AS t FROM sdl_binfung_registry WHERE kind='sop'",
    )
  ).rows[0]
  check('data SOP lama tidak berubah', sopSesudah.n === sopSebelum.n && sopSesudah.t === sopSebelum.t)

  await bersihkan()
  log(fail ? `\nGAGAL: ${fail} pemeriksaan.` : '\nLULUS: semua pemeriksaan R5H38.')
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
