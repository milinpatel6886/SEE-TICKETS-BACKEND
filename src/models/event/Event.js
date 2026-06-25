const mongoose = require('mongoose');
const slugify = require('slugify');
const { EVENT_STATUS } = require('../../config/constants');

const scheduleSlotSchema = new mongoose.Schema(
  {
    dayLabel: { type: String, required: true, trim: true }, // e.g. "Day 1"
    date: { type: Date, required: true },
    title: { type: String, required: true, trim: true }, // e.g. "Opening Ceremony"
    description: { type: String, trim: true, default: '' },
    startTime: { type: String, required: true }, // "18:00"
    endTime: { type: String, required: true }, // "23:00"
    order: { type: Number, default: 0 },
  },
  { _id: true, timestamps: false }
);

const venueSchema = new mongoose.Schema(
  {
    venueName: { type: String, required: true, trim: true },
    fullAddress: { type: String, required: true, trim: true },
    googleMapsLink: { type: String, trim: true, default: '' },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
  },
  { _id: false }
);

const mediaSchema = new mongoose.Schema(
  {
    heroBannerImage: { type: String, default: null },
    galleryImages: [{ type: String }],
    promotionalVideos: [{ type: String }],
    sponsorLogos: [{ type: String }],
  },
  { _id: false }
);

const eventSchema = new mongoose.Schema(
  {
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    eventName: {
      type: String,
      required: [true, 'Event name is required'],
      trim: true,
      maxlength: 200,
    },
    slug: {
      type: String,
      unique: true,
      index: true,
    },
    shortDescription: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    fullDescription: {
      type: String,
      required: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    tags: [{ type: String, trim: true }],

    media: { type: mediaSchema, default: () => ({}) },

    eventStartDate: { type: Date, required: true },
    eventEndDate: { type: Date, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },

    venue: { type: venueSchema, required: true },

    eventGuide: [
      {
        title: { type: String, required: true, trim: true }, // e.g. "Entry Rules"
        content: { type: String, required: true },
        order: { type: Number, default: 0 },
      },
    ],

    status: {
      type: String,
      enum: Object.values(EVENT_STATUS),
      default: EVENT_STATUS.DRAFT,
      index: true,
    },

    isPublic: { type: Boolean, default: true },
    isFeatured: { type: Boolean, default: false },

    totalTicketsSold: { type: Number, default: 0 },
    totalRevenue: { type: Number, default: 0 },

    completedAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    cancellationReason: { type: String, default: null },
  },
  { timestamps: true }
);

eventSchema.index({ eventStartDate: 1, status: 1 });
eventSchema.index({ eventName: 'text', shortDescription: 'text', tags: 'text' });

eventSchema.pre('validate', async function generateSlug(next) {
  if (!this.eventName) return next();
  if (this.slug && !this.isModified('eventName')) return next();

  const base = slugify(this.eventName, { lower: true, strict: true });
  let candidate = base;
  let counter = 1;

  const Event = this.constructor;
  // Ensure uniqueness
  // eslint-disable-next-line no-await-in-loop
  while (await Event.exists({ slug: candidate, _id: { $ne: this._id } })) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  this.slug = candidate;
  next();
});

eventSchema.virtual('isOngoing').get(function () {
  const now = new Date();
  return now >= this.eventStartDate && now <= this.eventEndDate;
});

eventSchema.set('toJSON', { virtuals: true });

module.exports = mongoose.model('Event', eventSchema);
