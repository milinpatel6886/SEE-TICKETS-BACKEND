const logger = require('../utils/logger');

/**
 * SMS provider-agnostic interface. Plug in Twilio, MSG91, AWS SNS, etc.
 * by implementing the actual HTTP call inside the try block below.
 * Kept as a clearly isolated stub so swapping providers touches one file only.
 */
const sendSms = async ({ to, message }) => {
  try {
    if (!process.env.SMS_PROVIDER_API_KEY) {
      logger.warn(`SMS not sent (provider not configured). Would send to ${to}: ${message}`);
      return { success: false, error: 'SMS provider not configured', skipped: true };
    }

    // ---- Example integration (commented out) ----
    // const response = await axios.post('https://api.smsprovider.com/v1/send', {
    //   sender: process.env.SMS_PROVIDER_SENDER_ID,
    //   to,
    //   message,
    // }, {
    //   headers: { Authorization: `Bearer ${process.env.SMS_PROVIDER_API_KEY}` }
    // });

    logger.info(`[SMS STUB] Sent to ${to}: ${message}`);
    return { success: true };
  } catch (error) {
    logger.error(`Failed to send SMS to ${to}: ${error.message}`);
    return { success: false, error: error.message };
  }
};

module.exports = { sendSms };
