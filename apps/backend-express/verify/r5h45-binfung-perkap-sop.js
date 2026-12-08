/**
 * Verifikasi R5H45: Subbagbinfung — menu Perkap dan SOP (migrasi 088). EXPRESS SAJA:
 *
 *   CLI="--env-file .env -f infra/compose.dev.yaml -f infra/compose.express.yaml -f infra/compose.harness.yaml --profile harness"
 *   docker compose $CLI run --rm --build --entrypoint node -e SDL_HARNESS_API_BASE=http://api-express:8080 harness verify/r5h45-binfung-perkap-sop.js
 *
 * Migrasi 088 tidak mengubah data lama · capabilities dan hak per menu · alur penuh Perkap dan SOP (buat → tahapan →
 * lampiran berversi + unduh → nomor/tahun → sahkan Kasubbag → terkunci) · hapus Konsep · nomor unik per jenis · daftar
 * hanya jenisnya · id lintas menu → 404 · cari Rujukan: Perkap Sah muncul, Konsep/SOP/Perkadensus tidak · rujukan Perkap
 * dari Perkasatfung, SOP, dan Perkap lain · Perkap tidak merujuk dirinya (L8) · ganda · kunci `hierarki` → 400 · riwayat
 * dan audit per menu.
 *
 * MENULIS KE DATABASE (dokumen bertentang berawalan UJI-R5H45-, dihapus di awal dan di akhir beserta butir rujukan,
 * tahapan, lampiran, versi, riwayat, dan auditnya). Hanya untuk database pengembangan.
 * Pemisahan hak lintas role (role tanpa hak menu, role SOP lama, CSRF, dsb.) diuji di skenario keamanan x24.
 */
import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 2, options: '-c timezone=UTC' })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => { if (!ok) fail++; log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`) }
const BASE = '/api/v1/subbagbinfung'
const MENU = {
  perkap: { B: `${BASE}/perkap`, hierarki: 'perkap', label: 'Perkap', subjek: 'subbagbinfung.perkap', dibuat: 'Perkap dibuat' },
  perkasatfung: { B: `${BASE}/perkasatfung`, hierarki: 'perkadensus', label: 'Perkadensus', subjek: 'subbagbinfung.perkasatfung', dibuat: 'Perkasatfung dibuat (Perkadensus)' },
  sop: { B: `${BASE}/sop`, hierarki: 'sop', label: 'SOP', subjek: 'subbagbinfung.sop', dibuat: 'SOP dibuat' },
}
const PREFIX = 'UJI-R5H45-'
const pdf = (tag) => Buffer.from('%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
  `3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\n% ${tag}\ntrailer <</Root 1 0 R>>\n%%EOF\n`, 'latin1')

async function actorFor(username) {
  const id = username === 'superadmin' ? await db.superadminUserId() : await db.userIdByUsername(username)
  const client = new HttpClient({ ...config })
  client.setCookie('sdl_session', await db.mintSession(id))
  await client.ensureCsrf()
  return { id, username, client }
}
async function call(a, method, path, body, extra = {}) {
  const res = await a.client.request(method, path, { withCsrf: method !== 'GET', ...(body !== undefined ? { body } : {}), ...extra })
  const bytes = Buffer.from(res.bytes)
  const text = bytes.toString('utf8')
  let json = null; try { json = JSON.parse(text) } catch {}
  return { status: res.status, body: json, text, bytes }
}
// Field `jenis` hanya untuk lampiran baru (…/lampiran); unggah versi tidak menerimanya (pola r5h38).
const unggah = (a, path, bytes, { filename = 'notulen.pdf', jenis = path.endsWith('/lampiran') ? 'notulen' : null } = {}) => call(a, 'POST', path, undefined, {
  multipart: [{ name: 'file', filename, contentType: 'application/octet-stream', bytes }, ...(jenis ? [{ name: 'jenis', value: jenis }] : [])],
})
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 200)}`

async function bersihkan() {
  const ids = (await sql.query(`SELECT id::text FROM sdl_binfung_perkasatfung WHERE tentang LIKE '${PREFIX}%'`)).rows.map((r) => r.id)
  // Butir yang MENUNJUK Perkap uji (perkap_id, FK RESTRICT) dihapus lebih dulu, termasuk dari dokumen bukan uji.
  await sql.query('DELETE FROM sdl_binfung_perkasatfung_rujukan WHERE perkap_id = ANY($1::uuid[]) OR perkasatfung_id = ANY($1::uuid[])', [ids])
  const tahap = 'SELECT id FROM sdl_binfung_perkasatfung_tahap WHERE perkasatfung_id = ANY($1::uuid[])'
  await sql.query('DELETE FROM sdl_binfung_perkasatfung_riwayat WHERE perkasatfung_id = ANY($1::uuid[])', [ids])
  await sql.query(`DELETE FROM sdl_binfung_perkasatfung_lampiran_versi WHERE lampiran_id IN (SELECT id FROM sdl_binfung_perkasatfung_lampiran WHERE tahap_id IN (${tahap}))`, [ids])
  await sql.query(`DELETE FROM sdl_binfung_perkasatfung_lampiran WHERE tahap_id IN (${tahap})`, [ids])
  await sql.query('DELETE FROM sdl_binfung_perkasatfung_tahap WHERE perkasatfung_id = ANY($1::uuid[])', [ids])
  await sql.query('DELETE FROM sdl_binfung_perkasatfung WHERE id = ANY($1::uuid[])', [ids])
  await sql.query(`DELETE FROM sdl_audit_events WHERE subject_type = ANY($1::text[]) AND subject_id = ANY($2::text[])`,
    [Object.values(MENU).map((m) => m.subjek), ids])
}

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const nama = ['op-subbagbinfung', 'staf-subbagbinfung', 'kasubbagbinfung', 'kabagrenmin']
  const mcp = (await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])).rows
  if (mcp.length) throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}`)
  const [op, staf, ka, kabag] = await Promise.all(nama.map(actorFor))
  const sa = await actorFor('superadmin')
  await bersihkan()

  const detail = async (m, id, a = op) => (await call(a, 'GET', `${m.B}/${id}`)).body?.item
  const buat = (m, a, o = {}) => call(a, 'POST', m.B, { tentang: `${PREFIX}${m.label} uji`, ...o })
  const riwayat = async (m, id) => (await call(kabag, 'GET', `${m.B}/${id}/riwayat?size=100`)).body?.items ?? []

  log('\n1. Migrasi 088: data lama')
  const lain = (await sql.query("SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung WHERE hierarki <> 'perkadensus' AND tentang NOT LIKE $1", [`${PREFIX}%`])).rows[0].n
  check('dokumen lama tetap perkadensus (tidak ada perkap/sop selain data uji)', lain === 0, `${lain} baris`)
  const cek = (await sql.query(`SELECT conname FROM pg_constraint WHERE conrelid IN ('sdl_binfung_perkasatfung'::regclass,'sdl_binfung_perkasatfung_rujukan'::regclass)
    AND conname IN ('sdl_binfung_perkasatfung_hierarki_check','sdl_binfung_perkasatfung_rujukan_perkap_diri_check')`)).rows.length
  check('CHECK hierarki dan perkap_diri ada', cek === 2)

  log('\n2. Capabilities dan hak per menu')
  for (const m of Object.values(MENU)) {
    const c = (await call(op, 'GET', `${m.B}/capabilities`)).body
    check(`${m.label}: capabilities satu hierarki`, c?.opsi?.hierarki?.length === 1 && c.opsi.hierarki[0].kode === m.hierarki && c.opsi.hierarki[0].label === m.label,
      JSON.stringify(c?.opsi?.hierarki))
    check(`${m.label}: kabag daftar → 200, buat → 403`, (await call(kabag, 'GET', m.B)).status === 200 && (await buat(m, kabag)).status === 403)
    check(`${m.label}: superadmin daftar → 403`, (await call(sa, 'GET', m.B)).status === 403)
    check(`${m.label}: kunci body hierarki → 400`, (await buat(m, op, { hierarki: m.hierarki })).status === 400)
  }

  log('\n3. Alur penuh Perkap dan SOP')
  const sah = {}
  for (const m of [MENU.perkap, MENU.sop]) {
    const r = await buat(m, op, { tentang: `${PREFIX}${m.label} Tata Kelola` })
    check(`${m.label}: buat → 201`, r.status === 201, short(r))
    let d = r.body.item
    check(`${m.label}: hierarki ${m.hierarki}, label, Konsep`, d.hierarki === m.hierarki && d.hierarkiLabel === m.label && d.status === 'konsep')
    const t = await call(staf, 'POST', `${m.B}/${d.id}/tahapan`, { jenis: 'rapat', nama: 'Rapat pembahasan', tanggal: '2026-03-01' })
    check(`${m.label}: staf tambah tahapan → 201`, t.status === 201, short(t))
    const LP = `${m.B}/${d.id}/tahapan/${t.body.item.id}/lampiran`
    const u1 = await unggah(op, LP, pdf(`${m.label}-v1`))
    const u2 = await unggah(staf, `${LP}/${u1.body?.id}/versi`, pdf(`${m.label}-v2`))
    check(`${m.label}: unggah v1 + v2`, u1.status === 201 && u2.body?.versi === 2, `${short(u1)} ${short(u2)}`)
    const vs = (await call(kabag, 'GET', `${LP}/${u1.body.id}/versi`)).body?.items ?? []
    check(`${m.label}: kabag daftar versi 2,1`, vs.map((v) => v.versi).join() === '2,1')
    for (const [n, tag] of [[1, `${m.label}-v1`], [2, `${m.label}-v2`]]) {
      const b = await call(kabag, 'GET', `${LP}/${u1.body.id}/versi/${n}/berkas`)
      check(`${m.label}: unduh v${n} byte-identik`, b.status === 200 && b.bytes.equals(pdf(tag)), short(b))
    }
    d = await detail(m, d.id)
    check(`${m.label}: Dalam Proses`, d.status === 'proses')
    const p = await call(op, 'PATCH', `${m.B}/${d.id}`, { nomor: `${PREFIX}N1`, tahun: 2026, version: d.version })
    check(`${m.label}: PATCH nomor/tahun → 200`, p.status === 200, short(p))
    d = p.body.item
    check(`${m.label}: operator sahkan → 403`, (await call(op, 'POST', `${m.B}/${d.id}/sahkan`, { version: d.version })).status === 403)
    const s = await call(ka, 'POST', `${m.B}/${d.id}/sahkan`, { version: d.version })
    check(`${m.label}: Kasubbag sahkan → 200 Sah`, s.status === 200 && s.body.item.status === 'sah', short(s))
    d = s.body.item
    const pk = await call(op, 'PATCH', `${m.B}/${d.id}`, { tentang: `${PREFIX}ubah`, version: d.version })
    check(`${m.label}: PATCH setelah Sah → 409 perkasatfung_sah`, pk.status === 409 && pk.body?.error === 'perkasatfung_sah', short(pk))
    check(`${m.label}: tambah tahapan setelah Sah → 409`, (await call(op, 'POST', `${m.B}/${d.id}/tahapan`, { jenis: 'naskah', nama: 'Naskah susulan', tanggal: '2026-03-02' })).body?.error === 'perkasatfung_sah')
    const h = await riwayat(m, d.id)
    check(`${m.label}: riwayat "${m.dibuat}" dan "${m.label} disahkan"`,
      h.some((x) => x.ringkasan === m.dibuat) && h.some((x) => x.ringkasan.startsWith(`${m.label} disahkan`)), h.map((x) => x.ringkasan).join(' | '))
    sah[m.label] = d
  }

  log('\n4. Hapus Konsep per menu')
  for (const m of [MENU.perkap, MENU.sop]) {
    const d = (await buat(m, op, { tentang: `${PREFIX}${m.label} akan dihapus` })).body.item
    const r = await call(op, 'DELETE', `${m.B}/${d.id}?version=${d.version}`)
    check(`${m.label}: hapus Konsep → 200`, r.status === 200 && (await call(op, 'GET', `${m.B}/${d.id}`)).status === 404, short(r))
  }

  log('\n5. Nomor unik per jenis')
  const pkd = await buat(MENU.perkasatfung, op, { tentang: `${PREFIX}Perkadensus bernomor sama`, nomor: `${PREFIX}N1`, tahun: 2026 })
  check('nomor sama di Perkadensus (jenis lain) → 201', pkd.status === 201, short(pkd))
  for (const m of [MENU.perkap, MENU.sop]) {
    const r = await buat(m, op, { nomor: `${PREFIX}n1 `, tahun: 2026 })
    check(`${m.label}: nomor sama di jenis sama → 409 nomor_sudah_dipakai`, r.status === 409 && r.body?.error === 'nomor_sudah_dipakai', short(r))
  }

  log('\n6. Daftar hanya jenisnya; id lintas menu → 404')
  for (const m of Object.values(MENU)) {
    const r = (await call(op, 'GET', `${m.B}?q=${encodeURIComponent(PREFIX)}&size=100`)).body
    check(`${m.label}: daftar hanya hierarki ${m.hierarki} (total ikut)`, r.items.length > 0 && r.items.every((x) => x.hierarki === m.hierarki) && r.total === r.items.length,
      `${r.items.map((x) => x.hierarki).join()} total ${r.total}`)
  }
  const idPerkap = sah.Perkap.id
  for (const m of [MENU.perkasatfung, MENU.sop]) {
    check(`id Perkap lewat ${m.B.split('/').pop()} → 404 (detail, riwayat, PATCH)`,
      (await call(op, 'GET', `${m.B}/${idPerkap}`)).status === 404 && (await call(op, 'GET', `${m.B}/${idPerkap}/riwayat`)).status === 404 &&
      (await call(op, 'PATCH', `${m.B}/${idPerkap}`, { tentang: `${PREFIX}x`, version: sah.Perkap.version })).status === 404)
  }
  check('id SOP lewat perkap → 404', (await call(op, 'GET', `${MENU.perkap.B}/${sah.SOP.id}`)).status === 404)
  check('id Perkadensus lewat sop → 404', (await call(op, 'GET', `${MENU.sop.B}/${pkd.body.item.id}`)).status === 404)

  log('\n7. Cari Rujukan')
  const pkKonsep = (await buat(MENU.perkap, op, { tentang: `${PREFIX}Perkap Konsep` })).body.item
  // Perkadensus Sah sebagai pembanding (tidak boleh jadi sumber).
  let pd = pkd.body.item
  await call(op, 'POST', `${MENU.perkasatfung.B}/${pd.id}/tahapan`, { jenis: 'naskah', nama: 'Naskah', tanggal: '2026-03-01' })
  pd = (await call(ka, 'POST', `${MENU.perkasatfung.B}/${pd.id}/sahkan`, { version: (await detail(MENU.perkasatfung, pd.id)).version })).body?.item
  check('Perkadensus pembanding Sah', pd?.status === 'sah')
  for (const m of Object.values(MENU)) {
    const c = await call(op, 'GET', `${m.B}/rujukan/cari?q=${encodeURIComponent(PREFIX)}`)
    const ids = (c.body?.items ?? []).map((x) => x.id)
    const it = c.body?.items?.find((x) => x.id === idPerkap)
    check(`cari dari ${m.label}: Perkap Sah muncul berlabel`, c.status === 200 && it?.sumber === 'perkap' && it.sumberLabel === 'Perkap' &&
      it.judul === `Perkap No. ${PREFIX}N1 Tahun 2026` && it.tentang === sah.Perkap.tentang, JSON.stringify(it))
    check(`cari dari ${m.label}: Perkap Konsep, SOP Sah, Perkadensus Sah tidak muncul`,
      !ids.includes(pkKonsep.id) && !ids.includes(sah.SOP.id) && !ids.includes(pd?.id))
  }
  check('kabag (baca saja) cari Perkap → 403', (await call(kabag, 'GET', `${MENU.perkap.B}/rujukan/cari?q=${encodeURIComponent(PREFIX)}`)).status === 403)

  log('\n8. Rujukan ke Perkap Sah')
  const pilih = [{ sumber: 'perkap', id: idPerkap.toUpperCase() }, { teks: 'UU No. 2 Tahun 2002' }]
  for (const m of [MENU.perkasatfung, MENU.sop]) {
    const r = await buat(m, op, { tentang: `${PREFIX}${m.label} merujuk Perkap`, rujukan: pilih })
    check(`${m.label}: buat dengan rujukan Perkap → 201`, r.status === 201, short(r))
    const b = r.body?.item.rujukan[0]
    check(`${m.label}: butir Perkap bertautan, salinan judul, tidak berubah`, b?.sumber === 'perkap' && b.sumberLabel === 'Perkap' &&
      b.tautan?.id === idPerkap && b.judul === `Perkap No. ${PREFIX}N1 Tahun 2026` && b.berubah === false && b.sumberDihapus === false, JSON.stringify(b))
    const kb = (await detail(m, r.body.item.id, kabag))?.rujukan[0]
    check(`${m.label}: kabag (perkap.read) melihat tautan`, kb?.tautan?.id === idPerkap)
    const g = await call(op, 'PUT', `${m.B}/${r.body.item.id}/rujukan`, { rujukan: [{ sumber: 'perkap', id: idPerkap }, { sumber: 'perkap', id: idPerkap }], version: r.body.item.version })
    check(`${m.label}: Perkap ganda → 400 rujukan_ganda`, g.status === 400 && g.body?.error === 'rujukan_ganda', short(g))
  }
  for (const [lbl, id] of [['Perkap Konsep', pkKonsep.id], ['SOP Sah', sah.SOP.id], ['Perkadensus Sah', pd?.id]]) {
    const r = await buat(MENU.perkasatfung, op, { tentang: `${PREFIX}x`, rujukan: [{ sumber: 'perkap', id }] })
    check(`${lbl} sebagai sumber perkap → 400 rujukan_tidak_ditemukan`, r.status === 400 && r.body?.error === 'rujukan_tidak_ditemukan', short(r))
  }
  const pk2 = (await buat(MENU.perkap, op, { tentang: `${PREFIX}Perkap merujuk Perkap`, rujukan: [{ sumber: 'perkap', id: idPerkap }] }))
  check('Perkap Konsep merujuk Perkap Sah lain → 201', pk2.status === 201 && pk2.body.item.rujukan[0]?.tautan?.id === idPerkap, short(pk2))
  // L8 lewat API hanya bisa diuji pada Perkap yang Sah sekaligus masih bisa diubah — keadaan itu tidak ada (Sah mengunci);
  // jalur yang tersisa: Perkap Konsep memilih dirinya → bukan Sah → 400, dan CHECK di DB (diuji x24).
  const diri = await call(op, 'PUT', `${MENU.perkap.B}/${pkKonsep.id}/rujukan`, { rujukan: [{ sumber: 'perkap', id: pkKonsep.id }], version: pkKonsep.version })
  check('Perkap memilih dirinya → 400 rujukan_tidak_ditemukan (L8)', diri.status === 400 && diri.body?.error === 'rujukan_tidak_ditemukan', short(diri))
  const sahPut = await call(op, 'PUT', `${MENU.perkap.B}/${idPerkap}/rujukan`, { rujukan: [], version: sah.Perkap.version })
  check('PUT rujukan Perkap Sah → 409 perkasatfung_sah', sahPut.status === 409 && sahPut.body?.error === 'perkasatfung_sah', short(sahPut))

  log('\n9. Audit per menu')
  const audit = (await sql.query(`SELECT subject_type, event_key, metadata FROM sdl_audit_events
      WHERE subject_id = ANY(SELECT id::text FROM sdl_binfung_perkasatfung WHERE tentang LIKE '${PREFIX}%')`)).rows
  for (const m of Object.values(MENU)) {
    check(`${m.label}: audit subject ${m.subjek}`, audit.some((x) => x.subject_type === m.subjek && x.event_key.startsWith(`${m.subjek}.`)))
  }
  const idPerMenu = (await sql.query(`SELECT id::text, hierarki FROM sdl_binfung_perkasatfung WHERE tentang LIKE '${PREFIX}%'`)).rows
  const salah = (await sql.query(`SELECT count(*)::int AS n FROM sdl_audit_events a JOIN sdl_binfung_perkasatfung p ON p.id::text=a.subject_id
      WHERE p.tentang LIKE '${PREFIX}%' AND a.subject_type LIKE 'subbagbinfung.%' AND a.subject_type <> CASE p.hierarki
        WHEN 'perkap' THEN 'subbagbinfung.perkap' WHEN 'sop' THEN 'subbagbinfung.sop' ELSE 'subbagbinfung.perkasatfung' END`)).rows[0].n
  check('tidak ada audit dokumen dengan subject menu lain', idPerMenu.length > 0 && salah === 0, `${salah} salah`)
  check('metadata audit tanpa teks bebas', !audit.some((x) => JSON.stringify(x.metadata).includes(PREFIX)))

  await bersihkan()
  log(fail ? `\nGAGAL: ${fail} pemeriksaan.` : '\nLULUS: semua pemeriksaan R5H45.')
}

main().catch(async (e) => { console.error(e); fail++ }).finally(async () => {
  await bersihkan().catch(() => {})
  await sql.end(); await db.close?.()
  process.exit(fail ? 1 : 0)
})
