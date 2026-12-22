import { readFile } from 'node:fs/promises'

import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { bacaXlsx } from '../src/http/xlsx-baca.js'
import { buildXlsx } from '../src/http/xlsx.js'
import { tahapPajakSql, tahapServisSql } from '../src/modules/subbagsumda/kendaraan-nilai.js'
import { hariDari } from '../src/modules/subbagsumda/umum.js'
import { hapusPilihanBaru, potretSet, siapkanPilihan } from './sumda-master-uji.js'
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
const V = '/api/v1/subbagsumda/kendaraan'
const PER = '/api/v1/subbagsumda/personel'
const LAP = '/api/v1/subbagsumda/laporan'
const RANGKA = 'UJIR5H46'
const NOMOR = awalanUji('46')
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n',
  'latin1',
)
const PDF_TERKUNCI = Buffer.from(
  PDF.toString('latin1').replace('trailer <<', 'trailer <</Encrypt <</Filter /Standard /V 1 /R 2>> '),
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
const multipart = (a, path, parts) => call(a, 'POST', path, undefined, { multipart: parts })
const berkasPdf = (bytes = PDF, filename = 'dokumen.pdf') => ({
  name: 'file',
  filename,
  contentType: 'application/pdf',
  bytes,
})
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 200)}`
const tambah = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

/** Berkas DATA R4 sintetis: judul dua baris + baris penomoran (T21). */
function berkasR4(baris, { tambahanJudul = [] } = {}) {
  const j1 = [
    'NO',
    'GOLONGAN KENDARAAN',
    '',
    'NO. POL.',
    'NOMOR MESIN',
    'NOMOR RANGKA',
    'THN',
    'CC',
    'KEADAAN',
    '',
    '',
    'RANJEN',
    '',
    'PEMEGANG LAMA',
    'PEMEGANG SEKARANG',
    'SUBSATKER',
    ...tambahanJudul,
  ]
  const j2 = [
    '',
    'JENIS',
    'MERK',
    'DINAS',
    '',
    '',
    '',
    '',
    'BB',
    'RR',
    'RB',
    'PERTAMAX',
    'SOLAR',
    '',
    '',
    '',
    ...tambahanJudul.map(() => ''),
  ]
  return buildXlsx([{ name: 'Sheet1', rows: [j1, j2, j1.map((_, i) => i + 1), ...baris] }])
}

async function bersihkan() {
  const kids = (
    await sql.query(`SELECT id::text FROM sdl_sumda_kendaraan WHERE nomor_rangka LIKE '${RANGKA}%'`)
  ).rows.map((r) => r.id)
  const pids = (await sql.query(`SELECT id::text FROM sdl_sumda_personel WHERE ${sqlNomorUji(NOMOR)}`)).rows.map(
    (r) => r.id,
  )
  // Entri koreksi wajib menunjuk entri lain (CHECK 089), jadi dihapus satu per satu dari yang terbaru (FK RESTRICT).
  const entri = (
    await sql.query(
      'SELECT id::text FROM sdl_sumda_kendaraan_pemegang WHERE kendaraan_id = ANY($1::uuid[]) ORDER BY urutan DESC',
      [kids],
    )
  ).rows
  for (const e of entri) await sql.query('DELETE FROM sdl_sumda_kendaraan_pemegang WHERE id=$1::uuid', [e.id])
  await sql.query('UPDATE sdl_sumda_kendaraan_servis SET koreksi_dari=NULL WHERE kendaraan_id = ANY($1::uuid[])', [
    kids,
  ])
  await sql.query('DELETE FROM sdl_sumda_kendaraan_servis WHERE kendaraan_id = ANY($1::uuid[])', [kids])
  await sql.query('DELETE FROM sdl_sumda_kendaraan_lampiran WHERE kendaraan_id = ANY($1::uuid[])', [kids])
  await sql.query('DELETE FROM sdl_sumda_kendaraan_riwayat WHERE kendaraan_id = ANY($1::uuid[])', [kids])
  await sql.query('DELETE FROM sdl_sumda_kendaraan WHERE id = ANY($1::uuid[])', [kids])
  // Audit impor memakai sidik berkas sebagai subject_id; audit rekap 'rekap'. Yang dibuat skrip ini ditandai lewat waktu mulai.
  await sql.query(
    `DELETE FROM sdl_audit_events WHERE (subject_type='subbagsumda.kendaraan' AND subject_id = ANY($1::text[]))
    OR (subject_type='subbagsumda.personel' AND subject_id = ANY($2::text[]))`,
    [kids, pids],
  )
  await sql.query('DELETE FROM sdl_sumda_pensiun_tinjau WHERE personel_id = ANY($1::uuid[])', [pids])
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
  const mulai = (await sql.query('SELECT now() AS t')).rows[0].t
  await bersihkan()
  // R5H57: Jenis wajib dari daftar Superadmin; impor uji menambah JEEP/BUS/… → dihapus lagi di akhir bila tidak dipakai.
  const potretJenis = await potretSet(sql, 'sumda-jenis-kendaraan')
  await siapkanPilihan(sql, 'sumda-jenis-kendaraan', 'JK', ['SEDAN'])
  const hari = (await sql.query("SELECT ((now() AT TIME ZONE 'Asia/Jakarta')::date)::text AS d")).rows[0].d

  let urut = 0
  const isi = (extra = {}) => {
    const s = String(++urut).padStart(3, '0')
    return {
      golongan: 'R4',
      jenis: 'Sedan',
      merekTipe: 'Uji Verify',
      nopolDinas: `UJI ${s}-46`,
      nomorMesin: `MSN46${s}`,
      nomorRangka: `${RANGKA}${s}`,
      tahun: 2020,
      cc: 2000,
      kondisi: 'Baik',
      bbm: 'PERTAMAX',
      kodeBarang: '',
      nup: null,
      subsatker: 'Dit Uji',
      luarSatker: false,
      tanggalPajak: '',
      tanggalStnk: '',
      jadwalServis: '',
      catatan: '',
      pemegangPersonelId: null,
      pemegangTeks: 'Pemegang Uji',
      pemegangJabatan: '',
      ...extra,
    }
  }
  /** Isian PATCH dari item tersimpan (pemegang dikirim sama → boleh). */
  const dariItem = (it, extra = {}) => ({
    golongan: it.golongan,
    jenis: it.jenis,
    merekTipe: it.merekTipe,
    nopolDinas: it.nopolDinas,
    nomorMesin: it.nomorMesin,
    nomorRangka: it.nomorRangka,
    tahun: it.tahun,
    cc: it.cc,
    kondisi: it.kondisi,
    bbm: it.bbm,
    kodeBarang: it.kodeBarang,
    nup: it.nup,
    subsatker: it.subsatker,
    luarSatker: it.luarSatker,
    tanggalPajak: it.tanggalPajak,
    tanggalStnk: it.tanggalStnk,
    jadwalServis: it.jadwalServis,
    catatan: it.catatan,
    pemegangPersonelId: it.pemegang?.personelId ?? null,
    pemegangTeks: it.pemegang?.teks ?? '',
    pemegangJabatan: it.pemegang?.jabatan ?? '',
    version: it.version,
    ...extra,
  })
  const buat = async (a, extra = {}) => {
    const r = await call(a, 'POST', V, isi(extra))
    if (r.status !== 201) throw new Error(`buat kendaraan: ${short(r)}`)
    return r.body.item
  }
  const lihat = async (a, id) => (await call(a, 'GET', `${V}/${id}`)).body
  const aksi = (a, it, act, extra = {}) =>
    call(a, 'POST', `${V}/${it.id}/aksi`, { aksi: act, catatan: '', version: it.version, ...extra })
  const serah = (a, it, data = {}, file = berkasPdf(PDF, 'ba-serah.pdf')) =>
    multipart(a, `${V}/${it.id}/serah-terima`, [
      {
        name: 'data',
        value: JSON.stringify({ tanggal: hari, pemegangTeks: 'Pemegang Baru Uji', version: it.version, ...data }),
      },
      ...(file ? [file] : []),
    ])
  const unggah = (a, it, jenis, bytes = PDF, filename = 'lampiran.pdf') =>
    multipart(a, `${V}/${it.id}/lampiran`, [{ name: 'jenis', value: jenis }, berkasPdf(bytes, filename)])
  const servis = (a, it, extra = {}) =>
    call(a, 'POST', `${V}/${it.id}/servis`, {
      tanggal: hari,
      jenis: 'PERBAIKAN',
      uraian: 'Servis uji',
      pelaksana: '',
      km: null,
      kondisi: 'Baik',
      jadwalBerikutnya: '',
      version: it.version,
      ...extra,
    })
  let nPer = 0
  const personel = async (extra = {}) => {
    const s = String(++nPer).padStart(2, '0')
    const r = await call(ka, 'POST', PER, {
      nrp: nrpUji(NOMOR, s),
      nama: `Uji Kendaraan ${s}`,
      jenis: 'Polri',
      pangkat: '',
      jabatan: '',
      bagian: '',
      tmtPangkatPertama: '',
      tanggalPensiun: '2060-01-01',
      status: 'Aktif',
      ...extra,
    })
    if (r.status !== 201) throw new Error(`buat personel ${s}: ${short(r)}`)
    return r.body.item
  }

  try {
    log('\nA. Hak (K1–K4) dan validasi strict')
    const cap = {}
    for (const a of [op, staf, ka, kabag, binfung]) cap[a.username] = (await call(a, 'GET', `${V}/capabilities`)).body
    const c = (u) => JSON.stringify(cap[u])
    check(
      'op/staf: baca + kelola, tanpa setuju',
      ['op-subbagsumda', 'staf-subbagsumda'].every(
        (u) => c(u) === '{"canRead":true,"canManage":true,"canApprove":false}',
      ),
      c('op-subbagsumda'),
    )
    check(
      'Kasubbag: semua',
      c('kasubbagsumda') === '{"canRead":true,"canManage":true,"canApprove":true}',
      c('kasubbagsumda'),
    )
    check(
      'Kabagrenmin: baca saja',
      c('kabagrenmin') === '{"canRead":true,"canManage":false,"canApprove":false}',
      c('kabagrenmin'),
    )
    check(
      'akun Binfung: semua false + GET 403',
      c('op-subbagbinfung') === '{"canRead":false,"canManage":false,"canApprove":false}' &&
        (await call(binfung, 'GET', V)).status === 403,
      c('op-subbagbinfung'),
    )
    check('Superadmin GET → 403', (await call(await actorFor('superadmin'), 'GET', V)).status === 403)
    check('Kabag tambah → 403', (await call(kabag, 'POST', V, isi())).status === 403)
    const asing = await call(op, 'POST', V, { ...isi(), x: 1 })
    check('kunci asing → 400 invalid_body', asing.status === 400 && asing.body?.error === 'invalid_body', short(asing))

    log('\nB. Identitas (K7, R3)')
    const b1 = await buat(op, { nopolDinas: '1 - 16', kodeBarang: '9946000001', nup: 1 })
    check(
      'nopol "1 - 16" tersimpan apa adanya (spasi diringkas)',
      b1.nopolDinas === '1 - 16' && b1.nomorRangka.startsWith(RANGKA),
      JSON.stringify(b1.nopolDinas),
    )
    const g1 = await call(
      op,
      'POST',
      V,
      isi({ nomorRangka: ` ${b1.nomorRangka.toLowerCase().replace('ujir5h46', 'ujir5 h46')} ` }),
    )
    check(
      'nomor rangka beda spasi/huruf → 409 nomor_rangka_ganda',
      g1.status === 409 && g1.body?.error === 'nomor_rangka_ganda',
      short(g1),
    )
    const g2 = await call(op, 'POST', V, isi({ nopolDinas: '1-16' }))
    check(
      'nopol "1-16" lawan "1 - 16" → 409 nopol_ganda',
      g2.status === 409 && g2.body?.error === 'nopol_ganda',
      short(g2),
    )
    const g3 = await call(op, 'POST', V, isi({ kodeBarang: '9946000001', nup: 1 }))
    check(
      'Kode Barang + NUP ganda → 409 kode_nup_ganda',
      g3.status === 409 && g3.body?.error === 'kode_nup_ganda',
      short(g3),
    )
    check('Kode Barang tanpa NUP → 400', (await call(op, 'POST', V, isi({ kodeBarang: '9946000002' }))).status === 400)
    check('NUP tanpa Kode Barang → 400', (await call(op, 'POST', V, isi({ nup: 7 }))).status === 400)

    log('\nC. PATCH (K11, R6)')
    let c1 = await buat(op)
    const cBeda = await call(op, 'PATCH', `${V}/${c1.id}`, dariItem(c1, { pemegangTeks: 'Orang Lain' }))
    check(
      'pemegang berbeda → 409 pakai_serah_terima',
      cBeda.status === 409 && cBeda.body?.error === 'pakai_serah_terima',
      short(cBeda),
    )
    const cSama = await call(op, 'PATCH', `${V}/${c1.id}`, dariItem(c1, { catatan: 'Catatan baru' }))
    check(
      'pemegang sama + catatan baru → 200',
      cSama.status === 200 && cSama.body.item.catatan === 'Catatan baru',
      short(cSama),
    )
    c1 = cSama.body.item
    const cTanpa = await call(
      op,
      'PATCH',
      `${V}/${c1.id}`,
      (({ pemegangPersonelId, pemegangTeks, pemegangJabatan, ...r }) => r)(
        dariItem(c1, { merekTipe: 'Tanpa Pemegang' }),
      ),
    )
    check(
      'PATCH tanpa field pemegang → 200, pemegang tetap',
      cTanpa.status === 200 && cTanpa.body.item.pemegang?.teks === 'Pemegang Uji',
      short(cTanpa),
    )
    c1 = cTanpa.body.item
    check(
      'version basi → 409',
      (await call(op, 'PATCH', `${V}/${c1.id}`, dariItem(c1, { version: c1.version - 1 }))).status === 409,
    )

    log('\nD. Serah terima (K10, K11, R4, R5)')
    const pAktif = await personel()
    const pNon = await personel({ status: 'Tidak aktif' })
    let d1 = await buat(op)
    const tanpaFile = await serah(op, d1, {}, null)
    check(
      'tanpa berkas → 400 one_file_required',
      tanpaFile.status === 400 && tanpaFile.body?.error === 'one_file_required',
      short(tanpaFile),
    )
    check('kunci data asing → 400', (await serah(op, d1, { x: 1 })).status === 400)
    const nonAktif = await serah(op, d1, { pemegangTeks: '', pemegangPersonelId: pNon.id })
    check(
      'personel Tidak aktif → 409 personel_tidak_aktif',
      nonAktif.status === 409 && nonAktif.body?.error === 'personel_tidak_aktif',
      short(nonAktif),
    )
    const s1 = await serah(op, d1, {
      pemegangTeks: '',
      pemegangPersonelId: pAktif.id,
      pemegangJabatan: 'Banit',
      subsatker: 'Dit Baru',
      luarSatker: true,
    })
    check(
      'serah terima ke personel → 201',
      s1.status === 201 && s1.body.item.pemegang?.personelId === pAktif.id,
      short(s1),
    )
    d1 = s1.body.item
    let dd = await lihat(op, d1.id)
    const akhir = dd.pemegang.at(-1)
    check(
      'entri serah_terima ber-BA, subsatker/Luar Satker baru',
      akhir.asal === 'serah_terima' &&
        Boolean(akhir.lampiranId) &&
        d1.subsatker === 'DIT BARU' &&
        d1.luarSatker === true &&
        dd.lampiran.some((l) => l.id === akhir.lampiranId && l.jenis === 'BA_SERAH_TERIMA'),
      JSON.stringify(akhir),
    )
    check(
      'entri pertama = awal',
      dd.pemegang[0].asal === 'awal' && dd.pemegang[0].teks === 'Pemegang Uji',
      JSON.stringify(dd.pemegang[0]),
    )
    const kor = await serah(op, d1, { pemegangTeks: 'Pemegang Koreksi', koreksiDari: akhir.id })
    check(
      'koreksi entri terakhir → 201, pemegang diganti',
      kor.status === 201 && kor.body.item.pemegang?.teks === 'Pemegang Koreksi',
      short(kor),
    )
    d1 = kor.body.item
    dd = await lihat(op, d1.id)
    check(
      'entri koreksi menunjuk entri yang dikoreksi',
      dd.pemegang.at(-1).asal === 'koreksi' && dd.pemegang.at(-1).koreksiDari === akhir.id,
      JSON.stringify(dd.pemegang.at(-1)),
    )
    const korLama = await serah(op, d1, { koreksiDari: dd.pemegang[0].id })
    check(
      'koreksi entri lama → 409 bukan_entri_terakhir (R5)',
      korLama.status === 409 && korLama.body?.error === 'bukan_entri_terakhir',
      short(korLama),
    )
    const lain = await buat(op)
    const entriLain = (await lihat(op, lain.id)).pemegang[0].id
    check('koreksi entri kendaraan lain → 400', (await serah(op, d1, { koreksiDari: entriLain })).status === 400)
    const paralel = await Promise.all([
      serah(op, d1, { pemegangTeks: 'Paralel A' }),
      serah(staf, d1, { pemegangTeks: 'Paralel B' }),
    ])
    check(
      'dua serah terima paralel versi sama → tepat satu 201, satu 409',
      paralel
        .map((r) => r.status)
        .sort()
        .join(',') === '201,409',
      paralel.map(short).join(' | '),
    )
    const ba = dd.lampiran.find((l) => l.jenis === 'BA_SERAH_TERIMA')
    const hapusBa = await call(op, 'DELETE', `${V}/${d1.id}/lampiran/${ba.id}`)
    check(
      'BA tidak bisa dihapus → 409 lampiran_tetap',
      hapusBa.status === 409 && hapusBa.body?.error === 'lampiran_tetap',
      short(hapusBa),
    )
    check('BA lewat kendaraan lain → 404', (await call(op, 'GET', `${V}/${lain.id}/lampiran/${ba.id}`)).status === 404)

    log('\nE. Servis (K13)')
    let e1 = await buat(op)
    const sv = await servis(op, e1, {
      jenis: 'RUTIN',
      kondisi: 'Rusak Ringan',
      jadwalBerikutnya: tambah(hari, 10),
      km: 12000,
    })
    check(
      'servis RUTIN → 201, kondisi dan jadwal diperbarui',
      sv.status === 201 &&
        sv.body.item.kondisi === 'Rusak Ringan' &&
        sv.body.item.jadwalServis === tambah(hari, 10) &&
        sv.body.item.tahapServis === 'H-14',
      short(sv),
    )
    e1 = sv.body.item
    check('RUTIN tanpa jadwal → 400', (await servis(op, e1, { jenis: 'RUTIN' })).status === 400)
    check('tanggal masa depan (WIB) → 400', (await servis(op, e1, { tanggal: tambah(hari, 1) })).status === 400)
    check('jadwal ≤ tanggal → 400', (await servis(op, e1, { jadwalBerikutnya: hari })).status === 400)
    const sid = (await lihat(op, e1.id)).servis[0].id
    const svKor = await servis(op, e1, { koreksiDari: sid, uraian: 'Koreksi servis uji' })
    check('koreksi servis → 201', svKor.status === 201, short(svKor))
    e1 = svKor.body.item
    const svLain = await servis(op, lain, { koreksiDari: sid })
    check('koreksiDari servis kendaraan lain → 400', svLain.status === 400, short(svLain))
    const tahapServis = async (jadwal, ts) =>
      (
        await sql.query(
          `SELECT ${tahapServisSql('t', hariDari('$1'))} AS x FROM (SELECT $2::date AS jadwal_servis, 'Aktif'::text AS status) t`,
          [ts, jadwal],
        )
      ).rows[0].x
    check(
      'tengah malam WIB: 24 Nov 00:00 WIB → jadwal 8 Des H-14, 9 Des di luar',
      (await tahapServis('2026-12-08', '2026-11-23T17:00:00Z')) === 'H-14' &&
        (await tahapServis('2026-12-09', '2026-11-23T17:00:00Z')) === null,
    )
    check(
      '23 Nov 23:59 WIB → jadwal 23 Nov JATUH_TEMPO, 7 Des H-14',
      (await tahapServis('2026-11-23', '2026-11-23T16:59:59Z')) === 'JATUH_TEMPO' &&
        (await tahapServis('2026-12-07', '2026-11-23T16:59:59Z')) === 'H-14',
    )

    log('\nF. Pajak/STNK (K12)')
    const tPajak = async (tgl, status = 'Aktif') =>
      (
        await sql.query(
          `SELECT ${tahapPajakSql('t', hariDari('$1'))} AS x FROM (SELECT $2::date AS tanggal_pajak, $3::text AS status) t`,
          ['2026-11-23T17:00:00Z', tgl, status],
        )
      ).rows[0].x
    check(
      'H-30 (30 hari) bertanda, 31 hari tidak',
      (await tPajak('2026-12-24')) === 'H-30' && (await tPajak('2026-12-25')) === null,
    )
    check(
      'jatuh tempo (0 dan −1)',
      (await tPajak('2026-11-24')) === 'JATUH_TEMPO' && (await tPajak('2026-11-23')) === 'JATUH_TEMPO',
    )
    check(
      'NULL tanpa tanda; Usulan/Dihapus tanpa tanda',
      (await tPajak(null)) === null &&
        (await tPajak('2026-11-24', 'Usulan Penghapusan')) === null &&
        (await tPajak('2026-11-24', 'Dihapus')) === null,
    )
    const f1 = await buat(op, { tanggalPajak: tambah(hari, 30), tanggalStnk: tambah(hari, -1) })
    check(
      'item: pajak H-30, STNK JATUH_TEMPO, sisa hari',
      f1.tahapPajak === 'H-30' && f1.sisaHariPajak === 30 && f1.tahapStnk === 'JATUH_TEMPO' && f1.sisaHariStnk === -1,
      JSON.stringify([f1.tahapPajak, f1.sisaHariPajak, f1.tahapStnk]),
    )
    let f2 = await buat(op, { tanggalPajak: tambah(hari, 5) })
    f2 = (await aksi(op, f2, 'usulkan_hapus', { catatan: 'Usulan uji jadwal' })).body.item
    const jd = (await call(op, 'GET', `${V}/jadwal`)).body
    const diJadwal = (id) =>
      jd.items
        .filter((x) => x.kendaraan.id === id)
        .map((x) => x.jenisJadwal)
        .sort()
        .join(',')
    check('/jadwal: f1 muncul untuk pajak & stnk', diJadwal(f1.id) === 'pajak,stnk', diJadwal(f1.id))
    check('/jadwal: kendaraan Usulan tidak muncul', diJadwal(f2.id) === '')
    check('/jadwal: ringkas ≥ isian uji', jd.ringkas.pajak['H-30'] >= 1 && jd.ringkas.stnk.JATUH_TEMPO >= 1)
    const daftarH30 = (await call(op, 'GET', `${V}?jadwal=pajak&tahap=H-30&q=${RANGKA}&size=100`)).body
    check(
      'daftar ?jadwal=pajak&tahap=H-30 memuat f1, bukan f2',
      daftarH30.items.some((x) => x.id === f1.id) && !daftarH30.items.some((x) => x.id === f2.id),
      `${daftarH30.items.length} baris`,
    )

    log('\nG. Alur status dan maker-checker (K14, K15, R1)')
    let g = await buat(op)
    g = (await aksi(op, g, 'perbaikan')).body.item
    check('Aktif → Perbaikan', g.status === 'Perbaikan')
    g = (await aksi(op, g, 'aktifkan')).body.item
    check('Perbaikan → Aktif', g.status === 'Aktif')
    check('usulkan_hapus alasan < 8 → 400', (await aksi(op, g, 'usulkan_hapus', { catatan: 'pendek' })).status === 400)
    check('SK di luar Usulan → 409', (await unggah(op, g, 'SK_PENGHAPUSAN')).status === 409)
    g = (await aksi(op, g, 'perbaikan')).body.item
    g = (await aksi(op, g, 'usulkan_hapus', { catatan: 'Rusak berat uji verify' })).body.item
    check(
      'usulan dari Perbaikan → Usulan Penghapusan, status_sebelum Perbaikan',
      g.status === 'Usulan Penghapusan' && g.statusSebelum === 'Perbaikan',
    )
    check('PATCH saat Usulan → 409', (await call(op, 'PATCH', `${V}/${g.id}`, dariItem(g))).status === 409)
    check('servis saat Usulan → 409', (await servis(op, g)).status === 409)
    check('serah terima saat Usulan → 409', (await serah(op, g)).status === 409)
    const tanpaSk = await aksi(ka, g, 'setujui_hapus')
    check(
      'setujui tanpa SK sejak usulan → 409 lampiran_wajib',
      tanpaSk.status === 409 && tanpaSk.body?.error === 'lampiran_wajib',
      short(tanpaSk),
    )
    check('op (tanpa approve) setujui → 403', (await aksi(op, g, 'setujui_hapus')).status === 403)
    check('op unggah SK saat Usulan → 201', (await unggah(op, g, 'SK_PENGHAPUSAN')).status === 201)
    g = (await lihat(ka, g.id)).item
    const tolak = await aksi(ka, g, 'tolak_hapus', { catatan: 'Masih bisa diperbaiki' })
    check(
      'tolak → kembali ke status sebelumnya (Perbaikan)',
      tolak.status === 200 && tolak.body.item.status === 'Perbaikan' && tolak.body.item.usulan === null,
      short(tolak),
    )
    g = tolak.body.item
    g = (await aksi(op, g, 'usulkan_hapus', { catatan: 'Usulan kedua uji verify' })).body.item
    const skLama = await aksi(ka, g, 'setujui_hapus')
    check(
      'SK dari usulan SEBELUMNYA tidak dihitung → 409 lampiran_wajib',
      skLama.status === 409 && skLama.body?.error === 'lampiran_wajib',
      short(skLama),
    )
    await unggah(staf, g, 'SK_PENGHAPUSAN')
    g = (await lihat(ka, g.id)).item
    const ok = await aksi(ka, g, 'setujui_hapus')
    check(
      'Kasubbag (bukan pengusul/pengubah sejak usulan) setujui → Dihapus',
      ok.status === 200 && ok.body.item.status === 'Dihapus' && Boolean(ok.body.item.decidedAt),
      short(ok),
    )
    g = ok.body.item
    check(
      'Dihapus: PATCH/servis/serah terima/lampiran → 409',
      (await call(op, 'PATCH', `${V}/${g.id}`, dariItem(g))).status === 409 &&
        (await servis(op, g)).status === 409 &&
        (await serah(op, g)).status === 409 &&
        (await unggah(op, g, 'STNK')).status === 409,
    )
    const pakaiUlang = await call(
      op,
      'POST',
      V,
      isi({ nomorRangka: g.nomorRangka, nopolDinas: g.nopolDinas, nomorMesin: g.nomorMesin }),
    )
    check('identitas kendaraan Dihapus boleh dipakai ulang', pakaiUlang.status === 201, short(pakaiUlang))
    let h = await buat(ka)
    h = (await aksi(ka, h, 'usulkan_hapus', { catatan: 'Usulan oleh Kasubbag' })).body.item
    await unggah(op, h, 'SK_PENGHAPUSAN')
    h = (await lihat(ka, h.id)).item
    const self = await aksi(ka, h, 'setujui_hapus')
    check(
      'pengusul memutus → 403 self_review_forbidden',
      self.status === 403 && self.body?.error === 'self_review_forbidden',
      short(self),
    )
    let h2 = await buat(op)
    h2 = (await aksi(op, h2, 'usulkan_hapus', { catatan: 'Usulan op untuk h2' })).body.item
    await unggah(ka, h2, 'SK_PENGHAPUSAN')
    h2 = (await lihat(ka, h2.id)).item
    check('pengunggah SK sejak usulan memutus → 403', (await aksi(ka, h2, 'setujui_hapus')).status === 403)
    let h3 = await buat(op)
    h3 = (await call(ka, 'PATCH', `${V}/${h3.id}`, dariItem(h3, { catatan: 'Disunting Kasubbag sebelum usulan' }))).body
      .item
    h3 = (await aksi(op, h3, 'usulkan_hapus', { catatan: 'Usulan setelah suntingan' })).body.item
    await unggah(op, h3, 'SK_PENGHAPUSAN')
    h3 = (await lihat(ka, h3.id)).item
    check('penyunting SEBELUM usulan boleh memutus (R1)', (await aksi(ka, h3, 'setujui_hapus')).status === 200)

    log('\nH. Impor DATA R4 (K18, R9–R11)')
    const pNrp = await personel()
    const sudah = await buat(op, { pemegangTeks: 'Pemegang Tersimpan', subsatker: 'Dit Lama' })
    const rows = [
      [
        1,
        'SEDAN',
        'MAZDA',
        '1 - 46',
        'MSN IMP 1',
        `${RANGKA}IMP001`,
        2017,
        '2.400',
        'X',
        '',
        '',
        'X',
        '',
        'Pemegang Lama A',
        'Pemegang Sekarang A',
        'DIT INTEL / LUAR SATKER',
        '',
      ],
      [
        2,
        'JEEP',
        'RUBICON',
        '-',
        'MSNIMP2',
        sudah.nomorRangka,
        2011,
        3000,
        '',
        'X',
        '',
        '',
        'X',
        '',
        'Bukan Pemegang Tersimpan',
        'DIT TINDAK',
        '',
      ],
      [3, 'BUS', 'HINO', '', '', `${RANGKA}IMP003`, '', '', 'X', 'X', '', '', '', '', '', '', ''],
      [4, 'BUS', 'HINO', '', '', '', '', '', 'X', '', '', '', '', '', '', '', ''],
      [5, 'PICK UP', 'L300', '', '', `${RANGKA}IMP005`, '', '', 'X', '', '', '', 'X', '', '', '', pNrp.nrp],
      [6, 'PICK UP', 'L300', '', '', `${RANGKA}IMP006`, '', '', 'X', '', '', '', '', '', 'Teks Saja', '', '99999999'],
      [7, 'TRUK', 'HINO', '', '', `${RANGKA}IMP007`, '', '', 'X', '', '', '', '', '', '', '', ''],
      [8, 'TRUK', 'HINO', '', '', `${RANGKA}IMP007`, '', '', 'X', '', '', '', '', '', '', '', ''],
      [9, '', 'TANPA JENIS', '', '', `${RANGKA}IMP009`, '', '', 'X', '', '', '', '', '', '', '', ''],
      [10, 'SEDAN', 'TANPA KONDISI', '', '', `${RANGKA}IMP010`, '', '', '', '', '', '', '', '', '', '', ''],
    ]
    const berkas = berkasR4(rows, { tambahanJudul: ['NRP PEMEGANG'] })
    const kirim = (a, qs, bytes) =>
      call(a, 'POST', `${V}/impor?${qs}`, undefined, {
        multipart: [{ name: 'file', filename: 'uji-r5h46.xlsx', contentType: XLSX_TYPE, bytes }],
      })
    const nSebelum = (
      await sql.query(`SELECT count(*)::int AS n FROM sdl_sumda_kendaraan WHERE nomor_rangka LIKE '${RANGKA}%'`)
    ).rows[0].n
    const pr = await kirim(op, 'mode=pratinjau&golongan=R4', berkas)
    check('pratinjau → 200', pr.status === 200, short(pr))
    const p = pr.body
    const nSesudah = (
      await sql.query(`SELECT count(*)::int AS n FROM sdl_sumda_kendaraan WHERE nomor_rangka LIKE '${RANGKA}%'`)
    ).rows[0].n
    check('pratinjau tidak menulis DB', nSebelum === nSesudah)
    const kode = (b) =>
      p.galat
        .filter((x) => x.baris === b)
        .map((x) => x.kode)
        .join(',')
    const warn = (b) =>
      p.peringatan
        .filter((x) => x.baris === b)
        .map((x) => x.kode)
        .join(',')
    check(
      'ringkasan: 3 baru (1, 5, 6), 1 berubah (2)',
      p.ringkasan.baru === 3 && p.ringkasan.berubah === 1,
      JSON.stringify(p.ringkasan),
    )
    check(
      'galat: kondisi_ganda (6), nomor_rangka_kosong (7), rangka ganda dalam berkas (10, 11), jenis_kosong (12), kondisi_kosong (13)',
      kode(6) === 'kondisi_ganda' &&
        kode(7) === 'nomor_rangka_kosong' &&
        kode(10) === 'nomor_rangka_ganda' &&
        kode(11) === 'nomor_rangka_ganda' &&
        kode(12) === 'jenis_kosong' &&
        kode(13) === 'kondisi_kosong',
      JSON.stringify(p.galat),
    )
    check(
      'peringatan: pemegang_beda (5), nrp_tidak_cocok (9)',
      warn(5).includes('pemegang_beda') && warn(9).includes('nrp_tidak_cocok'),
      JSON.stringify(p.peringatan),
    )
    check(
      'baris berubah memuat golongan sama dan kondisi baru',
      p.perubahan.some((x) => x.nomorRangka === sudah.nomorRangka && x.kolom.some((k) => k.kolom === 'kondisi')),
      JSON.stringify(p.perubahan),
    )
    const beda = await kirim(op, `mode=simpan&golongan=R4&sidik=${'0'.repeat(64)}&harap=${p.harap}`, berkas)
    check('sidik beda → 409 berkas_berubah', beda.status === 409 && beda.body?.error === 'berkas_berubah', short(beda))
    const basi = await kirim(op, `mode=simpan&golongan=R4&sidik=${p.sidik}&harap=9.9.9.9.9`, berkas)
    check(
      'harap basi → 409 pratinjau_kedaluwarsa',
      basi.status === 409 && basi.body?.error === 'pratinjau_kedaluwarsa',
      short(basi),
    )
    const r2 = await kirim(op, 'mode=pratinjau&golongan=R2', berkas)
    check(
      'golongan R2 untuk kendaraan R4 tersimpan → galat golongan_beda',
      r2.status === 200 && r2.body.galat.some((x) => x.kode === 'golongan_beda' && x.nomorRangka === sudah.nomorRangka),
      short(r2),
    )
    // Keputusan /verifikasi 2026-12-08: kendaraan Usulan Penghapusan — baris sama = "sama", baris mengubah = galat.
    const usul = (k) =>
      berkasR4([[1, 'SEDAN', '', '', '', f2.nomorRangka, '', '', ...k, '', '', '', '', '', '', '', '']])
    const uSama = await kirim(op, 'mode=pratinjau&golongan=R4', usul(['X', '', '']))
    const uUbah = await kirim(op, 'mode=pratinjau&golongan=R4', usul(['', 'X', '']))
    check(
      'kendaraan Usulan: baris tanpa perubahan → sama, bukan galat',
      uSama.status === 200 && uSama.body.ringkasan.sama === 1 && uSama.body.ringkasan.galat === 0,
      short(uSama),
    )
    check(
      'kendaraan Usulan: baris mengubah kondisi → galat status_tidak_sesuai',
      uUbah.status === 200 && uUbah.body.galat.some((x) => x.kode === 'status_tidak_sesuai'),
      short(uUbah),
    )
    const sim = await kirim(op, `mode=simpan&golongan=R4&sidik=${p.sidik}&harap=${p.harap}`, berkas)
    check('simpan → 200', sim.status === 200 && sim.body.baru === 3, short(sim))
    const cari = async (r) => (await call(op, 'GET', `${V}?q=${r}`)).body.items[0]
    const i1 = await cari(`${RANGKA}IMP001`)
    check(
      'baris 1 ternormal: LUAR SATKER, CC "2.400", nopol "1 - 46", mesin tanpa spasi, PERTAMAX',
      `${i1?.subsatker}|${i1?.luarSatker}|${i1?.cc}|${i1?.nopolDinas}|${i1?.nomorMesin}|${i1?.bbm}|${i1?.kondisi}` ===
        'DIT INTEL|true|2400|1 - 46|MSNIMP1|PERTAMAX|Baik',
      JSON.stringify(i1),
    )
    check(
      'baris 1: dua entri impor (lama, sekarang) (R10)',
      (await lihat(op, i1.id)).pemegang.map((e) => `${e.asal}:${e.teks}`).join(',') ===
        'impor:Pemegang Lama A,impor:Pemegang Sekarang A',
    )
    const i5 = await cari(`${RANGKA}IMP005`)
    check(
      'baris 5: NRP cocok satu personel → tertaut',
      i5?.pemegang?.personelId === pNrp.id,
      JSON.stringify(i5?.pemegang),
    )
    const i6 = await cari(`${RANGKA}IMP006`)
    check(
      'baris 6: NRP tidak cocok → teks',
      i6?.pemegang?.personelId === null && i6?.pemegang?.teks === 'Teks Saja',
      JSON.stringify(i6?.pemegang),
    )
    const s2 = (await lihat(op, sudah.id)).item
    check(
      'kendaraan lama: kondisi diperbarui, pemegang & subsatker TIDAK berubah (R9)',
      s2.kondisi === 'Rusak Ringan' &&
        s2.bbm === 'SOLAR' &&
        s2.pemegang?.teks === 'Pemegang Tersimpan' &&
        s2.subsatker === 'DIT LAMA',
      JSON.stringify([s2.kondisi, s2.pemegang, s2.subsatker]),
    )
    const contoh = await call(op, 'GET', `${V}/impor/contoh`)
    check(
      'berkas contoh: xlsx dengan sheet Sheet1 + Petunjuk',
      contoh.status === 200 && bacaXlsx(contoh.bytes, { sheet: 'Sheet1' }).sheets.join(',') === 'Sheet1,Petunjuk',
      short(contoh),
    )
    check('Kabag tidak bisa impor → 403', (await kirim(kabag, 'mode=pratinjau&golongan=R4', berkas)).status === 403)

    log('\nI. Rekap (K16) + round-trip (R11)')
    const rk = (await call(kabag, 'GET', `${V}/rekap`)).body
    const daftar = (await call(kabag, 'GET', `${V}?size=10`)).body
    check(
      'rekap total = total daftar (tanpa Dihapus)',
      rk.total === daftar.total && rk.perGolongan.R2 + rk.perGolongan.R4 === rk.total,
      `${rk.total} vs ${daftar.total}`,
    )
    check('rekap perKondisi berjumlah total', rk.perKondisi.reduce((s, k) => s + k.jumlah, 0) === rk.total)
    const auditSebelum = (
      await sql.query("SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='subbagsumda.kendaraan.export'")
    ).rows[0].n
    const ux = await call(kabag, 'GET', `${V}/rekap?format=xlsx`)
    const auditSesudah = (
      await sql.query("SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='subbagsumda.kendaraan.export'")
    ).rows[0].n
    const wb = ux.status === 200 ? bacaXlsx(ux.bytes, { sheet: 'Rekap' }) : null
    check(
      'unduh rekap xlsx: sheet Rekap, Daftar R4, Daftar R2; audit export tercatat',
      ux.status === 200 && wb.sheets.join(',') === 'Rekap,Daftar R4,Daftar R2' && auditSesudah === auditSebelum + 1,
      short(ux),
    )
    const ulang = ux.status === 200 ? await kirim(op, 'mode=pratinjau&golongan=R4&sheet=Daftar%20R4', ux.bytes) : null
    check(
      'round-trip: Daftar R4 diimpor ulang → tanpa baru/berubah/galat',
      ulang?.status === 200 &&
        ulang.body.ringkasan.baru === 0 &&
        ulang.body.ringkasan.berubah === 0 &&
        ulang.body.ringkasan.galat === 0,
      ulang
        ? `${short(ulang).slice(0, 120)} ${JSON.stringify(ulang.body?.galat?.slice(0, 3))} ${JSON.stringify(ulang.body?.perubahan?.slice(0, 3))}`
        : '',
    )

    log('\nJ. Lampiran (K19, R6C, R7, R8)')
    const j1 = await buat(op)
    const up = await unggah(op, j1, 'STNK', PDF, 'stnk-uji.pdf')
    check('unggah STNK → 201', up.status === 201, short(up))
    const dl = await call(kabag, 'GET', `${V}/${j1.id}/lampiran/${up.body.id}`)
    check(
      'unduh byte-identik + header aman',
      dl.status === 200 &&
        dl.bytes.equals(PDF) &&
        dl.headers.get('x-content-type-options') === 'nosniff' &&
        dl.headers.get('cache-control') === 'no-store',
      short(dl),
    )
    const row = (
      await sql.query('SELECT body, storage_key FROM sdl_sumda_kendaraan_lampiran WHERE id=$1', [up.body.id])
    ).rows[0]
    check(
      'tersimpan tersegel: amplop SDL1 (db) atau storage_key sd-kd/ (s3)',
      row.body ? row.body.subarray(0, 4).toString('latin1') === 'SDL1' : String(row.storage_key).startsWith('sd-kd/'),
      row.body ? row.body.subarray(0, 4).toString('latin1') : row.storage_key,
    )
    const kunci = await unggah(op, j1, 'STNK', PDF_TERKUNCI, 'kunci.pdf')
    check('PDF terenkripsi → 400', kunci.status === 400, short(kunci))
    check('jenis BA lewat jalur lampiran → 400', (await unggah(op, j1, 'BA_SERAH_TERIMA')).status === 400)
    check(
      'lampiran lewat kendaraan lain → 404',
      (await call(op, 'GET', `${V}/${lain.id}/lampiran/${up.body.id}`)).status === 404,
    )
    for (let i = 0; i < 19; i++) await unggah(op, j1, 'LAINNYA')
    const ke21 = await unggah(op, j1, 'LAINNYA')
    check(
      'batas 20 lampiran → 409 batas_lampiran',
      ke21.status === 409 && ke21.body?.error === 'batas_lampiran',
      short(ke21),
    )
    const j1b = (await lihat(op, j1.id)).item
    const baExtra = await serah(op, j1b)
    check('BA serah terima tidak dihitung batas 20 (R7)', baExtra.status === 201, short(baExtra))
    check(
      'Kabag hapus lampiran → 403',
      (await call(kabag, 'DELETE', `${V}/${j1.id}/lampiran/${up.body.id}`)).status === 403,
    )
    const hapusStaf = await call(staf, 'DELETE', `${V}/${j1.id}/lampiran/${up.body.id}`)
    check('staf (bukan pengunggah, bukan approver) hapus → 403', hapusStaf.status === 403, short(hapusStaf))
    check(
      'pengunggah hapus STNK → 200',
      (await call(op, 'DELETE', `${V}/${j1.id}/lampiran/${up.body.id}`)).status === 200,
    )

    log('\nK. Audit tanpa identitas (K22)')
    const audit = (
      await sql.query(
        `SELECT event_key, metadata::text AS m FROM sdl_audit_events WHERE subject_type='subbagsumda.kendaraan' AND created_at >= $1`,
        [mulai],
      )
    ).rows
    const bocor = audit.filter(
      (a) =>
        /UJIR5H46|MSN46|MSNIMP|UJI \d|1 - 46|Pemegang|Uji Kendaraan|\.pdf|\.xlsx|DIT /i.test(a.m) ||
        new RegExp(NOMOR).test(a.m),
    )
    check(
      'metadata audit tanpa nomor rangka/mesin/nopol/nama/NRP/berkas',
      audit.length > 20 && bocor.length === 0,
      JSON.stringify(bocor.slice(0, 3)),
    )
    const kunciMeta = new Set(audit.flatMap((a) => Object.keys(JSON.parse(a.m))))
    const izin = new Set([
      'status',
      'fields',
      'version',
      'golongan',
      'jenis',
      'jumlah',
      'baru',
      'berubah',
      'sama',
      'galat',
      'peringatan',
    ])
    check(
      'kunci metadata hanya daftar putih',
      [...kunciMeta].every((k) => izin.has(k)),
      [...kunciMeta].join(','),
    )

    log('\nL. Aditif: laporan Logistik (K17, R12)')
    const rkL = (await call(kabag, 'GET', `${V}/rekap`)).body
    const ring = (await call(kabag, 'GET', `${LAP}/ringkasan`)).body
    check(
      'ringkasan.kendaraan untuk pemegang kendaraan.read',
      ring.kendaraan &&
        ring.kendaraan.terdaftar === rkL.total &&
        ring.kendaraan.perGolongan.length === 2 &&
        Number.isInteger(ring.kendaraan.pajakStnk30) &&
        Number.isInteger(ring.kendaraan.servis14),
      JSON.stringify(ring.kendaraan),
    )
    check(
      'register memuat kendaraan',
      ring.register.some((r) => r.modul === 'kendaraan' && r.jumlah === rkL.total),
      JSON.stringify(ring.register),
    )
    const lcap = (await call(kabag, 'GET', `${LAP}/capabilities`)).body
    check(
      'laporan/capabilities: 21 modul, kendaraan true',
      Object.keys(lcap.modul).length === 21 && lcap.modul.kendaraan === true,
      JSON.stringify(lcap.modul),
    )
    const csv = await call(kabag, 'GET', `${LAP}/ekspor/kendaraan`)
    const head = csv.text.replace(/^﻿/, '').split(/\r?\n/)[0].replaceAll('"', '')
    check(
      'ekspor CSV kendaraan: header konstanta tanpa NRP',
      csv.status === 200 && head.startsWith('Golongan;Jenis;Merek/tipe;Nopol dinas') && !/NRP/i.test(head),
      head,
    )
    check('ekspor CSV tanpa UUID', !/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(csv.text))
    check(
      'ekspor filter tak sah → 400',
      (await call(kabag, 'GET', `${LAP}/ekspor/kendaraan?status=Hilang`)).status === 400,
    )
    check(
      'ekspor kendaraan oleh op (tanpa laporan.export) → 403',
      (await call(op, 'GET', `${LAP}/ekspor/kendaraan`)).status === 403,
    )

    if (process.env.SDL_R5H46_XLSX) {
      log('\n(opsional) Berkas DATA R4 asli — pratinjau saja')
      const asli = await readFile(process.env.SDL_R5H46_XLSX)
      const pa = await kirim(op, 'mode=pratinjau&golongan=R4', asli)
      check('pratinjau berkas asli → 200', pa.status === 200, short(pa))
      if (pa.status === 200)
        log(
          `        ringkasan ${JSON.stringify(pa.body.ringkasan)} · kolom diabaikan ${JSON.stringify(pa.body.kolom.diabaikan)}`,
        )
    }
  } finally {
    await bersihkan()
    await hapusPilihanBaru(sql, 'sumda-jenis-kendaraan', potretJenis)
    await sql.query(
      `DELETE FROM sdl_audit_events WHERE subject_type='subbagsumda.kendaraan' AND created_at >= $1
      AND actor_id = ANY($2::uuid[]) AND event_key IN ('subbagsumda.kendaraan.impor','subbagsumda.kendaraan.export')`,
      [mulai, [op.id, kabag.id]],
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
