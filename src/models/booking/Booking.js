const mongoose = require('mongoose');
const { BOOKING_STATUS } = require('../../config/constants');

const bookingItemSchema = new mongoose.Schema(
  {
    ticketCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TicketCategory',
      required: true,
    },
    categoryName: { type: String, required: true },
    unitPrice: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
    subtotal: { type: Number, required: true },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    bookingId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    items: [bookingItemSchema],

    totalQuantity: { type: Number, required: true },
    totalAmount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },

    status: {
      type: String,
      enum: Object.values(BOOKING_STATUS),
      default: BOOKING_STATUS.PENDING,
      index: true,
    },

    // Payment linkage
    razorpayOrderId: { type: String, default: null, index: true },
    razorpayPaymentId: { type: String, default: null },
    razorpaySignature: { type: String, default: null },

    paidAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    refundedAt: { type: Date, default: null },

    contactEmail: { type: String, required: true },
    contactMobile: { type: String, required: true },

    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

bookingSchema.index({ event: 1, status: 1 });
bookingSchema.index({ client: 1, createdAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);
