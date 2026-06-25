/**
 * Integration test for the Super Admin module.
 * Run with: node test/admin.test.js
 */
process.env.NODE_ENV = 'test';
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
  const { User } = require('../src/models');
  const { USER_ROLES } = require('../src/config/constants');

  // ---------- Setup: directly create a super admin (bypassing register, since self-registration as super_admin is blocked) ----------
  const admin = await User.create({
    name: 'Test Admin',
    email: 'admin@test.com',
    mobileNumber: '9000000000',
    password: 'AdminPass123!',
    role: USER_ROLES.SUPER_ADMIN,
  });

  let res = await request(app).post('/api/v1/auth/login').send({ email: 'admin@test.com', password: 'AdminPass123!' });
  assert(res.status === 200, `admin login returns 200 (got ${res.status})`);
  const adminToken = res.body.data.accessToken;

  // ---------- 1. Confirm public self-registration CANNOT create a super_admin ----------
  res = await request(app).post('/api/v1/auth/register').send({
    name: 'Sneaky User',
    email: 'sneaky@test.com',
    mobileNumber: '9000000111',
    password: 'Sneaky123!',
    role: 'super_admin',
  });
  assert(res.status === 201, 'sneaky registration still succeeds (got created as client instead)');
  assert(res.body.data.user.role === 'client', `sneaky registration was downgraded to client role (got ${res.body.data.user.role})`);

  // ---------- 2. Register an organizer and a client for testing ----------
  res = await request(app).post('/api/v1/auth/register').send({
    name: 'Org One',
    email: 'org1@test.com',
    mobileNumber: '9000000002',
    password: 'OrgPass123!',
    role: 'organizer',
    organizationName: 'Org One Events',
  });
  assert(res.status === 201, 'organizer registration succeeds');
  const org1Id = res.body.data.user._id;
  const org1Token = res.body.data.accessToken;

  res = await request(app).post('/api/v1/auth/register').send({
    name: 'Client One',
    email: 'client1@test.com',
    mobileNumber: '9000000003',
    password: 'ClientPass123!',
    role: 'client',
  });
  assert(res.status === 201, 'client registration succeeds');
  const client1Token = res.body.data.accessToken;

  // ---------- 3. Non-admin cannot access admin routes ----------
  res = await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${org1Token}`);
  assert(res.status === 403, `organizer is forbidden from admin routes (got ${res.status})`);

  res = await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${client1Token}`);
  assert(res.status === 403, `client is forbidden from admin routes (got ${res.status})`);

  // ---------- 4. Admin lists all users ----------
  res = await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${adminToken}`);
  assert(res.status === 200, `admin user listing returns 200 (got ${res.status})`);
  assert(res.body.data.users.length >= 4, `admin sees all ${res.body.data.users.length} users (admin, sneaky, org1, client1)`);
  assert(!res.body.data.users[0].password, 'password field is excluded from admin user listing');

  // ---------- 5. Admin filters users by role ----------
  res = await request(app).get('/api/v1/admin/users?role=organizer').set('Authorization', `Bearer ${adminToken}`);
  assert(res.body.data.users.every((u) => u.role === 'organizer'), 'role filter returns only organizers');

  // ---------- 6. Admin deactivates the organizer ----------
  res = await request(app)
    .patch(`/api/v1/admin/users/${org1Id}/deactivate`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ reason: 'Test deactivation' });
  assert(res.status === 200, `deactivate user returns 200 (got ${res.status})`);
  assert(res.body.data.user.isActive === false, 'organizer is now marked inactive');

  // ---------- 7. Deactivated organizer cannot log in ----------
  res = await request(app).post('/api/v1/auth/login').send({ email: 'org1@test.com', password: 'OrgPass123!' });
  assert(res.status === 403, `deactivated organizer login is forbidden (got ${res.status})`);

  // ---------- 8. Admin reactivates the organizer ----------
  res = await request(app).patch(`/api/v1/admin/users/${org1Id}/reactivate`).set('Authorization', `Bearer ${adminToken}`);
  assert(res.status === 200, 'reactivate user returns 200');
  assert(res.body.data.user.isActive === true, 'organizer is active again');

  res = await request(app).post('/api/v1/auth/login').send({ email: 'org1@test.com', password: 'OrgPass123!' });
  assert(res.status === 200, 'reactivated organizer can log in again');

  // ---------- 9. Admin cannot deactivate another super admin ----------
  const otherAdmin = await User.create({
    name: 'Other Admin',
    email: 'other-admin@test.com',
    mobileNumber: '9000000999',
    password: 'OtherAdmin123!',
    role: USER_ROLES.SUPER_ADMIN,
  });
  res = await request(app)
    .patch(`/api/v1/admin/users/${otherAdmin._id}/deactivate`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert(res.status === 403, `cannot deactivate another super admin (got ${res.status})`);

  // ---------- 10. Admin changes a client's role to organizer ----------
  const client1 = await User.findOne({ email: 'client1@test.com' });
  res = await request(app)
    .patch(`/api/v1/admin/users/${client1._id}/role`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ role: 'organizer', organizationName: 'Promoted Org' });
  assert(res.status === 200, `role change returns 200 (got ${res.status})`);
  assert(res.body.data.user.role === 'organizer', 'client role changed to organizer');
  assert(res.body.data.user.organizationName === 'Promoted Org', 'organizationName set on promotion');

  // ---------- 11. Create an event as org1, then admin manages it platform-wide ----------
  const startDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
  const endDate = new Date(startDate.getTime() + 24 * 60 * 60 * 1000);
  res = await request(app)
    .post('/api/v1/organizer/events/create')
    .set('Authorization', `Bearer ${org1Token}`)
    .send({
      eventName: 'Admin Test Concert',
      shortDescription: 'A concert for admin testing.',
      fullDescription: 'Full description of the admin test concert event.',
      category: 'Concert',
      eventStartDate: startDate.toISOString(),
      eventEndDate: endDate.toISOString(),
      startTime: '19:00',
      endTime: '22:00',
      venue: { venueName: 'Test Hall', fullAddress: '1 Test Rd', city: 'Ahmedabad', state: 'Gujarat', country: 'India' },
    });
  assert(res.status === 201, `event creation returns 201 (got ${res.status}, ${JSON.stringify(res.body)})`);
  const eventId = res.body.data.event._id;

  // ---------- 12. Admin sees the event in platform-wide listing (even though it's still draft) ----------
  res = await request(app).get('/api/v1/admin/events').set('Authorization', `Bearer ${adminToken}`);
  assert(res.status === 200, 'admin event listing returns 200');
  assert(res.body.data.events.some((e) => e._id === eventId), 'admin sees the draft event in platform-wide listing');

  // ---------- 13. Admin features the event ----------
  res = await request(app)
    .patch(`/api/v1/admin/events/${eventId}/feature`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ isFeatured: true });
  assert(res.status === 200, `feature event returns 200 (got ${res.status})`);
  assert(res.body.data.event.isFeatured === true, 'event is now featured');

  // ---------- 14. Admin force-cancels the event ----------
  res = await request(app)
    .patch(`/api/v1/admin/events/${eventId}/cancel`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ reason: 'Policy violation' });
  assert(res.status === 200, `force-cancel returns 200 (got ${res.status}, ${JSON.stringify(res.body)})`);
  assert(res.body.data.event.status === 'cancelled', 'event status is cancelled');
  assert(res.body.data.event.cancellationReason === 'Policy violation', 'cancellation reason recorded');

  // ---------- 15. Cancelling again is rejected ----------
  res = await request(app)
    .patch(`/api/v1/admin/events/${eventId}/cancel`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ reason: 'Again' });
  assert(res.status === 400, `re-cancelling already-cancelled event returns 400 (got ${res.status})`);

  // ---------- 16. Analytics overview returns sane structure ----------
  res = await request(app).get('/api/v1/admin/analytics/overview').set('Authorization', `Bearer ${adminToken}`);
  assert(res.status === 200, `analytics overview returns 200 (got ${res.status})`);
  assert(typeof res.body.data.users.total === 'number', 'analytics overview includes user totals');
  assert(typeof res.body.data.revenue.totalCaptured === 'number', 'analytics overview includes revenue totals');
  assert(res.body.data.events.cancelled >= 1, `analytics shows at least 1 cancelled event (got ${res.body.data.events.cancelled})`);

  // ---------- 17. Top organizers / top events / category breakdown all respond ----------
  res = await request(app).get('/api/v1/admin/analytics/top-organizers').set('Authorization', `Bearer ${adminToken}`);
  assert(res.status === 200, 'top-organizers returns 200');

  res = await request(app).get('/api/v1/admin/analytics/top-events').set('Authorization', `Bearer ${adminToken}`);
  assert(res.status === 200, 'top-events returns 200');

  res = await request(app).get('/api/v1/admin/analytics/category-breakdown').set('Authorization', `Bearer ${adminToken}`);
  assert(res.status === 200, 'category-breakdown returns 200');

  // ---------- 18. Notification logs route resolves correctly with /stats/summary BEFORE /:notificationId ----------
  res = await request(app).get('/api/v1/admin/notifications/stats/summary').set('Authorization', `Bearer ${adminToken}`);
  assert(res.status === 200, `notifications stats summary returns 200, not swallowed by :notificationId route (got ${res.status})`);
  assert(Array.isArray(res.body.data.byStatus), 'notification stats summary has byStatus array');

  res = await request(app).get('/api/v1/admin/notifications').set('Authorization', `Bearer ${adminToken}`);
  assert(res.status === 200, `notification listing returns 200 (got ${res.status})`);

  // ---------- 19. Bookings/payments oversight endpoints respond ----------
  res = await request(app).get('/api/v1/admin/bookings').set('Authorization', `Bearer ${adminToken}`);
  assert(res.status === 200, `admin booking listing returns 200 (got ${res.status})`);

  res = await request(app).get('/api/v1/admin/payments/summary').set('Authorization', `Bearer ${adminToken}`);
  assert(res.status === 200, `payments summary returns 200 (got ${res.status})`);
  assert(Array.isArray(res.body.data.breakdown), 'payments summary has breakdown array');

  // ---------- 20. Admin cannot permanently delete a user who owns an event ----------
  res = await request(app).delete(`/api/v1/admin/users/${org1Id}`).set('Authorization', `Bearer ${adminToken}`);
  assert(res.status === 400, `deleting a user with existing events is blocked (got ${res.status})`);

  // ---------- 21. force-delete query param allows deleting the now-cancelled event itself ----------
  res = await request(app).delete(`/api/v1/admin/events/${eventId}`).set('Authorization', `Bearer ${adminToken}`);
  // event has totalTicketsSold === 0 (no bookings were ever paid for it), so this should succeed without ?force=true
  assert(res.status === 200, `event with zero sales deletes cleanly (got ${res.status}, ${JSON.stringify(res.body)})`);

  console.log('\nALL ADMIN MODULE TESTS PASSED');

  await mongoose.connection.close();
  await mongod.stop();
  process.exit(0);
})().catch(async (err) => {
  console.error('\nADMIN TEST SUITE FAILED:', err.message);
  console.error(err.stack);
  process.exit(1);
});
