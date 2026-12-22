import busboy from 'busboy'

export function readSingleFile(req, { fieldName, maxBodyBytes, maxFileBytes, maxFiles = 1 }) {
  return new Promise((resolve) => {
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      resolve(result)
    }

    let parser
    try {
      parser = busboy({
        headers: req.headers,
        limits: {
          files: maxFiles,
          fileSize: maxFileBytes + 1, // satu byte ekstra, seperti io.LimitReader di Go
          fields: 20,
        },
      })
    } catch {
      finish({ error: 'missing', unparsable: true })
      return
    }

    let bodySize = 0
    req.on('data', (chunk) => {
      bodySize += chunk.length
      if (bodySize > maxBodyBytes) finish({ error: 'too_large', bodyExceeded: true })
    })

    const chunks = []
    const fields = {}
    const jumlahField = new Map()
    let filename = ''
    let truncated = false
    let received = false
    let fileCount = 0

    parser.on('field', (name, value) => {
      if (!(name in fields)) fields[name] = value
      jumlahField.set(name, (jumlahField.get(name) ?? 0) + 1)
    })

    // R5H49 review D5 (aditif): bagian yang dibuang busboy karena batas ditandai `kelebihan`; pemanggil lama mengabaikannya.
    let kelebihan = false
    for (const ev of ['fieldsLimit', 'filesLimit', 'partsLimit'])
      parser.on(ev, () => {
        kelebihan = true
      })

    parser.on('file', (name, stream, info) => {
      if (name !== fieldName) {
        jumlahField.set(`file:${name}`, (jumlahField.get(`file:${name}`) ?? 0) + 1)
        stream.resume()
        return
      }
      fileCount += 1
      // Hanya berkas pertama yang dibaca; sisanya cukup dihitung.
      if (received) {
        stream.resume()
        return
      }
      received = true
      filename = info.filename ?? ''
      stream.on('data', (chunk) => chunks.push(chunk))
      stream.on('limit', () => {
        truncated = true
      })
    })

    parser.on('close', () => {
      if (!received) {
        finish({ error: 'missing', fields, fileCount, jumlahField, kelebihan })
        return
      }
      const buffer = Buffer.concat(chunks)
      if (truncated || buffer.length > maxFileBytes || buffer.length === 0) {
        finish({ error: 'too_large', fields, fileCount, jumlahField, kelebihan })
        return
      }
      finish({ file: { buffer, filename }, fields, fileCount, jumlahField, kelebihan })
    })

    parser.on('error', () => finish({ error: 'missing' }))

    req.pipe(parser)
  })
}

export function readMultipartForm(req, { maxBodyBytes, maxFileBytes, maxFiles }) {
  return new Promise((resolve) => {
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      resolve(result)
    }

    let parser
    try {
      parser = busboy({
        headers: req.headers,
        limits: { files: maxFiles + 1, fileSize: maxFileBytes + 1, fields: 20 },
      })
    } catch {
      finish({ error: 'unparsable', unparsable: true, files: [], fields: {}, fieldValues: {} })
      return
    }

    let bodySize = 0
    req.on('data', (chunk) => {
      bodySize += chunk.length
      if (bodySize > maxBodyBytes) {
        finish({ error: 'too_large', files: [], fields: {}, fieldValues: {} })
      }
    })

    const fields = {}
    const fieldValues = {}
    const files = []

    parser.on('field', (name, value) => {
      if (!(name in fields)) fields[name] = value
      if (!(name in fieldValues)) fieldValues[name] = []
      fieldValues[name].push(value)
    })

    parser.on('file', (name, stream, info) => {
      const chunks = []
      let truncated = false
      stream.on('data', (chunk) => chunks.push(chunk))
      stream.on('limit', () => {
        truncated = true
      })
      stream.on('end', () => {
        files.push({ field: name, filename: info.filename ?? '', buffer: Buffer.concat(chunks), truncated })
      })
    })

    parser.on('close', () => finish({ files, fields, fieldValues }))
    parser.on('error', () => finish({ error: 'unparsable', unparsable: true, files, fields, fieldValues }))

    req.pipe(parser)
  })
}

export function safeName(raw) {
  const normalized = String(raw ?? '').replaceAll('\\', '/')
  const segments = normalized.split('/')
  let name = (segments[segments.length - 1] ?? '').trim()
  if (name.length > 180) name = name.slice(0, 180)
  if (name === '' || name === '.' || name === '/') return 'file'
  return name
}

export function detectFileType(buffer) {
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('latin1') === '%PDF') {
    return 'application/pdf'
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg'
  }
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(png)) {
    return 'image/png'
  }
  return ''
}

export function contentDisposition(kind, filename) {
  const safe = filename.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
  if (/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(filename)) {
    return `${kind}; filename=${filename}`
  }
  return `${kind}; filename="${safe}"`
}
