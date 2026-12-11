-- PMS 1.3: immutable identity of the rated review; MoM draft produced on review submission.
-- Review MoM is not evidence that a meeting took place until a manager explicitly confirms it.
CREATE TABLE IF NOT EXISTS review_mom (
 id TEXT PRIMARY KEY,
 rating_id INTEGER NOT NULL UNIQUE REFERENCES ratings(id) ON DELETE RESTRICT,
 employee_id TEXT NOT NULL REFERENCES employees(id),
 manager_id TEXT NOT NULL REFERENCES employees(id),
 cycle TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN('draft','approved','acknowledged')),
 generated_content JSONB NOT NULL DEFAULT '{}'::jsonb,
 meeting_notes TEXT NOT NULL DEFAULT '',
 decisions JSONB NOT NULL DEFAULT '[]'::jsonb,
 meeting_held_at TIMESTAMPTZ,
 approved_by TEXT REFERENCES employees(id),
 approved_at TIMESTAMPTZ,
 acknowledged_at TIMESTAMPTZ,
 employee_response TEXT NOT NULL DEFAULT '',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(status='draft' OR (meeting_held_at IS NOT NULL AND approved_by IS NOT NULL AND approved_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_mom_employee_cycle ON review_mom(employee_id,cycle);
CREATE INDEX IF NOT EXISTS idx_mom_manager_status ON review_mom(manager_id,status);
CREATE TABLE IF NOT EXISTS review_mom_actions (
 id TEXT PRIMARY KEY,
 mom_id TEXT NOT NULL REFERENCES review_mom(id) ON DELETE CASCADE,
 owner_id TEXT NOT NULL REFERENCES employees(id),
 title TEXT NOT NULL,
 success_measure TEXT NOT NULL DEFAULT '',
 due_date DATE,
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN('open','submitted','verified')),
 evidence_note TEXT NOT NULL DEFAULT '',
 submitted_at TIMESTAMPTZ,
 verified_by TEXT REFERENCES employees(id),
 verified_at TIMESTAMPTZ,
 created_by TEXT NOT NULL REFERENCES employees(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_mom_actions_due ON review_mom_actions(due_date,status);
CREATE INDEX IF NOT EXISTS idx_mom_actions_owner ON review_mom_actions(owner_id,status);
