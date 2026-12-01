const express = require('express');
const Customer = require('../models/Customer');
const { toLegacyCustomer } = require('../utils/serializers');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const customers = await Customer.find().sort({ legacyId: 1 });
    return res.status(200).json(customers.map(toLegacyCustomer));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;

