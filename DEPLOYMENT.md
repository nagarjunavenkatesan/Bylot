# Bylot Production Deployment Guide

Production Domain: `https://bylot.in`  
Architecture: Host Nginx (SSL / Certbot termination) → Docker Compose (`frontend` on `127.0.0.1:8080`, `backend` on `127.0.0.1:5000`, private MySQL on internal bridge network).  
> **Notice:** BYLOT DOES NOT USE ONLINE PAYMENT PROCESSING OR TELEGRAM INTEGRATION.

---

## 1. Prerequisites

- Ubuntu 22.04 LTS / Debian 12 / Rocky Linux 9 server
- **MySQL 8.0+** (strictly required if using an external database server; **MariaDB is unsupported and fails** schema/migrations due to MySQL 8-specific descending indexes and SQL constraints)
- Root or `sudo` access
- Public IP pointed to by DNS records:
  - `A bylot.in -> <SERVER_IP>`
  - `A www.bylot.in -> <SERVER_IP>`
- Docker Engine & Docker Compose V2 installed (`docker compose version`)
- Host Nginx installed (`nginx -v`)
- Certbot installed (`certbot --version`)

---

## 2. Server Setup & Cloning

```bash
# Update packages
sudo apt update && sudo apt upgrade -y

# Install Docker, Nginx, Certbot
sudo apt install -y docker.io docker-compose-v2 nginx certbot python3-certbot-nginx git curl

# Enable Docker service
sudo systemctl enable --now docker

# Create deploy directory and clone repository
sudo mkdir -p /var/www/bylot
sudo chown -R $USER:$USER /var/www/bylot
git clone https://github.com/nagarjunavenkatesan/Bylot.git /var/www/bylot
cd /var/www/bylot
```

---

## 3. Production Environment Configuration

Copy the template and set production secrets:

```bash
cp .env.example .env
chmod 600 .env
```

Generate high-entropy secrets for JWT and encryption:

```bash
# 32-byte encryption key for AES-256-GCM
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# High-entropy JWT secrets (must be at least 32 characters, and different from each other)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Configure `.env` with actual production values:

```ini
NODE_ENV=production
DB_NAME=bylot
DB_USER=bylot_prod_user
DB_PASSWORD=<STRONG_RANDOM_PASSWORD>
MYSQL_ROOT_PASSWORD=<STRONG_ROOT_PASSWORD>

REPORT_ENCRYPTION_KEY=<32_BYTE_HEX_STRING>
JWT_ACCESS_SECRET=<64_CHAR_HEX_STRING>
JWT_REFRESH_SECRET=<64_CHAR_HEX_STRING>
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=30d

FRONTEND_URL=https://bylot.in
APP_URL=https://bylot.in
ALLOWED_ORIGINS=https://bylot.in,https://www.bylot.in

GOOGLE_CLIENT_ID=<YOUR_GOOGLE_CLIENT_ID>
GOOGLE_CLIENT_SECRET=<YOUR_GOOGLE_CLIENT_SECRET>

SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=apikey
SMTP_PASS=<YOUR_SMTP_API_KEY>
EMAIL_FROM=Bylot <no-reply@bylot.in>
SKIP_SMTP_CHECK=false

# External / Separate MySQL 8 Server TLS (set DB_SSL=true if MySQL is not on the local Docker network)
DB_SSL=false
DB_SSL_REJECT_UNAUTHORIZED=true
DB_SSL_CA=

# Trust Proxy Hops:
# 1 = Single reverse proxy (no Docker frontend Nginx proxy)
# 2 = Host Nginx + Docker frontend Nginx (Docker Compose default)
# 3 = Cloudflare + host Nginx + Docker frontend Nginx
TRUST_PROXY_HOPS=2
```

---

## 4. Host Nginx & SSL Certificate Setup

1. Copy host Nginx configuration:
```bash
sudo cp deploy/nginx/bylot.in.conf /etc/nginx/sites-available/bylot.in.conf
sudo ln -sf /etc/nginx/sites-available/bylot.in.conf /etc/nginx/sites-enabled/bylot.in.conf
sudo rm -f /etc/nginx/sites-enabled/default
```

2. Temporarily comment out SSL directives or obtain Let's Encrypt certificates first:
```bash
# Obtain Let's Encrypt certificate for bylot.in and www.bylot.in
sudo certbot certonly --webroot -w /var/www/certbot -d bylot.in -d www.bylot.in
```

3. Test and reload Nginx:
```bash
sudo nginx -t
sudo systemctl reload nginx
```

---

## 5. Build and Launch Containers

```bash
# Pull base images and build containers
docker compose build --no-cache

# Start all services (MySQL, backend, frontend) in background
docker compose up -d

# Verify all containers are running and healthy
docker compose ps
```

Expected output:
- `bylot-mysql` (healthy)
- `bylot-backend` (healthy)
- `bylot-frontend` (healthy)

---

## 6. Safe Database Initialization & Migrations

MySQL automatically runs `backend/config/schema.sql` on first container volume initialization.  
To verify database tables or run migrations explicitly:

```bash
# Check MySQL tables inside container
docker compose exec mysql mysql -u bylot_prod_user -p bylot -e "SHOW TABLES;"

# Run migrations safely
docker compose exec backend npm run migrate
```

---

## 7. Production Verification & Smoke Test Checklist

Test each endpoint from outside the server:

```bash
# 1. Health Checks
curl -I https://bylot.in/health
curl -I https://bylot.in/api/health
curl -s https://bylot.in/api/health | jq .

# 2. Robots & Sitemaps
curl -I https://bylot.in/robots.txt
curl -I https://bylot.in/sitemap.xml
curl -I https://bylot.in/sitemap-pages.xml
curl -I https://bylot.in/sitemap-categories.xml

# 3. Web & SSR Meta
curl -s https://bylot.in/ | grep -i "<title>"
curl -s https://bylot.in/category/groceries | grep -i "og:title"

# 4. Soft-404 Validation (Must return HTTP 404, NOT 200)
curl -I https://bylot.in/product/99999999
curl -I https://bylot.in/category/nonexistent-xyz

# 5. Security Headers
curl -I https://bylot.in/ | grep -Ei "(strict-transport|x-content-type|x-frame|content-security)"

---

## 8. Post-Deployment Operations

### 8.1 Certbot Auto-Renewal
```bash
# Test renewal (dry run)
sudo certbot renew --dry-run

# Auto-renewal is handled by systemd timer (certbot.timer)
sudo systemctl status certbot.timer
```

### 8.2 Docker Compose Management
```bash
# View logs
cd /var/www/bylot
docker compose logs -f backend

# Restart a single service
docker compose restart backend

# Update & rebuild
git pull
docker compose build --no-cache
docker compose up -d

# Full stack restart
docker compose down && docker compose up -d

# Clean up unused images
docker image prune -a
```

### 8.3 Automated Daily Backup (7-Day Retention) & Monthly Restore Drill
```bash
# Daily backup cron at 03:00 UTC using scripts/backup.sh with 7-day retention
0 3 * * * RETENTION_DAYS=7 /var/www/bylot/scripts/backup.sh >> /var/log/bylot-backup.log 2>&1

# Monthly restore drill (1st of every month against a temporary _test DB, never live DB):
# docker compose exec -T mysql mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" -e "DROP DATABASE IF EXISTS bylot_drill_test; CREATE DATABASE bylot_drill_test;"
# DB_NAME=bylot_drill_test bash /var/www/bylot/scripts/restore.sh /var/backups/bylot/mysql/<latest_backup>.sql.gz
```

### 8.4 Monitoring, Uptime Checks & Disk-Space Alerts
- **External Uptime Check (UptimeRobot / Better Stack):**
  - Liveness check (every 60s): `GET https://bylot.in/health/live` (HTTP 200, no DB query)
  - Readiness check (every 60s): `GET https://bylot.in/ready` (HTTP 200 when MySQL reachable; alerts immediately on HTTP 503)
- **Disk-Space Alert Cron (checks `/` every 15 minutes and logs/alerts above 80%):**
```bash
*/15 * * * * df -P / | awk 'NR==2 {gsub("%",""); if ($5 >= 80) system("logger -t bylot-disk \"WARNING: disk usage at " $5 "%\"")}'
```
- **Weekly Dependency Audit Reminder (`crontab -e`):**
```bash
0 9 * * 1 cd /var/www/bylot && npm --prefix backend audit --omit=dev >> /var/log/bylot-audit.log 2>&1 && npm --prefix bylot audit --omit=dev >> /var/log/bylot-audit.log 2>&1
```
- **MySQL Slow-Query Logging (`long_query_time=0.5`):**
  Enabled by default in `docker-compose.yml` (`--slow-query-log=ON --long-query-time=0.5 --slow-query-log-file=/var/lib/mysql/mysql-slow.log`):
```bash
docker compose exec mysql mysqldumpslow -s t -t 20 /var/lib/mysql/mysql-slow.log
```
```bash
# Container health status
docker compose ps

# Backend health & readiness endpoints
curl -s https://bylot.in/health/live | jq .
curl -s https://bylot.in/ready | jq .
df -h /var/www/bylot
docker stats --no-stream
```

### 8.5 Rollback Procedure
```bash
# If a deployment breaks:
cd /var/www/bylot
git log --oneline -5  # find previous commit
git checkout <previous-commit-hash>
docker compose build --no-cache
docker compose up -d
```

### 8.6 Security Hardening (Optional)
```bash
# Fail2ban for SSH
sudo apt install -y fail2ban
sudo systemctl enable --now fail2ban

# UFW firewall (allow only 22, 80, 443)
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable

# Disable root SSH login
sudo sed -i 's/^PermitRootLogin yes/PermitRootLogin no/' /etc/ssh/sshd_config
sudo systemctl reload ssh
```

### 8.7 Log Rotation (Docker JSON File)
Confirmed active in `docker-compose.prod.yml` (`driver: "json-file"`):
- `mysql` and `backend`: `max-size: "50m"`, `max-file: "5"` (capped at 250 MB per container)
- `frontend`: `max-size: "20m"`, `max-file: "3"` (capped at 60 MB)
- Located at `/var/lib/docker/containers/<container-id>/*.log`

---

## 9. Troubleshooting Quick Reference

| Symptom | Check | Fix |
|---------|-------|-----|
| Container unhealthy | `docker compose logs <service>` | Fix env, restart |
| 502 Bad Gateway | Backend not healthy | `docker compose restart backend` |
| SSL cert expired | `certbot certificates` | `sudo certbot renew` |
| CORS errors | `.env` ALLOWED_ORIGINS | Match exact domain |
| DB connection failed | `docker compose logs mysql` | Check DB_PASSWORD matches |
| Uploads 404 | Volume mount `uploads_data` | `docker compose up -d` recreates |
| Admin 2FA not working | ENCRYPTION_KEY set? | Must be 32+ chars in `.env` |

---

**Deployment complete.** Run the smoke tests in Section 7 to verify.
```
