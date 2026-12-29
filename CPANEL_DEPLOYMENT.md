# Bylot cPanel Shared Hosting Deployment & Update Guide

This guide covers running **Bylot** on cPanel Shared Hosting using **cPanel > Setup Node.js App** (Phusion Passenger) and **cPanel > Terminal**.

---

## 1. cPanel > Setup Node.js App Settings

Use one Node.js application so Express serves both the API (`/api/*`) and the built React frontend (`bylot/dist/`):

- **Node.js version:** `20.x` or `22.x`
- **Application mode:** `Production`
- **Application root:** path to your cloned repo folder (example: `bylot` or `repositories/Bylot`)
- **Application URL:** `bylot.in`
- **Application startup file:** `app.js` *(or `server.js` — both work at repo root; if your Application root is `backend`, set startup file to `server.js`)*

---

## 2. Environment Files on cPanel (Never Commit to Git)

Keep secrets only on your cPanel server inside `backend/.env` (`chmod 600 backend/.env`):

- Required keys:
  - `NODE_ENV=production`
  - `TRUST_PROXY_HOPS=1` (1 for Apache/cPanel Passenger reverse proxy; 2 if Cloudflare is also enabled)
  - `FRONTEND_URL=https://bylot.in`
  - `APP_URL=https://bylot.in`
  - `SITE_URL=https://bylot.in`
  - `ALLOWED_ORIGINS=https://bylot.in,https://www.bylot.in`
  - `DB_HOST=localhost`, `DB_PORT=3306`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`
  - `JWT_ACCESS_SECRET` (32+ chars), `JWT_REFRESH_SECRET` (different 32+ chars)
  - `ENCRYPTION_KEY` (32+ chars), `REPORT_ENCRYPTION_KEY` (32+ chars)
  - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (or `SKIP_SMTP_CHECK=true` temporarily if mail is not configured yet)

---

## 3. Easy Terminal Commands to Pull & Update After Every GitHub Change

Open **cPanel > Terminal**, enter your Node.js virtual environment (shown at the top of your **Setup Node.js App** page in cPanel), and run the update script:

```bash
# 1. Activate cPanel NodeJS environment (use the exact source path shown in your cPanel Setup Node.js App screen)
source ~/nodevenv/<your-app-folder>/<node-version>/bin/activate

# 2. Go to your project folder
cd ~/<your-app-folder>

# 3. Pull from GitHub, install deps, rebuild frontend, run migrations, and restart Passenger in one step:
bash scripts/cpanel-deploy.sh
```

Or step-by-step manually in **cPanel > Terminal**:

```bash
cd ~/<your-app-folder>
git pull origin main
npm --prefix backend install --omit=dev
npm --prefix bylot install
npm --prefix bylot run build
node backend/scripts/migrate.js
mkdir -p tmp backend/tmp && touch tmp/restart.txt backend/tmp/restart.txt
```

> **Note:** Your server `.env` files, `backend/uploads/`, and `backend/private/` (feedback & contact messages) are git-ignored, so `git pull origin main` will never overwrite them.

---

## 4. Rollback Procedure on cPanel

If a deployment causes any issue, `scripts/cpanel-deploy.sh` prints your previous commit SHA (`Current commit: <PREV_COMMIT>`):

```bash
cd ~/<your-app-folder>
git checkout <PREV_COMMIT>
npm --prefix backend install --omit=dev
npm --prefix bylot install && npm --prefix bylot run build
mkdir -p tmp backend/tmp && touch tmp/restart.txt backend/tmp/restart.txt
```

*(Note: Never drop database tables on rollback; existing migrations are additive and non-destructive.)*
