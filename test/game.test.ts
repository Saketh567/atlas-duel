import { describe, expect, it } from 'vitest'
import { arc, computerPick, judge, key, lastLetter, matching, nearly, points, rand, readLetter, routeKm, type Row } from '../src/game.ts'

const rows: Row[] = [
  ['Mexico', 0, -102, 23, 126_000_000, 0, 1],
  ['Mumbai', 2, 72.8, 19, 12_000_000, 0, 2],
  ['Bombay', 2, 72.8, 19, 12_000_000, 0, 2, 'Mumbai'],
  ['Madrid', 2, -3.7, 40.4, 3_000_000, 0, 3],
  ['Mopti State', 1, -4, 14, 2_000_000, 0, 9],
  ['Madrid', 2, -74, 4.7, 70_000, 0, 4],
]
const m = readLetter({ regions: ['ES|Spain'], rows })

describe('rules', () => {
  it('reads names loosely and finds the next letter', () => {
    expect(key(' Saint-Étienne ')).toBe('saint etienne')
    expect(lastLetter('Ivry-sur-Seine 2')).toBe('e')
    expect(m.list[0]).toMatchObject({ cc: 'ES', where: 'Spain' })
  })
  it('judges an answer', () => {
    expect(judge(m, 'mumbai', 'm', new Set())).toMatchObject({ id: 2 })
    expect(judge(m, 'Bombay', '', new Set())).toMatchObject({ id: 2, main: 'Mumbai' })
    expect(judge(m, 'Bombay', '', new Set([2]))).toBe('used') // the same city under its other name
    expect(judge(m, 'Mumbai', 'a', new Set())).toBe('letter')
    expect(judge(m, 'Mzzz', 'm', new Set())).toBe('unknown')
    expect(judge(m, 'madrid', 'm', new Set())).toMatchObject({ id: 3 }) // the bigger one
    expect(judge(m, 'madrid', 'm', new Set([3, 'madrid']))).toBe('used') // a name is said once
  })
  it('forgives one slip in a long name and counts what could follow', () => {
    for (const slip of ['Mumbay', 'Mumbbai', 'Mubmai']) expect(nearly(m, slip, new Set())?.name).toBe('Mumbai')
    expect(nearly(m, 'Mumyyy', new Set())).toBeUndefined()
    expect(nearly(m, 'Mumba', new Set())).toBeUndefined() // too short to guess at
    expect(matching(m, 'ma', new Set())).toBe(2)
  })
  it('has the computer say familiar unused names, and hard leaves the fewest choices', () => {
    expect(computerPick(m, new Set([1]), 'easy', {}, 0)?.name).toBe('Mumbai')
    expect(computerPick(m, new Set([1, 2]), 'easy', {}, 0)?.name).toBe('Madrid') // never "Mopti State"
    expect(computerPick(m, new Set(), 'hard', { o: 5, i: 900, d: 50 }, 0)?.name).toBe('Mexico')
    expect(computerPick(m, new Set([1, 2, 3, 4]), 'easy', {}, 0)).toBeUndefined()
  })
  it('scores smaller, quicker and farther answers higher', () => {
    expect(points(5_000_000, 0, 0, 0).total).toBe(100)
    expect(points(5_000, 10, 4_000, 0)).toMatchObject({ rare: 100, fast: 30, far: 40, total: 270 })
    expect(points(5_000_000, 0, 0, 3).total).toBe(10) // three hints cost 150, never below 10
  })
  it('repeats its random numbers for a seed', () => {
    expect(rand(7, 3)).toBe(rand(7, 3))
    expect(rand(7, 3)).not.toBe(rand(7, 4))
  })
  it('draws the short way over the date line and measures it', () => {
    expect(arc([170, 0], [-170, 0], 4).map((p) => Math.round(p[0]))).toEqual([170, 175, 180, 185, 190])
    expect(routeKm([{ lon: 0, lat: 0 }, { lon: 0, lat: 90 }])).toBe(10008)
  })
})
