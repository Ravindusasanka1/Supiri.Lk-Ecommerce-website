// Never show raw driver, TLS or stack text in the admin UI.
const TECHNICAL_ERROR_TEXT = /(ssl|tls|mongodb|mongoose|mongo[a-z]*error|econnrefused|etimedout|enotfound|eai_again|getaddrinfo|topology|server selection|\bat .+:\d+:\d+|stack trace)/i;

function safeErrorMessage(err, fallback) {
  const raw = err && err.message ? String(err.message).trim() : '';
  if (!raw) return fallback || 'Something went wrong. Please try again.';
  if (TECHNICAL_ERROR_TEXT.test(raw)) {
    return fallback || 'The server is having trouble right now. Please try again in a moment.';
  }
  return raw;
}

// Admin pages read and write the Express API in server/. There is no localStorage data store any more.
(function () {
  const API_BASE = (window.SUPIRI_API_BASE || "https://producing-currently-exceed-addressed.trycloudflare.com").replace(/\/+$/, "");

  async function authHeaders() {
    if (typeof firebase === 'undefined' || !firebase.auth) return {};
    const user = firebase.auth().currentUser;
    if (!user) return {};
    try {
      return { Authorization: 'Bearer ' + (await user.getIdToken()) };
    } catch (err) {
      return {};
    }
  }

  async function apiFetch(url, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const headers = { Accept: 'application/json', ...(await authHeaders()), ...(options.headers || {}) };
    let body = options.body;

    // File uploads pass FormData through untouched; the browser sets the multipart Content-Type itself.
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    if (body !== undefined && body !== null && typeof body !== "string" && !isForm) {
      body = JSON.stringify(body);
    }

    const hasContentType = Object.keys(headers).some(
      (k) => k.toLowerCase() === "content-type"
    );
    if (body !== undefined && body !== null && !isForm && !hasContentType) {
      headers["Content-Type"] = "application/json";
    }

    const fetchOptions = { method, headers, credentials: 'include' };
    if (body !== undefined && body !== null) {
      fetchOptions.body = body;
    }

    let res;
    try {
      res = await fetch(API_BASE + "/api" + url, fetchOptions);
    } catch (err) {
      throw new Error(
        "Cannot reach the API server at " +
          API_BASE +
          ". Start it with: cd server and npm start"
      );
    }

    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (err) {
        data = null;
      }
    }

    if (!res.ok) {
      const serverMessage = data && (data.error || data.message);
      const fallback =
        res.status >= 500
          ? 'The server is having trouble right now. Please try again in a moment.'
          : 'Request failed (' + res.status + ').';
      throw new Error(safeErrorMessage({ message: serverMessage }, fallback));
    }

    return data;
  }

  window.apiFetch = apiFetch;
  window.safeErrorMessage = safeErrorMessage;
  window.apiAuthHeaders = authHeaders;
})();

function showError(err){console.error(err);alert(safeErrorMessage(err));}

// Escapes untrusted text before it is placed inside innerHTML (admin tables).
function escapeHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
window.escapeHtml = escapeHtml;
