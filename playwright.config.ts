import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  // the computer takes a few seconds over its turn, so the player can read the card
  expect: { timeout: 10_000 },
  webServer: { command: 'npm run preview -- --port 4273 --strictPort', port: 4273 },
  use: { baseURL: 'http://localhost:4273' },
})
