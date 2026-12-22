import { createHash } from 'node:crypto'

const MAX_COUNTER = 5_000_000

export function solveCaptcha(nonce) {
  for (let counter = 0; counter <= MAX_COUNTER; counter++) {
    const digest = createHash('sha256').update(`${nonce}:${counter}`).digest()
    if (digest[0] === 0 && digest[1] === 0) return counter
  }
  throw new Error(`proof-of-work tidak ditemukan di bawah ${MAX_COUNTER} percobaan`)
}
