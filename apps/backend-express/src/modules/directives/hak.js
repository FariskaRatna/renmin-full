import { SECTIONS } from './sections.js'
import { isKabag } from './shared.js'

/**
 * R5H58: hak BACA arahan di satu tempat (docs/R5H58-PEMANTAUAN-DISPOSISI-KABAG.md).
 *
 * Semua fragmen memakai alias tetap: `d` = sdl_leadership_directives,
 * `i` = sdl_urmin_incoming (LEFT JOIN lewat d.incoming_id), `r` = penerima.
 * CTE `pimpinan(unit_key)` harus ada di query yang memakai fragmen unit/lembar.
 * Hak tulis TIDAK diatur di sini: tetap khusus penerima di rutenya masing-masing.
 */

/** Pasangan role pimpinan dan unitnya; role yang sama di unit lain tidak berlaku. */
export const PIMPINAN = Object.freeze([
  ['br_kasubbagren', 'subbagren'],
  ['br_kasubbagsumda', 'subbagsumda'],
  ['br_kasubbagbinfung', 'subbagbinfung'],
  ['br_ka_urmin', 'urmin'],
])

/** Unit yang dipimpin pemanggil. `aktor` = placeholder, mis. '$1'. */
export function pimpinanSql(aktor) {
  return `SELECT DISTINCT g.unit_key FROM sdl_users u
    JOIN sdl_access_grants g ON g.user_id=u.id AND g.scope='unit'
      AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>now())
    JOIN (VALUES ${PIMPINAN.map(([role, unit]) => `('${role}','${unit}')`).join(',')}) AS p(role_key,unit_key)
      ON p.role_key=g.role_key AND p.unit_key=g.unit_key
    JOIN sdl_roles ro ON ro.role_key=g.role_key AND ro.is_active
    JOIN sdl_user_units uu ON uu.user_id=u.id AND uu.unit_key=g.unit_key
    JOIN sdl_org_units ou ON ou.unit_key=g.unit_key AND ou.is_active
   WHERE u.id=${aktor}::uuid AND u.is_active AND NOT u.must_change_password
     AND NOT EXISTS(SELECT 1 FROM sdl_user_roles sa WHERE sa.user_id=u.id AND sa.role_key='superadmin')`
}

/** Unit penerima: unit tujuan saat dikirim; tanpa tujuan, unit utama orangnya. */
export const UNIT_PENERIMA_SQL = `(CASE r.section_key ${SECTIONS.map((s) => `WHEN '${s.key}' THEN '${s.unit}'`).join(' ')}
  ELSE COALESCE((SELECT uu.unit_key FROM sdl_user_units uu WHERE uu.user_id=r.recipient_id
                  ORDER BY uu.is_primary DESC,uu.unit_key LIMIT 1),'') END)`

/** K9: Rahasia menurut lembar ATAU suratnya. */
export const RAHASIA_SQL = `(COALESCE(d.sheet->>'classification','')='penting' OR COALESCE(i.classification,'')='penting')`

/**
 * Padanan Engine A (access/policy.js + access/database.js) untuk `urmin.surat_masuk.read` atas surat tertaut.
 * Lebih ketat di dua hal: lembar Rahasia ikut menuntut batas 'penting', dan delegasi tidak dihitung.
 * Kesetaraannya diuji di verify/r5h58-pemantauan-disposisi.js.
 */
export function bacaRegisterSql(aktor) {
  return `EXISTS(SELECT 1 FROM sdl_access_grants g
    JOIN sdl_roles ro ON ro.role_key=g.role_key AND ro.is_active
    JOIN sdl_role_permissions rp ON rp.role_key=g.role_key AND rp.permission_key='urmin.surat_masuk.read'
    JOIN sdl_org_units ou ON ou.unit_key=g.unit_key AND ou.is_active
    JOIN sdl_user_units uu ON uu.user_id=g.user_id AND uu.unit_key=g.unit_key
   WHERE g.user_id=${aktor}::uuid AND g.unit_key='urmin' AND g.revoked_at IS NULL
     AND (g.expires_at IS NULL OR g.expires_at>now())
     AND (g.scope='unit' OR (g.scope='own' AND i.created_by=${aktor}::uuid))
     AND (g.classification_limit='penting' OR NOT ${RAHASIA_SQL}))`
}

/** K10: Kaurmin melihat lembar dan status disposisi surat semua unit, sepanjang suratnya boleh ia baca. */
export function lembarSql(aktor) {
  return `(i.id IS NOT NULL AND 'urmin' IN (SELECT unit_key FROM pimpinan) AND ${bacaRegisterSql(aktor)})`
}

/** K3/K4: penerima `r` berada di unit yang dipimpin, arahannya bukan Rahasia; surat di Urmin juga menuntut hak lembar. */
export function unitTerbukaSql(aktor) {
  return `(NOT ${RAHASIA_SQL} AND ${UNIT_PENERIMA_SQL} IN (SELECT unit_key FROM pimpinan)
    AND (${UNIT_PENERIMA_SQL}<>'urmin' OR d.incoming_id IS NULL OR ${lembarSql(aktor)}))`
}

const AKSES_SQL = `WITH pimpinan AS (${pimpinanSql('$2')})
 SELECT d.issuer_id=$2::uuid AS penerbit,
  EXISTS(SELECT 1 FROM sdl_leadership_directive_recipients x WHERE x.directive_id=d.id AND x.recipient_id=$2::uuid) AS penerima,
  EXISTS(SELECT 1 FROM sdl_leadership_directive_recipients x WHERE x.directive_id=d.id AND x.recipient_id=$2::uuid
          AND x.acknowledged_at IS NOT NULL) AS diterima,
  ${lembarSql('$2')} AS lembar,
  ARRAY(SELECT DISTINCT ${UNIT_PENERIMA_SQL} FROM sdl_leadership_directive_recipients r
         WHERE r.directive_id=d.id AND ${unitTerbukaSql('$2')}) AS units
 FROM sdl_leadership_directives d LEFT JOIN sdl_urmin_incoming i ON i.id=d.incoming_id
 WHERE d.id=$1::uuid`

/**
 * Hak baca pemanggil atas satu arahan, atau undefined (= 404).
 * `semua` = seluruh penerima dan laporannya (penerbit yang masih Kabagrenmin, atau penerima; aturan R5H23).
 */
export async function aksesArahan(runner, aktor, id) {
  const { rows } = await runner.query(AKSES_SQL, [id, aktor])
  if (rows.length === 0) return undefined
  const x = rows[0]
  const penerima = x.penerima === true
  const penerbit = !penerima && x.penerbit === true && (await isKabag(runner, aktor))
  const semua = penerima || penerbit
  const lembar = !semua && x.lembar === true
  const units = semua ? [] : x.units
  if (!semua && !lembar && units.length === 0) return undefined
  return { semua, penerima, diterima: penerima && x.diterima === true, lembar, units }
}

/** Unit yang dipimpin pemanggil, untuk gerbang rute daftar. */
export async function unitPimpinan(runner, aktor) {
  const { rows } = await runner.query(pimpinanSql('$1'), [aktor])
  return rows.map((row) => row.unit_key)
}
