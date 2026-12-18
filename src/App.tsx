import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { countryFile, letterFile, meta } from './data.ts'
import { computerPick, distance, judge, key, matching, nearly, rand, routeKm, type Letter, type Level, type Place } from './game.ts'
import { createGlobe, PLAYERS } from './globe.ts'
import { decode, encode, type Challenge } from './link.ts'
import { AWARDS, CONTINENTS, dailySeed, earned, load, save, squares, today, type Countries, type Saved } from './progress.ts'
import { Lookup } from './Lookup.tsx'
import { PlaceCard, people } from './PlaceCard.tsx'
import { answer, blanks, computerTurn, finish, LIVES, miss, need, opening, SECONDS, start, step as stepOf, used, type Game, type Mode } from './session.ts'
import { setMuted, sounds } from './sound.ts'

const HINTS = ['Hint: continent', 'Hint: country', 'Hint: first letters']
const number = (n: number) => n.toLocaleString('en')

const linkFromAddress = () => decode(new URLSearchParams(location.hash.slice(1)).get('c') ?? '')
/** ?seed=N fixes the opening and the computer (used by the tests). */
const freshSeed = () => Number(new URLSearchParams(location.search).get('seed') ?? Math.floor(Math.random() * 1e9))

async function openingPlace(seed: number): Promise<Place> {
  const name = opening(seed)
  const letter = await letterFile(key(name)[0])
  return letter.byKey.get(key(name))!.find((p) => p.kind === 0)!
}

/** A link holds only names and ids; the places themselves come from the data. */
async function ghostOf(c: Challenge): Promise<Place[]> {
  const places = await Promise.all(c.m.map(async ([name, id]) => {
    const k = key(name)
    return /^[a-z]/.test(k) ? (await letterFile(k[0])).byKey.get(k)?.find((p) => p.id === id) : undefined
  }))
  return places.filter((p): p is Place => !!p)
}

export function App() {
  const [game, setGame] = useState<Game | null>(null)
  const [letter, setLetter] = useState<{ l: string; data: Letter } | null>(null)
  const [countries, setCountries] = useState<Countries>({})
  const [challenge, setChallenge] = useState(linkFromAddress)
  const [ghost, setGhost] = useState<Place[]>([])
  const [saved, setSaved] = useState<Saved>(load)
  const [level, setLevel] = useState<Level>('easy')
  const [typed, setTyped] = useState('')
  const [note, setNote] = useState('')
  const [suggestion, setSuggestion] = useState('')
  const [hints, setHints] = useState(0)
  const [left, setLeft] = useState(SECONDS)
  const [pin, setPin] = useState(-1)
  const [name, setName] = useState('')
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState('')
  const [fresh, setFresh] = useState<string[]>([])
  const [mapFailed, setMapFailed] = useState(false)
  const [tab, setTab] = useState<'play' | 'look'>('play')
  const [looked, setLooked] = useState<Place | null>(null)
  const [query, setQuery] = useState('')
  // the globe's click handler is made once, so it reads the current tab from here
  const watching = useRef(tab)
  watching.current = tab
  const box = useRef<HTMLDivElement>(null)
  const globe = useRef<ReturnType<typeof createGlobe> | null>(null)
  const deadline = useRef(0)
  const form = useRef<HTMLFormElement>(null)
  const input = useRef<HTMLInputElement>(null)
  // bumped on every new game, so anything still loading for the old one is dropped
  const run = useRef(0)

  const wanted = game && !game.over ? need(game) : ''
  const ready = !!letter && letter.l === wanted
  const theirs = !!game && computerTurn(game)
  const names = game?.mode === 'two' ? ['Player 1', 'Player 2'] : ['You', 'Computer']
  const step = game ? stepOf(game) : 0
  const yours = game?.chain.filter((m) => m.by === 0) ?? []

  useEffect(() => {
    globe.current = createGlobe(box.current!, () => setMapFailed(true), (i) => watching.current === 'play' && setPin(i))
    countryFile().then(setCountries, () => {})
    setMuted(saved.mute)
    const changed = () => { const c = linkFromAddress(); if (c) { run.current++; setGame(null); setTab('play'); setChallenge(c) } }
    addEventListener('hashchange', changed)
    return () => { removeEventListener('hashchange', changed); globe.current?.remove() }
  }, [])

  useEffect(() => {
    if (!wanted) return
    let dead = false
    letterFile(wanted).then(
      (data) => !dead && setLetter({ l: wanted, data }),
      () => !dead && setNote('Could not load the places. Check your connection and reload.'),
    )
    return () => { dead = true }
  }, [wanted])

  useEffect(() => {
    if (tab === 'play') globe.current?.show(game?.chain ?? [])
    globe.current?.idle(tab === 'play' && (!game || theirs))
  }, [game?.chain.length, game?.seed, !game, theirs, tab])

  // a place picked in the look-up tab: the globe goes there (the card is drawn below)
  useEffect(() => {
    if (tab === 'look' && looked) globe.current?.focus({ ...looked, by: -1, seconds: 0 })
  }, [tab, looked])

  // the friend's route is revealed one answer ahead of yours, and all of it at the end
  useEffect(() => {
    const shown = game?.over ? ghost : ghost.slice(0, yours.length + 1)
    globe.current?.ghost(game && shown.length ? [game.chain[0], ...shown].map((p) => [p.lon, p.lat]) : [])
  }, [ghost, yours.length, !game, game?.over])

  // the clock: stopped while the places for the letter are still loading
  useEffect(() => {
    setHints(0)
    setLeft(SECONDS)
    globe.current?.glow(null)
    if (!game || game.over || theirs || !ready || game.mode === 'learn') return
    deadline.current = Date.now() + SECONDS * 1000
    let last = SECONDS
    let tick = Date.now()
    const id = setInterval(() => {
      // looking a place up stops the clock
      const now = Date.now()
      if (watching.current !== 'play') { deadline.current += now - tick; tick = now; return }
      tick = now
      const s = Math.max(0, Math.ceil((deadline.current - now) / 1000))
      if (s !== last && s > 0 && s <= 10) sounds.tick()
      last = s
      setLeft(s)
      if (s === 0) {
        clearInterval(id)
        lose(`Time! ${names[game.turn]} lost a life.`)
      }
    }, 200)
    return () => clearInterval(id)
  }, [game?.chain.length, game?.lives[0], game?.lives[1], game?.over, game?.seed, theirs, ready])

  useEffect(() => {
    if (!game || !theirs || !ready || tab !== 'play') return
    const mine = run.current
    const id = setTimeout(async () => {
      const { sizes } = await meta()
      if (mine !== run.current) return
      const pick = blanks(game) ? undefined : computerPick(letter!.data, used(game), game.level, sizes, rand(game.seed, step + 4))
      if (!pick && game.mode === 'learn') return setGame(finish(game))
      if (!pick) return lose('The computer drew a blank and lost a life.')
      sounds.accept(game.chain.length)
      setGame(answer(game, pick, SECONDS, 0))
    // long enough to see the card of your own place before the computer moves on
    }, 3500)
    return () => clearTimeout(id)
  }, [game, theirs, ready, tab])

  // every new stop the globe flies to gets its card; at the end the result takes over
  useEffect(() => { setPin(game && !game.over ? game.chain.length - 1 : -1) }, [game?.chain.length, game?.seed, !game, game?.over])

  useEffect(() => {
    if (!game?.over) return
    if (game.winner === 1 && game.mode !== 'two') sounds.lose()
    else sounds.win()
    if (game.mode === 'learn') return
    const got = earned(game, countries)
    setFresh(got.filter((a) => !saved.awards.includes(a)))
    const day = today()
    const next: Saved = {
      ...saved,
      best: game.mode === 'two' ? saved.best : Math.max(saved.best, game.score[0]),
      stamps: [...new Set([...saved.stamps, ...game.chain.filter((m) => m.by === 0 || (m.by === 1 && game.mode === 'two')).map((m) => m.cc)])],
      awards: [...new Set([...saved.awards, ...got])],
      // only the first try of the day counts
      daily: game.mode === 'daily' && saved.daily?.day !== day ? { day, score: game.score[0], squares: squares(game) } : saved.daily,
    }
    keep(next)
    globe.current?.replay()
  }, [game?.over])

  // with a mouse and keyboard, each new turn starts in the answer box
  useEffect(() => {
    if (matchMedia('(pointer: fine)').matches) input.current?.focus()
  }, [game?.chain.length, theirs])

  // follow the part of the screen that is really visible: phone keyboards cover the rest
  const ui = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const fit = () => {
      ui.current!.style.setProperty('--seen', `${view.height}px`)
      ui.current!.style.setProperty('--top', `${view.offsetTop}px`)
      ui.current!.classList.toggle('typing', view.scale <= 1.01 && view.height < window.innerHeight * 0.75)
      globe.current?.refit()
    }
    fit()
    view.addEventListener('resize', fit)
    view.addEventListener('scroll', fit)
    return () => { view.removeEventListener('resize', fit); view.removeEventListener('scroll', fit) }
  }, [])

  const keep = (next: Saved) => {
    setSaved(next)
    save(next)
  }
  const lose = (why: string) => {
    sounds.refuse()
    setNote(why)
    setSuggestion('')
    setGame((g) => (g ? miss(g) : g))
  }

  const begin = async (mode: Mode, lvl: Level, seed: number, c?: Challenge) => {
    const mine = ++run.current
    setNote(''); setTyped(''); setSuggestion(''); setPin(-1); setLink(''); setCopied(''); setFresh([]); setGhost([])
    try {
      const opening = await openingPlace(seed)
      if (mine !== run.current) return
      setGame(start(mode, lvl, seed, opening))
      sounds.accept(0)
      if (c) {
        const [places, info] = await Promise.all([ghostOf(c), meta()])
        if (mine !== run.current) return
        setGhost(places)
        if (info.version !== c.d) setNote('This link was made with older place data, so some answers may differ.')
      }
    } catch {
      setNote('Could not load the places. Check your connection and try again.')
    }
  }
  const home = () => {
    setTab('play')
    run.current++
    setGame(null)
    setChallenge(undefined)
    setGhost([])
    setNote('')
    history.replaceState(null, '', location.pathname + location.search)
  }

  const play = (text: string) => {
    if (!game || game.over || theirs || !ready || !key(text)) return
    const result = judge(letter!.data, text, wanted, used(game))
    if (typeof result === 'string') {
      sounds.refuse()
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) form.current?.animate({ transform: ['none', 'translateX(-7px)', 'translateX(7px)', 'none'] }, 300)
      const close = result === 'unknown' ? nearly(letter!.data, text, used(game)) : undefined
      setSuggestion(close?.name ?? '')
      setNote(result === 'letter' ? `It has to start with ${wanted.toUpperCase()}.` : result === 'used' ? 'That one has been said already.' : `I don't know a place called “${text.trim()}”.`)
      return
    }
    setNote(''); setTyped(''); setSuggestion('')
    sounds.accept(game.chain.length)
    setGame(answer(game, result, game.mode === 'learn' ? 0 : Math.max(0, (deadline.current - Date.now()) / 1000), hints))
  }

  // the answer the hints point at: a well-known place that would work
  const hintPlace = useMemo(() => {
    if (!game || !ready || theirs) return
    const spent = used(game)
    return computerPick(letter!.data, spent, 'easy', {}, rand(game.seed, step + 6)) ?? letter!.data.list.find((p) => !spent.has(p.id) && !spent.has(p.key))
  }, [game?.chain.length, ready, theirs])
  const hintText = hintPlace && [
    CONTINENTS[countries[hintPlace.cc]?.[1]],
    countries[hintPlace.cc]?.[0],
    `“${hintPlace.name.slice(0, 3)}…”`,
  ].slice(0, hints).filter(Boolean).join(' · ')
  const openHint = () => {
    setHints(hints + 1)
    const c = hintPlace && countries[hintPlace.cc]
    if (hints === 1 && c) globe.current?.glow([c[2], c[3]])
  }

  const count = useMemo(() => (ready && key(typed).startsWith(wanted) && typed ? matching(letter!.data, typed, used(game!)) : -1), [typed, ready])

  const share = () => {
    if (!game) return
    const c: Challenge = { d: '', l: game.level, s: game.seed, n: name.trim() || 'A friend', t: game.score[0], m: yours.map((m) => [m.name, m.id]) }
    void meta().then((info) => copy('Challenge link copied', `${location.origin}${location.pathname}#c=${encode({ ...c, d: info.version })}`, true))
  }
  const copy = (done: string, text: string, isLink = false) => {
    if (isLink) setLink(text)
    const failed = () => setCopied('Copy it from the box below')
    navigator.clipboard ? navigator.clipboard.writeText(text).then(() => setCopied(done), failed) : failed()
  }
  const mute = () => {
    const next = { ...saved, mute: !saved.mute }
    setMuted(next.mute)
    keep(next)
  }

  const km = game ? routeKm(game.chain) : 0
  const last = game?.chain.at(-1)
  const shown = tab === 'play' ? game?.chain[pin] : looked ?? undefined
  const rarest = yours.filter((m) => m.pop > 0 && m.pop < 1_000_000).sort((a, b) => a.pop - b.pop)[0]
  const longest = yours.reduce((max, m) => Math.max(max, distance(game!.chain[game!.chain.indexOf(m) - 1], m)), 0)
  const daily = saved.daily?.day === today() ? saved.daily : undefined

  return (
    <main>
      <div ref={box} class="globe" />
      <div ref={ui} class="ui">
      <section class={`panel${game && tab === 'play' ? '' : ' home'}`} aria-label="Game">
        <header>
          <h1><button type="button" class="title" onClick={home}>Atlas duel</button></h1>
          <button type="button" class="mute" aria-pressed={saved.mute} aria-label={saved.mute ? 'Turn sound on' : 'Turn sound off'} onClick={mute}>{saved.mute ? '🔇' : '🔊'}</button>
        </header>
        <div class="tabs" role="tablist" aria-label="Mode">
          <button type="button" role="tab" aria-selected={tab === 'play'} onClick={() => setTab('play')}>Play</button>
          <button type="button" role="tab" aria-selected={tab === 'look'} onClick={() => setTab('look')}>Look up</button>
        </div>

        {tab === 'look' && <Lookup query={query} setQuery={setQuery} picked={looked?.id} onPick={(p) => setLooked({ ...p })} />}

        {tab === 'play' && !game && (
          <div class="start">
            {challenge ? (
              <>
                <p class="lead"><b>{challenge.n}</b> scored <b>{number(challenge.t)}</b>. Beat that route.</p>
                <button type="button" class="big" onClick={() => begin('duel', challenge.l, challenge.s, challenge)}>Accept the challenge</button>
                <button type="button" onClick={home}>No thanks, play my own</button>
              </>
            ) : (
              <>
                <p class="lead">Name a place that starts with the last letter of the one before. Travel as far as you can.</p>
                <button type="button" class="big" onClick={() => begin('duel', level, freshSeed())}>Play</button>
                <div class="row" role="group" aria-label="Difficulty">
                  {(['easy', 'hard'] as const).map((l) => <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)}>{l === 'easy' ? 'Easy' : 'Hard'}</button>)}
                </div>
                <div class="row">
                  <button type="button" onClick={() => begin('daily', 'easy', dailySeed(today()))}>Daily duel</button>
                  <button type="button" onClick={() => begin('two', level, freshSeed())}>Two players</button>
                  <button type="button" onClick={() => begin('learn', 'easy', freshSeed())}>Learn</button>
                </div>
                {daily && <p class="small">Today's daily: {number(daily.score)} {daily.squares}</p>}
              </>
            )}
            <p class="note" role="alert">{note}</p>
            <p class="small">Best score {number(saved.best)} · Passport {saved.stamps.length} countr{saved.stamps.length === 1 ? 'y' : 'ies'} · Awards {saved.awards.length}/{AWARDS.length}</p>
            <details>
              <summary>Passport and awards</summary>
              <p class="stamps">{saved.stamps.map((cc) => <span key={cc} class="stamp">{countries[cc]?.[0] ?? cc}</span>)}{!saved.stamps.length && 'No stamps yet.'}</p>
              <ul class="awards">{AWARDS.map((a) => <li key={a.id} class={saved.awards.includes(a.id) ? 'got' : ''}><b>{a.name}</b> {a.how}</li>)}</ul>
            </details>
          </div>
        )}

        {tab === 'play' && game && (
          <>
            <div class="scores">
              {([0, 1] as const).map((p) => (
                <div key={p} class={game.turn === p && !game.over ? 'side now' : 'side'} style={{ '--c': PLAYERS[p] }}>
                  <span>{names[p]}</span>
                  <b data-testid={`score-${p}`}>{p === 0 || game.mode === 'two' ? number(game.score[p]) : ''}</b>
                  <span class="lives" aria-label={`${game.lives[p]} lives`}>{'●'.repeat(game.lives[p])}{'○'.repeat(LIVES - game.lives[p])}</span>
                </div>
              ))}
            </div>

            {!game.over && (
              <>
                <div class="turn">
                  <div class={`ring${left <= 10 && !theirs ? ' hurry' : ''}`} style={{ '--t': String(theirs || game.mode === 'learn' ? 1 : left / SECONDS) }}>
                    <b data-testid="letter">{wanted.toUpperCase()}</b>
                  </div>
                  <p class="prompt" role="status">
                    {theirs ? 'Computer is thinking…' : !ready ? 'Loading places…' : <>{names[game.turn]}: a place starting with {wanted.toUpperCase()}</>}
                    {!theirs && game.mode !== 'learn' && ready && <small role="timer" aria-label="Seconds left">{left}s</small>}
                  </p>
                </div>
                <form ref={form} onSubmit={(e) => { e.preventDefault(); play(typed) }}>
                  <input value={typed} onInput={(e) => setTyped((e.target as HTMLInputElement).value)} ref={input} aria-label="Your place" placeholder={`${wanted.toUpperCase()}…`} autocomplete="off" autocorrect="off" spellcheck={false} />
                  <button type="submit" class="go" disabled={theirs || !ready}>Play</button>
                </form>
                <p class="small count">{count >= 0 ? `${number(count)} place${count === 1 ? '' : 's'} still match` : ' '}</p>
                <div class="row">
                  <button type="button" disabled={theirs || !hintPlace || hints >= 3} onClick={openHint}>{HINTS[Math.min(hints, 2)]}{game.mode !== 'learn' && hints < 3 ? ` (−${[25, 50, 75][hints]})` : ''}</button>
                  <button type="button" disabled={theirs} onClick={() => lose(`${names[game.turn]} passed.`)}>Pass</button>
                  <button type="button" onClick={() => setGame(finish(game))}>End</button>
                </div>
                {hints > 0 && <p class="hint">{hintText}</p>}
              </>
            )}

            <p class="note" role="alert">{note}{suggestion && <button type="button" class="meant" onClick={() => play(suggestion)}>Did you mean {suggestion}?</button>}</p>

            {game.over && (
              <div class="result">
                <h2>{game.winner === -1 ? 'Journey over' : game.mode === 'two' ? `${names[game.winner]} wins!` : game.winner === 0 ? 'You win!' : 'The computer wins.'}</h2>
                {challenge && <p class="versus">You {number(game.score[0])} · {challenge.n} {number(challenge.t)}: <b>{game.score[0] > challenge.t ? 'you beat it' : game.score[0] === challenge.t ? 'a tie' : 'not yet'}</b></p>}
                <p>{game.chain.length - 1} answers · {number(km)} km</p>
                {longest > 0 && <p class="small">Longest jump {number(Math.round(longest))} km{rarest ? ` · Rarest ${rarest.name} (${people.format(rarest.pop)})` : ''}</p>}
                {game.mode === 'daily' && <p class="squares">{squares(game)}</p>}
                {fresh.map((id) => <p key={id} class="award">New award: {AWARDS.find((a) => a.id === id)!.name}</p>)}
                {(game.mode === 'duel' || game.mode === 'daily') && yours.length > 0 && (
                  <>
                    <input class="name" value={name} maxLength={24} onInput={(e) => setName((e.target as HTMLInputElement).value)} placeholder="Your name (optional)" aria-label="Your name" />
                    <button type="button" class="big" onClick={share}>Challenge a friend</button>
                  </>
                )}
                <div class="row">
                  {game.mode === 'daily' && <button type="button" onClick={() => copy('Result copied', `Atlas duel ${today()} · ${number(game.score[0])}\n${squares(game)}\n${location.origin}${location.pathname}`)}>Copy result</button>}
                  <button type="button" onClick={() => globe.current?.replay()} disabled={mapFailed}>Replay</button>
                  <button type="button" onClick={() => void globe.current?.picture(`Atlas duel: ${game.chain.length} places, ${number(km)} km`)} disabled={mapFailed || game.chain.length < 2}>Save picture</button>
                  <button type="button" onClick={home}>New game</button>
                </div>
                {copied && <p class="small" role="status">{copied}</p>}
                {link && <input class="name" readOnly value={link} aria-label="Challenge link" onFocus={(e) => (e.target as HTMLInputElement).select()} />}
              </div>
            )}

            {mapFailed && <p class="note">The map could not load. The game still works.</p>}
            <ol class="chain">
              {game.chain.map((m, i) => (
                <li key={i} style={{ '--c': PLAYERS[m.by] }}>
                  <button type="button" onClick={() => setPin(i)}>
                    <b>{m.name}</b>
                    <em>{m.points ? `+${m.points.total}${m.points.rare ? ' rare' : ''}` : m.by === -1 ? 'start' : names[m.by]}</em>
                  </button>
                </li>
              )).reverse()}
            </ol>
          </>
        )}
      </section>

      {tab === 'play' && last?.points && !game!.over && <div key={game!.chain.length} class="float" aria-hidden="true">+{last.points.total}{last.points.rare ? ' rare!' : ''}</div>}

      {shown && <PlaceCard place={shown} from={tab === 'play' && pin > 0 ? `${number(Math.round(distance(game!.chain[pin - 1], shown)))} km from ${game!.chain[pin - 1].name}` : ''} onClose={() => (tab === 'play' ? setPin(-1) : setLooked(null))} />}
      </div>
    </main>
  )
}
