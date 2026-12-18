/** One game from the opening place to the last life. Pure: the screen only shows it. */
import { distance, lastLetter, points, rand, stumbles, type Level, type Place, type Points } from './game.ts'

export type Mode = 'duel' | 'two' | 'learn' | 'daily'
export type Move = Place & { by: 0 | 1 | -1; points?: Points; seconds: number }
export type Game = { mode: Mode; level: Level; seed: number; chain: Move[]; turn: 0 | 1; lives: [number, number]; score: [number, number]; winner: -1 | 0 | 1; over: boolean }

export const LIVES = 3
export const SECONDS = 30

/** Places a game can open on: well known, with endings that are easy to follow. */
export const OPENINGS = ['India', 'Brazil', 'Japan', 'Egypt', 'Canada', 'Kenya', 'Peru', 'Spain', 'Nepal', 'Chile', 'Italy', 'Ghana', 'Poland', 'Iran', 'Cuba', 'Mongolia']

/** The opening place for a seed. Any number maps to one, since seeds also arrive in links and addresses. */
export const opening = (seed: number) => OPENINGS[Math.abs(seed | 0) % OPENINGS.length]

export const start = (mode: Mode, level: Level, seed: number, opening: Place): Game => ({
  mode, level, seed, chain: [{ ...opening, by: -1, seconds: 0 }], turn: 0, lives: [LIVES, LIVES], score: [0, 0], winner: -1, over: false,
})

export const need = (g: Game) => lastLetter(g.chain.at(-1)!.name)
export const used = (g: Game) => new Set<number | string>(g.chain.flatMap((m) => [m.id, m.key]))
export const computerTurn = (g: Game) => !g.over && g.turn === 1 && g.mode !== 'two'

/** A different random step for every turn, the same for everyone who plays the same answers. */
export const step = (g: Game) => g.chain.length * 8 + g.lives[1]
/** The computer draws a blank. Never while learning: nobody loses a life there, so it would repeat for ever. */
export const blanks = (g: Game) => g.mode !== 'learn' && stumbles(g.level, g.chain.length, rand(g.seed, step(g)))

export function answer(g: Game, place: Place, secondsLeft: number, hints: number): Game {
  if (g.over) return g
  const by = g.turn
  // learning is not scored, and neither is the computer
  const scored = g.mode !== 'learn' && !computerTurn(g)
  const p = scored ? points(place.pop, secondsLeft, distance(g.chain.at(-1)!, place), hints) : undefined
  const score: [number, number] = [...g.score]
  score[by] += p?.total ?? 0
  return { ...g, chain: [...g.chain, { ...place, by, points: p, seconds: Math.round(SECONDS - secondsLeft) }], score, turn: by === 0 ? 1 : 0 }
}

/** A timeout or a pass. The same letter stays for the same player, until the lives run out. */
export function miss(g: Game): Game {
  if (g.over) return g
  const lives: [number, number] = [...g.lives]
  if (g.mode !== 'learn') lives[g.turn]--
  if (lives[g.turn] > 0) return { ...g, lives }
  const winner = g.turn === 0 ? 1 : 0
  const score: [number, number] = [...g.score]
  if (winner === 0) score[0] += 500
  return { ...g, lives, score, winner, over: true }
}

export const finish = (g: Game): Game => ({ ...g, over: true })
