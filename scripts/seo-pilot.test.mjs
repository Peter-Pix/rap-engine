import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import robotsModule from '../src/app/robots.ts'
import sitemapModule from '../src/app/sitemap.ts'
import { metadata as artists } from '../src/app/raperi/page.tsx'
import { metadata as search } from '../src/app/hledat/page.tsx'
import { generatePageMetadata } from '../src/lib/content/page-helpers.tsx'
import { stripFrontmatter } from '../src/lib/content/mdx.tsx'
import { STATIC_ROUTES } from '../src/lib/indexation/sitemap-generator.ts'
import { TYPE_ROUTE_MAP } from '../src/lib/content/constants.ts'

// tsx may expose the default export through a CommonJS namespace.
const robots = robotsModule.default ?? robotsModule
const sitemap = sitemapModule.default ?? sitemapModule
const json = name => JSON.parse(readFileSync('.content-cache/' + name + '.json', 'utf8'))
const entities = json('entities')
test('allow public rendering assets while retaining exclusions', () => {
  const [web,...others] = robots().rules
  assert.deepEqual(web.allow,['/','/_next/static/','/_next/image?'])
  assert.deepEqual(web.disallow,['/api/','/_next/'])
  assert.ok(others.length && others.every(rule => rule.disallow.includes('/')))
})
test('real sitemap keeps exactly the authoritative entity set', () => {
  const entries = sitemap()
  const urls = entries.map(e => e.url)
  assert.ok(urls.includes('https://4rap.cz/zanry'))
  for (const slug of ['temata','nalady']) assert.ok(!urls.includes('https://4rap.cz/'+slug))
  assert.equal(new Set(urls).size, urls.length)
  const base = new Set(STATIC_ROUTES.map(r => r.url))
  const dynamic = entries.filter(e => !base.has(e.url)).map(e => e.url)
  const expected = json('indexation-state').entities.filter(e => e.state === 'AUTHORITATIVE')
    .map(e => 'https://4rap.cz' + TYPE_ROUTE_MAP[e.type] + '/' + e.slug)
  assert.ok(expected.length > 0)
  assert.deepEqual(dynamic.sort(),expected.sort())
  assert.ok(entries.filter(e=>base.has(e.url)).every(e=>!e.lastModified))
  console.log('Sitemap pages:', base.size, 'static +', dynamic.length, 'entities')
})
test('protected landing pages keep title, canonical, description and robots', () => {
  for (const [type,prefix,slug] of [['label','labely','krimi-dawgz'],['label','labely','die-mannschaft'],['artist','raperi','forest-blunt']]) {
    const data = Object.values(entities).find(e=>e.slug===slug && e.type===type)
    const m = generatePageMetadata(type,slug)
    assert.equal(m.title,data.title)
    assert.equal(m.description,data.description || undefined)
    assert.equal(m.alternates.canonical,'https://4rap.cz/'+prefix+'/'+slug)
    assert.equal(m.robots,undefined)
  }
})
test('listing pilot and search have separate metadata',()=>{
  assert.equal(artists.title,'Čeští a slovenští rappeři – seznam interpretů')
  assert.equal(artists.description,'Kompletní seznam českých a slovenských rapperů, producentů a kolektivů.')
  assert.equal(artists.robots,undefined)
  assert.deepEqual(search.robots,{index:false,follow:true})
})
test('Grime and mixed line endings, retaining article separators',()=>{
  const text = stripFrontmatter(readFileSync('content/entities/genre_grime/entity.mdx','utf8'))
  assert.match(text,/^Grime je hudební/)
  const article = 'První\n---\nDruhý'
  assert.equal(stripFrontmatter('---\r\ntitle: T\r\n---\r\n'+article),article)
  assert.equal(stripFrontmatter(article),article)
  assert.equal(stripFrontmatter('---\n\n---\n---\nText\n---'), '---\nText\n---')
  const changed = Object.values(entities).filter(e=>e.content && stripFrontmatter(e.content)!==e.content.replace(/^---\n[\s\S]*?\n---\n?/,'').trim())
  console.log('MDX changed vs baseline:', changed.length, changed.slice(0,12).map(e=>e.id))
  assert.deepEqual(changed.map(e=>e.id).sort(), ["genre_drill","genre_drum-and-bass","genre_experimental-rap","genre_glitch-hop","genre_grime","genre_street-rap","genre_uk-garage","genre_underground-rap","label_lavutaris-records"].sort())
  for (const e of changed) {
    const body = stripFrontmatter(e.content)
    assert.ok(body.length, e.id)
    assert.doesNotMatch(body, /^(---|slug:|title:|publishedAt:)/)
    assert.ok(e.content.trimEnd().endsWith(body))
  }
})
