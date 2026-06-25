const mongoose = require('mongoose');
const { NOTIFICATION_TYPE, NOTIFICATION_CHANNEL } = require('../../config/constants');

const notificationSchema = new mongoose.Schema(
  {
    recipientUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    recipientEmail: { type: String, default: null },
    recipientMobile: { type: String, default: null },

    type: {
      type: String,
      enum: Object.values(NOTIFICATION_TYPE),
      required: true,
      index: true,
    },
    channel: {
      type: String,
      enum: Object.values(NOTIFICATION_CHANNEL),
      required: true,
    },
    relatedEvent: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', default: null },
    relatedBooking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null },
    relatedTicket: { type: mongoose.Schema.Types.ObjectId, ref: 'Ticket', default: null },

    subject: { type: String, default: '' },
    body: { type: String, default: '' },

    status: {
      type: String,
      enum: ['sent', 'failed', 'queued'],
      default: 'queued',
    },
    errorMessage: { type: String, default: null },
    sentAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema);
