import { createHash } from 'node:crypto'

import { contains, equal, notContains, status } from '../assert.js'

const L = '/api/v1/leadership/directives'
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'latin1')
const LEMBAR = {
  letterFrom: 'Uji',
  letterNumber: 'R58/1',
  directiveDate: '2026-12-28',
  letterDate: '2026-12-28',
  subject: 'Perihal R58',
  classification: 'biasa',
  derajat: 'biasa',
  dispositions: [],
  dispositionNote: '',
}

/** R5H58: pimpinan unit dan Kaurmin membaca arahan sesuai haknya, tanpa membocorkan unit lain atau yang Rahasia. */
export async function verifyR5H58PemantauanDisposisi({ env }) {
  const db = env.pool
  for (const role of ['br_kabagrenmin', 'br_kasubbagren', 'br_kasubbagsumda', 'br_ka_urmin', 'br_r5h58_staf'])
    await db.query('INSERT INTO sdl_roles(role_key,display_name) VALUES($1,$1) ON CONFLICT DO NOTHING', [role])
  await env.grantPermissions('br_ka_urmin', ['urmin.surat_masuk.read'])

  const akun = {}
  for (const [key, unit, role, scope, limit] of [
    ['kabag', 'urmin', 'br_kabagrenmin', 'unit', 'penting'],
    ['kaRen', 'subbagren', 'br_kasubbagren', 'unit', 'penting'],
    ['kaSumda', 'subbagsumda', 'br_kasubbagsumda', 'unit', 'penting'],
    ['kaUrmin', 'urmin', 'br_ka_urmin', 'unit', 'penting'],
    ['stafRen', 'subbagren', 'br_r5h58_staf', 'assigned', 'biasa'],
    ['stafSumda', 'subbagsumda', 'br_r5h58_staf', 'assigned', 'biasa'],
    ['stafUrmin', 'urmin', 'br_r5h58_staf', 'own', 'biasa'],
    // Role Kasubbagren tetapi grant dan keanggotaannya di unit lain: tidak memimpin apa pun.
    ['salahUnit', 'subbagsumda', 'br_kasubbagren', 'unit', 'penting'],
    // Role yang benar, tetapi scope bukan 'unit'.
    ['salahScope', 'subbagren', 'br_kasubbagren', 'assigned', 'penting'],
  ]) {
    const u = await env.createUser(`r5h58_${key.toLowerCase()}`)
    await env.attachUnit(u.id, unit)
    await env.grant(u.id, role, unit, scope, { limit, reason: 'Isolated R5H58 grant only' })
    akun[key] = u
  }
  const s = {}
  for (const key of Object.keys(akun)) {
    await db.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
    s[key] = await env.newSession(akun[key].username)
  }

  const surat = async (nomor, klas) =>
    (
      await db.query(
        `INSERT INTO sdl_urmin_incoming(letter_number,sender,letter_date,received_date,subject,classification,status,created_by,updated_by)
         VALUES($1,'Uji R5H58',current_date,current_date,'Surat uji R5H58',$2,'registered',$3,$3) RETURNING id::text`,
        [nomor, klas, akun.stafUrmin.id],
      )
    ).rows[0].id
  const arahan = async (judul, penerima, { suratId = null, lembar = null } = {}) => {
    const id = (
      await db.query(
        `INSERT INTO sdl_leadership_directives(issuer_id,title,body,kind,priority,incoming_id,sheet)
         VALUES($1,$2,'Isi arahan uji R5H58','umum','biasa',$3,$4::jsonb) RETURNING id::text`,
        [akun.kabag.id, judul, suratId, lembar ? JSON.stringify(lembar) : null],
      )
    ).rows[0].id
    for (const [key, section] of penerima)
      await db.query(
        'INSERT INTO sdl_leadership_directive_recipients(directive_id,recipient_id,section_key) VALUES($1,$2,$3)',
        [id, akun[key].id, section],
      )
    return id
  }
  /** Penerima menerima, menulis laporan, dan mengunggah satu berkas lewat API. */
  const lapor = async (key, id) => {
    status(await s[key].call('POST', `${L}/${id}/acknowledge`, null, true), 200, `${key} menerima`)
    const put = await s[key].call('PUT', `${L}/${id}/tindak-lanjut`, { isi: `Laporan ${key}`, version: 0 }, true)
    status(put, 200, `${key} menulis laporan`)
    const up = await s[key].upload(`${L}/${id}/tindak-lanjut/berkas`, { filename: `berkas-${key}.pdf`, data: PDF })
    status(up, 201, `${key} mengunggah berkas`)
    return JSON.parse(up.text).id
  }

  const biasa = await surat('R58/BIASA', 'biasa')
  const rahasia = await surat('R58/RAHASIA', 'penting')
  const duaUnit = await arahan('R58 dua unit', [
    ['stafRen', 'subbagren'],
    ['stafSumda', 'subbagsumda'],
  ])
  const lembarRahasia = await arahan('R58 lembar rahasia', [['stafRen', 'subbagren']], {
    suratId: biasa,
    lembar: { ...LEMBAR, classification: 'penting' },
  })
  const suratRahasia = await arahan('R58 surat rahasia', [['stafRen', 'subbagren']], { suratId: rahasia })
  const suratBiasa = await arahan(
    'R58 surat biasa',
    [
      ['stafRen', 'subbagren'],
      ['stafUrmin', 'urmin'],
    ],
    { suratId: biasa, lembar: LEMBAR },
  )
  const umumRahasia = await arahan('R58 umum rahasia', [['stafUrmin', 'urmin']], {
    lembar: { ...LEMBAR, classification: 'penting' },
  })
  const umumUrmin = await arahan('R58 umum urmin', [['stafUrmin', 'urmin']])
  const lampiran = {}
  for (const id of [duaUnit, lembarRahasia, suratBiasa])
    lampiran[id] = (
      await db.query(
        `INSERT INTO sdl_leadership_directive_files(issuer_id,directive_id,filename,mime_type,size_bytes,sha256,file_data)
         VALUES($1,$2,'lampiran-r58.pdf','application/pdf',$3,$4,$5) RETURNING id::text`,
        [akun.kabag.id, id, PDF.length, createHash('sha256').update(PDF).digest('hex'), PDF],
      )
    ).rows[0].id

  const fRen = await lapor('stafRen', duaUnit)
  const fSumda = await lapor('stafSumda', duaUnit)
  const fRahasia = await lapor('stafRen', lembarRahasia)
  const fSuratRen = await lapor('stafRen', suratBiasa)
  const fSuratUrmin = await lapor('stafUrmin', suratBiasa)
  const get = (key, path) => s[key].call('GET', `${L}${path}`)
  const ids = (r) => JSON.parse(r.text).items.map((x) => x.id)

  // Gerbang daftar.
  const anon = await env.newBrowser()
  for (const path of ['/pemantauan', '/unit', '/disposisi-surat'])
    status(await anon.call('GET', `${L}${path}`), 401, `anonim ${path}`)
  for (const key of ['stafRen', 'salahUnit', 'salahScope'])
    for (const path of ['/pemantauan', '/unit', '/disposisi-surat']) status(await get(key, path), 403, `${key} ${path}`)
  for (const key of ['kaRen', 'kaUrmin']) status(await get(key, '/pemantauan'), 403, `${key} /pemantauan`)
  status(await get('kaRen', '/disposisi-surat'), 403, 'Kasubbag /disposisi-surat')
  status(await get('kabag', '/pemantauan?status=ngawur'), 400, 'status tak dikenal')
  status(await get('kabag', '/pemantauan?status=terlambat&status=terlambat'), 400, 'status ganda')
  status(await get('kabag', '/pemantauan'), 200, 'Kabag /pemantauan')

  // Orang tanpa hak: detail, lampiran, laporan, berkas = 404.
  const semuaRute = (id, fid) => [
    `/${id}`,
    `/${id}/attachments`,
    `/attachments/${lampiran[id]}/download`,
    `/${id}/tindak-lanjut`,
    `/${id}/tindak-lanjut/berkas/${fid}`,
  ]
  for (const key of ['stafUrmin', 'salahUnit', 'salahScope', 'kaUrmin'])
    for (const path of semuaRute(duaUnit, fRen)) status(await get(key, path), 404, `${key} ${path}`)

  // Dua unit: Kasubbag hanya melihat unitnya.
  const daftarRen = await get('kaRen', '/unit')
  status(daftarRen, 200, 'Kasubbag /unit')
  equal(ids(daftarRen).includes(duaUnit), true, 'arahan staf tampil di /unit')
  equal(JSON.parse(daftarRen.text).items.find((x) => x.id === duaUnit).penerima, 1, 'angka /unit hanya unitnya')
  const detail = await get('kaRen', `/${duaUnit}`)
  status(detail, 200, 'Kasubbag detail')
  equal(detail.json().akses, 'unit', 'akses unit')
  equal(detail.json().total, 1, 'total tidak membocorkan unit lain')
  equal(detail.json().acknowledged, 1, 'diterima tidak membocorkan unit lain')
  const laporan = await get('kaRen', `/${duaUnit}/tindak-lanjut`)
  status(laporan, 200, 'Kasubbag laporan')
  contains(laporan, 'Laporan stafRen', 'laporan unitnya')
  for (const [r, label] of [
    [daftarRen, 'daftar'],
    [detail, 'detail'],
    [laporan, 'laporan'],
  ]) {
    notContains(r, 'stafSumda', `${label}: laporan/berkas unit lain`)
    notContains(r, akun.stafSumda.id, `${label}: penerima unit lain`)
    notContains(r, 'subbagsumda', `${label}: tujuan unit lain`)
  }
  equal(laporan.json().bisaTulis, false, 'Kasubbag tidak bisa menulis')
  status(await get('kaRen', `/${duaUnit}/tindak-lanjut/berkas/${fRen}`), 200, 'berkas unitnya')
  status(await get('kaRen', `/${duaUnit}/tindak-lanjut/berkas/${fSumda}`), 404, 'berkas unit lain')
  status(await get('kaSumda', `/${duaUnit}/tindak-lanjut/berkas/${fSumda}`), 200, 'berkas Sumda oleh Kasubbagsumda')
  status(await get('kaRen', `/${duaUnit}/attachments`), 200, 'lampiran arahan')
  status(await get('kaRen', `/attachments/${lampiran[duaUnit]}/download`), 200, 'unduh lampiran arahan')

  // Rahasia lewat lembar maupun lewat surat: tidak ada di daftar dan 404 di semua rute.
  equal(ids(daftarRen).includes(lembarRahasia), false, 'lembar Rahasia di /unit')
  equal(ids(daftarRen).includes(suratRahasia), false, 'surat Rahasia di /unit')
  for (const path of semuaRute(lembarRahasia, fRahasia)) status(await get('kaRen', path), 404, `Rahasia ${path}`)
  status(await get('kaRen', `/${suratRahasia}`), 404, 'surat Rahasia detail')

  // Nomor surat balasan Rahasia hanya untuk penerbit dan penerima.
  const kerja = (
    await db.query(
      `INSERT INTO sdl_unit_work_records(unit_key,category,title,description,classification,created_by,updated_by)
       VALUES('urmin','Surat Keluar','Balasan R58','','penting',$1,$1) RETURNING id::text`,
      [akun.stafUrmin.id],
    )
  ).rows[0].id
  await db.query(
    `INSERT INTO sdl_urmin_registry(kind,ref_code,title,fields,work_record_id,created_by,updated_by)
     VALUES('surat_keluar','R58-BALASAN','Balasan R58',$1::jsonb,$2,$3,$3)`,
    [JSON.stringify({ rujukanArahanId: duaUnit, nomorSurat: 'NOMOR-R58' }), kerja, akun.stafUrmin.id],
  )
  notContains(await get('kaRen', `/${duaUnit}`), 'NOMOR-R58', 'nomor balasan Rahasia untuk Kasubbag')
  contains(await get('stafRen', `/${duaUnit}`), 'NOMOR-R58', 'nomor balasan untuk penerima')

  // Baca saja: semua rute tulis ditolak dan status staf tidak berubah.
  const potret = async () =>
    JSON.stringify(
      (
        await db.query(
          'SELECT recipient_id,read_at,acknowledged_at FROM sdl_leadership_directive_recipients WHERE directive_id=ANY($1::uuid[]) ORDER BY 1',
          [[duaUnit, suratBiasa]],
        )
      ).rows,
    )
  const sebelum = await potret()
  for (const [key, id, fid] of [
    ['kaRen', duaUnit, fRen],
    ['kaUrmin', suratBiasa, fSuratUrmin],
  ]) {
    status(await s[key].call('POST', `${L}/${id}/read`, null, true), 404, `${key} read`)
    status(await s[key].call('POST', `${L}/${id}/acknowledge`, null, true), 404, `${key} acknowledge`)
    status(await s[key].call('POST', `${L}/${id}/ack-seen`, null, true), 403, `${key} ack-seen`)
    const tulis = await s[key].call('PUT', `${L}/${id}/tindak-lanjut`, { isi: 'x', version: 0 }, true)
    status(tulis, 403, `${key} tulis laporan`)
    const up = await s[key].upload(`${L}/${id}/tindak-lanjut/berkas`, { filename: 'x.pdf', data: PDF })
    status(up, 403, `${key} unggah`)
    status(await s[key].call('DELETE', `${L}/${id}/tindak-lanjut/berkas/${fid}`, null, true), 403, `${key} hapus`)
    status(await s[key].call('POST', L, { title: 'Terusan', body: 'Isi terusan' }, true), 403, `${key} menerbitkan`)
  }
  equal(await potret(), sebelum, 'status staf tidak berubah')

  // Kaurmin: lembar dan status semua unit termasuk Rahasia; isi laporan hanya anggota Urmin.
  const seluruh = await get('kaUrmin', '/disposisi-surat')
  status(seluruh, 200, 'Kaurmin /disposisi-surat')
  for (const id of [lembarRahasia, suratRahasia, suratBiasa])
    equal(ids(seluruh).includes(id), true, 'disposisi surat tampil untuk Kaurmin')
  for (const id of [duaUnit, umumUrmin, umumRahasia])
    equal(ids(seluruh).includes(id), false, 'arahan umum bukan disposisi surat')
  notContains(seluruh, 'Laporan staf', 'daftar tanpa isi laporan')
  const lembar = await get('kaUrmin', `/${lembarRahasia}`)
  status(lembar, 200, 'lembar Rahasia untuk Kaurmin')
  equal(lembar.json().akses, 'lembar', 'akses lembar')
  notContains(lembar, 'Isi arahan uji R5H58', 'isi arahan lewat hak lembar')
  equal((await get('kaUrmin', `/${suratBiasa}`)).json().total, 2, 'hak lembar: total semua unit')
  const kosong = await get('kaUrmin', `/${lembarRahasia}/tindak-lanjut`)
  status(kosong, 200, 'laporan Rahasia untuk Kaurmin')
  equal(kosong.json().items.length, 0, 'laporan Rahasia tertutup')
  status(await get('kaUrmin', `/${lembarRahasia}/tindak-lanjut/berkas/${fRahasia}`), 404, 'berkas Rahasia')
  status(await get('kaUrmin', `/${lembarRahasia}/attachments`), 404, 'lampiran lewat hak lembar')
  status(await get('kaUrmin', `/attachments/${lampiran[lembarRahasia]}/download`), 404, 'unduh lewat hak lembar')
  const campur = await get('kaUrmin', `/${suratBiasa}/tindak-lanjut`)
  contains(campur, 'Laporan stafUrmin', 'laporan anggota Urmin')
  notContains(campur, 'stafRen', 'laporan unit lain')
  status(await get('kaUrmin', `/${suratBiasa}/tindak-lanjut/berkas/${fSuratUrmin}`), 200, 'berkas anggota Urmin')
  status(await get('kaUrmin', `/${suratBiasa}/tindak-lanjut/berkas/${fSuratRen}`), 404, 'berkas unit lain')
  const unitUrmin = ids(await get('kaUrmin', '/unit'))
  equal(unitUrmin.includes(umumUrmin), true, 'arahan umum anggota Urmin')
  equal(unitUrmin.includes(umumRahasia), false, 'arahan umum Rahasia')
  equal(unitUrmin.includes(suratBiasa), false, 'disposisi surat tidak ganda di /unit')
  status(await get('kaUrmin', `/${umumRahasia}`), 404, 'detail arahan umum Rahasia')

  // Naskah tidak ikut terbuka bagi Kasubbag.
  status(await s.kaRen.call('GET', `/api/v1/urmin/surat-masuk/${biasa}`), 404, 'naskah surat untuk Kasubbag')

  // Batas klasifikasi dan hak register Kaurmin.
  const kaUrmin = akun.kaUrmin.id
  await db.query("UPDATE sdl_access_grants SET classification_limit='biasa' WHERE user_id=$1", [kaUrmin])
  for (const id of [lembarRahasia, suratRahasia]) status(await get('kaUrmin', `/${id}`), 404, 'Kaurmin batas biasa')
  status(await get('kaUrmin', `/${suratBiasa}`), 200, 'Kaurmin batas biasa, surat biasa')
  await db.query("UPDATE sdl_access_grants SET classification_limit='penting' WHERE user_id=$1", [kaUrmin])
  await db.query(
    "DELETE FROM sdl_role_permissions WHERE role_key='br_ka_urmin' AND permission_key='urmin.surat_masuk.read'",
  )
  for (const path of semuaRute(suratBiasa, fSuratUrmin))
    status(await get('kaUrmin', path), 404, `tanpa register ${path}`)
  equal(ids(await get('kaUrmin', '/disposisi-surat')).length, 0, 'tanpa hak register: daftar kosong')
  equal(ids(await get('kaUrmin', '/unit')).includes(suratBiasa), false, 'tanpa hak register: tidak lolos lewat unit')
  await env.grantPermissions('br_ka_urmin', ['urmin.surat_masuk.read'])

  // Baris Rahasia yang lebih baru tidak boleh menggeser baris sah dari LIMIT.
  await db.query(
    `WITH baru AS (INSERT INTO sdl_leadership_directives(issuer_id,title,body,kind,priority,sheet,created_at)
        SELECT $1,'R58 banyak '||n,'Isi arahan uji R5H58','umum','biasa',$2::jsonb,now()+interval '1 minute'
          FROM generate_series(1,520) n RETURNING id)
     INSERT INTO sdl_leadership_directive_recipients(directive_id,recipient_id,section_key) SELECT id,$3,'subbagren' FROM baru`,
    [akun.kabag.id, JSON.stringify({ ...LEMBAR, classification: 'penting' }), akun.stafRen.id],
  )
  const banyak = await get('kaRen', '/unit')
  equal(ids(banyak).includes(duaUnit), true, 'baris sah tidak tergeser LIMIT')
  equal(banyak.json().limited, false, 'limited tidak membocorkan baris Rahasia')
  equal(JSON.parse((await get('kabag', '/pemantauan')).text).limited, true, 'Kabag: limited')

  // Kilat tanpa tenggat, lalu pencabutan hak berlaku seketika.
  const kilat = {
    title: 'R58 kilat',
    body: 'Isi disposisi kilat',
    kind: 'umum',
    priority: 'kilat',
    sections: ['subbagren'],
    incomingId: biasa,
    sheet: { ...LEMBAR, derajat: 'kilat' },
  }
  const tolak = await s.kabag.call('POST', L, kilat, true)
  status(tolak, 400, 'Kilat tanpa tenggat')
  contains(tolak, 'tenggat_wajib', 'kode Kilat')
  status(await s.kabag.call('POST', L, kilat), 403, 'terbit tanpa CSRF')
  await db.query("UPDATE sdl_access_grants SET expires_at=granted_at+interval '1 microsecond' WHERE user_id=$1", [
    akun.kaSumda.id,
  ])
  status(await get('kaSumda', `/${duaUnit}`), 404, 'grant kedaluwarsa: detail')
  await env.revokeGrants(akun.kaRen.id)
  for (const path of semuaRute(duaUnit, fRen)) status(await get('kaRen', path), 404, `grant dicabut ${path}`)
  status(await get('kaRen', '/unit'), 403, 'grant dicabut: /unit')
  await env.revokeGrants(akun.kabag.id)
  status(await get('kabag', '/pemantauan'), 403, 'bukan Kabag lagi: /pemantauan')
  status(await get('kabag', `/${duaUnit}`), 404, 'bukan Kabag lagi: detail')
}
