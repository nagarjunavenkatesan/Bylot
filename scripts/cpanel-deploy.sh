#!/usr/bin/env bash
set -euo pipefail

# cPanel Shared Hosting Safe Update & Restart Script
# Preserves .env files, backend/uploads/, backend/private/, backend/logs/, and production DB data.
# Never resets Git, force-pushes, or drops database tables.
#
# Usage from cPanel > Terminal:
#   bash scripts/cpanel-deploy.sh [branch]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
BRANCH="${1:-main}"

cd "${REPO_ROOT}"

echo "==> [1/9] Checking Git working tree safety..."
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "ERROR: Tracked files have local uncommitted modifications. Aborting safely before pull." >&2
  git status --short --untracked-files=no >&2
  exit 1
fi

PREV_COMMIT="$(git rev-parse --short HEAD)"
echo "Current commit: ${PREV_COMMIT} (save this SHA if you ever need to roll back)"

echo "==> [2/9] Verifying required .env configuration (without printing values)..."
ENV_FILE=""
if [ -f "${REPO_ROOT}/backend/.env" ]; then
  ENV_FILE="${REPO_ROOT}/backend/.env"
elif [ -f "${REPO_ROOT}/.env" ]; then
  ENV_FILE="${REPO_ROOT}/.env"
else
  echo "ERROR: Neither backend/.env nor .env found. Create backend/.env (chmod 600) before deploying." >&2
  exit 1
fi

# Verify required keys exist and are non-empty (values are never printed)
node -e "
const fs = require('fs');
const raw = fs.readFileSync(process.argv[1], 'utf8');
const map = new Map();
for (const line of raw.split(/\r?\n/)) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  const idx = t.indexOf('=');
  if (idx > 0) map.set(t.slice(0, idx).trim(), t.slice(idx + 1).trim());
}
const req = ['DB_HOST', 'DB_USER', 'DB_NAME', 'DB_PASSWORD', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];
const missing = req.filter(k => !map.get(k));
if (missing.length) {
  console.error('ERROR: Missing/empty required env key(s): ' + missing.join(', '));
  process.exit(1);
}
const enc = map.get('REPORT_ENCRYPTION_KEY') || map.get('ENCRYPTION_KEY') || '';
if (!enc || enc.length < 32) {
  console.error('ERROR: REPORT_ENCRYPTION_KEY (or ENCRYPTION_KEY) must be at least 32 characters.');
  process.exit(1);
}
console.log('Verified required environment keys in ' + process.argv[1]);
" "${ENV_FILE}"

echo "==> [3/9] Pulling fast-forward updates from origin/${BRANCH}..."
git fetch origin "${BRANCH}"
git pull --ff-only origin "${BRANCH}"

echo "==> [4/9] Installing backend production dependencies..."
if [ -f "${REPO_ROOT}/backend/package-lock.json" ]; then
  npm --prefix "${REPO_ROOT}/backend" ci --omit=dev --no-audit --no-fund
else
  npm --prefix "${REPO_ROOT}/backend" install --omit=dev --no-audit --no-fund
fi

echo "==> [5/9] Installing frontend dependencies & building production React bundle..."
if [ -f "${REPO_ROOT}/bylot/package-lock.json" ]; then
  npm --prefix "${REPO_ROOT}/bylot" ci --no-audit --no-fund
else
  npm --prefix "${REPO_ROOT}/bylot" install --no-audit --no-fund
fi
npm --prefix "${REPO_ROOT}/bylot" run build

if [ ! -f "${REPO_ROOT}/bylot/dist/index.html" ]; then
  echo "ERROR: Frontend build did not produce bylot/dist/index.html." >&2
  exit 1
fi

echo "==> [6/9] Validating production environment guard & database connectivity..."
NODE_ENV=production node -e "
require('./backend/config/env');
const { pingDatabase, pool } = require('./backend/config/db');
pingDatabase()
  .then(async () => {
    console.log('Database connectivity check passed.');
    await pool.end();
  })
  .catch(async (err) => {
    console.error('ERROR: Database connectivity check failed:', err.message);
    try { await pool.end(); } catch (_) {}
    process.exit(1);
  });
"

echo "==> [7/9] Running approved idempotent database migrations..."
node "${REPO_ROOT}/backend/scripts/migrate.js"

echo "==> [8/9] Restarting cPanel Phusion Passenger Node.js application..."
mkdir -p "${REPO_ROOT}/tmp" "${REPO_ROOT}/backend/tmp"
touch "${REPO_ROOT}/tmp/restart.txt" "${REPO_ROOT}/backend/tmp/restart.txt"

echo "==> [9/9] Verifying post-deploy app integrity & optional HTTP health..."
node -e "
process.env.NODE_ENV = process.env.NODE_ENV || 'production';
require('./backend/app');
const { pool } = require('./backend/config/db');
console.log('Express application module loaded cleanly.');
pool.end().catch(() => {});
"

HEALTH_URL="${DEPLOY_HEALTH_URL:-https://bylot.in/health}"
if command -v curl >/dev/null 2>&1; then
  sleep 2
  if curl -fsS --max-time 8 "${HEALTH_URL}" >/dev/null 2>&1; then
    echo "HTTP health probe OK: ${HEALTH_URL}"
  else
    echo "Notice: ${HEALTH_URL} did not respond immediately (Passenger may start on first external request)."
  fi
fi

NEW_COMMIT="$(git rev-parse --short HEAD)"
echo "Deploy complete: ${PREV_COMMIT} -> ${NEW_COMMIT}"
