/** Look-up search over the places: forgiving, and pure so it can be tested without a browser. */
import { key, type Place } from './game.ts'

type Hit = { place: Place; also?: string }

/** Short forms the gazetteer does not carry, spelled without spaces or dots. */
const SHORT = new Map([
  ['usa', 'united states'],
  ['us', 'united states'],
  ['uk', 'united kingdom'],
  ['uae', 'united arab emirates'],
  ['drc', 'democratic republic of the congo'],
])

/**
 * Each typed word must start some word of the name, so "york" finds New York.
 * Exact names rank first, then names that begin with the query, then the rest, then odd spellings that only begin with it;
 * larger places first within a rank. A spelling like "Holland" finds its place once, under the main name.
 */
export function search(lists: readonly (readonly Place[])[], query: string, limit = 12): Hit[] {
  const q = key(query)
  if (!q) return []
  const words = q.split(' ')
  const inside = words.map((w) => ` ${w}`)
  const pinned = SHORT.get(q.replace(/ /g, ''))
  const best = new Map<number, { place: Place; tier: number; also?: string }>()

  for (const list of lists) {
    for (const p of list) {
      const k = p.key
      let tier: number
      if (pinned && k === pinned && !p.main) tier = -1
      else if (k === q) tier = 0
      // another spelling that merely begins with the query ranks after real names: the data holds odd translations
      else if (k.startsWith(q)) tier = p.main ? 3 : 1
      // other spellings count from their first letter only, e.g. "USA nutome" is not a place that has an N in it
      else if (!p.main && words.every((w, i) => k.startsWith(w) || k.includes(inside[i]))) tier = 2
      else continue
      const now = best.get(p.id)
      // the same place can match under several spellings: keep the closest, and the main name over another spelling
      if (now && (now.tier < tier || (now.tier === tier && !(now.also && !p.main)))) continue
      const place = p.main ? { ...p, name: p.main, key: key(p.main), main: undefined } : p
      best.set(p.id, { place, tier, also: tier === -1 ? query.trim() : p.main ? p.name : undefined })
    }
  }

  return [...best.values()]
    .sort((a, b) => a.tier - b.tier || b.place.pop - a.place.pop || a.place.kind - b.place.kind || a.place.name.localeCompare(b.place.name))
    .slice(0, limit)
    .map(({ place, also }) => ({ place, also }))
}
