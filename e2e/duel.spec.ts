import { expect, test, type Page } from '@playwright/test'

// The online basemap is swapped for a plain one, so the test needs no network. ?seed=0 opens on India.
const STYLE = { version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#f6f0e1' } }] }

const open = async (page: Page, path = '/?seed=0') => {
  await page.route('https://tiles.openfreemap.org/**', (r) => (r.request().url().includes('/styles/') ? r.fulfill({ json: STYLE }) : r.fulfill({ body: '' })))
  // Wikimedia is answered from here too, with the same made-up place for every id
  await page.route(/(wikidata|wikipedia|wikivoyage)\.org/, (r) => {
    const url = new URL(r.request().url())
    const action = url.searchParams.get('action')
    if (url.searchParams.get('list') === 'search') return r.fulfill({ json: { query: { search: [{ title: 'Q1' }] } } })
    if (action === 'wbgetentities') return r.fulfill({ json: { entities: { Q1: { sitelinks: { enwiki: { title: 'Somewhere' } } } } } })
    return r.fulfill({ json: { query: { pages: { 1: { extract: 'Somewhere is a place used by the tests of this game. Somewhere is known for its patient and reliable answers. Its oldest bridge was built long before the tests were written.' } } } } })
  })
  await page.goto(path)
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const say = async (page: Page, name: string) => {
  await page.getByRole('textbox', { name: 'Your place' }).fill(name)
  await button(page, 'Play').last().click()
}
const chain = (page: Page) => page.locator('.chain li b')
const ready = (page: Page) => expect(page.locator('.prompt')).toContainText('a place starting with')
const begin = async (page: Page, mode: string) => {
  await button(page, mode).click()
  await ready(page)
}

test('a duel: the answer scores and the computer replies with the right letter', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  await begin(page, 'Play')
  await expect(chain(page)).toHaveText(['India'])
  await say(page, 'Accra')
  await expect(chain(page)).toHaveCount(3)
  await expect(chain(page).first()).toHaveText(/^[AÀ-Å]/) // Accra ends in "a"
  expect(Number((await page.getByTestId('score-0').textContent())!.replace(/,/g, ''))).toBeGreaterThan(150)
  expect(errors).toEqual([])
})

test('every place the globe flies to gets a card', async ({ page }) => {
  await open(page)
  await begin(page, 'Play')
  const card = page.getByRole('complementary', { name: 'Place' })
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('India')
  await expect(card).toContainText('known for its patient')
  await expect(card).toContainText('oldest bridge')
  await say(page, 'Accra')
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Accra')
  await expect(chain(page)).toHaveCount(3)
  await expect(card.getByRole('heading', { level: 2 })).toHaveText((await chain(page).first().textContent())!)
  await card.getByRole('button', { name: 'Close' }).click()
  await expect(card).toHaveCount(0)
})

test('refusals explain themselves and a slip is offered back', async ({ page }) => {
  await open(page)
  await begin(page, 'Two players')
  await say(page, 'Tokyo')
  await expect(page.getByRole('alert')).toContainText('It has to start with A.')
  await say(page, 'Azzqx')
  await expect(page.getByRole('alert')).toContainText("I don't know")
  await say(page, 'Amsterdxm') // ("Amsterdan" itself is a listed spelling)
  await button(page, 'Did you mean Amsterdam?').click()
  await expect(chain(page).first()).toHaveText('Amsterdam')
})

test('the clock takes a life, and three end the game', async ({ page }) => {
  await page.clock.install()
  await open(page)
  await begin(page, 'Two players')
  for (const lives of ['2 lives', '1 lives']) {
    await page.clock.runFor(31_000)
    await expect(page.getByLabel(lives)).toBeVisible()
  }
  await page.clock.runFor(31_000)
  await expect(page.locator('.result h2')).toHaveText('Player 2 wins!')
  await button(page, 'New game').click()
  await expect(button(page, 'Two players')).toBeVisible()
})

test('learn mode gives three hints and keeps no score', async ({ page }) => {
  await open(page)
  await begin(page, 'Learn')
  await button(page, 'Hint: continent').click()
  await expect(page.locator('.hint')).toHaveText(/Africa|Asia|Europe|America|Oceania/)
  await button(page, 'Hint: country').click()
  await button(page, 'Hint: first letters').click()
  await expect(page.locator('.hint')).toContainText('“A')
  await say(page, 'Accra')
  await expect(page.getByTestId('score-0')).toHaveText('0')
  await ready(page) // the computer has replied and it is your turn again
})

test('a challenge link replays the same game for a friend', async ({ page, context }) => {
  await open(page)
  await begin(page, 'Play')
  await say(page, 'Accra')
  await expect(chain(page)).toHaveCount(3)
  const reply = (await chain(page).first().textContent())!
  await button(page, 'End').click()
  await page.getByRole('textbox', { name: 'Your name' }).fill('Asha')
  await button(page, 'Challenge a friend').click()
  const link = await page.getByRole('textbox', { name: 'Challenge link' }).inputValue()
  expect(link).toContain('#c=')
  expect(link.length).toBeLessThan(300)

  const friend = await context.newPage()
  await open(friend, link)
  await expect(friend.locator('.lead')).toContainText('Asha scored')
  await begin(friend, 'Accept the challenge')
  await expect(chain(friend)).toHaveText(['India'])
  await say(friend, 'Accra')
  await expect(chain(friend)).toHaveCount(3)
  await expect(chain(friend).first()).toHaveText(reply) // same seed, same computer
  await button(friend, 'End').click()
  await expect(friend.locator('.versus')).toContainText('Asha')
})

test('the daily duel opens the same for everyone', async ({ page, context }) => {
  await open(page, '/')
  await begin(page, 'Daily duel')
  const other = await context.newPage()
  await open(other, '/')
  await begin(other, 'Daily duel')
  await expect(chain(other)).toHaveText(await chain(page).allTextContents())
})

test('the end of a game stamps the passport and saves a picture', async ({ page }) => {
  await open(page)
  await begin(page, 'Play')
  await say(page, 'Accra')
  await button(page, 'End').click()
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Save picture').click()])
  expect(download.suggestedFilename()).toBe('atlas-duel-route.png')
  await button(page, 'New game').click()
  await expect(page.locator('.start')).toContainText('Passport 1 country')
})

test('on a phone the answer box and buttons stay on screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await open(page)
  await begin(page, 'Play')
  for (const target of [page.getByRole('textbox', { name: 'Your place' }), button(page, 'Pass')]) {
    const box = (await target.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    expect(box.y + box.height).toBeLessThanOrEqual(700)
  }
})

const SCREENS = { 'small phone': [360, 640], phone: [390, 844], 'phone sideways': [844, 390], tablet: [768, 1024], 'tablet sideways': [1024, 768], laptop: [1366, 768], monitor: [2560, 1440] }
for (const [device, [width, height]] of Object.entries(SCREENS)) {
  test(`fits a ${device}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await open(page)
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(page.getByRole('complementary', { name: 'Place' })).toBeVisible()
    const box = async (of: string) => (await page.locator(of).boundingBox())!
    await page.waitForTimeout(600) // the card slides in
    const panel = await box('.panel')
    const card = await box('.card')
    for (const b of [panel, card]) {
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.y).toBeGreaterThanOrEqual(0)
      expect(b.x + b.width).toBeLessThanOrEqual(width + 1)
      expect(b.y + b.height).toBeLessThanOrEqual(height + 1)
    }
    expect(card.x + card.width <= panel.x || panel.x + panel.width <= card.x || card.y + card.height <= panel.y).toBe(true)
    // the answer box and its button are reachable without scrolling
    await expect(page.getByRole('textbox', { name: 'Your place' })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: 'Pass' })).toBeInViewport({ ratio: 1 })
  })
}

const look = async (page: Page, text: string) => {
  const box = page.getByRole('combobox', { name: 'Look up a place' })
  await box.fill(text)
  return box
}
const options = (page: Page) => page.getByRole('option')
const card = (page: Page) => page.getByRole('complementary', { name: 'Place' })

test('look up: the first letter answers, accents and other names work, keys pick, and the card opens', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  await page.getByRole('tab', { name: 'Look up' }).click()
  const box = page.getByRole('combobox', { name: 'Look up a place' })
  await expect(box).toBeFocused()

  await look(page, 'a')
  await expect(options(page).first()).toBeVisible()
  expect(await options(page).count()).toBeGreaterThan(5)

  await look(page, 'holland')
  await expect(options(page).first()).toContainText('Netherlands') // the country, ahead of the many towns called Holland
  await expect(options(page).first()).toContainText('also called Holland')

  await look(page, 'ZURICH')
  await expect(options(page).first()).toContainText(/Z[üu]rich/)
  await look(page, 'São Pau')
  await expect(options(page).first()).toContainText(/S[ãa]o Paulo/)

  // the start of any word counts, and the most populous place comes first
  await look(page, 'new y')
  await expect(options(page).first()).toContainText('New York')

  // arrow keys move, Enter picks, and the picked place gets its card
  await look(page, 'usa')
  await expect(options(page).first()).toContainText('United States')
  await look(page, 'in')
  await expect(options(page).nth(1)).toBeVisible()
  const second = (await options(page).nth(1).locator('b').textContent())!
  await box.press('ArrowDown')
  await expect(options(page).nth(1)).toHaveAttribute('aria-selected', 'true')
  await box.press('Enter')
  await expect(card(page).getByRole('heading', { name: second })).toBeVisible()
  await expect(card(page)).toContainText('Somewhere is known for')

  await box.press('ArrowUp')
  await expect(options(page).first()).toHaveAttribute('aria-selected', 'true')
  await box.press('Enter')
  await expect(card(page).getByRole('heading')).not.toHaveText(second)

  await look(page, 'qqqq')
  await expect(page.getByRole('status').filter({ hasText: 'Nothing matches' })).toBeVisible()
  await box.press('Escape')
  await expect(box).toHaveValue('')
  expect(errors).toEqual([])
})

test('look up beside a game: the game waits, and carries on after', async ({ page }) => {
  await open(page)
  await begin(page, 'Play')
  await say(page, 'Accra')
  await expect(chain(page)).toHaveCount(3)
  await page.getByRole('tab', { name: 'Look up' }).click()
  await look(page, 'paris')
  await page.getByRole('combobox', { name: 'Look up a place' }).press('Enter')
  await expect(card(page).getByRole('heading', { name: 'Paris' })).toBeVisible()
  await page.getByRole('tab', { name: 'Play' }).click()
  await expect(chain(page)).toHaveCount(3)
  await ready(page)
  await say(page, await page.evaluate(async () => {
    const l = document.querySelector('[data-testid=letter]')!.textContent!.toLowerCase()
    const j = await (await fetch(`./places/${l}.json`)).json()
    return j.rows.find((r: unknown[]) => r[1] === 2 && !r[7])[0]
  }))
  await expect(chain(page)).toHaveCount(4)
})
