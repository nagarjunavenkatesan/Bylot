const nodemailer = require("nodemailer");
const env = require("../config/env");
const { CircuitBreaker, CircuitBreakerOpenError, registerBreaker } = require("../utils/circuitBreaker");

const emailBreaker = registerBreaker(
  new CircuitBreaker("smtp_email", {
    timeoutMs: Number(process.env.SMTP_TIMEOUT_MS || 8000),
    failureThreshold: Number(process.env.SMTP_CIRCUIT_THRESHOLD || 3),
    resetTimeoutMs: Number(process.env.SMTP_CIRCUIT_RESET_MS || 30000)
  })
);

function createTransporter() {
  if (!env.mail.host || !env.mail.user) return null;
  return nodemailer.createTransport({
    host: env.mail.host,
    port: env.mail.port,
    secure: env.mail.secure,
    connectionTimeout: Number(process.env.SMTP_CONNECT_TIMEOUT_MS || 5000),
    greetingTimeout: Number(process.env.SMTP_GREETING_TIMEOUT_MS || 5000),
    socketTimeout: Number(process.env.SMTP_SOCKET_TIMEOUT_MS || 10000),
    auth: {
      user: env.mail.user,
      pass: env.mail.pass
    }
  });
}

async function sendWithCircuitBreaker(mailOptions, extraFallbackFields = {}) {
  const transporter = createTransporter();
  if (!transporter) {
    return { delivered: false, ...extraFallbackFields };
  }

  return emailBreaker.execute(
    async () => {
      await transporter.sendMail(mailOptions);
      return { delivered: true };
    },
    (err) => {
      if (!(err instanceof CircuitBreakerOpenError)) {
        console.error("[EMAIL ERROR] Delivery failed via circuit breaker:", err.message);
      }
      return {
        delivered: false,
        circuitOpen: err instanceof CircuitBreakerOpenError,
        ...extraFallbackFields
      };
    }
  );
}

async function sendPasswordResetEmail(email, resetToken) {
  const resetUrl = `${env.frontendUrl}/reset-password?token=${resetToken}`;
  const transporter = createTransporter();
  if (!transporter) {
    if (env.nodeEnv !== "production") {
      console.log(`[EMAIL DEV] Password reset link for ${email}: ${resetUrl}`);
    }
    return { delivered: false, resetUrl };
  }

  return sendWithCircuitBreaker(
    {
      from: env.mail.from,
      to: email,
      subject: "Reset your Bylot password",
      text: `Use this link to reset your password: ${resetUrl}\n\nThis link is valid for 30 minutes.`
    },
    { resetUrl }
  );
}

async function sendVerificationEmail(email, verifyToken) {
  const verifyUrl = `${env.frontendUrl}/verify-email?token=${verifyToken}`;
  const transporter = createTransporter();
  if (!transporter) {
    if (env.nodeEnv !== "production") {
      console.log(`[EMAIL DEV] Verification link for ${email}: ${verifyUrl}`);
    }
    return { delivered: false, verifyUrl };
  }

  return sendWithCircuitBreaker(
    {
      from: env.mail.from,
      to: email,
      subject: "Verify your Bylot account email",
      text: `Welcome to Bylot! Please verify your email by clicking the link below:\n${verifyUrl}\n\nThis link is valid for 24 hours.`
    },
    { verifyUrl }
  );
}

async function sendAlreadyRegisteredEmail(email) {
  const loginUrl = `${env.frontendUrl}/login`;
  const resetUrl = `${env.frontendUrl}/forgot-password`;

  return sendWithCircuitBreaker({
    from: env.mail.from,
    to: email,
    subject: "Attempted registration on Bylot",
    text: `Someone attempted to create a Bylot account using this email address. If this was you, you already have an account! You can sign in at: ${loginUrl}\n\nIf you forgot your password, reset it here: ${resetUrl}`
  });
}

async function sendAlertEmail(subject, message) {
  return sendWithCircuitBreaker({
    from: env.mail.from,
    to: env.adminEmail || env.mail.from,
    subject: `[Bylot] ${subject}`,
    text: message
  });
}

module.exports = {
  sendPasswordResetEmail,
  sendVerificationEmail,
  sendAlreadyRegisteredEmail,
  sendAlertEmail,
  emailBreaker
};
