# Deploying Smart Feedback on Cloudflare (Free Plan)

Step-by-step deployment of the Smart Feedback mini project as **one
Cloudflare Pages project**:

- **Frontend:** React + Vite build output (`dist/`) on Cloudflare Pages
- **API:** Pages Functions in `functions/` under `/api/*`
- **Database:** Cloudflare D1 (SQLite), database name `smart-feedback`,
  binding name `DB`
- **AI:** JavaScript sentiment inside the Functions — nothing extra to host

Expected URL when done: `https://smart-feedback.pages.dev`
(placeholder — use the actual `*.pages.dev` URL Cloudflare assigns; a
custom domain is optional and not needed for the demo).

There are two ways to deploy the site itself: **direct upload with
Wrangler** (Option A, fastest for a demo) or **connecting the GitHub
repo** so every push deploys (Option B). The D1 setup (Steps 1–4) is the
same either way.

---

## Prerequisites

- Node.js 18+ and npm
- A free Cloudflare account
- This repo, with dependencies installed: `npm install`

Wrangler is run through `npx`, so no global install is needed. All
commands below are run from the project root (`smart-feedback/`).

## Step 1 — Log in to Cloudflare

```bash
npx wrangler login
```

This opens a browser window; approve the Wrangler authorization for your
Cloudflare account. Verify with:

```bash
npx wrangler whoami
```

## Step 2 — Create the D1 database

```bash
npx wrangler d1 create smart-feedback
```

Wrangler prints a config block containing the new database's
`database_id` (a UUID). Copy that value — you need it in the next step.
(If the database already exists, `npx wrangler d1 list` shows it,
including its ID.)

## Step 3 — Paste `database_id` into `wrangler.toml`

Open `wrangler.toml` in the project root and make sure the D1 binding
looks like this, with **your** `database_id` from Step 2 pasted in:

```toml
name = "smart-feedback"
pages_build_output_dir = "dist"
compatibility_date = "2024-11-01"   # keep the date already in the file

[[d1_databases]]
binding = "DB"
database_name = "smart-feedback"
database_id = "PASTE-YOUR-DATABASE-ID-HERE"
```

Key points:

- The **binding name must be exactly `DB`** — the Functions access the
  database as `env.DB`. A different binding name is the most common cause
  of "database not bound" errors (see Troubleshooting).
- `database_id` is an identifier, not a secret; committing it in
  `wrangler.toml` is normal. Secrets (Step 6) never go in this file.

## Step 4 — Apply migrations to the remote (production) database

```bash
npx wrangler d1 migrations apply smart-feedback --remote
```

- `--remote` targets the real Cloudflare D1 database. Without it,
  Wrangler only touches your local development database — the live site
  would then fail because its tables do not exist.
- This runs every file in `migrations/` (e.g. `0001_init.sql`: users,
  sessions, forms, questions, responses, answers, analysis, issues, plus
  any seed data for the demo accounts/forms).
- Re-run this command whenever a new migration is added. Wrangler tracks
  which migrations have already been applied, so re-running is safe.

Optional sanity check — list the tables in the remote database:

```bash
npx wrangler d1 execute smart-feedback --remote --command "SELECT name FROM sqlite_master WHERE type='table';"
```

## Step 5 — Deploy the site to Cloudflare Pages

### Option A — Direct deploy with Wrangler (recommended for the demo)

```bash
npm run build
npx wrangler pages deploy dist --project-name smart-feedback
```

- `npm run build` produces `dist/` (the React app). The `functions/`
  directory is picked up automatically by Wrangler and deployed as the
  `/api/*` Pages Functions — you do not copy it into `dist/`.
- On the first deploy, Wrangler creates the Pages project named
  `smart-feedback` if it does not exist yet, and prints the deployment
  URL (expected: `https://smart-feedback.pages.dev`).
- Re-running the same two commands redeploys an updated version.

### Option B — Connect the GitHub repo (auto-deploy on push)

1. Push this repo to GitHub.
2. In the Cloudflare dashboard: **Workers & Pages → Create → Pages →
   Connect to Git**, and select the repository.
3. Set the build settings:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Project name:** `smart-feedback`
4. Save and deploy. Every push to the production branch now rebuilds and
   redeploys automatically; pull requests get preview URLs.

With Option B, `wrangler.toml` in the repo root is still read for the D1
binding — but double-check Step 6 in the dashboard either way, because
dashboard settings and `wrangler.toml` must agree.

## Step 6 — Set the D1 binding and `SESSION_SECRET` in Pages settings

In the Cloudflare dashboard, open **Workers & Pages → smart-feedback →
Settings**:

1. **Bindings** (Settings → Bindings / Functions → D1 database bindings):
   confirm there is a D1 binding with **variable name `DB`** pointing to
   the `smart-feedback` database. Add it if missing, then redeploy
   (bindings only take effect on a new deployment).
2. **Environment variables** (Settings → Variables and Secrets): add
   - `SESSION_SECRET` = a long random string (e.g. generate one with
     `openssl rand -hex 32`). Mark it as a **Secret**/encrypted if the
     dashboard offers the choice.
   - Set it for the **Production** environment (and Preview too, if you
     test preview URLs).

Never commit `SESSION_SECRET` to Git. For local development, put a
throwaway value in `.dev.vars` instead (that file is git-ignored).

After changing bindings or variables, redeploy once so the new settings
apply:

```bash
npx wrangler pages deploy dist --project-name smart-feedback
```

(or push a commit / use "Retry deployment" in the dashboard for Option B).

## Step 7 — Verify `/api/health`

Open (using your real Pages URL):

```
https://smart-feedback.pages.dev/api/health
```

Expected: a healthy JSON response (HTTP 200) confirming the Functions are
running **and** the D1 binding `DB` is reachable. If this fails, fix it
before anything else — see Troubleshooting. Also confirm the homepage
loads at `https://smart-feedback.pages.dev/`.

Command-line check:

```bash
curl -i https://smart-feedback.pages.dev/api/health
```

## Step 8 — Demo flow (QR end-to-end)

Run this once before the actual demo, on a phone, on mobile data (not
just your laptop):

1. Open `https://smart-feedback.pages.dev/` and log in as admin:
   `<admin-email>` / `<admin-password>`.
2. Create (or open the seeded) feedback form, e.g. "Lab Feedback", and
   open its share panel — copy the link and show the **QR code**.
3. Scan the QR code with a phone. The public form must open **without
   login**. Submit 2 stars with the comment *"systems are slow"*.
4. Submit a second, positive response, e.g. 5 stars +
   *"Faculty explains well, best workshop"*.
5. Back on the dashboard: responses count, average rating and sentiment
   donut have updated; the negative comment is tagged **Negative / Lab /
   priority** in the feedback explorer, and counts toward the top issue.
6. Move the lab issue **Open → In Progress → Resolved** on the issue
   board and confirm it appears on the **Actions Taken** page.
7. Export the report (CSV) from Reports to confirm downloads work.
8. Log in as faculty (`<faculty-email>` / `<faculty-password>`) and confirm
   only that department's feedback is visible.

If all eight steps pass on the live `*.pages.dev` URL, you are demo-ready.
Seed data (demo accounts, a sample form and realistic responses) should
already be present from the migrations/seed step; if the dashboard is
empty, re-check Step 4 (`--remote`) before assuming a code bug.

---

## Free-tier limits — caveats

Say these before the examiner asks (and verify the current numbers on
Cloudflare's pricing page before submission, as limits can change):

- **Pages Functions / Workers free plan** has a daily request limit, and
  **D1 free plan** has daily rows-read / rows-written and storage limits.
  A mini project with hundreds to a few thousand responses sits far below
  these limits; they only matter at real production scale.
- **D1 is SQLite.** Ideal for this scale and easy to explain in viva. A
  college-wide production system with very high concurrent writes would
  move to Postgres — the API/UI would not need to change much.
- Pages free plan includes HTTPS and the `*.pages.dev` subdomain; a custom
  domain is optional.
- There is **no sleeping server** (unlike free Render): Functions run on
  Cloudflare's edge and start fast, which is why this stack was chosen
  for demo safety.
- Keep secrets (`SESSION_SECRET`) in Pages environment variables only —
  never in Git, never in `wrangler.toml`.

## Troubleshooting

### "D1 not bound" / `env.DB is undefined` / database errors in Functions

- The binding name must be exactly **`DB`** in both `wrangler.toml`
  (`binding = "DB"`) and the Pages dashboard settings. `db`, `DATABASE`
  or `smart-feedback` as the binding name will not work.
- Confirm `database_id` in `wrangler.toml` is the real UUID from
  `npx wrangler d1 create smart-feedback` (Step 2), not the placeholder.
- After adding/fixing a binding in the dashboard, **redeploy** — existing
  deployments keep the old bindings.
- Locally, start dev with the binding flag:
  `npx wrangler pages dev dist`.

### 503 (or 500) from `/api/*` routes

- First hit `/api/health`. If it also fails, the problem is deployment or
  binding, not your form data.
- Most common cause: migrations were applied only locally. Run
  `npx wrangler d1 migrations apply smart-feedback --remote` (Step 4) so
  the production tables exist.
- Check `SESSION_SECRET` is set in Pages environment variables for the
  Production environment (Step 6), then redeploy.
- Check the function logs: Cloudflare dashboard → your Pages project →
  **Functions / Logs** (or `npx wrangler pages deployment tail` if
  available in your Wrangler version). The log line usually names the
  missing binding/table/variable directly.
- Confirm you deployed the latest build: `npm run build` then
  `npx wrangler pages deploy dist --project-name smart-feedback`, and
  that you are testing the production URL, not an old preview URL.

### Login fails with the demo accounts

- Use the exact seeded credentials: `<admin-email>` / `<admin-password>`
  (admin) or `<faculty-email>` / `<faculty-password>` (faculty) — check for
  typos, extra spaces and caps lock.
- If login worked locally but not live, the seed data probably only
  exists in your **local** D1. Apply migrations/seeds to production:
  `npx wrangler d1 migrations apply smart-feedback --remote`.
- If the page loads but login returns a server error, treat it as the
  503 case above: check `/api/health`, the `DB` binding and
  `SESSION_SECRET`, then redeploy.
- If you changed `SESSION_SECRET` after logging in, old session cookies
  are invalid — log out / clear cookies and log in again.
- Passwords are stored hashed (PBKDF2), so a forgotten/changed demo
  password cannot be read back from the database; re-seed the demo user
  via migration/SQL instead.

### QR code opens the wrong place / form not found

- The QR encodes the form's public link on the deployed domain. If you
  generated it locally, regenerate/share it from the live site so it
  points at `https://smart-feedback.pages.dev/...`, not `localhost`.
- Confirm the form is **open** (status and open/close dates) — a closed
  or not-yet-open form correctly refuses submissions.

## Direct upload fix (v4)
Dashboard direct-upload does NOT compile functions/. Use dist/_worker.js (advanced mode): npm run build && node scripts/build-worker.mjs, zip dist CONTENTS at root. _routes.json includes /api/* only.
