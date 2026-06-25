/* Lightweight logger wrapper. Swap with winston/pino in production if desired. */

const levels = {
  info: '\x1b[36mINFO\x1b[0m',
  warn: '\x1b[33mWARN\x1b[0m',
  error: '\x1b[31mERROR\x1b[0m',
  debug: '\x1b[90mDEBUG\x1b[0m',
};

function timestamp() {
  return new Date().toISOString();
}

const logger = {
  info: (...args) => console.log(`[${timestamp()}] [${levels.info}]`, ...args),
  warn: (...args) => console.warn(`[${timestamp()}] [${levels.warn}]`, ...args),
  error: (...args) => console.error(`[${timestamp()}] [${levels.error}]`, ...args),
  debug: (...args) => {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[${timestamp()}] [${levels.debug}]`, ...args);
    }
  },
};

module.exports = logger;
