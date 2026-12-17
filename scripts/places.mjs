// Builds public/places/<letter>.json from the GeoNames dump. How to run: README.md
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { key } from '../src/game.ts'

const dir = process.argv[2]
const table = (file) => readFileSync(join(dir, file), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t'))

// countryInfo: 0 iso, 4 name, 7 population, 16 geonameid
const countries = new Map(table('countryInfo.txt').map((r) => [r[0], { name: r[4], pop: Number(r[7]) || 0, id: r[16].trim() }]))
// countries.json: name, continent, where to glow on the globe, capital
const info = Object.fromEntries(table('countryInfo.txt').map((r) => [r[0], [r[4], r[8], 0, 0, r[5]]]))
const countryById = new Map([...countries].map(([cc, c]) => [c.id, cc]))
const states = new Map(table('admin1CodesASCII.txt').map((r) => [r[0], r[1]]))
const DROP = new Set(['PPLX', 'PPLH', 'PPLQ', 'PPLW', 'PPLCH'])
const SEATS = new Set(['PPLC', 'PPLA'])
// other spellings are accepted for countries, states and big cities only
const ALIAS_FROM = 200_000
const latin = /^[\p{Script=Latin}\p{M} .'’-]{3,}$/u

const shards = new Map()
const counts = [0, 0, 0]
function add(id, name, others, lon, lat, pop, kind, where, cc) {
  counts[kind]++
  const seen = new Set()
  for (const spelling of [name, ...others]) {
    const k = key(spelling)
    const letter = k[0]
    if (!letter || !/[a-z]/.test(letter) || seen.has(k)) continue
    // "A Índia" or "La India" is the same name with an article in front: not a different answer
    if (spelling !== name && (k[1] === ' ' || k.endsWith(` ${key(name)}`))) continue
    seen.add(k)
    let s = shards.get(letter)
    if (!s) shards.set(letter, (s = { regions: new Map(), rows: [] }))
    const region = `${cc}|${where}`
    if (!s.regions.has(region)) s.regions.set(region, s.regions.size)
    const row = [spelling, kind, +(+lon).toFixed(3), +(+lat).toFixed(3), pop, s.regions.get(region), +id]
    if (spelling !== name) row.push(name)
    s.rows.push(row)
  }
}
// airport codes and the like ("BOM") are all capitals: not names
const otherNames = (list) => list.split(',').filter((n) => latin.test(n) && n !== n.toUpperCase())

// geoname columns: 0 id, 1 name, 2 asciiname, 3 alternatenames, 4 lat, 5 lon, 6 class, 7 code, 8 country, 10 admin1, 14 population
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  const r = line.split('\t')
  const pop = Number(r[14]) || 0
  const cc = r[8]
  const country = countries.get(cc)
  if (countryById.has(r[0])) {
    const c = countries.get(countryById.get(r[0]))
    const iso = countryById.get(r[0])
    info[iso][2] = +(+r[5]).toFixed(2)
    info[iso][3] = +(+r[4]).toFixed(2)
    add(r[0], c.name, otherNames(r[3]), r[5], r[4], c.pop, 0, '', iso)
  } else if (r[6] === 'A' && r[7] === 'ADM1') {
    const name = states.get(`${cc}.${r[10]}`) ?? r[1]
    add(r[0], name, [r[2], r[1], ...otherNames(r[3])], r[5], r[4], pop, 1, country?.name ?? '', cc)
  } else if (r[6] === 'P' && !DROP.has(r[7]) && (pop >= 500 || SEATS.has(r[7]))) {
    const where = [states.get(`${cc}.${r[10]}`), country?.name].filter(Boolean).join(', ')
    add(r[0], r[1], [r[2], ...(pop >= ALIAS_FROM ? otherNames(r[3]) : [])], r[5], r[4], pop, 2, where, cc)
  }
}

mkdirSync('public/places', { recursive: true })
for (const [letter, s] of shards) {
  s.rows.sort((a, b) => b[4] - a[4] || a[0].localeCompare(b[0]))
  writeFileSync(`public/places/${letter}.json`, JSON.stringify({ regions: [...s.regions.keys()], rows: s.rows }))
}
// how many answers start with each letter: the hard computer uses it
const sizes = Object.fromEntries([...shards].map(([letter, s]) => [letter, s.rows.length]))
// challenge links carry the version: the same link must meet the same places
const version = Object.values(sizes).reduce((a, b) => a + b, 0).toString(36)
writeFileSync('public/places/meta.json', JSON.stringify({ version, sizes }))
writeFileSync('public/places/countries.json', JSON.stringify(info))
console.log(`countries ${counts[0]}, states ${counts[1]}, cities ${counts[2]}, files ${shards.size}`)
