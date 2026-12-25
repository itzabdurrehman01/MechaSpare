// services/storage.js
//
// Where uploaded files live. Public files (request photos, voice notes) get a
// URL; private files (mechanic ID documents) are only read back through an
// access-checked route.
//
//   STORAGE_DRIVER=local (default)  public:  uploads/<folder>/...   served at /uploads/...
//                                   private: private_uploads/<folder>/...  never served directly
//   STORAGE_DRIVER=mongo            kept in the database (GridFS), for hosts whose disk is wiped on restart.
//                                   Same addresses as local; counts towards the database's size.
//   STORAGE_DRIVER=s3               any S3-compatible store (AWS S3, Cloudflare R2, Backblaze, MinIO):
//                                   S3_BUCKET, S3_REGION, S3_ENDPOINT (non-AWS), S3_ACCESS_KEY_ID,
//                                   S3_SECRET_ACCESS_KEY, S3_PUBLIC_URL (public base URL for public files),
//                                   S3_PRIVATE_BUCKET (a bucket that isn't public, for private files; needed
//                                   where a whole bucket is either public or private, as on Supabase)
//                                   Files saved in the database before switching to s3 keep working.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const driver = () => (process.env.STORAGE_DRIVER || 'local').toLowerCase();

// ---- Content sniffing: trust the bytes, not the declared type ----
const SIGNATURES = [
  { ext: '.jpg', mime: 'image/jpeg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: '.png', mime: 'image/png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: '.webp', mime: 'image/webp', test: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
  { ext: '.pdf', mime: 'application/pdf', test: (b) => b.subarray(0, 5).toString() === '%PDF-' },
  { ext: '.webm', mime: 'audio/webm', test: (b) => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 },
  { ext: '.ogg', mime: 'audio/ogg', test: (b) => b.subarray(0, 4).toString() === 'OggS' },
  { ext: '.m4a', mime: 'audio/mp4', test: (b) => b.subarray(4, 8).toString() === 'ftyp' },
  { ext: '.mp3', mime: 'audio/mpeg', test: (b) => b.subarray(0, 3).toString() === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) },
];
// Phones record video in the same containers as voice notes, so it's only looked for where a video is expected.
const VIDEO_MIME = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm' };
const sniffVideo = (b) => {
  if (b.length <= 12) return null;
  const as = (ext) => ({ ext, mime: VIDEO_MIME[ext] });
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return as('.webm');
  if (b.subarray(4, 8).toString() !== 'ftyp') return null;
  const brand = b.subarray(8, 12).toString();
  if (brand === 'qt  ') return as('.mov');
  return /^(isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|3gp|dash|hvc1)/.test(brand) ? as('.mp4') : null; // not audio (M4A) or HEIC photos
};
const sniff = (buffer) => SIGNATURES.find((s) => buffer.length > 12 && s.test(buffer)) || null;

let s3 = null;
const s3Client = () => {
  if (s3) return s3;
  const { S3Client } = require('@aws-sdk/client-s3');
  s3 = new S3Client({
    region: process.env.S3_REGION || 'auto',
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: !!process.env.S3_ENDPOINT,
    // Not every S3-compatible store knows Amazon's newer checksums.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
  });
  return s3;
};
const s3Bucket = (key) => (key.startsWith('private/') && process.env.S3_PRIVATE_BUCKET) || process.env.S3_BUCKET;

// ---- Files kept in the database ----
const bucket = () => {
  const mongoose = require('mongoose');
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'files' });
};
const findInDb = async (key) => (await bucket().find({ filename: key }).limit(1).toArray())[0] || null;

/** Serves /uploads/<folder>/<name> when files live in the database. */
const serveFromDb = async (req, res, next) => {
  if (driver() === 'local' || !['GET', 'HEAD'].includes(req.method)) return next();
  const m = /^\/([a-z-]+)\/([\w.-]+)$/.exec(req.path);
  try {
    const file = m && await findInDb(`public/${m[1]}/${m[2]}`);
    if (!file) return res.status(404).json({ message: 'File not found' });
    res.set({ 'Content-Type': file.metadata?.contentType || 'application/octet-stream', 'Cache-Control': 'public, max-age=604800', 'Accept-Ranges': 'bytes' });
    // iPhones ask for audio in pieces.
    let start = 0; let end = file.length - 1;
    const range = req.range(file.length);
    if (range === -1) return res.status(416).set('Content-Range', `bytes */${file.length}`).end();
    if (Array.isArray(range) && range.type === 'bytes' && range.length === 1) {
      ({ start, end } = range[0]);
      res.status(206).set('Content-Range', `bytes ${start}-${end}/${file.length}`);
    }
    res.set('Content-Length', String(end - start + 1));
    if (req.method === 'HEAD') return res.end();
    return bucket().openDownloadStream(file._id, { start, end: end + 1 }).on('error', () => res.destroy()).pipe(res);
  } catch (err) { return next(err); }
};

const KEY = /^(public|private)\/[a-z-]+\/[\w.-]+$/;

const write = async (key, buffer, contentType) => {
  const isPrivate = key.startsWith('private/');
  const [, folder, name] = key.split('/');
  if (driver() === 's3') {
    const { PutObjectCommand } = require('@aws-sdk/client-s3');
    await s3Client().send(new PutObjectCommand({ Bucket: s3Bucket(key), Key: key, Body: buffer, ContentType: contentType, CacheControl: isPrivate ? 'private, no-store' : 'public, max-age=604800' }));
  } else if (driver() === 'mongo') {
    await new Promise((resolve, reject) => {
      bucket().openUploadStream(key, { metadata: { contentType } }).on('finish', resolve).on('error', reject).end(buffer);
    });
  } else {
    const dir = path.join(ROOT, isPrivate ? 'private_uploads' : 'uploads', folder);
    fs.mkdirSync(dir, { recursive: true });
    await fs.promises.writeFile(path.join(dir, name), buffer);
  }
};

/**
 * Save an upload. Returns { key, url } (url only for public files).
 * folder: e.g. 'requests', 'voice', 'documents'
 */
const save = async ({ buffer, folder, ext, contentType, isPrivate = false, owner }) => {
  // Private files carry their owner's id, so nobody can attach someone else's upload.
  const name = `${owner ? `${owner}-` : ''}${Date.now().toString(36)}-${crypto.randomBytes(8).toString('hex')}${ext}`;
  const key = `${isPrivate ? 'private' : 'public'}/${folder}/${name}`;
  await write(key, buffer, contentType);
  if (isPrivate) return { key };
  return { key, url: driver() === 's3' ? `${(process.env.S3_PUBLIC_URL || '').replace(/\/$/, '')}/${key}` : `/uploads/${folder}/${name}` };
};

/** Read a stored file back (for private files). Returns { stream, contentType } or null. */
const read = async (key) => {
  if (!KEY.test(key)) return null;
  const ext = path.extname(key);
  const video = key.startsWith('private/documents/') && VIDEO_MIME[ext];
  const contentType = video || (SIGNATURES.find((s) => s.ext === ext) || {}).mime || 'application/octet-stream';
  if (driver() === 's3') {
    const { GetObjectCommand } = require('@aws-sdk/client-s3');
    try {
      const out = await s3Client().send(new GetObjectCommand({ Bucket: s3Bucket(key), Key: key }));
      return { stream: out.Body, contentType };
    } catch (err) {
      if (err.$metadata?.httpStatusCode !== 404) throw err; // else it may still be in the database
    }
  }
  if (driver() !== 'local') {
    const file = await findInDb(key);
    return file ? { stream: bucket().openDownloadStream(file._id), contentType } : null;
  }
  const [scope, folder, name] = key.split('/');
  const file = path.join(ROOT, scope === 'private' ? 'private_uploads' : 'uploads', folder, name);
  if (!fs.existsSync(file)) return null;
  return { stream: fs.createReadStream(file), contentType };
};

const remove = async (key) => {
  if (!KEY.test(key || '')) return;
  if (driver() === 's3') {
    const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
    await s3Client().send(new DeleteObjectCommand({ Bucket: s3Bucket(key), Key: key })).catch(() => {});
  }
  if (driver() !== 'local') {
    const file = await findInDb(key).catch(() => null);
    if (file) await bucket().delete(file._id).catch(() => {});
    return;
  }
  const [scope, folder, name] = key.split('/');
  fs.promises.unlink(path.join(ROOT, scope === 'private' ? 'private_uploads' : 'uploads', folder, name)).catch(() => {});
};

// Marks whose public file it is without showing their account id in the address.
const ownerTag = (userId) => crypto.createHmac('sha256', process.env.JWT_SECRET || 'local').update(String(userId)).digest('hex').slice(0, 12);

// A public URL we issued ourselves (so clients can't attach arbitrary links),
// and with `owner`, one that this person uploaded.
const isOurPublicUrl = (url, folder, owner) => {
  if (typeof url !== 'string') return false;
  const base = (process.env.S3_PUBLIC_URL || '').replace(/\/$/, '');
  const start = [`/uploads/${folder}/`, base && `${base}/public/${folder}/`].find((s) => s && url.startsWith(s));
  const name = start && url.slice(start.length);
  return !!name && /^[\w.-]+$/.test(name) && (!owner || name.startsWith(`${ownerTag(owner)}-`));
};

/** Remove a public file by the address customers see. */
const removeUrl = (url) => remove(`public/${String(url).split('/').slice(-2).join('/')}`);

/** Every stored file that isn't already in the database, as { key, size }. */
async function* listFiles() {
  if (driver() === 's3') {
    const { ListObjectsV2Command } = require('@aws-sdk/client-s3');
    for (const scope of ['public/', 'private/']) {
      let next;
      do {
        const out = await s3Client().send(new ListObjectsV2Command({ Bucket: s3Bucket(scope), Prefix: scope, ContinuationToken: next }));
        for (const o of out.Contents || []) if (o.Size > 0 && KEY.test(o.Key)) yield { key: o.Key, size: o.Size };
        next = out.IsTruncated ? out.NextContinuationToken : undefined;
      } while (next);
    }
    return;
  }
  if (driver() !== 'local') return;
  for (const [scope, dir] of [['public', 'uploads'], ['private', 'private_uploads']]) {
    const root = path.join(ROOT, dir);
    if (!fs.existsSync(root)) continue;
    for (const folder of fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory())) {
      for (const f of fs.readdirSync(path.join(root, folder.name), { withFileTypes: true }).filter((e) => e.isFile())) {
        const key = `${scope}/${folder.name}/${f.name}`;
        if (KEY.test(key)) yield { key, size: fs.statSync(path.join(root, folder.name, f.name)).size };
      }
    }
  }
}

/** Put a file back under the key it had (restoring a backup). */
const putBack = async (key, buffer) => {
  if (!KEY.test(key)) throw new Error(`Not a stored file: ${key}`);
  const contentType = (key.startsWith('private/documents/') && VIDEO_MIME[path.extname(key)]) || SIGNATURES.find((s) => s.ext === path.extname(key))?.mime || 'application/octet-stream';
  return write(key, buffer, contentType);
};

module.exports = { ownerTag, listFiles, putBack, removeUrl, save, read, remove, sniff, sniffVideo, isOurPublicUrl, driver, serveFromDb };
