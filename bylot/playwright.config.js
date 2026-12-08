import { defineConfig } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '../backend');
const backendEnvPath = path.join(backendDir, '.env');

if (fs.existsSync(backendEnvPath)) {
  dotenv.config({ path: backendEnvPath, quiet: true });
}

const dbName =
  process.env.E2E_DB_NAME ||
  (process.env.DB_NAME && process.env.DB_NAME.endsWith('_test') ? process.env.DB_NAME : 'bylot_test');
if (!dbName.endsWith('_test')) {
  throw new Error(`Refusing to run E2E tests against non-test database: ${dbName}`);
}
process.env.DB_NAME = dbName;
process.env.E2E_DB_NAME = dbName;

const BACKEND_PORT = Number(process.env.E2E_BACKEND_PORT || 5058);
const FRONTEND_PORT = Number(process.env.E2E_FRONTEND_PORT || 5174);
const SMTP_PORT = Number(process.env.E2E_SMTP_PORT || 2525);
const FRONTEND_URL = `http://127.0.0.1:${FRONTEND_PORT}`;
const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;

const serverEnv = {
  ...process.env,
  NODE_ENV: 'development',
  PORT: String(BACKEND_PORT),
  DB_NAME: dbName,
  FRONTEND_URL,
  API_BASE_URL: FRONTEND_URL,
  CORS_ORIGINS: `${FRONTEND_URL},http://localhost:${FRONTEND_PORT}`,
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: String(SMTP_PORT),
  SMTP_USER: 'e2e-smtp',
  SMTP_PASS: 'e2e-smtp',
  SMTP_SECURE: 'false',
  SMTP_FROM: 'noreply@bylot.in',
  ALLOW_LOCALHOST_LOCKOUT_BYPASS: 'true',
};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60000,
  expect: {
    timeout: 15000,
  },
  use: {
    baseURL: FRONTEND_URL,
    headless: true,
    ...(process.env.CI ? {} : { channel: 'chrome' }),
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    acceptDownloads: true,
  },
  webServer: [
    {
      command: 'node server.js',
      cwd: backendDir,
      url: `${BACKEND_URL}/health`,
      reuseExistingServer: false,
      timeout: 30000,
      env: serverEnv,
    },
    {
      command: `npx vite --host 127.0.0.1 --port ${FRONTEND_PORT} --strictPort`,
      cwd: __dirname,
      url: `${FRONTEND_URL}/`,
      reuseExistingServer: false,
      timeout: 30000,
      env: {
        ...process.env,
        VITE_BACKEND_TARGET: BACKEND_URL,
        VITE_API_BASE_URL: '',
        VITE_DEMO_MODE: 'false',
      },
    },
  ],
});
