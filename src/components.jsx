import React from 'react';

const paths = {
  dashboard: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  forms: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  feedback: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
  issues: 'M5 4h4v16H5zM10 4h4v11h-4zM15 4h4v14h-4z',
  reports: 'M5 20V10M11 20V4M17 20v-7M3 20h18',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM16 16l5 5',
  copy: 'M9 9h11v11H9zM5 15V4h11',
  check: 'M4 12l5 5L20 6',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  printer: 'M7 8V4h10v4M7 16H5V9h14v7h-2M7 14h10v6H7z',
  logout: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
  arrowRight: 'M4 12h15M14 6l6 6-6 6',
  arrowLeft: 'M20 12H5M10 6l-6 6 6 6',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z',
  shield: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM9 12l2 2 4-4',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h3v3h-3z',
  eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  x: 'M6 6l12 12M18 6L6 18',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v10H6zM12 15v3',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  settings: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 3.5v5M9 9.5v5M17 15.5v5',
};

export function Icon({ name, size = 18, className = '' }) {
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name] || paths.dashboard} />
    </svg>
  );
}

export function Logo({ small = false }) {
  return (
    <span className={`logo ${small ? 'logo-small' : ''}`}>
      <span className="logo-mark">F</span>
      <span className="logo-text">
        <strong>FeedSmart</strong>
        {!small && <small>College feedback</small>}
      </span>
    </span>
  );
}

export function SentimentBadge({ sentiment, score, spam }) {
  if (spam) return <span className="badge badge-spam">Spam flagged</span>;
  const label = { positive: 'Positive', neutral: 'Neutral', negative: 'Negative' }[sentiment] || sentiment;
  const scoreText = typeof score === 'number' ? ` ${score > 0 ? '+' : ''}${score.toFixed(2)}` : '';
  return <span className={`badge badge-${sentiment}`}>{label}{scoreText}</span>;
}

export function PriorityBadge({ priority }) {
  if (!priority) return null;
  const label = priority.charAt(0).toUpperCase() + priority.slice(1);
  return <span className={`badge badge-priority-${priority}`}>{label}</span>;
}

export function StatusBadge({ status }) {
  const map = {
    live: ['Live', 'badge-positive'],
    closed: ['Closed', 'badge-neutral'],
    draft: ['Draft', 'badge-priority-medium'],
    open: ['Open', 'badge-negative'],
    in_progress: ['In progress', 'badge-priority-medium'],
    resolved: ['Resolved', 'badge-positive'],
  };
  const [label, cls] = map[status] || [status, 'badge-neutral'];
  return <span className={`badge ${cls}`}>{label}</span>;
}

export function StarsDisplay({ value, size = 15 }) {
  return (
    <span className="stars-display" style={{ fontSize: size }} aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= Math.round(value) ? 'star-on' : 'star-off'}>★</span>
      ))}
    </span>
  );
}

export function StarsInput({ value, onChange, label }) {
  const words = ['', 'Poor', 'Fair', 'Okay', 'Good', 'Excellent'];
  return (
    <div>
      <div className="stars-input" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
            className={n <= value ? 'star-btn on' : 'star-btn'}
            onClick={() => onChange(n)}
          >
            ★
          </button>
        ))}
      </div>
      <p className="stars-caption">{value ? `${value} out of 5 · ${words[value]}` : 'Tap to rate'}</p>
    </div>
  );
}

export function Donut({ positive = 0, neutral = 0, negative = 0 }) {
  const total = Math.max(1, positive + neutral + negative);
  const p = (positive / total) * 100;
  const n = (neutral / total) * 100;
  const r = 70;
  const c = 2 * Math.PI * r;
  const seg = (pct, offset, color) => (
    <circle
      cx="90" cy="90" r={r} fill="none" stroke={color} strokeWidth="30"
      strokeDasharray={`${(pct / 100) * c} ${c}`}
      strokeDashoffset={-(offset / 100) * c}
      transform="rotate(-90 90 90)"
    />
  );
  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 180 180" className="donut" role="img" aria-label={`${Math.round(p)} percent positive`}>
        <circle cx="90" cy="90" r={r} fill="none" stroke="#F1E7DD" strokeWidth="30" />
        {seg(p, 0, '#1E7B4D')}
        {seg(n, p, '#CBB9A8')}
        {seg(100 - p - n, p + n, '#D94F26')}
        <text x="90" y="88" textAnchor="middle" className="donut-big">{Math.round(p)}%</text>
        <text x="90" y="108" textAnchor="middle" className="donut-small">positive</text>
      </svg>
      <div className="donut-legend">
        <span className="badge badge-positive">Positive {Math.round(p)}%</span>
        <span className="badge badge-neutral">Neutral {Math.round(n)}%</span>
        <span className="badge badge-negative">Negative {Math.round(100 - p - n)}%</span>
      </div>
    </div>
  );
}

// Deterministic QR-style placeholder pattern derived from the slug.
// The share link below it is the real, working route.
export function QrPlaceholder({ value, size = 168 }) {
  const cells = 21;
  let seed = 0;
  for (let i = 0; i < value.length; i++) seed = (seed * 31 + value.charCodeAt(i)) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const finder = (x, y) => {
    const inBox = (bx, by) => x >= bx && x < bx + 7 && y >= by && y < by + 7;
    if (!inBox(0, 0) && !inBox(cells - 7, 0) && !inBox(0, cells - 7)) return null;
    const lx = x >= cells - 7 ? x - (cells - 7) : x;
    const ly = y >= cells - 7 ? y - (cells - 7) : y;
    const edge = lx === 0 || lx === 6 || ly === 0 || ly === 6;
    const core = lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4;
    return edge || core;
  };
  const rects = [];
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const f = finder(x, y);
      const on = f !== null ? f : rand() > 0.52;
      if (on) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />);
    }
  }
  return (
    <svg
      className="qr-svg"
      width={size}
      height={size}
      viewBox={`-1 -1 ${cells + 2} ${cells + 2}`}
      role="img"
      aria-label={`QR placeholder for ${value}`}
    >
      <rect x="-1" y="-1" width={cells + 2} height={cells + 2} fill="#fff" />
      <g fill="#241611">{rects}</g>
    </svg>
  );
}

export function EmptyState({ title, text }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name="feedback" size={22} /></span>
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
}
