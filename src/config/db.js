const mongoose = require('mongoose');
const logger = require('../utils/logger');

const connectDB = async () => {
  // Prefer common environment variable names but fall back to localhost for development
  const uri =
    process.env.MONGO_URI || process.env.MONGO_URL || process.env.MONGODB_URI ||
    `mongodb://127.0.0.1:27017/${process.env.DB_NAME || 'event_ticketing'}`;

  if (!uri || typeof uri !== 'string') {
    logger.error('MongoDB connection string is missing or invalid. Set MONGO_URI in your environment.');
    process.exit(1);
  }

  try {
    const conn = await mongoose.connect(String(uri), {
      autoIndex: process.env.NODE_ENV !== 'production',
      // Recommended mongoose options for more predictable behavior
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    });
    logger.info(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);

    mongoose.connection.on('error', (err) => {
      logger.error(`MongoDB connection error: ${err.message}`);
    });

    mongoose.connection.on('disconnected', () => {
      logger.warn('MongoDB disconnected');
    });

    return conn;
  } catch (error) {
    logger.error(`Failed to connect to MongoDB: ${error.message}`);
    logger.error('Ensure MONGO_URI is set and MongoDB is reachable. Example: mongodb://localhost:27017/event_ticketing');
    process.exit(1);
  }
};

module.exports = connectDB;
