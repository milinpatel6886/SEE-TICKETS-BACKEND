const express = require('express');

const authRoutes = require('./authRoutes');
const organizerRoutes = require('./organizerRoutes');
const publicEventRoutes = require('./publicEventRoutes');
const clientRoutes = require('./clientRoutes');
const scannerRoutes = require('./scannerRoutes');
const adminRoutes = require('./adminRoutes');
const healthRoutes = require('./healthRoutes');

const router = express.Router();

// NOTE: POST /api/v1/payments/webhook is registered directly in app.js
// (before the global JSON body parser) because Razorpay's webhook signature
// verification requires the raw request body. Do not add it here as well.

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/organizer', organizerRoutes);
router.use('/events', publicEventRoutes);
router.use('/client', clientRoutes);
router.use('/scanner', scannerRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
