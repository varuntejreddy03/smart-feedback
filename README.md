# Smart Feedback Collection and Analysis Management System

> Collect feedback. Understand it with AI. Act on it with clear dashboards.

A smart web-based feedback system for colleges/institutions. Admins create
feedback forms and share them by link or QR code. Students (or the public,
via QR) submit star ratings and comments in under a minute — no login needed
for public forms. Every comment is analysed automatically in JavaScript:
sentiment, keywords, topic, priority and spam flag. The dashboard answers
"What needs fixing first?" — ranked issues, sentiment split and latest
comments — and an issue board
tracks actions from **Open → In Progress → Resolved**, with a public
**Actions Taken** page and CSV/PDF export.

This is a mini project built to **PRD v3**: one Cloudflare project, no
separate server, no Python, no Render.

**Live:** https://smart-feedback.pages.dev
(GitHub `main` auto-deploys to Cloudflare Pages; see [DEPLOY.md](DEPLOY.md)).

---

## Features

- **Role-based login** — Admin, Faculty/Manager, Student. Session cookie,
  passwords hashed in the database. Public QR forms need no login.
- **Form builder** — title, category, 1–5 star rating questions, comment
  box, anonymous toggle, open/close dates, shareable link + QR code.
- **Mobile-first public form** — one question at a time, pick tiles,
  anonymous rule at point of action, submitted state shows AI category /
  sentiment / priority plainly. Under 1 minute.
- **AI analysis on every comment (JavaScript, in-process)** — sentiment
  (Positive / Neutral / Negative + score), keywords, topic
  (Lab / Canteen / Faculty / Hostel / Wi-Fi / Library …), priority
  (High / Medium / Low) and spam flag. Spam is excluded from averages.
- **Dashboard (A — Culture Amp/Lattice summary)** — overall rating,
  theme favourability bars, heatmap by form, what-to-fix-first quotes
  and a strength, all computed from loaded responses.
- **Inbox (D — triage)** — Responses and Issues as a three-pane inbox:
  needs-attention list, detail with same-issue comments, and an AI
  analysis panel (sentiment score, topic, priority, keywords, why).
  Assign owner, mark in progress, copy a reply draft.
- **Reports (E — college/HOD report)** — navy report banner, per-form
  table (responses, avg rating, positive/negative %, open issues,
  status), tagged comments, action list, CSV export and print/PDF.
  Empty live data shows an honest empty state with a labelled
  sample-data preview.
- **Anonymous mode** — anonymous responses store no user id, so anonymity
  cannot be reversed later.
- **Spam protection** — gibberish/repeat detection, abusive-word list and
  submission rate-limiting; flagged entries are kept out of the charts.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + Vite (JavaScript) | Fast SPA; UI v2 design (warm paper `#FFFCF8`, coral `#C44321`, pill buttons, 18px rounded cards, light sidebar) |
| Hosting | Cloudflare Pages (free plan) | HTTPS, global CDN, `*.pages.dev` URL, preview deploys |
| API / backend | Cloudflare Pages Functions — `/api/*` | Same project and domain as the frontend: no CORS, no separate server to sleep or fail in the demo |
| Database | Cloudflare D1 (SQLite), binding name `DB`, database `smart-feedback` | Free tier, plain SQL, migrations with Wrangler, no DB server to maintain |
| Auth | Custom session auth in Functions | Email/password, PBKDF2 password hashing via Web Crypto, httpOnly session cookie, role stored in `users` table |
| AI / NLP | JavaScript sentiment (AFINN-style lexicon scoring) + custom analyser | Runs inside the Function in-process (< 50 ms/comment), no Python, no external AI API key |
| Charts / QR | Built into the React app | Sentiment donut, bars, trend line; form QR generated in the browser |
| Export | CSV built-in; PDF via print view | No paid service |

**Not used:** Render, Python/FastAPI, Vercel, Supabase, a separate Express
server, MongoDB. One Cloudflare project = frontend + API + database.

## Admin access

The public home's top bar has a lock icon that opens admin sign-in
(`#/admin`) with email and password only — no private link or access
key. Students use the public home / form links and need no login.

## Demo logins

Seeded demo accounts (change/remove before any real use):

| Role | Email | Password |
|---|---|---|
| Admin | `<admin-email>` | `<admin-password>` |
| Faculty | `<faculty-email>` | `<faculty-password>` |

Admin sees all forms, analytics, users and issue assignment. Faculty sees
only their own subject/department feedback and can update issue status.
Students/public submit feedback; public QR forms need no login at all.

## Run locally

Prerequisites: Node.js 18+ and npm. Wrangler is used via `npx`, so no
global install is required.

```bash
# 1. Install dependencies
npm install

# 2. Build the frontend (output: dist/)
npm run build

# 3. Apply the database migrations to the LOCAL D1 database
npx wrangler d1 migrations apply smart-feedback --local

# 4. Run Pages + Functions + local D1 together
npx wrangler pages dev dist
```

Then open the local URL Wrangler prints (typically
`http://localhost:8788`) and log in with a demo account above.

Notes:

- Step 3 must run before first use (and again whenever a new migration is
  added), otherwise API calls fail because the tables do not exist yet.
  `--local` targets the local development database only; production uses
  `--remote` (see [DEPLOY.md](DEPLOY.md)).
- `wrangler pages dev` serves the built frontend from `dist/` **and** the
  Pages Functions in `functions/` under `/api/*`, with the D1 binding
  `DB` pointing at the local `smart-feedback` database. Re-run
  `npm run build` after frontend changes (or use `npm run dev` for the
  Vite dev server while working on UI only — API calls need
  `wrangler pages dev`).
- Check the backend is up: open `http://localhost:8788/api/health` — it
  should return a healthy JSON response confirming the D1 binding works.
- For local secrets, create a `.dev.vars` file (git-ignored) with e.g.
  `SESSION_SECRET=local-dev-secret`. In production this is set as a Pages
  environment variable instead — never commit a real secret.

## Project structure

```
smart-feedback/
├── README.md                  # this file
├── DEPLOY.md                  # step-by-step Cloudflare (free) deployment
├── docs/
│   └── VIVA.md                # viva Q&A + 5-minute demo script
├── src/                       # React + Vite frontend (dashboard, forms,
│                              # feedback explorer, issues, reports,
│                              # public QR form, shared components)
├── functions/                 # Cloudflare Pages Functions (the API)
│   ├── api/                   # /api/* route handlers
│   └── _lib/                  # auth + AI (JS sentiment) helpers
├── migrations/                # D1 SQL migrations (0001_init.sql, …)
├── ui-options/                # UI design options / reference screens
├── screenshots/               # final app screenshots for report/PPT
├── wrangler.toml              # Pages config + D1 binding DB
├── package.json
└── dist/                      # build output (generated, git-ignored)
```

Database tables (D1/SQLite): `users`, `sessions`, `forms`, `questions`,
`responses`, `answers`, `analysis`, `issues`. D1 is only reachable through
the Pages Functions — there is no public database key in the browser, and
every Function checks the session and role server-side.

## API list

All routes are Cloudflare Pages Functions under `/api/*` (same domain as
the frontend).

| Method | Route | Purpose | Access |
|---|---|---|---|
| GET | `/api/health` | Health check — confirms Functions + D1 binding `DB` work | Public |
| POST | `/api/auth/login` | Log in (sets httpOnly session cookie) | Public |
| POST | `/api/auth/logout` | Log out | Logged in |
| GET | `/api/auth/me` | Current user + role | Logged in |
| POST | `/api/forms` | Create a feedback form (random link slug, e.g. `#/f/k7x2-9p4m-q8zd`) | Admin |
| POST | `/api/forms/[id]/regenerate-link` | Replace a form's link with a new random slug (old link stops working) | Admin |
| DELETE | `/api/forms/[id]` | Delete a form with its questions, responses and analysis | Admin |
| GET | `/api/forms/[slug]` | Public form data for the QR/link page | Public |
| POST | `/api/forms/[slug]/responses` | Submit ratings + comment → JS AI analysis → save to D1 | Public (rate-limited) |
| GET | `/api/dashboard?category=&from=&to=` | Aggregated stats (SQL aggregates on D1) | Admin / Faculty (scoped) |
| GET | `/api/feedback?sentiment=negative` | Filtered feedback explorer list | Admin / Faculty (scoped) |
| PATCH | `/api/issues/[id]` | Update issue status / owner | Admin / Faculty |
| GET | `/api/reports/export?format=csv` | Download report (CSV; PDF via print view) | Admin / Faculty (scoped) |

Access control is enforced **server-side in every Function**, never by
hiding UI alone: public users can only read an open form and insert a
response; faculty queries are filtered by department in SQL; admin sees
everything.

## AI module — how it works (for viva)

The "smart" part is plain JavaScript running inside the Pages
Function that receives the submission. No Python, no second server, no
external AI API key. When a response is submitted, the analyser runs in
the same request and the result is saved to D1 next to the answer:

1. **Pre-processing** — lowercase, strip punctuation, remove stop words,
   and handle negation so *"not good"* flips the score instead of counting
   "good" as positive.
2. **Sentiment** — AFINN-style lexicon scoring:
   each known word has a score (e.g. *best* +3, *worst* −3); scores are
   combined and normalised to **−1 … +1**, then labelled
   Positive / Neutral / Negative. A custom college-domain word list adds
   terms the generic lexicon misses (*slow, worst, helpful, hygiene…*).
3. **Keywords & topics** — word frequency with TF-IDF-style scoring picks
   the important words; a topic dictionary maps them to
   Lab / Canteen / Faculty / Hostel / Wi-Fi / Library, so 40 comments
   saying *"lab systems are slow"* become **one** top issue with 40
   mentions instead of 40 separate rows.
4. **Priority** — negative sentiment + low star rating + a frequently
   repeated topic ⇒ **High** priority; a lone positive comment is Low.
5. **Spam detection** — gibberish ratio (e.g. `asdfgh jkl qwerty`),
   repeated identical text, abusive-word list and submission
   rate-limiting. Flagged entries are excluded from averages and charts.
6. **Auto-summary** — a template sentence built from the aggregates,
   e.g. *"Mostly positive about teaching; main complaint: lab systems
   slow (47 mentions)."*

Examples:

| Comment | AI output |
|---|---|
| "Faculty explains well but lab systems are very slow" | Mixed/Negative (≈ −0.3) · topics: teaching (+), lab (−) · Medium |
| "Canteen food quality is worst, improve hygiene" | Negative (≈ −0.8) · topic: canteen hygiene · High if repeated |
| "Best workshop, learned a lot, thank you" | Positive (≈ +0.9) · topic: workshop · Low |
| "asdfgh jkl qwerty" | Spam flagged · excluded from charts |

**Why a JS lexicon for v1?** It runs in the same Cloudflare deployment
(zero extra hosting, nothing to sleep or time out during the demo), it is
fully explainable in viva (show the word scores, the negation rule and the
domain dictionary), and it is fast (< 50 ms per comment, in-process).
**Honest limitation:** a lexicon misses sarcasm and deep context (mixed
sentiment, Hinglish). The system therefore shows a score/confidence and
lets the admin correct a tag. **Upgrade path:** replace the analyser
function with an ML model or LLM API later, keeping the same output shape
— UI and database do not change. Evaluation plan: hand-label 100
comments and report accuracy, precision, recall and a confusion matrix
with error examples.

See [docs/VIVA.md](docs/VIVA.md) for likely viva questions with answers
and a 5-minute demo script.

## Admin controls

Sign in via the lock icon (top-right). Admins/faculty can: create, edit,
close/reopen, duplicate and delete forms; moderate responses (priority,
mark spam, delete); create/edit/assign/resolve/delete issues; export CSV
and print reports. The Settings page (admin) adds user management
(add faculty/admin, change role, remove user), change-password, data
counts, CSV export and clear-spam. Destructive actions ask for
confirmation; the last admin cannot be deleted or demoted.

## Screenshots

> Placeholder — add final screenshots before submission/report.

- Design options and reference screens: [`ui-options/`](ui-options/)
- Final app screenshots (dashboard, form builder + QR, feedback explorer,
  issue board, reports/Actions Taken, public mobile form):
  [`screenshots/`](screenshots/)

Suggested file names: `screenshots/01-dashboard.png`,
`screenshots/02-form-builder-qr.png`, `screenshots/03-feedback-explorer.png`,
`screenshots/04-issue-board.png`, `screenshots/05-reports.png`,
`screenshots/06-public-form-mobile.png`. Once added, embed them here, e.g.
`![Admin dashboard](screenshots/01-dashboard.png)`.

## Deployment

Full step-by-step (Cloudflare free plan): [DEPLOY.md](DEPLOY.md).
In short: create the D1 database `smart-feedback`, apply migrations with
`--remote`, deploy `dist/` to Pages as project `smart-feedback` with the
D1 binding `DB` and a `SESSION_SECRET` environment variable, then verify
`/api/health` and run the QR demo flow on the `*.pages.dev` URL.

## Future work

Telugu/Hindi feedback with translation before analysis · voice feedback
(speech-to-text → sentiment) · negative-spike alerts (email/WhatsApp) ·
department/semester comparison · swapping the lexicon analyser for an
ML/LLM model behind the same interface · mobile app + push notifications.
