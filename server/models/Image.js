const mongoose = require('mongoose');

// Uploaded product photos live in MongoDB, so the project needs no paid file storage (EER-88).
const imageSchema = new mongoose.Schema(
  {
    data: { type: Buffer, required: true },
    contentType: { type: String, required: true },
    uploadedBy: { type: String, default: 'admin' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Image', imageSchema);
