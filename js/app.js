/**
 * Supiri.Lk Gents Collection — Customer Storefront JavaScript
 */

const DEFAULT_PRODUCT_IMAGE = 'assets/products/cutout/user-images/oxford-white.webp';

const PRODUCT_IMAGE_DIMS = {
  'assets/products/cutout/p1-black.webp': [635, 737],
  'assets/products/cutout/p1-light-blue.webp': [1000, 600],
  'assets/products/cutout/p1-white.webp': [386, 438],
  'assets/products/cutout/p2-black.webp': [388, 430],
  'assets/products/cutout/p2-navy.webp': [575, 632],
  'assets/products/cutout/p2-white.webp': [665, 725],
  'assets/products/cutout/p3-beige.webp': [845, 1000],
  'assets/products/cutout/p3-black.webp': [426, 901],
  'assets/products/cutout/p3-cream.webp': [423, 921],
  'assets/products/cutout/p4-sand.webp': [1000, 600],
  'assets/products/cutout/p5-black.webp': [1000, 550],
  'assets/products/cutout/p5-white.webp': [1000, 610],
  'assets/products/cutout/p7-belt-black.webp': [391, 473],
  'assets/products/cutout/p7-belt-brown.webp': [736, 906],
  'assets/products/cutout/p7-belt-tan.webp': [654, 977],
  'assets/products/cutout/user-images/basic-cream.webp': [715, 810],
  'assets/products/cutout/user-images/basic-white.webp': [736, 957],
  'assets/products/cutout/user-images/liner-cream.webp': [702, 1000],
  'assets/products/cutout/user-images/liner-white.webp': [544, 623],
  'assets/products/cutout/user-images/oxford-black.webp': [635, 737],
  'assets/products/cutout/user-images/oxford-blue.webp': [693, 788],
  'assets/products/cutout/user-images/oxford-white.webp': [386, 438],
  'assets/products/cutout/user-images/polo-black.webp': [388, 430],
  'assets/products/cutout/user-images/polo-blue.webp': [575, 632],
  'assets/products/cutout/user-images/polo-white.webp': [664, 725],
  'assets/products/cutout/user-images/smart-trouser-cream.webp': [371, 999],
  'assets/products/cutout/user-images/smart-trouser-navy.webp': [349, 1000],
  'assets/products/cutout/user-images/smart-trouser-stone.webp': [359, 1000],
  'assets/products/p1-black.webp': [736, 873],
  'assets/products/p1-light-blue.webp': [1000, 560],
  'assets/products/p1-white.webp': [440, 616],
  'assets/products/p2-black.webp': [440, 616],
  'assets/products/p2-navy.webp': [736, 681],
  'assets/products/p2-white.webp': [736, 799],
  'assets/products/p3-beige.webp': [1000, 829],
  'assets/products/p3-black.webp': [671, 1000],
  'assets/products/p3-cream.webp': [720, 989],
  'assets/products/p4-sand.webp': [1000, 560],
  'assets/products/p5-black.webp': [1000, 605],
  'assets/products/p5-white.webp': [1000, 791],
  'assets/products/p7-belt-black.webp': [474, 474],
  'assets/products/p7-belt-brown-alt.webp': [500, 500],
  'assets/products/p7-belt-brown.webp': [736, 922],
  'assets/products/p7-belt-tan.webp': [736, 981],
  'assets/products/user-images/basic-cream.webp': [735, 979],
  'assets/products/user-images/basic-white.webp': [667, 1000],
  'assets/products/user-images/liner-cream.webp': [714, 1000],
  'assets/products/user-images/liner-white.webp': [667, 1000],
  'assets/products/user-images/oxford-black.webp': [736, 873],
  'assets/products/user-images/oxford-blue.webp': [736, 981],
  'assets/products/user-images/oxford-white.webp': [440, 616],
  'assets/products/user-images/polo-black.webp': [440, 616],
  'assets/products/user-images/polo-blue.webp': [736, 681],
  'assets/products/user-images/polo-white.webp': [736, 799],
  'assets/products/user-images/smart-trouser-cream.webp': [667, 1000],
  'assets/products/user-images/smart-trouser-navy.webp': [513, 1000],
  'assets/products/user-images/smart-trouser-stone.webp': [667, 1000]
};

function imageSizeAttrs(src) {
  const [w, h] = PRODUCT_IMAGE_DIMS[src] || [600, 800];
  return `width="${w}" height="${h}"`;
}

function setImageDimensions(el, src) {
  if (!el) return;
  const [w, h] = PRODUCT_IMAGE_DIMS[src] || [600, 800];
  el.width = w;
  el.height = h;
}

function resolveColorImage(product, colorName) {
  const colors = (product && product.colors) || [];
  if (colorName) {
    const match = colors.find(c => c.name.toLowerCase() === String(colorName).toLowerCase());
    if (match && match.image) return match.image;
  }
  // The main product photo comes before the colour images, so a product with a photo shows it first.
  if (product && product.image) return product.image;
  const firstWithImg = colors.find(c => c.image);
  return (firstWithImg && firstWithImg.image) || DEFAULT_PRODUCT_IMAGE;
}

function renderCatalogErrorHtml() {
  return `
    <div class="col-12 text-center py-5">
      <i class="bi bi-exclamation-triangle display-5 text-muted mb-3 d-block"></i>
      <h5 class="serif">We couldn't load the catalogue — please refresh</h5>
      <p class="small text-secondary mb-4">Please check your connection and try again.</p>
      <button type="button" class="btn btn-dark-custom btn-sm px-4" onclick="retryCatalogLoad()">Retry</button>
    </div>
  `;
}

async function retryCatalogLoad() {
  await Catalog.retry();
  renderCart();
  renderWishlist();
  setupShop();
  loadProductDetail();
}

// Helper Utilities
function money(v) {
  return 'Rs. ' + Number(v).toLocaleString('en-LK');
}

function getCart() {
  try {
    return JSON.parse(localStorage.getItem('supiriCart') || '[]');
  } catch (e) {
    return [];
  }
}

function saveCart(c) {
  localStorage.setItem('supiriCart', JSON.stringify(c));
  updateCartBadge();
  renderCart();
}

/**
 * Empties the cart after a confirmed order. Storage can be blocked in private
 * mode, so a failed write must not stop the confirmation screen from loading.
 */
function clearCart() {
  try {
    saveCart([]);
  } catch (e) {
    try { localStorage.removeItem('supiriCart'); } catch (e2) { /* storage blocked */ }
    updateCartBadge();
    renderCart();
  }
}

const LAST_ORDER_KEY = 'supiriLastOrder';

/**
 * Saves the confirmed order so checkout-success.html can show it after the
 * redirect. sessionStorage is per-tab and disappears when the tab closes.
 */
function saveLastOrder(order) {
  try {
    sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(order));
  } catch (e) { /* storage blocked: the page falls back to the URL reference */ }
}

/** Reads the confirmed order for this tab, or null when there is none. */
function readLastOrder() {
  try {
    const raw = sessionStorage.getItem(LAST_ORDER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function updateCartBadge() {
  const cart = getCart();
  const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
  document.querySelectorAll('.cart-count').forEach(el => {
    el.textContent = totalQty;
  });
}

function showToast(msg) {
  let t = document.getElementById('siteToast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'siteToast';
    document.body.appendChild(t);
  }
  t.innerHTML = `<i class="bi bi-check-circle-fill text-gold me-2"></i> ${msg}`;
  t.style.opacity = '1';
  t.style.transform = 'translateY(0)';
  clearTimeout(window.__toast);
  window.__toast = setTimeout(() => {
    t.style.opacity = '0';
    t.style.transform = 'translateY(10px)';
  }, 2600);
}

// Cart Operations
// A product with no units left cannot be bought in any size, whatever its
// size lists say: the aggregate stock figure is what checkout enforces
// server-side, so the storefront must agree with it.
function isProductSoldOut(p) {
  return !p || Number(p.stock) <= 0;
}

function getAvailableSizes(p) {
  if (isProductSoldOut(p)) return [];
  const outOfStock = new Set(p.outOfStockSizes || []);
  return (p.sizes || []).filter((s) => !outOfStock.has(s));
}

window.isProductSoldOut = isProductSoldOut;
window.getAvailableSizes = getAvailableSizes;

function addToCart(id, size = 'M', color = 'Black', qty = 1) {
  const p = Catalog.get(id);
  if (!p) return false;
  if (isProductSoldOut(p)) {
    showToast(`<strong>${escapeHtml(p.name)}</strong> is out of stock`);
    return false;
  }
  const cart = getCart();
  const colorObj = (p.colors || []).find(c => c.name.toLowerCase() === String(color).toLowerCase()) || p.colors[0];
  const colorName = colorObj ? colorObj.name : color;

  const existing = cart.find(x => x.id == p.id && x.size == size && x.color == colorName);
  const stockLeft = Number(p.stock);
  if (!Number.isNaN(stockLeft) && (existing ? existing.qty : 0) + qty > stockLeft) {
    showToast(`Only <strong>${stockLeft}</strong> left in stock for <strong>${escapeHtml(p.name)}</strong>`);
    return false;
  }
  if (existing) {
    existing.qty += qty;
  } else {
    cart.push({
      id: p.id,
      size,
      color: colorName,
      qty
    });
  }
  saveCart(cart);
  showToast(`Added <strong>${p.name}</strong> (${size} / ${colorName}) to your cart`);

  // Open offcanvas drawer if available
  openOffcanvasCart();
  return true;
}

function addLookToCart(mainId, lookItems = []) {
  let allAdded = true;
  const mainP = Catalog.get(mainId);
  if (mainP) {
    if (addToCart(mainP.id, (mainP.sizes && mainP.sizes[0]) || 'M', mainP.colors[0]?.name || 'White', 1) === false) allAdded = false;
  }
  lookItems.forEach(item => {
    const targetId = item.productId !== undefined ? item.productId : item.id;
    const p = Catalog.get(targetId);
    if (p) {
      if (addToCart(p.id, item.size || (p.sizes && p.sizes[0]) || 'M', item.color || p.colors[0]?.name || 'Black', 1) === false) allAdded = false;
    }
  });
  if (allAdded) showToast(`Entire outfit look added to your cart!`);
}

function removeFromCart(index) {
  const cart = getCart();
  cart.splice(index, 1);
  saveCart(cart);
}

function changeQty(index, delta) {
  const cart = getCart();
  if (cart[index]) {
    if (delta > 0) {
      const prod = Catalog.get(cart[index].id);
      const maxQty = prod ? Number(prod.stock) : NaN;
      if (!Number.isNaN(maxQty) && cart[index].qty + delta > maxQty) {
        showToast(`Only <strong>${maxQty}</strong> left in stock for this item`);
        return;
      }
    }
    cart[index].qty += delta;
    if (cart[index].qty <= 0) {
      cart.splice(index, 1);
    }
    saveCart(cart);
  }
}

// Wishlist Operations
const WISHLIST_KEY = 'supiriWishlist';

function getWishlist() {
  try {
    const saved = JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch (e) {
    return [];
  }
}

function saveWishlist(list) {
  localStorage.setItem(WISHLIST_KEY, JSON.stringify(list));
  updateWishlistBadge();
  syncWishlistButtons();
  renderWishlist();
}

function isInWishlist(id) {
  return getWishlist().some(item => String(item.id) === String(id));
}

function addToWishlist(id) {
  const p = Catalog.get(id);
  if (!p || isInWishlist(p.id)) return false;

  const list = getWishlist();
  list.push({
    id: p.id,
    name: p.name,
    category: p.category,
    price: p.price,
    image: resolveColorImage(p),
    addedAt: new Date().toISOString()
  });
  saveWishlist(list);
  return true;
}

function removeFromWishlist(id) {
  const list = getWishlist().filter(item => String(item.id) !== String(id));
  saveWishlist(list);
}

function toggleWishlist(id) {
  const p = Catalog.get(id);
  if (!p) return;

  if (isInWishlist(p.id)) {
    removeFromWishlist(p.id);
    showToast(`Removed <strong>${p.name}</strong> from your wishlist`);
  } else {
    addToWishlist(p.id);
    showToast(`Saved <strong>${p.name}</strong> to your wishlist`);
  }
}

function moveWishlistItemToCart(id) {
  const p = Catalog.get(id);
  if (!p) {
    removeFromWishlist(id);
    return;
  }
  const size = (p.sizes && p.sizes[0]) || 'M';
  const color = (p.colors && p.colors[0]?.name) || 'Black';
  removeFromWishlist(p.id);
  addToCart(p.id, size, color, 1);
}

function updateWishlistBadge() {
  const count = getWishlist().length;
  document.querySelectorAll('.wishlist-count').forEach(el => {
    el.textContent = count;
    el.classList.toggle('d-none', count === 0);
  });
}

// Keeps every heart button in sync after a change (cards are re-rendered by filters).
function syncWishlistButtons() {
  document.querySelectorAll('[data-wishlist-toggle]').forEach(btn => {
    const active = isInWishlist(btn.dataset.wishlistToggle);
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.setAttribute('title', active ? 'Remove from wishlist' : 'Save to wishlist');
    const icon = btn.querySelector('i');
    if (icon) icon.className = active ? 'bi bi-heart-fill' : 'bi bi-heart';
  });
}

function setupWishlistUI() {
  if (document.body.dataset.wishlistBound === '1') return;
  document.body.dataset.wishlistBound = '1';

  document.addEventListener('click', e => {
    const moveBtn = e.target.closest('[data-wishlist-move]');
    if (moveBtn) {
      e.preventDefault();
      moveWishlistItemToCart(moveBtn.dataset.wishlistMove);
      return;
    }

    const removeBtn = e.target.closest('[data-wishlist-remove]');
    if (removeBtn) {
      e.preventDefault();
      const p = Catalog.get(removeBtn.dataset.wishlistRemove);
      removeFromWishlist(removeBtn.dataset.wishlistRemove);
      showToast(`Removed <strong>${p ? p.name : 'item'}</strong> from your wishlist`);
      return;
    }

    const toggleBtn = e.target.closest('[data-wishlist-toggle]');
    if (toggleBtn) {
      e.preventDefault();
      toggleWishlist(toggleBtn.dataset.wishlistToggle);
    }
  });

  syncWishlistButtons();
  updateWishlistBadge();
}

// Renders the saved products grid on wishlist.html
function renderWishlist() {
  const box = document.getElementById('wishlistGrid');
  if (!box) return;

  const list = getWishlist();
  const countEl = document.getElementById('wishlistCount');
  if (countEl) {
    countEl.textContent = `${list.length} saved item${list.length === 1 ? '' : 's'}`;
  }

  if (!list.length) {
    box.innerHTML = `
      <div class="col-12 text-center py-5">
        <i class="bi bi-heart display-4 text-muted mb-3 d-block"></i>
        <h5 class="serif">Your wishlist is empty</h5>
        <p class="small text-secondary mb-4">Tap the heart on any piece you love and it will be saved here.</p>
        <a href="shop.html" class="btn btn-dark-custom btn-sm px-4 py-2">Explore Collection</a>
      </div>
    `;
    return;
  }

  box.innerHTML = list.map(item => {
    const product = Catalog.get(item.id);
    const unavailable = !Catalog.error && !product;
    const displayName = product ? product.name : (item.name || `Product #${item.id}`);
    const displayCategory = product ? product.category : (item.category || '');
    const displayPrice = product ? product.price : item.price;
    const displayImage = product ? resolveColorImage(product) : (item.image || DEFAULT_PRODUCT_IMAGE);
    const swatches = (product?.colors || [])
      .map(c => `<span class="mini-swatch" style="background:${c.hex}" title="${c.name}"></span>`)
      .join('');

    return `
      <div class="col-12 col-sm-6 col-lg-4">
        <article class="product-card wishlist-card">
          <div class="product-image">
            <a href="${unavailable ? '#' : 'product.html?id=' + item.id}" class="product-image-link">
              <img src="${displayImage}" alt="${displayName}" ${imageSizeAttrs(displayImage)} loading="lazy" decoding="async">
            </a>
            <button type="button" class="wishlist-btn active" data-wishlist-toggle="${item.id}" aria-pressed="true" aria-label="Remove ${displayName} from wishlist" title="Remove from wishlist">
              <i class="bi bi-heart-fill"></i>
            </button>
          </div>
          <div class="product-info">
            <div class="small text-secondary text-uppercase" style="letter-spacing:0.15em; font-size:0.65rem;">${displayCategory}</div>
            <div class="d-flex justify-content-between align-items-start gap-2 mt-1">
              <h6 class="mb-0 fw-semibold" style="font-size: 0.95rem;">${unavailable ? displayName : `<a href="product.html?id=${item.id}">${displayName}</a>`}</h6>
              ${unavailable ? '<span class="badge text-bg-secondary">No longer available</span>' : `<span class="product-price">${money(displayPrice)}</span>`}
            </div>
            <div class="product-swatches">${swatches}</div>
            <div class="d-flex gap-2 mt-3">
              ${unavailable ? '' : `
              <button type="button" class="btn btn-dark-custom btn-sm flex-grow-1 py-2" data-wishlist-move="${item.id}">
                Move to Cart <i class="bi bi-bag-plus ms-1"></i>
              </button>`}
              <button type="button" class="btn btn-outline-custom btn-sm px-3 ${unavailable ? 'flex-grow-1' : ''}" data-wishlist-remove="${item.id}" aria-label="Remove ${displayName} from wishlist" title="Remove from wishlist">
                ${unavailable ? 'Remove' : '<i class="bi bi-x-lg"></i>'}
              </button>
            </div>
          </div>
        </article>
      </div>
    `;
  }).join('');
}

function openOffcanvasCart() {
  const offcanvasEl = document.getElementById('offcanvasCart');
  if (offcanvasEl && window.bootstrap) {
    const bsOffcanvas = bootstrap.Offcanvas.getInstance(offcanvasEl) || new bootstrap.Offcanvas(offcanvasEl);
    bsOffcanvas.show();
  }
}

function resolveCartItem(x) {
  const product = Catalog.get(x.id);
  const unavailable = !Catalog.error && !product;
  return {
    id: x.id,
    size: x.size,
    color: x.color,
    qty: Number(x.qty) || 1,
    unavailable,
    name: product ? product.name : (x.name || `Product #${x.id}`),
    price: product ? product.price : (Number(x.price) || 0),
    image: product ? resolveColorImage(product, x.color) : (x.image || DEFAULT_PRODUCT_IMAGE),
  };
}

function renderCart() {
  const cart = getCart();
  const resolved = cart.map(resolveCartItem);
  const subtotal = resolved.reduce((sum, item) => sum + (item.unavailable ? 0 : item.price * item.qty), 0);
  const delivery = subtotal === 0 || subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
  const total = subtotal + delivery;

  // Update text totals across page & offcanvas
  document.querySelectorAll('.subtotal').forEach(e => e.textContent = money(subtotal));
  document.querySelectorAll('.delivery').forEach(e => e.textContent = subtotal === 0 ? 'Rs. 0' : (delivery === 0 ? 'FREE' : money(delivery)));
  document.querySelectorAll('.total').forEach(e => e.textContent = money(total));

  // Delivery progress bar

  // Render Page / Offcanvas Cart HTML
  const containers = [document.getElementById('cartItems'), document.getElementById('offcanvasCartItems')].filter(Boolean);

  containers.forEach(box => {
    if (!resolved.length) {
      box.innerHTML = `
        <div class="text-center py-5">
          <i class="bi bi-bag-x display-4 text-muted mb-3 d-block"></i>
          <h5 class="serif">Your cart is empty</h5>
          <p class="small text-secondary mb-4">Discover our elevated essentials and find your fit.</p>
          <a href="shop.html" class="btn btn-dark-custom btn-sm px-4" data-bs-dismiss="offcanvas">Explore Shop</a>
        </div>
      `;
      return;
    }

    box.innerHTML = resolved.map((x, i) => `
      <div class="cart-item d-flex gap-3 align-items-center">
        <img class="cart-item-image" src="${x.image}" alt="${x.name}" ${imageSizeAttrs(x.image)} loading="lazy" decoding="async">
        <div class="flex-grow-1">
          <div class="small text-uppercase text-gold font-monospace" style="font-size: 0.65rem;">SUPIRI.LK</div>
          <div class="fw-semibold text-uppercase" style="font-size: 0.88rem; letter-spacing: 0.05em;">${x.name}</div>
          <div class="small text-secondary mt-1">Size: <strong>${x.size}</strong> · Color: <strong>${x.color}</strong></div>
          ${x.unavailable
            ? '<div class="small text-danger mt-2">This item is no longer available</div>'
            : `<div class="fw-semibold mt-2">${money(x.price)}</div>`}
        </div>
        <div class="d-flex flex-column align-items-end gap-2">
          <button class="btn btn-link text-danger p-0 border-0" onclick="removeFromCart(${i})" title="Remove item">
            <i class="bi bi-trash"></i>
          </button>
          ${x.unavailable ? '' : `
          <div class="quantity-box" style="transform: scale(0.85); transform-origin: right center;">
            <button onclick="changeQty(${i}, -1)">−</button>
            <span>${x.qty}</span>
            <button onclick="changeQty(${i}, 1)">+</button>
          </div>`}
        </div>
      </div>
    `).join('');
  });
}

/**
 * Normalises a ?size= query value against the shop's available size pills.
 * Trims, decodes, case-folds letter sizes (m -> M, xl -> XL), maps empty/"all" to "All",
 * and falls back to "All" when the requested size does not match any available pill.
 */
function normaliseSizeParam(raw, validSizes) {
  let value = String(raw == null ? '' : raw);
  try {
    value = decodeURIComponent(value);
  } catch (e) {
    // Keep raw string if malformed percent-encoding is passed.
  }
  value = value.trim();
  if (!value || value.toLowerCase() === 'all') return 'All';
  const normalised = /^\d+$/.test(value) ? value : value.toUpperCase();
  if (Array.isArray(validSizes) && validSizes.length > 0) {
    return validSizes.includes(normalised) ? normalised : 'All';
  }
  return normalised;
}

// Shop Grid Rendering & Filtering
function setupShop() {
  const grid = document.getElementById('productGrid');
  if (!grid) return;
  if (typeof grid._applyShopFilters === 'function') {
    grid._applyShopFilters();
    return;
  }

  const searchInput = document.getElementById('searchInput');
  const catFilter = document.getElementById('categoryFilter');
  const sortFilter = document.getElementById('sortFilter');
  const sizePills = document.querySelectorAll('.size-pill-filter');
  const priceFilter = document.getElementById('priceFilter');
  const countEl = document.getElementById('productCount');
  const shopPager = document.getElementById('shopPager');
  const PAGE_SIZE = 6;

  function parsePageParam(raw) {
    const n = Number(raw);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
  }

  const urlParams = new URLSearchParams(window.location.search);
  const initialSizeParam = urlParams.get('size');
  const initialCatParam = urlParams.get('cat');
  let currentPage = parsePageParam(urlParams.get('page'));

  if (initialCatParam && catFilter) {
    catFilter.value = initialCatParam;
  }

  const validSizes = Array.from(sizePills)
    .map(p => p.dataset.size)
    .filter(Boolean);

  function setActiveSizePill(size) {
    sizePills.forEach(p => {
      const isMatch = p.dataset.size === size;
      p.classList.toggle('active', isMatch);
      p.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });
  }

  function syncSizeInUrl(size) {
    if (!window.history || typeof window.history.replaceState !== 'function') return;
    const params = new URLSearchParams(window.location.search);
    if (!size || size === 'All') {
      params.delete('size');
    } else {
      params.set('size', size);
    }
    const qs = params.toString();
    const nextUrl = window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
    window.history.replaceState(null, '', nextUrl);
  }

  function syncPageInUrl(page) {
    if (!window.history || typeof window.history.replaceState !== 'function') return;
    const params = new URLSearchParams(window.location.search);
    if (!page || page <= 1) {
      params.delete('page');
    } else {
      params.set('page', String(page));
    }
    const qs = params.toString();
    const nextUrl = window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
    window.history.replaceState(null, '', nextUrl);
  }

  let activeSize = 'All';
  if (sizePills.length) {
    if (initialSizeParam !== null) {
      activeSize = normaliseSizeParam(initialSizeParam, validSizes);
      const rawTrimmed = initialSizeParam.trim();
      if (rawTrimmed && rawTrimmed.toLowerCase() !== 'all' && activeSize === 'All') {
        showToast(`Size "${escapeHtml(rawTrimmed)}" is unavailable — showing all sizes`);
      }
    } else {
      const preActive = document.querySelector('.size-pill-filter.active')?.dataset.size;
      activeSize = normaliseSizeParam(preActive || 'All', validSizes);
    }
    setActiveSizePill(activeSize);
  }

  sizePills.forEach(pill => {
    pill.addEventListener('click', () => {
      activeSize = pill.dataset.size || 'All';
      currentPage = 1;
      setActiveSizePill(activeSize);
      syncSizeInUrl(activeSize);
      if (shopPager) syncPageInUrl(1);
      applyFilters();
    });
  });

  function applyFilters() {
    if (Catalog.error) {
      if (countEl) countEl.textContent = 'Catalogue unavailable';
      if (shopPager) shopPager.textContent = '';
      grid.innerHTML = renderCatalogErrorHtml();
      return;
    }

    let list = Catalog.all();

    // Search query
    if (searchInput && searchInput.value.trim()) {
      const q = searchInput.value.trim().toLowerCase();
      list = list.filter(p => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
    }

    // Category filter
    if (catFilter && catFilter.value !== 'All') {
      list = list.filter(p => p.category === catFilter.value);
    }

    // Size filter
    if (activeSize !== 'All') {
      list = list.filter(p => (p.sizes || []).includes(activeSize));
    }

    // Price filter
    if (priceFilter && priceFilter.value !== 'All') {
      if (priceFilter.value === 'under4000') list = list.filter(p => p.price < 4000);
      else if (priceFilter.value === '4000to6000') list = list.filter(p => p.price >= 4000 && p.price <= 6000);
      else if (priceFilter.value === 'above6000') list = list.filter(p => p.price > 6000);
    }

    // Sorting
    if (sortFilter) {
      if (sortFilter.value === 'low') list.sort((a, b) => a.price - b.price);
      else if (sortFilter.value === 'high') list.sort((a, b) => b.price - a.price);
      else if (sortFilter.value === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    }

    const canPaginate = Boolean(shopPager) && typeof window.paginate === 'function' && typeof window.renderPager === 'function';
    if (!canPaginate) {
      if (countEl) {
        countEl.textContent = `Showing ${list.length} item${list.length === 1 ? '' : 's'}`;
      }
      if (shopPager) shopPager.textContent = '';
      renderProductCards(list, 'productGrid');
      return;
    }

    const pg = window.paginate(list, currentPage, PAGE_SIZE);
    currentPage = pg.page;
    const rawPageParam = new URLSearchParams(window.location.search).get('page');
    const expectedPageParam = pg.page > 1 ? String(pg.page) : null;
    if (rawPageParam !== expectedPageParam) {
      syncPageInUrl(currentPage);
    }

    if (countEl) {
      if (pg.total === 0) {
        countEl.textContent = 'Showing 0 items';
      } else if (pg.totalPages <= 1) {
        countEl.textContent = `Showing ${pg.total} item${pg.total === 1 ? '' : 's'}`;
      } else {
        const from = pg.start + 1;
        const to = Math.min(pg.total, pg.start + pg.items.length);
        countEl.textContent = `Showing ${from}\u2013${to} of ${pg.total}`;
      }
    }

    renderProductCards(pg.items, 'productGrid');

    if (pg.totalPages <= 1) {
      shopPager.textContent = '';
    } else {
      window.renderPager(shopPager, {
        page: pg.page,
        totalPages: pg.totalPages,
        total: pg.total,
        pageSize: PAGE_SIZE,
        label: 'Shop pagination',
        onChange: (n) => {
          currentPage = n;
          syncPageInUrl(n);
          applyFilters();
          const gridEl = document.getElementById('productGrid');
          if (gridEl) {
            if (!gridEl.hasAttribute('tabindex')) gridEl.setAttribute('tabindex', '-1');
            gridEl.focus({ preventScroll: true });
            gridEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        },
      });
    }
  }

  function resetAndApply() {
    currentPage = 1;
    if (shopPager) syncPageInUrl(1);
    applyFilters();
  }

  searchInput?.addEventListener('input', resetAndApply);
  catFilter?.addEventListener('change', resetAndApply);
  sortFilter?.addEventListener('change', resetAndApply);
  priceFilter?.addEventListener('change', resetAndApply);

  grid._applyShopFilters = resetAndApply;
  applyFilters();
}

function renderProductCards(list = Catalog.all(), targetId = 'productGrid') {
  const target = document.getElementById(targetId);
  if (!target) return;

  if (Catalog.error) {
    target.innerHTML = renderCatalogErrorHtml();
    return;
  }

  if (!list.length) {
    target.innerHTML = `
      <div class="col-12 text-center py-5">
        <i class="bi bi-search display-5 text-muted mb-3 d-block"></i>
        <h5 class="serif">No products match your criteria</h5>
        <p class="small text-secondary">Try adjusting your category, price range, or size filters.</p>
      </div>
    `;
    return;
  }

  target.innerHTML = list.map((p, i) => {
    const imgSrc = resolveColorImage(p);
    const loadingMode = target.id === 'shopGrid' && i < 3 ? 'eager' : 'lazy';
    return `
    <div class="col-12 col-sm-6 col-lg-4">
      <article class="product-card">
        <div class="product-image">
          ${p.tag ? `<span class="badge badge-gold position-absolute top-0 start-0 mt-3 ms-3 z-2">${p.tag}</span>` : ''}
          <a href="product.html?id=${p.id}" class="product-image-link">
            <img src="${imgSrc}" alt="${p.name}" ${imageSizeAttrs(imgSrc)} loading="${loadingMode}" decoding="async">
          </a>
          <button type="button" class="wishlist-btn ${isInWishlist(p.id) ? 'active' : ''}" data-wishlist-toggle="${p.id}" aria-pressed="${isInWishlist(p.id) ? 'true' : 'false'}" aria-label="Save ${p.name} to wishlist" title="${isInWishlist(p.id) ? 'Remove from wishlist' : 'Save to wishlist'}">
            <i class="bi ${isInWishlist(p.id) ? 'bi-heart-fill' : 'bi-heart'}"></i>
          </button>
        </div>
        <div class="product-info">
          <div class="small text-secondary text-uppercase" style="letter-spacing:0.15em; font-size:0.65rem;">${p.category}</div>
          <div class="d-flex justify-content-between align-items-start gap-2 mt-1">
            <h6 class="mb-0 fw-semibold" style="font-size: 0.95rem;"><a href="product.html?id=${p.id}">${p.name}</a></h6>
            <span class="product-price">${money(p.price)}</span>
          </div>
          <div class="product-swatches">
            ${(p.colors || []).map(c => `<span class="mini-swatch" style="background:${c.hex}" title="${c.name}"></span>`).join('')}
          </div>
        </div>
      </article>
    </div>
  `;
  }).join('');
}

// Product Details Page Handler
function loadProductDetail() {
  const detailContainer = document.querySelector('main.detail-page .container');
  if (!detailContainer) return;

  if (Catalog.error) {
    detailContainer.innerHTML = renderCatalogErrorHtml();
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const rawId = params.get('id');
  const p = rawId !== null ? Catalog.get(Number(rawId)) : (Catalog.all()[0] || null);

  if (!p) {
    detailContainer.innerHTML = `
      <div class="text-center py-5">
        <i class="bi bi-bag-x display-4 text-muted mb-3 d-block"></i>
        <h2 class="serif mb-2">Product not found</h2>
        <p class="small text-secondary mb-4">This item may have been removed or is no longer available.</p>
        <a href="shop.html" class="btn btn-dark-custom btn-sm px-4 py-2">Back to Collection</a>
      </div>
    `;
    return;
  }

  // Update dynamic content elements
  document.querySelectorAll('[data-product-name]').forEach(e => e.textContent = p.name);
  document.querySelectorAll('[data-product-price]').forEach(e => e.textContent = money(p.price));
  document.querySelectorAll('[data-product-category]').forEach(e => e.textContent = p.category);
  document.querySelectorAll('[data-product-desc]').forEach(e => e.textContent = p.description || '');

  const mainImage = document.getElementById('productMainImage');
  const thumbsBox = document.getElementById('productThumbs');
  const primaryImage = resolveColorImage(p);

  if (mainImage) {
    mainImage.src = primaryImage;
    setImageDimensions(mainImage, primaryImage);
  }

  if (thumbsBox && p.colors) {
    thumbsBox.innerHTML = p.colors.map((c, i) => {
      const img = c.image || primaryImage;
      return `
      <button class="thumb ${i === 0 ? 'active' : ''}" data-image="${img}" title="${c.name}">
        <img src="${img}" alt="${c.name}" ${imageSizeAttrs(img)} decoding="async">
      </button>
    `;
    }).join('');

    thumbsBox.querySelectorAll('.thumb').forEach(b => {
      b.addEventListener('click', () => {
        thumbsBox.querySelectorAll('.thumb').forEach(t => t.classList.remove('active'));
        b.classList.add('active');
        if (mainImage) {
          mainImage.src = b.dataset.image;
          setImageDimensions(mainImage, b.dataset.image);
        }
      });
    });
  }

  // Size Options & Restock Alerts Integration
  const sizeBox = document.getElementById('sizeOptions');
  // Zero aggregate stock means every size is unavailable, whatever the size
  // lists say — render them all as out-of-stock (restock alert) options.
  const soldOut = isProductSoldOut(p);
  const inStockSizes = soldOut ? [] : (p.sizes || []);
  const outOfStockSizes = soldOut
    ? Array.from(new Set([...(p.sizes || []), ...(p.outOfStockSizes || [])]))
    : (p.outOfStockSizes || []);

  const standardOrder = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '28', '30', '32', '34', '36', '38'];
  const allSizesList = Array.from(new Set([...inStockSizes, ...outOfStockSizes]));
  allSizesList.sort((a, b) => {
    let idxA = standardOrder.indexOf(a);
    let idxB = standardOrder.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    return a.localeCompare(b);
  });

  if (sizeBox) {
    let firstInStockFound = false;
    sizeBox.innerHTML = allSizesList.map((s) => {
      const isOut = outOfStockSizes.includes(s);
      let activeClass = '';
      if (!isOut && !firstInStockFound) {
        activeClass = 'active';
        firstInStockFound = true;
      }
      if (isOut) {
        return `<button type="button" class="btn btn-outline-custom size-btn out-of-stock" data-size="${s}" data-out-of-stock="true" title="Out of Stock - Click for Restock Alert">${s}</button>`;
      } else {
        return `<button type="button" class="btn btn-outline-custom size-btn ${activeClass}" data-size="${s}" data-out-of-stock="false">${s}</button>`;
      }
    }).join('');

    const updateSizeState = (btn) => {
      sizeBox.querySelectorAll('.size-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const isOut = btn.dataset.outOfStock === 'true';
      const sizeVal = btn.dataset.size;
      let noticeBox = document.getElementById('restockNoticeBox');
      const addBtn = document.getElementById('addProduct');
      const activeColor = document.querySelector('#colorOptions .color-option.active')?.dataset.color || (p.colors?.[0]?.name || 'Standard');

      // Pre-fill modal fields
      openRestockModal(p, sizeVal, activeColor, false);

      if (isOut) {
        if (!noticeBox) {
          noticeBox = document.createElement('div');
          noticeBox.id = 'restockNoticeBox';
          sizeBox.after(noticeBox);
        }
        noticeBox.className = 'restock-alert-box mt-3 mb-2 d-flex align-items-center justify-content-between flex-wrap gap-2';
        noticeBox.innerHTML = `
          <div>
            <span class="badge bg-danger text-white me-2" style="font-size:0.65rem;">OUT OF STOCK</span>
            <span class="small text-dark">Size <strong>${sizeVal}</strong> is currently unavailable.</span>
          </div>
          <button type="button" class="btn btn-sm btn-gold text-white px-3 py-2 text-uppercase" id="triggerRestockNoticeBtn" data-bs-toggle="modal" data-bs-target="#restockModal" style="font-size:0.75rem;">
            <i class="bi bi-bell-fill me-1"></i> Get Restock Alert
          </button>
        `;

        document.getElementById('triggerRestockNoticeBtn')?.addEventListener('click', () => {
          const latestColor = document.querySelector('#colorOptions .color-option.active')?.dataset.color || (p.colors?.[0]?.name || 'Standard');
          openRestockModal(p, sizeVal, latestColor, true);
        });

        if (addBtn) {
          addBtn.style.display = 'none';
          addBtn.removeAttribute('data-bs-toggle');
          addBtn.removeAttribute('data-bs-target');
        }
      } else {
        if (noticeBox) noticeBox.remove();
        if (addBtn) {
          addBtn.style.display = '';
          addBtn.removeAttribute('data-bs-toggle');
          addBtn.removeAttribute('data-bs-target');
          addBtn.innerHTML = `Add to Cart <i class="bi bi-arrow-right ms-2"></i>`;
        }
      }
    };

    sizeBox.querySelectorAll('.size-btn').forEach(btn => {
      btn.addEventListener('click', () => updateSizeState(btn));
    });

    const initialActiveBtn = sizeBox.querySelector('.size-btn.active') || sizeBox.querySelector('.size-btn');
    if (initialActiveBtn) {
      updateSizeState(initialActiveBtn);
    }
  }

  // Color Options
  const colorBox = document.getElementById('colorOptions');
  if (colorBox && p.colors) {
    colorBox.innerHTML = p.colors.map((c, i) => {
      const img = c.image || primaryImage;
      return `
      <button type="button" class="color-option ${i === 0 ? 'active' : ''}" data-color="${c.name}" data-image="${img}">
        <span class="color-swatch" style="background:${c.hex}"></span> ${c.name}
      </button>
    `;
    }).join('');

    colorBox.querySelectorAll('.color-option').forEach(btn => {
      btn.addEventListener('click', () => {
        colorBox.querySelectorAll('.color-option').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (mainImage) {
          mainImage.src = btn.dataset.image;
          setImageDimensions(mainImage, btn.dataset.image);
        }

        // Sync gallery thumbnail active state
        thumbsBox?.querySelectorAll('.thumb').forEach(t => {
          t.classList.toggle('active', t.dataset.image === btn.dataset.image);
        });
      });
    });
  }

  // Quantity Counter
  let currentQty = 1;
  const qtyVal = document.getElementById('qtyValue');
  document.getElementById('qtyMinus')?.addEventListener('click', () => {
    currentQty = Math.max(1, currentQty - 1);
    if (qtyVal) qtyVal.textContent = currentQty;
  });
  document.getElementById('qtyPlus')?.addEventListener('click', () => {
    const maxQty = Number(p.stock);
    if (Number.isNaN(maxQty) || currentQty < maxQty) currentQty++;
    if (qtyVal) qtyVal.textContent = currentQty;
  });

  // Add to Cart / Restock Alert Button
  document.getElementById('addProduct')?.addEventListener('click', () => {
    const activeBtn = document.querySelector('#sizeOptions .size-btn.active');
    const activeSize = activeBtn?.dataset.size || (p.sizes && p.sizes[0]) || 'M';
    const activeColor = document.querySelector('#colorOptions .color-option.active')?.dataset.color || (p.colors && p.colors[0] ? p.colors[0].name : 'Standard');

    if (activeBtn && activeBtn.dataset.outOfStock === 'true') {
      openRestockModal(p, activeSize, activeColor);
    } else {
      addToCart(p.id, activeSize, activeColor, currentQty);
    }
  });

  // Wishlist Button
  const wishlistBtn = document.getElementById('wishlistProduct');
  if (wishlistBtn) {
    wishlistBtn.dataset.wishlistToggle = p.id;
    wishlistBtn.setAttribute('aria-label', `Save ${p.name} to wishlist`);
    syncWishlistButtons();
  }

  // Render Shop The Look & Related Products Sections
  renderShopTheLook(p);
  renderRelatedProducts(p);
}

// Dedicated "Shop The Look" Renderer
function renderShopTheLook(mainProduct) {
  const lookSection = document.getElementById('shopTheLookSection');
  if (!lookSection) return;

  const lookItems = (mainProduct.look || [])
    .map(ref => {
      const target = Catalog.get(ref.productId);
      if (!target) return null;
      const size = ref.size || (target.sizes && target.sizes[0]) || 'M';
      const color = ref.color || (target.colors && target.colors[0] ? target.colors[0].name : 'Standard');
      return {
        id: target.id,
        name: target.name,
        price: target.price,
        size,
        color,
        image: resolveColorImage(target, color),
      };
    })
    .filter(Boolean);

  if (!lookItems.length) {
    lookSection.innerHTML = '';
    return;
  }

  const outfitTotal = mainProduct.price + lookItems.reduce((s, x) => s + x.price, 0);

  lookSection.innerHTML = `
    <div class="shop-the-look-card">
      <div class="row g-4 align-items-center">
        <div class="col-lg-5">
          <div class="section-label mb-2">Complete The Look</div>
          <h3 class="serif mb-3">Style It With</h3>
          <p class="small text-secondary mb-4">Handpicked complementary pieces curated by Supiri.Lk stylists for a cohesive, effortless silhouette.</p>
          <div class="d-flex gap-3 align-items-center mb-4">
            <div>
              <div class="small text-muted text-uppercase">Outfit Total</div>
              <div class="fs-4 fw-bold">${money(outfitTotal)}</div>
            </div>
            <span class="badge bg-cream text-dark border border-warning px-3 py-2 small fw-semibold">
              <i class="bi bi-stars text-gold"></i> Complete Outfit Look
            </span>
          </div>
          <button id="addEntireLookBtn" class="btn btn-gold w-100 py-3">
            Add Complete Outfit to Cart (${1 + lookItems.length} Items) <i class="bi bi-bag-plus ms-2"></i>
          </button>
        </div>

        <div class="col-lg-7">
          <div class="bg-white p-3 border">
            <!-- Main Item Row -->
            <div class="look-item-row d-flex align-items-center gap-3">
              <img src="${resolveColorImage(mainProduct)}" class="look-thumb" alt="${mainProduct.name}" ${imageSizeAttrs(resolveColorImage(mainProduct))} loading="lazy" decoding="async">
              <div class="flex-grow-1">
                <span class="badge bg-dark text-white rounded-0 px-2 py-1 mb-1" style="font-size:0.6rem;">SELECTED PIECE</span>
                <div class="fw-semibold">${mainProduct.name}</div>
                <div class="small text-secondary">${money(mainProduct.price)}</div>
              </div>
              <i class="bi bi-check-circle-fill text-gold fs-5"></i>
            </div>

            <!-- Complementary Items -->
            ${lookItems.map(item => `
              <div class="look-item-row d-flex align-items-center gap-3">
                <img src="${item.image}" class="look-thumb" alt="${item.name}" ${imageSizeAttrs(item.image)} loading="lazy" decoding="async">
                <div class="flex-grow-1">
                  <div class="fw-semibold">${item.name}</div>
                  <div class="small text-secondary">${money(item.price)} · Size ${item.size}</div>
                </div>
                <button class="btn btn-sm btn-outline-custom py-1 px-3" onclick="addToCart(${item.id}, '${item.size}', '${item.color}', 1)">
                  + Add Item
                </button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('addEntireLookBtn')?.addEventListener('click', () => {
    addLookToCart(mainProduct.id, lookItems);
  });
}

// Deterministic "Related Products" Recommendations
function renderRelatedProducts(mainProduct) {
  const section = document.getElementById('relatedProductsSection');
  const grid = document.getElementById('relatedProductsGrid');
  if (!section || !grid) return;

  if (Catalog.error || !mainProduct) {
    section.classList.add('d-none');
    grid.innerHTML = '';
    return;
  }

  const seen = new Set([mainProduct.id]);
  const mainSizes = new Set(mainProduct.sizes || []);
  const basePrice = Number(mainProduct.price) || 0;

  const scored = [];
  for (const p of Catalog.all()) {
    if (!p || seen.has(p.id)) continue;
    seen.add(p.id);

    let score = 0;
    if (p.category && p.category === mainProduct.category) score += 100;
    if (mainProduct.tag && p.tag && p.tag === mainProduct.tag) score += 20;
    if ((p.sizes || []).some(s => mainSizes.has(s))) score += 5;

    const priceDiff = Math.abs((Number(p.price) || 0) - basePrice);
    if (basePrice > 0 ? priceDiff <= basePrice * 0.25 : priceDiff === 0) score += 3;

    scored.push({ product: p, score, priceDiff });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.priceDiff !== b.priceDiff) return a.priceDiff - b.priceDiff;
    const nameCmp = String(a.product.name || '').localeCompare(String(b.product.name || ''));
    if (nameCmp !== 0) return nameCmp;
    return Number(a.product.id) - Number(b.product.id);
  });

  const related = scored.slice(0, 3).map(x => x.product);
  if (!related.length) {
    section.classList.add('d-none');
    grid.innerHTML = '';
    return;
  }

  section.classList.remove('d-none');
  renderProductCards(related, 'relatedProductsGrid');
}

// Shows only the measurement fields the chosen item needs: shirts use height, chest and shoulder,
// trousers use the inseam. Waist is needed for both, so it always stays visible.
function setupSizeChoice() {
  const form = document.getElementById('smartSizeForm');
  if (!form) return;

  function applyChoice() {
    const choice = form.querySelector('input[name="sizeChoice"]:checked')?.value || 'both';
    const show = {
      heightInput: choice !== 'trousers',
      chestInput: choice !== 'trousers',
      shoulderInput: choice !== 'trousers',
      inseamInput: choice !== 'shirt',
    };
    Object.keys(show).forEach(id => {
      const input = document.getElementById(id);
      const col = input?.closest('.col-6');
      if (!input || !col) return;
      col.classList.toggle('d-none', !show[id]);
      input.required = show[id] && id !== 'inseamInput';
    });
  }

  // Changing the choice clears an old result, so it never shows items the shopper no longer picked.
  const resultCard = document.getElementById('sizeResultCard');
  const placeholder = resultCard ? resultCard.innerHTML : '';
  form.querySelectorAll('input[name="sizeChoice"]').forEach(radio => {
    radio.addEventListener('change', () => {
      applyChoice();
      if (resultCard) resultCard.innerHTML = placeholder;
    });
  });
  applyChoice();
}

// Converts a waist in cm to a trouser waist size in inches (28 to 38), rounded to the nearest inch.
// Example: 82 cm is about 32.3 inches, so size 32.
function trouserSizeFromWaist(waistCm) {
  const inches = Math.round(waistCm / 2.54);
  return Math.min(38, Math.max(28, inches));
}

// Turns an inseam in cm into a leg length. Returns '' when no inseam was given, since it is optional.
function trouserLengthFromInseam(inseamCm) {
  if (!inseamCm) return '';
  if (inseamCm <= 78) return 'Short';
  if (inseamCm <= 83) return 'Regular';
  return 'Long';
}

// Smart Size Finder Formula Calculator
function setupSmartSizeFinder() {
  const form = document.getElementById('smartSizeForm');
  const resultCard = document.getElementById('sizeResultCard');
  if (!form || !resultCard) return;
  setupSizeChoice();

  form.addEventListener('submit', e => {
    e.preventDefault();

    const choice = form.querySelector('input[name="sizeChoice"]:checked')?.value || 'both';
    if (choice === 'trousers') {
      const waistCm = Number(document.getElementById('waistInput')?.value) || 82;
      const inseamCm = Number(document.getElementById('inseamInput')?.value) || 0;
      const trouserSize = trouserSizeFromWaist(waistCm);
      const length = trouserLengthFromInseam(inseamCm);
      resultCard.innerHTML = `
        <div class="small text-uppercase text-gold font-monospace tracking-widest mb-2">Personalised Recommendation</div>
        <div class="display-1 fw-bold serif mb-2 text-white">${trouserSize}</div>
        <h4 class="serif mb-2 text-gold">Trouser Waist Size</h4>
        <p class="text-white-50 mb-4" style="font-size:0.9rem;">Based on your waist measurement of ${waistCm} cm.</p>
        <div class="border-top border-secondary pt-3 mb-4">
          <div class="d-flex justify-content-between small text-white-50 mb-1">
            <span>Waist</span>
            <span class="text-white fw-semibold">${waistCm} cm</span>
          </div>
          <div class="d-flex justify-content-between small text-white-50">
            <span>Leg length</span>
            <span class="text-white fw-semibold">${length || 'Not given'}</span>
          </div>
        </div>
        <a href="shop.html?cat=Trousers" class="btn btn-gold w-100 py-3">
          Shop Trousers <i class="bi bi-arrow-right ms-2"></i>
        </a>
      `;
      return;
    }

    const height = Number(document.getElementById('heightInput')?.value) || 175;
    const chest = Number(document.getElementById('chestInput')?.value) || 96;
    const waist = Number(document.getElementById('waistInput')?.value) || 82;
    const shoulder = Number(document.getElementById('shoulderInput')?.value) || 44;

    let size = 'M';
    let fitType = 'Regular Tailored Fit';
    let detailMsg = 'Standard chest width clearance with clean waist taper.';

    if (chest < 90 && waist < 76) {
      size = 'S';
      fitType = 'Slim Fit Silhouette';
      detailMsg = 'Recommended for lean builds under 90cm chest circumference.';
    } else if (chest >= 90 && chest <= 99 && waist <= 84) {
      size = 'M';
      fitType = 'Regular Tailored Fit';
      detailMsg = 'Ideal balance for everyday chest comfort and shoulder movement.';
    } else if ((chest >= 100 && chest <= 108) || (waist >= 85 && waist <= 92)) {
      size = 'L';
      fitType = 'Relaxed Comfort Fit';
      detailMsg = 'Ample room around upper torso and waist structure.';
    } else if (chest > 108 || waist > 92) {
      size = 'XL';
      fitType = 'Generous Classic Fit';
      detailMsg = 'Maximized comfort cut suited for broader shoulder profiles.';
    }

    let trouserBlock = '';
    if (choice === 'both') {
      const trouserSize = trouserSizeFromWaist(waist);
      trouserBlock = `
        <div class="border-top border-secondary pt-4 mt-4">
          <div class="small text-uppercase text-gold font-monospace mb-2">Trousers</div>
          <div class="d-flex justify-content-between align-items-center">
            <span class="serif fs-3 text-white">Size ${trouserSize}</span>
            <a href="shop.html?cat=Trousers" class="small text-gold">Shop trousers <i class="bi bi-arrow-right"></i></a>
          </div>
        </div>`;
    }

    resultCard.innerHTML = `
      <div class="small text-uppercase text-gold font-monospace tracking-widest mb-2">Personalised Recommendation</div>
      <div class="display-1 fw-bold serif mb-2 text-white">${size}</div>
      <h4 class="serif mb-2 text-gold">${fitType}</h4>
      <p class="text-white-50 mb-4" style="font-size:0.9rem;">${detailMsg}</p>
      
      <div class="border-top border-secondary pt-3 mb-4">
        <div class="d-flex justify-content-between small text-white-50 mb-1">
          <span>Height / Chest Profile</span>
          <span class="text-white fw-semibold">${height} cm / ${chest} cm</span>
        </div>
        <div class="d-flex justify-content-between small text-white-50">
          <span>Waist / Shoulder Span</span>
          <span class="text-white fw-semibold">${waist} cm / ${shoulder} cm</span>
        </div>
      </div>

      <a href="shop.html?size=${encodeURIComponent(size)}" class="btn btn-gold w-100 py-3">
        Shop Items in Size ${size} <i class="bi bi-arrow-right ms-2"></i>
      </a>
      ${trouserBlock}
    `;
  });
}

// Stripe Payment Modal & Checkout Handler
// Card details are entered ONLY on Stripe's hosted checkout page (checkout.stripe.com).
// This site never sees, sends or stores card numbers, expiry dates or CVCs.
const PAYMENT_API = (window.SUPIRI_API_BASE || 'https://supiri-lk-ecommerce-website.onrender.com').replace(/\/+$/, '');

/** fetch with a short timeout, so a dead API never blocks the storefront from rendering. */
async function fetchWithTimeout(url, ms = 4000, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Delivery rules. The server is the source of truth; these defaults are used until
// /api/settings/public answers, or when the API is unreachable (offline demo).
let DELIVERY_FEE = 350;
let FREE_DELIVERY_FROM = 10000;

/** Loads the live delivery fee so the cart shows the same total that checkout will charge. */
async function loadPublicSettings() {
  try {
    const res = await fetchWithTimeout(PAYMENT_API + '/api/settings/public');
    if (!res.ok) return;
    const data = await res.json();
    if (Number.isFinite(Number(data.deliveryFee)) && Number(data.deliveryFee) >= 0) {
      DELIVERY_FEE = Number(data.deliveryFee);
    }
    if (Number.isFinite(Number(data.freeDeliveryFrom)) && Number(data.freeDeliveryFrom) >= 0) {
      FREE_DELIVERY_FROM = Number(data.freeDeliveryFrom);
    }
  } catch (_) {
    // Keep the defaults; the storefront must still work without the API.
  }
}

/**
 * Makes text safe to put inside HTML, so a product name or customer name
 * containing <script> is shown as text instead of running as code (prevents XSS).
 */
function escapeHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/**
 * Works out subtotal, delivery and total for the checkout summary.
 * This is only for display: the server calculates the real amount that is charged.
 */
function cartTotals(cart) {
  const resolved = cart.map(resolveCartItem);
  const subtotal = resolved.reduce((sum, item) => sum + (item.unavailable ? 0 : item.price * item.qty), 0);
  const delivery = subtotal === 0 || subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
  return { subtotal, delivery, total: subtotal + delivery };
}

// The 25 districts of Sri Lanka for the checkout dropdown.
// Copy of SL_DISTRICTS in server/utils/checkout.js: the server rejects any other value, so keep both lists the same.
const SL_DISTRICTS = [
  'Ampara', 'Anuradhapura', 'Badulla', 'Batticaloa', 'Colombo', 'Galle', 'Gampaha', 'Hambantota',
  'Jaffna', 'Kalutara', 'Kandy', 'Kegalle', 'Kilinochchi', 'Kurunegala', 'Mannar', 'Matale',
  'Matara', 'Monaragala', 'Mullaitivu', 'Nuwara Eliya', 'Polonnaruwa', 'Puttalam', 'Ratnapura',
  'Trincomalee', 'Vavuniya'
];

/**
 * Checks the delivery details in the browser, with the same rules as the server
 * (validateCustomer in server/utils/checkout.js), so the customer sees a clear message
 * next to the wrong field straight away. The server still checks again, because
 * anyone can skip this code and send data directly.
 * @param {HTMLFormElement} form  The checkout form.
 * @returns {boolean} true when every field looks real.
 */
function checkDeliveryDetails(form) {
  const rules = {
    name: [v => /^[\p{L}.'-]+(?: [\p{L}.'-]+)+$/u.test(v) && /\p{L}{2}/u.test(v), 'Enter your first name and surname, e.g. Kamal Perera.'],
    phone: [v => /^(?:\+94|94|0)[1-9]\d{8}$/.test(v.replace(/[\s\-()]/g, '')), 'Enter a Sri Lankan number, e.g. 077 123 4567.'],
    address: [v => v.length >= 5 && /\p{L}{3}/u.test(v) && !/^(.)\1+$/.test(v.replace(/\s/g, '')), 'Enter your house number and street, e.g. No. 45, Galle Road.'],
    city: [v => /^\p{L}{2}[\p{L}\d .'-]*$/u.test(v), 'Enter your city or town, e.g. Kandy or Colombo 03.'],
    district: [v => SL_DISTRICTS.includes(v), 'Choose your district.'],
    postalCode: [v => /^\d{5}$/.test(v), 'Postal codes in Sri Lanka have 5 digits, e.g. 00300.']
  };
  for (const [field, [isOk, message]] of Object.entries(rules)) {
    const input = form.elements[field];
    const value = input.value.replace(/\s+/g, ' ').trim();
    // setCustomValidity('') means "valid"; any other text makes the browser show that message.
    input.setCustomValidity(isOk(value) ? '' : message);
  }
  return form.checkValidity();
}

/**
 * Sanitizes checkout error text so raw driver, network, or stack messages never reach the modal.
 */
const CHECKOUT_TECHNICAL_ERROR = /(ssl|tls|mongodb|mongoose|mongo[a-z]*error|econnrefused|etimedout|enotfound|eai_again|getaddrinfo|topology|server selection|\bat .+:\d+:\d+|stack trace)/i;

function safeCheckoutError(rawMessage, fallback) {
  const text = String(rawMessage || '').trim();
  if (!text) return fallback || 'Could not complete checkout. Please try again.';
  if (text === 'Failed to fetch' || /^networkerror/i.test(text)) {
    return 'Checkout service is unreachable. Please try again shortly.';
  }
  if (typeof window.safeErrorMessage === 'function') {
    const cleaned = window.safeErrorMessage({ message: text }, fallback);
    if (cleaned !== text) return cleaned;
  }
  if (CHECKOUT_TECHNICAL_ERROR.test(text)) {
    return fallback || 'The server is having trouble right now. Please try again in a moment.';
  }
  return text;
}

/**
 * Sends a Cash on Delivery order to POST /api/checkout/cod using the same payload as Stripe.
 * @param {Array<{id:number,size:string,color:string,qty:number}>} items
 * @param {Object} customer
 * @returns {Promise<{orderRef:string,totalAmount:number}>}
 */
async function submitCodOrder(items, customer) {
  const res = await fetch(`${PAYMENT_API}/api/checkout/cod`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items, customer })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(safeCheckoutError(data.error, 'Could not place your Cash on Delivery order. Please try again.'));
  }
  return data;
}

/**
 * Adds the checkout pop-up (delivery details + payment method + order summary) to the page once.
 * It has no card fields on purpose: card payments redirect to Stripe's hosted page,
 * while Cash on Delivery creates a pending order directly via /api/checkout/cod.
 */
function ensureCheckoutModalHTML() {
  if (document.getElementById('stripeCheckoutModal')) return;
  // Prefill name and email for a signed-in customer (pages without Firebase just get empty boxes).
  const user = window.firebase?.auth?.().currentUser || {};
  const wrap = document.createElement('div');
  wrap.innerHTML = `
  <div class="modal fade" id="stripeCheckoutModal" tabindex="-1" aria-labelledby="stripeCheckoutTitle" aria-hidden="true">
    <div class="modal-dialog modal-lg modal-dialog-centered">
      <div class="modal-content stripe-modal-content">
        <div class="stripe-header d-flex justify-content-between align-items-center">
          <div>
            <span id="checkoutHeaderBadge" class="stripe-badge mb-1 d-inline-block"><i class="bi bi-cash-stack me-1"></i> Cash on Delivery</span>
            <h5 class="serif mb-0 text-white" id="stripeCheckoutTitle">Complete Your Order</h5>
          </div>
          <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
        </div>
        <div class="modal-body p-4 p-lg-5">
          <form id="stripePaymentForm" novalidate>
            <div class="row g-4">
              <div class="col-lg-6">
                <h6 class="text-uppercase tracking-wider small fw-bold mb-3 border-bottom pb-2">1. Delivery Details</h6>
                <div class="mb-3">
                  <label class="form-label small text-muted mb-1" for="coName">Full Name</label>
                  <input id="coName" name="name" type="text" class="form-control stripe-input" placeholder="Kamal Perera" autocomplete="name" minlength="2" maxlength="80" required value="${escapeHtml(user.displayName || '')}">
                </div>
                <div class="mb-3">
                  <label class="form-label small text-muted mb-1" for="coEmail">Email (for your receipt)</label>
                  <input id="coEmail" name="email" type="email" class="form-control stripe-input" placeholder="kamal@example.com" autocomplete="email" maxlength="120" required value="${escapeHtml(user.email || '')}">
                </div>
                <div class="mb-3">
                  <label class="form-label small text-muted mb-1" for="coAddress">House No. &amp; Street</label>
                  <input id="coAddress" name="address" type="text" class="form-control stripe-input" placeholder="No. 45, Galle Road" autocomplete="address-line1" minlength="5" maxlength="200" required>
                </div>
                <div class="mb-3">
                  <label class="form-label small text-muted mb-1" for="coAddress2">Apartment, landmark <span class="fw-normal">(optional)</span></label>
                  <input id="coAddress2" name="address2" type="text" class="form-control stripe-input" placeholder="Near the temple, 2nd floor" autocomplete="address-line2" maxlength="200">
                </div>
                <div class="row g-2 mb-3">
                  <div class="col-6">
                    <label class="form-label small text-muted mb-1" for="coCity">City / Town</label>
                    <input id="coCity" name="city" type="text" class="form-control stripe-input" placeholder="Colombo 03" autocomplete="address-level2" minlength="2" maxlength="60" required>
                  </div>
                  <div class="col-6">
                    <label class="form-label small text-muted mb-1" for="coDistrict">District</label>
                    <select id="coDistrict" name="district" class="form-select stripe-input" autocomplete="address-level1" required>
                      <option value="">Choose...</option>
                      ${SL_DISTRICTS.map(d => `<option>${d}</option>`).join('')}
                    </select>
                  </div>
                </div>
                <div class="row g-2 mb-3">
                  <div class="col-5">
                    <label class="form-label small text-muted mb-1" for="coPostal">Postal Code</label>
                    <input id="coPostal" name="postalCode" type="text" class="form-control stripe-input" placeholder="00300" autocomplete="postal-code" inputmode="numeric" maxlength="5" required>
                  </div>
                  <div class="col-7">
                    <label class="form-label small text-muted mb-1" for="coPhone">Mobile Number</label>
                    <input id="coPhone" name="phone" type="tel" class="form-control stripe-input" placeholder="077 123 4567" autocomplete="tel" maxlength="16" required>
                  </div>
                </div>
              </div>
              <div class="col-lg-6">
                <h6 id="checkoutStep2Heading" class="text-uppercase tracking-wider small fw-bold mb-3 border-bottom pb-2">2. Payment Method</h6>
                <fieldset class="mb-3">
                  <legend class="visually-hidden">Payment Method</legend>
                  <div class="btn-group w-100 pay-method-group" role="group" aria-label="Choose payment method">
                    <input type="radio" class="btn-check" name="paymentMethod" id="payMethodCod" value="cod" autocomplete="off" checked>
                    <label class="btn btn-outline-dark rounded-0 py-2 small fw-semibold" for="payMethodCod">
                      <i class="bi bi-cash-stack me-1"></i>Cash on Delivery
                    </label>
                    <input type="radio" class="btn-check" name="paymentMethod" id="payMethodCard" value="card" autocomplete="off" disabled>
                    <label class="btn btn-outline-dark rounded-0 py-2 small fw-semibold" for="payMethodCard" title="Card payment is not available yet">
                      <i class="bi bi-credit-card me-1"></i>Card (Stripe)
                    </label>
                  </div>
                  <div class="alert alert-warning small py-2 mt-2 mb-0" role="note">
                    <i class="bi bi-info-circle me-1"></i>Card payment (Stripe) is not available right now. Please choose Cash on Delivery.
                  </div>
                </fieldset>
                <div class="bg-paper p-3 border mb-3">
                  <div id="checkoutSummary" class="small mb-2"></div>
                  <div class="d-flex justify-content-between align-items-center border-top pt-2">
                    <span class="small fw-semibold">Order Total</span>
                    <span class="fw-bold fs-5 text-gold stripe-pay-amount">Rs. 0</span>
                  </div>
                </div>
                <div id="checkoutMethodNote" class="small text-secondary mb-3">
                  <i class="bi bi-truck text-gold me-1"></i>
                  Pay in cash when your order is delivered. No online card details required.
                </div>
                <div id="checkoutStatus" aria-live="polite">
                  <div id="checkoutError" class="alert alert-danger small py-2 d-none" role="alert"></div>
                  <div id="checkoutSuccess" class="alert alert-success small py-2 d-none" role="status"></div>
                </div>
                <!-- .btn is display:inline-flex, which removes the spaces around a loose <span>
                     ("PAYRS. 5,340SECURELY"). Wrapping the whole label in one span keeps normal spacing. -->
                <button id="stripeSubmitBtn" type="submit" class="btn btn-gold w-100 py-3">
                  <span>Place order (Cash on Delivery)</span><i class="bi bi-arrow-right ms-2"></i>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  </div>`;
  document.body.appendChild(wrap.firstElementChild);
}

/**
 * Connects the "Proceed to checkout" buttons, payment method selector, and checkout form.
 * Supports Cash on Delivery (/api/checkout/cod) and Card via Stripe (/api/checkout/session).
 */
function setupStripeCheckout() {
  if (new URLSearchParams(location.search).get('checkout') === 'cancelled') {
    showToast('Payment cancelled. You have not been charged and your cart is saved.');
  }
  const openCheckoutBtns = document.querySelectorAll('.trigger-stripe-checkout');
  if (!openCheckoutBtns.length) return;
  ensureCheckoutModalHTML();
  const stripeModalEl = document.getElementById('stripeCheckoutModal');
  const stripeForm = document.getElementById('stripePaymentForm');
  const submitBtn = document.getElementById('stripeSubmitBtn');
  const errorBox = document.getElementById('checkoutError');
  const successBox = document.getElementById('checkoutSuccess');
  const headerBadge = document.getElementById('checkoutHeaderBadge');
  const methodNote = document.getElementById('checkoutMethodNote');
  const methodRadios = stripeForm.querySelectorAll('input[name="paymentMethod"]');

  let selectedMethod = stripeForm.querySelector('input[name="paymentMethod"]:checked')?.value || 'cod';
  let currentTotalText = 'Rs. 0';
  let isSubmitting = false;
  let codOrderPlaced = false;

  function clearStatusMessages() {
    errorBox.textContent = '';
    errorBox.classList.add('d-none');
    successBox.textContent = '';
    successBox.classList.add('d-none');
  }

  function syncPaymentMethodUI() {
    if (selectedMethod === 'cod') {
      if (headerBadge) {
        headerBadge.innerHTML = '<i class="bi bi-cash-stack me-1"></i> Cash on Delivery';
      }
      if (methodNote) {
        methodNote.innerHTML = '<i class="bi bi-truck text-gold me-1"></i> Pay in cash when your order is delivered. No online card details required.';
      }
    } else {
      if (headerBadge) {
        headerBadge.innerHTML = '<i class="bi bi-shield-lock me-1"></i> Stripe Secure Checkout';
      }
      if (methodNote) {
        methodNote.innerHTML = '<i class="bi bi-lock-fill text-gold me-1"></i> You\'ll enter your card on Stripe\'s secure payment page. Supiri.Lk never sees or stores your card details.';
      }
    }

    // A COD order is already recorded; keep the button locked until the modal is reopened
    // so a second click cannot create a duplicate order.
    if (codOrderPlaced) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span>Order placed</span><i class="bi bi-check2 ms-2"></i>';
      return;
    }

    submitBtn.innerHTML = selectedMethod === 'cod'
      ? '<span>Place order (Cash on Delivery)</span><i class="bi bi-arrow-right ms-2"></i>'
      : `<span>Pay <span class="stripe-pay-amount">${escapeHtml(currentTotalText)}</span> securely with Stripe</span><i class="bi bi-arrow-right ms-2"></i>`;
  }

  methodRadios.forEach(radio => {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      selectedMethod = radio.value;
      clearStatusMessages();
      if (!isSubmitting) syncPaymentMethodUI();
    });
  });

  openCheckoutBtns.forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      const cart = getCart();
      if (!cart.length) {
        showToast('Your cart is empty. Add items before checking out.');
        return;
      }
      const offcanvasEl = document.getElementById('offcanvasCart');
      if (offcanvasEl && window.bootstrap) bootstrap.Offcanvas.getInstance(offcanvasEl)?.hide();

      const resolvedCart = cart.map(resolveCartItem).filter(x => !x.unavailable);
      const { delivery, total } = cartTotals(cart);
      currentTotalText = money(total);
      document.getElementById('checkoutSummary').innerHTML =
        resolvedCart.map(x => `<div class="d-flex justify-content-between"><span>${escapeHtml(x.name)} (${escapeHtml(x.size)} / ${escapeHtml(x.color)}) × ${Number(x.qty)}</span><span>${money(x.price * x.qty)}</span></div>`).join('') +
        `<div class="d-flex justify-content-between text-muted"><span>Delivery</span><span>${delivery ? money(delivery) : 'Free'}</span></div>`;
      document.querySelectorAll('.stripe-pay-amount').forEach(el => el.textContent = currentTotalText);
      selectedMethod = stripeForm.querySelector('input[name="paymentMethod"]:checked')?.value || 'cod';
      codOrderPlaced = false;
      submitBtn.disabled = false;
      syncPaymentMethodUI();
      clearStatusMessages();

      if (stripeModalEl && window.bootstrap) {
        (bootstrap.Modal.getInstance(stripeModalEl) || new bootstrap.Modal(stripeModalEl)).show();
      }
    });
  });

  // Submit: validate delivery details, then either place a COD order or redirect to Stripe.
  stripeForm.addEventListener('submit', async e => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!checkDeliveryDetails(stripeForm)) {
      stripeForm.reportValidity();
      return;
    }

    const f = new FormData(stripeForm);
    const customer = Object.fromEntries(['name', 'email', 'phone', 'address', 'address2', 'city', 'district', 'postalCode'].map(k => [k, String(f.get(k) || '').trim()]));
    // Only ids, sizes, colours and quantities are sent. The server sets every price itself.
    const items = getCart().map(x => ({ id: x.id, size: x.size, color: x.color, qty: x.qty }));
    const method = stripeForm.querySelector('input[name="paymentMethod"]:checked')?.value || selectedMethod;
    selectedMethod = method;

    isSubmitting = true;
    submitBtn.disabled = true;
    methodRadios.forEach(r => { r.disabled = true; });
    clearStatusMessages();

    if (method === 'cod') {
      submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span> Placing order…';
      let redirectTo = '';
      try {
        const data = await submitCodOrder(items, customer);
        const totalLabel = Number.isFinite(Number(data.totalAmount)) ? money(Number(data.totalAmount)) : currentTotalText;
        codOrderPlaced = true;
        saveLastOrder({
          orderRef: data.orderRef,
          totalAmount: data.totalAmount,
          paymentMethod: 'Cash on Delivery',
          placedAt: new Date().toISOString(),
          items: getCart().map(resolveCartItem).map(x => ({
            name: x.name, size: x.size, color: x.color, qty: x.qty, price: x.price
          })),
          customer
        });
        clearCart();
        successBox.textContent = `Order ${data.orderRef} placed (Cash on Delivery). Total: ${totalLabel}.`;
        successBox.classList.remove('d-none');
        redirectTo = `checkout-success.html?order=${encodeURIComponent(data.orderRef)}&method=cod`;
      } catch (err) {
        errorBox.textContent = safeCheckoutError(err.message, 'Could not place your Cash on Delivery order. Please try again.');
        errorBox.classList.remove('d-none');
      } finally {
        isSubmitting = false;
        if (!codOrderPlaced) submitBtn.disabled = false;
        methodRadios.forEach(r => { r.disabled = false; });
        syncPaymentMethodUI();
      }
      if (redirectTo) window.location.assign(redirectTo);
      return;
    }

    submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span> Redirecting to Stripe...';
    let redirecting = false;
    try {
      const res = await fetch(`${PAYMENT_API}/api/checkout/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, customer })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        let msg = safeCheckoutError(data.error, 'Could not start card checkout. Please try again.');
        if (res.status === 503 || /online payments are not available|payment service is unavailable/i.test(msg)) {
          msg = `${msg} Please select Cash on Delivery instead.`;
        }
        throw new Error(msg);
      }
      // Only ever send the customer to Stripe's real checkout domain.
      if (new URL(data.url).origin !== 'https://checkout.stripe.com') throw new Error('Unexpected payment page. Checkout stopped for your safety.');
      redirecting = true;
      window.location.assign(data.url);
    } catch (err) {
      errorBox.textContent = safeCheckoutError(err.message, 'Payment service is unreachable. Please try again shortly.');
      errorBox.classList.remove('d-none');
    } finally {
      isSubmitting = false;
      if (!redirecting) {
        submitBtn.disabled = false;
        methodRadios.forEach(r => { r.disabled = false; });
        syncPaymentMethodUI();
      }
    }
  });
}

/**
 * Renders a Cash on Delivery confirmation. The order details come from
 * sessionStorage because the COD endpoint returns only the reference and total.
 * Every value is escaped: it contains customer-supplied text.
 */
function renderCodConfirmation(box, orderRef, order) {
  const total = order && Number.isFinite(Number(order.totalAmount)) ? money(Number(order.totalAmount)) : '';
  const items = order && Array.isArray(order.items) ? order.items : [];
  const customer = (order && order.customer) || {};

  const itemsHtml = items.length
    ? `<div class="border-top pt-3 mt-3 text-start small">
         <div class="text-uppercase tracking-wider fw-bold mb-2" style="font-size:.7rem">Items</div>
         ${items.map(i => `<div class="d-flex justify-content-between gap-3 mb-1">
           <span>${escapeHtml(i.name)} <span class="text-muted">(${escapeHtml(i.size)} / ${escapeHtml(i.color)}) × ${Number(i.qty) || 1}</span></span>
           <span class="text-nowrap">${money((Number(i.price) || 0) * (Number(i.qty) || 1))}</span>
         </div>`).join('')}
       </div>`
    : '';

  const address = [
    customer.name,
    customer.address,
    customer.address2,
    [customer.city, customer.district].filter(Boolean).join(', '),
    customer.postalCode,
    customer.phone
  ].filter(Boolean).map(escapeHtml);

  const addressHtml = address.length
    ? `<div class="border-top pt-3 mt-3 text-start small">
         <div class="text-uppercase tracking-wider fw-bold mb-2" style="font-size:.7rem">Deliver To</div>
         ${address.map(line => `<div>${line}</div>`).join('')}
       </div>`
    : '';

  box.innerHTML = `
    <div class="d-inline-flex align-items-center justify-content-center bg-cream rounded-circle mb-3" style="width:70px;height:70px;"><i class="bi bi-bag-check text-gold display-5"></i></div>
    <h1 class="serif h3 mt-1">Order placed</h1>
    <p class="text-secondary small mb-4">Pay in cash when your order arrives. We will call you to confirm.</p>
    <div class="bg-paper p-3 border mb-4 text-start small">
      <div class="d-flex justify-content-between mb-2"><span class="text-muted">Order Reference:</span><strong class="font-monospace">${escapeHtml(orderRef)}</strong></div>
      <div class="d-flex justify-content-between mb-2"><span class="text-muted">Payment Method:</span><strong>Cash on Delivery</strong></div>
      ${total ? `<div class="d-flex justify-content-between"><span class="text-muted">Total to Pay:</span><strong class="text-gold">${total}</strong></div>` : ''}
      ${itemsHtml}
      ${addressHtml}
    </div>
    <p class="text-secondary small mb-0">Keep this reference for any questions about your order.</p>`;
}

// checkout-success.html: confirm with the server (which confirms with Stripe) before showing "paid".
async function setupCheckoutSuccess() {
  const box = document.getElementById('checkoutResult');
  if (!box) return;
  const params = new URLSearchParams(location.search);
  const sessionId = params.get('session_id') || '';
  const orderRef = params.get('order') || '';

  // Cash on Delivery: the order already exists, so render it without polling Stripe.
  if (orderRef) {
    const stored = readLastOrder();
    const order = stored && stored.orderRef === orderRef ? stored : null;
    // Only the tab that placed the order clears its cart; opening an old link in a
    // new tab must not wipe the customer's current cart.
    if (order) clearCart();
    renderCodConfirmation(box, orderRef, order);
    return;
  }
  const show = (icon, title, text, extra = '') => {
    box.innerHTML = `<div class="d-inline-flex align-items-center justify-content-center bg-cream rounded-circle mb-3" style="width:70px;height:70px;"><i class="bi ${icon} text-gold display-5"></i></div>
      <h1 class="serif h3 mt-1">${title}</h1><p class="text-secondary small mb-4">${text}</p>${extra}`;
  };
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
    show('bi-question-lg', 'No order found', 'This link is not valid. If you were charged, please contact support.');
    return;
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const res = await fetch(`${PAYMENT_API}/api/checkout/status?session_id=${encodeURIComponent(sessionId)}`);
      const data = await res.json();
      if (res.ok && data.status === 'Paid') {
        saveCart([]);
        show('bi-check-lg', 'Thank you for your order!', 'Your payment was confirmed by Stripe. A receipt has been emailed to you.',
          `<div class="bg-paper p-3 border mb-4 text-start small">
             <div class="d-flex justify-content-between mb-2"><span class="text-muted">Order Reference:</span><strong class="font-monospace">${escapeHtml(data.orderRef)}</strong></div>
             <div class="d-flex justify-content-between"><span class="text-muted">Total Paid:</span><strong class="text-gold">${money(data.totalAmount)}</strong></div>
           </div>`);
        return;
      }
      if (res.ok && data.status === 'Cancelled') {
        show('bi-x-lg', 'Payment not completed', 'This checkout expired or the payment failed. You have not been charged.');
        return;
      }
    } catch (e) { /* network blip: retry */ }
    await new Promise(r => setTimeout(r, 1500));
  }
  show('bi-hourglass-split', 'Confirming your payment…', 'Stripe is still confirming your payment. Please refresh this page in a minute. Do not pay again.');
}

// Restock Alerts Logic & Modal Management
function openRestockModal(product, size, color, showModal = true) {
  if (!product) return;

  // Ensure Restock Modal exists in DOM
  ensureRestockModalHTML();

  const modalEl = document.getElementById('restockModal');
  if (!modalEl) return;

  const colorName = color || (product.colors?.[0]?.name || 'Standard');
  const imgSrc = resolveColorImage(product, colorName);

  // Fill modal values
  const pIdEl = document.getElementById('restockProductId');
  const sizeValEl = document.getElementById('restockSizeValue');
  const colorValEl = document.getElementById('restockColorValue');
  const nameEl = document.getElementById('restockProductName');
  const colorEl = document.getElementById('restockProductColor');
  const sizeBadgeEl = document.getElementById('restockProductSize');
  const sizeNoticeEl = document.getElementById('restockProductSizeNotice');
  const imgEl = document.getElementById('restockProductImg');

  if (pIdEl) pIdEl.value = product.id;
  if (sizeValEl) sizeValEl.value = size;
  if (colorValEl) colorValEl.value = colorName;
  if (nameEl) nameEl.textContent = product.name;
  if (colorEl) colorEl.textContent = colorName;
  if (sizeBadgeEl) sizeBadgeEl.textContent = size;
  if (sizeNoticeEl) sizeNoticeEl.textContent = `Size ${size}`;
  if (imgEl) {
    imgEl.src = imgSrc;
    setImageDimensions(imgEl, imgSrc);
  }
  const errEl = document.getElementById('restockFormError');
  if (errEl) errEl.textContent = '';

  // Setup channel toggles & form submission listeners
  setupRestockModalEvents();

  // Show Bootstrap Modal programmatically if requested
  if (showModal) {
    try {
      if (window.bootstrap && window.bootstrap.Modal) {
        let bsModal = bootstrap.Modal.getInstance(modalEl);
        if (!bsModal) {
          bsModal = new bootstrap.Modal(modalEl);
        }
        bsModal.show();
      }
    } catch (e) {
      console.error('Modal toggle error:', e);
    }
  }
}

function ensureRestockModalHTML() {
  let existingModal = document.getElementById('restockModal');
  if (existingModal) {
    if (existingModal.parentElement !== document.body) {
      document.body.appendChild(existingModal);
    }
    return;
  }

  const modalDiv = document.createElement('div');
  modalDiv.innerHTML = `
  <div class="modal fade" id="restockModal" tabindex="-1" aria-labelledby="restockModalTitle" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content restock-modal-content border-0 shadow-lg">
        <div class="modal-header restock-modal-header d-flex justify-content-between align-items-center">
          <div>
            <span class="restock-badge-pill d-inline-block mb-1"><i class="bi bi-bell-fill me-1"></i> RESTOCK NOTIFICATION</span>
            <h5 class="modal-title serif mb-0 text-white" id="restockModalTitle">Get Restock Alert</h5>
          </div>
          <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
        </div>
        <div class="modal-body p-4 p-md-4">
          <div class="d-flex align-items-center gap-3 p-3 bg-paper border mb-4">
            <img id="restockProductImg" src="assets/products/cutout/user-images/oxford-white.webp" alt="Product thumbnail" class="restock-modal-thumb" width="386" height="438" loading="lazy" decoding="async">
            <div>
              <span class="out-of-stock-pill mb-1 d-inline-block">OUT OF STOCK</span>
              <div id="restockProductName" class="fw-bold text-dark fs-6">Product Name</div>
              <div class="small text-secondary d-flex align-items-center gap-2 mt-1">
                <span>Colour: <strong id="restockProductColor">White</strong></span>
                <span>•</span>
                <span>Size: <span id="restockProductSize" class="badge bg-dark text-white rounded-0 px-2 py-1">S</span></span>
              </div>
            </div>
          </div>

          <p class="small text-secondary mb-4">
            Leave your email address below and we will automatically send you a notification as soon as <strong id="restockProductSizeNotice">Size S</strong> becomes available again.
          </p>

          <form id="restockAlertForm" novalidate>
            <input type="hidden" id="restockProductId">
            <input type="hidden" id="restockSizeValue">
            <input type="hidden" id="restockColorValue">

            <div id="restockEmailGroup" class="mb-3">
              <label class="form-label small text-uppercase fw-bold" for="restockEmailInput">Email Address <span class="text-danger">*</span></label>
              <div class="input-group">
                <span class="input-group-text bg-light rounded-0 border-end-0"><i class="bi bi-envelope text-muted"></i></span>
                <input id="restockEmailInput" type="email" class="form-control rounded-0 border-start-0" placeholder="yourname@example.com" aria-describedby="restockFormError" required>
              </div>
            </div>

            <div class="form-check mb-4">
              <input class="form-check-input rounded-0" type="checkbox" id="restockConsent" checked required>
              <label class="form-check-label small text-secondary" for="restockConsent">
                Notify me immediately as soon as this item is restocked.
              </label>
            </div>

            <button id="restockSubmitBtn" type="submit" class="btn btn-gold w-100 py-3 d-flex align-items-center justify-content-center gap-2">
              <i class="bi bi-bell-fill"></i> SUBSCRIBE FOR RESTOCK ALERT
            </button>
            <div id="restockFormError" class="text-danger small mt-2" role="alert"></div>
          </form>
        </div>
        <div class="modal-footer bg-light py-2 px-4 border-top">
          <div class="small text-muted w-100 d-flex justify-content-between align-items-center" style="font-size:0.75rem;">
            <span><i class="bi bi-shield-check text-gold me-1"></i> Privacy guaranteed</span>
            <span>Automated Notification System</span>
          </div>
        </div>
      </div>
    </div>
  </div>`;
  document.body.appendChild(modalDiv.firstElementChild);
}

function safeRestockError(err, fallback) {
  if (err && err.name === 'AbortError') {
    return 'The restock service is unreachable. Please try again shortly.';
  }
  const raw = typeof err === 'string' ? err : (err && err.message ? err.message : '');
  const text = String(raw || '').trim();
  if (!text) return fallback || 'Could not register restock alert. Please try again.';
  if (text === 'Failed to fetch' || /^networkerror/i.test(text)) {
    return 'The restock service is unreachable. Please try again shortly.';
  }
  return safeCheckoutError(text, fallback || 'The restock service is having trouble right now. Please try again in a moment.');
}

const RESTOCK_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let __restockEventsBound = false;
function setupRestockModalEvents() {
  const form = document.getElementById('restockAlertForm');

  if (form && !__restockEventsBound) {
    __restockEventsBound = true;
    let isSubmitting = false;

    const setRestockError = (msg) => {
      const errEl = document.getElementById('restockFormError');
      if (errEl) errEl.textContent = msg || '';
    };

    form.onsubmit = async (e) => {
      e.preventDefault();
      if (isSubmitting) return;

      const productId = Number(document.getElementById('restockProductId')?.value);
      const size = (document.getElementById('restockSizeValue')?.value || '').trim();
      const color = (document.getElementById('restockColorValue')?.value || 'Standard').trim() || 'Standard';
      const productName = (document.getElementById('restockProductName')?.textContent || 'Product').trim();
      const emailEl = document.getElementById('restockEmailInput');
      const consentEl = document.getElementById('restockConsent');
      const submitBtn = document.getElementById('restockSubmitBtn') || form.querySelector('button[type="submit"]');
      const contact = (emailEl?.value || '').trim();

      setRestockError('');
      if (emailEl) emailEl.setAttribute('aria-invalid', 'false');

      if (!Number.isInteger(productId) || productId <= 0 || !size) {
        setRestockError('Please select a valid product and size before subscribing.');
        return;
      }

      if (!RESTOCK_EMAIL_PATTERN.test(contact)) {
        setRestockError('Please enter a valid email address.');
        if (emailEl) emailEl.setAttribute('aria-invalid', 'true');
        emailEl?.focus();
        return;
      }

      if (consentEl && !consentEl.checked) {
        setRestockError('Please confirm that you would like to be notified when this item is restocked.');
        consentEl.focus();
        return;
      }

      isSubmitting = true;
      form.setAttribute('aria-busy', 'true');
      const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span> Subscribing...';
      }

      try {
        const res = await fetchWithTimeout(`${PAYMENT_API}/api/restocks/subscribe`, 8000, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productId,
            size,
            color,
            contact,
            channel: 'Email',
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(safeRestockError(data.error, 'Could not register restock alert. Please try again.'));
        }

        // Close modal only on 2xx
        const modalEl = document.getElementById('restockModal');
        if (modalEl && window.bootstrap) {
          bootstrap.Modal.getInstance(modalEl)?.hide();
        }

        const safeEmail = escapeHtml(contact);
        const safeName = escapeHtml(productName);
        const safeSize = escapeHtml(size);
        if (res.status === 200 && data.duplicate === true) {
          showToast(`✓ You're already on the list for <strong>${safeName} (${safeSize})</strong> on <strong>${safeEmail}</strong>.`);
        } else {
          showToast(`✓ Restock alert registered! We'll notify you on <strong>${safeEmail}</strong> when <strong>${safeName} (${safeSize})</strong> is restocked.`);
        }

        // Reset inputs
        if (emailEl) emailEl.value = '';
        if (consentEl) consentEl.checked = consentEl.defaultChecked;
      } catch (err) {
        setRestockError(safeRestockError(err));
      } finally {
        isSubmitting = false;
        form.removeAttribute('aria-busy');
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalBtnHtml;
        }
      }
    };
  }
}



// Support UI shared across storefront pages.
function setupSupiriSupportUI() {
  document.querySelectorAll('[data-open-contact]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const modalEl = document.getElementById('contactModal');
      if (modalEl && window.bootstrap) {
        (bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl)).show();
      }
    });
  });
  const contactForm = document.getElementById('contactForm');
  if (contactForm && !contactForm.dataset.bound) {
    contactForm.dataset.bound = '1';
    contactForm.addEventListener('submit', (e) => {
      e.preventDefault();
      contactForm.reset();
      const modalEl = document.getElementById('contactModal');
      if (modalEl && window.bootstrap) bootstrap.Modal.getInstance(modalEl)?.hide();
      showToast('Thanks — your message has been sent to Supiri.LK support.');
    });
  }
}

// Global DOM Content Loaded Listener
document.addEventListener('DOMContentLoaded', async () => {
  await Catalog.load();
  updateCartBadge();
  renderCart();
  updateWishlistBadge();
  setupWishlistUI();
  renderWishlist();

  // The API is optional: on a static preview this fails fast and the built-in fee is used.
  await loadPublicSettings();

  renderCart();
  renderWishlist();
  setupShop();
  loadProductDetail();
  setupSmartSizeFinder();
  setupStripeCheckout();
  setupCheckoutSuccess();
  setupRestockModalEvents();
  setupSupiriSupportUI();
});
