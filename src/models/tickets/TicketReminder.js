const mongoose = require('mongoose');
const { REMINDER_TYPE } = require('../../config/constants');

const ticketReminderSchema = new mongoose.Schema(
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
      required: true,
      index: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reminderType: {
      type: String,
      enum: Object.values(REMINDER_TYPE),
      required: true,
    },
    scheduledFor: {
      type: Date,
      required: true,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    isSent: {
      type: Boolean,
      default: false,
      index: true,
    },
    channel: {
      type: [String],
      default: ['email', 'sms'],
    },
  },
  { timestamps: true }
);

ticketReminderSchema.index({ ticket: 1, reminderType: 1 }, { unique: true });
ticketReminderSchema.index({ isSent: 1, scheduledFor: 1 });

module.exports = mongoose.model('TicketReminder', ticketReminderSchema);
