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
const B = '/api/v1/subbagsumda/pengadaan'
const PREFIX = 'UJI-R5H36-'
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
const unggah = (a, path, bytes = PDF, filename = 'bast.pdf') =>
  call(a, 'POST', path, undefined, { multipart: [{ name: 'file', filename, contentType: 'application/pdf', bytes }] })
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 180)}`
const hdr = (r, k) => r.headers.get?.(k) ?? r.headers[k] ?? ''
const tambah = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

async function bersihkan() {
  const ids = (await sql.query(`SELECT id::text FROM sdl_sumda_pengadaan WHERE nama LIKE '${PREFIX}%'`)).rows.map(
    (r) => r.id,
  )
  // R5H51: isian Persiapan (FK RESTRICT) dihapus lebih dulu.
  for (const t of [
    'sdl_sumda_pengadaan_berkas',
    'sdl_sumda_pengadaan_rapat',
    'sdl_sumda_pengadaan_adendum',
    'sdl_sumda_pengadaan_termin',
    'sdl_sumda_pengadaan_kontrak',
    'sdl_sumda_pengadaan_sph',
    'sdl_sumda_pengadaan_persiapan',
    'sdl_sumda_pengadaan_tahap_selesai',
  ]) {
    await sql.query(`DELETE FROM ${t} WHERE paket_id = ANY($1::uuid[])`, [ids])
  }
  await sql.query('DELETE FROM sdl_sumda_pengadaan_dokumen WHERE paket_id = ANY($1::uuid[])', [ids])
  await sql.query('DELETE FROM sdl_sumda_pengadaan WHERE id = ANY($1::uuid[])', [ids]) // riwayat CASCADE
  await sql.query(
    "DELETE FROM sdl_audit_events WHERE subject_type='subbagsumda.pengadaan' AND (subject_id = ANY($1::text[]) OR subject_id='ekspor')",
    [ids],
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
  const hari = (await sql.query("SELECT ((now() AT TIME ZONE 'Asia/Jakarta')::date)::text AS d")).rows[0].d
  const tahun = hari.slice(0, 4)

  const isi = (o = {}) => ({
    nama: `${PREFIX}Paket`,
    referensiRen: 'REN-2026-014',
    jenis: 'Barang',
    nilai: '185000000',
    penanggungJawab: 'Staf ADA',
    penyedia: 'Penyedia A',
    tanggalMulai: tambah(hari, -30),
    targetSelesai: tambah(hari, 30),
    catatan: 'Catatan awal',
    ...o,
  })
  const buat = (a, o) => call(a, 'POST', B, isi(o))
  const detail = async (id, a = kabag) => (await call(a, 'GET', `${B}/${id}`)).body
  const progres = (a, p, o = {}) =>
    call(a, 'POST', `${B}/${p.id}/progres`, { status: 'Berjalan', catatan: '', version: p.version, ...o })
  // R5H51: tahap maju hanya lewat tahap-selesai; Persiapan wajib lengkap lebih dulu.
  const unggahButir = (a, id, butir, sphId) =>
    call(a, 'POST', `${B}/${id}/berkas`, undefined, {
      multipart: [
        { name: 'butir', value: butir },
        ...(sphId ? [{ name: 'sphId', value: sphId }] : []),
        { name: 'file', filename: 'butir.pdf', contentType: 'application/pdf', bytes: PDF },
      ],
    })
  const unggahPel = (a, id, fields) =>
    call(a, 'POST', `${B}/${id}/pelaksanaan/berkas`, undefined, {
      multipart: [
        ...Object.entries(fields).map(([name, value]) => ({ name, value })),
        { name: 'file', filename: 'berkas.pdf', contentType: 'application/pdf', bytes: PDF },
      ],
    })
  const majuSampai = async (p, t) => {
    let v = (await detail(p.id)).item
    if (v.tahap === 0 && t > 0) {
      for (let i = 0; i < 3; i++) {
        const s = (
          await call(op, 'POST', `${B}/${p.id}/sph`, {
            penyedia: `Penyedia ${i}`,
            nomor: '',
            tanggal: hari,
            nilai: '1000',
          })
        ).body
        await unggahButir(op, p.id, 'sph', s.id)
      }
      await unggahButir(op, p.id, 'spektek')
      await unggahButir(op, p.id, 'hps')
      v = (await detail(p.id)).item
      v = (await call(op, 'PUT', `${B}/${p.id}/hps`, { nilai: '1000', version: v.version })).body.item
      v = (await call(op, 'PUT', `${B}/${p.id}/durasi`, { mulai: hari, selesai: hari, version: v.version })).body.item
    }
    while (v.tahap < t) {
      if (v.tahap === 1) {
        // R5H51 bagian C: Pemilihan wajib dua dokumen.
        await unggahButir(op, p.id, 'kualif')
        await unggahButir(op, p.id, 'tawar')
        v = (await detail(p.id)).item
      }
      if (v.tahap === 2) {
        // R5H51 bagian D: Kontrak wajib dokumen, tanggal, nilai, termin 100%.
        await unggahButir(op, p.id, 'kontrak')
        v = (await detail(p.id)).item
        v = (
          await call(op, 'PUT', `${B}/${p.id}/kontrak`, { nomor: '', tanggal: hari, nilai: '1000', version: v.version })
        ).body.item
        v = (
          await call(op, 'PUT', `${B}/${p.id}/termin`, { termin: [{ persen: 100, tanggal: hari }], version: v.version })
        ).body.item
      }
      if (v.tahap === 3) {
        // R5H51 bagian E: Pelaksanaan wajib kick off, rapat pengendalian, BAST semua termin.
        for (const jenis of ['kickoff', 'pengendalian']) {
          const rr = await call(op, 'POST', `${B}/${p.id}/rapat`, { jenis, tanggal: hari, uraian: '' })
          if (rr.status !== 201) throw new Error(`majuSampai rapat: ${short(rr)}`)
          for (const butir of ['paparan', 'dokumentasi']) {
            const u = await unggahPel(op, p.id, { butir, rapatId: rr.body.id })
            if (u.status !== 201) throw new Error(`majuSampai ${butir}: ${short(u)}`)
          }
        }
        await unggahPel(op, p.id, { butir: 'bast', terminKe: '1' })
        v = (await detail(p.id)).item
      }
      const r = await call(op, 'POST', `${B}/${p.id}/tahap-selesai`, { tahap: v.tahap, version: v.version })
      if (r.status !== 200) throw new Error(`majuSampai: ${short(r)}`)
      v = r.body.item
    }
    return v
  }

  log('\n1. Hak & capabilities')
  const capOp = (await call(op, 'GET', `${B}/capabilities`)).body
  const capKab = (await call(kabag, 'GET', `${B}/capabilities`)).body
  const capKaur = (await call(kaur, 'GET', `${B}/capabilities`)).body
  check('op: read + manage + export', capOp?.canRead && capOp.canManage && capOp.canExport, JSON.stringify(capOp))
  check('kabag: read saja', capKab?.canRead && !capKab.canManage && capKab.canExport)
  check('kaurmin (unit lain): tanpa hak', capKaur && !capKaur.canRead && !capKaur.canManage)
  check(
    'opsi tahap 5 + jenis dokumen 6',
    capOp.opsi.tahap.length === 5 &&
      capOp.opsi.jenisDokumen.length === 6 &&
      capOp.opsi.tahap[1].label === 'Pemilihan / Proses',
  )
  for (const [lbl, path] of [
    ['daftar', B],
    ['ringkasan', `${B}/ringkasan`],
    ['dokumen', `${B}/dokumen`],
    ['ekspor', `${B}/ekspor.csv`],
  ]) {
    check(`kaurmin GET ${lbl} → 403`, (await call(kaur, 'GET', path)).status === 403)
    check(`superadmin GET ${lbl} → 403`, (await call(sa, 'GET', path)).status === 403)
  }
  check('kabag registrasi → 403', (await buat(kabag)).status === 403)
  check('superadmin registrasi → 403', (await buat(sa)).status === 403)

  log('\n2. Registrasi & nomor')
  const r1 = await buat(op)
  check('op registrasi → 201', r1.status === 201, short(r1))
  let p1 = r1.body.item
  check(
    'nomor ADA-<tahun WIB>-NNN; Persiapan, tahap 0, fisik 0',
    new RegExp(`^ADA-${tahun}-\\d{3,}$`).test(p1.nomor) &&
      p1.status === 'Persiapan' &&
      p1.tahap === 0 &&
      p1.fisik === 0,
    p1.nomor,
  )
  check('nilai string digit', p1.nilai === '185000000')
  const urut = (n) => Number(n.split('-').pop())
  const par = await Promise.all(
    Array.from({ length: 20 }, (_, i) => buat(i % 2 ? op : staf, { nama: `${PREFIX}Paralel ${i}` })),
  )
  const nos = par.map((r) => r.body?.item?.nomor).filter(Boolean)
  const angka = nos.map(urut).sort((a, b) => a - b)
  check(
    '20 registrasi paralel → 20 nomor unik',
    par.every((r) => r.status === 201) && new Set(nos).size === 20,
    `${nos.length}`,
  )
  check(
    'nomor paralel rapat (tanpa celah) dan sesudah p1',
    angka[0] === urut(p1.nomor) + 1 && angka.every((n, i) => i === 0 || n === angka[i - 1] + 1),
    angka.join(','),
  )

  log('\n3. Validasi')
  for (const [lbl, o] of [
    ['target < mulai', { targetSelesai: tambah(hari, -40) }],
    ['tanpa target', { targetSelesai: '' }],
    ['nama 2 huruf', { nama: 'ab' }],
    ['referensi 1 huruf', { referensiRen: 'X' }],
    ['jenis asing', { jenis: 'Konstruksi' }],
    ['nilai negatif', { nilai: '-1' }],
    ['nilai pecahan', { nilai: '1.5' }],
    ['nilai ≥ 10^15', { nilai: '1000000000000000' }],
    ['PJ 1 huruf', { penanggungJawab: 'X' }],
    ['karakter kendali', { nama: `${PREFIX}a\u0007b` }],
    ['RTL override', { nama: `${PREFIX}‮abc` }],
  ])
    check(`${lbl} → 400`, (await buat(op, o)).status === 400)
  check(
    'field asing → 400 invalid_body',
    (await call(op, 'POST', B, { ...isi(), asing: 1 })).body?.error === 'invalid_body',
  )
  check(
    'penyedia & mulai boleh kosong',
    (await buat(op, { nama: `${PREFIX}Tanpa Penyedia`, penyedia: '', tanggalMulai: '' })).status === 201,
  )
  check(
    'nilai sebagai angka diterima',
    (await buat(op, { nama: `${PREFIX}Angka`, nilai: 92500000 })).body?.item?.nilai === '92500000',
  )
  check('query asing → 400', (await call(kabag, 'GET', `${B}?x=1`)).status === 400)
  check('id bukan UUID → 404', (await call(kabag, 'GET', `${B}/abc`)).status === 404)

  log('\n4. Ubah & progres')
  const e1 = await call(op, 'PATCH', `${B}/${p1.id}`, {
    ...isi({ nama: `${PREFIX}Paket Diubah`, nilai: '200000000' }),
    version: p1.version,
  })
  check(
    'PATCH → 200, versi naik',
    e1.status === 200 && e1.body.item.nama === `${PREFIX}Paket Diubah` && e1.body.item.version === p1.version + 1,
    short(e1),
  )
  check(
    'PATCH versi usang → 409',
    (await call(op, 'PATCH', `${B}/${p1.id}`, { ...isi(), version: p1.version })).status === 409,
  )
  p1 = e1.body.item
  let g = await progres(op, p1, { status: 'Berjalan', catatan: 'Proses pemilihan' })
  check(
    'progres status + keterangan → 200, tahap tetap (R5H51)',
    g.status === 200 &&
      g.body.item.tahap === 0 &&
      g.body.item.status === 'Berjalan' &&
      g.body.item.catatan === 'Proses pemilihan',
    short(g),
  )
  p1 = g.body.item
  check(
    'status Selesai lewat progres → 400 selesai_wajib_serah_terima',
    (await progres(op, p1, { status: 'Selesai' })).body?.error === 'selesai_wajib_serah_terima',
  )
  check(
    'kunci tahap lewat progres → 400 invalid_body (R5H51)',
    (await progres(op, p1, { tahap: 1 })).body?.error === 'invalid_body',
  )
  check(
    'kunci fisik lewat progres → 400 invalid_body (R5H51)',
    (await progres(op, p1, { fisik: 50 })).body?.error === 'invalid_body',
  )
  p1 = await majuSampai(p1, 2)
  check(
    'tahap-selesai: tahap 2, progres 40%',
    p1.tahap === 2 && p1.fisik === 40,
    JSON.stringify({ t: p1.tahap, f: p1.fisik }),
  )
  check(
    'batal tanpa alasan → 400 alasan_wajib',
    (await progres(op, p1, { status: 'Dibatalkan', catatan: ' ' })).body?.error === 'alasan_wajib',
  )
  check('kabag progres → 403', (await progres(kabag, p1)).status === 403)
  check('progres versi usang → 409', (await progres(op, { ...p1, version: 1 })).status === 409)

  log('\n5. Dokumen & berkas')
  const dok = (a, p, o = {}) =>
    call(a, 'POST', `${B}/${p.id}/dokumen`, {
      nama: 'Berita Acara Serah Terima',
      nomor: 'BAST-001',
      jenis: 'SERAH_TERIMA',
      tanggal: hari,
      ...o,
    })
  const d1 = await dok(op, p1)
  check('tambah dokumen metadata → 201', d1.status === 201, short(d1))
  check('jenis dokumen asing → 400', (await dok(op, p1, { jenis: 'Serah terima' })).status === 400)
  check('kabag tambah dokumen → 403', (await dok(kabag, p1)).status === 403)
  const up = await unggah(op, `${B}/${p1.id}/dokumen/${d1.body.item.id}/berkas`)
  check('unggah PDF → 201', up.status === 201, short(up))
  check(
    'berkas kedua → 409 berkas_sudah_ada',
    (await unggah(op, `${B}/${p1.id}/dokumen/${d1.body.item.id}/berkas`)).body?.error === 'berkas_sudah_ada',
  )
  const row = (
    await sql.query(
      "SELECT substring(body FROM 1 FOR 4) AS head, position('%PDF'::bytea IN body) AS pos, storage_key FROM sdl_sumda_pengadaan_dokumen WHERE id=$1::uuid",
      [d1.body.item.id],
    )
  ).rows[0]
  check(
    'tersimpan tersegel (SDL1 tanpa %PDF) atau objek RustFS',
    row.storage_key ? row.head === null : row.head?.toString('latin1') === 'SDL1' && row.pos === 0,
  )
  const dl = await call(kabag, 'GET', `${B}/${p1.id}/dokumen/${d1.body.item.id}/berkas`)
  check(
    'kabag unduh byte-identik + header aman',
    dl.status === 200 &&
      dl.bytes.equals(PDF) &&
      hdr(dl, 'content-security-policy') === 'sandbox' &&
      /attachment/.test(hdr(dl, 'content-disposition')),
    short(dl),
  )
  const lain = (await buat(op, { nama: `${PREFIX}Lain` })).body.item
  check(
    'IDOR: dokumen paket lain lewat path paket lain → 404 (unduh/unggah/hapus)',
    (await call(kabag, 'GET', `${B}/${lain.id}/dokumen/${d1.body.item.id}/berkas`)).status === 404 &&
      (await unggah(op, `${B}/${lain.id}/dokumen/${d1.body.item.id}/berkas`)).status === 404 &&
      (await call(op, 'DELETE', `${B}/${lain.id}/dokumen/${d1.body.item.id}`)).status === 404,
  )
  const d2 = (await dok(op, lain, { nama: 'Kontrak', jenis: 'KONTRAK' })).body.item
  check(
    'PDF palsu → 400',
    (await unggah(op, `${B}/${lain.id}/dokumen/${d2.id}/berkas`, Buffer.from('bukan pdf'), 'x.pdf')).status === 400,
  )
  check(
    'nama berkas berbahaya → 400',
    (await unggah(op, `${B}/${lain.id}/dokumen/${d2.id}/berkas`, PDF, 'a;b<c>.pdf')).status === 400,
  )
  check(
    'lebih dari 5 MB → 413',
    (
      await unggah(
        op,
        `${B}/${lain.id}/dokumen/${d2.id}/berkas`,
        Buffer.concat([PDF, Buffer.alloc(5 << 20)]),
        'besar.pdf',
      )
    ).status === 413,
  )
  check('kabag unggah → 403', (await unggah(kabag, `${B}/${lain.id}/dokumen/${d2.id}/berkas`)).status === 403)
  // Batas 10 PDF per paket.
  for (let i = 0; i < 10; i++) {
    const x = (await dok(op, lain, { nama: `Dok ${i}`, jenis: 'LAINNYA' })).body.item
    await unggah(op, `${B}/${lain.id}/dokumen/${x.id}/berkas`)
  }
  check(
    'PDF ke-11 → 409 batas_lampiran',
    (await unggah(op, `${B}/${lain.id}/dokumen/${d2.id}/berkas`)).body?.error === 'batas_lampiran',
  )
  const reg = (await call(kabag, 'GET', `${B}/dokumen?jenis=SERAH_TERIMA&q=${encodeURIComponent('BAST-001')}`)).body
  check(
    'register dokumen: filter jenis + q',
    reg.items.some((x) => x.id === d1.body.item.id && x.berkas && x.paketNomor === p1.nomor) &&
      reg.items.every((x) => x.jenis === 'SERAH_TERIMA'),
  )
  check('register: jenis asing → 400', (await call(kabag, 'GET', `${B}/dokumen?jenis=X`)).status === 400)

  log('\n6. Serah terima')
  p1 = (await detail(p1.id)).item
  const st = (a, p, o = {}) =>
    call(a, 'POST', `${B}/${p.id}/serah-terima`, {
      tanggal: hari,
      catatan: 'Barang diterima lengkap',
      version: p.version,
      ...o,
    })
  check(
    'tahap Serah Terima belum aktif → 409 tahap_belum_selesai',
    (await st(op, p1)).body?.error === 'tahap_belum_selesai',
  )
  p1 = await majuSampai(p1, 4)
  check(
    'Pelaksanaan selesai → tahap 4, progres 90% (BAST jenis Serah terima ber-PDF sudah ada, R5H51 bagian F)',
    p1.tahap === 4 && p1.fisik === 90,
    String(p1.fisik),
  )
  const tanpa = (await buat(op, { nama: `${PREFIX}Tanpa BAST` })).body.item
  let tb = await majuSampai(tanpa, 4)
  check('tanpa BAST → 409 bast_wajib', (await st(op, tb)).body?.error === 'bast_wajib')
  await dok(op, tb, { nomor: 'BAST-TANPA-PDF' })
  tb = (await detail(tb.id)).item
  check('BAST tanpa PDF → 409 bast_wajib', (await st(op, tb)).body?.error === 'bast_wajib')
  check('tanggal di masa depan → 400', (await st(op, p1, { tanggal: tambah(hari, 1) })).status === 400)
  check('tanggal sebelum mulai → 400', (await st(op, p1, { tanggal: tambah(hari, -60) })).status === 400)
  check('keterangan hasil kosong → 400', (await st(op, p1, { catatan: '' })).status === 400)
  const s1 = await st(op, p1)
  check(
    'lengkap → Selesai, tahap 4, tanggal terisi, progres 100%',
    s1.status === 200 &&
      s1.body.item.status === 'Selesai' &&
      s1.body.item.tahap === 4 &&
      s1.body.item.fisik === 100 &&
      s1.body.item.tanggalSerahTerima === hari,
    short(s1),
  )
  p1 = s1.body.item
  check(
    'hapus BAST paket Selesai → 409',
    (await call(op, 'DELETE', `${B}/${p1.id}/dokumen/${d1.body.item.id}`)).status === 409,
  )
  g = await progres(op, p1, { status: 'Berjalan', catatan: 'Koreksi: serah terima belum lengkap' })
  check(
    'progres dari Selesai (koreksi) → Berjalan, tanggal kosong, tahap 4, progres 90% (BAST masih ada)',
    g.status === 200 &&
      g.body.item.status === 'Berjalan' &&
      g.body.item.tanggalSerahTerima === '' &&
      g.body.item.tahap === 4 &&
      g.body.item.fisik === 90,
    short(g),
  )
  p1 = g.body.item
  // Balapan serah terima ‖ hapus BAST: tidak pernah ada paket Selesai tanpa BAST ber-PDF.
  for (let i = 0; i < 8; i++) {
    const pk = (await buat(op, { nama: `${PREFIX}Balapan ${i}` })).body.item
    const dk = (await dok(op, pk)).body.item
    await unggah(op, `${B}/${pk.id}/dokumen/${dk.id}/berkas`)
    const pv = await majuSampai(pk, 4)
    await Promise.all([st(op, pv), call(staf, 'DELETE', `${B}/${pk.id}/dokumen/${dk.id}`)])
  }
  const rusak = (
    await sql.query(`SELECT count(*)::int AS n FROM sdl_sumda_pengadaan p WHERE p.nama LIKE '${PREFIX}%' AND p.status='Selesai'
    AND NOT EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_dokumen d WHERE d.paket_id=p.id AND d.jenis='SERAH_TERIMA' AND d.sha256 IS NOT NULL)`)
  ).rows[0].n
  check('invarian: tidak ada Selesai tanpa BAST ber-PDF (8 balapan)', rusak === 0, `${rusak}`)
  const bt = (await buat(op, { nama: `${PREFIX}Batal` })).body.item
  g = await progres(op, bt, { status: 'Dibatalkan', catatan: 'Anggaran dialihkan' })
  check('batal dengan alasan → Dibatalkan', g.body?.item?.status === 'Dibatalkan')
  check('serah terima paket Dibatalkan → 409', (await st(op, g.body.item)).status === 409)

  log('\n7. Daftar, ringkasan, ekspor')
  const daftar = async (q) => (await call(kabag, 'GET', `${B}?${q}`)).body
  check(
    'filter status Selesai',
    (await daftar('status=Selesai&size=100')).items.every((x) => x.status === 'Selesai'),
  )
  check(
    'filter q nomor',
    (await daftar(`q=${p1.nomor}`)).items.some((x) => x.id === p1.id),
  )
  check('q "%" tidak menjadi wildcard', (await daftar('q=%25')).total === 0)
  check(
    'filter tahap 4 + jenis Barang',
    (await daftar('tahap=4&jenis=Barang&size=100')).items.every((x) => x.tahap === 4 && x.jenis === 'Barang'),
  )
  check(
    'filter bulan (tanggal mulai)',
    (await daftar(`bulan=${tambah(hari, -30).slice(0, 7)}&size=100`)).items.some((x) => x.id === p1.id),
  )
  check('bulan tidak sah → 400', (await call(kabag, 'GET', `${B}?bulan=2026-13`)).status === 400)
  check('size tidak sah → 400', (await call(kabag, 'GET', `${B}?size=7`)).status === 400)
  const tunda = (await buat(op, { nama: `${PREFIX}Tunda`, targetSelesai: tambah(hari, 60) })).body.item
  await progres(op, tunda, { status: 'Tertunda' })
  const lewat = (
    await buat(op, { nama: `${PREFIX}Lewat`, tanggalMulai: tambah(hari, -60), targetSelesai: tambah(hari, -1) })
  ).body.item
  const per = (await daftar('perhatian=1&size=100')).items
  check(
    'perhatian: Tertunda dan lewat target masuk, Selesai/aktif lain tidak',
    per.some((x) => x.id === tunda.id) &&
      per.some((x) => x.id === lewat.id) &&
      !per.some((x) => x.id === p1.id) &&
      per.every((x) => x.perhatian),
  )
  const rk = (await call(kabag, 'GET', `${B}/ringkasan`)).body
  const ref = (
    await sql.query(`SELECT count(*)::int AS n, coalesce(sum(nilai),0)::text AS v,
      count(*) FILTER (WHERE status NOT IN ('Selesai','Dibatalkan') AND (status='Tertunda' OR target_selesai < (now() AT TIME ZONE 'Asia/Jakarta')::date))::int AS perhatian
    FROM sdl_sumda_pengadaan`)
  ).rows[0]
  check(
    'ringkasan total/nilai/perhatian = SQL acuan',
    rk.total.paket === ref.n && rk.total.nilai === ref.v && rk.perluPerhatian === ref.perhatian,
    `${JSON.stringify(rk.total)} ${rk.perluPerhatian} vs ${JSON.stringify(ref)}`,
  )
  check(
    'ringkasan perStatus/perTahap/tren lengkap',
    rk.perStatus.length === 5 &&
      rk.perTahap.length === 5 &&
      rk.tren.length === 6 &&
      rk.tren[5].bulan === hari.slice(0, 7),
  )
  check(
    'tindak lanjut memuat paket lewat target berlabel',
    rk.tindakLanjut.some((x) => x.id === lewat.id && x.alasan === 'lewat_target'),
  )
  check('ringkasan query asing → 400', (await call(kabag, 'GET', `${B}/ringkasan?x=1`)).status === 400)
  await buat(op, { nama: `${PREFIX}Formula`, referensiRen: '=HYPERLINK("x")' })
  const csv = await call(kabag, 'GET', `${B}/ekspor.csv?q=${encodeURIComponent(PREFIX)}`)
  check(
    'ekspor CSV ber-BOM, header mockup, formula dinetralkan',
    csv.status === 200 &&
      csv.bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])) &&
      csv.text.includes('"Nomor Paket";"Nama Paket";"Referensi REN"') &&
      csv.text.includes(`"'=HYPERLINK(""x"")"`),
    short(csv),
  )
  check('ekspor filter asing → 400', (await call(kabag, 'GET', `${B}/ekspor.csv?page=1`)).status === 400)

  log('\n8. Riwayat & audit')
  const dt = await detail(p1.id)
  const peristiwa = new Set(dt.riwayat.map((h) => h.peristiwa))
  check(
    'riwayat memuat registrasi/ubah/progres/dokumen/berkas/serah terima',
    ['registrasi', 'ubah', 'progres', 'dokumen_tambah', 'berkas_unggah', 'serah_terima'].every((k) => peristiwa.has(k)),
    [...peristiwa].join(','),
  )
  check(
    'detail tanpa storage_key/body',
    !JSON.stringify(dt).includes('storage') && !JSON.stringify(dt).includes('"body"'),
  )
  const ids = (await sql.query(`SELECT id::text FROM sdl_sumda_pengadaan WHERE nama LIKE '${PREFIX}%'`)).rows.map(
    (r) => r.id,
  )
  const ev = (
    await sql.query(
      "SELECT event_key, metadata::text AS m FROM sdl_audit_events WHERE subject_type='subbagsumda.pengadaan' AND (subject_id = ANY($1::text[]) OR subject_id='ekspor')",
      [ids],
    )
  ).rows
  const keys = new Set(ev.map((e) => e.event_key.replace('subbagsumda.pengadaan.', '')))
  check(
    'event audit tercatat',
    [
      'create',
      'update',
      'progres',
      'batal',
      'serah_terima',
      'dokumen.add',
      'dokumen.delete',
      'berkas.add',
      'berkas.download',
      'export',
    ].every((k) => keys.has(k)),
    [...keys].join(','),
  )
  check(
    'metadata audit tanpa nama/nilai/penyedia',
    ev.every((e) => !e.m.includes(PREFIX) && !e.m.includes('185000000') && !e.m.includes('Penyedia A')),
  )

  log('\n9. R5H51: REN opsional, penanggung jawab/penyedia tidak lagi diisi')
  const kosong = {
    nama: `${PREFIX}Tanpa REN`,
    jenis: 'Jasa',
    nilai: '1000',
    tanggalMulai: '',
    targetSelesai: tambah(hari, 10),
    catatan: '',
  }
  const t1 = await call(op, 'POST', B, kosong)
  check('registrasi tanpa REN/PJ/penyedia → 201', t1.status === 201, short(t1))
  check(
    'REN/PJ/penyedia tersimpan kosong',
    t1.body?.item?.referensiRen === '' && t1.body.item.penanggungJawab === '' && t1.body.item.penyedia === '',
    JSON.stringify(t1.body?.item ?? {}).slice(0, 160),
  )
  check('REN 1 karakter → 400', (await call(op, 'POST', B, { ...kosong, referensiRen: 'X' })).status === 400)
  check(
    'PJ 1 karakter (klien lama) → 400',
    (await call(op, 'POST', B, { ...kosong, penanggungJawab: 'X' })).status === 400,
  )
  const lama = (await buat(op, { nama: `${PREFIX}Paket Lama` })).body.item
  const ub = await call(op, 'PATCH', `${B}/${lama.id}`, {
    ...kosong,
    nama: `${PREFIX}Paket Lama`,
    referensiRen: '',
    version: lama.version,
  })
  check('ubah tanpa kunci PJ/penyedia → 200', ub.status === 200, short(ub))
  check(
    'ubah tanpa kunci PJ/penyedia mempertahankan isi lama; REN boleh dikosongkan',
    ub.body?.item?.penanggungJawab === 'Staf ADA' &&
      ub.body.item.penyedia === 'Penyedia A' &&
      ub.body.item.referensiRen === '',
    JSON.stringify(ub.body?.item ?? {}).slice(0, 200),
  )
  const ub2 = await call(op, 'PATCH', `${B}/${lama.id}`, {
    ...kosong,
    nama: `${PREFIX}Paket Lama`,
    penanggungJawab: '',
    penyedia: '',
    version: ub.body.item.version,
  })
  check(
    'klien yang mengirim PJ/penyedia kosong mengosongkannya',
    ub2.status === 200 && ub2.body.item.penanggungJawab === '' && ub2.body.item.penyedia === '',
    short(ub2),
  )
  const csv9 = await call(kabag, 'GET', `${B}/ekspor.csv?q=${encodeURIComponent('Tanpa REN')}`)
  check('ekspor tetap 200 untuk paket tanpa REN/PJ', csv9.status === 200, short(csv9))

  await bersihkan()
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
