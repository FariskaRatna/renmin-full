#!/usr/bin/env node
import { HttpClient } from '../harness/client.js'
import { HarnessDb } from '../harness/db.js'

const GO_BASE = process.env.SDL_VERIFY_GO_BASE ?? 'http://api:8080'
const EXPRESS_BASE = process.env.SDL_VERIFY_EXPRESS_BASE ?? 'http://api-express:8080'
const ORIGIN = process.env.SDL_HARNESS_ORIGIN ?? 'http://127.0.0.1:5174'

const PROBES = [
  {
    label: 'dispositions (acceptedAt/completedAt dari now())',
    actor: 'op-subbagren',
    path: '/api/v1/urmin/dispositions/',
  },
  {
    label: 'unit-work detail (+ event jam dinding)',
    actor: 'ka-urmin',
    path: '/api/v1/unit-work/urmin/records/{unitWorkRecordId}',
  },
  { label: 'urmin registry list', actor: 'ka-urmin', path: '/api/v1/urmin/registry/?kind=surat_keluar' },
  { label: 'surat masuk list', actor: 'ka-urmin', path: '/api/v1/urmin/surat-masuk/' },
  { label: 'usulan list', actor: 'kasubbagren', path: '/api/v1/subbagren/usulan/' },
  { label: 'budget ringkasan', actor: 'kasubbagren', path: '/api/v1/subbagren/budget/?year=2026' },
]

const CLOCK_PROBES = [
  {
    label: 'executive overview generatedAt',
    actor: 'kabagrenmin',
    path: '/api/v1/executive/v2/overview?period=90d',
    field: 'generatedAt',
  },
  {
    label: 'dispositions leadership updatedAt',
    actor: 'kabagrenmin',
    path: '/api/v1/urmin/dispositions/leadership',
    field: 'updatedAt',
  },
]

/** Aturan format RFC3339Nano Go: tanpa pecahan, atau pecahan tanpa nol di ekor. */
const GO_RFC3339NANO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{0,8}[1-9])?Z$/

const TIMESTAMPISH = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/

function collectTimestamps(value, path, out) {
  if (typeof value === 'string') {
    if (TIMESTAMPISH.test(value)) out.push([path, value])
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => collectTimestamps(item, `${path}[${i}]`, out))
    return
  }
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) collectTimestamps(value[key], path ? `${path}.${key}` : key, out)
  }
}

async function main() {
  const db = new HarnessDb(process.env.DATABASE_URL)
  const fixtures = await db.loadFixtures()

  const clientConfig = (apiBase) => ({ apiBase, origin: ORIGIN, requestTimeoutMs: 20000 })
  let differing = 0
  let compared = 0
  let skippedProbes = 0
  const samples = []

  process.stdout.write('Paritas presisi timestamp Go <-> Express (byte mentah, tanpa normalisasi)\n\n')

  try {
    for (const probe of PROBES) {
      const userId = await db.userIdByUsername(probe.actor)
      if (!userId) {
        process.stdout.write(`  LEWAT  ${probe.label} — akun ${probe.actor} tidak ada\n`)
        continue
      }
      const token = await db.mintSession(userId)

      let path = probe.path
      let missing
      for (const [, key] of path.matchAll(/\{(\w+)\}/g)) {
        if (!fixtures[key]) {
          missing = key
          break
        }
        path = path.replace(`{${key}}`, encodeURIComponent(fixtures[key]))
      }
      if (missing) {
        process.stdout.write(`  LEWAT  ${probe.label} — fixture ${missing} tidak ada\n`)
        continue
      }

      const bodies = {}
      for (const [name, base] of [
        ['go', GO_BASE],
        ['express', EXPRESS_BASE],
      ]) {
        const client = new HttpClient(clientConfig(base))
        client.setCookie('sdl_session', token)
        const response = await client.request('GET', path)
        if (response.status !== 200) {
          bodies[name] = { error: `HTTP ${response.status}` }
          continue
        }
        bodies[name] = { text: Buffer.from(response.bytes).toString('utf8') }
      }

      if (bodies.go.error || bodies.express.error) {
        if (bodies.go.error === bodies.express.error) {
          skippedProbes++
          process.stdout.write(
            `  LEWAT  ${probe.label} — ${bodies.go.error} di KEDUA backend;` +
              ' jalankan `harness seed-docs` lebih dulu\n',
          )
          continue
        }
        compared++
        differing++
        process.stdout.write(
          `  GAGAL  ${probe.label} — go:${bodies.go.error ?? 'ok'} express:${bodies.express.error ?? 'ok'}\n`,
        )
        continue
      }

      const goStamps = []
      const expressStamps = []
      collectTimestamps(JSON.parse(bodies.go.text), '', goStamps)
      collectTimestamps(JSON.parse(bodies.express.text), '', expressStamps)

      const expressByPath = new Map(expressStamps)
      let mismatched = 0
      const paths = new Set([...goStamps.map(([p]) => p), ...expressStamps.map(([p]) => p)])
      const goByPath = new Map(goStamps)
      for (const path of paths) {
        compared++
        const go = goByPath.get(path)
        const express = expressByPath.get(path)
        if (go === express) continue
        mismatched++
        if (samples.length < 12) samples.push({ probe: probe.label, path, go, express })
      }
      if (mismatched > 0) differing += mismatched

      process.stdout.write(
        `  ${mismatched === 0 ? 'LULUS' : 'BEDA '}  ${probe.label} — ${paths.size} timestamp, ${mismatched} berbeda\n`,
      )
    }

    process.stdout.write('\nTimestamp jam-permintaan (bentuknya saja; nilainya memang tidak bisa sama)\n\n')

    for (const probe of CLOCK_PROBES) {
      const userId = await db.userIdByUsername(probe.actor)
      if (!userId) {
        process.stdout.write(`  LEWAT  ${probe.label} — akun ${probe.actor} tidak ada\n`)
        continue
      }
      const token = await db.mintSession(userId)

      const seen = {}
      for (const [name, base] of [
        ['go', GO_BASE],
        ['express', EXPRESS_BASE],
      ]) {
        const client = new HttpClient(clientConfig(base))
        client.setCookie('sdl_session', token)
        const response = await client.request('GET', probe.path)
        if (response.status !== 200) {
          seen[name] = { error: `HTTP ${response.status}` }
          continue
        }
        const body = JSON.parse(Buffer.from(response.bytes).toString('utf8'))
        seen[name] = { value: body[probe.field] }
      }

      // Aturan yang sama seperti di atas: sepakat-gagal bukan selisih format.
      if (seen.go.error && seen.go.error === seen.express.error) {
        skippedProbes++
        process.stdout.write(`  LEWAT  ${probe.label} — ${seen.go.error} di KEDUA backend\n`)
        continue
      }

      compared++
      const goValue = seen.go.value
      const expressValue = seen.express.value
      const bothOk =
        typeof goValue === 'string' &&
        GO_RFC3339NANO.test(goValue) &&
        typeof expressValue === 'string' &&
        GO_RFC3339NANO.test(expressValue)
      if (!bothOk) {
        differing++
        process.stdout.write(
          `  BEDA   ${probe.label}\n` +
            `           go      : ${seen.go.error ?? JSON.stringify(goValue)}\n` +
            `           express : ${seen.express.error ?? JSON.stringify(expressValue)}\n`,
        )
        continue
      }
      process.stdout.write(`  LULUS  ${probe.label}.${probe.field} — go ${goValue} · express ${expressValue}\n`)
    }
  } finally {
    await db.revokeMintedSessions()
    await db.close()
  }

  if (samples.length > 0) {
    process.stdout.write('\nContoh perbedaan:\n')
    for (const s of samples) {
      process.stdout.write(
        `  ${s.probe}\n    ${s.path}\n      go      : ${s.go ?? '(tidak ada)'}\n      express : ${s.express ?? '(tidak ada)'}\n`,
      )
    }
  }

  process.stdout.write(`\n${'='.repeat(60)}\n`)
  const note =
    skippedProbes > 0 ? ` ${skippedProbes} probe dilewati — cakupan sebagian, jalankan ulang sesudah seed-docs.` : ''
  if (differing === 0) {
    process.stdout.write(
      `D4 LULUS — ${compared} timestamp diperiksa: yang dari database identik byte per byte, ` +
        `yang dari jam server sama formatnya (presisi tidak bisa disamakan).${note}\n`,
    )
    process.exit(0)
  }
  process.stdout.write(`D4 GAGAL — ${differing} dari ${compared} timestamp berbeda.${note}\n`)
  process.exit(1)
}

await main()
