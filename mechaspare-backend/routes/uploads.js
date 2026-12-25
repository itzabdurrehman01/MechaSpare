// routes/uploads.js
// Uploads from customers and mechanics. Each kind has its own size and type rules.

const express = require('express');
const multer = require('multer');
const { verifyToken } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const storage = require('../services/storage');
const UploadPart = require('../models/UploadPart');

const router = express.Router();

const KINDS = {
  'request-photo': { folder: 'requests', maxMb: 6, types: ['.jpg', '.png', '.webp'], roles: ['customer'], isPrivate: false },
  'voice-note': { folder: 'voice', maxMb: 3, types: ['.webm', '.ogg', '.m4a', '.mp3'], roles: ['customer', 'mechanic'], isPrivate: false },
  // The person's own photo.
  avatar: { folder: 'avatars', maxMb: 4, types: ['.jpg', '.png', '.webp'], roles: ['customer', 'mechanic'], isPrivate: false, tagged: true },
  // A live selfie, compared with the CNIC by an admin. Kept with the ID documents.
  selfie: { folder: 'documents', maxMb: 6, types: ['.jpg', '.png', '.webp'], roles: ['customer', 'mechanic'], isPrivate: true },
  // Before and after a repair, and the past work on a mechanic's profile.
  'job-photo': { folder: 'jobs', maxMb: 6, types: ['.jpg', '.png', '.webp'], roles: ['mechanic'], isPrivate: false, tagged: true },
  'work-photo': { folder: 'work', maxMb: 6, types: ['.jpg', '.png', '.webp'], roles: ['mechanic'], isPrivate: false, tagged: true },
  'mechanic-document': { folder: 'documents', maxMb: 8, types: ['.jpg', '.png', '.webp', '.pdf'], roles: ['customer', 'mechanic'], isPrivate: true },
  // A photo or short video of a repair, for a mechanic's application.
  'work-demo': { folder: 'documents', maxMb: 20, types: ['.jpg', '.png', '.webp', '.mp4', '.mov', '.webm'], roles: ['customer', 'mechanic'], isPrivate: true, video: true },
};

const receive = (maxMb) => multer({ storage: multer.memoryStorage(), limits: { fileSize: maxMb * 1024 * 1024, files: 1 } }).single('file');

// Some hosts refuse requests over 4.5 MB, so the website sends larger files in pieces:
// ?upload=<id>&part=0&parts=3, in order. The last piece gets the normal answer.
const joinParts = async (req, res, next) => {
  const { upload } = req.query;
  if (!upload || !req.file) return next();
  const part = Number(req.query.part); const parts = Number(req.query.parts);
  const maxBytes = req.uploadKind.maxMb * 1024 * 1024;
  if (!/^[\w-]{8,64}$/.test(String(upload)) || !Number.isInteger(part) || !Number.isInteger(parts) || parts < 1 || parts > 20 || part < 0 || part >= parts) {
    return res.status(400).json({ message: 'That upload isn’t valid. Please try again.' });
  }
  const owner = req.user._id;
  if (part === 0) await UploadPart.deleteMany({ owner }); // one unfinished upload per person
  const mine = { owner, upload: String(upload) };
  const [{ size = 0 } = {}] = await UploadPart.aggregate([{ $match: { ...mine, part: { $ne: part } } }, { $group: { _id: null, size: { $sum: { $binarySize: '$data' } } } }]);
  if (size + req.file.size > maxBytes) {
    await UploadPart.deleteMany(mine);
    return res.status(400).json({ message: `Files must be ${req.uploadKind.maxMb} MB or smaller` });
  }
  await UploadPart.updateOne({ ...mine, part }, { $set: { data: req.file.buffer } }, { upsert: true });
  if (part < parts - 1) return res.status(202).json({ received: part });

  const saved = await UploadPart.find(mine).sort({ part: 1 });
  await UploadPart.deleteMany(mine);
  if (saved.length !== parts) return res.status(400).json({ message: 'Part of the file didn’t arrive. Please try again.' });
  req.file.buffer = Buffer.concat(saved.map((p) => p.data));
  req.file.size = req.file.buffer.length;
  return next();
};

// @route   POST /api/uploads/:kind   (multipart field "file")
router.post('/:kind', verifyToken, (req, res, next) => {
  const kind = KINDS[req.params.kind];
  if (!kind) return res.status(404).json({ message: 'Unknown upload type' });
  if (!kind.roles.includes(req.user.role)) return res.status(403).json({ message: 'You can’t upload this' });
  req.uploadKind = kind;
  return receive(kind.maxMb)(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.code === 'LIMIT_FILE_SIZE' ? `Files must be ${kind.maxMb} MB or smaller` : err.message });
    return next();
  });
}, asyncHandler(joinParts), asyncHandler(async (req, res) => {
  const kind = req.uploadKind;
  if (!req.file) return res.status(400).json({ message: 'Choose a file to upload' });
  if (req.file.size > kind.maxMb * 1024 * 1024) return res.status(400).json({ message: `Files must be ${kind.maxMb} MB or smaller` });
  const type = (kind.video && storage.sniffVideo(req.file.buffer)) || storage.sniff(req.file.buffer);
  if (!type || !kind.types.includes(type.ext)) {
    return res.status(400).json({ message: `That file type isn’t accepted here. Use ${kind.types.join(', ').replace(/\./g, '').toUpperCase()}.` });
  }
  const saved = await storage.save({ buffer: req.file.buffer, folder: kind.folder, ext: type.ext, contentType: type.mime, isPrivate: kind.isPrivate, owner: kind.isPrivate ? String(req.user._id) : kind.tagged ? storage.ownerTag(req.user._id) : undefined });
  res.status(201).json(kind.isPrivate ? { key: saved.key, type: type.ext.slice(1) } : { url: saved.url, type: type.ext.slice(1) });
}));

module.exports = router;
