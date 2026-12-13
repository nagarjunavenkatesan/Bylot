const { OAuth2Client } = require("google-auth-library");
const env = require("../config/env");
const AppError = require("../utils/AppError");
const { CircuitBreaker, CircuitBreakerOpenError, CircuitBreakerTimeoutError, registerBreaker } = require("../utils/circuitBreaker");

const ALLOWED_GOOGLE_ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);
const client = new OAuth2Client();

function getAllowedGoogleAudiences() {
  if (Array.isArray(env.googleClientIds) && env.googleClientIds.length > 0) {
    return env.googleClientIds;
  }
  if (env.googleClientId && typeof env.googleClientId === "string" && env.googleClientId.trim()) {
    return [env.googleClientId.trim()];
  }
  return [];
}

function isClientTokenError(err) {
  if (!err) return false;
  if (err instanceof AppError && err.statusCode >= 400 && err.statusCode < 500) return true;
  const msg = String(err.message || "");
  return /Wrong number of segments|Invalid token|Invalid token signature|Token used too late|Token used too early|Wrong recipient|Can't parse token|Invalid value|No pem found|No key found|No issue time|Malformed|audience|issuer|signature|expired|invalid claim|invalid number of segments/i.test(msg);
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
  const allowedAudiences = getAllowedGoogleAudiences();
  if (allowedAudiences.length === 0) {
    throw new AppError("Google Sign-In is not configured", 500);
  }

  if (typeof idToken !== "string" || !idToken.trim()) {
    throw new AppError("Google ID token is required", 401);
  }

  const trimmedToken = idToken.trim();

  return googleAuthBreaker.execute(
    async () => {
      const ticket = await oauthClient.verifyIdToken({
        idToken: trimmedToken,
        audience: allowedAudiences
      });

      const payload = ticket && typeof ticket.getPayload === "function" ? ticket.getPayload() : null;
      if (!payload || !payload.sub || !payload.email) {
        throw new AppError("Invalid Google token", 401);
      }

      if (!payload.iss || !ALLOWED_GOOGLE_ISSUERS.has(payload.iss)) {
        throw new AppError("Invalid Google token issuer", 401);
      }

      const tokenAudience = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
      if (!tokenAudience.some((aud) => typeof aud === "string" && allowedAudiences.includes(aud))) {
        throw new AppError("Invalid Google token audience", 401);
      }

      if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp) || payload.exp * 1000 <= Date.now()) {
        throw new AppError("Google token has expired", 401);
      }

      if (payload.email_verified !== true) {
        throw new AppError("Google account email is not verified", 401);
      }

      return {
        googleId: payload.sub,
        email: payload.email,
        name: payload.name || payload.email.split("@")[0],
        picture: payload.picture,
        audience: typeof payload.aud === "string" ? payload.aud : payload.aud?.[0],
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
