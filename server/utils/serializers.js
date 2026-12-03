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

function toLegacyProduct(p) {
  const colors = Array.isArray(p.colors)
    ? p.colors.map((c) => {
        const entry = { name: c.name, hex: c.hex };
        if (c.image !== undefined) {
          entry.image = c.image;
        }
        return entry;
      })
    : [];

  return {
    id: p.legacyId,
    name: p.name,
    sku: p.sku,
    category: p.category,
    price: p.price,
    stock: p.stock,
    sizes: Array.isArray(p.sizes) ? p.sizes : [],
    colors,
  };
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
  toLegacyProduct,
  toLegacyCustomer,
  toAddressDTO,
  toCustomerProfileDTO,
  toLegacySettings,
  toLegacyRestock,
  toLegacyOrder,
};

