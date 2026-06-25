const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

/**
 * Generates a PDF ticket and writes it to disk. Returns the file path.
 * In production, swap the local disk write for an S3/Cloud Storage upload
 * and return the resulting public/signed URL instead.
 */
const generateTicketPdf = async ({ ticket, event, booking }) => {
  const outputDir = path.join(process.cwd(), process.env.UPLOAD_DIR || 'uploads', 'tickets');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const filePath = path.join(outputDir, `${ticket.ticketNumber}.pdf`);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: [400, 650], margin: 0 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    // Header band
    doc.rect(0, 0, 400, 90).fill('#5B2EFF');
    doc.fillColor('#FFFFFF').fontSize(20).font('Helvetica-Bold').text(event.eventName, 24, 28, {
      width: 352,
    });
    doc.fontSize(10).font('Helvetica').text(ticket.categoryName.toUpperCase(), 24, 64);

    // Body
    doc.fillColor('#111111');
    let y = 110;

    const writeRow = (label, value) => {
      doc.fontSize(9).fillColor('#888888').text(label, 24, y);
      doc.fontSize(12).fillColor('#111111').font('Helvetica-Bold').text(value || '-', 24, y + 12);
      doc.font('Helvetica');
      y += 40;
    };

    writeRow('TICKET HOLDER', ticket.holderName);
    writeRow('TICKET NUMBER', ticket.ticketNumber);
    writeRow('BOOKING ID', booking.bookingId);
    writeRow(
      'EVENT DATE',
      `${new Date(event.eventStartDate).toDateString()} - ${new Date(event.eventEndDate).toDateString()}`
    );
    writeRow('VENUE', `${event.venue.venueName}, ${event.venue.city}`);
    writeRow('TIME', `${event.startTime} - ${event.endTime}`);

    // QR Code
    if (ticket.qrCodeImage) {
      const base64Data = ticket.qrCodeImage.replace(/^data:image\/png;base64,/, '');
      const qrBuffer = Buffer.from(base64Data, 'base64');
      doc.image(qrBuffer, 100, y + 10, { width: 200, height: 200 });
      y += 230;
    }

    doc
      .fontSize(8)
      .fillColor('#999999')
      .text('Present this QR code at the venue entrance for scanning.', 24, y, { width: 352, align: 'center' });

    doc.fontSize(7).fillColor('#cccccc').text(`Security Hash: ${ticket.securityHash}`, 24, 625, {
      width: 352,
      align: 'center',
    });

    doc.end();

    stream.on('finish', () => resolve(filePath));
    stream.on('error', reject);
  });
};

module.exports = { generateTicketPdf };
