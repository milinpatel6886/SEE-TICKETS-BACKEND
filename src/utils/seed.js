require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { User, Event, TicketCategory } = require('../models');
const { USER_ROLES, EVENT_STATUS } = require('../config/constants');
const logger = require('../utils/logger');

const seed = async () => {
  await connectDB();

  const existingAdmin = await User.findOne({ role: USER_ROLES.SUPER_ADMIN });
  if (!existingAdmin) {
    await User.create({
      name: 'Super Admin',
      email: 'admin@eventplatform.com',
      mobileNumber: '9999999999',
      password: 'ChangeMe123!',
      role: USER_ROLES.SUPER_ADMIN,
    });
    logger.info('Created super admin: admin@eventplatform.com / ChangeMe123!');
  } else {
    logger.info('Super admin already exists, skipping.');
  }

  let organizer = await User.findOne({ email: 'organizer@example.com' });
  if (!organizer) {
    organizer = await User.create({
      name: 'Demo Organizer',
      email: 'organizer@example.com',
      mobileNumber: '9876543210',
      password: 'Organizer123!',
      role: USER_ROLES.ORGANIZER,
      organizationName: 'Demo Events Pvt Ltd',
    });
    logger.info('Created demo organizer: organizer@example.com / Organizer123!');
  }

  let client = await User.findOne({ email: 'client@example.com' });
  if (!client) {
    client = await User.create({
      name: 'Demo Client',
      email: 'client@example.com',
      mobileNumber: '9123456780',
      password: 'Client1234!',
      role: USER_ROLES.CLIENT,
    });
    logger.info('Created demo client: client@example.com / Client1234!');
  }

  let event = await Event.findOne({ eventName: 'Demo Music Festival 2026' });
  if (!event) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() + 30);
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + 1);

    event = await Event.create({
      organizer: organizer._id,
      eventName: 'Demo Music Festival 2026',
      shortDescription: 'A two-day celebration of music, art, and culture.',
      fullDescription: 'Join us for an unforgettable two-day music festival featuring top artists, food stalls, art installations, and more.',
      category: 'Music Festival',
      tags: ['music', 'festival', 'live'],
      eventStartDate: startDate,
      eventEndDate: endDate,
      startTime: '16:00',
      endTime: '23:30',
      venue: {
        venueName: 'Riverside Grounds',
        fullAddress: 'SG Highway, Ahmedabad, Gujarat',
        googleMapsLink: 'https://maps.google.com/?q=Riverside+Grounds+Ahmedabad',
        city: 'Ahmedabad',
        state: 'Gujarat',
        country: 'India',
        latitude: 23.0225,
        longitude: 72.5714,
      },
      status: EVENT_STATUS.PUBLISHED,
    });

    await TicketCategory.insertMany([
      {
        event: event._id,
        categoryName: 'Early Bird',
        description: 'Limited early bird tickets at a discounted price.',
        price: 999,
        quantity: 200,
        bookingLimit: 6,
        saleStartDate: new Date(),
        saleEndDate: startDate,
        benefitsIncluded: ['General entry', 'Welcome drink'],
      },
      {
        event: event._id,
        categoryName: 'VIP',
        description: 'Premium access with exclusive lounge and front-row viewing.',
        price: 4999,
        quantity: 50,
        bookingLimit: 4,
        saleStartDate: new Date(),
        saleEndDate: startDate,
        benefitsIncluded: ['VIP lounge', 'Front-row viewing', 'Complimentary food & drinks'],
      },
      {
        event: event._id,
        categoryName: 'General Admission',
        description: 'Standard entry to the festival grounds.',
        price: 1999,
        quantity: 1000,
        bookingLimit: 10,
        saleStartDate: new Date(),
        saleEndDate: startDate,
        benefitsIncluded: ['General entry'],
      },
    ]);

    logger.info(`Created demo event: ${event.eventName} (${event._id})`);
  } else {
    logger.info('Demo event already exists, skipping.');
  }

  logger.info('Seeding complete.');
  await mongoose.connection.close();
  process.exit(0);
};

seed().catch((err) => {
  logger.error(`Seeding failed: ${err.message}`);
  process.exit(1);
});
