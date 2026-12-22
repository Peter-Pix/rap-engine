import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as vault from '../../src/lib/api/44rap.ts'
import * as monitor from '../../src/lib/api/rap-monitor.ts'
import { unavailable } from '../../src/lib/api/disabled.ts'

test('unverified collectors never receive requests, including reads', async t => {
  const net = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected network') })
  process.env.API_SECRET_KEY = 'test-only'
  const response = await unavailable(new Request('https://example.invalid/', {headers:{'x-api-key':'test-only'}}))
  assert.equal(response.status,410)
  assert.equal((await unavailable(new Request('https://example.invalid/'))).status,401)
  for (const result of await Promise.all([vault.getRappers(), vault.createRapper({}), monitor.getSongs(), monitor.deleteSong('test')])) {
    assert.match(result.error, /disabled/)
  }
  assert.equal(net.mock.callCount(),0)
})

test('legacy bulk collector is disabled even for cached job runners', async t => {
  const net = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected network') })
  const { fetchRmSongs } = await import('../phase3/lib.ts')
  await assert.rejects(fetchRmSongs(), /disabled/)
  assert.equal(net.mock.callCount(),0)
})
