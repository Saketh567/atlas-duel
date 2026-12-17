# Atlas duel v2: plan (nothing here is built yet)

**Aim:** from "a word game with a map" to "a journey around the world that you play, keep and dare a friend to beat".

**The big step:** every answer becomes a *move* with a score, a sound and a flight, and every game ends in a link someone else can play.

## Main screen

```
+----------------------+---------------------------------------------+
| ATLAS DUEL    1,240  |                    . ---- .                 |
| You 3 lives  Rival 2 |             .-'      4 Cairo  '-.           |
|----------------------|           /        o~~~~.         \         |
|      next letter     |          |       .'      ~~~~o     |        |
|         [ O ]        |          |   o~~'       3 Delhi    |        |
|    (ring = time)     |           \        ghost of friend /        |
| [ type a place... ]  |             '-.                .-'          |
| Hint: continent (-50)|                  ' ------ '                 |
|----------------------|   +------------------------------------+    |
| +180 Cairo  rare     |   | Cairo, Egypt. 3,610 km from Delhi  |    |
| +100 Delhi           |   +------------------------------------+    |
+----------------------+---------------------------------------------+
```

## 1. Game feel

| Moment | What happens |
|---|---|
| Typing | The next letter is huge; as you type, a counter shows how many places still match |
| Accepted | Pin drops with a bounce, the arc draws itself, a small plane or dot rides it, a note plays (higher with each link in the chain) |
| Refused | Input shakes, soft low sound, the reason in one line |
| Long jump, rare place | "+80 rare" floats from the pin |
| Last 10 seconds | The ring around the letter turns amber, a quiet tick speeds up |
| Rival's turn | Globe turns slowly while it "thinks", then flies to its answer |
| Game over | Camera pulls back and replays the whole route in 5 seconds |

Sounds are generated in code (no audio files), with a mute button. Vibration where the browser supports it. Reduced-motion setting: no shake or flight.

## 2. Scoring and interactivity

- **Score:** 100 a place, plus rarity (smaller places are worth more), speed, and distance. Today only chain length counts, so there is little to beat.
- **Lives:** three each. A timeout costs one, not the whole game.
- **Autocomplete off**, but forgive one wrong letter in long names ("Did you mean Reykjavik?").
- **Tap any pin** for a place card: country, population, distance from the previous stop.
- **Undo a typo** before pressing Play is free; after, it counts.

## 3. UI and visual design

Light throughout.

- A paper-atlas look: warm off-white, ink blue for you, terracotta for the rival, one serif for place names.
- Our own map style (soft sea, fewer labels) so the route is the loudest thing on screen.
- Start screen with one button and a globe already turning, not a row of options.
- Result card: score, route, rarest place, longest jump.
- Phone first: the input stays above the keyboard and the globe shrinks to fit.

## 4. Hints (cost points, so they stay a choice)

1. Continent of a good answer (-25).
2. Country, shown as a glow on the globe (-50).
3. First three letters (-75).
4. **Learn mode:** free hints, no score saved.

## 5. Challenge a friend, no server

- The link holds, after the `#`: data version, level, a random seed, the opening place, and each of your moves with its time. The part after `#` is not sent to the web host.
- Your friend gets the same opening and the same seeded computer, and sees your route as a faint ghost, one move at a time.
- End screen: "You 1,480, Asha 1,240", both routes in two colours, and a "send it back" link.
- A 50-move game should fit in a few hundred characters (estimate).
- **Limit:** with no server, a link can be edited to fake a score. It is for friends, not a leaderboard.

## 6. Free playable link

GitHub Pages: `https://saketh567.github.io/atlas-duel/`, built by a GitHub Actions workflow on each push.

- Published sites can be up to 1 GB, with a soft 100 GB a month ([GitHub limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), checked 2026-12-17 from search). Our data is 20 MB.
- Map tiles: OpenFreeMap, free with no key and no usage cap ([site](https://openfreemap.org)), but no uptime promise.
- A heavy letter is 720 KB compressed (`s`, measured). 100 GB covers roughly 100,000 games if a game loads about 1 MB (estimate).
- README gets a big "Play now" link and a short clip of a game.

## 7. Achievements and reasons to return

- **Daily duel:** same opening and computer for everyone that day; share a result as a row of coloured squares.
- **Passport:** a stamp for every country you have ever reached, kept on your device.
- **Awards**, for example: Round the world (all longitudes in one game), Six continents, Island hopper, Capital run (5 capitals in a row), Nose to tail (10 answers under 5 seconds).

## Other ideas, not in the plan yet

Themed games (capitals only, one continent), a team of two against the computer, a saved replay video, other languages, offline play.

## Weak spots to fix first (seen in today's test games)

- The computer answers with names like "Abidjan Autonomous District" or "Niger State". It should use short, familiar names.
- Some other-language spellings are accepted. GeoNames' alternate-names file (a new download) would limit them to English.
- The first answer on a big letter waits for its file while the clock runs. Pause the clock while loading, or split the files.
- A villages-level place can be a surprise "correct" answer; the place card makes that visible.

## Order of work

| Phase | What | Done when | My working time (estimate) |
|---|---|---|---|
| 1 | Weak spots + live link | Anyone can play from the link | 45 min |
| 2 | Scoring, lives, challenge link | A link opened in a second browser replays the same game with a ghost | 1.5 h |
| 3 | Game feel and new look | Before and after screenshots and a clip are obviously different | 2 h |
| 4 | Hints, daily duel, passport, awards | Each has a test; daily gives two browsers the same opening | 1.5 h |

Every phase ends with unit tests, the build, browser tests and a played game. Phase 1 publishes, so it needs a yes before the first push.

**What would tell us it worked:** hand the link to 3 friends and watch whether any of them plays a second game unasked.
