import { buildXlsx } from '../../src/http/xlsx.js'
import { contains, equal, status } from '../assert.js'
import { awalanUji, nipUji, nrpUji } from '../nomor-uji.js'

/**
 * R5H37 — NRP dan NIP dipisah di Master Personel (migrasi 078). EXPRESS SAJA: `x16_`, setelah x15.
 *
 * Yang dibuktikan: hak tidak berubah (Superadmin 403, baca saja tidak bisa POST/PATCH `nip`, must_change_password 403,
 * tanpa CSRF 403) · validasi strict (kunci asing `nomor`/`NIP`/`__proto__` → invalid_body) · NIP hanya ASCII 18 digit
 * (zero-width, U+202E, digit non-ASCII → 400) · tepat satu nomor · `q` berisi `%`/`_` tidak membuka seluruh daftar ·
 * formula di kolom NIP impor → nip_tidak_sah · NIP lama berawalan formula (lewat SQL) dinetralkan di CSV ·
 * audit tidak memuat nilai NIP.
 */
const PER = '/api/v1/subbagsumda/personel'
const IMPOR = `${PER}/impor`
const AWALAN = awalanUji('98')
const N = (label) => nrpUji(AWALAN, label)
const NIP = (label) => nipUji(AWALAN, label)

export async function verifyR5H37SumdaNrpNip({ env }) {
  const R = 'subbagsumda.personel.read'
  const C = 'subbagsumda.personel.create'
  const U = 'subbagsumda.personel.update'
  const roles = { br_r5h37_penuh: [R, C, U, 'subbagsumda.laporan.export'], br_r5h37_baca: [R] }
  for (const [role, perms] of Object.entries(roles)) { await env.createRole(role, role); await env.grantPermissions(role, perms) }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role] of [['penuh_r5h37', 'br_r5h37_penuh'], ['baca_r5h37', 'br_r5h37_baca']]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagsumda')
    await env.grant(users[name].id, role, 'subbagsumda', 'unit', { reason: 'Isolated R5H37 grant only' })
  }
  const [penuh, baca] = await Promise.all(['penuh_r5h37', 'baca_r5h37'].map((u) => env.newSession(u)))
  const sa = await env.loginSuperadmin()
  const json = (r) => JSON.parse(r.text)
  const isi = (nomor, extra = {}) => ({
    nrp: '', nip: '', ...nomor, nama: 'Personel Uji Nomor', jenis: 'PNS', pangkat: 'III/a', jabatan: '', bagian: '',
    tmtPangkatPertama: '', tanggalPensiun: '2040-01-01', status: 'Aktif', ...extra,
  })

  // ---- 1. Hak tidak berubah ----
  status(await sa.call('POST', PER, isi({ nip: NIP('SA') }), true), 403, 'Superadmin POST nip')
  status(await baca.call('POST', PER, isi({ nip: NIP('BACA') }), true), 403, 'baca saja POST nip')
  status(await penuh.call('POST', PER, isi({ nip: NIP('CSRF') }), false), 403, 'POST nip tanpa CSRF')
  const buat = await penuh.call('POST', PER, isi({ nip: NIP('001') }), true)
  status(buat, 201, 'penuh POST nip')
  const item = json(buat).item
  equal(item.nip === NIP('001') && item.nrp === '', true, 'respons: nip terisi, nrp kosong')
  status(await baca.call('PATCH', `${PER}/${item.id}`, { ...isi({ nip: NIP('002') }), version: item.version }, true), 403, 'baca saja PATCH nip')
  status(await sa.call('PATCH', `${PER}/${item.id}`, { ...isi({ nip: NIP('002') }), version: item.version }, true), 403, 'Superadmin PATCH nip')
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [users.penuh_r5h37.id])
  try {
    status(await penuh.call('POST', PER, isi({ nip: NIP('MCP') }), true), 403, 'must_change_password POST nip')
  } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [users.penuh_r5h37.id])
  }

  // ---- 2. Validasi strict + format ----
  for (const k of ['nomor', 'NIP', 'nipBaru']) {
    contains(await penuh.call('POST', PER, { ...isi({ nip: NIP('K') }), [k]: '1' }, true), 'invalid_body', `kunci asing ${k}`)
  }
  const raw = (t) => Buffer.from(t, 'utf8')
  status(await penuh.call('POST', PER, raw(`{"__proto__":{"nip":"${NIP('P')}"},${JSON.stringify(isi({ nip: NIP('P') })).slice(1)}`), true), 400, 'kunci __proto__')
  const nip = NIP('F')
  for (const [label, v] of [['zero-width', `${nip.slice(0, 9)}​${nip.slice(9)}`], ['pembalik arah', `‮${nip}`],
    ['digit Arab-Indik', `${nip.slice(0, -1)}٣`], ['digit lebar penuh', `${nip.slice(0, -1)}１`], ['17 digit', nip.slice(0, -1)],
    ['19 digit', `${nip}1`], ['formula', `=${nip.slice(1)}`]]) {
    status(await penuh.call('POST', PER, isi({ nip: v }), true), 400, `NIP ${label}`)
  }
  status(await penuh.call('POST', PER, isi({ nrp: N('DUA'), nip: NIP('DUA') }), true), 400, 'NRP dan NIP sekaligus')
  status(await penuh.call('POST', PER, isi({}), true), 400, 'tanpa nomor')
  contains(await penuh.call('POST', PER, isi({ nip: ` ${NIP('001')} ` }), true), 'duplicate_nip', 'NIP ganda (spasi tepi) → 409')
  // Review D1: nomor yang sama di kolom lain (NRP = NIP personel aktif lain) ditolak tanpa membocorkan pemiliknya.
  const silang = await penuh.call('POST', PER, isi({ nrp: ` ${NIP('001')}` }, { jenis: 'Polri', pangkat: '' }), true)
  status(silang, 409, 'NRP = NIP personel lain → 409')
  equal(JSON.stringify(json(silang)), '{"error":"nomor_beda_kolom"}', 'respons nomor_beda_kolom hanya kode galat')

  // ---- 3. Pencarian tidak membuka seluruh daftar ----
  for (const q of ['%', '_', '%25', "' OR nip IS NOT NULL --"]) {
    const r = json(await baca.call('GET', `${PER}?q=${encodeURIComponent(q)}`))
    equal(r.total, 0, `q=${q} tidak cocok dengan semua baris`)
  }
  equal(json(await baca.call('GET', `${PER}?q=${NIP('001').slice(-10)}`)).total, 1, 'q menemukan NIP (pemegang baca)')

  // ---- 4. Impor: formula di kolom NIP ----
  const judul = ['NAMA', 'PANGKAT', 'NRP', 'NIP']
  const berkas = buildXlsx([{ name: 'DATA KGB DAN SL', rows: [judul.map((v) => ({ v, bold: true })),
    ['Personel Rumus', 'PENATA', '', `=HYPERLINK("http://contoh.invalid","${NIP('R')}")`]] }])
  const p = json(await penuh.upload(`${IMPOR}?mode=pratinjau`, { filename: 'data.xlsx', data: berkas }))
  equal(p.galat?.[0]?.kode, 'nip_tidak_sah', 'formula di kolom NIP → nip_tidak_sah')
  equal(p.ringkasan?.baru, 0, 'baris berformula tidak disimpan')

  // ---- 5. Ekspor menetralkan NIP lama berawalan formula (data lama tidak lewat validasi) ----
  await env.pool.query(`INSERT INTO sdl_sumda_personel(nip,nama,jenis,status,created_by,updated_by)
    VALUES('=1+1', 'Personel NIP Lama', 'PNS', 'Tidak aktif', $1, $1)`, [users.penuh_r5h37.id])
  const csv = await penuh.call('GET', '/api/v1/subbagsumda/laporan/ekspor/personel')
  status(csv, 200, 'ekspor personel')
  contains(csv, '"NRP";"NIP";"Nama"', 'header dua kolom NRP;NIP')
  contains(csv, `"";"'=1+1";"Personel NIP Lama"`, 'NIP berawalan formula diberi awalan \'')
  equal(/(^|;)"[=+\-@]/m.test(csv.text), false, 'tidak ada sel berawalan formula tanpa awalan')
  await env.pool.query("DELETE FROM sdl_sumda_personel WHERE nama='Personel NIP Lama'")

  // ---- 6. Audit tanpa nilai NIP ----
  const meta = (await env.pool.query("SELECT metadata::text AS m FROM sdl_audit_events WHERE subject_type='subbagsumda.personel'")).rows
  equal(meta.some((r) => r.m.includes(AWALAN)), false, 'audit tanpa nilai NRP/NIP')
}
