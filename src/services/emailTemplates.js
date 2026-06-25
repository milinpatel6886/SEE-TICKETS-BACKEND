const wrapper = (title, bodyHtml) => `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${title}</title></head>
<body style="margin:0;padding:0;background:#f4f4f7;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 0;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;">
        <tr><td style="background:#5B2EFF;padding:24px;color:#fff;font-size:20px;font-weight:bold;">${title}</td></tr>
        <tr><td style="padding:24px;color:#333;font-size:14px;line-height:1.6;">${bodyHtml}</td></tr>
        <tr><td style="padding:16px 24px;background:#fafafa;color:#999;font-size:11px;">This is an automated message from Event Platform. Please do not reply.</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
`;

const bookingSuccessTemplate = ({ name, event, booking }) =>
  wrapper(
    'Booking Confirmed',
    `<p>Hi ${name},</p>
     <p>Your booking for <strong>${event.eventName}</strong> has been confirmed.</p>
     <p><strong>Booking ID:</strong> ${booking.bookingId}<br/>
     <strong>Total Amount:</strong> ${booking.currency} ${booking.totalAmount}<br/>
     <strong>Tickets:</strong> ${booking.totalQuantity}</p>
     <p>Your tickets with QR codes will be available shortly in the "My Tickets" section.</p>`
  );

const ticketGeneratedTemplate = ({ name, event, ticket }) =>
  wrapper(
    'Your Ticket is Ready',
    `<p>Hi ${name},</p>
     <p>Your ticket for <strong>${event.eventName}</strong> is ready.</p>
     <p><strong>Ticket Number:</strong> ${ticket.ticketNumber}<br/>
     <strong>Category:</strong> ${ticket.categoryName}</p>
     <p>Please carry this QR code (attached / visible in app) to the venue for entry.</p>`
  );

const eventReminderTemplate = ({ name, event, reminderLabel }) =>
  wrapper(
    'Event Reminder',
    `<p>Hi ${name},</p>
     <p>This is a reminder that <strong>${event.eventName}</strong> is coming up ${reminderLabel}.</p>
     <p><strong>Venue:</strong> ${event.venue.venueName}, ${event.venue.city}<br/>
     <strong>Date:</strong> ${new Date(event.eventStartDate).toDateString()}<br/>
     <strong>Time:</strong> ${event.startTime}</p>
     <p>Don't forget to bring your QR ticket!</p>`
  );

const eventCancellationTemplate = ({ name, event, reason }) =>
  wrapper(
    'Event Cancelled',
    `<p>Hi ${name},</p>
     <p>We regret to inform you that <strong>${event.eventName}</strong> scheduled on
     ${new Date(event.eventStartDate).toDateString()} has been cancelled.</p>
     ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ''}
     <p>If applicable, refunds will be processed to your original payment method.</p>`
  );

const scannerInvitationTemplate = ({ name, eventName, inviteLink, expiresInLabel }) =>
  wrapper(
    'Scanner Access Invitation',
    `<p>Hi ${name},</p>
     <p>You have been invited to act as ticket scanning staff for <strong>${eventName}</strong>.</p>
     <p>Click the secure link below to activate your scanner account:</p>
     <p><a href="${inviteLink}" style="background:#5B2EFF;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Activate Scanner Access</a></p>
     <p>This link expires in ${expiresInLabel}.</p>`
  );

const eventCompletionTemplate = ({ name, event }) =>
  wrapper(
    'Event Completed',
    `<p>Hi ${name},</p>
     <p><strong>${event.eventName}</strong> has concluded. Thank you for organizing with us.</p>
     <p>Full attendance and scanning reports are now available in your organizer dashboard.</p>`
  );

const paymentFailedTemplate = ({ name, event, booking }) =>
  wrapper(
    'Payment Failed',
    `<p>Hi ${name},</p>
     <p>Your payment for <strong>${event.eventName}</strong> (Booking ID: ${booking.bookingId}) could not be processed.</p>
     <p>Please try booking again. No amount has been charged for this failed attempt.</p>`
  );

module.exports = {
  bookingSuccessTemplate,
  ticketGeneratedTemplate,
  eventReminderTemplate,
  eventCancellationTemplate,
  scannerInvitationTemplate,
  eventCompletionTemplate,
  paymentFailedTemplate,
};
