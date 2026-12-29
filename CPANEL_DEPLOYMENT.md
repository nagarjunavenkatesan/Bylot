# Bylot on cPanel Shared Hosting

One Node.js app serves everything: the API (`/api/*`), uploaded images and the React website. Docker and Nginx are not needed.

**You need:** a cPanel plan with **Setup Node.js App** (Node.js **22 or newer**) and **Terminal**, plus a MySQL 8.0.19+ or MariaDB database.

---

## 1. First install

**1. Database.** In cPanel, create a database and a user, and give the user **All Privileges** on it.

**2. Mailbox.** Create one such as `no-reply@bylot.in`. New users can't log in until they click the link emailed to them.

**3. Download the code.** In cPanel > Terminal, from your home folder. Do not put it inside `public_html`:

```bash
cd ~
git clone https://github.com/nagarjunavenkatesan/Bylot.git bylot
```

**4. Create the app.** In cPanel > Setup Node.js App > Create Application:

| Setting | Value |
|---|---|
| Node.js version | 22 or newer |
| Application mode | Production |
| Application root | `bylot` |
| Application URL | `bylot.in` |
| Application startup file | `app.js` |

An app that already uses `bylot/backend` with startup file `server.js` also works; the scripts detect it.

You don't need the **Run NPM Install** button. The script below installs everything.

**5. Run the setup.** It asks for the database and mailbox details, creates `backend/.env` with random secrets, installs the app, creates the tables and creates the admin account:

```bash
cd ~/bylot
bash scripts/cpanel-setup.sh
```

If it stops with an error, fix the problem and run it again. It keeps your existing `backend/.env`.

**6. Go live.** Turn on SSL (AutoSSL) for the domain, move any placeholder `index.html` out of `public_html`, and click **Restart** on the app page.

**7. Check.** `https://bylot.in/api/health` should say `"database":"connected"`. Then register a test user, and log in as admin to set up 2FA.

---

## 2. Updating after a GitHub change

```bash
cd ~/bylot
bash scripts/cpanel-deploy.sh
```

This pulls the current branch, installs packages, updates the website, runs new migrations and restarts the app. It never touches `backend/.env`, `backend/uploads/` or `backend/private/`.

### If you changed anything in `bylot/` (the React website)

Shared hosting is often too small to build the website, so the finished build is stored in `frontend-build/`. Rebuild it on your own computer and commit it with your change:

```bash
npm run cpanel:build
git add -A
git commit -m "Describe your change"
git push
```

If you forget, the deploy script notices and tries to build on the server instead.

---

## 3. Settings

Edit `backend/.env`, then restart the app. Useful values:

- `GOOGLE_CLIENT_ID`: turns on Google sign-in. Also add `https://bylot.in` as an authorized origin in Google Cloud.
- `SMTP_*`: the mailbox. Set `SKIP_SMTP_CHECK=false` once it is filled in.
- `TRUST_PROXY_HOPS`: `1` for cPanel, `2` if Cloudflare is also in front.

For a domain other than `bylot.in`, also rebuild the website: `VITE_SITE_URL=https://example.com npm run cpanel:build`.

**Back up** the database, `backend/.env`, `backend/uploads/` and `backend/private/`. Don't change the encryption keys later, or saved 2FA and reports become unreadable.

---

## 4. Rollback

The deploy script prints the previous commit at the start (`Current commit: ...`):

```bash
cd ~/bylot
git checkout <previous-commit>
bash scripts/cpanel-deploy.sh --no-pull
```

To return to the latest version: `git checkout main`, then run the deploy script. Rolling back does not undo database changes.

---

## 5. Problems

| Problem | What to do |
|---|---|
| `Node.js not found` | Create the app first (step 4). The Application root must match the folder name. |
| `Node.js 22 or newer is required` | Change the version on the Setup Node.js App page. |
| `Access denied` for the database | Check the name, user and password in `backend/.env`, and that the user was added to the database. |
| `Tracked files have local uncommitted modifications` | A file was edited on the server. See it with `git diff`; make the change on GitHub instead. |
| Site shows an error page | Open the app's log (Passenger log or `stderr.log`), fix the cause, then click Restart. |
| Users don't get emails | Check the `SMTP_*` values and that the mailbox password is right. |
