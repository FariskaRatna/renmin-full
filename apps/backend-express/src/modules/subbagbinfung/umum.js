import { HttpError } from '../subbagsumda/umum.js'

/**
 * Helper bersama modul Subbagbinfung (R5H38 Perkasatfung).
 *
 * Validasi dan pembungkus galat DIEKSPOR ULANG dari Subbagsumda, bukan disalin: `makeHandle()` memakai
 * `instanceof HttpError`, dan helper lampiran Sumda (lampiran.js) melempar HttpError milik Sumda. Kelas
 * HttpError kedua akan membuat semua galat lampiran jatuh ke 503 (rencana R5H38 T2).
 *
 * OTORISASI: bukan Engine A dan bukan Engine B. Pola Subbagsumda (subbagsumda/umum.js PERMIT_SQL), dengan unit
 * 'subbagbinfung': keanggotaan unit + grant unit aktif + role aktif non-superadmin + permission role, diputus
 * seluruhnya di SQL. Scope dan classification_limit sengaja TIDAK dipakai (satu unit pemilik). Bila kelak ada
 * visibilitas per baris, predikatnya WAJIB masuk WHERE di SQL, tidak pernah disaring di JS setelah SELECT.
 */
export { HttpError, body, idParam, makeHandle, pilihan, tanggal, teks } from '../subbagsumda/umum.js'

export const UNIT = 'subbagbinfung'

// Salinan PERMIT_SQL Subbagsumda (tidak diekspor di sana, unit ditulis langsung); dijaga skenario keamanan x17.
const PERMIT_SQL = `SELECT EXISTS(
  SELECT 1 FROM sdl_users u
    JOIN sdl_user_units uu ON uu.user_id=u.id AND uu.unit_key='${UNIT}'
    JOIN sdl_access_grants g ON g.user_id=u.id AND g.unit_key='${UNIT}'
         AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>now())
    JOIN sdl_roles r ON r.role_key=g.role_key AND r.is_active AND r.role_key<>'superadmin'
    JOIN sdl_role_permissions rp ON rp.role_key=g.role_key AND rp.permission_key=$2
   WHERE u.id::text=$1 AND u.is_active AND NOT u.must_change_password
     AND NOT EXISTS(SELECT 1 FROM sdl_user_roles sr WHERE sr.user_id=u.id AND sr.role_key='superadmin')
) AS ok`

/** Predikat yang sama sebagai potongan SQL, untuk diulang di WHERE (pertahanan berlapis). Parameter = nomor $. */
export const permitPredikat = (actorParam, permissionParam) => `EXISTS(
  SELECT 1 FROM sdl_users u
    JOIN sdl_user_units uu ON uu.user_id=u.id AND uu.unit_key='${UNIT}'
    JOIN sdl_access_grants g ON g.user_id=u.id AND g.unit_key='${UNIT}'
         AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>now())
    JOIN sdl_roles r ON r.role_key=g.role_key AND r.is_active AND r.role_key<>'superadmin'
    JOIN sdl_role_permissions rp ON rp.role_key=g.role_key AND rp.permission_key=${permissionParam}
   WHERE u.id::text=${actorParam}::text AND u.is_active AND NOT u.must_change_password
     AND NOT EXISTS(SELECT 1 FROM sdl_user_roles sr WHERE sr.user_id=u.id AND sr.role_key='superadmin'))`

export function permit(pool) {
  const can = async (actor, permission) => (await pool.query(PERMIT_SQL, [actor, permission])).rows[0].ok === true
  const need = async (req, permission) => {
    if (!(await can(req.actor, permission))) throw new HttpError(403, 'access_denied')
  }
  return { can, need }
}
