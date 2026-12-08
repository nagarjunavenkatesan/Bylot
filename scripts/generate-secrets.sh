#!/usr/bin/env bash
set -euo pipefail
umask 077

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_FILE="${1:-${REPO_ROOT}/.env.production}"

if ! command -v openssl >/dev/null 2>&1; then
  echo "ERROR: openssl is required to generate cryptographic secrets." >&2
  exit 1
fi

gen_hex32() {
  openssl rand -hex 32
}

gen_pass24() {
  openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c 24
}

DB_PASSWORD="$(gen_pass24)"
MYSQL_ROOT_PASSWORD="$(gen_pass24)"
ADMIN_PASSWORD="$(gen_pass24)"
JWT_ACCESS_SECRET="$(gen_hex32)"
JWT_REFRESH_SECRET="$(gen_hex32)"
SESSION_SECRET="$(gen_hex32)"
ENCRYPTION_KEY="$(gen_hex32)"
REPORT_ENCRYPTION_KEY="$(gen_hex32)"
MCP_AUTH_KEY="$(gen_hex32)"

cat > "${OUT_FILE}" <<EOF
# Generated production secrets — keep mode 600 and never commit
NODE_ENV=production
PORT=5000
TRUST_PROXY_HOPS=1
FRONTEND_URL=https://bylot.in
APP_URL=https://bylot.in
SITE_URL=https://bylot.in
ALLOWED_ORIGINS=https://bylot.in,https://www.bylot.in

DB_HOST=mysql
DB_PORT=3306
DB_NAME=bylot
DB_USER=bylot_user
DB_PASSWORD=${DB_PASSWORD}
MYSQL_ROOT_PASSWORD=${MYSQL_ROOT_PASSWORD}

JWT_ACCESS_SECRET=${JWT_ACCESS_SECRET}
JWT_REFRESH_SECRET=${JWT_REFRESH_SECRET}
SESSION_SECRET=${SESSION_SECRET}
ENCRYPTION_KEY=${ENCRYPTION_KEY}
REPORT_ENCRYPTION_KEY=${REPORT_ENCRYPTION_KEY}
MCP_AUTH_KEY=${MCP_AUTH_KEY}

# Replace placeholder admin password usage after initial admin setup and enable 2FA
ADMIN_BOOTSTRAP_PASSWORD=${ADMIN_PASSWORD}

# Fill these externally from your provider dashboards before booting:
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
EMAIL_FROM=Bylot <no-reply@bylot.in>
EOF

chmod 600 "${OUT_FILE}"

echo "Wrote production secrets file with mode 600: ${OUT_FILE}"
echo "Generated secret variable names (values not printed):"
echo "  DB_PASSWORD, MYSQL_ROOT_PASSWORD, ADMIN_BOOTSTRAP_PASSWORD (24-char random)"
echo "  JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, SESSION_SECRET, ENCRYPTION_KEY, REPORT_ENCRYPTION_KEY, MCP_AUTH_KEY (openssl rand -hex 32)"
