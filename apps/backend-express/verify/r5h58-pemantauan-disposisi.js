import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { evaluateForUser } from '../src/access/database.js'
import { bacaRegisterSql } from '../src/modules/directives/hak.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 4, options: '-c timezone=UTC' })
const L = '/api/v1/leadership/directives'
const UJI = 'R5H58UJI'
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => {
  if (!ok) fail++
  log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${!ok && detail ? ` — ${detail}` : ''}`)
}

async function actorFor(username) {
  const id = await db.userIdByUsername(username)
  const client = new HttpClient({ ...config })
  client.setCookie('sdl_session', await db.mintSession(id))
  await client.ensureCsrf()
  return { id, client }
}
async function call(a, method, path, body) {
  const res = await a.client.request(method, path, {
    withCsrf: method !== 'GET',
    ...(body !== undefined ? { body } : {}),
  })
  const text = Buffer.from(res.bytes).toString('utf8')
  let json = null
  try {
    json = JSON.parse(text)
  } catch {}
  return { status: res.status, body: json, text }
}

async function bersihkan() {
  const ids = (
    await sql.query('SELECT id::text FROM sdl_leadership_directives WHERE title LIKE $1', [`${UJI}%`])
  ).rows.map((r) => r.id)
  await sql.query("DELETE FROM sdl_audit_events WHERE subject_type='leadership.directive' AND subject_id=ANY($1)", [
    ids,
  ])
  for (const t of ['events', 'files', 'recipients'])
    await sql.query(`DELETE FROM sdl_leadership_directive_${t} WHERE directive_id=ANY($1::uuid[])`, [ids])
  await sql.query('DELETE FROM sdl_leadership_directives WHERE id=ANY($1::uuid[])', [ids])
  const { rows: kerja } = await sql.query(
    `DELETE FROM sdl_urmin_registry WHERE ref_code LIKE '${UJI}-%' RETURNING work_record_id`,
  )
  await sql.query('DELETE FROM sdl_unit_work_records WHERE id=ANY($1::uuid[])', [kerja.map((x) => x.work_record_id)])
  const surat = (
    await sql.query('SELECT id::text FROM sdl_urmin_incoming WHERE letter_number LIKE $1', [`${UJI}%`])
  ).rows.map((r) => r.id)
  const dist = (
    await sql.query('SELECT id::text FROM sdl_urmin_distributions WHERE incoming_id=ANY($1::uuid[])', [surat])
  ).rows.map((r) => r.id)
  await sql.query("DELETE FROM sdl_audit_events WHERE event_key='urmin.distribution.sent' AND subject_id=ANY($1)", [
    dist,
  ])
  await sql.query('DELETE FROM sdl_urmin_distribution_events WHERE distribution_id=ANY($1::uuid[])', [dist])
  await sql.query('DELETE FROM sdl_urmin_distributions WHERE id=ANY($1::uuid[])', [dist])
  await sql.query('DELETE FROM sdl_urmin_incoming_intake WHERE incoming_id=ANY($1::uuid[])', [surat])
  await sql.query('DELETE FROM sdl_urmin_incoming WHERE id=ANY($1::uuid[])', [surat])
}

async function main() {
  await db.ping()
  await bersihkan()
  const [kabag, kaRen, kaUrmin, opRen, stafRen, stafSumda] = await Promise.all(
    ['kabagrenmin', 'kasubbagren', 'ka-urmin', 'op-subbagren', 'staf-subbagren', 'staf-subbagsumda'].map(actorFor),
  )
  const surat = async (n, klas, pembuat = opRen.id) => {
    const id = (
      await sql.query(
        `INSERT INTO sdl_urmin_incoming(letter_number,sender,letter_date,received_date,subject,classification,status,created_by,updated_by)
         VALUES($1,'Uji R5H58',current_date,current_date,'Surat uji R5H58',$2,'registered',$3,$3) RETURNING id::text`,
        [`${UJI}/${n}`, klas, pembuat],
      )
    ).rows[0].id
    await sql.query(
      `INSERT INTO sdl_urmin_incoming_intake(incoming_id,letter_kind,needs_disposition,route_status,kabag_recipient,submitted_at)
       VALUES($1,'permintaan',TRUE,'awaiting_kabag',$2,now())`,
      [id, kabag.id],
    )
    return id
  }
  const terimaKabag = (id) =>
    sql.query(
      `INSERT INTO sdl_urmin_distributions(incoming_id,sent_by,recipient_unit,recipient_user,reason,status,received_at)
       VALUES($1,$2,'urmin',$2,'Uji R5H58','received',now())`,
      [id, kabag.id],
    )
  const isi = (n, tambahan) => ({
    title: `${UJI} ${n}`,
    body: 'Isi arahan uji R5H58.',
    kind: 'umum',
    priority: 'biasa',
    ...tambahan,
  })
  const lembar = (derajat, classification = 'biasa') => ({
    letterFrom: 'Uji',
    letterNumber: `${UJI}/1`,
    directiveDate: '2026-12-28',
    letterDate: '2026-12-28',
    subject: 'Perihal uji',
    classification,
    derajat,
    dispositions: [],
    dispositionNote: '',
  })
  const pantau = async (status = '') => (await call(kabag, 'GET', `${L}/pemantauan?status=${status}`)).body
  const baris = async (id, status = '') => (await pantau(status)).items.find((x) => x.id === id)
  const overview = async () => (await call(kabag, 'GET', '/api/v1/executive/v2/overview?period=all')).body
  const metrik = (o, key) => o.metrics.find((m) => m.key === key)?.value

  log('\nA. Satu laporan per tujuan (K1, K7)')
  let r = await call(kabag, 'POST', L, isi('bagian', { sections: ['subbagren'] }))
  check('arahan ke bagian Subbagren terkirim', r.status === 201, r.text)
  const bagian = r.body.id
  let b = await baris(bagian)
  check('satu tujuan, beberapa penerima', b.tujuanTotal === 1 && b.penerima >= 2, JSON.stringify(b))
  await call(opRen, 'POST', `${L}/${bagian}/acknowledge`)
  await sql.query('INSERT INTO sdl_leadership_directive_followups(directive_id,recipient_id,isi) VALUES($1,$2,$3)', [
    bagian,
    opRen.id,
    ' \n ',
  ])
  b = await baris(bagian)
  check(
    'diterima 1; laporan kosong tidak dihitung',
    b.diterima === 1 && b.tujuanDitindaklanjuti === 0,
    JSON.stringify(b),
  )
  await sql.query(
    `INSERT INTO sdl_leadership_directive_followup_files(directive_id,recipient_id,jenis,filename,size_bytes,sha256,body)
     VALUES($1,$2,'pdf','uji.pdf',1,repeat('0',64),'\\x00')`,
    [bagian, opRen.id],
  )
  check('berkas saja dihitung', (await baris(bagian)).tujuanDitindaklanjuti === 1)
  await sql.query('DELETE FROM sdl_leadership_directive_followup_files WHERE directive_id=$1', [bagian])
  r = await call(opRen, 'PUT', `${L}/${bagian}/tindak-lanjut`, { isi: 'Sudah dikerjakan', version: 1 })
  check('laporan ditulis lewat API', r.status === 200, r.text)
  check('satu laporan cukup untuk satu bagian', (await baris(bagian)).tujuanDitindaklanjuti === 1)
  check('keluar dari saringan belum_tindak_lanjut', !(await baris(bagian, 'belum_tindak_lanjut')))
  check('tetap di saringan belum_diterima', Boolean(await baris(bagian, 'belum_diterima')))

  r = await call(kabag, 'POST', L, isi('perorang', { recipients: [opRen.id, stafRen.id] }))
  b = await baris(r.body.id)
  check(
    'per orang: dua orang = dua tujuan bernama',
    b?.tujuanTotal === 2 && b.tujuan.every((t) => t.nama && !t.section),
  )
  r = await call(kabag, 'POST', L, isi('tumpang', { sections: ['subbagren', 'kasubbagren'] }))
  b = await baris(r.body.id)
  const khusus = b?.tujuan
    .map((t) => t.section)
    .sort()
    .join(',')
  check('P3: jabatan menang atas bagian walau dipilih belakangan', khusus === 'kasubbagren,subbagren', khusus)

  log('\nB. Tenggat (K2, K8, K12)')
  const s1 = await surat('kilat', 'biasa')
  await terimaKabag(s1)
  const kilat = isi('kilat', { sections: ['subbagren'], incomingId: s1, sheet: lembar('kilat') })
  r = await call(kabag, 'POST', L, kilat)
  check('Kilat tanpa tenggat: 400 tenggat_wajib', r.status === 400 && r.body?.error === 'tenggat_wajib', r.text)
  r = await call(kabag, 'POST', L, { ...kilat, dueAt: new Date(Date.now() - 6e4).toISOString() })
  check('tenggat lampau: 400 invalid_request', r.status === 400 && r.body?.error === 'invalid_request', r.text)
  r = await call(kabag, 'POST', L, { ...kilat, dueAt: new Date(Date.now() + 864e5).toISOString() })
  check('Kilat bertenggat: 201', r.status === 201, r.text)
  const idKilat = r.body.id
  b = await baris(idKilat)
  check('disposisi surat ada di Pemantauan', b?.incomingId === s1 && b.derajat === 'kilat' && b.terlambat === false)
  const s2 = await surat('biasa', 'biasa')
  await terimaKabag(s2)
  r = await call(kabag, 'POST', L, isi('biasa', { sections: ['subbagren'], incomingId: s2, sheet: lembar('biasa') }))
  check('Biasa tanpa tenggat: 201 dan tidak terlambat', r.status === 201 && !(await baris(r.body.id)).terlambat, r.text)
  await sql.query(
    "UPDATE sdl_leadership_directives SET created_at=now()-interval '2 days',due_at=now()-interval '1 day' WHERE id=ANY($1::uuid[])",
    [[idKilat, bagian]],
  )
  check('tenggat lewat tanpa laporan: terlambat', Boolean(await baris(idKilat, 'terlambat')))
  check('tenggat lewat tetapi sudah dilaporkan: tidak terlambat', !(await baris(bagian, 'terlambat')))

  log('\nC. Angka dashboard = jumlah = baris daftar')
  const o = await overview()
  const semua = await pantau()
  for (const [status, kunci] of [
    ['belum_diterima', 'belumDiterima'],
    ['belum_tindak_lanjut', 'belumTindakLanjut'],
    ['terlambat', 'terlambat'],
  ]) {
    const p = await pantau(status)
    const angka = [metrik(o, status), semua.jumlah[kunci], p.items.length]
    check(`${status}: ${angka.join(' = ')}`, p.limited || new Set(angka).size === 1)
    check(`${status}: membawa saringan`, o.metrics.find((m) => m.key === status)?.saringan === status)
    const sorotan = o.attention.find((m) => m.key === status)
    check(
      `${status}: sorotan membawa saringan dan angka sama`,
      sorotan?.saringan === status && sorotan.count === angka[0],
    )
  }
  check(
    'kunci lama hilang',
    !['active_tasks', 'overdue_tasks', 'unack', 'urgent_directives'].some((k) => o.metrics.some((m) => m.key === k)),
  )
  check('delapan indikator', o.sourcesTotal === 8, `${o.sourcesTotal}`)

  log('\nD. Menunggu Arahan Kabag')
  const awal = metrik(o, 'awaiting_leader')
  const s3 = await surat('menunggu', 'penting')
  check('surat baru terhitung menunggu', metrik(await overview(), 'awaiting_leader') === awal + 1)
  await terimaKabag(s3)
  r = await call(
    kabag,
    'POST',
    L,
    isi('rahasia', { recipients: [stafRen.id], incomingId: s3, sheet: lembar('biasa', 'penting') }),
  )
  check('didisposisi tanpa penyerahan naskah', r.status === 201, r.text)
  const idRahasia = r.body.id
  check('tidak lagi terhitung menunggu', metrik(await overview(), 'awaiting_leader') === awal)

  log('\nE. Bentuk respons dan hak baca')
  r = await call(kabag, 'GET', `${L}/${bagian}`)
  check('penerbit: tanpa kunci baru', r.status === 200 && !('akses' in r.body) && !r.text.includes('tindakLanjut'))
  r = await call(opRen, 'GET', `${L}/${bagian}`)
  check('penerima: tanpa kunci baru', r.status === 200 && !('akses' in r.body) && !('recipients' in r.body))
  r = await call(kabag, 'POST', L, isi('dua unit', { recipients: [opRen.id, kaUrmin.id] }))
  const duaUnit = r.body.id
  r = await call(kaRen, 'GET', `${L}/${duaUnit}`)
  check(
    'Kasubbagren: hanya penerima unitnya',
    r.body?.akses === 'unit' && r.body.total === 1 && r.body.recipients.length === 1,
    r.text,
  )
  check('status lapor staf: belum', r.body?.recipients?.[0]?.tindakLanjut === false, r.text)
  check('Kasubbagren membaca isi arahan', r.body?.body === 'Isi arahan uji R5H58.')
  await call(opRen, 'POST', `${L}/${duaUnit}/acknowledge`)
  await call(opRen, 'PUT', `${L}/${duaUnit}/tindak-lanjut`, { isi: 'Sudah', version: 0 })
  r = await call(kaRen, 'GET', `${L}/${duaUnit}`)
  check('status lapor staf: sudah', r.body?.recipients?.[0]?.tindakLanjut === true, r.text)
  await sql.query(
    'UPDATE sdl_leadership_directive_recipients SET read_at=NULL,acknowledged_at=NULL WHERE directive_id=$1',
    [duaUnit],
  )
  await call(kaRen, 'GET', `${L}/${duaUnit}`)
  const unit = (await call(kaRen, 'GET', `${L}/unit`)).body.items.map((x) => x.id)
  check(
    '/unit: arahan staf ada; yang ia terima sendiri dan Rahasia tidak',
    unit.includes(duaUnit) && !unit.includes(bagian) && !unit.includes(idRahasia),
  )
  check('Rahasia 404 bagi Kasubbagren', (await call(kaRen, 'GET', `${L}/${idRahasia}`)).status === 404)
  const cap = (
    await sql.query(
      'SELECT read_at FROM sdl_leadership_directive_recipients WHERE directive_id=$1 AND recipient_id=$2',
      [duaUnit, opRen.id],
    )
  ).rows[0]
  check('melihat tidak menandai staf sudah membaca', cap.read_at === null)
  r = await call(kaUrmin, 'GET', `${L}/disposisi-surat`)
  check(
    'Kaurmin melihat disposisi Rahasia unit lain',
    r.body?.items.some((x) => x.id === idRahasia && x.rahasia),
    `HTTP ${r.status}`,
  )

  r = await call(kaUrmin, 'GET', `${L}/${idRahasia}`)
  check('hak lembar: tanpa isi arahan', r.body?.akses === 'lembar' && !('body' in r.body) && !!r.body.sheet, r.text)
  r = await call(kabag, 'POST', L, isi('lintas', { recipients: [opRen.id, stafSumda.id], incomingId: s3 }))
  const lintas = r.body?.id
  r = await call(kaUrmin, 'GET', `${L}/${lintas}`)
  check('hak lembar: penerima dan total semua unit', r.body?.total === 2 && r.body.recipients?.length === 2, r.text)

  const balasan = async (n, klas) => {
    const kerja = (
      await sql.query(
        `INSERT INTO sdl_unit_work_records(unit_key,category,title,description,classification,created_by,updated_by)
         VALUES('urmin','Surat Keluar',$1,'',$2,$3,$3) RETURNING id::text`,
        [`${UJI} ${n}`, klas, opRen.id],
      )
    ).rows[0].id
    await sql.query(
      `INSERT INTO sdl_urmin_registry(kind,ref_code,title,fields,work_record_id,created_by,updated_by)
       VALUES('surat_keluar',$1,$1,$2::jsonb,$3,$4,$4)`,
      [`${UJI}-${n}`, JSON.stringify({ rujukanArahanId: duaUnit, nomorSurat: `NOMOR-${n}` }), kerja, opRen.id],
    )
    return kerja
  }
  const kerja = await balasan('balasan', 'penting')
  r = await call(kaRen, 'GET', `${L}/${duaUnit}`)
  check(
    'nomor surat balasan Rahasia tidak sampai ke Kasubbagren',
    r.status === 200 && !r.text.includes('NOMOR-'),
    r.text,
  )
  r = await call(kabag, 'GET', `${L}/${duaUnit}`)
  check('penerbit tetap melihat nomornya', r.body?.agendaSurat === 'NOMOR-balasan', r.text)
  r = await call(opRen, 'GET', `${L}/${duaUnit}`)
  check('penerima tetap melihat nomornya', r.body?.agendaSurat === 'NOMOR-balasan', r.text)
  await sql.query("UPDATE sdl_unit_work_records SET classification='biasa' WHERE id=$1", [kerja])
  r = await call(kaRen, 'GET', `${L}/${duaUnit}`)
  check('nomor surat balasan biasa tampil', r.body?.agendaSurat === 'NOMOR-balasan', r.text)

  log('\nF. Hak register setara Engine A (dalam transaksi, dibatalkan)')
  const c = await sql.connect()
  try {
    await c.query('BEGIN')
    const contoh = []
    for (const klas of ['biasa', 'penting'])
      for (const pembuat of [kaUrmin.id, opRen.id])
        contoh.push({
          klas,
          pembuat,
          id: (
            await c.query(
              `INSERT INTO sdl_urmin_incoming(letter_number,sender,letter_date,received_date,subject,classification,status,created_by,updated_by)
               VALUES($1,'Uji',current_date,current_date,'Surat uji paritas',$2,'registered',$3,$3) RETURNING id::text`,
              [`${UJI}/F/${contoh.length}`, klas, pembuat],
            )
          ).rows[0].id,
        })
    const beda = []
    let izin = 0
    for (const scope of ['unit', 'own', 'assigned'])
      for (const limit of ['biasa', 'penting']) {
        await c.query(
          "UPDATE sdl_access_grants SET scope=$2,classification_limit=$3 WHERE user_id=$1 AND unit_key='urmin' AND revoked_at IS NULL",
          [kaUrmin.id, scope, limit],
        )
        for (const x of contoh) {
          const engine = (
            await evaluateForUser(c, kaUrmin.id, 'urmin.surat_masuk.read', {
              unit: 'urmin',
              creatorId: x.pembuat,
              classification: x.klas,
              status: 'registered',
            })
          ).allow
          const salinan = (
            await c.query(
              `SELECT ${bacaRegisterSql('$2')} AS ok FROM sdl_urmin_incoming i
                 CROSS JOIN (SELECT NULL::jsonb AS sheet) d WHERE i.id=$1`,
              [x.id, kaUrmin.id],
            )
          ).rows[0].ok
          if (engine) izin++
          if (engine !== salinan) beda.push(`${scope}/${limit}/${x.klas}: ${engine}≠${salinan}`)
        }
      }
    check(`24 kombinasi sama (${izin} diizinkan)`, beda.length === 0 && izin > 0 && izin < 24, beda.join('; '))
  } finally {
    await c.query('ROLLBACK')
    c.release()
  }
  log(`\n${fail ? `GAGAL: ${fail} pemeriksaan` : 'LULUS: semua pemeriksaan'}`)
}

main()
  .catch((e) => {
    console.error(e)
    fail++
  })
  .finally(async () => {
    await bersihkan().catch((e) => {
      console.error('pembersihan gagal', e)
      fail++
    })
    await db.revokeMintedSessions()
    await sql.end()
    await db.close()
    process.exit(fail ? 1 : 0)
  })
