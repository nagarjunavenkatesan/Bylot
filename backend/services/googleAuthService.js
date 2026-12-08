const { OAuth2Client } = require("google-auth-library");
const env = require("../config/env");
const AppError = require("../utils/AppError");
const { CircuitBreaker, CircuitBreakerOpenError, CircuitBreakerTimeoutError, registerBreaker } = require("../utils/circuitBreaker");

const client = new OAuth2Client(env.googleClientId);

function isClientTokenError(err) {
  if (!err) return false;
  if (err instanceof AppError && err.statusCode >= 400 && err.statusCode < 500) return true;
  const msg = String(err.message || "");
  return /Wrong number of segments|Invalid token|Token used too late|Token used too early|Wrong recipient|Can't parse token|Invalid value|No pem found|Malformed|audience/i.test(msg);
}

const googleAuthBreaker = registerBreaker(
  new CircuitBreaker("google_oauth", {
    timeoutMs: Number(process.env.GOOGLE_AUTH_TIMEOUT_MS || 5000),
    failureThreshold: Number(process.env.GOOGLE_AUTH_CIRCUIT_THRESHOLD || 3),
    resetTimeoutMs: Number(process.env.GOOGLE_AUTH_CIRCUIT_RESET_MS || 30000),
    isFailure: (err) => !isClientTokenError(err)
  })
);

async function verifyGoogleIdToken(idToken, oauthClient = client) {
  if (!env.googleClientId) {
    throw new AppError("Google Sign-In is not configured", 500);
  }

  return googleAuthBreaker.execute(
    async () => {
      const ticket = await oauthClient.verifyIdToken({
        idToken,
        audience: env.googleClientId
      });

      const payload = ticket.getPayload();
      if (!payload || !payload.email) {
        throw new AppError("Invalid Google token", 401);
      }

      if (payload.email_verified !== true) {
        throw new AppError("Google account email is not verified", 401);
      }

      return {
        googleId: payload.sub,
        email: payload.email,
        name: payload.name || payload.email.split("@")[0],
        picture: payload.picture,
        emailVerified: true
      };
    },
    (err) => {
      if (isClientTokenError(err)) {
        throw err instanceof AppError ? err : new AppError("Invalid Google token", 401);
      }
      if (err instanceof CircuitBreakerOpenError || err instanceof CircuitBreakerTimeoutError || err?.code === "ECONNREFUSED" || err?.code === "ENOTFOUND" || err?.code === "ETIMEDOUT") {
        throw new AppError(
          "Google Sign-In is temporarily unavailable due to an upstream connection issue. Please try email login or try again shortly.",
          503
        );
      }
      throw new AppError(
        "Google Sign-In is temporarily unavailable. Please try email login or try again shortly.",
        503
      );
    }
  );
}

module.exports = {
  verifyGoogleIdToken,
  googleAuthBreaker
};
