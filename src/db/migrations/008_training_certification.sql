ALTER TABLE training_courses ADD COLUMN IF NOT EXISTS certificate_valid_days INTEGER NOT NULL DEFAULT 0 CHECK(certificate_valid_days>=0 AND certificate_valid_days<=3650);
CREATE TABLE IF NOT EXISTS training_course_prerequisites(
 course_id TEXT NOT NULL REFERENCES training_courses(id) ON DELETE CASCADE,
 requires_course_id TEXT NOT NULL REFERENCES training_courses(id) ON DELETE CASCADE,
 PRIMARY KEY(course_id,requires_course_id),CHECK(course_id<>requires_course_id)
);
