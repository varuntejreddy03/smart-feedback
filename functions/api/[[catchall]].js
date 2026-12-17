// Smart Feedback API — Cloudflare Pages Function (single router for /api/*).
// Bindings: env.DB = D1 database (see wrangler.toml).
import { analyzeComment } from "../_lib/ai.js";
import {
  verifyPassword, getSessionUser, requireRole, parseCookies,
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
    status: r.status || "New",
  };
}

const RESPONSE_SELECT = `
  SELECT r.id, f.title AS formTitle, f.category, r.name, r.rating,
         r.comment, r.created_at AS createdAt, a.sentiment, a.score,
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

async function readBody(request) {
  try { return await request.json(); } catch { return {}; }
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
      let slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "form";
      const clash = await db.prepare(
        "SELECT COUNT(*) AS c FROM forms WHERE slug LIKE ?"
      ).bind(slug + "%").first();
      if (clash.c > 0) slug = `${slug}-${clash.c + 1}`;
      const closesAt = body.closesAt ||
        new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
      const inserted = await db.prepare(`
        INSERT INTO forms (slug, title, category, description, anonymous,
                           status, closes_at)
        VALUES (?, ?, ?, ?, ?, 'Open', ?) RETURNING *`
      ).bind(slug, title, String(body.category || "General"),
        String(body.description || ""), body.anonymous ? 1 : 0,
        closesAt).first();
      const questions = Array.isArray(body.questions) && body.questions.length
        ? body.questions
        : [{ label: "How would you rate your experience?", type: "rating" },
           { label: "Tell us more", type: "text" }];
      for (let i = 0; i < questions.length; i++) {
        await db.prepare(
          "INSERT INTO questions (form_id, label, type, sort) VALUES (?, ?, ?, ?)"
        ).bind(inserted.id, String(questions[i].label || questions[i]),
          String(questions[i].type || "text"), i).run();
      }
      return json({ form: shapeForm({ ...inserted, responses: 0, avgRating: 0 }) }, 201);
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
    if (formMatch && method === "GET") {
      const form = await db.prepare(
        FORM_SELECT + " WHERE f.slug = ? GROUP BY f.id"
      ).bind(decodeURIComponent(formMatch[1])).first();
      if (!form) return err("Form not found", 404);
      const questions = (await db.prepare(
        "SELECT id, label, type FROM questions WHERE form_id = ? ORDER BY sort, id"
      ).bind(form.id).all()).results || [];
      return json({ form: { ...shapeForm(form), questions } });
    }

    const submitMatch = path.match(/^\/api\/forms\/([^/]+)\/responses$/);
    if (submitMatch && method === "POST") {
      const form = await db.prepare("SELECT * FROM forms WHERE slug = ?")
        .bind(decodeURIComponent(submitMatch[1])).first();
      if (!form) return err("Form not found", 404);
      if (form.status !== "Open") return err("This form is closed", 403);
      const body = await readBody(request);
      const rating = Math.round(Number(body.rating));
      const comment = String(body.comment || "").trim();
      if (!(rating >= 1 && rating <= 5)) return err("Rating must be 1-5");
      if (!comment) return err("Comment is required");
      const name = form.anonymous || !String(body.name || "").trim()
        ? "Anonymous" : String(body.name).trim();

      const analysis = analyzeComment(comment, rating);
      const resp = await db.prepare(
        "INSERT INTO responses (form_id, name, rating, comment) VALUES (?, ?, ?, ?) RETURNING id"
      ).bind(form.id, name, rating, comment).first();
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
      if (!status && !owner) return err("Nothing to update");
      const updated = await db.prepare(`
        UPDATE issues SET
          status = COALESCE(?, status),
          owner = COALESCE(?, owner),
          updated_at = datetime('now')
         WHERE id = ? RETURNING id, title, topic, priority, status, owner,
               count, created_at AS createdAt`
      ).bind(status, owner, Number(issueMatch[1])).first();
      if (!updated) return err("Issue not found", 404);
      return json({ ok: true, issue: updated });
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
