const mongoose = require('mongoose');
const { SCANNER_INVITATION_STATUS } = require('../../config/constants');

const scannerInvitationSchema = new mongoose.Schema(
  {
    scanner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TicketScanner',
      required: true,
      index: true,
    },
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
    },
    token: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(SCANNER_INVITATION_STATUS),
      default: SCANNER_INVITATION_STATUS.PENDING,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ScannerInvitation', scannerInvitationSchema);
