/**
 * Standalone integration test (not wired into npm test / CI) used to verify
 * the full request lifecycle against a real in-memory MongoDB instance:
 * register organizer -> create event -> add ticket category -> publish ->
 * register client -> initiate booking -> mock-verify payment -> ticket issued
 * with QR -> scanner created & activated -> scan-ticket marks entry ->
 * re-scan correctly rejected as already used -> reports reflect the entry.
 *
 * Run with: node test/integration.test.js
 */
const path = require('path');
process.env.NODE_ENV = 'test';
process.env.MONGO_URI = 'will-be-overridden';
process.env.JWT_SECRET = 'test_secret_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
process.env.SCANNER_INVITE_SECRET = 'test';
process.env.SCANNER_INVITE_EXPIRES_IN = '3';
process.env.RAZORPAY_KEY_ID = 'rzp_test_dummy';
process.env.RAZORPAY_KEY_SECRET = 'dummy_secret_key';
process.env.RAZORPAY_WEBHOOK_SECRET = 'dummy_webhook_secret';
process.env.QR_SECURITY_SALT = 'test_salt';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.UPLOAD_DIR = 'uploads';

const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const request = require('supertest');
const crypto = require('crypto');

const assert = (cond, msg) => {
  if (!cond) {
    console.error(`FAIL: ${msg}`);
    process.exitCode = 1;
    throw new Error(`Assertion failed: ${msg}`);
  }
  console.log(`PASS: ${msg}`);
};

(async () => {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongod.getUri();

  await mongoose.connect(process.env.MONGO_URI);
  const app = require('../src/app');

  // ---------- 1. Register organizer ----------
  let res = await request(app).post('/api/v1/auth/register').send({
    name: 'Test Organizer',
    email: 'organizer@test.com',
    mobileNumber: '9000000001',
    password: 'Organizer123!',
    role: 'organizer',
    organizationName: 'Test Events Co',
  });
  assert(res.status === 201, `organizer registration returns 201 (got ${res.status}, ${JSON.stringify(res.body)})`);
  const organizerToken = res.body.data.accessToken;
  assert(!!organizerToken, 'organizer access token returned');

  // ---------- 2. Register client ----------
  res = await request(app).post('/api/v1/auth/register').send({
    name: 'Test Client',
    email: 'client@test.com',
    mobileNumber: '9000000002',
    password: 'Client1234!',
    role: 'client',
  });
  assert(res.status === 201, `client registration returns 201 (got ${res.status})`);
  const clientToken = res.body.data.accessToken;

  // ---------- 3. Create event ----------
  const startDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
  const endDate = new Date(startDate.getTime() + 24 * 60 * 60 * 1000);

  res = await request(app)
    .post('/api/v1/organizer/events/create')
    .set('Authorization', `Bearer ${organizerToken}`)
    .send({
      eventName: 'Integration Test Fest',
      shortDescription: 'A festival for testing purposes.',
      fullDescription: 'Full description of the integration test festival event.',
      category: 'Music',
      tags: ['test'],
      eventStartDate: startDate.toISOString(),
      eventEndDate: endDate.toISOString(),
      startTime: '18:00',
      endTime: '23:00',
      venue: {
        venueName: 'Test Grounds',
        fullAddress: '123 Test Street',
        city: 'Ahmedabad',
        state: 'Gujarat',
        country: 'India',
      },
    });
  assert(res.status === 201, `event creation returns 201 (got ${res.status}, ${JSON.stringify(res.body)})`);
  const eventId = res.body.data.event._id;
  assert(res.body.data.event.slug === 'integration-test-fest', `event slug auto-generated correctly (got ${res.body.data.event.slug})`);

  // ---------- 4. Add ticket category ----------
  res = await request(app)
    .post(`/api/v1/organizer/events/${eventId}/ticket-categories`)
    .set('Authorization', `Bearer ${organizerToken}`)
    .send({
      categoryName: 'General Admission',
      price: 500,
      quantity: 10,
      bookingLimit: 5,
      saleStartDate: new Date().toISOString(),
      saleEndDate: startDate.toISOString(),
    });
  assert(res.status === 201, `ticket category creation returns 201 (got ${res.status}, ${JSON.stringify(res.body)})`);
  const categoryId = res.body.data.category._id;

  // ---------- 5. Publish event ----------
  res = await request(app)
    .patch(`/api/v1/organizer/events/publish/${eventId}`)
    .set('Authorization', `Bearer ${organizerToken}`);
  assert(res.status === 200, `event publish returns 200 (got ${res.status}, ${JSON.stringify(res.body)})`);
  assert(res.body.data.event.status === 'published', 'event status is published');

  // ---------- 6. Public listing shows the event ----------
  res = await request(app).get('/api/v1/events');
  assert(res.status === 200, 'public event listing returns 200');
  assert(res.body.data.events.some((e) => e._id === eventId), 'published event appears in public listing');

  // ---------- 7. Client initiates booking ----------
  res = await request(app)
    .post('/api/v1/client/bookings/initiate')
    .set('Authorization', `Bearer ${clientToken}`)
    .send({
      eventId,
      items: [{ ticketCategoryId: categoryId, quantity: 2 }],
    });
  assert(res.status === 201, `booking initiation returns 201 (got ${res.status}, ${JSON.stringify(res.body)})`);
  const bookingId = res.body.data.booking.bookingId;
  const razorpayOrderId = res.body.data.razorpayOrder ? res.body.data.razorpayOrder.id : res.body.data.booking.razorpayOrderId;
  assert(!!bookingId, 'booking ID generated');

  // ---------- 8. Mock-verify payment (bypassing real Razorpay network call) ----------
  // We directly construct a valid HMAC signature the same way Razorpay would,
  // using our test RAZORPAY_KEY_SECRET, and patch the booking's stored order ID
  // to match (since real Razorpay order creation isn't reachable in this sandbox).
  const Booking = require('../src/models/Booking');
  const bookingDoc = await Booking.findOne({ bookingId });
  const fakeOrderId = 'order_fake_test_123';
  bookingDoc.razorpayOrderId = fakeOrderId;
  await bookingDoc.save();

  const fakePaymentId = 'pay_fake_test_456';
  const signature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${fakeOrderId}|${fakePaymentId}`)
    .digest('hex');

  res = await request(app)
    .post('/api/v1/client/bookings/verify-payment')
    .set('Authorization', `Bearer ${clientToken}`)
    .send({
      bookingId,
      razorpay_order_id: fakeOrderId,
      razorpay_payment_id: fakePaymentId,
      razorpay_signature: signature,
    });
  assert(res.status === 200, `payment verification returns 200 (got ${res.status}, ${JSON.stringify(res.body)})`);
  assert(res.body.data.booking.status === 'paid', 'booking status is paid');
  assert(res.body.data.tickets.length === 2, `2 tickets issued (got ${res.body.data.tickets.length})`);
  assert(!!res.body.data.tickets[0].qrCodeData, 'issued ticket has QR data');
  assert(!!res.body.data.tickets[0].securityHash, 'issued ticket has security hash');

  // ---------- 9. Client sees tickets in My Tickets ----------
  res = await request(app)
    .get('/api/v1/client/my-tickets')
    .set('Authorization', `Bearer ${clientToken}`);
  assert(res.status === 200, 'my-tickets returns 200');
  assert(res.body.data.tickets.length === 2, 'client sees 2 tickets in My Tickets');
  const ticketToScan = res.body.data.tickets[0];
  assert(ticketToScan.status === 'upcoming', 'ticket status is upcoming before scanning');

  // ---------- 10. Organizer creates & invites a scanner ----------
  res = await request(app)
    .post('/api/v1/organizer/scanners/create')
    .set('Authorization', `Bearer ${organizerToken}`)
    .send({
      scannerName: 'Gate Staff One',
      mobileNumber: '9000000099',
      email: 'scanner@test.com',
      eventId,
    });
  assert(res.status === 201, `scanner creation returns 201 (got ${res.status}, ${JSON.stringify(res.body)})`);

  // Fetch the raw invitation token directly from DB (email delivery is stubbed in this sandbox)
  const ScannerInvitation = require('../src/models/ScannerInvitation');
  const invitation = await ScannerInvitation.findOne({}).sort({ createdAt: -1 });
  assert(!!invitation, 'scanner invitation record created');

  // ---------- 11. Scanner activates account ----------
  res = await request(app).post('/api/v1/scanner/activate').send({
    token: invitation.token,
    password: 'ScannerPass123!',
  });
  assert(res.status === 200, `scanner activation returns 200 (got ${res.status}, ${JSON.stringify(res.body)})`);
  const scannerToken = res.body.data.accessToken;
  assert(!!scannerToken, 'scanner access token returned after activation');

  // ---------- 12. Scanner scans the valid ticket (first time = success) ----------
  res = await request(app)
    .post('/api/v1/scanner/scan-ticket')
    .set('Authorization', `Bearer ${scannerToken}`)
    .send({ qrData: ticketToScan.qrCodeData, eventId, gateName: 'Main Gate' });
  assert(res.status === 200, `first scan returns 200 (got ${res.status}, ${JSON.stringify(res.body)})`);
  assert(res.body.data.result === 'valid', `first scan result is valid (got ${res.body.data.result})`);

  // ---------- 13. Re-scanning the same ticket is rejected as already used ----------
  res = await request(app)
    .post('/api/v1/scanner/scan-ticket')
    .set('Authorization', `Bearer ${scannerToken}`)
    .send({ qrData: ticketToScan.qrCodeData, eventId, gateName: 'Main Gate' });
  assert(res.status === 200, 'second scan request returns 200 (validation result, not HTTP error)');
  assert(res.body.data.result === 'invalid', 'second scan result is invalid');
  assert(res.body.data.reason === 'Already Used Ticket', `second scan reason is "Already Used Ticket" (got "${res.body.data.reason}")`);

  // ---------- 14. Tampered QR is rejected ----------
  const tamperedQr = ticketToScan.qrCodeData.replace(/"t":"[^"]+"/, '"t":"TKT-FORGED123"');
  res = await request(app)
    .post('/api/v1/scanner/scan-ticket')
    .set('Authorization', `Bearer ${scannerToken}`)
    .send({ qrData: tamperedQr, eventId, gateName: 'Main Gate' });
  assert(res.body.data.result === 'invalid', 'tampered QR rejected as invalid');
  assert(res.body.data.reason === 'Invalid QR Code', `tampered QR reason is "Invalid QR Code" (got "${res.body.data.reason}")`);

  // ---------- 15. Attendance report reflects 1 entry ----------
  res = await request(app)
    .get(`/api/v1/organizer/events/${eventId}/reports/attendance`)
    .set('Authorization', `Bearer ${organizerToken}`);
  assert(res.status === 200, 'attendance report returns 200');
  assert(res.body.data.report.totalEntries === 1, `attendance report shows 1 entry (got ${res.body.data.report.totalEntries})`);
  assert(res.body.data.report.totalTicketsSold === 2, `attendance report shows 2 tickets sold (got ${res.body.data.report.totalTicketsSold})`);

  // ---------- 16. Scanner performance report reflects scans ----------
  res = await request(app)
    .get(`/api/v1/organizer/events/${eventId}/reports/scanner-performance`)
    .set('Authorization', `Bearer ${organizerToken}`);
  assert(res.status === 200, 'scanner performance report returns 200');
  const perf = res.body.data.report[0];
  assert(perf.totalScans === 3, `scanner performance shows 3 total scans (got ${perf.totalScans})`);
  assert(perf.successfulScans === 1, `scanner performance shows 1 successful scan (got ${perf.successfulScans})`);
  assert(perf.failedScans === 2, `scanner performance shows 2 failed scans (got ${perf.failedScans})`);

  // ---------- 17. Ticket category report reflects sales/entries ----------
  res = await request(app)
    .get(`/api/v1/organizer/events/${eventId}/reports/ticket-category`)
    .set('Authorization', `Bearer ${organizerToken}`);
  const catReport = res.body.data.report[0];
  assert(catReport.ticketsSold === 2, `category report shows 2 tickets sold (got ${catReport.ticketsSold})`);
  assert(catReport.entries === 1, `category report shows 1 entry (got ${catReport.entries})`);
  assert(catReport.revenue === 1000, `category report shows revenue 1000 (got ${catReport.revenue})`);

  // ---------- 18. Overselling protection: try to book more than remaining stock ----------
  res = await request(app)
    .post('/api/v1/client/bookings/initiate')
    .set('Authorization', `Bearer ${clientToken}`)
    .send({ eventId, items: [{ ticketCategoryId: categoryId, quantity: 50 }] });
  assert(res.status === 400, `overbooking attempt rejected with 400 (got ${res.status})`);

  // ---------- 19. CSV export of full report works ----------
  res = await request(app)
    .get(`/api/v1/organizer/events/${eventId}/reports/export?format=csv&type=full`)
    .set('Authorization', `Bearer ${organizerToken}`);
  assert(res.status === 200, `CSV export returns 200 (got ${res.status})`);
  assert(res.text.includes('ATTENDANCE'), 'CSV export contains ATTENDANCE section');

  console.log('\\nALL INTEGRATION TESTS PASSED');

  await mongoose.connection.close();
  await mongod.stop();
  process.exit(0);
})().catch(async (err) => {
  console.error('\\nINTEGRATION TEST SUITE FAILED:', err.message);
  console.error(err.stack);
  process.exit(1);
});
