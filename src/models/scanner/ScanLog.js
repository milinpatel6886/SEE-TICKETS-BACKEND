const mongoose = require('mongoose');
const { ENTRY_STATUS } = require('../../config/constants');

const scanLogSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    ticket: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ticket',
      default: null,
      index: true,
    },
    ticketNumber: {
      type: String,
      default: null,
    },
    customerName: {
      type: String,
      default: null,
    },
    scanner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TicketScanner',
      required: true,
      index: true,
    },
    scannerName: {
      type: String,
      required: true,
    },
    scanTime: {
      type: Date,
      default: Date.now,
    },
    entryStatus: {
      type: String,
      enum: Object.values(ENTRY_STATUS),
      required: true,
      index: true,
    },
    deviceInfo: {
      userAgent: { type: String, default: null },
      platform: { type: String, default: null },
      ip: { type: String, default: null },
    },
    location: {
      latitude: { type: Number, default: null },
      longitude: { type: Number, default: null },
      gateName: { type: String, default: null },
    },
  },
  { timestamps: true }
);

scanLogSchema.index({ event: 1, scanTime: 1 });
scanLogSchema.index({ event: 1, entryStatus: 1 });

module.exports = mongoose.model('ScanLog', scanLogSchema);
