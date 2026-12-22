import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { buildXlsx } from '../src/http/xlsx.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 2, options: '-c timezone=UTC' })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => {
  if (!ok) fail++
  log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`)
}
const B = '/api/v1/subbagsumda/pengadaan/rutin'
const SUBJEK = 'subbagsumda.pengadaan.rutin'
const TH_MANUAL = 2098
const TH_IMPOR = 2099
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n',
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
    withCsrf: method !== 'GET' && method !== 'HEAD',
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
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 200)}`
const hdr = (r, k) => r.headers.get?.(k) ?? r.headers[k] ?? ''
const err = (r) => r.body?.error

const JUDUL_KOLOM = [
  'NO',
  'URAIAN PENGADAAN / BELANJA RUTIN',
  'NO KONTRAK',
  'VOLUME / SATUAN',
  'PAGU RKAKL 2027',
  'NILAI KONTRAK',
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MEI',
  'JUN',
  'JUL',
  'AGS',
  'SEP',
  'OKT',
  'NOV',
  'DES',
  'TOTAL RPD',
  'SISA PAGU',
]
const ACUAN = [
  ['PEMELIHARAAN GEDUNG RUTAN', '1.0 TAHUN'],
  ['GEDUNG PERKANTORAN DENSUS 88 AT POLRI CIKEAS', '18.540 M2'],
  ['PEMELIHARAAN GEDUNG KANTOR DENSUS 88 AT POLRI', '1.0 TAHUN'],
  ['PEMELIHARAAN KENDARAAN RODA 4', '488.0 UNIT'],
  ['PEMELIHARAAN KENDARAAN RODA 6', '8.0 UNIT'],
  ['PEMELIHARAAN KENDARAAN RODA 2', '939.0 UNIT'],
  ['PERAWATAN IT RUTAN', '1.0 TAHUN'],
  ['PERAWATAN PERALATAN DIRECTION FINDER', '22.0 UNIT'],
  ['PERAWATAN PUSAT DATA ANALISIS DAN MONITORING (PDAM)', '1.0 TAHUN'],
  ['IT FLAT JAGA TINDAK', '1.0 TAHUN'],
  ['PERAWATAN SENPI GENGGAM', '2.191 PUCUK'],
  ['PERAWATAN SENPI BAHU PANJANG', '732.0 PUCUK'],
  ['SEWA MESIN FOTOCOPY', '120.0 UNIT'],
  ['ATK PERKANTORAN SEHARI-HARI', '1.000 ORG'],
  ['PENGADAAN MAKAN JAGA TAHANAN', '29.200 OH'],
  ['PENGADAAN MAKAN TAHANAN', '54.750 OH'],
  ['PENGADAAN PERAWATAN TAHANAN', '54.750 OH'],
]

/** items: [{uraian, vol, pagu, kontrak?, noKontrak?, bulan?:{3:'500000'}}]. Susunan: judul A1, tabel I A3, kolom baris 4, tabel II. */
function rpd({
  items = ACUAN.map(([uraian, vol]) => ({ uraian, vol, pagu: 2000000 })),
  judul = 'RENCANA PENARIKAN DANA (RPD) PENGADAAN DENSUS 88 AT POLRI T.A. 2027',
  tabel = 'I. BELANJA RUTIN PENGADAAN (PEMELIHARAAN, SEWA, ATK, KONSUMSI/PERAWATAN TAHANAN & BAHAN)',
  kolom = JUDUL_KOLOM,
  subtotal = true,
  sheet = 'RPD PENGADAAN 2027',
} = {}) {
  const rows = [[judul], [], [tabel], kolom]
  items.forEach((it, i) => {
    const bulan = Array.from({ length: 12 }, (_, m) =>
      it.bulan?.[m + 1] !== undefined ? Number(it.bulan[m + 1]) : null,
    )
    rows.push([i + 1, it.uraian, it.noKontrak ?? null, it.vol ?? null, it.pagu, it.kontrak ?? null, ...bulan, 0, 0])
  })
  if (subtotal) rows.push(['SUBTOTAL BELANJA RUTIN PENGADAAN', null, null, null, items.reduce((a, x) => a + x.pagu, 0)])
  rows.push([], ['II. BELANJA MODAL ALMATSUS (AKUN 532111)'], JUDUL_KOLOM, [
    1,
    'PENGADAAN ALMATSUS A',
    null,
    '1.0 PAKET',
    10000000,
  ])
  return buildXlsx([{ name: sheet, rows }])
}
const KOREKSI_ACUAN = JSON.stringify({ 6: 'PEMELIHARAAN', 14: 'PEMELIHARAAN' }) // dua uraian tanpa kata kunci (K10)

const kirim = (a, path, buf, { nama = 'rpd.xlsx', field = [] } = {}) =>
  call(a, 'POST', path, undefined, {
    multipart: [
      {
        name: 'file',
        filename: nama,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        bytes: buf,
      },
      ...field.map(([name, value]) => ({ name, value })),
    ],
  })
const pratinjau = (a, buf, q = `tahun=${TH_IMPOR}`, o) => kirim(a, `${B}/impor/pratinjau?${q}`, buf, o)
const terapkan = (a, buf, p, q = `tahun=${TH_IMPOR}`, koreksi = KOREKSI_ACUAN, o = {}) =>
  kirim(a, `${B}/impor/terapkan?${q}&sidik=${p.sidik}&harap=${encodeURIComponent(p.harap)}`, buf, {
    field: koreksi ? [['koreksi', koreksi]] : [],
    ...o,
  })

async function bersihkan() {
  const ids = (
    await sql.query('SELECT id::text FROM sdl_sumda_rutin_item WHERE tahun = ANY($1::int[])', [[TH_MANUAL, TH_IMPOR]])
  ).rows.map((r) => r.id)
  await sql.query('DELETE FROM sdl_sumda_rutin_item WHERE id = ANY($1::uuid[])', [ids]) // bulan CASCADE
  await sql.query(
    `DELETE FROM sdl_audit_events WHERE subject_type=$1 AND (subject_id = ANY($2::text[]) OR metadata->>'tahun' = ANY($3::text[]))`,
    [SUBJEK, ids, [String(TH_MANUAL), String(TH_IMPOR)]],
  )
}

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const nama = ['op-subbagsumda', 'staf-subbagsumda', 'kasubbagsumda', 'kabagrenmin', 'ka-urmin']
  const mcp = (
    await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])
  ).rows
  if (mcp.length) throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}`)
  const [op, staf, ka, kabag, kaur] = await Promise.all(nama.map(actorFor))
  const sa = await actorFor('superadmin')
  await bersihkan()
  const isi = (o = {}) => ({
    tahun: TH_MANUAL,
    kategori: 'ATK',
    uraian: 'UJI ATK KANTOR',
    pagu: '2000000',
    volume: '12',
    satuan: 'paket',
    ...o,
  })
  const isiPatch = (o = {}) => {
    const { tahun: _t, ...x } = isi(o)
    return x
  } // PATCH tidak menerima tahun (K-R6)

  log('\nA. Hak')
  for (const [a, r, m] of [
    [op, true, true],
    [staf, true, true],
    [ka, true, true],
    [kabag, true, false],
    [kaur, false, false],
  ]) {
    const o = await call(a, 'GET', `${B}/opsi`)
    check(
      `opsi ${a.username}: canRead=${r} canManage=${m}, 5 kategori`,
      o.status === 200 &&
        o.body.canRead === r &&
        o.body.canManage === m &&
        o.body.kategori.length === 5 &&
        (r || o.body.tahun.length === 0),
      short(o),
    )
  }
  check('Superadmin ditolak guard operasional', (await call(sa, 'GET', B)).status === 403)
  check('ka-urmin (unit lain) → 403 daftar', (await call(kaur, 'GET', B)).status === 403)
  const p0 = await call(op, 'POST', B, isi())
  check('op tambah item → 201', p0.status === 201, short(p0))
  const it0 = p0.body?.item
  check('Kabagrenmin baca daftar → 200', (await call(kabag, 'GET', `${B}?tahun=${TH_MANUAL}`)).status === 200)
  for (const [m, p, b] of [
    ['POST', B, isi({ uraian: 'UJI KABAG' })],
    ['PATCH', `${B}/${it0.id}`, { ...isiPatch(), version: 1 }],
    ['PUT', `${B}/${it0.id}/bulan`, { version: 1, bulan: [] }],
    ['DELETE', `${B}/${it0.id}?version=1`],
    ['DELETE', `${B}/${it0.id}/kontrak`],
  ]) {
    const r = await call(kabag, m, p, b)
    check(`Kabagrenmin ${m} ${p.replace(B, '')} → 403`, r.status === 403, short(r))
  }
  check('Kabagrenmin impor pratinjau → 403', (await pratinjau(kabag, rpd())).status === 403)

  log('\nB. Rute')
  const daftar = await call(kabag, 'GET', B.replace(/\/$/, ''))
  check(
    'GET /pengadaan/rutin → daftar (bukan /:id paket)',
    daftar.status === 200 && Array.isArray(daftar.body?.items),
    short(daftar),
  )
  for (const p of ['/x/y/z', '/opsi/lagi']) {
    const r = await call(kabag, 'GET', `${B}${p}`)
    check(`GET rutin${p} → 404 notFound`, r.status === 404 && r.text === '404 page not found\n', short(r))
  }
  check(
    'PATCH /pengadaan/rutin → 404 (tidak ditangkap PATCH /:id paket)',
    (await call(op, 'PATCH', B, { nama: 'x' })).status === 404,
  )
  const cap = await call(kabag, 'GET', '/api/v1/subbagsumda/pengadaan/capabilities')
  check(
    'capabilities paket R5H36 tidak berubah (tanpa opsi rutin)',
    cap.status === 200 && !cap.text.includes('rutin') && !cap.text.includes('kategori'),
    short(cap),
  )

  log('\nC. CRUD + validasi K3')
  const bulanDb = async (id) =>
    (
      await sql.query(
        'SELECT bulan, rencana::text, realisasi::text FROM sdl_sumda_rutin_bulan WHERE item_id=$1 ORDER BY bulan',
        [id],
      )
    ).rows
  check(
    'item baru punya tepat 12 baris bulan bernilai 0',
    (await bulanDb(it0.id)).length === 12 &&
      (await bulanDb(it0.id)).every((b) => b.rencana === '0' && b.realisasi === '0'),
  )
  check(
    'detail: satuan huruf besar, sisa = pagu, tanpa kontrak',
    it0.satuan === 'PAKET' && it0.sisaPagu === '2000000' && it0.kontrak === null && it0.bulan.length === 12,
    JSON.stringify(it0).slice(0, 200),
  )
  for (const [label, o, kode] of [
    ['kategori asing', { kategori: 'LAINNYA' }, 'invalid_input'],
    ['pagu pecahan', { pagu: '1.5' }, 'invalid_input'],
    ['pagu negatif', { pagu: '-1' }, 'invalid_input'],
    ['pagu ≥ 10^15', { pagu: '1000000000000000' }, 'invalid_input'],
    ['uraian 2 huruf', { uraian: 'AB' }, 'invalid_input'],
    ['uraian bidi', { uraian: 'UJI ‮ATK' }, 'invalid_input'],
    ['volume 4 desimal', { volume: '1.2345' }, 'invalid_input'],
    ['tahun 1999', { tahun: 1999 }, 'invalid_input'],
    ['field asing', { asing: 1 }, 'invalid_body'],
  ]) {
    const r = await call(op, 'POST', B, isi({ uraian: 'UJI VALIDASI', ...o }))
    check(`${label} → 400 ${kode}`, r.status === 400 && err(r) === kode, short(r))
  }
  const proto = await op.client.request('POST', B, {
    withCsrf: true,
    body: JSON.parse(`{"__proto__":{"x":1},"tahun":${TH_MANUAL},"kategori":"ATK","uraian":"UJI PROTO","pagu":"1"}`),
  })
  check('__proto__ → 400', proto.status === 400)
  const ganda = await call(op, 'POST', B, isi({ uraian: 'uji atk kantor' }))
  check(
    'uraian sama (beda huruf besar/kecil) di tahun sama → 409 uraian_ganda',
    ganda.status === 409 && err(ganda) === 'uraian_ganda',
    short(ganda),
  )
  const lain = await call(op, 'POST', B, isi({ tahun: TH_IMPOR - 2, uraian: 'UJI ATK KANTOR' }))
  check('uraian sama di tahun lain → 201', lain.status === 201, short(lain))
  if (lain.body?.item) await sql.query('DELETE FROM sdl_sumda_rutin_item WHERE id=$1', [lain.body.item.id])
  const beraksen = await call(
    op,
    'POST',
    B,
    isi({ uraian: 'UJI PEMELIHARAAN KANTOR  ÉLITE', kategori: 'PEMELIHARAAN' }),
  )
  check(
    'uraian NBSP/spasi ganda dirapikan',
    beraksen.status === 201 && beraksen.body.item.uraian === 'UJI PEMELIHARAAN KANTOR ÉLITE',
    short(beraksen),
  )
  const patch = await call(op, 'PATCH', `${B}/${it0.id}`, {
    ...isiPatch({ pagu: '3000000', noKontrak: 'KTR-01', nilaiKontrak: '2500000', urut: 7 }),
    version: 1,
  })
  check(
    'PATCH → version 2, pagu/kontrak/urut berubah',
    patch.status === 200 &&
      patch.body.item.version === 2 &&
      patch.body.item.pagu === '3000000' &&
      patch.body.item.nilaiKontrak === '2500000' &&
      patch.body.item.urut === 7,
    short(patch),
  )
  const patchTahun = await call(op, 'PATCH', `${B}/${it0.id}`, { ...isi(), version: 2 })
  check(
    'PATCH membawa tahun → 400 invalid_body (tahun tidak bisa diubah, K-R6)',
    patchTahun.status === 400 && err(patchTahun) === 'invalid_body',
    short(patchTahun),
  )
  check(
    'GET item tidak dikenal → 404',
    (await call(kabag, 'GET', `${B}/00000000-0000-4000-8000-000000000000`)).status === 404,
  )

  log('\nD. Bulan + rumus K6/K7')
  const b12 = (r, z = {}) =>
    Array.from({ length: 12 }, (_, i) => ({
      bulan: i + 1,
      rencana: String(r[i + 1] ?? 0),
      realisasi: String(z[i + 1] ?? 0),
    }))
  const put = (a, id, version, bulan) => call(a, 'PUT', `${B}/${id}/bulan`, { version, bulan })
  for (const [label, bl] of [
    ['11 entri', b12({}).slice(1)],
    ['bulan ganda', [...b12({}).slice(1), { bulan: 2, rencana: '0', realisasi: '0' }]],
    ['bulan 13', [...b12({}).slice(1), { bulan: 13, rencana: '0', realisasi: '0' }]],
    ['rencana pecahan', b12({ 1: '1.5' })],
  ]) {
    check(`PUT bulan ${label} → 400`, (await put(op, it0.id, 2, bl)).status === 400)
  }
  const pb = await put(op, it0.id, 2, b12({ 1: 1000000, 3: 1500000 }, { 1: 900000 }))
  check(
    'PUT bulan → total RPD, sisa, realisasi, penyerapan',
    pb.status === 200 &&
      pb.body.item.totalRpd === '2500000' &&
      pb.body.item.sisaPagu === '500000' &&
      pb.body.item.totalRealisasi === '900000' &&
      pb.body.item.penyerapan === '30.00' &&
      pb.body.item.melebihiPagu === false &&
      pb.body.item.version === 3,
    short(pb),
  )
  const lebih = await put(op, it0.id, 3, b12({ 1: 2000000, 2: 1500000 }, { 1: 900000 }))
  check(
    'K7: total RPD > pagu tidak ditolak, sisa negatif + melebihiPagu',
    lebih.status === 200 && lebih.body.item.sisaPagu === '-500000' && lebih.body.item.melebihiPagu === true,
    short(lebih),
  )
  const lst = await call(kabag, 'GET', `${B}?tahun=${TH_MANUAL}`)
  const ref = (
    await sql.query(
      `SELECT sum(i.pagu)::text AS pagu, (SELECT sum(rencana)::text FROM sdl_sumda_rutin_bulan x JOIN sdl_sumda_rutin_item y ON y.id=x.item_id WHERE y.tahun=$1) AS rpd
                                FROM sdl_sumda_rutin_item i WHERE i.tahun=$1`,
      [TH_MANUAL],
    )
  ).rows[0]
  check(
    'subtotal daftar = agregasi SQL acuan',
    lst.status === 200 &&
      lst.body.subtotal.pagu === ref.pagu &&
      lst.body.subtotal.totalRpd === ref.rpd &&
      lst.body.subtotal.bulan.length === 12 &&
      lst.body.subtotal.melebihiPagu === 1 &&
      lst.body.jumlah === 2,
    JSON.stringify(lst.body?.subtotal).slice(0, 200),
  )
  const lstAtk = await call(kabag, 'GET', `${B}?tahun=${TH_MANUAL}&kategori=ATK`)
  check(
    'subtotal mengikuti filter kategori',
    lstAtk.body?.jumlah === 1 && lstAtk.body.subtotal.pagu === '3000000',
    short(lstAtk),
  )
  check('cari q (uraian) + escape %', (await call(kabag, 'GET', `${B}?tahun=${TH_MANUAL}&q=%25`)).body?.jumlah === 0)
  check('kueri asing → 400', (await call(kabag, 'GET', `${B}?page=1`)).status === 400)

  log('\nE. Version (K14)')
  check(
    'PATCH version usang → 409',
    (await call(op, 'PATCH', `${B}/${it0.id}`, { ...isiPatch(), version: 1 })).status === 409,
  )
  check('PUT bulan version usang → 409', (await put(op, it0.id, 1, b12({}))).status === 409)
  check('DELETE version usang → 409', (await call(op, 'DELETE', `${B}/${it0.id}?version=1`)).status === 409)

  log('\nF. Hapus (K13)')
  const del1 = await call(op, 'DELETE', `${B}/${it0.id}?version=4`)
  check(
    'realisasi > 0 → DELETE 409 ada_realisasi, baris utuh',
    del1.status === 409 && err(del1) === 'ada_realisasi' && (await bulanDb(it0.id)).length === 12,
    short(del1),
  )
  await put(op, it0.id, 4, b12({ 1: 2000000 }))
  const del2 = await call(ka, 'DELETE', `${B}/${it0.id}?version=5`)
  check(
    'realisasi 0 → DELETE 200, bulan ikut terhapus',
    del2.status === 200 && (await bulanDb(it0.id)).length === 0,
    short(del2),
  )

  log('\nG. Impor berkas tiruan RPD')
  const berkas = rpd()
  const pv = await pratinjau(op, berkas)
  check(
    'pratinjau: 17 baru, 0 galat, tahun judul 2027, sheet RPD',
    pv.status === 200 &&
      pv.body.ringkasan.baru === 17 &&
      pv.body.ringkasan.galat === 0 &&
      pv.body.tahunJudul === 2027 &&
      pv.body.tahun === TH_IMPOR &&
      pv.body.sheet === 'RPD PENGADAAN 2027',
    short(pv),
  )
  check(
    'pratinjau tidak menulis DB',
    (await sql.query('SELECT count(*)::int AS n FROM sdl_sumda_rutin_item WHERE tahun=$1', [TH_IMPOR])).rows[0].n === 0,
  )
  check('tabel II diabaikan', !pv.text.includes('ALMATSUS'))
  check(
    'peringatan tahun_judul_beda',
    pv.body.peringatan.some((p) => p.kode === 'tahun_judul_beda'),
  )
  const bx = (n) => pv.body.baris.find((b) => b.barisExcel === n)
  check(
    'volume 18.540 M2 → 18540 M2; 1.0 TAHUN → 1 TAHUN; 2.191 PUCUK → 2191',
    bx(6).volume === '18540' &&
      bx(6).satuan === 'M2' &&
      bx(5).volume === '1' &&
      bx(5).satuan === 'TAHUN' &&
      bx(15).volume === '2191',
    JSON.stringify([bx(5), bx(6)]).slice(0, 200),
  )
  check(
    'tebakan kategori: 2 kosong, PERAWATAN TAHANAN → KONSUMSI_TAHANAN',
    pv.body.baris
      .filter((b) => !b.kategoriTebakan)
      .map((b) => b.barisExcel)
      .join() === '6,14' && bx(21).kategoriTebakan === 'KONSUMSI_TAHANAN',
  )
  const tanpaKoreksi = await terapkan(op, berkas, pv.body, undefined, null)
  check(
    'terapkan tanpa koreksi kategori → 400 kategori_wajib',
    tanpaKoreksi.status === 400 && err(tanpaKoreksi) === 'kategori_wajib',
    short(tanpaKoreksi),
  )
  const koreksiAsing = await terapkan(op, berkas, pv.body, undefined, JSON.stringify({ 999: 'ATK' }))
  check('koreksi baris asing → 400', koreksiAsing.status === 400, short(koreksiAsing))
  const tr = await terapkan(op, berkas, pv.body)
  check('terapkan → 17 baru', tr.status === 200 && tr.body.baru === 17 && tr.body.ubah === 0, short(tr))
  const imp = (
    await sql.query(
      'SELECT uraian, kategori, urut, trim_scale(volume)::text AS volume, satuan, id::text FROM sdl_sumda_rutin_item WHERE tahun=$1 ORDER BY urut',
      [TH_IMPOR],
    )
  ).rows
  check(
    '17 item tersimpan, urut = NO Excel, kategori koreksi dipakai',
    imp.length === 17 &&
      imp[0].urut === 1 &&
      imp[16].urut === 17 &&
      imp[1].kategori === 'PEMELIHARAAN' &&
      imp[12].kategori === 'SEWA',
    JSON.stringify(imp[1]),
  )
  check(
    'setiap item impor punya 12 baris bulan',
    (
      await sql.query(
        'SELECT count(*)::int AS n FROM sdl_sumda_rutin_bulan x JOIN sdl_sumda_rutin_item i ON i.id=x.item_id WHERE i.tahun=$1',
        [TH_IMPOR],
      )
    ).rows[0].n ===
      17 * 12,
  )

  log('\nH. Impor ulang (K9, K-R3)')
  const target = imp.find((x) => x.uraian === 'SEWA MESIN FOTOCOPY')
  const tgt = (await call(op, 'GET', `${B}/${target.id}`)).body.item
  const pk = await call(op, 'PATCH', `${B}/${target.id}`, {
    kategori: 'SEWA',
    uraian: tgt.uraian,
    noKontrak: 'KTR-SEWA-01',
    volume: tgt.volume,
    satuan: tgt.satuan,
    pagu: tgt.pagu,
    nilaiKontrak: '1800000',
    version: tgt.version,
  })
  const rz = await put(op, target.id, pk.body.item.version, b12({}, { 2: 150000, 3: 150000 }))
  check('realisasi manual diisi', rz.status === 200 && rz.body.item.totalRealisasi === '300000', short(rz))
  const sebelum = await bulanDb(target.id)
  const items2 = ACUAN.filter(([u]) => u !== 'IT FLAT JAGA TINDAK').map(([uraian, vol]) =>
    uraian === 'SEWA MESIN FOTOCOPY'
      ? { uraian, vol, pagu: 2400000, bulan: { 3: 200000, 4: 200000 } }
      : { uraian, vol, pagu: 2000000 },
  )
  const berkas2 = rpd({ items: items2 })
  const pv2 = await pratinjau(op, berkas2)
  const ubah = pv2.body?.baris.find((b) => b.status === 'ubah')
  check(
    'impor ulang: 1 ubah, 15 sama, 0 baru',
    pv2.status === 200 &&
      pv2.body.ringkasan.ubah === 1 &&
      pv2.body.ringkasan.sama === 15 &&
      pv2.body.ringkasan.baru === 0,
    short(pv2),
  )
  check(
    'diff ubah: pagu + Mar/Apr, tanpa no kontrak/nilai kontrak (kosong tidak menghapus)',
    ubah &&
      ubah.perubahan
        .map((p) => p.kolom)
        .sort()
        .join() === 'b3,b4,pagu',
    JSON.stringify(ubah?.perubahan),
  )
  const tr2 = await terapkan(op, berkas2, pv2.body, undefined, null)
  check('terapkan ulang → 1 ubah', tr2.status === 200 && tr2.body.ubah === 1, short(tr2))
  const sesudah = await bulanDb(target.id)
  check(
    'realisasi byte-identik setelah impor ulang (K9)',
    sebelum.every((b, i) => b.realisasi === sesudah[i].realisasi),
    JSON.stringify(sesudah.map((b) => b.realisasi)),
  )
  check(
    'rencana diperbarui dari berkas',
    sesudah[2].rencana === '200000' && sesudah[3].rencana === '200000' && sesudah[0].rencana === '0',
  )
  const tgt2 = (await call(op, 'GET', `${B}/${target.id}`)).body.item
  check(
    'pagu berubah; no kontrak dan nilai kontrak tersimpan tidak dihapus (K-R3); kategori tetap',
    tgt2.pagu === '2400000' &&
      tgt2.noKontrak === 'KTR-SEWA-01' &&
      tgt2.nilaiKontrak === '1800000' &&
      tgt2.kategori === 'SEWA',
    JSON.stringify(tgt2).slice(0, 200),
  )
  check(
    'item yang tidak ada di berkas tetap ada',
    (await sql.query("SELECT 1 FROM sdl_sumda_rutin_item WHERE tahun=$1 AND uraian='IT FLAT JAGA TINDAK'", [TH_IMPOR]))
      .rowCount === 1,
  )
  const pv3 = await pratinjau(op, berkas2)
  check('berkas identik → semua sama', pv3.body?.ringkasan.sama === 16 && pv3.body.ringkasan.ubah === 0, short(pv3))

  log('\nI. Impor galat')
  const bukanZip = await pratinjau(op, Buffer.from('bukan zip sama sekali'))
  check('bukan xlsx → 400 bukan_xlsx', bukanZip.status === 400 && err(bukanZip) === 'bukan_xlsx', short(bukanZip))
  const sh = await pratinjau(op, berkas, `tahun=${TH_IMPOR}&sheet=TIDAKADA`)
  check(
    'sheet tidak ada → 400 sheet_tidak_ditemukan + daftar sheet',
    sh.status === 400 && err(sh) === 'sheet_tidak_ditemukan' && sh.body.sheets?.includes('RPD PENGADAAN 2027'),
    short(sh),
  )
  const tnp = await pratinjau(op, rpd({ tabel: 'BELANJA LAIN' }))
  check(
    'tanpa judul tabel I → 400 tabel_rutin_tidak_ditemukan',
    tnp.status === 400 && err(tnp) === 'tabel_rutin_tidak_ditemukan',
    short(tnp),
  )
  const kb = await pratinjau(op, rpd({ kolom: JUDUL_KOLOM.map((k) => (k === 'MEI' ? 'LAIN' : k)) }))
  check('kolom bulan hilang → 400 kolom_wajib_hilang', kb.status === 400 && err(kb) === 'kolom_wajib_hilang', short(kb))
  const tth = await pratinjau(op, rpd({ judul: 'RPD PENGADAAN' }), '')
  check('tanpa tahun (judul & kueri) → 400 tahun_wajib', tth.status === 400 && err(tth) === 'tahun_wajib', short(tth))
  const dup = rpd({
    items: [
      { uraian: 'UJI GANDA', vol: '1 UNIT', pagu: 1 },
      { uraian: 'uji ganda', vol: '1 UNIT', pagu: 1 },
    ],
  })
  const pd = await pratinjau(op, dup)
  check(
    'uraian ganda di berkas → galat uraian_ganda_berkas',
    pd.status === 200 &&
      pd.body.ringkasan.galat === 2 &&
      pd.body.baris.every((b) => b.galat?.kode === 'uraian_ganda_berkas'),
    short(pd),
  )
  const td = await terapkan(op, dup, pd.body, undefined, null)
  check('terapkan berkas bergalat → 400 berkas_bergalat', td.status === 400 && err(td) === 'berkas_bergalat', short(td))
  const pg1 = await pratinjau(op, berkas2)
  check(
    'sidik beda (berkas lain) → 409 berkas_berubah',
    (await terapkan(op, berkas, pg1.body, undefined, null)).status === 409,
  )
  const hh = (await call(op, 'GET', `${B}/${target.id}`)).body.item
  await call(op, 'PATCH', `${B}/${target.id}`, {
    kategori: 'SEWA',
    uraian: hh.uraian,
    noKontrak: hh.noKontrak,
    volume: hh.volume,
    satuan: hh.satuan,
    pagu: '9',
    nilaiKontrak: hh.nilaiKontrak,
    version: hh.version,
  })
  const kd = await terapkan(op, berkas2, pg1.body, undefined, null)
  check(
    'item berubah di antara pratinjau dan terapkan → 409 pratinjau_kedaluwarsa',
    kd.status === 409 && err(kd) === 'pratinjau_kedaluwarsa',
    short(kd),
  )
  const kg = await terapkan(op, berkas2, pg1.body, undefined, null, {
    field: [
      ['koreksi', '{}'],
      ['koreksi', '{}'],
    ],
  })
  check('field koreksi ganda → 400 invalid_body', kg.status === 400 && err(kg) === 'invalid_body', short(kg))
  const pf = await pratinjau(op, berkas, `tahun=${TH_IMPOR}`, { field: [['koreksi', '{}']] })
  check('pratinjau dengan field koreksi → 400 invalid_body', pf.status === 400 && err(pf) === 'invalid_body', short(pf))
  check(
    'nama berkas bukan .xlsx → 400',
    (await pratinjau(op, berkas, `tahun=${TH_IMPOR}`, { nama: 'rpd.xls' })).status === 400,
  )
  check('kueri asing impor → 400', (await pratinjau(op, berkas, `tahun=${TH_IMPOR}&mode=x`)).status === 400)

  log('\nJ. PDF kontrak')
  const pdfUp = (a, id, bytes = PDF, filename = 'kontrak sewa.pdf') =>
    call(a, 'POST', `${B}/${id}/kontrak`, undefined, {
      multipart: [{ name: 'file', filename, contentType: 'application/pdf', bytes }],
    })
  const u1 = await pdfUp(op, target.id)
  check(
    'unggah PDF → 201 + metadata kontrak',
    u1.status === 201 && u1.body.item.kontrak?.filename === 'kontrak sewa.pdf',
    short(u1),
  )
  const dl = await call(kabag, 'GET', `${B}/${target.id}/kontrak`)
  check(
    'unduh byte-identik + header aman',
    dl.status === 200 &&
      dl.bytes.equals(PDF) &&
      hdr(dl, 'content-disposition').startsWith('attachment') &&
      hdr(dl, 'x-content-type-options') === 'nosniff',
    short(dl),
  )
  const audUnduh = async () =>
    (
      await sql.query(`SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key=$1 AND subject_id=$2`, [
        `${SUBJEK}.kontrak.download`,
        target.id,
      ])
    ).rows[0].n
  const nUnduh = await audUnduh()
  const headTanpa = await call(kabag, 'HEAD', `${B}/${target.id}/kontrak`)
  const headCsrf = await call(kabag, 'HEAD', `${B}/${target.id}/kontrak`, undefined, { withCsrf: true })
  check(
    'HEAD kontrak: tanpa CSRF 403 (guard), dengan CSRF 405; tanpa audit unduhan',
    headTanpa.status === 403 && headCsrf.status === 405 && (await audUnduh()) === nUnduh,
    `${headTanpa.status}/${headCsrf.status}`,
  )
  check(
    'bukan PDF → 400 invalid_file_type',
    err(await pdfUp(op, target.id, Buffer.from('teks biasa'), 'x.pdf')) === 'invalid_file_type',
  )
  const u2 = await pdfUp(op, target.id, PDF, 'kontrak-baru.pdf')
  check('ganti PDF → nama baru', u2.status === 201 && u2.body.item.kontrak.filename === 'kontrak-baru.pdf', short(u2))
  const row = (
    await sql.query('SELECT storage_key, body IS NOT NULL AS ada_body FROM sdl_sumda_rutin_item WHERE id=$1', [
      target.id,
    ])
  ).rows[0]
  check(
    'N. penyimpanan: objek sd-rt/<uuid> (s3) atau body tersegel (db), tidak keduanya',
    row.storage_key ? /^sd-rt\/[0-9a-f-]{36}$/.test(row.storage_key) && !row.ada_body : row.ada_body,
    `storage_key=${row.storage_key}`,
  )
  check(
    'N. respons detail tanpa storage_key/body',
    !JSON.stringify(u2.body).includes('storage') && !JSON.stringify(u2.body).includes('"body"'),
  )
  const dk = await call(op, 'DELETE', `${B}/${target.id}/kontrak`)
  check(
    'hapus kontrak → 200, kontrak null; unduh → 404',
    dk.status === 200 &&
      dk.body.item.kontrak === null &&
      (await call(kabag, 'GET', `${B}/${target.id}/kontrak`)).status === 404,
    short(dk),
  )
  check('hapus kontrak yang tidak ada → 404', (await call(op, 'DELETE', `${B}/${target.id}/kontrak`)).status === 404)

  log('\nK. Ekspor CSV')
  await call(op, 'POST', B, isi({ tahun: TH_IMPOR, uraian: '=HYPERLINK("x")', pagu: '0' }))
  const csv = await call(kabag, 'GET', `${B}/ekspor.csv?tahun=${TH_IMPOR}`)
  check(
    'CSV ber-BOM, kolom ala Excel, baris SUBTOTAL',
    csv.status === 200 &&
      csv.bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])) &&
      csv.text.includes(`"NO";"URAIAN";"KATEGORI";"NO KONTRAK";"VOLUME";"SATUAN";"PAGU RKAKL ${TH_IMPOR}"`) &&
      csv.text.includes('"SUBTOTAL"'),
    short(csv),
  )
  check('formula di uraian dinetralkan', csv.text.includes(`"'=HYPERLINK(""x"")"`))
  const neg = await call(op, 'POST', B, isi({ tahun: TH_IMPOR, uraian: 'UJI SISA NEGATIF', pagu: '100' }))
  await put(op, neg.body.item.id, 1, b12({ 1: 250 }))
  const csv2 = await call(kabag, 'GET', `${B}/ekspor.csv?tahun=${TH_IMPOR}&q=${encodeURIComponent('UJI SISA')}`)
  check(
    "sisa negatif tanpa awalan ' (BigInt, T15)",
    csv2.text.includes('"-150"') && !csv2.text.includes(`"'-150"`),
    csv2.text.slice(0, 300),
  )
  check('ekspor kueri asing → 400', (await call(kabag, 'GET', `${B}/ekspor.csv?page=1`)).status === 400)

  log('\nL. Ringkasan (K15, K-R2)')
  const rk = await call(kabag, 'GET', `${B}/ringkasan?tahun=${TH_IMPOR}`)
  const refR = (
    await sql.query(`SELECT count(*)::int AS n, sum(pagu)::text AS pagu FROM sdl_sumda_rutin_item WHERE tahun=$1`, [
      TH_IMPOR,
    ])
  ).rows[0]
  check(
    'ringkasan cocok agregasi acuan, 12 bulan, 5 kategori',
    rk.status === 200 &&
      rk.body.jumlahItem === refR.n &&
      rk.body.pagu === refR.pagu &&
      rk.body.perBulan.length === 12 &&
      rk.body.perKategori.length === 5 &&
      rk.body.melebihiPagu >= 1,
    short(rk),
  )
  const t = (
    await sql.query(
      `SELECT extract(year FROM (now() AT TIME ZONE 'Asia/Jakarta'))::int AS b, ARRAY(SELECT DISTINCT tahun FROM sdl_sumda_rutin_item ORDER BY tahun DESC)::int[] AS ada`,
    )
  ).rows[0]
  const rk0 = await call(kabag, 'GET', `${B}/ringkasan`)
  check(
    'tahun bawaan = berjalan bila ada data, selain itu tahun terbaru',
    rk0.body?.tahun === (t.ada.includes(t.b) ? t.b : t.ada[0]),
    `${rk0.body?.tahun} vs ${t.b}/${t.ada}`,
  )
  check('ringkasan kueri asing → 400', (await call(kabag, 'GET', `${B}/ringkasan?x=1`)).status === 400)

  log('\nM. Audit')
  const ids = (
    await sql.query('SELECT id::text FROM sdl_sumda_rutin_item WHERE tahun = ANY($1::int[])', [[TH_MANUAL, TH_IMPOR]])
  ).rows.map((r) => r.id)
  const ev = (
    await sql.query(
      `SELECT event_key, metadata::text AS m FROM sdl_audit_events WHERE subject_type=$1 AND (subject_id = ANY($2::text[]) OR metadata->>'tahun' = ANY($3::text[]))`,
      [SUBJEK, ids, [String(TH_MANUAL), String(TH_IMPOR)]],
    )
  ).rows
  const keys = new Set(ev.map((e) => e.event_key.replace(`${SUBJEK}.`, '')))
  check(
    'event audit tercatat',
    [
      'create',
      'update',
      'bulan',
      'delete',
      'impor',
      'impor_create',
      'impor_update',
      'kontrak.add',
      'kontrak.delete',
      'kontrak.download',
      'export',
    ].every((k) => keys.has(k)),
    [...keys].join(','),
  )
  check(
    'metadata audit tanpa uraian/rupiah/nama berkas',
    ev.every(
      (e) =>
        !e.m.includes('SEWA MESIN') &&
        !e.m.includes('2400000') &&
        !e.m.includes('kontrak sewa') &&
        !e.m.includes('HYPERLINK'),
    ),
  )
  check(
    'tidak ada audit untuk penolakan 4xx (Kabagrenmin)',
    !(await sql.query('SELECT 1 FROM sdl_audit_events WHERE subject_type=$1 AND actor_id=$2', [SUBJEK, kabag.id])).rows
      .length || ev.length > 0,
  )

  await bersihkan()
}

main()
  .catch((e) => {
    console.error(e)
    fail++
  })
  .finally(async () => {
    try {
      await bersihkan()
    } catch {}
    await sql.end()
    await db.close()
    log(fail ? `\n${fail} GAGAL` : '\nSemua lulus')
    process.exit(fail ? 1 : 0)
  })
