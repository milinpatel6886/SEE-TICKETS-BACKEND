const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { SCANNER_ROLES } = require('../../config/constants');

const ticketScannerSchema = new mongoose.Schema(
  {
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    scannerName: {
      type: String,
      required: true,
      trim: true,
    },
    mobileNumber: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    assignedEvents: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Event',
      },
    ],
    scannerRole: {
      type: String,
      enum: Object.values(SCANNER_ROLES),
      default: SCANNER_ROLES.GATE_STAFF,
    },
    password: {
      type: String,
      select: false,
      default: null, // set once invitation is accepted
    },
    isActivated: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    totalScans: { type: Number, default: 0 },
    successfulScans: { type: Number, default: 0 },
    failedScans: { type: Number, default: 0 },
  },
  { timestamps: true }
);

ticketScannerSchema.index({ organizer: 1, email: 1 }, { unique: true });

ticketScannerSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password') || !this.password) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

ticketScannerSchema.methods.comparePassword = async function comparePassword(candidate) {
  if (!this.password) return false;
  return bcrypt.compare(candidate, this.password);
};

module.exports = mongoose.model('TicketScanner', ticketScannerSchema);
