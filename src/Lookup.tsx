import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { letterFile } from './data.ts'
import { key, type Letter, type Place } from './game.ts'
import { KIND, people } from './PlaceCard.tsx'
import { search } from './search.ts'

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'
// the typings ask for a datalist whenever the role is combobox; this list is our own, so the role is set here
const COMBOBOX = { role: 'combobox' } as Record<string, string>
const EXAMPLES = ['USA', 'Holland', 'new y', 'sao paulo']

/**
 * The look-up tab: type a letter or a few words, see the matching places, pick one.
 * Each letter's file is fetched as it is needed, and the rest follow quietly, so the first letter answers at once
 * and words inside names are found once everything has arrived.
 */
export function Lookup({ query, setQuery, picked, onPick }: { query: string; setQuery: (q: string) => void; picked?: number; onPick: (p: Place) => void }) {
  const loaded = useRef(new Map<string, Letter>())
  const [loads, setLoads] = useState(0)
  const [failed, setFailed] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  const add = (l: string, data: Letter) => {
    if (loaded.current.has(l)) return
    loaded.current.set(l, data)
    setLoads(loaded.current.size)
  }
  const fetchLetter = (l: string) => letterFile(l).then((data) => add(l, data), () => setFailed(true))

  // the rest of the alphabet, three files at a time
  useEffect(() => {
    let dead = false
    const queue = [...LETTERS]
    const worker = async () => {
      for (let l = queue.shift(); l && !dead; l = queue.shift()) await fetchLetter(l)
    }
    void Promise.all([worker(), worker(), worker()])
    return () => { dead = true }
  }, [])

  // what was typed comes first
  useEffect(() => {
    for (const l of new Set(key(query).split(' ').map((w) => w[0]))) if (l && /[a-z]/.test(l) && !loaded.current.has(l)) void fetchLetter(l)
  }, [query])

  useEffect(() => {
    if (matchMedia('(pointer: fine)').matches) input.current?.focus()
  }, [])

  const hits = useMemo(() => search([...loaded.current.values()].map((l) => l.list), query), [query, loads])
  const waiting = !!key(query) && !hits.length && loads < LETTERS.length && !failed
  const at = Math.min(active, Math.max(hits.length - 1, 0))

  useEffect(() => { document.getElementById(`hit-${at}`)?.scrollIntoView({ block: 'nearest' }) }, [at, hits])

  const type = (text: string) => { setQuery(text); setActive(0) }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (hits.length) setActive((at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length)
    } else if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault()
      if (hits[at]) onPick(hits[at].place)
    } else if (e.key === 'Escape' && query) {
      e.preventDefault()
      type('')
    }
  }

  return (
    <div class="look">
      <div class="search">
        <input ref={input} type="search" {...COMBOBOX} aria-label="Look up a place" aria-autocomplete="list" aria-expanded={hits.length > 0} aria-controls="hits" aria-activedescendant={hits.length ? `hit-${at}` : undefined}
          value={query} onInput={(e) => type((e.target as HTMLInputElement).value)} onKeyDown={keys} placeholder="Type a place…" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck={false} enterkeyhint="go" />
      </div>
      <p class="small status" role="status">
        {!key(query) ? 'Type a letter or a few words. Accents, capitals and other names like USA or Holland all work.'
          : hits.length ? `${hits.length} best match${hits.length === 1 ? '' : 'es'}${loads < LETTERS.length && !failed ? ', still loading more places…' : ''}`
          : waiting ? 'Loading places…' : failed ? 'Could not load the places. Check your connection and reload.' : `Nothing matches “${query.trim()}”.`}
      </p>
      {!key(query) && (
        <div class="row examples" aria-label="Examples">
          {EXAMPLES.map((e) => <button type="button" key={e} onClick={() => { type(e); input.current?.focus() }}>{e}</button>)}
        </div>
      )}
      <ul class="hits" id="hits" role="listbox" aria-label="Matching places" hidden={!hits.length}>
        {hits.map(({ place, also }, i) => (
          <li key={place.id} id={`hit-${i}`} role="option" aria-selected={i === at} class={place.id === picked ? 'picked' : ''}
            onMouseDown={(e) => e.preventDefault()} onMouseMove={() => i !== at && setActive(i)} onClick={() => onPick(place)}>
            <b>{place.name}</b>
            <em>{place.pop ? people.format(place.pop) : ''}</em>
            <span>{[also && `also called ${also}`, KIND[place.kind], place.where].filter(Boolean).join(' · ')}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
