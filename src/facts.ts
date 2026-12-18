/**
 * What a place card says beyond the game's own data: a photo, what the place is known for and one fact.
 * Wikidata knows most places' GeoNames ids. Where it does not, an article must have the name and lie at the place,
 * so a namesake elsewhere is never shown.
 */
import { distance, key, type Place } from './game.ts'

export type About = { knownFor?: string; fact?: string; article: string; voyage?: string; photo?: { src: string; page: string } }
type Source = { wiki: string[]; voyage: string[]; description?: string; article: string; voyageUrl?: string; photo?: About['photo'] }

/** Flags, maps and badges are what articles often lead with: not a photo of the place. */
export const isPhoto = (file: string) => /\.jpe?g$/i.test(file) && !/flag|map|locator|location|coat|emblem|seal|logo|orthographic|montage_of_flags/i.test(file)

/** Photos load only from Wikimedia's own image hosts, whatever a reply says: the address ends up in an <img>. */
export function imageUrl(src: string): string | undefined {
  try {
    const url = new URL(src, 'https://en.wikipedia.org')
    return url.protocol === 'https:' && /^(upload|thumb)\.wikimedia\.org$/.test(url.hostname) ? url.href : undefined
  } catch {
    return
  }
}

/** Whole sentences of a readable length, without the bracketed pronunciations and dates. */
export function sentences(text: string): string[] {
  let clean = text
  // brackets can nest, so strip from the inside out
  for (let before = ''; before !== clean; ) { before = clean; clean = clean.replace(/\s*\([^()]*\)/g, '') }
  const parts = new Intl.Segmenter('en', { granularity: 'sentence' }).segment(clean.replace(/\s+/g, ' '))
  return [...parts].map((p) => p.segment.trim()).filter((s) => s.length >= 40 && s.length <= 240 && /[.!?]$/.test(s) && !/\b(St|Mt|Dr|Fr|ca|approx|No)\.$/.test(s))
}

// what people go there for comes first; "home to" and the like are weaker signs
const FAMOUS = /\b(known (for|as)|famous|renowned|celebrated|noted for|nicknamed)\b/i
const NOTABLE = /\b(home to|popular|landmark|heritage|attraction|destination|capital)\b/i
/** Head counts make dull reading, and the card shows the population already. */
const COUNTING = /\b(census|population|inhabitants|people|residents)\b/i

/** The travel guide first, since it says why people go; then the encyclopedia; then the one-line description. */
export function knownFor(wiki: string[], voyage: string[], description?: string): string | undefined {
  // a sentence that leans on the one before it makes no sense on its own
  const alone = (list: string[]) => list.filter((s) => !COUNTING.test(s) && !/^(It|Its|This|These|They|Noted|Also|However|He|She)\b/.test(s))
  const best = (list: string[]) => list.find((s) => FAMOUS.test(s)) ?? list.find((s) => NOTABLE.test(s))
  const guide = alone(voyage)
  return best(guide) ?? guide[0] ?? best(alone(wiki)) ?? (description && description[0].toUpperCase() + description.slice(1))
}

/** Any sentence after the opening definition that the card is not already showing, head counts only if nothing else. */
export function oneFact(wiki: string[], shown: string | undefined, random: number): string | undefined {
  const rest = wiki.slice(1).filter((s) => s !== shown)
  const lively = rest.filter((s) => !COUNTING.test(s))
  const pool = lively.length ? lively : rest
  return pool[Math.floor(random * pool.length)]
}

type Found = { title: string; index: number; coordinates?: { lat: number; lon: number }[]; pageprops?: { wikibase_item?: string } }
/** Of search results, the one carrying the place's name and lying at it. */
export function sameplace(place: Pick<Place, 'name' | 'kind' | 'lon' | 'lat'>, found: Found[]): Found | undefined {
  const name = key(place.name)
  // a state's point can be far from its article's point
  const reach = place.kind === 2 ? 40 : 300
  return [...found].sort((a, b) => a.index - b.index).find((f) => {
    const title = key(f.title.split(/,| \(/)[0])
    const at = f.coordinates?.[0]
    return !!at && (title === name || title.startsWith(`${name} `)) && distance(place, at) <= reach
  })
}

async function json(url: string) {
  const r = await fetch(url, { referrerPolicy: 'no-referrer' })
  if (!r.ok) throw new Error(String(r.status))
  return r.json()
}
const api = (host: string, params: Record<string, string>) => json(`https://${host}/w/api.php?${new URLSearchParams({ ...params, format: 'json', origin: '*' })}`)
const page = async (host: string, title: string) => {
  const reply = await api(host, { action: 'query', prop: 'extracts|pageimages', exintro: '1', explaintext: '1', piprop: 'thumbnail|name', pithumbsize: '640', titles: title })
  return Object.values(reply.query.pages)[0] as { extract?: string; pageimage?: string; thumbnail?: { source: string } }
}
const address = (host: string, title: string) => `https://${host}/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`

/** The Wikidata item for a place: by its GeoNames id, or else the article with that name at that spot. */
async function itemFor(place: Place): Promise<string | undefined> {
  const byId = await api('www.wikidata.org', { action: 'query', list: 'search', srsearch: `haswbstatement:P1566=${place.id}` })
  if (byId.query.search[0]) return byId.query.search[0].title
  const byName = await api('en.wikipedia.org', { action: 'query', generator: 'search', gsrsearch: `${place.main ?? place.name} ${place.where}`, gsrlimit: '8', prop: 'coordinates|pageprops', colimit: 'max', ppprop: 'wikibase_item' })
  return sameplace({ ...place, name: place.main ?? place.name }, Object.values(byName.query?.pages ?? {}))?.pageprops?.wikibase_item
}

async function source(place: Place): Promise<Source | undefined> {
  const item = await itemFor(place)
  if (!item) return
  const reply = await api('www.wikidata.org', { action: 'wbgetentities', ids: item, props: 'sitelinks|descriptions', sitefilter: 'enwiki|enwikivoyage', languages: 'en' })
  const entity = reply.entities[item]
  const title: string | undefined = entity.sitelinks?.enwiki?.title
  const guide: string | undefined = entity.sitelinks?.enwikivoyage?.title
  if (!title) return
  const [wiki, voyage] = await Promise.all([page('en.wikipedia.org', title), guide ? page('en.wikivoyage.org', guide).catch(() => undefined) : undefined])

  let photo: About['photo']
  for (const [host, p] of [['en.wikivoyage.org', voyage], ['en.wikipedia.org', wiki]] as const) {
    const src = p?.pageimage && isPhoto(p.pageimage) ? imageUrl(p.thumbnail?.source ?? '') : undefined
    if (!photo && src) photo = { src, page: address(host, `File:${p!.pageimage}`) }
  }
  if (!photo) {
    // the article leads with a flag or a map: take the first real photo further down
    const media = await json(`https://en.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(title.replace(/ /g, '_'))}`).catch(() => undefined)
    const next = media?.items?.find((m: { type: string; title: string; srcset?: { src: string }[] }) => m.type === 'image' && isPhoto(m.title) && imageUrl(m.srcset?.[0]?.src ?? ''))
    if (next) photo = { src: imageUrl(next.srcset[0].src)!, page: address('en.wikipedia.org', next.title) }
  }
  return {
    wiki: sentences(wiki.extract ?? ''),
    voyage: sentences(voyage?.extract ?? ''),
    description: entity.descriptions?.en?.value,
    article: address('en.wikipedia.org', title),
    voyageUrl: guide && address('en.wikivoyage.org', guide),
    photo,
  }
}

const seen = new Map<number, Promise<Source | undefined>>()
/** Undefined when there is no article. The fact is picked anew every time. */
export async function about(place: Place, random = Math.random()): Promise<About | undefined> {
  let s = seen.get(place.id)
  if (!s) {
    s = source(place)
    s.catch(() => seen.delete(place.id))
    seen.set(place.id, s)
  }
  const data = await s
  if (!data) return
  const known = knownFor(data.wiki, data.voyage, data.description)
  return { knownFor: known, fact: oneFact(data.wiki, known, random), article: data.article, voyage: data.voyageUrl, photo: data.photo }
}
