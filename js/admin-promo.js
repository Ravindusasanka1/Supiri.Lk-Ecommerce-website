// Admin editor for the storefront promo bar (the card on settings.html).
// Builds the offer rows with DOM calls, so values typed by the admin are never parsed as HTML.
var PromoEditor = (function () {
  var MAX_SLIDES = 4;
  var slides = [];

  function $(id) { return document.getElementById(id); }

  function readSettings() {
    return {
      enabled: $('promoEnabled').checked,
      backgroundColor: $('promoBg').value,
      textColor: $('promoText').value,
      rotateSeconds: Number($('promoRotate').value),
      slides: slides.map(function (s) {
        return { text: s.text.trim(), linkText: s.linkText.trim(), linkUrl: s.linkUrl.trim() };
      }),
    };
  }

  function updatePreview() {
    var box = $('promoPreview');
    var first = slides.find(function (s) { return s.text.trim(); });
    box.style.backgroundColor = $('promoBg').value;
    box.style.color = $('promoText').value;
    box.querySelector('.promo-preview-text').textContent = first ? first.text : 'Your offer text shows here';
  }

  function makeInput(placeholder, value, onChange) {
    var input = document.createElement('input');
    input.className = 'form-control form-control-sm';
    input.placeholder = placeholder;
    input.value = value || '';
    input.addEventListener('input', function () { onChange(input.value); updatePreview(); });
    return input;
  }

  function renderSlides() {
    var holder = $('promoSlides');
    holder.textContent = '';
    slides.forEach(function (slide, index) {
      var row = document.createElement('div');
      row.className = 'border rounded p-2 mb-2';
      var grid = document.createElement('div');
      grid.className = 'row g-2';

      var text = makeInput('Offer text, e.g. 50% off Black Friday', slide.text, function (v) { slide.text = v; });
      var linkText = makeInput('Button text (optional)', slide.linkText, function (v) { slide.linkText = v; });
      var linkUrl = makeInput('Link, e.g. shop.html', slide.linkUrl, function (v) { slide.linkUrl = v; });
      [[text, 'col-12'], [linkText, 'col-md-5'], [linkUrl, 'col-md-7']].forEach(function (pair) {
        var col = document.createElement('div');
        col.className = pair[1];
        col.appendChild(pair[0]);
        grid.appendChild(col);
      });

      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn-sm btn-outline-danger mt-2';
      remove.textContent = 'Remove offer ' + (index + 1);
      remove.addEventListener('click', function () { removeSlide(index); });

      row.appendChild(grid);
      row.appendChild(remove);
      holder.appendChild(row);
    });
    $('promoAdd').disabled = slides.length >= MAX_SLIDES;
    updatePreview();
  }

  function addSlide() {
    if (slides.length >= MAX_SLIDES) return;
    slides.push({ text: '', linkText: '', linkUrl: '' });
    renderSlides();
  }

  function removeSlide(index) {
    slides.splice(index, 1);
    renderSlides();
  }

  function fill(promo) {
    var p = promo || {};
    $('promoEnabled').checked = Boolean(p.enabled);
    $('promoBg').value = p.backgroundColor || '#000000';
    $('promoText').value = p.textColor || '#ffffff';
    $('promoRotate').value = p.rotateSeconds || 5;
    slides = (p.slides || []).map(function (s) {
      return { text: s.text || '', linkText: s.linkText || '', linkUrl: s.linkUrl || '' };
    });
    renderSlides();
  }

  function save() {
    var msg = $('promoMsg');
    var body = readSettings();
    if (body.enabled && !body.slides.some(function (s) { return s.text; })) {
      return showError(new Error('Add at least one offer with text, or switch the promo bar off.'));
    }
    if (!(body.rotateSeconds >= 2 && body.rotateSeconds <= 30)) {
      return showError(new Error('Seconds per offer must be from 2 to 30.'));
    }
    apiFetch('/settings', { method: 'PUT', body: JSON.stringify({ promoBar: body }) })
      .then(function (saved) {
        fill(saved.promoBar);
        msg.textContent = 'Saved!';
        setTimeout(function () { msg.textContent = ''; }, 1500);
      })
      .catch(showError);
  }

  // Keep the preview in step with the colour and rotation fields too.
  document.addEventListener('DOMContentLoaded', function () {
    ['promoBg', 'promoText'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('input', updatePreview);
    });
  });

  return { fill: fill, addSlide: addSlide, save: save };
})();
