import { afterEach, describe, expect, it, vi } from 'vitest'
import { load } from '../src/progress.ts'

const stored = (value: string | null) => vi.stubGlobal('localStorage', { getItem: () => value })
afterEach(() => vi.unstubAllGlobals())

describe('saved progress', () => {
  it('reads what the game saved', () => {
    stored(JSON.stringify({ best: 900, stamps: ['IN'], awards: ['rare'], mute: true, daily: { day: '2026-12-17', score: 500, squares: '🟩🟦' } }))
    expect(load()).toEqual({ best: 900, stamps: ['IN'], awards: ['rare'], mute: true, daily: { day: '2026-12-17', score: 500, squares: '🟩🟦' } })
  })
  it('starts clean when nothing, junk or a blocked store is there', () => {
    const clean = { best: 0, stamps: [], awards: [], mute: false, daily: undefined }
    for (const value of [null, 'not json', 'null', '7', '[]']) { stored(value); expect(load()).toEqual(clean) }
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked') } })
    expect(load()).toMatchObject({ best: 0, stamps: [] })
  })
  it('drops any field of the wrong shape instead of crashing the screen later', () => {
    stored(JSON.stringify({ best: 'lots', stamps: 'IN', awards: [1, 'six', null], mute: 'yes', daily: { day: 5 } }))
    expect(load()).toEqual({ best: 0, stamps: [], awards: ['six'], mute: false, daily: undefined })
  })
})
