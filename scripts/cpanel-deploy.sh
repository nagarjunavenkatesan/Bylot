#!/usr/bin/env bash
set -euo pipefail

# cPanel Shared Hosting Safe Update & Restart Script
# Preserves .env files, backend/uploads/, backend/private/, backend/logs/, and production DB data.
# Never resets Git, force-pushes, or drops database tables.
#
# Usage from cPanel > Terminal:
#   bash scripts/cpanel-deploy.sh              Pull the current branch and deploy it
#   bash scripts/cpanel-deploy.sh <branch>     Pull that branch (must be checked out)
#   bash scripts/cpanel-deploy.sh --no-pull    Deploy the files already here
# First install: use scripts/cpanel-setup.sh instead.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${REPO_ROOT}"
# shellcheck source=scripts/cpanel-env.sh
source "${REPO_ROOT}/scripts/cpanel-env.sh"
activate_cpanel_node

PULL=true
CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
BRANCH="${CURRENT_BRANCH}"
if [ "${1:-}" = "--no-pull" ]; then
  PULL=false
elif [ -n "${1:-}" ]; then
  BRANCH="$1"
fi
if [ "${PULL}" = true ] && [ "${BRANCH}" != "${CURRENT_BRANCH}" ]; then
  echo "ERROR: '${BRANCH}' is not checked out (current: ${CURRENT_BRANCH}). Run: git checkout ${BRANCH}" >&2
  exit 1
fi
if [ "${PULL}" = true ] && [ "${BRANCH}" = "HEAD" ]; then
  echo "ERROR: No branch is checked out (after a rollback?). Run: git checkout main" >&2
  exit 1
fi

echo "==> [1/9] Checking Git working tree safety..."
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "ERROR: Tracked files have local uncommitted modifications. Aborting safely before pull." >&2
  git status --short --untracked-files=no >&2
  exit 1
fi

PREV_COMMIT="${BYLOT_PREV_COMMIT:-$(git rev-parse --short HEAD)}"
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

if [ "${PULL}" = true ]; then
  echo "==> [3/9] Pulling fast-forward updates from origin/${BRANCH}..."
  git pull --ff-only origin "${BRANCH}"
  # The pull may have changed this script, so continue with the new version
  BYLOT_PREV_COMMIT="${PREV_COMMIT}" exec bash "${REPO_ROOT}/scripts/cpanel-deploy.sh" --no-pull
fi
echo "==> [3/9] Using the files already in this folder."

echo "==> [4/9] Installing backend production dependencies..."
# Skipped when the package list is unchanged: npm ci deletes node_modules first, while the site is running
LOCK_FILE="${REPO_ROOT}/backend/package-lock.json"
LOCK_STAMP="${REPO_ROOT}/backend/node_modules/.deployed-package-lock.json"
if cmp -s "${LOCK_FILE}" "${LOCK_STAMP}"; then
  echo "Packages unchanged, nothing to install."
elif [ -L "${REPO_ROOT}/backend/node_modules" ]; then
  # Application root is backend/: cPanel links node_modules to its own Node.js folder, so keep the link.
  # --no-save: leave package-lock.json untouched, or the next pull would be refused
  (cd "${REPO_ROOT}/backend" && npm install --omit=dev --no-save --no-audit --no-fund)
  cp "${LOCK_FILE}" "${LOCK_STAMP}"
else
  (cd "${REPO_ROOT}/backend" && npm ci --omit=dev --no-audit --no-fund)
  cp "${LOCK_FILE}" "${LOCK_STAMP}"
fi

echo "==> [5/9] Installing the React website..."
if node scripts/frontend-build.js check; then
  node scripts/frontend-build.js install
else
  echo "Building on this server instead. If it is killed or runs out of memory, run"
  echo "'npm run cpanel:build' on your own computer, commit frontend-build/, push, and deploy again."
  # --include=dev: Vite is a dev dependency, which npm skips when NODE_ENV=production
  (cd "${REPO_ROOT}/bylot" && npm ci --include=dev --no-audit --no-fund && npm run build)
fi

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

echo "==> [7/9] Creating missing tables and running idempotent database migrations..."
node "${REPO_ROOT}/backend/scripts/runSchema.js"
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

SITE="$(node -p "require('./backend/config/env').siteUrl")"
HEALTH_URL="${DEPLOY_HEALTH_URL:-${SITE}/health}"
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
