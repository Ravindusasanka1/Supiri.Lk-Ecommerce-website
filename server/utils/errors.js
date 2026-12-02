// Turns a thrown error into a safe client response (EER-98).
// Raw driver / OpenSSL text is logged server-side and never sent to the browser.
const DATABASE_MESSAGE = 'The database is unavailable right now. Please try again in a moment.';
const GENERIC_MESSAGE = 'Something went wrong on the server. Please try again.';

const DATABASE_ERROR_NAMES = [
  'MongooseServerSelectionError',
  'MongoServerSelectionError',
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoTimeoutError',
  'MongoServerClosedError',
  'PoolClearedError',
];

const DATABASE_ERROR_CODES = ['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'ECONNRESET', 'EPIPE'];

// The exact strings Atlas/OpenSSL produce when the allowlist or network is wrong.
const DATABASE_MESSAGE_PATTERN =
  /ssl|tls|mongodb|mongoose|mongo[a-z]*error|server selection|topology was destroyed|connection \d+ to .* closed|econnrefused|etimedout|enotfound|eai_again|getaddrinfo/i;

function isDatabaseError(err) {
  if (!err) return false;
  if (DATABASE_ERROR_NAMES.includes(err.name)) return true;
  if (DATABASE_ERROR_CODES.includes(err.code)) return true;
  return DATABASE_MESSAGE_PATTERN.test(String(err.message || ''));
}

function toPublicError(err) {
  if (isDatabaseError(err)) {
    return { status: 503, message: DATABASE_MESSAGE };
  }
  return { status: 500, message: GENERIC_MESSAGE };
}

function logServerError(context, err) {
  const detail = err && (err.stack || err.message || err);
  console.error('[' + context + ']', detail);
}

module.exports = { toPublicError, isDatabaseError, logServerError, DATABASE_MESSAGE, GENERIC_MESSAGE };

