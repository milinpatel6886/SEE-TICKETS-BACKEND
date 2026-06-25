const mongoose = require('mongoose');

const ticketCategorySchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    categoryName: {
      type: String,
      required: true,
      trim: true, // e.g. "Early Bird", "VIP", "Platinum"
    },
    description: {
      type: String,
      default: '',
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    quantitySold: {
      type: Number,
      default: 0,
      min: 0,
    },
    bookingLimit: {
      type: Number,
      default: 10, // max tickets per single booking/order
    },
    saleStartDate: {
      type: Date,
      required: true,
    },
    saleEndDate: {
      type: Date,
      required: true,
    },
    benefitsIncluded: [{ type: String, trim: true }],
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

ticketCategorySchema.index({ event: 1, categoryName: 1 }, { unique: true });

ticketCategorySchema.virtual('quantityRemaining').get(function () {
  return Math.max(this.quantity - this.quantitySold, 0);
});

ticketCategorySchema.virtual('isSoldOut').get(function () {
  return this.quantitySold >= this.quantity;
});

ticketCategorySchema.virtual('isOnSale').get(function () {
  const now = new Date();
  return this.isActive && now >= this.saleStartDate && now <= this.saleEndDate && !this.isSoldOut;
});

ticketCategorySchema.set('toJSON', { virtuals: true });
ticketCategorySchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('TicketCategory', ticketCategorySchema);
