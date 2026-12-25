// Every phrase on the customer's and mechanic's screens has an Urdu version. The admin portal and the
// legal pages stay in English.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { expect, test } from 'vitest';
import ur from './ur';
import server from './urServer';
import { SYMPTOMS, URGENCY } from '../data/symptoms';
import { CITIES, SERVICES } from '../data/cities';
import { translate, useLanguageStore } from './index';

const SRC = join(__dirname, '..');
const FILES = ['pages', 'components'].flatMap((d) => readdirSync(join(SRC, d), { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile() && f.name.endsWith('.js') && !f.name.includes('.test.'))
  .map((f) => relative(SRC, join(f.parentPath, f.name)).replaceAll('\\', '/'))
  .filter((f) => !/\/admin\/|\/Admin/.test(f) && /\b(useT|translate)\b/.test(readFileSync(join(SRC, f), 'utf8')))
  .concat('i18n/issue.js');
const vars = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
// t('…'), t("…"), translate('…') and both answers of t(x ? '…' : '…')
export const keysIn = (code) => [...code.matchAll(/\b(?:t|tr|translate)\(((?:[^()'"]|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")*)/g)]
  .flatMap(([, args]) => [...args.replace(/\{.*$/s, (m) => (/^\{\w+\}/.test(m) ? m : '')).matchAll(/^\s*'((?:[^'\\]|\\.)*)'|^\s*"((?:[^"\\]|\\.)*)"|[?:]\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1] ?? m[2] ?? m[3]))
  .map((k) => k?.replace(/\\(['"])/g, '$1'))
  .filter((k) => k && /[A-Za-z]/.test(k));

test.each(FILES)('%s is fully in Urdu', (file) => {
  const keys = keysIn(readFileSync(join(SRC, file), 'utf8'));
  expect([...new Set(keys)].filter((k) => !ur[k])).toEqual([]);
});

test('the symptom checker and city pages are fully in Urdu', () => {
  const texts = [...SYMPTOMS.flatMap((s) => [s.label, s.category, ...s.causes, ...s.checks]), ...Object.values(URGENCY).flatMap((u) => [u.label, u.text]), ...CITIES.map((c) => c.name), ...SERVICES.flatMap((s) => [s.name, s.note])];
  expect(texts.filter((k) => !ur[k])).toEqual([]);
});

test('Urdu texts keep the same blanks to fill in as the English', () => {
  expect(Object.entries(ur).filter(([k, v]) => vars(k) !== vars(v))).toEqual([]);
});

test('messages from the server are matched with their blanks filled in', () => {
  useLanguageStore.setState({ lang: 'ur' });
  expect(translate('Only 3 of Brake pads (front) left in stock')).toBe(server['Only {n} of {name} left in stock'].replace('{n}', '3').replace('{name}', 'Brake pads (front)'));
  expect(translate('Something nobody translated 3 times')).toBe('Something nobody translated 3 times');
  useLanguageStore.setState({ lang: 'en' });
});
