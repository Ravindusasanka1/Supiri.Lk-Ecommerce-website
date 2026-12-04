/**
 * Image upload routes (EER-88).
 * Handles product photos and colour images. The files are stored in MongoDB.
 */

const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const Image = require('../models/Image');
const requireAdmin = require('../middleware/requireAdmin');
const { logServerError } = require('../utils/errors');

const router = express.Router();
// Kept small because the photos share the database's storage quota.
const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB
// SVG is left out on purpose: it can carry scripts and would be served from the API's own origin.
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_SIZE, files: 1 } });

function receiveFile(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'File too large (max 2 MB)' : 'Upload failed';
    return res.status(400).json({ error: message });
  });
}

/**
 * POST /api/uploads/image (admin only)
 * Expects multipart/form-data with a 'file' field. Returns { url }.
 */
router.post('/image', requireAdmin, receiveFile, async (req, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'No file provided' });
    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      return res.status(400).json({ error: 'Only JPG, PNG, WEBP or GIF images are allowed' });
    }

    const image = await Image.create({
      data: file.buffer,
      contentType: file.mimetype,
      uploadedBy: req.user?.email || 'admin',
    });

    // shortcut: the URL keeps the API host used at upload time, store relative paths if the API gets deployed.
    const url = `${req.protocol}://${req.get('host')}/api/uploads/image/${image._id}`;
    return res.status(201).json({ url });
  } catch (err) {
    logServerError('POST /api/uploads/image', err);
    return res.status(500).json({ error: 'Upload failed' });
  }
});

// Public, because storefront <img> tags cannot send an admin token.
router.get('/image/:id', async (req, res) => {
  try {
    const image = mongoose.isValidObjectId(req.params.id) ? await Image.findById(req.params.id) : null;
    if (!image) return res.status(404).json({ error: 'Image not found' });
    res.set({
      'Content-Type': image.contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      // helmet defaults to same-origin, which would hide the photo from the storefront's origin.
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    return res.send(image.data);
  } catch (err) {
    logServerError('GET /api/uploads/image/:id', err);
    return res.status(500).json({ error: 'Could not load image' });
  }
});

module.exports = router;
