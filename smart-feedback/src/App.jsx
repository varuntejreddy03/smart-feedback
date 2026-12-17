import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';
import {
  DEMO_USER, demoDashboard, demoForms, demoIssues, demoResponses, analyzeLocal,
} from './demo.js';
import {
  Icon, Logo, SentimentBadge, PriorityBadge, StatusBadge,
  QrPlaceholder, EmptyState, formatDate, formatDateTime, copyText,
} from './components.jsx';

/* FeedSmart UI v4 — friend method (WayBond):
   paper #FFFCF8, ink #1A1A1A, muted #6B635D, CTA #C44321, accent #F15628,
   warm borders, Inter, pill controls, 18px cards, grouped lists with
   hairline dividers, one job + one primary CTA per screen, plain copy,
   no KPI symmetry, no donut, no invented stats. */

function useHashRoute() {
  const [hash, setHash] = useState(() => window.location.hash || '#/dashboard');
  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash || '#/dashboard');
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

function publicLink(slug) {
  return `${window.location.origin}${window.location.pathname}#/f/${slug}`;
}

export default function App() {
  const route = useHashRoute();
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [demoAuth, setDemoAuth] = useState(false);

  useEffect(() => {
    let alive = true;
    api.me()
      .then((data) => { if (alive) setUser(data.user || data); })
      .catch(() => { /* not signed in / API offline: show login */ })
      .finally(() => { if (alive) setAuthChecked(true); });
    return () => { alive = false; };
  }, []);

  if (route.startsWith('f/')) {
    return <PublicForm slug={decodeURIComponent(route.slice(2)) || 'course-feedback'} />;
  }

  if (!authChecked) {
    return (
      <div className="boot-screen">
        <Logo />
        <p>Loading FeedSmart…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <Login
        onLogin={(u, isDemo) => { setUser(u); setDemoAuth(isDemo); navigate('dashboard'); }}
      />
    );
  }

  const page = ['dashboard', 'forms', 'feedback', 'issues', 'reports'].includes(route.split('/')[0])
    ? route.split('/')[0]
    : 'dashboard';

  return (
    <Shell
      user={user}
      page={page}
      sub={route.split('/')[1] || ''}
      demoAuth={demoAuth}
      onLogout={async () => {
        try { await api.logout(); } catch { /* demo session */ }
        setUser(null);
        setDemoAuth(false);
        navigate('dashboard');
      }}
    />
  );
}

/* -------------------------------- login -------------------------------- */

function Login({ onLogin }) {
  const [email, setEmail] = useState('admin@college.edu');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api.login(email.trim(), password);
      onLogin(data.user || { ...DEMO_USER, email: email.trim() }, false);
    } catch (err) {
      if (email.trim().toLowerCase() === 'admin@college.edu' && password === 'admin123') {
        onLogin(DEMO_USER, true);
      } else if (err.status === 401 || err.status === 403) {
        setError('Wrong email or password. Try the demo login below.');
      } else {
        setError('Could not reach the server. Use the demo login below to preview.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <header className="bar">
        <Logo />
        <div className="sp" />
        <a className="btn btn-ghost" href="#/f/course-feedback">Student form</a>
      </header>
      <main className="login-main">
        <h1>What needs fixing first?</h1>
        <p className="sub">
          Students answer by link or QR, without logging in. Repeated problems
          are grouped and ranked here, so the department knows what to fix first.
        </p>
        <form className="card login-card" onSubmit={submit}>
          <h2>Sign in</h2>
          <p className="sub">For IQAC / admin staff.</p>
          <label className="field">
            <span>Email</span>
            <input
              type="email" value={email} required autoComplete="email"
              onChange={(e) => setEmail(e.target.value)} placeholder="admin@college.edu"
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
          <div className="note">
            <b>Demo login</b>
            <p>admin@college.edu · admin123</p>
          </div>
        </form>
        <p className="anon">
          Student? <a href="#/f/course-feedback">Open the course feedback form</a>
        </p>
      </main>
    </div>
  );
}

/* -------------------------------- shell -------------------------------- */

const NAV = [
  { id: 'dashboard', label: 'Overview' },
  { id: 'forms', label: 'Forms' },
  { id: 'feedback', label: 'Responses' },
  { id: 'issues', label: 'Issues' },
  { id: 'reports', label: 'Reports' },
];

function Shell({ user, page, sub, demoAuth, onLogout }) {
  const [data, setData] = useState(null);
  const [demo, setDemo] = useState(demoAuth);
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
      let fellBack = demoAuth;
      const attempt = async (fn, fallback) => {
        if (demoAuth) return fallback;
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
  }, [demoAuth]);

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
        {demo && <span className="badge badge-demo" title="Backend not reachable, showing sample data">Sample data</span>}
        <a className="search-pill" href="#/feedback">
          <Icon name="search" size={15} /> Search responses
        </a>
        <button className="btn btn-primary" onClick={() => navigate('forms/new')}>
          New form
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
            {page === 'dashboard' && <Dashboard data={data} demo={demo} />}
            {page === 'forms' && (
              <Forms
                data={data} setData={setData} demo={demo} notify={notify}
                startCreate={sub === 'new'}
              />
            )}
            {page === 'feedback' && <Explorer data={data} demo={demo} notify={notify} />}
            {page === 'issues' && <IssueBoard data={data} setData={setData} demo={demo} notify={notify} />}
            {page === 'reports' && <Reports data={data} demo={demo} notify={notify} />}
          </>
        )}
      </main>

      <nav className="bottom-nav" aria-label="Main mobile">
        {NAV.map((item) => (
          <a key={item.id} href={`#/${item.id}`} className={page === item.id ? 'bottom-link active' : 'bottom-link'}>
            {item.label}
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

/* ------------------------------ dashboard ------------------------------ */

function Dashboard({ data, demo }) {
  const d = data.dashboard;
  const k = d.kpis || {};
  const s = d.sentiment || {};
  const totalSent = Math.max(1, (s.positive || 0) + (s.neutral || 0) + (s.negative || 0));
  const pct = (n) => Math.round(((n || 0) / totalSent) * 100);
  const top = (d.topIssues || []).slice(0, 4);
  const recent = (d.recent && d.recent.length ? d.recent : data.responses.slice(0, 4)).slice(0, 4);
  const sampleNote = demo ? ' · sample data' : '';

  // Find a real quote for a topic from loaded responses, if one exists.
  const quoteFor = (topic, sentiment) => {
    const matches = data.responses.filter(
      (r) => !r.spam && r.comment && (r.topic === topic || topic.toLowerCase().includes(String(r.topic || '').toLowerCase().split(' ')[0])),
    );
    const hit = matches.find((r) => r.sentiment === sentiment) || matches[0];
    return hit ? hit.comment : null;
  };

  return (
    <div className="stack">
      <PageHead
        title="What needs fixing first?"
        sub={`All forms · ${(k.responses ?? 0).toLocaleString('en-IN')} responses · average ${Number(k.avgRating ?? 0).toFixed(1)} of 5${sampleNote}`}
      >
        <div className="seg" aria-hidden="true">
          <span className="on">This semester</span>
          <span>This month</span>
        </div>
      </PageHead>

      <section className="card" aria-label="Ranked issues">
        {top.length === 0 ? (
          <EmptyState title="No repeated issues yet" text="When students mention the same problem, it will rank here." />
        ) : top.map((issue, i) => {
          const sentiment = issue.sentiment || 'negative';
          const quote = quoteFor(issue.topic, sentiment);
          return (
            <div className="row" key={issue.topic}>
              <span className="rank">{i + 1}</span>
              <div className="row-main">
                <h3>{issue.topic}</h3>
                {quote && <p>“{quote}”</p>}
                <div className="tag-line">
                  <SentimentBadge sentiment={sentiment} />
                  {issue.priority && <PriorityBadge priority={issue.priority} />}
                </div>
              </div>
              <div className="meta">
                <b>{issue.count}</b>
                <span>mentions</span>
              </div>
            </div>
          );
        })}
      </section>

      <div className="grid-2">
        <section>
          <h2 className="sec">How students felt</h2>
          <div className="card pad">
            <div className="stackbar" role="img" aria-label={`Positive ${pct(s.positive)} percent, neutral ${pct(s.neutral)} percent, negative ${pct(s.negative)} percent`}>
              <i style={{ width: `${pct(s.positive)}%`, background: '#0e6b4a' }} />
              <i style={{ width: `${pct(s.neutral)}%`, background: '#e8e1d9' }} />
              <i style={{ width: `${pct(s.negative)}%`, background: '#c42b1c' }} />
            </div>
            <div className="legend">
              <span><i className="dot" style={{ background: '#0e6b4a' }} />Positive {pct(s.positive)}%</span>
              <span><i className="dot" style={{ background: '#cdbfb3' }} />Neutral {pct(s.neutral)}%</span>
              <span><i className="dot" style={{ background: '#c42b1c' }} />Negative {pct(s.negative)}%</span>
            </div>
            <p className="sub" style={{ marginTop: 14 }}>
              Read the comments before acting on the score. A low score with a
              clear reason is more useful than the number alone.
            </p>
            {d.aiSummary && (
              <div className="note" style={{ marginTop: 16 }}>
                <b>Summary</b>
                <p>{d.aiSummary}</p>
              </div>
            )}
          </div>
        </section>

        <section>
          <h2 className="sec">Latest comments</h2>
          <div className="card pad">
            {recent.map((r) => (
              <div className="comment" key={r.id}>
                <p>“{r.comment}”</p>
                <div className="comment-meta">
                  <small>{r.topic || r.formTitle} · {formatDateTime(r.createdAt)}</small>
                  <SentimentBadge sentiment={r.sentiment} spam={r.spam} />
                </div>
              </div>
            ))}
            <button className="btn btn-ghost btn-small" style={{ marginTop: 14 }} onClick={() => navigate('feedback')}>
              See all responses
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

/* -------------------------------- forms -------------------------------- */

function slugify(text) {
  return text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'feedback-form';
}

function Forms({ data, setData, demo, notify, startCreate }) {
  const [creating, setCreating] = useState(startCreate);
  const [qrForm, setQrForm] = useState(null);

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
        sub={`${data.forms.filter((f) => f.status === 'live' || f.status === 'open').length} open · students answer by link or QR, no login needed`}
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
                  <StatusBadge status={form.status} />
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
                </div>
              </div>
            </div>
          ))}
        </section>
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

function CreateForm({ demo, notify, onCancel, onCreated }) {
  const [title, setTitle] = useState('Computer Lab Feedback');
  const [category, setCategory] = useState('Laboratory');
  const [description, setDescription] = useState('Lab systems, software and staff support during practicals.');
  const [anonymous, setAnonymous] = useState(true);
  const [closesAt, setClosesAt] = useState('');
  const [questions, setQuestions] = useState([
    { label: 'How is the lab system performance?', type: 'rating' },
    { label: 'How helpful is the lab staff?', type: 'rating' },
    { label: 'What should we improve?', type: 'text' },
  ]);
  const [busy, setBusy] = useState(false);
  const slug = slugify(title);

  const publish = async (e) => {
    e.preventDefault();
    setBusy(true);
    const payload = {
      title: title.trim(), slug, category, description: description.trim(),
      anonymous, closesAt: closesAt || null,
      questions: questions.filter((q) => q.label.trim()),
    };
    let form = {
      id: Date.now(), ...payload, status: 'live', responses: 0, avgRating: 0,
      questions: payload.questions.map((q, i) => ({ id: i + 1, ...q })),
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
    notify('Form published');
    onCreated(form);
  };

  return (
    <div className="stack">
      <PageHead title="Create form" sub="One question at a time for students. Takes about 1 minute.">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Back</button>
      </PageHead>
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
                {['Academics', 'Laboratory', 'Canteen', 'Hostel', 'Events', 'Placement', 'Library', 'Transport', 'General'].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Closes on (optional)</span>
              <input type="date" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
            </label>
          </div>
          <label className="field">
            <span>Description</span>
            <textarea rows="2" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="One line students will see first" />
          </label>

          <div className="questions-editor">
            <div className="panel-head">
              <strong>Questions</strong>
              <button
                type="button" className="btn btn-ghost btn-small"
                onClick={() => setQuestions((qs) => [...qs, { label: '', type: 'rating' }])}
              >
                Add question
              </button>
            </div>
            {questions.map((q, i) => (
              <div key={i} className="question-row">
                <span className="rank rank-small">{i + 1}</span>
                <input
                  value={q.label} required placeholder="Question text"
                  onChange={(e) => setQuestions((qs) => qs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                />
                <select
                  value={q.type} aria-label="Question type"
                  onChange={(e) => setQuestions((qs) => qs.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))}
                >
                  <option value="rating">Rating</option>
                  <option value="text">Open comment</option>
                </select>
                <button
                  type="button" className="icon-btn" aria-label="Remove question"
                  disabled={questions.length <= 1}
                  onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))}
                >
                  <Icon name="x" size={15} />
                </button>
              </div>
            ))}
          </div>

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

          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? 'Publishing…' : 'Publish form'}
          </button>
        </section>

        <aside className="card pad preview-panel">
          <h3>{title || 'Your form title'}</h3>
          <p className="sub small">
            {questions.filter((q) => q.type === 'rating').length} rating questions ·{' '}
            {questions.filter((q) => q.type === 'text').length} comment · about 1 minute
          </p>
          <div className="qr-box"><QrPlaceholder value={publicLink(slug)} size={168} /></div>
          <p className="qr-url">#/f/{slug}</p>
          <div className="form-actions center">
            <button
              type="button" className="btn btn-ghost btn-small"
              onClick={async () => notify(await copyText(publicLink(slug)) ? 'Link copied' : 'Copy failed')}
            >
              Copy link
            </button>
            <a className="btn btn-soft btn-small" href={`#/f/${slug}`} target="_blank" rel="noreferrer">
              Open preview
            </a>
          </div>
          <p className="sub small center">QR is a placeholder pattern until the backend QR is wired.</p>
        </aside>
      </form>
    </div>
  );
}

/* ------------------------------- explorer ------------------------------- */

function Explorer({ data, demo, notify }) {
  const [q, setQ] = useState('');
  const [sentiment, setSentiment] = useState('');
  const [category, setCategory] = useState('');
  const [rows, setRows] = useState(data.responses);
  const [loading, setLoading] = useState(false);

  const categories = useMemo(
    () => [...new Set(data.responses.map((r) => r.category).filter(Boolean))],
    [data.responses],
  );

  useEffect(() => {
    if (demo) { setRows(data.responses); return; }
    let alive = true;
    setLoading(true);
    const timer = setTimeout(() => {
      api.responses({ sentiment, q })
        .then((res) => { if (alive) setRows(res.responses || res || []); })
        .catch(() => { if (alive) { setRows(data.responses); notify('Showing loaded data — filter request failed'); } })
        .finally(() => { if (alive) setLoading(false); });
    }, 300);
    return () => { alive = false; clearTimeout(timer); };
  }, [q, sentiment, demo, data.responses, notify]);

  const filtered = rows.filter((r) => {
    if (category && r.category !== category) return false;
    if (demo) {
      if (sentiment && r.sentiment !== sentiment) return false;
      if (q) {
        const hay = `${r.comment} ${r.topic} ${r.formTitle} ${(r.keywords || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
    }
    return true;
  });

  return (
    <div className="stack">
      <PageHead
        title="Responses"
        sub={loading ? 'Loading…' : `${filtered.length} response${filtered.length === 1 ? '' : 's'}${demo ? ' · sample data' : ''}`}
      />
      <section className="card pad explorer-filters">
        <label className="search-box">
          <Icon name="search" size={16} />
          <input
            value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Search comments or keywords" aria-label="Search feedback"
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
        <div className="card"><EmptyState title="No feedback matches" text="Try a different search or clear the sentiment filter." /></div>
      ) : (
        <section className="card" aria-label="Responses list">
          {filtered.map((r) => (
            <div className={`row${r.spam ? ' row-spam' : ''}`} key={r.id}>
              <div className="row-main">
                <p className="comment-text">“{r.comment}”</p>
                <p className="row-sub">
                  {r.name || 'Anonymous'} · {r.formTitle} · {formatDateTime(r.createdAt)}
                  {r.keywords && r.keywords.length > 0 && <> · {r.keywords.join(', ')}</>}
                </p>
                <div className="tag-line">
                  <SentimentBadge sentiment={r.sentiment} spam={r.spam} />
                  {r.topic && r.topic !== '—' && <span className="badge badge-neutral">{r.topic}</span>}
                  <PriorityBadge priority={r.priority} />
                </div>
              </div>
              <div className="meta">
                <b>{r.rating} of 5</b>
                <span>rating</span>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

/* ------------------------------ issue board ------------------------------ */

const COLUMNS = [
  { id: 'open', label: 'Open', next: 'in_progress', nextLabel: 'Start' },
  { id: 'in_progress', label: 'In progress', next: 'resolved', nextLabel: 'Resolve', prev: 'open', prevLabel: 'Reopen' },
  { id: 'resolved', label: 'Resolved', prev: 'in_progress', prevLabel: 'Reopen' },
];

function IssueBoard({ data, setData, demo, notify }) {
  const move = async (issue, status) => {
    setData((prev) => ({
      ...prev,
      issues: prev.issues.map((i) => (i.id === issue.id ? { ...i, status } : i)),
    }));
    notify(`“${issue.title}” moved to ${status.replace('_', ' ')}`);
    if (!demo) {
      try { await api.updateIssue(issue.id, status); } catch { notify('Move saved locally — server update failed'); }
    }
  };

  const openCount = data.issues.filter((i) => i.status !== 'resolved').length;

  return (
    <div className="stack">
      <PageHead
        title="Issues"
        sub={`${openCount} still open · repeated complaints, grouped by topic`}
      />
      <section className="board">
        {COLUMNS.map((col) => {
          const items = data.issues.filter((i) => i.status === col.id);
          return (
            <div key={col.id}>
              <h2 className="sec">{col.label} <span className="muted">· {items.length}</span></h2>
              <div className="card">
                {items.length === 0 && <div className="row"><p className="sub">Nothing here.</p></div>}
                {items.map((issue) => (
                  <div className="row row-stack" key={issue.id}>
                    <div className="row-main">
                      <h3>{issue.title}</h3>
                      <p>
                        {issue.count} mentions · {issue.owner || 'Unassigned'}
                        {issue.note ? ` · ${issue.note}` : ''}
                      </p>
                      <div className="tag-line">
                        <PriorityBadge priority={issue.priority} />
                        <StatusBadge status={issue.status} />
                      </div>
                    </div>
                    <div className="form-actions">
                      {col.prev && (
                        <button className="btn btn-ghost btn-small" onClick={() => move(issue, col.prev)}>
                          {col.prevLabel}
                        </button>
                      )}
                      {col.next && (
                        <button className="btn btn-soft btn-small" onClick={() => move(issue, col.next)}>
                          {col.nextLabel}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

/* -------------------------------- reports -------------------------------- */

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function Reports({ data, demo, notify }) {
  const [category, setCategory] = useState('');
  const [exporting, setExporting] = useState(false);
  const d = data.dashboard;
  const resolved = data.issues.filter((i) => i.status === 'resolved');
  const inProgress = data.issues.filter((i) => i.status === 'in_progress');

  const byCategory = useMemo(() => {
    const map = new Map();
    data.forms.forEach((f) => {
      const entry = map.get(f.category) || { category: f.category, responses: 0, ratingSum: 0, forms: 0 };
      entry.responses += f.responses || 0;
      entry.ratingSum += (f.avgRating || 0) * (f.responses || 0);
      entry.forms += 1;
      map.set(f.category, entry);
    });
    return [...map.values()].sort((a, b) => b.responses - a.responses);
  }, [data.forms]);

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

  const facts = [
    ['Responses', (d.kpis?.responses ?? 0).toLocaleString('en-IN')],
    ['Average rating', `${Number(d.kpis?.avgRating ?? 0).toFixed(1)} of 5`],
    ['Positive', `${d.kpis?.positivePct ?? 0}%`],
    ['Negative', `${d.kpis?.negativePct ?? 0}%`],
    ['Issues resolved', String(resolved.length)],
    ['Issues in progress', String(inProgress.length)],
  ];

  return (
    <div className="stack print-area">
      <PageHead title="Reports" sub="Semester report · share this with the department">
        <div className="form-actions no-print">
          <button className="btn btn-ghost" onClick={() => window.print()}>Print report</button>
          <button className="btn btn-primary" onClick={exportCsv} disabled={exporting}>
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </PageHead>

      <div className="grid-2">
        <section>
          <h2 className="sec">This semester</h2>
          <div className="card pad">
            {facts.map(([label, value]) => (
              <div className="fact" key={label}><span>{label}</span><b>{value}</b></div>
            ))}
            {d.aiSummary && (
              <div className="note" style={{ marginTop: 16 }}>
                <b>Summary</b>
                <p>{d.aiSummary}</p>
              </div>
            )}
            <div className="form-actions no-print" style={{ marginTop: 16 }}>
              <button
                className="btn btn-ghost btn-small"
                onClick={async () => notify(await copyText(d.aiSummary || '') ? 'Summary copied' : 'Copy failed')}
              >
                Copy summary
              </button>
            </div>
          </div>

          <h2 className="sec">Responses by category</h2>
          <div className="card">
            <div className="row">
              <label className="field" style={{ flex: 1 }}>
                <span>Category</span>
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="">All categories</option>
                  {byCategory.map((c) => <option key={c.category}>{c.category}</option>)}
                </select>
              </label>
            </div>
            {byCategory
              .filter((c) => !category || c.category === category)
              .map((c) => (
                <div className="row" key={c.category}>
                  <div className="row-main"><h3>{c.category}</h3></div>
                  <div className="meta">
                    <b>{c.responses.toLocaleString('en-IN')}</b>
                    <span>responses · {c.responses ? (c.ratingSum / c.responses).toFixed(1) : '—'} of 5</span>
                  </div>
                </div>
              ))}
          </div>
        </section>

        <section>
          <h2 className="sec">Actions taken</h2>
          <div className="card">
            {resolved.length === 0 && inProgress.length === 0 && (
              <div className="row"><p className="sub">No actions yet. Resolve an issue and it will show here.</p></div>
            )}
            {resolved.map((issue) => (
              <div className="row" key={issue.id}>
                <div className="row-main">
                  <h3>{issue.title}</h3>
                  <p>{issue.note || `Requested by ${issue.count} students`}</p>
                  <div className="tag-line"><span className="badge badge-positive">Done</span></div>
                </div>
              </div>
            ))}
            {inProgress.map((issue) => (
              <div className="row" key={issue.id}>
                <div className="row-main">
                  <h3>{issue.title}</h3>
                  <p>{issue.count} mentions{issue.note ? ` · ${issue.note}` : ''}</p>
                  <div className="tag-line"><span className="badge badge-priority-medium">In progress</span></div>
                </div>
              </div>
            ))}
          </div>
          <p className="sub" style={{ marginTop: 14 }}>
            Students can be shown this page. It is the proof that feedback leads to change.
          </p>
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
  const [ratings, setRatings] = useState({});
  const [comment, setComment] = useState('');
  const [name, setName] = useState('');
  const [anonymous, setAnonymous] = useState(true);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api.form(slug)
      .then((res) => { if (alive) setForm(res.form || res); })
      .catch(() => {
        if (!alive) return;
        setDemo(true);
        setForm(demoForms.find((f) => f.slug === slug) || demoForms[0]);
      });
    return () => { alive = false; };
  }, [slug]);

  useEffect(() => {
    if (form) setAnonymous(form.anonymous !== false);
  }, [form]);

  if (!form) {
    return (
      <div className="boot-screen">
        <Logo />
        <p>Loading form…</p>
      </div>
    );
  }

  const questions = form.questions && form.questions.length
    ? form.questions
    : [
        { id: 1, label: 'How was your experience?', type: 'rating' },
        { id: 2, label: 'What should we improve?', type: 'text' },
      ];
  const ratingQuestions = questions.filter((q) => q.type === 'rating');
  const textQuestions = questions.filter((q) => q.type !== 'rating');
  // Steps: one per rating question, then one comment step.
  const totalSteps = ratingQuestions.length + 1;
  const isCommentStep = step >= ratingQuestions.length;
  const current = ratingQuestions[step];
  const rated = ratingQuestions.map((q) => ratings[q.id]).filter(Boolean);
  const overall = rated.length ? Math.round(rated.reduce((a, b) => a + b, 0) / rated.length) : 0;

  const submit = async () => {
    if (!overall) { setError('Please pick an answer first.'); setStep(0); return; }
    setError('');
    setBusy(true);
    const payload = {
      name: anonymous ? null : name.trim() || null,
      rating: overall,
      comment: comment.trim(),
    };
    try {
      if (demo) throw new Error('demo');
      const res = await api.submitResponse(slug, payload);
      setResult(res.analysis || analyzeLocal(payload.comment, overall));
    } catch {
      setResult(analyzeLocal(payload.comment, overall));
    } finally {
      setBusy(false);
      window.scrollTo({ top: 0 });
    }
  };

  const reset = () => {
    setResult(null);
    setRatings({});
    setComment('');
    setName('');
    setStep(0);
    setError('');
  };

  if (result) {
    return (
      <div className="public-page">
        <header className="ph-bar">
          <span className="back" aria-hidden="true">×</span>
          <b>{form.title}</b>
        </header>
        <main className="ph-main">
          <div className="seal" aria-hidden="true">✓</div>
          <h1>Feedback sent</h1>
          <p className="sub">Thank you. The department can now see this in its list.</p>
          <div className="card pad" style={{ marginTop: 24 }}>
            <div className="fact"><span>Category</span><b>{result.topic || 'General'}</b></div>
            <div className="fact">
              <span>Sentiment</span>
              <b>{result.spam ? 'Flagged for review' : (result.sentiment || '—').replace(/^./, (c) => c.toUpperCase())}</b>
            </div>
            <div className="fact">
              <span>Priority</span>
              <b>{(result.priority || '—').replace(/^./, (c) => c.toUpperCase())}</b>
            </div>
            <div className="fact"><span>Your name</span><b>{anonymous ? 'Not attached' : (name.trim() || 'Not attached')}</b></div>
          </div>
          <div className="note">
            <b>What happens next?</b>
            <p>Similar responses are grouped together, so repeated problems move up the list.</p>
          </div>
          {result.spam && (
            <p className="form-error">This looked like spam, so it is flagged for review instead of being counted.</p>
          )}
          <div className="bottom">
            <button className="btn btn-ghost btn-block btn-large" onClick={reset}>Done</button>
            <p className="anon"><a href="#/dashboard">Admin sign in</a></p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="public-page">
      <header className="ph-bar">
        {step > 0 ? (
          <button className="back" onClick={() => setStep(step - 1)} aria-label="Back">←</button>
        ) : (
          <span className="back" aria-hidden="true">←</span>
        )}
        <b>{form.title}</b>
        <span className="ph-step">Step {step + 1} of {totalSteps}</span>
      </header>

      <main className="ph-main">
        <div className="progress" aria-hidden="true">
          {Array.from({ length: totalSteps }, (_, i) => (
            <i key={i} className={i <= step ? 'on' : ''} />
          ))}
        </div>

        {form.status === 'closed' && step === 0 && (
          <p className="form-error" style={{ marginBottom: 16 }}>This form is closed. You can still preview it below.</p>
        )}

        {!isCommentStep && current ? (
          <>
            <h1>{current.label}</h1>
            <p className="sub">Pick the closest answer. You can add details at the end.</p>
            <div role="radiogroup" aria-label={current.label}>
              {RATING_OPTIONS.map((opt) => {
                const selected = ratings[current.id] === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={selected ? 'pick sel' : 'pick'}
                    onClick={() => setRatings((prev) => ({ ...prev, [current.id]: opt.value }))}
                  >
                    {opt.label}
                    {selected && <span className="tick" aria-hidden="true">✓</span>}
                  </button>
                );
              })}
            </div>
            <div className="note">
              <b>Your name is not attached.</b>
              <p>Faculty see the response and category, not who sent it.</p>
            </div>
            <div className="bottom">
              <button
                className="btn btn-primary btn-block btn-large"
                disabled={!ratings[current.id]}
                onClick={() => setStep(step + 1)}
              >
                Continue
              </button>
              <p className="anon">Anonymous · takes about 1 minute{demo ? ' · sample data' : ''}</p>
            </div>
          </>
        ) : (
          <>
            <h1>{textQuestions[0]?.label || 'What should we improve?'}</h1>
            <p className="sub">In your own words. One clear sentence is enough.</p>
            <textarea
              className="comment-input"
              rows="4" value={comment} onChange={(e) => setComment(e.target.value)}
              placeholder="e.g. Systems in row 3 are slow during practicals"
              aria-label="Your comment"
            />
            <label className="toggle-row" style={{ marginTop: 18 }}>
              <span>
                <strong>Submit anonymously</strong>
                <small>{anonymous ? 'No name or roll number is collected' : 'Your name will be shown with the feedback'}</small>
              </span>
              <button
                type="button" role="switch" aria-checked={anonymous}
                className={anonymous ? 'switch on' : 'switch'}
                onClick={() => setAnonymous((v) => !v)}
              >
                <span className="switch-knob" />
              </button>
            </label>
            {!anonymous && (
              <label className="field" style={{ marginTop: 14 }}>
                <span>Your name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya S." />
              </label>
            )}
            {error && <p className="form-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
            <div className="bottom">
              <button className="btn btn-primary btn-block btn-large" disabled={busy} onClick={submit}>
                {busy ? 'Sending…' : 'Send feedback'}
              </button>
              <p className="anon">Anonymous · takes about 1 minute{demo ? ' · sample data' : ''}</p>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
