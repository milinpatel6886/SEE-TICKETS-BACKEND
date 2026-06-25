const mongoose = require('mongoose');
const { TICKET_STATUS } = require('../../config/constants');

const ticketSchema = new mongoose.Schema(
  {
    ticketNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    bookingId: {
      type: String,
      required: true,
      index: true,
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    ticketCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TicketCategory',
      required: true,
    },
    categoryName: { type: String, required: true },
    price: { type: Number, required: true },

    // Holder details (may differ from booking account holder for group bookings)
    holderName: { type: String, required: true },
    holderEmail: { type: String, required: true },
    holderMobile: { type: String, required: true },

    qrCodeData: {
      type: String, // the raw payload string encoded inside the QR
      required: true,
    },
    qrCodeImage: {
      type: String, // base64 data URL or file path of generated QR image
      default: null,
    },
    securityHash: {
      type: String,
      required: true,
    },

    status: {
      type: String,
      enum: Object.values(TICKET_STATUS),
      default: TICKET_STATUS.UPCOMING,
      index: true,
    },

    usedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    expiredAt: { type: Date, default: null },

    remindersSent: [
      {
        type: { type: String },
        sentAt: { type: Date, default: Date.now },
      },
    ],

    pdfUrl: { type: String, default: null },
  },
  { timestamps: true }
);

ticketSchema.index({ event: 1, status: 1 });
ticketSchema.index({ client: 1, status: 1 });

module.exports = mongoose.model('Ticket', ticketSchema);
