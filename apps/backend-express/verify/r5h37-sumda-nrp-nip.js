import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { buildXlsx } from '../src/http/xlsx.js'
import { bacaXlsx } from '../src/http/xlsx-baca.js'
import { BALIK_078 } from '../src/migrations/balik-078.js'
import { R5H37_NOMOR_SQL } from '../src/migrations/safety.js'
import { MODUL_EKSPOR } from '../src/modules/subbagsumda/ekspor.js'
import { awalanUji, nipUji, nrpUji, sqlNomorUji } from './sumda-nomor-uji.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 3, options: '-c timezone=UTC' })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => {
  if (!ok) fail++
  log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`)
}
const PER = '/api/v1/subbagsumda/personel'
const IMPOR = `${PER}/impor`
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const AWALAN = awalanUji('37')
const N = (label) => nrpUji(AWALAN, label)
const NIP = (label) => nipUji(AWALAN, label)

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
const kirim = (a, qs, bytes) =>
  call(a, 'POST', `${IMPOR}?${qs}`, undefined, {
    multipart: [{ name: 'file', filename: 'data-personel.xlsx', contentType: XLSX_TYPE, bytes }],
  })
const pratinjau = (a, bytes) => kirim(a, 'mode=pratinjau', bytes)
const simpan = (a, bytes, p) => kirim(a, `mode=simpan&sidik=${p.sidik}&harap=${p.harap}`, bytes)
const berkas = (judul, rows) =>
  buildXlsx([{ name: 'DATA KGB DAN SL', rows: [judul.map((v) => ({ v, bold: true })), ...rows] }])

async function bersihkan() {
  const pids = (await sql.query(`SELECT id::text FROM sdl_sumda_personel WHERE ${sqlNomorUji(AWALAN)}`)).rows.map(
    (r) => r.id,
  )
  await sql.query(`DELETE FROM sdl_sumda_animo WHERE nrp LIKE '${AWALAN}%'`)
  if (!pids.length) return
  const kids = (
    await sql.query('SELECT id::text FROM sdl_sumda_karier WHERE personel_id = ANY($1::uuid[])', [pids])
  ).rows.map((r) => r.id)
  const cids = (
    await sql.query('SELECT id::text FROM sdl_sumda_cuti WHERE personel_id = ANY($1::uuid[])', [pids])
  ).rows.map((r) => r.id)
  await sql.query('DELETE FROM sdl_sumda_karier WHERE id = ANY($1::uuid[])', [kids])
  await sql.query('DELETE FROM sdl_sumda_cuti_lampiran WHERE cuti_id = ANY($1::uuid[])', [cids])
  await sql.query('DELETE FROM sdl_sumda_cuti WHERE id = ANY($1::uuid[])', [cids])
  await sql.query(
    `DELETE FROM sdl_audit_events WHERE (subject_type='subbagsumda.karier' AND subject_id = ANY($1::text[]))
    OR (subject_type='subbagsumda.cuti' AND subject_id = ANY($2::text[])) OR (subject_type='subbagsumda.personel' AND subject_id = ANY($3::text[]))`,
    [kids, cids, pids],
  )
  await sql.query('DELETE FROM sdl_sumda_pensiun_tinjau WHERE personel_id = ANY($1::uuid[])', [pids])
  await sql.query('DELETE FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [pids])
}

const dasar = (nomor, nama, extra = {}) => ({
  nrp: '',
  nip: '',
  ...nomor,
  nama,
  jenis: 'Polri',
  pangkat: '',
  jabatan: '',
  bagian: '',
  tmtPangkatPertama: '',
  tanggalPensiun: '2040-01-01',
  status: 'Aktif',
  ...extra,
})
const PNS = { jenis: 'PNS', pangkat: 'III/a' }

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const nama = ['op-subbagsumda', 'staf-subbagsumda', 'kasubbagsumda', 'kabagrenmin']
  const mcp = (
    await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])
  ).rows
  if (mcp.length)
    throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}; ganti password dulu.`)
  const [op, staf, ka, kabag] = await Promise.all(nama.map(actorFor))
  await bersihkan()

  try {
    log('\nA. Formulir: tepat satu nomor, format K4/R4')
    const lama = await call(op, 'POST', PER, { ...dasar({ nrp: N('LAMA') }, 'Uji Body Lama'), nip: undefined })
    check(
      'body lama (hanya nrp, tanpa kunci nip) → 201, nip ""',
      lama.status === 201 && lama.body.item.nrp === N('LAMA') && lama.body.item.nip === '',
      short(lama),
    )
    const pns = await call(op, 'POST', PER, dasar({ nip: NIP('PNS') }, 'Uji PNS NIP', PNS))
    check(
      'nip saja → 201, nrp ""',
      pns.status === 201 && pns.body.item.nip === NIP('PNS') && pns.body.item.nrp === '',
      short(pns),
    )
    const polNip = await call(op, 'POST', PER, dasar({ nip: NIP('POLNIP') }, 'Uji Polri NIP'))
    check('K3: Polri boleh ber-NIP → 201', polNip.status === 201, short(polNip))
    const pnsNrp = await call(op, 'POST', PER, dasar({ nrp: N('PNSNRP') }, 'Uji PNS NRP', PNS))
    check('K3: PNS boleh ber-NRP → 201', pnsNrp.status === 201, short(pnsNrp))
    for (const [label, nomor, kode] of [
      ['keduanya terisi', { nrp: N('X1'), nip: NIP('X1') }, 'invalid_input'],
      ['keduanya kosong', {}, 'invalid_input'],
      ['NIP 17 digit', { nip: NIP('X2').slice(0, 17) }, 'invalid_input'],
      ['NIP 19 digit', { nip: `${NIP('X2')}1` }, 'invalid_input'],
      ['NIP berhuruf', { nip: `${NIP('X2').slice(0, 17)}A` }, 'invalid_input'],
      ['NIP lebar penuh', { nip: `${NIP('X2').slice(0, 17)}１` }, 'invalid_input'],
      ['NRP berhuruf UJI-1', { nrp: 'UJI-1' }, 'invalid_input'],
      ['NRP 7 digit', { nrp: N('X3').slice(0, 7) }, 'invalid_input'],
      ['NRP 19 digit (R4)', { nrp: `${N('X3')}12345` }, 'invalid_input'],
      ['nip bukan string', { nip: 123456789012345678 }, 'invalid_input'],
    ]) {
      const r = await call(op, 'POST', PER, dasar(nomor, 'Uji Format'))
      check(`${label} → 400 ${kode}`, r.status === 400 && r.body?.error === kode, short(r))
    }
    check(
      'NRP 8 digit dan 18 digit sah (R4)',
      (await call(op, 'POST', PER, dasar({ nrp: `${AWALAN}01` }, 'Uji NRP 8'))).status === 201 &&
        (await call(op, 'POST', PER, dasar({ nrp: `${AWALAN}${'1'.repeat(12)}` }, 'Uji NRP 18'))).status === 201,
    )
    const dupNip = await call(op, 'POST', PER, dasar({ nip: ` ${NIP('PNS')} ` }, 'Uji NIP Ganda', PNS))
    check(
      'NIP sama (spasi tepi) → 409 duplicate_nip',
      dupNip.status === 409 && dupNip.body?.error === 'duplicate_nip',
      short(dupNip),
    )
    const dupNrp = await call(op, 'POST', PER, dasar({ nrp: N('LAMA') }, 'Uji NRP Ganda'))
    check(
      'NRP sama → 409 duplicate_nrp',
      dupNrp.status === 409 && dupNrp.body?.error === 'duplicate_nrp',
      short(dupNrp),
    )
    check(
      'nomor berbeda di kolom lain tidak bentrok (indeks per kolom, R5)',
      (await call(op, 'POST', PER, dasar({ nip: `${N('LAMA')}0000` }, 'Uji Lintas Kolom', PNS))).status === 201,
    )
    // Review D1 (pemilik 2026-12-06): nomor yang sama di KOLOM LAIN milik personel aktif lain -> 409 nomor_beda_kolom.
    const silang = await call(op, 'POST', PER, dasar({ nrp: NIP('PNS') }, 'Uji Silang Formulir'))
    check(
      'D1: POST NRP = NIP personel lain → 409 nomor_beda_kolom',
      silang.status === 409 && silang.body?.error === 'nomor_beda_kolom',
      short(silang),
    )
    const silangNip = await call(op, 'POST', PER, dasar({ nip: ` ${AWALAN}${'1'.repeat(12)} ` }, 'Uji Silang NIP', PNS))
    check(
      'D1: POST NIP = NRP personel lain (spasi tepi) → 409 nomor_beda_kolom',
      silangNip.status === 409 && silangNip.body?.error === 'nomor_beda_kolom',
      short(silangNip),
    )
    const vPol = (await call(op, 'GET', `${PER}/${polNip.body.item.id}`)).body.item.version
    const silangPatch = await call(op, 'PATCH', `${PER}/${polNip.body.item.id}`, {
      ...dasar({ nrp: NIP('PNS') }, 'Uji Polri NIP'),
      version: vPol,
    })
    check(
      'D1: PATCH memakai NIP personel lain sebagai NRP → 409 nomor_beda_kolom',
      silangPatch.status === 409 && silangPatch.body?.error === 'nomor_beda_kolom',
      short(silangPatch),
    )
    const vPns = (await call(op, 'GET', `${PER}/${pns.body.item.id}`)).body.item.version
    const pindahSendiri = await call(op, 'PATCH', `${PER}/${pns.body.item.id}`, {
      ...dasar({ nrp: NIP('PNS') }, 'Uji PNS NIP', PNS),
      version: vPns,
    })
    check(
      'D1: personel memindah nomornya SENDIRI ke kolom lain → 200',
      pindahSendiri.status === 200 && pindahSendiri.body.item.nrp === NIP('PNS'),
      short(pindahSendiri),
    )
    const balik = await call(op, 'PATCH', `${PER}/${pns.body.item.id}`, {
      ...dasar({ nip: NIP('PNS') }, 'Uji PNS NIP', PNS),
      version: pindahSendiri.body.item.version,
    })
    check('D1: dan kembali ke NIP → 200', balik.status === 200 && balik.body.item.nip === NIP('PNS'), short(balik))

    // Nilai lama tidak standar (mis. NIP lama 16 digit hasil migrasi) boleh dipertahankan selama tidak diubah.
    const legacy = (
      await sql.query(
        `INSERT INTO sdl_sumda_personel(nip,nama,jenis,pangkat,status,tanggal_pensiun,created_by,updated_by)
       VALUES($1,'Uji NIP Lama','PNS','III/a','Aktif','2040-01-01',$2,$2) RETURNING id::text`,
        [`${AWALAN}LAMA/16`, op.id],
      )
    ).rows[0].id
    const lg = (await call(op, 'GET', `${PER}/${legacy}`)).body.item
    const isiLg = (extra) => ({ ...dasar({ nip: lg.nip }, lg.nama, PNS), version: lg.version, ...extra })
    const tetap = await call(op, 'PATCH', `${PER}/${legacy}`, isiLg({ nivelering: 'IVA' }))
    check(
      'NIP lama tidak standar dipertahankan saat field lain diubah → 200',
      tetap.status === 200 && tetap.body.item.nip === `${AWALAN}LAMA/16`,
      short(tetap),
    )
    const lain = await call(
      op,
      'PATCH',
      `${PER}/${legacy}`,
      isiLg({ nip: `${AWALAN}LAMA/17`, version: tetap.body.item.version }),
    )
    check('… diganti nilai tidak standar lain → 400', lain.status === 400, short(lain))
    const pindah = await call(op, 'PATCH', `${PER}/${legacy}`, {
      ...isiLg({ version: tetap.body.item.version }),
      nip: '',
      nrp: N('PINDAH'),
    })
    check(
      'PATCH pindah NIP → NRP → 200',
      pindah.status === 200 && pindah.body.item.nrp === N('PINDAH') && pindah.body.item.nip === '',
      short(pindah),
    )
    const ev = (
      await sql.query(
        "SELECT metadata FROM sdl_audit_events WHERE subject_type='subbagsumda.personel' AND subject_id=$1 AND event_key='subbagsumda.personel.update' ORDER BY created_at DESC LIMIT 1",
        [legacy],
      )
    ).rows[0]?.metadata
    check(
      'audit pindah: fields memuat nrp dan nip, tanpa nilai',
      ev?.fields?.includes('nrp') && ev.fields.includes('nip') && !JSON.stringify(ev).includes(AWALAN),
      JSON.stringify(ev),
    )
    const arsip = balik.body.item // versi terbaru (D1 mem-PATCH personel ini dua kali)
    check(
      'kasubbag arsip personel ber-NIP → 204',
      (await call(ka, 'DELETE', `${PER}/${arsip.id}?version=${arsip.version}`)).status === 204,
    )
    const ulang = await call(op, 'POST', PER, dasar({ nip: NIP('PNS') }, 'Uji NIP Dipakai Ulang', PNS))
    check('NIP personel terarsip boleh dipakai lagi → 201', ulang.status === 201, short(ulang))
    const pNip = ulang.body.item

    log('\nA2. Pencarian NIP (Master, CariPersonel, Karier, Cuti)')
    const q = encodeURIComponent(NIP('PNS').slice(-11))
    const dm = await call(staf, 'GET', `${PER}?q=${q}`)
    check(
      'Master: q menemukan NIP',
      dm.body?.total === 1 && dm.body.items[0].id === pNip.id && dm.body.items[0].nip === NIP('PNS'),
      short(dm),
    )
    check(
      'CariPersonel (?status=Aktif) menemukan NIP',
      (await call(staf, 'GET', `${PER}?q=${q}&status=Aktif&size=10`)).body?.items?.some((x) => x.id === pNip.id),
    )
    // R5H39 K4: jenis KGB ditutup untuk data baru; UKP golongan PNS dipakai sebagai gantinya.
    const kr = await call(op, 'POST', '/api/v1/subbagsumda/karier', {
      personelId: pNip.id,
      jenis: 'UKP',
      nomorReferensi: '',
      tanggalUsulan: '2026-11-01',
      tanggalEfektif: '',
      usulan: { pangkat: 'III/b' },
      catatan: '',
    })
    check('karier UKP personel ber-NIP → 201', kr.status === 201, short(kr))
    const kq = await call(staf, 'GET', `/api/v1/subbagsumda/karier?q=${q}`)
    check(
      'Karier: q menemukan NIP, objek personel memuat nip',
      kq.body?.items?.length === 1 &&
        kq.body.items[0].personel.nip === NIP('PNS') &&
        kq.body.items[0].personel.nrp === '',
      short(kq),
    )
    const ct = await call(op, 'POST', '/api/v1/subbagsumda/cuti', {
      personelId: pNip.id,
      jenis: 'SAKIT',
      tanggalMulai: '2026-02-02',
      tanggalSelesai: '2026-02-02',
      catatan: '',
    })
    check('cuti personel ber-NIP → 201', ct.status === 201, short(ct))
    const cq = await call(staf, 'GET', `/api/v1/subbagsumda/cuti?q=${q}&bulan=2026-02`)
    check(
      'Cuti: q menemukan NIP, objek personel memuat nip',
      cq.body?.items?.some((x) => x.personel.nip === NIP('PNS')),
      short(cq),
    )

    log('\nB. Impor (K6, R6–R8)')
    // Kolom campur "NRP": PNS → NIP, Polri → NRP; cek jenis_tidak_konsisten tetap.
    const campur = berkas(
      ['NAMA', 'PANGKAT', 'NRP'],
      [
        ['Uji Impor Polri', 'BRIPTU', N('I1')],
        ['Uji Impor PNS', 'PENATA', NIP('I2')],
        ['Uji Impor Polri 18', 'BRIPTU', NIP('I3')],
        ['Uji Impor PNS Pendek', 'PENATA', N('I4')],
      ],
    )
    const p1 = await pratinjau(op, campur)
    const g1 = Object.fromEntries((p1.body?.galat ?? []).map((g) => [g.baris, g]))
    check(
      'campur: 2 baru, galat jenis_tidak_konsisten (Polri 18 digit) + nip_tidak_sah (PNS bukan 18 digit)',
      p1.body?.ringkasan?.baru === 2 &&
        g1[4]?.kode === 'jenis_tidak_konsisten' &&
        g1[5]?.kode === 'nip_tidak_sah' &&
        g1[5]?.nomorJenis === 'NIP',
      JSON.stringify([p1.body?.ringkasan, g1]),
    )
    const s1 = await simpan(op, campur, p1.body)
    const r1 = (
      await sql.query(
        'SELECT nrp, nip, jenis FROM sdl_sumda_personel WHERE deleted_at IS NULL AND nama IN ($1,$2) ORDER BY nama',
        ['Uji Impor PNS', 'Uji Impor Polri'],
      )
    ).rows
    check(
      'campur tersimpan: PNS di nip, Polri di nrp',
      s1.status === 200 &&
        r1[0]?.nip === NIP('I2') &&
        r1[0].nrp === null &&
        r1[1]?.nrp === N('I1') &&
        r1[1].nip === null,
      JSON.stringify(r1),
    )
    // Kolom NRP/NIP campur bernama "NRP/NIP" juga diterima; bersama kolom NIP → kolom_ganda.
    check(
      'NRP/NIP + NIP → 400 kolom_ganda',
      (await pratinjau(op, berkas(['NAMA', 'PANGKAT', 'NRP/NIP', 'NIP'], []))).body?.error === 'kolom_ganda',
    )
    check(
      'hanya kolom NIP (tanpa NRP) sah (T5)',
      (await pratinjau(op, berkas(['NAMA', 'PANGKAT', 'NIP'], [['Uji Hanya NIP', 'PENATA', NIP('I5')]]))).body
        ?.ringkasan?.baru === 1,
    )
    const pisah = berkas(
      ['NAMA', 'PANGKAT', 'NRP', 'NIP'],
      [
        ['Uji Pisah PNS', 'PENATA', '', NIP('PNS')], // personel lama ber-NIP → cocok lewat NIP (berubah/sama, bukan baru)
        ['Uji Pisah Dua', 'BRIPTU', N('J2'), NIP('J2')],
        ['Uji Pisah Kosong', 'BRIPTU', '', ''],
        ['Uji Pisah Polri NIP', 'BRIPTU', '', NIP('J4')], // R6: kolom terpisah tidak memeriksa jenis
        ['Uji Pisah Beda Kolom', 'BRIPTU', '', N('LAMA')], // NRP tersimpan, berkas menaruhnya di kolom NIP → R7
        ['Uji Pisah Terarsip', 'PENATA', '', `${NIP('X9')}`],
        ['Uji Pisah Ganda A', 'PENATA', '', NIP('J7')],
        ['Uji Pisah Ganda B', 'PENATA', '', ` ${NIP('J7')}`],
        ['Uji Pisah Angka', 'PENATA', '', Number(NIP('J9').slice(0, 15))],
      ],
    )
    await sql.query(
      `INSERT INTO sdl_sumda_personel(nip,nama,jenis,pangkat,status,tanggal_pensiun,created_by,updated_by,deleted_at)
      VALUES($1,'Uji Terarsip','PNS','III/a','Aktif','2040-01-01',$2,$2,now())`,
      [NIP('X9'), op.id],
    )
    const p2 = await pratinjau(op, pisah)
    const g2 = Object.fromEntries((p2.body?.galat ?? []).map((g) => [g.baris, g.kode]))
    check(
      'pisah: galat nomor_ganda, nomor_kosong, nomor_beda_kolom, nip_terarsip, nip_ganda ×2, nip_tidak_sah (sel angka 15 digit)',
      g2[3] === 'nomor_ganda' &&
        g2[4] === 'nomor_kosong' &&
        g2[6] === 'nomor_beda_kolom' &&
        g2[7] === 'nip_terarsip' &&
        g2[8] === 'nip_ganda' &&
        g2[9] === 'nip_ganda' &&
        g2[10] === 'nip_tidak_sah',
      JSON.stringify(g2),
    )
    check(
      'pisah: PNS lama cocok lewat NIP (bukan baru); Polri ber-NIP baru (R6)',
      p2.body?.ringkasan?.baru === 1 && p2.body.ringkasan.berubah + p2.body.ringkasan.sama === 1,
      JSON.stringify(p2.body?.ringkasan),
    )
    // Review D2: nomor sama sebagai NIP di satu baris dan NRP di baris lain -> keduanya galat ganda, tidak ada personel baru.
    const p3 = await pratinjau(
      op,
      berkas(
        ['NAMA', 'PANGKAT', 'NRP', 'NIP'],
        [
          ['Uji Silang A', 'PENATA', '', NIP('J11')],
          ['Uji Silang B', 'BRIPTU', NIP('J11'), ''],
        ],
      ),
    )
    const g3 = Object.fromEntries((p3.body?.galat ?? []).map((g) => [g.baris, g]))
    check(
      'D2: NIP dan NRP sama di satu berkas → nip_ganda + nrp_ganda, 0 baru',
      p3.body?.ringkasan?.baru === 0 &&
        g3[2]?.kode === 'nip_ganda' &&
        g3[3]?.kode === 'nrp_ganda' &&
        g3[2]?.barisLain?.[0] === 3,
      JSON.stringify([p3.body?.ringkasan, g3]),
    )
    check(
      'NIP 18 digit di sel ANGKA → galat (T4)',
      (await pratinjau(op, berkas(['NAMA', 'PANGKAT', 'NIP'], [['Uji Sel Angka', 'PENATA', Number(NIP('J10'))]]))).body
        ?.galat?.[0]?.kode === 'nip_tidak_sah',
    )
    const contoh = await op.client.request('GET', `${IMPOR}/contoh`, { withCsrf: false })
    const judulContoh = [...bacaXlsx(Buffer.from(contoh.bytes), { sheet: 'DATA KGB DAN SL' }).rows.get(1).values()].map(
      (x) => x.v,
    )
    check(
      'contoh berkas memuat kolom NRP dan NIP, tanpa NRP/NIP',
      contoh.status === 200 &&
        judulContoh.includes('NRP') &&
        judulContoh.includes('NIP') &&
        !judulContoh.includes('NRP/NIP'),
      judulContoh.join(','),
    )

    log('\nC. Ekspor dua kolom, modul lain, Animo (K7, K11)')
    for (const [modul, m] of Object.entries(MODUL_EKSPOR)) {
      if (typeof m.header === 'function') continue
      const h = m.header.join(';')
      const ok =
        modul === 'animo'
          ? h.startsWith('NRP;Nama')
          : !h.includes('NRP/NIP') &&
            (h.includes('NRP;NIP') ||
              h.includes('NRP peserta;NIP peserta') ||
              h.includes('NRP personel;NIP personel') ||
              !h.includes('NRP'))
      check(`ekspor ${modul}: judul nomor benar`, ok, h.slice(0, 80))
    }
    const csv = await call(ka, 'GET', '/api/v1/subbagsumda/laporan/ekspor/personel')
    const barisPns = csv.text.split('\r\n').find((l) => l.includes(NIP('PNS')))
    check(
      'CSV personel: nilai PNS di kolom NIP, kolom NRP kosong',
      csv.status === 200 && barisPns?.startsWith(`"";"${NIP('PNS')}";`),
      barisPns,
    )
    const csvK = await call(ka, 'GET', '/api/v1/subbagsumda/laporan/ekspor/karier')
    check(
      'CSV karier: NIP di kolom kedua',
      csvK.text.split('\r\n').some((l) => l.startsWith(`"";"${NIP('PNS')}";`)),
    )
    // Animo: baris animo dengan "NRP" = NIP personel tidak cocok dengan master (K11).
    await sql.query(
      "INSERT INTO sdl_sumda_animo(nrp,nama,pangkat,created_by,updated_by) VALUES($1,'Uji Animo NIP','BRIGPOL',$2,$2), ($3,'Uji Animo NRP','BRIPTU',$2,$2)",
      [NIP('PNS'), ka.id, N('I1')],
    )
    const an = await call(ka, 'GET', `/api/v1/subbagsumda/animo?q=${AWALAN}&size=100`)
    const ko = (n) => an.body?.items?.find((i) => i.nrp === n)?.kecocokan
    check(
      'Animo: NRP = NIP personel → belum_di_master; NRP personel Polri → cocok/pangkat_berbeda',
      ko(NIP('PNS')) === 'belum_di_master' && ['cocok', 'pangkat_berbeda'].includes(ko(N('I1'))),
      JSON.stringify(an.body?.items?.map((i) => [i.nrp, i.kecocokan])),
    )
    check(
      'kabagrenmin (baca) melihat nip di detail',
      (await call(kabag, 'GET', `${PER}/${pNip.id}`)).body?.item?.nip === NIP('PNS'),
    )

    log('\nM. Migrasi dua arah (BEGIN … ROLLBACK)')
    const c = await sql.connect()
    try {
      await c.query('BEGIN')
      await c.query("SET LOCAL lock_timeout = '5s'")
      const ids = [pNip.id, polNip.body.item.id, pnsNrp.body.item.id, lama.body.item.id]
      const v0 = new Map(
        (await c.query('SELECT id::text, version FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [ids])).rows.map(
          (r) => [r.id, r.version],
        ),
      )
      for (const s of BALIK_078) await c.query(s)
      const kol = (
        await c.query(
          "SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name='sdl_sumda_personel' AND column_name='nip'",
        )
      ).rows[0].n
      const b = new Map(
        (await c.query('SELECT id::text, nrp FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [ids])).rows.map(
          (r) => [r.id, r.nrp],
        ),
      )
      check(
        'BALIK_078: kolom nip hilang, NIP kembali ke nrp',
        kol === 0 && b.get(pNip.id) === NIP('PNS') && b.get(polNip.body.item.id) === NIP('POLNIP'),
        JSON.stringify([...b]),
      )
      check(
        'BALIK_078: ledger 078 dihapus',
        (
          await c.query(
            "SELECT count(*)::int AS n FROM sdl_schema_migrations WHERE filename='sql/078_sumda_personel_nrp_nip.sql'",
          )
        ).rows[0].n === 0,
      )
      for (const s of R5H37_NOMOR_SQL) await c.query(s)
      const f = new Map(
        (
          await c.query('SELECT id::text, nrp, nip, version FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [ids])
        ).rows.map((r) => [r.id, r]),
      )
      check(
        '078: PNS → nip (termasuk PNS yang tadinya ber-NRP)',
        f.get(pNip.id).nip === NIP('PNS') &&
          f.get(pNip.id).nrp === null &&
          f.get(pnsNrp.body.item.id).nip === N('PNSNRP'),
      )
      check(
        '078: Polri tetap di nrp (Polri ber-NIP kembali ke nrp: informasi K3 hilang, terdokumentasi)',
        f.get(lama.body.item.id).nrp === N('LAMA') && f.get(polNip.body.item.id).nrp === NIP('POLNIP'),
      )
      check('078: version PNS naik (+1 balik, +1 maju)', f.get(pNip.id).version === v0.get(pNip.id) + 2)
      for (const [label, q2] of [
        ['tanpa nomor', 'UPDATE sdl_sumda_personel SET nrp=NULL, nip=NULL WHERE id=$1'],
        ['dua nomor', 'UPDATE sdl_sumda_personel SET nrp=nip WHERE id=$1'],
      ]) {
        await c.query('SAVEPOINT s')
        let kode = null
        try {
          await c.query(q2, [pNip.id])
        } catch (e) {
          kode = e.code
        }
        await c.query('ROLLBACK TO SAVEPOINT s')
        check(`CHECK tepat satu menolak ${label} (23514)`, kode === '23514', String(kode))
      }
    } finally {
      await c.query('ROLLBACK').catch(() => {})
      c.release()
    }
    const pulih = (
      await sql.query(
        "SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name='sdl_sumda_personel' AND column_name='nip'",
      )
    ).rows[0].n
    check(
      'setelah ROLLBACK skema 078 utuh',
      pulih === 1 &&
        (
          await sql.query(
            "SELECT count(*)::int AS n FROM sdl_schema_migrations WHERE filename='sql/078_sumda_personel_nrp_nip.sql'",
          )
        ).rows[0].n === 1,
    )
  } finally {
    await bersihkan()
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
