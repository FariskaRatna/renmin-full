/** [nama kunci, jenis decode]; urutan = urutan field struct Go. */
const SHEET_FIELDS = [
  ['letterFrom', 'string'],
  ['letterNumber', 'string'],
  ['directiveDate', 'string'],
  ['letterDate', 'string'],
  ['subject', 'string'],
  ['classification', 'string'],
  ['derajat', 'string'],
  ['dispositions', 'string[]'],
  ['dispositionNote', 'string'],
  ['agendaNo', 'int?'],
]
const SHEET_KEYS = SHEET_FIELDS.map(([key]) => key)

const DISPOSITION_CODE_RE = /^[A-Z][A-Z0-9_]{1,23}$/
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_DISPOSITIONS = 20

export function decodeSheetInput(raw) {
  if (raw === undefined || raw === null) return { ok: true, value: undefined }
  if (typeof raw !== 'object' || Array.isArray(raw)) return { ok: false }
  for (const key of Object.keys(raw)) {
    if (!SHEET_KEYS.includes(key)) return { ok: false }
  }
  const out = {}
  for (const [key, kind] of SHEET_FIELDS) {
    const v = raw[key]
    const absent = v === undefined || v === null
    if (kind === 'string') {
      if (absent) {
        out[key] = ''
        continue
      }
      if (typeof v !== 'string') return { ok: false }
      out[key] = v.toWellFormed()
    } else if (kind === 'string[]') {
      if (absent) {
        out[key] = undefined
        continue
      }
      if (!Array.isArray(v)) return { ok: false }
      const items = []
      for (const item of v) {
        if (item === null) {
          items.push('')
          continue
        }
        if (typeof item !== 'string') return { ok: false }
        items.push(item.toWellFormed())
      }
      out[key] = items
    } else {
      if (absent) {
        out[key] = null
        continue
      }
      if (typeof v !== 'number') return { ok: false }
      out[key] = v
    }
  }
  return { ok: true, value: out }
}

function isLeap(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
}

export function validDate(s) {
  if (s === '') return true
  if (!ISO_DATE_RE.test(s)) return false
  const year = Number(s.slice(0, 4))
  const month = Number(s.slice(5, 7))
  const day = Number(s.slice(8, 10))
  if (month < 1 || month > 12 || day < 1) return false
  const days = [31, isLeap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
  return day <= days
}

function shortText(s, max) {
  return [...s].length <= max
}

export function validSheet(s) {
  if (s === undefined || s === null) return true
  if (s.agendaNo !== null && s.agendaNo !== undefined) return false
  if (
    !shortText(s.letterFrom, 200) ||
    !shortText(s.letterNumber, 100) ||
    !shortText(s.subject, 250) ||
    !shortText(s.dispositionNote, 1000)
  )
    return false
  if (!validDate(s.directiveDate) || !validDate(s.letterDate)) return false
  if (s.classification !== 'biasa' && s.classification !== 'penting') return false
  if (s.derajat !== 'biasa' && s.derajat !== 'kilat') return false
  const list = s.dispositions ?? []
  if (list.length > MAX_DISPOSITIONS) return false
  const seen = new Set()
  for (const code of list) {
    if (!DISPOSITION_CODE_RE.test(code) || seen.has(code)) return false
    seen.add(code)
  }
  return true
}

const GO_SPACE = '\\t\\n\\v\\f\\r \\u0085\\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000'
const GO_TRIM_RE = new RegExp(`^[${GO_SPACE}]+|[${GO_SPACE}]+$`, 'gu')
export function goTrimSpace(s) {
  return s.replace(GO_TRIM_RE, '')
}

export function normalizeSheet(s) {
  if (s === undefined || s === null) return undefined
  return {
    letterFrom: goTrimSpace(s.letterFrom),
    letterNumber: goTrimSpace(s.letterNumber),
    directiveDate: s.directiveDate,
    letterDate: s.letterDate,
    subject: goTrimSpace(s.subject),
    classification: s.classification,
    derajat: s.derajat,
    dispositions: s.dispositions ?? [],
    dispositionNote: goTrimSpace(s.dispositionNote),
    agendaNo: null,
  }
}

/** Padanan sheetArg: undefined menjadi SQL NULL, selain itu teks JSON. */
export function sheetArg(s) {
  return s === undefined || s === null ? null : JSON.stringify(s)
}

/** Dilempar decodeSheet saat isi kolom tidak bisa di-unmarshal Go. */
export class SheetCorrupt extends Error {}

export function decodeSheet(raw) {
  if (raw === undefined || raw === null) return undefined
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new SheetCorrupt()
  const out = {}
  for (const [key, kind] of SHEET_FIELDS) {
    const v = raw[key]
    const absent = v === undefined || v === null
    if (kind === 'string') {
      if (absent) {
        out[key] = ''
        continue
      }
      if (typeof v !== 'string') throw new SheetCorrupt()
      out[key] = v
    } else if (kind === 'string[]') {
      if (absent) {
        out[key] = []
        continue
      }
      if (!Array.isArray(v)) throw new SheetCorrupt()
      out[key] = v.map((item) => {
        if (item === null) return ''
        if (typeof item !== 'string') throw new SheetCorrupt()
        return item
      })
    } else {
      if (absent) {
        out[key] = null
        continue
      }
      if (!Number.isInteger(v)) throw new SheetCorrupt()
      out[key] = v
    }
  }
  return out
}

export function appendSheet(item, row) {
  const sheet = decodeSheet(row.sheet)
  if (sheet !== undefined) item.sheet = sheet
  return item
}

export async function sheetAllowed(client, s, incoming, _targets) {
  if (s === undefined || s === null) return true
  if (s.dispositions.length > 0) {
    const known = await client.query('SELECT count(*)::int AS n FROM sdl_disposisi_opsi WHERE code=ANY($1::text[])', [
      s.dispositions,
    ])
    if (known.rows[0].n !== s.dispositions.length) return false
  }
  if (incoming !== undefined && s.classification !== 'penting') {
    const letter = await client.query('SELECT classification FROM sdl_urmin_incoming WHERE id=$1::uuid', [incoming])
    // Go: Scan atas nol baris = pgx.ErrNoRows = galat -> 503, bukan 400.
    if (letter.rows.length === 0 || typeof letter.rows[0].classification !== 'string') {
      throw new Error('incoming letter classification unreadable')
    }
    if (letter.rows[0].classification === 'penting') return false
  }
  return true
}

/** R5H58 K2: disposisi surat berderajat Kilat wajib bertenggat. */
export function kilatTanpaTenggat(p) {
  return p.incomingId !== undefined && p.sheet?.derajat === 'kilat' && p.dueAt === undefined
}

export const DISPOSITION_OPTIONS_SQL = 'SELECT code,name FROM sdl_disposisi_opsi ORDER BY name'
