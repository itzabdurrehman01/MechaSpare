// services/payments/jazzcash.js
//
// JazzCash "Page Redirection" (v1.1): we post a signed form to JazzCash, the
// customer pays with their JazzCash wallet or card there, and JazzCash posts the
// result back to our return URL, also signed.
//
// Settings: JAZZCASH_MERCHANT_ID, JAZZCASH_PASSWORD, JAZZCASH_INTEGRITY_SALT,
//           JAZZCASH_SANDBOX=true for the test environment.
// Written to JazzCash's published integration guide; check it against your
// merchant account's sandbox before going live.

const crypto = require('crypto');

const cfg = () => ({
  merchantId: process.env.JAZZCASH_MERCHANT_ID,
  password: process.env.JAZZCASH_PASSWORD,
  salt: process.env.JAZZCASH_INTEGRITY_SALT,
  url: process.env.JAZZCASH_SANDBOX === 'false'
    ? 'https://payments.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/'
    : 'https://sandbox.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/'
});

const enabled = () => {
  const c = cfg();
  return !!(c.merchantId && c.password && c.salt);
};

// Pakistan time, yyyyMMddHHmmss
const pkTime = (date) => {
  const d = new Date(date.getTime() + 5 * 3600_000);
  return d.toISOString().replace(/[-:T]/g, '').slice(0, 14);
};

// HMAC-SHA256 over the salt and every non-empty pp_ field, sorted by name, joined with &.
const sign = (fields, salt) => {
  const values = Object.keys(fields)
    .filter((k) => k.startsWith('pp_') && k !== 'pp_SecureHash' && fields[k] !== '' && fields[k] != null)
    .sort()
    .map((k) => fields[k]);
  return crypto.createHmac('sha256', salt).update([salt, ...values].join('&')).digest('hex').toUpperCase();
};

const start = ({ payment, returnUrl, description }) => {
  const c = cfg();
  const now = new Date();
  const fields = {
    pp_Version: '1.1',
    pp_TxnType: '',
    pp_Language: 'EN',
    pp_MerchantID: c.merchantId,
    pp_SubMerchantID: '',
    pp_Password: c.password,
    pp_BankID: '',
    pp_ProductID: '',
    pp_TxnRefNo: payment.reference,
    pp_Amount: String(Math.round(payment.amount * 100)), // in paisa
    pp_TxnCurrency: 'PKR',
    pp_TxnDateTime: pkTime(now),
    pp_BillReference: payment.reference.slice(0, 20),
    pp_Description: description.slice(0, 100),
    pp_TxnExpiryDateTime: pkTime(new Date(now.getTime() + 60 * 60_000)),
    pp_ReturnURL: returnUrl,
    ppmpf_1: String(payment._id),
  };
  fields.pp_SecureHash = sign(fields, c.salt);
  return { type: 'form', action: c.url, fields };
};

// JazzCash posts pp_* fields back to the return URL.
const verifyReturn = (body) => {
  const c = cfg();
  const expected = sign(body, c.salt);
  if (!body.pp_SecureHash || expected !== String(body.pp_SecureHash).toUpperCase()) {
    return { ok: false, reference: body.pp_TxnRefNo, reason: 'Signature check failed' };
  }
  const paid = body.pp_ResponseCode === '000';
  return {
    ok: true,
    reference: body.pp_TxnRefNo,
    paid,
    amount: Number(body.pp_Amount) / 100,
    providerRef: body.pp_RetreivalReferenceNo || body.pp_TxnRefNo,
    reason: paid ? undefined : (body.pp_ResponseMessage || `JazzCash code ${body.pp_ResponseCode}`)
  };
};

module.exports = { id: 'jazzcash', label: 'JazzCash', enabled, start, verifyReturn, _sign: sign };
