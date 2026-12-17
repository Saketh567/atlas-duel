/** The rules of Atlas. Pure functions, also used by scripts/places.mjs. */
export type Kind = 0 | 1 | 2 // country, state, city
/** spelling, kind, lon, lat, population, region index, GeoNames id, main name when the spelling is another one */
export type Row = [string, Kind, number, number, number, number, number, string?]
export type Place = { id: number; name: string; key: string; main?: string; kind: Kind; lon: number; lat: number; pop: number; cc: string; where: string }
export type Letter = { list: Place[]; byKey: Map<string, Place[]> }

/** Lower case, no accents, punctuation read as a space: "Saint-Étienne" and "saint etienne" are the same answer. */
export const key = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** The letter the next answer has to start with. */
export const lastLetter = (name: string) => key(name).replace(/[^a-z]/g, '').slice(-1)

/** Indexes one data file. The file is most-populous-first, and both lookups keep that order. */
export function readLetter(data: { regions: string[]; rows: Row[] }): Letter {
  const regions = data.regions.map((r) => r.split('|'))
  const list = data.rows.map(([name, kind, lon, lat, pop, region, id, main]) => ({ id, name, key: key(name), main, kind, lon, lat, pop, cc: regions[region][0], where: regions[region][1] }))
  const byKey = new Map<string, Place[]>()
  for (const p of list) {
    const same = byKey.get(p.key)
    if (same) same.push(p)
    else byKey.set(p.key, [p])
  }
  return { list, byKey }
}

export type Refusal = 'letter' | 'unknown' | 'used'
/** What has been said: each place's id and the name it was said by. Neither may come up again. */
export type Used = ReadonlySet<number | string>

/** Is `typed` a good answer? `need` is '' on the first turn. A shared name means the biggest place with that name. */
export function judge(letter: Letter | undefined, typed: string, need: string, used: Used): Place | Refusal {
  const k = key(typed)
  if (need && k[0] !== need) return 'letter'
  const found = letter?.byKey.get(k)
  if (!found) return 'unknown'
  if (used.has(k)) return 'used'
  return found.find((p) => !used.has(p.id)) ?? 'used'
}

/** Within one typing slip: a letter added, dropped, changed, or two swapped. */
export function oneSlip(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}

/** "Did you mean …?" for longer names only: with short ones, one slip is usually another place. */
export function nearly(letter: Letter, typed: string, used: Used): Place | undefined {
  const k = key(typed)
  if (k.length < 6) return
  return letter.list.find((p) => !used.has(p.id) && !used.has(p.key) && oneSlip(k, p.key))
}

/** How many places could still follow from what is typed so far. */
export function matching(letter: Letter, typed: string, used: Used): number {
  const k = key(typed)
  const seen = new Set<number>()
  for (const p of letter.list) if (p.key.startsWith(k) && !used.has(p.id)) seen.add(p.id)
  return seen.size
}

export type Level = 'easy' | 'hard'

/** A repeatable random number in [0, 1) for a seed and a step, so a challenge link meets the same computer. */
export function rand(seed: number, step: number): number {
  let t = (seed + Math.imul(step + 1, 0x6d2b79f5)) | 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// official long forms make poor answers from a computer ("Abidjan Autonomous District")
const OFFICIAL = /\b(province|state|district|region|governorate|prefecture|county|oblast|department|autonomous|territory|municipality|voivodeship|republic|division|canton|krai)\b|\b(sheng|shi)$/

/** Can this be said by the computer: a main name, well known, and not an official long form. */
export const familiar = (p: Place, level: Level) => !p.main && !!lastLetter(p.name) && !OFFICIAL.test(p.key) && (p.kind === 0 || p.pop >= (level === 'easy' ? 300_000 : 50_000))

/**
 * The computer's answer. Easy names a well-known place. Hard looks further and picks an ending
 * that leaves you the fewest places (`choices` says how many start with each letter).
 */
export function computerPick(letter: Letter, used: Used, level: Level, choices: Record<string, number>, random: number): Place | undefined {
  const pool: Place[] = []
  const size = level === 'easy' ? 80 : 250
  for (const p of letter.list) {
    if (!familiar(p, level) || used.has(p.id) || used.has(p.key)) continue
    pool.push(p)
    if (pool.length === size) break
  }
  if (level === 'hard') {
    const left = (p: Place) => choices[lastLetter(p.name)] ?? 0
    pool.sort((a, b) => left(a) - left(b))
    pool.length = Math.min(pool.length, 5)
  }
  return pool[Math.floor(random * pool.length)]
}

/** How often the computer draws a blank and loses a life. Without this it could never be beaten. */
export const stumbles = (level: Level, moves: number, random: number) => moves >= 4 && random < (level === 'easy' ? 0.12 : 0.04)

export type Points = { base: number; rare: number; fast: number; far: number; hint: number; total: number }
export const HINT_COST = [0, 25, 50, 75]

/** Smaller places, quicker answers and longer jumps are worth more. `hints` is how many were opened. */
export function points(pop: number, secondsLeft: number, km: number, hints: number): Points {
  const base = 100
  const rare = !pop || pop >= 1_000_000 ? 0 : pop >= 100_000 ? 30 : pop >= 10_000 ? 60 : 100
  const fast = Math.max(0, Math.round(secondsLeft)) * 3
  const far = Math.min(150, Math.round(km / 100))
  const hint = HINT_COST.slice(0, hints + 1).reduce((a, b) => a + b, 0)
  return { base, rare, fast, far, hint, total: Math.max(10, base + rare + fast + far - hint) }
}

type Point = [number, number]
const rad = Math.PI / 180

/** The shortest path over the globe, with longitudes kept continuous across the date line. */
export function arc(a: Point, b: Point, steps = 48): Point[] {
  const vec = ([lon, lat]: Point) => [Math.cos(lat * rad) * Math.cos(lon * rad), Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad)]
  const u = vec(a)
  const v = vec(b)
  const angle = Math.acos(Math.min(1, Math.max(-1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2])))
  if (angle < 1e-6) return [a, b]
  const out: Point[] = []
  let prev = a[0]
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const p = u.map((x, j) => (Math.sin((1 - t) * angle) * x + Math.sin(t * angle) * v[j]) / Math.sin(angle))
    let lon = Math.atan2(p[1], p[0]) / rad
    lon += 360 * Math.round((prev - lon) / 360)
    prev = lon
    out.push([lon, Math.atan2(p[2], Math.hypot(p[0], p[1])) / rad])
  }
  return out
}

type At = { lon: number; lat: number }
/** Great-circle distance in kilometres. */
export function distance(a: At, b: At): number {
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}
export const routeKm = (places: At[]) => Math.round(places.slice(1).reduce((km, p, i) => km + distance(places[i], p), 0))
