const { ScannerInvitation, TicketScanner, Ticket, ScanLog, Event } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { generateAccessToken } = require('../../utils/tokenUtils');
const { verifyQrIntegrity } = require('../../utils/qrUtils');
const { SCANNER_INVITATION_STATUS, TICKET_STATUS, ENTRY_STATUS } = require('../../config/constants');

const issueScannerToken = (scanner) => {
  const payload = { id: scanner._id.toString(), type: 'scanner' };
  return generateAccessToken(payload);
};

/**
 * GET /api/v1/scanner/invitation/:token
 * Lets the activation page show event/scanner info before the scanner sets a password.
 */
const getInvitationDetails = asyncHandler(async (req, res) => {
  const invitation = await ScannerInvitation.findOne({ token: req.params.token }).populate('scanner').populate('event', 'eventName eventStartDate venue');
  if (!invitation) throw ApiError.notFound('Invitation not found');

  if (invitation.status !== SCANNER_INVITATION_STATUS.PENDING) {
    throw ApiError.badRequest(`This invitation is ${invitation.status}`);
  }
  if (invitation.expiresAt < new Date()) {
    invitation.status = SCANNER_INVITATION_STATUS.EXPIRED;
    await invitation.save();
    throw ApiError.badRequest('This invitation has expired. Please request a new one.');
  }

  return ApiResponse.success(res, 200, 'Invitation details fetched', {
    scannerName: invitation.scanner.scannerName,
    email: invitation.scanner.email,
    eventName: invitation.event.eventName,
    eventStartDate: invitation.event.eventStartDate,
  });
});

/**
 * POST /api/v1/scanner/activate
 * Body: { token, password }
 * Scanner sets their password and the account becomes usable.
 */
const activateScanner = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  if (!password || password.length < 8) throw ApiError.badRequest('Password must be at least 8 characters');

  const invitation = await ScannerInvitation.findOne({ token });
  if (!invitation) throw ApiError.notFound('Invitation not found');
  if (invitation.status !== SCANNER_INVITATION_STATUS.PENDING) {
    throw ApiError.badRequest(`This invitation is ${invitation.status}`);
  }
  if (invitation.expiresAt < new Date()) {
    invitation.status = SCANNER_INVITATION_STATUS.EXPIRED;
    await invitation.save();
    throw ApiError.badRequest('This invitation has expired. Please request a new one.');
  }

  const scanner = await TicketScanner.findById(invitation.scanner);
  if (!scanner) throw ApiError.notFound('Scanner account not found');

  scanner.password = password;
  scanner.isActivated = true;
  await scanner.save();

  invitation.status = SCANNER_INVITATION_STATUS.ACCEPTED;
  invitation.acceptedAt = new Date();
  await invitation.save();

  const accessToken = issueScannerToken(scanner);
  return ApiResponse.success(res, 200, 'Scanner account activated successfully', {
    scanner: { id: scanner._id, name: scanner.scannerName, email: scanner.email },
    accessToken,
  });
});

/**
 * POST /api/v1/scanner/login
 * Body: { email, password }
 */
const scannerLogin = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const scanner = await TicketScanner.findOne({ email: email.toLowerCase(), isActivated: true }).select('+password');
  if (!scanner || !(await scanner.comparePassword(password))) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  if (!scanner.isActive) throw ApiError.forbidden('Your scanner access has been revoked');

  scanner.lastLoginAt = new Date();
  await scanner.save();

  const accessToken = issueScannerToken(scanner);
  return ApiResponse.success(res, 200, 'Login successful', {
    scanner: { id: scanner._id, name: scanner.scannerName, email: scanner.email, assignedEvents: scanner.assignedEvents },
    accessToken,
  });
});

/**
 * Core validation logic shared by validate-ticket (dry-run) and scan-ticket (marks entry).
 * Returns { entryStatus, ticket } where ticket may be null for unparseable/forged QR.
 */
const resolveTicketFromQr = async (qrRawString, eventId) => {
  const integrity = verifyQrIntegrity(qrRawString);
  if (!integrity.valid) {
    return { entryStatus: ENTRY_STATUS.INVALID_QR, ticket: null };
  }

  const ticket = await Ticket.findOne({ ticketNumber: integrity.data.ticketNumber }).populate('event');
  if (!ticket) {
    return { entryStatus: ENTRY_STATUS.INVALID_QR, ticket: null };
  }

  if (eventId && ticket.event._id.toString() !== eventId.toString()) {
    return { entryStatus: ENTRY_STATUS.WRONG_EVENT, ticket };
  }

  if (ticket.status === TICKET_STATUS.CANCELLED) {
    return { entryStatus: ENTRY_STATUS.CANCELLED_TICKET, ticket };
  }
  if (ticket.status === TICKET_STATUS.EXPIRED) {
    return { entryStatus: ENTRY_STATUS.EXPIRED_TICKET, ticket };
  }
  if (ticket.status === TICKET_STATUS.USED) {
    return { entryStatus: ENTRY_STATUS.ALREADY_USED, ticket };
  }

  return { entryStatus: ENTRY_STATUS.VALID, ticket };
};

/**
 * Searches a ticket manually by ticket number or booking ID (no QR needed).
 */
const resolveTicketManually = async (query, eventId) => {
  const ticket = await Ticket.findOne({
    $or: [{ ticketNumber: query }, { bookingId: query }],
  }).populate('event');

  if (!ticket) return { entryStatus: ENTRY_STATUS.INVALID_QR, ticket: null };
  if (eventId && ticket.event._id.toString() !== eventId.toString()) {
    return { entryStatus: ENTRY_STATUS.WRONG_EVENT, ticket };
  }
  if (ticket.status === TICKET_STATUS.CANCELLED) return { entryStatus: ENTRY_STATUS.CANCELLED_TICKET, ticket };
  if (ticket.status === TICKET_STATUS.EXPIRED) return { entryStatus: ENTRY_STATUS.EXPIRED_TICKET, ticket };
  if (ticket.status === TICKET_STATUS.USED) return { entryStatus: ENTRY_STATUS.ALREADY_USED, ticket };
  return { entryStatus: ENTRY_STATUS.VALID, ticket };
};

const buildValidationResponse = (entryStatus, ticket) => {
  if (entryStatus === ENTRY_STATUS.VALID) {
    return {
      result: 'valid',
      ticket: {
        ticketNumber: ticket.ticketNumber,
        customerName: ticket.holderName,
        email: ticket.holderEmail,
        mobile: ticket.holderMobile,
        ticketCategory: ticket.categoryName,
        bookingId: ticket.bookingId,
        entryTime: new Date(),
      },
    };
  }

  const reasonMap = {
    [ENTRY_STATUS.INVALID_QR]: 'Invalid QR Code',
    [ENTRY_STATUS.EXPIRED_TICKET]: 'Expired Ticket',
    [ENTRY_STATUS.ALREADY_USED]: 'Already Used Ticket',
    [ENTRY_STATUS.CANCELLED_TICKET]: 'Cancelled Ticket',
    [ENTRY_STATUS.WRONG_EVENT]: 'Ticket is for a different event',
  };

  return {
    result: 'invalid',
    reason: reasonMap[entryStatus] || 'Invalid Ticket',
    ticket: ticket
      ? {
          ticketNumber: ticket.ticketNumber,
          customerName: ticket.holderName,
          ticketCategory: ticket.categoryName,
          status: ticket.status,
        }
      : null,
  };
};

const recordScanLog = async ({ eventId, ticket, scanner, entryStatus, req }) => {
  await ScanLog.create({
    event: eventId,
    ticket: ticket ? ticket._id : null,
    ticketNumber: ticket ? ticket.ticketNumber : null,
    customerName: ticket ? ticket.holderName : null,
    scanner: scanner._id,
    scannerName: scanner.scannerName,
    entryStatus,
    deviceInfo: {
      userAgent: req.headers['user-agent'] || null,
      platform: req.body.platform || null,
      ip: req.ip,
    },
    location: {
      latitude: req.body.latitude || null,
      longitude: req.body.longitude || null,
      gateName: req.body.gateName || null,
    },
  });

  scanner.totalScans += 1;
  if (entryStatus === ENTRY_STATUS.VALID) {
    scanner.successfulScans += 1;
  } else {
    scanner.failedScans += 1;
  }
  await scanner.save();
};

/**
 * POST /api/v1/scanner/validate-ticket
 * Body: { qrData, eventId, manualQuery }
 * Dry-run validation — does NOT mark the ticket as used. Useful for a
 * "preview" step in the scanner UI before confirming entry.
 */
const validateTicket = asyncHandler(async (req, res) => {
  const { qrData, eventId, manualQuery } = req.body;
  if (!qrData && !manualQuery) throw ApiError.badRequest('qrData or manualQuery is required');

  const { entryStatus, ticket } = qrData
    ? await resolveTicketFromQr(qrData, eventId)
    : await resolveTicketManually(manualQuery, eventId);

  const response = buildValidationResponse(entryStatus, ticket);
  return ApiResponse.success(res, 200, 'Ticket validated', response);
});

/**
 * POST /api/v1/scanner/scan-ticket
 * Body: { qrData, eventId, manualQuery, gateName, latitude, longitude, platform }
 * Performs validation AND marks the ticket as used + writes a ScanLog entry.
 * This is the authoritative entry-marking endpoint.
 */
const scanTicket = asyncHandler(async (req, res) => {
  const { qrData, eventId, manualQuery } = req.body;
  if (!qrData && !manualQuery) throw ApiError.badRequest('qrData or manualQuery is required');
  if (!eventId) throw ApiError.badRequest('eventId is required');

  if (!req.scanner.assignedEvents.some((e) => e.toString() === eventId.toString())) {
    throw ApiError.forbidden('You are not authorized to scan tickets for this event');
  }

  const { entryStatus, ticket } = qrData
    ? await resolveTicketFromQr(qrData, eventId)
    : await resolveTicketManually(manualQuery, eventId);

  if (entryStatus === ENTRY_STATUS.VALID) {
    ticket.status = TICKET_STATUS.USED;
    ticket.usedAt = new Date();
    await ticket.save();
  }

  await recordScanLog({ eventId, ticket, scanner: req.scanner, entryStatus, req });

  const response = buildValidationResponse(entryStatus, ticket);
  return ApiResponse.success(res, 200, entryStatus === ENTRY_STATUS.VALID ? 'Entry marked successfully' : 'Ticket validation failed', response);
});

/**
 * GET /api/v1/scanner/my-events
 * Lists events assigned to the logged-in scanner.
 */
const listAssignedEvents = asyncHandler(async (req, res) => {
  const events = await Event.find({ _id: { $in: req.scanner.assignedEvents } }).select(
    'eventName eventStartDate eventEndDate venue status media.heroBannerImage'
  );
  return ApiResponse.success(res, 200, 'Assigned events fetched', { events });
});

/**
 * GET /api/v1/scanner/entry-logs?eventId=
 * Scanner's own scan history for an event.
 */
const getMyEntryLogs = asyncHandler(async (req, res) => {
  const filter = { scanner: req.scanner._id };
  if (req.query.eventId) filter.event = req.query.eventId;

  const logs = await ScanLog.find(filter).sort({ scanTime: -1 }).limit(200);
  return ApiResponse.success(res, 200, 'Entry logs fetched', { logs });
});

module.exports = {
  getInvitationDetails,
  activateScanner,
  scannerLogin,
  validateTicket,
  scanTicket,
  listAssignedEvents,
  getMyEntryLogs,
};
