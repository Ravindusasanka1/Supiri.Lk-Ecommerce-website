/**
 * Light / dark mode for the shop pages.
 * Loaded in <head> so the saved theme is applied before the page paints (no white flash).
 * data-theme drives our own styles; data-bs-theme lets Bootstrap recolour its forms and modals.
 */
(function () {
  'use strict';

  var KEY = 'supiriTheme';
  var root = document.documentElement;

  function read() {
    // Storage can be blocked (private mode); light mode is the safe default.
    try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'; } catch (e) { return 'light'; }
  }

  function apply(theme) {
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-bs-theme', theme);
    var btn = document.getElementById('themeToggleBtn');
    if (!btn) return;
    var label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    btn.innerHTML = '<i class="bi ' + (theme === 'dark' ? 'bi-sun' : 'bi-moon-stars') + '" aria-hidden="true"></i>';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
  }

  apply(read());

  document.addEventListener('DOMContentLoaded', function () {
    var btn = document.getElementById('themeToggleBtn');
    if (!btn) return;
    apply(read());
    btn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(KEY, next); } catch (e) { /* theme still changes for this page */ }
      apply(next);
    });
  });

  // Keeps other open tabs in step.
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(read()); });
})();
