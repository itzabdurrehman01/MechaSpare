// Which email service is used, and what happens when one refuses.
const mockSend = jest.fn();
const mockCreate = jest.fn(() => ({ sendMail: mockSend }));
jest.mock('nodemailer', () => ({ createTransport: (...a) => mockCreate(...a) }));
const mailer = require('../services/mailer');

const NAMES = ['EMAIL_USER', 'EMAIL_PASS', 'EMAIL_FROM', 'EMAIL_HOST', 'EMAIL_PORT', 'BREVO_API_KEY'];
const before = Object.fromEntries(NAMES.map((n) => [n, process.env[n]]));
const realFetch = global.fetch;
const mail = { to: 'someone@example.com', subject: 'Hello', html: '<p>Hi</p>' };
const gmail = { EMAIL_USER: 'shop@example.com', EMAIL_PASS: 'abcd efgh ijkl mnop' };
const brevo = { BREVO_API_KEY: 'test-key', EMAIL_FROM: 'shop@example.com' };
const use = (values) => { NAMES.forEach((n) => delete process.env[n]); Object.assign(process.env, values); };

beforeEach(() => {
  mockSend.mockReset().mockResolvedValue({});
  mockCreate.mockClear();
  global.fetch = jest.fn(async () => ({ ok: true }));
});
afterAll(() => {
  global.fetch = realFetch;
  NAMES.forEach((n) => { if (before[n] === undefined) delete process.env[n]; else process.env[n] = before[n]; });
});

test('Gmail goes first when both are set, without the spaces in its app password', async () => {
  use({ ...gmail, ...brevo });
  await mailer.sendMail(mail);
  expect(mockCreate.mock.calls[0][0]).toMatchObject({ host: 'smtp.gmail.com', port: 587, auth: { user: 'shop@example.com', pass: 'abcdefghijklmnop' } });
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(global.fetch).not.toHaveBeenCalled();
});

test('Brevo takes over when Gmail fails', async () => {
  use({ ...gmail, ...brevo });
  mockSend.mockRejectedValue(Object.assign(new Error('Invalid login'), { code: 'EAUTH', responseCode: 535 }));
  await mailer.sendMail(mail);
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test('when both fail, the main one is named', async () => {
  use({ ...gmail, ...brevo });
  mockSend.mockRejectedValue(Object.assign(new Error('Invalid login'), { code: 'EAUTH', responseCode: 535 }));
  global.fetch = jest.fn(async () => ({ ok: false, status: 401, text: async () => 'no' }));
  await expect(mailer.sendMail(mail)).rejects.toThrow(/mail server refused the email \(535\)/);
});

test('a wrong address is not tried again', async () => {
  use({ ...gmail, ...brevo });
  mockSend.mockRejectedValue(Object.assign(new Error('No such user'), { code: 'EENVELOPE', responseCode: 550 }));
  await expect(mailer.sendMail(mail)).rejects.toMatchObject({ status: 400 });
  expect(global.fetch).not.toHaveBeenCalled();
});

test('Brevo alone still works, and nothing set means no email', async () => {
  use(brevo);
  expect(mailer.isConfigured()).toBe(true);
  await mailer.sendMail(mail);
  expect(mockCreate).not.toHaveBeenCalled();
  expect(global.fetch).toHaveBeenCalledTimes(1);
  use({});
  expect(mailer.isConfigured()).toBe(false);
});
