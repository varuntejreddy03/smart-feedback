// Smart Feedback API — Cloudflare Pages Function (single router for /api/*).
// Bindings: env.DB = D1 database (see wrangler.toml).
import { analyzeComment } from "../_lib/ai.js";
import {
  hashPassword, verifyPassword, getSessionUser, requireRole, parseCookies,
  sessionCookie, clearSessionCookie, SESSION_COOKIE, SESSION_MAX_AGE,
} from "../_lib/auth.js";

const json = (data, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...extraHeaders },
  });
const err = (message, status = 400) => json({ error: message }, status);
const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

function shapeResponse(r) {
  let keywords = [];
  try { keywords = JSON.parse(r.keywords || "[]"); } catch { keywords = []; }
  return {
    id: r.id, formTitle: r.formTitle, category: r.category, name: r.name,
    rating: r.rating, comment: r.comment, createdAt: r.createdAt,
    sentiment: r.sentiment, score: r.score, topic: r.topic,
    keywords, priority: r.priority, spam: !!r.spam,
    answers: (() => { try { return JSON.parse(r.answers || "[]"); } catch { return []; } })(),
    status: r.status || "New",
  };
}

const RESPONSE_SELECT = `
  SELECT r.id, f.title AS formTitle, f.category, r.name, r.rating,
         r.comment, r.created_at AS createdAt, r.answers, a.sentiment, a.score,
         a.topic, a.keywords, a.priority, a.spam,
         CASE WHEN a.spam = 1 THEN 'Spam'
              WHEN a.sentiment = 'negative' THEN 'Needs Action'
              ELSE 'Reviewed' END AS status
    FROM responses r
    JOIN forms f ON f.id = r.form_id
    LEFT JOIN analysis a ON a.response_id = r.id`;

function shapeForm(f) {
  return {
    id: f.id, slug: f.slug, title: f.title, category: f.category,
    description: f.description, anonymous: !!f.anonymous, status: f.status,
    responses: f.responses || 0, avgRating: round1(f.avgRating),
    closesAt: f.closes_at,
  };
}

const FORM_SELECT = `
  SELECT f.*, COUNT(r.id) AS responses, AVG(r.rating) AS avgRating
    FROM forms f LEFT JOIN responses r ON r.form_id = f.id`;

// Form links are random, never derived from the title, so students
// cannot guess another form's link. e.g. #/f/k7x2-9p4m-q8zd
const SLUG_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o/1/l/i
function randomSlug() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const chars = [...bytes].map((b) => SLUG_ALPHABET[b % SLUG_ALPHABET.length]);
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8, 12)]
    .map((g) => g.join("")).join("-");
}
async function uniqueRandomSlug(db) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const slug = randomSlug();
    const clash = await db.prepare("SELECT id FROM forms WHERE slug = ?")
      .bind(slug).first();
    if (!clash) return slug;
  }
  throw new Error("Could not generate a unique form link");
}

async function readBody(request) {
  try { return await request.json(); } catch { return {}; }
}

const PRIORITIES = ["Low", "Medium", "High", "Urgent"];
const QUESTION_TYPES = ["rating", "stars", "scale", "yesno", "choice", "multi", "dropdown", "short", "text"];
let schemaReady = null;
// Lazy migration: live D1 predates options/required/answers columns.
function ensureSchema(db) {
  if (!schemaReady) {
    schemaReady = (async () => {
      for (const sql of [
        "ALTER TABLE questions ADD COLUMN options TEXT DEFAULT '[]'",
        "ALTER TABLE questions ADD COLUMN required INTEGER DEFAULT 1",
        "ALTER TABLE responses ADD COLUMN answers TEXT DEFAULT '[]'",
      ]) { try { await db.prepare(sql).run(); } catch { /* column exists */ } }
    })();
  }
  return schemaReady;
}
function cleanQuestion(q) {
  const type = QUESTION_TYPES.includes(q && q.type) ? q.type : "text";
  const options = ["choice", "multi", "dropdown"].includes(type) && Array.isArray(q.options)
    ? q.options.map((o) => String(o).trim().slice(0, 80)).filter(Boolean).slice(0, 12) : [];
  return { label: String((q && q.label) || q || "").trim().slice(0, 200), type,
           options, required: !(q && q.required === false) };
}
function shapeQuestion(q) {
  let options = [];
  try { options = JSON.parse(q.options || "[]"); } catch { options = []; }
  return { id: q.id, label: q.label, type: q.type, options,
           required: q.required === undefined || q.required === null ? true : !!q.required };
}

function randomSaltHex() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method;

  // --- health (works even without D1) ---
  if (path === "/api/health" && method === "GET") {
    if (!env.DB) return json({ ok: true, db: false });
    try {
      await env.DB.prepare("SELECT 1").first();
      return json({ ok: true, db: true });
    } catch {
      return json({ ok: true, db: false });
    }
  }

  if (!env.DB) return err("D1 not bound", 503);
  const db = env.DB;
  await ensureSchema(db);

  try {
    // --- auth ---
    if (path === "/api/auth/login" && method === "POST") {
      const { email, password } = await readBody(request);
      if (!email || !password) return err("Email and password required");
      const user = await db.prepare(
        "SELECT * FROM users WHERE email = ?"
      ).bind(String(email).trim().toLowerCase()).first();
      if (!user || !(await verifyPassword(String(password), user.salt, user.password_hash))) {
        return err("Invalid email or password", 401);
      }
      const token = crypto.randomUUID();
      const expires = new Date(Date.now() + SESSION_MAX_AGE * 1000)
        .toISOString().slice(0, 19).replace("T", " ");
      await db.prepare(
        "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)"
      ).bind(token, user.id, expires).run();
      return json(
        { user: { id: user.id, name: user.name, email: user.email, role: user.role } },
        200, { "Set-Cookie": sessionCookie(token, request) });
    }

    if (path === "/api/auth/me" && method === "GET") {
      const user = await getSessionUser(env, request);
      if (!user) return err("Not logged in", 401);
      return json({ user });
    }

    if (path === "/api/auth/logout" && method === "POST") {
      const token = parseCookies(request)[SESSION_COOKIE];
      if (token) {
        await db.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
      }
      return json({ ok: true }, 200,
        { "Set-Cookie": clearSessionCookie(request) });
    }

    if (path === "/api/auth/change-password" && method === "POST") {
      const sessionUser = await getSessionUser(env, request);
      if (!sessionUser) return err("Login required", 401);
      const body = await readBody(request);
      const currentPassword = String(body.currentPassword || "");
      const newPassword = String(body.newPassword || "");
      if (!currentPassword || !newPassword) {
        return err("Current and new password required");
      }
      if (newPassword.length < 6) {
        return err("New password must be at least 6 characters");
      }
      const user = await db.prepare(
        "SELECT * FROM users WHERE id = ?"
      ).bind(sessionUser.id).first();
      if (!user || !(await verifyPassword(
        currentPassword, user.salt, user.password_hash))) {
        return err("Current password is incorrect", 401);
      }
      if (newPassword === currentPassword) {
        return err("New password must be different from current password");
      }
      const salt = randomSaltHex();
      const passwordHash = await hashPassword(newPassword, salt);
      await db.prepare(
        "UPDATE users SET password_hash = ?, salt = ? WHERE id = ?"
      ).bind(passwordHash, salt, user.id).run();
      // Invalidate other sessions; keep the current token logged in.
      const token = parseCookies(request)[SESSION_COOKIE];
      await db.prepare(
        "DELETE FROM sessions WHERE user_id = ? AND token != ?"
      ).bind(user.id, token || "").run();
      return json({ ok: true });
    }

    // --- dashboard ---
    if (path === "/api/dashboard" && method === "GET") {
      const dashUser = await requireRole(env, request, ["admin", "faculty"]);
      if (!dashUser) return err("Login required", 401);
      const totals = await db.prepare(`
        SELECT COUNT(r.id) AS responses, AVG(r.rating) AS avgRating,
          SUM(CASE WHEN a.sentiment='positive' THEN 1 ELSE 0 END) AS pos,
          SUM(CASE WHEN a.sentiment='neutral'  THEN 1 ELSE 0 END) AS neu,
          SUM(CASE WHEN a.sentiment='negative' THEN 1 ELSE 0 END) AS neg
        FROM responses r LEFT JOIN analysis a ON a.response_id = r.id`
      ).first();
      const open = await db.prepare(
        "SELECT COUNT(*) AS c FROM issues WHERE status NOT IN ('Resolved','Closed')"
      ).first();
      const total = totals.responses || 0;
      const pct = (n) => (total ? Math.round(((n || 0) / total) * 100) : 0);

      const trendRows = (await db.prepare(`
        SELECT date(r.created_at) AS day, COUNT(*) AS count,
               AVG(r.rating) AS avg
          FROM responses r
         WHERE date(r.created_at) >=
               date((SELECT MAX(created_at) FROM responses), '-6 days')
         GROUP BY day ORDER BY day`).all()).results || [];
      const trend = trendRows.map((t) => ({
        label: new Date(t.day + "T00:00:00Z").toLocaleDateString("en-IN",
          { day: "numeric", month: "short", timeZone: "UTC" }),
        count: t.count, avg: round1(t.avg),
      }));

      const topIssues = (await db.prepare(`
        SELECT topic, COUNT(*) AS count, 'negative' AS sentiment
          FROM analysis WHERE sentiment = 'negative'
         GROUP BY topic ORDER BY count DESC LIMIT 5`).all()).results || [];

      const recent = ((await db.prepare(
        RESPONSE_SELECT + " ORDER BY r.created_at DESC, r.id DESC LIMIT 5"
      ).all()).results || []).map(shapeResponse);

      const top = topIssues[0];
      const aiSummary = total === 0
        ? "No feedback collected yet. Share a form link to start receiving responses."
        : `${total} responses collected with an average rating of ` +
          `${round1(totals.avgRating)}/5. ${pct(totals.pos)}% of feedback is ` +
          `positive and ${pct(totals.neg)}% is negative.` +
          (top ? ` The most raised concern is ${top.topic} ` +
            `(${top.count} negative mention${top.count > 1 ? "s" : ""}).` : "") +
          ` ${open.c} issue${open.c === 1 ? " is" : "s are"} currently open.`;

      return json({
        kpis: {
          responses: total, avgRating: round1(totals.avgRating),
          positivePct: pct(totals.pos), negativePct: pct(totals.neg),
          openIssues: open.c || 0,
        },
        sentiment: {
          positive: totals.pos || 0, neutral: totals.neu || 0,
          negative: totals.neg || 0,
        },
        trend, topIssues, aiSummary, recent,
      });
    }

    // --- forms ---
    if (path === "/api/public/forms" && method === "GET") {
      const rows = (await db.prepare(
        "SELECT slug, title, category, description, anonymous FROM forms WHERE status = 'Open' ORDER BY created_at DESC"
      ).all()).results || [];
      return json({ forms: rows.map((f) => ({ ...f, anonymous: !!f.anonymous })) });
    }

    if (path === "/api/forms" && method === "GET") {
      const formsUser = await requireRole(env, request, ["admin", "faculty"]);
      if (!formsUser) return err("Login required", 401);
      const rows = (await db.prepare(
        FORM_SELECT + " GROUP BY f.id ORDER BY f.created_at DESC"
      ).all()).results || [];
      return json({ forms: rows.map(shapeForm) });
    }

    if (path === "/api/forms" && method === "POST") {
      const user = await requireRole(env, request, ["admin", "faculty"]);
      if (!user) return err("Login required", 401);
      const body = await readBody(request);
      const title = String(body.title || "").trim();
      if (!title) return err("Title is required");
      const slug = await uniqueRandomSlug(db);
      const closesAt = body.closesAt ||
        new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
      const inserted = await db.prepare(`
        INSERT INTO forms (slug, title, category, description, anonymous,
                           status, closes_at)
        VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`
      ).bind(slug, title, String(body.category || "General"),
        String(body.description || ""), body.anonymous ? 1 : 0,
        body.status === "Closed" ? "Closed" : "Open", closesAt).first();
      const questions = Array.isArray(body.questions) && body.questions.length
        ? body.questions
        : [{ label: "How would you rate your experience?", type: "rating" },
           { label: "Tell us more", type: "text" }];
      const cleaned = questions.map(cleanQuestion).filter((x) => x.label).slice(0, 30);
      for (let i = 0; i < cleaned.length; i++) {
        await db.prepare(
          "INSERT INTO questions (form_id, label, type, sort, options, required) VALUES (?, ?, ?, ?, ?, ?)"
        ).bind(inserted.id, cleaned[i].label, cleaned[i].type, i,
          JSON.stringify(cleaned[i].options), cleaned[i].required ? 1 : 0).run();
      }
      return json({ form: { ...shapeForm({ ...inserted, responses: 0, avgRating: 0 }),
        questions: cleaned.map((x, i) => ({ id: i + 1, ...x })) } }, 201);
    }

    const regenMatch = path.match(/^\/api\/forms\/([^/]+)\/regenerate-link$/);
    if (regenMatch && method === "POST") {
      const user = await requireRole(env, request, ["admin"]);
      if (!user) return err("Admin login required", 401);
      const key = decodeURIComponent(regenMatch[1]);
      const form = /^\d+$/.test(key)
        ? await db.prepare("SELECT * FROM forms WHERE id = ?").bind(Number(key)).first()
        : await db.prepare("SELECT * FROM forms WHERE slug = ?").bind(key).first();
      if (!form) return err("Form not found", 404);
      const slug = await uniqueRandomSlug(db);
      await db.prepare("UPDATE forms SET slug = ? WHERE id = ?")
        .bind(slug, form.id).run();
      const updated = await db.prepare(
        FORM_SELECT + " WHERE f.id = ? GROUP BY f.id"
      ).bind(form.id).first();
      return json({ ok: true, form: shapeForm(updated) });
    }

    const duplicateMatch = path.match(/^\/api\/forms\/([^/]+)\/duplicate$/);
    if (duplicateMatch && method === "POST") {
      const user = await requireRole(env, request, ["admin", "faculty"]);
      if (!user) return err("Login required", 401);
      const key = decodeURIComponent(duplicateMatch[1]);
      const original = /^\d+$/.test(key)
        ? await db.prepare("SELECT * FROM forms WHERE id = ?").bind(Number(key)).first()
        : await db.prepare("SELECT * FROM forms WHERE slug = ?").bind(key).first();
      if (!original) return err("Form not found", 404);
      const slug = await uniqueRandomSlug(db);
      // Status 'Closed' so the copy does not go live accidentally.
      const inserted = await db.prepare(`
        INSERT INTO forms (slug, title, category, description, anonymous,
                           status, closes_at)
        VALUES (?, ?, ?, ?, ?, 'Closed', ?) RETURNING *`
      ).bind(slug, `${original.title} (copy)`, original.category,
        original.description, original.anonymous, original.closes_at).first();
      const questions = (await db.prepare(
        "SELECT label, type, sort, options, required FROM questions WHERE form_id = ? ORDER BY sort, id"
      ).bind(original.id).all()).results || [];
      for (const q of questions) {
        await db.prepare(
          "INSERT INTO questions (form_id, label, type, sort, options, required) VALUES (?, ?, ?, ?, ?, ?)"
        ).bind(inserted.id, q.label, q.type, q.sort, q.options || "[]",
          q.required === null || q.required === undefined ? 1 : q.required).run();
      }
      return json(
        { form: shapeForm({ ...inserted, responses: 0, avgRating: 0 }) }, 201);
    }

    const formMatch = path.match(/^\/api\/forms\/([^/]+)$/);
    if (formMatch && method === "DELETE") {
      const user = await requireRole(env, request, ["admin"]);
      if (!user) return err("Admin login required", 401);
      const key = decodeURIComponent(formMatch[1]);
      const form = /^\d+$/.test(key)
        ? await db.prepare("SELECT * FROM forms WHERE id = ?").bind(Number(key)).first()
        : await db.prepare("SELECT * FROM forms WHERE slug = ?").bind(key).first();
      if (!form) return err("Form not found", 404);
      // No ON DELETE CASCADE in schema — remove children first.
      await db.prepare(
        "DELETE FROM analysis WHERE response_id IN (SELECT id FROM responses WHERE form_id = ?)"
      ).bind(form.id).run();
      await db.prepare("DELETE FROM responses WHERE form_id = ?").bind(form.id).run();
      await db.prepare("DELETE FROM questions WHERE form_id = ?").bind(form.id).run();
      await db.prepare("DELETE FROM forms WHERE id = ?").bind(form.id).run();
      return json({ ok: true, deleted: { id: form.id, slug: form.slug, title: form.title } });
    }
    if (formMatch && method === "PATCH") {
      const user = await requireRole(env, request, ["admin", "faculty"]);
      if (!user) return err("Login required", 401);
      const body = await readBody(request);
      const has = (k) => Object.prototype.hasOwnProperty.call(body, k);
      let title = null, category = null, description = null;
      let anonymous = null, status = null;
      if (has("title")) {
        title = String(body.title || "").trim();
        if (!title) return err("Title must not be empty");
      }
      if (has("category")) {
        category = String(body.category || "").trim() || "General";
      }
      if (has("description")) description = String(body.description || "");
      if (has("anonymous")) anonymous = body.anonymous ? 1 : 0;
      if (has("status")) {
        if (!["Open", "Closed"].includes(body.status)) {
          return err("Status must be 'Open' or 'Closed'");
        }
        status = body.status;
      }
      const hasClosesAt = has("closesAt");
      const closesAt = hasClosesAt && body.closesAt
        ? String(body.closesAt) : null;
      if (title === null && category === null && description === null &&
          anonymous === null && status === null && !hasClosesAt) {
        return err("Nothing to update");
      }
      const key = decodeURIComponent(formMatch[1]);
      const existing = /^\d+$/.test(key)
        ? await db.prepare("SELECT id FROM forms WHERE id = ?").bind(Number(key)).first()
        : await db.prepare("SELECT id FROM forms WHERE slug = ?").bind(key).first();
      if (!existing) return err("Form not found", 404);
      await db.prepare(`
        UPDATE forms SET
          title = COALESCE(?, title),
          category = COALESCE(?, category),
          description = COALESCE(?, description),
          anonymous = COALESCE(?, anonymous),
          status = COALESCE(?, status),
          closes_at = CASE WHEN ? THEN ? ELSE closes_at END
         WHERE id = ?`
      ).bind(title, category, description, anonymous, status,
        hasClosesAt ? 1 : 0, closesAt, existing.id).run();
      const form = await db.prepare(
        FORM_SELECT + " WHERE f.id = ? GROUP BY f.id"
      ).bind(existing.id).first();
      return json({ ok: true, form: shapeForm(form) });
    }
    if (formMatch && method === "GET") {
      const form = await db.prepare(
        FORM_SELECT + " WHERE f.slug = ? GROUP BY f.id"
      ).bind(decodeURIComponent(formMatch[1])).first();
      if (!form) return err("Form not found", 404);
      const questions = (await db.prepare(
        "SELECT id, label, type, options, required FROM questions WHERE form_id = ? ORDER BY sort, id"
      ).bind(form.id).all()).results || [];
      return json({ form: { ...shapeForm(form), questions: questions.map(shapeQuestion) } });
    }

    const submitMatch = path.match(/^\/api\/forms\/([^/]+)\/responses$/);
    if (submitMatch && method === "POST") {
      const form = await db.prepare("SELECT * FROM forms WHERE slug = ?")
        .bind(decodeURIComponent(submitMatch[1])).first();
      if (!form) return err("Form not found", 404);
      if (form.status !== "Open") return err("This form is closed", 403);
      const body = await readBody(request);
      const answers = Array.isArray(body.answers) ? body.answers.slice(0, 30).map((a) => ({
        questionId: a.questionId ?? null, label: String(a.label || "").slice(0, 200),
        type: QUESTION_TYPES.includes(a.type) ? a.type : "text",
        value: Array.isArray(a.value) ? a.value.map((v) => String(v).slice(0, 120)).slice(0, 12)
          : typeof a.value === "number" ? a.value : String(a.value ?? "").slice(0, 1000),
      })) : [];
      let rating = Math.round(Number(body.rating));
      if (!(rating >= 1 && rating <= 5)) {
        const scores = answers.map((a) =>
          a.type === "scale" ? Math.max(1, Math.round(Number(a.value) / 2))
          : ["rating", "stars"].includes(a.type) ? Number(a.value)
          : a.type === "yesno" ? (a.value === "Yes" ? 5 : 2) : null).filter(Boolean);
        rating = scores.length ? Math.round(scores.reduce((x, y) => x + y, 0) / scores.length) : 3;
      }
      const comment = String(body.comment || "").trim() ||
        answers.map((a) => `${a.label} ${Array.isArray(a.value) ? a.value.join(", ") : a.value}`).join(". ").trim() ||
        "No comment provided";
      const name = form.anonymous || !String(body.name || "").trim()
        ? "Anonymous" : String(body.name).trim();

      const analysis = analyzeComment(comment, rating);
      const resp = await db.prepare(
        "INSERT INTO responses (form_id, name, rating, comment, answers) VALUES (?, ?, ?, ?, ?) RETURNING id"
      ).bind(form.id, name, rating, comment, JSON.stringify(answers)).first();
      await db.prepare(`
        INSERT INTO analysis (response_id, sentiment, score, topic, keywords,
                              priority, spam)
        VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(resp.id, analysis.sentiment, analysis.score, analysis.topic,
        JSON.stringify(analysis.keywords), analysis.priority,
        analysis.spam ? 1 : 0).run();

      // auto-create / bump an issue for negative or high-priority feedback
      if (!analysis.spam &&
          (analysis.sentiment === "negative" ||
           ["High", "Urgent"].includes(analysis.priority))) {
        const existing = await db.prepare(`
          SELECT * FROM issues WHERE topic = ?
            AND status NOT IN ('Resolved','Closed') ORDER BY id LIMIT 1`
        ).bind(analysis.topic).first();
        if (existing) {
          await db.prepare(`
            UPDATE issues SET count = count + 1,
              priority = CASE WHEN ? = 'Urgent' THEN 'Urgent' ELSE priority END,
              updated_at = datetime('now') WHERE id = ?`
          ).bind(analysis.priority, existing.id).run();
        } else {
          await db.prepare(`
            INSERT INTO issues (title, topic, priority, status, owner, count)
            VALUES (?, ?, ?, 'Open', 'Unassigned', 1)`
          ).bind(`${analysis.topic} complaints`, analysis.topic,
            analysis.priority === "Low" ? "Medium" : analysis.priority).run();
        }
      }
      return json({ ok: true, analysis }, 201);
    }

    // --- responses (auth) ---
    if (path === "/api/responses" && method === "GET") {
      const user = await requireRole(env, request, ["admin", "faculty"]);
      if (!user) return err("Login required", 401);
      const where = [], binds = [];
      const sentiment = url.searchParams.get("sentiment");
      const q = url.searchParams.get("q");
      const category = url.searchParams.get("category");
      if (sentiment) { where.push("a.sentiment = ?"); binds.push(sentiment); }
      if (category) { where.push("f.category = ?"); binds.push(category); }
      if (q) {
        where.push("(r.comment LIKE ? OR r.name LIKE ? OR a.topic LIKE ?)");
        binds.push(`%${q}%`, `%${q}%`, `%${q}%`);
      }
      const sql = RESPONSE_SELECT +
        (where.length ? " WHERE " + where.join(" AND ") : "") +
        " ORDER BY r.created_at DESC, r.id DESC LIMIT 200";
      const rows = (await db.prepare(sql).bind(...binds).all()).results || [];
      return json({ responses: rows.map(shapeResponse) });
    }

    if (path === "/api/admin/clear-spam" && method === "POST") {
      const user = await requireRole(env, request, ["admin"]);
      if (!user) return err("Admin login required", 401);
      const spamRows = (await db.prepare(
        "SELECT DISTINCT response_id AS id FROM analysis WHERE spam = 1"
      ).all()).results || [];
      const ids = spamRows.map((r) => r.id);
      if (ids.length) {
        await db.prepare("DELETE FROM analysis WHERE spam = 1").run();
        const placeholders = ids.map(() => "?").join(", ");
        await db.prepare(
          `DELETE FROM responses WHERE id IN (${placeholders})`
        ).bind(...ids).run();
      }
      return json({ ok: true, deleted: ids.length });
    }

    const responseMatch = path.match(/^\/api\/responses\/(\d+)$/);
    if (responseMatch && method === "PATCH") {
      const user = await requireRole(env, request, ["admin", "faculty"]);
      if (!user) return err("Login required", 401);
      const body = await readBody(request);
      const has = (k) => Object.prototype.hasOwnProperty.call(body, k);
      let spam = null, priority = null, topic = null;
      if (has("spam")) {
        if (typeof body.spam !== "boolean") return err("spam must be a boolean");
        spam = body.spam ? 1 : 0;
      }
      if (has("priority")) {
        if (!PRIORITIES.includes(body.priority)) {
          return err("Priority must be Low, Medium, High or Urgent");
        }
        priority = body.priority;
      }
      if (has("topic")) {
        topic = String(body.topic || "").trim();
        if (!topic) return err("Topic must not be empty");
      }
      if (spam === null && priority === null && topic === null) {
        return err("Nothing to update");
      }
      const id = Number(responseMatch[1]);
      const response = await db.prepare(
        "SELECT id FROM responses WHERE id = ?"
      ).bind(id).first();
      if (!response) return err("Response not found", 404);
      const analysis = await db.prepare(
        "SELECT id FROM analysis WHERE response_id = ?"
      ).bind(id).first();
      if (analysis) {
        await db.prepare(`
          UPDATE analysis SET
            spam = COALESCE(?, spam),
            priority = COALESCE(?, priority),
            topic = COALESCE(?, topic)
           WHERE response_id = ?`
        ).bind(spam, priority, topic, id).run();
      } else {
        await db.prepare(`
          INSERT INTO analysis (response_id, sentiment, score, topic,
                                keywords, priority, spam)
          VALUES (?, 'neutral', 0, ?, '[]', ?, ?)`
        ).bind(id, topic || "General", priority || "Low", spam || 0).run();
      }
      return json({ ok: true });
    }
    if (responseMatch && method === "DELETE") {
      const user = await requireRole(env, request, ["admin"]);
      if (!user) return err("Admin login required", 401);
      const id = Number(responseMatch[1]);
      const response = await db.prepare(
        "SELECT id FROM responses WHERE id = ?"
      ).bind(id).first();
      if (!response) return err("Response not found", 404);
      await db.prepare(
        "DELETE FROM analysis WHERE response_id = ?"
      ).bind(id).run();
      await db.prepare("DELETE FROM responses WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }

    // --- issues ---
    if (path === "/api/issues" && method === "GET") {
      const issuesUser = await requireRole(env, request, ["admin", "faculty"]);
      if (!issuesUser) return err("Login required", 401);
      const rows = (await db.prepare(`
        SELECT id, title, topic, priority, status, owner, count,
               created_at AS createdAt
          FROM issues
         ORDER BY CASE priority WHEN 'Urgent' THEN 0 WHEN 'High' THEN 1
                  WHEN 'Medium' THEN 2 ELSE 3 END, created_at DESC`
      ).all()).results || [];
      return json({ issues: rows });
    }

    if (path === "/api/issues" && method === "POST") {
      const user = await requireRole(env, request, ["admin", "faculty"]);
      if (!user) return err("Login required", 401);
      const body = await readBody(request);
      const title = String(body.title || "").trim();
      if (!title) return err("Title is required");
      const priority = body.priority || "Medium";
      if (!PRIORITIES.includes(priority)) {
        return err("Priority must be Low, Medium, High or Urgent");
      }
      const topic = String(body.topic || "").trim() || "General";
      const owner = String(body.owner || "").trim() || "Unassigned";
      const issue = await db.prepare(`
        INSERT INTO issues (title, topic, priority, status, owner, count)
        VALUES (?, ?, ?, 'Open', ?, 1)
        RETURNING id, title, topic, priority, status, owner, count,
                  created_at AS createdAt`
      ).bind(title, topic, priority, owner).first();
      return json({ issue }, 201);
    }

    const issueMatch = path.match(/^\/api\/issues\/(\d+)$/);
    if (issueMatch && method === "PATCH") {
      const user = await requireRole(env, request, ["admin", "faculty"]);
      if (!user) return err("Login required", 401);
      const body = await readBody(request);
      const statusMap = {
        open: "Open", in_progress: "In Progress",
        resolved: "Resolved", closed: "Closed",
        Open: "Open", "In Progress": "In Progress",
        Resolved: "Resolved", Closed: "Closed",
      };
      const status = body.status ? statusMap[body.status] : null;
      if (body.status && !status) return err("Invalid status");
      const owner = body.owner ? String(body.owner).slice(0, 80) : null;
      let priority = null, title = null;
      if (Object.prototype.hasOwnProperty.call(body, "priority")) {
        if (!PRIORITIES.includes(body.priority)) {
          return err("Priority must be Low, Medium, High or Urgent");
        }
        priority = body.priority;
      }
      if (Object.prototype.hasOwnProperty.call(body, "title")) {
        title = String(body.title || "").trim();
        if (!title) return err("Title must not be empty");
      }
      if (!status && !owner && !priority && !title) {
        return err("Nothing to update");
      }
      const updated = await db.prepare(`
        UPDATE issues SET
          status = COALESCE(?, status),
          owner = COALESCE(?, owner),
          priority = COALESCE(?, priority),
          title = COALESCE(?, title),
          updated_at = datetime('now')
         WHERE id = ? RETURNING id, title, topic, priority, status, owner,
               count, created_at AS createdAt`
      ).bind(status, owner, priority, title, Number(issueMatch[1])).first();
      if (!updated) return err("Issue not found", 404);
      return json({ ok: true, issue: updated });
    }
    if (issueMatch && method === "DELETE") {
      const user = await requireRole(env, request, ["admin"]);
      if (!user) return err("Admin login required", 401);
      const deleted = await db.prepare(
        "DELETE FROM issues WHERE id = ? RETURNING id"
      ).bind(Number(issueMatch[1])).first();
      if (!deleted) return err("Issue not found", 404);
      return json({ ok: true });
    }

    // --- users (admin only) ---
    if (path === "/api/users" && method === "GET") {
      const user = await requireRole(env, request, ["admin"]);
      if (!user) return err("Admin login required", 401);
      const rows = (await db.prepare(
        "SELECT id, name, email, role FROM users ORDER BY id"
      ).all()).results || [];
      return json({ users: rows });
    }

    if (path === "/api/users" && method === "POST") {
      const user = await requireRole(env, request, ["admin"]);
      if (!user) return err("Admin login required", 401);
      const body = await readBody(request);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const role = body.role || "faculty";
      if (!name) return err("Name is required");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return err("Valid email is required");
      }
      if (password.length < 6) {
        return err("Password must be at least 6 characters");
      }
      if (!["admin", "faculty"].includes(role)) {
        return err("Role must be 'admin' or 'faculty'");
      }
      const existing = await db.prepare(
        "SELECT id FROM users WHERE email = ?"
      ).bind(email).first();
      if (existing) return err("A user with this email already exists", 409);
      const salt = randomSaltHex();
      const passwordHash = await hashPassword(password, salt);
      let inserted;
      try {
        inserted = await db.prepare(`
          INSERT INTO users (name, email, password_hash, salt, role)
          VALUES (?, ?, ?, ?, ?) RETURNING id, name, email, role`
        ).bind(name, email, passwordHash, salt, role).first();
      } catch (e) {
        if (e && /unique/i.test(e.message || "")) {
          return err("A user with this email already exists", 409);
        }
        throw e;
      }
      return json({ user: inserted }, 201);
    }

    const userMatch = path.match(/^\/api\/users\/(\d+)$/);
    if (userMatch && method === "PATCH") {
      const user = await requireRole(env, request, ["admin"]);
      if (!user) return err("Admin login required", 401);
      const body = await readBody(request);
      const has = (k) => Object.prototype.hasOwnProperty.call(body, k);
      let name = null, role = null;
      if (has("name")) {
        name = String(body.name || "").trim();
        if (!name) return err("Name must not be empty");
      }
      if (has("role")) {
        if (!["admin", "faculty"].includes(body.role)) {
          return err("Role must be 'admin' or 'faculty'");
        }
        role = body.role;
      }
      if (name === null && role === null) return err("Nothing to update");
      const id = Number(userMatch[1]);
      const target = await db.prepare(
        "SELECT id, name, email, role FROM users WHERE id = ?"
      ).bind(id).first();
      if (!target) return err("User not found", 404);
      if (role && role !== "admin" && target.role === "admin") {
        if (id === user.id) return err("You cannot demote yourself");
        const admins = await db.prepare(
          "SELECT COUNT(*) AS c FROM users WHERE role = 'admin'"
        ).first();
        if (!admins || admins.c <= 1) {
          return err("Cannot demote the last admin");
        }
      }
      const updated = await db.prepare(`
        UPDATE users SET
          name = COALESCE(?, name),
          role = COALESCE(?, role)
         WHERE id = ? RETURNING id, name, email, role`
      ).bind(name, role, id).first();
      return json({ ok: true, user: updated });
    }
    if (userMatch && method === "DELETE") {
      const user = await requireRole(env, request, ["admin"]);
      if (!user) return err("Admin login required", 401);
      const id = Number(userMatch[1]);
      if (id === user.id) return err("You cannot delete yourself");
      const target = await db.prepare(
        "SELECT id, role FROM users WHERE id = ?"
      ).bind(id).first();
      if (!target) return err("User not found", 404);
      if (target.role === "admin") {
        const admins = await db.prepare(
          "SELECT COUNT(*) AS c FROM users WHERE role = 'admin'"
        ).first();
        if (!admins || admins.c <= 1) {
          return err("Cannot delete the last admin");
        }
      }
      await db.prepare(
        "DELETE FROM sessions WHERE user_id = ?"
      ).bind(id).run();
      await db.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }

    // --- CSV export (auth) ---
    if (path === "/api/export.csv" && method === "GET") {
      const user = await requireRole(env, request, ["admin", "faculty"]);
      if (!user) return err("Login required", 401);
      const rows = (await db.prepare(
        RESPONSE_SELECT + " ORDER BY r.created_at DESC, r.id DESC"
      ).all()).results || [];
      const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const header = ["id", "form", "category", "name", "rating", "comment",
        "created_at", "sentiment", "score", "topic", "keywords",
        "priority", "spam", "status"];
      const lines = [header.join(",")];
      for (const r of rows.map(shapeResponse)) {
        lines.push([r.id, r.formTitle, r.category, r.name, r.rating,
          r.comment, r.createdAt, r.sentiment, r.score, r.topic,
          r.keywords.join(" "), r.priority, r.spam ? 1 : 0, r.status]
          .map(esc).join(","));
      }
      return new Response(lines.join("\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="feedback-export.csv"',
        },
      });
    }

    return err("Not found", 404);
  } catch (e) {
    return err("Server error: " + (e && e.message ? e.message : "unknown"), 500);
  }
}
