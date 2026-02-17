const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const mongoSanitize = require('express-mongo-sanitize');
const rateLimit = require('express-rate-limit');

const routes = require('./routes/index');
const { errorHandler } = require('./middlewares/errorHandler');
const ApiError = require('./utils/ApiError');
const webhookController = require('./controllers/webhook.controller');
const { asyncHandler } = require('./middlewares/asyncHandler');
const cookieParser = require('cookie-parser');
const { auditLogger } = require('./middlewares/auditLogger');


const app = express();

// Security middleware
app.use(helmet());
app.use(cors({
  origin: [   'http://solaracare-frontend1.s3-website.us-east-2.amazonaws.com',
    'http://solaracare-frontend2.s3-website.us-east-2.amazonaws.com','http://localhost:5173', 'https://solara-care-updated.vercel.app','http://localhost:5174','https://solara-care-superadmin.vercel.app'],
  credentials: true,
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization','x-user-role']
}));

// app.post(
//   '/api/v1/payments/webhook',
//   express.raw({ type: 'application/json' }),
//   asyncHandler(webhookController.handleStripeWebhook)
// );
app.post(
  '/api/v1/payments/webhook',
  express.raw({ type: 'application/json' }),
  asyncHandler(webhookController.handleStripeWebhook.bind(webhookController))
);

// Rate limiting
// const limiter = rateLimit({
//   windowMs: 15 * 60 * 1000, // 15 minutes
//   max: 100, // limit each IP to 100 requests per windowMs
//   message: 'Too many requests from this IP'
// });
// app.use('/api/', limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use(cookieParser());
// Data sanitization against NoSQL injection
app.use(mongoSanitize());

// Compression
app.use(compression());
app.use(require('./middlewares/error.middleware'));

// Logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString()
  });
});

// app.use('/api', auditLogger);
// API routes
app.use('/api/v1', routes);

// 404 handler
app.use((req, res, next) => {
  next(new ApiError(404, `Route ${req.originalUrl} not found`));
});

// Global error handler
app.use(errorHandler);

module.exports = app;