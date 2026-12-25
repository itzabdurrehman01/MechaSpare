// utils/backupTar.js
// The backup an admin downloads: the database, then every uploaded photo and
// document under files/. Nothing is written to disk for the photos, since the
// live server has very little of it.
const fs = require('fs');
const path = require('path');
const { tarFile, tarEnd } = require('./tar');
const storage = require('../services/storage');

const readAll = async (stream) => {
  const chunks = [];
  for await (const c of stream) chunks.push(c);
  return Buffer.concat(chunks);
};

async function* backupTar({ name, dir }) {
  for (const file of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, file);
    yield* tarFile(`${name}/${file}`, fs.statSync(full).size, fs.createReadStream(full));
  }
  const missing = [];
  const pack = async ({ key }) => {
    try {
      const found = await storage.read(key);
      if (found) return { key, data: await readAll(found.stream) };
      missing.push(key);
    } catch (err) { missing.push(`${key} (${err.message})`); }
    return null;
  };
  // Fetched a few at a time, so many photos don't take minutes.
  let batch = [];
  const flush = async function* flush() {
    const files = await Promise.all(batch.map(pack));
    batch = [];
    for (const f of files) if (f) yield* tarFile(`${name}/files/${f.key}`, f.data.length, f.data);
  };
  try {
    for await (const file of storage.listFiles()) {
      batch.push(file);
      if (batch.length === 6) yield* flush();
    }
  } catch (err) { missing.push(`The list of photos couldn’t be read: ${err.message}`); }
  yield* flush();
  if (missing.length) {
    const note = Buffer.from(`These couldn't be included:\n${missing.join('\n')}\n`);
    yield* tarFile(`${name}/files/MISSING.txt`, note.length, note);
  }
  yield tarEnd();
}

module.exports = { backupTar };
