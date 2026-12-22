import { readFile } from 'node:fs/promises'
import { inflateRawSync } from 'node:zlib'

import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { bacaXlsx, bacaXlsxBanyak } from '../src/http/xlsx-baca.js'
import { buildXlsx } from '../src/http/xlsx.js'
import { awalanUji, nrpUji, sqlNomorUji } from './sumda-nomor-uji.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 2, options: '-c timezone=UTC' })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => {
  if (!ok) fail++
  log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`)
}
const V = '/api/v1/subbagsumda/absen'
const PER = '/api/v1/subbagsumda/personel'
const BG = 'UJI-R5H52 '
const NOMOR = awalanUji('52')
const N = (label) => nrpUji(NOMOR, label)
const J = [
  'NAMA',
  'PANGKAT',
  'NRP',
  'JABATAN',
  'NIVELERING',
  'BAGIAN',
  'TANDA POLWAN/PNS WANITA',
  'STATUS',
  'URUTAN PANGKAT',
  'URUTAN BAGIAN',
  'JABATAN LAMA',
]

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
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 240)}`
const kirim = (a, kueri, bytes, filename = 'absen.xlsx') =>
  call(a, 'POST', `${V}/impor?${kueri}`, undefined, {
    multipart: [
      {
        name: 'file',
        filename,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        bytes,
      },
    ],
  })
async function impor(a, bytes, kueri = '') {
  const p = await kirim(a, `mode=pratinjau${kueri}`, bytes)
  if (p.status !== 200) return { pratinjau: p, simpan: null }
  return {
    pratinjau: p,
    simpan: await kirim(a, `mode=simpan${kueri}&sidik=${p.body.sidik}&harap=${p.body.harap}`, bytes),
  }
}
const lembar = (name, rows, judul = J) => ({ name, rows: [judul, ...rows] })

async function personel(label, actor, v = {}) {
  const x = {
    nrp: N(label),
    nip: null,
    jenis: 'Polri',
    pangkat: 'BRIPKA',
    status: 'Aktif',
    bagian: `${BG}BAGIAN A`,
    jabatan: 'KADEN',
    nivelering: '',
    tanda: '',
    sp: '',
    jl: '',
    hapus: false,
    ...v,
  }
  return (
    await sql.query(
      `INSERT INTO sdl_sumda_personel(nrp,nip,nama,jenis,pangkat,status,tanggal_pensiun,unit_kerja,jabatan,nivelering,tanda,status_penugasan,jabatan_lama,
       deleted_at,created_by,updated_by)
     VALUES($1,$2,$3,$4,$5,$6,'2060-01-01',$7,$8,$9,$10,$11,$12,CASE WHEN $13 THEN now() END,$14,$14) RETURNING id::text, version`,
      [
        x.nrp,
        x.nip,
        x.nama ?? `Uji Absen ${label}`,
        x.jenis,
        x.pangkat,
        x.status,
        x.bagian,
        x.jabatan,
        x.nivelering,
        x.tanda,
        x.sp,
        x.jl,
        x.hapus,
        actor.id,
      ],
    )
  ).rows[0]
}
const master = async (id) =>
  (
    await sql.query(
      'SELECT unit_kerja, jabatan, nivelering, status_penugasan, jabatan_lama, version FROM sdl_sumda_personel WHERE id=$1::uuid',
      [id],
    )
  ).rows[0]

async function bersihkan() {
  const bids = (await sql.query(`SELECT id::text FROM sdl_sumda_absen_bagian WHERE nama LIKE '${BG}%'`)).rows.map(
    (r) => r.id,
  )
  const fids = (
    await sql.query('SELECT id::text FROM sdl_sumda_absen_formasi WHERE bagian_id = ANY($1::uuid[])', [bids])
  ).rows.map((r) => r.id)
  const pids = (await sql.query(`SELECT id::text FROM sdl_sumda_personel WHERE ${sqlNomorUji(NOMOR)}`)).rows.map(
    (r) => r.id,
  )
  await sql.query('DELETE FROM sdl_sumda_absen_formasi WHERE id = ANY($1::uuid[])', [fids])
  await sql.query('DELETE FROM sdl_sumda_absen_bagian WHERE id = ANY($1::uuid[])', [bids])
  await sql.query(
    `DELETE FROM sdl_audit_events WHERE (subject_type='subbagsumda.absen' AND subject_id = ANY($1::text[]))
    OR (subject_type='subbagsumda.personel' AND subject_id = ANY($2::text[]))`,
    [[...bids, ...fids], pids],
  )
  await sql.query('DELETE FROM sdl_sumda_pensiun_tinjau WHERE personel_id = ANY($1::uuid[])', [pids])
  // R5H55: impor kini menyimpan Sprin dari kolom NO SURAT (FK RESTRICT ke personel) → hapus dulu.
  await sql.query('DELETE FROM sdl_sumda_absen_sprin WHERE personel_id = ANY($1::uuid[])', [pids])
  await sql.query('DELETE FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [pids])
}

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const nama = ['op-subbagsumda', 'staf-subbagsumda', 'kasubbagsumda', 'kabagrenmin', 'op-subbagbinfung']
  const mcp = (
    await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])
  ).rows
  if (mcp.length) throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}`)
  const [op, staf, ka, kabag, binfung] = await Promise.all(nama.map(actorFor))
  const sa = await actorFor('superadmin')
  const mulai = (await sql.query('SELECT now() AS t')).rows[0].t
  await bersihkan()

  try {
    log('\nA. Hak dan bentuk')
    const cap = async (a) => (await call(a, 'GET', `${V}/capabilities`)).body
    for (const a of [op, staf, ka])
      check(
        `capabilities ${a.username} penuh`,
        JSON.stringify(await cap(a)) === '{"canRead":true,"canManage":true,"canImport":true}',
      )
    check(
      'capabilities kabag hanya baca',
      JSON.stringify(await cap(kabag)) === '{"canRead":true,"canManage":false,"canImport":false}',
    )
    check(
      'capabilities binfung semua false',
      JSON.stringify(await cap(binfung)) === '{"canRead":false,"canManage":false,"canImport":false}',
    )
    check(
      'superadmin → 403 (termasuk GET)',
      (await call(sa, 'GET', `${V}/capabilities`)).status === 403 && (await call(sa, 'GET', V)).status === 403,
    )
    check('binfung GET / → 403', (await call(binfung, 'GET', V)).status === 403)
    check(
      'kabag POST formasi → 403',
      (await call(kabag, 'POST', `${V}/formasi/bagian`, { nama: `${BG}X` })).status === 403,
    )
    for (const q of ['x=1', 'size=7', 'keadaan=hapus', 'status=x', 'bagian=abc', 'tanda=Polisi'])
      check(`GET /?${q} → 400`, (await call(op, 'GET', `${V}?${q}`)).status === 400)
    check(
      'GET /?bagian=<uuid tak ada> → 404',
      (await call(op, 'GET', `${V}?bagian=00000000-0000-4000-8000-000000000000`)).status === 404,
    )
    check(
      'POST bagian kunci asing → 400',
      (await call(op, 'POST', `${V}/formasi/bagian`, { nama: `${BG}X`, x: 1 })).status === 400,
    )

    log('\nB. Penempatan K1')
    const pos = async (p, b) => {
      const r = await call(op, 'POST', `${V}/formasi/${p}`, b)
      if (r.status !== 201) throw new Error(`${p}: ${short(r)}`)
      return r.body.item
    }
    const A = await pos('bagian', { nama: `${BG}BAGIAN A`, urutan: 9990 })
    const B = await pos('bagian', { nama: `  ${BG}bagian   B `, namaSingkat: 'UJIB52', urutan: 9991 })
    check(
      'nama bagian dirapatkan, huruf dipertahankan',
      B.nama === `${BG}bagian B` && B.namaSingkat === 'UJIB52',
      JSON.stringify(B),
    )
    const fKaden = await pos('jabatan', { bagianId: A.id, jabatan: 'KADEN', nivelering: 'III', dsp: 2 })
    const fBamin = await pos('jabatan', { bagianId: A.id, jabatan: 'BAMIN', dsp: 4 })
    await pos('jabatan', { bagianId: A.id, jabatan: 'NOL', dsp: 0 })
    await pos('jabatan', { bagianId: B.id, jabatan: 'KASUBBAG', dsp: 1 })
    check(
      'urutan jabatan otomatis 10/20/…',
      fKaden.urutan === 10 && fBamin.urutan === 20,
      `${fKaden.urutan} ${fBamin.urutan}`,
    )
    const P = {}
    P.z1 = await personel('Z1', op, { pangkat: 'KOMBES', bagian: `  uji-r5h52   bagian a `, sp: 'NKRI 7' })
    P.a = await personel('A', op, { pangkat: 'AKBP', jabatan: 'kaden', nama: 'Uji Absen A' })
    P.b = await personel('B', op, { pangkat: 'AKBP', bagian: `${BG}BAGIAN A`, nama: 'Uji Absen B' })
    P.c = await personel('C', op, { jenis: 'PNS', pangkat: 'III/a', jabatan: 'BAMIN', tanda: 'PNS Wanita' })
    P.d = await personel('D', op, { pangkat: 'BRIPDA', jabatan: 'BAMIN' })
    P.x = await personel('X', op, { pangkat: 'XYZ', jabatan: 'BAMIN' })
    P.nol = await personel('NOL', op, { pangkat: 'AKP', jabatan: 'NOL' })
    P.luar = await personel('LUAR', op, { jabatan: 'TIDAK ADA DI FORMASI' })
    P.tanpa = await personel('TANPA', op, { bagian: `${BG}TANPA FORMASI` })
    P.ta = await personel('TA', op, { status: 'Tidak aktif' })
    P.arsip = await personel('ARSIP', op, { hapus: true })
    P.rumus = await personel('RUMUS', op, { nama: '=1+1 Uji Absen', bagian: `${BG}BAGIAN B`, jabatan: 'kasubbag' })
    const rA = await call(op, 'GET', `${V}?bagian=${A.id}&size=100`)
    const ringkas = (x) => `${x.keadaan}:${x.slot ?? '-'}:${x.jabatan}:${x.personel?.nama ?? ''}`
    const harapA = [
      'terisi:1:KADEN:Uji Absen Z1',
      'terisi:2:KADEN:Uji Absen A',
      'lebih:3:KADEN:Uji Absen B',
      'terisi:1:BAMIN:Uji Absen D',
      'terisi:2:BAMIN:Uji Absen C',
      'terisi:3:BAMIN:Uji Absen X',
      'lowong:4:BAMIN:',
      'lebih:1:NOL:Uji Absen NOL',
      'luar:-:TIDAK ADA DI FORMASI:Uji Absen LUAR',
    ]
    check(
      'urutan dan keadaan bagian A (pangkat → Polri sebelum PNS → tak dikenal → nama; NBSP/spasi/huruf cocok)',
      rA.status === 200 && JSON.stringify(rA.body.items.map(ringkas)) === JSON.stringify(harapA),
      JSON.stringify(rA.body?.items?.map(ringkas)),
    )
    check(
      'Tidak aktif dan terarsip tidak tampil',
      !rA.body.items.some((x) => ['Uji Absen TA', 'Uji Absen ARSIP'].includes(x.personel?.nama)),
    )
    check(
      'bentuk item',
      rA.body.items[0].bagian.id === A.id &&
        rA.body.items[0].formasiId === fKaden.id &&
        rA.body.items[0].nivelering === 'III' &&
        rA.body.items[0].personel.statusPenugasan === 'NKRI 7' &&
        rA.body.items[0].personel.pangkatLabel === 'Kombes Pol' &&
        rA.body.items[3].personel.tanda === '',
      JSON.stringify(rA.body.items[0]),
    )
    const rT = await call(op, 'GET', `${V}?bagian=tanpa-formasi&q=${encodeURIComponent('Uji Absen TANPA')}`)
    check(
      'bagian Master tanpa formasi → kelompok tanpa-formasi',
      rT.body.total === 1 &&
        rT.body.items[0].bagian.id === null &&
        rT.body.items[0].bagian.nama === `${BG}TANPA FORMASI` &&
        rT.body.items[0].keadaan === 'luar',
      short(rT),
    )

    log('\nC. Ringkasan')
    const bg = await call(op, 'GET', `${V}/bagian`)
    const iA = bg.body.items.find((x) => x.id === A.id)
    check(
      '/bagian A = hitungan baris',
      iA && iA.dsp === 6 && iA.terisi === 5 && iA.lowong === 1 && iA.lebih === 2 && iA.diLuarFormasi === 1,
      JSON.stringify(iA),
    )
    check(
      'ringkasan GET /?bagian=A sama',
      JSON.stringify(rA.body.ringkasan) ===
        JSON.stringify({ dsp: 6, terisi: 5, lowong: 1, lebih: 2, diLuarFormasi: 1 }),
    )
    const jumlah = (k) => bg.body.items.reduce((n, x) => n + x[k], 0)
    check(
      'total = Σ bagian + tanpa formasi',
      bg.body.total.dsp === jumlah('dsp') &&
        bg.body.total.terisi === jumlah('terisi') &&
        bg.body.total.diLuarFormasi ===
          jumlah('diLuarFormasi') + bg.body.tanpaFormasi.reduce((n, x) => n + x.jumlah, 0),
      JSON.stringify(bg.body.total),
    )
    check(
      'tanpaFormasi memuat bagian uji',
      bg.body.tanpaFormasi.some((x) => x.nama === `${BG}TANPA FORMASI` && x.jumlah === 1),
    )
    const g = await call(op, 'GET', `${V}?size=5`)
    check(
      'ringkasan Gabungan = total /bagian',
      JSON.stringify(g.body.ringkasan) === JSON.stringify(bg.body.total),
      `${JSON.stringify(g.body.ringkasan)} ${JSON.stringify(bg.body.total)}`,
    )

    log('\nD. Saringan dan paginasi')
    const n = async (q) => (await call(op, 'GET', `${V}?bagian=${A.id}&${q}`)).body
    const lw = await n('keadaan=lowong')
    check('keadaan=lowong → 1, ringkasan tetap', lw.total === 1 && lw.ringkasan.dsp === 6)
    check('pangkat=AKBP → 2', (await n('pangkat=AKBP')).total === 2)
    check('pangkat=Kombes Pol (label) → 1', (await n(`pangkat=${encodeURIComponent('Kombes Pol')}`)).total === 1)
    check('tanda=PNS Wanita → 1', (await n(`tanda=${encodeURIComponent('PNS Wanita')}`)).total === 1)
    check(
      'status=ada → 1, status=kosong → 7',
      (await n('status=ada')).total === 1 && (await n('status=kosong')).total === 7,
    )
    check('q NRP → 1', (await n(`q=${N('D').slice(-6)}`)).total === 1)
    check('q jabatan → 4', (await n('q=BAMIN')).total === 4)
    check('q % di-escape → 0', (await n('q=%25')).total === 0)
    const h1 = await n('size=5&page=1')
    const h2 = await n('size=5&page=2')
    const semua = await n('size=10')
    check(
      'paginasi stabil',
      JSON.stringify([...h1.items, ...h2.items].map(ringkas)) === JSON.stringify(semua.items.map(ringkas)) &&
        h1.total === 9,
    )
    const gl = await call(op, 'GET', `${V}?q=${encodeURIComponent('Uji Absen')}&size=100`)
    const pos2 = (nm) => gl.body.items.findIndex((x) => x.personel?.nama === nm)
    check(
      'Gabungan: urutan bagian (A sebelum B sebelum tanpa formasi)',
      pos2('Uji Absen LUAR') < pos2('=1+1 Uji Absen') && pos2('=1+1 Uji Absen') < pos2('Uji Absen TANPA'),
    )

    log('\nE. Formasi')
    const dup = await call(op, 'POST', `${V}/formasi/bagian`, { nama: `${BG.toLowerCase()}  BAGIAN a` })
    check(
      'bagian ganda beda huruf/spasi → 409 bagian_ganda',
      dup.status === 409 && dup.body?.error === 'bagian_ganda',
      short(dup),
    )
    check(
      'nama singkat ganda → 409',
      (await call(op, 'POST', `${V}/formasi/bagian`, { nama: `${BG}C2`, namaSingkat: 'ujib52' })).body?.error ===
        'nama_singkat_ganda',
    )
    for (const s of ['A:B', "'X", 'Gabungan', 'x'.repeat(32)])
      check(
        `nama singkat ${s.slice(0, 8)} → 400`,
        (await call(op, 'POST', `${V}/formasi/bagian`, { nama: `${BG}C3`, namaSingkat: s })).status === 400,
      )
    check(
      'nama bagian U+202E → 400',
      (await call(op, 'POST', `${V}/formasi/bagian`, { nama: `${BG}‮C` })).status === 400,
    )
    check(
      'jabatan ganda → 409',
      (await call(op, 'POST', `${V}/formasi/jabatan`, { bagianId: A.id, jabatan: ' kaden ', dsp: 1 })).body?.error ===
        'jabatan_ganda',
    )
    for (const d of [-1, 1000, '5', 1.5])
      check(
        `dsp ${JSON.stringify(d)} → 400`,
        (await call(op, 'POST', `${V}/formasi/jabatan`, { bagianId: A.id, jabatan: 'Z', dsp: d })).status === 400,
      )
    check(
      'bagianId tak ada → 400',
      (
        await call(op, 'POST', `${V}/formasi/jabatan`, {
          bagianId: '00000000-0000-4000-8000-000000000000',
          jabatan: 'Z',
          dsp: 1,
        })
      ).status === 400,
    )
    const fz = await pos('jabatan', { bagianId: A.id, jabatan: 'SEMENTARA', dsp: 0 })
    const pz = await call(op, 'PATCH', `${V}/formasi/jabatan/${fz.id}`, {
      jabatan: 'SEMENTARA',
      nivelering: 'IV',
      dsp: 3,
      urutan: 40,
      version: 1,
    })
    check(
      'PATCH jabatan → 200, version+1',
      pz.status === 200 && pz.body.item.dsp === 3 && pz.body.item.version === 2,
      short(pz),
    )
    check(
      'PATCH jabatan versi basi → 409',
      (
        await call(op, 'PATCH', `${V}/formasi/jabatan/${fz.id}`, {
          jabatan: 'SEMENTARA',
          dsp: 2,
          urutan: 40,
          version: 1,
        })
      ).body?.error === 'version_conflict',
    )
    check(
      'PATCH jabatan bagianId → 400',
      (
        await call(op, 'PATCH', `${V}/formasi/jabatan/${fz.id}`, {
          bagianId: B.id,
          jabatan: 'S',
          dsp: 1,
          urutan: 1,
          version: 2,
        })
      ).status === 400,
    )
    const [s1, s2] = await Promise.all(
      [1, 2].map((i) =>
        call(op, 'PATCH', `${V}/formasi/jabatan/${fz.id}`, { jabatan: 'SEMENTARA', dsp: i, urutan: 40, version: 2 }),
      ),
    )
    check(
      'dua PATCH serentak versi sama → tepat satu 409',
      [s1.status, s2.status].sort().join() === '200,409',
      `${s1.status} ${s2.status}`,
    )
    const ff = (await call(op, 'GET', `${V}/formasi?bagian=${A.id}`)).body
    check(
      'GET /formasi?bagian → jabatan urut + saran',
      ff.jabatan.map((x) => x.jabatan).join() === 'KADEN,BAMIN,NOL,SEMENTARA' &&
        Array.isArray(ff.saran.jabatan) &&
        ff.bagian.find((x) => x.id === A.id)?.jumlahJabatan === 4,
      JSON.stringify(ff.jabatan.map((x) => x.jabatan)),
    )
    const ids = ff.jabatan.map((x) => x.id)
    check(
      'urutan tidak lengkap → 409',
      (await call(op, 'POST', `${V}/formasi/urutan`, { bagianId: A.id, ids: ids.slice(1) })).body?.error ===
        'urutan_tidak_lengkap',
    )
    check(
      'urutan dengan id bagian lain → 409',
      (await call(op, 'POST', `${V}/formasi/urutan`, { bagianId: B.id, ids })).body?.error === 'urutan_tidak_lengkap',
    )
    const uo = await call(op, 'POST', `${V}/formasi/urutan`, { bagianId: A.id, ids: [ids[3], ids[0], ids[1], ids[2]] })
    const ff2 = (await call(op, 'GET', `${V}/formasi?bagian=${A.id}`)).body
    check(
      'urutan lengkap → urutan baru',
      uo.status === 200 && ff2.jabatan.map((x) => x.jabatan).join() === 'SEMENTARA,KADEN,BAMIN,NOL',
      short(uo),
    )
    const sementara = ff2.jabatan[0]
    check(
      'hapus bagian berisi → 409 bagian_berisi',
      (await call(op, 'DELETE', `${V}/formasi/bagian/${A.id}?version=${A.version}`)).body?.error === 'bagian_berisi',
    )
    check(
      'hapus jabatan → 204',
      (await call(op, 'DELETE', `${V}/formasi/jabatan/${sementara.id}?version=${sementara.version}`)).status === 204,
    )
    await call(op, 'POST', `${V}/formasi/urutan`, { bagianId: A.id, ids: ids.slice(0, 3) })
    const kosongB = await pos('bagian', { nama: `${BG}KOSONG` })
    check(
      'hapus bagian kosong → 204',
      (await call(op, 'DELETE', `${V}/formasi/bagian/${kosongB.id}?version=1`)).status === 204,
    )
    const pb = await call(op, 'PATCH', `${V}/formasi/bagian/${B.id}`, {
      nama: B.nama,
      namaSingkat: 'UJIB52',
      urutan: 9991,
      version: B.version,
    })
    check('PATCH bagian tanpa perubahan → 200 version+1', pb.status === 200 && pb.body.item.version === B.version + 1)

    log('\nF. Unduh')
    const hd = await call(op, 'HEAD', `${V}/unduh`)
    check(
      'HEAD /unduh → 405 tanpa audit',
      hd.status === 405 &&
        !(
          await sql.query(
            "SELECT 1 FROM sdl_audit_events WHERE event_key='subbagsumda.absen.export' AND actor_id=$1 AND created_at >= $2",
            [op.id, mulai],
          )
        ).rowCount,
    )
    const uB = await call(kabag, 'GET', `${V}/unduh?bagian=${B.id}`)
    check(
      'unduh bagian B (kabag) → 200 xlsx nosniff no-store',
      uB.status === 200 &&
        uB.headers.get('x-content-type-options') === 'nosniff' &&
        uB.headers.get('cache-control') === 'no-store' &&
        /attachment/.test(uB.headers.get('content-disposition') ?? ''),
      short(uB),
    )
    const xb = bacaXlsxBanyak(uB.bytes)
    const isiB = xb.dibaca[0]?.rows
    const sel = (rows, r, c) => rows.get(r)?.get(c)?.v ?? ''
    check('satu sheet bernama nama singkat', xb.sheets.join() === 'UJIB52', xb.sheets.join())
    check(
      'judul 11 kolom Excel + KEADAAN',
      [...Array(12)].map((_, i) => sel(isiB, 1, i + 1)).join('|') === [...J, 'KEADAAN'].join('|'),
    )
    check(
      "sel =1+1 tersimpan apa adanya (tanpa awalan ', R2)",
      sel(isiB, 2, 1) === '=1+1 Uji Absen' && sel(isiB, 2, 12) === 'TERISI',
    )
    const xmlSheet = (() => {
      // Cari entri sheet1 di zip dan inflate (pembaca sudah menguji isi; di sini memastikan tidak ada elemen <f>).
      const buf = uB.bytes
      let p = 0
      const out = []
      while (p + 30 < buf.length && buf.readUInt32LE(p) === 0x04034b50) {
        const cs = buf.readUInt32LE(p + 18)
        const nl = buf.readUInt16LE(p + 26)
        const xl = buf.readUInt16LE(p + 28)
        const nm = buf.toString('utf8', p + 30, p + 30 + nl)
        const st = p + 30 + nl + xl
        if (nm.startsWith('xl/worksheets/')) out.push(inflateRawSync(buf.subarray(st, st + cs)).toString('utf8'))
        p = st + cs
      }
      return out.join('')
    })()
    check('sheet tanpa elemen <f>', xmlSheet.length > 0 && !/<f[ >]/.test(xmlSheet))
    const uA = await call(op, 'GET', `${V}/unduh?bagian=${A.id}`)
    const rowsA = bacaXlsxBanyak(uA.bytes).dibaca[0].rows
    check(
      'URUTAN PANGKAT KOMBES = 30, BRIPDA = 19, PNS kosong, lowong 0',
      sel(rowsA, 2, 9) === '30' && sel(rowsA, 5, 9) === '19' && sel(rowsA, 6, 9) === '' && sel(rowsA, 8, 9) === '0',
      [2, 5, 6, 8].map((r) => sel(rowsA, r, 9)).join(),
    )
    check(
      'URUTAN BAGIAN = 9990, NRP = nrp, TANDA PNS WANITA',
      sel(rowsA, 2, 10) === '9990' && sel(rowsA, 2, 3) === N('Z1') && sel(rowsA, 6, 7) === 'PNS WANITA',
    )
    check('KEADAAN baris lebih/luar', sel(rowsA, 4, 12) === 'LEBIH' && sel(rowsA, 10, 12) === 'DI LUAR FORMASI')
    const auE = (
      await sql.query(
        "SELECT metadata FROM sdl_audit_events WHERE event_key='subbagsumda.absen.export' AND subject_id=$1 ORDER BY created_at DESC LIMIT 1",
        [A.id],
      )
    ).rows[0]
    check(
      'audit export {jumlah, semua}',
      auE &&
        auE.metadata.jumlah === 9 &&
        auE.metadata.semua === false &&
        Object.keys(auE.metadata).sort().join() === 'jumlah,semua',
      JSON.stringify(auE),
    )
    const p1 = await pos('bagian', { nama: `${BG}NAMA PANJANG SEKALI UNTUK SHEET 1` })
    const p2 = await pos('bagian', { nama: `${BG}NAMA PANJANG SEKALI UNTUK SHEET 2` })
    const uAll = await call(op, 'GET', `${V}/unduh`)
    const sh = bacaXlsxBanyak(uAll.bytes, { pilih: () => false }).sheets
    check(
      'unduh semua: Gabungan dulu, nama sheet unik ≤ 31, akhiran (2)',
      sh[0] === 'Gabungan' &&
        new Set(sh.map((s) => s.toLowerCase())).size === sh.length &&
        sh.every((s) => [...s].length <= 31) &&
        sh.some((s) => s.endsWith(' (2)')) &&
        sh.includes('Tanpa formasi'),
      sh.filter((s) => s.startsWith('UJI')).join(' | '),
    )
    for (const x of [p1, p2]) await call(op, 'DELETE', `${V}/formasi/bagian/${x.id}?version=1`)

    log('\nG. Impor')
    P.g20 = await personel('G20', op, { bagian: `${BG}BAGIAN C`, jabatan: 'BEDA', nivelering: 'II' })
    P.g21 = await personel('G21', op, { bagian: `${BG}BAGIAN C`, jabatan: 'BAMIN' })
    P.g22 = await personel('G22', op, { bagian: `${BG}BAGIAN C`, jabatan: 'BAMIN', sp: 'NKRI 1' })
    P.g23 = await personel('G23', op, { bagian: `${BG}BAGIAN D`, jabatan: 'J D1', sp: 'NKRI 3' })
    const v0 = await master(P.g20.id)
    const C = `${BG}BAGIAN C`
    const D = `${BG}BAGIAN D`
    const baris = (nm, nrp, jab, bag, ub, st = '', jl = '', niv = '') => [
      nm,
      nm ? 'BRIPKA' : '',
      nrp,
      jab,
      niv,
      bag,
      '',
      st,
      nm ? 22 : 0,
      ub,
      jl,
    ]
    const berkasG = () =>
      buildXlsx([
        lembar('UJIC', [
          baris('G20', N('G20'), 'KADEN', C, 9995, 'NKRI 9', 'LAMA C', 'III'),
          baris('G21', N('G21'), 'BAMIN', C, 9995, 'NKRI 5'),
          baris('G21', N('G21'), 'BAMIN', C, 9995, 'NKRI 5'),
          baris('G22', N('G22'), 'BAMIN', '', 9995, 'NKRI 2'),
          baris('G22', N('G22'), 'BAMIN', C, 9995, 'NKRI 4'),
          baris('', '', 'BAMIN', C, 9995),
          baris('TAK', '992752000000001', 'BAMIN', C, 9995),
          baris('TA', N('TA'), 'BAMIN', C, 9995, 'NKRI 8'),
        ]),
        lembar(
          'LUAR UJI',
          [['G23', 'BRIPKA', N('G23'), 'J D1', '', D, '', '', 22, '', 'JL D', 'X']],
          [...J, 'NO SURAT 2024'],
        ),
        lembar(`${BG}BAGIAN A`, [
          baris('Z1', N('Z1'), 'KADEN', `${BG}BAGIAN A`, 9990),
          baris('A', N('A'), 'KADEN', `${BG}BAGIAN A`, 9990),
          baris('', '', 'KADEN', `${BG}BAGIAN A`, 9990),
          baris('', '', 'BARU', `${BG}BAGIAN A`, 9990),
        ]),
        {
          name: 'REKAP PERBAGIAN',
          rows: [
            ['BAGIAN', 'JUMLAH'],
            [C, 3],
          ],
        },
        lembar('KELUAR-MASUK', [baris('Q', '1', 'X', 'Y', 1)]),
      ])
    const buf = berkasG()
    const jumlahTabel = async () =>
      (
        await sql.query(
          `SELECT (SELECT count(*) FROM sdl_sumda_absen_bagian)::int + (SELECT count(*) FROM sdl_sumda_absen_formasi)::int AS n,
      (SELECT count(*) FROM sdl_audit_events WHERE created_at >= $1)::int AS a`,
          [mulai],
        )
      ).rows[0]
    const sebelum = await jumlahTabel()
    const pr = await kirim(op, 'mode=pratinjau', buf)
    const r = pr.body?.ringkasan ?? {}
    const sesudah = await jumlahTabel()
    check(
      'pratinjau → 200 dan tidak menulis DB',
      pr.status === 200 && sebelum.n === sesudah.n && sebelum.a === sesudah.a,
      short(pr),
    )
    // R5H55: kolom NO SURAT … kini dikenali sebagai kolom Sprin (tidak lagi diabaikan); sheet KELUAR-MASUK tetap bukan nominatif.
    check(
      'sheet REKAP/KELUAR-MASUK diabaikan, kolom Sprin dikenali',
      pr.body.sheets.diabaikan.includes('REKAP PERBAGIAN') &&
        pr.body.sheets.diabaikan.includes('KELUAR-MASUK') &&
        pr.body.kolom.dikenali.includes('NO SURAT 2024') &&
        !pr.body.kolom.diabaikan.includes('NO SURAT 2024'),
      JSON.stringify(pr.body.sheets),
    )
    check(
      'ringkasan formasi: bagian baru 2, formasi baru 4, berubah 1 (DSP KADEN 2→3)',
      r.bagianBaru === 2 && r.bagianBerubah === 0 && r.formasiBaru === 4 && r.formasiBerubah === 1,
      JSON.stringify(r),
    )
    check(
      'formasi A yang tidak ada di berkas dilaporkan (BAMIN, NOL)',
      pr.body.formasiTidakAdaDiBerkas
        .filter((x) => x.bagian === `${BG}BAGIAN A`)
        .map((x) => x.jabatan)
        .sort()
        .join() === 'BAMIN,NOL',
    )
    check('bagian B dilaporkan tidak ada di berkas', pr.body.bagianTidakAdaDiBerkas.includes(B.nama))
    const kd = (k) => pr.body.peringatan.filter((x) => x.kode === k)
    // Review D2: personel Tidak aktif dijawab sama dengan nomor tak dikenal (2 = tak dikenal + TA), tanpa selisih Master.
    check(
      'peringatan: bagian_diisi, nomor_tidak_dikenal ×2 (termasuk Tidak aktif), nomor_ganda_beda_isi',
      kd('bagian_diisi').length === 1 &&
        kd('nomor_tidak_dikenal').length === 2 &&
        kd('personel_tidak_aktif').length === 0 &&
        kd('nomor_ganda_beda_isi').length === 1 &&
        kd('nomor_ganda_beda_isi')[0].nomor === N('G22'),
      JSON.stringify(pr.body.peringatan.map((x) => x.kode)),
    )
    check(
      'D2: personel Tidak aktif tanpa selisih kolom Master',
      !pr.body.selisih.some((x) => x.nomor === N('TA')),
      JSON.stringify(pr.body.selisih.filter((x) => x.nomor === N('TA'))),
    )
    check(
      'selisih JABATAN/NIVELERING G20 dilaporkan',
      pr.body.selisih.some(
        (x) => x.nomor === N('G20') && x.kolom === 'JABATAN' && x.berkas === 'KADEN' && x.master === 'BEDA',
      ) && pr.body.selisih.some((x) => x.nomor === N('G20') && x.kolom === 'NIVELERING'),
    )
    check(
      'bagian C: nama singkat UJIC, urutan 9995, cocokMaster',
      pr.body.bagian.some(
        (b) => b.nama === C && b.namaSingkat === 'UJIC' && b.urutan === 9995 && b.dsp === 8 && b.cocokMaster === 3,
      ),
      JSON.stringify(pr.body.bagian.find((b) => b.nama === C)),
    )
    check('slot/terisi/lowong', r.slot === 13 && r.terisi === 10 && r.lowong === 3, JSON.stringify(r))
    check(
      'personelBerubah 3 (G20, G21, G23), personelSama 2 (Z1, A: isian kosong)',
      r.personelBerubah === 3 && r.personelSama === 2,
      JSON.stringify(r),
    )
    const bs = await kirim(op, 'mode=simpan&sidik=' + 'f'.repeat(64) + `&harap=${pr.body.harap}`, buf)
    check('simpan sidik beda → 409 berkas_berubah', bs.body?.error === 'berkas_berubah')
    const basi = pr.body.harap
      .split('.')
      .map((x, i) => (i === 0 ? String(Number(x) + 1) : x))
      .join('.')
    check(
      'simpan harap basi → 409 pratinjau_kedaluwarsa',
      (await kirim(op, `mode=simpan&sidik=${pr.body.sidik}&harap=${basi}`, buf)).body?.error ===
        'pratinjau_kedaluwarsa',
    )
    const sm = await kirim(op, `mode=simpan&sidik=${pr.body.sidik}&harap=${pr.body.harap}`, buf)
    check('simpan → 200', sm.status === 200 && sm.body.ringkasan.formasiBaru === 4, short(sm))
    const m20 = await master(P.g20.id)
    check(
      'Master G20: status & jabatan lama diisi, unit/jabatan/nivelering TIDAK berubah (K2)',
      m20.status_penugasan === 'NKRI 9' &&
        m20.jabatan_lama === 'LAMA C' &&
        m20.jabatan === 'BEDA' &&
        m20.nivelering === 'II' &&
        m20.unit_kerja === v0.unit_kerja &&
        m20.version === v0.version + 1,
      JSON.stringify(m20),
    )
    const m21 = await master(P.g21.id)
    const m22 = await master(P.g22.id)
    const m23 = await master(P.g23.id)
    const mta = await master(P.ta.id)
    check('NRP ganda isi sama → diterapkan sekali', m21.status_penugasan === 'NKRI 5' && m21.version === 2)
    check('NRP ganda isi beda → tidak diterapkan', m22.status_penugasan === 'NKRI 1' && m22.version === 1)
    check('sel STATUS kosong tidak menghapus (R7)', m23.status_penugasan === 'NKRI 3' && m23.jabatan_lama === 'JL D')
    check('personel Tidak aktif tidak diubah', mta.status_penugasan === '' && mta.version === 1)
    const bc = (await sql.query('SELECT id::text, nama_singkat, urutan FROM sdl_sumda_absen_bagian WHERE nama=$1', [C]))
      .rows[0]
    const fa = (
      await sql.query(
        'SELECT jabatan, dsp, urutan FROM sdl_sumda_absen_formasi WHERE bagian_id=$1::uuid ORDER BY urutan',
        [A.id],
      )
    ).rows
    check(
      'DB: bagian C + formasi A (KADEN 3, BARU sesudah jabatan lama, BAMIN/NOL tetap)',
      bc?.nama_singkat === 'UJIC' &&
        bc.urutan === 9995 &&
        fa.map((x) => `${x.jabatan}:${x.dsp}`).join() === 'KADEN:3,BAMIN:4,NOL:0,BARU:1',
      JSON.stringify(fa),
    )
    const auP = (
      await sql.query(
        "SELECT metadata FROM sdl_audit_events WHERE event_key='subbagsumda.personel.absen_impor' AND subject_id=$1",
        [P.g20.id],
      )
    ).rows
    check(
      'audit per personel {fields, version}',
      auP.length === 1 &&
        JSON.stringify(auP[0].metadata) === JSON.stringify({ fields: ['statusPenugasan', 'jabatanLama'], version: 2 }),
      JSON.stringify(auP),
    )
    const auI = (
      await sql.query(
        "SELECT metadata FROM sdl_audit_events WHERE event_key='subbagsumda.absen.impor' AND subject_id=$1",
        [pr.body.sidik],
      )
    ).rows[0]
    check(
      'audit impor hanya angka',
      auI && Object.values(auI.metadata).every((x) => Number.isInteger(x)),
      JSON.stringify(auI),
    )
    const ul = await kirim(op, `mode=simpan&sidik=${pr.body.sidik}&harap=${pr.body.harap}`, buf)
    check('simpan ulang berkas sama → 409 pratinjau_kedaluwarsa', ul.body?.error === 'pratinjau_kedaluwarsa')
    // R6: berkas bergalat tidak bisa disimpan.
    const galatBuf = buildXlsx([lembar('X', [baris('G20', N('G20'), '', C, 1, 'NKRI 0')])])
    const pg1 = await kirim(op, 'mode=pratinjau', galatBuf)
    check(
      'pratinjau bergalat → 200 dengan galat jabatan_kosong',
      pg1.status === 200 && pg1.body.galat[0]?.kode === 'jabatan_kosong',
    )
    check(
      'simpan bergalat → 409 impor_bergalat',
      (await kirim(op, `mode=simpan&sidik=${pg1.body.sidik}&harap=${pg1.body.harap}`, galatBuf)).body?.error ===
        'impor_bergalat',
    )
    // R5: tanpa personel.update (kabag tidak punya absen.manage → 403 juga). Matriks lengkap di x31.
    check('kabag impor → 403', (await kirim(kabag, 'mode=pratinjau', buf)).status === 403)
    // R11: Gabungan + sheet lain.
    const gb = buildXlsx([
      lembar('Gabungan', [baris('', '', 'KADEN', C, 9995)]),
      lembar('UJIC', [baris('', '', 'KADEN', C, 9995)]),
    ])
    const pgb = await kirim(op, 'mode=pratinjau', gb)
    check(
      'Gabungan + sheet lain → Gabungan diabaikan',
      pgb.body?.sheets.dibaca.join() === 'UJIC' && pgb.body.peringatan.some((x) => x.kode === 'gabungan_diabaikan'),
    )
    const pgs = await kirim(op, 'mode=pratinjau&sheet=Gabungan', gb)
    check('sheet=Gabungan memaksa', pgs.body?.sheets.dibaca.join() === 'Gabungan')
    check(
      'sheet tak ada → 400 sheet_tidak_ditemukan',
      (await kirim(op, 'mode=pratinjau&sheet=TIDAK', gb)).body?.error === 'sheet_tidak_ditemukan',
    )
    // Round-trip: unduhan diimpor ulang tanpa perubahan.
    for (const [label, path] of [
      ['bagian C', `?bagian=${bc.id}`],
      ['bagian A', `?bagian=${A.id}`],
      ['semua', ''],
    ]) {
      const u = await call(op, 'GET', `${V}/unduh${path}`)
      const p = await kirim(op, 'mode=pratinjau', u.bytes)
      const x = p.body?.ringkasan ?? {}
      check(
        `round-trip ${label}: tanpa perubahan formasi/Master`,
        p.status === 200 &&
          x.bagianBaru === 0 &&
          x.bagianBerubah === 0 &&
          x.formasiBaru === 0 &&
          x.formasiBerubah === 0 &&
          x.personelBerubah === 0 &&
          x.galat === 0,
        `${short(p).slice(0, 80)} ${JSON.stringify(x)}`,
      )
      if (label === 'bagian C') {
        const s = await kirim(op, `mode=simpan&sidik=${p.body.sidik}&harap=${p.body.harap}`, u.bytes)
        check(
          'round-trip bagian C disimpan → tidak ada versi naik',
          s.status === 200 && (await master(P.g20.id)).version === 2,
          short(s),
        )
      }
    }

    for (const [env, label] of [
      ['SDL_R5H52_XLSX', 'DESEMBER'],
      ['SDL_R5H52_GABUNGAN', 'Gabungan'],
    ]) {
      if (!process.env[env]) continue
      log(`\nH. (opsional) Berkas ${label} asli — pratinjau saja`)
      const p = await kirim(op, 'mode=pratinjau', await readFile(process.env[env]), `${label}.xlsx`)
      check(`pratinjau ${label} → 200`, p.status === 200, short(p))
      if (p.status === 200) log(`        ringkasan ${JSON.stringify(p.body.ringkasan)}`)
      if (label === 'DESEMBER')
        check(
          '4.394 slot / 2.973 terisi / 1.421 lowong',
          p.body?.ringkasan.slot === 4394 && p.body.ringkasan.terisi === 2973 && p.body.ringkasan.lowong === 1421,
        )
    }

    log('\nM. Master Personel (K3)')
    const dasar = {
      nrp: N('FORM'),
      nama: 'Uji Absen FORM',
      jenis: 'Polri',
      pangkat: 'BRIPTU',
      status: 'Aktif',
      tanggalPensiun: '2060-01-01',
    }
    const c1 = await call(op, 'POST', PER, { ...dasar, statusPenugasan: '  NKRI   12 ', jabatanLama: 'Jabatan  Lama' })
    check(
      'POST dua kolom → 201, dirapatkan',
      c1.status === 201 && c1.body.item.statusPenugasan === 'NKRI 12' && c1.body.item.jabatanLama === 'Jabatan Lama',
      short(c1),
    )
    const id = c1.body.item.id
    for (const [lbl, x] of [
      ['status 31', { statusPenugasan: 'x'.repeat(31) }],
      ['jabatan lama 201', { jabatanLama: 'x'.repeat(201) }],
      ['status U+202E', { statusPenugasan: 'NK‮RI' }],
      ['status NUL', { statusPenugasan: 'A\u0000' }],
      ['status zero-width', { statusPenugasan: 'A​B' }],
    ]) {
      check(
        `POST ${lbl} → 400`,
        (await call(op, 'POST', PER, { ...dasar, nrp: N(`TOLAK ${lbl}`), ...x })).status === 400,
      )
    }
    const pa = await call(op, 'PATCH', `${PER}/${id}`, { ...dasar, version: 1 })
    const ma = await master(id)
    check(
      'PATCH tanpa kunci → nilai lama tetap (R12)',
      pa.status === 200 && ma.status_penugasan === 'NKRI 12' && ma.jabatan_lama === 'Jabatan Lama',
    )
    const pb2 = await call(op, 'PATCH', `${PER}/${id}`, { ...dasar, statusPenugasan: '', version: ma.version })
    check('PATCH mengosongkan status', pb2.status === 200 && (await master(id)).status_penugasan === '')
    const au = (
      await sql.query(
        `SELECT metadata FROM sdl_audit_events WHERE subject_id=$1 AND event_key='subbagsumda.personel.update' ORDER BY created_at DESC, id DESC LIMIT 1`,
        [id],
      )
    ).rows[0]
    check(
      'audit PATCH = nama field tanpa nilai',
      JSON.stringify(au?.metadata.fields) === '["statusPenugasan"]' && !JSON.stringify(au).includes('NKRI'),
      JSON.stringify(au),
    )
    const daftar = await call(op, 'GET', `${PER}?q=${encodeURIComponent('Uji Absen FORM')}`)
    check(
      'GET /personel dan /:id memuat dua kunci',
      Object.hasOwn(daftar.body.items[0] ?? {}, 'statusPenugasan') &&
        Object.hasOwn(daftar.body.items[0], 'jabatanLama') &&
        Object.hasOwn((await call(op, 'GET', `${PER}/${id}`)).body.item, 'jabatanLama'),
    )
    const alert = await call(ka, 'GET', '/api/v1/subbagsumda/pensiun/alert')
    const dash = await call(ka, 'GET', '/api/v1/subbagsumda/dashboard')
    const objPersonel = (v, out = []) => {
      if (Array.isArray(v)) v.forEach((x) => objPersonel(x, out))
      else if (v && typeof v === 'object') {
        if (Object.hasOwn(v, 'pangkatLabel')) out.push(v)
        Object.values(v).forEach((x) => objPersonel(x, out))
      }
      return out
    }
    const op2 = [...objPersonel(alert.body), ...objPersonel(dash.body)]
    check(
      '/pensiun/alert dan /dashboard: objek personel TIDAK memuat dua kunci (T17)',
      alert.status === 200 &&
        dash.status === 200 &&
        op2.every((x) => !Object.hasOwn(x, 'statusPenugasan') && !Object.hasOwn(x, 'jabatanLama')),
      `${alert.status} ${dash.status} objek ${op2.length}`,
    )

    log('\nK. Audit tanpa data pribadi (K12)')
    const meta = (
      await sql.query(
        `SELECT metadata::text AS m FROM sdl_audit_events WHERE created_at >= $1
      AND subject_type IN ('subbagsumda.absen','subbagsumda.personel')`,
        [mulai],
      )
    ).rows
      .map((x) => x.m)
      .join('\n')
    const terlarang = ['Uji Absen', NOMOR, 'NKRI', 'LAMA C', 'KADEN', 'BAMIN', BG.trim(), 'Jabatan Lama']
    check(
      'metadata audit tanpa nama/NRP/status/jabatan/bagian',
      terlarang.every((t) => !meta.includes(t)),
      terlarang.filter((t) => meta.includes(t)).join(),
    )
  } finally {
    await bersihkan()
    await sql.query(
      `DELETE FROM sdl_audit_events WHERE subject_type='subbagsumda.absen' AND created_at >= $1 AND actor_id = ANY($2::uuid[])`,
      [mulai, [op.id, staf.id, ka.id, kabag.id]],
    )
  }

  log(`\n${fail ? `GAGAL: ${fail} pemeriksaan` : 'LULUS: semua pemeriksaan'}\n`)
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
