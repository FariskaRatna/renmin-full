export function writeJson(res, status, body) {
  res.status(status)
  res.set('Content-Type', 'application/json; charset=utf-8')
  res.send(`${JSON.stringify(body)}\n`)
}

export function problem(res, status, code) {
  writeJson(res, status, { error: code })
}

/** 204 tanpa body. */
export function noContent(res) {
  res.status(204).end()
}
