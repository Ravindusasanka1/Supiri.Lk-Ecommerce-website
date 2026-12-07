/**
 * Home page hero showcase, written in React.
 * The slides are the active products from the catalogue API (see js/catalog.js).
 * React is used only for this one interactive part; the rest of the site stays plain HTML.
 * We call React.createElement directly (no JSX) so the project needs no build step.
 */
(function () {
  'use strict';

  var root = document.getElementById('heroRoot');
  // If the React CDN cannot be reached, the plain HTML photo inside #heroRoot stays visible.
  if (!root || !window.React || !window.ReactDOM) return;

  var h = React.createElement;
  var SLIDE_MS = 4000;

  // Turns a catalogue product into one slide: its photo, name and category.
  function toSlide(p) {
    var photo = p.image || (p.colors && p.colors[0] && p.colors[0].image) || '';
    return { id: p.id, name: p.name || 'Product', type: p.category, img: photo };
  }

  // Only active products with a photo can appear in the slideshow.
  function slidesFrom(products) {
    return products
      .filter(function (p) { return p.active !== false && toSlide(p).img; })
      .map(toSlide);
  }

  // Reads the active catalogue from the products API. An empty or failed load gives [].
  function loadSlides() {
    if (!window.Catalog) return Promise.resolve([]);
    return window.Catalog.load().then(slidesFrom).catch(function () { return []; });
  }

  function HeroShowcase(props) {
    var slides = props.slides;
    var indexState = React.useState(0);
    // Keeps the position valid if the product list gets shorter while the page is open.
    var index = indexState[0] % slides.length, setIndex = indexState[1];
    var hoverState = React.useState(false);
    var hovered = hoverState[0], setHovered = hoverState[1];
    var focusState = React.useState(false);
    var focused = focusState[0], setFocused = focusState[1];

    // Visitors who ask their device for less motion get no automatic sliding.
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Pause while someone is pointing at or tabbing through the slideshow, so it does not change under them.
    var playing = !hovered && !focused && !reduceMotion && slides.length > 1;

    React.useEffect(function () {
      if (!playing) return undefined;
      var timer = setTimeout(function () { setIndex((index + 1) % slides.length); }, SLIDE_MS);
      return function () { clearTimeout(timer); };
    }, [index, playing]);

    function step(by) { setIndex((index + by + slides.length) % slides.length); }

    function arrow(by, label, icon) {
      return h('button', { type: 'button', className: 'lux-arrow', 'aria-label': label, onClick: function () { step(by); } },
        h('i', { className: 'bi ' + icon, 'aria-hidden': true }));
    }

    var current = slides[index];

    return h('div', {
      className: 'lux-show' + (playing ? ' is-playing' : ''),
      role: 'region',
      'aria-roledescription': 'carousel',
      'aria-label': 'Featured pieces',
      onMouseEnter: function () { setHovered(true); },
      onMouseLeave: function () { setHovered(false); },
      onFocus: function () { setFocused(true); },
      onBlur: function (e) { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }
    },
      h('a', { className: 'lux-stage', href: 'product.html?id=' + current.id },
        slides.map(function (s, i) {
          return h('img', {
            key: s.id,
            src: s.img,
            alt: i === index ? s.name : '',
            width: s.w,
            height: s.h,
            className: i === index ? 'is-active' : '',
            loading: i === 0 ? 'eager' : 'lazy',
            decoding: 'async',
            fetchpriority: i === 0 ? 'high' : undefined
          });
        })
      ),
      h('div', { className: 'lux-bar' },
        h('a', { className: 'lux-name', href: 'product.html?id=' + current.id },
          h('small', null, current.type),
          h('strong', null, current.name)
        ),
        h('div', { className: 'lux-arrows' },
          arrow(-1, 'Previous piece', 'bi-arrow-left'),
          arrow(1, 'Next piece', 'bi-arrow-right')
        )
      ),
      h('div', { className: 'lux-dots' },
        slides.map(function (s, i) {
          return h('button', {
            key: s.id,
            type: 'button',
            'aria-label': 'Show ' + s.name,
            'aria-current': i === index ? 'true' : undefined,
            className: i === index ? 'is-active' : '',
            onClick: function () { setIndex(i); }
          }, h('span', null));
        })
      )
    );
  }

  // With no products to show, the static photo in index.html stays in place.
  loadSlides().then(function (slides) {
    if (slides.length === 0) return;
    ReactDOM.createRoot(root).render(h(HeroShowcase, { slides: slides }));
  });
})();
