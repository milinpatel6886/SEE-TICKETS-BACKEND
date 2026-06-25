const cron = require('node-cron');
const { TicketReminder, Ticket, Event, User } = require('../models');
const { REMINDER_TYPE } = require('../config/constants');
const { notifyEventReminder } = require('../services/notificationService');
const logger = require('../utils/logger');

const reminderLabels = {
  [REMINDER_TYPE.SEVEN_DAYS]: 'in 7 days',
  [REMINDER_TYPE.ONE_DAY]: 'tomorrow',
  [REMINDER_TYPE.TWO_HOURS]: 'in 2 hours',
};

/**
 * Runs frequently (every 15 minutes) and dispatches any reminder whose
 * scheduledFor time has arrived and hasn't been sent yet.
 */
const runReminderJob = async () => {
  const now = new Date();

  const dueReminders = await TicketReminder.find({
    isSent: false,
    scheduledFor: { $lte: now },
  })
    .populate('ticket')
    .populate('event')
    .populate('client')
    .limit(500); // batch guard for very large events

  if (!dueReminders.length) {
    logger.debug('Reminder job: no due reminders');
    return;
  }

  for (const reminder of dueReminders) {
    try {
      if (!reminder.ticket || reminder.ticket.status !== 'upcoming') {
        // Ticket cancelled/used/expired since scheduling — skip silently
        reminder.isSent = true;
        reminder.sentAt = new Date();
        // eslint-disable-next-line no-await-in-loop
        await reminder.save();
        continue;
      }

      // eslint-disable-next-line no-await-in-loop
      await notifyEventReminder({
        user: reminder.client,
        event: reminder.event,
        ticket: reminder.ticket,
        reminderLabel: reminderLabels[reminder.reminderType] || 'soon',
      });

      reminder.isSent = true;
      reminder.sentAt = new Date();
      // eslint-disable-next-line no-await-in-loop
      await reminder.save();
    } catch (err) {
      logger.error(`Reminder job failed for reminder ${reminder._id}: ${err.message}`);
    }
  }

  logger.info(`Reminder job: processed ${dueReminders.length} reminder(s)`);
};

const registerReminderJob = () => {
  // Runs every 15 minutes to catch time-sensitive reminders (e.g. 2-hours-before)
  cron.schedule('*/15 * * * *', () => {
    logger.info('Running reminder job...');
    runReminderJob().catch((err) => logger.error(`Reminder job error: ${err.message}`));
  });
  logger.info('Reminder job scheduled (every 15 minutes)');
};

module.exports = { registerReminderJob, runReminderJob };
