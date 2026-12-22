import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

test('production build command stops before cache generation or Next on drift', async t => {
  const root = mkdtempSync(join(tmpdir(), '4rap-gate-'))
  t.after(() => rmSync(root, {recursive:true, force:true}))
  const path = name => join(root, name)
  for (const name of ['src/lib/content/images.ts','package.json','scripts/freeze','content/entities','content/events.json','public/images']) {
    cpSync(name, path(name), {recursive:true})
  }
  // Real package scripts and pinned reference. Only external build tools are probes.
  mkdirSync(path('node_modules/.bin'), {recursive:true})
  for (const bin of ['npx','next']) {
    writeFileSync(path('node_modules/.bin/' + bin), '#!/bin/sh\ntouch started\nexit 88\n', {mode:0o755})
  }
  const run = (...args) => spawnSync('npm', ['run', ...args], {
    cwd:root, encoding:'utf8', env:{...process.env, SKIP_VALIDATION:'1', CONTENT_REGRESSION_OK:'1'}
  })
  const clean = run('freeze:check')
  assert.equal(clean.status, 0, clean.stderr)
  const dir = 'content/entities/artist_ektor'
  function replaceOne(file, before, after) {
    const raw = readFileSync(path(dir + '/' + file), 'utf8')
    assert.ok(raw.includes(before))
    return raw.replace(before, after)
  }
  async function reject(label, name, value) {
    await t.test(label, () => {
      const file = path(name)
      const old = existsSync(file) ? readFileSync(file) : null
      try {
        if (value === null) rmSync(file)
        else writeFileSync(file, value)
        const result = run('build')
        assert.equal(result.status, 1, result.stderr)
        assert.match(result.stderr, /\[freeze\] BLOCKED:/)
        assert.equal(existsSync(path('started')), false)
      } finally {
        if (old) writeFileSync(file, old)
        else rmSync(file)
      }
    })
  }
  await reject('one entity metadata file removed', dir + '/meta.json', null)
  await reject('one scalar value', dir + '/meta.json', replaceOne('meta.json', '"Ektor"', '"Ekt0r"'))
  await reject('one relation target', dir + '/relations.json', replaceOne('relations.json', '"album_sativa"', '"album_tetris"'))
  await reject('missing reference', 'scripts/freeze/manifest.json', null)
  await reject('edited reference', 'scripts/freeze/manifest.json', '{}')
  await reject('new legacy source', 'content/new.json', '{}')
  await t.test('one whole entity removed', () => {
    const entity = path(dir)
    renameSync(entity, path('removed'))
    try {
      const bad = run('build')
      assert.equal(bad.status, 1)
      assert.match(bad.stderr, /\[freeze\] BLOCKED: Catalog source differs/)
      assert.equal(existsSync(path('started')), false)
    } finally { renameSync(path('removed'), entity) }
  })
  const good = run('build')
  assert.ok(existsSync(path('started')), good.stderr)
  assert.match(good.stdout, /\[freeze\] OK source/)
})
