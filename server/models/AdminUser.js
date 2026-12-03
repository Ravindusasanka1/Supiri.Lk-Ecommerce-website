const mongoose = require('mongoose');

const ADMIN_ROLES = ['admin', 'manager', 'viewer'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Credentials live in Firebase Authentication and are never stored in this collection.
const adminUserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: EMAIL_REGEX,
    },
    firebaseUid: { type: String, unique: true, sparse: true },
    role: {
      type: String,
      enum: ADMIN_ROLES,
      default: 'admin',
    },
    active: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminUser' },
  },
  { timestamps: true }
);

const AdminUser = mongoose.model('AdminUser', adminUserSchema);
AdminUser.ROLES = ADMIN_ROLES;

module.exports = AdminUser;

