const dotenv = require('dotenv');
const http = require('http');
const logger = require('./src/utils/logger');
const connectDB = require('./src/config/database');
const app = require('./src/app');

// Load environment variables
dotenv.config();

// Server port
const PORT = process.env.PORT || 5000;

// Create HTTP server
const server = http.createServer(app);

/**
 * Start server AFTER DB connection
 */
const startServer = async () => {
  try {
    await connectDB();

    server.listen(PORT, () => {
      logger.info(`Server running on port ${PORT} in ${process.env.NODE_ENV} mode`);
    });
  } catch (error) {
    logger.error('Failed to start server', error);
    process.exit(1);
  }
};

startServer();

/**
 * Graceful shutdown
 */
const shutdown = (signal) => {
  logger.warn(`Received ${signal}. Shutting down gracefully...`);

  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });

  // Force exit after 10s
  setTimeout(() => {
    logger.error('Forcefully shutting down');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

/**
 * Handle unexpected errors
 */
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Rejection:', reason);
  shutdown('unhandledRejection');
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  shutdown('uncaughtException');
});
