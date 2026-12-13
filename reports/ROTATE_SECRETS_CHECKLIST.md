# BYLOT — ROTATE SECRETS CHECKLIST (NAMES ONLY)

> **CRITICAL NOTICE:**
> 1. Local environment files (`backend/.env` and `bylot/.env`) contain development credentials that must **not** be reused in production (`DB_PASSWORD` is 4 chars, `MCP_AUTH_KEY` is <32 chars, `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` match dev defaults in `env.js`, and `ENCRYPTION_KEY` matches a test fallback).
> 2. `ADMIN_PASSWORD` was previously exposed in Git-tracked files (`BYLOT_LOGIN_AUTH_AUDIT.md`, `scratch/test_auth_flows_detail.js`, `scratch/test_auth_matrix.js`). Although redacted in the current working tree, it remains in Git commit history until rotated in production and optionally purged via a separate owner-approved `git filter-repo` pass.
> 3. Do **not** delete your local `.env` copies needed for local development; verify `git check-ignore -v backend/.env bylot/.env .env.production` remains active.
> 4. **Encryption Key Caution:** Do **not** rotate `ENCRYPTION_KEY` or `REPORT_ENCRYPTION_KEY` on an existing database containing encrypted records (`admin_2fa` TOTP secrets, encrypted PII, or `.enc` report archives) until a key-migration / 2FA re-enrollment procedure is prepared and verified.

## Secrets Rotation Checklist

Generate fresh high-entropy values (minimum 32–64 random bytes via `openssl rand -hex 32` or a password manager) for each item below:

| Variable / Credential Name | Scope | Rotation Requirement |
|---|---|---|
| `DB_PASSWORD` | Backend / MySQL | Minimum 24+ random characters; must differ from `MYSQL_ROOT_PASSWORD`. |
| `MYSQL_ROOT_PASSWORD` | MySQL container | Strong unique root password; never exposed externally. |
| `JWT_ACCESS_SECRET` | Backend Auth | Minimum 32+ chars (64-char hex recommended); must differ from `JWT_REFRESH_SECRET`. |
| `JWT_REFRESH_SECRET` | Backend Auth | Minimum 32+ chars (64-char hex recommended); rotating invalidates existing refresh sessions. |
| `ENCRYPTION_KEY` | Backend PII / 2FA | Minimum 32+ chars; **only rotate after planning re-encryption of existing DB rows / Admin 2FA re-enrollment** (existing local `.env` matches test string). |
| `REPORT_ENCRYPTION_KEY` | Backend Admin Reports | Minimum 32+ chars; **retain decryption capability or re-encrypt existing `.enc` report archives before rotating**. |
| `MCP_AUTH_KEY` | Backend MCP Server | Minimum 32+ chars random bearer/API key (existing local `.env` is <32 chars). |
| `ADMIN_PASSWORD` | Database Admin Account | **CRITICAL ROTATION REQUIRED:** Previously exposed in Git history; rotate immediately and enforce TOTP 2FA. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google Cloud Console OAuth | Configure explicit Web + Android client IDs (no hardcoded `docker-compose.yml` fallback); rotate `GOOGLE_CLIENT_SECRET` in Google Cloud Console. |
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
