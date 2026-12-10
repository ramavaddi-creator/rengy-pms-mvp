ALTER TABLE employees ALTER COLUMN email DROP NOT NULL;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS attributes JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS password_reset_required BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS import_batches (
  id TEXT PRIMARY KEY, created_by TEXT REFERENCES employees(id), source_name TEXT,
  source_rows JSONB NOT NULL, field_mapping JSONB NOT NULL, status TEXT NOT NULL DEFAULT 'preview',
  report JSONB NOT NULL DEFAULT '{}'::jsonb, imported_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), committed_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS import_mappings (
  id BIGSERIAL PRIMARY KEY, source_name TEXT NOT NULL UNIQUE, mapping JSONB NOT NULL,
  created_by TEXT REFERENCES employees(id), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_events (
  id BIGSERIAL PRIMARY KEY, actor_id TEXT, action TEXT NOT NULL,
  entity_type TEXT NOT NULL, entity_id TEXT, metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_events(created_at DESC);
CREATE TABLE IF NOT EXISTS training_courses (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'General', modality TEXT NOT NULL DEFAULT 'self-paced',
  duration_minutes INTEGER NOT NULL DEFAULT 0, required BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'draft', created_by TEXT REFERENCES employees(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS training_modules (
  id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES training_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL, content TEXT NOT NULL DEFAULT '', resource_url TEXT, position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS training_assignments (
  id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES training_courses(id) ON DELETE CASCADE,
  employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  assigned_by TEXT REFERENCES employees(id), due_date DATE,
  status TEXT NOT NULL DEFAULT 'assigned',
  progress INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
  completed_at TIMESTAMPTZ, manager_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(course_id,employee_id)
);
CREATE INDEX IF NOT EXISTS idx_train_employee ON training_assignments(employee_id);
CREATE TABLE IF NOT EXISTS training_assessments (
  id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES training_courses(id) ON DELETE CASCADE,
  questions JSONB NOT NULL DEFAULT '[]'::jsonb, passing_percentage INTEGER NOT NULL DEFAULT 70
);
CREATE TABLE IF NOT EXISTS training_attempts (
  id TEXT PRIMARY KEY, assessment_id TEXT NOT NULL REFERENCES training_assessments(id),
  employee_id TEXT NOT NULL REFERENCES employees(id), assignment_id TEXT REFERENCES training_assignments(id),
  submitted_answers JSONB NOT NULL, score INTEGER NOT NULL, passed BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS automation_settings (
  id INTEGER PRIMARY KEY CHECK(id=1), enabled BOOLEAN NOT NULL DEFAULT false,
  mode TEXT NOT NULL DEFAULT 'recommendations-only', max_actions_per_run INTEGER NOT NULL DEFAULT 50,
  updated_by TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO automation_settings(id) VALUES(1) ON CONFLICT(id) DO NOTHING;
CREATE TABLE IF NOT EXISTS automation_actions (
  id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL UNIQUE, action_type TEXT NOT NULL,
  employee_id TEXT REFERENCES employees(id), payload JSONB NOT NULL, evidence JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'proposed', created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_by TEXT, reviewed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_auto_status ON automation_actions(status);
