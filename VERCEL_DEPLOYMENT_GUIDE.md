# Deploying Chaganti Real Estate to Vercel + MongoDB Atlas

This guide puts the app online as **two Vercel projects** (backend and frontend) built from the GitHub repository
`NaiduBugata/Chaganti-Real-Estates`, with **MongoDB Atlas** as a fresh, empty production database.
Local development does not change.

Total time: about 45 minutes. Do the steps in order.

---

## 0. Before you start

| You need | Notes |
| --- | --- |
| GitHub account with access to `NaiduBugata/Chaganti-Real-Estates` | The code is on the `main` branch. |
| Vercel account | Sign up at https://vercel.com with "Continue with GitHub". The Hobby (free) plan works; see step 7 for reminders. |
| MongoDB Atlas account | https://www.mongodb.com/cloud/atlas/register |
| This project on your PC with `backend\.venv` installed | Needed once, to create the empty database and the administrator (step 5). |

**Security first.** The Atlas password and admin password that were pasted into chat must be treated as exposed.
Create new ones in the steps below. Never put passwords in GitHub, in the frontend, or in chat.

Generate three random secrets now (PowerShell, in the `backend` folder) and keep them in a password manager:

```powershell
cd "C:\Users\HP\OneDrive\画像\ドキュメント\Lurnexa\Changanti Real Estate\Chaganti-Real-Estate\backend"
.\.venv\Scripts\python.exe -c "import secrets; print('SECRET_KEY =', secrets.token_urlsafe(48)); print('CRON_SECRET =', secrets.token_urlsafe(36))"
```

Optional, for browser notifications (reminder pop-ups):

```powershell
.\.venv\Scripts\python.exe -m scripts.generate_vapid
```

---

## 1. MongoDB Atlas

### 1.1 Cluster
1. Atlas → **Create** → choose a cluster (M0 Free is fine to start; M10+ for real production backups).
2. Provider/region: **AWS, Mumbai (ap-south-1)** keeps it close to users in India. Vercel functions should use the same area (step 3.4).

### 1.2 Database users (Atlas → Security → **Database Access** → Add New Database User)
Create **four** users with *Password* authentication and strong generated passwords.
For each, open **Built-in Role → "Specific Privileges"** and add exactly:

| Username (example) | Privilege | Used by |
| --- | --- | --- |
| `cre_auth` | `readWrite` on database `chaganti_real_estate` | Vercel `MONGODB_URI` |
| `cre_private` | `readWrite` on database `cre_private` | Vercel `MONGODB_PRIVATE_URI` |
| `cre_approval` | `readWrite` on database `cre_approvals` | Vercel `MONGODB_APPROVAL_URI` |
| `cre_setup` | `dbAdmin` + `readWrite` on all three databases | Only step 5 on your PC. Delete or disable it afterwards. |

Avoid `@ : / ? # [ ]` in these passwords (or URL-encode them), because they go inside a connection string.

The backend refuses to start in production if the three URIs are the same, so separate users are required.

### 1.3 Network Access (Atlas → Security → **Network Access**)
Vercel Hobby and Pro do not have fixed outbound IP addresses, so add **`0.0.0.0/0`** ("Allow access from anywhere").
Access is then protected by the strong per-database passwords and TLS. Fixed IPs need Vercel Secure Compute (Enterprise).

For step 5 your PC also connects; `0.0.0.0/0` already covers it.

### 1.4 Connection strings
Atlas → **Connect → Drivers → Python**. You get:

```
mongodb+srv://<username>:<password>@<cluster-host>/?retryWrites=true&w=majority&appName=<name>
```

Write down one string per user (replace `<username>` and `<password>`). They must start with `mongodb+srv://`.

---

## 2. Push status

The code is already on GitHub (`main`). Later changes: commit and `git push`; Vercel redeploys automatically.

---

## 3. Backend project on Vercel

### 3.1 Import
Vercel → **Add New… → Project** → Import `NaiduBugata/Chaganti-Real-Estates`.

| Setting | Value |
| --- | --- |
| Project Name | `chaganti-real-estate-backend` |
| Root Directory | `backend` (click **Edit**) |
| Framework Preset | **FastAPI** (detected from `requirements.txt`; entry point `app/main.py`) |
| Build / Install commands | leave default |

### 3.2 Environment Variables (before the first deploy)
Add these for **Production** (and Preview if you use previews). Placeholders → your values:

| Name | Value |
| --- | --- |
| `APP_NAME` | `Chaganti Real Estate` |
| `APP_ENV` | `production` |
| `LOG_LEVEL` | `INFO` |
| `MONGODB_URI` | `mongodb+srv://cre_auth:<pw>@<cluster-host>/?retryWrites=true&w=majority` |
| `MONGODB_PRIVATE_URI` | `mongodb+srv://cre_private:<pw>@<cluster-host>/?retryWrites=true&w=majority` |
| `MONGODB_APPROVAL_URI` | `mongodb+srv://cre_approval:<pw>@<cluster-host>/?retryWrites=true&w=majority` |
| `MONGODB_DATABASE` | `chaganti_real_estate` |
| `MONGODB_PRIVATE_DATABASE` | `cre_private` |
| `MONGODB_APPROVAL_DATABASE` | `cre_approvals` |
| `SECRET_KEY` | the generated `SECRET_KEY` |
| `SESSION_EXPIRY_HOURS` | `24` |
| `COOKIE_SECURE` | `true` |
| `FRONTEND_URL` | `https://chaganti-real-estate-frontend.vercel.app` (fix in step 4.4 if different) |
| `CORS_ALLOWED_ORIGINS` | same as `FRONTEND_URL` |
| `CRON_SECRET` | the generated `CRON_SECRET` |
| `DEAL_REMINDERS_ENABLED` | `true` |
| `APP_TIMEZONE` | `Asia/Kolkata` |
| `MAX_IMAGE_SIZE_MB` / `MAX_DOCUMENT_SIZE_MB` / `MAX_PROPERTY_IMAGES` | `10` / `25` / `20` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | optional; from `generate_vapid`, subject `mailto:<admin email>` |

**Do not add** `ADMIN_USERNAME`, `ADMIN_PASSWORD` or any `ADMIN_BOOTSTRAP_*`. The backend refuses to start with an admin password in its environment.
The full list is also in `backend/.env.production.example`.

### 3.3 Deploy
Click **Deploy**. When it finishes, note the domain, e.g. `https://chaganti-real-estate-backend.vercel.app`.

### 3.4 Function region
Project → Settings → **Functions → Function Region** → choose the region nearest your Atlas cluster (e.g. Mumbai `bom1`). Redeploy.

### 3.5 Check
Open `https://<backend-domain>/api/v1/health` in a browser. Expected:

```json
{"status":"ok","database":"connected","environment":"production"}
```

If it shows an error page, see **Troubleshooting**.

---

## 4. Frontend project on Vercel

### 4.1 Point the frontend at the backend
`frontend/vercel.json` sends every `/api/...` request to the backend:

```json
{ "source": "/api/:path*", "destination": "https://chaganti-real-estate-backend.vercel.app/api/:path*" }
```

If your backend domain from 3.3 is **different**, edit that line, commit and push:

```powershell
cd "C:\Users\HP\OneDrive\画像\ドキュメント\Lurnexa\Changanti Real Estate\Chaganti-Real-Estate"
git add frontend/vercel.json
git commit -m "chore: point frontend API proxy to backend domain"
git push
```

Because API calls go through the frontend's own domain, login cookies are first-party and work in every browser.

### 4.2 Import
Vercel → **Add New… → Project** → import the same repository again.

| Setting | Value |
| --- | --- |
| Project Name | `chaganti-real-estate-frontend` |
| Root Directory | `frontend` |
| Framework Preset | **Vite** |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `dist` |

### 4.3 Environment Variables

| Name | Value |
| --- | --- |
| `VITE_APP_NAME` | `Chaganti Real Estate` |
| `VITE_API_BASE_URL` | `/api/v1` |

Nothing secret ever goes into the frontend.

### 4.4 Deploy and connect both projects
1. Click **Deploy** and note the domain, e.g. `https://chaganti-real-estate-frontend.vercel.app`.
2. If it differs from what you entered in 3.2, open the **backend** project → Settings → Environment Variables, set `FRONTEND_URL` and `CORS_ALLOWED_ORIGINS` to the exact frontend domain (https, no trailing slash) → **Deployments → Redeploy**.
3. Using a custom domain later? Add it to the frontend project, then add it to `CORS_ALLOWED_ORIGINS` (comma-separated) and redeploy the backend.

---

## 5. Create the empty production database and the administrator (once)

Run this **on your PC**, from the `backend` folder, in a new PowerShell window. It:
- connects to Atlas;
- **stops without changing anything** if any database already contains records;
- creates the three databases, all collections, validation rules and indexes;
- creates one administrator with a hashed password (never printed);
- never resets an existing administrator if run again.

```powershell
cd "C:\Users\HP\OneDrive\画像\ドキュメント\Lurnexa\Changanti Real Estate\Chaganti-Real-Estate\backend"
$env:APP_ENV="production"
$env:COOKIE_SECURE="true"
$env:FRONTEND_URL="https://chaganti-real-estate-frontend.vercel.app"
$env:CORS_ALLOWED_ORIGINS="https://chaganti-real-estate-frontend.vercel.app"
$env:SECRET_KEY="<same SECRET_KEY as on Vercel>"
$env:MONGODB_SETUP_URI="mongodb+srv://cre_setup:<pw>@<cluster-host>/?retryWrites=true&w=majority"
$env:ADMIN_USERNAME="<administrator email address>"
$env:ADMIN_PASSWORD="<initial password: 12+ characters, letters and numbers>"
.\.venv\Scripts\python.exe -m scripts.setup_production
```

Expected output ends with `Initial administrator created` and `Documents per database: {... 1, ... 0, ... 0}`.

Then clear the secrets from the window and disable the setup user:

```powershell
Remove-Item Env:ADMIN_PASSWORD, Env:MONGODB_SETUP_URI, Env:SECRET_KEY
```

Atlas → Database Access → `cre_setup` → **Delete** (or Edit → temporary user).

`ADMIN_USERNAME` must be an **email address** (administrators sign in with email). Your local `.env` is not read for these values, because the environment variables above take priority.

---

## 6. First sign-in

1. Open `https://<frontend-domain>/admin/login`, sign in with the administrator email and initial password.
2. You are asked to set a **new password** immediately.
3. Open `https://<frontend-domain>/register` and register a real agent to confirm sign-up, login and the dashboard (all counts start at zero; first IDs are `OP-0001`, `AL-0001`, `APT-0001`, `DL-0001`).

---

## 7. Reminders (follow-ups and scheduled sales)

Vercel has no always-running process. Reminders are sent whenever this address is called:

```
GET https://<backend-domain>/api/v1/internal/process-reminders
Authorization: Bearer <CRON_SECRET>
```

Each call sends everything that is due (including anything missed), never twice, and moves past-due scheduled sales to *Pending*.
Without the right header the address answers "not found".

| Option | Timing | Setup |
| --- | --- | --- |
| **Vercel Cron, Hobby (already configured)** | once a day, 03:30 UTC (09:00 IST), may run any time within that hour | `backend/vercel.json`; Vercel adds the header automatically. |
| **Vercel Pro** | every minute | change the schedule in `backend/vercel.json` to `"* * * * *"`, commit, push. |
| **Free external scheduler** (recommended on Hobby) | every minute | e.g. cron-job.org → new job → URL above, schedule every 1 minute, request method GET, add header `Authorization` = `Bearer <CRON_SECRET>`. Keep the daily Vercel cron as a fallback. |

With only the daily Hobby cron, reminders arrive up to a day late. Use one of the every-minute options for on-time reminders.

The notification bell refreshes every minute in the browser; live pop-ups need the optional VAPID keys.

---

## 8. Final checks (5 minutes)

| Check | How |
| --- | --- |
| Backend health | `https://<backend>/api/v1/health` shows `"database":"connected"`. |
| Page refresh / direct links | Open `https://<frontend>/properties` directly and press F5 — the page loads (no 404). |
| Login persists | Sign in, refresh, close and reopen the browser tab. |
| Upload | Add a property with a photo larger than 5 MB; it uploads and the photo opens. |
| Sale + reminder | Schedule a sale 3 minutes ahead; with an every-minute scheduler the reminder appears in the bell. |
| Privacy | A second agent account sees none of the first agent's records. |
| Atlas | Atlas → Browse Collections: records appear under `cre_private`; there is no development data. |

---

## 9. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Backend deploy log or `/health` shows `Production requires MONGODB_URI` | A Mongo variable is missing or entered only for Preview. Add it for **Production** and redeploy. |
| `must point to MongoDB Atlas over TLS` | A URI is not `mongodb+srv://…` or points to localhost. |
| `Production must use separate restricted database users` | The three URIs are identical. Use the three users from 1.2. |
| `requires CRON_SECRET` | Add `CRON_SECRET` (32+ characters). |
| `Remove ADMIN_PASSWORD …` | Delete `ADMIN_PASSWORD` / `ADMIN_BOOTSTRAP_*` from the backend's Vercel variables. |
| `/health` shows `"database":"unavailable"` or timeouts | Atlas Network Access lacks `0.0.0.0/0`, wrong password, or special characters not URL-encoded. |
| Login works but every action says *Request origin not allowed* | `CORS_ALLOWED_ORIGINS` does not exactly match the frontend address (https, no trailing slash). Fix and redeploy the backend. |
| Frontend shows *Network error* or API returns the HTML page | `frontend/vercel.json` rewrite still points to a wrong backend domain. Fix, commit, push. |
| 404 when refreshing a page | Frontend Root Directory is not `frontend`, so `frontend/vercel.json` is not used. |
| `setup_production` prints `STOPPED: … already contain records` | The Atlas database is not empty. Nothing was changed. Use a new cluster/database names, or decide yourself what to delete in Atlas before running again. |
| `setup_production` cannot reach MongoDB | Check the `cre_setup` URI, its privileges, and Network Access. |
| Upload fails with *Part of the file did not arrive* | Network interruption during a large upload; upload again. |
| Reminders late | Only the daily Hobby cron is active; add an every-minute scheduler (section 7). |
| Everyone was signed out | `SECRET_KEY` was changed. Keep it stable. |

## 10. Known limits
- Administrator two-factor sign-in (MFA) is not built yet; use a long unique admin password.
- Password recovery is handled by the administrator (no email/SMS provider).
- Files are stored in MongoDB (GridFS). On the free M0 cluster storage is limited to 512 MB; move to M10+ when photos grow.
