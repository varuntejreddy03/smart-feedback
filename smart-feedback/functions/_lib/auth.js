// Auth: PBKDF2-HMAC-SHA256 via WebCrypto, 100,000 iterations, 256-bit key.
// Salt and hash stored as lowercase hex in users.salt / users.password_hash.
// Sessions: crypto.randomUUID() token in `sessions` table, sent as an
// HttpOnly SameSite=Lax cookie named `session` (7-day expiry).

export const PBKDF2_ITERATIONS = 100000;
export const SESSION_COOKIE = "session";
export const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // seconds

const enc = new TextEncoder();

function hexToBytes(hex) {
  return Uint8Array.from(hex.match(/../g).map((h) => parseInt(h, 16)));
}
function bytesToHex(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashPassword(password, saltHex) {
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: hexToBytes(saltHex),
      iterations: PBKDF2_ITERATIONS, hash: "SHA-256" }, key, 256);
  return bytesToHex(new Uint8Array(bits));
}

export async function verifyPassword(password, saltHex, expectedHashHex) {
  const actual = await hashPassword(password, saltHex);
  // constant-time-ish compare
  let diff = actual.length ^ expectedHashHex.length;
  for (let i = 0; i < Math.min(actual.length, expectedHashHex.length); i++) {
    diff |= actual.charCodeAt(i) ^ expectedHashHex.charCodeAt(i);
  }
  return diff === 0;
}

export function parseCookies(request) {
  const header = request.headers.get("Cookie") || "";
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return out;
}

export function sessionCookie(token, request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; ` +
    `Max-Age=${SESSION_MAX_AGE}${secure}`;
}

export function clearSessionCookie(request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
}

/** Returns {id,name,email,role} for a valid session cookie, else null. */
export async function getSessionUser(env, request) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.role
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > datetime('now')`
  ).bind(token).first();
  return row || null;
}

/** Role guard: returns user if logged in (and role matches if given). */
export async function requireRole(env, request, roles) {
  const user = await getSessionUser(env, request);
  if (!user) return null;
  if (roles && roles.length && !roles.includes(user.role)) return null;
  return user;
}
