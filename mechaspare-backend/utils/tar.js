// utils/tar.js
// Packs files into one .tar file, which Windows, Mac and Linux can all open.

// Names over 100 letters are split at a folder, the way the ustar format does it.
const splitName = (name) => {
  if (Buffer.byteLength(name) <= 100) return ['', name];
  for (let i = name.indexOf('/'); i !== -1; i = name.indexOf('/', i + 1)) {
    if (Buffer.byteLength(name.slice(i + 1)) <= 100 && Buffer.byteLength(name.slice(0, i)) <= 155) return [name.slice(0, i), name.slice(i + 1)];
  }
  throw new Error(`File name too long for the archive: ${name}`);
};

const header = (fullName, size) => {
  const [prefix, name] = splitName(fullName);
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
  h.write(prefix, 345, 155, 'utf8');
  const sum = h.reduce((t, b) => t + b, 0);
  h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return h;
};

/** One file's bytes, from a buffer or a stream of exactly `size` bytes. */
async function* tarFile(name, size, content) {
  yield header(name, size);
  let sent = 0;
  if (Buffer.isBuffer(content)) { sent = content.length; yield content; } else for await (const chunk of content) { sent += chunk.length; yield chunk; }
  if (sent !== size) throw new Error(`${name} changed while it was being packed`);
  if (size % 512) yield Buffer.alloc(512 - (size % 512));
}

const tarEnd = () => Buffer.alloc(1024);

module.exports = { tarFile, tarEnd };
