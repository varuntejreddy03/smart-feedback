# Viva Preparation — Smart Feedback Collection and Analysis System

15 likely viva questions with short, honest answers, plus a 5-minute demo
script. Stack recap: **React + Vite frontend on Cloudflare Pages, API in
Pages Functions (`/api/*`), Cloudflare D1 (SQLite) database with binding
`DB`, JavaScript sentiment analysis inside the Functions.** No Python, no
Render, no separate server — one Cloudflare project on the free plan.

Demo logins: admin `<admin-email>` / `<admin-password>`,
faculty `<faculty-email>` / `<faculty-password>`.
Expected live URL: `https://smart-feedback.pages.dev` (placeholder — use
the actual `*.pages.dev` URL assigned at deploy time).

---

## 15 Viva Q&A

### 1. What problem does your project solve? A form app is enough — why AI?

Institutions collect feedback on paper, Google Forms or WhatsApp, and the
responses pile up unread in spreadsheets. Nobody reads 500 comments, so
the same complaint ("lab systems are slow", written 40 times) looks like
40 rows instead of one urgent problem, and good suggestions get lost.
The form only *collects*; the AI *understands* — it tags every comment
with sentiment, topic and priority, groups repeated issues, and produces
a dashboard and summary so management can act without manual reading.

### 2. Why Cloudflare? Why not a normal server / Render / Vercel + Supabase?

Cloudflare Pages + Pages Functions + D1 is **one project in one place**:
frontend, API and database share a domain (no CORS), HTTPS and a CDN are
included, and it runs on the free plan. Crucially for a demo, there is
**no sleeping server** — free Render services sleep and cold-start, which
can fail live in front of the examiner. Edge Functions start fast and are
fast in India. Splitting across Vercel + Supabase + Render would mean
three accounts, three failure points and cross-origin configuration for
zero benefit at mini-project scale.

### 3. Why JavaScript sentiment? Why not Python (NLTK/TextBlob/transformers)?

Python would need a second host (the API could not run inside Cloudflare
Functions), which reintroduces the sleeping-server and CORS problems.
The JS analyser runs **in-process in the same Function** that receives the
submission — under 50 ms per comment, no extra hosting, no external AI
API key, and the result is saved to D1 in the same request. It is also
fully explainable: I can show the exact word scores and rules. The
analyser is one function with a fixed output shape, so swapping it for an
ML/LLM model later does not change the UI or database — that is stated as
future work.

### 4. How does your sentiment analysis actually work?

Four steps. (1) **Pre-processing:** lowercase, strip punctuation, remove
stop words, and handle negation so "not good" flips sign instead of
counting "good" as positive. (2) **Scoring:** the AFINN lexicon  gives known words scores — *best* +3, *worst*
−3 — plus a custom college-domain list (*slow, helpful, hygiene…*).
Scores are combined and normalised to −1…+1, then labelled Positive /
Neutral / Negative with a confidence/score shown in the UI.
(3) **Keywords/topics:** frequency + TF-IDF-style scoring, mapped through
a topic dictionary to Lab / Canteen / Faculty / Hostel / Wi-Fi / Library.
(4) **Priority and spam:** negative sentiment + low rating + repeated
topic ⇒ High priority; gibberish/repeat/abuse checks flag spam, which is
excluded from averages. An auto-summary sentence is generated from the
aggregates.

### 5. What is Cloudflare D1, and why SQLite instead of MySQL/MongoDB?

D1 is Cloudflare's serverless SQL database built on SQLite, accessed from
Pages Functions through a binding (here named `DB`). There is no database
server to install, patch or keep awake; schema changes are SQL migrations
applied with Wrangler. Our data is naturally relational — users, forms,
questions, responses, answers, analysis, issues — and the dashboard is
aggregate queries (`AVG`, `COUNT`, `GROUP BY` sentiment/topic), which SQL
does directly. MongoDB would make those aggregations and joins more
awkward. SQLite's limit is high concurrent writes; at hundreds–thousands
of responses that is not a constraint, and a college-wide production
system would move to Postgres.

### 6. How is authentication done? How are passwords stored?

Custom session auth inside the Functions. On login, the submitted
password is verified against a **PBKDF2 hash** (computed with the Web
Crypto API, with a per-user salt) stored in the `users` table — plain
passwords are never stored, so even a database leak does not reveal them.
On success the server creates a session row (only a hash of the token is
stored) and sets an **httpOnly cookie**, so JavaScript in the browser
cannot read the session token (protects against XSS token theft). Every
API Function checks the session and role **server-side** — hiding a
button in the UI is never the security mechanism. `SESSION_SECRET` lives
in Pages environment variables, never in Git.

### 7. How do roles and access control work? Can a student see admin data?

Three roles — Admin, Faculty/Manager, Student — plus public QR access.
Admin manages forms, categories, users, all analytics and issue
assignment. Faculty sees only their own subject/department: the
department filter is applied **in the SQL query** in the Function, not in
the frontend, so editing the URL or calling the API directly with a
faculty cookie still cannot return another department's rows. Students
submit and view their own submissions/actions; the public can only read
an open form and insert a response. D1 itself has no public key — only
the Functions can query it — so there is no database credential in the
browser to steal. We test this with curl: no cookie and student cookie
must both be rejected on admin routes.

### 8. How do you handle anonymous feedback?

Each form has an anonymous toggle. For anonymous submissions the response
row stores `user_id = NULL` and no identifying fields — anonymity cannot
be reversed later even by the admin, because the data simply is not
there. The comment still gets full AI analysis and counts in the
dashboard. This matters because students give honest negative feedback
about faculty only when they trust it cannot be traced back.

### 9. How do you detect spam and fake entries?

Several cheap signals combined: a **gibberish ratio** check (text like
`asdfgh jkl qwerty` has almost no dictionary words), **repeated identical
text** detection, an **abusive-word list**, and **submission
rate-limiting** per form/IP so one person cannot flood the form. Flagged
entries are marked `is_spam`, excluded from averages and charts, and kept
for admin review instead of being silently deleted — so a wrongly flagged
genuine comment can be restored.

### 10. How is priority calculated? Why not just sort by rating?

Priority combines three signals: **sentiment** (how negative the comment
is), **star rating** (1–2 stars weighs more) and **repetition** (the same
topic mentioned by many people). A single 1-star rant is Medium; forty
"lab systems are slow" comments are one **High**-priority top issue.
Rating alone cannot do this — it does not tell you *what* is wrong or
whether it is one unhappy person or a systemic problem. The issue board
then tracks Open → In Progress → Resolved with an owner, and resolved
items appear on the public Actions Taken page.

### 11. What accuracy does your sentiment model achieve? How did you evaluate it?

Honestly, with a measured number rather than a claim: hand-label 100
realistic comments as Positive/Neutral/Negative, run the analyser, and
report **accuracy, precision, recall and a confusion matrix**, plus
example errors. (Fill in your actual numbers from that test before the
viva — do not quote a figure you have not measured.) Known error classes
are sarcasm ("great, lab closed again"), mixed sentiment ("faculty good
but systems slow") and Hinglish. The UI shows the score/confidence and
lets the admin correct a tag, which is the right design for a lexicon
system.

### 12. What are the limitations of your system?

Lexicon sentiment misses sarcasm, deep context and language mixing
(Telugu/Hindi/Hinglish comments are a stated future enhancement:
translate, then analyse). Topic detection depends on the dictionary, so
a brand-new issue type may land in "general" until words are added.
D1/SQLite and the free plan have daily request and row limits — far
above mini-project scale, but a real college-wide deployment would need
paid tiers and possibly Postgres. There is no ERP/LMS integration (CSV
import/export instead), no native app, and no voice feedback in v1.
Each limitation has a named upgrade path; scope was deliberately frozen
at collect → analyse → visualise → act.

### 13. How will this scale to 10,000 responses or a whole college?

The expensive work is already in the right places: analysis is O(words)
in-process at submission time (not recomputed on dashboard load), and the
dashboard runs indexed SQL aggregates in D1 rather than fetching rows to
the browser. Next steps: indexes on `form_id`, `created_at`, sentiment
and topic; pagination on the feedback explorer; caching dashboard
aggregates briefly. Cloudflare's edge also means static assets and
Functions scale without us managing servers — moving from free to paid
tiers raises the request/row limits. If write concurrency ever outgrows
SQLite, the database moves to Postgres behind the same API.

### 14. What happens if the internet / Cloudflare goes down during the demo?

The architecture minimises demo-day failure: one deployment, no sleeping
second service, and analysis in the same request as submission, so there
is no separate AI service to be down. Before the demo we verify
`/api/health` on the live `*.pages.dev` URL and run the full QR flow on a
phone. Seed data (80–120 realistic responses) means the dashboard is
meaningful even before live submissions, and we keep screenshots/a screen
recording plus the local run (`wrangler pages dev` with local D1) as a
fallback that needs no internet at all.

### 15. What is your future work?

In priority order: Telugu/Hindi feedback with translation before
analysis; voice feedback (speech-to-text → sentiment); negative-spike
alerts to admin/faculty (email/WhatsApp) when negative feedback crosses a
threshold; department/semester comparison and faculty improvement
tracking; replacing the lexicon analyser with an ML or LLM model behind
the same interface (same output shape, no UI/DB change); and a mobile app
with push notifications. The SDG link, if asked: SDG 4 (Quality
Education) and SDG 9 (Innovation).

---

## 5-Minute Demo Script

**Before you start:** live URL open in one tab (logged in as admin),
`/api/health` already verified, phone ready to scan the QR, seed data in
place so charts are not empty. Keep a local fallback ready
(`npx wrangler pages dev dist --d1 DB=smart-feedback`).

| Time | Do | Say |
|---|---|---|
| 0:00–0:30 | Show a spreadsheet-style pile of raw comments (or state it) | "Colleges collect feedback, but nobody reads 500 comments. The same complaint repeats every semester and good suggestions are lost. Our system collects, understands with AI, and tracks action." |
| 0:30–1:30 | As admin (`<admin-email>`), create/open "Lab Feedback" form; show questions, anonymous toggle, share link + **QR code** | "Admin creates a form in a minute — star questions, comment box, anonymous option — and shares it by link or QR. No student login needed." |
| 1:30–2:30 | Scan QR on phone; submit live: one negative (2 stars, "systems are slow"), one positive (5 stars, "faculty explains well, best workshop"). Invite a classmate to submit too | "Submission takes under a minute on mobile. Watch what the AI does with these two comments." |
| 2:30–3:30 | Refresh dashboard: KPI cards, sentiment donut, trend, top issues, AI summary. Open feedback explorer and point at the AI badges (Negative/Lab/High vs Positive) | "Every comment is analysed in JavaScript inside the Cloudflare Function — sentiment, topic, priority, spam check — in the same request. Forty 'systems slow' comments become one top issue, not forty rows." |
| 3:30–4:30 | Issue board: assign the lab issue, move Open → In Progress → Resolved; open **Actions Taken** page | "Issues are tracked with an owner, and resolved actions are shown back to students — that builds trust that feedback actually changes something." |
| 4:30–5:00 | Export CSV report; show accuracy slide (100-comment test, confusion matrix) and future work | "Reports export to CSV/PDF. Our sentiment accuracy on 100 hand-labelled comments is [your measured number]; known limits are sarcasm and Hinglish, with an ML/LLM upgrade path behind the same interface. Thank you — happy to take questions." |

**Demo safety checklist**

- [ ] `/api/health` returns healthy on the live `*.pages.dev` URL
- [ ] QR scan tested on a phone on mobile data (not only laptop Wi-Fi)
- [ ] Admin and faculty logins tested; faculty sees only own department
- [ ] Seed data present so the dashboard is meaningful before live input
- [ ] One spam example ready (`asdfgh jkl qwerty` → flagged, excluded)
- [ ] Local fallback running/ready + screenshots in `../screenshots/`
- [ ] Accuracy numbers measured and on the slide — no invented figures
