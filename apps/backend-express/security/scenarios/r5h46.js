import { createServer } from 'node:http'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { buildXlsx } from '../../src/http/xlsx.js'
import { contains, equal, status } from '../assert.js'
import { Browser } from '../browser.js'

const V = '/api/v1/subbagsumda/kendaraan'
const A = '/api/v1/subbagsumda/aset'
const raw = (s) => Buffer.from(s, 'utf8')
const PROTO_ASLI = new Set(Object.getOwnPropertyNames(Object.prototype))
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
    '3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n',
  'latin1',
)
const PALSU = '00000000-0000-4000-8000-000000000000'

async function appLain(env, configLain) {
  const server = createServer(
    createApp({
      pool: env.pool,
      config: { ...env.config, ...configLain },
      mailer: new Mailer({ host: '', port: 587, username: '', password: '', from: '' }),
    }),
  )
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) }
}

/** Berkas DATA R4 sintetis (judul dua baris, tanda X). */
function berkasR4(baris) {
  return buildXlsx([
    {
      name: 'Sheet1',
      rows: [
        [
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
        ],
        ['', 'JENIS', 'MERK', 'DINAS', '', '', '', '', 'BB', 'RR', 'RB', 'PERTAMAX', 'SOLAR', '', '', ''],
        ...baris,
      ],
    },
  ])
}

export async function verifyR5H46SumdaKendaraan({ env }) {
  const R = 'subbagsumda.kendaraan.read'
  const M = 'subbagsumda.kendaraan.manage'
  const AP = 'subbagsumda.kendaraan.approve'
  const roles = {
    br_r5h46_penuh: [
      R,
      M,
      AP,
      'subbagsumda.personel.read',
      'subbagsumda.personel.create',
      'subbagsumda.inventaris.read',
      'subbagsumda.aset.manage',
    ],
    br_r5h46_op: [R, M],
    br_r5h46_apr: [R, AP],
    br_r5h46_baca: [R],
    br_r5h46_kelola: [M],
  }
  for (const [role, perms] of Object.entries(roles)) {
    await env.createRole(role, role)
    await env.grantPermissions(role, perms)
  }
  // R5H57: Jenis Kendaraan wajib dari daftar Superadmin (migrasi 106; database ephemeral kosong).
  await env.pool.query(
    "INSERT INTO sdl_opsi_dropdown(set_key,code,name) VALUES('sumda-jenis-kendaraan','JKSEDAN','SEDAN') ON CONFLICT DO NOTHING",
  )
  // Batas CAPTCHA 60/menit per IP dihitung lintas skenario: baris skenario sebelumnya dimundurkan (pola r5h31.js).
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role, scope] of [
    ['ka_r5h46', 'br_r5h46_penuh', 'unit'],
    ['op_r5h46', 'br_r5h46_op', 'assigned'],
    ['op2_r5h46', 'br_r5h46_op', 'own'],
    ['apr_r5h46', 'br_r5h46_apr', 'unit'],
    ['baca_r5h46', 'br_r5h46_baca', 'unit'],
    ['kelola_r5h46', 'br_r5h46_kelola', 'unit'],
  ]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagsumda')
    await env.grant(users[name].id, role, 'subbagsumda', scope, { reason: 'Isolated R5H46 grant only' })
  }
  const luar = await env.createUser('luar_r5h46')
  await env.attachUnit(luar.id, 'subbagren')
  await env.grant(luar.id, 'br_r5h46_penuh', 'subbagren', 'unit', { reason: 'Isolated R5H46 grant only' })

  const anon = await env.newBrowser()
  const [ka, op, op2, apr, baca, kelola, sLuar] = await Promise.all(
    ['ka_r5h46', 'op_r5h46', 'op2_r5h46', 'apr_r5h46', 'baca_r5h46', 'kelola_r5h46', 'luar_r5h46'].map((u) =>
      env.newSession(u),
    ),
  )
  const sa = await env.loginSuperadmin()
  const json = (r) => JSON.parse(r.text)
  const item = (r) => {
    const j = JSON.parse(r.text)
    if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 200)}`)
    return j.item
  }
  let urut = 0
  const isi = (extra = {}) => {
    const s = String(++urut).padStart(3, '0')
    return {
      golongan: 'R4',
      jenis: 'Sedan',
      merekTipe: 'Uji Keamanan',
      nopolDinas: `9${s}-46`,
      nomorMesin: `MSN${s}`,
      nomorRangka: `SECR46RANGKA${s}`,
      tahun: 2020,
      cc: 2000,
      kondisi: 'Baik',
      bbm: 'PERTAMAX',
      kodeBarang: '',
      nup: null,
      subsatker: 'Dit Intel',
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
  const aksi = (s, it, act, extra = {}) =>
    s.call('POST', `${V}/${it.id}/aksi`, { aksi: act, catatan: '', version: it.version, ...extra }, true)
  const lihat = async (s, id) => item(await s.call('GET', `${V}/${id}`))
  const serah = (s, it, data = {}, opsi = {}) =>
    s.upload(`${V}/${it.id}/serah-terima`, {
      filename: 'ba-serah.pdf',
      data: PDF,
      fields: {
        data: JSON.stringify({ tanggal: '2026-01-02', pemegangTeks: 'Pemegang Baru', version: it.version, ...data }),
      },
      ...opsi,
    })
  const sk = (s, it, opsi = {}) =>
    s.upload(`${V}/${it.id}/lampiran`, {
      filename: 'sk-hapus.pdf',
      data: PDF,
      fields: { jenis: 'SK_PENGHAPUSAN' },
      ...opsi,
    })

  for (const path of [V, `${V}/capabilities`, `${V}/opsi`, `${V}/jadwal`, `${V}/rekap`, `${V}/impor/contoh`])
    status(await anon.call('GET', path), 401, `anonim GET ${path}`)
  for (const [m, path, b] of [
    ['GET', V],
    ['POST', V, isi()],
    ['GET', `${V}/rekap`],
    ['POST', `${V}/${PALSU}/aksi`, { aksi: 'perbaikan', catatan: '', version: 1 }],
    ['GET', `${V}/${PALSU}/lampiran/${PALSU}`],
  ]) {
    status(await sa.call(m, path, b ?? null, m !== 'GET'), 403, `Superadmin ${m} ${path}`)
  }
  const demo = await appLain(env, { demoSuperadminWorkspace: true })
  try {
    const b = await new Browser(demo.base).bootstrap()
    const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
    status(
      await b.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true),
      200,
      'login Superadmin di app demo',
    )
    status(await b.call('GET', V), 403, 'Superadmin demo GET kendaraan')
    status(await b.call('POST', V, isi(), true), 403, 'Superadmin demo POST kendaraan')
    status(await b.call('GET', `${V}/rekap?format=xlsx`), 403, 'Superadmin demo unduh rekap')
    contains(
      await b.call('GET', `${V}/capabilities`),
      '"canRead":false,"canManage":false,"canApprove":false',
      'Superadmin demo capabilities kosong',
    )
  } finally {
    await demo.close()
  }
  contains(
    await sLuar.call('GET', `${V}/capabilities`),
    '"canRead":false,"canManage":false,"canApprove":false',
    'grant unit lain capabilities',
  )
  status(await sLuar.call('GET', V), 403, 'grant unit lain GET')
  status(await sLuar.call('POST', V, isi(), true), 403, 'grant unit lain POST')

  contains(
    await baca.call('GET', `${V}/capabilities`),
    '"canRead":true,"canManage":false,"canApprove":false',
    'baca saja capabilities',
  )
  status(await baca.call('POST', V, isi(), true), 403, 'baca saja tambah')
  status(await apr.call('POST', V, isi(), true), 403, 'setuju-saja tambah')
  status(await kelola.call('GET', V), 403, 'kelola tanpa baca: daftar')
  status(
    await kelola.upload(`${V}/impor?mode=pratinjau&golongan=R4`, { filename: 'r4.xlsx', data: berkasR4([]) }),
    403,
    'kelola tanpa baca: impor',
  )
  status(
    await baca.upload(`${V}/impor?mode=pratinjau&golongan=R4`, { filename: 'r4.xlsx', data: berkasR4([]) }),
    403,
    'baca saja: impor',
  )
  status(await baca.call('GET', `${V}/impor/contoh`), 403, 'baca saja: berkas contoh')
  let k1 = item(await op.call('POST', V, isi(), true))
  status(await baca.call('PATCH', `${V}/${k1.id}`, { ...isi(), version: k1.version }, true), 403, 'baca saja PATCH')
  status(await serah(baca, k1), 403, 'baca saja serah terima')
  status(await serah(apr, k1), 403, 'setuju-saja serah terima')
  status(
    await baca.upload(`${V}/${k1.id}/lampiran`, { filename: 's.pdf', data: PDF, fields: { jenis: 'STNK' } }),
    403,
    'baca saja unggah',
  )
  status(
    await baca.call(
      'POST',
      `${V}/${k1.id}/servis`,
      { tanggal: '2026-01-01', jenis: 'PERBAIKAN', uraian: 'Uji servis', kondisi: 'Baik', version: k1.version },
      true,
    ),
    403,
    'baca saja servis',
  )
  status(await aksi(baca, k1, 'perbaikan'), 403, 'baca saja aksi')
  status(await aksi(apr, k1, 'perbaikan'), 403, 'setuju-saja ubah status')

  const ubahPemegang = await op.call(
    'PATCH',
    `${V}/${k1.id}`,
    {
      ...isi({
        nopolDinas: k1.nopolDinas,
        nomorRangka: k1.nomorRangka,
        nomorMesin: k1.nomorMesin,
        pemegangTeks: 'Orang Lain',
      }),
      version: k1.version,
    },
    true,
  )
  status(ubahPemegang, 409, 'PATCH mengganti pemegang')
  contains(ubahPemegang, 'pakai_serah_terima', 'kode pakai_serah_terima')
  status(await serah(op, k1, {}, { csrf: false }), 403, 'serah terima tanpa CSRF')
  const tanpaBa = await op.call(
    'POST',
    `${V}/${k1.id}/serah-terima`,
    { tanggal: '2026-01-02', pemegangTeks: 'X', version: k1.version },
    true,
  )
  equal(tanpaBa.status >= 400 && tanpaBa.status < 500, true, 'serah terima JSON tanpa BA ditolak')
  status(
    await op.upload(`${V}/${k1.id}/serah-terima`, { filename: 'b.pdf', data: PDF, fields: { data: '{}', lain: 'x' } }),
    400,
    'serah terima field asing',
  )
  status(await serah(op, k1, { x: 1 }), 400, 'serah terima kunci data asing')
  status(
    await op.upload(`${V}/${k1.id}/serah-terima`, {
      filename: 'b.pdf',
      data: PDF,
      fields: {
        data: `{"__proto__":{"polluted":1},"tanggal":"2026-01-02","pemegangTeks":"X","version":${k1.version}}`,
      },
    }),
    400,
    'serah terima kunci __proto__',
  )
  status(await serah(op, k1), 201, 'serah terima sah')
  k1 = await lihat(op, k1.id)
  const detail1 = json(await op.call('GET', `${V}/${k1.id}`))
  equal(detail1.pemegang.at(-1).asal, 'serah_terima', 'entri terakhir serah_terima')
  equal(Boolean(detail1.pemegang.at(-1).lampiranId), true, 'entri serah terima terikat BA')
  const baId = detail1.pemegang.at(-1).lampiranId
  contains(
    await op.call('DELETE', `${V}/${k1.id}/lampiran/${baId}`, null, true),
    'lampiran_tetap',
    'BA tidak bisa dihapus',
  )
  status(
    await op.upload(`${V}/${k1.id}/lampiran`, { filename: 'ba.pdf', data: PDF, fields: { jenis: 'BA_SERAH_TERIMA' } }),
    400,
    'BA lewat jalur lampiran (R8)',
  )

  let h1 = item(await op.call('POST', V, isi(), true))
  h1 = item(await aksi(op, h1, 'usulkan_hapus', { catatan: 'Rusak berat uji keamanan' }))
  contains(await aksi(apr, h1, 'setujui_hapus'), 'lampiran_wajib', 'setujui tanpa SK sejak usulan')
  status(await aksi(op2, h1, 'setujui_hapus'), 403, 'kelola tanpa setuju: setujui hapus')
  status(await sk(op, h1), 201, 'pengusul unggah SK')
  h1 = await lihat(op, h1.id)
  status(await aksi(apr, h1, 'setujui_hapus'), 200, 'pemutus lain menyetujui')
  let h2 = item(await ka.call('POST', V, isi(), true))
  h2 = item(await aksi(ka, h2, 'usulkan_hapus', { catatan: 'Usulan oleh Kasubbag uji' }))
  status(await sk(op, h2), 201, 'op unggah SK usulan Kasubbag')
  h2 = await lihat(ka, h2.id)
  contains(await aksi(ka, h2, 'setujui_hapus'), 'self_review_forbidden', 'pengusul tidak boleh memutus')
  let h3 = item(await op.call('POST', V, isi(), true))
  h3 = item(await aksi(op, h3, 'usulkan_hapus', { catatan: 'Usulan op untuk diuji' }))
  status(await sk(apr, h3), 403, 'setuju-saja tidak bisa unggah')
  status(await sk(ka, h3), 201, 'Kasubbag unggah sejak usulan')
  h3 = await lihat(ka, h3.id)
  contains(await aksi(ka, h3, 'setujui_hapus'), 'self_review_forbidden', 'pengunggah sejak usulan tidak boleh memutus')
  // R1: menyunting SEBELUM usulan tidak menghalangi (Kasubbag tunggal tidak terkunci permanen).
  let h4 = item(await op.call('POST', V, isi(), true))
  h4 = item(
    await ka.call(
      'PATCH',
      `${V}/${h4.id}`,
      {
        ...isi({
          nopolDinas: h4.nopolDinas,
          nomorRangka: h4.nomorRangka,
          nomorMesin: h4.nomorMesin,
          catatan: 'Disunting Kasubbag',
        }),
        version: h4.version,
      },
      true,
    ),
  )
  h4 = item(await aksi(op, h4, 'usulkan_hapus', { catatan: 'Usulan setelah suntingan' }))
  status(await sk(op, h4), 201, 'op unggah SK h4')
  h4 = await lihat(ka, h4.id)
  status(await aksi(ka, h4, 'setujui_hapus'), 200, 'penyunting SEBELUM usulan boleh memutus (R1)')
  let cekDb = ''
  try {
    await env.pool.query(
      "UPDATE sdl_sumda_kendaraan SET status='Dihapus',decided_by=usulan_by,decided_at=now() WHERE id=$1",
      [h3.id],
    )
  } catch (error) {
    cekDb = error.code
  }
  equal(cekDb, '23514', 'CHECK DB menolak pemutus = pengusul')
  status(await op.call('PATCH', `${V}/${h1.id}`, { ...isi(), version: 99 }, true), 409, 'Dihapus hanya-baca')

  let k2 = item(await op.call('POST', V, isi(), true))
  const up2 = await op.upload(`${V}/${k2.id}/lampiran`, { filename: 'stnk.pdf', data: PDF, fields: { jenis: 'STNK' } })
  status(up2, 201, 'unggah STNK')
  const lid2 = json(up2).id
  k2 = await lihat(op, k2.id)
  status(await ka.call('GET', `${V}/${k1.id}/lampiran/${lid2}`), 404, 'lampiran kendaraan lain lewat kendaraan A')
  status(await op.call('DELETE', `${V}/${k1.id}/lampiran/${lid2}`, null, true), 404, 'hapus lampiran kendaraan lain')
  const entriK2 = json(await op.call('GET', `${V}/${k2.id}`)).pemegang.at(-1).id
  status(await serah(op, k1, { koreksiDari: entriK2 }), 400, 'koreksi entri milik kendaraan lain')
  const entriLama = detail1.pemegang[0].id
  contains(await serah(op, k1, { koreksiDari: entriLama }), 'bukan_entri_terakhir', 'koreksi entri lama (R5)')
  let aset = item(
    await ka.call(
      'POST',
      A,
      {
        kodeBmn: 'SEC-KD-001',
        nama: 'Aset Uji Kendaraan',
        kategori: 'Elektronik',
        merekTipe: '',
        tahunPerolehan: null,
        jumlah: 1,
        satuan: 'unit',
        lokasi: 'Gudang',
        kondisi: 'Baik',
        penanggungJawabId: null,
        penanggungJawabTeks: '',
        jadwalPemeliharaan: '',
        catatan: '',
      },
      true,
    ),
  )
  const upA = await ka.upload(`${A}/${aset.id}/lampiran`, { filename: 'aset.pdf', data: PDF })
  status(upA, 201, 'unggah lampiran aset')
  aset = { ...aset, lid: json(upA).id }
  status(await ka.call('GET', `${A}/${aset.id}/lampiran/${lid2}`), 404, 'lampiran kendaraan lewat jalur aset')
  status(await ka.call('GET', `${V}/${k2.id}/lampiran/${aset.lid}`), 404, 'lampiran aset lewat jalur kendaraan')
  status(
    await op.call(
      'POST',
      `${V}/${k2.id}/servis`,
      {
        tanggal: '2026-01-01',
        jenis: 'PERBAIKAN',
        uraian: 'Uji silang',
        kondisi: 'Baik',
        koreksiDari: PALSU,
        version: k2.version,
      },
      true,
    ),
    400,
    'koreksi servis fiktif',
  )

  status(await op.call('POST', V, isi(), false), 403, 'tambah tanpa CSRF')
  status(await op.call('POST', V, isi(), true, { origin: 'https://evil.example' }), 403, 'tambah Origin asing')
  status(
    await op.upload(`${V}/${k2.id}/lampiran`, { filename: 's.pdf', data: PDF, fields: { jenis: 'STNK' }, csrf: false }),
    403,
    'unggah tanpa CSRF',
  )
  status(
    await op.upload(`${V}/impor?mode=pratinjau&golongan=R4`, { filename: 'r4.xlsx', data: berkasR4([]), csrf: false }),
    403,
    'impor tanpa CSRF',
  )
  status(await op.call('POST', V, { ...isi(), x: 1 }, true), 400, 'field asing')
  status(await op.call('POST', V, raw('{"__proto__":{"polluted":1},"golongan":"R4"}'), true), 400, 'kunci __proto__')
  status(await op.call('POST', V, isi({ tahun: '2020' }), true), 400, 'tahun bukan bilangan')
  status(await op.call('POST', V, isi({ kodeBarang: '3090402031' }), true), 400, 'Kode Barang tanpa NUP (R3)')
  status(await op.call('POST', V, isi({ catatan: 'mobil​dinas' }), true), 400, 'catatan zero-width')
  status(await op.call('POST', V, isi({ pemegangPersonelId: 'x', pemegangTeks: '' }), true), 400, 'pemegang bukan UUID')
  status(await op.call('POST', V, isi({ golongan: 'R6' }), true), 400, 'golongan di luar daftar')
  const ganda = await op.call(
    'POST',
    V,
    isi({ nomorRangka: k2.nomorRangka.toLowerCase().replace('RANGKA', 'rangka ') }),
    true,
  )
  status(ganda, 409, 'nomor rangka beda spasi/huruf')
  contains(ganda, 'nomor_rangka_ganda', 'kode nomor_rangka_ganda')
  for (const qs of [
    'size=7',
    'page=0',
    'golongan=R6',
    'status=Hilang',
    'kondisi=X',
    'luarSatker=true',
    'tanpaNup=0',
    'tahap=H-30',
    'jadwal=servis&tahap=H-30',
    'jadwal=x',
    'q=a&q=b',
  ]) {
    status(await op.call('GET', `${V}?${qs}`), 400, `query ${qs}`)
  }
  status(await op.call('GET', `${V}/rekap?format=pdf`), 400, 'rekap format tak dikenal')
  status(
    await op.upload(`${V}/impor?mode=pratinjau&golongan=R6`, { filename: 'r4.xlsx', data: berkasR4([]) }),
    400,
    'impor golongan tak sah',
  )
  status(
    await op.upload(`${V}/impor?mode=pratinjau&golongan=R4&x=1`, { filename: 'r4.xlsx', data: berkasR4([]) }),
    400,
    'impor kueri asing',
  )
  // Review R5H46 D1: judul ribuan kolom (NOMOR RANGKA di ujung, sub-judul di kiri) ditolak cepat, tidak memindai kuadratik.
  const lebar = buildXlsx([
    { name: 'Sheet1', rows: [[...Array(3000).fill(''), 'JENIS', 'NOMOR RANGKA'], Array(3000).fill('X')] },
  ])
  const mulaiLebar = Date.now()
  const rLebar = await op.upload(`${V}/impor?mode=pratinjau&golongan=R4`, { filename: 'lebar.xlsx', data: lebar })
  status(rLebar, 400, 'impor judul terlalu lebar')
  contains(rLebar, 'kolom_terlalu_banyak', 'kode kolom_terlalu_banyak')
  equal(Date.now() - mulaiLebar < 2000, true, 'judul lebar ditolak < 2 detik')
  equal(
    Object.getOwnPropertyNames(Object.prototype)
      .filter((x) => !PROTO_ASLI.has(x))
      .join(','),
    '',
    'prototipe Object tidak tercemar',
  )
  for (const path of [V, `${V}/${k2.id}`, `${V}/jadwal`, `${V}/rekap`, `${V}/opsi`])
    equal((await op.call('GET', path)).headers.get('cache-control'), 'no-store', `no-store ${path}`)
  const dl = await baca.call('GET', `${V}/${k2.id}/lampiran/${lid2}`)
  status(dl, 200, 'baca saja unduh lampiran')
  for (const [h, want] of [
    ['x-content-type-options', 'nosniff'],
    ['content-security-policy', 'sandbox'],
    ['cache-control', 'no-store'],
  ])
    equal(dl.headers.get(h), want, `header ${h}`)
  status(
    await baca.call('GET', `${V}/${h1.id}/lampiran/${json(await baca.call('GET', `${V}/${h1.id}`)).lampiran[0].id}`),
    200,
    'lampiran kendaraan Dihapus tetap terbaca',
  )

  const berkas = berkasR4([
    [
      1,
      'SEDAN',
      'MAZDA',
      '9001 - 46',
      'MSNIMP1',
      'SECR46IMPOR001',
      2017,
      '2.500',
      'X',
      '',
      '',
      'X',
      '',
      'Pemegang Lama',
      'Pemegang Sekarang',
      'DIT INTEL / LUAR SATKER',
    ],
    [
      2,
      'JEEP',
      'RUBICON',
      '-',
      'MSNIMP2',
      k2.nomorRangka,
      2011,
      3000,
      'X',
      '',
      '',
      '',
      'X',
      '',
      'Bukan Pemegang Tersimpan',
      'DIT TINDAK',
    ],
  ])
  const pr = await op.upload(`${V}/impor?mode=pratinjau&golongan=R4`, { filename: 'r4.xlsx', data: berkas })
  status(pr, 200, 'pratinjau impor')
  const p = json(pr)
  equal(`${p.ringkasan.baru}.${p.ringkasan.berubah}`, '1.1', 'pratinjau 1 baru, 1 berubah')
  equal(
    p.peringatan.some((w) => w.kode === 'pemegang_beda'),
    true,
    'peringatan pemegang_beda',
  )
  status(
    await op.upload(`${V}/impor?mode=simpan&golongan=R4&sidik=${'0'.repeat(64)}&harap=${p.harap}`, {
      filename: 'r4.xlsx',
      data: berkas,
    }),
    409,
    'sidik berbeda',
  )
  status(
    await op.upload(`${V}/impor?mode=simpan&golongan=R4&sidik=${p.sidik}&harap=${p.harap}`, {
      filename: 'r4.xlsx',
      data: berkas,
    }),
    200,
    'simpan impor',
  )
  const k2b = await lihat(op, k2.id)
  equal(k2b.pemegang?.teks, k2.pemegang?.teks, 'impor tidak mengubah pemegang (R9)')
  equal(k2b.subsatker, k2.subsatker, 'impor tidak mengubah subsatker (R9)')
  const baru = json(await op.call('GET', `${V}?q=SECR46IMPOR001`)).items[0]
  equal(
    `${baru?.subsatker}|${baru?.luarSatker}|${baru?.cc}|${baru?.nopolDinas}`,
    'DIT INTEL|true|2500|9001 - 46',
    'baris baru ternormal',
  )
  equal(
    json(await op.call('GET', `${V}/${baru.id}`))
      .pemegang.map((e) => `${e.asal}:${e.teks}`)
      .join(','),
    'impor:Pemegang Lama,impor:Pemegang Sekarang',
    'dua entri impor (R10)',
  )
  const rk = json(await baca.call('GET', `${V}/rekap`))
  equal(rk.total, json(await baca.call('GET', `${V}?size=100`)).total, 'rekap total = daftar')

  const audit = (
    await env.pool.query("SELECT metadata::text AS m FROM sdl_audit_events WHERE subject_type='subbagsumda.kendaraan'")
  ).rows
    .map((r) => r.m)
    .join('\n')
  equal(
    /SECR46|MSN0|9001|Pemegang|ba-serah|sk-hapus/i.test(audit),
    false,
    'audit tanpa nomor rangka/mesin/nopol/nama/berkas',
  )

  const opId = users.op_r5h46.id
  await env.pool.query(
    "UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1",
    [opId],
  )
  try {
    status(await op.call('GET', V), 403, 'grant kedaluwarsa')
  } finally {
    await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [opId])
  }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='br_r5h46_op'")
  try {
    status(await op.call('GET', V), 403, 'role nonaktif')
  } finally {
    await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='br_r5h46_op'")
  }
  await env.pool.query("DELETE FROM sdl_role_permissions WHERE role_key='br_r5h46_op' AND permission_key=$1", [M])
  try {
    status(await op.call('POST', V, isi(), true), 403, 'permission manage dicabut')
  } finally {
    await env.grantPermissions('br_r5h46_op', [M])
  }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [opId])
  try {
    status(await op.call('POST', V, isi(), true), 403, 'must_change_password POST')
  } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [opId])
  }
  status(await op.call('GET', V), 200, 'operator pulih')

  const tanpaKunci = await appLain(env, { evidenceKey: null })
  try {
    const b = await new Browser(tanpaKunci.base).bootstrap()
    await b.login('op_r5h46', 200)
    const r = await b.upload(`${V}/${k2.id}/lampiran`, { filename: 'c.pdf', data: PDF, fields: { jenis: 'STNK' } })
    status(r, 503, 'unggah tanpa kunci evidence')
    contains(r, 'evidence_encryption_unavailable', 'kode enkripsi tidak tersedia')
    status(await b.call('GET', `${V}/${k2.id}/lampiran/${lid2}`), 503, 'unduh tanpa kunci evidence (fail-closed)')
  } finally {
    await tanpaKunci.close()
  }

  await env.revokeGrants(opId, 'br_r5h46_op')
  status(await op.call('GET', V), 403, 'grant dicabut')
}
