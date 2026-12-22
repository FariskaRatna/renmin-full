import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { buildXlsx } from '../src/http/xlsx.js'
import { kodeOpsi } from '../src/modules/subbagsumda/personel-opsi.js'
import { ISI_AWAL, MAKS_DAFTAR_BACA, MAKS_DAFTAR_IMPOR } from '../src/modules/subbagsumda/pilihan-master.js'
import { MAKS_BERANTAI } from '../src/modules/unitwork/master-data.js'
import { hapusPilihanBaru, potretSet, siapkanPilihan } from './sumda-master-uji.js'
import { awalanUji, nrpUji, sqlNomorUji } from './sumda-nomor-uji.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 4, options: '-c timezone=UTC' })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => {
  if (!ok) fail++
  log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`)
}
const M = '/api/v1/admin/master'
const S = '/api/v1/subbagsumda'
const UJI = 'R5H57UJI'
const KODE_BMN = 'UJI-R5H57-'
const RANGKA = 'UJIR5H57'
const NOMOR = awalanUji('57')
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const ENAM = [
  'sumda-jenis-diklat',
  'sumda-kategori-kompetensi',
  'sumda-kategori-aset',
  'sumda-kondisi-aset',
  'sumda-jenis-paket',
  'sumda-jenis-kendaraan',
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
  const text = Buffer.from(res.bytes).toString('utf8')
  let json = null
  try {
    json = JSON.parse(text)
  } catch {}
  return { status: res.status, body: json, text }
}
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 200)}`

function berkasR4(baris) {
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
  ]
  const j2 = ['', 'JENIS', 'MERK', 'DINAS', '', '', '', '', 'BB', 'RR', 'RB', 'PERTAMAX', 'SOLAR', '', '', '']
  return buildXlsx([{ name: 'Sheet1', rows: [j1, j2, j1.map((_, i) => i + 1), ...baris] }])
}

async function bersihkan() {
  const dids = (await sql.query('SELECT id::text FROM sdl_sumda_diklat WHERE nama LIKE $1', [`${UJI}%`])).rows.map(
    (r) => r.id,
  )
  await sql.query('DELETE FROM sdl_sumda_diklat WHERE id = ANY($1::uuid[])', [dids]) // riwayat CASCADE
  const pids = (await sql.query(`SELECT id::text FROM sdl_sumda_personel WHERE ${sqlNomorUji(NOMOR)}`)).rows.map(
    (r) => r.id,
  )
  const kids = (
    await sql.query('SELECT id::text FROM sdl_sumda_kompetensi WHERE personel_id = ANY($1::uuid[])', [pids])
  ).rows.map((r) => r.id)
  await sql.query('DELETE FROM sdl_sumda_diklat_lampiran WHERE kompetensi_id = ANY($1::uuid[])', [kids])
  await sql.query('DELETE FROM sdl_sumda_kompetensi WHERE id = ANY($1::uuid[])', [kids])
  const aids = (await sql.query(`SELECT id::text FROM sdl_sumda_aset WHERE kode_bmn LIKE '${KODE_BMN}%'`)).rows.map(
    (r) => r.id,
  )
  await sql.query('DELETE FROM sdl_sumda_aset_lampiran WHERE aset_id = ANY($1::uuid[])', [aids])
  await sql.query('UPDATE sdl_sumda_aset_pemeliharaan SET koreksi_dari=NULL WHERE aset_id = ANY($1::uuid[])', [aids])
  await sql.query('DELETE FROM sdl_sumda_aset_pemeliharaan WHERE aset_id = ANY($1::uuid[])', [aids])
  await sql.query('DELETE FROM sdl_sumda_aset WHERE id = ANY($1::uuid[])', [aids])
  const paket = (await sql.query('SELECT id::text FROM sdl_sumda_pengadaan WHERE nama LIKE $1', [`${UJI}%`])).rows.map(
    (r) => r.id,
  )
  await sql.query('DELETE FROM sdl_sumda_pengadaan WHERE id = ANY($1::uuid[])', [paket])
  const vids = (
    await sql.query(`SELECT id::text FROM sdl_sumda_kendaraan WHERE nomor_rangka LIKE '${RANGKA}%'`)
  ).rows.map((r) => r.id)
  await sql.query('DELETE FROM sdl_sumda_kendaraan_pemegang WHERE kendaraan_id = ANY($1::uuid[])', [vids])
  await sql.query('DELETE FROM sdl_sumda_kendaraan_riwayat WHERE kendaraan_id = ANY($1::uuid[])', [vids])
  await sql.query('DELETE FROM sdl_sumda_kendaraan WHERE id = ANY($1::uuid[])', [vids])
  await sql.query(`DELETE FROM sdl_audit_events WHERE subject_id = ANY($1::text[])`, [
    [...dids, ...pids, ...kids, ...aids, ...paket, ...vids],
  ])
  await sql.query('DELETE FROM sdl_sumda_pensiun_tinjau WHERE personel_id = ANY($1::uuid[])', [pids])
  await sql.query('DELETE FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [pids])
}

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const nama = ['op-subbagsumda', 'kasubbagsumda', 'kabagrenmin', 'ka-urmin']
  const mcp = (
    await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])
  ).rows
  if (mcp.length) throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}`)
  const [op, ka, kabag, kaur] = await Promise.all(nama.map(actorFor))
  const sa = await actorFor('superadmin')
  const mulai = (await sql.query('SELECT now() AS t')).rows[0].t
  await bersihkan()
  const potret = new Map()
  for (const set of ENAM) potret.set(set, await potretSet(sql, set))
  await siapkanPilihan(sql, 'sumda-jenis-kendaraan', 'JK', ['SEDAN'])
  const hari = (await sql.query("SELECT ((now() AT TIME ZONE 'Asia/Jakarta')::date)::text AS d")).rows[0].d
  const kodeDari = async (set, name) =>
    (await sql.query('SELECT code FROM sdl_opsi_dropdown WHERE set_key=$1 AND name=$2', [set, name])).rows[0]?.code
  const tambahPilihan = async (set, name) => {
    const r = await call(sa, 'POST', `${M}/${set}`, { code: kodeOpsi('UJ', name), name })
    if (r.status !== 201) throw new Error(`tambah ${set} ${name}: ${short(r)}`)
    return r.body.code
  }
  const gantiNama = (set, code, name) => call(sa, 'PATCH', `${M}/${set}/${code}`, { code, name })

  let urut = 0
  const diklat = (extra = {}) =>
    call(op, 'POST', `${S}/diklat`, {
      nama: `${UJI} Diklat ${++urut}`,
      jenis: 'Pelatihan',
      penyelenggara: 'Pusdik',
      lokasi: 'Jakarta',
      nomorSurat: 'SPRIN/57',
      tanggalMulai: hari,
      tanggalSelesai: '',
      catatan: '',
      ...extra,
    })
  const aset = (extra = {}) =>
    call(op, 'POST', `${S}/aset`, {
      kodeBmn: `${KODE_BMN}${++urut}`,
      nama: `${UJI} Aset`,
      kategori: 'Komputer',
      merekTipe: '',
      tahunPerolehan: 2024,
      jumlah: 1,
      satuan: 'unit',
      lokasi: 'Ruang Sumda',
      kondisi: 'Baik',
      penanggungJawabId: null,
      penanggungJawabTeks: '',
      jadwalPemeliharaan: '',
      catatan: '',
      ...extra,
    })
  const paket = (extra = {}) =>
    call(op, 'POST', `${S}/pengadaan`, {
      nama: `${UJI} Paket ${++urut}`,
      referensiRen: '',
      jenis: 'Barang',
      nilai: '1000000',
      penanggungJawab: 'Staf',
      penyedia: '',
      tanggalMulai: hari,
      targetSelesai: hari,
      catatan: '',
      ...extra,
    })
  const kendaraan = (extra = {}) => {
    const s = String(++urut).padStart(3, '0')
    return call(op, 'POST', `${S}/kendaraan`, {
      golongan: 'R4',
      jenis: 'SEDAN',
      merekTipe: 'Uji',
      nopolDinas: `UJI ${s}-57`,
      nomorMesin: `MSN57${s}`,
      nomorRangka: `${RANGKA}${s}`,
      tahun: 2020,
      cc: 2000,
      kondisi: 'Baik',
      bbm: 'PERTAMAX',
      kodeBarang: '',
      nup: null,
      subsatker: '',
      luarSatker: false,
      tanggalPajak: '',
      tanggalStnk: '',
      jadwalServis: '',
      catatan: '',
      pemegangPersonelId: null,
      pemegangTeks: 'Pemegang Uji',
      pemegangJabatan: '',
      ...extra,
    })
  }
  const item = (r, label) => {
    if (r.status !== 201 && r.status !== 200) throw new Error(`${label}: ${short(r)}`)
    return r.body.item
  }

  try {
    log('\nA. Isi awal dan skema 106')
    for (const [set, names] of Object.entries(ISI_AWAL)) {
      const rows = (
        await sql.query('SELECT code, name FROM sdl_opsi_dropdown WHERE set_key=$1 ORDER BY seq, code', [set])
      ).rows
      const awal = rows.filter((r) => names.includes(r.name))
      check(
        `${set}: isi awal lengkap, urut, kode md5`,
        awal.map((r) => r.name).join() === names.join() &&
          awal.every(
            (r) =>
              r.code ===
              kodeOpsi(
                set === 'sumda-jenis-diklat'
                  ? 'JD'
                  : set === 'sumda-kategori-kompetensi'
                    ? 'KK'
                    : set === 'sumda-kategori-aset'
                      ? 'KA'
                      : set === 'sumda-kondisi-aset'
                        ? 'KN'
                        : 'JP',
                r.name,
              ),
          ),
        JSON.stringify(rows.slice(0, 8)),
      )
    }
    const lebar = (
      await sql.query(`SELECT table_name||'.'||column_name AS k, character_maximum_length AS n FROM information_schema.columns
      WHERE (table_name, column_name) IN (('sdl_sumda_diklat','jenis'),('sdl_sumda_kompetensi','kategori'),('sdl_sumda_aset','kategori'),
        ('sdl_sumda_aset','kondisi'),('sdl_sumda_aset_pemeliharaan','kondisi'),('sdl_sumda_pengadaan','jenis'))`)
    ).rows
    check('enam kolom lebar 60', lebar.length === 6 && lebar.every((r) => r.n === 60), JSON.stringify(lebar))
    const jk = (await sql.query("SELECT name FROM sdl_opsi_dropdown WHERE set_key='sumda-jenis-kendaraan'")).rows
    check(
      'Jenis Kendaraan seluruhnya HURUF BESAR',
      jk.every((r) => r.name === r.name.toUpperCase()),
      JSON.stringify(jk.slice(0, 5)),
    )

    log('\nB. Superadmin di Master Data')
    for (const set of ENAM) check(`GET ${set} → 200`, (await call(sa, 'GET', `${M}/${set}`)).status === 200)
    check(
      'nama 61 karakter → 400',
      (await call(sa, 'POST', `${M}/sumda-jenis-diklat`, { code: 'UJ57PANJANG', name: 'J'.repeat(61) })).status === 400,
    )
    const kJD = await tambahPilihan('sumda-jenis-diklat', `${UJI} Jenis`)
    check(
      'nama sama beda huruf → 409',
      (await call(sa, 'POST', `${M}/sumda-jenis-diklat`, { code: 'UJ57BEDA', name: `${UJI} JENIS`.toLowerCase() }))
        .status === 409,
    )
    const kJK = await tambahPilihan('sumda-jenis-kendaraan', 'r5h57uji sedan dinas')
    check('Jenis Kendaraan huruf besar (K9)', (await kodeDari('sumda-jenis-kendaraan', 'R5H57UJI SEDAN DINAS')) === kJK)

    log('\nC. Ganti nama berantai')
    const d1 = item(await diklat({ jenis: `${UJI} jenis` }), 'diklat 1')
    check('diklat: huruf kecil disimpan kanonik', d1.jenis === `${UJI} Jenis`, d1.jenis)
    const d2 = item(await diklat({ jenis: `${UJI} Jenis`, catatan: `${UJI} Jenis` }), 'diklat 2')
    await sql.query('UPDATE sdl_sumda_diklat SET deleted_at=now() WHERE id=$1::uuid', [d2.id]) // terarsip tetap ikut (K10)
    await sql.query('UPDATE sdl_sumda_diklat SET jenis=upper(jenis) WHERE id=$1::uuid', [d2.id])
    const sidik = async (id) =>
      (
        await sql.query(
          'SELECT nama, catatan, updated_by, updated_at, version, jenis FROM sdl_sumda_diklat WHERE id=$1::uuid',
          [id],
        )
      ).rows[0]
    const s1 = await sidik(d1.id)
    const s2 = await sidik(d2.id)
    const g = await gantiNama('sumda-jenis-diklat', kJD, `${UJI} Jenis Baru`)
    check('PATCH → 200, diperbarui = 2', g.status === 200 && g.body?.diperbarui === 2, short(g))
    const t1 = await sidik(d1.id)
    const t2 = await sidik(d2.id)
    check(
      'diklat hidup: jenis baru, versi +1, kolom lain tetap',
      t1.jenis === `${UJI} Jenis Baru` &&
        t1.version === s1.version + 1 &&
        t1.nama === s1.nama &&
        t1.updated_by === s1.updated_by &&
        String(t1.updated_at) === String(s1.updated_at),
      JSON.stringify({ s1, t1 }),
    )
    check(
      'diklat terarsip + varian huruf ikut, catatan bernama sama tidak berubah',
      t2.jenis === `${UJI} Jenis Baru` && t2.catatan === `${UJI} Jenis` && t2.version === s2.version + 1,
    )
    const au = (
      await sql.query(
        "SELECT metadata FROM sdl_audit_events WHERE event_key='master_data.update' AND metadata->>'code'=$1 AND created_at >= $2",
        [kJD, mulai],
      )
    ).rows
    check(
      'audit {set,code,jumlah}',
      au.length === 1 && Object.keys(au[0].metadata).sort().join() === 'code,jumlah,set' && au[0].metadata.jumlah === 2,
      JSON.stringify(au),
    )
    const g0 = await gantiNama('sumda-jenis-diklat', kJD, `${UJI} Jenis Baru`)
    check('ganti ke nama sama → diperbarui 0', g0.status === 200 && g0.body?.diperbarui === 0, short(g0))

    const kKN = await tambahPilihan('sumda-kondisi-aset', `${UJI} Kondisi`)
    const a1 = item(await aset({ kondisi: `${UJI} Kondisi` }), 'aset 1')
    const e1 = await call(op, 'POST', `${S}/aset/${a1.id}/pemeliharaan`, {
      tanggal: hari,
      jenis: 'PERBAIKAN',
      uraian: 'Uji R5H57',
      pelaksana: '',
      kondisi: `${UJI} Kondisi`,
      jadwalBerikutnya: '',
      version: a1.version,
    })
    check('pemeliharaan dengan kondisi dari daftar → 201', e1.status === 201, short(e1))
    const a2 = item(await aset({ kondisi: `${UJI} Kondisi` }), 'aset 2')
    await sql.query(
      `UPDATE sdl_sumda_aset SET status='Dihapus', status_sebelum='Aktif', usulan_by=$2, usulan_at=now(), decided_by=$3, decided_at=now()
      WHERE id=$1::uuid`,
      [a2.id, op.id, kabag.id],
    )
    const gk = await gantiNama('sumda-kondisi-aset', kKN, `${UJI} Kondisi Baru`)
    const kondisi = (
      await sql.query('SELECT kondisi FROM sdl_sumda_aset WHERE id = ANY($1::uuid[])', [[a1.id, a2.id]])
    ).rows.map((r) => r.kondisi)
    const kondisiP = (
      await sql.query('SELECT kondisi FROM sdl_sumda_aset_pemeliharaan WHERE aset_id=$1::uuid', [a1.id])
    ).rows.map((r) => r.kondisi)
    check(
      'kondisi: aset (termasuk Dihapus) + riwayat pemeliharaan ikut',
      gk.status === 200 &&
        gk.body.diperbarui === 3 &&
        kondisi.every((k) => k === `${UJI} Kondisi Baru`) &&
        kondisiP.every((k) => k === `${UJI} Kondisi Baru`),
      `${short(gk)} ${kondisi} ${kondisiP}`,
    )

    // Set R5H56 tidak berantai.
    const agama = (
      await sql.query("SELECT code, name FROM sdl_opsi_dropdown WHERE set_key='sumda-agama' ORDER BY seq LIMIT 1")
    ).rows[0]
    const ga = await gantiNama('sumda-agama', agama.code, agama.name)
    check('set R5H56: respons tanpa diperbarui', ga.status === 200 && !('diperbarui' in (ga.body ?? {})), short(ga))

    // Batas 10.000 baris.
    await sql.query(
      `INSERT INTO sdl_sumda_diklat(nama,jenis,tanggal_mulai,created_by,updated_by)
      SELECT $1 || g, $2, current_date, $3, $3 FROM generate_series(1, $4::int) g`,
      [`${UJI} Massal `, `${UJI} Jenis Baru`, op.id, MAKS_BERANTAI],
    )
    const gb = await gantiNama('sumda-jenis-diklat', kJD, `${UJI} Jenis Lain`)
    check(
      `> ${MAKS_BERANTAI} baris → 409 terlalu_banyak_dipakai, nama tidak berubah`,
      gb.status === 409 &&
        gb.body?.error === 'terlalu_banyak_dipakai' &&
        (await kodeDari('sumda-jenis-diklat', `${UJI} Jenis Baru`)) === kJD,
      short(gb),
    )
    await sql.query('DELETE FROM sdl_sumda_diklat WHERE nama LIKE $1', [`${UJI} Massal %`])

    log('\nD. Formulir lima modul')
    for (const [lbl, r] of [
      ['diklat', await diklat({ jenis: 'Jenis Liar' })],
      ['aset kategori', await aset({ kategori: 'Kategori Liar' })],
      ['aset kondisi', await aset({ kondisi: 'Kondisi Liar' })],
      ['pengadaan', await paket({ jenis: 'Konstruksi' })],
      ['kendaraan', await kendaraan({ jenis: 'JENIS LIAR' })],
    ])
      check(
        `${lbl} di luar daftar → 400 pilihan_tidak_dikenal`,
        r.status === 400 && r.body?.error === 'pilihan_tidak_dikenal',
        short(r),
      )
    check('diklat jenis kosong → 400 invalid_input', (await diklat({ jenis: '' })).body?.error === 'invalid_input')
    const p1 = item(await paket({ jenis: 'jasa' }), 'paket')
    check('pengadaan huruf kecil → kanonik', p1.jenis === 'Jasa', p1.jenis)
    const v1 = item(await kendaraan({ jenis: 'sedan' }), 'kendaraan')
    check('kendaraan huruf kecil → kanonik SEDAN', v1.jenis === 'SEDAN', v1.jenis)
    const pid = (
      await call(ka, 'POST', `${S}/personel`, {
        nrp: nrpUji(NOMOR, '1'),
        nama: `${UJI} Personel`,
        jenis: 'Polri',
        pangkat: '',
        jabatan: '',
        bagian: '',
        tmtPangkatPertama: '',
        tanggalPensiun: '2060-01-01',
        status: 'Aktif',
      })
    ).body?.item?.id
    const k1 = await call(op, 'POST', `${S}/kompetensi`, {
      personelId: pid,
      nama: `${UJI} Kompetensi`,
      kategori: 'kursus',
      nomor: '',
      penerbit: '',
      tanggalTerbit: '',
      berlakuSampai: '',
      catatan: '',
    })
    check('kompetensi huruf kecil → kanonik Kursus', k1.status === 201 && k1.body.item.kategori === 'Kursus', short(k1))
    check(
      'kompetensi di luar daftar → 400',
      (
        await call(op, 'POST', `${S}/kompetensi`, {
          personelId: pid,
          nama: `${UJI} Kompetensi`,
          kategori: 'Liar',
          nomor: '',
          penerbit: '',
          tanggalTerbit: '',
          berlakuSampai: '',
          catatan: '',
        })
      ).body?.error === 'pilihan_tidak_dikenal',
    )
    await sql.query("UPDATE sdl_sumda_kendaraan SET jenis='JENIS LAMA UJI' WHERE id=$1::uuid", [v1.id])
    const vd = (await call(op, 'GET', `${S}/kendaraan/${v1.id}`)).body.item
    const isiV = (o = {}) => ({
      golongan: vd.golongan,
      jenis: vd.jenis,
      merekTipe: vd.merekTipe,
      nopolDinas: vd.nopolDinas,
      nomorMesin: vd.nomorMesin,
      nomorRangka: vd.nomorRangka,
      tahun: vd.tahun,
      cc: vd.cc,
      kondisi: vd.kondisi,
      bbm: vd.bbm,
      kodeBarang: vd.kodeBarang ?? '',
      nup: vd.nup,
      subsatker: vd.subsatker,
      luarSatker: vd.luarSatker,
      tanggalPajak: vd.tanggalPajak ?? '',
      tanggalStnk: vd.tanggalStnk ?? '',
      jadwalServis: vd.jadwalServis ?? '',
      catatan: 'diubah',
      version: vd.version,
      ...o,
    })
    const tetap = await call(op, 'PATCH', `${S}/kendaraan/${v1.id}`, isiV())
    check(
      'kendaraan: nilai lama di luar daftar dipertahankan → 200',
      tetap.status === 200 && tetap.body.item.jenis === 'JENIS LAMA UJI',
      short(tetap),
    )
    const liar = await call(
      op,
      'PATCH',
      `${S}/kendaraan/${v1.id}`,
      isiV({ jenis: 'JENIS LAMA UJI 2', version: tetap.body.item.version }),
    )
    check(
      'kendaraan: nilai lain di luar daftar → 400',
      liar.status === 400 && liar.body?.error === 'pilihan_tidak_dikenal',
      short(liar),
    )
    // Formulir terbuka sebelum ganti nama → versi naik → 409.
    const d3 = item(await diklat({ jenis: 'Kursus' }), 'diklat 3')
    const kJD2 = await tambahPilihan('sumda-jenis-diklat', `${UJI} Basi`)
    const d4 = item(await diklat({ jenis: `${UJI} Basi` }), 'diklat 4')
    await gantiNama('sumda-jenis-diklat', kJD2, `${UJI} Basi Baru`)
    const basi = await call(op, 'PATCH', `${S}/diklat/${d4.id}`, {
      nama: d4.nama,
      jenis: `${UJI} Basi`,
      penyelenggara: '',
      lokasi: '',
      nomorSurat: '',
      tanggalMulai: hari,
      tanggalSelesai: '',
      catatan: '',
      version: d4.version,
    })
    check(
      'formulir basi sesudah ganti nama → 409 version_conflict',
      basi.status === 409 && basi.body?.error === 'version_conflict',
      short(basi),
    )
    check('diklat lain tidak tersentuh', (await sidik(d3.id)).version === d3.version)

    log('\nE. Hapus pilihan')
    const h1 = await call(sa, 'DELETE', `${M}/sumda-jenis-diklat/${kJD}`)
    check(
      'dipakai diklat (terarsip + hidup) → 409 code_in_use',
      h1.status === 409 && h1.body?.error === 'code_in_use',
      short(h1),
    )
    await sql.query('UPDATE sdl_sumda_diklat SET deleted_at=now() WHERE jenis=$1', [`${UJI} Jenis Baru`])
    check(
      'hanya dipakai baris terarsip → 200',
      (await call(sa, 'DELETE', `${M}/sumda-jenis-diklat/${kJD}`)).status === 200,
    )
    check(
      'kondisi hanya dipakai aset Dihapus + riwayatnya → 409 (aset 1 hidup)',
      (await call(sa, 'DELETE', `${M}/sumda-kondisi-aset/${kKN}`)).status === 409,
    )
    const kJP = await tambahPilihan('sumda-jenis-paket', `${UJI} Paket`)
    const p2 = item(await paket({ jenis: `${UJI} Paket` }), 'paket 2')
    await sql.query("UPDATE sdl_sumda_pengadaan SET status='Dibatalkan', catatan='Dibatalkan uji' WHERE id=$1::uuid", [
      p2.id,
    ])
    check(
      'pengadaan Dibatalkan tetap memakai → 409 (K5)',
      (await call(sa, 'DELETE', `${M}/sumda-jenis-paket/${kJP}`)).status === 409,
    )

    log('\nF. Filter, ekspor, laporan, rute opsi')
    check('filter diklat jenis huruf kecil → 200', (await call(op, 'GET', `${S}/diklat?jenis=kursus`)).status === 200)
    check('filter diklat jenis tak dikenal → 400', (await call(op, 'GET', `${S}/diklat?jenis=Liar`)).status === 400)
    check('filter aset kondisi tak dikenal → 400', (await call(op, 'GET', `${S}/aset?kondisi=Liar`)).status === 400)
    check(
      'filter pengadaan jenis tak dikenal → 400',
      (await call(op, 'GET', `${S}/pengadaan?jenis=Liar`)).status === 400,
    )
    check(
      'ekspor pengadaan jenis Jasa → 200',
      (await call(op, 'GET', `${S}/pengadaan/ekspor.csv?jenis=Jasa`)).status === 200,
    )
    const ao = await call(op, 'GET', `${S}/aset/opsi`)
    check(
      '/aset/opsi: kategori, kondisi, perKondisi',
      ao.status === 200 &&
        ao.body.kategori.includes('Komputer') &&
        ao.body.kondisi[0] === 'Baik' &&
        ao.body.perKondisi.some((x) => x.label === `${UJI} Kondisi Baru` && x.jumlah === 1),
      short(ao),
    )
    check('/aset/opsi kabag (inventaris.read) → 200', (await call(kabag, 'GET', `${S}/aset/opsi`)).status === 200)
    check(
      '/aset/opsi kaurmin → 403, Superadmin → 403',
      (await call(kaur, 'GET', `${S}/aset/opsi`)).status === 403 &&
        (await call(sa, 'GET', `${S}/aset/opsi`)).status === 403,
    )
    const lap = await call(kabag, 'GET', `${S}/laporan/ringkasan`)
    check(
      'laporan perKondisi ikut daftar',
      lap.status === 200 &&
        lap.body.aset.perKondisi[0].label === 'Baik' &&
        lap.body.aset.perKondisi.some((x) => x.label === `${UJI} Kondisi Baru`),
      short(lap),
    )
    check(
      'ekspor laporan aset kondisi tak dikenal → 400',
      (await call(kabag, 'GET', `${S}/laporan/ekspor/aset?kondisi=Liar`)).status === 400,
    )
    check(
      'ekspor laporan aset kondisi Baik → 200',
      (await call(kabag, 'GET', `${S}/laporan/ekspor/aset?kondisi=baik`)).status === 200,
    )
    const capKaur = (await call(kaur, 'GET', `${S}/pengadaan/capabilities`)).body
    check(
      'capabilities pengadaan tanpa hak → jenis []',
      Array.isArray(capKaur?.opsi?.jenis) && capKaur.opsi.jenis.length === 0,
      JSON.stringify(capKaur?.opsi),
    )
    const vo = (await call(op, 'GET', `${S}/kendaraan/opsi`)).body
    check(
      '/kendaraan/opsi: jenis dari daftar (abjad) + jenisLama',
      vo.jenis.includes('SEDAN') &&
        vo.jenisLama.includes('JENIS LAMA UJI') &&
        vo.jenis.join() === [...vo.jenis].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())).join(),
      JSON.stringify(vo).slice(0, 200),
    )
    for (const [p, k] of [
      ['diklat/opsi', 'jenis'],
      ['kompetensi/opsi', 'kategori'],
    ]) {
      const r = await call(op, 'GET', `${S}/${p}`)
      check(`/${p} → ${k}`, r.status === 200 && Array.isArray(r.body[k]) && r.body[k].length >= 2, short(r))
    }

    log('\nG. Impor DATA R4')
    const kirim = (qs, bytes) =>
      call(op, 'POST', `${S}/kendaraan/impor?${qs}`, undefined, {
        multipart: [{ name: 'file', filename: 'uji-r5h57.xlsx', contentType: XLSX_TYPE, bytes }],
      })
    const baris = (n, jenis) => [
      n,
      jenis,
      'MERK',
      '',
      '',
      `${RANGKA}IMP${String(n).padStart(3, '0')}`,
      '',
      '',
      'X',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ]
    const b1 = berkasR4([baris(1, 'sedan'), baris(2, `${UJI} JEEP`), baris(3, `${UJI} jeep`), baris(4, '--')])
    const pr = await kirim('mode=pratinjau&golongan=R4', b1)
    check(
      'pratinjau: masterBaru 1 jenis, "--" galat jenis_tidak_sah',
      pr.status === 200 &&
        pr.body.masterBaru.jenis.join() === `${UJI} JEEP` &&
        pr.body.galat.some((x) => x.kode === 'jenis_tidak_sah'),
      short(pr),
    )
    const sv = await kirim(`mode=simpan&golongan=R4&sidik=${pr.body.sidik}&harap=${pr.body.harap}`, b1)
    check('simpan → 200, masterBaru.jenis = 1', sv.status === 200 && sv.body.masterBaru?.jenis === 1, short(sv))
    const vj = (
      await sql.query(
        `SELECT jenis FROM sdl_sumda_kendaraan WHERE nomor_rangka LIKE '${RANGKA}IMP%' ORDER BY nomor_rangka`,
      )
    ).rows.map((r) => r.jenis)
    check('jenis tersimpan kanonik', vj.join() === `SEDAN,${UJI} JEEP,${UJI} JEEP`, vj.join())
    const pr2 = await kirim('mode=pratinjau&golongan=R4', b1)
    check('impor ulang: masterBaru kosong', pr2.status === 200 && pr2.body.masterBaru.jenis.length === 0, short(pr2))
    const banyak = berkasR4(Array.from({ length: 101 }, (_, i) => baris(100 + i, `${UJI} JENIS ${i}`)))
    const pr3 = await kirim('mode=pratinjau&golongan=R4', banyak)
    check(
      '101 jenis baru: 100 masterBaru, 1 galat pilihan_baru_terlalu_banyak',
      pr3.status === 200 &&
        pr3.body.masterBaru.jenis.length === 100 &&
        pr3.body.galat.filter((x) => x.kode === 'pilihan_baru_terlalu_banyak').length === 1,
      short(pr3),
    )
    // Ganti nama lalu impor nama lama → kode bentrok → kode turunan (S1).
    const kJeep = await kodeDari('sumda-jenis-kendaraan', `${UJI} JEEP`)
    await gantiNama('sumda-jenis-kendaraan', kJeep, `${UJI} JEEP BARU`)
    const b2 = berkasR4([baris(300, `${UJI} JEEP`)])
    const pr4 = await kirim('mode=pratinjau&golongan=R4', b2)
    const sv4 = await kirim(`mode=simpan&golongan=R4&sidik=${pr4.body.sidik}&harap=${pr4.body.harap}`, b2)
    const kTurunan = await kodeDari('sumda-jenis-kendaraan', `${UJI} JEEP`)
    check(
      'nama lama diimpor lagi → pilihan baru berkode turunan',
      sv4.status === 200 && kTurunan && kTurunan !== kJeep,
      `${short(sv4)} ${kTurunan}`,
    )

    // Review D4: daftar Jenis Kendaraan penuh (MAKS_DAFTAR_IMPOR) → jenis baru galat `daftar_penuh`.
    const isi = (
      await sql.query("SELECT count(*)::int AS n FROM sdl_opsi_dropdown WHERE set_key='sumda-jenis-kendaraan'")
    ).rows[0].n
    const pengisi = Array.from({ length: Math.max(0, MAKS_DAFTAR_IMPOR - 2 - isi) }, (_, i) => `${UJI} ISI ${i}`)
    await sql.query(
      `INSERT INTO sdl_opsi_dropdown(set_key,code,name) SELECT 'sumda-jenis-kendaraan', 'JKUJ' || upper(substr(md5(x), 1, 12)), x
      FROM unnest($1::text[]) AS x ON CONFLICT DO NOTHING`,
      [pengisi],
    )
    const pr5 = await kirim(
      'mode=pratinjau&golongan=R4',
      berkasR4(Array.from({ length: 5 }, (_, i) => baris(400 + i, `${UJI} PENUH ${i}`))),
    )
    check(
      `daftar ${MAKS_DAFTAR_IMPOR - 2}: 2 jenis baru diterima, 3 galat daftar_penuh`,
      pr5.status === 200 &&
        pr5.body.masterBaru.jenis.length === 2 &&
        pr5.body.galat.filter((x) => x.kode === 'daftar_penuh').length === 3,
      short(pr5),
    )
    await sql.query("DELETE FROM sdl_opsi_dropdown WHERE set_key='sumda-jenis-kendaraan' AND name = ANY($1::text[])", [
      pengisi,
    ])
    const vo2 = (await call(op, 'GET', `${S}/kendaraan/opsi`)).body
    check('/kendaraan/opsi tetap terbatas', vo2.jenis.length <= MAKS_DAFTAR_BACA)

    log('\nH. Balapan')
    // Review D1 (K17): impor simpan ‖ ganti nama jenis yang dipakai impor → tanpa 503/deadlock, tanpa jenis yatim.
    await siapkanPilihan(sql, 'sumda-jenis-kendaraan', 'JK', [`${UJI} BALAP`])
    const kBalap = await kodeDari('sumda-jenis-kendaraan', `${UJI} BALAP`)
    const b6 = berkasR4(Array.from({ length: 30 }, (_, i) => baris(500 + i, `${UJI} BALAP`)))
    const pr6 = await kirim('mode=pratinjau&golongan=R4', b6)
    const [sv6, gn6] = await Promise.all([
      kirim(`mode=simpan&golongan=R4&sidik=${pr6.body.sidik}&harap=${pr6.body.harap}`, b6),
      gantiNama('sumda-jenis-kendaraan', kBalap, `${UJI} BALAP BARU`),
    ])
    const yatimV = (
      await sql.query(`SELECT count(*)::int AS n FROM sdl_sumda_kendaraan k WHERE k.nomor_rangka LIKE '${RANGKA}IMP5%'
      AND NOT EXISTS(SELECT 1 FROM sdl_opsi_dropdown x WHERE x.set_key='sumda-jenis-kendaraan' AND lower(x.name)=lower(k.jenis))`)
    ).rows[0].n
    check(
      'impor simpan ‖ ganti nama: keduanya 200, tanpa jenis yatim',
      sv6.status === 200 && gn6.status === 200 && yatimV === 0,
      `${sv6.status} ${gn6.status} yatim ${yatimV}`,
    )
    const kH = await tambahPilihan('sumda-kategori-aset', `${UJI} Balap`)
    const hasil = await Promise.all([
      gantiNama('sumda-kategori-aset', kH, `${UJI} Balap Baru`),
      ...Array.from({ length: 20 }, () => aset({ kategori: `${UJI} Balap` })),
    ])
    const sisa = (await sql.query('SELECT count(*)::int AS n FROM sdl_sumda_aset WHERE kategori=$1', [`${UJI} Balap`]))
      .rows[0].n
    check(
      'ganti nama ‖ 20 POST nama lama: tanpa sisa nama lama',
      hasil[0].status === 200 &&
        sisa === 0 &&
        hasil.slice(1).every((r) => r.status === 201 || r.body?.error === 'pilihan_tidak_dikenal'),
      `sisa ${sisa}`,
    )
    const kH2 = await tambahPilihan('sumda-kategori-aset', `${UJI} Yatim`)
    const [hapus, ...simpan] = await Promise.all([
      call(sa, 'DELETE', `${M}/sumda-kategori-aset/${kH2}`),
      ...Array.from({ length: 10 }, () => aset({ kategori: `${UJI} Yatim` })),
    ])
    const yatim = (
      await sql.query(
        `SELECT count(*)::int AS n FROM sdl_sumda_aset a WHERE a.kategori=$1
      AND NOT EXISTS(SELECT 1 FROM sdl_opsi_dropdown x WHERE x.set_key='sumda-kategori-aset' AND lower(x.name)=lower(a.kategori))`,
        [`${UJI} Yatim`],
      )
    ).rows[0].n
    check('hapus ‖ simpan: tanpa baris yatim', yatim === 0, `${hapus.status} ${simpan.map((r) => r.status).join(',')}`)
  } finally {
    log('\nI. Pembersihan')
    await bersihkan()
    for (const set of ENAM) await hapusPilihanBaru(sql, set, potret.get(set))
    await sql.query(
      `DELETE FROM sdl_audit_events WHERE created_at >= $1 AND actor_id = ANY($2::uuid[])
      AND (subject_type='master_data' OR event_key IN ('subbagsumda.kendaraan.impor','subbagsumda.pengadaan.export','subbagsumda.laporan.export'))`,
      [mulai, [op.id, kabag.id, sa.id]],
    )
    const sisa = (
      await sql.query('SELECT count(*)::int AS n FROM sdl_opsi_dropdown WHERE set_key = ANY($1) AND name ILIKE $2', [
        ENAM,
        `${UJI}%`,
      ])
    ).rows[0].n
    check('tidak ada pilihan uji tersisa', sisa === 0, `${sisa}`)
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
