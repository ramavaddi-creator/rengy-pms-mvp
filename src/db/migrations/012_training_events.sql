ALTER TABLE training_workflows DROP CONSTRAINT IF EXISTS training_workflows_frequency_check;
ALTER TABLE training_workflows ADD CONSTRAINT training_workflows_frequency_check
 CHECK(frequency IN ('once','daily','weekly','fortnightly','monthly','quarterly','semiannual','annual','event'));
ALTER TABLE training_workflows ADD COLUMN IF NOT EXISTS event_type TEXT
 CHECK(event_type IS NULL OR event_type IN('onboarding','department_transfer','promotion','certification_expiring'));
CREATE TABLE IF NOT EXISTS employee_events(
 id TEXT PRIMARY KEY,
 employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL CHECK(event_type IN('onboarding','department_transfer','promotion','certification_expiring')),
 occurred_on DATE NOT NULL,
 reference_id TEXT NOT NULL DEFAULT '',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(employee_id,event_type,reference_id)
);
CREATE INDEX IF NOT EXISTS idx_events_type_date ON employee_events(event_type,occurred_on);
