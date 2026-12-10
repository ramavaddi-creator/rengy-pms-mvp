-- External AI analysis is off by default and requires explicit employee opt-in.
CREATE TABLE IF NOT EXISTS employee_ai_consents (
 employee_id TEXT PRIMARY KEY REFERENCES employees(id) ON DELETE CASCADE,
 consented BOOLEAN NOT NULL DEFAULT false,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
