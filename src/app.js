// const express = require('express');
// const cors = require('cors');
// const helmet = require('helmet');
// const morgan = require('morgan');
// const compression = require('compression');
// const mongoSanitize = require('express-mongo-sanitize');
// const rateLimit = require('express-rate-limit');
// const path = require('path');

// const routes = require('./routes');
// const bookingController = require('./controllers/organizer/bookingController');
// const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
// const logger = require('./utils/logger');

// const app = express();

// app.set('trust proxy', 1);

// // ---- Security & parsing middleware ----
// app.use(helmet());

// app.use(
//   cors({
//     origin: process.env.CLIENT_URL || '*',
//     credentials: true,
//   })
// );
// app.use(compression());



const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const mongoSanitize = require('express-mongo-sanitize');
const rateLimit = require('express-rate-limit');
const path = require('path');

const routes = require('./routes');
const bookingController = require('./controllers/organizer/bookingController');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const logger = require('./utils/logger');

const app = express();

app.set('trust proxy', 1);

// ---- Security & parsing middleware ----
// app.use(helmet());

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

const allowedOrigins = [
  process.env.CLIENT_URL,
  'http://localhost:5173',
].filter(Boolean);

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`Not allowed by CORS: ${origin}`));
      }
    },
    credentials: true,
  })
);

app.use(compression());


if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('combined', { stream: { write: (msg) => logger.info(msg.trim()) } }));
}

// IMPORTANT: Razorpay webhook needs the raw request body for HMAC signature
// verification, so it must be registered BEFORE express.json(). Once parsed
// as JSON the original byte sequence is lost and signature checks would fail.
app.post(
  '/api/v1/payments/webhook',
  express.raw({ type: 'application/json' }),
  bookingController.razorpayWebhook
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(mongoSanitize());

// ---- Static file serving for uploaded media & generated PDFs ----
// app.use('/uploads', express.static(path.join(process.cwd(), process.env.UPLOAD_DIR || 'uploads')));

app.use('/uploads', (req, res, next) => {
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
}, express.static(path.join(process.cwd(), process.env.UPLOAD_DIR || 'uploads')));

// ---- Rate limiting ----
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});
app.use('/api', apiLimiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts, please try again later.' },
});
app.use('/api/v1/auth', authLimiter);

// ---- Routes ----
// Note: the webhook route above is registered separately (pre-json-parser);
// the rest of /api/v1/payments (none currently) would come through here.
app.use('/api/v1', routes);

app.get('/', (req, res) => {
  res.json({ success: true, message: 'Event Management & Ticket Scanning Platform API', version: '1.0.0' });
});

// ---- Error handling ----
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
