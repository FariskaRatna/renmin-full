import { isDeepStrictEqual } from 'node:util'
import { inflateRawSync } from 'node:zlib'

import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { bacaXlsxBanyak } from '../src/http/xlsx-baca.js'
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
const BG = 'UJI-R5H53 '
const SG = `SATGASWIL ${BG}A`
const NOMOR = awalanUji('53')
const N = (label) => nrpUji(NOMOR, label)
const ALASAN = 'Koreksi uji R5H53 PENANDA-ALASAN-7f3a'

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
const kirim = (a, kueri, bytes) =>
  call(a, 'POST', `${V}/impor?${kueri}`, undefined, {
    multipart: [
      {
        name: 'file',
        filename: 'absen.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        bytes,
      },
    ],
  })

async function personel(label, actor, v = {}) {
  const x = { jenis: 'Polri', pangkat: 'BRIPKA', bagian: `${BG}BAGIAN A`, jabatan: 'KADEN', tanda: '', sp: '', ...v }
  return (
    await sql.query(
      `INSERT INTO sdl_sumda_personel(nrp,nama,jenis,pangkat,status,tanggal_pensiun,unit_kerja,jabatan,nivelering,tanda,status_penugasan,jabatan_lama,created_by,updated_by)
     VALUES($1,$2,$3,$4,'Aktif','2060-01-01',$5,$6,'',$7,$8,'',$9,$9) RETURNING id::text`,
      [N(label), `Uji Rekap ${label}`, x.jenis, x.pangkat, x.bagian, x.jabatan, x.tanda, x.sp, actor.id],
    )
  ).rows[0].id
}

function sheetMentah(bytes) {
  const out = []
  let i = 0
  while ((i = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), i)) !== -1) {
    const cs = bytes.readUInt32LE(i + 18)
    const nl = bytes.readUInt16LE(i + 26)
    const el = bytes.readUInt16LE(i + 28)
    const nm = bytes.subarray(i + 30, i + 30 + nl).toString('utf8')
    const st = i + 30 + nl + el
    if (nm.startsWith('xl/worksheets/')) out.push(inflateRawSync(bytes.subarray(st, st + cs)).toString('utf8'))
    i = st + cs
  }
  return out
}

async function hapusArsipRun(mulai, ids) {
  const a = (
    await sql.query(
      'SELECT id::text FROM sdl_sumda_absen_arsip WHERE ditutup_at >= $1 AND ditutup_by = ANY($2::uuid[])',
      [mulai, ids],
    )
  ).rows.map((r) => r.id)
  await sql.query('DELETE FROM sdl_sumda_absen_arsip_baris WHERE arsip_id = ANY($1::uuid[])', [a])
  // R5H55: tutup buku ikut membekukan kejadian Keluar-Masuk (FK RESTRICT ke arsip).
  await sql.query('DELETE FROM sdl_sumda_absen_arsip_mutasi WHERE arsip_id = ANY($1::uuid[])', [a])
  await sql.query('DELETE FROM sdl_sumda_absen_arsip WHERE id = ANY($1::uuid[])', [a])
  return a.length
}
async function bersihkan() {
  const bids = (await sql.query(`SELECT id::text FROM sdl_sumda_absen_bagian WHERE nama LIKE '%${BG}%'`)).rows.map(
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
  await sql.query('DELETE FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [pids])
}

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const nama = ['op-subbagsumda', 'staf-subbagsumda', 'kabagrenmin', 'op-subbagbinfung']
  const mcp = (
    await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])
  ).rows
  if (mcp.length) throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}`)
  const [op, staf, kabag, binfung] = await Promise.all(nama.map(actorFor))
  const sa = await actorFor('superadmin')
  const aktor = [op.id, staf.id, kabag.id]
  const mulai = (await sql.query('SELECT now() AS t')).rows[0].t
  const dspAwal = (await sql.query('SELECT golongan, dsp FROM sdl_sumda_absen_dsp_golongan')).rows
  await bersihkan()
  const arsipAsli = (await sql.query('SELECT count(*)::int AS n FROM sdl_sumda_absen_arsip')).rows[0].n

  try {
    log('\nA. Hak dan bentuk')
    const GET_RUTE = [`${V}/rekap?jenis=perbagian`, `${V}/dsp-golongan`, `${V}/tutup-buku`]
    for (const p of GET_RUTE) {
      check(`kabag GET ${p} → 200`, (await call(kabag, 'GET', p)).status === 200)
      check(`binfung GET ${p} → 403`, (await call(binfung, 'GET', p)).status === 403)
      check(`superadmin GET ${p} → 403`, (await call(sa, 'GET', p)).status === 403)
    }
    check('kabag PUT dsp-golongan → 403', (await call(kabag, 'PUT', `${V}/dsp-golongan`, { items: [] })).status === 403)
    check(
      'kabag POST tutup-buku → 403',
      (await call(kabag, 'POST', `${V}/tutup-buku`, { periode: '2026-12', versi: 0 })).status === 403,
    )
    for (const q of [
      '',
      'jenis=x',
      'jenis=perbagian&x=1',
      'jenis=perbagian&versi=1',
      'jenis=perbagian&periode=2026-13',
      'jenis=perbagian&periode=2026-1',
      'jenis=perbagian&jenis=detail',
    ])
      check(`GET /rekap?${q} → 400`, (await call(op, 'GET', `${V}/rekap?${q}`)).status === 400)
    check(
      'GET /rekap?periode=2020-01 (tidak ada) → 404 arsip_tidak_ada',
      (await call(op, 'GET', `${V}/rekap?jenis=detail&periode=2020-01`)).body?.error === 'arsip_tidak_ada',
    )
    check('GET /tutup-buku/2026-13 → 404', (await call(op, 'GET', `${V}/tutup-buku/2026-13`)).status === 404)
    check('GET /tutup-buku?x=1 → 400', (await call(op, 'GET', `${V}/tutup-buku?x=1`)).status === 400)
    check('GET /dsp-golongan?x=1 → 400', (await call(op, 'GET', `${V}/dsp-golongan?x=1`)).status === 400)
    for (const p of ['/tutup-buku', '/tutup-buku/2026-11']) {
      for (const m of ['PATCH', 'DELETE', 'PUT'])
        check(`${m} ${p} → 404`, (await call(op, m, `${V}${p}`, {})).status === 404)
    }

    // Garis dasar sebelum data uji (selisih per pangkat).
    const rk = async (jenis, a = op) => {
      const r = await call(a, 'GET', `${V}/rekap?jenis=${jenis}`)
      if (r.status !== 200) throw new Error(short(r))
      return r.body
    }
    const pp0 = (await rk('perpangkat')).data
    const pw0 = (await rk('polwan')).data

    log('\nB. Isian bagian')
    const pos = async (p, b) => {
      const r = await call(op, 'POST', `${V}/formasi/${p}`, b)
      if (r.status !== 201) throw new Error(`${p}: ${short(r)}`)
      return r.body.item
    }
    const A = await pos('bagian', {
      nama: `${BG}BAGIAN A`,
      namaSingkat: 'UJIA53',
      urutan: 9990,
      dspResmi: 5,
      alias: ['spri uji53'],
    })
    const S = await pos('bagian', { nama: SG, urutan: 9991 })
    const SB = await pos('bagian', { nama: `${SG} BARAT`, urutan: 9992, dspResmi: 3 })
    // "LUAR STRUKTUR" otomatis hanya untuk nama persis (diuji di unit test); di DB bersama nama uji wajib berpenanda, jadi kelompok diisi manual.
    const L = await pos('bagian', { nama: `${BG}LUAR STRUKTUR`, urutan: 9993, dspResmi: 9, kelompok: 'Luar Struktur' })
    check(
      'POST bagian: dspResmi/alias tersimpan, kelompok otomatis Bag/Dit',
      A.dspResmi === 5 &&
        JSON.stringify(A.alias) === '["spri uji53"]' &&
        A.kelompok === 'Bag/Dit' &&
        A.kelompokOtomatis === true,
      JSON.stringify(A),
    )
    check(
      'kelompok otomatis: SATGASWIL … → Satgaswil; kelompok manual Luar Struktur',
      S.kelompok === 'Satgaswil' &&
        SB.kelompok === 'Satgaswil' &&
        S.kelompokOtomatis &&
        L.kelompok === 'Luar Struktur' &&
        L.kelompokOtomatis === false &&
        S.dspResmi === null &&
        JSON.stringify(S.alias) === '[]',
      JSON.stringify([S, L]),
    )
    const patch = (b, x) =>
      call(op, 'PATCH', `${V}/formasi/bagian/${b.id}`, {
        nama: b.nama,
        namaSingkat: b.namaSingkat,
        urutan: b.urutan,
        version: b.version,
        ...x,
      })
    let r = await patch(S, { kelompok: 'Bag/Dit' })
    check(
      'PATCH kelompok manual',
      r.status === 200 && r.body.item.kelompok === 'Bag/Dit' && r.body.item.kelompokOtomatis === false,
      short(r),
    )
    r = await patch(r.body.item, { kelompok: null })
    check(
      'PATCH kelompok null → otomatis lagi',
      r.status === 200 && r.body.item.kelompok === 'Satgaswil' && r.body.item.kelompokOtomatis === true,
    )
    Object.assign(S, r.body.item)
    r = await patch(A, {})
    check(
      'PATCH tanpa kunci baru → isian lama tetap',
      r.status === 200 && r.body.item.dspResmi === 5 && r.body.item.alias[0] === 'spri uji53',
      short(r),
    )
    Object.assign(A, r.body.item)
    for (const [lbl, x] of [
      ['dspResmi -1', { dspResmi: -1 }],
      ['dspResmi 100000', { dspResmi: 100000 }],
      ['dspResmi "5"', { dspResmi: '5' }],
      ['kelompok asing', { kelompok: 'Polda' }],
      ['alias 6 butir', { alias: ['aa', 'bb', 'cc', 'dd', 'ee', 'ff'] }],
      ['alias 61 karakter', { alias: ['x'.repeat(61)] }],
      ['alias bidi', { alias: ['ab‮cd'] }],
      ['alias zero-width', { alias: ['ab​cd'] }],
      ['alias bukan larik', { alias: 'x' }],
      ['alias ganda dalam bagian', { alias: ['Satu', 'satu'] }],
    ]) {
      check(`PATCH ${lbl} → 400`, (await patch(A, x)).status === 400)
    }
    r = await patch(A, { alias: [SG.toLowerCase()] })
    check('alias = nama bagian lain → 409 alias_ganda', r.status === 409 && r.body?.error === 'alias_ganda', short(r))
    r = await call(op, 'POST', `${V}/formasi/bagian`, { nama: `${BG}X`, alias: ['SPRI UJI53'] })
    check(
      'alias = alias bagian lain (beda huruf) → 409 alias_ganda',
      r.status === 409 && r.body?.error === 'alias_ganda',
      short(r),
    )
    r = await call(op, 'POST', `${V}/formasi/bagian`, { nama: 'Spri Uji53' })
    check(
      'nama bagian baru = alias bagian lain → 409 alias_ganda',
      r.status === 409 && r.body?.error === 'alias_ganda',
      short(r),
    )

    log('\nC. Lima rekap (hitungan tangan)')
    const jab = (b, jabatan, nivelering, dsp) => pos('jabatan', { bagianId: b.id, jabatan, nivelering, dsp })
    await jab(A, 'KASUBBAG', 'III A 1', 1)
    await jab(A, 'BANUM (PENUGASAN PD SPRI UJI53)', 'IVB', 1)
    await jab(A, `BAMIN (PENUGASAN PD ${SG} BARAT)`, 'IVB', 2)
    await jab(A, 'PAUR (PENUGASANX PD X)', '', 1)
    await jab(S, `PAMIN (PENUGASAN PADA ${SG.toLowerCase()} barat)`, 'IIIA1', 1)
    await jab(S, 'BA (penugasan pd BNPT UJI53)', 'zz', 1)
    await jab(SB, 'KANIT', 'III.A-1', 1)
    await jab(L, 'PATI', '', 1)
    const P = {}
    P.a1 = await personel('a1', op, { pangkat: 'KOMBES', jabatan: 'KASUBBAG' })
    P.a2 = await personel('a2', op, { pangkat: 'BRIPTU', jabatan: 'BANUM (PENUGASAN PD SPRI UJI53)', tanda: 'Polwan' })
    P.a3 = await personel('a3', op, { pangkat: 'AKP', jabatan: `BAMIN (PENUGASAN PD ${SG} BARAT)` })
    P.a4 = await personel('a4', op, { pangkat: 'BRIPDA', jabatan: 'PAUR (PENUGASANX PD X)' })
    P.a5 = await personel('a5', op, { jenis: 'PNS', pangkat: 'III/a', jabatan: 'KASUBBAG', tanda: 'PNS Wanita' })
    P.a6 = await personel('a6', op, { pangkat: 'KOMJEN', jabatan: 'STAF LAIN' })
    P.s1 = await personel('s1', op, {
      pangkat: 'AKP',
      bagian: SG,
      jabatan: `PAMIN (PENUGASAN PADA ${SG.toLowerCase()} barat)`,
    })
    P.s2 = await personel('s2', op, { pangkat: 'BRIPDA', bagian: SG, jabatan: 'BA (penugasan pd BNPT UJI53)' })
    P.l1 = await personel('l1', op, { pangkat: 'IRJEN', bagian: `${BG}LUAR STRUKTUR`, jabatan: 'PATI' })
    P.t1 = await personel('t1', op, {
      pangkat: 'BHARADA',
      bagian: `${BG}TANPA FORMASI`,
      jabatan: 'BA',
      tanda: 'Polwan',
    })
    P.t2 = await personel('t2', op, { jenis: 'PNS', pangkat: 'IV/e', bagian: `${BG}TANPA FORMASI`, jabatan: 'BA' })

    const pb = (await rk('perbagian')).data
    const it = (b) => pb.items.find((x) => x.bagianId === b.id)
    const pilih = (x, k) => k.map((q) => x?.[q])
    const K = ['jumlah', 'dspResmi', 'selisih', 'pinjamDalam', 'pinjamLuar', 'ril', 'slotFormasi', 'lowong']
    check(
      'perbagian A: 6 orang, DSP 5 (+1), pinjam dalam 2 (penugasan ke diri sendiri tetap dalam), ril 4, slot 5, lowong 1',
      JSON.stringify(pilih(it(A), K)) === JSON.stringify([6, 5, 1, 2, 0, 4, 5, 1]),
      JSON.stringify(it(A)),
    )
    check(
      'perbagian SATGASWIL A: DSP null → selisih null; pinjam dalam 2; PENUGASANX tidak dihitung',
      JSON.stringify(pilih(it(S), K)) === JSON.stringify([2, null, null, 2, 0, 0, 2, 0]) &&
        it(S).kelompok === 'Satgaswil',
      JSON.stringify(it(S)),
    )
    check(
      'perbagian SATGASWIL A BARAT: pinjam di luar 2 (cocok terpanjang, tanpa peka huruf), slot lowong 1',
      JSON.stringify(pilih(it(SB), K)) === JSON.stringify([0, 3, -3, 0, 2, 0, 1, 1]),
      JSON.stringify(it(SB)),
    )
    check(
      'perbagian LUAR STRUKTUR: hanya jumlah',
      JSON.stringify(pilih(it(L), K)) === JSON.stringify([1, null, null, null, null, null, null, null]),
    )
    const tt = pb.penugasan.tanpaTujuan.filter((x) => x.bagianId === S.id)
    check(
      'penugasan tanpa tujuan dilaporkan (BNPT)',
      tt.length === 1 && tt[0].jabatan === 'BA (penugasan pd BNPT UJI53)' && tt[0].jumlah === 1,
      JSON.stringify(tt),
    )
    check('PAUR (PENUGASANX) tidak masuk tanpaTujuan', !pb.penugasan.tanpaTujuan.some((x) => x.bagianId === A.id))

    const pp = (await rk('perpangkat')).data
    const d = (kode, kol) => {
      const cari = (x) => x.baris.find((b) => b.kode === kode) ?? x.pnsBaris.find((b) => b.kode === kode)
      return cari(pp)[kol] - cari(pp0)[kol]
    }
    check(
      'perpangkat (selisih): KOMBES Bag/Dit +1, AKP Bag/Dit +1 & Satgaswil +1, BRIPDA Satgaswil +1, IRJEN Luar Struktur +1, BHARADA tanpa formasi +1',
      d('KOMBES', 'bagDit') === 1 &&
        d('AKP', 'bagDit') === 1 &&
        d('AKP', 'satgaswil') === 1 &&
        d('BRIPDA', 'satgaswil') === 1 &&
        d('IRJEN', 'luarStruktur') === 1 &&
        d('BHARADA', 'tanpaFormasi') === 1 &&
        d('III/a', 'bagDit') === 1,
    )
    check(
      'perpangkat: KOMJEN → lain.polri, IV/e → lain.pns',
      pp.lain.polri.bagDit - pp0.lain.polri.bagDit === 1 && pp.lain.pns.tanpaFormasi - pp0.lain.pns.tanpaFormasi === 1,
    )
    check('perpangkat: total ril +11', pp.total.ril - pp0.total.ril === 11, `${pp.total.ril} ${pp0.total.ril}`)

    const det = (await rk('detail')).data.items.find((x) => x.bagianId === A.id)
    check(
      'detail A: KOMBES/BRIPTU/AKP/BRIPDA/III/a = 1, lain Polri 1, total 6',
      det.n.KOMBES === 1 &&
        det.n.BRIPTU === 1 &&
        det.n.AKP === 1 &&
        det.n.BRIPDA === 1 &&
        det.n['III/a'] === 1 &&
        det.lainPolri === 1 &&
        det.polri === 5 &&
        det.pns === 1 &&
        det.total === 6,
      JSON.stringify({ ...det, n: undefined }),
    )

    const jb = (await rk('jabatan')).data
    const ja = jb.items.find((x) => x.bagianId === A.id)
    const js = jb.items.find((x) => x.bagianId === S.id)
    const jsb = jb.items.find((x) => x.bagianId === SB.id)
    check(
      'jabatan A: IIIA1 {1,0,0} ("III A 1"), IVB {3,1,2}, total {4,1}',
      JSON.stringify([ja?.n.IIIA1, ja?.n.IVB, ja?.total]) ===
        JSON.stringify([
          { tersedia: 1, sisa: 0, pinjam: 0 },
          { tersedia: 3, sisa: 1, pinjam: 2 },
          { tersedia: 4, sisa: 1 },
        ]),
      JSON.stringify(ja),
    )
    check('jabatan SATGASWIL A: IIIA1 pinjam 1, nivelering lain 1', js?.n.IIIA1.pinjam === 1 && js?.lain.tersedia === 1)
    check(
      'jabatan A BARAT: "III.A-1" = IIIA1 sisa 1',
      JSON.stringify(jsb?.n.IIIA1) === '{"tersedia":1,"sisa":1,"pinjam":0}',
    )
    check('jabatan: LUAR STRUKTUR (tanpa nivelering) tidak tampil', !jb.items.some((x) => x.bagianId === L.id))

    const pw = (await rk('polwan')).data
    const pwa = pw.items.find((x) => x.bagianId === A.id)
    check(
      'polwan A: 1 Polwan + 1 PNS Wanita; total +3',
      pwa?.polwan === 1 && pwa?.pnsWanita === 1 && pw.total.jumlah - pw0.total.jumlah === 3,
      JSON.stringify(pwa),
    )

    const semua = async () =>
      Promise.all(['perbagian', 'perpangkat', 'detail', 'jabatan', 'polwan'].map(async (j) => (await rk(j)).data))
    const sebelumK5 = await semua()
    await sql.query(`UPDATE sdl_sumda_personel SET status_penugasan='NKRI' WHERE ${sqlNomorUji(NOMOR)}`)
    check('K5: status_penugasan diubah → kelima rekap identik', isDeepStrictEqual(await semua(), sebelumK5))
    await sql.query(`UPDATE sdl_sumda_personel SET status_penugasan='' WHERE ${sqlNomorUji(NOMOR)}`)

    log('\nD. DSP golongan')
    let dg = (await call(op, 'GET', `${V}/dsp-golongan`)).body.items
    check(
      'GET 13 butir urut',
      dg.length === 13 && dg[0].golongan === 'IRJEN' && dg[12].golongan === 'PNS_I' && dg[6].label === 'IPTU / IPDA',
    )
    const v = (g) => dg.find((x) => x.golongan === g)
    r = await call(op, 'PUT', `${V}/dsp-golongan`, {
      items: [
        { golongan: 'BINTARA', dsp: 4, version: v('BINTARA').version },
        { golongan: 'AKP', dsp: 0, version: v('AKP').version },
      ],
    })
    check(
      'PUT dua butir → 200, version+1',
      r.status === 200 && r.body.items.find((x) => x.golongan === 'BINTARA').version === v('BINTARA').version + 1,
      short(r),
    )
    const dgBaru = r.body.items
    r = await call(op, 'PUT', `${V}/dsp-golongan`, {
      items: [
        { golongan: 'KOMBES', dsp: 7, version: v('KOMBES').version },
        { golongan: 'BINTARA', dsp: 9, version: v('BINTARA').version },
      ],
    })
    check(
      'satu butir usang → 409, tidak ada yang berubah',
      r.status === 409 &&
        JSON.stringify((await call(op, 'GET', `${V}/dsp-golongan`)).body.items) === JSON.stringify(dgBaru),
    )
    dg = dgBaru
    r = await call(op, 'PUT', `${V}/dsp-golongan`, {
      items: [{ golongan: 'AKP', dsp: null, version: v('AKP').version }],
    })
    check('dsp null boleh', r.status === 200 && r.body.items.find((x) => x.golongan === 'AKP').dsp === null)
    dg = r.body.items
    for (const [lbl, items] of [
      ['golongan asing', [{ golongan: 'X', dsp: 1, version: 1 }]],
      ['dsp string', [{ golongan: 'AKP', dsp: '1', version: 1 }]],
      ['dsp 100000', [{ golongan: 'AKP', dsp: 100000, version: 1 }]],
      ['kunci asing', [{ golongan: 'AKP', dsp: 1, version: 1, x: 1 }]],
      ['14 butir', Array.from({ length: 14 }, () => ({ golongan: 'AKP', dsp: 1, version: 1 }))],
      ['kosong', []],
    ]) {
      check(`PUT ${lbl} → 400`, (await call(op, 'PUT', `${V}/dsp-golongan`, { items })).status === 400)
    }
    const g = (await rk('perpangkat')).data.golongan.find((x) => x.kode === 'BINTARA')
    check('rekap perpangkat memakai DSP golongan (BINTARA dsp 4)', g.dsp === 4 && g.selisih === g.ril - 4)
    const auD = (
      await sql.query(
        "SELECT metadata FROM sdl_audit_events WHERE event_key='subbagsumda.absen.dsp_golongan.update' AND created_at >= $1 ORDER BY created_at",
        [mulai],
      )
    ).rows
    check(
      'audit dsp_golongan.update tanpa angka',
      auD.length === 2 &&
        Object.keys(auD[0].metadata).sort().join() === 'golongan,jumlah' &&
        auD[0].metadata.golongan.join() === 'BINTARA,AKP' &&
        auD[0].metadata.jumlah === 2,
      JSON.stringify(auD),
    )

    log('\nE. Tutup buku')
    if (arsipAsli > 0) {
      log(
        `  LEWAT  DB dev sudah punya ${arsipAsli} arsip — tutup buku via API tidak dijalankan (tidak menyentuh arsip asli).`,
      )
    } else {
      const tb = (await call(op, 'GET', `${V}/tutup-buku`)).body
      check(
        'GET /tutup-buku kosong + bulanIni/bulanLalu',
        tb.items.length === 0 && /^\d{4}-\d{2}$/.test(tb.bulanIni) && tb.terakhir === null,
        JSON.stringify(tb),
      )
      const tutup = (b, a = op) => call(a, 'POST', `${V}/tutup-buku`, b)
      const [th, bl] = tb.bulanIni.split('-').map(Number)
      const geser = (n) => {
        const x = new Date(Date.UTC(th, bl - 1 + n, 1))
        return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`
      }
      r = await tutup({ periode: geser(1), versi: 0 })
      check('bulan depan → 400 periode_masa_depan', r.body?.error === 'periode_masa_depan', short(r))
      r = await tutup({ periode: geser(-2), versi: 0 })
      check('dua bulan lalu → 400 periode_terlalu_lama', r.body?.error === 'periode_terlalu_lama', short(r))
      r = await tutup({ periode: tb.bulanIni, versi: 1 })
      check('versi ≠ 0 untuk periode baru → 409 version_conflict', r.body?.error === 'version_conflict', short(r))
      for (const [lbl, b] of [
        ['periode larik', { periode: ['2026-12'], versi: 0 }],
        ['versi string', { periode: tb.bulanIni, versi: '0' }],
        ['versi negatif', { periode: tb.bulanIni, versi: -1 }],
        ['kunci asing', { periode: tb.bulanIni, versi: 0, x: 1 }],
        ['alasan NUL', { periode: tb.bulanIni, versi: 0, alasan: 'a\u0000b' }],
        ['periode ../x', { periode: '../x', versi: 0 }],
      ]) {
        check(`POST ${lbl} → 400`, (await tutup(b)).status === 400)
      }
      check(
        'belum ada arsip yang tercipta',
        (await sql.query('SELECT count(*)::int AS n FROM sdl_sumda_absen_arsip')).rows[0].n === 0,
      )

      const sebelum = await semua()
      // Balapan: dua POST {versi:0} serentak → tepat satu 201.
      const [r1, r2] = await Promise.all([
        tutup({ periode: tb.bulanIni, versi: 0 }),
        tutup({ periode: tb.bulanIni, versi: 0 }, staf),
      ])
      const st = [r1.status, r2.status].sort().join()
      check('balapan: tepat satu 201 dan satu 409', st === '201,409', `${short(r1)} | ${short(r2)}`)
      const satu = r1.status === 201 ? r1.body.item : r2.body.item
      check(
        'arsip v1: aktif, baris > 0, ditutupOleh bernama',
        satu?.versi === 1 &&
          satu.aktif &&
          satu.baris > 0 &&
          satu.ditutupOleh?.id === (r1.status === 201 ? op.id : staf.id),
        JSON.stringify(satu),
      )
      const arsipRekap = async (q = '') =>
        await Promise.all(
          ['perbagian', 'perpangkat', 'detail', 'jabatan', 'polwan'].map(
            async (j) => (await call(op, 'GET', `${V}/rekap?jenis=${j}&periode=${tb.bulanIni}${q}`)).body.data,
          ),
        )
      check(
        'rekap arsip = rekap hari ini sesaat sebelum tutup (kelima jenis)',
        isDeepStrictEqual(await arsipRekap(), sebelum),
      )
      const jb0 = (
        await sql.query(
          'SELECT count(*)::int AS n FROM sdl_sumda_absen_arsip_baris b JOIN sdl_sumda_absen_arsip a ON a.id=b.arsip_id WHERE a.aktif',
        )
      ).rows[0].n
      check('jumlah_baris = baris tersimpan', jb0 === satu.baris)
      const ra = (await call(op, 'GET', `${V}/rekap?jenis=perbagian&periode=${tb.bulanIni}`)).body
      check(
        'GET /rekap?periode → sumber arsip, versi 1, parameter beku',
        ra.sumber === 'arsip' &&
          ra.versi === 1 &&
          ra.rumusVersi === 1 &&
          ra.parameter.bagian.some((b) => b.id === A.id && b.dspResmi === 5 && b.alias[0] === 'spri uji53') &&
          ra.parameter.dspGolongan.BINTARA === 4,
      )

      log('\nF. Nominatif arsip')
      const nomArsip = async (q) => (await call(op, 'GET', `${V}/tutup-buku/${tb.bulanIni}?${q}`)).body
      const nomHidup = async (q) => (await call(op, 'GET', `${V}?${q}`)).body
      for (const q of [
        `bagian=${A.id}`,
        `bagian=${A.id}&keadaan=lowong`,
        `bagian=${A.id}&tanda=Polwan`,
        `bagian=${A.id}&q=${encodeURIComponent('Uji Rekap a')}`,
        `bagian=${A.id}&pangkat=KOMBES`,
        `bagian=${S.id}&size=5&page=1`,
        'bagian=tanpa-formasi&size=5',
        `q=${N('a1')}`,
        'status=ada&size=5',
        `bagian=${A.id}&status=kosong`,
      ]) {
        const [x, y] = await Promise.all([nomArsip(q), nomHidup(q)])
        check(
          `arsip = hidup untuk ?${q}`,
          JSON.stringify([x.items, x.total, x.ringkasan]) === JSON.stringify([y.items, y.total, y.ringkasan]),
          `${x.total}/${y.total}`,
        )
      }
      const nA = await nomArsip(`bagian=${A.id}`)
      check(
        'kepala arsip di respons',
        nA.arsip.periode === tb.bulanIni && nA.arsip.versi === 1 && nA.arsip.aktif === true,
      )
      check(
        '?x=1 → 400; versi=0 → 400; versi=2 → 404',
        (await call(op, 'GET', `${V}/tutup-buku/${tb.bulanIni}?x=1`)).status === 400 &&
          (await call(op, 'GET', `${V}/tutup-buku/${tb.bulanIni}?versi=0`)).status === 400 &&
          (await call(op, 'GET', `${V}/tutup-buku/${tb.bulanIni}?versi=2`)).body?.error === 'arsip_tidak_ada',
      )

      log('\nG. Unduh')
      const auSebelum = (
        await sql.query(
          "SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key LIKE 'subbagsumda.absen.%export' AND created_at >= $1",
          [mulai],
        )
      ).rows[0].n
      r = await call(op, 'HEAD', `${V}/rekap/unduh`)
      check(
        'HEAD /rekap/unduh → 405 tanpa audit',
        r.status === 405 &&
          r.headers.get('allow') === 'GET' &&
          (
            await sql.query(
              "SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key LIKE 'subbagsumda.absen.%export' AND created_at >= $1",
              [mulai],
            )
          ).rows[0].n === auSebelum,
        `HTTP ${r.status}`,
      )
      const u1 = await call(op, 'GET', `${V}/rekap/unduh`)
      const s1 = bacaXlsxBanyak(u1.bytes, { pilih: () => false }).sheets
      check(
        'unduh hari ini: tepat lima sheet REKAP',
        u1.status === 200 &&
          JSON.stringify(s1) ===
            JSON.stringify(['REKAP PERBAGIAN', 'REKAP PERPANGKAT', 'REKAP DETAIL', 'REKAP JABATAN', 'REKAP POLWAN']),
        JSON.stringify(s1),
      )
      check(
        'header unduh: attachment, nosniff, no-store',
        /attachment/.test(u1.headers.get('content-disposition')) &&
          u1.headers.get('x-content-type-options') === 'nosniff' &&
          u1.headers.get('cache-control') === 'no-store',
      )
      check(
        'tanpa <f>; DSP null → "-"',
        sheetMentah(u1.bytes).every((x) => !x.includes('<f>')) && sheetMentah(u1.bytes)[0].includes('>-</t>'),
      )
      const u2 = await call(op, 'GET', `${V}/rekap/unduh?periode=${tb.bulanIni}`)
      const s2 = bacaXlsxBanyak(u2.bytes, { pilih: () => false }).sheets
      check(
        'unduh arsip: lima REKAP + Gabungan + per bagian (unik ≤ 31)',
        u2.status === 200 &&
          s2.slice(0, 6).join() ===
            'REKAP PERBAGIAN,REKAP PERPANGKAT,REKAP DETAIL,REKAP JABATAN,REKAP POLWAN,Gabungan' &&
          s2.includes('UJIA53') &&
          new Set(s2.map((x) => x.toLowerCase())).size === s2.length &&
          s2.every((x) => [...x].length <= 31),
        JSON.stringify(s2.slice(0, 8)),
      )
      check('nama berkas arsip', u2.headers.get('content-disposition').includes(`absen-arsip-${tb.bulanIni}.xlsx`))
      const auU = (
        await sql.query(
          "SELECT event_key, metadata FROM sdl_audit_events WHERE event_key IN ('subbagsumda.absen.rekap.export','subbagsumda.absen.arsip.export') AND created_at >= $1 ORDER BY created_at",
          [mulai],
        )
      ).rows
      check(
        'audit rekap.export {jumlah} dan arsip.export {periode, versi, jumlah}',
        auU.length === 2 &&
          Object.keys(auU[0].metadata).join() === 'jumlah' &&
          auU[1].metadata.periode === tb.bulanIni &&
          auU[1].metadata.versi === 1 &&
          auU[1].metadata.jumlah === satu.baris,
        JSON.stringify(auU),
      )
      const pr = await kirim(op, 'mode=pratinjau', u2.bytes)
      check(
        'round-trip: unduhan arsip dipratinjau impor → REKAP diabaikan, formasi tidak berubah',
        pr.status === 200 &&
          pr.body.sheets.diabaikan.includes('REKAP PERBAGIAN') &&
          pr.body.ringkasan.formasiBaru === 0 &&
          pr.body.ringkasan.formasiBerubah === 0,
        short(pr),
      )

      log('\nE2. Kekekalan dan tutup ulang')
      const nomSebelum = JSON.stringify(await nomArsip(`bagian=${A.id}&size=100`))
      await sql.query(`UPDATE sdl_sumda_personel SET pangkat='AKBP', tanda='' WHERE nrp=$1`, [N('a1')])
      await jab(A, 'KAUR BARU', 'IVA', 2)
      dg = (await call(op, 'GET', `${V}/dsp-golongan`)).body.items
      await call(op, 'PUT', `${V}/dsp-golongan`, {
        items: [{ golongan: 'BINTARA', dsp: 99, version: v('BINTARA').version }],
      })
      const a2 = (await call(op, 'GET', `${V}/formasi?bagian=${A.id}`)).body.bagian.find((x) => x.id === A.id)
      await patch(a2, { alias: ['spri lain53'], dspResmi: 50 })
      check(
        'Master/formasi/DSP/alias diubah → rekap arsip tidak berubah',
        isDeepStrictEqual(await arsipRekap(), sebelum),
      )
      check(
        'Master diubah → nominatif arsip tidak berubah',
        JSON.stringify(await nomArsip(`bagian=${A.id}&size=100`)) === nomSebelum,
      )
      check('rekap hari ini memang berubah', !isDeepStrictEqual(await semua(), sebelum))

      r = await tutup({ periode: tb.bulanIni, versi: 1 })
      check('tutup ulang tanpa alasan → 400 alasan_wajib', r.body?.error === 'alasan_wajib', short(r))
      r = await tutup({ periode: tb.bulanIni, versi: 1, alasan: '123456789' })
      check('alasan 9 karakter → 400 alasan_wajib', r.body?.error === 'alasan_wajib', short(r))
      r = await tutup({ periode: tb.bulanIni, versi: 0, alasan: ALASAN })
      check(
        'alasan sah, versi usang → 409 version_conflict',
        r.body?.error === 'version_conflict' && !r.text.includes('PENANDA-ALASAN'),
        short(r),
      )
      r = await tutup({ periode: tb.bulanIni, versi: 1, alasan: ALASAN })
      check('tutup ulang sah → 201 versi 2', r.status === 201 && r.body.item.versi === 2 && r.body.item.aktif, short(r))
      const tb2 = (await call(kabag, 'GET', `${V}/tutup-buku`)).body
      const v1 = tb2.items.find((x) => x.versi === 1)
      check(
        'versi 1 tetap ada, aktif=false, diganti terisi; alasan tampil bagi R (kabag)',
        v1 &&
          v1.aktif === false &&
          v1.diganti?.oleh?.id === op.id &&
          tb2.items.find((x) => x.versi === 2).alasan === ALASAN &&
          tb2.terakhir.versi === 2,
        JSON.stringify(tb2.items),
      )
      check(
        'versi 1 terbaca lewat ?versi=1 dan sama dengan sebelumnya',
        isDeepStrictEqual(await arsipRekap('&versi=1'), sebelum),
      )
      check(
        'arsip v2 memakai data hari ini (BINTARA dsp 99)',
        (await call(op, 'GET', `${V}/rekap?jenis=perpangkat&periode=${tb.bulanIni}`)).body.parameter.dspGolongan
          .BINTARA === 99,
      )
      r = await tutup({ periode: geser(-1), versi: 0 })
      check(
        'periode sebelum yang terakhir ditutup → 409 periode_terkunci',
        r.body?.error === 'periode_terkunci',
        short(r),
      )
      const auT = (
        await sql.query(
          "SELECT event_key, metadata FROM sdl_audit_events WHERE event_key IN ('subbagsumda.absen.tutup_buku','subbagsumda.absen.tutup_ulang') AND created_at >= $1 ORDER BY created_at",
          [mulai],
        )
      ).rows
      // R5H55: metadata bertambah keluarMasuk (jumlah kejadian bulan itu, angka saja).
      check(
        'audit tutup_buku {periode,versi,baris,keluarMasuk} + tutup_ulang {+panjangAlasan}, tanpa isi alasan',
        auT.length === 2 &&
          Object.keys(auT[0].metadata).sort().join() === 'baris,keluarMasuk,periode,versi' &&
          Number.isInteger(auT[0].metadata.keluarMasuk) &&
          auT[1].metadata.panjangAlasan === [...ALASAN].length &&
          !JSON.stringify(auT).includes('PENANDA'),
        JSON.stringify(auT),
      )
    }

    log('\nK. Audit tanpa data pribadi')
    const meta = (
      await sql.query(
        `SELECT metadata::text AS m FROM sdl_audit_events WHERE subject_type='subbagsumda.absen' AND created_at >= $1`,
        [mulai],
      )
    ).rows
      .map((x) => x.m)
      .join('\n')
    check(
      'metadata tanpa alasan, nama uji, NRP uji, nama bagian, jabatan, alias',
      !/PENANDA|Uji Rekap|UJI-R5H53|9927530|KASUBBAG|spri uji53|spri lain53/i.test(meta),
    )
  } finally {
    log('\nMembersihkan data uji…')
    const n = await hapusArsipRun(mulai, aktor)
    if (n) log(`  arsip uji dihapus: ${n}`)
    await bersihkan()
    for (const x of dspAwal)
      await sql.query('UPDATE sdl_sumda_absen_dsp_golongan SET dsp=$2 WHERE golongan=$1', [x.golongan, x.dsp])
    await sql.query(
      `DELETE FROM sdl_audit_events WHERE subject_type='subbagsumda.absen' AND created_at >= $1 AND actor_id = ANY($2::uuid[])`,
      [mulai, aktor],
    )
  }
  log(fail ? `\nGAGAL: ${fail}` : '\nSEMUA LULUS')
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
