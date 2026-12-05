const express = require('express');
const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Order = require('../models/Order');
const validate = require('../middleware/validate');
const schemas = require('../validation/schemas');
const { toLegacyOrder, toCustomerOrderDetail, toAddressDTO, toCustomerProfileDTO } = require('../utils/serializers');
const { toPublicError, logServerError } = require('../utils/errors');

const router = express.Router();
const addressIdOptions = { params: { status: 404, message: 'Address not found' } };

function buildCustomerLookups(reqUser) {
  const lookups = [{ firebaseUid: reqUser.uid }];
  if (reqUser.email && reqUser.emailVerified) {
    lookups.push({ email: String(reqUser.email).trim().toLowerCase() });
  }
  return lookups;
}

function tokenFallbackName(reqUser) {
  if (reqUser && reqUser.name && String(reqUser.name).trim()) {
    return String(reqUser.name).trim().slice(0, 120);
  }
  if (reqUser && reqUser.email) {
    return String(reqUser.email).split('@')[0].slice(0, 120) || 'Customer';
  }
  return 'Customer';
}

async function findCustomerForUser(reqUser) {
  return Customer.findOne({ $or: buildCustomerLookups(reqUser) });
}

/**
 * Resolves the signed-in customer, auto-provisioning a Customer document on first access
 * when Firebase has verified their email. Unverified users never get a record created.
 */
async function ensureVerifiedCustomer(reqUser) {
  let customer = await findCustomerForUser(reqUser);
  if (customer) {
    if (!customer.firebaseUid && reqUser.uid) {
      customer.firebaseUid = reqUser.uid;
      try {
        await customer.save();
      } catch (err) {
        // Another record already owns this uid; keep serving the account found by email.
        if (err.code !== 11000) throw err;
      }
    }
    return customer;
  }

  if (!reqUser.emailVerified || !reqUser.email) {
    return null;
  }

  customer = await Customer.create({
    name: tokenFallbackName(reqUser),
    email: String(reqUser.email).trim().toLowerCase(),
    firebaseUid: reqUser.uid,
    addresses: [],
  });
  return customer;
}

// GET /api/customers/me - profile and saved addresses for the signed-in customer (EER-104).
router.get('/', async (req, res) => {
  try {
    const customer = await ensureVerifiedCustomer(req.user);
    if (!customer) {
      return res.status(200).json({
        name: tokenFallbackName(req.user),
        email: req.user.email ? String(req.user.email).trim().toLowerCase() : '',
        phone: '',
        emailVerified: Boolean(req.user.emailVerified),
        memberSince: '',
        addresses: [],
      });
    }
    return res.status(200).json(toCustomerProfileDTO(customer, req.user));
  } catch (err) {
    logServerError('GET /api/customers/me', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

// PATCH /api/customers/me - update name and/or phone for verified customer (EER-104).
router.patch('/', validate({ body: schemas.updateMe }), async (req, res) => {
  try {
    const customer = await ensureVerifiedCustomer(req.user);
    if (!customer) {
      return res.status(403).json({ error: 'Please verify your email address before updating your profile.' });
    }

    if (Object.prototype.hasOwnProperty.call(req.body, 'name')) {
      if (!req.body.name) {
        return res.status(400).json({ error: 'Name must not be empty' });
      }
      customer.name = req.body.name;
    }
    if (Object.prototype.hasOwnProperty.call(req.body, 'phone')) {
      customer.phone = req.body.phone;
    }

    await customer.save();
    return res.status(200).json(toCustomerProfileDTO(customer, req.user));
  } catch (err) {
    logServerError('PATCH /api/customers/me', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

// POST /api/customers/me/addresses - create a saved address (EER-106).
router.post('/addresses', validate({ body: schemas.createAddress }), async (req, res) => {
  try {
    const customer = await ensureVerifiedCustomer(req.user);
    if (!customer) {
      return res.status(403).json({ error: 'Please verify your email address before saving addresses.' });
    }

    if (!Array.isArray(customer.addresses)) customer.addresses = [];
    if (customer.addresses.length >= 20) {
      return res.status(400).json({ error: 'You can save up to 20 addresses.' });
    }

    const isFirst = customer.addresses.length === 0;
    const makeDefault = isFirst || req.body.isDefault === true;
    if (makeDefault) {
      customer.addresses.forEach((a) => {
        a.isDefault = false;
      });
    }

    const entry = {
      _id: new mongoose.Types.ObjectId(),
      label: req.body.label,
      line1: req.body.line1,
      line2: req.body.line2,
      city: req.body.city,
      district: req.body.district,
      postalCode: req.body.postalCode,
      phone: req.body.phone,
      isDefault: makeDefault,
    };

    customer.addresses.push(entry);
    await customer.save();

    const saved = customer.addresses[customer.addresses.length - 1];
    return res.status(201).json(toAddressDTO(saved));
  } catch (err) {
    logServerError('POST /api/customers/me/addresses', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

// PUT /api/customers/me/addresses/:addressId - update a saved address owned by the user (EER-106).
router.put(
  '/addresses/:addressId',
  validate({ params: schemas.addressIdParam, body: schemas.updateAddress }, addressIdOptions),
  async (req, res) => {
    try {
      const customer = await findCustomerForUser(req.user);
      if (!customer || !Array.isArray(customer.addresses)) {
        return res.status(404).json({ error: 'Address not found' });
      }

      const address = customer.addresses.find((a) => String(a._id) === req.params.addressId);
      if (!address) {
        return res.status(404).json({ error: 'Address not found' });
      }

      const fields = ['label', 'line1', 'line2', 'city', 'district', 'postalCode', 'phone'];
      for (const f of fields) {
        if (Object.prototype.hasOwnProperty.call(req.body, f)) {
          address[f] = req.body[f];
        }
      }

      if (req.body.isDefault === true) {
        customer.addresses.forEach((a) => {
          a.isDefault = String(a._id) === req.params.addressId;
        });
      } else if (req.body.isDefault === false && address.isDefault) {
        // Keep one default whenever the list is non-empty.
        const other = customer.addresses.find((a) => String(a._id) !== req.params.addressId);
        if (other) {
          address.isDefault = false;
          other.isDefault = true;
        }
      }

      await customer.save();
      return res.status(200).json(toAddressDTO(address));
    } catch (err) {
      logServerError('PUT /api/customers/me/addresses/:addressId', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

// DELETE /api/customers/me/addresses/:addressId - delete a saved address and promote next default (EER-106).
router.delete(
  '/addresses/:addressId',
  validate({ params: schemas.addressIdParam }, addressIdOptions),
  async (req, res) => {
    try {
      const customer = await findCustomerForUser(req.user);
      if (!customer || !Array.isArray(customer.addresses)) {
        return res.status(404).json({ error: 'Address not found' });
      }

      const idx = customer.addresses.findIndex((a) => String(a._id) === req.params.addressId);
      if (idx === -1) {
        return res.status(404).json({ error: 'Address not found' });
      }

      const [removed] = customer.addresses.splice(idx, 1);
      if (customer.addresses.length > 0 && (removed.isDefault || !customer.addresses.some((a) => a.isDefault))) {
        customer.addresses[0].isDefault = true;
      }

      await customer.save();
      return res.status(200).json({ ok: true });
    } catch (err) {
      logServerError('DELETE /api/customers/me/addresses/:addressId', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

// PATCH /api/customers/me/addresses/:addressId/default - set one address as default (EER-106).
router.patch(
  '/addresses/:addressId/default',
  validate({ params: schemas.addressIdParam }, addressIdOptions),
  async (req, res) => {
    try {
      const customer = await findCustomerForUser(req.user);
      if (!customer || !Array.isArray(customer.addresses)) {
        return res.status(404).json({ error: 'Address not found' });
      }

      const target = customer.addresses.find((a) => String(a._id) === req.params.addressId);
      if (!target) {
        return res.status(404).json({ error: 'Address not found' });
      }

      customer.addresses.forEach((a) => {
        a.isDefault = String(a._id) === req.params.addressId;
      });

      await customer.save();
      return res.status(200).json(toAddressDTO(target));
    } catch (err) {
      logServerError('PATCH /api/customers/me/addresses/:addressId/default', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

// GET /api/customers/me/orders - the signed-in customer's own order history (EER-92).
// The account is found by firebaseUid first, then by the token's email so the route works
// before every customer has a linked firebaseUid (EER-87). The email counts only after
// Firebase has verified it: anyone can sign up with another person's address (EER-97).
router.get('/orders', async (req, res) => {
  try {
    const customer = await findCustomerForUser(req.user);
    if (!customer) {
      return res.status(404).json({ error: 'No customer account found for this user' });
    }

    // First authenticated visit: remember the Firebase uid on the customer record, so the
    // account still matches if the customer later changes their email in Firebase (EER-87).
    if (!customer.firebaseUid) {
      customer.firebaseUid = req.user.uid;
      try {
        await customer.save();
      } catch (err) {
        // Another record already owns this uid; keep serving order history by email.
        if (err.code !== 11000) {
          logServerError('GET /api/customers/me/orders link uid', err);
        }
      }
    }

    const orders = await Order.find({
      $or: [{ customer: customer._id }, { customerEmail: customer.email }],
    }).sort({ createdAt: -1 });

    return res.status(200).json(orders.map(toLegacyOrder));
  } catch (err) {
    logServerError('GET /api/customers/me/orders', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

// GET /api/customers/me/orders/:orderRef - signed-in customer's own order detail (EER-81).
// Read-only (never calls ensureVerifiedCustomer) and returns 404 for both missing and
// other customers' orders so existence is never revealed.
router.get(
  '/orders/:orderRef',
  validate({ params: schemas.orderRefParam }),
  async (req, res) => {
    try {
      const customer = await findCustomerForUser(req.user);
      if (!customer) {
        return res.status(404).json({ error: 'Order not found' });
      }

      const order = await Order.findOne({
        orderRef: req.params.orderRef,
        $or: [{ customer: customer._id }, { customerEmail: customer.email }],
      });

      if (!order) {
        return res.status(404).json({ error: 'Order not found' });
      }

      return res.status(200).json(toCustomerOrderDetail(order));
    } catch (err) {
      logServerError('GET /api/customers/me/orders/:orderRef', err);
      const { status, message } = toPublicError(err);
      return res.status(status).json({ error: message });
    }
  }
);

module.exports = router;
