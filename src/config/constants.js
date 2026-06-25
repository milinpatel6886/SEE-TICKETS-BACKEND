// Centralized enums and constants used across the application

const USER_ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  ORGANIZER: 'organizer',
  CLIENT: 'client',
  SCANNER: 'scanner',
});

const SCANNER_ROLES = Object.freeze({
  GATE_STAFF: 'gate_staff',
  SUPERVISOR: 'supervisor',
  VOLUNTEER: 'volunteer',
});

const EVENT_STATUS = Object.freeze({
  DRAFT: 'draft',
  PUBLISHED: 'published',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  ARCHIVED: 'archived',
});

const TICKET_STATUS = Object.freeze({
  UPCOMING: 'upcoming',
  USED: 'used',
  EXPIRED: 'expired',
  CANCELLED: 'cancelled',
});

const BOOKING_STATUS = Object.freeze({
  PENDING: 'pending',
  PAID: 'paid',
  FAILED: 'failed',
  REFUNDED: 'refunded',
  CANCELLED: 'cancelled',
});

const PAYMENT_STATUS = Object.freeze({
  CREATED: 'created',
  AUTHORIZED: 'authorized',
  CAPTURED: 'captured',
  FAILED: 'failed',
  REFUNDED: 'refunded',
});

const SCANNER_INVITATION_STATUS = Object.freeze({
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  EXPIRED: 'expired',
  REVOKED: 'revoked',
});

const ENTRY_STATUS = Object.freeze({
  VALID: 'valid',
  INVALID_QR: 'invalid_qr',
  EXPIRED_TICKET: 'expired_ticket',
  ALREADY_USED: 'already_used',
  CANCELLED_TICKET: 'cancelled_ticket',
  WRONG_EVENT: 'wrong_event',
});

const NOTIFICATION_TYPE = Object.freeze({
  BOOKING_SUCCESS: 'booking_success',
  TICKET_GENERATED: 'ticket_generated',
  EVENT_REMINDER: 'event_reminder',
  EVENT_CANCELLATION: 'event_cancellation',
  SCANNER_INVITATION: 'scanner_invitation',
  EVENT_COMPLETION: 'event_completion',
  PAYMENT_FAILED: 'payment_failed',
});

const NOTIFICATION_CHANNEL = Object.freeze({
  EMAIL: 'email',
  SMS: 'sms',
});

const REMINDER_TYPE = Object.freeze({
  SEVEN_DAYS: '7_days_before',
  ONE_DAY: '1_day_before',
  TWO_HOURS: '2_hours_before',
});

module.exports = {
  USER_ROLES,
  SCANNER_ROLES,
  EVENT_STATUS,
  TICKET_STATUS,
  BOOKING_STATUS,
  PAYMENT_STATUS,
  SCANNER_INVITATION_STATUS,
  ENTRY_STATUS,
  NOTIFICATION_TYPE,
  NOTIFICATION_CHANNEL,
  REMINDER_TYPE,
};
