# Atlas duel

The place-name chain game **Atlas**, played as a journey across a globe. Name a country, state or city that starts with the last letter of the one before. Every answer draws your route around the world.

**Play now:** https://saketh567.github.io/atlas-duel/ (live once this repository is published with Pages)

![A game in progress](docs/screenshot.png)

- **Duel** the computer (easy or hard), play **two** on one device, or **learn** with free hints
- **Challenge a friend** with a link: same opening, same computer, your route shown as a ghost. No server
- **Daily duel:** the same game for everyone each day
- Points for rare places, quick answers and long jumps; three lives; hints that cost points
- A card for every place the globe flies to: a photo, what it is known for and a random fact, from Wikipedia and Wikivoyage
- A passport of the countries you have reached, and seven awards
- 252 countries, 3,871 states and 188,410 cities, with old and other names for big places ("Bombay" counts)

Because there is no server, a challenge link can be edited to fake a score. It is for friends, not a leaderboard.

## Run it

    npm install
    npm run dev

`npm test` runs the rules tests. `npm run e2e` runs the browser tests (first: `npx playwright install chromium`, then `npm run build`).

## Rules

A name can be said once. When several places share a name, the biggest one is shown. The next letter is the last letter of the name as you typed it. You have 30 seconds; running out or passing costs a life.

## Rebuild the place data

Download `allCountries.zip`, `countryInfo.txt` and `admin1CodesASCII.txt` from https://download.geonames.org/export/dump/ into one folder, then:

    unzip -p <folder>/allCountries.zip allCountries.txt | node scripts/places.mjs <folder>

Old challenge links show a warning after the data changes.

## Credits

Places: [GeoNames](https://www.geonames.org/), CC BY 4.0. Place cards: [Wikipedia](https://www.wikipedia.org/) and [Wikivoyage](https://www.wikivoyage.org/) text (CC BY-SA); each photo links to its own licence. Map: [OpenFreeMap](https://openfreemap.org), [OpenMapTiles](https://www.openmaptiles.org/), [OpenStreetMap](https://www.openstreetmap.org/copyright). Code: MIT.
