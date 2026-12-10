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

## Automated GitHub Actions preview deployment (configured)

A dedicated workflow now runs whenever the feature branch's demo files are pushed: `.github/workflows/netlify-preview.yml`.
It publishes **only the fictional, browser-only PMS preview** as a Netlify alias. It never replaces the site's production deployment.

GitHub Actions confirmed that the workflow was invoked, but authorization failed because **both** `NETLIFY_AUTH_TOKEN` and `NETLIFY_SITE_ID` are absent from the repository's Actions secrets/variables. The workflow cannot produce a Netlify URL until those are configured.

To authorize it securely:

1. Open the Netlify site at `https://app.netlify.com/sites/darling-zabaione-719dfa/overview` and confirm it is the correct project. Under **Project configuration → General → Project details → Project information**, copy **Project ID** (also called App ID/Site ID).
2. Open Netlify **User settings → Applications → Personal access tokens** (https://app.netlify.com/user/applications#personal-access-tokens). Generate a token with the appropriate account permissions.
3. In GitHub open `https://github.com/ramavaddi-creator/rengy-pms-mvp/settings/secrets/actions`. Add the two **repository secrets** `NETLIFY_SITE_ID` (Project ID) and `NETLIFY_AUTH_TOKEN` (token). **Never send either value in chat or commit it to code.**
4. Open `https://github.com/ramavaddi-creator/rengy-pms-mvp/actions/workflows/netlify-preview.yml`, choose **Run workflow**, select `feature/ai-smart-import-training-pms`, and run it.
5. Open the successful run's **Summary** and copy **Live preview**. That is the Netlify URL to share with customers. Check the Help Centre and synthetic-data banner before sharing.

The workflow is not a substitute for a secure production deployment of the separate Node.js/PostgreSQL backend. If authorization fails, inspect the workflow logs instead of guessing a link.
