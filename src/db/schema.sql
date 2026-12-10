-- ============================================================
-- PMS · Performance & Learning — core schema
-- employees = Employee Master: the single source of truth other
-- modules (recruitment, career, workforce mgmt) should read from.
-- ============================================================

CREATE TABLE IF NOT EXISTS departments (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  head_id       TEXT,
  org_okr_ids   TEXT[] NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS employees (
  id                TEXT PRIMARY KEY,
  code              TEXT UNIQUE NOT NULL,
  name              TEXT NOT NULL,
  email             TEXT UNIQUE NOT NULL,
  phone             TEXT,
  password_hash     TEXT,
  dept_id           TEXT REFERENCES departments(id),
  manager_id        TEXT REFERENCES employees(id),
  role              TEXT NOT NULL DEFAULT 'employee', -- employee | manager | ceo
  is_hr_admin       BOOLEAN NOT NULL DEFAULT false,
  designation       TEXT,
  location          TEXT,
  join_date         DATE,
  employment_type   TEXT DEFAULT 'Full-time',
  status            TEXT NOT NULL DEFAULT 'active',   -- active | exited
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE departments
  ADD CONSTRAINT fk_dept_head FOREIGN KEY (head_id) REFERENCES employees(id) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE IF NOT EXISTS org_okrs (
  id        TEXT PRIMARY KEY,
  title     TEXT NOT NULL,
  weight    NUMERIC NOT NULL,
  cycle     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dept_okrs (
  id          TEXT PRIMARY KEY,
  dept_id     TEXT REFERENCES departments(id),
  org_okr_id  TEXT REFERENCES org_okrs(id),
  title       TEXT NOT NULL,
  weight      NUMERIC NOT NULL,
  cycle       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kpis (
  id            SERIAL PRIMARY KEY,
  employee_id   TEXT REFERENCES employees(id) ON DELETE CASCADE,
  dept_id       TEXT REFERENCES departments(id),
  title         TEXT NOT NULL,
  unit          TEXT NOT NULL,        -- %, count, days, score
  target        NUMERIC NOT NULL,
  actual        NUMERIC NOT NULL DEFAULT 0,
  weight        NUMERIC NOT NULL,
  lower_better  BOOLEAN NOT NULL DEFAULT false,
  cycle         TEXT NOT NULL,
  UNIQUE(employee_id, title, cycle)
);

CREATE TABLE IF NOT EXISTS ratings (
  id                  SERIAL PRIMARY KEY,
  employee_id         TEXT REFERENCES employees(id) ON DELETE CASCADE,
  cycle               TEXT NOT NULL,
  kpi_achievement     NUMERIC,
  self_score          NUMERIC,
  self_notes          TEXT,
  manager_score       NUMERIC,
  manager_notes       TEXT,
  final_score         NUMERIC,
  calibrated_score    NUMERIC,
  calibrated_by       TEXT,
  status              TEXT NOT NULL DEFAULT 'not-started', -- not-started | awaiting-manager | completed
  submitted_self_at   TIMESTAMPTZ,
  submitted_manager_at TIMESTAMPTZ,
  UNIQUE(employee_id, cycle)
);

CREATE TABLE IF NOT EXISTS recognition (
  id            SERIAL PRIMARY KEY,
  employee_id   TEXT REFERENCES employees(id) ON DELETE CASCADE,
  type          TEXT NOT NULL, -- kudos | appreciation | certification | badge
  title         TEXT NOT NULL,
  message       TEXT,
  issued_by     TEXT,
  file_name     TEXT,
  file_data     TEXT,          -- base64, small files only for MVP; move to S3/R2 later
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS checkins (
  id            SERIAL PRIMARY KEY,
  employee_id   TEXT REFERENCES employees(id) ON DELETE CASCADE,
  kpi_id        INTEGER REFERENCES kpis(id),
  month         TEXT NOT NULL,
  text          TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS growth_plans (
  employee_id   TEXT PRIMARY KEY REFERENCES employees(id) ON DELETE CASCADE,
  goals         TEXT,
  skills        TEXT,
  mentor_notes  TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS one_on_ones (
  id            SERIAL PRIMARY KEY,
  manager_id    TEXT REFERENCES employees(id),
  employee_id   TEXT REFERENCES employees(id) ON DELETE CASCADE,
  note          TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cycles (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  status    TEXT NOT NULL DEFAULT 'planned', -- planned | open | closed
  start_date DATE,
  end_date   DATE
);

CREATE TABLE IF NOT EXISTS otp_codes (
  contact     TEXT NOT NULL,
  code        TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (contact)
);

CREATE INDEX IF NOT EXISTS idx_kpis_employee ON kpis(employee_id);
CREATE INDEX IF NOT EXISTS idx_ratings_employee ON ratings(employee_id);
CREATE INDEX IF NOT EXISTS idx_recognition_employee ON recognition(employee_id);
CREATE INDEX IF NOT EXISTS idx_checkins_employee ON checkins(employee_id);
