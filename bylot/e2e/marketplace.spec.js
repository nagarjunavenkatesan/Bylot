import { test, expect } from '@playwright/test';
import crypto from 'crypto';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);
const mysql = require('../../backend/node_modules/mysql2/promise');
const bcrypt = require('../../backend/node_modules/bcrypt');

const SMTP_PORT = Number(process.env.E2E_SMTP_PORT || 2525);
const DB_NAME = process.env.E2E_DB_NAME || process.env.DB_NAME || 'bylot_test';
if (!DB_NAME.endsWith('_test')) {
  throw new Error(`E2E tests require a _test database, got: ${DB_NAME}`);
}

const VALID_1X1_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

function generateTotp(base32Secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = String(base32Secret || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const ch of clean) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const key = Buffer.from(bytes);
  const counter = Math.floor(Date.now() / 1000 / 30);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1000000).padStart(6, '0');
}

function decodeQuotedPrintable(raw) {
  return raw
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function createMockSmtpServer(port) {
  const captured = [];
  const server = net.createServer((socket) => {
    let buffer = '';
    let inData = false;
    let authLoginStep = 0;
    let currentRcpt = [];

    socket.write('220 127.0.0.1 MockSMTP ESMTP\r\n');

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');

      while (buffer.length > 0) {
        if (inData) {
          const endIdx = buffer.indexOf('\r\n.\r\n');
          if (endIdx === -1) break;
          const rawMessage = buffer.slice(0, endIdx);
          buffer = buffer.slice(endIdx + 5);
          inData = false;
          const decoded = decodeQuotedPrintable(rawMessage);
          captured.push({
            to: currentRcpt.join(', '),
            raw: rawMessage,
            text: decoded,
          });
          currentRcpt = [];
          socket.write('250 2.0.0 OK queued\r\n');
          continue;
        }

        const nlIdx = buffer.indexOf('\r\n');
        if (nlIdx === -1) break;
        const line = buffer.slice(0, nlIdx);
        buffer = buffer.slice(nlIdx + 2);
        const upper = line.toUpperCase();

        if (authLoginStep === 1) {
          authLoginStep = 2;
          socket.write('334 UGFzc3dvcmQ6\r\n');
        } else if (authLoginStep === 2) {
          authLoginStep = 0;
          socket.write('235 2.7.0 Authentication successful\r\n');
        } else if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
          socket.write('250-127.0.0.1\r\n250 AUTH PLAIN LOGIN\r\n');
        } else if (upper.startsWith('AUTH PLAIN')) {
          socket.write('235 2.7.0 Authentication successful\r\n');
        } else if (upper.startsWith('AUTH LOGIN')) {
          authLoginStep = 1;
          socket.write('334 VXNlcm5hbWU6\r\n');
        } else if (upper.startsWith('MAIL FROM:')) {
          socket.write('250 2.1.0 OK\r\n');
        } else if (upper.startsWith('RCPT TO:')) {
          currentRcpt.push(line.slice(8).trim());
          socket.write('250 2.1.5 OK\r\n');
        } else if (upper === 'DATA') {
          inData = true;
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (upper === 'RSET') {
          currentRcpt = [];
          socket.write('250 2.0.0 Reset\r\n');
        } else if (upper === 'NOOP') {
          socket.write('250 2.0.0 OK\r\n');
        } else if (upper === 'QUIT') {
          socket.write('221 2.0.0 Bye\r\n');
          socket.end();
        } else {
          socket.write('250 2.0.0 OK\r\n');
        }
      }
    });
  });

  return {
    captured,
    start: () =>
      new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', resolve);
      }),
    stop: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
      }),
  };
}

async function waitForEmailLink(captured, recipientEmail, pathFragment, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  const escaped = pathFragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const linkRegex = new RegExp(`https?://[^\\s"'<>]+${escaped}[^\\s"'<>]*`);

  while (Date.now() < deadline) {
    for (let i = captured.length - 1; i >= 0; i -= 1) {
      const msg = captured[i];
      if (!msg.to.toLowerCase().includes(recipientEmail.toLowerCase())) continue;
      const match = msg.text.match(linkRegex);
      if (match) {
        return match[0];
      }
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for email to ${recipientEmail} containing ${pathFragment}`);
}

test.describe.serial('Bylot Marketplace End-to-End Flow', () => {
  const runId = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const buyerEmail = `e2e.buyer.${runId}@example.com`;
  const buyerInitialPassword = `BylotE2E!${runId}A`;
  const buyerResetPassword = `BylotReset!${runId}B`;
  const sellerEmail = `e2e.seller.${runId}@example.com`;
  const sellerPassword = `BylotSeller!${runId}C`;
  const adminEmail = `e2e.admin.${runId}@example.com`;
  const adminPassword = `BylotAdmin!${runId}D`;
  const productTitle = `E2E Fresh Tomatoes ${runId}`;

  let smtpServer;
  let dbPool;
  let createdProductId = null;
  let createdReportIds = [];

  test.beforeAll(async () => {
    smtpServer = createMockSmtpServer(SMTP_PORT);
    await smtpServer.start();

    dbPool = mysql.createPool({
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD || '',
      database: DB_NAME,
    });

    const adminHash = await bcrypt.hash(adminPassword, 10);
    await dbPool.execute(
      `INSERT INTO users (name, email, phone, password_hash, role, status, email_verified_at)
       VALUES (?, ?, ?, ?, 'admin', 'active', CURRENT_TIMESTAMP)`,
      ['E2E Admin', adminEmail, '9876543210', adminHash]
    );
  });

  test.afterAll(async () => {
    if (dbPool) {
      try {
        if (createdProductId) {
          await dbPool.execute('DELETE FROM products WHERE id = ?', [createdProductId]);
        }
        await dbPool.execute('DELETE FROM products WHERE name = ?', [productTitle]);
        for (const rId of createdReportIds) {
          await dbPool.execute('DELETE FROM admin_report_archives WHERE report_id = ?', [rId]);
        }
        const emails = [buyerEmail, sellerEmail, adminEmail];
        for (const em of emails) {
          const [uRows] = await dbPool.execute('SELECT id FROM users WHERE email = ?', [em]);
          for (const u of uRows) {
            await dbPool.execute('DELETE FROM admin_2fa_challenges WHERE admin_user_id = ?', [u.id]);
            await dbPool.execute('DELETE FROM admin_2fa_recovery_codes WHERE admin_user_id = ?', [u.id]);
            await dbPool.execute('DELETE FROM admin_2fa WHERE admin_user_id = ?', [u.id]);
            await dbPool.execute('DELETE FROM refresh_tokens WHERE user_id = ?', [u.id]);
            await dbPool.execute('DELETE FROM sellers WHERE user_id = ?', [u.id]);
            await dbPool.execute('DELETE FROM users WHERE id = ?', [u.id]);
          }
        }
      } finally {
        await dbPool.end();
      }
    }
    if (smtpServer) {
      await smtpServer.stop();
    }
  });

  test('1. Buyer registers via UI and verifies email via SMTP link', async ({ page }) => {
    await page.goto('/register', { waitUntil: 'domcontentloaded' });
    await page.fill('#name', 'E2E Test Buyer');
    await page.fill('#email', buyerEmail);
    await page.fill('#phone', '9123456789');
    await page.fill('#password', buyerInitialPassword);
    await page.fill('#confirmPassword', buyerInitialPassword);

    const registerResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/api/auth/register') && res.request().method() === 'POST'
    );
    await page.click('button[type="submit"]');
    const registerRes = await registerResponsePromise;
    expect(registerRes.status()).toBe(201);

    await expect(page.getByText(/Registration successful/i)).toBeVisible();

    const verifyUrl = await waitForEmailLink(smtpServer.captured, buyerEmail, '/verify-email?token=');
    const parsedUrl = new URL(verifyUrl);
    await page.goto(`${parsedUrl.pathname}${parsedUrl.search}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/successfully verified/i)).toBeVisible();
  });

  test('2. Verified buyer logs in and logs out', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.fill('#email', buyerEmail);
    await page.fill('#password', buyerInitialPassword);

    const loginResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/auth/login') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    const loginRes = await loginResPromise;
    expect(loginRes.status()).toBe(200);

    await expect(page.locator('#main-nav').getByRole('link', { name: 'Profile' })).toBeVisible();

    await page.locator('#main-nav').getByRole('link', { name: 'Profile' }).click();
    await expect(page.getByText(`Hello, E2E Test Buyer`)).toBeVisible();

    await page.getByRole('button', { name: 'Logout' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator('#main-nav').getByRole('link', { name: 'Login' })).toBeVisible();
  });

  test('3. User completes forgot password and reset password flow via email link', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: /Forgot your password/i }).click();
    await expect(page).toHaveURL(/\/reset-password$/);

    await page.fill('#forgot-email', buyerEmail);
    const forgotResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/auth/forgot-password') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Send Reset Link/i }).click();
    const forgotRes = await forgotResPromise;
    expect(forgotRes.status()).toBe(200);
    await expect(page.getByText(/password reset instructions have been sent|reset link has been sent/i)).toBeVisible();

    const resetUrl = await waitForEmailLink(smtpServer.captured, buyerEmail, '/reset-password?token=');
    const parsedReset = new URL(resetUrl);
    await page.goto(`${parsedReset.pathname}${parsedReset.search}`, { waitUntil: 'domcontentloaded' });

    await page.fill('input[placeholder="Enter new password"]', buyerResetPassword);
    await page.fill('input[placeholder="Confirm new password"]', buyerResetPassword);

    const resetResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/auth/reset-password') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Reset Password/i }).click();
    const resetRes = await resetResPromise;
    expect(resetRes.status()).toBe(200);
    await expect(page.getByText(/successfully reset/i)).toBeVisible();

    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.fill('#email', buyerEmail);
    await page.fill('#password', buyerResetPassword);
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(page.locator('#main-nav').getByRole('link', { name: 'Profile' })).toBeVisible();
  });

  test('4. Seller creates product listing with uploaded image, then browse/filter and view details', async ({ page, request }) => {
    const sellerReg = await request.post('/api/auth/register', {
      data: {
        name: 'E2E Fresh Farm Seller',
        email: sellerEmail,
        phone: '9888777666',
        password: sellerPassword,
        role: 'seller',
      },
    });
    expect(sellerReg.status()).toBe(201);

    const sellerVerifyUrl = await waitForEmailLink(smtpServer.captured, sellerEmail, '/verify-email?token=');
    const parsedSellerVerify = new URL(sellerVerifyUrl);
    await page.goto(`${parsedSellerVerify.pathname}${parsedSellerVerify.search}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/successfully verified/i)).toBeVisible();

    // Approve the registered seller's profile so authorized product listing can proceed
    await dbPool.execute(
      `INSERT INTO sellers (user_id, business_name, business_type, approval_status, status, country)
       SELECT id, 'E2E Fresh Farm', 'mixed', 'approved', 'active', 'India' FROM users WHERE email = ?`,
      [sellerEmail]
    );

    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.fill('#email', sellerEmail);
    await page.fill('#password', sellerPassword);
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(page.locator('#main-nav').getByRole('link', { name: 'Profile' })).toBeVisible();

    await page.goto('/sell', { waitUntil: 'domcontentloaded' });
    await page.fill('#name', productTitle);
    await page.selectOption('#category', 'Vegetables');
    await page.fill('#price', '45');
    await page.fill('#originalPrice', '90');
    const expiryFuture = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await page.fill('#expiryDate', expiryFuture);
    await page.fill('#stockQuantity', '12');
    await page.fill('#locality', 'Anna Nagar');
    await page.fill('#location', '24 Bazaar Street, Anna Nagar, Chennai');
    await page.fill('#description', 'Fresh surplus farm tomatoes harvested today.');

    await page.locator('.sell-upload-zone').click();
    await page.setInputFiles('#imgGallery', {
      name: 'e2e-tomato.png',
      mimeType: 'image/png',
      buffer: VALID_1X1_PNG,
    });
    await expect(page.locator('.sell-image-preview')).toBeVisible();

    const createResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/sellers/products') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Create Listing/i }).click();
    const createRes = await createResPromise;
    expect(createRes.status()).toBe(201);
    const createJson = await createRes.json();
    createdProductId = createJson?.data?.id || createJson?.data?.product?.id || null;
    await expect(page.getByText(/Listing created successfully/i)).toBeVisible();

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.fill('input[placeholder="Filter by keyword or store…"]', productTitle);
    await page.selectOption('.category-container select.category-select >> nth=0', 'Vegetables');

    const matchingCard = page.locator('.listings-grid .listing-card', { hasText: productTitle });
    await expect(matchingCard).toHaveCount(1);
    await matchingCard.first().locator('a[href^="/product/"]').first().click();

    await expect(page).toHaveURL(/\/product\/\d+/);
    await expect(page.getByRole('heading', { name: productTitle })).toBeVisible();
    await expect(page.getByText('₹45', { exact: true })).toBeVisible();
  });

  test('5. Admin logs in with 2FA TOTP, generates encrypted report archive, and downloads .zip', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.fill('#email', adminEmail);
    await page.fill('#password', adminPassword);
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();

    await expect(page.getByText('2-Step Verification')).toBeVisible();
    await page.getByRole('button', { name: /Use manual key/i }).click();
    const manualKey = (await page.locator('.two-factor-manual-key-box span').textContent())?.trim();
    expect(manualKey).toBeTruthy();

    const totpCode = generateTotp(manualKey);
    for (let i = 0; i < 6; i += 1) {
      await page.getByLabel(`Digit ${i + 1} of 6`).fill(totpCode[i]);
    }
    await page.locator('.two-factor-submit-btn').click();

    await expect(page.getByText('2-Step Verification Enabled')).toBeVisible();
    await page.check('#confirmSaved');
    await page.getByRole('button', { name: /CONTINUE TO ADMIN DASHBOARD/i }).click();

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('heading', { name: /Bylot dashboard/i })).toBeVisible();

    await page.getByRole('button', { name: /Reports & Archives/i }).click();
    await expect(page.getByText(/BYLOT REPORTS & EVIDENCE ARCHIVES/i)).toBeVisible();

    const genResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/admin/archives/generate') && res.request().method() === 'POST'
    );
    await page.locator('.generate-btn').click();
    const genRes = await genResPromise;
    expect([200, 201, 202]).toContain(genRes.status());
    const genJson = await genRes.json();
    const generatedReportId = genJson?.data?.reportId;
    expect(generatedReportId).toBeTruthy();
    createdReportIds.push(generatedReportId);

    const reportRow = page.locator('.admin-reports-table tbody tr', { hasText: generatedReportId });
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const readyVisible = await reportRow.getByText('READY').isVisible().catch(() => false);
      if (readyVisible) break;
      await page.waitForTimeout(500);
      await page.getByRole('button', { name: /Refresh/i }).click().catch(() => {});
    }
    await expect(reportRow.getByText('READY')).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await reportRow.getByRole('button', { name: 'Download' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('.zip');

    const downloadedPath = await download.path();
    const zipBytes = fs.readFileSync(downloadedPath);
    expect(zipBytes.length).toBeGreaterThan(100);
    expect(zipBytes.subarray(0, 2).toString('ascii')).toBe('PK');
  });

  test('6. Unknown route renders 404 page and mobile viewport renders navigation without overflow', async ({ page }) => {
    await page.goto('/nonexistent-route-e2e-check', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('404', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Page Not Found/i })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#root')).toBeVisible();

    const menuBtn = page.locator('.mobile-menu-btn');
    await expect(menuBtn).toBeVisible();
    await menuBtn.click();
    await expect(page.locator('#main-nav.nav-open')).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(hasHorizontalOverflow).toBe(false);
  });
});
