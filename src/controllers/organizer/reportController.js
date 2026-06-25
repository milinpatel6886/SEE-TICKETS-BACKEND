const ExcelJS = require('exceljs');
const { Parser: CsvParser } = require('json2csv');
const PDFDocument = require('pdfkit');
const { Event, Ticket, TicketCategory, ScanLog, TicketScanner } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { USER_ROLES, ENTRY_STATUS } = require('../../config/constants');

const ensureOwnership = async (eventId, user) => {
  const event = await Event.findById(eventId);
  if (!event) throw ApiError.notFound('Event not found');
  if (user.role !== USER_ROLES.SUPER_ADMIN && event.organizer.toString() !== user._id.toString()) {
    throw ApiError.forbidden('You do not have access to this event');
  }
  return event;
};

/**
 * Builds the attendance report: total sold, total entries, remaining guests.
 */
const buildAttendanceReport = async (eventId) => {
  const totalSold = await Ticket.countDocuments({ event: eventId, status: { $ne: 'cancelled' } });
  const totalEntries = await ScanLog.countDocuments({ event: eventId, entryStatus: ENTRY_STATUS.VALID });
  return {
    totalTicketsSold: totalSold,
    totalEntries,
    remainingGuests: Math.max(totalSold - totalEntries, 0),
  };
};

/**
 * Builds the entry timeline report, bucketed by hour: [{ hour, entries, cumulativeEntries }]
 */
const buildEntryTimelineReport = async (eventId) => {
  const logs = await ScanLog.aggregate([
    { $match: { event: new (require('mongoose').Types.ObjectId)(eventId), entryStatus: ENTRY_STATUS.VALID } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d %H:00', date: '$scanTime' } },
        entries: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  let cumulative = 0;
  return logs.map((l) => {
    cumulative += l.entries;
    return { hour: l._id, entries: l.entries, cumulativeEntries: cumulative };
  });
};

/**
 * Builds the scanner performance report: per-scanner totals.
 */
const buildScannerPerformanceReport = async (eventId) => {
  const scanners = await TicketScanner.find({ assignedEvents: eventId });

  const results = await Promise.all(
    scanners.map(async (scanner) => {
      const [totalScans, successfulScans, failedScans] = await Promise.all([
        ScanLog.countDocuments({ event: eventId, scanner: scanner._id }),
        ScanLog.countDocuments({ event: eventId, scanner: scanner._id, entryStatus: ENTRY_STATUS.VALID }),
        ScanLog.countDocuments({ event: eventId, scanner: scanner._id, entryStatus: { $ne: ENTRY_STATUS.VALID } }),
      ]);
      return {
        scannerName: scanner.scannerName,
        scannerEmail: scanner.email,
        totalScans,
        successfulScans,
        failedScans,
      };
    })
  );

  return results;
};

/**
 * Builds the ticket category report: per-category sold/entries/revenue.
 */
const buildTicketCategoryReport = async (eventId) => {
  const categories = await TicketCategory.find({ event: eventId });

  const results = await Promise.all(
    categories.map(async (category) => {
      const entries = await Ticket.countDocuments({
        ticketCategory: category._id,
        status: 'used',
      });
      return {
        categoryName: category.categoryName,
        ticketsSold: category.quantitySold,
        entries,
        revenue: category.quantitySold * category.price,
      };
    })
  );

  return results;
};

// GET /api/v1/organizer/events/:eventId/reports/attendance
const getAttendanceReport = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);
  const report = await buildAttendanceReport(req.params.eventId);
  return ApiResponse.success(res, 200, 'Attendance report fetched', { report });
});

// GET /api/v1/organizer/events/:eventId/reports/entry-timeline
const getEntryTimelineReport = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);
  const report = await buildEntryTimelineReport(req.params.eventId);
  return ApiResponse.success(res, 200, 'Entry timeline report fetched', { report });
});

// GET /api/v1/organizer/events/:eventId/reports/scanner-performance
const getScannerPerformanceReport = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);
  const report = await buildScannerPerformanceReport(req.params.eventId);
  return ApiResponse.success(res, 200, 'Scanner performance report fetched', { report });
});

// GET /api/v1/organizer/events/:eventId/reports/ticket-category
const getTicketCategoryReport = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);
  const report = await buildTicketCategoryReport(req.params.eventId);
  return ApiResponse.success(res, 200, 'Ticket category report fetched', { report });
});

// GET /api/v1/organizer/events/:eventId/reports/full
const getFullReport = asyncHandler(async (req, res) => {
  const event = await ensureOwnership(req.params.eventId, req.user);
  const [attendance, timeline, scannerPerformance, categoryReport] = await Promise.all([
    buildAttendanceReport(req.params.eventId),
    buildEntryTimelineReport(req.params.eventId),
    buildScannerPerformanceReport(req.params.eventId),
    buildTicketCategoryReport(req.params.eventId),
  ]);

  return ApiResponse.success(res, 200, 'Full report fetched', {
    event: { eventName: event.eventName, eventStartDate: event.eventStartDate, eventEndDate: event.eventEndDate },
    attendance,
    timeline,
    scannerPerformance,
    categoryReport,
  });
});

/**
 * GET /api/v1/organizer/events/:eventId/reports/export?format=pdf|excel|csv&type=attendance|timeline|scanner|category|full
 */
const exportReport = asyncHandler(async (req, res) => {
  const event = await ensureOwnership(req.params.eventId, req.user);
  const { format = 'csv', type = 'full' } = req.query;

  const [attendance, timeline, scannerPerformance, categoryReport] = await Promise.all([
    buildAttendanceReport(req.params.eventId),
    buildEntryTimelineReport(req.params.eventId),
    buildScannerPerformanceReport(req.params.eventId),
    buildTicketCategoryReport(req.params.eventId),
  ]);

  const reportData = { attendance, timeline, scannerPerformance, categoryReport };

  if (format === 'csv') {
    return exportCsv(res, event, type, reportData);
  }
  if (format === 'excel') {
    return exportExcel(res, event, type, reportData);
  }
  if (format === 'pdf') {
    return exportPdf(res, event, type, reportData);
  }
  throw ApiError.badRequest('Unsupported format. Use pdf, excel, or csv.');
});

const pickRowsForType = (type, data) => {
  switch (type) {
    case 'attendance':
      return [data.attendance];
    case 'timeline':
      return data.timeline;
    case 'scanner':
      return data.scannerPerformance;
    case 'category':
      return data.categoryReport;
    default:
      return null; // full — handled specially per format
  }
};

const exportCsv = (res, event, type, data) => {
  const rows = pickRowsForType(type, data);
  const filename = `${event.slug}-${type}-report.csv`;

  if (rows) {
    const parser = new CsvParser();
    const csv = parser.parse(rows);
    res.header('Content-Type', 'text/csv');
    res.attachment(filename);
    return res.send(csv);
  }

  // full report: concatenate sections
  let csv = `Event,${event.eventName}\n\n`;
  csv += 'ATTENDANCE\n' + new CsvParser().parse([data.attendance]) + '\n\n';
  csv += 'ENTRY TIMELINE\n' + (data.timeline.length ? new CsvParser().parse(data.timeline) : 'No data') + '\n\n';
  csv += 'SCANNER PERFORMANCE\n' + (data.scannerPerformance.length ? new CsvParser().parse(data.scannerPerformance) : 'No data') + '\n\n';
  csv += 'TICKET CATEGORY\n' + (data.categoryReport.length ? new CsvParser().parse(data.categoryReport) : 'No data');

  res.header('Content-Type', 'text/csv');
  res.attachment(filename);
  return res.send(csv);
};

const exportExcel = async (res, event, type, data) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Event Ticketing Platform';

  const addSheet = (name, rows) => {
    if (!rows || !rows.length) return;
    const sheet = workbook.addWorksheet(name);
    sheet.columns = Object.keys(rows[0]).map((key) => ({ header: key, key, width: 22 }));
    sheet.addRows(rows);
    sheet.getRow(1).font = { bold: true };
  };

  if (type === 'full') {
    addSheet('Attendance', [data.attendance]);
    addSheet('Entry Timeline', data.timeline);
    addSheet('Scanner Performance', data.scannerPerformance);
    addSheet('Ticket Category', data.categoryReport);
  } else {
    const rows = pickRowsForType(type, data);
    addSheet(type, rows);
  }

  res.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.attachment(`${event.slug}-${type}-report.xlsx`);
  await workbook.xlsx.write(res);
  return res.end();
};

const exportPdf = (res, event, type, data) => {
  res.header('Content-Type', 'application/pdf');
  res.attachment(`${event.slug}-${type}-report.pdf`);

  const doc = new PDFDocument({ margin: 40 });
  doc.pipe(res);

  doc.fontSize(18).font('Helvetica-Bold').text(`${event.eventName} — Report`, { align: 'left' });
  doc.fontSize(10).font('Helvetica').fillColor('#666').text(new Date().toDateString());
  doc.moveDown();

  const renderTable = (title, rows) => {
    if (!rows || !rows.length) return;
    doc.fontSize(13).fillColor('#000').font('Helvetica-Bold').text(title);
    doc.moveDown(0.3);
    const keys = Object.keys(rows[0]);
    doc.fontSize(9).font('Helvetica-Bold').text(keys.join('   |   '));
    doc.font('Helvetica');
    rows.forEach((row) => {
      doc.text(keys.map((k) => `${row[k]}`).join('   |   '));
    });
    doc.moveDown();
  };

  if (type === 'full' || type === 'attendance') renderTable('Attendance', [data.attendance]);
  if (type === 'full' || type === 'timeline') renderTable('Entry Timeline', data.timeline);
  if (type === 'full' || type === 'scanner') renderTable('Scanner Performance', data.scannerPerformance);
  if (type === 'full' || type === 'category') renderTable('Ticket Category', data.categoryReport);

  doc.end();
};

module.exports = {
  getAttendanceReport,
  getEntryTimelineReport,
  getScannerPerformanceReport,
  getTicketCategoryReport,
  getFullReport,
  exportReport,
};
