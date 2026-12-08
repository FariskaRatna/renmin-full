/**
 * Verifikasi R5H44: Subbagbinfung — Rujukan Perkasatfung multi-entri (migrasi 087). EXPRESS SAJA:
 *
 *   CLI="--env-file .env -f infra/compose.dev.yaml -f infra/compose.express.yaml -f infra/compose.harness.yaml --profile harness"
 *   docker compose $CLI run --rm --build --entrypoint node -e SDL_HARNESS_API_BASE=http://api-express:8080 harness verify/r5h44-perkasatfung-rujukan.js
 *
 * Data lama 087 konsisten · hak & capabilities · cari lintas sumber (per kata, label, terhapus tidak ikut) · buat dengan
 * daftar campuran · PUT (urutkan, tambah/hapus, tanpa perubahan) · riwayat satu baris per simpan · salinan tetap + "berubah" + pilih
 * ulang · sumber dihapus · butir lama panjang dipertahankan (R2) · batas, ganda, IDOR butir · version/Sah · bentuk lama
 * ditolak · kolom teks lama (J12) · hapus Konsep dengan butir · audit tanpa teks bebas.
 *
 * MENULIS KE DATABASE (Perkasatfung bertentang dan Perpol/Dokumen Hukum berjudul awalan UJI-R5H44-, dihapus di awal dan
 * di akhir beserta butir, riwayat, dan auditnya). Hanya untuk database pengembangan.
 * Pemisahan hak (pengisi/pembaca tanpa hak menu sumber) diuji di skenario keamanan x23 (database sekali pakai).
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
const B = '/api/v1/subbagbinfung/perkasatfung'
const B_PP = '/api/v1/subbagbinfung/perpol'
const B_DH = '/api/v1/subbagbinfung/dokumen-hukum'
const PREFIX = 'UJI-R5H44-'
const TIDAK_ADA = '00000000-0000-4000-8000-000000000000'

async function actorFor(username) {
  const id = username === 'superadmin' ? await db.superadminUserId() : await db.userIdByUsername(username)
  const client = new HttpClient({ ...config })
  client.setCookie('sdl_session', await db.mintSession(id))
  await client.ensureCsrf()
  return { id, username, client }
}
async function call(a, method, path, body, extra = {}) {
  const res = await a.client.request(method, path, { withCsrf: method !== 'GET', ...(body !== undefined ? { body } : {}), ...extra })
  const text = Buffer.from(res.bytes).toString('utf8')
  let json = null; try { json = JSON.parse(text) } catch {}
  return { status: res.status, body: json, text }
}
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 200)}`

async function bersihkan() {
  const ps = (await sql.query(`SELECT id::text FROM sdl_binfung_perkasatfung WHERE tentang LIKE '${PREFIX}%'`)).rows.map((r) => r.id)
  const pp = (await sql.query(`SELECT id::text FROM sdl_binfung_perpol WHERE judul LIKE '${PREFIX}%'`)).rows.map((r) => r.id)
  const dh = (await sql.query(`SELECT id::text FROM sdl_binfung_dokumen_hukum WHERE judul LIKE '${PREFIX}%'`)).rows.map((r) => r.id)
  await sql.query(`DELETE FROM sdl_binfung_perkasatfung_rujukan
                    WHERE perkasatfung_id = ANY($1::uuid[]) OR perpol_id = ANY($2::uuid[]) OR dokumen_hukum_id = ANY($3::uuid[])`, [ps, pp, dh])
  const tahap = 'SELECT id FROM sdl_binfung_perkasatfung_tahap WHERE perkasatfung_id = ANY($1::uuid[])'
  await sql.query('DELETE FROM sdl_binfung_perkasatfung_riwayat WHERE perkasatfung_id = ANY($1::uuid[])', [ps])
  await sql.query(`DELETE FROM sdl_binfung_perkasatfung_lampiran_versi WHERE lampiran_id IN (SELECT id FROM sdl_binfung_perkasatfung_lampiran WHERE tahap_id IN (${tahap}))`, [ps])
  await sql.query(`DELETE FROM sdl_binfung_perkasatfung_lampiran WHERE tahap_id IN (${tahap})`, [ps])
  await sql.query('DELETE FROM sdl_binfung_perkasatfung_tahap WHERE perkasatfung_id = ANY($1::uuid[])', [ps])
  await sql.query('DELETE FROM sdl_binfung_perkasatfung WHERE id = ANY($1::uuid[])', [ps])
  await sql.query("DELETE FROM sdl_audit_events WHERE subject_type='subbagbinfung.perkasatfung' AND subject_id = ANY($1::text[])", [ps])
  for (const [T, ids, subj] of [['sdl_binfung_perpol', pp, 'subbagbinfung.perpol'], ['sdl_binfung_dokumen_hukum', dh, 'subbagbinfung.dokumen_hukum']]) {
    await sql.query(`DELETE FROM ${T}_riwayat WHERE dokumen_id = ANY($1::uuid[])`, [ids])
    await sql.query(`DELETE FROM ${T} WHERE id = ANY($1::uuid[])`, [ids])
    await sql.query(`DELETE FROM sdl_audit_events WHERE subject_type='${subj}' AND subject_id = ANY($1::text[])`, [ids])
  }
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

  const detail = async (a, id) => (await call(a, 'GET', `${B}/${id}`)).body?.item
  const simpan = (a, d, rujukan, version = d.version) => call(a, 'PUT', `${B}/${d.id}/rujukan`, { rujukan, version })
  const riwayat = async (id) => (await call(kabag, 'GET', `${B}/${id}/riwayat?size=100`)).body.items
  const kolomLama = async (id) => (await sql.query('SELECT rujukan FROM sdl_binfung_perkasatfung WHERE id=$1', [id])).rows[0].rujukan
  const jumlahButir = async (id) => (await sql.query('SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung_rujukan WHERE perkasatfung_id=$1', [id])).rows[0].n

  log('\n1. Data lama 087 dan capabilities')
  const tidakCocok = (await sql.query(
    `SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung p
      WHERE (p.rujukan IS NOT NULL) <> EXISTS(SELECT 1 FROM sdl_binfung_perkasatfung_rujukan b WHERE b.perkasatfung_id=p.id)`)).rows[0].n
  check('setiap Perkasatfung bertekst rujukan punya butir, dan sebaliknya', tidakCocok === 0, `${tidakCocok} tidak cocok`)
  const kosong = (await sql.query("SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung_rujukan WHERE sumber='teks' AND btrim(teks)=''")).rows[0].n
  check('tidak ada butir teks kosong', kosong === 0)
  const cap = (await call(op, 'GET', `${B}/capabilities`)).body
  check('capabilities maksRujukan 30, maksTeksRujukan 500', cap.maksRujukan === 30 && cap.maksTeksRujukan === 500, JSON.stringify(cap).slice(0, 120))

  log('\n2. Sumber arsip uji')
  const ppR = await call(op, 'POST', B_PP, { judul: `${PREFIX}Perpol No. 3 Tahun 2024`, tentang: 'Tata Naskah Dinas di Lingkungan Polri' })
  check('buat Perpol uji → 201', ppR.status === 201, short(ppR))
  let pp = ppR.body.item
  const dh = (await call(op, 'POST', B_DH, { judul: `${PREFIX}UU No. 2 Tahun 2002`, tentang: 'Kepolisian Negara Republik Indonesia' })).body.item
  const dh2 = (await call(op, 'POST', B_DH, { judul: `${PREFIX}PP No. 2 Tahun 2003`, tentang: 'Peraturan Disiplin Anggota Polri' })).body.item
  check('buat dua Dokumen Hukum uji', Boolean(dh?.id && dh2?.id))

  log('\n3. Cari lintas sumber')
  const cari = async (a, q) => call(a, 'GET', `${B}/rujukan/cari?q=${encodeURIComponent(q)}`)
  let c = await cari(op, `${PREFIX}`)
  check('cari → 200', c.status === 200, short(c))
  const sumberDari = (r) => r.body.items.filter((x) => x.judul.startsWith(PREFIX)).map((x) => `${x.sumber}:${x.sumberLabel}`).sort()
  check('hasil dari dua sumber dengan label', JSON.stringify(sumberDari(c)) === JSON.stringify(['dokumen_hukum:Dokumen Hukum', 'dokumen_hukum:Dokumen Hukum', 'perpol:Perpol']), JSON.stringify(sumberDari(c)))
  c = await cari(op, `${PREFIX.toLowerCase()} uu 2 2002`)
  check('per kata: "uji-r5h44- uu 2 2002" menemukan UU No. 2 Tahun 2002 saja', c.body.items.length === 1 && c.body.items[0].id === dh.id, JSON.stringify(c.body.items.map((x) => x.judul)))
  c = await cari(op, `${PREFIX} disiplin`)
  check('kata dari "tentang" ikut dicari', c.body.items.length === 1 && c.body.items[0].id === dh2.id)
  check('kunci hasil: sumber,sumberLabel,id,judul,tentang', Object.keys(c.body.items[0]).sort().join(',') === 'id,judul,sumber,sumberLabel,tentang')
  // Review R5H44 D3: dua sumber pembanding; tanpa escape, "50%_\" juga mencocokkan "50xyz" (dan hasil kosong tidak lulus).
  const esc1 = (await call(op, 'POST', B_DH, { judul: `${PREFIX}50%_\\ Pasal`, tentang: 'Uji escape' })).body.item
  const esc2 = (await call(op, 'POST', B_DH, { judul: `${PREFIX}50xyz Pasal`, tentang: 'Uji escape' })).body.item
  c = await cari(op, `${PREFIX}50%_\\`)
  check('karakter LIKE di-escape: tepat satu hasil', c.status === 200 && c.body.items.length === 1 && c.body.items[0].id === esc1?.id,
    JSON.stringify(c.body.items?.map((x) => x.judul)))
  for (const e of [esc1, esc2]) await call(op, 'POST', `${B_DH}/${e.id}/hapus`, { alasan: 'uji R5H44', version: e.version })
  for (const [lbl, qs] of [['q 1 karakter', 'q=a'], ['q 101 karakter', `q=${'a'.repeat(101)}`], ['tanpa q', ''], ['kunci asing', 'q=uu&x=1'], ['q ganda', 'q=uu&q=pp']]) {
    check(`cari ${lbl} → 400`, (await call(op, 'GET', `${B}/rujukan/cari?${qs}`)).status === 400)
  }
  check('kabagrenmin (baca saja) cari → 403', (await cari(kabag, PREFIX)).status === 403)
  check('superadmin cari → 403', (await cari(sa, PREFIX)).status === 403)
  check('staf cari → 200', (await cari(staf, PREFIX)).status === 200)

  log('\n4. Buat dengan daftar campuran')
  const r1 = await call(op, 'POST', B, {
    tentang: `${PREFIX}Tata Cara Rujukan`,
    rujukan: [{ sumber: 'perpol', id: pp.id }, { teks: 'Perkap No. 14 Tahun 2018 tentang Kode Etik' }, { sumber: 'dokumen_hukum', id: dh.id.toUpperCase() }],
  })
  check('buat → 201', r1.status === 201, short(r1))
  let d = r1.body.item
  check('3 butir berurutan, jumlahRujukan 3', d.rujukan.length === 3 && d.jumlahRujukan === 3 && d.rujukan.map((b) => b.urutan).join() === '1,2,3')
  const [b1, b2, b3] = d.rujukan
  check('butir Perpol: salinan judul/tentang, label, tautan, tidak berubah',
    b1.sumber === 'perpol' && b1.sumberLabel === 'Perpol' && b1.judul === pp.judul && b1.tentang === pp.tentang && b1.teks === '' &&
    b1.tautan?.id === pp.id && b1.berubah === false && b1.sumberDihapus === false, JSON.stringify(b1))
  check('butir teks: label "Diketik sendiri", tanpa tautan', b2.sumber === 'teks' && b2.sumberLabel === 'Diketik sendiri' && b2.judul === '' &&
    !('tautan' in b2) && !('berubah' in b2) && !('sumberDihapus' in b2))
  check('butir Dokumen Hukum (id huruf besar dinormalkan)', b3.sumber === 'dokumen_hukum' && b3.tautan?.id === dh.id)
  check('kolom lama J12 terisi satu butir per baris', await kolomLama(d.id) ===
    `${pp.judul} tentang ${pp.tentang}\nPerkap No. 14 Tahun 2018 tentang Kode Etik\n${dh.judul} tentang ${dh.tentang}`)
  let h = await riwayat(d.id)
  check('riwayat: dibuat + satu "Rujukan ditambahkan" berisi 3 butir (review D4)', h.length === 2 &&
    h[0].ringkasan === `Rujukan ditambahkan: ${pp.judul}; Perkap No. 14 Tahun 2018 tentang Kode Etik; ${dh.judul}` &&
    h[0].detail?.rujukan?.lama === null && Boolean(h[0].detail?.rujukan?.baru?.startsWith(`1. ${pp.judul}`)), h.map((x) => x.ringkasan).join(' | '))
  const daftar = (await call(op, 'GET', `${B}?q=${encodeURIComponent(PREFIX)}`)).body.items.find((x) => x.id === d.id)
  check('daftar: jumlahRujukan, tanpa kunci rujukan', daftar.jumlahRujukan === 3 && !('rujukan' in daftar))
  const dKabag = await detail(kabag, d.id)
  check('kabagrenmin membaca detail dengan rujukan', dKabag.rujukan.length === 3)

  log('\n5. Simpan (PUT): tanpa perubahan, urutkan, tambah/hapus')
  let r = await simpan(op, d, d.rujukan.map((b) => ({ butir: b.id })))
  check('tanpa perubahan → 200, version tetap, tanpa riwayat', r.status === 200 && r.body.item.version === d.version && (await riwayat(d.id)).length === 2, short(r))
  r = await simpan(op, d, [{ butir: b3.id }, { butir: b1.id }, { butir: b2.id }])
  check('urutkan → 200, version +1', r.status === 200 && r.body.item.version === d.version + 1, short(r))
  d = r.body.item
  check('urutan baru tersimpan, id butir tetap', d.rujukan.map((b) => b.id).join() === [b3.id, b1.id, b2.id].join())
  h = await riwayat(d.id)
  check('riwayat "Urutan rujukan diubah" dengan detail lama/baru', h[0].ringkasan === 'Urutan rujukan diubah' &&
    h[0].detail.rujukan.lama.startsWith(`1. ${pp.judul}`) && h[0].detail.rujukan.baru.startsWith(`1. ${dh.judul}`))
  r = await simpan(staf, d, [{ butir: b3.id }, { teks: 'UUD 1945 Pasal 30' }, { butir: b1.id }])
  check('staf: hapus satu + tambah teks → 200', r.status === 200, short(r))
  d = r.body.item
  h = await riwayat(d.id)
  check('riwayat: satu baris "dihapus · ditambahkan" (review D4)', h.length === 4 &&
    h[0].ringkasan === 'Rujukan dihapus: Perkap No. 14 Tahun 2018 tentang Kode Etik · ditambahkan: UUD 1945 Pasal 30', h[0].ringkasan)
  check('detail lama/baru di baris itu', Boolean(h[0].detail?.rujukan?.lama && h[0].detail?.rujukan?.baru))
  check('kolom lama mengikuti daftar terbaru', (await kolomLama(d.id)).split('\n')[1] === 'UUD 1945 Pasal 30')

  log('\n6. Salinan tetap, "berubah", pilih ulang')
  pp = (await call(op, 'PATCH', `${B_PP}/${pp.id}`, { judul: `${PREFIX}Perpol No. 3 Tahun 2024 (perbaikan)`, version: pp.version })).body.item
  let bp = (await detail(op, d.id)).rujukan.find((x) => x.sumber === 'perpol')
  check('judul di arsip diubah → salinan tetap, berubah = true, tautan tetap', bp.judul === `${PREFIX}Perpol No. 3 Tahun 2024` && bp.berubah === true && bp.tautan?.id === pp.id)
  d = await detail(op, d.id)
  r = await simpan(op, d, d.rujukan.map((b) => (b.sumber === 'perpol' ? { sumber: 'perpol', id: pp.id } : { butir: b.id })))
  check('pilih ulang → 200', r.status === 200, short(r))
  d = r.body.item
  bp = d.rujukan.find((x) => x.sumber === 'perpol')
  check('salinan diperbarui, berubah = false, urutan tetap', bp.judul === pp.judul && bp.berubah === false && d.rujukan[2].sumber === 'perpol')
  h = await riwayat(d.id)
  check('riwayat pilih ulang: dihapus (judul lama) + ditambahkan (judul baru)',
    h[0].ringkasan === `Rujukan dihapus: ${PREFIX}Perpol No. 3 Tahun 2024 · ditambahkan: ${pp.judul}`, h[0].ringkasan)

  log('\n7. Sumber dihapus')
  const hapus = await call(op, 'POST', `${B_DH}/${dh.id}/hapus`, { alasan: 'uji R5H44', version: dh.version })
  check('hapus Dokumen Hukum uji → 200', hapus.status === 200, short(hapus))
  const bd = (await detail(op, d.id)).rujukan.find((x) => x.sumber === 'dokumen_hukum')
  check('sumberDihapus = true, tanpa tautan, salinan tetap', bd.sumberDihapus === true && !('tautan' in bd) && bd.berubah === false && bd.judul === dh.judul)
  check('cari tidak menampilkan dokumen terhapus', !(await cari(op, `${PREFIX} uu 2 2002`)).body.items.some((x) => x.id === dh.id))
  r = await simpan(op, d, [{ sumber: 'dokumen_hukum', id: dh.id }])
  check('memilih sumber terhapus → 400 rujukan_tidak_ditemukan', r.status === 400 && r.body?.error === 'rujukan_tidak_ditemukan', short(r))
  r = await simpan(op, d, d.rujukan.map((b) => ({ butir: b.id })))
  check('butir bersumber terhapus tetap bisa dipertahankan (tanpa perubahan)', r.status === 200 && r.body.item.version === d.version)

  log('\n8. Butir lama panjang dipertahankan (R2)')
  const lamaPanjang = `${'Rujukan lama sangat panjang '.repeat(30)}\nbaris gabungan`
  const dL = (await call(op, 'POST', B, { tentang: `${PREFIX}Data lama` })).body.item
  const idLama = (await sql.query(`INSERT INTO sdl_binfung_perkasatfung_rujukan(perkasatfung_id,urutan,sumber,teks,created_by)
    VALUES($1,1,'teks',$2,$3) RETURNING id::text`, [dL.id, lamaPanjang, op.id])).rows[0].id
  r = await simpan(op, dL, [{ butir: idLama }, { teks: 'Tambahan baru' }])
  check('{butir} lama > 500 karakter multi-baris + teks baru → 200', r.status === 200, short(r))
  check('isi butir lama utuh', r.body?.item.rujukan[0].teks === lamaPanjang && r.body.item.rujukan[0].id === idLama)
  r = await simpan(op, r.body.item, [{ teks: lamaPanjang }])
  check('teks > 500 / multi-baris lewat {teks} → 400', r.status === 400)

  log('\n9. Batas, ganda, IDOR, version, bentuk')
  d = await detail(op, d.id)
  const banyak = Array.from({ length: 31 }, (_, i) => ({ teks: `Rujukan ${i + 1}` }))
  check('31 butir → 400', (await simpan(op, d, banyak)).status === 400)
  r = await simpan(op, d, banyak.slice(0, 30))
  check('30 butir → 200', r.status === 200 && r.body.item.rujukan.length === 30, short(r))
  d = r.body.item
  check('teks 501 → 400', (await simpan(op, d, [{ teks: 'x'.repeat(501) }])).status === 400)
  r = await simpan(op, d, [{ sumber: 'perpol', id: pp.id }, { sumber: 'perpol', id: pp.id }])
  check('sumber ganda → 400 rujukan_ganda', r.status === 400 && r.body?.error === 'rujukan_ganda')
  r = await simpan(op, dL, [{ butir: d.rujukan[0].id }], (await detail(op, dL.id)).version)
  check('butir milik Perkasatfung lain → 400 rujukan_tidak_ditemukan', r.status === 400 && r.body?.error === 'rujukan_tidak_ditemukan', short(r))
  r = await simpan(op, d, [{ sumber: 'perpol', id: TIDAK_ADA }])
  check('id sumber tidak ada → 400 rujukan_tidak_ditemukan', r.status === 400 && r.body?.error === 'rujukan_tidak_ditemukan')
  r = await simpan(op, d, [{ sumber: 'perpol', id: dh2.id }])
  check('id Dokumen Hukum dikirim sebagai perpol → 400 rujukan_tidak_ditemukan', r.status === 400 && r.body?.error === 'rujukan_tidak_ditemukan')
  r = await simpan(op, d, [{ teks: 'basi' }], d.version - 1)
  check('version basi → 409 version_conflict', r.status === 409 && r.body?.error === 'version_conflict')
  check('tanpa kunci rujukan → 400', (await call(op, 'PUT', `${B}/${d.id}/rujukan`, { version: d.version })).status === 400)
  check('kunci asing → 400', (await call(op, 'PUT', `${B}/${d.id}/rujukan`, { rujukan: [], version: d.version, x: 1 })).status === 400)
  check('dokumen tidak ada → 404', (await call(op, 'PUT', `${B}/${TIDAK_ADA}/rujukan`, { rujukan: [], version: 1 })).status === 404)
  check('kabagrenmin PUT → 403', (await simpan(kabag, d, [])).status === 403)
  check('superadmin PUT → 403', (await simpan(sa, d, [])).status === 403)
  check('PATCH dengan rujukan → 400', (await call(op, 'PATCH', `${B}/${d.id}`, { rujukan: 'UU', version: d.version })).status === 400)
  check('POST dengan rujukan string → 400', (await call(op, 'POST', B, { tentang: `${PREFIX}String`, rujukan: 'UU No. 2' })).status === 400)
  check('POST dengan {butir} → 400', (await call(op, 'POST', B, { tentang: `${PREFIX}Butir`, rujukan: [{ butir: d.rujukan[0].id }] })).status === 400)
  r = await simpan(op, d, [])
  check('kosongkan daftar → 200, kolom lama null', r.status === 200 && r.body.item.rujukan.length === 0 && await kolomLama(d.id) === null)
  d = r.body.item

  log('\n10. Sah mengunci')
  const nomor = `${PREFIX}${Date.now()}`
  d = (await call(op, 'PATCH', `${B}/${d.id}`, { nomor, tahun: 2026, version: d.version })).body.item
  await call(op, 'POST', `${B}/${d.id}/tahapan`, { jenis: 'naskah', nama: 'Naskah uji', tanggal: '2026-03-01' })
  d = await detail(op, d.id)
  const sah = await call(ka, 'POST', `${B}/${d.id}/sahkan`, { version: d.version })
  check('sahkan → 200', sah.status === 200, short(sah))
  d = sah.body.item
  r = await simpan(op, d, [{ teks: 'Setelah sah' }])
  check('PUT setelah Sah → 409 perkasatfung_sah', r.status === 409 && r.body?.error === 'perkasatfung_sah')
  check('detail Sah tetap memuat rujukan (kosong)', Array.isArray(d.rujukan))

  log('\n11. Hapus Konsep yang punya butir')
  const dH = (await call(op, 'POST', B, { tentang: `${PREFIX}Akan dihapus`, rujukan: [{ teks: 'A' }, { sumber: 'perpol', id: pp.id }] })).body.item
  const del = await call(op, 'DELETE', `${B}/${dH.id}?version=${dH.version}`)
  check('hapus Konsep dengan 2 butir → 200, butir ikut terhapus', del.status === 200 && await jumlahButir(dH.id) === 0, short(del))

  log('\n12. Audit tanpa teks bebas')
  const audit = (await sql.query(
    `SELECT event_key, metadata FROM sdl_audit_events WHERE subject_type='subbagbinfung.perkasatfung'
       AND subject_id = ANY(SELECT id::text FROM sdl_binfung_perkasatfung WHERE tentang LIKE '${PREFIX}%')`)).rows
  check('event rujukan.update tercatat', audit.some((x) => x.event_key === 'subbagbinfung.perkasatfung.rujukan.update'))
  check('metadata hanya kunci daftar putih', audit.every((x) => Object.keys(x.metadata).every((k) => ['status', 'jenis', 'versi', 'version', 'jumlah', 'sumber'].includes(k))))
  check('metadata tanpa teks rujukan', !audit.some((x) => JSON.stringify(x.metadata).includes('UUD 1945') || JSON.stringify(x.metadata).includes(PREFIX)))

  await bersihkan()
  log(fail ? `\nGAGAL: ${fail} pemeriksaan.` : '\nLULUS: semua pemeriksaan R5H44.')
}

main().catch(async (e) => { console.error(e); fail++ }).finally(async () => {
  await bersihkan().catch(() => {})
  await sql.end(); await db.close?.()
  process.exit(fail ? 1 : 0)
})
