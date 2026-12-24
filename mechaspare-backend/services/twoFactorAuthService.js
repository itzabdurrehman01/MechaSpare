// services/twoFactorAuthService.js
// Two-step sign-in for admins: a 6-digit code from an authenticator app
// (Google Authenticator, Microsoft Authenticator...) or a one-time backup code.
const crypto = require('crypto');
const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const User = require('../models/User');

const FIELDS = '+twoFactorSecret +twoFactorBackupCodes +twoFactorLastStep +twoFactorFails +twoFactorLockedUntil';
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;
const STEP = 30;

const normalise = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const hash = (code) => crypto.createHash('sha256').update(normalise(code)).digest('hex');

// 10 characters without look-alikes: about 49 bits, far too many to guess.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newBackupCodes = () => Array.from({ length: 8 }, () => {
  const s = Array.from({ length: 10 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  return `${s.slice(0, 5)}-${s.slice(5)}`;
});

// The 30-second step a code belongs to, or null. Allows one step either way for slow clocks.
const matchStep = (code, secret) => {
  if (!secret || !/^\d{6}$/.test(code)) return null;
  const r = speakeasy.totp.verifyDelta({ secret, encoding: 'base32', token: code, window: 1 });
  return r ? Math.floor(Date.now() / 1000 / STEP) + r.delta : null;
};

/** Start setting up: a new secret, not used for sign-in until confirmed. */
const begin = async (user) => {
  const secret = speakeasy.generateSecret({ length: 20 }).base32;
  const saved = await User.updateOne({ _id: user._id, twoFactorEnabled: { $ne: true } }, { $set: { twoFactorSecret: secret } });
  if (!saved.matchedCount) return null;
  const url = speakeasy.otpauthURL({ secret, encoding: 'base32', label: `MechaSpare:${user.email}`, issuer: 'MechaSpare' });
  return { secret, qr: await QRCode.toDataURL(url, { margin: 1, width: 220 }) };
};

/** Turn it on once the app shows the right code. Returns the backup codes, shown only once. */
const enable = async (userId, code) => {
  const user = await User.findById(userId).select(FIELDS);
  if (!user || user.twoFactorEnabled) return null;
  const step = matchStep(normalise(code), user.twoFactorSecret);
  if (step === null) return null;
  const codes = newBackupCodes();
  user.twoFactorEnabled = true;
  user.twoFactorLastStep = step;
  user.twoFactorFails = 0;
  user.twoFactorLockedUntil = undefined;
  user.twoFactorBackupCodes = codes.map((c) => ({ code: hash(c), used: false }));
  await user.save();
  return codes;
};

/** Check a code. Each one works once, and five wrong ones lock it for 15 minutes. */
const verify = async (userId, input) => {
  const user = await User.findById(userId).select(FIELDS).lean();
  if (!user?.twoFactorEnabled) return { ok: false };
  if (user.twoFactorLockedUntil && user.twoFactorLockedUntil > new Date()) return { ok: false, locked: true };
  const code = normalise(input);
  const clear = { twoFactorFails: 0 };

  const step = matchStep(code, user.twoFactorSecret);
  if (step !== null) {
    const used = await User.updateOne(
      { _id: userId, $or: [{ twoFactorLastStep: null }, { twoFactorLastStep: { $lt: step } }] },
      { $set: { ...clear, twoFactorLastStep: step } }
    );
    if (used.modifiedCount) return { ok: true };
  } else if (code.length === 10) {
    const used = await User.updateOne(
      { _id: userId, twoFactorBackupCodes: { $elemMatch: { code: hash(code), used: false } } },
      { $set: { ...clear, 'twoFactorBackupCodes.$.used': true } }
    );
    if (used.modifiedCount) return { ok: true, backupCode: true };
  }

  const after = await User.findOneAndUpdate({ _id: userId }, { $inc: { twoFactorFails: 1 } }, { returnDocument: 'after' }).select(FIELDS).lean();
  if (after.twoFactorFails >= MAX_FAILS) {
    await User.updateOne({ _id: userId }, { $set: { twoFactorFails: 0, twoFactorLockedUntil: new Date(Date.now() + LOCK_MS) } });
    return { ok: false, locked: true };
  }
  return { ok: false };
};

const disable = (filter) => User.updateOne(filter, {
  $set: { twoFactorEnabled: false, twoFactorFails: 0 },
  $unset: { twoFactorSecret: 1, twoFactorBackupCodes: 1, twoFactorLastStep: 1, twoFactorLockedUntil: 1 }
});

const status = async (userId) => {
  const user = await User.findById(userId).select(FIELDS).lean();
  return { enabled: !!user?.twoFactorEnabled, backupCodesLeft: (user?.twoFactorBackupCodes || []).filter((c) => !c.used).length };
};

module.exports = { begin, enable, verify, disable, status };
