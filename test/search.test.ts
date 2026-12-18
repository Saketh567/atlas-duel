import { describe, expect, it } from 'vitest'
import { readLetter, type Row } from '../src/game.ts'
import { search } from '../src/search.ts'

// spelling, kind, lon, lat, population, region, id, main name when the spelling is another one
const rows: Row[] = [
  ['United States', 0, -98, 39, 341_000_000, 0, 1],
  ['America', 0, -98, 39, 341_000_000, 0, 1, 'United States'],
  ['USA nutome', 0, -98, 39, 341_000_000, 0, 1, 'United States'],
  ['The Netherlands', 0, 5, 52, 18_000_000, 1, 2],
  ['Holland', 0, 5, 52, 18_000_000, 1, 2, 'The Netherlands'],
  ['New York', 1, -75, 43, 19_000_000, 0, 3],
  ['New York City', 2, -74, 40.7, 8_800_000, 0, 4],
  ['York', 2, -1, 54, 150_000, 2, 5],
  ['Yorkshire', 1, -1, 54, 5_000_000, 2, 6],
  ['São Paulo', 2, -46, -23, 12_000_000, 3, 7],
  ['Zürich', 2, 8.5, 47.4, 400_000, 4, 8],
  ['Saint-Étienne', 2, 4.4, 45.4, 170_000, 5, 9],
  ['Newark', 2, -74, 40.7, 300_000, 0, 10],
  ['New York-fylki', 1, -75, 43, 19_000_000, 0, 3, 'New York'],
  ['Jakarta', 2, 106.8, -6.2, 8_500_000, 0, 11],
  ['New York Van Java', 2, 106.8, -6.2, 8_500_000, 0, 11, 'Jakarta'],
]
const regions = ['US|New York, United States', 'NL|Netherlands', 'GB|England, United Kingdom', 'BR|São Paulo, Brazil', 'CH|Zürich, Switzerland', 'FR|Auvergne, France']
const lists = [readLetter({ regions, rows }).list]
const names = (q: string, limit?: number) => search(lists, q, limit).map((h) => h.place.name)

describe('look-up search', () => {
  it('answers from the first letter, most populous first', () => {
    expect(names('n')).toEqual(['New York', 'New York City', 'Newark', 'The Netherlands', 'Jakarta'])
    expect(names('')).toEqual([])
  })
  it('ignores accents and case', () => {
    expect(names('SAO pa')).toEqual(['São Paulo'])
    expect(names('zurich')).toEqual(['Zürich'])
    expect(names('saint etienne')).toEqual(['Saint-Étienne'])
  })
  it('matches the start of any word, in any order', () => {
    expect(names('york')).toEqual(expect.arrayContaining(['New York', 'New York City', 'Yorkshire', 'York']))
    expect(names('city new')).toEqual(['New York City'])
    expect(names('ork')).toEqual([]) // the start of a word, not the middle of one
  })
  it('puts an exact name first, then names that begin with it', () => {
    expect(names('york')[0]).toBe('York')
    expect(names('new york')).toEqual(['New York', 'New York City', 'Jakarta'])
  })
  it('accepts other spellings and short forms, showing each place once under its main name', () => {
    expect(search(lists, 'holland')).toEqual([{ place: expect.objectContaining({ name: 'The Netherlands', id: 2 }), also: 'Holland' }])
    expect(search(lists, 'usa')[0]).toEqual({ place: expect.objectContaining({ name: 'United States' }), also: 'usa' })
    expect(names('usa')).toEqual(['United States'])
    expect(names('u.s.a.')[0]).toBe('United States')
    expect(names('america')).toEqual(['United States'])
  })
  it('ranks another spelling that only begins with the query after the real names, and never labels a place with its own name', () => {
    const found = search(lists, 'new y')
    expect(found.at(-1)).toEqual({ place: expect.objectContaining({ name: 'Jakarta' }), also: 'New York Van Java' })
    expect(found[0]).toEqual({ place: expect.objectContaining({ name: 'New York' }), also: undefined })
  })
  it('shows the main name without a note when it matches itself', () => {
    expect(search(lists, 'united')[0]).toEqual({ place: expect.objectContaining({ name: 'United States' }), also: undefined })
  })
  it('treats typed words like "constructor" as plain text', () => {
    expect(names('constructor')).toEqual([])
  })
  it('stops at the limit', () => {
    expect(names('n', 2)).toHaveLength(2)
  })
})
