// src/config/ratingTags.js — quick words to pick with the stars. The server has the same lists (utils/ratingTags.js).
export const FOR_MECHANIC = { good: ['Punctual', 'Fair price', 'Fixed properly', 'Polite', 'Explained the work'], bad: ['Late', 'Too expensive', 'Not fixed', 'Rude'] };
export const FOR_CUSTOMER = { good: ['Polite', 'Clear location', 'Paid on time', 'Described it well'], bad: ['Hard to find', 'Kept me waiting', 'Rude'] };
/** 4 and 5 stars ask what went well, 1 and 2 what didn't, 3 shows both. */
export const tagsFor = ({ good, bad }, stars) => (stars >= 4 ? good : stars === 3 ? [...good, ...bad] : stars ? bad : []);
