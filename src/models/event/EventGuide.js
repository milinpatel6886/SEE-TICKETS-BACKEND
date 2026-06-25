const mongoose = require('mongoose');

const eventGuideSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true, // e.g. "Entry Rules", "Parking Information"
    },
    content: {
      type: String,
      required: true,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

eventGuideSchema.index({ event: 1, order: 1 });

module.exports = mongoose.model('EventGuide', eventGuideSchema);
