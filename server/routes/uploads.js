/**
 * File upload routes for Firebase Storage (EER-88).
 * Handles image uploads for product colors and other admin assets.
 */

const express = require('express');
const { storage } = require('../firebase');
const requireAdmin = require('../middleware/requireAdmin');
const { logServerError } = require('../utils/errors');

const router = express.Router();
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

/**
 * POST /api/uploads/image
 * Upload an image file to Firebase Storage.
 * Returns { url: "https://..." } with the public download URL.
 */
router.post('/image', requireAdmin, async (req, res) => {
  try {
    // Expect: multipart/form-data with 'file' field
    if (!req.file) {
      return res.status(400).json({ error: 'No file provided' });
    }

    const file = req.file;
    const bucket = storage.bucket();

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      return res.status(400).json({ error: 'File too large (max 5 MB)' });
    }

    // Validate file type (images only)
    if (!file.mimetype.startsWith('image/')) {
      return res.status(400).json({ error: 'Only image files are allowed' });
    }

    // Generate unique filename: products/timestamp-random.ext
    const ext = file.originalname.split('.').pop().toLowerCase();
    const filename = `products/${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${ext}`;

    const fileUpload = bucket.file(filename);

    // Upload to Firebase Storage
    await fileUpload.save(file.buffer, {
      metadata: {
        contentType: file.mimetype,
        metadata: {
          uploadedAt: new Date().toISOString(),
          uploadedBy: req.user?.email || 'admin',
        },
      },
    });

    // Make file public and get download URL
    await fileUpload.makePublic();
    const url = `https://storage.googleapis.com/${bucket.name}/${filename}`;

    return res.status(201).json({ url });
  } catch (err) {
    logServerError('POST /api/uploads/image', err);
    return res.status(500).json({ error: 'Upload failed' });
  }
});

module.exports = router;
