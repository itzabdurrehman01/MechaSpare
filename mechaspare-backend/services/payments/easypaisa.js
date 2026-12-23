// services/payments/easypaisa.js
//
// Easypaisa "Easypay" hosted checkout. Two redirects:
//   1. We post a signed form to Index.jsf; Easypaisa sends the customer back to
//      our postBackURL with an auth_token.
//   2. We send the customer to Confirm.jsf with that token; after paying,
//      Easypaisa sends them to our second postBackURL with status and orderRefNumber.
//
// Settings: EASYPAISA_STORE_ID, EASYPAISA_HASH_KEY, EASYPAISA_SANDBOX=true for testing,
//           EASYPAISA_ACCOUNT_NUMBER, EASYPAISA_USERNAME, EASYPAISA_PASSWORD (transaction inquiry).
// Easypaisa's browser redirect isn't signed, so it is never trusted on its own:
// a payment is only marked paid after Easypaisa's inquiry API confirms it.
// Written to Easypaisa's merchant integration guide; check it against your
// store's sandbox before going live.

const crypto = require('crypto');

const cfg = () => {
  const live = process.env.EASYPAISA_SANDBOX === 'false';
  const base = live ? 'https://easypay.easypaisa.com.pk/easypay' : 'https://easypaystg.easypaisa.com.pk/easypay';
  return { storeId: process.env.EASYPAISA_STORE_ID, hashKey: process.env.EASYPAISA_HASH_KEY, index: `${base}/Index.jsf`, confirm: `${base}/Confirm.jsf` };
};

const enabled = () => {
  const c = cfg();
  return !!(c.storeId && c.hashKey);
};

const pkExpiry = (date) => {
  const d = new Date(date.getTime() + 5 * 3600_000);
  const iso = d.toISOString();
  return `${iso.slice(0, 10).replace(/-/g, '')} ${iso.slice(11, 19)}`; // yyyyMMdd HHmmss
};

// AES-128-ECB of the sorted request string, base64.
const hashRequest = (params, key) => {
  const text = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  const cipher = crypto.createCipheriv('aes-128-ecb', Buffer.from(key, 'utf8').subarray(0, 16), null);
  return Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]).toString('base64');
};

const start = ({ payment, returnUrl, customer }) => {
  const c = cfg();
  const params = {
    amount: payment.amount.toFixed(1),
    autoRedirect: '1',
    emailAddr: customer?.email || '',
    expiryDate: pkExpiry(new Date(Date.now() + 60 * 60_000)),
    mobileNum: (customer?.phone || '').replace(/^\+92/, '0'),
    orderRefNum: payment.reference,
    paymentMethod: 'MA_PAYMENT_METHOD', // mobile account; CC_PAYMENT_METHOD for cards
    postBackURL: `${returnUrl}?step=token`,
    storeId: c.storeId,
  };
  return { type: 'form', action: c.index, fields: { ...params, merchantHashedReq: hashRequest(params, c.hashKey) } };
};

// Step 2 of the redirect: after Index.jsf, send the customer on to Confirm.jsf.
const continueWithToken = ({ authToken, returnUrl }) => ({
  type: 'form',
  action: cfg().confirm,
  fields: { auth_token: authToken, postBackURL: `${returnUrl}?step=done` }
});

// Ask Easypaisa what really happened to an order. Returns { paid, amount, providerRef } or null if it can't be checked.
const inquire = async (reference) => {
  const { EASYPAISA_ACCOUNT_NUMBER: accountNum, EASYPAISA_USERNAME: user, EASYPAISA_PASSWORD: pass } = process.env;
  if (!accountNum || !user || !pass) return null;
  const live = process.env.EASYPAISA_SANDBOX === 'false';
  const url = `${live ? 'https://easypay.easypaisa.com.pk' : 'https://easypaystg.easypaisa.com.pk'}/easypay-service/rest/v4/inquire-transaction`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Credentials: Buffer.from(`${user}:${pass}`).toString('base64') },
    body: JSON.stringify({ orderId: reference, storeId: cfg().storeId, accountNum })
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  if (data.responseCode !== '0000') return null;
  return {
    paid: ['PAID', 'COMPLETED', 'SUCCESS'].includes(String(data.transactionStatus || '').toUpperCase()),
    amount: data.transactionAmount != null ? Number(data.transactionAmount) : undefined,
    providerRef: data.transactionId
  };
};

// Final redirect: ?status=0000&desc=...&orderRefNumber=...  (unsigned, so confirm with inquire()).
const verifyReturn = async (query) => {
  const reference = query.orderRefNumber;
  if (!reference) return { ok: false };
  const claimsPaid = query.status === '0000';
  if (!claimsPaid) return { ok: true, reference, paid: false, reason: query.desc || `Easypaisa status ${query.status}` };
  const confirmed = await inquire(reference).catch(() => null);
  if (!confirmed) return { ok: true, reference, unconfirmed: true }; // stays pending for an admin to check
  return { ok: true, reference, paid: confirmed.paid, amount: confirmed.amount, providerRef: confirmed.providerRef, reason: confirmed.paid ? undefined : 'Easypaisa shows this payment as not completed' };
};

module.exports = { id: 'easypaisa', label: 'Easypaisa', enabled, start, continueWithToken, verifyReturn, inquire, _hashRequest: hashRequest };
