const cron = require('node-cron');
const { Event, EventArchive, TicketCategory, Ticket, ScanLog, User } = require('../models');
const { EVENT_STATUS, ENTRY_STATUS } = require('../config/constants');
const { notifyEventCompletion } = require('../services/notificationService');
const logger = require('../utils/logger');

/**
 * Builds and persists an EventArchive snapshot (category breakdown, totals)
 * so reporting remains fast even after the live event data is no longer
 * actively queried.
 */
const archiveEvent = async (event) => {
  const categories = await TicketCategory.find({ event: event._id });

  const categoryBreakdown = await Promise.all(
    categories.map(async (category) => {
      const entries = await Ticket.countDocuments({ ticketCategory: category._id, status: 'used' });
      return {
        categoryName: category.categoryName,
        ticketsSold: category.quantitySold,
        entries,
        revenue: category.quantitySold * category.price,
      };
    })
  );

  const totalEntries = await ScanLog.countDocuments({ event: event._id, entryStatus: ENTRY_STATUS.VALID });

  await EventArchive.findOneAndUpdate(
    { event: event._id },
    {
      event: event._id,
      organizer: event.organizer,
      eventName: event.eventName,
      eventStartDate: event.eventStartDate,
      eventEndDate: event.eventEndDate,
      totalTicketsSold: event.totalTicketsSold,
      totalRevenue: event.totalRevenue,
      totalEntries,
      categoryBreakdown,
      archivedAt: new Date(),
    },
    { upsert: true, new: true }
  );

  event.status = EVENT_STATUS.ARCHIVED;
  event.archivedAt = new Date();
  await event.save();
};

/**
 * Runs every hour. Finds published events whose end date/time has passed,
 * marks them Completed (hides from listings, stops sales/QR generation),
 * sends a completion notification to the organizer, then archives them.
 */
const runEventExpiryJob = async () => {
  const now = new Date();

  const expiredEvents = await Event.find({
    status: EVENT_STATUS.PUBLISHED,
    eventEndDate: { $lt: now },
  });

  if (!expiredEvents.length) {
    logger.debug('Event expiry job: no events to expire');
    return;
  }

  for (const event of expiredEvents) {
    try {
      event.status = EVENT_STATUS.COMPLETED;
      event.completedAt = now;
      event.isPublic = false;
      // eslint-disable-next-line no-await-in-loop
      await event.save();

      // eslint-disable-next-line no-await-in-loop
      const organizer = await User.findById(event.organizer);
      if (organizer) {
        // eslint-disable-next-line no-await-in-loop
        await notifyEventCompletion({ organizer, event });
      }

      // eslint-disable-next-line no-await-in-loop
      await archiveEvent(event);

      logger.info(`Event expiry job: archived event ${event.eventName} (${event._id})`);
    } catch (err) {
      logger.error(`Event expiry job failed for event ${event._id}: ${err.message}`);
    }
  }
};

/**
 * Registers the cron schedule: runs every hour, on the hour.
 */
const registerEventExpiryJob = () => {
  cron.schedule('0 * * * *', () => {
    logger.info('Running event expiry job...');
    runEventExpiryJob().catch((err) => logger.error(`Event expiry job error: ${err.message}`));
  });
  logger.info('Event expiry job scheduled (hourly)');
};

module.exports = { registerEventExpiryJob, runEventExpiryJob };
