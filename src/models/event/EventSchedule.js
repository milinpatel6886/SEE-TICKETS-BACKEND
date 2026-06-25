const mongoose = require('mongoose');

const eventScheduleSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    dayLabel: { type: String, required: true, trim: true }, // "Day 1"
    date: { type: Date, required: true },
    title: { type: String, required: true, trim: true }, // "Opening Ceremony"
    description: { type: String, default: '' },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

eventScheduleSchema.index({ event: 1, order: 1 });

module.exports = mongoose.model('EventSchedule', eventScheduleSchema);
