// Browser tests for MechaSpare. They start their own website, API and database (see README.md).
const path = require('path');
const { defineConfig, devices } = require('@playwright/test');
const { API_URL, WEB_URL, WEB_PORT } = require('./settings');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // Never reuse a server that is already running: it could be the one with your real data.
  webServer: [
    {
      command: 'node start-api.js',
      url: `${API_URL}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `npx vite build && npx vite preview --port ${WEB_PORT}`,
      cwd: path.join(__dirname, '..', 'mechaspare-frontend'),
      env: { BUILD_PATH: path.join(__dirname, '.site', String(WEB_PORT)), REACT_APP_API_BASE_URL: API_URL },
      url: WEB_URL,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
  use: {
    baseURL: WEB_URL,
    // Use an installed browser (e.g. E2E_CHANNEL=msedge or chrome) instead of Playwright's download.
    ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}),
    trace: 'retain-on-failure',
    // Start with the cookie banner answered and the site in English.
    storageState: {
      cookies: [],
      origins: [{
        origin: WEB_URL,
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
