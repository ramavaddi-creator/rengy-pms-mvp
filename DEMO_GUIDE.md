# PMS — discovery call and demo guide

**Goal:** demonstrate an adaptable performance + learning MVP, and learn the exact needs of manufacturing and marketing organizations. Do not describe it as a completed enterprise HRMS.

## Setup

Deploy privately or run locally with a synthetic development PostgreSQL database. Run migrations and create sample users with SEED_DEMO_PASSWORD (development only). Confirm GitHub Actions passes. Open the application on the server root URL.

## Demo 1 — Employee onboarding without Excel reformatting

Paste the following CSV into the Smart Import tab:

Emp No,Staff Name,Division,Mobile,DOJ
DEMO-301,Anita Rao,Marketing,9876501001,2024-05-24
DEMO-302,Arun Mehta,Manufacturing,9876501002,2025-06-24
DEMO-303,Meera Patel,Operations,9876501003,2025-07-12

Click Analyze & stage. Show detected field mappings, all corrections on one screen, preview, then approve the database transaction. The customer should not need to rearrange their original Excel headings.

## Demo 2 — Training and development

From Learning & Development, create or import draft starter courses for workplace safety and campaign measurement. Review, publish, add lessons/resources, assign to a sample employee, and inspect training analytics.

Sign in as the employee (development demo only): view assigned courses, open lessons, answer an assessment if one has been created, submit completion. Sign back in as an admin/authorized manager and verify the completion. Explain that the verifier checks evidence instead of auto-awarding a certification.

## Demo 3 — Performance intelligence and governance

Show executive metrics, select an employee for an evidence-backed manager briefing, enable recommendations and scan for proposed coaching/training follow-ups. Demonstrate the STOP control. Nothing sends messages, adjusts ratings or makes adverse employee decisions.

## Discovery questions

Ask about organization size, existing HR data formats, review cycle and scoring, skills/competencies, training delivery formats, accreditation requirements, manager hierarchy, payroll and attendance integration, reporting/dashboard needs, access/privacy standards, pilot budget and deadline.

## Acceptance and limitations

- Demonstrable: schema migrations, test-backed API, smart import, courses, lessons, assignments, quizzes, employee progress, manager verification, reviewed recommendations.
- Not demonstrated in the repository: hosted private staging URL, production security assessment, real HR acceptance, SCORM/xAPI/video hosting, autonomous scheduled agents, real AI model connection, per-customer tenant isolation, or certified compliance training.
- Do not use live employee records for the demo. The source repository is public and has not been merged or production-deployed.

## Visual branding demo and responsive layouts

Use the Company Branding tab on a private running instance: enter a publicly accessible company website, click Analyze website, review the palette and approve. Colors, action buttons, headers and visual accents update without changing employee data. For the public static sample, enter colors manually — real website fetching requires the private backend.

The interface uses horizontal swipe tabs and stacked data cards at phone widths. Confirm the mobile display with an actual device before showing a customer.


## Company configuration and repeat-training walkthrough

Use **Settings** to enter a fictional company name, adjust color branding, and create a custom employee field (e.g. Shift). Export the example JSON. Open **Employees**, create a sample person and select that custom Shift field, or show spreadsheet mapping. Open **Training**, publish a course and configure a monthly refresher for a team. Preview the number of eligible staff, run the assignment once, then run again to verify no duplicates. Demonstrate learner submission and manager verification. No real employee records should be uploaded into public demonstrations.

## Evidence-first product demo

Use fictional employees, Q3/Q4 KPI comparisons, staged appraisal evidence, the manager verification button, before/after learning checks and a measured practical task. Emphasize that the static browser-only demonstration shows simulated data and has no connection to real corporate mailboxes, real model calls or private R2 uploads. AI output in the public demo is deterministic; live integrations require explicit access and independent testing.

## New demo — 2027 executive insights and review minutes

Demonstrate the **2027 Reports** tab using its clearly labeled fictional dataset and infographic SVG download. Then select a test employee with a pending self-assessment, submit the manager review, and show the automatically created draft minutes. Explain that real meeting notes, decisions and follow-up actions must be entered and confirmed before MoM approval. Synthetic demonstrations are never production metrics.
