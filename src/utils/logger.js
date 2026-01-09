/* eslint-disable no-console */

const isProd = process.env.NODE_ENV === 'production';

const logger = {
  info: (message) => {
    console.log(`[INFO] ${message}`);
  },

  warn: (message) => {
    console.warn(`[WARN] ${message}`);
  },

  error: (message, err) => {
    console.error(`[ERROR] ${message}`);
    if (!isProd && err) {
      console.error(err);
    }
  }
};

module.exports = logger;
