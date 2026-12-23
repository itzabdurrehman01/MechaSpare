// Browser tests against a running MechaSpare (website + API + database with the demo seed).
//   E2E_BASE_URL  website (default http://localhost:3000)
//   E2E_API_URL   API     (default http://localhost:5000/api)
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',
    // Use an installed browser (e.g. E2E_CHANNEL=msedge or chrome) instead of Playwright's download.
    ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}),
    trace: 'retain-on-failure',
    // Start with the cookie banner answered and the site in English.
    storageState: {
      cookies: [],
      origins: [{
        origin: process.env.E2E_BASE_URL || 'http://localhost:3000',
        localStorage: [
          { name: 'cookie_consent', value: 'true' },
          { name: 'mechaspare-language', value: JSON.stringify({ state: { lang: 'en' }, version: 0 }) },
        ],
      }],
    },
    screenshot: 'only-on-failure',
    permissions: ['geolocation'],
    geolocation: { latitude: 33.7215, longitude: 73.0433 },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}) } },
    { name: 'phone', use: { ...devices['Pixel 7'], ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}) }, testMatch: /public|booking/ },
  ],
});
