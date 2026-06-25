const nodemailer = require('nodemailer');
const logger = require('../utils/logger');

let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;

  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  return transporter;
};

/**
 * Sends an email. Returns { success, error }.
 * Never throws — callers should not have notification failures break business logic.
 */
const sendEmail = async ({ to, subject, html, text, attachments = [] }) => {
  try {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
      logger.warn(`Email not sent (SMTP not configured). Would send to ${to}: ${subject}`);
      return { success: false, error: 'SMTP not configured', skipped: true };
    }

    const mailer = getTransporter();
    await mailer.sendMail({
      from: process.env.SMTP_FROM || 'no-reply@eventplatform.com',
      to,
      subject,
      html,
      text,
      attachments,
    });

    logger.info(`Email sent to ${to}: ${subject}`);
    return { success: true };
  } catch (error) {
    logger.error(`Failed to send email to ${to}: ${error.message}`);
    return { success: false, error: error.message };
  }
};

module.exports = { sendEmail };
