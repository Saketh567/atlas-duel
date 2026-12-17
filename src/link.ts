/** A challenge link: everything needed to replay the same game, after the # so no server ever sees it. */
import type { Level } from './game.ts'

export type Challenge = {
  d: string // data version
  l: Level
  s: number // seed
  n: string // who sent it
  t: number // their score
  m: [string, number][] // their answers: the name said and the place id
}

export function encode(c: Challenge): string {
  const bytes = new TextEncoder().encode(JSON.stringify([1, c.d, c.l === 'hard' ? 1 : 0, c.s, c.n, c.t, c.m]))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Returns undefined for anything that is not a well-formed link: it comes from outside. */
export function decode(text: string): Challenge | undefined {
  try {
    const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
    const [v, d, hard, s, n, t, m] = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))))
    const moves = Array.isArray(m) && m.length <= 500 && m.every((x) => Array.isArray(x) && typeof x[0] === 'string' && x[0].length <= 200 && Number.isInteger(x[1]))
    if (v !== 1 || typeof d !== 'string' || !Number.isInteger(s) || typeof n !== 'string' || !Number.isFinite(t) || !moves) return
    return { d, l: hard ? 'hard' : 'easy', s, n: n.slice(0, 24), t, m }
  } catch {
    return
  }
}
