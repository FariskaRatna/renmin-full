import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { contains, equal, status, truthy } from '../assert.js'

/**
 * R5H44 — Rujukan Perkasatfung multi-entri (migrasi 087). EXPRESS SAJA: `x23_`, sesudah x22 (x21 = R5H42 UKP).
 *
 * Yang dibuktikan (rencana § 8): guard (anonim 401, Superadmin 403, grant unit lain / tanpa keanggotaan unit 403, baca saja
 * 403 di cari dan simpan) · CSRF/Origin di PUT · PEMISAHAN HAK SUMBER: pemegang `perkasatfung.manage` tanpa hak baca Perpol
 * tidak mendapat Perpol di hasil cari dan tidak bisa menyalin judulnya (400 tanpa jejak, tanpa salinan di DB), per sumber
 * · pembaca tanpa hak sumber tidak menerima id/tautan/berubah/dihapus sumber, tetapi tetap bisa menyimpan ulang daftar
 * lewat `{butir}` (R2) · sumber tidak ada / terhapus / tabel lain = satu kode · IDOR butir lintas dokumen · Sah mengunci
 * tanpa jejak · pemecahan data lama 087 (baris kosong, CRLF, CR, spasi tepi, > 30 baris) di transaksi yang di-ROLLBACK.
 * Review R5H44 (D2–D5): batas 31 butir / multi-baris / kunci asing / version basi tanpa jejak, 30 × 500 multibyte diterima
 * (> 32 KB) dengan satu baris riwayat · must_change_password di rute baru · hak Perpol hilang lewat grant terpisah
 * (kedaluwarsa, role nonaktif, unit lain) sementara hak Perkasatfung tetap · sumber terhapus bagi pemegang hak · escape
 * ILIKE · balapan simpan vs hapus sumber · hapus Konsep membawa butir, dokumen bertahapan menolak dan butir tetap.
 */
const PREFIX = 'R5H44 '
const PALSU = '00000000-0000-4000-8000-000000000000'
const B = '/api/v1/subbagbinfung/perkasatfung'
const PP = '/api/v1/subbagbinfung/perpol'
const DH = '/api/v1/subbagbinfung/dokumen-hukum'
const PS = ['subbagbinfung.perkasatfung.read', 'subbagbinfung.perkasatfung.manage']
const PPS = ['subbagbinfung.perpol.read', 'subbagbinfung.perpol.manage']
const DHS = ['subbagbinfung.dokumen_hukum.read', 'subbagbinfung.dokumen_hukum.manage']

async function hitung(env) {
  const q = async (s) => (await env.pool.query(s)).rows[0].n
  return JSON.stringify({
    butir: await q('SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung_rujukan'),
    riwayat: await q('SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung_riwayat'),
    dok: await q('SELECT coalesce(sum(version),0)::int AS n FROM sdl_binfung_perkasatfung'),
    jumlahDok: await q('SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung'),
    audit: await q("SELECT count(*)::int AS n FROM sdl_audit_events WHERE subject_type='subbagbinfung.perkasatfung'"),
  })
}

export async function verifyR5H44PerkasatfungRujukan({ env }) {
  const roles = {
    br_r5h44_kelola: PS,
    br_r5h44_kelola_pp: [...PS, PPS[0]],
    br_r5h44_baca: [PS[0]],
    br_r5h44_penuh: [...PS, 'subbagbinfung.perkasatfung.sahkan', ...PPS, ...DHS],
  }
  for (const [role, perms] of Object.entries(roles)) { await env.createRole(role, role); await env.grantPermissions(role, perms) }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  for (const [user, role] of [['kelola_r5h44', 'br_r5h44_kelola'], ['kelolapp_r5h44', 'br_r5h44_kelola_pp'], ['baca_r5h44', 'br_r5h44_baca'], ['penuh_r5h44', 'br_r5h44_penuh']]) {
    const u = await env.createUser(user)
    await env.attachUnit(u.id, 'subbagbinfung')
    await env.grant(u.id, role, 'subbagbinfung', 'unit', { reason: 'Isolated R5H44 grant only' })
  }
  const luar = await env.createUser('luar_r5h44')
  await env.attachUnit(luar.id, 'subbagsumda')
  await env.grant(luar.id, 'br_r5h44_penuh', 'subbagsumda', 'unit', { reason: 'Isolated R5H44 grant only' })
  const tanpaUnit = await env.createUser('tanpaunit_r5h44')
  await env.attachUnit(tanpaUnit.id, 'subbagsumda')
  await env.grant(tanpaUnit.id, 'br_r5h44_penuh', 'subbagbinfung', 'unit', { reason: 'Isolated R5H44 grant only' })

  const anon = await env.newBrowser()
  const [kelola, kelolaPp, baca, penuh, sLuar, sTanpaUnit] = await Promise.all(
    ['kelola_r5h44', 'kelolapp_r5h44', 'baca_r5h44', 'penuh_r5h44', 'luar_r5h44', 'tanpaunit_r5h44'].map((u) => env.newSession(u)))
  const sa = await env.loginSuperadmin()
  const json = (r) => { try { return JSON.parse(r.text) } catch { throw new Error(`bukan JSON: HTTP ${r.status} ${r.text.slice(0, 160)}`) } }
  const item = (r) => { const j = json(r); if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 200)}`); return j.item }
  const detail = async (s, id) => item(await s.call('GET', `${B}/${id}`))
  const simpan = (s, d, rujukan, extra = {}) => s.call('PUT', `${B}/${d.id}/rujukan`, { rujukan, version: d.version, ...extra }, true)
  const cari = (s, q) => s.call('GET', `${B}/rujukan/cari?q=${encodeURIComponent(q)}`)

  // Sumber nyata dulu, agar penolakan di bawah menguji id yang ADA.
  const pp = item(await penuh.call('POST', PP, { judul: `${PREFIX}Peraturan Kepolisian Nomor 3 Tahun 2024`, tentang: 'Tata Naskah Dinas' }, true))
  const dh = item(await penuh.call('POST', DH, { judul: `${PREFIX}Undang-Undang Nomor 2 Tahun 2002`, tentang: 'Kepolisian Negara' }, true))
  const dh2 = item(await penuh.call('POST', DH, { judul: `${PREFIX}Peraturan Pemerintah Nomor 2 Tahun 2003`, tentang: 'Disiplin' }, true))
  let a = item(await penuh.call('POST', B, {
    tentang: `${PREFIX}Perkasatfung A`, rujukan: [{ sumber: 'perpol', id: pp.id }, { sumber: 'dokumen_hukum', id: dh.id }, { teks: 'UUD 1945 Pasal 30' }],
  }, true))
  equal(a.rujukan.length, 3, 'Perkasatfung A dengan 3 butir')
  let b = item(await kelola.call('POST', B, { tentang: `${PREFIX}Perkasatfung B` }, true))

  // ---- 1. Guard ----
  status(await anon.call('GET', `${B}/rujukan/cari?q=uu`), 401, 'anonim cari')
  status(await anon.call('PUT', `${B}/${a.id}/rujukan`, { rujukan: [], version: a.version }, true), 401, 'anonim PUT')
  const sebelumGuard = await hitung(env)
  for (const [s, label] of [[sa, 'Superadmin'], [sLuar, 'grant unit lain'], [sTanpaUnit, 'grant tanpa keanggotaan unit'], [baca, 'baca saja']]) {
    status(await cari(s, PREFIX), 403, `${label}: cari`)
    status(await simpan(s, a, []), 403, `${label}: PUT`)
    status(await s.call('POST', B, { tentang: `${PREFIX}Menyusup`, rujukan: [{ teks: 'x' }] }, true), 403, `${label}: POST dengan rujukan`)
  }

  // ---- 2. CSRF / Origin ----
  status(await penuh.call('PUT', `${B}/${a.id}/rujukan`, { rujukan: [], version: a.version }, false), 403, 'PUT tanpa CSRF')
  status(await penuh.call('PUT', `${B}/${a.id}/rujukan`, { rujukan: [], version: a.version }, true, { origin: 'https://evil.example' }), 403, 'PUT Origin asing')
  equal(await hitung(env), sebelumGuard, 'guard dan CSRF tanpa jejak')

  // ---- 3. Pemisahan hak sumber: cari ----
  const asal = (r) => json(r).items.map((x) => x.sumber).sort()
  equal(asal(await cari(penuh, PREFIX)).join(), 'dokumen_hukum,dokumen_hukum,perpol', 'hak penuh: hasil dari dua sumber')
  equal(asal(await cari(kelola, PREFIX)).join(), '', 'tanpa hak sumber: hasil cari kosong')
  equal(asal(await cari(kelolaPp, PREFIX)).join(), 'perpol', 'hak Perpol saja: hanya Perpol')

  // ---- 4. Pemisahan hak sumber: penyalinan judul ----
  const sebelumSalin = await hitung(env)
  for (const [s, label, sumber, id] of [
    [kelola, 'tanpa hak sumber → Perpol', 'perpol', pp.id], [kelola, 'tanpa hak sumber → Dokumen Hukum', 'dokumen_hukum', dh.id],
    [kelolaPp, 'hak Perpol saja → Dokumen Hukum', 'dokumen_hukum', dh.id],
  ]) {
    const r = await simpan(s, b, [{ sumber, id }])
    status(r, 400, `PUT ${label}`); contains(r, 'rujukan_tidak_ditemukan', `PUT ${label} kode`)
    const p = await s.call('POST', B, { tentang: `${PREFIX}Salin ${label}`, rujukan: [{ sumber, id }] }, true)
    status(p, 400, `POST ${label}`); contains(p, 'rujukan_tidak_ditemukan', `POST ${label} kode`)
  }
  equal(await hitung(env), sebelumSalin, 'penyalinan tanpa hak tanpa jejak (tanpa dokumen, butir, riwayat, audit)')
  equal((await env.pool.query('SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung_rujukan WHERE perkasatfung_id=$1', [b.id])).rows[0].n, 0,
    'tidak ada salinan judul di dokumen B')
  const okPp = await simpan(kelolaPp, b, [{ sumber: 'perpol', id: pp.id }])
  status(okPp, 200, 'hak Perpol: menyalin Perpol boleh')
  b = item(okPp)

  // ---- 5. Pembaca tanpa hak sumber: tanpa id/tautan, tetapi tetap bisa menyimpan ulang ----
  const idSumber = [pp.id, dh.id]
  for (const [s, label] of [[baca, 'baca saja'], [kelola, 'kelola tanpa hak sumber']]) {
    const r = await s.call('GET', `${B}/${a.id}`)
    status(r, 200, `${label}: detail`)
    const butir = json(r).item.rujukan.filter((x) => x.sumber !== 'teks')
    equal(butir.length, 2, `${label}: butir arsip tetap tampil (salinan judul, J6)`)
    truthy(butir.every((x) => !('tautan' in x) && !('berubah' in x) && !('sumberDihapus' in x)), `${label}: tanpa tautan/berubah/sumberDihapus`)
    truthy(idSumber.every((id) => !r.text.includes(id)), `${label}: id sumber tidak ada di respons`)
  }
  const rKp = await kelolaPp.call('GET', `${B}/${a.id}`)
  const kp = json(rKp).item.rujukan
  truthy(kp.find((x) => x.sumber === 'perpol').tautan?.id === pp.id && !('tautan' in kp.find((x) => x.sumber === 'dokumen_hukum')),
    'hak Perpol saja: tautan Perpol ada, tautan Dokumen Hukum tidak')
  truthy(!rKp.text.includes(dh.id), 'hak Perpol saja: id Dokumen Hukum tidak ada di respons')
  truthy(json(await penuh.call('GET', `${B}/${a.id}`)).item.rujukan.filter((x) => x.tautan).length === 2, 'hak penuh: dua tautan')
  a = await detail(kelola, a.id)
  const ulang = await simpan(kelola, a, [...a.rujukan.map((x) => ({ butir: x.id })), { teks: 'Catatan baru' }])
  status(ulang, 200, 'tanpa hak sumber: simpan ulang lewat {butir} (R2)')
  truthy(idSumber.every((id) => !ulang.text.includes(id)), 'respons simpan ulang tanpa id sumber')
  a = item(ulang)
  equal(a.rujukan.filter((x) => x.sumber !== 'teks').map((x) => x.judul).join('|'), `${pp.judul}|${dh.judul}`, 'salinan butir arsip dipertahankan')

  // ---- 6. Sumber tidak ada / terhapus / tabel lain: satu kode ----
  status(await penuh.call('POST', `${DH}/${dh2.id}/hapus`, { alasan: 'uji', version: dh2.version }, true), 200, 'hapus Dokumen Hukum kedua')
  const sebelumSumber = await hitung(env)
  for (const [label, sumber, id] of [['tidak ada', 'perpol', PALSU], ['terhapus', 'dokumen_hukum', dh2.id], ['id Perpol sebagai Dokumen Hukum', 'dokumen_hukum', pp.id],
    ['id Dokumen Hukum sebagai Perpol', 'perpol', dh.id]]) {
    const r = await simpan(penuh, b, [{ sumber, id }])
    status(r, 400, `sumber ${label}`); contains(r, 'rujukan_tidak_ditemukan', `sumber ${label} kode`)
  }
  truthy(!json(await cari(penuh, PREFIX)).items.some((x) => x.id === dh2.id), 'cari tanpa dokumen terhapus')

  // ---- 7. IDOR butir lintas dokumen ----
  const idor = await simpan(penuh, b, [{ butir: a.rujukan[0].id }])
  status(idor, 400, 'butir milik dokumen lain'); contains(idor, 'rujukan_tidak_ditemukan', 'butir milik dokumen lain kode')
  status(await simpan(penuh, b, [{ butir: PALSU }]), 400, 'butir tidak ada')
  const ganda = await simpan(penuh, b, [{ butir: b.rujukan[0].id }, { sumber: 'perpol', id: pp.id }])
  status(ganda, 400, 'butir + pilih ulang sumber yang sama'); contains(ganda, 'rujukan_ganda', 'ganda kode')
  equal(await hitung(env), sebelumSumber, 'penolakan sumber/IDOR/ganda tanpa jejak')

  // ---- 8. Sah mengunci tanpa jejak ----
  a = item(await penuh.call('PATCH', `${B}/${a.id}`, { nomor: 'R5H44/01', tahun: 2026, version: a.version }, true))
  status(await penuh.call('POST', `${B}/${a.id}/tahapan`, { jenis: 'naskah', nama: 'Naskah uji', tanggal: '2026-03-01' }, true), 201, 'tahapan')
  a = await detail(penuh, a.id)
  a = item(await penuh.call('POST', `${B}/${a.id}/sahkan`, { version: a.version }, true))
  const sebelumSah = await hitung(env)
  const sah = await simpan(penuh, a, [{ teks: 'Setelah sah' }])
  status(sah, 409, 'PUT setelah Sah'); contains(sah, 'perkasatfung_sah', 'PUT setelah Sah kode')
  equal(await hitung(env), sebelumSah, 'PUT setelah Sah tanpa jejak')

  // ---- 9. Pemecahan data lama 087 (R5, R17), di transaksi yang di-ROLLBACK ----
  const berkas = await readFile(join(process.env.SDL_MIGRATIONS_DIR ?? '/migrations', '087_binfung_perkasatfung_rujukan.sql'), 'utf8')
  const tanpaKomentar = berkas.split('\n').map((l) => (l.includes('--') ? l.slice(0, l.indexOf('--')) : l)).join('\n')
  const pindah = tanpaKomentar.split(';').map((s) => s.trim()).find((s) => s.startsWith('INSERT INTO sdl_binfung_perkasatfung_rujukan'))
  truthy(pindah, 'pernyataan pemindahan data 087 ditemukan')
  const baris = ['  UU No. 2 Tahun 2002\t', '', 'Perpol 7/2023', '   ', ...Array.from({ length: 33 }, (_, i) => `Rujukan ${i + 3}`)]
  const teksLama = `${baris[0]}\r\n${baris[1]}\r${baris[2]}\n${baris[3]}\n${baris.slice(4).join('\n')}\n`
  const c = await env.pool.connect()
  try {
    await c.query('BEGIN')
    await c.query('DELETE FROM sdl_binfung_perkasatfung_rujukan')
    const oleh = (await c.query("SELECT id FROM sdl_users WHERE username='penuh_r5h44'")).rows[0].id
    const idLama = (await c.query(
      'INSERT INTO sdl_binfung_perkasatfung(tentang,rujukan,created_by,updated_by) VALUES($1,$2,$3,$3) RETURNING id::text',
      [`${PREFIX}Data lama`, teksLama, oleh])).rows[0].id
    await c.query(pindah)
    const hasil = (await c.query('SELECT urutan,teks FROM sdl_binfung_perkasatfung_rujukan WHERE perkasatfung_id=$1 ORDER BY urutan', [idLama])).rows
    equal(hasil.length, 30, '087: 35 baris berisi → 30 butir')
    equal(hasil[0].teks, 'UU No. 2 Tahun 2002', '087: spasi/tab tepi dirapikan, CRLF dipecah')
    equal(hasil[1].teks, 'Perpol 7/2023', '087: baris kosong dan CR tunggal')
    equal(hasil.map((x) => x.urutan).join(), Array.from({ length: 30 }, (_, i) => i + 1).join(), '087: urutan 1–30 tanpa celah')
    equal(hasil[29].teks, Array.from({ length: 6 }, (_, i) => `Rujukan ${i + 30}`).join('\n'), '087: baris ke-30 dst digabung ke butir 30')
    truthy(hasil.every((x) => x.teks.trim() !== ''), '087: tanpa butir kosong')
    // Dokumen A/B (dibuat lewat API) juga dipecah dari kolom teks J12 tanpa galat.
    truthy((await c.query('SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung_rujukan WHERE perkasatfung_id=$1', [b.id])).rows[0].n === 1,
      '087: kolom teks J12 dokumen baru terpecah')
  } finally {
    await c.query('ROLLBACK')
    c.release()
  }
  equal(await hitung(env), sebelumSah, '087: uji pemecahan tidak meninggalkan jejak')

  // ---- 10. Batas dan bentuk (review R5H44 D5), tanpa jejak; lalu batas body > 32 KB terbukti diterima ----
  b = await detail(penuh, b.id)
  const sebelumBatas = await hitung(env)
  for (const [label, rujukan, extra, kode] of [
    ['31 butir', Array.from({ length: 31 }, (_, i) => ({ teks: `Butir ${i + 1}` })), {}, 'invalid_input'],
    ['teks multi-baris', [{ teks: 'Baris satu\nBaris dua' }], {}, 'invalid_input'],
    ['kunci asing di butir', [{ teks: 'x', x: 1 }], {}, 'invalid_input'],
    ['version basi', [{ teks: 'Basi' }], { version: b.version + 5 }, 'version_conflict'],
  ]) {
    const r = await simpan(penuh, b, rujukan, extra)
    status(r, kode === 'version_conflict' ? 409 : 400, `PUT ${label}`); contains(r, kode, `PUT ${label} kode`)
  }
  const postButir = await penuh.call('POST', B, { tentang: `${PREFIX}Butir di POST`, rujukan: [{ butir: b.rujukan[0].id }] }, true)
  status(postButir, 400, '{butir} di POST ditolak')
  equal(await hitung(env), sebelumBatas, 'batas/bentuk/version basi tanpa jejak')
  const riwayatB = async () => (await env.pool.query('SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung_riwayat WHERE perkasatfung_id=$1', [b.id])).rows[0].n
  const rwSebelum = await riwayatB()
  const penuh30 = await simpan(penuh, b, Array.from({ length: 30 }, (_, i) => ({ teks: `${i}`.padEnd(500, '中') })))
  status(penuh30, 200, '30 butir × 500 karakter multibyte (~45 KB > 32 KB) diterima')
  equal(await riwayatB(), rwSebelum + 1, 'satu simpan = satu baris riwayat (review D4)')
  b = item(penuh30)

  // ---- 11. must_change_password pada rute baru ----
  const idPenuh = (await env.pool.query("SELECT id FROM sdl_users WHERE username='penuh_r5h44'")).rows[0].id
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [idPenuh])
  try {
    status(await cari(penuh, PREFIX), 403, 'must_change_password: cari')
    status(await simpan(penuh, b, [{ teks: 'Tidak boleh' }]), 403, 'must_change_password: PUT')
  } finally { await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [idPenuh]) }

  // ---- 12. Hak sumber hilang, hak Perkasatfung tetap (grant terpisah) ----
  await env.createRole('br_r5h44_pp', 'br_r5h44_pp'); await env.grantPermissions('br_r5h44_pp', [PPS[0]])
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const pisahU = await env.createUser('pisah_r5h44')
  await env.attachUnit(pisahU.id, 'subbagbinfung')
  await env.grant(pisahU.id, 'br_r5h44_kelola', 'subbagbinfung', 'unit', { reason: 'Isolated R5H44 grant only' })
  await env.grant(pisahU.id, 'br_r5h44_pp', 'subbagbinfung', 'unit', { reason: 'Isolated R5H44 grant only' })
  const pisah = await env.newSession('pisah_r5h44')
  b = item(await simpan(penuh, b, [{ sumber: 'perpol', id: pp.id }, { teks: 'Butir teks' }]))
  equal(asal(await cari(pisah, PREFIX)).join(), 'perpol', 'grant Perpol terpisah aktif: cari Perpol')
  truthy(json(await pisah.call('GET', `${B}/${b.id}`)).item.rujukan[0].tautan?.id === pp.id, 'grant Perpol terpisah aktif: tautan ada')
  const Q = 'WHERE user_id=$1 AND role_key=$2'
  for (const [label, cabut, pulih] of [
    ['grant kedaluwarsa', `UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' ${Q}`, `UPDATE sdl_access_grants SET expires_at=NULL ${Q}`],
    ['role nonaktif', "UPDATE sdl_roles SET is_active=FALSE WHERE role_key=$2 AND $1::uuid IS NOT NULL", "UPDATE sdl_roles SET is_active=TRUE WHERE role_key=$2 AND $1::uuid IS NOT NULL"],
    ['grant di unit lain', `UPDATE sdl_access_grants SET unit_key='subbagsumda' ${Q}`, `UPDATE sdl_access_grants SET unit_key='subbagbinfung' ${Q}`],
  ]) {
    await env.pool.query(cabut, [pisahU.id, 'br_r5h44_pp'])
    try {
      const sebelum = await hitung(env)
      equal(asal(await cari(pisah, PREFIX)).join(), '', `${label}: cari tanpa Perpol`)
      const r = await simpan(pisah, b, [{ sumber: 'perpol', id: pp.id }])
      status(r, 400, `${label}: pilih Perpol`); contains(r, 'rujukan_tidak_ditemukan', `${label}: pilih Perpol kode`)
      const d = await pisah.call('GET', `${B}/${b.id}`)
      status(d, 200, `${label}: detail Perkasatfung tetap terbaca`)
      truthy(!('tautan' in json(d).item.rujukan[0]) && !d.text.includes(pp.id), `${label}: tanpa tautan dan id Perpol`)
      equal(await hitung(env), sebelum, `${label}: tanpa jejak`)
    } finally { await env.pool.query(pulih, [pisahU.id, 'br_r5h44_pp']) }
  }

  // ---- 13. Sumber di-soft-delete: pemegang hak melihat sumberDihapus, tanpa tautan/id ----
  const dh3 = item(await penuh.call('POST', DH, { judul: `${PREFIX}Peraturan Uji Dihapus`, tentang: 'Uji' }, true))
  const c3 = item(await penuh.call('POST', B, { tentang: `${PREFIX}Perkasatfung C`, rujukan: [{ sumber: 'dokumen_hukum', id: dh3.id }] }, true))
  status(await penuh.call('POST', `${DH}/${dh3.id}/hapus`, { alasan: 'uji', version: dh3.version }, true), 200, 'hapus sumber yang dirujuk')
  const rC3 = await penuh.call('GET', `${B}/${c3.id}`)
  const bC3 = json(rC3).item.rujukan[0]
  truthy(bC3.sumberDihapus === true && !('tautan' in bC3) && bC3.judul === dh3.judul, 'sumber terhapus: sumberDihapus, salinan judul, tanpa tautan')
  truthy(!rC3.text.includes(dh3.id), 'sumber terhapus: id tidak ada di respons')

  // ---- 14. Escape ILIKE (review D3): tanpa escape, "50%_\" juga mencocokkan "50xyz" ----
  const e1 = item(await penuh.call('POST', DH, { judul: `${PREFIX}Pasal 50%_\\ uji`, tentang: 'Escape' }, true))
  item(await penuh.call('POST', DH, { judul: `${PREFIX}Pasal 50xyz uji`, tentang: 'Escape' }, true))
  const esc = json(await cari(penuh, `${PREFIX}50%_\\`)).items
  equal(esc.map((x) => x.id).join(), e1.id, 'karakter LIKE di-escape: tepat satu hasil')

  // ---- 15. Balapan simpan rujukan vs hapus sumber: tanpa 500/deadlock ----
  const dh4 = item(await penuh.call('POST', DH, { judul: `${PREFIX}Peraturan Balapan`, tentang: 'Uji' }, true))
  const e = item(await penuh.call('POST', B, { tentang: `${PREFIX}Perkasatfung E` }, true))
  const [rPut, rHapus] = await Promise.all([
    simpan(penuh, e, [{ sumber: 'dokumen_hukum', id: dh4.id }]),
    penuh.call('POST', `${DH}/${dh4.id}/hapus`, { alasan: 'uji balapan', version: dh4.version }, true),
  ])
  status(rHapus, 200, 'balapan: hapus sumber 200')
  truthy(rPut.status === 200 || (rPut.status === 400 && rPut.text.includes('rujukan_tidak_ditemukan')), `balapan: PUT 200 atau 400 rujukan_tidak_ditemukan (HTTP ${rPut.status})`)

  // ---- 16. Hapus Konsep membawa butirnya; dokumen bertahapan menolak dan butir tetap ----
  const nButir = async (id) => (await env.pool.query('SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung_rujukan WHERE perkasatfung_id=$1', [id])).rows[0].n
  const f = item(await penuh.call('POST', B, { tentang: `${PREFIX}Konsep dihapus`, rujukan: [{ teks: 'Hapus saya' }] }, true))
  status(await penuh.call('DELETE', `${B}/${f.id}?version=${f.version}`, null, true), 200, 'hapus Konsep berujukan')
  equal(await nButir(f.id), 0, 'butir Konsep ikut terhapus')
  let g = item(await penuh.call('POST', B, { tentang: `${PREFIX}Dalam proses`, rujukan: [{ teks: 'Tetap ada' }] }, true))
  status(await penuh.call('POST', `${B}/${g.id}/tahapan`, { jenis: 'naskah', nama: 'Naskah', tanggal: '2026-03-01' }, true), 201, 'tahapan G')
  g = await detail(penuh, g.id)
  const hG = await penuh.call('DELETE', `${B}/${g.id}?version=${g.version}`, null, true)
  status(hG, 409, 'hapus dokumen bertahapan ditolak')
  equal(await nButir(g.id), 1, 'butir dokumen yang ditolak dihapus tetap ada')
}
