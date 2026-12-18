// routes/partImages.js — admin photo uploads for spare parts.
// Files are stored on this machine in uploads/parts and served at /uploads/parts/<file>.

const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { param } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const SparePart = require('../models/SparePart');

const router = express.Router();
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'parts');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    // Random names: never trust the uploaded filename.
    filename: (req, file, cb) => cb(null, `${req.params.id}-${crypto.randomBytes(6).toString('hex')}${TYPES[file.mimetype]}`),
  }),
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => (TYPES[file.mimetype] ? cb(null, true) : cb(new Error('Use a JPG, PNG or WebP image'))),
});

// Stored relative; the website/app puts its own backend address in front.
const publicUrl = (req, file) => `/uploads/parts/${file}`;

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
  if (!part) {
    fs.unlink(req.file.path, () => {});
    return res.status(404).json({ message: 'Spare part not found' });
  }
  part.images.forEach((img) => { img.isPrimary = false; });
  part.images.unshift({ url: publicUrl(req, req.file.filename), alt: part.name, isPrimary: true });
  await part.save();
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

  const marker = '/uploads/parts/';
  if (img.url.includes(marker)) {
    const file = path.basename(img.url.split(marker)[1]);
    fs.unlink(path.join(UPLOAD_DIR, file), () => {});
  }
  img.deleteOne();
  if (part.images.length && !part.images.some((i) => i.isPrimary)) part.images[0].isPrimary = true;
  await part.save();
  res.json({ message: 'Photo removed', images: part.images });
}));

module.exports = router;
