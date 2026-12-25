// src/i18n/index.js
//
// English and Urdu. Text is written in English in the code and looked up here:
//   const t = useT();  t('Request a mechanic')  t('Find a mechanic for {price}', { price })
// Anything not in the Urdu list stays in English, so pages can be translated bit by bit.

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import ur from './ur';
import server from './urServer';

export const LANGUAGES = [
  { id: 'en', label: 'English', dir: 'ltr' },
  { id: 'ur', label: 'اردو', dir: 'rtl' },
];

const apply = (lang) => {
  if (typeof document === 'undefined') return;
  const l = LANGUAGES.find((x) => x.id === lang) || LANGUAGES[0];
  document.documentElement.lang = l.id;
  document.documentElement.dir = l.dir;
};

export const useLanguageStore = create(persist(
  (set) => ({
    lang: 'en',
    setLang: (lang) => { apply(lang); set({ lang }); },
  }),
  { name: 'mechaspare-language', onRehydrateStorage: () => (state) => apply(state?.lang || 'en') }
));

// A blank that is empty on purpose (null, false) prints nothing, like in the page itself.
const fill = (text, vars) => (vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? (vars[k] === false ? '' : vars[k] ?? '') : m)) : text);

// Messages from the server arrive with their blanks already filled in ("Only 3 of Brake pads left in stock").
const patterns = Object.entries(server).filter(([k]) => /\{\w+\}/.test(k)).map(([k, to]) => ({
  re: new RegExp(`^${k.split(/\{\w+\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)')}$`, 's'),
  names: [...k.matchAll(/\{(\w+)\}/g)].map((m) => m[1]),
  to,
}));
const fromServer = (text) => {
  if (typeof text !== 'string') return text;
  for (const { re, names, to } of patterns) {
    const m = text.match(re);
    if (m) return fill(to, Object.fromEntries(names.map((n, i) => [n, m[i + 1]])));
  }
  return text;
};
const inUrdu = (text, vars) => (Object.hasOwn(ur, text) ? ur[text] : vars ? text : fromServer(text));

/** Translate outside React (toasts etc.). */
export const translate = (text, vars) => {
  const lang = useLanguageStore.getState().lang;
  return fill(lang === 'ur' ? inUrdu(text, vars) : text, vars);
};

/** React hook: re-renders when the language changes. */
export const useT = () => {
  const lang = useLanguageStore((s) => s.lang);
  return (text, vars) => fill(lang === 'ur' ? inUrdu(text, vars) : text, vars);
};
