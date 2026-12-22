export function goTime(date = new Date()) {
  return date.toISOString().replace(/\.?0+Z$/, 'Z')
}

export function goTimestamp(value) {
  if (value === null) return null
  if (value === 'infinity' || value === '-infinity') return value

  const isoish = value.replace(' ', 'T')

  // Jalur cepat: sesi dipaksa UTC oleh createPool(), jadi inilah bentuk nyata.
  if (isoish.endsWith('+00')) return `${isoish.slice(0, -3)}Z`
  if (!/[+-]\d{2}(:\d{2})?$/.test(isoish)) return `${isoish}Z`

  const fraction = /\.(\d+)/.exec(isoish)
  const withoutFraction = isoish.replace(/\.\d+/, '').replace(/([+-]\d{2})$/, '$1:00')
  const instant = new Date(withoutFraction)
  if (Number.isNaN(instant.getTime())) return isoish
  const utc = goTime(instant)
  return fraction ? utc.replace('Z', `.${fraction[1]}Z`) : utc
}
