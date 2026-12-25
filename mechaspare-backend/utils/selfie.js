// utils/selfie.js
//
// Mechanics take a live photo of themselves doing something we pick at that moment, so
// an old photo or someone else's can't be used. An admin compares it with their CNIC.
// It's repeated every few days (Settings.selfieDays) to be sure it's still them working.
const crypto = require('crypto');
const Mechanic = require('../models/Mechanic');
const Settings = require('../models/Settings');

const PROMPTS = ['Hold up two fingers next to your face', 'Touch your nose with one finger', 'Close one eye', 'Put one hand on top of your head', 'Give a thumbs up next to your face'];
const PROMPT_LASTS = 10 * 60_000;
const DAY = 86400_000;
const KEEP = 6;

const newPrompt = async (mechanicId) => {
  const text = PROMPTS[crypto.randomInt(PROMPTS.length)];
  await Mechanic.updateOne({ _id: mechanicId }, { $set: { selfiePrompt: { text, at: new Date() } } });
  return text;
};

/**
 * { status: none | pending | approved | rejected, note, dueAt, blocked }.
 * `blocked` is what stops them taking jobs, or null.
 */
const stateOf = async (mechanic, now = Date.now()) => {
  const { selfieDays } = await Settings.current();
  const selfies = mechanic.selfies || (await Mechanic.findById(mechanic._id).select('selfies').lean())?.selfies || [];
  const last = selfies.at(-1);
  const out = { status: last?.status || 'none', note: last?.status === 'rejected' ? last.note : undefined, takenAt: last?.takenAt, dueAt: null, blocked: null };
  if (mechanic.verificationStatus !== 'approved') return out;
  if (last?.status === 'rejected') return { ...out, blocked: 'We couldn’t match your last selfie. Take a new one from your profile to take jobs again.' };
  if (!selfieDays) return out;
  if (!last) {
    // They were approved before selfies existed, so they get some days first.
    let until = mechanic.selfieGraceUntil;
    if (!until) {
      until = new Date(now + selfieDays * DAY);
      await Mechanic.updateOne({ _id: mechanic._id, selfieGraceUntil: null }, { $set: { selfieGraceUntil: until } });
    }
    out.dueAt = until;
  } else out.dueAt = new Date(+last.takenAt + selfieDays * DAY);
  if (out.dueAt <= now) out.blocked = 'It’s time for your selfie check. Take one from your profile to take jobs.';
  return out;
};

/** Off with REQUIRE_MECHANIC_DOCS=false, and in tests. */
const docsRequired = () => (process.env.REQUIRE_MECHANIC_DOCS ? process.env.REQUIRE_MECHANIC_DOCS !== 'false' : process.env.NODE_ENV !== 'test');

module.exports = { docsRequired, PROMPTS, PROMPT_LASTS, KEEP, newPrompt, stateOf };
