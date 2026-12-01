// Debounce for server-side search inputs (EER-71).
(function () {
  function debounce(fn, wait) {
    let timer = null;
    return function () {
      const self = this;
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(self, args); }, wait);
    };
  }
  window.debounce = debounce;
})();

