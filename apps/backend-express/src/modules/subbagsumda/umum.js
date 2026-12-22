import { parsePayload } from '../../http/payload.js'
import { fail, respond } from '../subbagren/shared.js'

export const UNIT = 'subbagsumda'

export const HARI_INI = "(now() AT TIME ZONE 'Asia/Jakarta')::date"

/** Ekspresi tanggal WIB dari parameter timestamptz — dipakai verify untuk uji batas zona. */
export const hariDari = (param) => `((${param})::timestamptz AT TIME ZONE 'Asia/Jakarta')::date`
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// eslint-disable-next-line no-control-regex
const KENDALI = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/
// eslint-disable-next-line no-control-regex
const KENDALI_SEBARIS = /[\u0000-\u001F\u007F]/
const FORMAT_TAK_TERLIHAT = /\p{Cf}/u

export const GOLONGAN_PNS = Object.freeze(
  ['I', 'II', 'III', 'IV'].flatMap((g) =>
    (g === 'IV' ? ['a', 'b', 'c', 'd', 'e'] : ['a', 'b', 'c', 'd']).map((r) => `${g}/${r}`),
  ),
)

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

const EXTRA_GALAT = ['id', 'sheets', 'kurang'] // R5H33: sheet_tidak_ditemukan membawa daftar sheet; R5H51: butir Persiapan yang kurang

export const pernahMengubahSql = (
  type,
  subject,
  actor,
  { tambahan = [], sejak = null } = {},
) => `EXISTS(SELECT 1 FROM sdl_audit_events a
  WHERE a.actor_id=${actor}::uuid AND a.subject_type='${type}' AND lower(a.subject_id)=${subject}::text
    AND a.event_key IN ('${type}.update','${type}.lampiran.add','${type}.lampiran.delete'${tambahan.map((t) => `,'${type}.${t}'`).join('')})${
      sejak
        ? `
    AND a.created_at >= ${sejak}::timestamptz`
        : ''
    })`

export class HttpError extends Error {
  /** `extra` (R5H30 K35) ikut ke badan galat di samping `error`, mis. `{id}` pada 409 pengajuan_ganda. */
  constructor(status, code, extra = null) {
    super(code)
    this.status = status
    this.code = code
    this.extra = extra
  }
}

export function makeHandle(unik = {}) {
  return function handle(fn) {
    return async (req, res) => {
      try {
        await fn(req, res)
      } catch (error) {
        if (error instanceof HttpError) {
          // Review R5H30 C7: hanya kunci daftar putih yang boleh ikut ke badan galat.
          const extra = error.extra
            ? Object.fromEntries(Object.entries(error.extra).filter(([k]) => EXTRA_GALAT.includes(k)))
            : null
          if (extra && Object.keys(extra).length) respond(res, error.status, { ...extra, error: error.code })
          else fail(res, error.status, error.code)
          return
        }
        if (error?.code === '23505') {
          fail(res, 409, unik[error.constraint] ?? 'duplicate')
          return
        }
        if (error?.code === '23514' || error?.code === '23503') {
          fail(res, 400, 'invalid_input')
          return
        }
        fail(res, 503, 'database_unavailable')
      }
    }
  }
}

export function permit(pool) {
  const can = async (actor, permission) => (await pool.query(PERMIT_SQL, [actor, permission])).rows[0].ok === true
  const need = async (req, permission) => {
    if (!(await can(req.actor, permission))) throw new HttpError(403, 'access_denied')
  }
  return { can, need }
}

export function body(req, keys) {
  const p = parsePayload(req, keys)
  if (!p.ok) throw new HttpError(400, 'invalid_body')
  return p.value
}

/** Teks: null/undefined = ''. Bukan string, karakter kendali, surrogate tunggal, atau di luar panjang -> 400. */
export function teks(v, min, max, { multiline = false } = {}) {
  if (v === undefined || v === null) v = ''
  if (typeof v !== 'string') throw new HttpError(400, 'invalid_input')
  const t = v.trim()
  if ((multiline ? KENDALI : KENDALI_SEBARIS).test(t) || FORMAT_TAK_TERLIHAT.test(t) || !t.isWellFormed())
    throw new HttpError(400, 'invalid_input')
  const n = [...t].length
  if (n < min || n > max) throw new HttpError(400, 'invalid_input')
  return t
}

/** R5H33 K32 (pemilik 2026-12-03): batas usia pensiun, tepat 60 tahun dari tanggal lahir (Polri dan PNS). */
export const USIA_PENSIUN = 60

export function pensiunDariLahir(lahir) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(lahir ?? '')
  if (!m) return null
  const th = Number(m[1]) + USIA_PENSIUN
  if (th < 2000 || th > 2100) return null
  const kabisat = (th % 4 === 0 && th % 100 !== 0) || th % 400 === 0
  return `${th}-${m[2]}-${m[2] === '02' && m[3] === '29' && !kabisat ? '28' : m[3]}`
}

/** Tanggal YYYY-MM-DD yang benar-benar ada, dalam rentang tahun. '' -> null. */
export function tanggal(v, minYear, maxYear) {
  if (v === undefined || v === null || v === '') return null
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new HttpError(400, 'invalid_input')
  const d = new Date(`${v}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw new HttpError(400, 'invalid_input')
  const y = d.getUTCFullYear()
  if (y < minYear || y > maxYear) throw new HttpError(400, 'invalid_input')
  return v
}

export function pilihan(v, list) {
  if (typeof v !== 'string' || !list.includes(v)) throw new HttpError(400, 'invalid_input')
  return v
}

export function idParam(raw) {
  if (!UUID_RE.test(raw)) throw new HttpError(404, 'not_found')
  return raw
}

export async function cekPangkat(c, jenis, pangkat) {
  if (jenis === 'PNS') {
    if (!GOLONGAN_PNS.includes(pangkat)) throw new HttpError(400, 'invalid_rank')
    return
  }
  const r = await c.query('SELECT EXISTS(SELECT 1 FROM sdl_polri_rank_master WHERE code=$1 AND is_active) AS ok', [
    pangkat,
  ])
  if (!r.rows[0].ok) throw new HttpError(400, 'invalid_rank')
}

export const NRP_BARU_RE = /^[0-9]{8,18}$/
export const NIP_RE = /^[0-9]{18}$/

export const cariNomorSql = (a, n) => `(${a}.nrp ILIKE ${n} OR ${a}.nip ILIKE ${n})`

export function kelompokDokumen(rows, urut, peta) {
  return rows
    .filter((b) => b.induk_id === null)
    .sort((x, y) => urut.get(x.id) - urut.get(y.id))
    .map((b) => {
      const v = rows.filter((x) => x.id === b.id || x.induk_id === b.id)
      return { id: b.id, versi: v.map((x, j) => ({ ...peta(x), versi: v.length - j })) }
    })
}
