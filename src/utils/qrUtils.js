const QRCode = require('qrcode');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');

/**
 * Generates a unique ticket number, e.g. TKT-7F3A9C1B
 */
const generateTicketNumber = () => {
  const random = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `TKT-${random}`;
};

/**
 * Generates a unique booking ID, e.g. BKG-20260617-7F3A9C
 */
const generateBookingId = () => {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const random = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `BKG-${datePart}-${random}`;
};

/**
 * Computes an HMAC-SHA256 security hash for a ticket payload.
 * This hash is embedded in the QR and re-validated at scan time
 * to detect tampering or forged QR codes.
 */
const computeSecurityHash = ({ ticketNumber, bookingId, eventId, ticketCategoryId }) => {
  const salt = process.env.QR_SECURITY_SALT || 'default_salt_change_me';
  const payload = `${ticketNumber}|${bookingId}|${eventId}|${ticketCategoryId}`;
  return crypto.createHmac('sha256', salt).update(payload).digest('hex');
};

/**
 * Builds the raw QR payload (JSON string) and its image (base64 data URL).
 */
const generateTicketQr = async ({ ticketNumber, bookingId, eventId, ticketCategoryId }) => {
  const securityHash = computeSecurityHash({ ticketNumber, bookingId, eventId, ticketCategoryId });

  const qrPayload = {
    t: ticketNumber,
    b: bookingId,
    e: eventId.toString(),
    c: ticketCategoryId.toString(),
    h: securityHash,
    v: 1, // payload version, for future format changes
  };

  const qrCodeData = JSON.stringify(qrPayload);
  const qrCodeImage = await QRCode.toDataURL(qrCodeData, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 400,
  });

  return { qrCodeData, qrCodeImage, securityHash };
};

/**
 * Validates a scanned QR payload's integrity (does NOT check ticket status —
 * that is a separate DB lookup done by the scanner controller).
 */
const verifyQrIntegrity = (rawQrString) => {
  let parsed;
  try {
    parsed = JSON.parse(rawQrString);
  } catch (err) {
    return { valid: false, reason: 'unparseable' };
  }

  const { t: ticketNumber, b: bookingId, e: eventId, c: ticketCategoryId, h: hash } = parsed;
  if (!ticketNumber || !bookingId || !eventId || !ticketCategoryId || !hash) {
    return { valid: false, reason: 'incomplete_payload' };
  }

  const expectedHash = computeSecurityHash({ ticketNumber, bookingId, eventId, ticketCategoryId });
  if (expectedHash !== hash) {
    return { valid: false, reason: 'hash_mismatch' };
  }

  return { valid: true, data: { ticketNumber, bookingId, eventId, ticketCategoryId } };
};

const generateUuid = () => uuidv4();

module.exports = {
  generateTicketNumber,
  generateBookingId,
  computeSecurityHash,
  generateTicketQr,
  verifyQrIntegrity,
  generateUuid,
};
