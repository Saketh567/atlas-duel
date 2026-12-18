import { describe, expect, it } from 'vitest'
import type { Place } from '../src/game.ts'
import { decode, encode } from '../src/link.ts'
import { earned, type Countries } from '../src/progress.ts'
import { answer, blanks, miss, need, opening, OPENINGS, start } from '../src/session.ts'

const place = (id: number, name: string, lon = 0, lat = 0, pop = 2_000_000, cc = 'X'): Place => ({ id, name, key: name.toLowerCase(), kind: 2, lon, lat, pop, cc, where: '' })

describe('a game', () => {
  it('takes turns, scores only the player, and follows the letter', () => {
    let g = start('duel', 'easy', 1, place(1, 'India'))
    expect(need(g)).toBe('a')
    g = answer(g, place(2, 'Accra'), 20, 0)
    expect(g).toMatchObject({ turn: 1, score: [160, 0] })
    g = answer(g, place(3, 'Aden'), 30, 0)
    expect(g).toMatchObject({ turn: 0, score: [160, 0] })
  })
  it('ends when a side has lost three lives, with a bonus for beating the computer', () => {
    let g = start('duel', 'easy', 1, place(1, 'India'))
    g = miss(miss(g))
    expect(g).toMatchObject({ lives: [1, 3], over: false, turn: 0 })
    expect(miss(g)).toMatchObject({ over: true, winner: 1 })
    g = answer(start('duel', 'easy', 1, place(1, 'India')), place(2, 'Accra'), 0, 0)
    expect(miss(miss(miss(g)))).toMatchObject({ winner: 0, score: [600, 0] })
  })
  it('keeps its lives and score in learn mode', () => {
    const g = start('learn', 'easy', 1, place(1, 'India'))
    expect(miss(g).lives).toEqual([3, 3])
    expect(answer(g, place(2, 'Accra'), 20, 2).score).toEqual([0, 0])
  })
  it('never lets the computer draw a blank while learning', () => {
    const opening = place(1, 'India')
    const chain = (mode: 'duel' | 'learn', seed: number) => {
      let g = start(mode, 'easy', seed, opening)
      for (let i = 2; i < 6; i++) g = answer(g, place(i, `P${i}a`), 20, 0)
      return g
    }
    const seeds = [...Array(200).keys()]
    expect(seeds.some((s) => blanks(chain('duel', s)))).toBe(true)
    expect(seeds.some((s) => blanks(chain('learn', s)))).toBe(false)
  })
  it('carries a challenge through a link and rejects anything else', () => {
    const c = { d: 'abc', l: 'hard' as const, s: 42, n: 'Åsa', t: 900, m: [['Ålborg', 5]] as [string, number][] }
    expect(decode(encode(c))).toEqual(c)
    expect(decode('nonsense')).toBeUndefined()
    expect(decode(btoa('[1,"a",0,1,"x",1,[[1,2]]]'))).toBeUndefined()
  })
  it('gives awards for what was played', () => {
    const countries: Countries = {}
    let g = start('two', 'easy', 1, place(1, 'India', 80, 20))
    g = answer(g, place(2, 'Aaa', -100, -20, 500), 28, 0)
    expect(earned(g, countries)).toEqual(['haul', 'rare'])
  })
})

describe('openings', () => {
  it('gives every seed an opening, even a bad one from a link or an address', () => {
    for (const seed of [0, 15, 16, 20261217, -1, -17, 1e21, NaN, Infinity]) expect(OPENINGS).toContain(opening(seed))
    expect(opening(0)).toBe('India')
  })
})
