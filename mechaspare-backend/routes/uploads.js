// routes/uploads.js
// Uploads from customers and mechanics. Each kind has its own size and type rules.

const express = require('express');
const multer = require('multer');
const { verifyToken } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const storage = require('../services/storage');

const router = express.Router();

const KINDS = {
  'request-photo': { folder: 'requests', maxMb: 6, types: ['.jpg', '.png', '.webp'], roles: ['customer'], isPrivate: false },
  'voice-note': { folder: 'voice', maxMb: 3, types: ['.webm', '.ogg', '.m4a', '.mp3'], roles: ['customer', 'mechanic'], isPrivate: false },
  'mechanic-document': { folder: 'documents', maxMb: 8, types: ['.jpg', '.png', '.webp', '.pdf'], roles: ['customer', 'mechanic'], isPrivate: true },
};

const memory = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } });

// @route   POST /api/uploads/:kind   (multipart field "file")
router.post('/:kind', verifyToken, (req, res, next) => {
  const kind = KINDS[req.params.kind];
  if (!kind) return res.status(404).json({ message: 'Unknown upload type' });
  if (!kind.roles.includes(req.user.role)) return res.status(403).json({ message: 'You can’t upload this' });
  req.uploadKind = kind;
  return memory.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.code === 'LIMIT_FILE_SIZE' ? `Files must be ${kind.maxMb} MB or smaller` : err.message });
    return next();
  });
}, asyncHandler(async (req, res) => {
  const kind = req.uploadKind;
  if (!req.file) return res.status(400).json({ message: 'Choose a file to upload' });
  if (req.file.size > kind.maxMb * 1024 * 1024) return res.status(400).json({ message: `Files must be ${kind.maxMb} MB or smaller` });
  const type = storage.sniff(req.file.buffer);
  if (!type || !kind.types.includes(type.ext)) {
    return res.status(400).json({ message: `That file type isn’t accepted here. Use ${kind.types.join(', ').replace(/\./g, '').toUpperCase()}.` });
  }
  const saved = await storage.save({ buffer: req.file.buffer, folder: kind.folder, ext: type.ext, contentType: type.mime, isPrivate: kind.isPrivate, owner: kind.isPrivate ? String(req.user._id) : undefined });
  res.status(201).json(kind.isPrivate ? { key: saved.key, type: type.ext.slice(1) } : { url: saved.url, type: type.ext.slice(1) });
}));

module.exports = router;
