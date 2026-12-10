-- Private media storage is optional and disabled by default.
CREATE TABLE IF NOT EXISTS training_media_files(
 id TEXT PRIMARY KEY,
 course_id TEXT NOT NULL REFERENCES training_courses(id) ON DELETE CASCADE,
 storage_key TEXT NOT NULL UNIQUE,
 file_name TEXT NOT NULL,
 media_type TEXT NOT NULL CHECK(media_type IN ('video','audio','document','image')),
 content_type TEXT NOT NULL,
 size_bytes BIGINT NOT NULL CHECK(size_bytes>0 AND size_bytes<=262144000),
 status TEXT NOT NULL DEFAULT 'pending_upload' CHECK(status IN ('pending_upload','pending_review','approved','rejected')),
 uploaded_by TEXT NOT NULL REFERENCES employees(id),
 reviewed_by TEXT REFERENCES employees(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 reviewed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_media_course_status ON training_media_files(course_id,status);
ALTER TABLE training_modules ADD COLUMN IF NOT EXISTS media_file_id TEXT REFERENCES training_media_files(id);
