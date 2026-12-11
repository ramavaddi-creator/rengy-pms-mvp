# PMS · Performance & Learning — v1.2 evidence-first staging candidate

PMS is a PostgreSQL-backed performance-management MVP with flexible employee import, training and development, and evidence-backed management intelligence.

**Status:** Working source candidate with automated tests. NOT approved for production employee data without security/privacy, access control and user-acceptance review.

## Delivered

- Employee master, departments, OKRs/KPIs, review cycles, ratings, recognition, growth plans and manager feedback.
- Smart Import preview from Excel, CSV and pasted table data; heading mapping; one-pass corrections; audited database transaction; duplicate checks; source mapping reuse. Optional AI header-mapping adapter can be configured, but without it the engine uses deterministic synonyms.
- Learning module: draft/published catalog, editable lessons/resource links, training assignment, employee progress, multiple-choice assessment, manager verification and reporting.
- Executive overview and employee manager briefing. KPI variances and overdue training produce reviewable recommendations. Global automation is OFF by default. Recommendation scanning is manual, not a background agent.
- Resource-level authorization, secure JWT configuration, OTP provider integration (disabled without provider), access to frontend at root URL.
- Built-in responsive admin/learner demo console and tests with GitHub Actions/Postgres.

## Development / private demo setup

Prerequisites: Node.js 20+, PostgreSQL 16+, npm.

1. Run npm ci.
2. Copy .env.example to .env; set DATABASE_URL and a unique JWT_SECRET of at least 32 characters.
3. Run npm run migrate.
4. With NODE_ENV=development, set SEED_DEMO_PASSWORD to a temporary 12+ character password and run npm run seed to populate synthetic data.
5. Run npm start; open http://localhost:4000.
6. Use demo login admin@pms-demo.example and the chosen SEED_DEMO_PASSWORD.

Never seed real customer production systems with test accounts. The sample seeder is disabled when NODE_ENV=production. Production requires a set CORS_ORIGINS and properly validated PostgreSQL TLS. Admin account passwords can be securely set with npm run admin:password using temporary ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD (16+ characters), which must be removed afterward.

## Primary APIs

- POST /api/import/preview — JSON rows, contentBase64 (Excel/CSV), or inputText (CSV/TSV). Returns mapping, grouped issues, sample and batch ID.
- POST /api/import/:id/commit — apply optional mapping/corrections, validate and transactionally insert/update staff.
- GET /api/import/history — recent administrative import activity.
- GET/POST /api/training/courses; GET/PATCH /api/training/courses/:id; POST /api/training/courses/:id/modules.
- GET/POST /api/training/assignments; PATCH /api/training/assignments/:id/progress; POST /api/training/assignments/:id/verify.
- POST/GET /api/training/courses/:id/assessment; POST /api/training/assessments/:id/attempt.
- GET /api/training/analytics and GET /api/training/all-assignments.
- GET /api/intelligence/overview; GET /api/intelligence/manager-brief/:employeeId.
- GET/PUT /api/intelligence/settings; POST /api/intelligence/scan; GET /api/intelligence/actions; POST /api/intelligence/actions/:id/review.

AI_MAPPING_ENDPOINT and AI_MAPPING_TOKEN are optional. Mapping-provider calls contain only column headers, not employee row data. No LLM credentials are included or automatically connected. All recommendations in this MVP are explainable deterministic rules, not autonomous personnel judgments.

Imported employees receive no default password. Only administrators can approve data imports and issue new employee records. Unresolved manager relationships are reported instead of guessed.

## Tests

Run npm test (Node built-in test runner). The GitHub Actions CI job provisions PostgreSQL, runs npm ci, checks JavaScript syntax, migrates, seeds fake data, and runs parsing and API integration tests.

## Production blockers and boundaries

- No multi-tenant isolation: manufacturing and marketing customers require separate private deployments and databases during pilot.
- No automated invitation/password-reset service, enterprise SSO, or MFA.
- OTP login requires a verified delivery provider; fixed demo OTP 1234 was removed.
- No durable job queue, automated scheduler, WhatsApp notifications or paid LLM integration.
- Course starter content is a draft template, not accredited training.
- New import snapshots are stored in PostgreSQL; define retention/deletion policies.
- No enterprise LMS video hosting, SCORM/xAPI or full training evaluation suite.
- Security review: strengthen distributed login controls, content security policy, backup/restore, data protection obligations, object storage, secrets/role reviews, incident monitoring and professional penetration tests.
- Do not use AI to auto-determine salary, promotion, discipline or termination.

See DEMO_GUIDE.md for a client discovery call flow.

## Optional AI field mapping

Use AI_PROVIDER=rules (default), AI_PROVIDER=gemini, AI_PROVIDER=openai, or AI_PROVIDER=external. Configure AI_MODEL and GEMINI_API_KEY or OPENAI_API_KEY for a hosted model; external mode uses AI_MAPPING_ENDPOINT and AI_MAPPING_TOKEN. Limit outbound calls with AI_MAX_MAPPING_CALLS_PER_DAY (default 30). If the provider is unavailable, rules-based heading recognition continues; no employee row values are sent to a mapping model. Confirm model terms, costs, data handling and jurisdiction before enabling.

## Governed scheduled monitoring

Set AUTOMATION_WORKER_ENABLED=true and AUTOMATION_MONITOR_INTERVAL_MINUTES=60 (minimum 15). The administrative automation switch must also be enabled; the STOP button pauses the scheduled worker. A PostgreSQL advisory lock prevents overlapping scheduled scans. Scans only produce auditable review proposals, never external HR actions. Use a dedicated worker and durable job queue before enterprise-scale deployment.


## One-command isolated local demo (Docker)

1. Copy .env.example to .env.
2. Set three unique variables: JWT_SECRET (32+ chars), SEED_DEMO_PASSWORD (12+ chars), and DEMO_DB_PASSWORD (alphanumeric). Do not commit .env.
3. Run: docker compose -f docker-compose.demo.yml up --build
4. Open: http://localhost:4000
5. Log in using the synthetic CEO account admin@pms-demo.example and your SEED_DEMO_PASSWORD.

This starts a local private PostgreSQL container, runs migrations, seeds fictional staff and starts the web application. The port is bound to 127.0.0.1 only. To reset ALL local demo records, run docker compose -f docker-compose.demo.yml down -v; this deletes the demo database volume.

Do not expose this demo configuration on the public internet. It is not a substitute for production identity, encryption and tenant-security review.

## Client-shareable demonstration and website branding

The static public demo (in demo/) uses only synthetic records and browser-local simulations. It does not expose the backend or connect to a database. GitHub Pages deployment is configured by .github/workflows/demo-pages.yml, but the repository owner must enable Pages in repository Settings → Pages and select GitHub Actions as its source. Verify a successful workflow before sharing a Pages URL.

The private PMS has Company Branding (administrator only): enter a public HTTPS company website, inspect public HTML and same-origin CSS, review suggested primary and accent colors, adjust manually, and apply site-wide. Brand suggestions are audited and stored in the single-organization database. The extractor rejects internal IPs, nonstandard ports and non-public names. Company websites with inaccessible stylesheets require manual color selection. No employee information is sent to the target website.


## One Settings page — configurable without code changes

Administrators can update the company name, website, industry, contact details, address, timezone, fiscal year, custom employee fields, review-cycle defaults, default training due dates and recurring assignment policy. Settings can be exported as a plain JSON file and imported for review before saving. See config/company.example.json for a fictional template.

The Employees screen provides a directory and direct Add/Edit form, with dynamically generated custom profile fields from Settings, in addition to Smart Import for spreadsheets. Employee profile data is auditable and new accounts receive no shared default password.

## Simple recurring training workflow

From Training, select a published course, the audience (everyone, one department or one employee), a start date, and a repeat cadence: once, monthly, quarterly, every six months, or annually. The completion deadline is configurable. Activate and preview a rule, then choose **Assign due training now**. The process creates unique assignments per course, employee and recurrence date; rerunning does not duplicate assignments. Past completions are retained.

To allow timed runs instead of manual execution, enable Scheduled Training under Company Settings and set TRAINING_WORKER_ENABLED=true in the private deployment; set optional TRAINING_WORKER_INTERVAL_MINUTES to 60. No external notifications are sent automatically. Training completion follows employee submission and manager verification with optional passing assessment.

The neutral PMS placeholder icon is an inline editable SVG (no proprietary brand). This repository's original GitHub slug remains unchanged; it is an infrastructure name, not a product brand.

## User manual and in-product help

- [User Manual](docs/USER_MANUAL.md) - comprehensive administrator, manager and employee workflows.
- [Searchable Help Centre](demo/help.html) - built directly into the full application and the synthetic demo via **? Help** and section-specific links. Includes a **Print or save PDF** control.
- [Netlify deployment configuration](NETLIFY_DEPLOY.md) - details on authorizing the safe GitHub Actions preview and obtaining its verified URL.

## Release 1.2 — Measurable performance and learning

- Multilevel employee reporting relationships and cycle-safe organization → department → employee goal cascading, with manager and HR approvals.
- Continuous appraisal evidence: staged manual/email/document/metric references and independent manager approval before any KPI update. HMAC-signed corporate integration adapter provided, not connected to Gmail or Microsoft 365 by default.
- Training uses text/audio/video/image/document lesson types; optional private R2 uploads require signed storage plus an independent antivirus scanner. Media interaction is NOT proof of learning.
- Training transfer is measured using baseline knowledge checks, follow-up tasks with actual outputs and manager verification, and quarter-over-quarter comparable KPIs. Improved numbers do not establish causation.
- Training recurrence: once, daily, weekly, fortnightly, monthly, quarterly, six-monthly, annual and organization events (onboarding, transfer, promotion, certification expiry).
- Evidence-based agent proposals are governed, optional external AI coaching is disabled without explicit employee consent and company model configuration; no automated employment decisions.
- Safe incident monitoring, diagnosis and an optional health watchdog that auto-resolves only confirmed recovered infrastructure alarms.
- All customer data must be stored in dedicated deployments until multitenant architecture is designed and security-tested.
- No production deployment, security penetration test, corporate mailbox OAuth, approved antivirus service or real R2 configuration has been verified. Public demo is fictional data only.

Full architectural and acceptance boundaries: [release document](docs/RELEASE_1_2_ARCHITECTURE.md).

## Release 1.3 — 2027 executive reporting and automatic review minutes

The **2027 Reports** tab provides calendar/fiscal reporting sourced from actual KPI, review, training, verified task and evidence records. Export an SVG infographic, aggregate CSV or print briefing. Future empty months are not projected. The public demo is explicitly fictional. Small-team performance averages are suppressed.

Submitting a completed manager review automatically creates an evidence-grounded **MoM draft**, linked to that review in the same database transaction. It is **not proof of a meeting**. Managers record actual discussion and agreed decisions, create measurable actions, and confirm when the meeting actually happened before approval. Employees acknowledge receipt, not agreement. Approved minutes are locked. See docs/RELEASE_1_3_REPORTS_MOM.md.
