import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';
import {
  demoDashboard, demoForms, demoIssues, demoResponses, analyzeLocal,
} from './demo.js';
import {
  Icon, Logo, SentimentBadge, PriorityBadge, StatusBadge,
  QrPlaceholder, EmptyState, formatDate, formatDateTime, copyText,
} from './components.jsx';

/* FeedSmart UI v5 — A+D+E competitor combo on v4 friend tokens:
   paper #FFFCF8, ink #1A1A1A, muted #6B635D, CTA #C44321, accent #F15628,
   warm borders, Inter, pill controls, 18px cards, grouped lists with
   hairline dividers, one job + one primary CTA per screen, plain copy,
   no KPI symmetry, no donut, no invented stats. */

function useHashRoute() {
  const [hash, setHash] = useState(() => window.location.hash || '#/');
  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash || '#/');
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash.replace(/^#\/?/, '');
}

export function navigate(path) {
  window.location.hash = `#/${path}`;
}

/* Animated number — counts up once on mount, instant if reduced motion. */
function CountUp({ value, decimals = 1 }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(value);
      return undefined;
    }
    let raf;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 900);
      setShown(value * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{shown.toFixed(decimals)}</>;
}

function publicLink(slug) {
  return `${window.location.origin}${window.location.pathname}#/f/${slug}`;
}

export default function App() {
  const route = useHashRoute();
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const isAdminRoute = route === 'admin' || route.startsWith('admin/');

  useEffect(() => {
    let alive = true;
    api.me()
      .then((data) => { const u = data && (data.user || data); if (alive && u && typeof u === 'object' && u.email) setUser(u); })
      .catch(() => { /* not signed in / API offline: show login */ })
      .finally(() => { if (alive) setAuthChecked(true); });
    return () => { alive = false; };
  }, []);

  if (route.startsWith('f/')) {
    return <PublicForm slug={decodeURIComponent(route.slice(2))} />;
  }

  if (!authChecked && isAdminRoute) {
    return (
      <div className="boot-screen">
        <Logo />
        <p>Loading FeedSmart…</p>
      </div>
    );
  }

  if (!user) {
    // Top-nav lock icon opens admin sign-in (email + password only).
    // Every other public route is the student home.
    if (isAdminRoute) {
      return <Login onLogin={(u) => { setUser(u); navigate('dashboard'); }} />;
    }
    return <PublicHome />;
  }

  const page = ['dashboard', 'forms', 'feedback', 'issues', 'reports', 'settings'].includes(route.split('/')[0])
    ? route.split('/')[0]
    : 'dashboard';

  return (
    <Shell
      user={user}
      page={page}
      sub={route.split('/')[1] || ''}
      onLogout={async () => {
        try { await api.logout(); } catch { /* already signed out */ }
        setUser(null);
        navigate('');
      }}
    />
  );
}

/* ----------------------------- public home ----------------------------- */

function AdminIconLink() {
  return (
    <a
      className="admin-icon-btn" href="#/admin"
      aria-label="Admin login" title="Admin login"
    >
      <Icon name="lock" size={20} />
    </a>
  );
}

function PublicHome() {
  const [forms, setForms] = useState(null);
  useEffect(() => {
    let alive = true;
    api.publicForms()
      .then((d) => { if (alive) setForms(d && Array.isArray(d.forms) ? d.forms : []); })
      .catch(() => { if (alive) setForms([]); });
    return () => { alive = false; };
  }, []);
  return (
    <div className="login-page">
      <header className="bar"><Logo /><div className="sp" /><AdminIconLink /></header>
      <main className="login-main">
        <span className="hero-chip"><i className="live-dot" aria-hidden="true" /> Student feedback · about 1 minute</span>
        <h1 className="hero-title">Share your <span className="hero-word">feedback</span></h1>
        <p className="sub">
          Pick a form below. It takes about a minute, and no login is needed.
        </p>
        {forms === null && <p className="sub">Loading forms…</p>}
        {forms !== null && forms.length === 0 && (
          <p className="sub">No forms are open right now. Please use the link or QR shared by your department.</p>
        )}
        <div className="public-forms">
          {(forms || []).map((f) => (
            <a key={f.slug} className="card public-form-card" href={`#/f/${f.slug}`}>
              <span className="public-form-cat">{f.category}</span>
              <b>{f.title}</b>
              {f.description && <p>{f.description}</p>}
              <span className="public-form-go">Start feedback <span className="go-arrow" aria-hidden="true">→</span></span>
            </a>
          ))}
        </div>
        <p className="anon">Anonymous where the form says so · about 1 minute</p>
      </main>
    </div>
  );
}

/* -------------------------------- login -------------------------------- */

function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api.login(email.trim(), password);
      if (!data || !data.user) throw new Error('API offline');
      onLogin(data.user);
    } catch (err) {
      setError(err.status === 401 || err.status === 403
        ? 'Wrong email or password.'
        : 'Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <header className="bar"><Logo /><div className="sp" /><AdminIconLink /></header>
      <main className="login-main">
        <form className="card login-card" onSubmit={submit}>
          <h2>Admin sign in</h2>
          <label className="field">
            <span>Email</span>
            <input
              type="email" value={email} required autoComplete="email"
              onChange={(e) => setEmail(e.target.value)} placeholder="Your email"
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password" value={password} required autoComplete="current-password"
              onChange={(e) => setPassword(e.target.value)} placeholder="Your password"
            />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="anon"><a href="#/">Back to student feedback</a></p>
      </main>
    </div>
  );
}

/* -------------------------------- shell -------------------------------- */

const NAV = [
  { id: 'dashboard', label: 'Overview', icon: 'dashboard' },
  { id: 'forms', label: 'Forms', icon: 'forms' },
  { id: 'feedback', label: 'Responses', icon: 'feedback' },
  { id: 'issues', label: 'Issues', icon: 'issues' },
  { id: 'reports', label: 'Reports', icon: 'reports' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

function Shell({ user, page, sub, onLogout }) {
  const [data, setData] = useState(null);
  const [demo, setDemo] = useState(false);
  const [sampleData, setSampleData] = useState(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

  const notify = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3200);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      let fellBack = false;
      const attempt = async (fn, fallback) => {
        try { return await fn(); } catch { fellBack = true; return fallback; }
      };
      const [dashboard, formsRes, responsesRes, issuesRes] = await Promise.all([
        attempt(() => api.dashboard(), demoDashboard),
        attempt(() => api.forms(), { forms: demoForms }),
        attempt(() => api.responses(), { responses: demoResponses }),
        attempt(() => api.issues(), { issues: demoIssues }),
      ]);
      if (!alive) return;
      setDemo(fellBack);
      setData({
        dashboard,
        forms: formsRes.forms || formsRes || [],
        responses: responsesRes.responses || responsesRes || [],
        issues: issuesRes.issues || issuesRes || [],
      });
    };
    load();
    return () => { alive = false; };
  }, []);

  return (
    <div className="shell">
      <header className="bar">
        <Logo />
        <nav className="top-nav" aria-label="Main">
          {NAV.map((item) => (
            <a
              key={item.id}
              href={`#/${item.id}`}
              className={page === item.id ? 'top-link active' : 'top-link'}
              aria-current={page === item.id ? 'page' : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="sp" />
        {(demo || sampleData) && <span className="badge badge-demo hide-mobile" title="Showing sample data">Sample data</span>}
        <a className="search-pill" href="#/feedback">
          <Icon name="search" size={15} /> Search responses
        </a>
        <button className="btn btn-primary bar-new" onClick={() => navigate('forms/new')}>
          <Icon name="plus" size={16} /> New<span className="hide-mobile">&nbsp;form</span>
        </button>
        <button
          className="avatar-btn" onClick={onLogout}
          title={`Sign out (${user.name || user.email || 'Admin'})`}
          aria-label="Sign out"
        >
          {(user.name || 'A').charAt(0).toUpperCase()}
        </button>
      </header>

      <main className="content">
        {!data ? (
          <div className="card pad muted" aria-label="Loading">Loading…</div>
        ) : (
          <>
            {(() => {
              const view = sampleData || data;
              const setView = sampleData ? setSampleData : setData;
              const isDemo = demo || !!sampleData;
              return (
                <>
                  {page === 'dashboard' && (
                    <Dashboard
                      data={view} demo={isDemo}
                      onSample={!sampleData ? () => setSampleData({
                        dashboard: demoDashboard, forms: demoForms,
                        responses: demoResponses, issues: demoIssues,
                      }) : null}
                    />
                  )}
                  {page === 'forms' && (
                    <Forms
                      data={view} setData={setView} demo={isDemo} notify={notify}
                      startCreate={sub === 'new'}
                    />
                  )}
                  {page === 'feedback' && <Explorer data={view} setData={setView} demo={isDemo} notify={notify} />}
                  {page === 'issues' && <IssueBoard data={view} setData={setView} demo={isDemo} notify={notify} />}
                  {page === 'reports' && <Reports data={view} demo={isDemo} notify={notify} />}
                  {page === 'settings' && (
                    <Settings
                      user={user} data={view} setData={setView}
                      demo={isDemo} notify={notify}
                    />
                  )}
                </>
              );
            })()}
          </>
        )}
      </main>

      <nav className="bottom-nav" aria-label="Main mobile">
        {NAV.map((item) => (
          <a key={item.id} href={`#/${item.id}`} className={page === item.id ? 'bottom-link active' : 'bottom-link'}>
            <Icon name={item.icon} size={21} />
            <span>{item.label}</span>
          </a>
        ))}
      </nav>

      {toast && <div className="toast" role="status"><Icon name="check" size={16} /> {toast}</div>}
    </div>
  );
}

function PageHead({ title, sub, children }) {
  return (
    <div className="title-row">
      <div>
        <h1>{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

/* ------------------------- v5 A+D+E helpers -------------------------
   A (Culture Amp/Lattice summary) for Dashboard, D (inbox triage)
   for Responses + Issues, E (college/HOD report) for Reports.
   Everything below is computed from loaded responses/forms/issues;
   no invented numbers. Empty live data shows an honest empty state
   with a labelled sample-data preview. */

const normPriority = (p) => String(p || 'low').toLowerCase().replace(/\s+/g, '_');
const normStatus = (s) => {
  const v = String(s || 'open').toLowerCase().replace(/\s+/g, '_');
  if (v === 'in_progress' || v === 'live') return v === 'live' ? 'open' : 'in_progress';
  if (v === 'resolved' || v === 'closed') return 'resolved';
  return 'open';
};
const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3, review: 4 };
const priorityRank = (p) => PRIORITY_RANK[normPriority(p)] ?? 3;

function cleanResponses(responses) {
  return (responses || []).filter((r) => !r.spam);
}
function sentimentCounts(rows) {
  return {
    positive: rows.filter((r) => r.sentiment === 'positive').length,
    neutral: rows.filter((r) => r.sentiment === 'neutral').length,
    negative: rows.filter((r) => r.sentiment === 'negative').length,
  };
}
function avgRating(rows) {
  if (!rows.length) return 0;
  return rows.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / rows.length;
}
function themeStats(responses) {
  const map = new Map();
  cleanResponses(responses).forEach((r) => {
    const topic = r.topic && r.topic !== '—' ? r.topic : 'General';
    if (!map.has(topic)) map.set(topic, []);
    map.get(topic).push(r);
  });
  return [...map.entries()]
    .map(([topic, rows]) => {
      const c = sentimentCounts(rows);
      const total = Math.max(1, rows.length);
      return {
        topic, rows, count: rows.length, ...c,
        favourability: Math.round((c.positive / total) * 100),
        avg: avgRating(rows),
      };
    })
    .sort((a, b) => b.count - a.count || a.favourability - b.favourability);
}
function formStats(data) {
  const rows = cleanResponses(data.responses);
  return (data.forms || []).map((form) => {
    const mine = rows.filter((r) => r.formTitle === form.title);
    const c = sentimentCounts(mine);
    const topics = new Set(mine.map((r) => r.topic));
    const openIssues = (data.issues || []).filter(
      (i) => normStatus(i.status) !== 'resolved' && topics.has(i.topic),
    ).length;
    return {
      form, rows: mine, count: mine.length, ...c,
      avg: mine.length ? avgRating(mine) : Number(form.avgRating) || 0,
      positivePct: mine.length ? Math.round((c.positive / mine.length) * 100) : null,
      negativePct: mine.length ? Math.round((c.negative / mine.length) * 100) : null,
      needsAction: mine.filter(
        (r) => r.sentiment === 'negative' && ['urgent', 'high'].includes(normPriority(r.priority)),
      ).length,
      openIssues,
    };
  });
}
function sortedIssues(issues) {
  return [...(issues || [])].sort(
    (a, b) => priorityRank(a.priority) - priorityRank(b.priority)
      || (b.count || 0) - (a.count || 0),
  );
}
function heatClass(value, goodAt, midAt, invert = false) {
  if (value === null || value === undefined || Number.isNaN(value)) return 'heat-none';
  if (!invert) return value >= goodAt ? 'heat-good' : value >= midAt ? 'heat-mid' : 'heat-bad';
  return value <= goodAt ? 'heat-good' : value <= midAt ? 'heat-mid' : 'heat-bad';
}

/* ------------------------------ dashboard (A) ------------------------------ */

function Dashboard({ data, demo, onSample }) {
  const rows = cleanResponses(data.responses);
  const counts = sentimentCounts(rows);
  const total = rows.length;
  const overall = avgRating(rows);
  const themes = themeStats(data.responses).slice(0, 6);
  const forms = formStats(data);
  const fixFirst = sortedIssues(data.issues)
    .filter((i) => normStatus(i.status) !== 'resolved')
    .slice(0, 3);
  const strength = [...rows]
    .filter((r) => r.sentiment === 'positive')
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.score || 0) - (a.score || 0))[0];
  const month = new Date().toLocaleDateString('en-IN', { month: 'long' });
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);

  const quoteFor = (issue) => {
    const hit = rows.find((r) => r.topic === issue.topic && r.sentiment === 'negative')
      || rows.find((r) => r.topic === issue.topic);
    return hit ? hit.comment : null;
  };

  return (
    <div className="stack">
      <PageHead
        title={`Student feedback — ${month}`}
        sub={`${total.toLocaleString('en-IN')} responses · ${data.forms.length} forms${demo ? ' · sample data' : ''}`}
      >
        <div className="form-actions no-print">
          <button className="btn btn-ghost" onClick={() => navigate('reports')}>Export report</button>
          <button className="btn btn-primary hide-mobile" onClick={() => navigate('forms/new')}>New form</button>
        </div>
      </PageHead>

      {total === 0 ? (
        <section className="card pad empty-hero">
          <h2>No feedback yet</h2>
          <p className="sub">
            Share a form link or QR with students. The summary, themes and
            heatmap will fill in from real responses — nothing is invented here.
          </p>
          <div className="form-actions" style={{ marginTop: 16 }}>
            <button className="btn btn-primary" onClick={() => navigate('forms')}>Share a form</button>
            {onSample && (
              <button className="btn btn-ghost" onClick={onSample}>View sample data</button>
            )}
          </div>
        </section>
      ) : (
        <div className="summary-grid">
          <section className="card pad" aria-label="Overall rating">
            <h2 className="panel-title">Overall rating</h2>
            <p className="overall-score"><CountUp value={overall} /><span>/5</span></p>
            <div
              className="stackbar" role="img"
              aria-label={`${counts.positive} positive, ${counts.neutral} neutral, ${counts.negative} negative`}
            >
              <i style={{ width: `${pct(counts.positive)}%`, background: '#1e9e62' }} />
              <i style={{ width: `${pct(counts.neutral)}%`, background: '#e3d5bd' }} />
              <i style={{ width: `${pct(counts.negative)}%`, background: '#d93a2b' }} />
            </div>
            <p className="sub small">
              {counts.positive} positive · {counts.neutral} neutral · {counts.negative} negative
            </p>
            <div style={{ marginTop: 14 }}>
              {forms.map(({ form, avg, count }) => (
                <div className="fact" key={form.id}>
                  <span>{form.title}</span>
                  <b>{count ? avg.toFixed(1) : '—'}</b>
                </div>
              ))}
            </div>
            {data.dashboard.aiSummary && (
              <div className="note" style={{ marginTop: 16 }}>
                <b>Summary</b>
                <p>{data.dashboard.aiSummary}</p>
              </div>
            )}
          </section>

          <section className="card pad" aria-label="Themes and heatmap">
            <h2 className="panel-title">Themes — favourability</h2>
            {themes.map((t) => (
              <div className="theme-row" key={t.topic}>
                <span className="theme-name">{t.topic}</span>
                <div className="theme-bar" role="img" aria-label={`${t.topic}: ${t.favourability} percent positive, ${t.count} mentions`}>
                  <i style={{ width: `${(t.positive / t.count) * 100}%`, background: '#1e9e62' }} />
                  <i style={{ width: `${(t.neutral / t.count) * 100}%`, background: '#e3d5bd' }} />
                  <i style={{ width: `${(t.negative / t.count) * 100}%`, background: '#d93a2b' }} />
                </div>
                <b className="theme-pct">{t.favourability}%</b>
              </div>
            ))}

            <h2 className="panel-title" style={{ marginTop: 28 }}>Heatmap by form</h2>
            <div className="heatmap" role="table" aria-label="Heatmap by form">
              <div className="heat-row heat-head" role="row">
                <span />
                <span>Rating</span>
                <span>Positive</span>
                <span>Needs action</span>
              </div>
              {forms.map(({ form, avg, count, positivePct, needsAction }) => (
                <div className="heat-row" role="row" key={form.id}>
                  <span className="heat-label">{form.title}</span>
                  <span className={`heat-cell ${count ? heatClass(avg, 3.5, 2.6) : 'heat-none'}`}>
                    {count ? avg.toFixed(1) : '—'}
                  </span>
                  <span className={`heat-cell ${heatClass(positivePct, 50, 30)}`}>
                    {positivePct === null ? '—' : `${positivePct}%`}
                  </span>
                  <span className={`heat-cell ${heatClass(needsAction, 0, 2, true)}`}>
                    {needsAction}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="card pad" aria-label="What to fix first">
            <h2 className="panel-title">What to fix first</h2>
            {fixFirst.length === 0 && (
              <p className="sub">No open issues. Repeated complaints will rank here.</p>
            )}
            {fixFirst.map((issue) => {
              const quote = quoteFor(issue);
              return (
                <div className="fix-item" key={issue.id}>
                  <p>
                    <PriorityBadge priority={normPriority(issue.priority)} />{' '}
                    <b>{issue.title}</b>
                  </p>
                  {quote && <p className="fix-quote">“{quote}”</p>}
                  <p className="sub small">
                    {issue.count} mentions · {issue.owner || 'Unassigned'} ·{' '}
                    {normStatus(issue.status).replace('_', ' ')}
                  </p>
                </div>
              );
            })}
            {strength && (
              <div className="fix-item">
                <p><span className="badge badge-positive">Strength</span> <b>{strength.topic}</b></p>
                <p className="fix-quote">“{strength.comment}”</p>
                <p className="sub small">{strength.formTitle} · {strength.rating} stars</p>
              </div>
            )}
            <button className="btn btn-ghost btn-small" style={{ marginTop: 14 }} onClick={() => navigate('feedback')}>
              Open inbox
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

/* -------------------------------- forms -------------------------------- */

// Random form link, same shape the server generates: #/f/k7x2-9p4m-q8zd
function randomSlug() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const chars = [...bytes].map((b) => alphabet[b % alphabet.length]);
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8, 12)]
    .map((g) => g.join('')).join('-');
}

const FORM_CATEGORIES = ['Academics', 'Laboratory', 'Canteen', 'Hostel', 'Events', 'Placement', 'Library', 'Transport', 'General'];
const PRIORITY_OPTIONS = ['Low', 'Medium', 'High', 'Urgent'];
// Real data uses 'Open'/'Closed'; demo data may use 'live'/'closed'.
const formIsOpen = (form) => ['open', 'live'].includes(String(form?.status || '').toLowerCase());

function Forms({ data, setData, demo, notify, startCreate }) {
  const [creating, setCreating] = useState(startCreate);
  const [qrForm, setQrForm] = useState(null);
  const [deleteForm, setDeleteForm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [busyFormId, setBusyFormId] = useState(null);
  const [regenForm, setRegenForm] = useState(null);
  const [regenerating, setRegenerating] = useState(false);

  const replaceForm = (updated) => {
    setData((prev) => ({
      ...prev,
      forms: prev.forms.map((f) => (f.id === updated.id
        ? { ...f, ...updated, responses: updated.responses ?? f.responses, avgRating: updated.avgRating ?? f.avgRating }
        : f)),
    }));
  };

  const toggleStatus = async (form) => {
    if (busyFormId !== null) return;
    const next = formIsOpen(form) ? 'Closed' : 'Open';
    setBusyFormId(form.id);
    try {
      if (demo) {
        replaceForm({ ...form, status: next });
      } else {
        const res = await api.updateForm(form.id ?? form.slug, { status: next });
        replaceForm({ ...form, ...(res.form || res), status: (res.form || res).status || next });
      }
      notify(next === 'Closed' ? `Closed “${form.title}”` : `Reopened “${form.title}”`);
    } catch {
      notify('Could not update form — try again');
    } finally {
      setBusyFormId(null);
    }
  };

  const duplicate = async (form) => {
    if (busyFormId !== null) return;
    setBusyFormId(form.id);
    try {
      let copy;
      if (demo) {
        const slug = randomSlug();
        copy = {
          ...form, id: Date.now(), slug, title: `${form.title} (copy)`,
          status: 'Closed', responses: 0, avgRating: 0,
        };
      } else {
        const res = await api.duplicateForm(form.id ?? form.slug);
        copy = { responses: 0, avgRating: 0, ...(res.form || res) };
      }
      setData((prev) => {
        const idx = prev.forms.findIndex((f) => f.id === form.id);
        const forms = [...prev.forms];
        forms.splice(idx < 0 ? 0 : idx + 1, 0, copy);
        return { ...prev, forms };
      });
      notify(`Duplicated as “${copy.title}” (closed)`);
    } catch {
      notify('Could not duplicate form — try again');
    } finally {
      setBusyFormId(null);
    }
  };

  const confirmRegen = async () => {
    if (!regenForm || regenerating) return;
    setRegenerating(true);
    try {
      let updated;
      if (demo) {
        updated = { ...regenForm, slug: randomSlug() };
      } else {
        const res = await api.regenerateLink(regenForm.id ?? regenForm.slug);
        updated = { ...regenForm, ...(res.form || res) };
      }
      replaceForm(updated);
      setRegenForm(null);
      const copied = await copyText(publicLink(updated.slug));
      notify(copied ? 'New random link copied — old link stopped' : `New link: #/f/${updated.slug}`);
    } catch {
      notify('Could not create a new link — try again');
    } finally {
      setRegenerating(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteForm || deleting) return;
    setDeleting(true);
    try {
      if (!demo) await api.deleteForm(deleteForm.id ?? deleteForm.slug);
      setData((prev) => ({
        ...prev,
        forms: prev.forms.filter((f) => f !== deleteForm && f.id !== deleteForm.id),
        responses: (prev.responses || []).filter((r) => r.formTitle !== deleteForm.title),
      }));
      notify(`Deleted “${deleteForm.title}”`);
      setDeleteForm(null);
    } catch {
      notify('Could not delete form — try again');
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => { if (startCreate) setCreating(true); }, [startCreate]);

  if (creating) {
    return (
      <CreateForm
        demo={demo}
        notify={notify}
        onCancel={() => { setCreating(false); navigate('forms'); }}
        onCreated={(form) => {
          setData((prev) => ({ ...prev, forms: [form, ...prev.forms] }));
          setCreating(false);
          navigate('forms');
          setQrForm(form);
        }}
      />
    );
  }

  return (
    <div className="stack">
      <PageHead
        title="Forms"
        sub={`${data.forms.filter(formIsOpen).length} open · students answer by link or QR, no login needed`}
      >
        <button className="btn btn-primary" onClick={() => setCreating(true)}>Create form</button>
      </PageHead>

      {data.forms.length === 0 ? (
        <div className="card"><EmptyState title="No forms yet" text="Create your first feedback form and share it by link or QR." /></div>
      ) : (
        <section className="card" aria-label="Forms list">
          {data.forms.map((form) => (
            <div className="row" key={form.id}>
              <div className="row-main">
                <h3>{form.title}</h3>
                <p>{form.description || 'Student feedback form.'}</p>
                <div className="tag-line">
                  <span className={formIsOpen(form) ? 'badge badge-positive' : 'badge badge-neutral'}>
                    {formIsOpen(form) ? 'Open' : 'Closed'}
                  </span>
                  <span className="badge badge-neutral">{form.category}</span>
                  {form.anonymous && <span className="badge badge-neutral">Anonymous</span>}
                </div>
                <p className="form-link">#/f/{form.slug}{form.closesAt ? ` · closes ${formatDate(form.closesAt)}` : ''}</p>
              </div>
              <div className="meta">
                <b>{(form.responses ?? 0).toLocaleString('en-IN')}</b>
                <span>responses{form.avgRating ? ` · ${Number(form.avgRating).toFixed(1)} of 5` : ''}</span>
                <div className="form-actions" style={{ justifyContent: 'flex-end', marginTop: 10 }}>
                  <button
                    className="btn btn-ghost btn-small"
                    onClick={async () => notify(await copyText(publicLink(form.slug)) ? 'Link copied' : 'Copy failed')}
                  >
                    Copy link
                  </button>
                  <button className="btn btn-ghost btn-small" onClick={() => setQrForm(form)}>QR</button>
                  <a className="btn btn-soft btn-small" href={`#/f/${form.slug}`} target="_blank" rel="noreferrer">
                    Open form
                  </a>
                  <button className="btn btn-ghost btn-small" onClick={() => setEditForm(form)}>
                    Edit
                  </button>
                  <button
                    className="btn btn-ghost btn-small"
                    onClick={() => toggleStatus(form)}
                    disabled={busyFormId === form.id}
                  >
                    {formIsOpen(form) ? 'Close' : 'Reopen'}
                  </button>
                  <button
                    className="btn btn-ghost btn-small"
                    onClick={() => duplicate(form)}
                    disabled={busyFormId === form.id}
                  >
                    Duplicate
                  </button>
                  <button
                    className="btn btn-ghost btn-small"
                    onClick={() => setRegenForm(form)}
                    disabled={busyFormId === form.id}
                    title="Replace with a new random link (old link stops working)"
                  >
                    New link
                  </button>
                  <button
                    className="btn btn-danger btn-small"
                    onClick={() => setDeleteForm(form)}
                    aria-label={`Delete ${form.title}`}
                  >
                    <Icon name="trash" size={15} /> Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </section>
      )}

      {editForm && (
        <EditFormModal
          form={editForm}
          demo={demo}
          notify={notify}
          onClose={() => setEditForm(null)}
          onSaved={(updated) => { replaceForm(updated); setEditForm(null); }}
        />
      )}

      {regenForm && (
        <div className="modal-backdrop" onClick={() => !regenerating && setRegenForm(null)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label={`New link for ${regenForm.title}`}>
            <h3>New random link?</h3>
            <p className="sub">
              “{regenForm.title}” gets a fresh random link and the current link
              (#/f/{regenForm.slug}) stops working immediately. Share the new
              link or QR with students after this.
            </p>
            <div className="form-actions center">
              <button className="btn btn-ghost btn-small" onClick={() => setRegenForm(null)} disabled={regenerating}>
                Cancel
              </button>
              <button className="btn btn-primary btn-small" onClick={confirmRegen} disabled={regenerating}>
                {regenerating ? 'Creating…' : 'Create new link'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteForm && (
        <div className="modal-backdrop" onClick={() => !deleting && setDeleteForm(null)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label={`Delete ${deleteForm.title}`}>
            <h3>Delete this form?</h3>
            <p className="sub">
              “{deleteForm.title}” and its {(deleteForm.responses ?? 0).toLocaleString('en-IN')} response{(deleteForm.responses ?? 0) === 1 ? '' : 's'} will be permanently deleted. The student link will stop working. This cannot be undone.
            </p>
            <div className="form-actions center">
              <button className="btn btn-ghost btn-small" onClick={() => setDeleteForm(null)} disabled={deleting}>
                Cancel
              </button>
              <button className="btn btn-danger-solid btn-small" onClick={confirmDelete} disabled={deleting}>
                <Icon name="trash" size={15} /> {deleting ? 'Deleting…' : 'Delete form'}
              </button>
            </div>
          </div>
        </div>
      )}

      {qrForm && (
        <div className="modal-backdrop" onClick={() => setQrForm(null)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`QR for ${qrForm.title}`}>
            <button className="icon-btn modal-close" onClick={() => setQrForm(null)} aria-label="Close">
              <Icon name="x" size={18} />
            </button>
            <h3>{qrForm.title}</h3>
            <p className="sub">Print and paste near the lab, canteen or classroom door.</p>
            <div className="qr-box"><QrPlaceholder value={publicLink(qrForm.slug)} size={190} /></div>
            <p className="qr-url">{publicLink(qrForm.slug)}</p>
            <p className="sub small">QR shown is a placeholder pattern — the link above is live.</p>
            <div className="form-actions center">
              <button
                className="btn btn-primary btn-small"
                onClick={async () => notify(await copyText(publicLink(qrForm.slug)) ? 'Link copied' : 'Copy failed')}
              >
                Copy link
              </button>
              <button className="btn btn-ghost btn-small" onClick={() => window.print()}>
                Print
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EditFormModal({ form, demo, notify, onClose, onSaved }) {
  const [title, setTitle] = useState(form.title || '');
  const [category, setCategory] = useState(form.category || 'General');
  const [description, setDescription] = useState(form.description || '');
  const [anonymous, setAnonymous] = useState(!!form.anonymous);
  const [closesAt, setClosesAt] = useState(form.closesAt ? String(form.closesAt).slice(0, 10) : '');
  const [status, setStatus] = useState(formIsOpen(form) ? 'Open' : 'Closed');
  const [busy, setBusy] = useState(false);
  const categories = FORM_CATEGORIES.includes(category)
    ? FORM_CATEGORIES
    : [category, ...FORM_CATEGORIES];

  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const payload = {
      title: title.trim(), category, description: description.trim(),
      anonymous, closesAt: closesAt || null, status,
    };
    try {
      if (demo) {
        onSaved({ ...form, ...payload });
      } else {
        const res = await api.updateForm(form.id ?? form.slug, payload);
        onSaved({ ...form, ...payload, ...(res.form || res) });
      }
      notify('Form updated');
    } catch {
      notify('Could not save form — try again');
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !busy && onClose()}>
      <form
        className="modal modal-left card" onSubmit={save}
        onClick={(e) => e.stopPropagation()}
        role="dialog" aria-label={`Edit ${form.title}`}
      >
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="Close">
          <Icon name="x" size={18} />
        </button>
        <h3>Edit form</h3>
        <label className="field">
          <span>Form title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <div className="grid-2-tight">
          <label className="field">
            <span>Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option>Open</option>
              <option>Closed</option>
            </select>
          </label>
        </div>
        <label className="field">
          <span>Description</span>
          <textarea rows="2" value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="field">
          <span>Closes on (optional)</span>
          <input type="date" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
        </label>
        <label className="toggle-row">
          <span>
            <strong>Anonymous responses</strong>
            <small>Do not store name or roll number</small>
          </span>
          <button
            type="button" role="switch" aria-checked={anonymous}
            className={anonymous ? 'switch on' : 'switch'}
            onClick={() => setAnonymous((v) => !v)}
          >
            <span className="switch-knob" />
          </button>
        </label>
        <div className="form-actions center">
          <button type="button" className="btn btn-ghost btn-small" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary btn-small" disabled={busy}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  );
}

const QUESTION_TYPES = [
  { value: 'rating', label: 'Rating (5 options)', hint: 'Very good → Very poor' },
  { value: 'stars', label: 'Star rating', hint: 'Tap 1–5 stars' },
  { value: 'scale', label: 'Scale 0–10', hint: 'NPS-style score' },
  { value: 'yesno', label: 'Yes / No', hint: 'Quick two-choice' },
  { value: 'choice', label: 'Single choice', hint: 'Pick one option' },
  { value: 'multi', label: 'Multiple choice', hint: 'Pick many options' },
  { value: 'dropdown', label: 'Dropdown', hint: 'Pick from a list' },
  { value: 'short', label: 'Short answer', hint: 'One line of text' },
  { value: 'text', label: 'Long comment', hint: 'Paragraph answer' },
];
const OPTION_TYPES = ['choice', 'multi', 'dropdown'];
const q = (label, type = 'rating', options = [], required = true) => ({ label, type, options, required });

const FORM_TEMPLATES = [
  { id: 'blank', name: 'Blank form', icon: '＋', category: 'General', title: '', description: '', questions: [q('How was your experience?'), q('What should we improve?', 'text')] },
  { id: 'course', name: 'Course / Faculty', icon: '🎓', category: 'Academics', title: 'Course Feedback', description: 'Teaching quality, syllabus coverage and faculty support.',
    questions: [q('How would you rate the teaching quality?'), q('Are concepts explained clearly in class?'), q('How is the pace of the syllabus?', 'choice', ['Too slow', 'Just right', 'Too fast']), q('Would you recommend this course to juniors?', 'yesno'), q('What should we improve in this course?', 'text')] },
  { id: 'lab', name: 'Lab Facilities', icon: '💻', category: 'Laboratory', title: 'Lab Facilities Feedback', description: 'Lab systems, software, equipment and lab support.',
    questions: [q('How would you rate the lab systems?'), q('Is the required software available and working?', 'yesno'), q('Which problems do you face?', 'multi', ['Slow systems', 'Software missing', 'WiFi issues', 'Damaged keyboard/mouse', 'Projector faulty', 'No issues']), q('Any lab issue we should fix first?', 'text')] },
  { id: 'canteen', name: 'Canteen', icon: '🍽️', category: 'Canteen', title: 'Canteen Feedback', description: 'Food quality, hygiene, pricing and service.',
    questions: [q('How would you rate the food quality?', 'stars'), q('How is the hygiene and seating?'), q('How are the prices?', 'choice', ['Affordable', 'Okay', 'Expensive']), q('What menu or service change do you want?', 'text')] },
  { id: 'hostel', name: 'Hostel', icon: '🏠', category: 'Hostel', title: 'Hostel Feedback', description: 'Rooms, food, water, WiFi and warden support.',
    questions: [q('How would you rate your room and cleanliness?'), q('How is the hostel food?', 'stars'), q('Which facilities need attention?', 'multi', ['Water', 'WiFi', 'Electricity', 'Bathrooms', 'Security', 'Mess food']), q('Anything else we should know?', 'text')] },
  { id: 'library', name: 'Library', icon: '📚', category: 'Library', title: 'Library Feedback', description: 'Books, seating, timings and staff support.',
    questions: [q('How would you rate book availability?'), q('Do you find a seat when you need one?', 'choice', ['Always', 'Sometimes', 'Rarely']), q('Which section do you use most?', 'dropdown', ['Textbooks', 'Reference', 'Journals', 'Digital / e-books', 'Reading hall']), q('What should the library improve?', 'text')] },
  { id: 'transport', name: 'Transport / Bus', icon: '🚌', category: 'Transport', title: 'Transport Feedback', description: 'Bus timings, routes, cleanliness and driver behaviour.',
    questions: [q('How would you rate bus punctuality?'), q('How clean and comfortable is the bus?', 'stars'), q('Your bus route', 'short', [], false), q('Any route or timing problem?', 'text')] },
  { id: 'placement', name: 'Placement / Training', icon: '💼', category: 'Placement', title: 'Placement Training Feedback', description: 'Training sessions, mock interviews and placement support.',
    questions: [q('How useful was the training?', 'scale'), q('Which sessions helped most?', 'multi', ['Aptitude', 'Coding', 'Communication', 'Mock interviews', 'Resume building']), q('Do you feel placement-ready?', 'yesno'), q('What training do you want next?', 'text')] },
  { id: 'event', name: 'Event / Workshop', icon: '🎤', category: 'Events', title: 'Event Feedback', description: 'Tell us how the event or workshop went.',
    questions: [q('Overall, how was the event?', 'stars'), q('How was the speaker / trainer?'), q('Would you attend a similar event again?', 'yesno'), q('One thing we should do better next time', 'text')] },
  { id: 'college', name: 'Overall College', icon: '🏫', category: 'General', title: 'Overall College Feedback', description: 'Your complete college experience in one form.',
    questions: [q('How likely are you to recommend this college?', 'scale'), q('Best part of the college?', 'choice', ['Faculty', 'Labs', 'Placements', 'Campus', 'Friends / clubs']), q('What needs the most improvement?', 'multi', ['Teaching', 'Labs & WiFi', 'Canteen', 'Hostel', 'Transport', 'Placements']), q('Anything else?', 'text')] },
];

function CreateForm({ demo, notify, onCancel, onCreated }) {
  const [templateId, setTemplateId] = useState('lab');
  const [title, setTitle] = useState('Computer Lab Feedback');
  const [category, setCategory] = useState('Laboratory');
  const [description, setDescription] = useState('Lab systems, software and staff support during practicals.');
  const [anonymous, setAnonymous] = useState(true);
  const [closesAt, setClosesAt] = useState('');
  const [publishLive, setPublishLive] = useState(true);
  const [questions, setQuestions] = useState(FORM_TEMPLATES[2].questions.map((x) => ({ ...x, options: [...x.options] })));
  const [busy, setBusy] = useState(false);
  const estSeconds = questions.length * 12 + 15;

  const applyTemplate = (t) => {
    setTemplateId(t.id);
    setTitle(t.title); setCategory(t.category); setDescription(t.description);
    setQuestions(t.questions.map((x) => ({ ...x, options: [...(x.options || [])] })));
    notify(`${t.name} template applied — edit anything`);
  };
  const patchQ = (i, patch) => setQuestions((qs) => qs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const moveQ = (i, dir) => setQuestions((qs) => {
    const next = [...qs]; const j = i + dir;
    if (j < 0 || j >= next.length) return qs;
    [next[i], next[j]] = [next[j], next[i]]; return next;
  });
  const addQ = (type) => setQuestions((qs) => [...qs, q('', type, OPTION_TYPES.includes(type) ? ['Option 1', 'Option 2', 'Option 3'] : [])]);
  const setClosePreset = (days) => {
    if (!days) { setClosesAt(''); return; }
    const d = new Date(Date.now() + days * 864e5);
    setClosesAt(d.toISOString().slice(0, 10));
  };

  const publish = async (e) => {
    e.preventDefault();
    const clean = questions.filter((x) => x.label.trim()).map((x) => ({
      label: x.label.trim(), type: x.type, required: x.required !== false,
      options: OPTION_TYPES.includes(x.type) ? (x.options || []).map((o) => o.trim()).filter(Boolean).slice(0, 12) : [],
    }));
    if (!clean.length) { notify('Add at least one question'); return; }
    const badChoice = clean.find((x) => OPTION_TYPES.includes(x.type) && x.options.length < 2);
    if (badChoice) { notify(`“${badChoice.label}” needs at least 2 options`); return; }
    setBusy(true);
    const payload = {
      title: title.trim(), category, description: description.trim(),
      anonymous, closesAt: closesAt || null, status: publishLive ? 'Open' : 'Closed',
      questions: clean,
    };
    let form = {
      id: Date.now(), slug: randomSlug(), ...payload, status: publishLive ? 'Open' : 'Closed', responses: 0, avgRating: 0,
      questions: clean.map((x, i) => ({ id: i + 1, ...x })),
    };
    if (!demo) {
      try {
        const res = await api.createForm(payload);
        form = { ...form, ...(res.form || res) };
      } catch {
        notify('Saved locally — server did not accept the form');
      }
    }
    setBusy(false);
    notify(publishLive ? 'Form published' : 'Saved as draft (closed)');
    onCreated(form);
  };

  return (
    <div className="stack">
      <PageHead title="Create form" sub="Start from a template or blank. One question at a time for students.">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Back</button>
      </PageHead>

      <section className="card pad">
        <div className="panel-head"><strong>Start from a template</strong><span className="sub small">Tap one — everything stays editable</span></div>
        <div className="template-grid">
          {FORM_TEMPLATES.map((t) => (
            <button key={t.id} type="button" className={templateId === t.id ? 'template-card sel' : 'template-card'} onClick={() => applyTemplate(t)}>
              <span className="template-icon" aria-hidden="true">{t.icon}</span>
              <b>{t.name}</b>
              <small>{t.questions.length} questions · {t.category}</small>
            </button>
          ))}
        </div>
      </section>

      <form className="create-grid" onSubmit={publish}>
        <section className="card pad stack-form">
          <label className="field">
            <span>Form title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g. Computer Lab Feedback" />
          </label>
          <div className="grid-2-tight">
            <label className="field">
              <span>Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {FORM_CATEGORIES.map((c) => (<option key={c}>{c}</option>))}
              </select>
            </label>
            <label className="field">
              <span>Closes on (optional)</span>
              <input type="date" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
            </label>
          </div>
          <div className="chip-row" aria-label="Close date presets">
            {[['No close date', 0], ['7 days', 7], ['14 days', 14], ['30 days', 30], ['Semester (120d)', 120]].map(([label, days]) => (
              <button key={label} type="button" className="chip-btn" onClick={() => setClosePreset(days)}>{label}</button>
            ))}
          </div>
          <label className="field">
            <span>Description</span>
            <textarea rows="2" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="One line students will see first" />
          </label>

          <div className="questions-editor">
            <div className="panel-head">
              <strong>Questions ({questions.length})</strong>
              <span className="sub small">about {Math.max(1, Math.round(estSeconds / 60))} min for students</span>
            </div>
            {questions.map((x, i) => (
              <div key={i} className="question-card">
                <div className="question-row">
                  <span className="rank rank-small">{i + 1}</span>
                  <input value={x.label} required placeholder="Question text"
                    onChange={(e) => patchQ(i, { label: e.target.value })} />
                  <select value={x.type} aria-label="Question type"
                    onChange={(e) => patchQ(i, { type: e.target.value, options: OPTION_TYPES.includes(e.target.value) && !(x.options || []).length ? ['Option 1', 'Option 2', 'Option 3'] : x.options })}>
                    {QUESTION_TYPES.map((t) => (<option key={t.value} value={t.value}>{t.label}</option>))}
                  </select>
                </div>
                {OPTION_TYPES.includes(x.type) && (
                  <label className="field options-field">
                    <span>Options — one per line</span>
                    <textarea rows={Math.min(6, Math.max(2, (x.options || []).length))}
                      value={(x.options || []).join('\n')}
                      onChange={(e) => patchQ(i, { options: e.target.value.split('\n') })}
                      placeholder={'Option 1\nOption 2\nOption 3'} />
                  </label>
                )}
                <div className="question-tools">
                  <label className="req-toggle">
                    <input type="checkbox" checked={x.required !== false}
                      onChange={(e) => patchQ(i, { required: e.target.checked })} /> Required
                  </label>
                  <span className="sub small">{QUESTION_TYPES.find((t) => t.value === x.type)?.hint}</span>
                  <span className="spacer" />
                  <button type="button" className="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => moveQ(i, -1)}>↑</button>
                  <button type="button" className="icon-btn" aria-label="Move down" disabled={i === questions.length - 1} onClick={() => moveQ(i, 1)}>↓</button>
                  <button type="button" className="icon-btn" aria-label="Duplicate question"
                    onClick={() => setQuestions((qs) => { const n = [...qs]; n.splice(i + 1, 0, { ...x, options: [...(x.options || [])] }); return n; })}>⧉</button>
                  <button type="button" className="icon-btn" aria-label="Remove question" disabled={questions.length <= 1}
                    onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))}>
                    <Icon name="x" size={15} />
                  </button>
                </div>
              </div>
            ))}
            <div className="add-q-row">
              <span className="sub small">Add question:</span>
              {QUESTION_TYPES.map((t) => (
                <button key={t.value} type="button" className="chip-btn" onClick={() => addQ(t.value)}>＋ {t.label.split(' (')[0]}</button>
              ))}
            </div>
          </div>

          <label className="toggle-row">
            <span><strong>Anonymous responses</strong><small>Do not store name or roll number</small></span>
            <button type="button" role="switch" aria-checked={anonymous}
              className={anonymous ? 'switch on' : 'switch'} onClick={() => setAnonymous((v) => !v)}>
              <span className="switch-knob" />
            </button>
          </label>
          <label className="toggle-row">
            <span><strong>{publishLive ? 'Publish live now' : 'Save as draft'}</strong>
              <small>{publishLive ? 'Students can respond immediately' : 'Form stays closed until you reopen it'}</small></span>
            <button type="button" role="switch" aria-checked={publishLive}
              className={publishLive ? 'switch on' : 'switch'} onClick={() => setPublishLive((v) => !v)}>
              <span className="switch-knob" />
            </button>
          </label>

          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? 'Saving…' : publishLive ? 'Publish form' : 'Save draft'}
          </button>
        </section>

        <aside className="card pad preview-panel">
          <p className="sub small">STUDENT PREVIEW</p>
          <h3>{title || 'Your form title'}</h3>
          <p className="sub small">{description}</p>
          <ol className="preview-questions">
            {questions.filter((x) => x.label.trim()).map((x, i) => (
              <li key={i}><b>{x.label}</b>{x.required === false ? ' (optional)' : ''}
                <small>{QUESTION_TYPES.find((t) => t.value === x.type)?.label}
                  {OPTION_TYPES.includes(x.type) ? `: ${(x.options || []).filter(Boolean).join(' · ')}` : ''}</small>
              </li>
            ))}
          </ol>
          <p className="sub small">{questions.length} questions · about {Math.max(1, Math.round(estSeconds / 60))} minute · {anonymous ? 'anonymous' : 'name shown'}</p>
          <div className="qr-box"><QrPlaceholder value="random-link" size={168} /></div>
          <p className="qr-url">#/f/••••-••••-••••</p>
          <p className="sub small">A random link is generated when you publish — copy it from the Forms list. Students cannot guess it from the title.</p>
        </aside>
      </form>
    </div>
  );
}

/* ------------------------------- inbox (D) ------------------------------- */

function whyPriority(r, mentions) {
  const bits = [`${r.rating}-star rating`];
  if (r.sentiment) bits.push(`${r.sentiment} sentiment${typeof r.score === 'number' ? ` (${r.score > 0 ? '+' : ''}${Number(r.score).toFixed(2)})` : ''}`);
  if (mentions > 1) bits.push(`${mentions} students mentioned ${String(r.topic || 'this').toLowerCase()}`);
  if (r.spam) bits.push('flagged as possible spam');
  return `${bits.join(', ')}.`;
}

function Explorer({ data, setData, demo, notify }) {
  const [q, setQ] = useState('');
  const [sentiment, setSentiment] = useState('');
  const [category, setCategory] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const categories = useMemo(
    () => [...new Set(data.responses.map((r) => r.category).filter(Boolean))],
    [data.responses],
  );

  const filtered = useMemo(() => {
    const rows = data.responses.filter((r) => {
      if (category && r.category !== category) return false;
      if (sentiment && r.sentiment !== sentiment) return false;
      if (q) {
        const hay = `${r.comment} ${r.topic} ${r.formTitle} ${(r.keywords || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      return true;
    });
    return rows.sort(
      (a, b) => priorityRank(a.priority) - priorityRank(b.priority)
        || new Date(b.createdAt) - new Date(a.createdAt),
    );
  }, [data.responses, q, sentiment, category]);

  const selected = filtered.find((r) => r.id === selectedId) || filtered[0] || null;
  const negativeCount = data.responses.filter((r) => r.sentiment === 'negative' && !r.spam).length;
  const sameTopic = selected
    ? cleanResponses(data.responses).filter((r) => r.topic === selected.topic && r.id !== selected.id)
    : [];
  const matchingIssue = selected
    ? sortedIssues(data.issues).find(
        (i) => i.topic === selected.topic && normStatus(i.status) !== 'resolved',
      )
    : null;
  const owner = matchingIssue?.owner && matchingIssue.owner !== 'Unassigned'
    ? matchingIssue.owner
    : 'IT Support';

  const actOnIssue = async (patch, message) => {
    if (!matchingIssue) {
      notify('No grouped issue for this topic yet — it will appear when complaints repeat');
      return;
    }
    setData((prev) => ({
      ...prev,
      issues: prev.issues.map((i) => (i.id === matchingIssue.id ? { ...i, ...patch } : i)),
    }));
    notify(message);
    if (!demo) {
      try { await api.updateIssue(matchingIssue.id, patch); } catch { notify('Saved locally — server update failed'); }
    }
  };

  const patchResponse = async (patch, message) => {
    if (!selected) return;
    const id = selected.id;
    setData((prev) => ({
      ...prev,
      responses: prev.responses.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
    notify(message);
    if (!demo) {
      try { await api.updateResponse(id, patch); } catch { notify('Saved locally — server update failed'); }
    }
  };

  const confirmDeleteResponse = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      if (!demo) await api.deleteResponse(deleteTarget.id);
      setData((prev) => ({
        ...prev,
        responses: prev.responses.filter((r) => r.id !== deleteTarget.id),
      }));
      if (selectedId === deleteTarget.id) setSelectedId(null);
      notify('Response deleted');
      setDeleteTarget(null);
    } catch {
      notify('Could not delete response — try again');
    } finally {
      setDeleting(false);
    }
  };

  const replyDraft = async () => {
    if (!selected) return;
    const text = `Thank you for your feedback on ${selected.formTitle}. `
      + `We have noted: "${selected.comment}" `
      + (matchingIssue
        ? `This is grouped under "${matchingIssue.title}" and assigned to ${owner}. We will update once it is resolved.`
        : 'The department will review this and update you.');
    notify(await copyText(text) ? 'Reply draft copied' : 'Copy failed');
  };

  return (
    <div className="stack">
      <PageHead
        title="Inbox"
        sub={`${filtered.length} response${filtered.length === 1 ? '' : 's'} · sorted by priority${demo ? ' · sample data' : ''}`}
      />
      <section className="card pad explorer-filters">
        <label className="search-box">
          <Icon name="search" size={16} />
          <input
            value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Search feedback…" aria-label="Search feedback"
          />
        </label>
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
        <div className="seg" role="group" aria-label="Sentiment filter">
          {[['', 'All'], ['positive', 'Positive'], ['neutral', 'Neutral'], ['negative', 'Negative']].map(([value, label]) => (
            <button
              key={value || 'all'} type="button"
              className={sentiment === value ? 'seg-btn on' : 'seg-btn'}
              onClick={() => setSentiment(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="card"><EmptyState title="No feedback matches" text="Try a different search, or share a form to collect responses." /></div>
      ) : (
        <div className="inbox-grid">
          <section className="card inbox-list" aria-label="Needs attention">
            <div className="inbox-list-head">
              <b>Needs attention</b>
              <span className="muted small">{negativeCount} negative</span>
            </div>
            {filtered.map((r) => (
              <button
                key={r.id} type="button"
                className={`inbox-item${selected && r.id === selected.id ? ' selected' : ''}${r.spam ? ' row-spam' : ''}`}
                onClick={(e) => { setSelectedId(r.id); if (window.innerWidth < 760) setTimeout(() => document.querySelector('.inbox-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }}
                aria-current={selected && r.id === selected.id ? 'true' : undefined}
              >
                <span className="tag-line" style={{ marginTop: 0 }}>
                  <PriorityBadge priority={normPriority(r.priority)} />
                  {r.topic && r.topic !== '—' && <span className="badge badge-neutral">{r.topic}</span>}
                  {r.sentiment === 'positive' && <SentimentBadge sentiment="positive" />}
                </span>
                <span className="inbox-item-text">{r.comment}</span>
                <span className="inbox-item-meta">
                  {r.name || 'Anonymous'} · {r.rating} star{r.rating === 1 ? '' : 's'} · {r.formTitle}
                </span>
              </button>
            ))}
          </section>

          {selected && (
            <section className="card pad inbox-detail" aria-label="Feedback detail">
              <div className="tag-line" style={{ marginTop: 0 }}>
                <PriorityBadge priority={normPriority(selected.priority)} />
                {matchingIssue && <span className="badge badge-neutral">Issue: {matchingIssue.title}</span>}
                <SentimentBadge sentiment={selected.sentiment} spam={selected.spam} />
              </div>
              <h2 className="inbox-quote">“{selected.comment}”</h2>
              <p className="sub">
                {selected.name || 'Anonymous'} rated {selected.formTitle} {selected.rating} out of 5
                {' · '}{formatDateTime(selected.createdAt)}.
                {sameTopic.length > 0
                  ? ` ${sameTopic.length} more student${sameTopic.length === 1 ? '' : 's'} reported the same topic, so this is grouped for action.`
                  : ' No other student has reported this topic yet.'}
              </p>
              <div className="form-actions" style={{ marginTop: 18 }}>
                <button
                  className="btn btn-ink"
                  onClick={() => actOnIssue({ owner }, `Assigned to ${owner}`)}
                >
                  Assign to {owner}
                </button>
                <button
                  className="btn btn-ghost"
                  onClick={() => actOnIssue({ status: 'in_progress' }, 'Marked in progress')}
                >
                  Mark in progress
                </button>
                <button className="btn btn-ghost" onClick={replyDraft}>Reply</button>
              </div>

              <div className="detail-controls">
                <label className="inline-field">
                  <span>Priority</span>
                  <select
                    className="inline-select"
                    value={normPriority(selected.priority).replace(/^./, (c) => c.toUpperCase())}
                    onChange={(e) => patchResponse({ priority: e.target.value }, `Priority set to ${e.target.value}`)}
                    aria-label="Response priority"
                  >
                    {!PRIORITY_OPTIONS.includes(normPriority(selected.priority).replace(/^./, (c) => c.toUpperCase())) && (
                      <option>{normPriority(selected.priority).replace(/^./, (c) => c.toUpperCase())}</option>
                    )}
                    {PRIORITY_OPTIONS.map((p) => <option key={p}>{p}</option>)}
                  </select>
                </label>
                <button
                  className="btn btn-ghost btn-small"
                  onClick={() => patchResponse(
                    { spam: !selected.spam },
                    selected.spam ? 'Marked as not spam' : 'Marked as spam',
                  )}
                >
                  {selected.spam ? 'Not spam' : 'Mark spam'}
                </button>
                <button
                  className="btn btn-danger btn-small"
                  onClick={() => setDeleteTarget(selected)}
                >
                  <Icon name="trash" size={15} /> Delete response
                </button>
              </div>

              {sameTopic.length > 0 && (
                <>
                  <h3 className="panel-title" style={{ marginTop: 28 }}>Same issue, other students</h3>
                  {sameTopic.slice(0, 4).map((r) => (
                    <button key={r.id} type="button" className="same-row" onClick={() => setSelectedId(r.id)}>
                      <span>“{r.comment}”</span>
                      <b>{r.rating}★</b>
                    </button>
                  ))}
                </>
              )}
            </section>
          )}

          {selected && (
            <aside className="card pad inbox-ai" aria-label="AI analysis">
              <h2 className="panel-title">AI analysis</h2>
              <p className="ai-label">Result</p>
              <div className="fact">
                <span>Sentiment</span>
                <SentimentBadge sentiment={selected.sentiment} score={typeof selected.score === 'number' ? selected.score : undefined} spam={selected.spam} />
              </div>
              <div className="fact"><span>Topic</span><b>{selected.topic || 'General'}</b></div>
              <div className="fact"><span>Priority</span><b>{normPriority(selected.priority).replace(/^./, (c) => c.toUpperCase())}</b></div>
              <div className="fact"><span>Spam</span><b>{selected.spam ? 'Yes — flagged' : 'No'}</b></div>
              {selected.keywords && selected.keywords.length > 0 && (
                <>
                  <p className="ai-label" style={{ marginTop: 18 }}>Keywords</p>
                  <div className="tag-line">
                    {selected.keywords.map((k) => <span className="badge badge-neutral" key={k}>{k}</span>)}
                  </div>
                </>
              )}
              <p className="ai-label" style={{ marginTop: 18 }}>
                Why {normPriority(selected.priority)}?
              </p>
              <p className="sub small">{whyPriority(selected, sameTopic.length + 1)}</p>
            </aside>
          )}
        </div>
      )}

      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => !deleting && setDeleteTarget(null)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label="Delete response">
            <h3>Delete this response?</h3>
            <p className="sub">
              “{deleteTarget.comment}” will be permanently deleted. This cannot be undone.
            </p>
            <div className="form-actions center">
              <button className="btn btn-ghost btn-small" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                Cancel
              </button>
              <button className="btn btn-danger-solid btn-small" onClick={confirmDeleteResponse} disabled={deleting}>
                <Icon name="trash" size={15} /> {deleting ? 'Deleting…' : 'Delete response'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ issues inbox (D) ------------------------------ */

const OWNER_OPTIONS = ['IT Support', 'Network Team', 'Canteen Manager', 'Lab Admin', 'HOD Office', 'Maintenance', 'Warden', 'Unassigned'];

function IssueBoard({ data, setData, demo, notify }) {
  const [filter, setFilter] = useState('open');
  const [selectedId, setSelectedId] = useState(null);
  const [ownerPick, setOwnerPick] = useState('');
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const counts = {
    open: data.issues.filter((i) => normStatus(i.status) === 'open').length,
    in_progress: data.issues.filter((i) => normStatus(i.status) === 'in_progress').length,
    resolved: data.issues.filter((i) => normStatus(i.status) === 'resolved').length,
  };
  const visible = sortedIssues(data.issues).filter((i) => normStatus(i.status) === filter);
  const selected = visible.find((i) => i.id === selectedId) || visible[0] || null;
  const related = selected
    ? cleanResponses(data.responses).filter((r) => r.topic === selected.topic)
    : [];

  const patchIssue = async (issue, patch, message) => {
    setData((prev) => ({
      ...prev,
      issues: prev.issues.map((i) => (i.id === issue.id ? { ...i, ...patch } : i)),
    }));
    notify(message);
    if (!demo) {
      try { await api.updateIssue(issue.id, patch); } catch { notify('Saved locally — server update failed'); }
    }
  };

  const confirmDeleteIssue = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      if (!demo) await api.deleteIssue(deleteTarget.id);
      setData((prev) => ({
        ...prev,
        issues: prev.issues.filter((i) => i.id !== deleteTarget.id),
      }));
      if (selectedId === deleteTarget.id) setSelectedId(null);
      notify('Issue deleted');
      setDeleteTarget(null);
    } catch {
      notify('Could not delete issue — try again');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="stack">
      <PageHead
        title="Issues"
        sub={`${counts.open + counts.in_progress} still open · repeated complaints, grouped by topic`}
      >
        <div className="form-actions">
        <div className="seg" role="group" aria-label="Issue status">
          {[['open', `Open · ${counts.open}`], ['in_progress', `In progress · ${counts.in_progress}`], ['resolved', `Resolved · ${counts.resolved}`]].map(([value, label]) => (
            <button
              key={value} type="button"
              className={filter === value ? 'seg-btn on' : 'seg-btn'}
              onClick={() => { setFilter(value); setSelectedId(null); }}
            >
              {label}
            </button>
          ))}
        </div>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>
          <Icon name="plus" size={16} /> New issue
        </button>
        </div>
      </PageHead>

      {data.issues.length === 0 ? (
        <div className="card"><EmptyState title="No issues yet" text="When students repeat the same complaint, it groups into an issue here." /></div>
      ) : visible.length === 0 ? (
        <div className="card"><EmptyState title="Nothing here" text={`No ${filter.replace('_', ' ')} issues right now.`} /></div>
      ) : (
        <div className="inbox-grid">
          <section className="card inbox-list" aria-label="Issues list">
            <div className="inbox-list-head">
              <b>{filter.replace('_', ' ').replace(/^./, (c) => c.toUpperCase())}</b>
              <span className="muted small">{visible.length} issue{visible.length === 1 ? '' : 's'}</span>
            </div>
            {visible.map((issue) => (
              <button
                key={issue.id} type="button"
                className={`inbox-item${selected && issue.id === selected.id ? ' selected' : ''}`}
                onClick={() => { setSelectedId(issue.id); setOwnerPick(''); if (window.innerWidth < 760) setTimeout(() => document.querySelector('.inbox-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }}
              >
                <span className="tag-line" style={{ marginTop: 0 }}>
                  <PriorityBadge priority={normPriority(issue.priority)} />
                  <span className="badge badge-neutral">{issue.topic}</span>
                </span>
                <span className="inbox-item-text"><b>{issue.title}</b></span>
                <span className="inbox-item-meta">
                  {issue.count} mentions · {issue.owner || 'Unassigned'}
                </span>
              </button>
            ))}
          </section>

          {selected && (
            <section className="card pad inbox-detail" aria-label="Issue detail">
              <div className="tag-line" style={{ marginTop: 0 }}>
                <PriorityBadge priority={normPriority(selected.priority)} />
                <StatusBadge status={normStatus(selected.status)} />
                <span className="badge badge-neutral">{selected.topic}</span>
              </div>
              <h2 className="inbox-quote">{selected.title}</h2>
              <p className="sub">
                {selected.count} student mention{selected.count === 1 ? '' : 's'}
                {selected.note ? ` · ${selected.note}` : ''}
                {' · '}owner: {selected.owner || 'Unassigned'}
              </p>
              <div className="form-actions" style={{ marginTop: 18 }}>
                {normStatus(selected.status) === 'open' && (
                  <button className="btn btn-ink" onClick={() => patchIssue(selected, { status: 'in_progress' }, 'Marked in progress')}>
                    Mark in progress
                  </button>
                )}
                {normStatus(selected.status) === 'in_progress' && (
                  <>
                    <button className="btn btn-ink" onClick={() => patchIssue(selected, { status: 'resolved' }, 'Issue resolved')}>
                      Resolve
                    </button>
                    <button className="btn btn-ghost" onClick={() => patchIssue(selected, { status: 'open' }, 'Reopened')}>
                      Reopen
                    </button>
                  </>
                )}
                {normStatus(selected.status) === 'resolved' && (
                  <button className="btn btn-ghost" onClick={() => patchIssue(selected, { status: 'in_progress' }, 'Reopened')}>
                    Reopen
                  </button>
                )}
              </div>

              <h3 className="panel-title" style={{ marginTop: 28 }}>Student comments</h3>
              {related.length === 0 && <p className="sub">No loaded comments for this topic.</p>}
              {related.slice(0, 5).map((r) => (
                <div className="same-row" key={r.id}>
                  <span>“{r.comment}”</span>
                  <b>{r.rating}★</b>
                </div>
              ))}
            </section>
          )}

          {selected && (
            <aside className="card pad inbox-ai" aria-label="Issue action panel">
              <h2 className="panel-title">Action</h2>
              <label className="field">
                <span>Priority</span>
                <select
                  value={normPriority(selected.priority).replace(/^./, (c) => c.toUpperCase())}
                  onChange={(e) => patchIssue(selected, { priority: e.target.value }, `Priority set to ${e.target.value}`)}
                  aria-label="Issue priority"
                >
                  {!PRIORITY_OPTIONS.includes(normPriority(selected.priority).replace(/^./, (c) => c.toUpperCase())) && (
                    <option>{normPriority(selected.priority).replace(/^./, (c) => c.toUpperCase())}</option>
                  )}
                  {PRIORITY_OPTIONS.map((p) => <option key={p}>{p}</option>)}
                </select>
              </label>
              <div className="fact"><span>Mentions</span><b>{selected.count}</b></div>
              <div className="fact"><span>Status</span><b>{normStatus(selected.status).replace('_', ' ')}</b></div>
              <div className="fact"><span>Owner</span><b>{selected.owner || 'Unassigned'}</b></div>
              <label className="field" style={{ marginTop: 18 }}>
                <span>Assign to</span>
                <select value={ownerPick} onChange={(e) => setOwnerPick(e.target.value)}>
                  <option value="">Choose owner…</option>
                  {OWNER_OPTIONS.map((o) => <option key={o}>{o}</option>)}
                </select>
              </label>
              <button
                className="btn btn-primary btn-block" style={{ marginTop: 12 }}
                disabled={!ownerPick}
                onClick={() => patchIssue(selected, { owner: ownerPick }, `Assigned to ${ownerPick}`)}
              >
                Assign
              </button>
              <button
                className="btn btn-danger btn-block" style={{ marginTop: 10 }}
                onClick={() => setDeleteTarget(selected)}
              >
                <Icon name="trash" size={15} /> Delete issue
              </button>
              <p className="sub small" style={{ marginTop: 14 }}>
                Resolved issues appear in the report action list, so students
                can see feedback leads to change.
              </p>
            </aside>
          )}
        </div>
      )}

      {creating && (
        <NewIssueModal
          demo={demo}
          notify={notify}
          onClose={() => setCreating(false)}
          onCreated={(issue) => {
            setData((prev) => ({ ...prev, issues: [issue, ...prev.issues] }));
            setCreating(false);
            setFilter('open');
            setSelectedId(issue.id);
          }}
        />
      )}

      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => !deleting && setDeleteTarget(null)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label="Delete issue">
            <h3>Delete this issue?</h3>
            <p className="sub">
              “{deleteTarget.title}” will be permanently deleted. Student responses stay. This cannot be undone.
            </p>
            <div className="form-actions center">
              <button className="btn btn-ghost btn-small" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                Cancel
              </button>
              <button className="btn btn-danger-solid btn-small" onClick={confirmDeleteIssue} disabled={deleting}>
                <Icon name="trash" size={15} /> {deleting ? 'Deleting…' : 'Delete issue'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function NewIssueModal({ demo, notify, onClose, onCreated }) {
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [owner, setOwner] = useState('Unassigned');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const payload = { title: title.trim(), topic: topic.trim(), priority, owner };
    try {
      let issue = { id: Date.now(), ...payload, status: 'open', count: 0 };
      if (!demo) {
        const res = await api.createIssue(payload);
        issue = { count: 0, status: 'open', ...issue, ...(res.issue || res) };
      }
      notify('Issue created');
      onCreated(issue);
    } catch {
      notify('Could not create issue — try again');
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !busy && onClose()}>
      <form
        className="modal modal-left card" onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        role="dialog" aria-label="New issue"
      >
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="Close">
          <Icon name="x" size={18} />
        </button>
        <h3>New issue</h3>
        <label className="field">
          <span>Title</span>
          <input
            value={title} onChange={(e) => setTitle(e.target.value)} required
            placeholder="e.g. Lab systems slow in row 3"
          />
        </label>
        <label className="field">
          <span>Topic</span>
          <input
            value={topic} onChange={(e) => setTopic(e.target.value)} required
            placeholder="e.g. Lab systems"
          />
        </label>
        <div className="grid-2-tight">
          <label className="field">
            <span>Priority</span>
            <select value={priority} onChange={(e) => setPriority(e.target.value)}>
              {PRIORITY_OPTIONS.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Owner</span>
            <select value={owner} onChange={(e) => setOwner(e.target.value)}>
              {OWNER_OPTIONS.map((o) => <option key={o}>{o}</option>)}
            </select>
          </label>
        </div>
        <div className="form-actions center">
          <button type="button" className="btn btn-ghost btn-small" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary btn-small" disabled={busy}>
            {busy ? 'Creating…' : 'Create issue'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------- settings -------------------------------- */

const ROLE_OPTIONS = ['admin', 'faculty'];

function Settings({ user, data, setData, demo, notify }) {
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
  const spamCount = (data.responses || []).filter((r) => r.spam).length;

  // change password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwDone, setPwDone] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  // users
  const [users, setUsers] = useState(null);
  const [usersError, setUsersError] = useState('');
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'faculty' });
  const [addError, setAddError] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // data
  const [exporting, setExporting] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (demo || !isAdmin) return undefined;
    let alive = true;
    api.users()
      .then((res) => { if (alive) setUsers(res.users || res || []); })
      .catch(() => { if (alive) setUsersError('Could not load users — try again later.'); });
    return () => { alive = false; };
  }, [demo, isAdmin]);

  const isSelf = (u) => (user?.id != null && u.id != null && String(u.id) === String(user.id))
    || (!!user?.email && !!u.email && u.email.toLowerCase() === user.email.toLowerCase());

  const changePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    setPwDone('');
    if (newPassword.length < 6) { setPwError('New password must be at least 6 characters.'); return; }
    if (newPassword !== confirmPassword) { setPwError('New passwords do not match.'); return; }
    setPwBusy(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwDone('Password changed.');
      notify('Password changed');
    } catch (err) {
      setPwError(err.status === 401 || err.status === 403
        ? 'Current password is wrong.'
        : 'Could not change password — try again.');
    } finally {
      setPwBusy(false);
    }
  };

  const addUser = async (e) => {
    e.preventDefault();
    setAddError('');
    if (newUser.password.length < 6) { setAddError('Password must be at least 6 characters.'); return; }
    setAddBusy(true);
    try {
      const res = await api.createUser({
        name: newUser.name.trim(), email: newUser.email.trim(),
        password: newUser.password, role: newUser.role,
      });
      const created = res.user || res;
      if (created && created.id != null) {
        setUsers((prev) => [...(prev || []), created]);
      } else {
        const list = await api.users();
        setUsers(list.users || list || []);
      }
      setNewUser({ name: '', email: '', password: '', role: 'faculty' });
      notify('User added');
    } catch (err) {
      setAddError(err.status === 409
        ? 'A user with this email already exists.'
        : 'Could not add user — try again.');
    } finally {
      setAddBusy(false);
    }
  };

  const changeRole = async (target, role) => {
    const previous = target.role;
    setUsers((prev) => (prev || []).map((u) => (u.id === target.id ? { ...u, role } : u)));
    try {
      await api.updateUser(target.id, { role });
      notify(`${target.name || target.email} is now ${role}`);
    } catch {
      setUsers((prev) => (prev || []).map((u) => (u.id === target.id ? { ...u, role: previous } : u)));
      notify('Could not change role — the last admin cannot be demoted');
    }
  };

  const confirmDeleteUser = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await api.deleteUser(deleteTarget.id);
      setUsers((prev) => (prev || []).filter((u) => u.id !== deleteTarget.id));
      notify('User deleted');
      setDeleteTarget(null);
    } catch {
      notify('Could not delete user — try again');
    } finally {
      setDeleting(false);
    }
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      if (!demo) {
        const blob = await api.exportCsv();
        downloadBlob(blob, 'feedsmart-feedback.csv');
        notify('CSV exported');
        return;
      }
      throw new Error('demo');
    } catch {
      const header = 'id,form,category,name,rating,comment,sentiment,score,topic,priority,spam,created_at';
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = (data.responses || []).map((r) => [
        r.id, r.formTitle, r.category, r.name, r.rating, r.comment,
        r.sentiment, r.score, r.topic, r.priority, r.spam ? 'yes' : 'no', r.createdAt,
      ].map(esc).join(','));
      downloadBlob(new Blob([[header, ...lines].join('\n')], { type: 'text/csv' }), 'feedsmart-feedback.csv');
      notify(demo ? 'CSV exported (sample data)' : 'CSV exported from loaded data');
    } finally {
      setExporting(false);
    }
  };

  const confirmClearSpam = async () => {
    if (clearing) return;
    setClearing(true);
    try {
      const res = await api.clearSpam();
      const deleted = typeof res?.deleted === 'number' ? res.deleted : spamCount;
      setData((prev) => ({
        ...prev,
        responses: (prev.responses || []).filter((r) => !r.spam),
      }));
      notify(`Cleared ${deleted} spam response${deleted === 1 ? '' : 's'}`);
      setClearOpen(false);
    } catch {
      notify('Could not clear spam — try again');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="stack settings-wrap">
      <PageHead title="Settings" sub="Your account, users and data" />

      {demo && (
        <div className="note">
          <b>Sample data mode.</b>
          <p>Settings need a live login — sign in with a real account to change your password, manage users or clear spam.</p>
        </div>
      )}

      <section className="card pad" aria-label="My account">
        <h2 className="panel-title">My account</h2>
        <div className="fact"><span>Name</span><b>{user?.name || '—'}</b></div>
        <div className="fact"><span>Email</span><b>{user?.email || '—'}</b></div>
        <div className="fact"><span>Role</span><b>{user?.role || '—'}</b></div>

        <form className="stack-form" style={{ marginTop: 18 }} onSubmit={changePassword}>
          <h3>Change password</h3>
          <label className="field">
            <span>Current password</span>
            <input
              type="password" value={currentPassword} required disabled={demo}
              autoComplete="current-password"
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </label>
          <div className="grid-2-tight">
            <label className="field">
              <span>New password</span>
              <input
                type="password" value={newPassword} required disabled={demo}
                autoComplete="new-password"
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Confirm new password</span>
              <input
                type="password" value={confirmPassword} required disabled={demo}
                autoComplete="new-password"
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </label>
          </div>
          {pwError && <p className="form-error" role="alert">{pwError}</p>}
          {pwDone && <p className="form-success" role="status">{pwDone}</p>}
          <div className="form-actions">
            <button className="btn btn-primary" type="submit" disabled={demo || pwBusy}>
              {pwBusy ? 'Changing…' : 'Change password'}
            </button>
          </div>
        </form>
      </section>

      <section className="card pad" aria-label="Users">
        <h2 className="panel-title">Users</h2>
        {!isAdmin ? (
          <p className="sub">Only admins can manage users. Ask an admin if someone needs access.</p>
        ) : demo ? (
          <p className="sub">User management needs a live login.</p>
        ) : (
          <>
            {usersError && <p className="form-error" role="alert">{usersError}</p>}
            {users === null && !usersError && <p className="sub">Loading users…</p>}
            {users !== null && users.length === 0 && <p className="sub">No users yet.</p>}
            {users !== null && users.map((u) => (
              <div className="user-row" key={u.id ?? u.email}>
                <div className="user-main">
                  <b>{u.name || '—'}</b>
                  {isSelf(u) && <span className="badge badge-neutral" style={{ marginLeft: 8 }}>You</span>}
                  <p className="sub small">{u.email}</p>
                </div>
                <div className="form-actions user-actions">
                  <select
                    className="inline-select"
                    value={u.role || 'faculty'}
                    disabled={isSelf(u)}
                    title={isSelf(u) ? 'You cannot change your own role' : undefined}
                    onChange={(e) => changeRole(u, e.target.value)}
                    aria-label={`Role for ${u.name || u.email}`}
                  >
                    {!ROLE_OPTIONS.includes(u.role) && u.role && <option value={u.role}>{u.role}</option>}
                    {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  {!isSelf(u) && (
                    <button
                      className="btn btn-danger btn-small"
                      onClick={() => setDeleteTarget(u)}
                      aria-label={`Delete ${u.name || u.email}`}
                    >
                      <Icon name="trash" size={15} /> Delete
                    </button>
                  )}
                </div>
              </div>
            ))}

            <form className="stack-form" style={{ marginTop: 20 }} onSubmit={addUser}>
              <h3>Add user</h3>
              <div className="grid-2-tight">
                <label className="field">
                  <span>Name</span>
                  <input
                    value={newUser.name} required
                    onChange={(e) => setNewUser((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Priya Sharma"
                  />
                </label>
                <label className="field">
                  <span>Email</span>
                  <input
                    type="email" value={newUser.email} required
                    onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))}
                    placeholder="name@college.edu"
                  />
                </label>
                <label className="field">
                  <span>Password</span>
                  <input
                    type="password" value={newUser.password} required
                    autoComplete="new-password"
                    onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))}
                  />
                </label>
                <label className="field">
                  <span>Role</span>
                  <select
                    value={newUser.role}
                    onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value }))}
                  >
                    {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </label>
              </div>
              {addError && <p className="form-error" role="alert">{addError}</p>}
              <div className="form-actions">
                <button className="btn btn-primary" type="submit" disabled={addBusy}>
                  {addBusy ? 'Adding…' : 'Add user'}
                </button>
              </div>
            </form>
          </>
        )}
      </section>

      <section className="card pad" aria-label="Data">
        <h2 className="panel-title">Data</h2>
        <div className="fact"><span>Forms</span><b>{(data.forms || []).length}</b></div>
        <div className="fact"><span>Responses</span><b>{(data.responses || []).length}</b></div>
        <div className="fact"><span>Issues</span><b>{(data.issues || []).length}</b></div>
        <div className="fact"><span>Spam responses</span><b>{spamCount}</b></div>
        <div className="form-actions" style={{ marginTop: 16 }}>
          <button className="btn btn-ghost" onClick={exportCsv} disabled={exporting}>
            <Icon name="download" size={16} /> {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
          <button
            className="btn btn-danger"
            onClick={() => setClearOpen(true)}
            disabled={demo || spamCount === 0}
            title={demo ? 'Needs a live login' : undefined}
          >
            <Icon name="trash" size={15} /> Clear spam ({spamCount})
          </button>
        </div>
      </section>

      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => !deleting && setDeleteTarget(null)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label="Delete user">
            <h3>Delete this user?</h3>
            <p className="sub">
              {deleteTarget.name || deleteTarget.email} ({deleteTarget.email}) will lose access immediately. This cannot be undone.
            </p>
            <div className="form-actions center">
              <button className="btn btn-ghost btn-small" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                Cancel
              </button>
              <button className="btn btn-danger-solid btn-small" onClick={confirmDeleteUser} disabled={deleting}>
                <Icon name="trash" size={15} /> {deleting ? 'Deleting…' : 'Delete user'}
              </button>
            </div>
          </div>
        </div>
      )}

      {clearOpen && (
        <div className="modal-backdrop" onClick={() => !clearing && setClearOpen(false)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label="Clear spam">
            <h3>Clear spam?</h3>
            <p className="sub">
              {spamCount} spam response{spamCount === 1 ? '' : 's'} will be permanently deleted. This cannot be undone.
            </p>
            <div className="form-actions center">
              <button className="btn btn-ghost btn-small" onClick={() => setClearOpen(false)} disabled={clearing}>
                Cancel
              </button>
              <button className="btn btn-danger-solid btn-small" onClick={confirmClearSpam} disabled={clearing}>
                <Icon name="trash" size={15} /> {clearing ? 'Clearing…' : `Clear ${spamCount} spam`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------- reports (E) -------------------------------- */

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function Reports({ data, demo, notify }) {
  const [exporting, setExporting] = useState(false);
  const rows = cleanResponses(data.responses);
  const overall = avgRating(rows);
  const forms = formStats(data);
  const actions = sortedIssues(data.issues).slice(0, 6);
  const tagged = [
    ...rows
      .filter((r) => r.sentiment === 'negative')
      .sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || (a.score || 0) - (b.score || 0))
      .slice(0, 2),
    ...rows
      .filter((r) => r.sentiment === 'positive')
      .sort((a, b) => (b.score || 0) - (a.score || 0))
      .slice(0, 1),
  ];
  const monthYear = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const withData = forms.filter((f) => f.count > 0);
  const lowest = [...withData].sort((a, b) => a.avg - b.avg)[0];
  const highest = [...withData].sort((a, b) => b.avg - a.avg)[0];

  const statusFor = (f) => {
    if (!f.count) return ['No data', 'status-none'];
    if (f.avg < 2.5 || (f.negativePct ?? 0) >= 60) return ['Action needed', 'status-action'];
    if (f.avg >= 4) return ['Good', 'status-good'];
    return ['Watch', 'status-watch'];
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      if (!demo) {
        const blob = await api.exportCsv();
        downloadBlob(blob, 'feedsmart-feedback.csv');
        notify('CSV exported');
        return;
      }
      throw new Error('demo');
    } catch {
      const header = 'id,form,category,name,rating,comment,sentiment,score,topic,priority,spam,created_at';
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = data.responses.map((r) => [
        r.id, r.formTitle, r.category, r.name, r.rating, r.comment,
        r.sentiment, r.score, r.topic, r.priority, r.spam ? 'yes' : 'no', r.createdAt,
      ].map(esc).join(','));
      downloadBlob(new Blob([[header, ...lines].join('\n')], { type: 'text/csv' }), 'feedsmart-feedback.csv');
      notify(demo ? 'CSV exported (sample data)' : 'CSV exported from loaded data');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="stack print-area">
      <section className="report-banner">
        <div>
          <h1>Student Feedback Report</h1>
          <p>{monthYear}{demo ? ' · Sample data' : ''} · For HOD / Principal review</p>
        </div>
        <div className="form-actions no-print">
          <button className="btn btn-ghost" onClick={exportCsv} disabled={exporting}>
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
          <button className="btn btn-light" onClick={() => window.print()}>Download PDF</button>
        </div>
      </section>

      <section className="card report-table-wrap" aria-label="Report by form">
        <table className="report-table">
          <thead>
            <tr>
              <th>Form / Department</th>
              <th>Responses</th>
              <th>Avg rating</th>
              <th>Positive</th>
              <th>Negative</th>
              <th>Open issues</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {forms.map((f) => {
              const [label, cls] = statusFor(f);
              return (
                <tr key={f.form.id}>
                  <td>
                    <b>{f.form.title}</b>
                    <span className="report-cat">{f.form.category}</span>
                  </td>
                  <td data-label="Responses">{f.count.toLocaleString('en-IN')}</td>
                  <td data-label="Avg rating">
                    <span className={`heat-cell ${f.count ? heatClass(f.avg, 3.5, 2.6) : 'heat-none'}`}>
                      {f.count ? `${f.avg.toFixed(1)} / 5` : '—'}
                    </span>
                  </td>
                  <td data-label="Positive">{f.positivePct === null ? '—' : `${f.positivePct}%`}</td>
                  <td data-label="Negative">{f.negativePct === null ? '—' : `${f.negativePct}%`}</td>
                  <td data-label="Open issues">{f.openIssues}</td>
                  <td data-label="Status"><span className={cls}>{label}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="sub" style={{ padding: '0 18px 18px' }}>
            No responses yet — collect feedback through a form link or QR and
            this report will fill in.
          </p>
        )}
      </section>

      <div className="report-grid">
        <section>
          <h2 className="sec">Tagged comments</h2>
          {tagged.length === 0 && <p className="sub">No comments yet.</p>}
          {tagged.map((r) => {
            const issue = data.issues.find((i) => i.topic === r.topic);
            return (
              <div
                key={r.id}
                className={`tagged ${r.sentiment === 'positive' ? 'tagged-pos' : 'tagged-neg'}`}
              >
                <p>“{r.comment}”</p>
                <p className="sub small">
                  Tag: {r.topic} · {normPriority(r.priority).replace(/^./, (c) => c.toUpperCase())}
                  {issue?.owner ? ` · ${issue.owner}` : ''}
                </p>
              </div>
            );
          })}
          {data.dashboard.aiSummary && (
            <div className="note" style={{ marginTop: 18 }}>
              <b>Summary</b>
              <p>{data.dashboard.aiSummary}</p>
              <button
                className="btn btn-ghost btn-small no-print" style={{ marginTop: 10 }}
                onClick={async () => notify(await copyText(data.dashboard.aiSummary || '') ? 'Summary copied' : 'Copy failed')}
              >
                Copy summary
              </button>
            </div>
          )}
        </section>

        <section>
          <h2 className="sec">Action list</h2>
          <div className="card pad">
            {actions.length === 0 && <p className="sub">No actions yet. Grouped issues will list here.</p>}
            {actions.map((issue) => (
              <div className="fact" key={issue.id}>
                <span style={{ color: 'var(--ink)' }}>{issue.title}</span>
                {normStatus(issue.status) === 'resolved'
                  ? <span className="badge badge-positive">Resolved</span>
                  : normStatus(issue.status) === 'in_progress'
                    ? <span className="badge badge-priority-medium">In progress</span>
                    : <PriorityBadge priority={normPriority(issue.priority)} />}
              </div>
            ))}
          </div>
          {lowest && highest && lowest.form.id !== highest.form.id && (
            <p className="sub" style={{ marginTop: 14 }}>
              Compared with college average {overall.toFixed(1)} / 5,{' '}
              {lowest.form.title} is {(overall - lowest.avg).toFixed(1)} below and{' '}
              {highest.form.title} is {(highest.avg - overall).toFixed(1)} above.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

/* ----------------------------- public form -----------------------------
   One question at a time. Rating = pick tiles (selected = grey fill +
   orange tick). Last step = comment + anonymous rule at point of action.
   Submitted state shows AI category/sentiment/priority plainly. */

const RATING_OPTIONS = [
  { value: 5, label: 'Very good' },
  { value: 4, label: 'Good' },
  { value: 3, label: 'Okay' },
  { value: 2, label: 'Difficult' },
  { value: 1, label: 'Very poor' },
];

function PublicForm({ slug }) {
  const [form, setForm] = useState(null);
  const [demo, setDemo] = useState(false);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [name, setName] = useState('');
  const [anonymous, setAnonymous] = useState(true);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let alive = true;
    api.form(slug)
      .then((res) => { if (alive) setForm(res.form || res); })
      .catch((err) => {
        if (!alive) return;
        const sample = demoForms.find((f) => f.slug === slug);
        if (sample && err.status !== 404) {
          setDemo(true);
          setForm(sample);
        } else {
          setNotFound(true);
        }
      });
    return () => { alive = false; };
  }, [slug]);

  useEffect(() => { if (form) setAnonymous(form.anonymous !== false); }, [form]);

  if (notFound) {
    return (
      <div className="boot-screen">
        <Logo />
        <h1 style={{ fontSize: 22 }}>This link is not valid</h1>
        <p className="sub">The form link may have been changed. Please use the latest link or QR shared by your department.</p>
        <a className="btn btn-primary" href="#/">See open forms</a>
      </div>
    );
  }
  if (!form) {
    return (<div className="boot-screen"><Logo /><p>Loading form…</p></div>);
  }

  const questions = (form.questions && form.questions.length
    ? form.questions
    : [{ id: 1, label: 'How was your experience?', type: 'rating' },
       { id: 2, label: 'What should we improve?', type: 'text' }]
  ).map((x, i) => ({ ...x, id: x.id ?? i + 1, options: Array.isArray(x.options) ? x.options : [] }));
  const totalSteps = questions.length;
  const current = questions[Math.min(step, totalSteps - 1)];
  const isLast = step >= totalSteps - 1;
  const value = answers[current.id];
  const hasValue = Array.isArray(value) ? value.length > 0 : value !== undefined && value !== '' && value !== null;
  const canContinue = current.required === false || hasValue;

  const setAnswer = (v) => { setAnswers((prev) => ({ ...prev, [current.id]: v })); setError(''); };
  const toggleMulti = (opt) => {
    const cur = Array.isArray(value) ? value : [];
    setAnswer(cur.includes(opt) ? cur.filter((o) => o !== opt) : [...cur, opt]);
  };

  const ratingOf = (x, v) => {
    if (x.type === 'rating' || x.type === 'stars') return Number(v) || null;
    if (x.type === 'scale') return Math.max(1, Math.round((Number(v) / 10) * 5)) || null;
    if (x.type === 'yesno') return v === 'Yes' ? 5 : v === 'No' ? 2 : null;
    return null;
  };
  const rated = questions.map((x) => ratingOf(x, answers[x.id])).filter(Boolean);
  const overall = rated.length ? Math.round(rated.reduce((a, b) => a + b, 0) / rated.length) : 3;

  const submit = async () => {
    if (!canContinue) { setError('Please answer this question first.'); return; }
    setError(''); setBusy(true);
    const answerList = questions.map((x) => ({
      questionId: x.id, label: x.label, type: x.type, value: answers[x.id] ?? null,
    })).filter((a) => a.value !== null && a.value !== '' && !(Array.isArray(a.value) && !a.value.length));
    const textBits = answerList
      .filter((a) => ['text', 'short', 'choice', 'multi', 'dropdown', 'yesno'].includes(a.type))
      .map((a) => `${a.label} ${Array.isArray(a.value) ? a.value.join(', ') : a.value}`);
    const payload = {
      name: anonymous ? null : name.trim() || null,
      rating: overall,
      comment: textBits.join('. ').trim() || 'No comment provided',
      answers: answerList,
    };
    try {
      if (demo) throw new Error('demo');
      const res = await api.submitResponse(slug, payload);
      setResult(res.analysis || analyzeLocal(payload.comment, overall));
    } catch {
      setResult(analyzeLocal(payload.comment, overall));
    } finally { setBusy(false); window.scrollTo({ top: 0 }); }
  };

  const reset = () => { setResult(null); setAnswers({}); setName(''); setStep(0); setError(''); };

  if (result) {
    return (
      <div className="public-page">
        <header className="ph-bar"><span className="back" aria-hidden="true">×</span><b>{form.title}</b></header>
        <main className="ph-main">
          <div className="seal-wrap" aria-hidden="true">
            <div className="seal">✓</div>
            {Array.from({ length: 14 }, (_, i) => (<i key={i} className="confetti" style={{ '--i': i }} />))}
          </div>
          <h1>Feedback sent</h1>
          <p className="sub">Thank you. The department can now see this in its list.</p>
          <div className="card pad" style={{ marginTop: 24 }}>
            <div className="fact"><span>Category</span><b>{result.topic || 'General'}</b></div>
            <div className="fact"><span>Sentiment</span>
              <b>{result.spam ? 'Flagged for review' : (result.sentiment || '—').replace(/^./, (c) => c.toUpperCase())}</b></div>
            <div className="fact"><span>Priority</span>
              <b>{(result.priority || '—').replace(/^./, (c) => c.toUpperCase())}</b></div>
            <div className="fact"><span>Your name</span><b>{anonymous ? 'Not attached' : (name.trim() || 'Not attached')}</b></div>
          </div>
          <div className="note"><b>What happens next?</b>
            <p>Similar responses are grouped together, so repeated problems move up the list.</p></div>
          {result.spam && <p className="form-error">This looked like spam, so it is flagged for review instead of being counted.</p>}
          <div className="bottom">
            <button className="btn btn-ghost btn-block btn-large" onClick={reset}>Done</button>
            <p className="anon"><a href="#/admin">Admin sign in</a></p>
          </div>
        </main>
      </div>
    );
  }

  const pickBtn = (label, selected, onClick) => (
    <button key={label} type="button" role="radio" aria-checked={selected}
      className={selected ? 'pick sel' : 'pick'} onClick={onClick}>
      {label}{selected && <span className="tick" aria-hidden="true">✓</span>}
    </button>
  );

  return (
    <div className="public-page">
      <header className="ph-bar">
        {step > 0
          ? <button className="back" onClick={() => setStep(step - 1)} aria-label="Back">←</button>
          : <span className="back" aria-hidden="true">←</span>}
        <b>{form.title}</b>
        <span className="ph-step">Step {step + 1} of {totalSteps}</span>
      </header>
      <main className="ph-main">
        <div className="progress" aria-hidden="true">
          {Array.from({ length: totalSteps }, (_, i) => (<i key={i} className={i <= step ? 'on' : ''} />))}
        </div>
        {String(form.status || '').toLowerCase() === 'closed' && step === 0 && (
          <p className="form-error" style={{ marginBottom: 16 }}>This form is closed. You can still preview it below.</p>
        )}
        <div className="step-anim" key={step}>
          <h1>{current.label}{current.required === false ? ' (optional)' : ''}</h1>
          <p className="sub">
            {current.type === 'multi' ? 'Pick all that apply.' :
             current.type === 'text' ? 'In your own words. One clear sentence is enough.' :
             current.type === 'short' ? 'Short answer, one line.' :
             'Pick the closest answer.'}
          </p>

          {current.type === 'rating' && (
            <div role="radiogroup" aria-label={current.label}>
              {RATING_OPTIONS.map((opt) => pickBtn(opt.label, value === opt.value, () => setAnswer(opt.value)))}
            </div>
          )}
          {current.type === 'stars' && (
            <div className="star-row" role="radiogroup" aria-label={current.label}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} stars`}
                  className={value >= n ? 'star-btn on' : 'star-btn'} onClick={() => setAnswer(n)}>★</button>
              ))}
              <span className="sub">{value ? `${value} / 5` : 'Tap a star'}</span>
            </div>
          )}
          {current.type === 'scale' && (
            <div>
              <div className="scale-row" role="radiogroup" aria-label={current.label}>
                {Array.from({ length: 11 }, (_, n) => (
                  <button key={n} type="button" role="radio" aria-checked={value === n}
                    className={value === n ? 'scale-btn sel' : 'scale-btn'} onClick={() => setAnswer(n)}>{n}</button>
                ))}
              </div>
              <div className="scale-ends"><span>Not at all</span><span>Very likely</span></div>
            </div>
          )}
          {current.type === 'yesno' && (
            <div role="radiogroup" aria-label={current.label}>
              {['Yes', 'No'].map((opt) => pickBtn(opt, value === opt, () => setAnswer(opt)))}
            </div>
          )}
          {current.type === 'choice' && (
            <div role="radiogroup" aria-label={current.label}>
              {(current.options.length ? current.options : ['Option 1', 'Option 2']).map((opt) =>
                pickBtn(opt, value === opt, () => setAnswer(opt)))}
            </div>
          )}
          {current.type === 'multi' && (
            <div>
              {(current.options.length ? current.options : ['Option 1', 'Option 2']).map((opt) => {
                const selected = Array.isArray(value) && value.includes(opt);
                return (
                  <button key={opt} type="button" aria-pressed={selected}
                    className={selected ? 'pick sel' : 'pick'} onClick={() => toggleMulti(opt)}>
                    {opt}{selected && <span className="tick" aria-hidden="true">✓</span>}
                  </button>
                );
              })}
            </div>
          )}
          {current.type === 'dropdown' && (
            <label className="field"><span>Choose one</span>
              <select value={value || ''} onChange={(e) => setAnswer(e.target.value)}>
                <option value="">Select…</option>
                {(current.options.length ? current.options : ['Option 1', 'Option 2']).map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </label>
          )}
          {current.type === 'short' && (
            <label className="field"><span>Your answer</span>
              <input value={value || ''} onChange={(e) => setAnswer(e.target.value)} placeholder="Type here" />
            </label>
          )}
          {(current.type === 'text' || !['rating','stars','scale','yesno','choice','multi','dropdown','short'].includes(current.type)) && (
            <textarea className="comment-input" rows="4" value={value || ''}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Write your feedback here" aria-label={current.label} />
          )}

          {isLast && (
            <>
              <label className="toggle-row" style={{ marginTop: 18 }}>
                <span><strong>Submit anonymously</strong>
                  <small>{anonymous ? 'No name or roll number is collected' : 'Your name will be shown with the feedback'}</small></span>
                <button type="button" role="switch" aria-checked={anonymous}
                  className={anonymous ? 'switch on' : 'switch'} onClick={() => setAnonymous((v) => !v)}>
                  <span className="switch-knob" />
                </button>
              </label>
              {!anonymous && (
                <label className="field" style={{ marginTop: 14 }}><span>Your name</span>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya S." />
                </label>
              )}
            </>
          )}
          {error && <p className="form-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="bottom">
            {isLast ? (
              <button className="btn btn-primary btn-block btn-large" disabled={busy || !canContinue} onClick={submit}>
                {busy ? 'Sending…' : 'Send feedback'}
              </button>
            ) : (
              <button className="btn btn-primary btn-block btn-large" disabled={!canContinue}
                onClick={() => setStep(step + 1)}>Continue</button>
            )}
            <p className="anon">Anonymous · {totalSteps} questions{demo ? ' · sample data' : ''}</p>
          </div>
        </div>
      </main>
    </div>
  );
}
