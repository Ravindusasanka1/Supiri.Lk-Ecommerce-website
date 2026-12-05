/**
 * Home page hero showcase, written in React.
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
  var IMG = 'assets/products/cutout/';

  var SLIDES = [
    { id: 1, name: 'Oxford Casual Shirt', type: 'Shirts', img: IMG + 'p1-white.png' },
    { id: 2, name: 'Classic Polo', type: 'T-Shirts', img: IMG + 'user-images/polo-black.png' },
    { id: 4, name: 'Linen Shirt', type: 'Shirts', img: IMG + 'user-images/liner-white.png' },
    { id: 6, name: 'Smart Trouser', type: 'Trousers', img: IMG + 'user-images/smart-trouser-navy.png' },
    { id: 3, name: 'Slim Chino', type: 'Trousers', img: IMG + 'p3-cream.png' },
    { id: 5, name: 'Basic Tee', type: 'T-Shirts', img: IMG + 'user-images/basic-cream.png' },
    { id: 7, name: 'Handcrafted Leather Belt', type: 'Accessories', img: IMG + 'p7-belt-brown.png' }
  ];

  function HeroShowcase() {
    var indexState = React.useState(0);
    var index = indexState[0], setIndex = indexState[1];
    var hoverState = React.useState(false);
    var hovered = hoverState[0], setHovered = hoverState[1];
    var focusState = React.useState(false);
    var focused = focusState[0], setFocused = focusState[1];

    // Visitors who ask their device for less motion get no automatic sliding.
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Pause while someone is pointing at or tabbing through the slideshow, so it does not change under them.
    var playing = !hovered && !focused && !reduceMotion;

    React.useEffect(function () {
      if (!playing) return undefined;
      var timer = setTimeout(function () { setIndex((index + 1) % SLIDES.length); }, SLIDE_MS);
      return function () { clearTimeout(timer); };
    }, [index, playing]);

    function step(by) { setIndex((index + by + SLIDES.length) % SLIDES.length); }

    function arrow(by, label, icon) {
      return h('button', { type: 'button', className: 'lux-arrow', 'aria-label': label, onClick: function () { step(by); } },
        h('i', { className: 'bi ' + icon, 'aria-hidden': true }));
    }

    var current = SLIDES[index];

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
        SLIDES.map(function (s, i) {
          return h('img', {
            key: s.id,
            src: s.img,
            alt: i === index ? s.name : '',
            className: i === index ? 'is-active' : '',
            loading: i === 0 ? 'eager' : 'lazy'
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
        SLIDES.map(function (s, i) {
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

  ReactDOM.createRoot(root).render(h(HeroShowcase));
})();
