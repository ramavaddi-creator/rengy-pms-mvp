CREATE TABLE IF NOT EXISTS kpi_observations (
 id BIGSERIAL PRIMARY KEY,
 kpi_id INTEGER NOT NULL REFERENCES kpis(id) ON DELETE CASCADE,
 employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
 observed_actual NUMERIC NOT NULL,
 source TEXT NOT NULL DEFAULT 'manual',
 recorded_by TEXT REFERENCES employees(id),
 recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 note TEXT
);
CREATE INDEX IF NOT EXISTS idx_kpi_observation_kpi_date ON kpi_observations(kpi_id,recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_kpi_observation_employee ON kpi_observations(employee_id);
