const mongoose = require('mongoose');

const eventArchiveSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      unique: true,
      index: true,
    },
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    eventName: { type: String, required: true },
    eventStartDate: { type: Date, required: true },
    eventEndDate: { type: Date, required: true },

    totalTicketsSold: { type: Number, default: 0 },
    totalRevenue: { type: Number, default: 0 },
    totalEntries: { type: Number, default: 0 },

    categoryBreakdown: [
      {
        categoryName: { type: String },
        ticketsSold: { type: Number },
        entries: { type: Number },
        revenue: { type: Number },
      },
    ],

    archivedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('EventArchive', eventArchiveSchema);
