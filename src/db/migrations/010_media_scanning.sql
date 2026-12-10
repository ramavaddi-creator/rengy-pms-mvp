ALTER TABLE training_media_files ADD COLUMN IF NOT EXISTS scan_status TEXT NOT NULL DEFAULT 'pending' CHECK(scan_status IN ('pending','clean','blocked'));
