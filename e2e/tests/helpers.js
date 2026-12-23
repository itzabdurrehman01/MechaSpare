const API = process.env.E2E_API_URL || 'http://localhost:5000/api';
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

module.exports = { API, api, loginApi, signInAs, clearActiveRequest };
