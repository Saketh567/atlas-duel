/** What is kept on this device: the record, the passport of countries, the awards and the daily result. */
import { distance } from './game.ts'
import type { Game, Move } from './session.ts'

/** name, continent, longitude, latitude, capital */
export type Countries = Record<string, [string, string, number, number, string]>
export const CONTINENTS: Record<string, string> = { AF: 'Africa', AS: 'Asia', EU: 'Europe', NA: 'North America', SA: 'South America', OC: 'Oceania', AN: 'Antarctica' }

export const AWARDS = [
  { id: 'six', name: 'Six continents', how: 'Reach six continents in one game' },
  { id: 'world', name: 'Round the world', how: 'Your route circles the globe' },
  { id: 'haul', name: 'Long haul', how: 'One jump of more than 12,000 km' },
  { id: 'capitals', name: 'Capital run', how: 'Three capitals in a row' },
  { id: 'rare', name: 'Off the map', how: 'Name a place with under 10,000 people' },
  { id: 'quick', name: 'Quick tongue', how: 'Five answers in under 8 seconds each' },
  { id: 'fifteen', name: 'Marathon', how: 'Give 15 answers in one game' },
] as const

/** The awards this game has earned so far. */
export function earned(g: Game, countries: Countries): string[] {
  const mine = g.chain.filter((m) => m.by === 0 || (g.mode === 'two' && m.by === 1))
  const out: string[] = []
  if (new Set(mine.map((m) => countries[m.cc]?.[1]).filter(Boolean)).size >= 6) out.push('six')
  const turned = g.chain.slice(1).reduce((sum, m, i) => sum + ((((m.lon - g.chain[i].lon) % 360) + 540) % 360) - 180, 0)
  if (Math.abs(turned) >= 360) out.push('world')
  if (g.chain.some((m, i) => i && mine.includes(m) && distance(g.chain[i - 1], m) > 12_000)) out.push('haul')
  const capital = (m: Move) => m.kind === 2 && countries[m.cc]?.[4] === (m.main ?? m.name)
  if (mine.some((_, i) => i >= 2 && mine.slice(i - 2, i + 1).every(capital))) out.push('capitals')
  if (mine.some((m) => m.pop > 0 && m.pop < 10_000)) out.push('rare')
  if (mine.filter((m) => m.seconds < 8).length >= 5) out.push('quick')
  if (mine.length >= 15) out.push('fifteen')
  return out
}

export type Saved = { best: number; stamps: string[]; awards: string[]; daily?: { day: string; score: number; squares: string }; mute: boolean }
const empty: Saved = { best: 0, stamps: [], awards: [], mute: false }

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** What is stored can be edited by anyone with the page open, so each field is checked: a bad one would blank the screen. */
export function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem('atlas.v2') ?? '{}')
    const d = s.daily
    const daily = d && typeof d.day === 'string' && Number.isFinite(d.score) && typeof d.squares === 'string' ? { day: d.day, score: d.score, squares: d.squares } : undefined
    return { best: Number.isFinite(s.best) ? s.best : 0, stamps: strings(s.stamps), awards: strings(s.awards), mute: s.mute === true, daily }
  } catch {
    return empty
  }
}
export function save(s: Saved) {
  try { localStorage.setItem('atlas.v2', JSON.stringify(s)) } catch { /* storage blocked: progress lasts this visit */ }
}

export const today = (now = new Date()) => now.toISOString().slice(0, 10)
export const dailySeed = (day: string) => Number(day.replace(/-/g, ''))

/** One square per answer: how good it was. */
const grade = (total = 0) => (total >= 250 ? '🟪' : total >= 180 ? '🟦' : '🟩')
export const squares = (g: Game) => g.chain.filter((m) => m.by === 0).map((m) => grade(m.points?.total)).join('')
