const { registerEventExpiryJob } = require('./eventExpiryJob');
const { registerTicketExpiryJob } = require('./ticketExpiryJob');
const { registerReminderJob } = require('./reminderJob');
const logger = require('../utils/logger');

const registerAllJobs = () => {
  registerEventExpiryJob();
  registerTicketExpiryJob();
  registerReminderJob();
  logger.info('All background cron jobs registered');
};

module.exports = { registerAllJobs };
