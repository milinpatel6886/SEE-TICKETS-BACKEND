const mongoose = require('mongoose');

const artistSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    artistName: {
      type: String,
      required: true,
      trim: true,
    },
    artistImage: {
      type: String,
      default: null,
    },
    artistDescription: {
      type: String,
      default: '',
    },
    performanceTime: {
      type: String, // free text e.g. "Day 1, 8:00 PM - 9:30 PM"
      default: '',
    },
    performanceDate: {
      type: Date,
      default: null,
    },
    socialMediaLinks: {
      instagram: { type: String, default: '' },
      twitter: { type: String, default: '' },
      facebook: { type: String, default: '' },
      youtube: { type: String, default: '' },
      website: { type: String, default: '' },
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

artistSchema.index({ event: 1, order: 1 });

module.exports = mongoose.model('Artist', artistSchema);
