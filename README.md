# Chaganti Real Estate

Private, multi-tenant real estate CRM for agents, plus a restricted approval portal for the administrator.

- `frontend/` React + Vite (JavaScript/JSX)
- `backend/` FastAPI + MongoDB (GridFS for private files)

## Requirements

- Python 3.11+, Node.js 20+
- MongoDB Community Server running locally at `mongodb://127.0.0.1:27017` (view it in MongoDB Compass with the same URI)

## Backend (PowerShell)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env   # first time only, then set SECRET_KEY and the ADMIN_BOOTSTRAP_* values
python -m scripts.initialize_database
python -m scripts.bootstrap_admin
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

`SECRET_KEY` must be at least 32 random characters, for example:
`python -c "import secrets; print(secrets.token_urlsafe(48))"`.

`bootstrap_admin` is idempotent. It reads `ADMIN_BOOTSTRAP_NAME/EMAIL/PASSWORD` from `backend/.env` (or prompts for them).
After the first admin sign-in, remove `ADMIN_BOOTSTRAP_PASSWORD` from `.env`. Use `python -m scripts.bootstrap_admin --reset-password` to reset it.

## Frontend (second terminal)

```powershell
cd frontend
npm install
npm run dev
```

## URLs

| | |
|---|---|
| App | http://localhost:5173 |
| Agent login | http://localhost:5173/login |
| Admin login | http://localhost:5173/admin/login |
| API | http://127.0.0.1:8000 |
| API docs (development only) | http://127.0.0.1:8000/docs |
| Health | http://127.0.0.1:8000/api/v1/health |

## Databases

| Database | Contents |
|---|---|
| `chaganti_real_estate` | users, sessions, counters |
| `cre_private` | agent profiles, sellers, properties, buyers, plans, follow-ups, notifications, private files (GridFS) |
| `cre_approvals` | agent applications, plan submissions and reviews, approval history, admin audit log, review copies of submitted documents |

Every private record carries an `agent_id` taken from the server session, and every query is scoped to it. Admin code only connects to `chaganti_real_estate` and `cre_approvals`.

## Before production

- `APP_ENV=production`, `COOKIE_SECURE=true`, HTTPS origins only.
- Separate MongoDB users per database (`MONGODB_URI`, `MONGODB_PRIVATE_URI`, `MONGODB_APPROVAL_URI`); the approval user must not be able to read `cre_private`.
- Admin two-factor sign-in (MFA) is not built yet: the admin account is protected by its password, rate limits and must-change-password on first sign-in only.
- Configure malware scanning for uploads. None is configured in this release.
- Password recovery and contact verification are administrator-mediated; no email/SMS provider is configured.

## Deploying to Vercel + MongoDB Atlas (fresh production database)

Two Vercel projects from this repository. Local development is unchanged (localhost MongoDB, `uvicorn`, `npm run dev`).

| Vercel project | Root Directory | Settings |
| --- | --- | --- |
| `chaganti-real-estate-backend` | `backend` | Framework FastAPI (auto-detected from `app/main.py`). Env vars: see `backend/.env.production.example`. |
| `chaganti-real-estate-frontend` | `frontend` | Vite, `npm ci`, `npm run build`, output `dist` (in `frontend/vercel.json`). Env: `VITE_APP_NAME`, `VITE_API_BASE_URL=/api/v1`. |

1. **Atlas**: create the cluster, three database users (readWrite on `chaganti_real_estate`, `cre_private`, `cre_approvals` respectively) and one owner user for setup. Network Access: Vercel has no fixed outbound IPs on Hobby/Pro, so allow `0.0.0.0/0` (access then depends on strong passwords and TLS) or use Vercel Secure Compute (Enterprise) for fixed IPs.
2. **Deploy the backend** with the env vars from `backend/.env.production.example`. It refuses to start if a MongoDB URI is missing or not Atlas/TLS, if `CRON_SECRET` is missing, or if an admin password is present.
3. **Set the frontend rewrite**: in `frontend/vercel.json` the `/api/:path*` destination must be the backend's production URL. API calls then stay on the frontend's own domain, so cookies are first-party (`SameSite=Lax`, `Secure`, `HttpOnly`). Put the frontend URL in the backend's `FRONTEND_URL` and `CORS_ALLOWED_ORIGINS`.
4. **Create the empty database once** from your PC (it stops if the database already has records, and never deletes anything):
   ```powershell
   cd backend
   $env:APP_ENV="production"; $env:COOKIE_SECURE="true"
   $env:CORS_ALLOWED_ORIGINS="https://<frontend>.vercel.app"; $env:FRONTEND_URL="https://<frontend>.vercel.app"
   $env:SECRET_KEY="<same as on Vercel>"
   $env:MONGODB_SETUP_URI="mongodb+srv://<owner-user>:<password>@<cluster-host>/"
   $env:ADMIN_USERNAME="<admin email>"; $env:ADMIN_PASSWORD="<initial password, 12+ chars, letters and numbers>"
   .\.venv\Scripts\python.exe -m scripts.setup_production
   Remove-Item Env:ADMIN_PASSWORD, Env:MONGODB_SETUP_URI
   ```
5. **Reminders**: Vercel has no always-on process. `/api/v1/internal/process-reminders` sends everything due (needs `Authorization: Bearer <CRON_SECRET>`; Vercel Cron adds it). `backend/vercel.json` runs it once a day, which is all the Hobby plan allows. For on-time reminders call it every minute: Vercel Pro (change the schedule to `* * * * *`) or an external scheduler (for example cron-job.org) sending the same header.
6. **Uploads** larger than 3 MB are sent in 4 MB parts (Vercel caps one request at 4.5 MB) and joined on the server; size limits are unchanged and files stay in GridFS.
