# MechaSpare website

React 19 built with [Vite](https://vite.dev).

```bash
npm install
npm start          # http://localhost:3000, needs the backend on port 5000
npm run build      # production files in build/
npm run lint
npm test           # unit tests (Vitest); browser tests are in ../e2e
```

Settings are environment variables named `REACT_APP_*` (see `vite.config.js`):
`REACT_APP_API_BASE_URL` is the API address (default `http://localhost:5000/api`),
and `SITE_URL` is the public address written into the sitemap.

Text is written in English and translated through `src/i18n` (Urdu in `ur.js`);
anything not in the list shows in English.
