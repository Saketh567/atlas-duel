# Atlas duel

Goal: name a place starting with the last letter of the previous one; every answer draws the route across a globe.
Done when: unit tests, build and e2e/duel.spec.ts pass, and a played game looks right in screenshots.

- scripts/places.mjs: GeoNames dump -> public/places/<letter>.json, including other names (Bombay).
- src/game.ts: rules, computer player, route arcs (pure, tested in test/game.test.ts).
- src/globe.ts: MapLibre globe, route, camera, picture export.
- src/App.tsx + style.css: light screen, computer or two players on one device, turn timer.
