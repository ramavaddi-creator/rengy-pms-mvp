CREATE TABLE IF NOT EXISTS appraisal_evidence_files(
 id TEXT PRIMARY KEY,
 evidence_id TEXT NOT NULL REFERENCES evidence_items(id) ON DELETE CASCADE,
 employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
 storage_key TEXT NOT NULL UNIQUE,
 file_name TEXT NOT NULL,
 content_type TEXT NOT NULL,
 declared_bytes BIGINT NOT NULL CHECK(declared_bytes>0 AND declared_bytes<=20971520),
 status TEXT NOT NULL DEFAULT 'pending_upload'
  CHECK(status IN('pending_upload','pending_scan','scanned','blocked')),
 uploaded_by TEXT NOT NULL REFERENCES employees(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 scanned_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_evidence_file_item ON appraisal_evidence_files(evidence_id,status);
