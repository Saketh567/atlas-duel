/** Loads the place files on demand, once each. */
import { readLetter, type Letter } from './game.ts'
import type { Countries } from './progress.ts'

const files = new Map<string, Promise<unknown>>()
function file<T>(name: string, read: (json: never) => T): Promise<T> {
  let f = files.get(name) as Promise<T> | undefined
  if (!f) {
    f = fetch(`./places/${name}.json`).then(async (r) => {
      if (!r.ok) throw new Error(String(r.status))
      return read((await r.json()) as never)
    })
    f.catch(() => files.delete(name))
    files.set(name, f)
  }
  return f
}
export const letterFile = (l: string): Promise<Letter> => file(l, readLetter)
export const meta = () => file('meta', (j: { version: string; sizes: Record<string, number> }) => j)
export const countryFile = () => file('countries', (j: Countries) => j)
