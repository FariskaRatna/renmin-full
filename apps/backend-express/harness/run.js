import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { FIXTURE_FILES } from './files.js'
import { Normalizer } from './normalize.js'
import { classify, REGISTRY, VARIANTS } from './registry.js'

const CASE_ID_SEPARATOR = '__'

const SYNTHETIC_UUID = '00000000-0000-4000-8000-000000000000'
const SYNTHETIC_BY_KEY = {
  roleKey: 'role-tidak-ada',
  unitKey: 'unit-tidak-ada',
}

function syntheticFor(fixtureKey) {
  return SYNTHETIC_BY_KEY[fixtureKey] ?? SYNTHETIC_UUID
}

function resolveMultipart(parts) {
  return parts.map((part) => {
    if (!part.file) return { name: part.name, value: part.value }
    const fixture = FIXTURE_FILES[part.file]
    if (!fixture) throw new Error(`berkas fixture "${part.file}" tidak ada di files.js`)
    return {
      name: part.name,
      filename: part.filename,
      contentType: fixture.contentType,
      bytes: fixture.bytes,
    }
  })
}

function slug(path) {
  return (
    path
      .replace(/^\//, '')
      .replace(/[/]/g, '_')
      .replace(/[{}]/g, '')
      .replace(/[?=&]/g, '-')
      .replace(/[^A-Za-z0-9._-]/g, '') || 'root'
  )
}

function expandLiterals(path, expand) {
  if (!expand) return [path]
  let variants = [path]
  for (const [name, values] of Object.entries(expand)) {
    const next = []
    for (const variant of variants) {
      for (const value of values) next.push(variant.replaceAll(`{${name}}`, value))
    }
    variants = next
  }
  return variants
}

function casesForEndpoint(endpoint, fixtures, actors, config, cases, skipped) {
  const safety = classify(endpoint)
  const actorKeys = endpoint.variant ? [...endpoint.actors] : ['anon', ...endpoint.actors]

  for (const literalPath of expandLiterals(endpoint.path, endpoint.expand)) {
    for (const actorKey of actorKeys) {
      const caseId = [
        String(endpoint.n).padStart(3, '0'),
        endpoint.method,
        slug(literalPath),
        actorKey,
        ...(endpoint.variant ? [`v-${endpoint.variant}`] : []),
      ].join(CASE_ID_SEPARATOR)

      let resolved = literalPath
      let missingFixture
      let synthetic = false
      for (const [param, fixtureKey] of Object.entries(endpoint.params ?? {})) {
        let value = fixtures[fixtureKey]
        if (!value && actorKey === 'anon') {
          value = syntheticFor(fixtureKey)
          synthetic = true
        }
        if (!value) {
          missingFixture = fixtureKey
          break
        }
        resolved = resolved.replaceAll(`{${param}}`, encodeURIComponent(value))
      }

      let body = endpoint.body
      if (!missingFixture && endpoint.bodyFixtures) {
        const extra = {}
        for (const [field, spec] of Object.entries(endpoint.bodyFixtures)) {
          const keys = Array.isArray(spec) ? spec : [spec]
          const resolved = []
          for (const fixtureKey of keys) {
            const value = fixtures[fixtureKey]
            if (!value) {
              missingFixture = fixtureKey
              break
            }
            resolved.push(value)
          }
          if (missingFixture) break
          extra[field] = Array.isArray(spec) ? resolved : resolved[0]
        }
        body = { ...(endpoint.body ?? {}), ...extra }
      }

      if (missingFixture) {
        skipped.push({ caseId, n: endpoint.n, reason: `fixture "${missingFixture}" tidak ada di database` })
        continue
      }

      const actor = actors.get(actorKey)
      if (!actor) {
        skipped.push({ caseId, n: endpoint.n, reason: `aktor ${actorKey} tidak dibangun` })
        continue
      }
      if (!actor.available) {
        skipped.push({ caseId, n: endpoint.n, reason: `aktor ${actorKey}: ${actor.reason}` })
        continue
      }

      // Kelas keamanan hanya membatasi aktor bersesi.
      if (actorKey !== 'anon' && safety === 'mutating' && !config.allowMutations) {
        skipped.push({
          caseId,
          n: endpoint.n,
          reason: 'mutating; perlu SDL_HARNESS_ALLOW_MUTATIONS=true pada database sekali pakai',
        })
        continue
      }

      cases.push({
        caseId,
        endpoint,
        actorKey,
        safety,
        path: resolved,
        synthetic,
        body,
        ...(endpoint.multipart ? { multipart: resolveMultipart(endpoint.multipart) } : {}),
      })
    }
  }
}

export function buildCases(fixtures, actors, config) {
  const cases = []
  const writeCases = []
  const skipped = []

  const inScope = (endpoint) => config.onlyMounts.length === 0 || config.onlyMounts.includes(endpoint.mount)

  for (const endpoint of REGISTRY) {
    if (!inScope(endpoint)) continue
    casesForEndpoint(endpoint, fixtures, actors, config, cases, skipped)
  }
  for (const variant of VARIANTS) {
    if (!inScope(variant)) continue
    casesForEndpoint(variant, fixtures, actors, config, writeCases, skipped)
  }

  return { cases: [...cases, ...writeCases], skipped }
}

async function execute(testCase, actor) {
  const endpoint = testCase.endpoint
  const method = endpoint.method
  const normalizer = new Normalizer()
  const needsBody = method !== 'GET'
  const response = await actor.client.request(method, testCase.path, {
    ...(testCase.multipart
      ? { multipart: testCase.multipart }
      : { body: needsBody ? (testCase.body ?? {}) : undefined }),
    withCsrf: needsBody,
  })

  const normalizedPath = testCase.path
    .split('/')
    .map((segment) => normalizer.value(decodeURIComponent(segment)))
    .join('/')

  let body
  if (response.bytes.byteLength === 0) {
    body = null
  } else if (response.isJson) {
    const text = new TextDecoder().decode(response.bytes)
    try {
      body = normalizer.value(JSON.parse(text))
    } catch {
      body = { kind: 'malformed-json', text }
    }
  } else {
    body = normalizer.binary(response.bytes)
  }

  if (endpoint.appendOnly && body && typeof body === 'object' && !Array.isArray(body)) {
    for (const field of endpoint.appendOnly) {
      const list = body[field]
      if (!Array.isArray(list)) continue
      body[field] = {
        kind: 'append-only',
        fields: list.length > 0 ? Object.keys(list[0]).sort() : [],
      }
    }
  }

  if (endpoint.unordered && body && typeof body === 'object' && !Array.isArray(body)) {
    for (const field of endpoint.unordered) {
      const list = body[field]
      if (!Array.isArray(list)) continue
      const key = (value) => JSON.stringify(value).replace(/<uuid:\d+>/g, '<uuid>')
      body[field] = [...list].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))
    }
  }

  const [renumberedPath, renumberedBody] = Normalizer.renumber([normalizedPath, body])

  return {
    n: endpoint.n,
    mount: endpoint.mount,
    method,
    pathTemplate: endpoint.path,
    path: renumberedPath,
    actor: testCase.actorKey,
    safety: testCase.safety,
    ...(endpoint.variant ? { variant: endpoint.variant } : {}),
    status: response.status,
    headers: normalizer.headers(response.headers),
    body: renumberedBody,
    ...(testCase.synthetic ? { syntheticParams: true } : {}),
    ...(endpoint.note ? { note: endpoint.note } : {}),
  }
}

function goldenPath(config, testCase) {
  return join(config.goldenDir, testCase.endpoint.mount, `${testCase.caseId}.json`)
}

async function writeJson(file, value) {
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

export async function runCapture(config, cases, skipped, actors) {
  const touched = new Set()
  for (const testCase of cases) {
    const actor = actors.get(testCase.actorKey)
    const record = await execute(testCase, actor)
    await writeJson(goldenPath(config, testCase), record)
    touched.add(testCase.endpoint.n)
    process.stdout.write(`  rekam ${testCase.caseId} -> ${record.status}\n`)
  }
  return {
    target: config.target,
    totalEndpoints: REGISTRY.length,
    endpointsTouched: touched.size,
    casesRun: cases.length,
    casesSkipped: skipped.length,
    mismatches: 0,
    skipped,
  }
}

function diff(expected, actual, path, out, caseId) {
  if (JSON.stringify(expected) === JSON.stringify(actual)) return
  const bothObjects =
    expected &&
    actual &&
    typeof expected === 'object' &&
    typeof actual === 'object' &&
    !Array.isArray(expected) &&
    !Array.isArray(actual)
  if (bothObjects) {
    const keys = new Set([...Object.keys(expected), ...Object.keys(actual)])
    for (const key of [...keys].sort()) {
      diff(expected[key], actual[key], path ? `${path}.${key}` : key, out, caseId)
    }
    return
  }
  out.push({ caseId, field: path || '(root)', expected, actual })
}

export async function runCompare(config, cases, skipped, actors) {
  const mismatches = []
  const touched = new Set()

  for (const testCase of cases) {
    const actor = actors.get(testCase.actorKey)
    const actual = await execute(testCase, actor)
    touched.add(testCase.endpoint.n)

    let expected
    try {
      expected = JSON.parse(await readFile(goldenPath(config, testCase), 'utf8'))
    } catch {
      mismatches.push({
        caseId: testCase.caseId,
        field: '(golden)',
        expected: 'file golden belum ada — jalankan capture terhadap backend Go dulu',
        actual: `HTTP ${actual.status}`,
      })
      continue
    }

    const strip = (record) => ({
      status: record.status,
      headers: record.headers,
      body: record.body,
    })
    const before = mismatches.length
    diff(strip(expected), strip(actual), '', mismatches, testCase.caseId)
    process.stdout.write(
      `  banding ${testCase.caseId} -> ${actual.status} ${mismatches.length > before ? 'BEDA' : 'cocok'}\n`,
    )
  }

  return {
    summary: {
      target: config.target,
      totalEndpoints: REGISTRY.length,
      endpointsTouched: touched.size,
      casesRun: cases.length,
      casesSkipped: skipped.length,
      mismatches: mismatches.length,
      skipped,
    },
    mismatches,
  }
}

export async function writeSummary(config, summary, mismatches = []) {
  await writeJson(join(config.goldenDir, '_summary.json'), { ...summary, mismatches })
}
