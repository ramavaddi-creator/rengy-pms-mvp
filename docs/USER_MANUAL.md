# PMS - Performance & Learning | User Manual
**Version:** 1.2 evidence-first demo/staging candidate | **Updated:** 11 December 2026

> This manual covers the current feature branch. The public demonstration runs on fictional, browser-local employee data. The protected full application is Node.js/PostgreSQL-based and requires a separate private backend deployment, account provisioning, and database migrations. Neither environment should be used for customer HR records until security and acceptance checks are complete.

## 1. Product at a glance
PMS combines employee records, performance goals, recurring training, reviews, and evidence-based follow-ups. The primary navigation is **Overview**, **Employees**, **Training**, **Goals & Reviews**, **Insights**, and **Settings**. The product has a replaceable PMS logo placeholder.

### Who can do what?
| Role | Typical access |
| --- | --- |
| Administrator / authorized HR admin | Configure the organization, create and import employees, manage training content and recurring workflows, review analytics and automation proposals. |
| Manager | View authorized direct-report information, review employee KPIs, and verify training completions for the reporting team. |
| Employee | View their own assignments, open learning material, submit learning progress and assessments, update check-ins and self-reviews. |

Access depends on an organization's configured roles. An administrator's sign-in is required for protected functions.

## 2. First-time setup (administrator)
1. Open **Settings** from the main navigation.
2. Complete company name, industry, website, company email/phone, address, timezone, and fiscal-year start month.
3. Under **Employee profile fields**, add any business-specific fields, such as Shift (dropdown), Site (text), or Cost Centre. Mark a field required only when essential.
4. Under **Performance management defaults**, select the review frequency and notice window. These are defaults: an existing review cycle does not get rewritten automatically.
5. Under **Learning & recurring training defaults**, set the normal completion deadline. Keep scheduled auto-assignment disabled until rules have been reviewed.
6. Select **Save company settings**. Use **Export configuration** for a reusable non-secret JSON backup; **Import settings JSON** loads a file for review before saving.

**Brand Studio:** In Settings, supply the publicly accessible company website, analyze its colors, check the suggested palette, and explicitly approve. A manual color option is available. Public static demos support manual previews only; automatic website analysis requires the protected application backend.

## 3. Employee directory and Smart Import
**Add one employee:** Open **Employees → + Add employee**. Provide name and at least one identifying field (employee code, email, or phone), choose department, reporting manager, role, and optional profile details. Custom fields appear automatically. Save. Employees do not receive a shared default password; login must be provisioned separately.

**Edit:** Find an employee using search, select **Edit**, update the information, then **Save employee**. Editing privileged administrator accounts is intentionally restricted.

**Import a spreadsheet:**
1. In **Employees**, select an Excel/CSV file, or paste a CSV/TSV table.
2. Select **Analyze & stage**. The system maps headings such as Emp No, Staff Name, Division, Mobile and DOJ to employee fields. Optional AI-assisted header mapping works only if a model provider has been configured; rules-based mapping works without one.
3. Review the consolidated issues, sample records and proposed mappings. Expand **Review or adjust automatic field matching** only if a field is unmatched or ambiguous.
4. Fix genuine blocking issues in the on-screen correction inputs and use **Approve and import**.
5. The protected backend inserts/updates employees transactionally, checks duplicates, and records import history. Unresolved manager relationships are reported rather than guessed.

**Restrictions:** Do not upload live customer records to the public demo; the public preview stores illustrative information in the browser only. The full import has batch size and file limits (currently 3,000 rows/8 MB). Ambiguous dates must be clarified in ISO YYYY-MM-DD form.

## 4. Goals, KPIs and performance reviews
1. Open **Goals & Reviews**. Choose the relevant employee and active cycle.
2. Review KPI title, target, actual, unit and cycle. Employees can submit an updated KPI value with supporting evidence for manager review; it must not be treated as verified until approved.
3. Employees submit a **Self-review** (score 1-5 plus notes) during an open cycle. The interface also offers a **Monthly check-in** and **Growth plan**.
4. Authorized managers or admins review the submitted evidence and then complete the manager review. Closed performance cycles cannot be edited as open cycles.
5. Use **Insights** for evidence-backed manager briefings, under-target KPI alerts and training follow-up proposals.

**Important:** PMS does not automatically decide compensation, promotion, discipline or dismissal.

## 5. Create and assign training
**Create a course:** Open **Training → Manage courses, lessons and assignments** (administrator). Enter a course name, category, description, delivery modality and duration; save it as a draft. Add learning modules and optional resource links. Review and **Publish** the course before assignment.

**Assign training:** Select a published course, employee and due date; choose **Assign training**. The employee can open course materials in **My assigned learning**, submit progress and answer an assessment where one is configured. The current build has an assessment API; a full visual assessment authoring editor is not yet included.

**Verify completion:** An employee reports 100% progress, which becomes **Submitted**. An authorized manager or administrator reviews it in **Manager verification queue** and selects **Verify completion**. If an assessment applies, a passing attempt is required. This preserves human verification; clicking through lessons does not by itself certify training.

## 6. Recurring training: configure once
1. Open **Training → Repeat training with one workflow**.
2. Select a **published course**.
3. Choose the audience: **All active employees**, **One department**, or **One employee**.
4. Select a schedule: **Once**, **Every month**, **Every 3 months**, **Every 6 months**, or **Every year**.
5. Set **Start on**, **Days to complete**, and a recognizable workflow name.
6. Select **Create and activate workflow**. Use **Preview** to see the eligible population and new due assignments.
7. Select **Assign due training now** and confirm. Running twice for the same course/employee/period does **not** create duplicate assignments.
8. Use **Pause** or **Resume** to control a workflow. Previous completions and past assignments are retained.

**Automatic recurrence requires two controls:** Settings → Learning auto-assignment enabled **and** the private server environment variable `TRAINING_WORKER_ENABLED=true`. A manual run is available without an automated scheduler. Notifications (SMS/WhatsApp/email) are **not** automatically sent in this version.

## 7. Insights and governed automation
In **Insights**, administrators can view departmental counts, select an employee for a briefing, and optionally enable recommendation monitoring. The **Stop automation** control pauses generation of new recommendations. A recommendation can be approved or rejected, but approval does not automatically notify staff, change pay, or alter a review score. The background monitor is optional and separately configured.

## 8. Company branding
Use **Settings → Website branding**. Enter a public HTTPS site, request a color analysis, review the primary/accent palette, adjust manually if required, then save. The PMS placeholder logo remains editable/replacable; branding does not alter stored HR information or permissions. If the site cannot be read, use the manual color controls.

## 9. Quick-start walkthrough for a client demonstration
1. Open the approved public **synthetic** demo URL only after a deployment status confirms the site is live.
2. Open **Settings** and review the example organization configuration and PMS logo.
3. Open **Employees**, add a fictional employee or stage a small example CSV.
4. Open **Training**, publish a sample course, configure a quarterly refresher, preview eligibility and run the assignment.
5. Show employee progress, manager verification, and **Goals & Reviews**.
6. Finish with **Insights** and the pause control.

The public demo does not connect to the real PostgreSQL API; browser changes reset when reloaded.

## 10. Troubleshooting / Frequently asked questions
**I cannot log in.** The full application needs a provisioned account and valid credentials. Fixed OTPs and shared default passwords are disabled. The public sample demo enters automatically.

**An employee import says a field is missing.** Check the heading mapping, employee name and at least one identifier. Review all issues together rather than preparing a rigid template.

**A course cannot be assigned.** Publish it first. Check that the employee is active and within your authorized scope.

**A recurring assignment did not appear.** Check whether the workflow is enabled, its start date has arrived in the company timezone, the course is published, the audience is valid, and the period has not already been assigned. For automatic runs, also check both scheduler switches.

**Completion still shows pending.** The employee must submit completion; the manager must verify it. If an assessment exists, a passing score is required.

**Website colors were not detected.** The site may block automated access or store styles externally. Set colors manually and save.

**I cannot access Settings or Import.** These are administrator-only functions. Ask an authorized administrator to review your account permissions.

**Can I use the public demo with real employee information?** No. Use fictional employee records only.

**Do these steps cover payroll, attendance, leave, hiring, SCORM, automated notifications or enterprise SSO?** No. These are not implemented as complete production modules in this release.

## 11. Administrator checklist before real use
- Confirm the backend deployment, database migration, backups and configured secrets.
- Validate direct-report authorization and employee access rights.
- Define privacy, retention, permissions and data protection obligations.
- Test actual company spreadsheet mappings with consent and a staging dataset.
- Approve course content, recurrence rules, and review criteria with HR stakeholders.
- Run mobile acceptance tests, security testing and customer UAT.
- Use a separate private deployment/database per customer until multi-tenant isolation has been designed and verified.

## 12. Support and documentation
The product includes searchable **Help** accessible from its navigation. The source manual is stored at `docs/USER_MANUAL.md`. The repository `README.md` provides deployment instructions and `DEMO_GUIDE.md` covers the demonstration flow.

For deployment issues, consult the CI run in GitHub Actions and the Netlify preview workflow logs. Do not interpret a successful code commit as proof of a live deployment.

## Release 1.2 — Evidence-first performance and verified learning

**Goal hierarchy.** Under Goals & Reviews, administrators may propose and approve company and department objectives. Managers can propose aligned team and employee goals for authorized direct or indirect reports. Approved individual goals can receive KPI targets and weights. Employees do not acquire HR rights just because they work in an executive department.

**Quarter comparisons.** In Goals & Reviews → Quarter-by-quarter performance evidence, select two cycles for the same employee. Comparable KPI title+unit pairs are compared using target-normalized achievement percentages. Missing or differently named metrics are not silently filled in. The output is a trend, not proof of why it changed.

**Continuous appraisal evidence.** In Goals & Reviews → Continuous appraisal evidence inbox, enter an event's title, description, KPI, numeric observed value (optional), official reference URL and optional private file. The record is unverified until an independent manager approves. The specific Approve & update KPI action is required to change a KPI; closed cycles cannot be updated.

**Approved email/document handling.** A corporate IT integration can send signed source events to the PMS HMAC webhook; it does not automatically access personal or corporate email without the organization's authorization and connector. Optional private PDF/email/image upload requires company R2 storage and independent malware scanning; files remain quarantined until a clean scan. An uploaded email is not assumed genuine merely because it is attached.

**Learning outcomes.** In Training, a manager uses Assign measurable work tasks after training to define a practical outcome, baseline, target, and direction (higher/lower is better). Employee enters actual work result with evidence; manager independently verifies. A knowledge check may be recorded Before, After or at Follow-up; it is self-reported until manager verified. Improvement calculations do not prove causality.

**Course formats.** Training creators may add text, audio, video, document or image lessons, transcripts and captions. The secure private-media upload panel only works after R2 and antivirus configuration. Hosted HTTPS audio/video is shown in mobile-friendly native browser players, but player events are user-reported interactions, not proof of learning.

**Training workflow.** Under Repeat training, choose daily/weekly/fortnightly/monthly/quarterly/six-monthly/annual or On an employee event. Event triggers include onboarding, department changes, managerial promotion and certification nearing expiry. Preview eligible employees, then run; duplicate course/employee/period assignments are prevented. Automated execution requires explicit private-worker and company-level opt-in.

**AI coaching.** Goals & Reviews → Measured AI coaching produces deterministic recommendations from metrics and independently verified tasks. External OpenAI/Gemini numeric-only advice requires both company configuration and employee opt-in. No salary, termination, discipline or promotion is decided by the model.

**Self diagnostics.** Insights → Operational self-diagnostics shows incidents and suggested repair steps. Optional watchdog records configuration problems and may mark recovered database incidents resolved after a successful read-only probe. It cannot rewrite code, patch production or modify employee records.

**Boundaries.** No production Gmail/Outlook sync, SCORM/xAPI LRS, SSO/MFA, full multi-company isolation, external notification gateway, load/pentest certification or production media scanner integration is included.

## 20. 2027 reporting and infographic dashboard

HR administrators open **2027 Reports**, choose Calendar Year or Fiscal Year 2027, and select Refresh. The configured fiscal month determines the FY2027 start. The dashboard presents recorded KPIs, completed appraisals, training assignments and completions, independently verified workplace outcomes, reviewed evidence and approved meeting minutes, plus a monthly trend and department comparison. Export a high-resolution SVG infographic or aggregate CSV; print from the browser. The system never invents future measurements. The public demo clearly marks all example figures as fictional. Active employee headcount and pending queues are current, not historical snapshots.

## 21. Automatically drafted review MoM

When a manager submits a completed performance review, the system immediately creates a factual, review-linked minutes draft. It uses recorded scores, KPI attainment, approved evidence and verified learning tasks. It does not assume the meeting took place or fabricate decisions. The authorized manager records what was actually discussed, adds decisions and measurable follow-up tasks, then explicitly confirms the real meeting date before approving. The employee can read approved minutes and acknowledge receipt without agreeing to the rating. Follow-up task results can be submitted and independently verified. Approved content is locked. No audio recording or automatic external email delivery occurs.
