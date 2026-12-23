import { translate, useLanguageStore } from './index';

afterEach(() => useLanguageStore.getState().setLang('en'));

test('English text is used as written, with values filled in', () => {
  expect(translate('Find a mechanic for {price}', { price: 'PKR 900' })).toBe('Find a mechanic for PKR 900');
});

test('Urdu switches the page to right-to-left and falls back to English', () => {
  useLanguageStore.getState().setLang('ur');
  expect(document.documentElement.dir).toBe('rtl');
  expect(translate('Request a mechanic')).toBe('مکینک بلائیں');
  expect(translate('Not translated yet')).toBe('Not translated yet');
});
