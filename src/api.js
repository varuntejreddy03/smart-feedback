// Thin API client. Every call tries the real backend first; callers
// fall back to demo data when a call throws (unreachable / not authed).

async function request(path, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(path, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      signal: controller.signal,
      ...options,
    });
    if (!res.ok) {
      const err = new Error(`API ${res.status}`);
      err.status = res.status;
      throw err;
    }
    const type = res.headers.get('content-type') || '';
    if (!type.includes('application/json')) throw new Error('API offline (non-JSON response)');
    return res.json();
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  health: () => request('/api/health', {}, 2500),
  login: (email, password) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  publicForms: () => request('/api/public/forms'),
  me: () => request('/api/auth/me', {}, 3000),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  dashboard: () => request('/api/dashboard'),
  forms: () => request('/api/forms'),
  createForm: (payload) =>
    request('/api/forms', { method: 'POST', body: JSON.stringify(payload) }),
  deleteForm: (id) =>
    request(`/api/forms/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updateForm: (id, patch) =>
    request(`/api/forms/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  duplicateForm: (id) =>
    request(`/api/forms/${encodeURIComponent(id)}/duplicate`, { method: 'POST' }),
  regenerateLink: (id) =>
    request(`/api/forms/${encodeURIComponent(id)}/regenerate-link`, { method: 'POST' }),
  form: (slug) => request(`/api/forms/${encodeURIComponent(slug)}`),
  submitResponse: (slug, payload) =>
    request(`/api/forms/${encodeURIComponent(slug)}/responses`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  responses: ({ sentiment = '', q = '' } = {}) => {
    const params = new URLSearchParams();
    if (sentiment) params.set('sentiment', sentiment);
    if (q) params.set('q', q);
    const qs = params.toString();
    return request(`/api/responses${qs ? `?${qs}` : ''}`);
  },
  updateResponse: (id, patch) =>
    request(`/api/responses/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteResponse: (id) =>
    request(`/api/responses/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  clearSpam: () => request('/api/admin/clear-spam', { method: 'POST' }),
  issues: () => request('/api/issues'),
  createIssue: (payload) =>
    request('/api/issues', { method: 'POST', body: JSON.stringify(payload) }),
  updateIssue: (id, patch) =>
    request(`/api/issues/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(typeof patch === 'string' ? { status: patch } : patch),
    }),
  deleteIssue: (id) =>
    request(`/api/issues/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  users: () => request('/api/users'),
  createUser: (payload) =>
    request('/api/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateUser: (id, patch) =>
    request(`/api/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteUser: (id) =>
    request(`/api/users/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  changePassword: (currentPassword, newPassword) =>
    request('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  exportCsv: async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch('/api/export.csv', {
        credentials: 'include',
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`API ${res.status}`);
      return res.blob();
    } finally {
      clearTimeout(timer);
    }
  },
};
