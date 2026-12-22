// Shared by the build gate and tests. No network, Git or third-party packages.
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'

const hash = data => createHash('sha256').update(data).digest('hex')

function fingerprint(dir, names) {
  const digest = createHash('sha256')
  let files = 0
  function visit(path) {
    const stat = lstatSync(path)
    if (stat.isDirectory()) {
      for (const name of readdirSync(path).sort()) visit(path + '/' + name)
    } else if (stat.isFile()) {
      digest.update(JSON.stringify([path, hash(readFileSync(path))]) + '\n')
      files++
    } else throw Error('Unsupported catalog entry: ' + path)
  }
  if (!lstatSync(dir).isDirectory()) throw Error('Invalid root: ' + dir)
  for (const name of names.sort()) visit(dir + '/' + name)
  return { files, sha256: digest.digest('hex') }
}

export function sources() {
  // Historical backup omitted from Vercel. Reject any new legacy root.
  if (!lstatSync('content').isDirectory() || !lstatSync('public').isDirectory())
    throw Error('Invalid source directory')
  const roots = readdirSync('content').filter(n => n !== '.original-backup').sort()
  if (roots.join('/') !== 'entities/events.json') throw Error('Unexpected content roots')
  return {
    content: fingerprint('content', roots),
    images: fingerprint('public', ['images'])
  }
}

// Sort outer collections only. Preserve field values, track order and edge multiplicity.
export function cache() {
  const result = {}
  for (const key of ['entities','routes','graph','inbound','search-index']) {
    const data = JSON.parse(readFileSync('.content-cache/' + key + '.json', 'utf8'))
    const rows = Array.isArray(data) ? data : Object.entries(data)
    if (!rows.length) throw Error('Empty cache: ' + key)
    const serialized = rows.map(row => JSON.stringify(row)).sort()
    const digest = createHash('sha256')
    for (const row of serialized) digest.update(row + '\n')
    result[key] = { count: rows.length, sha256: digest.digest('hex') }
    if (key === 'entities') {
      const counts = {}
      for (const entity of Object.values(data)) counts[entity.type] = (counts[entity.type] || 0) + 1
      result.types = counts
    }
  }
  return result
}
