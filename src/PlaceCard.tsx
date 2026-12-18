import { useEffect, useState } from 'preact/hooks'
import { about, type About } from './facts.ts'
import type { Place } from './game.ts'

export const KIND = ['Country', 'State', 'City']
export const people = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

export function PlaceCard({ place, from, onClose }: { place: Place; from?: string; onClose: () => void }) {
  // undefined while loading, null when there is no article, false when it could not be fetched
  const [data, setData] = useState<About | null | false>()
  const [more, setMore] = useState(false)
  const [broken, setBroken] = useState(false)
  const story = data || undefined

  useEffect(() => {
    let dead = false
    setData(undefined)
    setMore(false)
    setBroken(false)
    about(place).then((a) => !dead && setData(a ?? null), () => !dead && setData(false))
    return () => { dead = true }
  }, [place.id])

  return (
    <aside class={more ? 'card more' : 'card'} aria-label="Place">
      <button type="button" class="close" aria-label="Close" onClick={onClose}>×</button>
      {story?.photo && !broken && <img src={story.photo.src} alt={`Photo from ${place.name}`} referrerpolicy="no-referrer" onError={() => setBroken(true)} />}
      <div class="words">
        <h2>{place.name}</h2>
        <p class="meta">{[place.main && `now ${place.main}`, KIND[place.kind], place.where, place.pop ? `${people.format(place.pop)} people` : '', from].filter(Boolean).join(' · ')}</p>
        {data === undefined && <p class="meta">Looking it up…</p>}
        {data === null && <p class="meta">No story found for this one.</p>}
        {data === false && <p class="meta">Couldn’t load the story just now. Tap the pin to try again.</p>}
        {story?.knownFor && <><h3>Known for</h3><p>{story.knownFor}</p></>}
        {story?.fact && <><h3>Did you know</h3><p class="fact">{story.fact}</p></>}
        {story && (
          <p class="credit">
            <a href={story.article} target="_blank" rel="noreferrer">Wikipedia</a>
            {story.voyage && <> · <a href={story.voyage} target="_blank" rel="noreferrer">Wikivoyage</a></>}
            {' '}(CC BY-SA)
            {story.photo && !broken && <> · <a href={story.photo.page} target="_blank" rel="noreferrer">Photo credit</a></>}
          </p>
        )}
      </div>
      <button type="button" class="expand" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Less' : 'More'}</button>
    </aside>
  )
}
