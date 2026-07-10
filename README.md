# Rengy Performance OS — API + Database (MVP)

A real Postgres-backed backend for the Rengy PMS: Employee Master, departments,
OKRs, KPIs, ratings, recognition, check-ins, growth plans, 1:1 notes, cycles,
and CSV reports — all behind a JWT-authenticated REST API.

Every command below was actually run against a live Postgres instance while
building this — not guessed. If something doesn't match, check your Postgres
connection string first.

## 1. Prerequisites

- Node.js 18+ and npm
- A Postgres database — pick ONE of:
  - **Local Postgres** (fastest to start)
  - **Docker** (if you have Docker installed)
  - **A free hosted Postgres** — [Neon](https://neon.tech) or [Supabase](https://supabase.com) both give you a `DATABASE_URL` in about a minute, no local install needed. Recommended if you're deploying the API to Render/Railway anyway.

### Option A — local Postgres (Ubuntu/Debian)
```bash
sudo apt-get update
sudo apt-get install -y postgresql postgresql-contrib
sudo service postgresql start
sudo -u postgres psql -c "ALTER USER postgres PASSWORD 'postgres';"
sudo -u postgres createdb rengy_pms
```

### Option A — local Postgres (macOS with Homebrew)
```bash
brew install postgresql@16
brew services start postgresql@16
createdb rengy_pms
```

### Option B — Docker
```bash
docker run --name rengy-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=rengy_pms -p 5432:5432 -d postgres:16
```

### Option C — hosted (Neon)
1. Create a project at neon.tech
2. Copy the connection string it gives you — you'll paste it into `.env` as `DATABASE_URL`

## 2. Install and configure

```bash
git clone <your-repo-url> rengy-pms-mvp   # or unzip the folder you were given
cd rengy-pms-mvp
npm install
cp .env.example .env
```

Open `.env` and set `DATABASE_URL` to match whichever option you picked above.
Local default (Option A/B) already matches the example file:
```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/rengy_pms
JWT_SECRET=change-me-to-something-long-and-random
PORT=4000
```

## 3. Create the schema and seed data

```bash
npm run migrate   # creates all tables
npm run seed       # generates 150 Employee Master records, 7 departments,
                    # 5 org OKRs, 14 dept OKRs, ~450 KPIs, and a completed
                    # previous cycle (Q2 FY26) of ratings for everyone
```

You should see:
```
Done. Seeded 150 employees (Employee Master), 7 departments, 5 org OKRs,
14 dept OKRs, KPIs for Q3 FY26, and completed ratings for Q2 FY26.
Default login password for every seeded account: Rengy@123
```

Re-running `npm run seed` is safe — it skips rows that already exist.

## 4. Run the API

```bash
npm run dev      # auto-restarts on file changes (nodemon)
# or
npm start        # plain node, for production
```

You should see `Rengy PMS API listening on port 4000`.

## 5. Try it

```bash
# health check
curl http://localhost:4000/api/health

# find your login target (no auth needed — trimmed fields only)
curl "http://localhost:4000/api/employees/directory?search=ceo"

# --- OTP login flow ---
curl -X POST http://localhost:4000/api/auth/request-otp \
  -H "Content-Type: application/json" -d '{"contact":"ceo@rengy.in"}'
# -> {"ok":true,"hint":"MVP mode: use 1234 as the code"}

curl -X POST http://localhost:4000/api/auth/verify-otp \
  -H "Content-Type: application/json" \
  -d '{"contact":"ceo@rengy.in","code":"1234","employeeId":"E0"}'
# -> { "token": "...", "employee": {...} }

# --- or password login (every seeded account uses this password) ---
curl -X POST http://localhost:4000/api/auth/login-password \
  -H "Content-Type: application/json" \
  -d '{"email":"ceo@rengy.in","password":"Rengy@123"}'

# use the returned token on any protected route
TOKEN="paste-the-token-here"
curl http://localhost:4000/api/employees/me -H "Authorization: Bearer $TOKEN"
curl http://localhost:4000/api/departments -H "Authorization: Bearer $TOKEN"
curl http://localhost:4000/api/okrs -H "Authorization: Bearer $TOKEN"

# CSV reports (CEO / HR admin only)
curl http://localhost:4000/api/reports/employees.csv -H "Authorization: Bearer $TOKEN" -o employees.csv
```

Every other seeded employee's email is `firstname.lastname<code>@rengy.in`
(see the directory endpoint or the exported CSV) with the same default
password, `Rengy@123`.

## 6. API reference (quick summary)

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/employees/directory?search=` | anyone | trimmed employee list for login screen |
| POST | `/api/auth/request-otp` | anyone | issues a code (fixed `1234` for MVP) |
| POST | `/api/auth/verify-otp` | anyone | verifies code, returns JWT |
| POST | `/api/auth/login-password` | anyone | email+password, returns JWT |
| GET | `/api/employees/me` | authed | your own Employee Master record |
| GET | `/api/employees` | authed | all (CEO/HR admin), your dept (manager), or just you (employee) |
| GET | `/api/departments` | authed | all departments |
| GET | `/api/okrs` | authed | org + department OKRs |
| POST | `/api/okrs/org` | CEO/HR admin | add an org OKR |
| POST | `/api/okrs/dept` | manager/admin | add a department OKR |
| GET | `/api/kpis?employeeId=` | authed | KPIs for you (or your team, if manager+) |
| PATCH | `/api/kpis/:id` | owner/manager/admin | update actual value |
| GET/POST | `/api/ratings...` , `/api/ratings/self`, `/api/ratings/manager/:id`, `/api/ratings/calibrate/:id` | role-gated | self-assessment → manager review → HR calibration |
| GET/POST | `/api/recognition` | authed | kudos, appreciation, certifications, badges |
| GET/POST | `/api/checkins` | authed | monthly progress narrative |
| GET/PUT | `/api/growth-plans/:employeeId` (+ `/mentor-notes`) | authed / manager+ | employee goals + manager coaching notes |
| GET/POST | `/api/one-on-ones` | manager/admin | 1:1 note log |
| GET/POST | `/api/cycles` | authed / admin | review cycle setup |
| GET | `/api/reports/*.csv` | CEO/HR admin | employee directory, ratings, recognition log |

Auth is JWT in an `Authorization: Bearer <token>` header, 12-hour expiry.

## 7. Wiring the existing frontend to this API

The HTML prototype you already have talks to `window.storage` (browser-only,
per-artifact). To point it at this real backend instead, the only change
needed is swapping the `sGet`/`sSet` storage calls for `fetch()` calls to
these endpoints, and storing the JWT (e.g. in memory or `sessionStorage`)
after login instead of picking a name from a local directory. Happy to do
that wiring as the next step once you've confirmed this API layer is what
you want to build on.

## 8. Deploying

- **Database**: if you didn't already, create a free Postgres at neon.tech
  or supabase.com and copy its connection string.
- **API**: push this folder to GitHub, then deploy on **Render** or
  **Railway** (both auto-detect a Node app):
  - Build command: `npm install`
  - Start command: `npm start`
  - Environment variables: `DATABASE_URL`, `JWT_SECRET`, `PORT` (most platforms set `PORT` for you)
  - After the first deploy, run the migrate + seed commands once via the
    platform's shell/console (or temporarily via a one-off job):
    `npm run migrate && npm run seed`
- **Frontend**: keep deploying the static HTML to Netlify/GitHub Pages as
  before, once it's wired to call this API's public URL instead of
  `window.storage`.

## 9. What's intentionally left out of this MVP

Per the brief: no payroll, no time & attendance, no recruitment/hiring
module yet. File uploads for recognition are stored as base64 in Postgres
for now (fine at this scale) — move to S3/Cloudflare R2 before certificates
and appreciation-email attachments start piling up in volume.
