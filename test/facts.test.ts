import { describe, expect, it } from 'vitest'
import { imageUrl, isPhoto, knownFor, oneFact, sameplace, sentences } from '../src/facts.ts'

const wiki = [
  'Accra is the capital and largest city of Ghana, on the southern coast.',
  'The metropolitan area had a population of over two million in 2021.',
  'Accra is known for its busy markets and its Atlantic beaches.',
]

describe('place card text', () => {
  it('takes photos, not flags, maps or drawings', () => {
    expect(isPhoto('Delhi_red_fort_1.jpg')).toBe(true)
    for (const file of ['Flag_of_India.svg', 'India_(orthographic_projection).svg', 'Ghana_location_map.jpg', 'Coat_of_arms.jpg']) expect(isPhoto(file)).toBe(false)
  })
  it('loads photos only from Wikimedia', () => {
    expect(imageUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Red_Fort.jpg/640px-Red_Fort.jpg')).toContain('upload.wikimedia.org')
    // the address the pageimages API really returns today
    expect(imageUrl('https://thumb.wikimedia.org/wikipedia/en/thumb/4/41/Flag_of_India.svg/960px-Flag_of_India.svg.png?utm_source=en.wikipedia.org')).toContain('thumb.wikimedia.org')
    expect(imageUrl('//upload.wikimedia.org/wikipedia/commons/a.jpg')).toBe('https://upload.wikimedia.org/wikipedia/commons/a.jpg')
    for (const bad of ['https://evil.example/a.jpg', 'http://upload.wikimedia.org/a.jpg', 'javascript:alert(1)', 'data:image/svg+xml,<svg/>', 'https://upload.wikimedia.org.evil.example/a.jpg', 'https://thumb.wikimedia.org.evil.example/a.jpg', 'https://evilthumb.wikimedia.org/a.jpg', '']) expect(imageUrl(bad)).toBeUndefined()
  })
  it('cuts readable sentences and drops pronunciations', () => {
    expect(sentences('Accra ( ə-KRAH (local)) is the capital and largest city of Ghana. Short one.')).toEqual(['Accra is the capital and largest city of Ghana.'])
  })
  it('says what a place is known for, falling back to the description', () => {
    expect(knownFor(wiki, [])).toBe(wiki[2])
    expect(knownFor([], [], 'capital city of Ghana')).toBe('Capital city of Ghana')
    expect(knownFor([], [])).toBeUndefined()
  })
  it('does not pass a head count off as fame', () => {
    expect(knownFor(['In 2011, it was home to almost 350,000 people.'], [], 'city in Argentina')).toBe('City in Argentina')
  })
  it('accepts an article only when the name and the spot both fit', () => {
    const paris = { name: 'Paris', kind: 2 as const, lon: 2.35, lat: 48.85 }
    const texas = { title: 'Paris, Texas', index: 1, coordinates: [{ lat: 33.66, lon: -95.55 }] }
    const france = { title: 'Paris', index: 2, coordinates: [{ lat: 48.857, lon: 2.352 }] }
    const tower = { title: 'Eiffel Tower', index: 0, coordinates: [{ lat: 48.858, lon: 2.294 }] }
    expect(sameplace(paris, [texas, tower, france])?.title).toBe('Paris')
    expect(sameplace(paris, [texas, tower])).toBeUndefined()
  })
  it('picks a fact that is neither the definition nor already shown', () => {
    expect(oneFact(wiki, wiki[2], 0.99)).toBe(wiki[1])
    expect(oneFact(wiki.slice(0, 1), undefined, 0)).toBeUndefined()
  })
})
