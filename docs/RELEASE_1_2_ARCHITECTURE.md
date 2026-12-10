# PMS Release 1.2 — Design and Acceptance

Release candidate in GitHub PR #1. NOT a production-approved HR application.

## Reporting and decision hierarchy
Employee master → recursive reporting line → organization/department/team/employee goals → approved KPIs → employee evidence → independent manager review.
Managers see direct and indirect reports. HR administrator designation is explicit; executive department membership does not confer HR rights. Circular managers are blocked. Goals cannot be approved if the performance cycle is closed.

## Evidence credibility
1. Employee note or email attachment: submitted, unverified.
2. HMAC signed corporate connector event: authenticated integration, source content still unverified.
3. Antivirus-clean private R2 object: malware cleared, factual author not proved.
4. Manager-approved source and numeric result: independently reviewed KPI evidence, only explicitly applies to an OPEN cycle.
5. Training knowledge check: before/after/follow-up, manager verification separate.
6. Practical task: baseline and target set by manager, employee reports actual and evidence, manager verifies independently.
7. Trend analysis: comparable KPI values and task deltas, association only; causal attribution is not proven.
8. Optional AI: aggregate numeric observations only after employee consent, advisory actions only, never employment decisions.

## Operational data flow
Company-authorized ingestion → Stage and deduplicate → review attachments and claims → manager approve/reject → KPI history update → Q/Q measurement → training/workplace follow-up → agent recommends only → approval and audit.
No mailbox polling is shipped; Google/Microsoft OAuth setup needs separate security consent and tenant integration.

## Services and controls
- /api/employees and /api/goals for hierarchy and cascaded objectives.
- /api/learning-evidence for evidence records, tasks, learning checks, impact.
- /api/integrations/evidence for HMAC corporate events (signature over timestamp + dot + raw JSON; five-minute window).
- /api/evidence-files and /api/training-media for signed private storage; /api/scanner and /api/evidence-scanner for antivirus callbacks.
- /api/training-workflows for calendar/event-based training; worker disabled unless explicitly authorized.
- /api/agent for consent-controlled optional AI coaching or evidence-based rules.
- /api/ops for incidents and safe health recheck; self healing modifies incident state only.

## Storage and secrets
One isolated company database per deployment. Store DATABASE_URL, JWT_SECRET, R2 keys, PMS_EVIDENCE_WEBHOOK_SECRET, MEDIA_SCANNER_WEBHOOK_SECRET, API provider keys in provider environment variables, not GitHub source. Media and evidence upload disabled without scanning. Model coaching disabled by default. See .env.example.

## Security and operational release gates
Confirm customer data consent, retention and legal analysis; MFA/SSO design; centralized rate limiting, authorization penetration tests, private file access and HMAC replay tests; stable model prompts, documented backup/recovery, live R2 antivirus scan, complete source provenance, 500-employee/50-concurrent-user load test, rollback rehearsal and real phone testing. All remain unverified for commercial production.

## Known functional boundaries
No certified SCORM/xAPI/cmi5, comprehensive 360 feedback, payroll, compensation, automatic Gmail/Outlook mailbox reader, audio/video transcoder/CDN, push/WhatsApp notices, fully automatic source-code patch/deployment or true multicustomer SaaS tenancy. Published sample Netlify deployment contains synthetic in-memory records only. The private backend has not been promoted.
