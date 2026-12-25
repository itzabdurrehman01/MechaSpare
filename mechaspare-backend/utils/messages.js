// utils/messages.js
//
// Notifications and emails in the reader's own language. Write them in English:
//   push.toUser(id, { title: say('{name} has arrived', { name }), ... })
// The Urdu is looked up in messagesUr.js when the message is sent. Plain strings
// (chat messages, an admin's own words) are never translated.
const ur = require('./messagesUr');

const fill = (text, vars, show) => text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? show(vars[k]) : m));

// Keeps a price or an English name in one piece inside an Urdu sentence.
const isolate = (s) => (/[A-Za-z0-9]/.test(s) ? `\u2068${s.replace(/^PKR /, 'PKR\u00a0')}\u2069` : s);

// A line starting with an English name would be laid out left to right; this mark says it's Urdu.
const startRight = (s) => (/[\u0600-\u06ff]/.test(s) ? `\u200f${s}` : s);

class Message {
  constructor(text, vars) { this.text = text; this.vars = vars; }

  in(lang) {
    const show = (v) => (v instanceof Message ? v.in(lang) : String(v ?? ''));
    if (lang === 'ur' && Object.hasOwn(ur, this.text)) return fill(ur[this.text], this.vars, (v) => isolate(show(v)));
    return fill(this.text, this.vars, show);
  }

  toString() { return this.in('en'); }
  toJSON() { return this.in('en'); }
}

/** A text to be shown in the reader's language. `vars` fill its {blanks} and may be say() texts too. */
const say = (text, vars = {}) => new Message(text, vars);

/** The text for this reader. A list is joined into one paragraph. */
const inLanguage = (text, lang) => {
  if (Array.isArray(text)) return text.filter(Boolean).map((t) => inLanguage(t, lang)).join(' ');
  return text instanceof Message ? text.in(lang) : text;
};

const LANGUAGES = ['en', 'ur'];
const languageOf = (user) => (LANGUAGES.includes(user?.preferences?.language) ? user.preferences.language : 'en');

/** First name, or a fallback text such as "Your mechanic". */
const firstName = (name, otherwise) => (name ? name.split(' ')[0] : say(otherwise));

/**
 * What the customer wrote on a job. The booking page saves "Flat tyre: their words" or
 * "Flat tyre - needs help"; the name of the problem is translated, their words are not.
 */
const sayIssue = (issue, otherwise) => {
  if (!issue) return say(otherwise);
  const [, label, notes] = issue.match(/^([^:]+): (.+)$/s) || [];
  if (label && Object.hasOwn(ur, label)) return say('{label}: {notes}', { label: say(label), notes });
  return say(issue.replace(/ - needs help$/, ''));
};

module.exports = { say, sayIssue, startRight, inLanguage, languageOf, firstName, LANGUAGES };
