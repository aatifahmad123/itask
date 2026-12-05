# iTask - Team Task Management

iTask is a full-stack learning project: a small team task manager with **four roles** (Super Admin, Admin, Team Lead, Member), **JWT authentication**, **role-based access control enforced in the API**, a **SQLite** database managed with **Alembic** migrations, and deployment via **Docker Compose** and **Kubernetes**.

| Role | Can do |
|---|---|
| **Super Admin** | Exactly one admin, created on the first start from `SUPER_ADMIN_*` (see [Super Admin & demo data](#super-admin--demo-data)). Everything an admin can do, plus the only one who can create, edit, deactivate or delete other admins (or make someone an admin). Changes their own password on the **Profile** page; their account can't be edited or deleted from the dashboard (name/email: `python -m app.reset_super_admin`). Their dashboard is titled **Super Admin Dashboard** |
| **Admin** | Manage leads and members (create / edit / deactivate / delete, set roles, reset passwords), manage teams, view every team's tasks, **Profile**. Cannot edit their own account or other admins (only the Super Admin can); changes their own password on the Profile page. Admins are not bound to a team (any team sent for an admin is ignored) |
| **Team Lead** | Create / edit / delete tasks for **their own team only**, assign tasks to their team's members, view team members, **My Space**, **Profile** |
| **Member** | View their own team's tasks and team members; **update status and remarks** of their team's tasks (cannot add, delete, reassign or change title/dates); **My Space**, **Profile** |

**My Space** (leads and members): the tasks assigned to you, plus one private notes editor that saves automatically.

**Profile** (every role, also opened by clicking your avatar at the top right): pick one of seven built-in avatars or upload your own photo (or remove it), see your account details, and change your password (checked against your current password) - for everyone, including the Super Admin.

**Admin / Super Admin Dashboard:** KPI cards (total users, teams, admins, team leads, members, tasks) and the user list with role and status (Active / Inactive) badges, search, and role and status filters. Rows only show the actions the logged-in admin is allowed to use.

**Team Members** (leads and members): the active members of your team, each with their avatar, uploaded photo or initials.

**Task lists** can be searched, filtered and sorted by due date or assigned date (admins can also sort by recently added).

---

## Contents
1. [Architecture](#architecture)
2. [Tech stack](#tech-stack)
3. [Project structure](#project-structure)
4. [Quick start (Docker Compose)](#quick-start-docker-compose)
5. [Environment variables](#environment-variables)
6. [Super Admin & demo data](#super-admin--demo-data)
7. [Running without Docker (local dev)](#running-without-docker-local-dev)
8. [Database migrations](#database-migrations)
9. [API documentation](#api-documentation)
10. [How authorization works](#how-authorization-works)
11. [Testing](#testing)
12. [Kubernetes deployment](#kubernetes-deployment)
13. [Troubleshooting](#troubleshooting)

---

## Architecture

```
                  Browser
                     │  http://localhost:8000/genai-dev/itask/
                     ▼
                  ┌──────────────────────────────┐
                  │ backend  (FastAPI + Uvicorn) │  :8000
                  │  /genai-dev/itask/api/* → routers  │  → services → models
                  │  /genai-dev/itask/docs  → Swagger  │
                  │  /genai-dev/itask/*     → React app│  static files from backend/static
                  └──────────────┬───────────────┘
                                 │ SQLAlchemy (sqlite3)
                                 ▼
                  ┌──────────────────────────────┐
                  │ /app/data/itask.db  (SQLite) │  file in a Docker volume / PVC
                  └──────────────────────────────┘
```

- **Every URL starts with `/genai-dev/itask`**: the app at `/genai-dev/itask/`, the API at `/genai-dev/itask/api/...`, Swagger at `/genai-dev/itask/docs` (and `/genai-dev/itask/openapi.json`). `/` redirects to `/genai-dev/itask/`; anything else outside the prefix is a 404. The prefix is set in two places, `backend/app/core/config.py` (`BASE_PATH`) and `frontend/vite.config.ts` (`base`): change both together. Built-in avatars are stored as `/avatars/<name>.png` and the frontend adds the prefix when showing them, so stored values don't depend on it.
- **One server.** `npm run build` in `frontend/` writes the built React app into `backend/static/`; `backend/Dockerfile` copies it into the image (and stops with an error if it is missing). The backend serves those files itself (`backend/app/frontend.py`): existing files as they are (hashed `assets/` cached for a year), any other `/genai-dev/itask/...` path gets `index.html` so React Router shows the page, and unknown `/genai-dev/itask/api/...` paths get a JSON 404. There is no nginx and no separate frontend container. App and API share one origin, so no CORS setup is needed.
- On start-up the backend container runs `alembic upgrade head` (migrations), then `python -m app.seed` (creates the Super Admin from env vars if there is none yet, otherwise does nothing), then starts the API - see `backend/entrypoint.sh`.
- The login endpoint returns a **JWT**. The frontend stores it in `localStorage` and sends it as `Authorization: Bearer <token>` on every request. When the API answers `401` (expired / invalid token) the frontend logs out and shows "session expired" on the login page.

### Backend layers
| Layer | Folder | Responsibility |
|---|---|---|
| Routers | `app/routers/` | HTTP endpoints, request/response models, **which roles may call** |
| Services | `app/services/` | Business rules: team isolation, validation against the DB, guard rails |
| Schemas | `app/schemas.py` | Pydantic validation of input / shape of output |
| Models | `app/models.py` | SQLAlchemy tables, relationships, constraints |
| Deps | `app/deps.py` | `get_current_user` (decodes JWT) and `require_roles(...)` |

### Database schema
```
teams (id PK, name UNIQUE, created_at)
   ▲ 1
   │                      ┌──────────── assigned_to (FK users, ON DELETE CASCADE)
   │ N                    │  ┌───────── assigned_by (FK users, ON DELETE SET NULL)
users (id PK, name, email UNIQUE, hashed_password, role ENUM(admin|lead|member),
       team_id FK teams ON DELETE SET NULL, is_active, created_at, updated_at)
       is_super_admin BOOLEAN   -- at most one TRUE (unique partial index), added in migration 0004
       token_version INT        -- bumped on every password change; invalidates older tokens (migration 0005)
   ▲
user_notes (user_id PK + FK users ON DELETE CASCADE, content, updated_at)   -- My Space notes, added in migration 0002
users.avatar (TEXT, nullable)   -- built-in avatar path or uploaded photo as a small data URL, added in migration 0003
tasks (id PK, title, assigned_to, assigned_by, team_id FK teams ON DELETE CASCADE,
       assigned_date, due_date, status ENUM(not_started|in_progress|completed|on_hold),
       remarks, created_at, updated_at,  CHECK due_date >= assigned_date)
Indexes: users.email (unique), users.team_id, tasks.assigned_to, tasks.team_id, tasks(team_id, status)
```

## Tech stack
- **Frontend:** React 19 + TypeScript, Vite, Tailwind CSS v4, React Router, Axios
- **Backend:** Python 3.12 on the `codescan-v2-base:latest` image (required by the server), FastAPI, SQLAlchemy 2, Alembic, Pydantic v2, PyJWT, bcrypt
- **Database:** SQLite (WAL mode, foreign keys enforced), one file at `/app/data/itask.db`
- **Infra:** Docker, Docker Compose, Kubernetes (Minikube / Docker Desktop / kind)

## Project structure
```
itask/
├── backend/
│   ├── app/
│   │   ├── core/            config.py (settings), security.py (bcrypt + JWT)
│   │   ├── routers/         auth.py, users.py, teams.py, tasks.py, me.py
│   │   ├── services/        user_service.py, team_service.py, task_service.py, note_service.py, profile_service.py
│   │   ├── models.py        SQLAlchemy models
│   │   ├── schemas.py       Pydantic schemas
│   │   ├── deps.py          auth / role dependencies
│   │   ├── database.py      engine + session
│   │   ├── main.py          FastAPI app, CORS, error handlers
│   │   ├── frontend.py      serves the built React app from backend/static under /genai-dev/itask/
│   │   ├── seed.py          creates the Super Admin from SUPER_ADMIN_* on the first start
│   │   ├── reset_super_admin.py  break-glass: new password / email / name for the Super Admin
│   │   └── seed_demo.py     OPTIONAL sample teams/users/tasks
│   ├── alembic/             migrations (0001_initial_schema.py, 0002_user_notes.py, 0003_user_avatar.py, 0004_super_admin_flag.py, 0005_token_version.py)
│   ├── scripts/smoke_test.py  end-to-end API permission tests
│   ├── static/              the BUILT frontend (output of `npm run build` in frontend/); don't edit by hand
│   ├── Dockerfile           the server image; installs from wheels/ (offline), copies static/ in
│   ├── wheels/              Python packages as wheel files (./download_wheels.sh); wheels-curl.sh = the curl commands
│   ├── entrypoint.sh, requirements.txt, alembic.ini
├── frontend/
│   ├── src/
│   │   ├── api/             axios client + typed API functions
│   │   ├── context/         AuthContext (login/logout/session restore)
│   │   ├── components/      Layout, ProtectedRoute, TaskBoard, PasswordInput, modals, UI kit (incl. Avatar)
│   │   ├── hooks/           useAsync, useDebounced
│   │   └── pages/           LoginPage, MySpacePage, ProfilePage, admin/, lead/, member/
│   ├── public/avatars/      built-in profile avatars (fox, deer, koala, owl, shark, cat, raccoon)
│   ├── vite.config.ts       base /genai-dev/itask/, builds into ../backend/static, dev proxy
├── k8s/                     Kubernetes manifests
├── docker-compose.yml
└── .env.example
```

---

## Quick start (Docker Compose)

**Prerequisites:** [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine + Compose v2).

```bash
cd itask
cp .env.example .env          # then edit .env: set passwords, JWT secret and the first-start Super Admin login
(cd frontend && npm install && npm run build)    # builds the app into backend/static
./download_wheels.sh                             # every Python package as a wheel, into backend/wheels
docker compose up --build
```
The image installs Python packages **only** from `backend/wheels` (`pip install --no-index --find-links`), so the build needs no internet. The wheels are mounted just for that step (BuildKit `RUN --mount`, the default in current Docker) and are not left in the image. Run `./download_wheels.sh` again after changing `requirements.txt`; it builds wheels for Python 3.12 on x86_64 Linux by default (see its header to match another server). An empty `backend/wheels` stops the build with a message.
The image copies `backend/static` in, so run `npm run build` again before rebuilding whenever the frontend changes (the build stops with an error if `backend/static` is missing). Node.js is only needed where you build the frontend, not on the server. Without Compose: `docker build -t itask-backend:latest ./backend`.

| What | URL |
|---|---|
| Web app | http://localhost:8000/genai-dev/itask/ |
| Swagger API docs | http://localhost:8000/genai-dev/itask/docs |
| Health check | http://localhost:8000/genai-dev/itask/api/health |

Log in with the `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` from your `.env`. Once that works, save them somewhere safe and you can remove those lines from `.env`: they are only used on the first start.

Useful commands:
```bash
docker compose up --build -d          # run in the background
docker compose logs -f backend        # follow backend logs
docker compose ps                     # status + health
docker compose down                   # stop (data is kept in the sqlite_data volume)
docker compose down -v                # stop AND delete all data
docker compose cp backend:/app/data/itask.db ./itask-backup.db   # back up the database
docker compose exec backend python -c "import sqlite3; print(sqlite3.connect('/app/data/itask.db').execute('select count(*) from users').fetchone())"   # quick query
```

## Environment variables

All configuration lives in `.env` (copied from `.env.example`). **Never commit `.env`.**

| Variable | Used by | Description |
|---|---|---|
| `JWT_SECRET_KEY` | backend | Secret used to sign tokens. Generate: `python3 -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | backend | Token lifetime (default 60). After that, users are asked to log in again. |
| `CORS_ORIGINS` | backend | Comma-separated origins allowed to call the API directly (only matters for local dev). |
| `SUPER_ADMIN_NAME` / `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` | backend seed | **First start only.** Used to create the Super Admin while the database has none. Once it exists they are ignored (changing them changes nothing) and can be removed. Password ≥ 8 chars. |
| `DATABASE_URL` | backend | SQLAlchemy URL of the SQLite file. Docker/K8s: `sqlite:////app/data/itask.db` (four slashes = absolute path). Default for local dev: `sqlite:///./data/itask.db` (relative to `backend/`). The folder is created automatically. |

> SQLite allows one writer at a time, so the backend runs **one** Uvicorn worker and **one** pod. That is plenty for a team task manager; if you ever need several backend instances, move to a server database.

## Super Admin & demo data

- **Super Admin:** created by `python -m app.seed` on the **first** start, from `SUPER_ADMIN_NAME` / `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD`, and stored in the database (`users.is_super_admin`). After that the seed never reads or changes it, so you can remove those variables; rebuilding or restarting can't change the Super Admin. There are no hard-coded credentials. More admins are created by the Super Admin from the dashboard.
  - **Change the password:** Profile page (needs the current password).
  - **Lost password, or a new email / name** (needs access to the server):
    ```bash
    docker compose exec backend python -m app.reset_super_admin                     # asks for a new password
    docker compose exec backend python -m app.reset_super_admin --email new@x.com --name "New Name" --keep-password
    echo 'NewPass123' | docker compose exec -T backend python -m app.reset_super_admin --password-stdin
    ```
    In Kubernetes: `kubectl -n itask exec -it deploy/backend -- python -m app.reset_super_admin`. Changing the password or email this way logs out every existing Super Admin session.
  - **Upgrading from before migration 0004** (when the Super Admin was matched by `SUPER_ADMIN_EMAIL`): keep `SUPER_ADMIN_EMAIL` set for one start; the seed marks that existing admin as the Super Admin without touching its password. Then the variables can go.
- **Demo data (optional):** to explore the lead and member roles quickly:
  ```bash
  docker compose exec backend python -m app.seed_demo
  ```
  This creates teams **Engineering** and **Marketing**, each with a lead, two members and sample tasks. All demo users share the password `Demo@12345` (override with `DEMO_PASSWORD`).

  | Role | Email |
  |---|---|
  | Lead (Engineering) | priya@itask.com |
  | Member (Engineering) | rahul@itask.com, sara@itask.com |
  | Lead (Marketing) | daniel@itask.com |
  | Member (Marketing) | aisha@itask.com, tom@itask.com |

## Running without Docker (local dev)

Useful while developing, because both servers hot-reload.

**1. Database** - nothing to install: SQLite is built into Python. The file `backend/data/itask.db` is created on the first `alembic upgrade head`.

**2. Backend** (Python 3.12+):
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cat > .env <<'EOF'
DATABASE_URL=sqlite:///./data/itask.db
JWT_SECRET_KEY=dev-only-secret-change-me
SUPER_ADMIN_EMAIL=admin@itask.com
SUPER_ADMIN_PASSWORD=change-me-admin-password
EOF
alembic upgrade head          # create tables
python -m app.seed            # create the Super Admin (first start only)
python -m app.seed_demo       # optional sample data
uvicorn app.main:app --reload --port 8000
```

**3. Frontend** (Node 20+):
```bash
cd frontend
npm install
npm run dev                   # http://localhost:5173/genai-dev/itask/ with hot reload (proxies /genai-dev/itask/api and /genai-dev/itask/docs to localhost:8000)
npm run build                 # or: build into backend/static and use the backend alone at http://localhost:8000/genai-dev/itask/
```
Set `VITE_PROXY_TARGET` if your backend runs elsewhere.

## Database migrations

Alembic tracks schema versions in the `alembic_version` table. The models in `app/models.py` are the source of truth.

```bash
cd backend
alembic upgrade head                              # apply all migrations
alembic current                                   # show current version
alembic revision --autogenerate -m "add priority" # after changing models.py
alembic downgrade -1                              # undo the last migration
alembic check                                     # verify models and DB are in sync
```
In Docker: `docker compose exec backend alembic current`, etc. Migrations run automatically on every backend start.

SQLite can't alter most of a table in place, so Alembic runs in **batch mode** (`render_as_batch` in `alembic/env.py`): autogenerated migrations rebuild the table for column changes. For hand-written migrations, use `with op.batch_alter_table("users") as batch:` for anything beyond adding a column or table. Partial indexes need `sqlite_where=` (see migration 0004).

---

## API documentation

Interactive docs: **http://localhost:8000/genai-dev/itask/docs** (click *Authorize* and paste a token from `/genai-dev/itask/api/auth/login`).

All errors share one shape: `{"detail": "Human readable message"}` (validation errors also include `"errors": [{"field", "message"}]`).

| Method | Endpoint | Who | Notes |
|---|---|---|---|
| POST | `/genai-dev/itask/api/auth/login` | public | `{email, password}` → `{access_token, token_type, user}` (`user` includes `avatar` and `is_super_admin`) |
| GET | `/genai-dev/itask/api/auth/me` | any logged-in | Current user, including `avatar` and `is_super_admin` |
| GET | `/genai-dev/itask/api/users` | admin / lead / member | Admin: all users. Lead & member: active users of own team. Each user has `is_super_admin` (no avatars here, to keep it small) |
| GET | `/genai-dev/itask/api/users/stats` | admin | Dashboard counts (users, teams, admins incl. the Super Admin, leads, members, tasks) |
| POST | `/genai-dev/itask/api/users` | admin | `{name, email, password, role, team_id \| team_name}` - `team_name` creates the team if it doesn't exist. Only the Super Admin can create an `admin` (403 otherwise) |
| PUT | `/genai-dev/itask/api/users/{id}` | admin | Partial update; any of `name, email, password, role, team_id, team_name, is_active`. Editing any admin account (including your own, unless you are the Super Admin) or promoting to admin: Super Admin only (403). Your own `password` is refused (use `/genai-dev/itask/api/me/password`). The Super Admin's account cannot be edited (400) |
| DELETE | `/genai-dev/itask/api/users/{id}` | admin | Also deletes tasks assigned to that user. Prefer `is_active=false` to keep history. Deleting an admin: Super Admin only (403). The Super Admin cannot be deleted (400) |
| GET | `/genai-dev/itask/api/teams` | any logged-in | Admin: all teams. Others: own team |
| POST / PUT | `/genai-dev/itask/api/teams`, `/genai-dev/itask/api/teams/{id}` | admin | `{name}` (unique, case-insensitive) |
| DELETE | `/genai-dev/itask/api/teams/{id}` | admin | `409` if the team still has users |
| GET | `/genai-dev/itask/api/tasks` | any logged-in | Query: `search`, `status`, `assigned_to`, `team_id` (admin), `sort_by` = `assigned_date\|due_date\|created_at`, `order` = `asc\|desc`. (The UI offers `created_at` to admins only) |
| GET | `/genai-dev/itask/api/tasks/stats` | any logged-in | `{total, not_started, in_progress, completed, on_hold}` (counts by the status the lead sets; nothing is derived from dates) for the caller's scope |
| GET | `/genai-dev/itask/api/tasks/{id}` | any logged-in | `404` if the task belongs to another team |
| POST | `/genai-dev/itask/api/tasks` | **lead** | `{title, assigned_to, assigned_date, due_date, status, remarks}` |
| PUT | `/genai-dev/itask/api/tasks/{id}` | **lead** (own team) | Same body as POST |
| PATCH | `/genai-dev/itask/api/tasks/{id}/progress` | lead / member (own team) | `{status, remarks}` only - any other fields are ignored |
| DELETE | `/genai-dev/itask/api/tasks/{id}` | **lead** (own team) | |
| GET | `/genai-dev/itask/api/users/team-members` | lead, member | Active users of your own team, each with `avatar` (built-in path, uploaded data URL or null). Used by the Team Members page |
| GET | `/genai-dev/itask/api/me/notes` | any logged-in | Your own private notes `{content, updated_at}` (empty if none yet) |
| PUT | `/genai-dev/itask/api/me/notes` | any logged-in | `{content}` (max 20,000 chars). There is no user ID in the URL, so you can only ever reach your own notes |
| PUT | `/genai-dev/itask/api/me/avatar` | any logged-in | `{avatar}`: either a built-in avatar path (`/avatars/fox.png`, `deer`, `koala`, `owl`, `shark`, `cat`, `raccoon`; files in `frontend/public/avatars/`) or an uploaded `data:image/(png\|jpeg\|webp);base64,...` URL, max 200 KB decoded (the browser crops and resizes to 256x256 first). Returns your user with `avatar` |
| DELETE | `/genai-dev/itask/api/me/avatar` | any logged-in | Remove your photo (initials are shown instead) |
| PUT | `/genai-dev/itask/api/me/password` | any logged-in | `{current_password, new_password}` (min 8 chars, must differ). 400 if the current password is wrong. Works for every role, including the Super Admin. 204; logs out every session, this one included (log in again) |
| GET | `/genai-dev/itask/api/health` | public | Liveness check |

Status codes used: `200` OK, `201` created, `204` no content (deleted), `400` business-rule violation, `401` not logged in / bad or expired token, `403` wrong role or deactivated, `404` not found (or not in your team), `409` conflict (duplicate email/team, team not empty), `422` invalid input.

Example with curl:
```bash
TOKEN=$(curl -s -X POST localhost:8000/genai-dev/itask/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"priya@itask.com","password":"Demo@12345"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["access_token"])')
curl -s "localhost:8000/genai-dev/itask/api/tasks?status=in_progress&sort_by=due_date&order=asc" -H "Authorization: Bearer $TOKEN"
```

## How authorization works

The frontend hides buttons a role can't use, but **the API is the real gatekeeper**:

1. **Authentication** - `get_current_user` (in `app/deps.py`) decodes the JWT, loads the user from the DB, and rejects missing/expired/invalid tokens and deactivated users with `401`. Because the user is reloaded on every request, deactivating someone locks them out immediately, even with an unexpired token.
   **A password change logs out every session:** each token carries the user's `token_version` (`tv` claim). Changing a password (Profile page, an admin reset, or `reset_super_admin`) increments it, so every older token is rejected with `401 "Your password was changed. Please log in again."`. That includes the tab that changed its own password: the Profile page sends you to the login page to sign in with the new password. Tokens issued before migration 0005 have no `tv` and count as version 0.
2. **Role checks** - endpoints declare who may call them, e.g. `Depends(require_lead)` on task create/full update/delete, `require_roles(LEAD, MEMBER)` on the status/remarks update and `Depends(require_admin)` on user and team management. Wrong role → `403`.
3. **Super Admin rules** - in `user_service`: only the Super Admin can create, edit, deactivate or delete admin accounts or promote someone to admin (`403` otherwise); a regular admin can't edit their own account either; the Super Admin's own account can't be edited or deleted in the app (`400`); nobody can set their own password through `PUT /genai-dev/itask/api/users/{id}` (use `PUT /genai-dev/itask/api/me/password`).
4. **Team isolation** - `task_service._scope_team_id()` adds `WHERE team_id = <your team>` to every task query for leads and members. A task from another team behaves as if it doesn't exist (`404`), so its existence isn't leaked.
5. **Assignment rules** - a lead can only assign to an **active, non-admin user of their own team** (`_validate_assignee`), otherwise `400`.
6. **Guard rails** - admins can't delete, deactivate or demote themselves; leads/members must always belong to a team and admins never do (any team sent for an admin is ignored); due date can't be before assigned date (validated in Pydantic **and** a DB `CHECK` constraint).
7. **Passwords** are hashed with bcrypt and never returned by the API. Login returns the same message for unknown email and wrong password.

## Testing

`backend/scripts/smoke_test.py` exercises the running API end-to-end for the admin, lead and member roles, including the requests that **must be rejected** (member editing tasks, lead touching another team, lead creating users, etc.). It uses only the Python standard library and cleans up after itself.

```bash
# against Docker Compose
python3 backend/scripts/smoke_test.py http://localhost:8000/genai-dev/itask <admin email> <admin password>
# → 59 passed, 0 failed
```
Any admin works (it only creates leads, members and teams). The email and password can also come from the `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` environment variables.

---

## Kubernetes deployment

The `k8s/` folder is independent of Docker Compose. Files are numbered in apply order:

| File | Creates |
|---|---|
| `00-namespace.yaml` | Namespace `itask` |
| `01-configmap.yaml` | Non-secret config (`DATABASE_URL`, CORS, token lifetime, first-start `SUPER_ADMIN_NAME`) |
| `02-secret.yaml` | **Placeholder** credentials (JWT secret, first-start `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD`) |
| `10-backend-data.yaml` | PVC `backend-data` (1Gi) for the SQLite database file |
| `20-backend.yaml` | Backend Deployment (1 replica, `Recreate`, PVC mounted at `/app/data`, health probes) + Service `backend` |
| `30-frontend.yaml` | Frontend Deployment + NodePort Service `frontend` (port 30080) |
| `40-ingress.yaml` | *Optional* Ingress for `http://itask.local` |

Keep the backend at **one replica**: SQLite has a single writer and the volume is `ReadWriteOnce`.

### Deploy on Minikube
```bash
# 1. Start a cluster
minikube start

# 2. Build the images INSIDE minikube's Docker so the cluster can find them.
#    The backend builds FROM codescan-v2-base:latest, so that image must exist in this Docker too.
eval $(minikube docker-env)
docker build -t itask-backend:latest ./backend
docker build -t itask-frontend:latest ./frontend

# 3. Set real secrets (recommended instead of editing 02-secret.yaml)
kubectl apply -f k8s/00-namespace.yaml
kubectl -n itask create secret generic itask-secrets \
  --from-literal=JWT_SECRET_KEY="$(openssl rand -base64 48)" \
  --from-literal=SUPER_ADMIN_EMAIL=admin@itask.com \
  --from-literal=SUPER_ADMIN_PASSWORD='Choose-A-Strong-One'

# 4. Apply everything else (skip 02-secret.yaml since the secret now exists)
kubectl apply -f k8s/01-configmap.yaml -f k8s/10-backend-data.yaml -f k8s/20-backend.yaml -f k8s/30-frontend.yaml

# 5. Watch pods become Ready
kubectl -n itask get pods -w

# 6. Open the app
minikube service frontend -n itask        # opens the NodePort URL in your browser
```

**Optional Ingress:**
```bash
minikube addons enable ingress
kubectl apply -f k8s/40-ingress.yaml
echo "$(minikube ip) itask.local" | sudo tee -a /etc/hosts
# open http://itask.local   (on macOS with the docker driver, run `minikube tunnel` and use 127.0.0.1 instead)
```

**Docker Desktop Kubernetes** works the same way: enable Kubernetes in Docker Desktop settings, build the images normally (no `minikube docker-env`), apply the manifests, and open http://localhost:30080.

**Useful kubectl commands:**
```bash
kubectl -n itask get all
kubectl -n itask logs deploy/backend -f
kubectl -n itask exec deploy/backend -- python -m app.seed_demo     # load demo data
kubectl -n itask port-forward svc/backend 8000:8000                 # then open localhost:8000/docs
kubectl -n itask rollout restart deploy/backend                     # after rebuilding the image
kubectl -n itask cp $(kubectl -n itask get pod -l app=backend -o name | cut -d/ -f2):/app/data/itask.db ./itask-backup.db   # back up
kubectl delete namespace itask                                      # remove everything (including data)
```

## Troubleshooting

| Symptom | Fix |
|---|---|
| `failed to connect to the docker API` | Start Docker Desktop. |
| Port 3000 or 8000 already in use | Stop the other process, or change the left side of `ports:` in `docker-compose.yml`. |
| `database is locked` | Another process holds a long write. Make sure only one backend container/pod and one Uvicorn worker use the file. |
| `unable to open database file` | The data folder isn't writable by the container user. Use the named volume from `docker-compose.yml` (a host bind mount must be writable by the image's `appuser`); in K8s keep `fsGroup` in `20-backend.yaml`. |
| Can't log in as the Super Admin | Changing `.env` does nothing once the Super Admin exists. Reset the password with `docker compose exec backend python -m app.reset_super_admin`. |
| `[seed] WARNING: there is no Super Admin` | Empty database (or upgraded from before migration 0004 without `SUPER_ADMIN_EMAIL`). Set `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` (older setups called them `ADMIN_*`) and run `docker compose up -d backend`. |
| "Your session has expired" | The JWT is older than `ACCESS_TOKEN_EXPIRE_MINUTES`. Log in again. |
| K8s pods stuck in `ImagePullBackOff` | The images weren't built inside the cluster's Docker. Repeat step 2 (`eval $(minikube docker-env)`). |
