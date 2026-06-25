const { Ticket, TicketCategory, User, Event, TicketReminder } = require('../models');
const { generateTicketNumber, generateTicketQr } = require('../utils/qrUtils');
const { generateTicketPdf } = require('../utils/pdfTicketGenerator');
const { notifyTicketGenerated } = require('./notificationService');
const { REMINDER_TYPE } = require('../config/constants');
const logger = require('../utils/logger');

/**
 * Issues one Ticket document per unit quantity in each booking item.
 * Generates QR code + security hash + PDF, schedules reminders, and
 * sends the "ticket generated" notification. Designed to be idempotent-safe:
 * if tickets already exist for this booking, it skips re-issuing.
 */
const issueTicketsForBooking = async (booking, event, client) => {
  const existingCount = await Ticket.countDocuments({ booking: booking._id });
  if (existingCount > 0) {
    logger.info(`Tickets already issued for booking ${booking.bookingId}, skipping re-issue.`);
    return Ticket.find({ booking: booking._id });
  }

  const issuedTickets = [];

  for (const item of booking.items) {
    for (let i = 0; i < item.quantity; i += 1) {
      const ticketNumber = generateTicketNumber();
      const { qrCodeData, qrCodeImage, securityHash } = await generateTicketQr({
        ticketNumber,
        bookingId: booking.bookingId,
        eventId: event._id,
        ticketCategoryId: item.ticketCategory,
      });

      // eslint-disable-next-line no-await-in-loop
      const ticket = await Ticket.create({
        ticketNumber,
        booking: booking._id,
        bookingId: booking.bookingId,
        event: event._id,
        client: client._id,
        ticketCategory: item.ticketCategory,
        categoryName: item.categoryName,
        price: item.unitPrice,
        holderName: client.name,
        holderEmail: booking.contactEmail,
        holderMobile: booking.contactMobile,
        qrCodeData,
        qrCodeImage,
        securityHash,
      });

      issuedTickets.push(ticket);
    }
  }

  // Update event aggregates
  event.totalTicketsSold += booking.totalQuantity;
  event.totalRevenue += booking.totalAmount;
  // eslint-disable-next-line no-await-in-loop
  await event.save();

  // Generate PDFs + send notifications + schedule reminders (best-effort, non-blocking failures)
  for (const ticket of issuedTickets) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const pdfPath = await generateTicketPdf({ ticket, event, booking });
      ticket.pdfUrl = pdfPath;
      // eslint-disable-next-line no-await-in-loop
      await ticket.save();

      // eslint-disable-next-line no-await-in-loop
      await notifyTicketGenerated({ user: client, event, ticket, pdfPath });

      // eslint-disable-next-line no-await-in-loop
      await scheduleRemindersForTicket(ticket, event, client);
    } catch (err) {
      logger.error(`Post-issue processing failed for ticket ${ticket.ticketNumber}: ${err.message}`);
    }
  }

  return issuedTickets;
};

/**
 * Schedules the 3 reminder jobs (7 days, 1 day, 2 hours before event start)
 * for a given ticket. The reminder cron job picks these up when due.
 */
const scheduleRemindersForTicket = async (ticket, event, client) => {
  const startDate = new Date(event.eventStartDate);

  const reminders = [
    { type: REMINDER_TYPE.SEVEN_DAYS, offsetMs: 7 * 24 * 60 * 60 * 1000 },
    { type: REMINDER_TYPE.ONE_DAY, offsetMs: 1 * 24 * 60 * 60 * 1000 },
    { type: REMINDER_TYPE.TWO_HOURS, offsetMs: 2 * 60 * 60 * 1000 },
  ];

  for (const reminder of reminders) {
    const scheduledFor = new Date(startDate.getTime() - reminder.offsetMs);
    if (scheduledFor <= new Date()) continue; // skip reminders already in the past

    try {
      // eslint-disable-next-line no-await-in-loop
      await TicketReminder.create({
        event: event._id,
        ticket: ticket._id,
        client: client._id,
        reminderType: reminder.type,
        scheduledFor,
      });
    } catch (err) {
      // Duplicate key (unique index on ticket+reminderType) is safe to ignore
      if (err.code !== 11000) {
        logger.error(`Failed to schedule reminder ${reminder.type} for ticket ${ticket.ticketNumber}: ${err.message}`);
      }
    }
  }
};

module.exports = { issueTicketsForBooking, scheduleRemindersForTicket };
