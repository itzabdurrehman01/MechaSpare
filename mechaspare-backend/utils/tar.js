// utils/tar.js
// Packs a flat folder into one .tar file, which Windows, Mac and Linux can all open.
const fs = require('fs');
const path = require('path');

const header = (name, size) => {
  const h = Buffer.alloc(512);
  h.write(name, 0, 100, 'utf8');
  h.write('0000600\0', 100);
  h.write('0000000\0', 108);
  h.write('0000000\0', 116);
  h.write(`${size.toString(8).padStart(11, '0')}\0`, 124);
  h.write(`${Math.floor(Date.now() / 1000).toString(8).padStart(11, '0')}\0`, 136);
  h.write('        ', 148);
  h.write('0', 156);
  h.write('ustar\x0000', 257, 'latin1');
  const sum = h.reduce((t, b) => t + b, 0);
  h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return h;
};

/** The archive's bytes, piece by piece, with every file under one folder. */
async function* tarFolder(dir) {
  const folder = path.basename(dir);
  for (const file of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, file);
    const { size } = fs.statSync(full);
    const name = `${folder}/${file}`;
    if (Buffer.byteLength(name) > 100) throw new Error(`File name too long for the archive: ${name}`);
    yield header(name, size);
    for await (const chunk of fs.createReadStream(full)) yield chunk;
    if (size % 512) yield Buffer.alloc(512 - (size % 512));
  }
  yield Buffer.alloc(1024);
}

module.exports = { tarFolder };
