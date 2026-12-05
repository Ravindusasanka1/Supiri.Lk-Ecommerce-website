const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '../..');
const existenceCache = new Map();

/**
 * Rewrite a local storefront product image path (.jpg/.jpeg/.png) to its .webp
 * sibling when that .webp file exists on disk. Remote URLs and missing targets
 * pass through unchanged.
 */
function webpIfAvailable(imagePath) {
  if (!imagePath || typeof imagePath !== 'string') return imagePath;
  const trimmed = imagePath.trim();
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return imagePath;

  const match = /^(\/?)(assets\/products\/.+)\.(?:jpe?g|png)$/i.exec(trimmed);
  if (!match) return imagePath;

  const webpRel = match[2] + '.webp';
  let exists = existenceCache.get(webpRel);
  if (exists === undefined) {
    exists = fs.existsSync(path.join(REPO_ROOT, webpRel));
    existenceCache.set(webpRel, exists);
  }
  return exists ? match[1] + webpRel : imagePath;
}

module.exports = { webpIfAvailable };
