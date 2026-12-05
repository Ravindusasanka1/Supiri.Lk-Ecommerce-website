// Branded HTML and plain-text emails for the Nodemailer service (EER-115).
// Templates are pure functions: they never touch the database or the transport,
// which keeps them easy to unit-test and safe to reuse from scripts.
const STORE_NAME = 'Supiri.Lk';

const BRAND = {
  ink: '#11110f',
  gold: '#b9975b',
  cream: '#f7f4ee',
  muted: '#6b6b66',
  line: '#e6e0d4',
};

const ORDER_STATUS_EMAILS = {
  Pending: {
    title: 'We have received your order',
    message: 'Thank you for shopping with Supiri.Lk. We are getting your order ready and will email you again once it is on the move.',
  },
  Paid: {
    title: 'Payment received',
    message: 'We have confirmed your payment and started preparing your order. You will hear from us again when it ships.',
  },
  Shipped: {
    title: 'Your order is on the way',
    message: 'Good news - your order has left our warehouse and is on its way to you. Please keep your phone nearby for the courier.',
  },
  Delivered: {
    title: 'Your order was delivered',
    message: 'Your order has been delivered. We hope you love it - thank you for shopping with Supiri.Lk.',
  },
  Cancelled: {
    title: 'Your order was cancelled',
    message: 'Your order has been cancelled. If this was not expected, please reply to this email and our team will help you right away.',
  },
};

function storeUrl() {
  return (process.env.STORE_URL || 'http://localhost:5500').replace(/\/+$/, '');
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(value) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount)) return 'Rs. 0.00';
  const [whole, cents] = amount.toFixed(2).split('.');
  return 'Rs. ' + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + cents;
}

function absoluteImage(image) {
  if (!image) return '';
  if (/^https?:\/\//i.test(image)) return image;
  return storeUrl() + '/' + String(image).replace(/^\/+/, '');
}

function addressLines(address) {
  if (!address) return [];
  return [
    address.line1,
    address.line2,
    [address.city, address.district].filter(Boolean).join(', '),
    address.postalCode,
  ]
    .map((line) => String(line || '').trim())
    .filter(Boolean);
}

function layout({ heading, intro, body = '', ctaLabel, ctaUrl, footnote }) {
  const cta =
    ctaLabel && ctaUrl
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 8px;">
           <tr>
             <td style="border-radius:2px;background:${BRAND.ink};">
               <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:13px 26px;font-family:Helvetica,Arial,sans-serif;font-size:13px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#ffffff;text-decoration:none;">${escapeHtml(ctaLabel)}</a>
             </td>
           </tr>
         </table>`
      : '';

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:${BRAND.cream};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.cream};padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${BRAND.line};">
            <tr>
              <td style="padding:26px 32px;border-bottom:3px solid ${BRAND.gold};">
                <div style="font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:3px;color:${BRAND.ink};">${STORE_NAME}</div>
                <div style="font-family:Helvetica,Arial,sans-serif;font-size:10px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.muted};margin-top:4px;">Timeless style, delivered</div>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.3;color:${BRAND.ink};">${escapeHtml(heading)}</h1>
                <p style="margin:0 0 18px;font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.7;color:#3d3d39;">${escapeHtml(intro)}</p>
                ${body}
                ${cta}
                <p style="margin:22px 0 0;font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:1.7;color:${BRAND.muted};">${escapeHtml(footnote || 'Questions? Just reply to this email and our team will help.')}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px;background:${BRAND.cream};border-top:1px solid ${BRAND.line};">
                <p style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:11px;line-height:1.6;color:${BRAND.muted};">
                  ${STORE_NAME} · Sri Lanka<br>
                  This message was sent because you placed an order or asked us to notify you about a product.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function orderItemsTable(items) {
  const rows = (Array.isArray(items) ? items : [])
    .map((item) => {
      const detail = [item.size, item.color].filter(Boolean).join(' · ');
      return `<tr>
        <td style="padding:10px 0;border-bottom:1px solid ${BRAND.line};font-family:Helvetica,Arial,sans-serif;font-size:13px;color:${BRAND.ink};">
          ${escapeHtml(item.name || 'Item')}
          ${detail ? `<div style="font-size:11px;color:${BRAND.muted};margin-top:3px;">${escapeHtml(detail)}</div>` : ''}
        </td>
        <td align="center" style="padding:10px 8px;border-bottom:1px solid ${BRAND.line};font-family:Helvetica,Arial,sans-serif;font-size:13px;color:${BRAND.ink};">${escapeHtml(item.qty || 1)}</td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid ${BRAND.line};font-family:Helvetica,Arial,sans-serif;font-size:13px;color:${BRAND.ink};">${formatMoney((Number(item.price) || 0) * (Number(item.qty) || 1))}</td>
      </tr>`;
    })
    .join('');

  if (!rows) {
    return `<p style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:13px;color:${BRAND.muted};">No item details were attached to this order.</p>`;
  }

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 4px;">
    <tr>
      <th align="left" style="padding:0 0 8px;font-family:Helvetica,Arial,sans-serif;font-size:10px;letter-spacing:1px;text-transform:uppercase;color:${BRAND.muted};font-weight:normal;">Item</th>
      <th align="center" style="padding:0 8px 8px;font-family:Helvetica,Arial,sans-serif;font-size:10px;letter-spacing:1px;text-transform:uppercase;color:${BRAND.muted};font-weight:normal;">Qty</th>
      <th align="right" style="padding:0 0 8px;font-family:Helvetica,Arial,sans-serif;font-size:10px;letter-spacing:1px;text-transform:uppercase;color:${BRAND.muted};font-weight:normal;">Price</th>
    </tr>
    ${rows}
  </table>`;
}

function orderTotals(order) {
  const deliveryFee = Number(order.deliveryFee) || 0;
  const total = Number(order.totalAmount) || 0;
  const subtotal = order.subtotal == null ? total - deliveryFee : Number(order.subtotal) || 0;

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0 0;">
    <tr>
      <td style="font-family:Helvetica,Arial,sans-serif;font-size:12px;color:${BRAND.muted};">Subtotal</td>
      <td align="right" style="font-family:Helvetica,Arial,sans-serif;font-size:12px;color:${BRAND.ink};">${formatMoney(subtotal)}</td>
    </tr>
    <tr>
      <td style="padding-top:4px;font-family:Helvetica,Arial,sans-serif;font-size:12px;color:${BRAND.muted};">Delivery</td>
      <td align="right" style="padding-top:4px;font-family:Helvetica,Arial,sans-serif;font-size:12px;color:${BRAND.ink};">${formatMoney(deliveryFee)}</td>
    </tr>
    <tr>
      <td style="padding-top:8px;font-family:Helvetica,Arial,sans-serif;font-size:14px;font-weight:bold;color:${BRAND.ink};">Total</td>
      <td align="right" style="padding-top:8px;font-family:Helvetica,Arial,sans-serif;font-size:14px;font-weight:bold;color:${BRAND.ink};">${formatMoney(total)}</td>
    </tr>
  </table>`;
}

function orderStatusEmail(order, status) {
  const resolvedStatus = ORDER_STATUS_EMAILS[status] ? status : order.status;
  const copy = ORDER_STATUS_EMAILS[resolvedStatus] || ORDER_STATUS_EMAILS.Pending;
  const lines = addressLines(order.shippingAddress);
  const addressBlock = lines.length
    ? `<p style="margin:18px 0 0;font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:1.7;color:${BRAND.muted};">
         <strong style="color:${BRAND.ink};">Delivering to</strong><br>${lines.map(escapeHtml).join('<br>')}
       </p>`
    : '';

  const body = `
    <div style="padding:14px 16px;background:${BRAND.cream};border-left:3px solid ${BRAND.gold};margin:0 0 20px;">
      <div style="font-family:Helvetica,Arial,sans-serif;font-size:10px;letter-spacing:1px;text-transform:uppercase;color:${BRAND.muted};">Order ${escapeHtml(order.orderRef || '')}</div>
      <div style="font-family:Helvetica,Arial,sans-serif;font-size:16px;font-weight:bold;color:${BRAND.ink};margin-top:4px;">${escapeHtml(resolvedStatus)}</div>
    </div>
    ${orderItemsTable(order.items)}
    ${orderTotals(order)}
    ${addressBlock}`;

  const subject = `${copy.title} - ${order.orderRef || 'your order'}`;
  const html = layout({
    heading: copy.title,
    intro: `Hi ${order.customerName || 'there'}, ${copy.message.charAt(0).toLowerCase()}${copy.message.slice(1)}`,
    body,
    ctaLabel: 'Visit the store',
    ctaUrl: storeUrl() + '/shop.html',
  });

  const textItems = (Array.isArray(order.items) ? order.items : [])
    .map((item) => `- ${item.name || 'Item'}${[item.size, item.color].filter(Boolean).length ? ` (${[item.size, item.color].filter(Boolean).join(', ')})` : ''} x${item.qty || 1} - ${formatMoney((Number(item.price) || 0) * (Number(item.qty) || 1))}`)
    .join('\n');

  const text = [
    `Hi ${order.customerName || 'there'},`,
    '',
    copy.message,
    '',
    `Order: ${order.orderRef || ''}`,
    `Status: ${resolvedStatus}`,
    '',
    textItems || 'No item details were attached to this order.',
    '',
    `Total: ${formatMoney(order.totalAmount)}`,
    lines.length ? `Delivering to: ${lines.join(', ')}` : '',
    '',
    `Visit the store: ${storeUrl()}/shop.html`,
    '',
    `${STORE_NAME} - questions? Just reply to this email.`,
  ]
    .filter((line) => line !== '')
    .join('\n');

  return { subject, html, text };
}

function restockEmail(alert, product) {
  const productName = alert.productName || (product && product.name) || 'Your saved product';
  const size = alert.size || '';
  const color = alert.color || '';
  const price = product && product.price != null ? formatMoney(product.price) : '';
  const image = product ? absoluteImage(product.image) : '';
  const link = storeUrl() + '/product.html?id=' + encodeURIComponent(alert.productId || (product && product.legacyId) || '');

  const body = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border:1px solid ${BRAND.line};">
      <tr>
        ${image ? `<td width="120" style="padding:12px;"><img src="${escapeHtml(image)}" width="96" alt="${escapeHtml(productName)}" style="display:block;width:96px;height:auto;border:0;"></td>` : ''}
        <td style="padding:12px 16px;">
          <div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;font-weight:bold;color:${BRAND.ink};">${escapeHtml(productName)}</div>
          <div style="font-family:Helvetica,Arial,sans-serif;font-size:12px;color:${BRAND.muted};margin-top:5px;">
            ${[size ? 'Size ' + escapeHtml(size) : '', color ? escapeHtml(color) : ''].filter(Boolean).join(' · ')}
          </div>
          ${price ? `<div style="font-family:Helvetica,Arial,sans-serif;font-size:13px;color:${BRAND.ink};margin-top:7px;">${price}</div>` : ''}
        </td>
      </tr>
    </table>
    <p style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.7;color:#3d3d39;">
      The size you asked about is back in stock. Stock moves quickly, so complete your order while it is available.
    </p>`;

  return {
    subject: `Back in stock: ${productName}${size ? ` (${size})` : ''}`,
    html: layout({
      heading: 'It is back in stock',
      intro: 'Good news - the piece you were waiting for has just been restocked.',
      body,
      ctaLabel: 'Shop this item',
      ctaUrl: link,
    }),
    text: [
      'Good news - the piece you were waiting for has just been restocked.',
      '',
      `${productName}${size ? ` (Size ${size})` : ''}${color ? ` - ${color}` : ''}`,
      price ? `Price: ${price}` : '',
      '',
      `Shop this item: ${link}`,
      '',
      `${STORE_NAME} - you asked us to notify you when this item returned.`,
    ]
      .filter((line) => line !== '')
      .join('\n'),
  };
}

function adminNewOrderEmail(order) {
  const ref = order.orderRef || 'New order';
  const customer = order.customerName || 'A customer';
  const email = order.customerEmail || 'not provided';
  const phone = order.customerPhone || 'not provided';
  const address = addressLines(order.shippingAddress).join(', ') || 'not provided';
  const placed = new Date(order.createdAt || Date.now()).toUTCString();
  const link = storeUrl() + '/orders.html';

  const row = (label, value) => `<tr>
      <td style="padding:4px 12px 4px 0;font-family:Helvetica,Arial,sans-serif;font-size:12px;color:${BRAND.muted};">${escapeHtml(label)}</td>
      <td style="padding:4px 0;font-family:Helvetica,Arial,sans-serif;font-size:13px;color:${BRAND.ink};">${escapeHtml(value)}</td>
    </tr>`;

  const body = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border:1px solid ${BRAND.line};">
      <tr><td style="padding:14px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${row('Order', ref)}
          ${row('Placed', placed)}
          ${row('Status', order.status || 'Pending')}
          ${row('Payment', order.paymentMethod || 'not provided')}
        </table>
      </td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border:1px solid ${BRAND.line};">
      <tr><td style="padding:14px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${row('Customer', customer)}
          ${row('Email', email)}
          ${row('Phone', phone)}
          ${row('Ship to', address)}
        </table>
      </td></tr>
    </table>
    ${orderItemsTable(order.items)}
    ${orderTotals(order)}`;

  return {
    subject: `New order ${ref} - ${formatMoney(order.totalAmount)}`,
    html: layout({
      heading: 'New order received',
      intro: `${customer} just placed order ${ref}.`,
      body,
      ctaLabel: 'Open admin orders',
      ctaUrl: link,
      footnote: 'You are receiving this because admin order alerts are enabled in Settings.',
    }),
    text: [
      'New order received',
      '',
      `Order: ${ref}`,
      `Placed: ${placed}`,
      `Status: ${order.status || 'Pending'}`,
      `Total: ${formatMoney(order.totalAmount)}`,
      '',
      `Customer: ${customer}`,
      `Email: ${email}`,
      `Phone: ${phone}`,
      `Ship to: ${address}`,
      '',
      `Open admin orders: ${link}`,
    ].join('\n'),
  };
}

// Sent to the customer right after a Cash on Delivery order is placed.
function codOrderConfirmationEmail(order) {
  const mail = orderStatusEmail(order, 'Pending');
  const subject = `Order confirmed - ${order.orderRef || 'your order'}`;
  const text = mail.text.replace(
    `Order: ${order.orderRef || ''}`,
    `Order: ${order.orderRef || ''}\nPayment: Cash on Delivery - pay in cash when your order is delivered`
  );
  return { subject, html: mail.html, text };
}

module.exports = {
  STORE_NAME,
  ORDER_STATUS_EMAILS,
  escapeHtml,
  formatMoney,
  orderStatusEmail,
  codOrderConfirmationEmail,
  restockEmail,
  adminNewOrderEmail,
};
