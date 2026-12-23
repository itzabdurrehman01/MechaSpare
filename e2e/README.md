# Browser tests

They click through the real website on a desktop and a phone screen.

```bash
npm run db:up --prefix ../mechaspare-backend   # the local database must be running
npm ci
npx playwright install chromium                # once; or use E2E_CHANNEL below
npm test
```

`npm test` starts everything it needs and stops it afterwards. It uses its own
website (port 3100), API (port 5100) and database (`mechaspare-e2e`, wiped and
seeded at the start of every run), so your own site can stay open and its data is
never touched. `mechaspare-backend/.env` isn't read.

| Setting | Use |
| --- | --- |
| `E2E_CHANNEL` | Use an installed browser, e.g. `chrome` or `msedge` |
| `E2E_WEB_PORT`, `E2E_API_PORT` | Other ports, if 3100 or 5100 are taken |
| `E2E_MONGODB_URI` | Another database; its name must end in `-e2e` |
