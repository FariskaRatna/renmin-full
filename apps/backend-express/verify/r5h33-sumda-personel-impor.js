import { crc32 } from 'node:zlib'
import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { buildXlsx } from '../src/http/xlsx.js'
import { bacaXlsx } from '../src/http/xlsx-baca.js'
import { nrpSel, pangkatPns, pangkatPolri, tanggalSel } from '../src/modules/subbagsumda/personel-normalisasi.js'
import { awalanUji, nipUji, sqlNomorUji } from './sumda-nomor-uji.js'
import { hapusTambahan, potretDaftar } from './sumda-master-uji.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 2, options: '-c timezone=UTC' })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => {
  if (!ok) fail++
  log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`)
}
const PER = '/api/v1/subbagsumda/personel'
const IMPOR = `${PER}/impor`
// R5H37 K8: nomor uji angka (awalan + nomor urut 3 digit = 9 digit). Baris PNS memakai NIP 18 digit (kolom campur).
const PREFIX = awalanUji('33')
const NIP6 = nipUji(PREFIX, '006')
const MASTER = 'R5H33 '
const JUDUL = [
  'NO',
  'NAMA',
  'PANGKAT',
  'NRP',
  'JABATAN',
  'NIVELERING',
  'BAGIAN',
  'TANDA POLWAN / PNS WANITA',
  'AGAMA',
  'TMT PKT TERAKHIR',
  'PANGKAT PERTAMA',
  'TMT PKT PERTAMA',
  'TMT MDS',
  'TMT PKT PERWIRA',
  'DIKPOL PERTAMA',
  'TAHUN DIKPOL',
  'DIKBANG AKHIR',
  'DIKUM',
  'TMT KGB',
  'KGB',
  'TANDA KEHORMATAN',
  'SL 8',
  'SL 16',
  'SL 24',
  'SL 25',
  'SL 32',
  'LAMA DINAS',
  'STATUS',
]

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
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const kirim = (a, qs, bytes, filename = 'data-personel.xlsx') =>
  call(a, 'POST', `${IMPOR}?${qs}`, undefined, {
    multipart: [{ name: 'file', filename, contentType: XLSX_TYPE, bytes }],
  })
const pratinjau = (a, bytes, qs = '') => kirim(a, `mode=pratinjau${qs}`, bytes)
const simpan = (a, bytes, p, qs = '') => kirim(a, `mode=simpan&sidik=${p.sidik}&harap=${p.harap}${qs}`, bytes)
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 220)}`

/** Satu baris DATA KGB DAN SL (urutan JUDUL). */
const baris = (no, nrp, extra = {}) => {
  const v = {
    NO: no,
    NAMA: `Uji Impor ${nrp}, S.H.`,
    PANGKAT: 'BRIPTU',
    NRP: nrp,
    JABATAN: `${MASTER}Banit`,
    NIVELERING: 'IVB',
    BAGIAN: `${MASTER}Bagian Satu`,
    'TANDA POLWAN / PNS WANITA': 'POLKI',
    AGAMA: 'ISLAM',
    'TMT PKT TERAKHIR': '01/07/2024',
    'PANGKAT PERTAMA': 'BRIPDA',
    'TMT PKT PERTAMA': '01/12/2015',
    'TMT MDS': '',
    'TMT PKT PERWIRA': '',
    'DIKPOL PERTAMA': 'DIKTUK BA',
    'TAHUN DIKPOL': 2015,
    'DIKBANG AKHIR': '',
    DIKUM: 'SMA',
    'TMT KGB': 46722,
    KGB: 8,
    'TANDA KEHORMATAN': 'SATYALANCANA PENGABDIAN 8 TAHUN',
    'SL 8': 'ADA',
    'SL 16': '',
    'SL 24': '',
    'SL 25': '',
    'SL 32': '',
    'LAMA DINAS': 10,
    STATUS: 'MENIKAH',
    ...extra,
  }
  return JUDUL.map((j) => v[j])
}
const berkas = (rows, { judul = JUDUL, sheet = 'DATA KGB DAN SL', awal = [] } = {}) =>
  buildXlsx([
    { name: sheet, rows: [...awal, judul.map((j) => ({ v: j, bold: true })), ...rows] },
    { name: 'LAIN', rows: [['x']] },
  ])

/** Zip mini (STORE) untuk kasus yang tidak bisa dibuat buildXlsx: sharedStrings <si/>, sel str, date1904. */
function zipMentah(files) {
  const lokal = []
  const pusat = []
  let off = 0
  for (const [name, text] of files) {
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

async function bersihkan() {
  const ids = (await sql.query(`SELECT id::text FROM sdl_sumda_personel WHERE ${sqlNomorUji(PREFIX)}`)).rows.map(
    (r) => r.id,
  )
  await sql.query(
    `DELETE FROM sdl_audit_events WHERE (subject_type='subbagsumda.personel' AND subject_id = ANY($1::text[]))
     OR (event_key LIKE 'subbagsumda.personel.opsi.%' AND subject_id IN (SELECT code FROM sdl_opsi_dropdown WHERE name LIKE '${MASTER}%'))`,
    [ids],
  )
  await sql.query('DELETE FROM sdl_sumda_pensiun_tinjau WHERE personel_id = ANY($1::uuid[])', [ids])
  await sql.query('DELETE FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [ids])
  await sql.query(
    `DELETE FROM sdl_opsi_dropdown WHERE set_key IN ('sumda-jabatan','sumda-bagian') AND name LIKE '${MASTER}%'`,
  )
}
const hitung = async () =>
  (
    await sql.query(`SELECT (SELECT count(*) FROM sdl_sumda_personel)::int AS p,
  (SELECT count(*) FROM sdl_opsi_dropdown)::int AS o, (SELECT count(*) FROM sdl_audit_events)::int AS a`)
  ).rows[0]

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const [op, staf, ka, kabag] = await Promise.all(
    ['op-subbagsumda', 'staf-subbagsumda', 'kasubbagsumda', 'kabagrenmin'].map(actorFor),
  )
  await bersihkan()
  const potret = await potretDaftar(sql) // R5H56: Dik* yang ditambahkan impor uji dihapus lagi di akhir
  const mulai = new Date().toISOString()
  try {
    log('\n0. Normalisasi (fungsi murni)')
    const K = new Set(
      (await sql.query('SELECT code FROM sdl_polri_rank_master WHERE is_active')).rows.map((r) => r.code),
    )
    for (const [x, want] of [
      ['BRIPTU/II/B', 'BRIPTU'],
      ['KOMBES POL', 'KOMBES'],
      ['KOMBES POL/IVC', 'KOMBES'],
      ['Brigjen Pol.', 'BRIGJEN'],
      ['ABRIPPOL', 'ABRIP'],
      ['PENATA/III/C', null],
    ]) {
      check(`pangkat Polri ${x} → ${want}`, pangkatPolri(x, K) === want)
    }
    const pns = (x) => {
      try {
        return pangkatPns(x, 'P')
      } catch (e) {
        return `galat:${e.kode}`
      }
    }
    for (const [x, want] of [
      ['PENATA/III/C', 'III/c'],
      ['PENDA TK I/III/B', 'III/b'],
      ['PENGATUR / II C', 'II/c'],
      ['JURU', 'I/c'],
      ['PENGATUR/III/A', 'galat:pangkat_tidak_dikenal'],
      ['CAPEG', null],
    ]) {
      check(`pangkat PNS ${x} → ${want}`, pns(x) === want, String(pns(x)))
    }
    const tg = (v, num = false, d1904 = false) => {
      try {
        return tanggalSel({ v, num }, d1904, 'T')
      } catch (e) {
        return `galat:${e.kode}`
      }
    }
    for (const [label, got, want] of [
      ['serial 46722 (1900)', tg('46722', true), '2027-12-01'],
      ['serial 1904', tg('35000', true, true), '1999-10-29'],
      ['dd/mm/yyyy', tg('18/12/1997'), '1997-12-18'],
      ['dd-mm-yyyy', tg('01-01-2025'), '2025-01-01'],
      ['"5 Agustus 1998"', tg('5 Agustus 1998'), '1998-08-05'],
      ['"5 Nopember 1998"', tg('5 Nopember 1998'), '1998-11-05'],
      ['ISO + jam', tg('2026-07-01 00:00:00'), '2026-07-01'],
      ['0313-01-17', tg('0313-01-17'), 'galat:tanggal_tidak_sah'],
      ['1005/1998', tg('1005/1998'), 'galat:tanggal_tidak_sah'],
      ['31/02/2000', tg('31/02/2000'), 'galat:tanggal_tidak_sah'],
      ['00/01/1900', tg('00/01/1900'), 'galat:tanggal_tidak_sah'],
      ['1939', tg('31/12/1939'), 'galat:tanggal_tidak_sah'],
      ['2101', tg('01/01/2101'), 'galat:tanggal_tidak_sah'],
    ])
      check(`tanggal ${label} → ${want}`, got === want, String(got))
    const nr = (v, num) => {
      try {
        return nrpSel({ v, num })
      } catch {
        return 'galat'
      }
    }
    check('NRP teks 00123456 dipertahankan', nr('00123456', false) === '00123456')
    check('NRP sel angka < 8 digit → galat (nol depan hilang)', nr('123456', true) === 'galat')
    check('NIP sel angka 18 digit → galat (presisi hilang)', nr('198703152011011001', true) === 'galat')
    check('NIP teks 18 digit → sah', nr('198703152011011001', false) === '198703152011011001')

    log('\n1. Pembaca XLSX')
    const ss =
      '<?xml version="1.0"?><sst><si/><si><t>NAMA</t></si><si><r><t>NR</t></r><r><t>P</t></r><rPh><t>x</t></rPh></si><si><t>PANGKAT</t></si><si><t>Uji Mentah</t></si></sst>'
    const sheet =
      '<worksheet><sheetData><row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3" t="s"><v>2</v></c><c r="C3" t="s"><v>3</v></c><c r="D3" t="inlineStr"><is><t>TMT KGB</t></is></c></row>' +
      `<row r="4"><c r="A4" t="s"><v>4</v></c><c r="B4" t="str"><f>CONCAT("992733","801")</f><v>${PREFIX}801</v></c><c r="C4" t="inlineStr"><is><t>BRIPDA</t></is></c><c r="D4"><v>35000</v></c><c r="E4" t="s"><v>0</v></c></row></sheetData></worksheet>`
    const mentah = zipMentah([
      [
        'xl/workbook.xml',
        '<workbook><workbookPr date1904="1"/><sheets><sheet name="Lain" sheetId="1" r:id="rId1"/><sheet name="DATA KGB DAN SL" sheetId="2" r:id="rId2"/></sheets></workbook>',
      ],
      [
        'xl/_rels/workbook.xml.rels',
        '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
      ],
      ['xl/sharedStrings.xml', ss],
      ['xl/worksheets/sheet1.xml', '<worksheet><sheetData/></worksheet>'],
      ['xl/worksheets/sheet2.xml', sheet],
    ])
    const bm = bacaXlsx(mentah, { sheet: 'data kgb dan sl' })
    check(
      'sheet dipilih berdasarkan nama (bukan sheet pertama), date1904 terbaca',
      bm.sheet === 'DATA KGB DAN SL' && bm.date1904 === true,
    )
    check(
      '<si/> tidak menggeser indeks; teks kaya <r>; fonetik dibuang',
      bm.rows.get(3).get(1).v === 'NAMA' &&
        bm.rows.get(3).get(2).v === 'NRP' &&
        bm.rows.get(4).get(1).v === 'Uji Mentah',
      JSON.stringify([...bm.rows.get(3).values()]),
    )
    check('sel str memakai nilai cache (rumus tidak dievaluasi)', bm.rows.get(4).get(2).v === `${PREFIX}801`)
    const pm = await pratinjau(op, mentah)
    check(
      'pratinjau berkas mentah: judul di baris 3, date1904 → TMT KGB 1999-10-29, 1 baru',
      pm.status === 200 && pm.body.ringkasan.baru === 1 && pm.body.sheet === 'DATA KGB DAN SL',
      short(pm),
    )
    const salahSheet = await pratinjau(op, berkas([baris(1, `${PREFIX}901`)], { sheet: 'Personel' }))
    check(
      'sheet tidak ditemukan → 400 + daftar sheet',
      salahSheet.status === 400 &&
        salahSheet.body?.error === 'sheet_tidak_ditemukan' &&
        salahSheet.body.sheets?.includes('Personel'),
      short(salahSheet),
    )
    check(
      '?sheet= memilih sheet lain',
      (await pratinjau(op, berkas([baris(1, `${PREFIX}901`)], { sheet: 'Personel' }), '&sheet=Personel')).body
        ?.ringkasan?.baru === 1,
    )
    check(
      'kolom wajib hilang → 400',
      (await pratinjau(op, berkas([['x']], { judul: ['NAMA', 'NRP'] }))).body?.error === 'kolom_wajib_hilang',
    )
    check(
      'judul ganda → 400 kolom_ganda',
      (await pratinjau(op, berkas([], { judul: ['NAMA', 'NRP', 'PANGKAT', 'NRP/NIP'] }))).body?.error === 'kolom_ganda',
    )
    check(
      'judul di baris ke-3 (baris kop) dikenali',
      (await pratinjau(op, berkas([baris(1, `${PREFIX}901`)], { awal: [['DAFTAR PERSONEL'], []] }))).body?.ringkasan
        ?.baru === 1,
    )
    check(
      'bukan xlsx → 400 bukan_xlsx',
      (await pratinjau(op, Buffer.from('PK\u0003\u0004bukan zip'))).body?.error === 'bukan_xlsx',
    )
    check('nama berkas bukan .xlsx → 400', (await kirim(op, 'mode=pratinjau', berkas([]), 'data.csv')).status === 400)

    log('\n2. Hak (K1)')
    const cap = async (a) => (await call(a, 'GET', `${PER}/capabilities`)).body
    check(
      'op/staf/Kasubbag canImport, Kabag tidak',
      (await cap(op)).canImport &&
        (await cap(staf)).canImport &&
        (await cap(ka)).canImport &&
        !(await cap(kabag)).canImport,
    )
    check('Kabag pratinjau → 403', (await pratinjau(kabag, berkas([baris(1, `${PREFIX}902`)]))).status === 403)
    check('Kabag unduh contoh → 403', (await call(kabag, 'GET', `${IMPOR}/contoh`)).status === 403)
    check(
      'query asing → 400; mode salah → 400',
      (await kirim(op, 'mode=pratinjau&x=1', berkas([]))).status === 400 &&
        (await kirim(op, 'mode=hapus', berkas([]))).status === 400,
    )
    check('simpan tanpa sidik/harap → 400', (await kirim(op, 'mode=simpan', berkas([]))).status === 400)

    log('\n3. Pratinjau tidak menulis DB')
    const rows = Array.from({ length: 30 }, (_, i) => baris(i + 1, `${PREFIX}${String(i + 1).padStart(3, '0')}`))
    rows[5][JUDUL.indexOf('PANGKAT')] = 'PENATA/III/C'
    rows[5][JUDUL.indexOf('PANGKAT PERTAMA')] = 'PENGATUR/II/C'
    rows[5][JUDUL.indexOf('TANDA POLWAN / PNS WANITA')] = 'PNS WANITA'
    rows[5][JUDUL.indexOf('NRP')] = NIP6 // R5H37 K6: kolom campur, PNS -> NIP
    rows[6][JUDUL.indexOf('TMT PKT PERTAMA')] = '0313-01-17'
    rows[7][JUDUL.indexOf('AGAMA')] = 'CERAI'
    rows[8][JUDUL.indexOf('NRP')] = `${PREFIX}001`
    rows[9][JUDUL.indexOf('JABATAN')] = `${MASTER}Pamin \r\n Urkeu`
    const f1 = berkas(rows)
    const h0 = await hitung()
    const p1 = await pratinjau(staf, f1)
    const h1 = await hitung()
    // R5H56 K9: agama tak dikenal (CERAI) bukan lagi galat — baris masuk, agama dilewati, dilaporkan sebagai peringatan.
    check(
      'pratinjau 200: 27 baru, 3 galat (tanggal, NRP ganda ×2), 1 peringatan agama',
      p1.status === 200 &&
        p1.body.ringkasan.baru === 27 &&
        p1.body.ringkasan.galat === 3 &&
        p1.body.ringkasan.peringatan === 1,
      JSON.stringify(p1.body?.ringkasan),
    )
    check(
      'R5H56: peringatan agama di baris 9 tanpa nilai',
      p1.body.peringatan?.length === 1 &&
        p1.body.peringatan[0].baris === 9 &&
        p1.body.peringatan[0].kode === 'pilihan_tidak_dikenal' &&
        p1.body.peringatan[0].kolom === 'AGAMA' &&
        !JSON.stringify(p1.body.peringatan).includes('CERAI'),
      JSON.stringify(p1.body?.peringatan),
    )
    check(
      'pratinjau tidak menulis personel/master/audit',
      h0.p === h1.p && h0.o === h1.o && h0.a === h1.a,
      JSON.stringify([h0, h1]),
    )
    const kodeGalat = Object.fromEntries((p1.body.galat ?? []).map((g) => [g.baris, g.kode]))
    check(
      'galat bernomor baris Excel',
      kodeGalat[8] === 'tanggal_tidak_sah' &&
        kodeGalat[9] === undefined &&
        kodeGalat[2] === 'nrp_ganda' &&
        kodeGalat[10] === 'nrp_ganda',
      JSON.stringify(kodeGalat),
    )
    check(
      'master baru dilaporkan (baris baru di sel dirapatkan)',
      p1.body.masterBaru.jabatan.includes(`${MASTER}Pamin Urkeu`) &&
        p1.body.masterBaru.bagian.includes(`${MASTER}Bagian Satu`),
      JSON.stringify(p1.body.masterBaru),
    )
    check(
      'kolom NO/TAHUN DIKPOL/LAMA DINAS diabaikan; TANGGAL LAHIR opsional hilang',
      ['NO', 'TAHUN DIKPOL', 'LAMA DINAS'].every((j) => p1.body.kolom.diabaikan.includes(j)) &&
        p1.body.kolom.opsionalHilang.includes('tanggalLahir'),
    )

    log('\n4. Simpan = pratinjau, idempoten (K5/K6)')
    const s1 = await simpan(staf, f1, p1.body)
    check(
      'simpan → 200, angka sama dengan pratinjau',
      s1.status === 200 &&
        s1.body.baru === 27 &&
        s1.body.galat === 3 &&
        s1.body.peringatan === 1 &&
        s1.body.masterBaru.jabatan >= 2,
      short(s1),
    )
    const pnsRow = (
      await sql.query(
        `SELECT jenis,pangkat,pangkat_pertama,tanda,status,tanggal_pensiun,tmt_kgb::text,kgb,nrp FROM sdl_sumda_personel WHERE nip=$1`,
        [NIP6],
      )
    ).rows[0]
    check(
      'PNS (kolom campur → NIP, R5H37): jenis PNS, golongan III/c, pangkat pertama II/c, tanda PNS Wanita',
      pnsRow?.jenis === 'PNS' &&
        pnsRow.pangkat === 'III/c' &&
        pnsRow.pangkat_pertama === 'II/c' &&
        pnsRow.tanda === 'PNS Wanita' &&
        pnsRow.nrp === null,
      JSON.stringify(pnsRow),
    )
    check(
      'baru: status Aktif, tanggal pensiun kosong (K19/K31), TMT KGB serial → 2027-12-01',
      pnsRow?.status === 'Aktif' &&
        pnsRow.tanggal_pensiun === null &&
        pnsRow.tmt_kgb === '2027-12-01' &&
        pnsRow.kgb === '8',
    )
    const p2 = await pratinjau(op, f1)
    const agama8 = (await sql.query('SELECT agama FROM sdl_sumda_personel WHERE nrp=$1', [`${PREFIX}008`])).rows[0]
    check('R5H56: baris agama tak dikenal tersimpan dengan agama kosong', agama8?.agama === '', JSON.stringify(agama8))
    check(
      'impor ulang berkas sama → 27 sama, 0 baru/berubah',
      p2.body?.ringkasan?.sama === 27 && p2.body.ringkasan.baru === 0 && p2.body.ringkasan.berubah === 0,
      JSON.stringify(p2.body?.ringkasan),
    )
    check('simpan ulang idempoten', (await simpan(op, f1, p2.body)).body?.sama === 27)

    log('\n5. Berubah, sel kosong (K30), status tidak disentuh (K19), terarsip')
    const id3 = (await sql.query(`SELECT id::text, version FROM sdl_sumda_personel WHERE nrp=$1`, [`${PREFIX}003`]))
      .rows[0]
    await sql.query(
      "UPDATE sdl_sumda_personel SET status='Tidak aktif', tanggal_lahir='1990-05-05' WHERE id=$1::uuid",
      [id3.id],
    )
    const id4 = (await sql.query(`SELECT id::text, version FROM sdl_sumda_personel WHERE nrp=$1`, [`${PREFIX}004`]))
      .rows[0]
    await call(ka, 'DELETE', `${PER}/${id4.id}?version=${id4.version}`)
    const ubah = rows.slice(0, 5).map((r) => [...r])
    ubah[2][JUDUL.indexOf('NIVELERING')] = 'IVA'
    ubah[2][JUDUL.indexOf('DIKUM')] = '' // sel kosong tidak menghapus
    const judulLahir = [...JUDUL, 'TANGGAL LAHIR']
    // 001 tidak pernah tersimpan (NRP ganda di berkas pertama) -> baru; 002 mendapat tanggal lahir -> berubah.
    const f2 = berkas(
      ubah.map((r, i) => [...r, i <= 1 ? '17/08/1995' : '']),
      { judul: judulLahir },
    )
    const p3 = await pratinjau(op, f2)
    check(
      'pratinjau: 001 baru, 002 berubah (tanggal lahir), 003 berubah, 005 sama, 004 terarsip → galat',
      p3.body?.ringkasan?.baru === 1 &&
        p3.body.ringkasan.berubah === 2 &&
        p3.body.ringkasan.sama === 1 &&
        p3.body.galat.some((g) => g.nrp === `${PREFIX}004` && g.kode === 'nrp_terarsip'),
      JSON.stringify(p3.body?.ringkasan),
    )
    const ch3 = p3.body.perubahan.find((x) => x.nrp === `${PREFIX}003`)
    check(
      'perubahan 003 hanya nivelering (dikum kosong tidak menghapus)',
      ch3?.kolom.length === 1 &&
        ch3.kolom[0].kolom === 'nivelering' &&
        ch3.kolom[0].lama === 'IVB' &&
        ch3.kolom[0].baru === 'IVA',
      JSON.stringify(ch3),
    )
    const s3 = await simpan(op, f2, p3.body)
    const r3 = (
      await sql.query(
        `SELECT status, nivelering, dikum, tanggal_lahir::text, version FROM sdl_sumda_personel WHERE id=$1::uuid`,
        [id3.id],
      )
    ).rows[0]
    check(
      '003: status Tidak aktif tetap, dikum tetap SMA, tanggal lahir tetap, versi +1',
      s3.status === 200 &&
        r3.status === 'Tidak aktif' &&
        r3.nivelering === 'IVA' &&
        r3.dikum === 'SMA' &&
        r3.tanggal_lahir === '1990-05-05' &&
        r3.version === id3.version + 1,
      JSON.stringify(r3),
    )
    check(
      '001 baru & 002 berubah: tanggal lahir dari kolom opsional (K3)',
      (
        await sql.query(
          `SELECT string_agg(tanggal_lahir::text, ',' ORDER BY nrp) AS t FROM sdl_sumda_personel WHERE nrp IN ($1,$2)`,
          [`${PREFIX}001`, `${PREFIX}002`],
        )
      ).rows[0].t === '1995-08-17,1995-08-17',
    )
    const pensiunDua = async () =>
      (
        await sql.query(
          `SELECT string_agg(tanggal_pensiun::text, ',' ORDER BY nrp) AS t FROM sdl_sumda_personel WHERE nrp IN ($1,$2)`,
          [`${PREFIX}001`, `${PREFIX}002`],
        )
      ).rows[0].t
    check(
      'K32: tanggal pensiun otomatis = lahir + 60 (baru & pensiun kosong)',
      (await pensiunDua()) === '2055-08-17,2055-08-17',
    )
    check(
      'K32: personel tanpa tanggal lahir di berkas tetap tanpa tanggal pensiun',
      r3.tanggal_lahir === '1990-05-05' &&
        (await sql.query('SELECT tanggal_pensiun FROM sdl_sumda_personel WHERE id=$1::uuid', [id3.id])).rows[0]
          .tanggal_pensiun === null,
    )
    // Koreksi manual (mis. sesuai SK) bertahan selama tanggal lahir di berkas tidak berubah.
    await sql.query(`UPDATE sdl_sumda_personel SET tanggal_pensiun='2056-01-01' WHERE nrp=$1`, [`${PREFIX}002`])
    const pK = await pratinjau(op, f2)
    await simpan(op, f2, pK.body)
    check(
      'K32: impor ulang dengan tanggal lahir sama tidak menimpa koreksi manual',
      (await pensiunDua()) === '2055-08-17,2056-01-01' && pK.body?.ringkasan?.berubah === 0,
      JSON.stringify(pK.body?.ringkasan),
    )
    const f2b = berkas(
      ubah.map((r, i) => [...r, i === 1 ? '01/02/1996' : i === 0 ? '17/08/1995' : '']),
      { judul: judulLahir },
    )
    const pL = await pratinjau(op, f2b)
    await simpan(op, f2b, pL.body)
    check(
      'K32: tanggal lahir berubah → tanggal pensiun dihitung ulang (lahir + 60)',
      (await pensiunDua()) === '2055-08-17,2056-02-01',
    )

    log('\n6. Sidik & pratinjau kedaluwarsa (K6/K38) — atomik')
    const f3 = berkas([baris(1, `${PREFIX}101`), baris(2, `${PREFIX}102`)])
    const p4 = await pratinjau(op, f3)
    check(
      'berkas berbeda dari pratinjau → 409 berkas_berubah',
      (await simpan(op, berkas([baris(1, `${PREFIX}101`)]), p4.body)).body?.error === 'berkas_berubah',
    )
    await sql.query(
      `INSERT INTO sdl_sumda_personel(nrp,nama,jenis,status,tanggal_pensiun,created_by,updated_by) VALUES($1,'Uji Sela Waktu','Polri','Aktif','2040-01-01',$2,$2)`,
      [`${PREFIX}102`, ka.id],
    )
    const hA = await hitung()
    const kd = await simpan(op, f3, p4.body)
    const hB = await hitung()
    check(
      'data berubah di antara pratinjau dan simpan → 409 pratinjau_kedaluwarsa',
      kd.body?.error === 'pratinjau_kedaluwarsa',
      short(kd),
    )
    check(
      '… dan tidak ada yang tersimpan (atomik)',
      hA.p === hB.p &&
        hA.o === hB.o &&
        hA.a === hB.a &&
        (await sql.query('SELECT count(*)::int AS n FROM sdl_sumda_personel WHERE nrp=$1', [`${PREFIX}101`])).rows[0]
          .n === 0,
    )

    log('\n7. Batas (K7)')
    const besar = berkas(Array.from({ length: 5001 }, (_, i) => baris(i + 1, `${PREFIX}${10000 + i}`)))
    check('5.001 baris → 413 terlalu_banyak', (await pratinjau(op, besar)).status === 413)
    check(
      'berkas > 5 MB → 413',
      (await pratinjau(op, Buffer.concat([berkas([]), Buffer.alloc(5 << 20)]))).status === 413,
    )

    log('\n8. Detail, daftar, ekspor (K12/K40)')
    const id1 = (await sql.query('SELECT id::text FROM sdl_sumda_personel WHERE nrp=$1', [`${PREFIX}001`])).rows[0].id
    const det = (await call(staf, 'GET', `${PER}/${id1}`)).body.item
    check(
      'detail memuat K12 + turunan (tahunDikpol, lamaDinas, saran pensiun)',
      det.tanggalLahir === '1995-08-17' &&
        det.agama === 'Islam' &&
        det.statusPernikahan === 'Menikah' &&
        det.sl8 === 'Ada' &&
        det.tahunDikpol === 2015 &&
        typeof det.lamaDinas === 'number' &&
        det.saranTanggalPensiun === '2055-08-17' &&
        det.tanggalPensiun === '2055-08-17' &&
        det.pangkatPertama === 'BRIPDA',
      JSON.stringify(det).slice(0, 300),
    )
    check(
      'detail tetap memuat riwayat kesejahteraan & kinerja (K14: data tidak dihapus)',
      Array.isArray(det.riwayatKesejahteraan) && Array.isArray(det.kinerja),
    )
    const daftar = (await call(staf, 'GET', `${PER}?q=${encodeURIComponent(PREFIX)}&size=100`)).body
    check(
      'daftar tanpa data pribadi (tanggal lahir/agama/pernikahan) dan tanpa catatan',
      daftar.items.length > 0 &&
        daftar.items.every(
          (x) => !('tanggalLahir' in x) && !('agama' in x) && !('statusPernikahan' in x) && !('catatan' in x),
        ),
    )
    check(
      'filter K17: nivelering & dikum',
      (await call(staf, 'GET', `${PER}?q=${encodeURIComponent(PREFIX)}&nivelering=IVA&size=100`)).body.total === 1 &&
        (await call(staf, 'GET', `${PER}?q=${encodeURIComponent(PREFIX)}&dikum=SMA&jenis=PNS&size=100`)).body.total ===
          1,
    )
    const csv = (await call(ka, 'GET', '/api/v1/subbagsumda/laporan/ekspor/personel')).bytes.toString('utf8')
    check(
      'ekspor personel: kolom notulen, tanpa tanggal lahir/agama/pernikahan',
      csv.includes('"Nivelering"') &&
        csv.includes('"Bagian"') &&
        !/Tanggal lahir|Agama|pernikahan|1995-08-17/i.test(csv),
    )

    log('\n9. Master Jabatan/Bagian (K26/K27/K28)')
    const opsi = (await call(staf, 'GET', `${PER}/opsi`)).body
    check(
      'GET /opsi memuat master baru dari impor',
      opsi.jabatan.some((x) => x.name === `${MASTER}Pamin Urkeu` && /^JB[0-9A-F]{12}$/.test(x.code)) &&
        opsi.usiaPensiun === 60,
    )
    check(
      'Kabag POST opsi → 403',
      (await call(kabag, 'POST', `${PER}/opsi/bagian`, { name: `${MASTER}Kabag` })).status === 403,
    )
    const ob = await call(op, 'POST', `${PER}/opsi/bagian`, { name: `${MASTER}Bagian  Dua` })
    check(
      'op tambah bagian → 201 (spasi dirapatkan)',
      ob.status === 201 && ob.body.item.name === `${MASTER}Bagian Dua`,
      short(ob),
    )
    check(
      'nama ganda (beda huruf) → 409 duplicate',
      (await call(op, 'POST', `${PER}/opsi/bagian`, { name: `${MASTER}bagian dua` })).status === 409,
    )
    check(
      'ganti nama → 200',
      (await call(op, 'PATCH', `${PER}/opsi/bagian/${ob.body.item.code}`, { name: `${MASTER}Bagian Dua Baru` }))
        .status === 200,
    )
    check(
      'hapus yang tidak dipakai → 200',
      (await call(op, 'DELETE', `${PER}/opsi/bagian/${ob.body.item.code}`)).status === 200,
    )
    const dipakai = opsi.bagian.find((x) => x.name === `${MASTER}Bagian Satu`)
    check(
      'hapus yang dipakai personel → 409 code_in_use',
      (await call(op, 'DELETE', `${PER}/opsi/bagian/${dipakai.code}`)).body?.error === 'code_in_use',
    )
    check('set tak dikenal → 400', (await call(op, 'POST', `${PER}/opsi/pangkat`, { name: 'X Y' })).status === 400)

    log('\n9b. Tanggal pensiun dari tanggal lahir lewat formulir (K32, pemilik 2026-12-03)')
    const fA = await call(op, 'POST', PER, {
      nrp: `${PREFIX}911`,
      nama: 'Uji Form Lahir',
      jenis: 'Polri',
      status: 'Aktif',
      tanggalLahir: '1968-02-29',
    })
    check(
      'POST tanpa tanggal pensiun + lahir 29 Feb 1968 → pensiun 29 Feb 2028 (tepat 60 tahun)',
      fA.status === 201 && fA.body?.item?.tanggalPensiun === '2028-02-29',
      short(fA),
    )
    const fB = await call(op, 'POST', PER, {
      nrp: `${PREFIX}912`,
      nama: 'Uji Form Koreksi',
      jenis: 'Polri',
      status: 'Aktif',
      tanggalLahir: '1970-03-10',
      tanggalPensiun: '2030-04-01',
    })
    check(
      'POST dengan tanggal pensiun koreksi → nilai koreksi dipakai',
      fB.status === 201 && fB.body?.item?.tanggalPensiun === '2030-04-01',
      short(fB),
    )
    check(
      'POST Aktif tanpa lahir dan tanpa pensiun → 400 (K1 tetap)',
      (await call(op, 'POST', PER, { nrp: `${PREFIX}913`, nama: 'Uji Form Kosong', jenis: 'Polri', status: 'Aktif' }))
        .status === 400,
    )

    log('\n10. Contoh format & konversi 075')
    const ct = await call(op, 'GET', `${IMPOR}/contoh`)
    const bc = bacaXlsx(ct.bytes, { sheet: 'DATA KGB DAN SL' })
    check(
      'contoh .xlsx: sheet DATA KGB DAN SL + Petunjuk, judul memuat NAMA/NRP/PANGKAT/TANGGAL LAHIR',
      ct.status === 200 &&
        bc.sheets.includes('Petunjuk') &&
        ['NAMA', 'NRP', 'PANGKAT', 'TANGGAL LAHIR'].every((j) => [...bc.rows.get(1).values()].some((c) => c.v === j)),
    )
    const kv = (
      await sql.query(`SELECT (SELECT count(*) FROM sdl_sumda_personel WHERE status NOT IN ('Aktif','Tidak aktif'))::int AS lama,
      (SELECT convalidated FROM pg_constraint WHERE conname='sdl_sumda_personel_status_check') AS valid,
      (SELECT indexdef FROM pg_indexes WHERE indexname='sdl_sumda_personel_pensiun_idx') AS idx`)
    ).rows[0]
    check(
      '075: tidak ada status lama, CHECK tervalidasi, indeks pensiun hanya Aktif',
      kv.lama === 0 && kv.valid === true && /status\)::text = 'Aktif'/.test(kv.idx) && !kv.idx.includes('MPP'),
      JSON.stringify(kv),
    )
    let galat = ''
    try {
      await sql.query("UPDATE sdl_sumda_personel SET status='MPP' WHERE id=$1::uuid", [id1])
    } catch (e) {
      galat = e.code
    }
    check('CHECK menolak status lama MPP (23514)', galat === '23514', galat)

    log('\n11. Audit tanpa PII (K20/K39)')
    const ev = (
      await sql.query(
        `SELECT event_key, metadata::text AS m FROM sdl_audit_events WHERE created_at >= $1 AND event_key LIKE 'subbagsumda.personel.%'`,
        [mulai],
      )
    ).rows
    const keys = new Set(ev.map((e) => e.event_key))
    check(
      'event impor, impor_create, impor_update, opsi.* tercatat',
      ['impor', 'impor_create', 'impor_update', 'opsi.create', 'opsi.update', 'opsi.delete'].every((k) =>
        keys.has(`subbagsumda.personel.${k}`),
      ),
      [...keys].join(','),
    )
    check(
      'metadata tanpa NRP, nama, nilai, atau tanggal',
      ev.every(
        (e) => !e.m.includes(PREFIX) && !e.m.includes('Uji') && !e.m.includes(MASTER) && !/\d{4}-\d{2}-\d{2}/.test(e.m),
      ),
    )
    const imp = ev.filter((e) => e.event_key === 'subbagsumda.personel.impor').map((e) => JSON.parse(e.m))
    // R5H56 (aditif): + jumlah peringatan.
    check(
      'event impor {baru,berubah,sama,galat,baris,peringatan}',
      imp.length >= 3 && imp.every((m) => Object.keys(m).sort().join() === 'baris,baru,berubah,galat,peringatan,sama'),
    )
    const akt = (await call(kabag, 'GET', '/api/v1/subbagsumda/dashboard')).body.aktivitas
    check(
      'Aktivitas terakhir tidak dibanjiri impor_create (K39)',
      !akt.some((a) => a.jenis.startsWith('personel.impor_')),
      JSON.stringify(akt.map((a) => a.jenis)),
    )
  } finally {
    await bersihkan()
    await hapusTambahan(sql, potret)
    await db.revokeMintedSessions().catch(() => {})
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
