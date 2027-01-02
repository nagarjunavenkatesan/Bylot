const request = require("supertest");
const crypto = require("crypto");
const { OAuth2Client } = require("google-auth-library");

// Ensure multi-client test IDs exist before env/googleAuthService modules load
process.env.GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "web-test-client.apps.googleusercontent.com";
process.env.GOOGLE_ANDROID_CLIENT_ID = "android-test-client.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_IDS = "extra-web-test-client.apps.googleusercontent.com";

const app = require("../app");
const env = require("../config/env");
const googleAuthService = require("../services/googleAuthService");
const { createTestUser, cleanTestData } = require("./setup");

const { publicKey: TEST_PUB_KEY, privateKey: TEST_PRIV_KEY } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048
});
const TEST_PEM = TEST_PUB_KEY.export({ type: "spki", format: "pem" });

function signTestJwt(payloadObj, { kid = "test-kid-1", privKey = TEST_PRIV_KEY } = {}) {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT", kid })).toString("base64url");
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const signingInput = `${header}.${payload}`;
  const sig = crypto.sign("RSA-SHA256", Buffer.from(signingInput), privKey).toString("base64url");
  return `${signingInput}.${sig}`;
}

function createRealOAuthClientWithTestCerts() {
  const client = new OAuth2Client();
  client.getFederatedSignonCertsAsync = async () => ({
    certs: { "test-kid-1": TEST_PEM }
  });
  return client;
}

describe("Phase 2 — Google Authentication (Multi-Client Web & Android + Security)", () => {
  const testEmails = [];

  beforeEach(() => {
    googleAuthService.googleAuthBreaker.reset();
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await cleanTestData(testEmails);
  });

  test("env exposes approved Web and Android Google OAuth client IDs without exposing secrets in /api/config", async () => {
    expect(env.googleClientId).toBe(process.env.GOOGLE_CLIENT_ID);
    expect(env.googleClientIds).toContain(process.env.GOOGLE_CLIENT_ID);
    expect(env.googleClientIds).toContain("android-test-client.apps.googleusercontent.com");
    expect(env.googleClientIds).toContain("extra-web-test-client.apps.googleusercontent.com");

    const [cfgLegacy, cfgV1] = await Promise.all([
      request(app).get("/api/config"),
      request(app).get("/api/v1/config")
    ]);

    expect(cfgLegacy.status).toBe(200);
    expect(cfgV1.status).toBe(200);
    expect(cfgV1.body.data).toEqual({ googleClientId: env.googleClientId });
    expect(JSON.stringify(cfgV1.body)).not.toMatch(/secret|password|android-test-client/i);

    const loginPageRes = await request(app).get("/login");
    expect(loginPageRes.headers["cross-origin-opener-policy"]).toBe("same-origin-allow-popups");
  });

  test("verifyGoogleIdToken accepts both approved Web and Android audiences with valid RS256 signature, issuer, and expiry", async () => {
    const webClientId = env.googleClientId;
    const androidClientId = "android-test-client.apps.googleusercontent.com";
    const now = Math.floor(Date.now() / 1000);
    const oauthClient = createRealOAuthClientWithTestCerts();

    const webToken = signTestJwt({
      sub: "gid_web_signed",
      email: "multi_client_user@example.com",
      email_verified: true,
      name: "Web User",
      picture: "https://example.com/avatar.png",
      iss: "https://accounts.google.com",
      aud: webClientId,
      iat: now,
      exp: now + 3600
    });

    const androidToken = signTestJwt({
      sub: "gid_android_signed",
      email: "multi_client_user@example.com",
      email_verified: true,
      name: "Android User",
      picture: "https://example.com/avatar.png",
      iss: "accounts.google.com",
      aud: androidClientId,
      iat: now,
      exp: now + 3600
    });

    const webUser = await googleAuthService.verifyGoogleIdToken(webToken, oauthClient);
    expect(webUser.googleId).toBe("gid_web_signed");
    expect(webUser.audience).toBe(webClientId);

    const androidUser = await googleAuthService.verifyGoogleIdToken(androidToken, oauthClient);
    expect(androidUser.googleId).toBe("gid_android_signed");
    expect(androidUser.audience).toBe(androidClientId);
  });

  test("verifyGoogleIdToken rejects tampered signature and unknown key ID with real OAuth2Client verification (401)", async () => {
    const now = Math.floor(Date.now() / 1000);
    const oauthClient = createRealOAuthClientWithTestCerts();

    const validJwt = signTestJwt({
      sub: "gid_valid_1",
      email: "attacker@example.com",
      email_verified: true,
      iss: "https://accounts.google.com",
      aud: env.googleClientId,
      iat: now,
      exp: now + 3600
    });
    const tamperedSignatureJwt = `${validJwt.slice(0, -6)}AAAAAA`;

    await expect(googleAuthService.verifyGoogleIdToken(tamperedSignatureJwt, oauthClient)).rejects.toMatchObject({
      statusCode: 401
    });

    const unknownKidJwt = signTestJwt({
      sub: "gid_unknown_kid",
      email: "attacker@example.com",
      email_verified: true,
      iss: "https://accounts.google.com",
      aud: env.googleClientId,
      iat: now,
      exp: now + 3600
    }, { kid: "untrusted-kid-999" });

    await expect(googleAuthService.verifyGoogleIdToken(unknownKidJwt, oauthClient)).rejects.toMatchObject({
      statusCode: 401
    });
    expect(googleAuthService.googleAuthBreaker.state).toBe("CLOSED");
  });

  test("verifyGoogleIdToken rejects expired, wrong-audience, wrong-issuer, unverified email, and empty tokens (401)", async () => {
    const now = Math.floor(Date.now() / 1000);
    const pastExp = now - 600;
    const oauthClient = createRealOAuthClientWithTestCerts();

    await expect(googleAuthService.verifyGoogleIdToken("", oauthClient)).rejects.toMatchObject({ statusCode: 401 });
    await expect(googleAuthService.verifyGoogleIdToken(null, oauthClient)).rejects.toMatchObject({ statusCode: 401 });

    // Expired RS256 token
    const expiredJwt = signTestJwt({
      sub: "gid_exp",
      email: "exp@example.com",
      email_verified: true,
      iss: "https://accounts.google.com",
      aud: env.googleClientId,
      iat: pastExp - 3600,
      exp: pastExp
    });
    await expect(googleAuthService.verifyGoogleIdToken(expiredJwt, oauthClient)).rejects.toMatchObject({
      statusCode: 401
    });

    // Wrong audience RS256 token
    const wrongAudJwt = signTestJwt({
      sub: "gid_aud",
      email: "aud@example.com",
      email_verified: true,
      iss: "https://accounts.google.com",
      aud: "untrusted-other-app.apps.googleusercontent.com",
      iat: now,
      exp: now + 3600
    });
    await expect(googleAuthService.verifyGoogleIdToken(wrongAudJwt, oauthClient)).rejects.toMatchObject({
      statusCode: 401
    });

    // Wrong issuer RS256 token (explicit claim validation defense-in-depth)
    const wrongIssClient = {
      verifyIdToken: async () => ({
        getPayload: () => ({
          sub: "gid_iss",
          email: "iss@example.com",
          email_verified: true,
          iss: "https://evil.example.com",
          aud: env.googleClientId,
          exp: now + 3600
        })
      })
    };
    await expect(googleAuthService.verifyGoogleIdToken("wrong.iss.token", wrongIssClient)).rejects.toMatchObject({
      statusCode: 401,
      message: expect.stringMatching(/issuer/i)
    });

    // Unverified Google email RS256 token
    const unverifiedJwt = signTestJwt({
      sub: "gid_unverified",
      email: "unverified@example.com",
      email_verified: false,
      iss: "https://accounts.google.com",
      aud: env.googleClientId,
      iat: now,
      exp: now + 3600
    });
    await expect(googleAuthService.verifyGoogleIdToken(unverifiedJwt, oauthClient)).rejects.toMatchObject({
      statusCode: 401,
      message: expect.stringMatching(/verified/i)
    });
  });

  test("Web and Android /google-login create unified identity, link existing account, and reject mismatched google_id", async () => {
    const email = `google_unified_${Date.now()}@example.com`;
    const gid = `gid_unified_${Date.now()}`;
    testEmails.push(email);

    // 1. Existing verified user signs in via Android Google Sign-In (/api/v1/auth/google-login)
    const existing = await createTestUser({ email, role: "seller", emailVerified: true });

    jest.spyOn(googleAuthService, "verifyGoogleIdToken").mockResolvedValueOnce({
      googleId: gid,
      email,
      name: existing.name,
      picture: "https://example.com/pic.png",
      emailVerified: true
    });

    const androidRes = await request(app)
      .post("/api/v1/auth/google-login")
      .set("x-client-platform", "android")
      .send({ idToken: "valid-android-id-token" });

    expect(androidRes.status).toBe(200);
    expect(androidRes.body.data.user.id).toBe(existing.id);
    expect(androidRes.body.data.user.role).toBe("seller");
    expect(androidRes.body.data.accessToken).toBeTruthy();
    expect(androidRes.body.data.refreshToken).toBeTruthy();

    // 2. Same user signs in on React Web (/api/auth/google-login) -> resolves identical DB user
    jest.spyOn(googleAuthService, "verifyGoogleIdToken").mockResolvedValueOnce({
      googleId: gid,
      email,
      name: existing.name,
      picture: "https://example.com/pic.png",
      emailVerified: true
    });

    const webRes = await request(app)
      .post("/api/auth/google-login")
      .set("Origin", "http://localhost:5173")
      .send({ idToken: "valid-web-id-token" });

    expect(webRes.status).toBe(200);
    expect(webRes.body.data.user.id).toBe(existing.id);
    expect(webRes.body.data.accessToken).toBeTruthy();
    expect(webRes.body.data.refreshToken).toBeUndefined();

    // 3. Mismatched Google sub claiming same already-linked email is rejected with 409 Conflict
    jest.spyOn(googleAuthService, "verifyGoogleIdToken").mockResolvedValueOnce({
      googleId: `${gid}_different`,
      email,
      name: "Hijack Attempt",
      picture: null,
      emailVerified: true
    });

    const conflictRes = await request(app)
      .post("/api/v1/auth/google-login")
      .set("x-client-platform", "android")
      .send({ idToken: "different-google-sub-token" });

    expect(conflictRes.status).toBe(409);
  });
});
