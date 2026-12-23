// routes/partImages.js — admin photo uploads for spare parts.
// Files are stored on this machine in uploads/parts and served at /uploads/parts/<file>.

const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { param } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const SparePart = require('../models/SparePart');
const storage = require('../services/storage');

const router = express.Router();
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'parts');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

// Kept in memory, checked, then saved through the storage service (disk or cloud).
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => (TYPES[file.mimetype] ? cb(null, true) : cb(new Error('Use a JPG, PNG or WebP image'))),
});


// @route   POST /api/spare-parts/:id/images   (multipart field "image")
// @desc    Add a photo; it becomes the main image
// @access  Private (Admin)
router.post('/:id([0-9a-fA-F]{24})/images', verifyToken, authorize('admin'), [param('id').isMongoId()], validate, (req, res, next) => {
  upload.single('image')(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.code === 'LIMIT_FILE_SIZE' ? 'Images must be 3 MB or smaller' : err.message });
    next();
  });
}, asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Choose an image to upload' });
  const part = await SparePart.findById(req.params.id);
  if (!part) return res.status(404).json({ message: 'Spare part not found' });
  const type = storage.sniff(req.file.buffer);
  if (!type || !['.jpg', '.png', '.webp'].includes(type.ext)) return res.status(400).json({ message: 'Use a JPG, PNG or WebP image' });
  const saved = await storage.save({ buffer: req.file.buffer, folder: 'parts', ext: type.ext, contentType: type.mime });
  part.images.forEach((img) => { img.isPrimary = false; });
  part.images.unshift({ url: saved.url, alt: part.name, isPrimary: true });
  await part.save();
    require('../middleware/cacheResponse').clearPartsCache();
  res.status(201).json({ message: 'Photo added', images: part.images });
}));

// @route   DELETE /api/spare-parts/:id/images/:imageId
// @desc    Remove a photo (uploaded files are deleted from disk)
// @access  Private (Admin)
router.delete('/:id([0-9a-fA-F]{24})/images/:imageId', verifyToken, authorize('admin'), [param('imageId').isMongoId()], validate, asyncHandler(async (req, res) => {
  const part = await SparePart.findById(req.params.id);
  if (!part) return res.status(404).json({ message: 'Spare part not found' });
  const img = part.images.id(req.params.imageId);
  if (!img) return res.status(404).json({ message: 'Image not found' });

  // Delete the file if it's one we stored (local disk or cloud).
  const marker = '/uploads/parts/';
  if (img.url.includes(marker)) {
    const file = path.basename(img.url.split(marker)[1]);
    fs.unlink(path.join(UPLOAD_DIR, file), () => {});
  } else if (process.env.S3_PUBLIC_URL && img.url.startsWith(process.env.S3_PUBLIC_URL)) {
    storage.remove(img.url.slice(process.env.S3_PUBLIC_URL.replace(/\/$/, '').length + 1));
  }
  img.deleteOne();
  if (part.images.length && !part.images.some((i) => i.isPrimary)) part.images[0].isPrimary = true;
  await part.save();
    require('../middleware/cacheResponse').clearPartsCache();
  res.json({ message: 'Photo removed', images: part.images });
}));

module.exports = router;
