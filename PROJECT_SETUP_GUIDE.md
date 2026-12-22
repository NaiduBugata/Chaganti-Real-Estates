# Chaganti Real Estate: Setup Guide (Windows)

This guide takes the project from a copied folder to a running app on a new Windows PC. Run every command in **Windows PowerShell**. Commands assume the project lives at `C:\Chaganti-Real-Estate`; replace that path with your own.

---

## 1. System requirements

| Software | Version | Download |
|---|---|---|
| Python | **3.11.x** (the project is built and tested on 3.11.9) | https://www.python.org/downloads/windows/ |
| Node.js (includes npm) | **20.19+ or 22.12+** (Vite 8 needs one of these; LTS recommended) | https://nodejs.org/en/download |
| MongoDB Community Server | **8.x** (tested on 8.2) | https://www.mongodb.com/try/download/community |
| MongoDB Compass (optional GUI) | latest | https://www.mongodb.com/try/download/compass |
| MongoDB Database Tools (`mongodump` / `mongorestore`, for backup and restore) | latest | https://www.mongodb.com/try/download/database-tools |
| mongosh (optional shell) | latest | https://www.mongodb.com/try/download/shell |
| A modern browser | Chrome or Edge recommended (needed for browser notifications) | |

Install notes:
- **Python:** tick **"Add python.exe to PATH"** in the installer.
- **MongoDB Server:** choose **"Install MongoDB as a Service"**. It then starts automatically with Windows.
- **Database Tools:** this is a separate download. Add its `bin` folder (for example `C:\Program Files\MongoDB\Tools\100\bin`) to PATH.

Check the installs:

```powershell
python --version
```
```powershell
node --version
```
```powershell
npm --version
```
```powershell
mongod --version
```

---

## 2. Project structure

```
Chaganti-Real-Estate/
├─ backend/                    FastAPI API (Python)
│  ├─ app/                     application code (main.py is the entry point)
│  │  └─ assets/fonts/         Telugu fonts used for PDF brochures (required)
│  ├─ scripts/                 one-off setup scripts
│  │  ├─ initialize_database.py   creates collections and indexes
│  │  ├─ bootstrap_admin.py       creates the first administrator
│  │  ├─ generate_vapid.py        creates Web Push keys
│  │  └─ whatsapp_templates.py    optional, Meta WhatsApp templates
│  ├─ requirements.txt         exact Python dependencies
│  ├─ .env.example             backend settings template
│  └─ .env                     your real backend settings (secret)
├─ frontend/                   React + Vite app
│  ├─ src/                     application code
│  ├─ public/                  static files (includes the service worker for notifications)
│  ├─ index.html
│  ├─ vite.config.js           dev server: port 5173, proxies /api to the backend
│  ├─ package.json / package-lock.json
│  ├─ .env.example             frontend settings template
│  └─ .env                     your frontend settings
├─ README.md
└─ Docs/
```

The app uses three MongoDB databases on one server:

| Database | Contents |
|---|---|
| `chaganti_real_estate` | users, sessions, counters |
| `cre_private` | agent profiles, sellers, buyers, properties, plans, follow-ups, notifications, uploaded files (GridFS) |
| `cre_approvals` | agent applications, plan reviews, approval history, admin audit log |

---

## 3. Transferring the project

**Copy these:**
- `backend\app\`, `backend\scripts\`, `backend\requirements.txt` and `backend\.env.example`
- `frontend\src\`, `frontend\public\`, `frontend\index.html`, `frontend\vite.config.js`, `frontend\package.json`, `frontend\package-lock.json` and `frontend\.env.example`
- `README.md`, `.gitignore` and `Docs\`
- **`backend\.env`**, but only if you are moving the existing data as well. Copy it privately (a USB drive, not email or chat), because it holds the secret key and the private Web Push key. See section 7.

**Do not copy these** (they are rebuilt on the new PC and are large or machine-specific):
- `backend\.venv\`
- `frontend\node_modules\`
- `frontend\dist\`
- any `__pycache__\` folder, and `*.log` files

**Uploaded photos and documents are not in the project folder.** They are stored inside MongoDB (GridFS). To move them, move the database (section 6.4).

---

## 4. Frontend setup

```powershell
cd C:\Chaganti-Real-Estate\frontend
```
```powershell
npm ci
```
```powershell
Copy-Item .env.example .env
```

`npm ci` installs the exact versions in `package-lock.json`. If it fails, use `npm install` instead.

The default `frontend\.env` values work as they are (see section 7.2).

---

## 5. Backend setup

```powershell
cd C:\Chaganti-Real-Estate\backend
```
```powershell
python -m venv .venv
```
```powershell
.\.venv\Scripts\Activate.ps1
```
```powershell
python -m pip install --upgrade pip
```
```powershell
pip install -r requirements.txt
```

If `Activate.ps1` is blocked ("running scripts is disabled"), allow local scripts for your user once, then activate again:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

When the environment is active, the prompt starts with `(.venv)`. Every backend command below assumes it is active and that you are in the `backend` folder.

Then create `backend\.env` (section 7.1), initialise the database (section 6.2) and create the administrator (section 10).

---

## 6. Database setup

### 6.1 Start MongoDB

MongoDB installed as a service usually starts by itself. To start it manually (in an **Administrator** PowerShell):

```powershell
net start MongoDB
```

Check that it is listening on port 27017:

```powershell
Test-NetConnection 127.0.0.1 -Port 27017
```

### 6.2 Create collections and indexes (first time, and after updates)

```powershell
cd C:\Chaganti-Real-Estate\backend
```
```powershell
.\.venv\Scripts\Activate.ps1
```
```powershell
python -m scripts.initialize_database
```

The script prints the three database names and how many collections it created. It is safe to run again.

### 6.3 Connect with MongoDB Compass

1. Open Compass and click **New connection**.
2. URI: `mongodb://127.0.0.1:27017`
3. Click **Connect**. The three databases from section 2 appear after step 6.2.

### 6.4 Back up and restore the data (moving to a new PC)

These steps need MongoDB Database Tools (section 1).

**On the old PC**, back up the three databases:

```powershell
mongodump --uri="mongodb://127.0.0.1:27017" --db=chaganti_real_estate --out="C:\cre-backup"
```
```powershell
mongodump --uri="mongodb://127.0.0.1:27017" --db=cre_private --out="C:\cre-backup"
```
```powershell
mongodump --uri="mongodb://127.0.0.1:27017" --db=cre_approvals --out="C:\cre-backup"
```

Copy `C:\cre-backup` to the new PC, together with the old `backend\.env` (see section 7.1).

**On the new PC**, with MongoDB running:

```powershell
mongorestore --uri="mongodb://127.0.0.1:27017" "C:\cre-backup"
```

Then run `python -m scripts.initialize_database` (section 6.2) to make sure all indexes exist.

To restore over existing data, add `--drop`. This replaces the collections on the new PC, so use it only if that PC has no data you need.

---

## 7. Environment configuration

### 7.1 Backend: `backend\.env`

Create it from the template:

```powershell
cd C:\Chaganti-Real-Estate\backend
```
```powershell
Copy-Item .env.example .env
```

Open `backend\.env` in a text editor and set these values. Safe example values are shown; replace anything in `< >`.

```ini
APP_NAME=Chaganti Real Estate
APP_ENV=development
APP_HOST=127.0.0.1
APP_PORT=8000

MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DATABASE=chaganti_real_estate
MONGODB_PRIVATE_DATABASE=cre_private
MONGODB_APPROVAL_DATABASE=cre_approvals
MONGODB_PRIVATE_URI=
MONGODB_APPROVAL_URI=

FRONTEND_URL=http://localhost:5173
CORS_ALLOWED_ORIGINS=http://localhost:5173

SECRET_KEY=<at least 32 random characters, see below>
SESSION_EXPIRY_HOURS=24
COOKIE_SECURE=false

ADMIN_BOOTSTRAP_NAME=<Administrator name>
ADMIN_BOOTSTRAP_EMAIL=<admin@example.com>
ADMIN_BOOTSTRAP_PASSWORD=<a strong password, removed again after section 10>

MAX_IMAGE_SIZE_MB=10
MAX_DOCUMENT_SIZE_MB=25
MAX_PROPERTY_IMAGES=20
LOG_LEVEL=INFO

VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:<admin@example.com>
REMINDER_POLL_SECONDS=15
```

Generate a `SECRET_KEY` and paste the output into `.env`:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Rules the backend checks at startup (it will not start otherwise):
- `SECRET_KEY` must be at least 32 characters.
- `APP_ENV` must be `development`, `test` or `production`.
- `SESSION_EXPIRY_HOURS` must be between 1 and 168.
- `CORS_ALLOWED_ORIGINS` cannot be `*`.

**Moving existing data:** reuse the old PC's `SECRET_KEY` and VAPID keys instead of creating new ones.
- `SECRET_KEY` is used to hash sessions and tokens. A new key signs everyone out and makes any codes already issued stop working.
- New VAPID keys mean every agent has to turn browser notifications on again in Settings.

Lines in `.env.example` that the code no longer reads (`MAX_AUDIO_SIZE_MB` and `MAX_VOICE_NOTES`) are ignored and can stay.

### 7.2 Frontend: `frontend\.env`

```ini
VITE_APP_NAME=Chaganti Real Estate
VITE_API_BASE_URL=/api/v1
```

Keep `VITE_API_BASE_URL=/api/v1`. The Vite dev server forwards `/api` to the backend at `http://127.0.0.1:8000`.
- To use another backend address, add `VITE_DEV_API_TARGET=http://127.0.0.1:<port>`.
- Never put database URIs, secret keys or private keys in `frontend\.env`: everything in it is visible in the browser.

---

## 8. Additional configuration

### 8.1 Browser notifications (Web Push) for follow-up reminders

Reminders always appear inside the app (bell icon). For Chrome/Edge pop-up notifications, generate VAPID keys once. Skip this if you copied the old `.env` that already has them.

```powershell
cd C:\Chaganti-Real-Estate\backend
```
```powershell
.\.venv\Scripts\Activate.ps1
```
```powershell
python -m scripts.generate_vapid
```

The script writes `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` into `backend\.env` and refuses to overwrite keys that already exist. Restart the backend afterwards. Each agent then turns on notifications in **Settings → Notifications**.

Notes:
- The reminder checker runs inside the backend every `REMINDER_POLL_SECONDS` (15 seconds by default). No separate service is needed.
- Browsers allow notifications on `http://localhost` without HTTPS. Any other address needs HTTPS.
- Whether Windows shows the pop-up also depends on Windows notification settings and Focus Assist.

### 8.2 File storage

Photos, documents and plans are stored in MongoDB GridFS inside `cre_private` (with review copies in `cre_approvals`). No folder or cloud storage needs to be configured. Size limits come from `MAX_IMAGE_SIZE_MB`, `MAX_DOCUMENT_SIZE_MB` and `MAX_PROPERTY_IMAGES`.

### 8.3 PDF brochures

These use the bundled fonts in `backend\app\assets\fonts\`, so make sure that folder is copied. Nothing else is needed.

### 8.4 WhatsApp

Sharing works through the phone's or computer's own WhatsApp (share sheet, or a download plus a WhatsApp link). This needs no setup.

The optional Meta WhatsApp Business Cloud API settings (`WHATSAPP_*` in `.env`) can be left empty. The app does not use them for normal sharing.

### 8.5 Email and SMS

Email and SMS are not configured. Password recovery and contact verification go through the administrator.

---

## 9. Running the project

Use **two PowerShell windows**, started in this order.

**Before you start:** MongoDB must be running (section 6.1).

**Terminal 1: backend**

```powershell
cd C:\Chaganti-Real-Estate\backend
```
```powershell
.\.venv\Scripts\Activate.ps1
```
```powershell
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Wait for `Application startup complete`. `--reload` restarts the backend automatically when code changes. Leave it out for normal daily use.

**Terminal 2: frontend**

```powershell
cd C:\Chaganti-Real-Estate\frontend
```
```powershell
npm run dev
```

| What | URL |
|---|---|
| App (home page) | http://localhost:5173 |
| Agent login | http://localhost:5173/login |
| Agent signup | http://localhost:5173/register |
| Admin login | http://localhost:5173/admin/login |
| Backend health check | http://127.0.0.1:8000/api/v1/health |
| API documentation (development only) | http://127.0.0.1:8000/docs |

The health check should show `"status":"ok"` and `"database":"connected"`.

**Stop:** press `Ctrl + C` in each terminal.

**Optional production-style build** (served on port 4173, still using the backend on 8000):

```powershell
cd C:\Chaganti-Real-Estate\frontend
```
```powershell
npm run build
```
```powershell
npm run preview
```

If you use the build, add `http://localhost:4173` to `CORS_ALLOWED_ORIGINS` in `backend\.env`, separated by a comma, and restart the backend.

---

## 10. Initial account setup

### Administrator

1. Fill in `ADMIN_BOOTSTRAP_NAME`, `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD` in `backend\.env`. If you leave any of them empty, the script asks for it, and the password is not shown as you type.
2. Run:

```powershell
cd C:\Chaganti-Real-Estate\backend
```
```powershell
.\.venv\Scripts\Activate.ps1
```
```powershell
python -m scripts.bootstrap_admin
```

3. Sign in at http://localhost:5173/admin/login.
4. **Delete the `ADMIN_BOOTSTRAP_PASSWORD` value from `backend\.env`** after the first successful sign-in.

The script never changes an admin that already exists. To set a new password for that admin (this also signs them out everywhere):

```powershell
python -m scripts.bootstrap_admin --reset-password
```

If you restored a database backup (section 6.4), the administrator already exists. Do not run the script unless you need a password reset.

### Agents

Agents create their own accounts at http://localhost:5173/register. After the first sign-in they choose English or Telugu. Each agent only ever sees their own records. The administrator manages agent accounts and plan approvals from the admin portal.

---

## 11. Troubleshooting

| Problem | Fix |
|---|---|
| `python` or `node` is not recognised | Reinstall with "Add to PATH" ticked, then open a **new** PowerShell window. |
| `Activate.ps1 cannot be loaded … running scripts is disabled` | `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`, then activate again. |
| `pip install` fails on `uharfbuzz`, `pillow` or `argon2-cffi` | Use Python 3.11 (64-bit). These packages ship ready-made Windows wheels for it, so other versions may try to compile and fail. Then run `python -m pip install --upgrade pip` and try again. |
| `npm ci` or `npm run dev` fails with an engine or syntax error | Node.js is too old. Install 20.19+ or 22.12+. |
| Backend fails with `SECRET_KEY must be set …` | Set a 32+ character `SECRET_KEY` in `backend\.env` (section 7.1). |
| Backend fails with another `ValueError` on startup | The message names the `.env` setting to fix (see the rules in section 7.1). |
| `ERROR: cannot reach MongoDB …` or the health check shows `"database":"unavailable"` | Start MongoDB: `net start MongoDB` (Administrator PowerShell). Check `MONGODB_URI=mongodb://127.0.0.1:27017`. |
| `net start MongoDB` says the service name is invalid | MongoDB was not installed as a service. Rerun the MongoDB installer and choose "Install as a Service". |
| `Port 5173 is already in use` | Vite will not switch ports. Close the other `npm run dev` window, or find the process with the command after this table. |
| Port 8000 already in use | Another backend is running. Find it with the command after this table and close that window. |
| Pages load but every action says the server can't be reached | The backend isn't running, or it isn't on port 8000. Start Terminal 1 (section 9). |
| Sign-in works, then you are signed straight out, or you see CORS errors in the browser console | Open the app at `http://localhost:5173` (not `127.0.0.1:5173`) and keep `CORS_ALLOWED_ORIGINS=http://localhost:5173`. `COOKIE_SECURE` must be `false` on http. |
| Everyone was signed out after moving PCs | `SECRET_KEY` changed. That is expected; sign in again, or reuse the old key (section 7.1). |
| Admin password unknown | `python -m scripts.bootstrap_admin --reset-password` (section 10). |
| No browser pop-ups for reminders | Run `python -m scripts.generate_vapid`, restart the backend, turn notifications on in Settings, and allow notifications for the site in the browser and in Windows. |
| `mongodump` / `mongorestore` not recognised | Install MongoDB Database Tools and add its `bin` folder to PATH (section 1). |

To find what is using a port (replace 5173 with 8000 or 27017 as needed):

```powershell
Get-NetTCPConnection -LocalPort 5173 -State Listen | Select-Object LocalPort, OwningProcess, @{n='Program';e={(Get-Process -Id $_.OwningProcess).ProcessName}}
```

---

## 12. Daily startup

1. MongoDB starts with Windows. If it didn't, run `net start MongoDB` in an Administrator PowerShell.

2. Terminal 1, the backend:

```powershell
cd C:\Chaganti-Real-Estate\backend; .\.venv\Scripts\Activate.ps1; python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

3. Terminal 2, the frontend:

```powershell
cd C:\Chaganti-Real-Estate\frontend; npm run dev
```

4. Open http://localhost:5173.

After pulling code updates, run `pip install -r requirements.txt` in the backend (venv active), `npm ci` in the frontend, and `python -m scripts.initialize_database`.

---

## Not verified in this guide

- The steps were checked against the project's files and the versions installed on the development PC: Python 3.11.9, Node.js 26, MongoDB 8.2. A complete install on a fresh PC has not been run.
- The `mongodump` / `mongorestore` commands are not tested here, because MongoDB Database Tools are not installed on the development PC.
- Python versions other than 3.11 are untested.
- Production deployment (HTTPS, separate MongoDB users, admin MFA) is out of scope. See "Before production" in `README.md`.
