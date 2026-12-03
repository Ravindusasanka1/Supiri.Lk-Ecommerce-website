/**
 * Storefront Catalog Loader (EER-101)
 * Loads active products from GET /api/products, normalizes through ProductSchema,
 * and caches briefly in memory + sessionStorage (60s TTL). No hardcoded fallback.
 */
(function (window) {
  'use strict';

  var CACHE_KEY = 'supiriCatalogCache_v1';
  var CACHE_TTL_MS = 60 * 1000;
  var API_BASE = (window.SUPIRI_API_BASE || 'http://localhost:5000').replace(/\/+$/, '');

  var state = {
    items: [],
    loadedAt: 0,
    inflight: null,
  };

  function readSessionCache() {
    try {
      var raw = window.sessionStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.items) || !parsed.ts) return null;
      if (Date.now() - parsed.ts > CACHE_TTL_MS) return null;
      return parsed.items;
    } catch (e) {
      return null;
    }
  }

  function writeSessionCache(items) {
    try {
      window.sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), items: items }));
    } catch (e) {
      // Ignore storage quota / private mode errors.
    }
  }

  function clearCache() {
    state.items = [];
    state.loadedAt = 0;
    try {
      window.sessionStorage.removeItem(CACHE_KEY);
    } catch (e) {
      // Ignore.
    }
  }

  function normalizeList(rawList) {
    if (!Array.isArray(rawList)) return [];
    if (window.ProductSchema && typeof window.ProductSchema.normalizeProduct === 'function') {
      return rawList.map(window.ProductSchema.normalizeProduct);
    }
    return rawList;
  }

  var Catalog = {
    error: null,

    async load(options) {
      var force = Boolean(options && options.force);
      if (!force && state.items.length > 0 && Date.now() - state.loadedAt < CACHE_TTL_MS) {
        Catalog.error = null;
        return state.items;
      }

      if (!force) {
        var cached = readSessionCache();
        if (cached && cached.length > 0) {
          state.items = normalizeList(cached);
          state.loadedAt = Date.now();
          Catalog.error = null;
          return state.items;
        }
      }

      if (state.inflight) return state.inflight;

      state.inflight = (async function () {
        try {
          var res = await fetch(API_BASE + '/api/products', {
            headers: { Accept: 'application/json' },
          });
          if (!res.ok) {
            throw new Error('Failed to load catalogue (' + res.status + ')');
          }
          var data = await res.json();
          if (!Array.isArray(data)) {
            throw new Error('Invalid catalogue response');
          }
          state.items = normalizeList(data);
          state.loadedAt = Date.now();
          Catalog.error = null;
          writeSessionCache(state.items);
          return state.items;
        } catch (err) {
          Catalog.error = err;
          state.items = [];
          state.loadedAt = 0;
          return [];
        } finally {
          state.inflight = null;
        }
      })();

      return state.inflight;
    },

    all: function () {
      return state.items.slice();
    },

    get: function (id) {
      var num = Number(id);
      for (var i = 0; i < state.items.length; i++) {
        if (state.items[i].id === num) return state.items[i];
      }
      return null;
    },

    retry: async function () {
      clearCache();
      return Catalog.load({ force: true });
    },
  };

  window.Catalog = Catalog;
})(window);
