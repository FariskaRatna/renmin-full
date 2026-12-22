import { inflateRawSync } from 'node:zlib'

import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { bacaXlsxBanyak } from '../src/http/xlsx-baca.js'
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
const BG = 'UJI-R5H55 '
const LS = `${BG}LUAR STRUKTUR`
const TR = 'UJI-R5H55'
const NOMOR = awalanUji('55')
const N = (label) => nrpUji(NOMOR, label)
const KET = 'PENANDA-KET-55c1 LAKA LANTAS'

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
async function impor(a, bytes) {
  const p = await kirim(a, 'mode=pratinjau', bytes)
  if (p.status !== 200) return { pratinjau: p, simpan: null }
  return { pratinjau: p, simpan: await kirim(a, `mode=simpan&sidik=${p.body.sidik}&harap=${p.body.harap}`, bytes) }
}

async function personel(label, actor, v = {}) {
  const x = {
    jenis: 'Polri',
    pangkat: 'AKBP',
    bagian: LS,
    jabatan: 'PAMEN DENSUS 88 AT POLRI (PENUGASAN PD BNPT)',
    status: 'Aktif',
    ...v,
  }
  return (
    await sql.query(
      `INSERT INTO sdl_sumda_personel(nrp,nama,jenis,pangkat,status,tanggal_pensiun,unit_kerja,jabatan,nivelering,tanda,status_penugasan,jabatan_lama,created_by,updated_by)
     VALUES($1,$2,$3,$4,$5,'2060-01-01',$6,$7,'','','','',$8,$8) RETURNING id::text`,
      [N(label), `Uji KM ${label}`, x.jenis, x.pangkat, x.status, x.bagian, x.jabatan, actor.id],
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
  await sql.query('DELETE FROM sdl_sumda_absen_arsip_mutasi WHERE arsip_id = ANY($1::uuid[])', [a])
  await sql.query('DELETE FROM sdl_sumda_absen_arsip_baris WHERE arsip_id = ANY($1::uuid[])', [a])
  await sql.query('DELETE FROM sdl_sumda_absen_arsip WHERE id = ANY($1::uuid[])', [a])
  return a.length
}
async function bersihkan() {
  const pids = (await sql.query(`SELECT id::text FROM sdl_sumda_personel WHERE ${sqlNomorUji(NOMOR)}`)).rows.map(
    (r) => r.id,
  )
  const sids = (
    await sql.query('SELECT id::text FROM sdl_sumda_absen_sprin WHERE personel_id = ANY($1::uuid[])', [pids])
  ).rows.map((r) => r.id)
  const mids = (
    await sql.query(
      `SELECT id::text FROM sdl_sumda_absen_mutasi WHERE no_tr LIKE '${TR}%' OR nomor LIKE '${NOMOR}%' OR nama LIKE 'Uji KM %'`,
    )
  ).rows.map((r) => r.id)
  const bids = (await sql.query(`SELECT id::text FROM sdl_sumda_absen_bagian WHERE nama LIKE '%${BG}%'`)).rows.map(
    (r) => r.id,
  )
  const fids = (
    await sql.query('SELECT id::text FROM sdl_sumda_absen_formasi WHERE bagian_id = ANY($1::uuid[])', [bids])
  ).rows.map((r) => r.id)
  await sql.query('DELETE FROM sdl_sumda_absen_sprin WHERE id = ANY($1::uuid[])', [sids])
  await sql.query('DELETE FROM sdl_sumda_absen_mutasi WHERE id = ANY($1::uuid[])', [mids])
  await sql.query('DELETE FROM sdl_sumda_absen_formasi WHERE id = ANY($1::uuid[])', [fids])
  await sql.query('DELETE FROM sdl_sumda_absen_bagian WHERE id = ANY($1::uuid[])', [bids])
  await sql.query(
    `DELETE FROM sdl_audit_events WHERE (subject_type='subbagsumda.absen' AND subject_id = ANY($1::text[]))
    OR (subject_type='subbagsumda.personel' AND subject_id = ANY($2::text[]))`,
    [[...sids, ...mids, ...bids, ...fids], pids],
  )
  await sql.query('DELETE FROM sdl_sumda_pensiun_tinjau WHERE personel_id = ANY($1::uuid[])', [pids])
  await sql.query('DELETE FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [pids])
}

const J = [
  'NAMA',
  'PANGKAT',
  'NRP',
  'JABATAN',
  'NIVELERING',
  'BAGIAN',
  'TANDA POLWAN / PNS WANITA',
  'STATUS',
  'URUTAN PANGKAT',
  'URUTAN BAGIAN',
  'JABATAN LAMA',
]
const JS = [
  ...J,
  'NO SURAT 2024',
  'TMT MULAI 2024',
  'TMT BERAKHIR 2025',
  'NO SURAT 2026',
  'TMT MULAI 2026',
  'TMT BERAKHIR 2027',
]
const JKM = ['NO', 'NAMA', 'PANGKAT', 'NRP', 'JABATAN', 'STATUS', 'TMT', 'KETERANGAN', 'NO TR']
const tgl = (t) => `${t.slice(8, 10)}-${t.slice(5, 7)}-${t.slice(0, 4)}`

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
  const hariIni = (await sql.query("SELECT to_char((now() AT TIME ZONE 'Asia/Jakarta')::date, 'YYYY-MM-DD') AS h"))
    .rows[0].h
  const geser = (n) => {
    const d = new Date(`${hariIni}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + n)
    return d.toISOString().slice(0, 10)
  }
  const bulanIni = hariIni.slice(0, 7)
  await bersihkan()
  const arsipAsli = (await sql.query('SELECT count(*)::int AS n FROM sdl_sumda_absen_arsip')).rows[0].n

  try {
    log('\nA. Hak dan bentuk')
    for (const p of [`${V}/keluar-masuk`, `${V}/keluar-masuk/tindak-lanjut`, `${V}/luar-struktur`]) {
      check(`kabag GET ${p} → 200`, (await call(kabag, 'GET', p)).status === 200)
      check(`binfung GET ${p} → 403`, (await call(binfung, 'GET', p)).status === 403)
      check(`superadmin GET ${p} → 403`, (await call(sa, 'GET', p)).status === 403)
    }
    const isi = (x = {}) => ({
      jenis: 'KELUAR',
      tmt: hariIni,
      nama: 'Uji KM a',
      pangkat: 'AKP',
      nomor: N('a'),
      jabatan: 'PAMA POLDA METRO JAYA',
      keterangan: KET,
      noTr: `${TR}/1`,
      ...x,
    })
    check('kabag POST /keluar-masuk → 403', (await call(kabag, 'POST', `${V}/keluar-masuk`, isi())).status === 403)
    check(
      'kabag POST /luar-struktur/sprin → 403',
      (await call(kabag, 'POST', `${V}/luar-struktur/sprin`, { personelId: op.id, nomor: 'X' })).status === 403,
    )
    for (const q of ['x=1', 'bulan=2026-13', 'bulan=2019-12', 'jenis=MUTASI', 'size=7', 'bulan=2026-12&bulan=2026-11'])
      check(`GET /keluar-masuk?${q} → 400`, (await call(op, 'GET', `${V}/keluar-masuk?${q}`)).status === 400)
    for (const [lbl, b] of [
      ['kunci asing', isi({ x: 1 })],
      ['jenis asing', isi({ jenis: 'MUTASI' })],
      ['tmt 2026-02-30', isi({ tmt: '2026-02-30' })],
      ['tmt 1939', isi({ tmt: '1939-12-31' })],
      ['identitas kosong', isi({ nama: '', nomor: '' })],
      ['nama bidi', isi({ nama: 'Uji KM ‮x' })],
      ['nama zero-width', isi({ nama: 'Uji KM ​x' })],
      ['keterangan NUL', isi({ keterangan: 'a\u0000b' })],
      ['nomor aneh', isi({ nomor: 'a;b' })],
      ['keterangan 1001', isi({ keterangan: 'x'.repeat(1001) })],
      ['__proto__', JSON.parse(`{"__proto__":{"x":1},"jenis":"MASUK","tmt":"${hariIni}","nama":"Uji KM p"}`)],
    ]) {
      const r = await call(op, 'POST', `${V}/keluar-masuk`, b)
      check(`POST ${lbl} → 400`, r.status === 400, short(r))
    }

    log('\nB. CRUD Keluar-Masuk')
    const pA = await personel('a', op, { bagian: `${BG}BAGIAN X`, jabatan: 'PAMA' })
    let r = await call(op, 'POST', `${V}/keluar-masuk`, isi())
    check(
      'POST → 201, cocok Master aktif, tindak lanjut',
      r.status === 201 &&
        r.body.item.master.cocok === 'aktif' &&
        r.body.item.master.personelId === pA &&
        r.body.item.tindakLanjut === true &&
        r.body.item.sumber === 'manual' &&
        r.body.item.version === 1,
      short(r),
    )
    const k1 = r.body.item
    r = await call(op, 'POST', `${V}/keluar-masuk`, isi({ jabatan: 'LAIN', keterangan: 'lain' }))
    check(
      'POST kembar (jabatan/keterangan beda) → 409 kejadian_ganda',
      r.status === 409 && r.body?.error === 'kejadian_ganda',
      short(r),
    )
    r = await call(op, 'PATCH', `${V}/keluar-masuk/${k1.id}`, { ...isi({ jabatan: 'PAMA POLDA JABAR' }), version: 2 })
    check(
      'PATCH versi usang → 409 version_conflict',
      r.status === 409 && r.body?.error === 'version_conflict',
      short(r),
    )
    r = await call(op, 'PATCH', `${V}/keluar-masuk/${k1.id}`, { ...isi({ jabatan: 'PAMA POLDA JABAR' }), version: 1 })
    check(
      'PATCH → 200 versi 2',
      r.status === 200 && r.body.item.version === 2 && r.body.item.jabatan === 'PAMA POLDA JABAR',
      short(r),
    )
    const bulanLalu = (() => {
      const d = new Date(`${bulanIni}-01T00:00:00Z`)
      d.setUTCMonth(d.getUTCMonth() - 1)
      return d.toISOString().slice(0, 7)
    })()
    const k2 = (
      await call(
        op,
        'POST',
        `${V}/keluar-masuk`,
        isi({ jenis: 'MASUK', tmt: `${bulanLalu}-15`, nama: 'Uji KM b', nomor: N('b'), noTr: `${TR}/2` }),
      )
    ).body.item
    const k3 = (
      await call(
        op,
        'POST',
        `${V}/keluar-masuk`,
        isi({ jenis: 'MENINGGAL', nama: 'Uji KM c', nomor: '', pangkat: 'BRIPDA', noTr: `${TR}/3` }),
      )
    ).body.item
    check(
      'tanpa nomor → cocok tanpa_nomor, bukan tindak lanjut',
      k3?.master.cocok === 'tanpa_nomor' && k3.tindakLanjut === false,
      JSON.stringify(k3),
    )
    const daftar = async (q) => (await call(op, 'GET', `${V}/keluar-masuk?${q}`)).body
    const dIni = await daftar(`bulan=${bulanIni}&q=${TR}&size=100`)
    const dLalu = await daftar(`bulan=${bulanLalu}&q=${TR}&size=100`)
    check(
      'per bulan menurut TMT',
      dIni.items
        .map((x) => x.id)
        .sort()
        .join() === [k1.id, k3.id].sort().join() && dLalu.items.map((x) => x.id).join() === k2.id,
      `${dIni.items.length}/${dLalu.items.length}`,
    )
    check(
      'ringkasan per jenis bulan ini memuat KELUAR+MENINGGAL uji',
      dIni.ringkasan.KELUAR >= 1 &&
        dIni.ringkasan.MENINGGAL >= 1 &&
        dIni.ringkasan.jumlah === Object.values(dIni.ringkasan).reduce((n, v) => n + v, 0) - dIni.ringkasan.jumlah,
    )
    check(
      'saringan jenis',
      (await daftar(`bulan=${bulanIni}&q=${TR}&jenis=MENINGGAL`)).items.every((x) => x.jenis === 'MENINGGAL'),
    )
    check('bulan kosong default = bulan berjalan', (await daftar(`q=${TR}`)).bulan === bulanIni)
    r = await call(op, 'DELETE', `${V}/keluar-masuk/${k3.id}?version=2`)
    check('DELETE versi usang → 409', r.status === 409, short(r))
    r = await call(op, 'DELETE', `${V}/keluar-masuk/${k3.id}?version=1`)
    check(
      'DELETE → 204, hilang dari daftar',
      r.status === 204 && !(await daftar(`q=${TR}&size=100`)).items.some((x) => x.id === k3.id),
      short(r),
    )
    check('DELETE lagi → 404', (await call(op, 'DELETE', `${V}/keluar-masuk/${k3.id}?version=2`)).status === 404)
    r = await call(
      op,
      'POST',
      `${V}/keluar-masuk`,
      isi({ jenis: 'MENINGGAL', nama: 'Uji KM c', nomor: '', pangkat: 'BRIPDA', noTr: `${TR}/3` }),
    )
    check('POST ulang sesudah hapus (manual) → 201', r.status === 201, short(r))
    const k3b = r.body.item
    check(
      'PATCH :id acak → 404',
      (await call(op, 'PATCH', `${V}/keluar-masuk/${pA}`, { ...isi(), version: 1 })).status === 404,
    )

    log('\nC. Tindak lanjut (kejadian terakhir per nomor)')
    const tl = async () => {
      const out = []
      for (let p = 1; p <= 50; p++) {
        const b = (await call(op, 'GET', `${V}/keluar-masuk/tindak-lanjut?size=100&page=${p}`)).body
        out.push(...b.items)
        if (b.items.length < 100) return { items: out.filter((x) => x.noTr.startsWith(TR)), jumlah: b.jumlah }
      }
      return { items: out.filter((x) => x.noTr.startsWith(TR)) }
    }
    let t = await tl()
    check(
      'KELUAR + Aktif → masih_aktif; MASUK nomor asing → belum_aktif',
      t.items.find((x) => x.id === k1.id)?.alasan === 'masih_aktif' &&
        t.items.find((x) => x.id === k2.id)?.alasan === 'belum_aktif',
      JSON.stringify(t.items.map((x) => [x.noTr, x.alasan])),
    )
    await sql.query("UPDATE sdl_sumda_personel SET status='Tidak aktif' WHERE id=$1", [pA])
    t = await tl()
    const kA = (await daftar(`q=${TR}/1`)).items[0]
    check(
      'personel dibuat Tidak aktif → hilang dari tindak lanjut; cocok = tidak_ada (status non-Aktif tidak dibuka)',
      !t.items.some((x) => x.id === k1.id) && kA.master.cocok === 'tidak_ada' && kA.master.personelId === null,
      JSON.stringify(kA?.master),
    )
    await sql.query("UPDATE sdl_sumda_personel SET status='Aktif' WHERE id=$1", [pA])
    const pB = await personel('b', op, { bagian: `${BG}BAGIAN X`, jabatan: 'PAMA' })
    t = await tl()
    check('MASUK lalu personel dibuat di Master → hilang dari tindak lanjut', !t.items.some((x) => x.id === k2.id))
    // KELUAR 2019 lalu MASUK 2024 untuk nomor yang sama: hanya MASUK (terakhir) yang dinilai.
    const pC = await personel('c', op, { bagian: `${BG}BAGIAN X`, jabatan: 'PAMA' })
    const kc1 = (
      await call(
        op,
        'POST',
        `${V}/keluar-masuk`,
        isi({ jenis: 'KELUAR', tmt: '2019-06-01', nama: 'Uji KM c2', nomor: N('c'), noTr: `${TR}/c1` }),
      )
    ).body.item
    const kc2 = (
      await call(
        op,
        'POST',
        `${V}/keluar-masuk`,
        isi({ jenis: 'MASUK', tmt: '2024-06-01', nama: 'Uji KM c2', nomor: N('c'), noTr: `${TR}/c2` }),
      )
    ).body.item
    t = await tl()
    check(
      'KELUAR 2019 + MASUK 2024 (Aktif) → tidak ada yang ditandai',
      !t.items.some((x) => [kc1.id, kc2.id].includes(x.id)) && pC,
    )
    check(
      'tindak-lanjut?alasan=x → 400',
      (await call(op, 'GET', `${V}/keluar-masuk/tindak-lanjut?alasan=x`)).status === 400,
    )

    log('\nD. Unduh')
    const auN = async () =>
      (
        await sql.query(
          "SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='subbagsumda.absen.keluar_masuk.export' AND created_at >= $1",
          [mulai],
        )
      ).rows[0].n
    const au0 = await auN()
    r = await call(op, 'HEAD', `${V}/keluar-masuk/unduh?bulan=${bulanIni}`)
    check('HEAD unduh → 405 tanpa audit', r.status === 405 && r.headers.get('allow') === 'GET' && (await auN()) === au0)
    check('unduh tanpa bulan → 400', (await call(op, 'GET', `${V}/keluar-masuk/unduh`)).status === 400)
    const kx = (
      await call(
        op,
        'POST',
        `${V}/keluar-masuk`,
        isi({ jenis: 'PTDH', nama: '=HYPERLINK("http://evil.example","x") Uji KM h', nomor: '', noTr: `${TR}/h` }),
      )
    ).body.item
    const u = await call(kabag, 'GET', `${V}/keluar-masuk/unduh?bulan=${bulanIni}`)
    const xs = bacaXlsxBanyak(u.bytes, { pilih: () => true })
    const kepala = xs.dibaca[0]?.rows.get(1)
    check(
      'unduh (kabag) → 200 xlsx satu sheet KELUAR-MASUK, 9 kolom',
      u.status === 200 &&
        xs.sheets.join() === 'KELUAR-MASUK' &&
        [...kepala.values()].map((x) => x.v).join() === 'NO,NAMA,PANGKAT,NRP,JABATAN,STATUS,TMT,KETERANGAN,NO TR',
      short(u),
    )
    check(
      'header unduh: attachment bernama, nosniff, no-store',
      u.headers.get('content-disposition').includes(`absen-keluar-masuk-${bulanIni}.xlsx`) &&
        u.headers.get('x-content-type-options') === 'nosniff' &&
        u.headers.get('cache-control') === 'no-store',
    )
    check(
      'tanpa <f>; =HYPERLINK tetap teks',
      sheetMentah(u.bytes).every((x) => !x.includes('<f>')) && sheetMentah(u.bytes)[0].includes('=HYPERLINK'),
    )
    check('audit keluar_masuk.export {bulan, jumlah}', (await auN()) === au0 + 1)
    check('kabag DELETE → 403', (await call(kabag, 'DELETE', `${V}/keluar-masuk/${kx.id}?version=1`)).status === 403)

    log('\nE. Luar Struktur + Sprin')
    const L = (await call(op, 'POST', `${V}/formasi/bagian`, { nama: LS, urutan: 9994, kelompok: 'Luar Struktur' }))
      .body.item
    check('bagian uji berkelompok Luar Struktur', L?.kelompok === 'Luar Struktur')
    const pL1 = await personel('l1', op)
    const pL2 = await personel('l2', op, { jabatan: 'PATI DENSUS 88 AT POLRI' })
    const pL3 = await personel('l3', op)
    const pL4 = await personel('l4', op)
    const ls = async (q = '') =>
      (await call(op, 'GET', `${V}/luar-struktur?q=${encodeURIComponent('Uji KM')}&size=100${q}`)).body
    let d = await ls()
    const st = (pid, x = d) => x.items.find((i) => i.personel.id === pid)
    check(
      'empat personel uji tampil, tanpa_sprin',
      [pL1, pL2, pL3, pL4].every((p) => st(p)?.status === 'tanpa_sprin') && st(pL1).bagian.id === L.id,
      JSON.stringify(d.items.map((i) => i.status)),
    )
    const sp = async (pid, b) => call(op, 'POST', `${V}/luar-struktur/sprin`, { personelId: pid, ...b })
    r = await sp(pL1, { nomor: 'SPRIN/UJI/1', tmtMulai: geser(-300), tmtBerakhir: geser(30) })
    check(
      'POST Sprin → 201, instansi otomatis BNPT',
      r.status === 201 &&
        r.body.item.instansi === 'BNPT' &&
        r.body.item.instansiOtomatis === true &&
        r.body.item.status === 'segera_berakhir' &&
        r.body.item.personelId === pL1,
      short(r),
    )
    const s1 = r.body.item
    await sp(pL2, { nomor: 'SPRIN/UJI/2', instansi: 'BNN', tmtMulai: geser(-400), tmtBerakhir: geser(-1) })
    await sp(pL3, { nomor: 'SPRIN/UJI/3', tmtMulai: geser(-10), tmtBerakhir: geser(100) })
    // Perpanjangan yang belum mulai tidak menutupi Sprin berjalan.
    await sp(pL3, { nomor: 'SPRIN/UJI/3b', tmtMulai: geser(101), tmtBerakhir: geser(400) })
    d = await ls()
    check(
      'status: +30 segera_berakhir, −1 berakhir, +100 berlaku (perpanjangan belum mulai tidak menutupi)',
      st(pL1).status === 'segera_berakhir' &&
        st(pL2).status === 'berakhir' &&
        st(pL3).status === 'berlaku' &&
        st(pL3).sprin.nomor === 'SPRIN/UJI/3' &&
        st(pL1).sprin.sisaHari === 30,
      JSON.stringify([st(pL1), st(pL2), st(pL3)].map((x) => [x.status, x.sprin?.nomor, x.sprin?.sisaHari])),
    )
    check(
      'instansi manual tetap; otomatis kosong bila jabatan tanpa pola',
      st(pL2).sprin.instansi === 'BNN' && st(pL2).sprin.instansiOtomatis === false,
    )
    check(
      'saringan status',
      (await ls('&status=berakhir')).items.every((i) => i.status === 'berakhir') &&
        (await ls('&status=berakhir')).items.some((i) => i.personel.id === pL2),
    )
    check(
      'ringkasan per status',
      d.ringkasan.segera_berakhir >= 1 && d.ringkasan.tanpa_sprin >= 1 && d.ambangHari === 60,
    )
    r = await sp(pL1, { nomor: 'SPRIN/UJI/1' })
    check(
      'Sprin kembar (personel + nomor) → 409 sprin_ganda',
      r.status === 409 && r.body?.error === 'sprin_ganda',
      short(r),
    )
    r = await sp(pL1, { nomor: 'SPRIN/UJI/9', tmtMulai: geser(10), tmtBerakhir: geser(1) })
    check('formulir terbalik → 400 tmt_terbalik', r.status === 400 && r.body?.error === 'tmt_terbalik', short(r))
    r = await sp(pL4, { nomor: '', tmtMulai: null })
    check('tanpa nomor dan tanpa TMT mulai → 400', r.status === 400, short(r))
    r = await call(op, 'PATCH', `${V}/luar-struktur/sprin/${s1.id}`, {
      nomor: s1.nomor,
      instansi: 'BNPT RI',
      tmtMulai: s1.tmtMulai,
      tmtBerakhir: geser(200),
      version: 1,
    })
    check(
      'PATCH Sprin → instansi manual, berlaku',
      r.status === 200 &&
        r.body.item.instansi === 'BNPT RI' &&
        r.body.item.instansiOtomatis === false &&
        r.body.item.status === 'berlaku' &&
        r.body.item.version === 2,
      short(r),
    )
    check(
      'PATCH versi usang → 409',
      (await call(op, 'PATCH', `${V}/luar-struktur/sprin/${s1.id}`, { nomor: 'X', version: 1 })).status === 409,
    )
    const rw = (await call(kabag, 'GET', `${V}/luar-struktur/${pL3}/sprin`)).body
    check(
      'riwayat (kabag): terbaru di atas, dua Sprin',
      rw.items.length === 2 &&
        rw.items[0].nomor === 'SPRIN/UJI/3b' &&
        rw.items[0].status === 'belum_mulai' &&
        rw.personel.id === pL3,
      JSON.stringify(rw.items?.map((x) => x.nomor)),
    )
    await sql.query("UPDATE sdl_sumda_personel SET status='Tidak aktif' WHERE id=$1", [pL4])
    check(
      'personel Tidak aktif: riwayat 404, POST 400 personel_tidak_aktif',
      (await call(op, 'GET', `${V}/luar-struktur/${pL4}/sprin`)).status === 404 &&
        (await sp(pL4, { nomor: 'SPRIN/UJI/4' })).body?.error === 'personel_tidak_aktif',
    )
    check(
      'personelId acak → 400/404 tanpa bocor',
      (await sp(kabag.id, { nomor: 'X' })).body?.error === 'personel_tidak_aktif' &&
        (await call(op, 'GET', `${V}/luar-struktur/${kabag.id}/sprin`)).status === 404,
    )
    const s3 = rw.items[0]
    r = await call(op, 'DELETE', `${V}/luar-struktur/sprin/${s3.id}?version=1`)
    check(
      'DELETE Sprin → 204, riwayat tinggal satu',
      r.status === 204 && (await call(op, 'GET', `${V}/luar-struktur/${pL3}/sprin`)).body.items.length === 1,
    )
    // Jumlah daftar = kolom jumlah rekap perbagian untuk semua bagian berkelompok Luar Struktur (satu rumus penempatan).
    const pb = (await call(op, 'GET', `${V}/rekap?jenis=perbagian`)).body.data
    const jLs = pb.items.filter((i) => i.kelompok === 'Luar Struktur').reduce((n, i) => n + i.jumlah, 0)
    const semua = (await call(op, 'GET', `${V}/luar-struktur?size=5`)).body
    check(
      'total Luar Struktur = Σ jumlah rekap perbagian kelompok Luar Struktur',
      semua.total === jLs,
      `${semua.total}/${jLs}`,
    )

    log('\nF. Impor sheet KELUAR-MASUK + kolom Sprin')
    const pF = await personel('f1', op)
    const kmBaris = (n, nm, nrp, jenis, tmt, tr, jab = 'PAMA', ket = '') => [
      n,
      nm,
      'AKP',
      nrp,
      jab,
      jenis,
      tmt,
      ket,
      tr,
    ]
    const berkas = (km, sprinF = ['SPRIN/UJI/F1', 45758, 45747, 'SPRIN/UJI/F2', '20 Februari 2026', '31 Maret 2027']) =>
      buildXlsx([
        {
          name: 'LUAR STRUKTUR',
          rows: [
            JS,
            [
              'Uji KM f1',
              'AKBP',
              N('f1'),
              'PAMEN DENSUS 88 AT POLRI (PENUGASAN PD BNPT)',
              '',
              LS,
              '',
              '',
              29,
              '',
              '',
              ...sprinF,
            ],
            [
              'Uji KM asing',
              'AKBP',
              `${NOMOR}99999999`,
              'PAMEN',
              '',
              LS,
              '',
              '',
              29,
              '',
              '',
              'SPRIN/UJI/X',
              46000,
              46300,
            ],
            ['Uji KM l1', 'AKBP', N('l1'), 'PAMEN DENSUS 88 AT POLRI (PENUGASAN PD BNPT)', '', LS, '', '', 29, '', ''],
          ],
        },
        { name: 'KELUAR-MASUK', rows: [JKM, ...km] },
      ])
    const km0 = [
      kmBaris(1, 'Uji KM i1', N('i1'), 'MASUK', tgl(`${bulanIni}-02`), `${TR}/i1`),
      kmBaris(2, 'Uji KM i2', N('i2'), 'KELUAR', tgl(`${bulanIni}-03`), `${TR}/i2`, 'PAMA POLDA BANTEN', KET),
      kmBaris(3, 'Uji KM i2', N('i2'), 'KELUAR', tgl(`${bulanIni}-03`), `${TR}/i2`, 'PAMA POLDA BANTEN', KET),
      kmBaris(4, 'Uji KM i3', '', 'PENSIUN', '20 Februari 2026', `${TR}/i3`),
      kmBaris(5, 'Uji KM i4', N('i4'), 'MUTASI', tgl(`${bulanIni}-03`), `${TR}/i4`), // jenis tak dikenal
    ]
    let im = await impor(op, berkas(km0))
    const rp = im.pratinjau.body?.ringkasan ?? {}
    check(
      'pratinjau: KM baru 3, ganda 1, dilewati 1; Sprin baru 2 (satu terbalik), dilewati 1 (NRP asing); tanpa galat',
      im.pratinjau.status === 200 &&
        rp.kmBaris === 5 &&
        rp.kmBaru === 3 &&
        rp.kmGandaDiBerkas === 1 &&
        rp.kmDilewati === 1 &&
        rp.sprinBaru === 2 &&
        rp.sprinDilewati === 1 &&
        rp.galat === 0 &&
        im.pratinjau.body.sheets.keluarMasuk === 'KELUAR-MASUK',
      short(im.pratinjau),
    )
    const kodeP = (im.pratinjau.body?.peringatan ?? []).map((x) => x.kode)
    check(
      'peringatan: kejadian_ganda_di_berkas, km_jenis_tidak_dikenal, sprin_tanggal_terbalik, sprin_nomor_tidak_dikenal',
      [
        'kejadian_ganda_di_berkas',
        'km_jenis_tidak_dikenal',
        'sprin_tanggal_terbalik',
        'sprin_nomor_tidak_dikenal',
      ].every((k) => kodeP.includes(k)),
      JSON.stringify(kodeP),
    )
    check(
      'pratinjau: kolom Sprin dikenali; harap 13 angka; ringkasan per jenis',
      im.pratinjau.body.kolom.dikenali.includes('NO SURAT 2026') &&
        im.pratinjau.body.harap.split('.').length === 13 &&
        im.pratinjau.body.keluarMasuk.perJenis.MASUK === 1,
    )
    check(
      'simpan → 200',
      im.simpan?.status === 200 && im.simpan.body.ringkasan.kmBaru === 3,
      short(im.simpan ?? im.pratinjau),
    )
    const sf = (await call(op, 'GET', `${V}/luar-struktur/${pF}/sprin`)).body.items
    check(
      'Sprin impor: dua, satu bertanda periksa (terbalik), sumber impor',
      sf.length === 2 &&
        sf.some((x) => x.tanggalTerbalik && x.status === 'periksa') &&
        sf.every((x) => x.sumber === 'impor'),
      JSON.stringify(sf.map((x) => [x.nomor, x.status])),
    )
    const p9 = await kirim(op, 'mode=pratinjau', berkas(km0))
    check(
      'simpan dengan harap 9 angka → 400',
      (await kirim(op, `mode=simpan&sidik=${p9.body.sidik}&harap=0.0.0.0.0.0.0.0.0`, berkas(km0))).status === 400,
    )
    im = await impor(op, berkas(km0))
    check(
      'impor ulang berkas sama → kmBaru 0, kmSudahAda 3, sprinBaru 0',
      im.pratinjau.body.ringkasan.kmBaru === 0 &&
        im.pratinjau.body.ringkasan.kmSudahAda === 3 &&
        im.pratinjau.body.ringkasan.sprinBaru === 0 &&
        im.simpan?.status === 200,
      JSON.stringify(im.pratinjau.body.ringkasan),
    )
    // Bulan berikutnya: +3 baris; jabatan i1 dikoreksi di sheet (tidak menimpa); i2 dihapus di layar; i3 diedit di layar.
    const ki = (await daftar(`bulan=${bulanIni}&q=${TR}/i&size=100`)).items
    const ki2 = ki.find((x) => x.noTr === `${TR}/i2`)
    await call(op, 'DELETE', `${V}/keluar-masuk/${ki2.id}?version=${ki2.version}`)
    const ki3 = (await daftar(`bulan=2026-02&q=${TR}/i3`)).items[0]
    r = await call(op, 'PATCH', `${V}/keluar-masuk/${ki3.id}`, {
      jenis: 'PENSIUN',
      tmt: '2026-02-20',
      nama: 'Uji KM i3 (dikoreksi)',
      pangkat: 'AKBP',
      nomor: '',
      jabatan: 'PAMA',
      keterangan: '',
      noTr: `${TR}/i3`,
      version: ki3.version,
    })
    check('PATCH kejadian impor → 200', r.status === 200, short(r))
    const km1 = [
      kmBaris(1, 'Uji KM i1', N('i1'), 'MASUK', tgl(`${bulanIni}-02`), `${TR}/i1`, 'PAMA KOREKSI'),
      ...km0.slice(1),
      kmBaris(6, 'Uji KM i5', N('i5'), 'MASUK', tgl(`${bulanIni}-04`), `${TR}/i5`),
      kmBaris(7, 'Uji KM i6', N('i6'), 'KELUAR', tgl(`${bulanIni}-04`), `${TR}/i6`),
      kmBaris(8, 'Uji KM i7', N('i7'), 'PTDH', tgl(`${bulanIni}-05`), `${TR}/i7`),
    ]
    im = await impor(op, berkas(km1))
    const r1 = im.pratinjau.body.ringkasan
    check(
      'bulan berikut: kmBaru 3, i2 terhapus tidak bangkit (kmDihapus 1), i1 dikoreksi tidak ditimpa (kmSudahAdaBeda ≥ 1), i3 yang diedit tidak ganda',
      r1.kmBaru === 3 &&
        r1.kmDihapus === 1 &&
        r1.kmSudahAda === 2 &&
        r1.kmSudahAdaBeda >= 1 &&
        im.simpan?.status === 200,
      JSON.stringify(r1),
    )
    const i1 = (await daftar(`bulan=${bulanIni}&q=${TR}/i1`)).items
    check('kejadian lama tidak ditimpa berkas', i1.length === 1 && i1[0].jabatan === 'PAMA')
    check(
      'i3 tetap satu (kunci tidak dihitung ulang, R19)',
      (await daftar(`bulan=2026-02&q=${TR}/i3`)).items.length === 1,
    )
    // Unduhan bulan ini (+ sheet nominatif) dipratinjau ulang → tidak ada kejadian baru.
    const un = await call(op, 'GET', `${V}/keluar-masuk/unduh?bulan=${bulanIni}`)
    const unx = bacaXlsxBanyak(un.bytes, { pilih: () => true })
    const kmRows = [...unx.dibaca[0].rows.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, m]) =>
        Array.from({ length: 9 }, (_, i) => {
          const c = m.get(i + 1)
          return c ? (c.num ? Number(c.v) : c.v) : ''
        }),
      )
    const pu = await kirim(
      op,
      'mode=pratinjau',
      buildXlsx([
        { name: 'LUAR STRUKTUR', rows: [J, ['Uji KM f1', 'AKBP', N('f1'), 'PAMEN', '', LS, '', '', 29, '', '']] },
        { name: 'KELUAR-MASUK', rows: kmRows },
      ]),
    )
    check(
      'unduhan diimpor ulang → kmBaru 0',
      pu.status === 200 && pu.body.ringkasan.kmBaru === 0 && pu.body.ringkasan.kmSudahAda === kmRows.length - 1,
      JSON.stringify(pu.body?.ringkasan),
    )

    log('\nG. Tutup buku membekukan kejadian')
    if (arsipAsli > 0) {
      log(`  LEWAT  DB dev sudah punya ${arsipAsli} arsip — tutup buku via API tidak dijalankan.`)
    } else {
      r = await call(op, 'POST', `${V}/tutup-buku`, { periode: bulanIni, versi: 0 })
      check(
        'tutup buku → 201 dengan ringkasan keluarMasuk',
        r.status === 201 && r.body.item.keluarMasuk?.jumlah >= 5,
        short(r),
      )
      const jml = r.body.item.keluarMasuk.jumlah
      const ak = async (q = '') => (await call(op, 'GET', `${V}/tutup-buku/${bulanIni}/keluar-masuk?size=100${q}`)).body
      const a0 = await ak()
      check(
        'arsip KM tersedia, jumlah = kejadian hidup bulan itu',
        a0.tersedia === true && a0.total === jml && a0.total === (await daftar(`bulan=${bulanIni}&size=5`)).total,
        `${a0.total}/${jml}`,
      )
      const hidup = (await daftar(`bulan=${bulanIni}&q=${TR}/1`)).items[0]
      r = await call(op, 'PATCH', `${V}/keluar-masuk/${hidup.id}`, {
        jenis: 'KELUAR',
        tmt: hidup.tmt,
        nama: 'Uji KM a (sesudah tutup)',
        pangkat: 'AKP',
        nomor: hidup.nomor,
        jabatan: 'X',
        keterangan: '',
        noTr: hidup.noTr,
        version: hidup.version,
      })
      const lb = await daftar(`bulan=${bulanIni}&q=${TR}/1`)
      check(
        'kejadian di bulan tertutup tetap bisa dikoreksi; bulanDitutup ditandai',
        r.status === 200 && lb.bulanDitutup?.versi === 1,
        short(r),
      )
      await call(op, 'DELETE', `${V}/keluar-masuk/${kx.id}?version=${kx.version}`)
      const a1 = await ak()
      check(
        'arsip tidak berubah sesudah kejadian diubah/dihapus',
        JSON.stringify(a1.items) === JSON.stringify(a0.items) &&
          a1.items.some((x) => x.id === hidup.id && x.nama === 'Uji KM a'),
      )
      check(
        'saringan jenis arsip',
        (await ak('&jenis=PTDH')).items.every((x) => x.jenis === 'PTDH'),
      )
      const tb = (await call(op, 'GET', `${V}/tutup-buku`)).body
      check('GET /tutup-buku: items[].keluarMasuk', tb.items[0]?.keluarMasuk?.jumlah === jml)
      check(
        'arsip tidak ada → 404 arsip_tidak_ada; ?x=1 → 400',
        (await call(op, 'GET', `${V}/tutup-buku/2020-01/keluar-masuk`)).body?.error === 'arsip_tidak_ada' &&
          (await call(op, 'GET', `${V}/tutup-buku/${bulanIni}/keluar-masuk?x=1`)).status === 400,
      )
      // Arsip "lama" (sebelum 104): rekap tanpa kunci keluarMasuk → tersedia:false.
      await sql.query(
        `UPDATE sdl_sumda_absen_arsip SET rekap = rekap - 'keluarMasuk' WHERE periode = ($1 || '-01')::date AND aktif`,
        [bulanIni],
      )
      const a2 = await ak()
      check('arsip tanpa ringkasan KM → tersedia:false', a2.tersedia === false && a2.items.length === 0)
      for (const m of ['PATCH', 'DELETE', 'POST'])
        check(`${m} arsip KM → 404`, (await call(op, m, `${V}/tutup-buku/${bulanIni}/keluar-masuk`, {})).status === 404)
    }

    log('\nK. Audit tanpa data pribadi')
    const meta = (
      await sql.query(
        `SELECT event_key, metadata::text AS m FROM sdl_audit_events WHERE subject_type='subbagsumda.absen' AND created_at >= $1`,
        [mulai],
      )
    ).rows
    const semuaMeta = meta.map((x) => x.m).join('\n')
    check(
      'ada audit keluar_masuk.* dan sprin.*',
      meta.some((x) => x.event_key.endsWith('keluar_masuk.create')) &&
        meta.some((x) => x.event_key.endsWith('sprin.update')),
    )
    check(
      'metadata tanpa keterangan, nama uji, NRP uji, no. TR, no. Sprin, instansi, jabatan',
      !/PENANDA|Uji KM|992755|UJI-R5H55|SPRIN\/UJI|BNPT|BNN|POLDA/i.test(semuaMeta),
    )
  } finally {
    log('\nMembersihkan data uji…')
    const n = await hapusArsipRun(mulai, aktor)
    if (n) log(`  arsip uji dihapus: ${n}`)
    await bersihkan()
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
