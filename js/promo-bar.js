// Storefront promo bar. Reads the offer from /api/settings/public and shows its slides in turn.
// Slides come from the admin settings, so text is set with textContent, never as HTML.
(function () {
  var root = document.getElementById('promoBar');
  if (!root || typeof fetch !== 'function') return;

  var API_BASE = (window.SUPIRI_API_BASE || 'http://localhost:5000').replace(/\/+$/, '');
  // Only these link forms are used. The server already checks this, so this is a second guard.
  var SAFE_LINK = /^(https?:\/\/|\/|[A-Za-z0-9_-]+\.html([?#]|$))/i;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function buildSlide(slide) {
    var el = document.createElement('div');
    el.className = 'promo-slide';
    var text = document.createElement('span');
    text.textContent = slide.text;
    el.appendChild(text);
    if (slide.linkUrl && SAFE_LINK.test(slide.linkUrl)) {
      var link = document.createElement('a');
      link.href = slide.linkUrl;
      link.textContent = slide.linkText || 'Shop now';
      el.appendChild(link);
    }
    return el;
  }

  function start(promo) {
    var slides = (promo.slides || []).filter(function (s) { return s && s.text; });
    if (!promo.enabled || !slides.length) return;

    root.style.backgroundColor = promo.backgroundColor;
    root.style.color = promo.textColor;

    var holder = root.querySelector('.promo-slides');
    var items = slides.map(buildSlide);
    items.forEach(function (el) { holder.appendChild(el); });

    var current = 0;
    function show(index) {
      current = (index + items.length) % items.length;
      items.forEach(function (el, i) { el.classList.toggle('is-active', i === current); });
    }
    show(0);
    root.hidden = false;

    var prev = root.querySelector('.promo-nav--prev');
    var next = root.querySelector('.promo-nav--next');
    if (items.length < 2) {
      prev.hidden = true;
      next.hidden = true;
      return;
    }
    prev.addEventListener('click', function () { show(current - 1); });
    next.addEventListener('click', function () { show(current + 1); });

    // Rotation is paused while the visitor is on the bar, and not run for people who ask for less motion.
    if (reduceMotion) return;
    var timer = setInterval(function () { show(current + 1); }, (promo.rotateSeconds || 5) * 1000);
    root.addEventListener('mouseenter', function () { clearInterval(timer); });
    root.addEventListener('mouseleave', function () {
      clearInterval(timer);
      timer = setInterval(function () { show(current + 1); }, (promo.rotateSeconds || 5) * 1000);
    });
  }

  fetch(API_BASE + '/api/settings/public', { headers: { Accept: 'application/json' } })
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) { if (data && data.promoBar) start(data.promoBar); })
    .catch(function () { /* No promo bar if the API is down. The page works without it. */ });
})();
