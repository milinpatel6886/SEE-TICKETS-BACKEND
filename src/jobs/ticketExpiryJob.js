const cron = require('node-cron');
const { Ticket, Event } = require('../models');
const { TICKET_STATUS } = require('../config/constants');
const logger = require('../utils/logger');

/**
 * Runs daily. Any ticket still marked "upcoming" whose event has already
 * ended (and the ticket was never scanned/used) gets flipped to "expired".
 */
const runTicketExpiryJob = async () => {
  const now = new Date();

  const pastEvents = await Event.find({ eventEndDate: { $lt: now } }).select('_id');
  const pastEventIds = pastEvents.map((e) => e._id);

  if (!pastEventIds.length) {
    logger.debug('Ticket expiry job: no past events found');
    return;
  }

  const result = await Ticket.updateMany(
    { event: { $in: pastEventIds }, status: TICKET_STATUS.UPCOMING },
    { status: TICKET_STATUS.EXPIRED, expiredAt: now }
  );

  logger.info(`Ticket expiry job: marked ${result.modifiedCount} ticket(s) as expired`);
};

const registerTicketExpiryJob = () => {
  // Runs once a day at 02:00 server time
  cron.schedule('0 2 * * *', () => {
    logger.info('Running ticket expiry job...');
    runTicketExpiryJob().catch((err) => logger.error(`Ticket expiry job error: ${err.message}`));
  });
  logger.info('Ticket expiry job scheduled (daily at 02:00)');
};

module.exports = { registerTicketExpiryJob, runTicketExpiryJob };
