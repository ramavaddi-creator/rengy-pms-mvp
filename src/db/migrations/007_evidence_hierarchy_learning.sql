-- PMS: measurable outcomes, goal lineage, and governed evidence. Single organization per database.
ALTER TABLE employees ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE departments ADD COLUMN IF NOT EXISTS parent_id TEXT REFERENCES departments(id);
CREATE INDEX IF NOT EXISTS idx_emp_manager ON employees(manager_id) WHERE status='active';
CREATE INDEX IF NOT EXISTS idx_train_employee_due ON training_assignments(employee_id,due_date,status);
CREATE INDEX IF NOT EXISTS idx_rating_cycle ON ratings(cycle,employee_id);
CREATE INDEX IF NOT EXISTS idx_kpi_cycle ON kpis(cycle,employee_id);
CREATE TABLE IF NOT EXISTS performance_goals(
 id TEXT PRIMARY KEY,parent_id TEXT REFERENCES performance_goals(id) ON DELETE RESTRICT,
 level TEXT NOT NULL CHECK(level IN('organization','department','team','employee')),
 department_id TEXT REFERENCES departments(id),employee_id TEXT REFERENCES employees(id),
 cycle TEXT NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',
 target NUMERIC,actual NUMERIC,unit TEXT NOT NULL DEFAULT 'count',
 weight NUMERIC NOT NULL DEFAULT 1 CHECK(weight>0 AND weight<=100),
 direction TEXT NOT NULL DEFAULT 'higher' CHECK(direction IN('higher','lower')),
 status TEXT NOT NULL DEFAULT 'proposed' CHECK(status IN('proposed','approved','closed')),
 created_by TEXT NOT NULL REFERENCES employees(id),approved_by TEXT REFERENCES employees(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_goals_owner_cycle ON performance_goals(employee_id,cycle);
CREATE INDEX IF NOT EXISTS idx_goals_parent ON performance_goals(parent_id);
ALTER TABLE kpis ADD COLUMN IF NOT EXISTS goal_id TEXT REFERENCES performance_goals(id) ON DELETE SET NULL;
ALTER TABLE training_modules ADD COLUMN IF NOT EXISTS media_type TEXT NOT NULL DEFAULT 'text'
 CHECK(media_type IN('text','video','audio','document','image'));
ALTER TABLE training_modules ADD COLUMN IF NOT EXISTS transcript TEXT NOT NULL DEFAULT '';
ALTER TABLE training_modules ADD COLUMN IF NOT EXISTS caption_url TEXT;
ALTER TABLE training_modules ADD COLUMN IF NOT EXISTS duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK(duration_seconds>=0);
ALTER TABLE training_modules ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
CREATE TABLE IF NOT EXISTS training_progress_events(
 id TEXT PRIMARY KEY,assignment_id TEXT NOT NULL REFERENCES training_assignments(id) ON DELETE CASCADE,
 module_id TEXT NOT NULL REFERENCES training_modules(id) ON DELETE CASCADE,
 reported_by TEXT NOT NULL REFERENCES employees(id),
 event_type TEXT NOT NULL CHECK(event_type IN('opened','self_reported_complete')),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 UNIQUE(assignment_id,module_id,event_type)
);
CREATE TABLE IF NOT EXISTS training_learning_checks(
 id TEXT PRIMARY KEY,assignment_id TEXT NOT NULL REFERENCES training_assignments(id) ON DELETE CASCADE,
 phase TEXT NOT NULL CHECK(phase IN('before','after','followup')),
 score NUMERIC NOT NULL CHECK(score>=0 AND score<=100),
 measured_at TIMESTAMPTZ NOT NULL DEFAULT now(),measured_by TEXT NOT NULL REFERENCES employees(id),
 evidence_note TEXT NOT NULL DEFAULT '',verified_by TEXT REFERENCES employees(id),
 verified_at TIMESTAMPTZ,UNIQUE(assignment_id,phase)
);
CREATE TABLE IF NOT EXISTS training_outcome_tasks(
 id TEXT PRIMARY KEY,assignment_id TEXT NOT NULL REFERENCES training_assignments(id) ON DELETE CASCADE,
 title TEXT NOT NULL,metric_name TEXT NOT NULL,metric_unit TEXT NOT NULL DEFAULT 'count',
 direction TEXT NOT NULL DEFAULT 'higher' CHECK(direction IN('higher','lower')),
 baseline NUMERIC NOT NULL,target NUMERIC NOT NULL,actual NUMERIC,due_date DATE,
 status TEXT NOT NULL DEFAULT 'assigned' CHECK(status IN('assigned','submitted','verified','rejected')),
 evidence_note TEXT NOT NULL DEFAULT '',
 assigned_by TEXT NOT NULL REFERENCES employees(id),submitted_by TEXT REFERENCES employees(id),
 verified_by TEXT REFERENCES employees(id),verified_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_assignment ON training_outcome_tasks(assignment_id);
CREATE TABLE IF NOT EXISTS evidence_items(
 id TEXT PRIMARY KEY,employee_id TEXT NOT NULL REFERENCES employees(id),
 kpi_id INTEGER REFERENCES kpis(id),training_task_id TEXT REFERENCES training_outcome_tasks(id),
 source_type TEXT NOT NULL CHECK(source_type IN('manual','email_upload','document','metric','integration')),
 source_reference TEXT NOT NULL DEFAULT '',title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),metric_value NUMERIC,
 fingerprint TEXT NOT NULL UNIQUE,
 authenticity TEXT NOT NULL DEFAULT 'unverified' CHECK(authenticity IN('unverified','integration_verified','reviewer_verified')),
 status TEXT NOT NULL DEFAULT 'proposed' CHECK(status IN('proposed','approved','rejected')),
 submitted_by TEXT NOT NULL REFERENCES employees(id),reviewed_by TEXT REFERENCES employees(id),
 reviewed_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_evidence_employee_date ON evidence_items(employee_id,occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_evidence_review ON evidence_items(status,created_at DESC);
CREATE TABLE IF NOT EXISTS employee_certifications(
 id TEXT PRIMARY KEY,employee_id TEXT NOT NULL REFERENCES employees(id),
 course_id TEXT NOT NULL REFERENCES training_courses(id),
 assignment_id TEXT NOT NULL REFERENCES training_assignments(id),
 issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),expires_at TIMESTAMPTZ,
 verified_by TEXT NOT NULL REFERENCES employees(id),UNIQUE(assignment_id)
);
CREATE INDEX IF NOT EXISTS idx_cert_expiry ON employee_certifications(expires_at);
CREATE TABLE IF NOT EXISTS system_incidents(
 id TEXT PRIMARY KEY,fingerprint TEXT NOT NULL UNIQUE,category TEXT NOT NULL,
 severity TEXT NOT NULL DEFAULT 'warning' CHECK(severity IN('info','warning','critical')),
 description TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open' CHECK(status IN('open','acknowledged','resolved')),
 event_count INTEGER NOT NULL DEFAULT 1,first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
 last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
 last_error TEXT NOT NULL DEFAULT '',suggested_fix TEXT NOT NULL DEFAULT '',
 approved_by TEXT REFERENCES employees(id),resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_incident_status ON system_incidents(status,last_seen DESC);
