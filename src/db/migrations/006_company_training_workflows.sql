-- Single organization per deployment. Multi-tenant HR databases require further isolation.
CREATE TABLE IF NOT EXISTS organization_settings (
 id INTEGER PRIMARY KEY CHECK (id=1),
 company_name TEXT NOT NULL DEFAULT 'Your organization',
 website TEXT NOT NULL DEFAULT '',
 industry TEXT NOT NULL DEFAULT '',
 contact_email TEXT NOT NULL DEFAULT '',
 contact_phone TEXT NOT NULL DEFAULT '',
 address TEXT NOT NULL DEFAULT '',
 timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
 fiscal_start_month INTEGER NOT NULL DEFAULT 4 CHECK (fiscal_start_month BETWEEN 1 AND 12),
 employee_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
 performance JSONB NOT NULL DEFAULT '{"reviewNoticeDays":14,"cycleFrequency":"quarterly"}'::jsonb,
 training JSONB NOT NULL DEFAULT '{"defaultDueDays":14,"autoAssignEnabled":false}'::jsonb,
 updated_by TEXT REFERENCES employees(id),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO organization_settings(id) VALUES(1) ON CONFLICT(id) DO NOTHING;

ALTER TABLE training_assignments DROP CONSTRAINT IF EXISTS training_assignments_course_id_employee_id_key;
ALTER TABLE training_assignments ADD COLUMN IF NOT EXISTS period_key TEXT NOT NULL DEFAULT 'initial';
ALTER TABLE training_assignments ADD COLUMN IF NOT EXISTS workflow_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS ux_training_assignment_period
 ON training_assignments(course_id,employee_id,period_key);

CREATE TABLE IF NOT EXISTS training_workflows (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 course_id TEXT NOT NULL REFERENCES training_courses(id) ON DELETE CASCADE,
 audience_type TEXT NOT NULL CHECK (audience_type IN ('all','department','employee')),
 audience_value TEXT NOT NULL DEFAULT '',
 frequency TEXT NOT NULL CHECK(frequency IN ('once','monthly','quarterly','semiannual','annual')),
 start_date DATE NOT NULL,
 due_days INTEGER NOT NULL DEFAULT 14 CHECK (due_days BETWEEN 0 AND 365),
 enabled BOOLEAN NOT NULL DEFAULT false,
 created_by TEXT REFERENCES employees(id),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE training_assignments ADD CONSTRAINT fk_training_assignment_workflow
 FOREIGN KEY (workflow_id) REFERENCES training_workflows(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_training_workflows_enabled ON training_workflows(enabled);
CREATE INDEX IF NOT EXISTS idx_training_assignments_workflow ON training_assignments(workflow_id,period_key);
