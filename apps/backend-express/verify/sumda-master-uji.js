import { kodeOpsi } from '../src/modules/subbagsumda/personel-opsi.js'
import { OPSI_DROPDOWN, opsiDropdownInUse } from '../src/modules/unitwork/opsi-dropdown.js'

/**
 * R5H33 K28: jabatan/bagian personel dan usulan karier wajib nama dari master (`sumda-jabatan`/`sumda-bagian`).
 * Verify Sumda menyiapkan pilihan uji lewat SQL dan menghapusnya lagi — hanya kode yang benar-benar ditambahkan
 * oleh verify ini, dan hanya bila tidak dipakai personel belum terarsip (data pengembangan lain tidak disentuh).
 */
export async function siapkanMaster(sql, { jabatan = [], bagian = [] }) {
  const kode = []
  for (const [set, prefix, names] of [['sumda-jabatan', 'JB', jabatan], ['sumda-bagian', 'BG', bagian]]) {
    for (const name of names) {
      const r = await sql.query('INSERT INTO sdl_opsi_dropdown(set_key,code,name) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING code',
        [set, kodeOpsi(prefix, name), name])
      if (r.rowCount) kode.push([set, r.rows[0].code])
    }
  }
  return kode
}

/** R5H56: set Master Personel (kolom personel) dari OPSI_DROPDOWN — jabatan, bagian, dan lima daftar Superadmin. */
const SET_PERSONEL = new Map(OPSI_DROPDOWN.filter((o) => o.kolom).map((o) => [o.set, o]))

/** Hapus kode uji (set mana pun di SET_PERSONEL) hanya bila tidak dipakai personel belum terarsip. */
export async function hapusMaster(sql, kode) {
  for (const [set, code] of kode) {
    const o = SET_PERSONEL.get(set)
    if (!o) throw new Error(`set bukan Master Personel: ${set}`)
    const dipakai = (await sql.query({ text: opsiDropdownInUse(o), values: [code], rowMode: 'array' })).rows[0][0]
    if (!dipakai) await sql.query('DELETE FROM sdl_opsi_dropdown WHERE set_key=$1 AND code=$2', [set, code])
  }
}

/**
 * R5H56: impor menambah Dik* otomatis (K4). Verify memotret isi daftar sebelum uji, lalu `hapusTambahan` menghapus
 * HANYA baris yang muncul sesudahnya dan tidak dipakai personel — data pengembangan lain tidak disentuh.
 */
export async function potretDaftar(sql) {
  const r = await sql.query('SELECT set_key, code FROM sdl_opsi_dropdown WHERE set_key = ANY($1)', [[...SET_PERSONEL.keys()]])
  return new Set(r.rows.map((x) => `${x.set_key}\t${x.code}`))
}
export async function hapusTambahan(sql, potret, sets = ['sumda-dikpol', 'sumda-dikbang', 'sumda-dikum']) {
  const r = await sql.query('SELECT set_key, code FROM sdl_opsi_dropdown WHERE set_key = ANY($1)', [sets])
  await hapusMaster(sql, r.rows.filter((x) => !potret.has(`${x.set_key}\t${x.code}`)).map((x) => [x.set_key, x.code]))
}

/**
 * R5H57: set ber-`pakai` (daftar Sumda tahap 2: diklat, kompetensi, aset, pengadaan, kendaraan). Verify memotret kode set
 * sebelum uji, menyiapkan nama yang dibutuhkan lewat SQL, lalu `hapusPilihanBaru` menghapus HANYA kode yang muncul sesudahnya
 * dan tidak dipakai baris hidup (predikat `opsiDropdownInUse`, K11) — data pengembangan lain tidak disentuh.
 */
const SET_PAKAI = new Map(OPSI_DROPDOWN.filter((o) => o.pakai).map((o) => [o.set, o]))
export async function potretSet(sql, set) {
  if (!SET_PAKAI.has(set)) throw new Error(`set bukan daftar ber-pakai: ${set}`)
  return new Set((await sql.query('SELECT code FROM sdl_opsi_dropdown WHERE set_key=$1', [set])).rows.map((r) => r.code))
}
export async function siapkanPilihan(sql, set, prefix, names) {
  for (const name of names) {
    await sql.query(`INSERT INTO sdl_opsi_dropdown(set_key,code,name) SELECT $1::text,$2::text,$3::text
      WHERE NOT EXISTS(SELECT 1 FROM sdl_opsi_dropdown WHERE set_key=$1::text AND lower(name)=lower($3::text)) ON CONFLICT DO NOTHING`, [set, kodeOpsi(prefix, name), name])
  }
}
export async function hapusPilihanBaru(sql, set, potret) {
  const o = SET_PAKAI.get(set)
  for (const { code } of (await sql.query('SELECT code FROM sdl_opsi_dropdown WHERE set_key=$1', [set])).rows) {
    if (potret.has(code)) continue
    const dipakai = (await sql.query({ text: opsiDropdownInUse(o), values: [code], rowMode: 'array' })).rows[0][0]
    if (!dipakai) await sql.query('DELETE FROM sdl_opsi_dropdown WHERE set_key=$1 AND code=$2', [set, code])
  }
}
