import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { sources, cache } from './snapshot.mjs'

// Rotating the reference requires separate review. No CLI/env baseline update.
const pin = '72121a091474f2546550dad2a7d086e856d50c3f3e0685e5e27241c600df9742'
try {
  const phase = process.argv[2]
  if (!['source','built'].includes(phase)) throw Error('Expected source or built')
  const raw = readFileSync(new URL('./manifest.json', import.meta.url))
  if (createHash('sha256').update(raw).digest('hex') !== pin) throw Error('Manifest fingerprint mismatch')
  const baseline = JSON.parse(raw)
  if (!isDeepStrictEqual(sources(), baseline.sources)) throw Error('Catalog source differs from ' + baseline.commit)
  if (phase === 'built') {
    const actual = cache()
    for (const key of Object.keys(actual)) {
      if (!isDeepStrictEqual(actual[key], baseline.cache[key])) throw Error('Derived catalog differs: ' + key)
    }
  }
  console.log('[freeze] OK', phase, baseline.commit)
} catch (error) {
  console.error('[freeze] BLOCKED:', error.message)
  process.exitCode = 1
}
