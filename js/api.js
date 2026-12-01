// Admin pages read and write the Express API in server/. There is no localStorage data store any more.
(function () {
  const API_BASE = (window.SUPIRI_API_BASE || "http://localhost:5000").replace(/\/+$/, "");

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

    if (body !== undefined && body !== null && typeof body !== "string") {
      body = JSON.stringify(body);
    }

    const hasContentType = Object.keys(headers).some(
      (k) => k.toLowerCase() === "content-type"
    );
    if (body !== undefined && body !== null && !hasContentType) {
      headers["Content-Type"] = "application/json";
    }

    const fetchOptions = { method, headers };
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
      throw new Error(
        (data && (data.error || data.message)) ||
          "Request failed (" + res.status + ")"
      );
    }

    return data;
  }

  window.apiFetch = apiFetch;
  window.apiAuthHeaders = authHeaders;
})();

function showError(err){console.error(err);alert(err.message||"Something went wrong");}
