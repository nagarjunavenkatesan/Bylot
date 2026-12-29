#!/usr/bin/env bash
set -euo pipefail

# First-time cPanel setup. Run once, after creating the database and the Node.js app:
#   bash scripts/cpanel-setup.sh
# Creates backend/.env with random secrets, installs the app, creates the tables and the admin user.
# Safe to run again: an existing .env is kept.

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${REPO_ROOT}"
# shellcheck source=scripts/cpanel-env.sh
source "${REPO_ROOT}/scripts/cpanel-env.sh"
activate_cpanel_node

ENV_FILE="${REPO_ROOT}/backend/.env"

secret() { node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"; }

ask() { # ask VARIABLE "Question" [default]
  local answer=""
  read -r -p "$2${3:+ [$3]}: " answer
  printf -v "$1" '%s' "${answer:-${3:-}}"
}

ask_password() { # ask_password VARIABLE "Question"
  local answer=""
  while :; do
    read -r -s -p "$2: " answer; echo
    case "${answer}" in
      "") echo "  It can't be empty." ;;
      *\'*) echo "  Passwords containing ' are not supported. Choose another one in cPanel." ;;
      *) break ;;
    esac
  done
  printf -v "$1" '%s' "${answer}"
}

if [ -f "${ENV_FILE}" ]; then
  echo "Keeping the existing backend/.env"
else
  echo "Enter the details from cPanel. Passwords are not shown while you type."
  ask DOMAIN "Domain, without https://" "bylot.in"
  ask DB_NAME "Database name (for example cpuser_bylot)"
  ask DB_USER "Database user" "${DB_NAME}"
  ask_password DB_PASSWORD "Database password"
  echo "New users must confirm their email address before they can log in."
  ask SMTP_USER "Mailbox that sends the emails (leave empty to skip for now)"
  SMTP_PASS=""
  if [ -n "${SMTP_USER}" ]; then ask_password SMTP_PASS "Mailbox password"; fi

  (
    umask 077
    cat > "${ENV_FILE}.new" <<ENVEOF
# Created by scripts/cpanel-setup.sh. Never commit this file.
NODE_ENV=production
TRUST_PROXY_HOPS=1

SITE_URL=https://${DOMAIN}
FRONTEND_URL=https://${DOMAIN}
APP_URL=https://${DOMAIN}
API_BASE_URL=https://${DOMAIN}/api
ALLOWED_ORIGINS=https://${DOMAIN},https://www.${DOMAIN}

DB_HOST=localhost
DB_PORT=3306
DB_NAME=${DB_NAME}
DB_USER=${DB_USER}
DB_PASSWORD='${DB_PASSWORD}'
DB_CONNECTION_LIMIT=5

# Back these up. Changing the encryption keys makes saved 2FA and reports unreadable.
JWT_ACCESS_SECRET=$(secret)
JWT_REFRESH_SECRET=$(secret)
ENCRYPTION_KEY=$(secret)
REPORT_ENCRYPTION_KEY=$(secret)

SMTP_HOST=${SMTP_USER:+mail.${DOMAIN}}
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=${SMTP_USER}
SMTP_PASS='${SMTP_PASS}'
EMAIL_FROM='Bylot <${SMTP_USER:-no-reply@${DOMAIN}}>'
SKIP_SMTP_CHECK=$([ -n "${SMTP_USER}" ] && echo false || echo true)

# Optional: Google sign-in
GOOGLE_CLIENT_ID=
ENVEOF
    mv "${ENV_FILE}.new" "${ENV_FILE}"
  )
  echo "Created backend/.env (readable only by this account)."
fi

if ! bash "${REPO_ROOT}/scripts/cpanel-deploy.sh" --no-pull; then
  echo "Setup stopped. Fix the error above (settings are in backend/.env), then run this script again." >&2
  exit 1
fi

echo
echo "Create the admin account. Password: 12+ characters with upper and lower case, a number and a symbol."
ask CREATE_ADMIN "Create or reset an admin now? (y/n)" "y"
case "${CREATE_ADMIN}" in
  [Yy]*) node backend/scripts/createAdmin.js ;;
  *) echo "Later, run: node backend/scripts/createAdmin.js" ;;
esac
