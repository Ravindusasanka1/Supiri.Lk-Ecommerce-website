// Firebase Admin SDK setup (EER-62). Verifies ID tokens issued to the admin panel.
// The service-account key is local only and must never be committed.
const fs = require('fs');
const path = require('path');
const { initializeApp, cert, getApps } = require('firebase-admin');
const { getAuth } = require('firebase-admin/auth');
const { getStorage } = require('firebase-admin/storage');

const configured = process.env.FIREBASE_SERVICE_ACCOUNT || './firebase-service-account.json';
const keyPath = path.isAbsolute(configured) ? configured : path.join(__dirname, configured);

if (!fs.existsSync(keyPath)) {
  throw new Error(
    'Firebase service account key missing at ' + keyPath + '. ' +
    'Download it from Firebase console > Project settings > Service accounts > ' +
    'Generate new private key, save it as server/firebase-service-account.json.'
  );
}

if (!getApps().length) {
  initializeApp({ credential: cert(require(keyPath)) });
}

module.exports = {
  auth: getAuth(),
  storage: getStorage(),
};

