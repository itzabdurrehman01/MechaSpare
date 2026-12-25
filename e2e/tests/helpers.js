const fs = require('fs');
const { expect } = require('@playwright/test');
const { API_URL: API, MAILS } = require('../settings');
const DEMO = { customer: 'user@example.com', mechanic: 'mechanic@example.com', admin: 'admin@example.com' };

const api = async (method, path, token, body) => {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
};

const loginApi = async (role) => {
  const { data } = await api('POST', '/auth/login', null, { email: DEMO[role], password: 'password123', ...(role === 'admin' ? {} : { role }) });
  return data;
};

/** Open the site already signed in as a demo account. */
const signInAs = async (page, role) => {
  const data = await loginApi(role);
  await page.addInitScript(([token, user]) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', user);
    // Skip the cookie banner and pin the language/theme.
    localStorage.setItem('cookie_consent', 'true');
    localStorage.setItem('mechaspare-language', JSON.stringify({ state: { lang: 'en' }, version: 0 }));
  }, [data.token, JSON.stringify(data.user)]);
  return data;
};

/** Cancel the demo customer's open request so each test starts clean. */
const clearActiveRequest = async () => {
  const { token } = await loginApi('customer');
  const active = (await api('GET', '/services/active', token)).data?.serviceRequest;
  if (active) await api('PUT', `/services/${active._id}/cancel`, token, { reason: 'test cleanup' });
};

/** The customer reads the start code from their screen; the mechanic types it and starts. */
const startWork = async (customer, mechanic) => {
  const code = (await customer.locator('.start-code > strong').innerText()).trim();
  await mechanic.getByLabel('Start code').fill(code);
  await mechanic.getByRole('button', { name: 'Start work' }).click();
};

/** Save a picture to look at, only when E2E_SHOTS names a folder. */
const shot = async (page, name, options) => {
  if (process.env.E2E_SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png`, ...options }); }
};

/** The code and link in the newest email to someone (start-api.js keeps the emails in a file). */
const mailTo = async (email, about = /password/) => {
  let mail;
  await expect.poll(() => {
    mail = fs.readFileSync(MAILS, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((m) => m.to === email && about.test(m.subject)).pop();
    return !!mail;
  }).toBe(true);
  return { code: mail.html.match(/>(\d{6})</)[1], link: mail.html.match(/href="([^"]*reset-password[^"]*)"/)?.[1].replace(/&#(\d+);/g, (m, n) => String.fromCharCode(n)) };
};

module.exports = { shot, mailTo, startWork, API, api, loginApi, signInAs, clearActiveRequest };
