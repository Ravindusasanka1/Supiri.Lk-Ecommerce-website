const { normalizeProduct } = require('../../shared/product-schema');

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
  return normalizeProduct(p);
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

function toLegacySettings(s) {
  return {
    storeName: s.storeName,
    adminEmail: s.adminEmail,
    deliveryFee: s.deliveryFee,
    threshold: s.threshold,
    emailAlerts: Boolean(s.emailAlerts),
    maintenance: Boolean(s.maintenance),
    guestCheckout: Boolean(s.guestCheckout),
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
  };
}

function toLegacyOrder(o) {
  return {
    id: String(o._id),
    orderRef: o.orderRef,
    customer: o.customerName,
    date: formatDate(o.createdAt),
    amount: o.totalAmount,
    status: o.status,
  };
}

module.exports = {
  formatDate,
  formatDateTime,
  toProductDTO,
  toLegacyCustomer,
  toLegacySettings,
  toLegacyRestock,
  toLegacyOrder,
};

