import { resolve } from 'node:path'

function required(name) {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`${name} wajib diisi`)
  return value
}

export function loadConfig() {
  const here = resolve(import.meta.dirname)
  return {
    apiBase: (process.env.SDL_HARNESS_API_BASE ?? 'http://api-express:8080').replace(/\/+$/, ''),
    databaseUrl: required('DATABASE_URL'),
    origin: process.env.SDL_HARNESS_ORIGIN ?? 'http://127.0.0.1:5174',
    goldenDir: process.env.SDL_HARNESS_GOLDEN_DIR ?? resolve(here, 'golden'),
    allowMutations: process.env.SDL_HARNESS_ALLOW_MUTATIONS === 'true',
    target: process.env.SDL_HARNESS_TARGET ?? 'express',
    requestTimeoutMs: Number(process.env.SDL_HARNESS_TIMEOUT_MS ?? '20000'),
    onlyMounts: (process.env.SDL_HARNESS_ONLY_MOUNTS ?? '')
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean),
  }
}
