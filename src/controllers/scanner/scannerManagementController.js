const crypto = require('crypto');
const { TicketScanner, ScannerInvitation, Event } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { SCANNER_INVITATION_STATUS, USER_ROLES } = require('../../config/constants');
const { notifyScannerInvitation } = require('../../services/notificationService');

const ensureEventOwnership = async (eventId, user) => {
  const event = await Event.findById(eventId);
  if (!event) throw ApiError.notFound('Event not found');
  if (user.role !== USER_ROLES.SUPER_ADMIN && event.organizer.toString() !== user._id.toString()) {
    throw ApiError.forbidden('You do not have access to this event');
  }
  return event;
};

/**
 * POST /api/v1/organizer/scanners/create
 * Body: { scannerName, mobileNumber, email, eventId, scannerRole }
 * Creates (or reuses) a scanner identity, attaches it to the event, and
 * sends an invitation email with a secure activation link.
 */
const createScanner = asyncHandler(async (req, res) => {
  const { scannerName, mobileNumber, email, eventId, scannerRole } = req.body;

  const event = await ensureEventOwnership(eventId, req.user);

  let scanner = await TicketScanner.findOne({ organizer: req.user._id, email: email.toLowerCase() });

  if (scanner) {
    if (!scanner.assignedEvents.some((e) => e.toString() === eventId)) {
      scanner.assignedEvents.push(eventId);
      await scanner.save();
    }
  } else {
    scanner = await TicketScanner.create({
      organizer: req.user._id,
      scannerName,
      mobileNumber,
      email: email.toLowerCase(),
      assignedEvents: [eventId],
      scannerRole: scannerRole || undefined,
    });
  }

  // Create invitation token
  const token = crypto.randomBytes(32).toString('hex');
  const expiresInDays = parseInt(process.env.SCANNER_INVITE_EXPIRES_IN, 10) || 3;
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

  const invitation = await ScannerInvitation.create({
    scanner: scanner._id,
    organizer: req.user._id,
    event: eventId,
    token,
    status: SCANNER_INVITATION_STATUS.PENDING,
    expiresAt,
  });

  const inviteLink = `${process.env.CLIENT_URL}/scanner/activate?token=${token}`;
  await notifyScannerInvitation({
    scanner,
    eventName: event.eventName,
    inviteLink,
    expiresInLabel: `${expiresInDays} day(s)`,
  });

  return ApiResponse.created(res, 'Scanner invited successfully', { scanner, invitation: { ...invitation.toObject(), token: undefined } });
});

// GET /api/v1/organizer/scanners/list?eventId=
const listScanners = asyncHandler(async (req, res) => {
  const filter = { organizer: req.user._id };
  if (req.query.eventId) filter.assignedEvents = req.query.eventId;

  const scanners = await TicketScanner.find(filter).sort({ createdAt: -1 });
  return ApiResponse.success(res, 200, 'Scanners fetched', { scanners });
});

// PATCH /api/v1/organizer/scanners/:scannerId/revoke
const revokeScanner = asyncHandler(async (req, res) => {
  const scanner = await TicketScanner.findOne({ _id: req.params.scannerId, organizer: req.user._id });
  if (!scanner) throw ApiError.notFound('Scanner not found');

  scanner.isActive = false;
  await scanner.save();

  await ScannerInvitation.updateMany(
    { scanner: scanner._id, status: SCANNER_INVITATION_STATUS.PENDING },
    { status: SCANNER_INVITATION_STATUS.REVOKED }
  );

  return ApiResponse.success(res, 200, 'Scanner access revoked');
});

// PATCH /api/v1/organizer/scanners/:scannerId/reactivate
const reactivateScanner = asyncHandler(async (req, res) => {
  const scanner = await TicketScanner.findOne({ _id: req.params.scannerId, organizer: req.user._id });
  if (!scanner) throw ApiError.notFound('Scanner not found');

  scanner.isActive = true;
  await scanner.save();

  return ApiResponse.success(res, 200, 'Scanner access reactivated');
});

// DELETE /api/v1/organizer/scanners/:scannerId
const deleteScanner = asyncHandler(async (req, res) => {
  const scanner = await TicketScanner.findOneAndDelete({ _id: req.params.scannerId, organizer: req.user._id });
  if (!scanner) throw ApiError.notFound('Scanner not found');

  await ScannerInvitation.deleteMany({ scanner: scanner._id });
  return ApiResponse.success(res, 200, 'Scanner removed successfully');
});

module.exports = { createScanner, listScanners, revokeScanner, reactivateScanner, deleteScanner };
