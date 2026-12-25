// Every phrase on the mechanic's screens, and on the screens shared with them, has an Urdu version.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import ur from './ur';

const SRC = join(__dirname, '..');
const inDir = (d) => readdirSync(join(SRC, d)).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`);
const FILES = [
  ...inDir('pages/mechanic'), 'pages/BecomeMechanicPage.js', 'components/Layout/MechanicLayout.js',
  ...['IdDocuments', 'PortfolioManager', 'SpecialtyPicker', 'WorkingHours'].map((f) => `components/Mechanic/${f}.js`),
  ...['Emergency', 'JobRules', 'JobChat', 'JobCall', 'PhotoPicker'].map((f) => `components/Booking/${f}.js`),
  'components/UI/NotificationsCard.js', 'components/Auth/PhoneVerify.js', 'components/Support/ContactForm.js', 'i18n/issue.js',
];
const vars = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
// t('…'), t("…"), translate('…') and both answers of t(x ? '…' : '…')
export const keysIn = (code) => [...code.matchAll(/\b(?:t|translate)\(((?:[^()'"]|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")*)/g)]
  .flatMap(([, args]) => [...args.replace(/\{.*$/s, (m) => (/^\{\w+\}/.test(m) ? m : '')).matchAll(/^\s*'((?:[^'\\]|\\.)*)'|^\s*"((?:[^"\\]|\\.)*)"|[?:]\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1] ?? m[2] ?? m[3]))
  .filter((k) => k && /[A-Za-z]/.test(k));

test.each(FILES)('%s is fully in Urdu', (file) => {
  const keys = keysIn(readFileSync(join(SRC, file), 'utf8'));
  expect([...new Set(keys)].filter((k) => !ur[k])).toEqual([]);
});

test('Urdu texts keep the same blanks to fill in as the English', () => {
  expect(Object.entries(ur).filter(([k, v]) => vars(k) !== vars(v))).toEqual([]);
});
