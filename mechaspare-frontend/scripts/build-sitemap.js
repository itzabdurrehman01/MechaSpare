// Writes public/sitemap.xml and public/robots.txt before each build.
// The site address comes from SITE_URL (e.g. https://mechaspare.pk);
// on Vercel it's the project's own address.
const fs = require('fs');
const path = require('path');

const site = (process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) || 'https://mechaspare.vercel.app').replace(/\/$/, '');
const citiesSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'data', 'cities.js'), 'utf8');
const slugs = [...citiesSrc.matchAll(/slug: '([a-z-]+)'/g)].map((m) => m[1]);

const pages = [
  ['/', '1.0', 'daily'],
  ['/request-service', '0.9', 'weekly'],
  ['/spare-parts', '0.9', 'daily'],
  ['/car-mechanic', '0.8', 'weekly'],
  ...slugs.map((s) => [`/car-mechanic/${s}`, '0.8', 'weekly']),
  ['/smart-diagnostics', '0.6', 'monthly'],
  ['/support', '0.6', 'monthly'],
  ['/about', '0.5', 'monthly'],
  ['/contact', '0.5', 'monthly'],
  ['/careers', '0.4', 'monthly'],
  ['/download-app', '0.4', 'monthly'],
  ['/privacy', '0.2', 'yearly'],
  ['/terms', '0.2', 'yearly'],
  ['/cookie-policy', '0.2', 'yearly'],
];

const today = new Date().toISOString().slice(0, 10);
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([p, priority, freq]) => `  <url><loc>${site}${p}</loc><lastmod>${today}</lastmod><changefreq>${freq}</changefreq><priority>${priority}</priority></url>`).join('\n')}
</urlset>
`;
const robots = `User-agent: *
Disallow: /admin
Disallow: /mechanic/
Disallow: /checkout
Disallow: /cart
Disallow: /history
Disallow: /settings
Disallow: /track/
Sitemap: ${site}/sitemap.xml
Sitemap: ${site}/sitemap-parts.xml
`;
fs.writeFileSync(path.join(__dirname, '..', 'public', 'sitemap.xml'), xml);
fs.writeFileSync(path.join(__dirname, '..', 'public', 'robots.txt'), robots);
console.log(`sitemap.xml: ${pages.length} pages for ${site}`);
