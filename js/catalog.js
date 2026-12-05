/**
 * Storefront Catalog Loader (EER-101)
 * Loads active products from GET /api/products, normalizes through ProductSchema,
 * and caches briefly in memory + sessionStorage (60s TTL). No hardcoded fallback.
 */
(function (window) {
  'use strict';

  var CACHE_KEY = 'supiriCatalogCache_v1';
  var CACHE_TTL_MS = 60 * 1000;
  var API_BASE = (window.SUPIRI_API_BASE || 'https://producing-currently-exceed-addressed.trycloudflare.com').replace(/\/+$/, '');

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

  // Product photos that have a copy with the backdrop removed, in assets/products/cutout/.
  // Photos uploaded from the admin panel are not in this list and are shown as they are.
  var CUTOUTS = [
    'p1-black', 'p1-light-blue', 'p1-white', 'p2-black',
    'p2-navy', 'p2-white', 'p3-beige', 'p3-black',
    'p3-cream', 'p4-sand', 'p5-black', 'p5-white',
    'p7-belt-black', 'p7-belt-brown', 'p7-belt-tan', 'user-images/basic-cream',
    'user-images/basic-white', 'user-images/liner-cream', 'user-images/liner-white', 'user-images/oxford-black',
    'user-images/oxford-blue', 'user-images/oxford-white', 'user-images/polo-black', 'user-images/polo-blue',
    'user-images/polo-white', 'user-images/smart-trouser-cream', 'user-images/smart-trouser-navy', 'user-images/smart-trouser-stone'
  ];

  function cutout(path) {
    var match = /^assets\/products\/(.+)\.(?:jpe?g|png|webp)$/.exec(path || '');
    return match && CUTOUTS.indexOf(match[1]) !== -1 ? 'assets/products/cutout/' + match[1] + '.webp' : path;
  }

  function useCutouts(product) {
    return Object.assign({}, product, {
      image: cutout(product.image),
      colors: (product.colors || []).map(function (c) {
        return Object.assign({}, c, { image: cutout(c.image) });
      }),
    });
  }

  function normalizeList(rawList) {
    if (!Array.isArray(rawList)) return [];
    if (window.ProductSchema && typeof window.ProductSchema.normalizeProduct === 'function') {
      return rawList.map(window.ProductSchema.normalizeProduct).map(useCutouts);
    }
    return rawList.map(useCutouts);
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
