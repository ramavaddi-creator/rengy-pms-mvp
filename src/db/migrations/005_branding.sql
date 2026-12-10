CREATE TABLE IF NOT EXISTS branding_settings (
 id INTEGER PRIMARY KEY CHECK(id=1),
 website TEXT,
 brand_name TEXT NOT NULL,
 primary_color TEXT NOT NULL,
 accent_color TEXT NOT NULL,
 updated_by TEXT REFERENCES employees(id),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
