# BYLOT — ROTATE SECRETS CHECKLIST (NAMES ONLY)

> **CRITICAL NOTICE:** Local environment files (`backend/.env` and `bylot/.env`) were included in the workspace archive. Treat **every secret value** stored in those local files as compromised/exposed and rotate all of them before deploying to production. Do **not** delete your local `.env` copies if you need them for local development, and verify `git check-ignore -v backend/.env bylot/.env` remains active.

## Secrets Rotation Checklist

Generate fresh high-entropy values (minimum 32–64 random bytes via `openssl rand -hex 32` or a password manager) for each item below:

| Variable / Credential Name | Scope | Rotation Requirement |
|---|---|---|
| `DB_PASSWORD` | Backend / MySQL | Minimum 24+ random characters; must differ from `MYSQL_ROOT_PASSWORD`. |
| `MYSQL_ROOT_PASSWORD` | MySQL container | Strong unique root password; never exposed externally. |
| `JWT_ACCESS_SECRET` | Backend Auth | Minimum 32+ chars (64-char hex recommended); must differ from `JWT_REFRESH_SECRET`. |
| `JWT_REFRESH_SECRET` | Backend Auth | Minimum 32+ chars (64-char hex recommended); rotating invalidates existing refresh sessions. |
| `ENCRYPTION_KEY` | Backend PII / 2FA | Minimum 32+ chars; re-encrypt or re-enroll Admin 2FA secrets if changed after enrollment. |
| `REPORT_ENCRYPTION_KEY` | Backend Admin Reports | Minimum 32+ chars; rotate cleanly on archive cycle. |
| `MCP_AUTH_KEY` | Backend MCP Server | Minimum 32+ chars random bearer/API key. |
| `ADMIN_PASSWORD` | Database Admin Account | Strong unique passphrase; rotate via DB update or admin account password reset + enforce TOTP 2FA. |
| `GOOGLE_CLIENT_SECRET` | Google Cloud Console OAuth | Rotate in Google Cloud Console -> APIs & Services -> Credentials -> OAuth 2.0 Client. |
| `SMTP_PASS` | Mail Provider (if configured) | Rotate SMTP app password / API token in provider dashboard. |

## Exact Rotation & Release Steps

1. **Generate fresh production secrets without echoing values to terminal logs:**
   ```bash
   bash scripts/generate-secrets.sh .env.production
   ls -l .env.production   # verify permissions are -rw------- (600)
   git check-ignore -v .env.production
   ```
2. **Fill external provider credentials** (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`) directly in `.env.production` via `chmod 600`.
3. **Rotate database & admin credentials in MySQL / provider dashboards:**
   - Update MySQL passwords for `MYSQL_ROOT_PASSWORD` and `DB_PASSWORD` (`ALTER USER ... IDENTIFIED BY ...`).
   - Rotate the Google OAuth client secret and add `https://bylot.in` to Authorized JavaScript origins in Google Cloud Console.
   - Rotate SMTP provider API/app credentials.
   - Change the production admin password and re-enroll Admin 2FA TOTP if `ENCRYPTION_KEY` was rotated.
4. **Invalidate previously issued tokens and restart services:**
   ```bash
   docker compose --env-file .env.production -f docker-compose.yml -f docker-compose.prod.yml up -d --build
   # Inside mysql container, invalidate stale refresh tokens after JWT secret rotation:
   # DELETE FROM refresh_tokens;
   ```
5. **Create release archives strictly from git HEAD:**
   - Linux/macOS: `bash scripts/make-release-archive.sh`
   - Windows PowerShell: `pwsh -File scripts/make-release-archive.ps1` (or `powershell -ExecutionPolicy Bypass -File scripts/make-release-archive.ps1`)
   - Never zip your working directory directly (`backend/.env`, `bylot/.env`, `node_modules`, `dist`, `.playwright-mcp`, `test-results`, `backend/private/reports`, `backend/backups`, `backend/logs`, `backend/uploads` are excluded automatically by `git archive HEAD`).
