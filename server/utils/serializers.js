const { normalizeProduct } = require('../../shared/product-schema');
const { webpIfAvailable } = require('./images');

const colomboDateTimeFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Colombo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function formatDate(value) {
  if (!value) return '';
  return new Date(value).toISOString().slice(0, 10);
}

function formatDateTime(value) {
  if (!value) return '';
  const parts = colomboDateTimeFormatter.formatToParts(new Date(value));
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}

function toProductDTO(p) {
  const dto = normalizeProduct(p);
  dto.image = webpIfAvailable(dto.image);
  if (Array.isArray(dto.colors)) {
    dto.colors = dto.colors.map((c) => ({ ...c, image: webpIfAvailable(c.image) }));
  }
  return dto;
}

function toLegacyCustomer(c) {
  return {
    id: c.legacyId,
    name: c.name,
    email: c.email,
    phone: c.phone || '',
    orders: c.orderCount,
    totalSpent: c.totalSpent,
  };
}

// Plain copy of the promo bar settings. Slides with no text are left out, so an empty slide never shows.
function toLegacyPromoBar(p = {}) {
  const slides = Array.from(p.slides || [])
    .map((x) => ({ text: x.text || '', linkText: x.linkText || '', linkUrl: x.linkUrl || '' }))
    .filter((x) => x.text);
  return {
    enabled: Boolean(p.enabled),
    backgroundColor: p.backgroundColor || '#000000',
    textColor: p.textColor || '#ffffff',
    rotateSeconds: p.rotateSeconds || 5,
    slides,
  };
}

function toLegacySettings(s) {
  return {
    storeName: s.storeName,
    adminEmail: s.adminEmail,
    deliveryFee: s.deliveryFee,
    threshold: s.threshold,
    emailAlerts: Boolean(s.emailAlerts),
    maintenance: Boolean(s.maintenance),
    guestCheckout: Boolean(s.guestCheckout),
    promoBar: toLegacyPromoBar(s.promoBar),
  };
}

function toLegacyRestock(a) {
  return {
    id: String(a._id),
    productId: a.productId,
    productName: a.productName,
    size: a.size,
    color: a.color,
    channel: a.channel,
    contact: a.contact,
    date: formatDateTime(a.requestedAt),
    status: a.status,
    notifiedAt: toIsoString(a.notifiedAt),
    cancelledAt: toIsoString(a.cancelledAt),
  };
}

// Order lines in the shape shared by the customer detail and the admin/customer order lists.
function toOrderItems(o) {
  const rawItems = Array.isArray(o.items) ? o.items : [];
  return rawItems.map((item) => {
    const qty = Number(item.qty) || 0;
    const price = Number(item.price) || 0;
    return {
      productId: Number(item.productId) || 0,
      name: item.name || '',
      size: item.size || '',
      color: item.color || 'Standard',
      qty,
      price,
      lineTotal: qty * price,
    };
  });
}

function toLegacyOrder(o) {
  return {
    id: String(o._id),
    orderRef: o.orderRef,
    customer: o.customerName,
    date: formatDate(o.createdAt),
    amount: o.totalAmount,
    status: o.status,
    paymentMethod: o.paymentMethod || 'Cash on Delivery',
    items: toOrderItems(o),
  };
}

function toIsoString(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

function toCustomerOrderDetail(o) {
  const createdIso = toIsoString(o.createdAt);
  const items = toOrderItems(o);

  const addr = o.shippingAddress || {};
  const shippingAddress = {
    line1: addr.line1 || '',
    line2: addr.line2 || '',
    city: addr.city || '',
    district: addr.district || '',
    postalCode: addr.postalCode || '',
  };

  const status = o.status || 'Pending';
  const rawHistory = Array.isArray(o.statusHistory) ? o.statusHistory : [];
  const statusHistory = rawHistory.length > 0
    ? rawHistory.map((h) => ({
        status: h.status || status,
        changedAt: toIsoString(h.changedAt) || createdIso,
      }))
    : [{ status, changedAt: createdIso }];

  return {
    orderRef: o.orderRef || '',
    date: formatDate(o.createdAt),
    placedAt: createdIso,
    status,
    paymentMethod: o.paymentMethod || 'Cash on Delivery',
    items,
    subtotal: Number(o.subtotal) || 0,
    deliveryFee: Number(o.deliveryFee) || 0,
    totalAmount: Number(o.totalAmount) || 0,
    shippingAddress,
    customerName: o.customerName || '',
    customerPhone: o.customerPhone || '',
    statusHistory,
  };
}

function toAddressDTO(a) {
  return {
    id: String(a._id),
    label: a.label || '',
    line1: a.line1 || '',
    line2: a.line2 || '',
    city: a.city || '',
    district: a.district || '',
    postalCode: a.postalCode || '',
    phone: a.phone || '',
    isDefault: Boolean(a.isDefault),
  };
}

function toCustomerProfileDTO(c, reqUser) {
  return {
    name: (c && c.name) || '',
    email: (c && c.email) || '',
    phone: (c && c.phone) || '',
    emailVerified: Boolean(reqUser && reqUser.emailVerified),
    memberSince: c && c.createdAt ? formatDate(c.createdAt) : '',
    addresses: c && Array.isArray(c.addresses) ? c.addresses.map(toAddressDTO) : [],
  };
}

module.exports = {
  formatDate,
  formatDateTime,
  toProductDTO,
  toLegacyCustomer,
  toAddressDTO,
  toCustomerProfileDTO,
  toLegacySettings,
  toLegacyPromoBar,
  toLegacyRestock,
  toLegacyOrder,
  toCustomerOrderDetail,
};

