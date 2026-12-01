const express = require('express');
const Customer = require('../models/Customer');
const { toLegacyCustomer } = require('../utils/serializers');
const { readSearchTerm, textFilter } = require('../utils/search');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const term = readSearchTerm(req);
    const customers = await Customer.find(
      textFilter(term, ['name', 'email', 'phone', 'city', 'district', 'addresses.city', 'addresses.district'])
    ).sort({ legacyId: 1 });
    return res.status(200).json(customers.map(toLegacyCustomer));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;

