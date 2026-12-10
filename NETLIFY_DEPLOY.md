# PMS — Deploy the safe public demo on Netlify

## Previously deployed stack

Previous customer-facing PMS used Netlify for the front end and Render/Neon for API/database. An earlier Netlify address was:

https://darling-zabaione-719dfa.netlify.app/

A historically referenced backend was https://rengy-pms-mvp.onrender.com/api. Neither host's current health or GitHub linkage was verified in this deployment preparation.

**This repository's updated demo is synthetic and browser-local**. It does not connect to the old Render backend. No real employee data should be entered.

## Update the existing Netlify site (requires Netlify account access)

1. Open Netlify dashboard and select site `darling-zabaione-719dfa`.
2. Back up / preserve its existing production deployment and check **Site configuration → Build & deploy → Continuous deployment** for its linked GitHub repository and deploy branch.
3. If repository is `ramavaddi-creator/rengy-pms-mvp`, choose the **feature/ai-smart-import-training-pms** branch for a **branch deploy or separate preview site**. Avoid overwriting the original user-facing production site.
4. Set **Base directory** to repository root, **Build command** to empty, and **Publish directory** to `demo`. The committed `netlify.toml` supplies these defaults.
5. Trigger **Deploy site** and check the deployment logs; only share its new Netlify URL after success and a manual mobile/browser check.
6. Verify Settings, Employees, Training, Goals & Reviews, Insights, and branding from a private browser session. The public page is sample data only.

If GitHub was never linked, use Netlify **Add new project → Import an existing project → GitHub** and select this repository and feature branch, then configure publish=`demo`.

The full application needs a private Render/Node deployment, database schema migration, credentials, permissions and independent data-security acceptance; deploying the static `demo` folder is not an API/backend deployment.

Do **not** move the feature branch into the old Netlify production site until its prior hosting configuration and real-data dependencies are inspected.
