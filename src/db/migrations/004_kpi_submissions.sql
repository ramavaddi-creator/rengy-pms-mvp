CREATE TABLE IF NOT EXISTS kpi_submissions (
 id TEXT PRIMARY KEY,
 kpi_id INTEGER NOT NULL REFERENCES kpis(id) ON DELETE CASCADE,
 employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
 proposed_actual NUMERIC NOT NULL,
 evidence_note TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'proposed',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 reviewed_by TEXT REFERENCES employees(id),
 reviewed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_kpi_submission_status ON kpi_submissions(status,created_at DESC);
