// utils/cantWork.js — what stops an approved mechanic from taking jobs right now.
const Settings = require('../models/Settings');
const rules = require('./jobRules');
const selfie = require('./selfie');
const { balanceFor } = require('./payouts');

/** { message, code, ... } or null. */
const cantWork = async (mechanic) => {
  const paused = await rules.pauseOf(mechanic.user._id || mechanic.user);
  if (paused) return { code: 'paused', message: rules.pauseMessage(paused.until, 'mechanic', paused.reason), pausedUntil: paused.until };
  const { blocked } = await selfie.stateOf(mechanic);
  if (blocked) return { code: 'selfie', message: blocked };
  const { walletMinimum } = await Settings.current();
  const { balance } = await balanceFor(mechanic._id);
  if (balance < walletMinimum) return { code: 'wallet', message: `Your wallet is at PKR ${balance.toLocaleString('en-US')}. Top it up to PKR ${walletMinimum.toLocaleString('en-US')} or more to take jobs.` };
  return null;
};

module.exports = { cantWork };
