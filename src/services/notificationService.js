const { Notification } = require('../models');
const { sendEmail } = require('./emailService');
const { sendSms } = require('./smsService');
const { NOTIFICATION_TYPE, NOTIFICATION_CHANNEL } = require('../config/constants');
const templates = require('./emailTemplates');
const logger = require('../utils/logger');

const logNotification = async ({ type, channel, recipientUser, recipientEmail, recipientMobile, relatedEvent, relatedBooking, relatedTicket, subject, body, result }) => {
  try {
    await Notification.create({
      type,
      channel,
      recipientUser,
      recipientEmail,
      recipientMobile,
      relatedEvent,
      relatedBooking,
      relatedTicket,
      subject,
      body,
      status: result.success ? 'sent' : result.skipped ? 'queued' : 'failed',
      errorMessage: result.error || null,
      sentAt: result.success ? new Date() : null,
    });
  } catch (err) {
    logger.error(`Failed to log notification: ${err.message}`);
  }
};

/**
 * Sends booking success notification (email + SMS).
 */
const notifyBookingSuccess = async ({ user, event, booking }) => {
  const subject = `Booking Confirmed: ${event.eventName}`;
  const html = templates.bookingSuccessTemplate({ name: user.name, event, booking });
  const emailResult = await sendEmail({ to: user.email, subject, html });
  await logNotification({
    type: NOTIFICATION_TYPE.BOOKING_SUCCESS,
    channel: NOTIFICATION_CHANNEL.EMAIL,
    recipientUser: user._id,
    recipientEmail: user.email,
    relatedEvent: event._id,
    relatedBooking: booking._id,
    subject,
    body: html,
    result: emailResult,
  });

  const smsMessage = `Booking confirmed for ${event.eventName}. Booking ID: ${booking.bookingId}. Amount: ${booking.currency} ${booking.totalAmount}.`;
  const smsResult = await sendSms({ to: user.mobileNumber, message: smsMessage });
  await logNotification({
    type: NOTIFICATION_TYPE.BOOKING_SUCCESS,
    channel: NOTIFICATION_CHANNEL.SMS,
    recipientUser: user._id,
    recipientMobile: user.mobileNumber,
    relatedEvent: event._id,
    relatedBooking: booking._id,
    subject,
    body: smsMessage,
    result: smsResult,
  });
};

/**
 * Sends ticket generated notification with PDF attachment (email) + SMS.
 */
const notifyTicketGenerated = async ({ user, event, ticket, pdfPath }) => {
  const subject = `Your Ticket: ${event.eventName}`;
  const html = templates.ticketGeneratedTemplate({ name: user.name, event, ticket });
  const attachments = pdfPath ? [{ filename: `${ticket.ticketNumber}.pdf`, path: pdfPath }] : [];
  const emailResult = await sendEmail({ to: ticket.holderEmail, subject, html, attachments });
  await logNotification({
    type: NOTIFICATION_TYPE.TICKET_GENERATED,
    channel: NOTIFICATION_CHANNEL.EMAIL,
    recipientUser: user._id,
    recipientEmail: ticket.holderEmail,
    relatedEvent: event._id,
    relatedTicket: ticket._id,
    subject,
    body: html,
    result: emailResult,
  });

  const smsMessage = `Your ticket ${ticket.ticketNumber} for ${event.eventName} is ready. Check My Tickets section.`;
  const smsResult = await sendSms({ to: ticket.holderMobile, message: smsMessage });
  await logNotification({
    type: NOTIFICATION_TYPE.TICKET_GENERATED,
    channel: NOTIFICATION_CHANNEL.SMS,
    recipientUser: user._id,
    recipientMobile: ticket.holderMobile,
    relatedEvent: event._id,
    relatedTicket: ticket._id,
    subject,
    body: smsMessage,
    result: smsResult,
  });
};

/**
 * Sends event reminder notification (email + SMS) for a single ticket.
 */
const notifyEventReminder = async ({ user, event, ticket, reminderLabel }) => {
  const subject = `Reminder: ${event.eventName} is ${reminderLabel}`;
  const html = templates.eventReminderTemplate({ name: user.name, event, reminderLabel });
  const emailResult = await sendEmail({ to: ticket.holderEmail, subject, html });
  await logNotification({
    type: NOTIFICATION_TYPE.EVENT_REMINDER,
    channel: NOTIFICATION_CHANNEL.EMAIL,
    recipientUser: user._id,
    recipientEmail: ticket.holderEmail,
    relatedEvent: event._id,
    relatedTicket: ticket._id,
    subject,
    body: html,
    result: emailResult,
  });

  const smsMessage = `Reminder: ${event.eventName} is ${reminderLabel} at ${event.venue.venueName}.`;
  const smsResult = await sendSms({ to: ticket.holderMobile, message: smsMessage });
  await logNotification({
    type: NOTIFICATION_TYPE.EVENT_REMINDER,
    channel: NOTIFICATION_CHANNEL.SMS,
    recipientUser: user._id,
    recipientMobile: ticket.holderMobile,
    relatedEvent: event._id,
    relatedTicket: ticket._id,
    subject,
    body: smsMessage,
    result: smsResult,
  });
};

/**
 * Sends event cancellation notification to a client.
 */
const notifyEventCancellation = async ({ user, event, reason }) => {
  const subject = `Cancelled: ${event.eventName}`;
  const html = templates.eventCancellationTemplate({ name: user.name, event, reason });
  const emailResult = await sendEmail({ to: user.email, subject, html });
  await logNotification({
    type: NOTIFICATION_TYPE.EVENT_CANCELLATION,
    channel: NOTIFICATION_CHANNEL.EMAIL,
    recipientUser: user._id,
    recipientEmail: user.email,
    relatedEvent: event._id,
    subject,
    body: html,
    result: emailResult,
  });

  const smsMessage = `${event.eventName} has been cancelled. Refunds (if applicable) will be processed shortly.`;
  const smsResult = await sendSms({ to: user.mobileNumber, message: smsMessage });
  await logNotification({
    type: NOTIFICATION_TYPE.EVENT_CANCELLATION,
    channel: NOTIFICATION_CHANNEL.SMS,
    recipientUser: user._id,
    recipientMobile: user.mobileNumber,
    relatedEvent: event._id,
    subject,
    body: smsMessage,
    result: smsResult,
  });
};

/**
 * Sends scanner invitation email.
 */
const notifyScannerInvitation = async ({ scanner, eventName, inviteLink, expiresInLabel }) => {
  const subject = `Scanner Invitation: ${eventName}`;
  const html = templates.scannerInvitationTemplate({ name: scanner.scannerName, eventName, inviteLink, expiresInLabel });
  const emailResult = await sendEmail({ to: scanner.email, subject, html });
  await logNotification({
    type: NOTIFICATION_TYPE.SCANNER_INVITATION,
    channel: NOTIFICATION_CHANNEL.EMAIL,
    recipientEmail: scanner.email,
    subject,
    body: html,
    result: emailResult,
  });
};

/**
 * Sends event completion notification to organizer.
 */
const notifyEventCompletion = async ({ organizer, event }) => {
  const subject = `Event Completed: ${event.eventName}`;
  const html = templates.eventCompletionTemplate({ name: organizer.name, event });
  const emailResult = await sendEmail({ to: organizer.email, subject, html });
  await logNotification({
    type: NOTIFICATION_TYPE.EVENT_COMPLETION,
    channel: NOTIFICATION_CHANNEL.EMAIL,
    recipientUser: organizer._id,
    recipientEmail: organizer.email,
    relatedEvent: event._id,
    subject,
    body: html,
    result: emailResult,
  });
};

/**
 * Sends payment failed notification.
 */
const notifyPaymentFailed = async ({ user, event, booking }) => {
  const subject = `Payment Failed: ${event.eventName}`;
  const html = templates.paymentFailedTemplate({ name: user.name, event, booking });
  const emailResult = await sendEmail({ to: user.email, subject, html });
  await logNotification({
    type: NOTIFICATION_TYPE.PAYMENT_FAILED,
    channel: NOTIFICATION_CHANNEL.EMAIL,
    recipientUser: user._id,
    recipientEmail: user.email,
    relatedEvent: event._id,
    relatedBooking: booking._id,
    subject,
    body: html,
    result: emailResult,
  });
};

module.exports = {
  notifyBookingSuccess,
  notifyTicketGenerated,
  notifyEventReminder,
  notifyEventCancellation,
  notifyScannerInvitation,
  notifyEventCompletion,
  notifyPaymentFailed,
};
