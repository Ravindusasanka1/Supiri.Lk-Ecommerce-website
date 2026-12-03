const express = require('express');
const Customer = require('../models/Customer');
const { toLegacyCustomer } = require('../utils/serializers');
const { readSearchTerm, textFilter } = require('../utils/search');
const { toPublicError, logServerError } = require('../utils/errors');
const validate = require('../middleware/validate');
const schemas = require('../validation/schemas');

const router = express.Router();

router.get('/', validate({ query: schemas.searchQuery }), async (req, res) => {
  try {
    const term = readSearchTerm(req);
    const customers = await Customer.find(
      textFilter(term, ['name', 'email', 'phone', 'city', 'district', 'addresses.city', 'addresses.district'])
    ).sort({ legacyId: 1 });
    return res.status(200).json(customers.map(toLegacyCustomer));
  } catch (err) {
    logServerError('GET /api/customers', err);
    const { status, message } = toPublicError(err);
    return res.status(status).json({ error: message });
  }
});

module.exports = router;

