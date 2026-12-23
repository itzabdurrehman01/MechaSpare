// src/i18n/index.js
//
// English and Urdu. Text is written in English in the code and looked up here:
//   const t = useT();  t('Request a mechanic')  t('Find a mechanic for {price}', { price })
// Anything not in the Urdu list stays in English, so pages can be translated bit by bit.

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import ur from './ur';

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

const fill = (text, vars) => (vars ? text.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)) : text);

/** Translate outside React (toasts etc.). */
export const translate = (text, vars) => {
  const lang = useLanguageStore.getState().lang;
  return fill(lang === 'ur' ? (ur[text] || text) : text, vars);
};

/** React hook: re-renders when the language changes. */
export const useT = () => {
  const lang = useLanguageStore((s) => s.lang);
  return (text, vars) => fill(lang === 'ur' ? (ur[text] || text) : text, vars);
};
